import { useMemo, useState } from 'react';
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
import { STUDENT_AVATARS, StudentAvatar } from './StudentAvatar';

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
  onGoogleLogin: () => void;
  onSignOut: () => void;
  onSwitchLoginMode: () => void;
}

type SubPanel =
  | 'none'
  | 'profile'
  | 'drawer'
  | 'ai'
  | 'friend'
  | 'settings';

type ComputerModeId = 'classic' | 'vanishing' | 'shifting' | 'extreme';

const COMPUTER_MODES: readonly {
  id: ComputerModeId;
  title: string;
  desc: string;
  buildRules: (base: RulesConfig) => RulesConfig;
}[] = [
  {
    id: 'classic',
    title: 'CLASSIC LINES',
    desc: 'Slide along drawn desk lines. No 3-in-a-row on placement.',
    buildRules: (base) => ({
      ...base,
      adjacency: 'lines',
      noWinOnPlacement: true,
      vanishingMarks: false,
      shiftingBoard: false,
      maxTurns: 50,
    }),
  },
  {
    id: 'vanishing',
    title: 'VANISHING MARKS',
    desc: 'Every 4th placement erases your oldest piece from the desk.',
    buildRules: (base) => ({
      ...base,
      adjacency: 'lines',
      noWinOnPlacement: true,
      vanishingMarks: true,
      shiftingBoard: false,
      maxTurns: 50,
    }),
  },
  {
    id: 'shifting',
    title: 'SHIFTING BENCH',
    desc: 'Every 4 turns the grid shifts a row or column across the wood.',
    buildRules: (base) => ({
      ...base,
      adjacency: 'lines',
      noWinOnPlacement: true,
      vanishingMarks: false,
      shiftingBoard: true,
      maxTurns: 50,
    }),
  },
  {
    id: 'extreme',
    title: 'EXTREME RULES',
    desc: 'Vanishing marks + shifting grid + tight 30-turn school bell.',
    buildRules: (base) => ({
      ...base,
      adjacency: 'lines',
      noWinOnPlacement: true,
      vanishingMarks: true,
      shiftingBoard: true,
      maxTurns: 30,
    }),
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
  onGoogleLogin,
  onSignOut,
  onSwitchLoginMode,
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

  // Computer setup state
  const [aiMode, setAiMode] = useState<ComputerModeId>(() => {
    if (rulesConfig.vanishingMarks && rulesConfig.shiftingBoard) return 'extreme';
    if (rulesConfig.vanishingMarks) return 'vanishing';
    if (rulesConfig.shiftingBoard) return 'shifting';
    return 'classic';
  });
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
            {/* Top Bar: Left Emblem + Right Backbench Utility Tiles */}
            <header className="flex items-start justify-between gap-3">
              <div className="pointer-events-auto pt-1">
                <BrandLogo />
                <p className="mt-1 text-[10px] sm:text-[11px] font-medium tracking-[0.15em] sm:tracking-[0.2em] uppercase text-[#fbf2e1]/75 menu-item-shadow whitespace-nowrap">
                  Classroom Desk Tactics
                </p>
              </div>

              <div className="pointer-events-auto flex flex-col items-end gap-1.5 w-[188px] sm:w-[228px]">
                {/* Student Profile Tile */}
                <button
                  type="button"
                  onClick={() => setSubPanel('profile')}
                  className="w-full bb-panel bb-panel-hover p-2 sm:p-2.5 flex items-center gap-2.5 text-left transition-colors cursor-pointer"
                >
                  <StudentAvatar
                    avatarId={avatarId}
                    className="w-11 h-11 sm:w-12 sm:h-12 rounded-[2px] border border-[#fff4e4]/25"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-display-condensed font-bold text-base sm:text-lg uppercase leading-none text-[#fbf2e1] truncate">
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
                    <div className="mt-0.5 text-[11px] leading-tight text-[#fbf2e1]/75 truncate">
                      {rankInfo.label}
                    </div>
                    <div className="text-[11px] leading-tight text-[#ff5a0a] font-semibold tabular-nums">
                      {wins} {wins === 1 ? 'win' : 'wins'}
                    </div>
                  </div>
                </button>

                {/* Bench Rank / Stats Tile */}
                <button
                  type="button"
                  onClick={() => setSubPanel('profile')}
                  className="w-full bb-panel bb-panel-hover px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                >
                  <span className="font-display-condensed font-bold text-sm sm:text-base uppercase tracking-wider text-[#fbf2e1]">
                    BENCH RANK
                  </span>
                  <span className="text-xs font-bold text-[#ff5a0a] tabular-nums">
                    {unlockedIds.length}/{DESK_OBJECTS.length}
                  </span>
                </button>

                {/* Settings + Sound Row */}
                <div className="w-full flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSubPanel('settings')}
                    className="flex-1 bb-panel bb-panel-hover px-3 py-2 text-left font-display-condensed font-bold text-sm sm:text-base uppercase tracking-wider text-[#fbf2e1] transition-colors cursor-pointer"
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

                {/* Quiet inline navigation links matching screenshot */}
                <div className="flex items-center justify-end gap-3 pt-0.5 pr-1 text-[11px] sm:text-xs text-[#fbf2e1]/80 menu-item-shadow whitespace-nowrap">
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

            {/* Bottom Architectural Mode Stack + Aosmic Studio Footer */}
            <div className="pointer-events-auto w-full flex flex-col gap-2.5 pb-0.5">
              <section
                aria-label="Game modes"
                className="w-full max-w-md mx-auto sm:mx-0 flex flex-col gap-2"
              >
                <button
                  type="button"
                  data-start="true"
                  onClick={() => onStartLocal()}
                  className="group w-full bb-panel bb-panel-hover px-4 py-3 flex items-center justify-between text-left transition-colors cursor-pointer active:scale-[0.99]"
                >
                  <span className="font-display-condensed font-bold text-xl sm:text-2xl uppercase tracking-wider text-[#fbf2e1]">
                    PASS &amp; PLAY
                  </span>
                  <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#ff5a0a]">
                    2P DESK
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setSubPanel('ai')}
                  className="group w-full bb-panel bb-panel-hover px-4 py-3 flex items-center justify-between text-left transition-colors cursor-pointer active:scale-[0.99]"
                >
                  <span className="font-display-condensed font-bold text-xl sm:text-2xl uppercase tracking-wider text-[#fbf2e1]">
                    COMPUTER
                  </span>
                  <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#fbf2e1]/60 group-hover:text-[#fbf2e1]">
                    4 TIERS
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setSubPanel('friend')}
                  className="group w-full bb-panel bb-panel-hover px-4 py-3 flex items-center justify-between text-left transition-colors cursor-pointer active:scale-[0.99]"
                >
                  <span className="font-display-condensed font-bold text-xl sm:text-2xl uppercase tracking-wider text-[#fbf2e1]">
                    FRIENDS
                  </span>
                  <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#fbf2e1]/60 group-hover:text-[#fbf2e1]">
                    ROOM CODE
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onStartCasual}
                  className="group w-full bb-panel bb-panel-hover px-4 py-3 flex items-center justify-between text-left transition-colors cursor-pointer active:scale-[0.99]"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-display-condensed font-bold text-xl sm:text-2xl uppercase tracking-wider text-[#fbf2e1]">
                      ONLINE
                    </span>
                    <span className="px-1.5 py-0.5 bg-[#ff5a0a] text-[#120e0b] font-display-condensed font-bold text-[11px] uppercase tracking-wider rounded-[2px]">
                      QUICK
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#fbf2e1]/60 group-hover:text-[#fbf2e1]">
                    MATCHMAKE
                  </span>
                </button>

                {/* Bottom 2-Col Square Utility Tiles */}
                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setSubPanel('drawer')}
                    className="bb-panel bb-panel-hover p-3 text-left flex flex-col justify-between min-h-[68px] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-xs font-bold text-[#ff5a0a] tabular-nums">
                      <span>{unlockedIds.length} OPEN</span>
                      <span className="text-[#fbf2e1]/50">
                        /{DESK_OBJECTS.length}
                      </span>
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
                  <span className="text-[#fbf2e1]/30" aria-hidden="true">
                    ·
                  </span>
                  <a
                    href="https://aosmicstudio.vercel.app"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-[#ff5a0a] hover:text-[#fbf2e1] underline-offset-4 hover:underline transition-colors"
                  >
                    <Globe className="w-3 h-3 shrink-0" aria-hidden="true" />
                    aosmicstudio.vercel.app
                  </a>
                  <span className="text-[#fbf2e1]/30" aria-hidden="true">
                    ·
                  </span>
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
                        className="px-3 py-2 rounded-[2px] bg-[#2a120d] border border-[#ff5a0a]/65 text-xs text-[#ffd6c2]"
                      >
                        {authError}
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
                          Sign in with Google to back up your wins and carry unlocks across devices.
                        </p>
                        <button
                          type="button"
                          disabled={authBusy}
                          onClick={onGoogleLogin}
                          className="shrink-0 px-3.5 py-2 rounded-[2px] bg-[#ff5a0a] hover:bg-[#ff722e] disabled:opacity-60 text-[#120e0b] font-display-condensed font-extrabold text-sm uppercase tracking-wider cursor-pointer"
                        >
                          {authBusy ? 'Signing In...' : 'Sign In with Google'}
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

              {/* COMPUTER SETUP VIEW (matches Screenshot_20261209_232757) */}
              {activeSubScreen === 'ai' && (
                <div className="flex-1 flex flex-col justify-between gap-4">
                  <div className="flex flex-col gap-2">
                    <div className="text-xs font-semibold text-[#fbf2e1]/75 mb-1">
                      Mode
                    </div>
                    {COMPUTER_MODES.map((m) => {
                      const active = aiMode === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setAiMode(m.id)}
                          className={`w-full p-3.5 rounded-[2px] border flex items-start gap-3 text-left transition-colors cursor-pointer ${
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
                          <div className="min-w-0">
                            <div className="font-display-condensed font-extrabold text-lg uppercase leading-none">
                              {m.title}
                            </div>
                            <div
                              className={`text-xs mt-1 leading-snug ${
                                active
                                  ? 'text-[#120e0b]/80'
                                  : 'text-[#fbf2e1]/70'
                              }`}
                            >
                              {m.desc}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div>
                    <div className="text-xs font-semibold text-[#fbf2e1]/75 mb-2">
                      Level
                    </div>
                    <div className="grid grid-cols-4 border border-[#fff4e4]/17 divide-x divide-[#fff4e4]/17">
                      {(
                        [
                          { id: 'easy', label: 'Easy' },
                          { id: 'medium', label: 'Medium' },
                          { id: 'hard', label: 'Hard' },
                          { id: 'topper', label: 'Topper' },
                        ] as const
                      ).map((lvl) => {
                        const active = aiLevel === lvl.id;
                        return (
                          <button
                            key={lvl.id}
                            type="button"
                            onClick={() => setAiLevel(lvl.id)}
                            className={`py-2.5 text-center text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#fbf2e1] text-[#120e0b] font-bold'
                                : 'bg-[#0e0b09]/85 text-[#fbf2e1]/75 hover:text-[#fbf2e1]'
                            }`}
                          >
                            {lvl.label}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const modeSpec =
                          COMPUTER_MODES.find((m) => m.id === aiMode) ??
                          COMPUTER_MODES[0];
                        const nextRules = modeSpec.buildRules(rulesConfig);
                        onUpdateRules(nextRules);
                        onStartAi(aiLevel, nextRules);
                      }}
                      className="mt-4 w-full py-3.5 px-4 rounded-[2px] bg-[#ff5a0a] hover:bg-[#ff6d24] text-[#120e0b] font-display-condensed font-extrabold text-xl uppercase tracking-wider cursor-pointer transition-colors"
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

                  {/* Rule Mechanics */}
                  <div className="bb-panel p-4 flex flex-col gap-3">
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#fbf2e1]/75">
                      Board Rules
                    </div>

                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="text-[#fbf2e1]/85">Move Lines</span>
                      <div className="flex border border-[#fff4e4]/20 divide-x divide-[#fff4e4]/20">
                        {(
                          [
                            { id: 'lines', label: 'Board Lines' },
                            { id: 'orthogonal', label: 'Ortho' },
                            { id: 'all', label: 'All 8' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              onUpdateRules({
                                ...rulesConfig,
                                adjacency: opt.id,
                              })
                            }
                            className={`px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                              rulesConfig.adjacency === opt.id
                                ? 'bg-[#fbf2e1] text-[#120e0b]'
                                : 'bg-[#090706] text-[#fbf2e1]/75'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="flex items-center justify-between gap-2 text-sm cursor-pointer">
                      <span className="text-[#fbf2e1]/85">
                        No 3-in-a-Row on Placement
                      </span>
                      <input
                        type="checkbox"
                        checked={rulesConfig.noWinOnPlacement}
                        onChange={(e) =>
                          onUpdateRules({
                            ...rulesConfig,
                            noWinOnPlacement: e.target.checked,
                          })
                        }
                        className="w-4 h-4 accent-[#ff5a0a]"
                      />
                    </label>

                    <label className="flex items-center justify-between gap-2 text-sm cursor-pointer">
                      <span className="text-[#fbf2e1]/85">Vanishing Marks</span>
                      <input
                        type="checkbox"
                        checked={rulesConfig.vanishingMarks}
                        onChange={(e) =>
                          onUpdateRules({
                            ...rulesConfig,
                            vanishingMarks: e.target.checked,
                          })
                        }
                        className="w-4 h-4 accent-[#ff5a0a]"
                      />
                    </label>

                    <label className="flex items-center justify-between gap-2 text-sm cursor-pointer">
                      <span className="text-[#fbf2e1]/85">
                        Shifting Board (every 4 turns)
                      </span>
                      <input
                        type="checkbox"
                        checked={rulesConfig.shiftingBoard}
                        onChange={(e) =>
                          onUpdateRules({
                            ...rulesConfig,
                            shiftingBoard: e.target.checked,
                          })
                        }
                        className="w-4 h-4 accent-[#ff5a0a]"
                      />
                    </label>

                    <div className="flex items-center justify-between text-sm">
                      <span className="text-[#fbf2e1]/85">Turn Cap</span>
                      <select
                        value={rulesConfig.maxTurns}
                        onChange={(e) =>
                          onUpdateRules({
                            ...rulesConfig,
                            maxTurns: Number(e.target.value),
                          })
                        }
                        aria-label="Turn cap"
                        className="px-2.5 py-1 rounded-[2px] bg-[#090706] border border-[#fff4e4]/20 text-xs text-[#fbf2e1]"
                      >
                        <option value={30}>30 turns</option>
                        <option value={50}>50 turns</option>
                        <option value={80}>80 turns</option>
                      </select>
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
