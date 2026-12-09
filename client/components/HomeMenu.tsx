import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Volume2,
  VolumeX,
  Eye,
  Sparkles,
  Copy,
  Check,
  ArrowLeft,
} from 'lucide-react';
import { DESK_OBJECTS } from '../../shared';
import type { AiDifficulty, RulesConfig } from '../../shared';

interface HomeMenuProps {
  playerName: string;
  wins: number;
  unlockedCount: number;
  rulesConfig: RulesConfig;
  soundMuted: boolean;
  reducedMotion: boolean;
  highContrast: boolean;
  friendRoomCode: string | null;
  casualSearching: boolean;
  networkError: string | null;
  initialJoinCode?: string;
  onUpdateName: (name: string) => void;
  onUpdateRules: (config: RulesConfig) => void;
  onToggleSound: () => void;
  onToggleReducedMotion: () => void;
  onToggleHighContrast: () => void;
  onStartLocal: () => void;
  onStartAi: (difficulty: AiDifficulty) => void;
  onCreateFriendRoom: () => void;
  onJoinFriendRoom: (code: string) => void;
  onCancelFriendRoom: () => void;
  onStartCasual: () => void;
  onCancelCasual: () => void;
}

export function HomeMenu({
  playerName,
  wins,
  unlockedCount,
  rulesConfig,
  soundMuted,
  reducedMotion,
  highContrast,
  friendRoomCode,
  casualSearching,
  networkError,
  initialJoinCode = '',
  onUpdateName,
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
}: HomeMenuProps) {
  const [subPanel, setSubPanel] = useState<'none' | 'ai' | 'friend' | 'settings'>(
    initialJoinCode ? 'friend' : 'none',
  );
  const [hoveredId, setHoveredId] = useState<string>('local');
  const [joinCode, setJoinCode] = useState(initialJoinCode.toUpperCase());
  const [copiedLink, setCopiedLink] = useState(false);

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

  const primaryActions = [
    {
      id: 'local',
      label: 'Local Pass & Play',
      detail: '2P Same Desk',
      isStart: true,
      onClick: onStartLocal,
    },
    {
      id: 'ai',
      label: 'Vs Computer',
      detail: '4 Skill Tiers',
      isStart: false,
      onClick: () => setSubPanel('ai'),
    },
    {
      id: 'friend',
      label: 'Play a Friend',
      detail: 'Room Code',
      isStart: false,
      onClick: () => setSubPanel('friend'),
    },
    {
      id: 'casual',
      label: 'Online Casual',
      detail: 'Quick Match',
      isStart: false,
      onClick: onStartCasual,
    },
    {
      id: 'settings',
      label: 'Options & Rules',
      detail: 'Board & Audio',
      isStart: false,
      onClick: () => setSubPanel('settings'),
    },
  ] as const;

  const isDrawerOpen =
    subPanel !== 'none' || Boolean(friendRoomCode) || casualSearching;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reducedMotion ? 0.05 : 0.35 }}
      className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-6 sm:px-12 sm:py-10"
      data-testid="home-menu"
    >
      {/* Top Bar: Expressive Hand-Brushed Title (left) + quiet progress & mute (right) */}
      <header className="flex items-start justify-between gap-4">
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
          className="pointer-events-auto select-none"
        >
          <h1 className="font-display-marker text-4xl sm:text-5xl lg:text-6xl leading-none tracking-wide text-[#faf6d8] title-text-shadow">
            MOVE TIC TAC
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm font-semibold uppercase tracking-[0.28em] text-[#e5eef9] title-text-shadow">
            Desk Marks In Motion
          </p>
        </motion.div>

        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.08 }}
          className="pointer-events-auto flex items-center gap-4"
        >
          <div className="hidden sm:flex items-center gap-2.5 text-xs font-semibold text-[#f1f5f9] menu-item-shadow tabular-nums">
            <span>{wins} Wins</span>
            <span aria-hidden="true" className="opacity-60">
              ·
            </span>
            <span>
              {unlockedCount}/{DESK_OBJECTS.length} Objects
            </span>
          </div>
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundMuted ? 'Unmute audio' : 'Mute audio'}
            className="p-2.5 rounded-lg bg-[#0d192e]/65 hover:bg-[#0d192e]/85 border border-[#faf6d8]/22 text-[#faf6d8] transition-transform active:scale-95 shadow-lg"
          >
            {soundMuted ? (
              <VolumeX className="w-4 h-4 text-zinc-300" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#faf6d8]" />
            )}
          </button>
        </motion.div>
      </header>

      {/* Mid-Left Vertical Floating Menu (upper sky on mobile, mid-left on desktop) */}
      <main className="mt-6 mb-auto sm:my-auto flex flex-col justify-center">
        <AnimatePresence mode="wait">
          {!isDrawerOpen ? (
            <motion.nav
              key="main-vertical-menu"
              aria-label="Game modes"
              initial={reducedMotion ? false : { opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reducedMotion ? undefined : { opacity: 0, x: -16 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-auto flex flex-col items-start gap-3 sm:gap-4 max-w-md"
            >
              {primaryActions.map((item, idx) => {
                const isActive = hoveredId === item.id;
                return (
                  <motion.button
                    key={item.id}
                    type="button"
                    data-start={item.isStart ? 'true' : undefined}
                    onClick={item.onClick}
                    onMouseEnter={() => setHoveredId(item.id)}
                    onFocus={() => setHoveredId(item.id)}
                    initial={reducedMotion ? false : { opacity: 0, x: -24 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{
                      duration: 0.38,
                      delay: reducedMotion ? 0 : 0.08 + idx * 0.055,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    whileHover={reducedMotion ? undefined : { x: 10 }}
                    whileTap={reducedMotion ? undefined : { scale: 0.97 }}
                    className="group relative flex items-baseline gap-3.5 py-1 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#faf6d8] rounded-sm cursor-pointer"
                  >
                    <span
                      className={`font-display-marker text-xl sm:text-2xl lg:text-[26px] uppercase tracking-wider menu-item-shadow transition-colors duration-150 ${
                        isActive
                          ? 'text-[#faf6d8]'
                          : 'text-[#e8eef7]/85 group-hover:text-[#faf6d8]'
                      }`}
                    >
                      {item.label}
                    </span>

                    <span
                      className={`hidden sm:inline text-[11px] font-semibold uppercase tracking-[0.18em] transition-opacity duration-150 menu-item-shadow ${
                        isActive
                          ? 'opacity-95 text-[#fde68a]'
                          : 'opacity-0 group-hover:opacity-80 text-zinc-200'
                      }`}
                    >
                      {item.detail}
                    </span>

                    {/* Animated chalk underline when focused/hovered */}
                    {isActive && (
                      <motion.span
                        layoutId="menu-underline"
                        transition={{
                          type: 'spring',
                          stiffness: 420,
                          damping: 32,
                        }}
                        className="absolute -bottom-0.5 left-0 right-6 h-[2.5px] rounded-full bg-[#faf6d8]"
                      />
                    )}
                  </motion.button>
                );
              })}
            </motion.nav>
          ) : (
            <motion.section
              key="sub-drawer"
              aria-label="Game options"
              initial={reducedMotion ? false : { opacity: 0, x: -24, scale: 0.98 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={reducedMotion ? undefined : { opacity: 0, x: -16, scale: 0.98 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-auto w-full max-w-sm rounded-2xl border border-[#faf6d8]/22 bg-[#0d192e]/80 p-5 shadow-2xl"
            >
              {/* Vs Computer difficulty selector */}
              {subPanel === 'ai' && (
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between mb-1">
                    <h2 className="font-display-marker text-xl uppercase tracking-wider text-[#faf6d8] title-text-shadow">
                      Choose Difficulty
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSubPanel('none')}
                      aria-label="Back to main menu"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#e5eef9] hover:text-[#faf6d8] px-2 py-1 rounded-md hover:bg-white/10"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Back
                    </button>
                  </div>
                  {(
                    [
                      { id: 'easy', label: 'Easy', desc: 'Carefree bench doodle' },
                      { id: 'medium', label: 'Medium', desc: 'Blocks & spots wins' },
                      { id: 'hard', label: 'Hard', desc: 'Depth-4 tactical lookahead' },
                      { id: 'topper', label: 'Topper', desc: 'Class valedictorian · draw-aware' },
                    ] as const
                  ).map((d) => (
                    <motion.button
                      key={d.id}
                      type="button"
                      whileHover={reducedMotion ? undefined : { x: 6 }}
                      whileTap={reducedMotion ? undefined : { scale: 0.98 }}
                      onClick={() => onStartAi(d.id)}
                      className="w-full text-left px-3.5 py-2.5 rounded-xl border border-[#faf6d8]/15 bg-[#091324]/65 hover:border-[#faf6d8]/65 hover:bg-[#142544]/80 transition-colors cursor-pointer"
                    >
                      <div className="font-display-marker text-base tracking-wide text-[#faf6d8]">
                        {d.label}
                      </div>
                      <div className="text-xs text-[#cbd9ed]">{d.desc}</div>
                    </motion.button>
                  ))}
                </div>
              )}

              {/* Play a Friend lobby */}
              {subPanel === 'friend' && !friendRoomCode && (
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display-marker text-xl uppercase tracking-wider text-[#faf6d8] title-text-shadow">
                      Play a Friend
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSubPanel('none')}
                      aria-label="Back to main menu"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#e5eef9] hover:text-[#faf6d8] px-2 py-1 rounded-md hover:bg-white/10"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Back
                    </button>
                  </div>

                  <label className="flex flex-col gap-1 text-xs text-[#e5eef9]">
                    Your Nickname
                    <input
                      type="text"
                      maxLength={20}
                      value={playerName}
                      onChange={(e) => onUpdateName(e.target.value)}
                      className="px-3 py-2 rounded-lg bg-[#081223]/80 border border-[#faf6d8]/20 text-sm text-[#faf6d8] focus:outline-none focus:border-[#faf6d8]"
                    />
                  </label>

                  <motion.button
                    type="button"
                    whileTap={reducedMotion ? undefined : { scale: 0.97 }}
                    onClick={onCreateFriendRoom}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#faf6d8] hover:bg-[#fde68a] text-[#0d192e] font-display-marker text-base uppercase tracking-wider cursor-pointer shadow"
                  >
                    Create Room
                  </motion.button>

                  <div className="flex items-center gap-2 pt-2 border-t border-[#faf6d8]/15">
                    <input
                      type="text"
                      maxLength={6}
                      placeholder="6-CHAR CODE"
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      aria-label="Room code"
                      className="flex-1 px-3 py-2 rounded-lg bg-[#081223]/80 border border-[#faf6d8]/20 text-sm font-mono uppercase tracking-widest text-[#faf6d8] focus:outline-none focus:border-[#fde68a]"
                    />
                    <button
                      type="button"
                      disabled={joinCode.trim().length !== 6}
                      onClick={() => onJoinFriendRoom(joinCode.trim())}
                      className="px-4 py-2 rounded-lg bg-[#5b87c4] hover:bg-[#6e9ad6] disabled:bg-[#16233b] disabled:text-zinc-400 text-white font-bold text-sm"
                    >
                      Join
                    </button>
                  </div>

                  {networkError && (
                    <p role="alert" className="text-xs text-red-300">
                      {networkError}
                    </p>
                  )}
                </div>
              )}

              {/* Waiting inside created Friend Room */}
              {friendRoomCode && (
                <div className="flex flex-col gap-3 text-center">
                  <p className="text-xs uppercase tracking-[0.2em] text-[#e5eef9]">
                    Waiting for Opponent
                  </p>
                  <div
                    className="text-3xl font-black font-mono tracking-[0.25em] text-[#fde68a] py-2 bg-[#081223]/80 rounded-xl border border-[#faf6d8]/20"
                    data-testid="room-code-display"
                  >
                    {friendRoomCode}
                  </div>
                  <button
                    type="button"
                    onClick={copyInvite}
                    className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-[#faf6d8]/20 bg-[#142544]/75 hover:border-[#faf6d8]/50 text-sm font-semibold text-[#faf6d8]"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-300" />
                        Invite Link Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        Copy Share Link
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onCancelFriendRoom}
                    className="text-xs text-[#cbd9ed] hover:text-[#faf6d8] py-1"
                  >
                    Leave Room
                  </button>
                </div>
              )}

              {/* Casual Matchmaking queue */}
              {casualSearching && (
                <div className="flex flex-col gap-3 text-center py-2">
                  <div className="mx-auto w-8 h-8 rounded-full border-2 border-[#faf6d8]/20 border-t-[#faf6d8] animate-spin" />
                  <p className="text-sm font-bold text-[#faf6d8]">
                    Finding an opponent across the hall...
                  </p>
                  <button
                    type="button"
                    onClick={onCancelCasual}
                    className="py-2 px-4 rounded-lg border border-[#faf6d8]/20 bg-[#142544]/75 text-xs font-semibold text-[#faf6d8] hover:border-[#faf6d8]/50"
                  >
                    Cancel Search
                  </button>
                </div>
              )}

              {/* Rules & Accessibility Panel */}
              {subPanel === 'settings' && (
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display-marker text-xl uppercase tracking-wider text-[#faf6d8] title-text-shadow">
                      Options & Rules
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSubPanel('none')}
                      aria-label="Back to main menu"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#e5eef9] hover:text-[#faf6d8] px-2 py-1 rounded-md hover:bg-white/10"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Back
                    </button>
                  </div>

                  <div className="flex items-center justify-between text-sm">
                    <span className="text-[#e5eef9]">Adjacency</span>
                    <div className="flex rounded-lg border border-[#faf6d8]/20 overflow-hidden">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateRules({ ...rulesConfig, adjacency: 'all' })
                        }
                        className={`px-2.5 py-1 text-xs font-semibold ${
                          rulesConfig.adjacency === 'all'
                            ? 'bg-[#faf6d8] text-[#0d192e]'
                            : 'bg-[#091324]/75 text-[#cbd9ed]'
                        }`}
                      >
                        + Diagonals
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateRules({
                            ...rulesConfig,
                            adjacency: 'orthogonal',
                          })
                        }
                        className={`px-2.5 py-1 text-xs font-semibold ${
                          rulesConfig.adjacency === 'orthogonal'
                            ? 'bg-[#faf6d8] text-[#0d192e]'
                            : 'bg-[#091324]/75 text-[#cbd9ed]'
                        }`}
                      >
                        Orthogonal
                      </button>
                    </div>
                  </div>

                  <label className="flex items-center justify-between gap-2 text-sm cursor-pointer">
                    <span className="text-[#e5eef9]">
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
                      className="w-4 h-4 accent-[#faf6d8]"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-2 text-sm cursor-pointer">
                    <span className="text-[#e5eef9]">Vanishing Marks</span>
                    <input
                      type="checkbox"
                      checked={rulesConfig.vanishingMarks}
                      onChange={(e) =>
                        onUpdateRules({
                          ...rulesConfig,
                          vanishingMarks: e.target.checked,
                        })
                      }
                      className="w-4 h-4 accent-[#faf6d8]"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-2 text-sm cursor-pointer">
                    <span className="text-[#e5eef9]">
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
                      className="w-4 h-4 accent-[#faf6d8]"
                    />
                  </label>

                  <div className="flex items-center justify-between text-sm">
                    <span className="text-[#e5eef9]">Turn Cap</span>
                    <select
                      value={rulesConfig.maxTurns}
                      onChange={(e) =>
                        onUpdateRules({
                          ...rulesConfig,
                          maxTurns: Number(e.target.value),
                        })
                      }
                      aria-label="Turn cap"
                      className="px-2 py-1 rounded-lg bg-[#081223]/80 border border-[#faf6d8]/20 text-xs text-[#faf6d8]"
                    >
                      <option value={30}>30 turns</option>
                      <option value={50}>50 turns</option>
                      <option value={80}>80 turns</option>
                    </select>
                  </div>

                  <div className="border-t border-[#faf6d8]/15 pt-2.5 flex flex-col gap-2">
                    <label className="flex items-center justify-between text-sm cursor-pointer">
                      <span className="inline-flex items-center gap-1.5 text-[#e5eef9]">
                        <Sparkles className="w-3.5 h-3.5 text-[#fde68a]" />
                        Reduced Motion
                      </span>
                      <input
                        type="checkbox"
                        checked={reducedMotion}
                        onChange={onToggleReducedMotion}
                        className="w-4 h-4 accent-[#faf6d8]"
                      />
                    </label>

                    <label className="flex items-center justify-between text-sm cursor-pointer">
                      <span className="inline-flex items-center gap-1.5 text-[#e5eef9]">
                        <Eye className="w-3.5 h-3.5 text-[#fde68a]" />
                        High Contrast
                      </span>
                      <input
                        type="checkbox"
                        checked={highContrast}
                        onChange={onToggleHighContrast}
                        className="w-4 h-4 accent-[#faf6d8]"
                      />
                    </label>
                  </div>
                </div>
              )}
            </motion.section>
          )}
        </AnimatePresence>
      </main>

      {/* Bottom flat control hint + mobile progress */}
      <footer className="flex items-center justify-between text-xs text-[#e5eef9]/85 menu-item-shadow">
        <span className="sm:hidden tabular-nums">
          {wins} Wins · {unlockedCount}/{DESK_OBJECTS.length} Objects
        </span>
        <span className="hidden md:inline tracking-wide">
          Tap or Arrows + Enter to play · V Top View · M Mute
        </span>
      </footer>
    </motion.div>
  );
}
