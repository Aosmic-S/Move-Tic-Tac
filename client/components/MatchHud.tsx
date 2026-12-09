import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Eye,
  Volume2,
  VolumeX,
  SkipForward,
  Palette,
  LogOut,
  RotateCcw,
  Trophy,
} from 'lucide-react';
import {
  BOARD_THEMES,
  DESK_OBJECTS,
  getTurnPhase,
  willShiftOnNextTurn,
} from '../../shared';
import type {
  BoardThemeId,
  DeskObjectId,
  GameState,
  PlayerId,
} from '../../shared';

interface MatchHudProps {
  gameState: GameState;
  p1Name: string;
  p2Name: string;
  localSlot: PlayerId | null; // null in local pass-and-play
  isMyTurn: boolean;
  secondsLeft: number;
  theme: BoardThemeId;
  cameraView: 'angled' | 'top';
  soundMuted: boolean;
  opponentDisconnectedSeconds: number | null;
  newlyUnlocked: DeskObjectId[];
  rematchVoted: boolean;
  opponentRematchVoted: boolean;
  isOnline: boolean;
  announcement: string;
  reducedMotion?: boolean;
  onChangeTheme: (theme: BoardThemeId) => void;
  onToggleCamera: () => void;
  onToggleSound: () => void;
  onSkipTurn: () => void;
  onRematch: () => void;
  onExitToMenu: () => void;
}

