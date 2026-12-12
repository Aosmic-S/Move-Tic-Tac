import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Crown,
  Eye,
  Handshake,
  LayoutGrid,
  LogOut,
  MessageSquare,
  Palette,
  RotateCcw,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  BOARD_THEMES,
  DESK_OBJECTS,
  getTurnPhase,
  willShiftOnNextTurn,
} from '../../shared';
import type {
  BoardThemeId,
  ChatMessage,
  DeskObjectId,
  GameState,
  PlayerId,
} from '../../shared';
import { MatchChatPanel } from './MatchChatPanel';

interface MatchHudProps {
  gameState: GameState;
  p1Name: string;
  p2Name: string;
  p1Object: DeskObjectId;
  p2Object: DeskObjectId;
  localSlot: PlayerId | null;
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
  chatMessages?: ChatMessage[];
  chatSending?: boolean;
  chatError?: string | null;
  onSendChat?: (text: string) => void;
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
  chatMessages = [],
  chatSending = false,
  chatError = null,
  onSendChat,
  onChangeTheme,
  onToggleCamera,
  onToggleSound,
  onSkipTurn,
  onRematch,
  onExitToMenu,
}: MatchHudProps) {
  const [themePickerOpen, setThemePickerOpen] = useState(false);
  const [inspectingBoard, setInspectingBoard] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [seenCount, setSeenCount] = useState(chatMessages.length);

  useEffect(() => {
    if (gameState.status === 'playing') {
      setInspectingBoard(false);
    }
  }, [gameState.status, gameState.turnCount]);

  useEffect(() => {
    if (chatOpen) {
      setSeenCount(chatMessages.length);
    }
  }, [chatOpen, chatMessages.length]);

  const unreadCount = chatOpen
    ? 0
    : chatMessages
        .slice(seenCount)
        .filter((m) => localSlot === null || m.senderSlot !== localSlot).length;

  const opponentDisplayName =
    localSlot === 'P2' ? p1Name : p2Name;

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

  const p1ObjMeta =
    DESK_OBJECTS.find((o) => o.id === p1Object) ?? DESK_OBJECTS[0];
  const p2ObjMeta =
    DESK_OBJECTS.find((o) => o.id === p2Object) ?? DESK_OBJECTS[1];

  const isWin = gameState.status === 'won';
  const isDraw = gameState.status === 'draw';
  const winnerSlot = gameState.winner;

  const didLocalLose =
    isWin &&
    localSlot !== null &&
    winnerSlot !== null &&
    winnerSlot !== localSlot;

  const outcomeTitle = (() => {
    if (isWin) {
      if (localSlot) {
        return winnerSlot === localSlot
          ? 'YOU WON'
          : `${(winnerSlot === 'P1' ? p1Name : p2Name).toUpperCase()} WON`;
      }
      const winName = winnerSlot === 'P1' ? p1Name : p2Name;
      return `${winName.toUpperCase()} WON`;
    }
    if (isDraw) {
      return 'DRAW';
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
      initial={false}
      animate={{ opacity: 1 }}
      exit={reducedMotion ? undefined : { opacity: 0 }}
      transition={{ duration: 0.16 }}
      className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-5"
    >
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {/* Top Sharp Backbench Turn Bar */}
      <header className="flex flex-col items-center gap-2">
        <div className="pointer-events-auto flex items-center justify-between gap-3 w-full max-w-xl px-4 py-2.5 bb-panel shadow-xl">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`w-2.5 h-2.5 rounded-[1px] shrink-0 ${
                gameState.currentPlayer === 'P1'
                  ? 'bg-[#ff5a0a]'
                  : 'bg-sky-300'
              }`}
            />
            <div className="min-w-0">
              <div className="font-display-condensed font-extrabold text-lg sm:text-xl uppercase tracking-wide text-[#fbf2e1] truncate leading-none">
                {gameState.status === 'playing'
                  ? `${activeName}'s Turn`
                  : `${outcomeTitle} · ${scoreReadout}`}
              </div>
              <div className="mt-0.5 text-[11px] uppercase tracking-wider text-[#fbf2e1]/70">
                {gameState.status === 'playing'
                  ? `${
                      phase === 'placement'
                        ? gameState.config.noWinOnPlacement
                          ? 'Place mark (no 3-in-a-row yet)'
                          : 'Place mark'
                        : 'Slide mark'
                    } · Turn ${gameState.turnCount + 1}`
                  : `${outcomeMethod} · ${gameState.turnCount} turns`}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {localSlot && gameState.status === 'playing' && (
              <span className="hidden sm:inline text-xs font-semibold text-[#fbf2e1]/80">
                {isMyTurn ? 'Your move' : 'Waiting...'}
              </span>
            )}
            <div
              className={`px-2.5 py-1 rounded-[2px] border font-display-condensed font-bold text-lg tabular-nums ${
                secondsLeft <= 5 && gameState.status === 'playing'
                  ? 'border-red-400/75 bg-red-500/20 text-red-200'
                  : 'border-[#fff4e4]/20 bg-[#090706] text-[#fbf2e1]'
              }`}
              aria-label={`${secondsLeft} seconds left in turn`}
            >
              {gameState.status === 'playing' ? `${secondsLeft}s` : scoreReadout}
            </div>
          </div>
        </div>

        {/* Contextual Compact Alerts */}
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
                  className="px-3 py-1 rounded-[2px] bg-[#2a1210] border border-[#ff5a0a] text-xs font-semibold text-[#fbf2e1] shadow-lg"
                >
                  {blockedNotice}
                </span>
              )}
              {shiftWarning && (
                <span className="px-2.5 py-1 rounded-[2px] bb-panel border-[#ff5a0a]/60 text-xs font-semibold text-[#ff5a0a]">
                  Desk shifts after this turn
                </span>
              )}
              {vanishWarning && (
                <span className="px-2.5 py-1 rounded-[2px] bg-[#2a1210] border border-red-400/60 text-xs font-semibold text-red-200">
                  Placing vanishes your oldest mark
                </span>
              )}
              {opponentDisconnectedSeconds !== null && (
                <span className="px-2.5 py-1 rounded-[2px] bb-panel border-[#ff5a0a] text-xs font-semibold text-[#fbf2e1] tabular-nums">
                  Opponent disconnected · Forfeit in {opponentDisconnectedSeconds}s
                </span>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Bottom Compact Action Dock */}
      <footer className="flex flex-col items-center gap-2">
        {isOnline && onSendChat && (
          <div className="md:fixed md:bottom-16 md:right-6 md:z-30">
            <MatchChatPanel
              open={chatOpen}
              messages={chatMessages}
              localSlot={localSlot}
              opponentName={opponentDisplayName}
              sending={chatSending}
              error={chatError}
              reducedMotion={reducedMotion}
              onClose={() => setChatOpen(false)}
              onSend={onSendChat}
            />
          </div>
        )}

        <AnimatePresence>
          {themePickerOpen && (
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? undefined : { opacity: 0, y: 6 }}
              transition={{ duration: 0.16 }}
              className="pointer-events-auto flex flex-wrap justify-center gap-1.5 p-2 bb-panel shadow-2xl"
              role="radiogroup"
              aria-label="Desk theme"
            >
              {BOARD_THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    onChangeTheme(t.id);
                    setThemePickerOpen(false);
                  }}
                  className={`px-3 py-1.5 rounded-[2px] text-xs font-bold flex items-center gap-1.5 border transition-colors cursor-pointer ${
                    theme === t.id
                      ? 'border-[#fbf2e1] bg-[#fbf2e1] text-[#120e0b]'
                      : 'border-[#fff4e4]/17 bg-[#090706] text-[#fbf2e1]/80 hover:border-[#fff4e4]/45'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-[1px]"
                    style={{ backgroundColor: t.previewColor }}
                  />
                  {t.name}
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {gameState.status !== 'playing' && inspectingBoard ? (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 max-w-[calc(100vw-24px)] px-3 py-2 bb-panel shadow-2xl">
            <span className="font-display-condensed font-bold text-base uppercase text-[#fbf2e1] px-1 whitespace-nowrap tabular-nums">
              {outcomeTitle} · {scoreReadout}
            </span>
            <div className="flex items-center gap-1.5">
              {isOnline && onSendChat && (
                <button
                  type="button"
                  onClick={() => setChatOpen((v) => !v)}
                  aria-expanded={chatOpen}
                  aria-label="Toggle room chat"
                  className={`px-2.5 py-1.5 rounded-[2px] border text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                    chatOpen
                      ? 'bg-[#fbf2e1] border-[#fbf2e1] text-[#120e0b]'
                      : 'bg-[#1b1511] hover:bg-[#271e18] border-[#fff4e4]/20 text-[#fbf2e1]'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Chat</span>
                  {unreadCount > 0 && (
                    <span className="text-[#ff5a0a] tabular-nums">
                      ({unreadCount})
                    </span>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => setInspectingBoard(false)}
                className="px-3 py-1.5 rounded-[2px] bg-[#1b1511] hover:bg-[#271e18] border border-[#fff4e4]/20 text-xs font-bold text-[#fbf2e1] whitespace-nowrap cursor-pointer"
              >
                Result Card
              </button>
              <button
                type="button"
                data-start="true"
                disabled={isOnline && rematchVoted}
                onClick={onRematch}
                className="px-3 py-1.5 rounded-[2px] bg-[#ff5a0a] hover:bg-[#ff6d24] disabled:bg-[#1e1713] disabled:text-[#fbf2e1]/40 text-[#120e0b] font-display-condensed font-extrabold text-sm uppercase tracking-wider inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Rematch
              </button>
              <button
                type="button"
                onClick={onExitToMenu}
                className="px-2.5 py-1.5 rounded-[2px] text-xs font-semibold text-[#fbf2e1]/75 hover:bg-white/10 whitespace-nowrap cursor-pointer"
              >
                Menu
              </button>
            </div>
          </div>
        ) : (
          <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 px-2.5 py-1.5 bb-panel shadow-xl">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                setChatOpen(false);
                setThemePickerOpen((v) => !v);
              }}
              aria-label="Switch desk theme"
              aria-expanded={themePickerOpen}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[2px] text-xs font-semibold text-[#fbf2e1] hover:bg-white/10 cursor-pointer"
            >
              <Palette className="w-4 h-4 text-[#ff5a0a]" />
              <span className="hidden sm:inline">Desk</span>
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
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[2px] text-xs font-semibold cursor-pointer ${
                cameraView === 'top'
                  ? 'bg-[#fbf2e1] text-[#120e0b]'
                  : 'text-[#fbf2e1] hover:bg-white/10'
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
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[2px] text-xs font-semibold text-[#fbf2e1] hover:bg-white/10 cursor-pointer"
            >
              {soundMuted ? (
                <VolumeX className="w-4 h-4 text-[#fbf2e1]/55" />
              ) : (
                <Volume2 className="w-4 h-4 text-[#ff5a0a]" />
              )}
              <span className="hidden sm:inline">
                {soundMuted ? 'Muted' : 'Sound'}
              </span>
            </button>

            {isOnline && onSendChat && (
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setThemePickerOpen(false);
                  setChatOpen((v) => !v);
                }}
                aria-label={
                  unreadCount > 0
                    ? `Toggle room chat, ${unreadCount} unread`
                    : 'Toggle room chat'
                }
                aria-expanded={chatOpen}
                data-testid="match-chat-toggle"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[2px] text-xs font-semibold cursor-pointer ${
                  chatOpen
                    ? 'bg-[#fbf2e1] text-[#120e0b]'
                    : 'text-[#fbf2e1] hover:bg-white/10'
                }`}
              >
                <MessageSquare
                  className={`w-4 h-4 ${
                    chatOpen ? 'text-[#120e0b]' : 'text-[#ff5a0a]'
                  }`}
                />
                <span className="hidden sm:inline">Chat</span>
                {unreadCount > 0 && (
                  <span className="font-bold text-[#ff5a0a] tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              tabIndex={-1}
              disabled={!isMyTurn || gameState.status !== 'playing'}
              onClick={(e) => {
                e.currentTarget.blur();
                onSkipTurn();
              }}
              aria-label="Skip turn"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[2px] text-xs font-semibold text-[#fbf2e1] hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <SkipForward className="w-4 h-4" />
              <span>Skip</span>
            </button>

            <div className="w-px h-5 bg-[#fff4e4]/18" />

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onExitToMenu();
              }}
              aria-label="Exit to menu"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[2px] text-xs font-semibold text-[#fbf2e1]/80 hover:bg-white/10 hover:text-[#fbf2e1] cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Menu</span>
            </button>
          </div>
        )}
      </footer>

      {/* Chess-style Post-Match Summary Card in Sharp Backbench Aesthetic */}
      <AnimatePresence>
        {gameState.status !== 'playing' && !inspectingBoard && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Match result"
            initial={reducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#090706]/55 p-4"
            data-testid="match-over-modal"
          >
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={reducedMotion ? undefined : { opacity: 0, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 320, damping: 26 }}
              className="w-full max-w-[368px] rounded-[2px] overflow-hidden border border-[#fff4e4]/25 bg-[#120e0b] shadow-2xl"
            >
              {/* Result Header Banner */}
              <div
                className={`relative px-5 py-4 text-center ${
                  isDraw
                    ? 'bg-[#2a2420] text-[#fbf2e1]'
                    : didLocalLose
                      ? 'bg-[#8f2924] text-[#fbf2e1]'
                      : 'bg-[#ff5a0a] text-[#120e0b]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setInspectingBoard(true)}
                  aria-label="Minimize result to view board"
                  className="absolute right-3 top-3 p-1 rounded-[2px] hover:bg-black/15 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>

                <div className="inline-flex items-center justify-center gap-2">
                  {isWin ? (
                    <Crown className="w-5 h-5" />
                  ) : (
                    <Handshake className="w-5 h-5" />
                  )}
                  <h2 className="font-display-condensed font-extrabold text-3xl uppercase tracking-wide leading-none">
                    {outcomeTitle}
                  </h2>
                </div>
                <p className="text-xs font-bold uppercase tracking-widest opacity-85 mt-1">
                  {outcomeMethod}
                </p>
              </div>

              {/* Matchup & Score Row (1 - 0 / 0 - 1 / ½ - ½) */}
              <div className="p-5">
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                  {/* P1 Tile */}
                  <div className="flex flex-col items-center text-center min-w-0">
                    <div
                      className={`relative w-12 h-12 rounded-[2px] flex items-center justify-center border ${
                        winnerSlot === 'P1'
                          ? 'border-[#ff5a0a] bg-[#1f1813]'
                          : 'border-[#fff4e4]/18 bg-[#090706]'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-[1px]"
                        style={{ backgroundColor: p1ObjMeta.accentColor }}
                      />
                      {winnerSlot === 'P1' && (
                        <span
                          aria-label="Winner"
                          className="absolute -top-2 -right-2 w-5 h-5 rounded-[2px] bg-[#ff5a0a] text-[#120e0b] flex items-center justify-center"
                        >
                          <Crown className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                    <div className="mt-2 text-xs font-bold text-[#fbf2e1] truncate w-full">
                      {p1Name}
                    </div>
                    <div className="text-[11px] text-[#fbf2e1]/65 truncate w-full">
                      {p1ObjMeta.name}
                    </div>
                  </div>

                  {/* Center Score */}
                  <div className="text-center px-1">
                    <div className="font-display-condensed font-extrabold text-3xl text-[#fbf2e1] tabular-nums tracking-tight leading-none">
                      {scoreReadout}
                    </div>
                    <div className="text-[10px] font-semibold uppercase tracking-widest text-[#fbf2e1]/60 mt-1 tabular-nums">
                      {gameState.turnCount} Moves
                    </div>
                  </div>

                  {/* P2 Tile */}
                  <div className="flex flex-col items-center text-center min-w-0">
                    <div
                      className={`relative w-12 h-12 rounded-[2px] flex items-center justify-center border ${
                        winnerSlot === 'P2'
                          ? 'border-[#ff5a0a] bg-[#1f1813]'
                          : 'border-[#fff4e4]/18 bg-[#090706]'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-[1px]"
                        style={{ backgroundColor: p2ObjMeta.accentColor }}
                      />
                      {winnerSlot === 'P2' && (
                        <span
                          aria-label="Winner"
                          className="absolute -top-2 -right-2 w-5 h-5 rounded-[2px] bg-[#ff5a0a] text-[#120e0b] flex items-center justify-center"
                        >
                          <Crown className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                    <div className="mt-2 text-xs font-bold text-[#fbf2e1] truncate w-full">
                      {p2Name}
                    </div>
                    <div className="text-[11px] text-[#fbf2e1]/65 truncate w-full">
                      {p2ObjMeta.name}
                    </div>
                  </div>
                </div>

                {/* Unlocked Object Callout */}
                {newlyUnlocked.length > 0 && (
                  <div className="mt-4 p-2.5 rounded-[2px] border border-[#ff5a0a]/55 bg-[#ff5a0a]/12 text-center">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#ff5a0a]">
                      Unlocked In Bench Drawer
                    </div>
                    <div className="text-xs font-bold text-[#fbf2e1] mt-0.5">
                      {newlyUnlocked
                        .map(
                          (id) =>
                            DESK_OBJECTS.find((o) => o.id === id)?.name ?? id,
                        )
                        .join(', ')}
                    </div>
                  </div>
                )}

                {/* Action Stack */}
                <div className="mt-5 flex flex-col gap-2">
                  <button
                    type="button"
                    data-start="true"
                    disabled={isOnline && rematchVoted}
                    onClick={onRematch}
                    className="w-full py-3 px-4 rounded-[2px] bg-[#fbf2e1] hover:bg-white disabled:bg-[#1e1713] disabled:text-[#fbf2e1]/40 text-[#120e0b] font-display-condensed font-extrabold text-lg uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    {isOnline
                      ? rematchVoted
                        ? 'Waiting for Opponent...'
                        : opponentRematchVoted
                          ? 'Accept Rematch'
                          : 'Rematch'
                      : 'Rematch'}
                  </button>

                  <div
                    className={`grid gap-2 ${
                      isOnline && onSendChat ? 'grid-cols-3' : 'grid-cols-2'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setInspectingBoard(true)}
                      className="py-2.5 px-3 rounded-[2px] bg-[#1c1511] hover:bg-[#281e18] border border-[#fff4e4]/18 text-xs font-bold uppercase tracking-wider text-[#fbf2e1] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                      View Desk
                    </button>
                    {isOnline && onSendChat && (
                      <button
                        type="button"
                        onClick={() => {
                          setInspectingBoard(true);
                          setChatOpen(true);
                        }}
                        className="py-2.5 px-3 rounded-[2px] bg-[#1c1511] hover:bg-[#281e18] border border-[#ff5a0a]/45 text-xs font-bold uppercase tracking-wider text-[#ff5a0a] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Chat
                        {unreadCount > 0 && (
                          <span className="tabular-nums">({unreadCount})</span>
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onExitToMenu}
                      className="py-2.5 px-3 rounded-[2px] bg-[#1c1511] hover:bg-[#281e18] border border-[#fff4e4]/18 text-xs font-bold uppercase tracking-wider text-[#fbf2e1]/85 inline-flex items-center justify-center gap-1.5 cursor-pointer"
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
