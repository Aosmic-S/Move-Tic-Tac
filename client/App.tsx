import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig } from 'motion/react';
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
import { MatchHud } from './components/MatchHud';
import { ObjectSelectScreen } from './components/ObjectSelectScreen';
import { ServerWakeOverlay } from './components/ServerWakeOverlay';
import { VersusScreen } from './components/VersusScreen';
import { createGameSocket, wakeServer } from './network/socketClient';
import type { GameSocket } from './network/socketClient';
import { BoardScene } from './three/BoardScene';
import {
  getNewlyUnlockedObjects,
  getUnlockedObjectIds,
  loadProfile,
  saveProfile,
} from './utils/storage';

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

  const socketRef = useRef<GameSocket | null>(null);
  const sessionTokenRef = useRef<string | null>(null);
  const winRecordedTurnRef = useRef<boolean>(false);
  const blockedTimerRef = useRef<number | null>(null);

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

  // Handle ?autostart=1 and ?room=XXXXXX on initial load
  const initialQuery = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return {
      autostart: params.get('autostart') === '1',
      room: params.get('room')?.trim().toUpperCase() || '',
    };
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
          const humanWon =
            matchMode === 'local' ||
            (matchMode === 'ai' && res.state.winner === 'P1');
          if (humanWon && !winRecordedTurnRef.current) {
            winRecordedTurnRef.current = true;
            const prevWins = profile.wins;
            const nextWins = prevWins + 1;
            const unlockedNow = getNewlyUnlockedObjects(prevWins, nextWins);
            setNewlyUnlocked(unlockedNow);
            updateProfile((p) => ({
              ...p,
              wins: nextWins,
              matchesPlayed: p.matchesPlayed + 1,
            }));
          }
        } else if (res.state.status === 'draw') {
          soundEngine.playDraw();
          setAnnouncement('Match ended in a draw.');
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
                if (
                  mySlot &&
                  snap.gameState!.winner === mySlot &&
                  !winRecordedTurnRef.current
                ) {
                  winRecordedTurnRef.current = true;
                  const prevWins = profile.wins;
                  const nextWins = prevWins + 1;
                  setNewlyUnlocked(getNewlyUnlockedObjects(prevWins, nextWins));
                  updateProfile((p) => ({
                    ...p,
                    wins: nextWins,
                    matchesPlayed: p.matchesPlayed + 1,
                  }));
                }
              } else if (snap.gameState!.status === 'draw') {
                soundEngine.playDraw();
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
      handleRoomSnapshot(payload.snapshot, payload.slot);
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
          handleLockInLocal(pick);
          return SELECT_TIMER_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(id);
  });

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

  // Start flow handlers
  const beginLocalMatchSelect = () => {
    soundEngine.playUiTick();
    setMatchMode('local');
    setSelectSlot('P1');
    setP1Object('eraser');
    setP2Object('pen_cap');
    setSelectSeconds(SELECT_TIMER_SECONDS);
    setNewlyUnlocked([]);
    winRecordedTurnRef.current = false;
    setScreen('select');
  };

  const beginAiMatchSelect = (difficulty: AiDifficulty) => {
    soundEngine.playUiTick();
    setMatchMode('ai');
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
    window.setTimeout(() => {
      const fresh = createInitialState(profile.rulesConfig, 'P1');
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
          handleRoomSnapshot(res.match.snapshot, res.match.slot);
        }
      },
    );
  };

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

  return (
    <MotionConfig reducedMotion={profile.reducedMotion ? 'always' : 'user'}>
      <div className="relative w-full h-full bg-[#171e2d] overflow-hidden">
        {/* Persistent 3D Tabletop Canvas + Illustrated Horizon Backdrop */}
        <BoardScene
          mode={
            screen === 'menu'
              ? 'showcase'
              : screen === 'playing'
                ? 'match'
                : 'backdrop'
          }
          theme={profile.theme}
          cameraView={cameraView}
          reducedMotion={profile.reducedMotion}
          gameState={gameState}
          playerObjects={{ P1: p1Object, P2: p2Object }}
          selectedCell={selectedCell}
          validTargetCells={validTargetCells}
          selectablePieceCells={selectablePieceCells}
          blockedPlacementCells={blockedPlacementCells}
          keyboardCursor={keyboardCursor}
          interactive={screen === 'playing' && isMyTurn}
          onCellClick={handleCellClick}
        />

        <AnimatePresence mode="wait">
          {screen === 'menu' && (
            <HomeMenu
              key="home-menu"
              playerName={profile.playerName}
              wins={profile.wins}
              unlockedCount={unlockedIds.length}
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
        </AnimatePresence>

        <ServerWakeOverlay
          visible={serverWaking}
          onCancel={() => setServerWaking(false)}
        />
      </div>
    </MotionConfig>
  );
}