export function MatchHud({
  gameState,
  p1Name,
  p2Name,
  localSlot,
  isMyTurn,
  secondsLeft,
  theme,
  cameraView,
  soundMuted,
  opponentDisconnectedSeconds,
  newlyUnlocked,
  rematchVoted,
  opponentRematchVoted,
  isOnline,
  announcement,
  reducedMotion = false,
  onChangeTheme,
  onToggleCamera,
  onToggleSound,
  onSkipTurn,
  onRematch,
  onExitToMenu,
}: MatchHudProps) {
  const [themePickerOpen, setThemePickerOpen] = useState(false);

  const phase = getTurnPhase(gameState);
  const activeName = gameState.currentPlayer === 'P1' ? p1Name : p2Name;
  const shiftWarning =
    gameState.status === 'playing' &&
    gameState.config.shiftingBoard &&
    willShiftOnNextTurn(gameState);

  const vanishWarning =
    gameState.status === 'playing' &&
    gameState.config.vanishingMarks &&
    gameState.board.filter((c) => c?.owner === gameState.currentPlayer)
      .length >= gameState.config.maxPiecesPerPlayer;

  const outcomeTitle = (() => {
    if (gameState.status === 'won') {
      const winName = gameState.winner === 'P1' ? p1Name : p2Name;
      if (gameState.winReason === 'opponent_forfeit') {
        return `${winName} Wins by Forfeit`;
      }
      return `${winName} Wins!`;
    }
    if (gameState.status === 'draw') {
      if (gameState.drawReason === 'threefold_repetition') {
        return 'Draw · Threefold Repetition';
      }
      if (gameState.drawReason === 'turn_cap') {
        return 'Draw · Turn Cap Reached';
      }
      if (gameState.drawReason === 'simultaneous_line') {
        return 'Draw · Double Shift Line';
      }
      return 'Match Draw';
    }
    return '';
  })();

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={reducedMotion ? undefined : { opacity: 0 }}
      transition={{ duration: 0.24 }}
      className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-5"
    >
      {/* Screen-reader live turn & outcome announcements */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {/* Top HUD: Turn indicator + 20s timer */}
      <header className="flex flex-col items-center gap-2">
        <motion.div
          initial={reducedMotion ? false : { y: -18, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
          className="pointer-events-auto flex items-center justify-between gap-3 w-full max-w-xl px-3.5 py-2 rounded-xl bg-[#131316]/95 border border-zinc-800 shadow-lg"
        >
          <motion.div
            key={`${gameState.turnCount}-${gameState.currentPlayer}-${gameState.status}`}
            initial={reducedMotion ? false : { opacity: 0.4, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.2 }}
            className="flex items-center gap-2.5 min-w-0"
          >
            <span
              className={`w-3 h-3 rounded-full shrink-0 transition-colors ${
                gameState.currentPlayer === 'P1'
                  ? 'bg-amber-400'
                  : 'bg-blue-400'
              }`}
            />
            <div className="min-w-0">
              <div className="text-sm font-black text-zinc-100 truncate">
                {gameState.status === 'playing'
                  ? `${activeName}'s Turn`
                  : outcomeTitle}
              </div>
              <div className="text-[11px] uppercase tracking-wider text-zinc-400">
                {gameState.status === 'playing'
                  ? `${phase === 'placement' ? 'Place a mark' : 'Slide a mark'} · Turn ${gameState.turnCount + 1}`
                  : `Completed in ${gameState.turnCount} turns`}
              </div>
            </div>
          </motion.div>

          <div className="flex items-center gap-3 shrink-0">
            {localSlot && gameState.status === 'playing' && (
              <span className="hidden sm:inline text-xs font-semibold text-zinc-400">
                {isMyTurn ? 'Your move' : 'Waiting...'}
              </span>
            )}
            <motion.div
              animate={
                secondsLeft <= 5 &&
                gameState.status === 'playing' &&
                !reducedMotion
                  ? { scale: [1, 1.08, 1] }
                  : { scale: 1 }
              }
              transition={{
                repeat:
                  secondsLeft <= 5 && gameState.status === 'playing'
                    ? Infinity
                    : 0,
                duration: 0.65,
              }}
              className={`px-2.5 py-1 rounded-lg border text-sm font-black tabular-nums ${
                secondsLeft <= 5 && gameState.status === 'playing'
                  ? 'border-red-500/70 bg-red-500/15 text-red-300'
                  : 'border-zinc-700 bg-[#0e0e0f] text-zinc-100'
              }`}
              aria-label={`${secondsLeft} seconds left in turn`}
            >
              {gameState.status === 'playing' ? `${secondsLeft}s` : 'END'}
            </motion.div>
          </div>
        </motion.div>

        {/* Contextual compact alerts */}
        <AnimatePresence>
          {(shiftWarning ||
            vanishWarning ||
            opponentDisconnectedSeconds !== null) && (
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? undefined : { opacity: 0, y: -6 }}
              className="flex flex-wrap items-center justify-center gap-2"
            >
              {shiftWarning && (
                <span className="px-2.5 py-1 rounded-md bg-amber-500/15 border border-amber-500/40 text-xs font-semibold text-amber-300">
                  Board shifts after this turn
                </span>
              )}
              {vanishWarning && (
                <span className="px-2.5 py-1 rounded-md bg-red-500/15 border border-red-500/40 text-xs font-semibold text-red-300">
                  Placing vanishes your oldest mark
                </span>
              )}
              {opponentDisconnectedSeconds !== null && (
                <span className="px-2.5 py-1 rounded-md bg-zinc-900 border border-amber-500/60 text-xs font-semibold text-amber-300 tabular-nums">
                  Opponent disconnected · Forfeit in {opponentDisconnectedSeconds}s
                </span>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Bottom Compact Action Dock */}
      <footer className="flex flex-col items-center gap-2">
        <AnimatePresence>
          {themePickerOpen && (
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reducedMotion ? undefined : { opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-auto flex flex-wrap justify-center gap-1.5 p-2 rounded-xl bg-[#131316] border border-zinc-700 shadow-xl"
              role="radiogroup"
              aria-label="Board theme"
            >
              {BOARD_THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    onChangeTheme(t.id);
                    setThemePickerOpen(false);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition-transform active:scale-95 ${
                    theme === t.id
                      ? 'border-amber-400 bg-amber-400/15 text-amber-300'
                      : 'border-zinc-800 bg-[#1b1b1f] text-zinc-300 hover:border-zinc-600'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: t.previewColor }}
                  />
                  {t.name}
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        <motion.div
          initial={reducedMotion ? false : { y: 18, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
          className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 px-2.5 py-2 rounded-xl bg-[#131316]/95 border border-zinc-800 shadow-lg"
        >
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              setThemePickerOpen((v) => !v);
            }}
            aria-label="Switch board theme"
            aria-expanded={themePickerOpen}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-zinc-200 hover:bg-zinc-800 transition-transform active:scale-95"
          >
            <Palette className="w-4 h-4 text-amber-400" />
            <span className="hidden sm:inline">Theme</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleCamera();
            }}
            aria-label={
              cameraView === 'top'
                ? 'Switch to angled view'
                : 'Switch to top-down view'
            }
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-transform active:scale-95 ${
              cameraView === 'top'
                ? 'bg-amber-400/20 text-amber-300'
                : 'text-zinc-200 hover:bg-zinc-800'
            }`}
          >
            <Eye className="w-4 h-4" />
            <span className="hidden sm:inline">
              {cameraView === 'top' ? 'Angled' : 'Top View'}
            </span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleSound();
            }}
            aria-label={soundMuted ? 'Unmute sound' : 'Mute sound'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-zinc-200 hover:bg-zinc-800 transition-transform active:scale-95"
          >
            {soundMuted ? (
              <VolumeX className="w-4 h-4 text-zinc-400" />
            ) : (
              <Volume2 className="w-4 h-4 text-emerald-400" />
            )}
            <span className="hidden sm:inline">
              {soundMuted ? 'Muted' : 'Sound'}
            </span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            disabled={!isMyTurn || gameState.status !== 'playing'}
            onClick={(e) => {
              e.currentTarget.blur();
              onSkipTurn();
            }}
            aria-label="Skip turn"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-zinc-200 hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed transition-transform active:scale-95"
          >
            <SkipForward className="w-4 h-4" />
            <span>Skip</span>
          </button>

          <div className="w-px h-5 bg-zinc-800" />

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onExitToMenu();
            }}
            aria-label="Exit to menu"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-zinc-300 hover:bg-zinc-800 hover:text-white transition-transform active:scale-95"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Menu</span>
          </button>
        </motion.div>
      </footer>

      {/* Match Over Modal */}
      <AnimatePresence>
        {gameState.status !== 'playing' && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Match result"
            initial={reducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-black/65 p-4"
            data-testid="match-over-modal"
          >
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, scale: 0.88, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={reducedMotion ? undefined : { opacity: 0, scale: 0.94 }}
              transition={{ type: 'spring', stiffness: 320, damping: 24 }}
              className="w-full max-w-sm rounded-2xl border border-zinc-700 bg-[#141418] p-6 text-center shadow-2xl"
            >
              <motion.div
                initial={reducedMotion ? false : { scale: 0.4, rotate: -15 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{
                  type: 'spring',
                  stiffness: 380,
                  damping: 18,
                  delay: 0.08,
                }}
                className="mx-auto w-11 h-11 rounded-full bg-amber-400/15 border border-amber-400/40 flex items-center justify-center mb-3"
              >
                <Trophy className="w-5 h-5 text-amber-400" />
              </motion.div>
              <h2 className="text-2xl font-black text-zinc-100">
                {outcomeTitle}
              </h2>
              <p className="text-xs uppercase tracking-[0.2em] text-zinc-400 mt-1 tabular-nums">
                {gameState.turnCount} Turns Played
              </p>

              {newlyUnlocked.length > 0 && (
                <motion.div
                  initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.16 }}
                  className="mt-4 p-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-left"
                >
                  <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                    New Desk Object Unlocked!
                  </div>
                  <div className="text-sm font-bold text-zinc-100 mt-0.5">
                    {newlyUnlocked
                      .map(
                        (id) =>
                          DESK_OBJECTS.find((o) => o.id === id)?.name ?? id,
                      )
                      .join(', ')}
                  </div>
                </motion.div>
              )}

              <div className="mt-5 flex flex-col gap-2.5">
                <motion.button
                  type="button"
                  data-start="true"
                  disabled={isOnline && rematchVoted}
                  whileTap={reducedMotion ? undefined : { scale: 0.97 }}
                  onClick={onRematch}
                  className="w-full py-3 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:bg-zinc-800 disabled:text-zinc-300 text-zinc-950 font-black text-sm uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  {isOnline
                    ? rematchVoted
                      ? 'Waiting for Opponent...'
                      : opponentRematchVoted
                        ? 'Accept Rematch'
                        : 'Vote Rematch'
                    : 'Rematch'}
                </motion.button>
                <button
                  type="button"
                  onClick={onExitToMenu}
                  className="w-full py-2.5 px-4 rounded-xl border border-zinc-700 bg-[#1b1b20] hover:border-zinc-500 text-sm font-semibold text-zinc-200"
                >
                  Back to Menu
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
