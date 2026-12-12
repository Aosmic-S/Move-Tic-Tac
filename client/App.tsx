import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig } from 'motion/react';
import {
  applyMove,
  createInitialState,
  DESK_OBJECTS,
  getAdjacentCells,
  getCellRowCol,
  getCellFromRowCol,
  getTurnPhase,
  SELECT_TIMER_SECONDS,
  TURN_TIMER_SECONDS,
  validateMove,
  wouldPlacementConnectThree,
} from '../shared';
import type {
  AiDifficulty,
  BoardThemeId,
  CellIndex,
  ChatMessage,
  DeskObjectId,
  GameState,
  MoveIntent,
  PlayerId,
  RoomSnapshot,
  RulesConfig,
} from '../shared';
import { pickAiMove } from './ai/bot';
import { soundEngine } from './audio/soundEngine';
import { HomeMenu } from './components/HomeMenu';
import { AuthGateModal } from './components/AuthGateModal';
import { MatchHud } from './components/MatchHud';
import { ObjectSelectScreen } from './components/ObjectSelectScreen';
import { ServerWakeOverlay } from './components/ServerWakeOverlay';
import { VersusScreen } from './components/VersusScreen';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  consumeGoogleRedirectResult,
  FIREBASE_AUTH_DOMAIN,
  GOOGLE_OAUTH_CLIENT_ID,
  isEmbeddedIframe,
  loadCloudProfile,
  loadGoogleIdentityServices,
  saveCloudProfile,
  signInWithGoogleIdToken,
  signInWithGooglePopup,
  signInWithGoogleRedirect,
  signOutFirebase,
  subscribeToAuth,
} from './firebase/firebase';
import { createGameSocket, wakeServer } from './network/socketClient';
import type { GameSocket } from './network/socketClient';
import { BoardScene } from './three/BoardScene';
import {
  canOfferRedirectRetry,
  extractAuthErrorCode,
  formatAuthErrorMessage,
  isSameOriginAuthDomain,
  shouldFallbackToRedirect,
  shouldOfferInlineGoogleFallback,
} from './utils/authUtils';
import {
  mergeGuestWithCloud,
  sanitizeProfileForCloud,
} from './utils/profileSync';
import { mergeChatHistory, mergeChatMessage } from './utils/chatUtils';
import {
  getNewlyUnlockedObjects,
  getUnlockedObjectIds,
  loadProfile,
  saveProfile,
} from './utils/storage';

const AUTH_MODE_KEY = 'move_tic_tac_auth_mode_v1';

type AppScreen = 'menu' | 'select' | 'versus' | 'playing';
type MatchMode = 'local' | 'ai' | 'friend' | 'casual';

