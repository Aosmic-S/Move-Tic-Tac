import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Check,
  Copy,
  Eye,
  Globe,
  Lock,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { BOARD_THEMES, DESK_OBJECTS } from '../../shared';
import type {
  AiDifficulty,
  BoardThemeId,
  DeskObjectId,
  PlayerId,
  RulesConfig,
} from '../../shared';
import { ObjectTurntableCanvas } from '../three/ObjectTurntableCanvas';
import {
  BENCH_RANKS,
  getBenchRank,
  type StudentAvatarId,
} from '../utils/storage';
import { BrandLogo } from './BrandLogo';
import { GoogleDirectSignInButton } from './GoogleDirectSignInButton';
import { STUDENT_AVATARS, StudentAvatar } from './StudentAvatar';
import { PWAInstallButton } from './PWAInstallButton';
import { useOnlineStatus } from '../utils/useOnlineStatus';

interface HomeMenuProps {
  playerName: string;
  avatarId: StudentAvatarId;
  wins: number;
  matchesPlayed: number;
  unlockedIds: DeskObjectId[];
  theme: BoardThemeId;
  rulesConfig: RulesConfig;
  soundMuted: boolean;
  reducedMotion: boolean;
  highContrast: boolean;
  friendRoomCode: string | null;
  casualSearching: boolean;
  networkError: string | null;
  initialJoinCode?: string;
  onUpdateName: (name: string) => void;
  onUpdateAvatar: (avatarId: StudentAvatarId) => void;
  onUpdateTheme: (theme: BoardThemeId) => void;
  onUpdateRules: (config: RulesConfig) => void;
  onToggleSound: () => void;
  onToggleReducedMotion: () => void;
  onToggleHighContrast: () => void;
  onStartLocal: (presetObject?: DeskObjectId) => void;
  onStartAi: (difficulty: AiDifficulty, overrideRules?: RulesConfig) => void;
  onCreateFriendRoom: () => void;
  onJoinFriendRoom: (code: string) => void;
  onCancelFriendRoom: () => void;
  onStartCasual: () => void;
  onCancelCasual: () => void;
  authMode: 'google' | 'guest';
  googleEmail: string | null;
  authBusy: boolean;
  authError: string | null;
  showRedirectFallback?: boolean;
  showInlineGoogleFallback?: boolean;
  onGoogleLogin: () => void;
  onGoogleRedirectLogin?: () => void;
  onGoogleIdToken?: (idToken: string) => void;
  onSignOut: () => void;
  onSwitchLoginMode: () => void;
  onSubPanelActiveChange?: (active: boolean) => void;
}

type SubPanel =
  | 'none'
  | 'profile'
  | 'drawer'
  | 'ai'
  | 'friend'
  | 'settings';

const AI_DIFFICULTIES: readonly {
  id: AiDifficulty;
  name: string;
  tagline: string;
  description: string;
}[] = [
  {
    id: 'easy',
    name: 'Daydreamer',
    tagline: 'Casual Backbencher',
    description: 'Relaxes during class. Misses obvious line traps and allows easy counters.',
  },
  {
    id: 'medium',
    name: 'Classmate',
    tagline: 'Solid Tactician',
    description: 'Pays attention in class. Blocks straight winning lines and takes open diagonals.',
  },
  {
    id: 'hard',
    name: 'Class Prefect',
    tagline: 'Sharp Strategist',
    description: 'Thinks two moves ahead, sets up diagonal center forks, and punishes open cells.',
  },
  {
    id: 'topper',
    name: 'Topper',
    tagline: 'Backbench Legend',
    description: 'Master of line calculations with minimax lookahead and near-flawless defense.',
  },
];

