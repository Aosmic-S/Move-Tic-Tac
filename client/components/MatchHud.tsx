import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Eye,
  Volume2,
  VolumeX,
  SkipForward,
  Palette,
  LogOut,
  RotateCcw,
  Crown,
  Handshake,
  X,
  LayoutGrid,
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
  p1Object: DeskObjectId;
  p2Object: DeskObjectId;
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
  blockedNotice?: string | null;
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
  p1Object,
  p2Object,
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
  blockedNotice = null,
  reducedMotion = false,
  onChangeTheme,
  onToggleCamera,
  onToggleSound,
  onSkipTurn,
  onRematch,
  onExitToMenu,
}: MatchHudProps) {
  const [themePickerOpen, setThemePickerOpen] = useState(false);
  const [inspectingBoard, setInspectingBoard] = useState(false);

  // Reset board-inspection mode whenever a fresh match starts
  useEffect(() => {
    if (gameState.status === 'playing') {
      setInspectingBoard(false);
    }
  }, [gameState.status, gameState.turnCount]);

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

  const p1ObjMeta = DESK_OBJECTS.find((o) => o.id === p1Object) ?? DESK_OBJECTS[0];
  const p2ObjMeta = DESK_OBJECTS.find((o) => o.id === p2Object) ?? DESK_OBJECTS[1];

  const isWin = gameState.status === 'won';
  const isDraw = gameState.status === 'draw';
  const winnerSlot = gameState.winner;

  const didLocalLose =
    isWin && localSlot !== null && winnerSlot !== null && winnerSlot !== localSlot;

  const outcomeTitle = (() => {
    if (isWin) {
      if (localSlot) {
        return winnerSlot === localSlot ? 'You Won!' : `${winnerSlot === 'P1' ? p1Name : p2Name} Won`;
      }
      const winName = winnerSlot === 'P1' ? p1Name : p2Name;
      return `${winName} Won!`;
    }
    if (isDraw) {
      return 'Draw';
    }
    return '';
  })();

  const outcomeMethod = (() => {
    if (isWin) {
      if (gameState.winReason === 'opponent_forfeit') return 'by abandonment';
      return 'by 3-in-a-row';
    }
    if (isDraw) {
      if (gameState.drawReason === 'threefold_repetition') return 'by repetition';
      if (gameState.drawReason === 'turn_cap') return 'by move cap';
      if (gameState.drawReason === 'simultaneous_line') return 'by double shift';
      return 'by agreement';
    }
    return '';
  })();

  const scoreReadout = isDraw
    ? '½ - ½'
    : winnerSlot === 'P1'
      ? '1 - 0'
      : '0 - 1';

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

      {/* Top HUD: Turn indicator + 20s timer in twilight horizon theme */}
      <header className="flex flex-col items-center gap-2">
        <motion.div
          initial={reducedMotion ? false : { y: -18, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
          className="pointer-events-auto flex items-center justify-between gap-3 w-full max-w-xl px-4 py-2.5 rounded-xl bg-[#0d192e]/78 border border-[#faf6d8]/22 shadow-xl"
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
                  ? 'bg-[#fde68a]'
                  : 'bg-sky-300'
              }`}
            />
            <div className="min-w-0">
              <div className="font-display-marker text-base sm:text-lg tracking-wide text-[#faf6d8] title-text-shadow truncate leading-tight">
                {gameState.status === 'playing'
                  ? `${activeName}'s Turn`
                  : `${outcomeTitle} · ${scoreReadout}`}
              </div>
              <div className="text-[11px] uppercase tracking-wider text-[#cbd9ed]">
                {gameState.status === 'playing'
                  ? `${phase === 'placement' ? 'Place a mark (no 3-in-a-row yet)' : 'Slide a mark'} · Turn ${gameState.turnCount + 1}`
                  : `${outcomeMethod} · ${gameState.turnCount} turns`}
              </div>
            </div>
          </motion.div>

          <div className="flex items-center gap-3 shrink-0">
            {localSlot && gameState.status === 'playing' && (
              <span className="hidden sm:inline text-xs font-semibold text-[#e5eef9]">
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
              className={`px-2.5 py-1 rounded-lg border font-display-marker text-base tabular-nums ${
                secondsLeft <= 5 && gameState.status === 'playing'
                  ? 'border-red-400/75 bg-red-500/20 text-red-200'
                  : 'border-[#faf6d8]/25 bg-[#081223]/80 text-[#faf6d8]'
              }`}
              aria-label={`${secondsLeft} seconds left in turn`}
            >
              {gameState.status === 'playing' ? `${secondsLeft}s` : scoreReadout}
            </motion.div>
          </div>
        </motion.div>

        {/* Contextual compact alerts */}
        <AnimatePresence>
          {(blockedNotice ||
            shiftWarning ||
            vanishWarning ||
            opponentDisconnectedSeconds !== null) && (
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? undefined : { opacity: 0, y: -6 }}
              className="flex flex-wrap items-center justify-center gap-2"
            >
              {blockedNotice && (
                <span
                  role="status"
                  data-testid="blocked-placement-notice"
                  className="px-3 py-1 rounded-md bg-[#3c161b]/90 border border-red-400/60 text-xs font-semibold text-red-100 shadow-lg"
                >
                  {blockedNotice}
                </span>
              )}
              {shiftWarning && (
                <span className="px-2.5 py-1 rounded-md bg-[#0d192e]/85 border border-[#fde68a]/45 text-xs font-semibold text-[#fde68a] shadow">
                  Board shifts after this turn
                </span>
              )}
              {vanishWarning && (
                <span className="px-2.5 py-1 rounded-md bg-[#3c161b]/85 border border-red-400/50 text-xs font-semibold text-red-200 shadow">
                  Placing vanishes your oldest mark
                </span>
              )}
              {opponentDisconnectedSeconds !== null && (
                <span className="px-2.5 py-1 rounded-md bg-[#0d192e]/90 border border-[#fde68a]/60 text-xs font-semibold text-[#fde68a] tabular-nums shadow">
                  Opponent disconnected · Forfeit in {opponentDisconnectedSeconds}s
                </span>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Bottom Compact Action Dock (or Chess-style Post-Match Review Strip when inspecting board) */}
      <footer className="flex flex-col items-center gap-2">
        <AnimatePresence>
          {themePickerOpen && (
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reducedMotion ? undefined : { opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-auto flex flex-wrap justify-center gap-1.5 p-2 rounded-xl bg-[#0d192e]/88 border border-[#faf6d8]/22 shadow-2xl"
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
                      ? 'border-[#faf6d8] bg-[#faf6d8]/18 text-[#faf6d8]'
                      : 'border-[#faf6d8]/15 bg-[#081223]/75 text-[#cbd9ed] hover:border-[#faf6d8]/45'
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

        {gameState.status !== 'playing' && inspectingBoard ? (
          <motion.div
            initial={reducedMotion ? false : { y: 14, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 max-w-[calc(100vw-24px)] px-3 py-2 rounded-xl bg-[#0d192e]/90 border border-[#faf6d8]/25 shadow-2xl"
          >
            <span className="font-display-marker text-sm sm:text-base text-[#faf6d8] px-1 whitespace-nowrap tabular-nums">
              {outcomeTitle} · {scoreReadout}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setInspectingBoard(false)}
                className="px-2.5 py-1.5 rounded-lg bg-[#162744] hover:bg-[#1f355c] border border-[#faf6d8]/15 text-xs font-bold text-[#e5eef9] whitespace-nowrap"
              >
                Result Card
              </button>
              <button
                type="button"
                data-start="true"
                disabled={isOnline && rematchVoted}
                onClick={onRematch}
                className="px-3 py-1.5 rounded-lg bg-[#faf6d8] hover:bg-[#fde68a] disabled:bg-[#182946] disabled:text-zinc-400 text-[#0d192e] font-display-marker text-xs uppercase tracking-wider inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Rematch
              </button>
              <button
                type="button"
                onClick={onExitToMenu}
                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#cbd9ed] hover:bg-white/10 whitespace-nowrap"
              >
                Menu
              </button>
            </div>
          </motion.div>
        ) : (
          <motion.div
            initial={reducedMotion ? false : { y: 18, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 px-3 py-2 rounded-xl bg-[#0d192e]/78 border border-[#faf6d8]/22 shadow-xl"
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
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#faf6d8] hover:bg-white/10 transition-transform active:scale-95"
            >
              <Palette className="w-4 h-4 text-[#fde68a]" />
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
                  ? 'bg-[#faf6d8]/20 text-[#fde68a]'
                  : 'text-[#faf6d8] hover:bg-white/10'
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
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#faf6d8] hover:bg-white/10 transition-transform active:scale-95"
            >
              {soundMuted ? (
                <VolumeX className="w-4 h-4 text-[#cbd9ed]" />
              ) : (
                <Volume2 className="w-4 h-4 text-emerald-300" />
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
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#faf6d8] hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed transition-transform active:scale-95"
            >
              <SkipForward className="w-4 h-4" />
              <span>Skip</span>
            </button>

            <div className="w-px h-5 bg-[#faf6d8]/20" />

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onExitToMenu();
              }}
              aria-label="Exit to menu"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#e5eef9] hover:bg-white/10 hover:text-[#faf6d8] transition-transform active:scale-95"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Menu</span>
            </button>
          </motion.div>
        )}
      </footer>

      {/* Chess-style Post-Match Summary Card harmonized with Homescreen Horizon Palette */}
      <AnimatePresence>
        {gameState.status !== 'playing' && !inspectingBoard && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Match result"
            initial={reducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#081223]/35 p-4"
            data-testid="match-over-modal"
          >
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, scale: 0.9, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={reducedMotion ? undefined : { opacity: 0, scale: 0.94 }}
              transition={{ type: 'spring', stiffness: 320, damping: 25 }}
              className="w-full max-w-[360px] rounded-2xl overflow-hidden border border-[#faf6d8]/25 bg-[#0d192e]/95 shadow-2xl"
            >
              {/* Colored Result Header Banner (Chess.com structure + Horizon Meadow/Sky colors) */}
              <div
                className={`relative px-5 py-4 text-center ${
                  isDraw
                    ? 'bg-[#3b4e69]'
                    : didLocalLose
                      ? 'bg-[#a63632]'
                      : 'bg-[#4b8541]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setInspectingBoard(true)}
                  aria-label="Minimize result to view board"
                  className="absolute right-3 top-3 p-1 rounded-md text-[#faf6d8]/85 hover:text-[#faf6d8] hover:bg-black/20"
                >
                  <X className="w-4 h-4" />
                </button>

                <div className="inline-flex items-center justify-center gap-2">
                  {isWin ? (
                    <Crown className="w-5 h-5 text-[#fde68a]" />
                  ) : (
                    <Handshake className="w-5 h-5 text-[#e5eef9]" />
                  )}
                  <h2 className="font-display-marker text-2xl sm:text-3xl tracking-wide text-[#faf6d8] title-text-shadow">
                    {outcomeTitle}
                  </h2>
                </div>
                <p className="text-xs font-semibold uppercase tracking-widest text-[#faf6d8]/90 mt-0.5">
                  {outcomeMethod}
                </p>
              </div>

              {/* Matchup & Score Row (P1 vs P2 with 1 - 0 / 1/2 - 1/2) */}
              <div className="p-5">
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                  {/* P1 tile */}
                  <div className="flex flex-col items-center text-center min-w-0">
                    <div
                      className={`relative w-12 h-12 rounded-xl flex items-center justify-center font-black text-sm border-2 ${
                        winnerSlot === 'P1'
                          ? 'border-[#6db35d] bg-[#142542] text-[#fde68a]'
                          : 'border-[#faf6d8]/18 bg-[#081223] text-[#cbd9ed]'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-full"
                        style={{ backgroundColor: p1ObjMeta.accentColor }}
                      />
                      {winnerSlot === 'P1' && (
                        <span
                          aria-label="Winner"
                          className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-[#6db35d] text-[#081223] flex items-center justify-center shadow"
                        >
                          <Crown className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                    <div className="mt-2 text-xs font-bold text-[#faf6d8] truncate w-full">
                      {p1Name}
                    </div>
                    <div className="text-[11px] text-[#cbd9ed] truncate w-full">
                      {p1ObjMeta.name}
                    </div>
                  </div>

                  {/* Center Score */}
                  <div className="text-center px-1">
                    <div className="font-display-marker text-2xl sm:text-3xl text-[#faf6d8] tabular-nums tracking-tight title-text-shadow">
                      {scoreReadout}
                    </div>
                    <div className="text-[10px] uppercase tracking-widest text-[#cbd9ed] mt-0.5 tabular-nums">
                      {gameState.turnCount} Moves
                    </div>
                  </div>

                  {/* P2 tile */}
                  <div className="flex flex-col items-center text-center min-w-0">
                    <div
                      className={`relative w-12 h-12 rounded-xl flex items-center justify-center font-black text-sm border-2 ${
                        winnerSlot === 'P2'
                          ? 'border-[#6db35d] bg-[#142542] text-sky-300'
                          : 'border-[#faf6d8]/18 bg-[#081223] text-[#cbd9ed]'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-full"
                        style={{ backgroundColor: p2ObjMeta.accentColor }}
                      />
                      {winnerSlot === 'P2' && (
                        <span
                          aria-label="Winner"
                          className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-[#6db35d] text-[#081223] flex items-center justify-center shadow"
                        >
                          <Crown className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                    <div className="mt-2 text-xs font-bold text-[#faf6d8] truncate w-full">
                      {p2Name}
                    </div>
                    <div className="text-[11px] text-[#cbd9ed] truncate w-full">
                      {p2ObjMeta.name}
                    </div>
                  </div>
                </div>

                {/* Unlocked Object Callout */}
                {newlyUnlocked.length > 0 && (
                  <motion.div
                    initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mt-4 p-2.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 text-center"
                  >
                    <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                      Unlocked Desk Piece
                    </div>
                    <div className="text-xs font-bold text-[#faf6d8] mt-0.5">
                      {newlyUnlocked
                        .map(
                          (id) =>
                            DESK_OBJECTS.find((o) => o.id === id)?.name ?? id,
                        )
                        .join(', ')}
                    </div>
                  </motion.div>
                )}

                {/* Action Stack */}
                <div className="mt-5 flex flex-col gap-2">
                  <motion.button
                    type="button"
                    data-start="true"
                    disabled={isOnline && rematchVoted}
                    whileTap={reducedMotion ? undefined : { scale: 0.98 }}
                    onClick={onRematch}
                    className="w-full py-3 px-4 rounded-xl bg-[#faf6d8] hover:bg-[#fde68a] disabled:bg-[#192b4a] disabled:text-zinc-400 text-[#0d192e] font-display-marker text-base uppercase tracking-wider inline-flex items-center justify-center gap-2 shadow cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    {isOnline
                      ? rematchVoted
                        ? 'Waiting for Opponent...'
                        : opponentRematchVoted
                          ? 'Accept Rematch'
                          : 'Rematch'
                      : 'Rematch'}
                  </motion.button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setInspectingBoard(true)}
                      className="py-2.5 px-3 rounded-xl bg-[#162744] hover:bg-[#1f355c] border border-[#faf6d8]/15 text-xs font-bold text-[#faf6d8] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                      View Board
                    </button>
                    <button
                      type="button"
                      onClick={onExitToMenu}
                      className="py-2.5 px-3 rounded-xl bg-[#162744] hover:bg-[#1f355c] border border-[#faf6d8]/15 text-xs font-bold text-[#e5eef9] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      New Mode
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