export default function App() {
  const initialProfile = useMemo(() => loadProfile(), []);
  const [profile, setProfile] = useState(initialProfile);

  const [screen, setScreen] = useState<AppScreen>('menu');
  const [matchMode, setMatchMode] = useState<MatchMode>('local');
  const [aiDifficulty, setAiDifficulty] = useState<AiDifficulty>('medium');

  // Object select state (local & AI)
  const [selectSlot, setSelectSlot] = useState<PlayerId>('P1');
  const [p1Object, setP1Object] = useState<DeskObjectId>('eraser');
  const [p2Object, setP2Object] = useState<DeskObjectId>('pen_cap');
  const [selectSeconds, setSelectSeconds] = useState(SELECT_TIMER_SECONDS);

  // Match state
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [selectedCell, setSelectedCell] = useState<CellIndex | null>(null);
  const [keyboardCursor, setKeyboardCursor] = useState<CellIndex | null>(null);
  const [turnSeconds, setTurnSeconds] = useState(TURN_TIMER_SECONDS);
  const [cameraView, setCameraView] = useState<'angled' | 'top'>('angled');
  const [newlyUnlocked, setNewlyUnlocked] = useState<DeskObjectId[]>([]);
  const [announcement, setAnnouncement] = useState('');
  const [blockedNotice, setBlockedNotice] = useState<string | null>(null);

  // Online / Socket.IO state
  const [serverWaking, setServerWaking] = useState(false);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [friendRoomCode, setFriendRoomCode] = useState<string | null>(null);
  const [casualSearching, setCasualSearching] = useState(false);
  const [roomSnapshot, setRoomSnapshot] = useState<RoomSnapshot | null>(null);
  const [onlineSlot, setOnlineSlot] = useState<PlayerId | null>(null);
  const [oppDisconnectSec, setOppDisconnectSec] = useState<number | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatSending, setChatSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const socketRef = useRef<GameSocket | null>(null);
  const sessionTokenRef = useRef<string | null>(null);
  const winRecordedTurnRef = useRef<boolean>(false);
  const blockedTimerRef = useRef<number | null>(null);
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const lastSyncedJsonRef = useRef<string>('');

  // Handle ?autostart=1 and ?room=XXXXXX on initial load
  const initialQuery = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return {
      autostart: params.get('autostart') === '1',
      room: params.get('room')?.trim().toUpperCase() || '',
    };
  }, []);

  // Auth mode & Firebase session state (Google / Guest)
  const [authReady, setAuthReady] = useState(false);
  const [authMode, setAuthMode] = useState<'google' | 'guest' | null>(() => {
    if (initialQuery.autostart) return 'guest';
    try {
      const savedMode = window.localStorage.getItem(AUTH_MODE_KEY);
      return savedMode === 'guest' ? 'guest' : null;
    } catch {
      return null;
    }
  });
  const [firebaseUser, setFirebaseUser] = useState<{
    uid: string;
    email: string | null;
    displayName: string | null;
  } | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showRedirectFallback, setShowRedirectFallback] = useState(false);
  const [showInlineGoogleFallback, setShowInlineGoogleFallback] = useState(false);
  const [menuSubPanelOpen, setMenuSubPanelOpen] = useState(false);

  const unlockedIds = useMemo(
    () => getUnlockedObjectIds(profile.wins),
    [profile.wins],
  );

  // Sync audio mute & contrast attribute & body data-state
  useEffect(() => {
    soundEngine.setMuted(profile.soundMuted);
  }, [profile.soundMuted]);

  useEffect(() => {
    document.body.dataset.contrast = profile.highContrast ? 'high' : 'normal';
  }, [profile.highContrast]);

  useEffect(() => {
    if (screen === 'menu') {
      document.body.dataset.state = 'title';
    } else if (screen === 'playing') {
      document.body.dataset.state =
        gameState && gameState.status !== 'playing' ? 'gameover' : 'playing';
    } else {
      document.body.dataset.state = 'selecting';
    }
  }, [screen, gameState]);

  const updateProfile = useCallback(
    (updater: (prev: typeof profile) => typeof profile) => {
      setProfile((prev) => {
        const next = updater(prev);
        saveProfile(next);
        return next;
      });
    },
    [],
  );

  // Subscribe to Firebase Auth, process any redirect login result, & hydrate cloud profile
  useEffect(() => {
    let active = true;
    let redirectSettled = false;
    let redirectFoundUser = false;
    let pendingRedirectDropped = false;
    let latestAuthUser: Parameters<Parameters<typeof subscribeToAuth>[0]>[0] = null;
    let sawFirstAuthEvent = false;

    const finalizeSignedOutState = () => {
      if (!active || !redirectSettled || !sawFirstAuthEvent || latestAuthUser) {
        return;
      }
      setFirebaseUser(null);
      setAuthReady(true);
      let savedMode: string | null = null;
      try {
        savedMode = window.localStorage.getItem(AUTH_MODE_KEY);
      } catch {
        savedMode = null;
      }
      if (pendingRedirectDropped && !redirectFoundUser) {
        setShowInlineGoogleFallback(true);
        setShowAuthModal(true);
        setAuthError(
          'Your browser blocked cross-domain redirect storage after choosing a Google account. Use the direct in-tab Google Sign-In button below to finish signing in.',
        );
      }
      if (initialQuery.autostart || savedMode === 'guest') {
        setAuthMode('guest');
      } else {
        setAuthMode(null);
      }
    };

    void consumeGoogleRedirectResult()
      .then(({ user: redirectUser, hadPendingRedirect }) => {
        if (!active) return;
        redirectSettled = true;
        if (redirectUser) {
          redirectFoundUser = true;
          setAuthError(null);
          setShowRedirectFallback(false);
          setShowInlineGoogleFallback(false);
          try {
            window.localStorage.setItem(AUTH_MODE_KEY, 'google');
          } catch {
            // Ignore storage error
          }
        } else if (hadPendingRedirect) {
          pendingRedirectDropped = true;
        }
        finalizeSignedOutState();
      })
      .catch((err) => {
        if (!active) return;
        redirectSettled = true;
        const code = extractAuthErrorCode(err);
        console.error('Google redirect sign-in failed:', code, err);
        setShowInlineGoogleFallback(true);
        setAuthError(
          formatAuthErrorMessage(
            err,
            window.location.hostname,
            isEmbeddedIframe(),
          ),
        );
        finalizeSignedOutState();
      });

    const unsub = subscribeToAuth(async (user) => {
      if (!active) return;
      sawFirstAuthEvent = true;
      latestAuthUser = user;
      if (user) {
        setFirebaseUser({
          uid: user.uid,
          email: user.email,
          displayName: user.displayName,
        });
        setAuthMode('google');
        setShowAuthModal(false);
        setAuthError(null);
        setShowRedirectFallback(false);
        setShowInlineGoogleFallback(false);
        try {
          window.localStorage.setItem(AUTH_MODE_KEY, 'google');
        } catch {
          // Ignore storage error
        }
        setAuthReady(true);

        try {
          const cloudProfile = await loadCloudProfile(
            user.uid,
            profileRef.current,
          );
          if (!active) return;
          const { merged, needsCloudWrite } = mergeGuestWithCloud(
            cloudProfile,
            profileRef.current,
            user.displayName,
          );
          lastSyncedJsonRef.current = JSON.stringify(
            sanitizeProfileForCloud(user.uid, merged),
          );
          setProfile(merged);
          saveProfile(merged);
          if (needsCloudWrite) {
            await saveCloudProfile(user.uid, merged);
          }
        } catch (err) {
          console.error('Failed to sync cloud profile:', err);
        }
      } else {
        finalizeSignedOutState();
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, [initialQuery.autostart]);

  // Debounced Firestore persistence for Google-authenticated players
  useEffect(() => {
    if (!authReady || authMode !== 'google' || !firebaseUser) return;
    const serialized = JSON.stringify(
      sanitizeProfileForCloud(firebaseUser.uid, profile),
    );
    if (serialized === lastSyncedJsonRef.current) return;

    const timer = window.setTimeout(() => {
      saveCloudProfile(firebaseUser.uid, profile)
        .then(() => {
          lastSyncedJsonRef.current = serialized;
        })
        .catch((err) => {
          console.error('Failed to sync profile to Firestore:', err);
        });
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [authReady, authMode, firebaseUser, profile]);

  const handleGoogleIdToken = useCallback(async (idToken: string) => {
    if (!navigator.onLine) {
      setAuthError(
        'You are offline. Google Sign-In needs internet — you can Play as Guest offline.',
      );
      return;
    }
    setAuthBusy(true);
    setAuthError(null);
    setShowRedirectFallback(false);
    try {
      await signInWithGoogleIdToken(idToken);
      setShowInlineGoogleFallback(false);
    } catch (err) {
      const code = extractAuthErrorCode(err);
      console.error('Google credential sign-in failed:', code, err);
      setShowInlineGoogleFallback(true);
      setAuthError(
        formatAuthErrorMessage(
          err,
          window.location.hostname,
          isEmbeddedIframe(),
        ),
      );
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleGoogleRedirectLogin = useCallback(async () => {
    if (!navigator.onLine) {
      setAuthError(
        'You are offline. Google Sign-In needs internet — you can Play as Guest offline.',
      );
      return;
    }
    setAuthBusy(true);
    setAuthError(null);
    setShowRedirectFallback(false);
    try {
      await signInWithGoogleRedirect();
    } catch (err) {
      const code = extractAuthErrorCode(err);
      console.error('Google redirect sign-in initiation failed:', code, err);
      setShowInlineGoogleFallback(true);
      setAuthError(
        formatAuthErrorMessage(
          err,
          window.location.hostname,
          isEmbeddedIframe(),
        ),
      );
      setAuthBusy(false);
    }
  }, []);

  const handleGoogleLogin = useCallback(async () => {
    if (!navigator.onLine) {
      setAuthError(
        'You are offline. Google Sign-In needs internet — you can Play as Guest offline.',
      );
      return;
    }

    const embedded = isEmbeddedIframe();
    const sameOriginAuth = isSameOriginAuthDomain(
      window.location.host,
      FIREBASE_AUTH_DOMAIN,
    );
    setAuthBusy(true);
    setAuthError(null);
    setShowRedirectFallback(false);

    try {
      await signInWithGooglePopup();
    } catch (err) {
      const code = extractAuthErrorCode(err);
      console.error('Google popup sign-in failed:', code, err);

      if (shouldFallbackToRedirect(code, embedded, sameOriginAuth)) {
        try {
          await signInWithGoogleRedirect();
          return;
        } catch (redirectErr) {
          const redirectCode = extractAuthErrorCode(redirectErr);
          console.error(
            'Google redirect fallback failed:',
            redirectCode,
            redirectErr,
          );
          setShowInlineGoogleFallback(true);
          setAuthError(
            formatAuthErrorMessage(
              redirectErr,
              window.location.hostname,
              embedded,
            ),
          );
          setAuthBusy(false);
          return;
        }
      }

      const offerInline = shouldOfferInlineGoogleFallback(code);
      setShowInlineGoogleFallback(offerInline);
      setShowRedirectFallback(canOfferRedirectRetry(code, embedded, sameOriginAuth));
      setAuthError(
        formatAuthErrorMessage(err, window.location.hostname, embedded),
      );

      // On popup block or restricted views, also nudge FedCM in-tab prompt when available
      if (
        offerInline &&
        GOOGLE_OAUTH_CLIENT_ID &&
        (code === 'auth/popup-blocked' ||
          code === 'auth/operation-not-supported-in-this-environment')
      ) {
        void loadGoogleIdentityServices().then((gsi) => {
          if (!gsi) return;
          try {
            gsi.initialize({
              client_id: GOOGLE_OAUTH_CLIENT_ID,
              callback: (response) => {
                if (response.credential) {
                  void handleGoogleIdToken(response.credential);
                }
              },
              use_fedcm_for_prompt: true,
              use_fedcm_for_button: true,
            });
            gsi.prompt();
          } catch {
            // Direct button remains rendered inside modal
          }
        });
      }
    } finally {
      setAuthBusy(false);
    }
  }, [handleGoogleIdToken]);

  const handleGuestLogin = useCallback(() => {
    try {
      window.localStorage.setItem(AUTH_MODE_KEY, 'guest');
    } catch {
      // Ignore storage error
    }
    setAuthBusy(false);
    setAuthMode('guest');
    setShowAuthModal(false);
    setAuthError(null);
    setShowRedirectFallback(false);
    setShowInlineGoogleFallback(false);
  }, []);

  const handleSignOut = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    setShowRedirectFallback(false);
    setShowInlineGoogleFallback(false);
    try {
      await signOutFirebase();
    } finally {
      try {
        window.localStorage.removeItem(AUTH_MODE_KEY);
      } catch {
        // Ignore storage error
      }
      lastSyncedJsonRef.current = '';
      setAuthMode(null);
      setShowAuthModal(true);
      setAuthBusy(false);
    }
  }, []);

  useEffect(() => {
    if (initialQuery.autostart) {
      setMatchMode('local');
      setP1Object('eraser');
      setP2Object('pen_cap');
      setGameState(createInitialState(profile.rulesConfig, 'P1'));
      setTurnSeconds(TURN_TIMER_SECONDS);
      setScreen('playing');
      setAnnouncement('Match started. Player 1 place a mark.');
    }
  }, [initialQuery.autostart]);

  // Helper to apply a move locally (Local & AI modes) + play audio + record unlocks
  const commitLocalMove = useCallback(
    (intent: MoveIntent) => {
      setGameState((prev) => {
        if (!prev || prev.status !== 'playing') return prev;
        const movingPlayer = prev.currentPlayer;
        const res = applyMove(prev, intent, { allowSkip: true });
        if (!res.ok) return prev;

        const movedObj = movingPlayer === 'P1' ? p1Object : p2Object;
        if (intent.type === 'place') {
          soundEngine.playObjectAction(movedObj, 'place');
        } else if (intent.type === 'move') {
          soundEngine.playObjectAction(movedObj, 'slide');
        }
        if (res.shift) {
          window.setTimeout(() => soundEngine.playShiftBoard(), 140);
        }

        if (res.state.status === 'won') {
          soundEngine.playWin();
          setAnnouncement(
            `${res.state.winner === 'P1' ? 'Player 1' : matchMode === 'ai' ? 'Computer' : 'Player 2'} wins!`,
          );
          if (!winRecordedTurnRef.current) {
            winRecordedTurnRef.current = true;
            const humanWon =
              matchMode === 'local' ||
              (matchMode === 'ai' && res.state.winner === 'P1');
            const prevWins = profile.wins;
            const nextWins = humanWon ? prevWins + 1 : prevWins;
            if (humanWon) {
              setNewlyUnlocked(getNewlyUnlockedObjects(prevWins, nextWins));
            }
            updateProfile((p) => ({
              ...p,
              wins: nextWins,
              matchesPlayed: p.matchesPlayed + 1,
            }));
          }
        } else if (res.state.status === 'draw') {
          soundEngine.playDraw();
          setAnnouncement('Match ended in a draw.');
          if (!winRecordedTurnRef.current) {
            winRecordedTurnRef.current = true;
            updateProfile((p) => ({
              ...p,
              matchesPlayed: p.matchesPlayed + 1,
            }));
          }
        } else {
          const nextP =
            res.state.currentPlayer === 'P1'
              ? 'Player 1'
              : matchMode === 'ai'
                ? 'Computer'
                : 'Player 2';
          const nextPhase = getTurnPhase(res.state);
          setAnnouncement(
            `${nextP} turn. ${nextPhase === 'placement' ? 'Place a mark' : 'Slide a mark'}.`,
          );
        }

        return res.state;
      });
      setSelectedCell(null);
      setTurnSeconds(TURN_TIMER_SECONDS);
    },
    [p1Object, p2Object, matchMode, profile.wins, updateProfile],
  );

  // Sync RoomSnapshot updates from Socket.IO
  const handleRoomSnapshot = useCallback(
    (snap: RoomSnapshot, mySlot: PlayerId | null) => {
      setRoomSnapshot(snap);
      if (snap.chatHistory && snap.chatHistory.length > 0) {
        setChatMessages((prev) => mergeChatHistory(prev, snap.chatHistory));
      }
      if (snap.players.P1?.lockedObject) {
        setP1Object(snap.players.P1.lockedObject);
      }
      if (snap.players.P2?.lockedObject) {
        setP2Object(snap.players.P2.lockedObject);
      }

      if (snap.stage === 'waiting') {
        setFriendRoomCode(snap.code);
        setScreen('menu');
      } else if (snap.stage === 'selecting') {
        setFriendRoomCode(null);
        setCasualSearching(false);
        setNewlyUnlocked([]);
        winRecordedTurnRef.current = false;
        setScreen('select');
      } else if (snap.stage === 'versus') {
        setScreen('versus');
      } else if (snap.stage === 'playing' || snap.stage === 'finished') {
        setScreen('playing');
        if (snap.gameState) {
          setGameState((prev) => {
            // Trigger sound if turn incremented
            if (!prev || snap.gameState!.turnCount > prev.turnCount) {
              const lm = snap.gameState!.lastMove;
              if (lm) {
                const obj =
                  lm.player === 'P1'
                    ? snap.players.P1?.lockedObject ?? 'eraser'
                    : snap.players.P2?.lockedObject ?? 'pen_cap';
                if (lm.intent.type === 'place') {
                  soundEngine.playObjectAction(obj, 'place');
                } else if (lm.intent.type === 'move') {
                  soundEngine.playObjectAction(obj, 'slide');
                }
              }
              if (snap.lastShift) {
                window.setTimeout(() => soundEngine.playShiftBoard(), 140);
              }
              if (snap.gameState!.status === 'won') {
                soundEngine.playWin();
                if (!winRecordedTurnRef.current) {
                  winRecordedTurnRef.current = true;
                  const wonOnline = Boolean(
                    mySlot && snap.gameState!.winner === mySlot,
                  );
                  const prevWins = profile.wins;
                  const nextWins = wonOnline ? prevWins + 1 : prevWins;
                  if (wonOnline) {
                    setNewlyUnlocked(
                      getNewlyUnlockedObjects(prevWins, nextWins),
                    );
                  }
                  updateProfile((p) => ({
                    ...p,
                    wins: nextWins,
                    matchesPlayed: p.matchesPlayed + 1,
                  }));
                }
              } else if (snap.gameState!.status === 'draw') {
                soundEngine.playDraw();
                if (!winRecordedTurnRef.current) {
                  winRecordedTurnRef.current = true;
                  updateProfile((p) => ({
                    ...p,
                    matchesPlayed: p.matchesPlayed + 1,
                  }));
                }
              }
            }
            return snap.gameState;
          });
          setSelectedCell(null);
        }
      }
    },
    [profile.wins, updateProfile],
  );

  const ensureSocketConnected = useCallback(async (): Promise<GameSocket | null> => {
    setNetworkError(null);
    if (socketRef.current?.connected) return socketRef.current;

    const ok = await wakeServer(setServerWaking);
    if (!ok) {
      setNetworkError('Could not reach the game server. Please try again.');
      return null;
    }

    if (socketRef.current) {
      socketRef.current.disconnect();
    }

    const socket = createGameSocket();
    socketRef.current = socket;

    socket.on('room:state', (snap) => {
      handleRoomSnapshot(snap, onlineSlot);
    });

    socket.on('casual:matched', (payload) => {
      sessionTokenRef.current = payload.sessionToken;
      setOnlineSlot(payload.slot);
      setMatchMode('casual');
      setCasualSearching(false);
      setChatMessages(payload.snapshot.chatHistory ?? []);
      setChatError(null);
      setChatSending(false);
      handleRoomSnapshot(payload.snapshot, payload.slot);
    });

    socket.on('chat:message', (message) => {
      setChatMessages((prev) => mergeChatMessage(prev, message));
    });

    socket.on('room:error', ({ message }) => {
      setNetworkError(message);
    });

    await new Promise<void>((resolve) => {
      if (socket.connected) resolve();
      else socket.once('connect', () => resolve());
    });

    return socket;
  }, [handleRoomSnapshot, onlineSlot]);

  // Keep room:state listener bound to latest onlineSlot
  useEffect(() => {
    const sock = socketRef.current;
    if (!sock) return;
    sock.off('room:state');
    sock.on('room:state', (snap) => {
      handleRoomSnapshot(snap, onlineSlot);
    });
  }, [onlineSlot, handleRoomSnapshot]);

  // Clean up socket on unmount
  useEffect(() => {
    return () => {
      socketRef.current?.disconnect();
    };
  }, []);

  // Local & AI Select Countdown Timer
  const handleLockInLocalRef = useRef<(overrideObj?: DeskObjectId) => void>(() => {});

  useEffect(() => {
    if (screen !== 'select') return;

    if (matchMode === 'friend' || matchMode === 'casual') {
      const id = window.setInterval(() => {
        if (!roomSnapshot?.selectDeadlineMs) return;
        const rem = Math.max(
          0,
          Math.ceil((roomSnapshot.selectDeadlineMs - Date.now()) / 1000),
        );
        setSelectSeconds(rem);
      }, 250);
      return () => window.clearInterval(id);
    }

    const id = window.setInterval(() => {
      setSelectSeconds((prev) => {
        if (prev <= 1) {
          // Auto-assign random free unlocked object
          const taken = selectSlot === 'P2' ? p1Object : null;
          const free = unlockedIds.filter((o) => o !== taken);
          const pick =
            free[Math.floor(Math.random() * free.length)] ?? DESK_OBJECTS[0].id;
          handleLockInLocalRef.current(pick);
          return SELECT_TIMER_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(id);
  }, [
    screen,
    matchMode,
    roomSnapshot?.selectDeadlineMs,
    selectSlot,
    p1Object,
    unlockedIds,
  ]);

  // Match Turn Timer & Online Opponent Disconnect Timer
  useEffect(() => {
    if (screen !== 'playing' || !gameState) return;

    if (matchMode === 'friend' || matchMode === 'casual') {
      const id = window.setInterval(() => {
        if (roomSnapshot?.turnDeadlineMs) {
          const rem = Math.max(
            0,
            Math.ceil((roomSnapshot.turnDeadlineMs - Date.now()) / 1000),
          );
          setTurnSeconds(rem);
        }
        const oppSlot: PlayerId = onlineSlot === 'P1' ? 'P2' : 'P1';
        const opp = roomSnapshot?.players[oppSlot];
        if (opp && !opp.connected && opp.disconnectDeadlineMs) {
          const dRem = Math.max(
            0,
            Math.ceil((opp.disconnectDeadlineMs - Date.now()) / 1000),
          );
          setOppDisconnectSec(dRem);
        } else {
          setOppDisconnectSec(null);
        }
      }, 250);
      return () => window.clearInterval(id);
    }

    if (gameState.status !== 'playing') return;

    const id = window.setInterval(() => {
      setTurnSeconds((prev) => {
        if (prev <= 1) {
          commitLocalMove({ type: 'skip' });
          return TURN_TIMER_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(id);
  }, [
    screen,
    matchMode,
    gameState,
    roomSnapshot,
    onlineSlot,
    commitLocalMove,
  ]);

  // AI Turn Execution
  useEffect(() => {
    if (
      screen !== 'playing' ||
      matchMode !== 'ai' ||
      !gameState ||
      gameState.status !== 'playing' ||
      gameState.currentPlayer !== 'P2'
    ) {
      return;
    }

    const delay = profile.reducedMotion ? 160 : 420;
    const timer = window.setTimeout(() => {
      const move = pickAiMove(gameState, aiDifficulty);
      if (move) {
        commitLocalMove(move);
      }
    }, delay);

    return () => window.clearTimeout(timer);
  }, [
    screen,
    matchMode,
    gameState,
    aiDifficulty,
    profile.reducedMotion,
    commitLocalMove,
  ]);

  const matchRulesOverrideRef = useRef<RulesConfig | null>(null);

  // Start flow handlers
  const beginLocalMatchSelect = (presetObject?: DeskObjectId) => {
    soundEngine.playUiTick();
    matchRulesOverrideRef.current = null;
    setMatchMode('local');
    setChatMessages([]);
    setChatError(null);
    setChatSending(false);
    setSelectSlot('P1');
    const chosen = presetObject && unlockedIds.includes(presetObject) ? presetObject : 'eraser';
    setP1Object(chosen);
    setP2Object(chosen === 'pen_cap' ? 'eraser' : 'pen_cap');
    setSelectSeconds(SELECT_TIMER_SECONDS);
    setNewlyUnlocked([]);
    winRecordedTurnRef.current = false;
    setScreen('select');
  };

  const beginAiMatchSelect = (
    difficulty: AiDifficulty,
    overrideRules?: RulesConfig,
  ) => {
    soundEngine.playUiTick();
    matchRulesOverrideRef.current = overrideRules ?? null;
    setMatchMode('ai');
    setChatMessages([]);
    setChatError(null);
    setChatSending(false);
    setAiDifficulty(difficulty);
    setSelectSlot('P1');
    setP1Object('eraser');
    setP2Object('pen_cap');
    setSelectSeconds(SELECT_TIMER_SECONDS);
    setNewlyUnlocked([]);
    winRecordedTurnRef.current = false;
    setScreen('select');
  };

  const launchVersusThenPlay = (chosenP1: DeskObjectId, chosenP2: DeskObjectId) => {
    setP1Object(chosenP1);
    setP2Object(chosenP2);
    setScreen('versus');
    const activeRules = matchRulesOverrideRef.current ?? profile.rulesConfig;
    window.setTimeout(() => {
      const fresh = createInitialState(activeRules, 'P1');
      setGameState(fresh);
      setSelectedCell(null);
      setTurnSeconds(TURN_TIMER_SECONDS);
      setScreen('playing');
      setAnnouncement('Match started. Player 1 turn. Place a mark.');
    }, profile.reducedMotion ? 600 : 2100);
  };

  const handleLockInLocal = (overrideObj?: DeskObjectId) => {
    soundEngine.playLockIn();
    if (selectSlot === 'P1') {
      const chosenP1 = overrideObj ?? p1Object;
      setP1Object(chosenP1);
      if (matchMode === 'ai') {
        const aiPool = DESK_OBJECTS.filter((o) => o.id !== chosenP1);
        const aiPick =
          aiPool[Math.floor(Math.random() * aiPool.length)]?.id ?? 'pen_cap';
        launchVersusThenPlay(chosenP1, aiPick);
      } else {
        // P2 picks next in Local Pass-and-Play
        const nextDefault =
          unlockedIds.find((id) => id !== chosenP1) ?? 'pen_cap';
        setP2Object(nextDefault);
        setSelectSlot('P2');
        setSelectSeconds(SELECT_TIMER_SECONDS);
      }
    } else {
      const chosenP2 = overrideObj ?? p2Object;
      launchVersusThenPlay(p1Object, chosenP2);
    }
  };
  handleLockInLocalRef.current = handleLockInLocal;

  // Online room handlers
  const handleCreateFriendRoom = async () => {
    const sock = await ensureSocketConnected();
    if (!sock) return;
    sock.emit(
      'room:create',
      {
        playerName: profile.playerName,
        config: profile.rulesConfig,
        unlockedObjects: unlockedIds,
      },
      (res) => {
        if (!res.ok) {
          setNetworkError(res.error);
          return;
        }
        sessionTokenRef.current = res.sessionToken;
        setOnlineSlot(res.slot);
        setMatchMode('friend');
        setFriendRoomCode(res.roomCode);
        setRoomSnapshot(res.snapshot);
        setChatMessages(res.snapshot.chatHistory ?? []);
        setChatError(null);
        setChatSending(false);
      },
    );
  };

  const handleJoinFriendRoom = async (code: string) => {
    const sock = await ensureSocketConnected();
    if (!sock) return;
    sock.emit(
      'room:join',
      {
        roomCode: code,
        playerName: profile.playerName,
        sessionToken: sessionTokenRef.current ?? undefined,
        unlockedObjects: unlockedIds,
      },
      (res) => {
        if (!res.ok) {
          setNetworkError(res.error);
          return;
        }
        sessionTokenRef.current = res.sessionToken;
        setOnlineSlot(res.slot);
        setMatchMode('friend');
        setChatMessages(res.snapshot.chatHistory ?? []);
        setChatError(null);
        setChatSending(false);
        handleRoomSnapshot(res.snapshot, res.slot);
      },
    );
  };

  const handleStartCasual = async () => {
    const sock = await ensureSocketConnected();
    if (!sock) return;
    setCasualSearching(true);
    sock.emit(
      'casual:enqueue',
      {
        playerName: profile.playerName,
        unlockedObjects: unlockedIds,
      },
      (res) => {
        if (!res.ok) {
          setCasualSearching(false);
          setNetworkError(res.error);
          return;
        }
        if (!res.queued && res.match) {
          sessionTokenRef.current = res.match.sessionToken;
          setOnlineSlot(res.match.slot);
          setMatchMode('casual');
          setCasualSearching(false);
          setChatMessages(res.match.snapshot.chatHistory ?? []);
          setChatError(null);
          setChatSending(false);
          handleRoomSnapshot(res.match.snapshot, res.match.slot);
        }
      },
    );
  };

  const handleSendChat = useCallback((rawText: string) => {
    const sock = socketRef.current;
    const text = rawText.trim();
    if (!sock || !sock.connected || !text) return;
    setChatSending(true);
    setChatError(null);
    sock.emit('chat:send', { text }, (res) => {
      setChatSending(false);
      if (!res.ok) {
        setChatError(res.error);
        return;
      }
      setChatMessages((prev) => mergeChatMessage(prev, res.message));
    });
  }, []);

  const handleExitToMenu = useCallback(() => {
    if (matchMode === 'friend' || matchMode === 'casual') {
      socketRef.current?.emit('room:leave');
    }
    setFriendRoomCode(null);
    setCasualSearching(false);
    setRoomSnapshot(null);
    setOnlineSlot(null);
    setGameState(null);
    setSelectedCell(null);
    setKeyboardCursor(null);
    setChatMessages([]);
    setChatError(null);
    setChatSending(false);
    setScreen('menu');
  }, [matchMode]);

  const isOnline = matchMode === 'friend' || matchMode === 'casual';
  const isMyTurn = useMemo(() => {
    if (!gameState || gameState.status !== 'playing') return false;
    if (matchMode === 'local') return true;
    if (matchMode === 'ai') return gameState.currentPlayer === 'P1';
    return onlineSlot === gameState.currentPlayer;
  }, [gameState, matchMode, onlineSlot]);

  // Compute valid targets, selectable pieces & blocked placement cells for board highlighting
  const { validTargetCells, selectablePieceCells, blockedPlacementCells } =
    useMemo(() => {
      if (!gameState || gameState.status !== 'playing' || !isMyTurn) {
        return {
          validTargetCells: [] as CellIndex[],
          selectablePieceCells: [] as CellIndex[],
          blockedPlacementCells: [] as CellIndex[],
        };
      }

      const phase = getTurnPhase(gameState);
      if (phase === 'placement') {
        const empties: CellIndex[] = [];
        const blocked: CellIndex[] = [];
        for (let i = 0; i < 9; i++) {
          const cell = i as CellIndex;
          if (gameState.board[cell] === null) {
            if (
              gameState.config.noWinOnPlacement &&
              wouldPlacementConnectThree(
                gameState.board,
                gameState.currentPlayer,
                cell,
                gameState.config,
              )
            ) {
              blocked.push(cell);
            } else {
              empties.push(cell);
            }
          }
        }
        return {
          validTargetCells: empties,
          selectablePieceCells: [],
          blockedPlacementCells: blocked,
        };
      }

      const mine: CellIndex[] = [];
      for (let i = 0; i < 9; i++) {
        if (gameState.board[i]?.owner === gameState.currentPlayer) {
          mine.push(i as CellIndex);
        }
      }

      if (selectedCell !== null) {
        const adj = getAdjacentCells(
          selectedCell,
          gameState.config.adjacency,
        ).filter((c) => gameState.board[c] === null);
        return {
          validTargetCells: adj,
          selectablePieceCells: mine,
          blockedPlacementCells: [],
        };
      }

      return {
        validTargetCells: [],
        selectablePieceCells: mine,
        blockedPlacementCells: [],
      };
    }, [gameState, isMyTurn, selectedCell]);

  const showBlockedNotice = useCallback((message: string) => {
    setBlockedNotice(message);
    setAnnouncement(message);
    if (blockedTimerRef.current !== null) {
      window.clearTimeout(blockedTimerRef.current);
    }
    blockedTimerRef.current = window.setTimeout(() => {
      setBlockedNotice(null);
      blockedTimerRef.current = null;
    }, 2400);
  }, []);

  const submitIntent = useCallback(
    (intent: MoveIntent) => {
      setBlockedNotice(null);
      if (isOnline) {
        socketRef.current?.emit('game:move', { intent }, (res) => {
          if (res && !res.ok) {
            setNetworkError(res.error);
          }
        });
        setSelectedCell(null);
      } else {
        commitLocalMove(intent);
      }
    },
    [isOnline, commitLocalMove],
  );

  const handleCellClick = useCallback(
    (cell: CellIndex) => {
      if (!gameState || gameState.status !== 'playing' || !isMyTurn) return;
      const phase = getTurnPhase(gameState);

      if (phase === 'placement') {
        if (gameState.board[cell] === null) {
          const check = validateMove(gameState, { type: 'place', to: cell });
          if (!check.valid) {
            soundEngine.playUiTick();
            showBlockedNotice(check.reason);
            return;
          }
          submitIntent({ type: 'place', to: cell });
        }
        return;
      }

      // Movement phase
      const occupant = gameState.board[cell];
      if (occupant && occupant.owner === gameState.currentPlayer) {
        soundEngine.playUiTick();
        setSelectedCell((prev) => (prev === cell ? null : cell));
        return;
      }

      if (selectedCell !== null && validTargetCells.includes(cell)) {
        submitIntent({ type: 'move', from: selectedCell, to: cell });
      }
    },
    [
      gameState,
      isMyTurn,
      selectedCell,
      validTargetCells,
      submitIntent,
      showBlockedNotice,
    ],
  );

  // Global Keyboard Accessibility (Arrows + Enter to play, V top view, M mute, Esc menu)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }

      if (e.key === 'm' || e.key === 'M') {
        updateProfile((p) => ({ ...p, soundMuted: !p.soundMuted }));
        return;
      }

      if (screen === 'menu' && (e.key === 'Enter' || e.key === ' ')) {
        if (document.activeElement === document.body) {
          e.preventDefault();
          beginLocalMatchSelect();
        }
        return;
      }

      if (screen !== 'playing' || !gameState) return;

      if (e.key === 'v' || e.key === 'V') {
        setCameraView((v) => (v === 'angled' ? 'top' : 'angled'));
        return;
      }

      if (e.key === 'Escape') {
        handleExitToMenu();
        return;
      }

      const moveCursor = (dr: number, dc: number) => {
        setKeyboardCursor((prev) => {
          const curr = prev ?? 4;
          const { row, col } = getCellRowCol(curr);
          const nr = (row + dr + 3) % 3;
          const nc = (col + dc + 3) % 3;
          return getCellFromRowCol(nr, nc) ?? 4;
        });
      };

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        moveCursor(-1, 0);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        moveCursor(1, 0);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        moveCursor(0, -1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        moveCursor(0, 1);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (gameState.status !== 'playing') return;
        const target = keyboardCursor ?? 4;
        handleCellClick(target);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    screen,
    gameState,
    keyboardCursor,
    handleCellClick,
    handleExitToMenu,
    updateProfile,
  ]);

  const p1DisplayName = isOnline
    ? roomSnapshot?.players.P1?.name ?? 'Player 1'
    : matchMode === 'ai'
      ? profile.playerName
      : 'Player 1';
  const p2DisplayName = isOnline
    ? roomSnapshot?.players.P2?.name ?? 'Player 2'
    : matchMode === 'ai'
      ? `Bot (${aiDifficulty})`
      : 'Player 2';

  const activeSelectPreview =
    isOnline && onlineSlot
      ? roomSnapshot?.players[onlineSlot]?.hoveredObject ?? 'eraser'
      : selectSlot === 'P1'
        ? p1Object
        : p2Object;

  const activeSelectLocked =
    isOnline && onlineSlot
      ? Boolean(roomSnapshot?.players[onlineSlot]?.lockedObject)
      : false;

  const oppSlot: PlayerId = isOnline
    ? onlineSlot === 'P1'
      ? 'P2'
      : 'P1'
    : selectSlot === 'P1'
      ? 'P2'
      : 'P1';

  const oppHoveredObj = isOnline
    ? roomSnapshot?.players[oppSlot]?.hoveredObject ?? null
    : null;
  const oppLockedObj = isOnline
    ? roomSnapshot?.players[oppSlot]?.lockedObject ?? null
    : selectSlot === 'P2'
      ? p1Object
      : null;

  const playerObjects = useMemo(
    () => ({ P1: p1Object, P2: p2Object }),
    [p1Object, p2Object],
  );

  const boardSceneMode: 'showcase' | 'backdrop' | 'match' =
    screen === 'playing'
      ? 'match'
      : screen === 'menu' &&
          !menuSubPanelOpen &&
          !showAuthModal &&
          authMode !== null
        ? 'showcase'
        : 'backdrop';

  return (
    <MotionConfig reducedMotion={profile.reducedMotion ? 'always' : 'user'}>
      <div className="relative w-full h-full bg-[#110d0a] overflow-hidden">
        {/* Persistent 3D Classroom School Desk Scene */}
        <BoardScene
          mode={boardSceneMode}
          theme={profile.theme}
          cameraView={cameraView}
          reducedMotion={profile.reducedMotion}
          gameState={gameState}
          playerObjects={playerObjects}
          selectedCell={selectedCell}
          validTargetCells={validTargetCells}
          selectablePieceCells={selectablePieceCells}
          blockedPlacementCells={blockedPlacementCells}
          keyboardCursor={keyboardCursor}
          interactive={screen === 'playing' && isMyTurn}
          onCellClick={handleCellClick}
        />

        {screen === 'menu' && (
            <HomeMenu
              key="home-menu"
              playerName={profile.playerName}
              avatarId={profile.avatarId}
              wins={profile.wins}
              matchesPlayed={profile.matchesPlayed}
              unlockedIds={unlockedIds}
              theme={profile.theme}
              rulesConfig={profile.rulesConfig}
              soundMuted={profile.soundMuted}
              reducedMotion={profile.reducedMotion}
              highContrast={profile.highContrast}
              friendRoomCode={friendRoomCode}
              casualSearching={casualSearching}
              networkError={networkError}
              initialJoinCode={initialQuery.room}
              onUpdateName={(name) =>
                updateProfile((p) => ({ ...p, playerName: name }))
              }
              onUpdateAvatar={(avatarId) =>
                updateProfile((p) => ({ ...p, avatarId }))
              }
              onUpdateTheme={(theme: BoardThemeId) => {
                soundEngine.playUiTick();
                updateProfile((p) => ({ ...p, theme }));
              }}
              onUpdateRules={(rulesConfig: RulesConfig) =>
                updateProfile((p) => ({ ...p, rulesConfig }))
              }
              onToggleSound={() =>
                updateProfile((p) => ({ ...p, soundMuted: !p.soundMuted }))
              }
              onToggleReducedMotion={() =>
                updateProfile((p) => ({ ...p, reducedMotion: !p.reducedMotion }))
              }
              onToggleHighContrast={() =>
                updateProfile((p) => ({ ...p, highContrast: !p.highContrast }))
              }
              onStartLocal={beginLocalMatchSelect}
              onStartAi={beginAiMatchSelect}
              onCreateFriendRoom={handleCreateFriendRoom}
              onJoinFriendRoom={handleJoinFriendRoom}
              onCancelFriendRoom={handleExitToMenu}
              onStartCasual={handleStartCasual}
              onCancelCasual={() => {
                socketRef.current?.emit('casual:cancel');
                setCasualSearching(false);
              }}
              authMode={authMode === 'google' ? 'google' : 'guest'}
              googleEmail={firebaseUser?.email ?? null}
              authBusy={authBusy}
              authError={authError}
              showRedirectFallback={showRedirectFallback}
              showInlineGoogleFallback={showInlineGoogleFallback}
              onGoogleLogin={handleGoogleLogin}
              onGoogleRedirectLogin={handleGoogleRedirectLogin}
              onGoogleIdToken={handleGoogleIdToken}
              onSignOut={handleSignOut}
              onSubPanelActiveChange={setMenuSubPanelOpen}
              onSwitchLoginMode={() => {
                setAuthError(null);
                setShowRedirectFallback(false);
                setShowInlineGoogleFallback(false);
                setShowAuthModal(true);
              }}
            />
          )}

          {screen === 'menu' &&
            authReady &&
            !initialQuery.autostart &&
            (authMode === null || showAuthModal) && (
              <AuthGateModal
                busy={authBusy}
                error={authError}
                authMode={authMode}
                googleEmail={firebaseUser?.email ?? null}
                googleName={firebaseUser?.displayName ?? null}
                canDismissToGuest={authMode === 'guest'}
                showRedirectFallback={showRedirectFallback}
                showInlineGoogleFallback={showInlineGoogleFallback}
                onGoogleLogin={handleGoogleLogin}
                onGoogleRedirectLogin={handleGoogleRedirectLogin}
                onGoogleIdToken={handleGoogleIdToken}
                onGuestLogin={handleGuestLogin}
                onSignOut={handleSignOut}
                onClose={() => {
                  setAuthBusy(false);
                  setAuthError(null);
                  setShowRedirectFallback(false);
                  setShowInlineGoogleFallback(false);
                  setShowAuthModal(false);
                }}
              />
            )}

          {screen === 'select' && (
            <ObjectSelectScreen
              key="object-select"
              activeSlot={isOnline && onlineSlot ? onlineSlot : selectSlot}
              activePlayerName={
                isOnline && onlineSlot
                  ? roomSnapshot?.players[onlineSlot]?.name ?? 'You'
                  : selectSlot === 'P1'
                    ? p1DisplayName
                    : p2DisplayName
              }
              opponentName={
                isOnline
                  ? roomSnapshot?.players[oppSlot]?.name ?? 'Opponent'
                  : selectSlot === 'P1'
                    ? p2DisplayName
                    : p1DisplayName
              }
              selectedObject={activeSelectPreview}
              isLocked={activeSelectLocked}
              opponentHovered={oppHoveredObj}
              opponentLocked={oppLockedObj}
              unlockedIds={unlockedIds}
              secondsLeft={selectSeconds}
              reducedMotion={profile.reducedMotion}
              isOnline={isOnline}
              chatMessages={chatMessages}
              chatSending={chatSending}
              chatError={chatError}
              onSendChat={handleSendChat}
              onSelectPreview={(objId) => {
                soundEngine.playUiTick();
                if (isOnline) {
                  socketRef.current?.emit('select:hover', { objectId: objId });
                } else if (selectSlot === 'P1') {
                  setP1Object(objId);
                } else {
                  setP2Object(objId);
                }
              }}
              onLockIn={() => {
                if (isOnline) {
                  soundEngine.playLockIn();
                  socketRef.current?.emit('select:lock', {
                    objectId: activeSelectPreview,
                  });
                } else {
                  handleLockInLocal();
                }
              }}
              onCancel={handleExitToMenu}
            />
          )}

          {screen === 'versus' && (
            <VersusScreen
              key="versus-screen"
              p1Name={p1DisplayName}
              p2Name={p2DisplayName}
              p1Object={p1Object}
              p2Object={p2Object}
              p1AvatarId={profile.avatarId}
              p2AvatarId={matchMode === 'ai' ? 'pinky' : 'kabir'}
              reducedMotion={profile.reducedMotion}
            />
          )}

          {screen === 'playing' && gameState && (
            <MatchHud
              key="match-hud"
              gameState={gameState}
              p1Name={p1DisplayName}
              p2Name={p2DisplayName}
              p1Object={p1Object}
              p2Object={p2Object}
              localSlot={isOnline ? onlineSlot : matchMode === 'ai' ? 'P1' : null}
              isMyTurn={isMyTurn}
              secondsLeft={turnSeconds}
              theme={profile.theme}
              cameraView={cameraView}
              soundMuted={profile.soundMuted}
              opponentDisconnectedSeconds={oppDisconnectSec}
              newlyUnlocked={newlyUnlocked}
              rematchVoted={
                Boolean(onlineSlot && roomSnapshot?.rematchVotes.includes(onlineSlot))
              }
              opponentRematchVoted={
                Boolean(
                  onlineSlot &&
                    roomSnapshot?.rematchVotes.includes(
                      onlineSlot === 'P1' ? 'P2' : 'P1',
                    ),
                )
              }
              isOnline={isOnline}
              announcement={announcement}
              blockedNotice={blockedNotice}
              reducedMotion={profile.reducedMotion}
              chatMessages={chatMessages}
              chatSending={chatSending}
              chatError={chatError}
              onSendChat={handleSendChat}
              onChangeTheme={(theme: BoardThemeId) => {
                soundEngine.playUiTick();
                updateProfile((p) => ({ ...p, theme }));
              }}
              onToggleCamera={() => {
                soundEngine.playUiTick();
                setCameraView((v) => (v === 'angled' ? 'top' : 'angled'));
              }}
              onToggleSound={() =>
                updateProfile((p) => ({ ...p, soundMuted: !p.soundMuted }))
              }
              onSkipTurn={() => {
                if (isMyTurn && gameState.status === 'playing') {
                  submitIntent({ type: 'skip' });
                }
              }}
              onRematch={() => {
                setNewlyUnlocked([]);
                winRecordedTurnRef.current = false;
                if (isOnline) {
                  socketRef.current?.emit('game:rematch');
                } else if (matchMode === 'ai') {
                  beginAiMatchSelect(aiDifficulty);
                } else {
                  beginLocalMatchSelect();
                }
              }}
              onExitToMenu={handleExitToMenu}
            />
          )}

        <ServerWakeOverlay
          visible={serverWaking}
          onCancel={() => setServerWaking(false)}
        />

        <OfflineIndicator />
      </div>
    </MotionConfig>
  );
}