export function HomeMenu({
  playerName,
  avatarId,
  wins,
  matchesPlayed,
  unlockedIds,
  theme,
  rulesConfig,
  soundMuted,
  reducedMotion,
  highContrast,
  friendRoomCode,
  casualSearching,
  networkError,
  initialJoinCode = '',
  onUpdateName,
  onUpdateAvatar,
  onUpdateTheme,
  onUpdateRules,
  onToggleSound,
  onToggleReducedMotion,
  onToggleHighContrast,
  onStartLocal,
  onStartAi,
  onCreateFriendRoom,
  onJoinFriendRoom,
  onCancelFriendRoom,
  onStartCasual,
  onCancelCasual,
  authMode,
  googleEmail,
  authBusy,
  authError,
  showRedirectFallback = false,
  showInlineGoogleFallback = false,
  onGoogleLogin,
  onGoogleRedirectLogin,
  onGoogleIdToken,
  onSignOut,
  onSwitchLoginMode,
  onSubPanelActiveChange,
}: HomeMenuProps) {
  const [subPanel, setSubPanel] = useState<SubPanel>(
    initialJoinCode ? 'friend' : 'none',
  );
  const [joinCode, setJoinCode] = useState(initialJoinCode.toUpperCase());
  const [copiedLink, setCopiedLink] = useState(false);

  // Profile inline look editor
  const [editingLook, setEditingLook] = useState(false);

  // Bench Drawer state
  const [drawerTab, setDrawerTab] = useState<'all' | 'unlocked' | 'p2'>('all');
  const [drawerObjId, setDrawerObjId] = useState<DeskObjectId>('eraser');

  const isOnline = useOnlineStatus();

  // Computer setup state
  const [aiLevel, setAiLevel] = useState<AiDifficulty>('medium');

  const rankInfo = useMemo(() => getBenchRank(wins), [wins]);
  const rankProgressPct = useMemo(() => {
    if (rankInfo.nextWins === null) return 100;
    const span = Math.max(1, rankInfo.nextWins - rankInfo.minWins);
    return Math.min(100, Math.round(((wins - rankInfo.minWins) / span) * 100));
  }, [rankInfo, wins]);

  const drawerList = useMemo(() => {
    if (drawerTab === 'unlocked') {
      return DESK_OBJECTS.filter((o) => unlockedIds.includes(o.id));
    }
    return DESK_OBJECTS;
  }, [drawerTab, unlockedIds]);

  const activeDrawerObj =
    drawerList.find((o) => o.id === drawerObjId) ??
    drawerList[0] ??
    DESK_OBJECTS[0];
  const activeDrawerIndex = Math.max(
    0,
    drawerList.findIndex((o) => o.id === activeDrawerObj.id),
  );
  const activeDrawerUnlocked = unlockedIds.includes(activeDrawerObj.id);
  const previewOwner: PlayerId = drawerTab === 'p2' ? 'P2' : 'P1';

  const shareUrl = friendRoomCode
    ? `${window.location.origin}/?room=${friendRoomCode}`
    : '';

  const copyInvite = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const activeSubScreen =
    friendRoomCode || casualSearching
      ? friendRoomCode
        ? 'friend'
        : 'casual'
      : subPanel !== 'none'
        ? subPanel
        : null;

  useEffect(() => {
    onSubPanelActiveChange?.(activeSubScreen !== null);
  }, [activeSubScreen, onSubPanelActiveChange]);

  const activeThemeMeta =
    BOARD_THEMES.find((t) => t.id === theme) ?? BOARD_THEMES[0];

  const stepDrawer = (delta: number) => {
    if (drawerList.length === 0) return;
    const nextIdx =
      (activeDrawerIndex + delta + drawerList.length) % drawerList.length;
    setDrawerObjId(drawerList[nextIdx].id);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reducedMotion ? 0.05 : 0.25 }}
      className="pointer-events-none fixed inset-0 z-20 flex flex-col overflow-hidden"
      data-testid="home-menu"
    >
      {activeSubScreen === null ? (
        <div
          key="home-landing"
          className="flex flex-col justify-between h-full w-full max-w-5xl mx-auto px-4 py-4 sm:px-8 sm:py-6"
        >
            {/* 1. MOBILE LANDING DESIGN (<640px) */}
            <div className="flex sm:hidden flex-col justify-between h-full w-full">
              {/* Mobile Top Bar */}
              <header className="w-full flex items-center justify-between gap-2 pointer-events-auto">
                <div className="min-w-0 flex items-center gap-2">
                  <BrandLogo />
                  <div className="min-w-0">
                    <span className="font-display-condensed font-extrabold text-sm uppercase tracking-wider text-[#ff5a0a] block leading-none">
                      MOVE TIC TAC
                    </span>
                    <span className="text-[9px] uppercase tracking-wider text-[#fbf2e1]/65 block leading-tight truncate">
                      Desk Tactics
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {/* PWA Install Button */}
                  <PWAInstallButton />

                  {/* Dedicated Mobile Account Button */}
                  <button
                    type="button"
                    onClick={onSwitchLoginMode}
                    className={`px-2 py-1 rounded-[2px] text-[10px] font-bold uppercase tracking-wider border cursor-pointer ${
                      authMode === 'google'
                        ? 'border-[#ff5a0a]/50 bg-[#ff5a0a]/15 text-[#ff5a0a]'
                        : 'border-[#fff4e4]/20 bg-[#090706] text-[#fbf2e1]/85 hover:text-[#fbf2e1]'
                    }`}
                  >
                    {authMode === 'google' ? 'Account' : 'Sign In'}
                  </button>

                  {/* Sound Toggle */}
                  <button
                    type="button"
                    onClick={onToggleSound}
                    aria-label={soundMuted ? 'Unmute audio' : 'Mute audio'}
                    className="w-8 h-8 bb-panel bb-panel-hover flex items-center justify-center text-[#fbf2e1] cursor-pointer"
                  >
                    {soundMuted ? (
                      <VolumeX className="w-3.5 h-3.5 text-[#fbf2e1]/60" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5 text-[#ff5a0a]" />
                    )}
                  </button>

                  {/* Profile Avatar Pill */}
                  <button
                    type="button"
                    onClick={() => setSubPanel('profile')}
                    aria-label="Open profile"
                    className="bb-panel bb-panel-hover p-1 flex items-center gap-1.5 text-left cursor-pointer"
                  >
                    <StudentAvatar
                      avatarId={avatarId}
                      className="w-7 h-7 rounded-[1px] border border-[#fff4e4]/25 shrink-0"
                    />
                    <div className="hidden min-[375px]:block max-w-[62px] min-w-0 pr-1">
                      <span className="block text-[11px] font-bold text-[#fbf2e1] truncate leading-tight">
                        {playerName || 'YOU'}
                      </span>
                      <span className="block text-[9px] text-[#ff5a0a] font-semibold tabular-nums leading-none">
                        {wins}W
                      </span>
                    </div>
                  </button>
                </div>
              </header>

              {/* Mobile Mode Stack */}
              <div className="pointer-events-auto w-full flex flex-col gap-2 pb-1">
                <section aria-label="Game modes" className="w-full flex flex-col gap-2">
                  <button
                    type="button"
                    data-start="true"
                    onClick={() => onStartLocal()}
                    className="group w-full bb-panel bb-panel-hover px-3.5 py-3 flex items-center justify-between text-left transition-colors cursor-pointer active:scale-[0.99]"
                  >
                    <span className="font-display-condensed font-bold text-xl uppercase tracking-wider text-[#fbf2e1]">
                      PASS &amp; PLAY
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#ff5a0a]">
                      2P DESK · OFFLINE
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSubPanel('ai')}
                    className="group w-full bb-panel bb-panel-hover px-3.5 py-3 flex items-center justify-between text-left transition-colors cursor-pointer active:scale-[0.99]"
                  >
                    <span className="font-display-condensed font-bold text-xl uppercase tracking-wider text-[#fbf2e1]">
                      COMPUTER
                    </span>
                    <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#fbf2e1]/70 group-hover:text-[#fbf2e1]">
                      AI BOTS · OFFLINE
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={!isOnline}
                    onClick={() => setSubPanel('friend')}
                    className={`group w-full bb-panel px-3.5 py-3 flex items-center justify-between text-left transition-colors ${
                      isOnline
                        ? 'bb-panel-hover cursor-pointer active:scale-[0.99]'
                        : 'opacity-55 cursor-not-allowed'
                    }`}
                  >
                    <span className="font-display-condensed font-bold text-xl uppercase tracking-wider text-[#fbf2e1]">
                      FRIENDS
                    </span>
                    <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#fbf2e1]/60">
                      {isOnline ? 'ROOM CODE' : 'ONLINE ONLY'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={!isOnline}
                    onClick={onStartCasual}
                    className={`group w-full bb-panel px-3.5 py-3 flex items-center justify-between text-left transition-colors ${
                      isOnline
                        ? 'bb-panel-hover cursor-pointer active:scale-[0.99]'
                        : 'opacity-55 cursor-not-allowed'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-display-condensed font-bold text-xl uppercase tracking-wider text-[#fbf2e1]">
                        ONLINE
                      </span>
                      {isOnline ? (
                        <span className="px-1.5 py-0.5 bg-[#ff5a0a] text-[#120e0b] font-display-condensed font-bold text-[10px] uppercase tracking-wider rounded-[2px]">
                          QUICK
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 bg-[#2a170b] text-[#ff5a0a] border border-[#ff5a0a]/50 font-display-condensed font-bold text-[10px] uppercase tracking-wider rounded-[2px]">
                          OFFLINE
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#fbf2e1]/60">
                      {isOnline ? 'MATCHMAKE' : 'NEEDS INTERNET'}
                    </span>
                  </button>

                  {/* 2-Column Square Quick Action Tiles */}
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setSubPanel('drawer')}
                      className="bb-panel bb-panel-hover p-2.5 text-left flex flex-col justify-between min-h-[64px] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between text-[11px] font-bold text-[#ff5a0a] tabular-nums">
                        <span>{unlockedIds.length} OPEN</span>
                        <span className="text-[#fbf2e1]/50">/{DESK_OBJECTS.length}</span>
                      </div>
                      <div className="font-display-condensed font-bold text-base uppercase tracking-wider text-[#fbf2e1] leading-none mt-1.5">
                        BENCH DRAWER
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSubPanel('settings')}
                      className="bb-panel bb-panel-hover p-2.5 text-left flex flex-col justify-between min-h-[64px] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#fbf2e1]/80 truncate">
                        <span
                          className="w-2.5 h-2.5 rounded-[1px] shrink-0 border border-[#fff4e4]/30"
                          style={{ backgroundColor: activeThemeMeta.previewColor }}
                        />
                        <span className="truncate">{activeThemeMeta.name}</span>
                      </div>
                      <div className="font-display-condensed font-bold text-base uppercase tracking-wider text-[#fbf2e1] leading-none mt-1.5">
                        RULES &amp; DESK
                      </div>
                    </button>
                  </div>
                </section>

                <footer className="w-full pt-2 border-t border-[#fff4e4]/14 flex items-center justify-between text-[10px] text-[#fbf2e1]/70 menu-item-shadow">
                  <span className="font-display-condensed font-bold uppercase tracking-wider text-[#fbf2e1]">
                    Aosmic Studio
                  </span>
                  <a
                    href="https://instagram.com/i_aosmic"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-[#ff5a0a] transition-colors"
                  >
                    @i_aosmic
                  </a>
                  <a
                    href="https://aosmicstudio.vercel.app"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#ff5a0a] hover:text-[#fbf2e1] transition-colors"
                  >
                    aosmicstudio.vercel.app
                  </a>
                </footer>
              </div>
            </div>

            {/* 2. TABLET LANDING DESIGN (640px - 1023px, sm:max-lg) */}
            <div className="hidden sm:flex lg:hidden flex-col justify-between h-full w-full">
              {/* Tablet Horizontal Dashboard Bar */}
              <header className="w-full flex items-center justify-between gap-4 pointer-events-auto pb-4">
                <div className="pt-1">
                  <BrandLogo />
                  <p className="mt-1 text-xs font-medium tracking-[0.2em] uppercase text-[#fbf2e1]/75 menu-item-shadow whitespace-nowrap">
                    Classroom Desk Tactics
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {/* Tablet PWA Install Button */}
                  <PWAInstallButton />

                  {/* Tablet Profile Chip */}
                  <button
                    type="button"
                    onClick={() => setSubPanel('profile')}
                    className="bb-panel bb-panel-hover px-3 py-1.5 flex items-center gap-2.5 text-left transition-colors cursor-pointer"
                  >
                    <StudentAvatar
                      avatarId={avatarId}
                      className="w-9 h-9 rounded-[2px] border border-[#fff4e4]/25 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-display-condensed font-bold text-base uppercase leading-none text-[#fbf2e1] truncate">
                          {playerName || 'YOU'}
                        </span>
                        <span
                          className={`text-[9px] font-bold uppercase tracking-wider px-1 py-0.5 rounded-[2px] shrink-0 ${
                            authMode === 'google'
                              ? 'bg-[#ff5a0a]/20 text-[#ff5a0a]'
                              : 'bg-[#fff4e4]/10 text-[#fbf2e1]/60'
                          }`}
                        >
                          {authMode === 'google' ? 'GOOGLE' : 'GUEST'}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#ff5a0a] font-semibold tabular-nums mt-0.5">
                        {wins} {wins === 1 ? 'win' : 'wins'} · {rankInfo.label}
                      </div>
                    </div>
                  </button>

                  {/* Tablet Account Button */}
                  <button
                    type="button"
                    onClick={onSwitchLoginMode}
                    className={`px-3 py-2 rounded-[2px] text-xs font-bold uppercase tracking-wider border cursor-pointer transition-colors ${
                      authMode === 'google'
                        ? 'border-[#ff5a0a]/50 bg-[#ff5a0a]/15 text-[#ff5a0a] hover:bg-[#ff5a0a]/25'
                        : 'border-[#fff4e4]/20 bg-[#090706] text-[#fbf2e1]/85 hover:text-[#fbf2e1]'
                    }`}
                  >
                    {authMode === 'google' ? 'Account' : 'Sign In'}
                  </button>

                  {/* Tablet Sound Toggle */}
                  <button
                    type="button"
                    onClick={onToggleSound}
                    aria-label={soundMuted ? 'Unmute audio' : 'Mute audio'}
                    className="w-9 h-9 bb-panel bb-panel-hover flex items-center justify-center text-[#fbf2e1] transition-colors cursor-pointer"
                  >
                    {soundMuted ? (
                      <VolumeX className="w-4 h-4 text-[#fbf2e1]/60" />
                    ) : (
                      <Volume2 className="w-4 h-4 text-[#ff5a0a]" />
                    )}
                  </button>

                  {/* Tablet Settings Button */}
                  <button
                    type="button"
                    onClick={() => setSubPanel('settings')}
                    className="bb-panel bb-panel-hover px-3 py-2 text-xs font-display-condensed font-bold uppercase tracking-wider text-[#fbf2e1] cursor-pointer"
                  >
                    SETTINGS
                  </button>
                </div>
              </header>

              {/* Tablet 2-Column Console Dashboard */}
              <div className="pointer-events-auto w-full grid grid-cols-[1fr_260px] gap-4 pb-2">
                {/* Left Column: Game Modes */}
                <section aria-label="Game modes" className="flex flex-col gap-2.5">
                  <button
                    type="button"
                    data-start="true"
                    onClick={() => onStartLocal()}
                    className="group w-full bb-panel bb-panel-hover px-4 py-3.5 flex items-center justify-between text-left transition-colors cursor-pointer active:scale-[0.99]"
                  >
                    <span className="font-display-condensed font-bold text-2xl uppercase tracking-wider text-[#fbf2e1]">
                      PASS &amp; PLAY
                    </span>
                    <span className="text-xs font-bold uppercase tracking-[0.16em] text-[#ff5a0a]">
                      2P DESK · OFFLINE
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSubPanel('ai')}
                    className="group w-full bb-panel bb-panel-hover px-4 py-3.5 flex items-center justify-between text-left transition-colors cursor-pointer active:scale-[0.99]"
                  >
                    <span className="font-display-condensed font-bold text-2xl uppercase tracking-wider text-[#fbf2e1]">
                      COMPUTER
                    </span>
                    <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#fbf2e1]/70 group-hover:text-[#fbf2e1]">
                      4 TIERS · OFFLINE
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={!isOnline}
                    onClick={() => setSubPanel('friend')}
                    className={`group w-full bb-panel px-4 py-3.5 flex items-center justify-between text-left transition-colors ${
                      isOnline
                        ? 'bb-panel-hover cursor-pointer active:scale-[0.99]'
                        : 'opacity-55 cursor-not-allowed'
                    }`}
                  >
                    <span className="font-display-condensed font-bold text-2xl uppercase tracking-wider text-[#fbf2e1]">
                      FRIENDS
                    </span>
                    <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#fbf2e1]/60">
                      {isOnline ? 'ROOM CODE' : 'ONLINE ONLY'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={!isOnline}
                    onClick={onStartCasual}
                    className={`group w-full bb-panel px-4 py-3.5 flex items-center justify-between text-left transition-colors ${
                      isOnline
                        ? 'bb-panel-hover cursor-pointer active:scale-[0.99]'
                        : 'opacity-55 cursor-not-allowed'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-display-condensed font-bold text-2xl uppercase tracking-wider text-[#fbf2e1]">
                        ONLINE
                      </span>
                      {isOnline ? (
                        <span className="px-1.5 py-0.5 bg-[#ff5a0a] text-[#120e0b] font-display-condensed font-bold text-xs uppercase tracking-wider rounded-[2px]">
                          QUICK
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 bg-[#2a170b] text-[#ff5a0a] border border-[#ff5a0a]/50 font-display-condensed font-bold text-xs uppercase tracking-wider rounded-[2px]">
                          OFFLINE
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#fbf2e1]/60">
                      {isOnline ? 'MATCHMAKE' : 'NEEDS INTERNET'}
                    </span>
                  </button>
                </section>

                {/* Right Column: Tablet Locker & Desk Showcase */}
                <aside className="flex flex-col gap-2.5">
                  <div className="bb-panel p-3.5 flex flex-col justify-between flex-1">
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#ff5a0a]">
                          BENCH LOCKER
                        </span>
                        <span className="text-xs font-bold text-[#fbf2e1] tabular-nums">
                          {unlockedIds.length}/{DESK_OBJECTS.length}
                        </span>
                      </div>
                      <div className="font-display-condensed font-bold text-xl uppercase tracking-wide text-[#fbf2e1] mt-1">
                        {rankInfo.label}
                      </div>
                      <div className="mt-2.5 h-1.5 w-full bg-[#2b221c] overflow-hidden">
                        <div
                          className="h-full bg-[#ff5a0a] transition-all duration-300"
                          style={{ width: `${Math.max(8, rankProgressPct)}%` }}
                        />
                      </div>
                    </div>

                    <div className="space-y-2 pt-3">
                      <button
                        type="button"
                        onClick={() => setSubPanel('drawer')}
                        className="w-full py-2.5 px-3 rounded-[2px] bg-[#1a1410] hover:bg-[#251d17] border border-[#fff4e4]/18 text-xs font-bold uppercase tracking-wider text-[#fbf2e1] flex items-center justify-between cursor-pointer"
                      >
                        <span>INSPECT DRAWER</span>
                        <ChevronRight className="w-4 h-4 text-[#ff5a0a]" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setSubPanel('settings')}
                        className="w-full py-2.5 px-3 rounded-[2px] bg-[#1a1410] hover:bg-[#251d17] border border-[#fff4e4]/18 text-xs font-semibold text-[#fbf2e1] flex items-center justify-between cursor-pointer"
                      >
                        <span className="flex items-center gap-2 truncate">
                          <span
                            className="w-2.5 h-2.5 rounded-[1px] shrink-0 border border-[#fff4e4]/30"
                            style={{ backgroundColor: activeThemeMeta.previewColor }}
                          />
                          <span className="truncate">{activeThemeMeta.name}</span>
                        </span>
                        <ChevronRight className="w-4 h-4 text-[#ff5a0a]" />
                      </button>
                    </div>
                  </div>
                </aside>
              </div>

              {/* Tablet Footer */}
              <footer className="pointer-events-auto w-full pt-3 border-t border-[#fff4e4]/14 flex items-center justify-between text-xs text-[#fbf2e1]/75 menu-item-shadow">
                <div className="flex items-center gap-3">
                  <span className="font-display-condensed font-bold uppercase tracking-[0.14em] text-sm text-[#fbf2e1]">
                    Aosmic Studio
                  </span>
                  <span className="text-[#fbf2e1]/30">·</span>
                  <a
                    href="https://aosmicstudio.vercel.app"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#ff5a0a] hover:text-[#fbf2e1] underline-offset-4 hover:underline"
                  >
                    aosmicstudio.vercel.app
                  </a>
                  <span className="text-[#fbf2e1]/30">·</span>
                  <a
                    href="https://instagram.com/i_aosmic"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-[#ff5a0a] underline-offset-4 hover:underline"
                  >
                    @i_aosmic
                  </a>
                </div>
                <span className="text-[#fbf2e1]/55 text-[11px]">
                  No 3-in-a-row on placement · Strict line movement
                </span>
              </footer>
            </div>

            {/* 3. DESKTOP LANDING DESIGN (>=1024px, lg:flex) */}
            <div className="hidden lg:flex flex-col justify-between h-full w-full">
              {/* Desktop Header */}
              <header className="w-full flex items-start justify-between gap-8 pointer-events-auto">
                <div className="pt-2">
                  <BrandLogo />
                  <p className="mt-1 text-sm font-medium tracking-[0.2em] uppercase text-[#fbf2e1]/75 menu-item-shadow whitespace-nowrap">
                    Classroom Desk Tactics
                  </p>
                </div>

                {/* Right Dossier Card */}
                <div className="flex flex-col items-end gap-2.5 w-[240px]">
                  <button
                    type="button"
                    onClick={() => setSubPanel('profile')}
                    className="w-full bb-panel bb-panel-hover p-2.5 flex items-center gap-2.5 text-left transition-colors cursor-pointer"
                  >
                    <StudentAvatar
                      avatarId={avatarId}
                      className="w-12 h-12 rounded-[2px] border border-[#fff4e4]/25"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-display-condensed font-bold text-lg uppercase leading-none text-[#fbf2e1] truncate">
                          {playerName || 'YOU'}
                        </span>
                        <span
                          className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-[2px] shrink-0 ${
                            authMode === 'google'
                              ? 'bg-[#ff5a0a]/20 text-[#ff5a0a]'
                              : 'bg-[#fff4e4]/10 text-[#fbf2e1]/60'
                          }`}
                        >
                          {authMode === 'google' ? 'GOOGLE' : 'GUEST'}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs leading-tight text-[#fbf2e1]/75 truncate">
                        {rankInfo.label}
                      </div>
                      <div className="text-xs leading-tight text-[#ff5a0a] font-semibold tabular-nums">
                        {wins} {wins === 1 ? 'win' : 'wins'}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSubPanel('profile')}
                    className="w-full bb-panel bb-panel-hover px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                  >
                    <span className="font-display-condensed font-bold text-base uppercase tracking-wider text-[#fbf2e1]">
                      BENCH RANK
                    </span>
                    <span className="text-xs font-bold text-[#ff5a0a] tabular-nums">
                      {unlockedIds.length}/{DESK_OBJECTS.length}
                    </span>
                  </button>

                  <div className="w-full flex gap-2">
                    <button
                      type="button"
                      onClick={() => setSubPanel('settings')}
                      className="flex-1 bb-panel bb-panel-hover px-3 py-2 text-left font-display-condensed font-bold text-base uppercase tracking-wider text-[#fbf2e1] transition-colors cursor-pointer"
                    >
                      SETTINGS
                    </button>
                    <button
                      type="button"
                      onClick={onToggleSound}
                      aria-label={soundMuted ? 'Unmute audio' : 'Mute audio'}
                      className="bb-panel bb-panel-hover px-3 py-2 flex items-center justify-center text-[#fbf2e1] transition-colors cursor-pointer"
                    >
                      {soundMuted ? (
                        <VolumeX className="w-4 h-4 text-[#fbf2e1]/60" />
                      ) : (
                        <Volume2 className="w-4 h-4 text-[#ff5a0a]" />
                      )}
                    </button>
                  </div>

                  {/* Desktop In-App Install Button */}
                  <PWAInstallButton variant="full" />

                  <div className="flex items-center justify-end gap-3 pt-0.5 pr-1 text-xs text-[#fbf2e1]/80 menu-item-shadow whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setSubPanel('drawer')}
                      className="hover:text-[#fbf2e1] underline-offset-4 hover:underline cursor-pointer"
                    >
                      Drawer
                    </button>
                    <button
                      type="button"
                      onClick={() => setSubPanel('settings')}
                      className="hover:text-[#fbf2e1] underline-offset-4 hover:underline cursor-pointer"
                    >
                      Rules
                    </button>
                    <button
                      type="button"
                      onClick={onSwitchLoginMode}
                      className={`underline-offset-4 hover:underline cursor-pointer ${
                        authMode === 'guest'
                          ? 'text-[#ff5a0a] font-semibold hover:text-[#fbf2e1]'
                          : 'hover:text-[#fbf2e1]'
                      }`}
                    >
                      {authMode === 'guest' ? 'Sign In' : 'Account'}
                    </button>
                  </div>
                </div>
              </header>

              {/* Desktop Bottom Mode Stack */}
              <div className="pointer-events-auto w-full flex flex-col gap-2.5 pb-0.5">
                <section aria-label="Game modes" className="w-full max-w-md flex flex-col gap-2">
                  <button
                    type="button"
                    data-start="true"
                    onClick={() => onStartLocal()}
                    className="group w-full bb-panel bb-panel-hover px-4 py-3 flex items-center justify-between text-left transition-colors cursor-pointer active:scale-[0.99]"
                  >
                    <span className="font-display-condensed font-bold text-2xl uppercase tracking-wider text-[#fbf2e1]">
                      PASS &amp; PLAY
                    </span>
                    <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#ff5a0a]">
                      2P DESK · OFFLINE
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSubPanel('ai')}
                    className="group w-full bb-panel bb-panel-hover px-4 py-3 flex items-center justify-between text-left transition-colors cursor-pointer active:scale-[0.99]"
                  >
                    <span className="font-display-condensed font-bold text-2xl uppercase tracking-wider text-[#fbf2e1]">
                      COMPUTER
                    </span>
                    <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#fbf2e1]/70 group-hover:text-[#fbf2e1]">
                      4 TIERS · OFFLINE
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={!isOnline}
                    onClick={() => setSubPanel('friend')}
                    className={`group w-full bb-panel px-4 py-3 flex items-center justify-between text-left transition-colors ${
                      isOnline
                        ? 'bb-panel-hover cursor-pointer active:scale-[0.99]'
                        : 'opacity-55 cursor-not-allowed'
                    }`}
                  >
                    <span className="font-display-condensed font-bold text-2xl uppercase tracking-wider text-[#fbf2e1]">
                      FRIENDS
                    </span>
                    <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#fbf2e1]/60">
                      {isOnline ? 'ROOM CODE' : 'ONLINE ONLY'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={!isOnline}
                    onClick={onStartCasual}
                    className={`group w-full bb-panel px-4 py-3 flex items-center justify-between text-left transition-colors ${
                      isOnline
                        ? 'bb-panel-hover cursor-pointer active:scale-[0.99]'
                        : 'opacity-55 cursor-not-allowed'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-display-condensed font-bold text-2xl uppercase tracking-wider text-[#fbf2e1]">
                        ONLINE
                      </span>
                      {isOnline ? (
                        <span className="px-1.5 py-0.5 bg-[#ff5a0a] text-[#120e0b] font-display-condensed font-bold text-[11px] uppercase tracking-wider rounded-[2px]">
                          QUICK
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 bg-[#2a170b] text-[#ff5a0a] border border-[#ff5a0a]/50 font-display-condensed font-bold text-[11px] uppercase tracking-wider rounded-[2px]">
                          OFFLINE
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#fbf2e1]/60">
                      {isOnline ? 'MATCHMAKE' : 'NEEDS INTERNET'}
                    </span>
                  </button>

                  {/* 2-Col Utility Tiles */}
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setSubPanel('drawer')}
                      className="bb-panel bb-panel-hover p-3 text-left flex flex-col justify-between min-h-[68px] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between text-xs font-bold text-[#ff5a0a] tabular-nums">
                        <span>{unlockedIds.length} OPEN</span>
                        <span className="text-[#fbf2e1]/50">/{DESK_OBJECTS.length}</span>
                      </div>
                      <div className="font-display-condensed font-bold text-lg uppercase tracking-wider text-[#fbf2e1] leading-none mt-2">
                        BENCH DRAWER
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSubPanel('settings')}
                      className="bb-panel bb-panel-hover p-3 text-left flex flex-col justify-between min-h-[68px] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#fbf2e1]/80 truncate">
                        <span
                          className="w-2.5 h-2.5 rounded-[1px] shrink-0 border border-[#fff4e4]/30"
                          style={{ backgroundColor: activeThemeMeta.previewColor }}
                        />
                        <span className="truncate">{activeThemeMeta.name}</span>
                      </div>
                      <div className="font-display-condensed font-bold text-lg uppercase tracking-wider text-[#fbf2e1] leading-none mt-2">
                        RULES &amp; DESK
                      </div>
                    </button>
                  </div>
                </section>

                <footer className="w-full pt-2 border-t border-[#fff4e4]/14 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] text-[#fbf2e1]/75 menu-item-shadow">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-display-condensed font-bold uppercase tracking-[0.14em] text-xs text-[#fbf2e1]">
                      Aosmic Studio
                    </span>
                    <span className="text-[#fbf2e1]/30" aria-hidden="true">·</span>
                    <a
                      href="https://aosmicstudio.vercel.app"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-[#ff5a0a] hover:text-[#fbf2e1] underline-offset-4 hover:underline transition-colors"
                    >
                      <Globe className="w-3 h-3 shrink-0" aria-hidden="true" />
                      aosmicstudio.vercel.app
                    </a>
                    <span className="text-[#fbf2e1]/30" aria-hidden="true">·</span>
                    <a
                      href="https://instagram.com/i_aosmic"
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Aosmic Studio on Instagram i_aosmic"
                      className="inline-flex items-center gap-1 font-medium text-[#fbf2e1]/85 hover:text-[#ff5a0a] underline-offset-4 hover:underline transition-colors"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="w-3 h-3 shrink-0"
                        aria-hidden="true"
                      >
                        <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                        <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                        <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                      </svg>
                      @i_aosmic
                    </a>
                  </div>
                  <span className="hidden md:inline text-[#fbf2e1]/55">
                    No 3-in-a-row on placement · Arrows + Enter · V Top View · M Mute
                  </span>
                </footer>
              </div>
            </div>
          </div>
        ) : (
          /* Sharp Full-Screen / Centered Sub-Views Matching Reference Screenshots */
          <div
            key={`sub-${activeSubScreen}`}
            className="pointer-events-auto h-full w-full overflow-y-auto bb-scroll bg-[#0e0b09]/76"
          >
            <div className="max-w-lg mx-auto min-h-full flex flex-col justify-between px-4 py-4 sm:px-6 sm:py-6">
              {/* Sub-screen Header */}
              <header className="flex items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (friendRoomCode) {
                        onCancelFriendRoom();
                      } else if (casualSearching) {
                        onCancelCasual();
                      } else {
                        setEditingLook(false);
                        setSubPanel('none');
                      }
                    }}
                    aria-label="Back to home menu"
                    className="w-10 h-10 bb-panel bb-panel-hover flex items-center justify-center text-[#fbf2e1] shrink-0 cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <div className="min-w-0">
                    <h1 className="text-lg sm:text-xl font-bold text-[#fbf2e1] leading-tight truncate">
                      {activeSubScreen === 'profile'
                        ? 'Profile'
                        : activeSubScreen === 'drawer'
                          ? 'Bench drawer'
                          : activeSubScreen === 'ai'
                            ? 'Play the computer'
                            : activeSubScreen === 'friend'
                              ? 'Play a friend'
                              : activeSubScreen === 'casual'
                                ? 'Online match'
                                : 'Settings & rules'}
                    </h1>
                    <p className="text-xs text-[#fbf2e1]/65 truncate">
                      {activeSubScreen === 'profile'
                        ? 'Bench reputation & match record'
                        : activeSubScreen === 'drawer'
                          ? 'Inspect your unlocked desk objects'
                          : activeSubScreen === 'ai'
                            ? 'Nothing to lose'
                            : activeSubScreen === 'friend'
                              ? 'Share a 6-character bench code'
                              : activeSubScreen === 'casual'
                                ? 'Matching you across the classroom'
                                : 'Board surface, move lines & audio'}
                    </p>
                  </div>
                </div>

                {activeSubScreen === 'drawer' && (
                  <div className="text-right shrink-0">
                    <div className="font-display-condensed font-bold text-lg text-[#fbf2e1] tabular-nums leading-none">
                      {unlockedIds.length}/{DESK_OBJECTS.length}
                    </div>
                    <div className="text-[11px] text-[#fbf2e1]/65">
                      Unlocked
                    </div>
                  </div>
                )}
              </header>

              {/* PROFILE VIEW (matches Screenshot_20261209_232741 / _232745) */}
              {activeSubScreen === 'profile' && (
                <div className="flex-1 flex flex-col gap-5">
                  <div className="flex items-center gap-4">
                    <StudentAvatar
                      avatarId={avatarId}
                      className="w-20 h-20 rounded-[2px] border border-[#fff4e4]/25"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-display-condensed font-extrabold text-3xl uppercase leading-none text-[#fbf2e1] truncate">
                        {playerName || 'YOU'}
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditingLook((v) => !v)}
                        className="mt-1.5 text-sm text-[#fbf2e1]/90 border-b border-[#ff5a0a] pb-0.5 hover:text-[#ff5a0a] cursor-pointer"
                      >
                        {editingLook ? 'Done editing' : 'Change name and look'}
                      </button>
                    </div>
                  </div>

                  {editingLook && (
                    <div className="bb-panel p-4 flex flex-col gap-3">
                      <label className="flex flex-col gap-1 text-xs uppercase tracking-wider text-[#fbf2e1]/70">
                        Student Name
                        <input
                          type="text"
                          maxLength={20}
                          value={playerName}
                          onChange={(e) => onUpdateName(e.target.value)}
                          className="px-3 py-2 rounded-[2px] bg-[#090706] border border-[#fff4e4]/25 text-sm text-[#fbf2e1] focus:outline-none focus:border-[#ff5a0a]"
                        />
                      </label>
                      <div>
                        <div className="text-xs uppercase tracking-wider text-[#fbf2e1]/70 mb-2">
                          Choose Classmate Portrait
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {STUDENT_AVATARS.map((av) => {
                            const selected = avatarId === av.id;
                            return (
                              <button
                                key={av.id}
                                type="button"
                                onClick={() => onUpdateAvatar(av.id)}
                                className={`p-2 rounded-[2px] border flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                                  selected
                                    ? 'bg-[#fbf2e1] text-[#120e0b] border-[#fbf2e1]'
                                    : 'bg-[#090706] text-[#fbf2e1] border-[#fff4e4]/18 hover:border-[#fff4e4]/45'
                                }`}
                              >
                                <StudentAvatar
                                  avatarId={av.id}
                                  className="w-11 h-11 rounded-[2px] border border-black/20"
                                />
                                <div className="min-w-0">
                                  <span className="block text-xs font-bold truncate">
                                    {av.name}
                                  </span>
                                  <span
                                    className={`block text-[10px] truncate ${
                                      selected
                                        ? 'text-[#120e0b]/70'
                                        : 'text-[#fbf2e1]/55'
                                    }`}
                                  >
                                    {av.title}
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Bench Account / Google Sync Card */}
                  <div className="bb-panel p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#ff5a0a]">
                        {authMode === 'google'
                          ? 'Google Account Synced'
                          : 'Guest Mode · Local Only'}
                      </span>
                      <span className="text-[11px] text-[#fbf2e1]/60 truncate">
                        {authMode === 'google'
                          ? googleEmail || 'Cloud Active'
                          : 'Browser storage'}
                      </span>
                    </div>

                    {authError && (
                      <div
                        role="alert"
                        className="px-3 py-2 rounded-[2px] bg-[#2a120d] border border-[#ff5a0a]/65 text-xs text-[#ffd6c2] space-y-2"
                      >
                        <p className="leading-relaxed break-words">{authError}</p>
                        {showInlineGoogleFallback && onGoogleIdToken && isOnline && (
                          <GoogleDirectSignInButton
                            disabled={authBusy}
                            onCredential={onGoogleIdToken}
                          />
                        )}
                        {showRedirectFallback && onGoogleRedirectLogin && isOnline && (
                          <button
                            type="button"
                            disabled={authBusy}
                            onClick={onGoogleRedirectLogin}
                            className="px-3 py-1.5 rounded-[2px] bg-[#ff5a0a] hover:bg-[#ff722e] disabled:opacity-60 text-[#120e0b] font-display-condensed font-bold text-xs uppercase tracking-wider cursor-pointer"
                          >
                            Use Full-Page Google Sign-In
                          </button>
                        )}
                      </div>
                    )}

                    {authMode === 'google' ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        <p className="text-xs text-[#fbf2e1]/75">
                          Your wins, desk theme, and unlocks sync automatically.
                        </p>
                        <button
                          type="button"
                          onClick={onSignOut}
                          className="px-3 py-1.5 rounded-[2px] bg-[#1a1512] hover:bg-[#2a211c] border border-[#fff4e4]/25 text-xs font-bold uppercase tracking-wider text-[#fbf2e1] cursor-pointer"
                        >
                          Sign Out
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-0.5">
                        <p className="text-xs text-[#fbf2e1]/70 leading-relaxed">
                          {isOnline
                            ? 'Sign in with Google to back up your wins and carry unlocks across devices.'
                            : 'Offline mode active. Reconnect to the internet to sign in with Google.'}
                        </p>
                        <button
                          type="button"
                          disabled={authBusy || !isOnline}
                          onClick={onGoogleLogin}
                          className="shrink-0 px-3.5 py-2 rounded-[2px] bg-[#ff5a0a] hover:bg-[#ff722e] disabled:opacity-60 text-[#120e0b] font-display-condensed font-extrabold text-sm uppercase tracking-wider cursor-pointer"
                        >
                          {!isOnline
                            ? 'Offline'
                            : authBusy
                              ? 'Signing In...'
                              : 'Sign In with Google'}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Rank Progress Card */}
                  <div className="bb-panel p-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="font-display-condensed font-extrabold text-2xl uppercase tracking-wide text-[#fbf2e1]">
                        {rankInfo.label}
                      </div>
                      <span className="text-xs text-[#fbf2e1]/75 border-b border-[#ff5a0a] pb-0.5 tabular-nums">
                        {wins} wins
                      </span>
                    </div>
                    <p className="text-xs text-[#fbf2e1]/65 mt-1 tabular-nums">
                      {unlockedIds.length} of {DESK_OBJECTS.length} desk pieces unlocked
                    </p>
                    <div className="mt-3 h-1.5 w-full bg-[#2b221c] overflow-hidden">
                      <div
                        className="h-full bg-[#ff5a0a] transition-all duration-300"
                        style={{ width: `${Math.max(8, rankProgressPct)}%` }}
                      />
                    </div>
                    <p className="mt-2 text-xs text-[#fbf2e1]/70 tabular-nums">
                      {rankInfo.nextWins !== null
                        ? `${Math.max(0, rankInfo.nextWins - wins)} more wins to ${rankInfo.nextLabel}`
                        : 'Top backbench legend reached'}
                    </p>
                  </div>

                  {/* 4-Column Bench Tier Grid */}
                  <div className="grid grid-cols-4 border border-[#fff4e4]/17 divide-x divide-[#fff4e4]/17">
                    {BENCH_RANKS.map((tier) => {
                      const active = tier.id === rankInfo.id;
                      return (
                        <div
                          key={tier.id}
                          className={`p-2.5 flex flex-col justify-between min-h-[78px] ${
                            active
                              ? 'bg-[#fbf2e1] text-[#120e0b]'
                              : 'bg-[#0e0b09]/85 text-[#fbf2e1]/80'
                          }`}
                        >
                          <div className="text-xs font-bold leading-snug">
                            {tier.label}
                          </div>
                          <div
                            className={`text-xs font-semibold tabular-nums mt-2 ${
                              active ? 'text-[#120e0b]/80' : 'text-[#fbf2e1]/55'
                            }`}
                          >
                            {tier.minWins}W
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Hairline-divided Stats List */}
                  <div className="divide-y divide-[#fff4e4]/12 border-y border-[#fff4e4]/12 text-sm">
                    <div className="py-3 flex items-center justify-between">
                      <span className="text-[#fbf2e1]/75">Matches won</span>
                      <span className="font-bold text-[#fbf2e1] tabular-nums">
                        {wins}
                      </span>
                    </div>
                    <div className="py-3 flex items-center justify-between">
                      <span className="text-[#fbf2e1]/75">Matches played</span>
                      <span className="font-bold text-[#fbf2e1] tabular-nums">
                        {matchesPlayed}
                      </span>
                    </div>
                    <div className="py-3 flex items-center justify-between">
                      <span className="text-[#fbf2e1]/75">Win rate</span>
                      <span className="font-bold text-[#fbf2e1] tabular-nums">
                        {matchesPlayed > 0
                          ? `${Math.round((wins / matchesPlayed) * 100)}%`
                          : 'Not played'}
                      </span>
                    </div>
                    <div className="py-3 flex items-center justify-between">
                      <span className="text-[#fbf2e1]/75">Desk pieces</span>
                      <span className="font-bold text-[#fbf2e1] tabular-nums">
                        {unlockedIds.length} / {DESK_OBJECTS.length}
                      </span>
                    </div>
                  </div>

                  <p className="text-center text-xs text-[#fbf2e1]/55 pb-2">
                    {authMode === 'google'
                      ? 'Your progress is backed up to your Google account.'
                      : 'Your progress is saved locally in Guest mode.'}
                  </p>
                </div>
              )}

              {/* BENCH DRAWER VIEW (matches Screenshot_20261209_232659) */}
              {activeSubScreen === 'drawer' && (
                <div className="flex-1 flex flex-col gap-3">
                  {/* Live Turntable Preview over Wooden Classroom Desk */}
                  <div className="w-full h-52 sm:h-60 rounded-[2px] border border-[#fff4e4]/17 overflow-hidden bg-[#1a110b]">
                    <ObjectTurntableCanvas
                      objectId={activeDrawerObj.id}
                      owner={previewOwner}
                      reducedMotion={reducedMotion}
                    />
                  </div>

                  {/* 3-Tab Strip */}
                  <div className="grid grid-cols-3 border border-[#fff4e4]/17 divide-x divide-[#fff4e4]/17">
                    {(
                      [
                        { id: 'all', label: 'ALL PIECES' },
                        { id: 'unlocked', label: 'UNLOCKED' },
                        { id: 'p2', label: 'P2 BLUE' },
                      ] as const
                    ).map((tab) => {
                      const active = drawerTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setDrawerTab(tab.id)}
                          className={`py-2.5 text-center font-display-condensed font-bold text-sm uppercase tracking-wider transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#fbf2e1] text-[#120e0b]'
                              : 'bg-[#0e0b09]/85 text-[#fbf2e1]/75 hover:text-[#fbf2e1]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Stepper + Metadata */}
                  <div className="flex items-center justify-between gap-3 py-1">
                    <button
                      type="button"
                      onClick={() => stepDrawer(-1)}
                      aria-label="Previous desk object"
                      className="w-11 h-11 bb-panel bb-panel-hover flex items-center justify-center text-[#fbf2e1] cursor-pointer"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <div className="text-center min-w-0 flex-1">
                      <div className="text-lg font-bold text-[#fbf2e1] truncate">
                        {activeDrawerObj.name}
                      </div>
                      <div className="text-xs text-[#fbf2e1]/70 capitalize">
                        {activeDrawerObj.motionStyle} · {activeDrawerObj.tagline}
                      </div>
                      <div className="text-[11px] text-[#fbf2e1]/50 tabular-nums mt-0.5">
                        {activeDrawerIndex + 1} of {drawerList.length}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => stepDrawer(1)}
                      aria-label="Next desk object"
                      className="w-11 h-11 bb-panel bb-panel-hover flex items-center justify-center text-[#fbf2e1] cursor-pointer"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Horizontal Object Card Strip */}
                  <div className="flex gap-2 overflow-x-auto bb-scroll pb-1">
                    {drawerList.map((obj) => {
                      const unlocked = unlockedIds.includes(obj.id);
                      const selected = obj.id === activeDrawerObj.id;
                      return (
                        <button
                          key={obj.id}
                          type="button"
                          onClick={() => setDrawerObjId(obj.id)}
                          className={`shrink-0 w-28 p-2.5 rounded-[2px] border text-left flex flex-col justify-between min-h-[72px] transition-colors cursor-pointer ${
                            selected
                              ? 'bg-[#19130f] border-[#fbf2e1] border-b-2 border-b-[#ff5a0a]'
                              : 'bg-[#0e0b09]/85 border-[#fff4e4]/17 hover:border-[#fff4e4]/45'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span
                              className="w-2.5 h-2.5 rounded-[1px]"
                              style={{ backgroundColor: obj.accentColor }}
                            />
                            {!unlocked && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] text-[#fbf2e1]/65 tabular-nums">
                                <Lock className="w-3 h-3" />
                                {obj.unlockWinsRequired}W
                              </span>
                            )}
                          </div>
                          <div className="mt-2">
                            <div className="text-xs font-bold text-[#fbf2e1] truncate">
                              {obj.name}
                            </div>
                            <div className="text-[10px] text-[#fbf2e1]/60 capitalize">
                              {obj.motionStyle}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Full-width Safety Orange Action Button */}
                  <button
                    type="button"
                    disabled={!activeDrawerUnlocked}
                    onClick={() => onStartLocal(activeDrawerObj.id)}
                    className={`w-full py-3.5 px-4 rounded-[2px] font-display-condensed font-extrabold text-xl uppercase tracking-wider transition-colors ${
                      activeDrawerUnlocked
                        ? 'bg-[#ff5a0a] hover:bg-[#ff6d24] text-[#120e0b] cursor-pointer'
                        : 'bg-[#1a1410] border border-[#fff4e4]/17 text-[#fbf2e1]/50 cursor-not-allowed'
                    }`}
                  >
                    {activeDrawerUnlocked
                      ? `PLAY WITH ${activeDrawerObj.name}`
                      : `WIN ${activeDrawerObj.unlockWinsRequired} MATCHES TO UNLOCK`}
                  </button>
                </div>
              )}

              {/* COMPUTER SETUP VIEW */}
              {activeSubScreen === 'ai' && (
                <div className="flex-1 flex flex-col justify-between gap-5">
                  <div className="flex flex-col gap-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#fbf2e1]/75">
                        Choose AI Classmate
                      </span>
                      <span className="text-[11px] font-bold text-[#ff5a0a] uppercase tracking-wider">
                        100% Offline Ready
                      </span>
                    </div>

                    <div className="space-y-2">
                      {AI_DIFFICULTIES.map((diff) => {
                        const active = aiLevel === diff.id;
                        return (
                          <button
                            key={diff.id}
                            type="button"
                            onClick={() => setAiLevel(diff.id)}
                            className={`w-full p-3.5 rounded-[2px] border flex items-start gap-3.5 text-left transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#fbf2e1] border-[#fbf2e1] text-[#120e0b]'
                                : 'bg-[#0e0b09]/85 border-[#fff4e4]/17 text-[#fbf2e1] hover:border-[#fff4e4]/45'
                            }`}
                          >
                            <span
                              className={`mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                active
                                  ? 'border-[#120e0b]'
                                  : 'border-[#fbf2e1]/45'
                              }`}
                            >
                              {active && (
                                <span className="w-2.5 h-2.5 rounded-full bg-[#ff5a0a]" />
                              )}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-baseline justify-between gap-2">
                                <div className="font-display-condensed font-extrabold text-xl uppercase leading-none">
                                  {diff.name}
                                </div>
                                <span
                                  className={`text-[10px] font-bold uppercase tracking-wider ${
                                    active ? 'text-[#ff5a0a]' : 'text-[#fbf2e1]/60'
                                  }`}
                                >
                                  {diff.tagline}
                                </span>
                              </div>
                              <p
                                className={`text-xs mt-1 leading-snug ${
                                  active ? 'text-[#120e0b]/80' : 'text-[#fbf2e1]/70'
                                }`}
                              >
                                {diff.description}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="p-3 rounded-[2px] bg-[#140e0a] border border-[#fff4e4]/14 text-xs text-[#fbf2e1]/75 mb-3 flex items-center justify-between">
                      <span>Rules: <strong>Classic Drawn Lines</strong></span>
                      <span className="text-[#ff5a0a] font-semibold">1 connects to 2, 4 &amp; 5</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onStartAi(aiLevel, {
                          ...rulesConfig,
                          adjacency: 'lines',
                          noWinOnPlacement: true,
                          vanishingMarks: false,
                          shiftingBoard: false,
                          maxTurns: 50,
                        });
                      }}
                      className="w-full py-3.5 px-4 rounded-[2px] bg-[#ff5a0a] hover:bg-[#ff6d24] text-[#120e0b] font-display-condensed font-extrabold text-xl uppercase tracking-wider cursor-pointer transition-colors"
                    >
                      PICK AN OBJECT
                    </button>
                  </div>
                </div>
              )}

              {/* PLAY A FRIEND VIEW */}
              {activeSubScreen === 'friend' && !friendRoomCode && (
                <div className="flex-1 flex flex-col gap-4">
                  <label className="flex flex-col gap-1.5 text-xs uppercase tracking-wider text-[#fbf2e1]/75">
                    Your Name
                    <input
                      type="text"
                      maxLength={20}
                      value={playerName}
                      onChange={(e) => onUpdateName(e.target.value)}
                      className="px-3 py-2.5 rounded-[2px] bg-[#0e0b09]/90 border border-[#fff4e4]/22 text-sm text-[#fbf2e1] focus:outline-none focus:border-[#ff5a0a]"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={onCreateFriendRoom}
                    className="w-full py-3.5 px-4 rounded-[2px] bg-[#ff5a0a] hover:bg-[#ff6d24] text-[#120e0b] font-display-condensed font-extrabold text-xl uppercase tracking-wider cursor-pointer transition-colors"
                  >
                    CREATE BENCH ROOM
                  </button>

                  <div className="bb-panel p-4 flex flex-col gap-2.5">
                    <div className="text-xs uppercase tracking-wider text-[#fbf2e1]/70">
                      Or Join With 6-Character Code
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={6}
                        placeholder="6-CHAR CODE"
                        value={joinCode}
                        onChange={(e) =>
                          setJoinCode(e.target.value.toUpperCase())
                        }
                        aria-label="Room code"
                        className="flex-1 px-3 py-2.5 rounded-[2px] bg-[#090706] border border-[#fff4e4]/22 text-sm font-mono uppercase tracking-widest text-[#fbf2e1] focus:outline-none focus:border-[#ff5a0a]"
                      />
                      <button
                        type="button"
                        disabled={joinCode.trim().length !== 6}
                        onClick={() => onJoinFriendRoom(joinCode.trim())}
                        className="px-5 py-2.5 rounded-[2px] bg-[#fbf2e1] hover:bg-white disabled:bg-[#1e1713] disabled:text-[#fbf2e1]/40 text-[#120e0b] font-display-condensed font-extrabold text-base uppercase tracking-wider cursor-pointer"
                      >
                        JOIN
                      </button>
                    </div>
                  </div>

                  {networkError && (
                    <p
                      role="alert"
                      className="bb-panel px-3 py-2 text-xs text-red-300 border-red-400/50"
                    >
                      {networkError}
                    </p>
                  )}
                </div>
              )}

              {/* WAITING INSIDE CREATED FRIEND ROOM */}
              {friendRoomCode && (
                <div className="flex-1 flex flex-col justify-center gap-4 text-center">
                  <p className="text-xs uppercase tracking-[0.22em] text-[#fbf2e1]/75">
                    Waiting for Classmate
                  </p>
                  <div
                    className="text-4xl font-black font-mono tracking-[0.28em] text-[#ff5a0a] py-4 bb-panel"
                    data-testid="room-code-display"
                  >
                    {friendRoomCode}
                  </div>
                  <button
                    type="button"
                    onClick={copyInvite}
                    className="inline-flex items-center justify-center gap-2 py-3 px-4 rounded-[2px] bg-[#fbf2e1] hover:bg-white text-[#120e0b] font-display-condensed font-extrabold text-lg uppercase tracking-wider cursor-pointer"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="w-4 h-4 text-[#ff5a0a]" />
                        INVITE LINK COPIED
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        COPY SHARE LINK
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onCancelFriendRoom}
                    className="py-2 text-xs font-semibold uppercase tracking-wider text-[#fbf2e1]/70 hover:text-[#fbf2e1] cursor-pointer"
                  >
                    Leave Room
                  </button>
                </div>
              )}

              {/* CASUAL MATCHMAKING */}
              {casualSearching && (
                <div className="flex-1 flex flex-col items-center justify-center gap-4 text-center py-6">
                  <div className="w-10 h-10 rounded-full border-2 border-[#fff4e4]/20 border-t-[#ff5a0a] animate-spin" />
                  <p className="font-display-condensed font-bold text-2xl uppercase tracking-wide text-[#fbf2e1]">
                    Finding a backbench opponent...
                  </p>
                  <button
                    type="button"
                    onClick={onCancelCasual}
                    className="px-5 py-2.5 bb-panel bb-panel-hover text-xs font-bold uppercase tracking-wider text-[#fbf2e1] cursor-pointer"
                  >
                    Cancel Search
                  </button>
                </div>
              )}

              {/* SETTINGS & RULES VIEW */}
              {activeSubScreen === 'settings' && (
                <div className="flex-1 flex flex-col gap-4">
                  {/* Desk Surface Swatches */}
                  <div className="bb-panel p-4 flex flex-col gap-2.5">
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#fbf2e1]/75">
                      Desk Surface
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {BOARD_THEMES.map((t) => {
                        const active = theme === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => onUpdateTheme(t.id)}
                            className={`px-3 py-2 rounded-[2px] border text-left flex items-center gap-2 text-xs font-semibold transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#fbf2e1] text-[#120e0b] border-[#fbf2e1]'
                                : 'bg-[#090706] text-[#fbf2e1]/85 border-[#fff4e4]/17 hover:border-[#fff4e4]/45'
                            }`}
                          >
                            <span
                              className="w-3 h-3 rounded-[1px] shrink-0 border border-black/30"
                              style={{ backgroundColor: t.previewColor }}
                            />
                            <span className="truncate">{t.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Official Rules Card */}
                  <div className="bb-panel p-4 flex flex-col gap-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#fbf2e1]/75">
                        Move Tic Tac Rules
                      </span>
                      <span className="text-[10px] font-bold text-[#ff5a0a] uppercase tracking-wider">
                        Official
                      </span>
                    </div>
                    <div className="text-xs text-[#fbf2e1]/80 space-y-2 leading-relaxed">
                      <p>
                        <strong>1. Placement Phase:</strong> Each player places 3 marks on the desk. You cannot connect 3 in a row during placement.
                      </p>
                      <p>
                        <strong>2. Sliding Phase:</strong> After 6 marks are down, take turns sliding one mark to an adjacent empty spot along the drawn desk lines.
                      </p>
                      <p>
                        <strong>3. Line Connections:</strong> Corner marks (1, 3, 7, 9) connect to adjacent sides and diagonally to center Node 5.
                      </p>
                    </div>
                  </div>

                  {/* Install Web App Card */}
                  <div className="bb-panel p-4 flex flex-col gap-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#fbf2e1]/75">
                        Download &amp; Play Offline
                      </span>
                      <span className="text-[10px] font-bold text-[#ff5a0a] uppercase tracking-wider">
                        PWA
                      </span>
                    </div>
                    <p className="text-xs text-[#fbf2e1]/70 leading-relaxed">
                      Install Move Tic Tac directly from Chrome or your browser to play Pass &amp; Play and Computer AI without an internet connection.
                    </p>
                    <div className="pt-1">
                      <PWAInstallButton variant="full" />
                    </div>
                  </div>

                  {/* Audio & Accessibility */}
                  <div className="bb-panel p-4 flex flex-col gap-3">
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#fbf2e1]/75">
                      Audio &amp; Comfort
                    </div>
                    <label className="flex items-center justify-between text-sm cursor-pointer">
                      <span className="inline-flex items-center gap-2 text-[#fbf2e1]/85">
                        <Volume2 className="w-4 h-4 text-[#ff5a0a]" />
                        Classroom Sound Effects
                      </span>
                      <input
                        type="checkbox"
                        checked={!soundMuted}
                        onChange={onToggleSound}
                        className="w-4 h-4 accent-[#ff5a0a]"
                      />
                    </label>
                    <label className="flex items-center justify-between text-sm cursor-pointer">
                      <span className="inline-flex items-center gap-2 text-[#fbf2e1]/85">
                        <Sparkles className="w-4 h-4 text-[#ff5a0a]" />
                        Reduced Motion
                      </span>
                      <input
                        type="checkbox"
                        checked={reducedMotion}
                        onChange={onToggleReducedMotion}
                        className="w-4 h-4 accent-[#ff5a0a]"
                      />
                    </label>
                    <label className="flex items-center justify-between text-sm cursor-pointer">
                      <span className="inline-flex items-center gap-2 text-[#fbf2e1]/85">
                        <Eye className="w-4 h-4 text-[#ff5a0a]" />
                        High Contrast
                      </span>
                      <input
                        type="checkbox"
                        checked={highContrast}
                        onChange={onToggleHighContrast}
                        className="w-4 h-4 accent-[#ff5a0a]"
                      />
                    </label>
                  </div>
                </div>
              )}

              <footer className="pt-4 mt-4 border-t border-[#fff4e4]/12 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-[#fbf2e1]/60">
                <span className="font-display-condensed font-bold uppercase tracking-[0.14em] text-[#fbf2e1]/85">
                  Aosmic Studio
                </span>
                <span aria-hidden="true">·</span>
                <a
                  href="https://aosmicstudio.vercel.app"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#ff5a0a] hover:text-[#fbf2e1] underline-offset-4 hover:underline transition-colors"
                >
                  aosmicstudio.vercel.app
                </a>
                <span aria-hidden="true">·</span>
                <a
                  href="https://instagram.com/i_aosmic"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#fbf2e1]/75 hover:text-[#ff5a0a] underline-offset-4 hover:underline transition-colors"
                >
                  IG: @i_aosmic
                </a>
              </footer>
            </div>
          </div>
        )}
    </motion.div>
  );
}
