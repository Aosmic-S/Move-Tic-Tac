import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lock,
  MessageSquare,
} from 'lucide-react';
import { DESK_OBJECTS } from '../../shared';
import type { ChatMessage, DeskObjectId, PlayerId } from '../../shared';
import { ObjectTurntableCanvas } from '../three/ObjectTurntableCanvas';
import { MatchChatPanel } from './MatchChatPanel';

interface ObjectSelectScreenProps {
  activeSlot: PlayerId;
  activePlayerName: string;
  opponentName: string;
  selectedObject: DeskObjectId;
  isLocked: boolean;
  opponentHovered: DeskObjectId | null;
  opponentLocked: DeskObjectId | null;
  unlockedIds: DeskObjectId[];
  secondsLeft: number;
  reducedMotion: boolean;
  isOnline?: boolean;
  chatMessages?: ChatMessage[];
  chatSending?: boolean;
  chatError?: string | null;
  onSendChat?: (text: string) => void;
  onSelectPreview: (objectId: DeskObjectId) => void;
  onLockIn: () => void;
  onCancel: () => void;
}

export function ObjectSelectScreen({
  activeSlot,
  activePlayerName,
  opponentName,
  selectedObject,
  isLocked,
  opponentHovered,
  opponentLocked,
  unlockedIds,
  secondsLeft,
  reducedMotion,
  isOnline = false,
  chatMessages = [],
  chatSending = false,
  chatError = null,
  onSendChat,
  onSelectPreview,
  onLockIn,
  onCancel,
}: ObjectSelectScreenProps) {
  const [chatOpen, setChatOpen] = useState(false);
  const [seenCount, setSeenCount] = useState(chatMessages.length);

  useEffect(() => {
    if (chatOpen) {
      setSeenCount(chatMessages.length);
    }
  }, [chatOpen, chatMessages.length]);

  const unreadCount = chatOpen
    ? 0
    : chatMessages.slice(seenCount).filter((m) => m.senderSlot !== activeSlot)
        .length;
  const activeMeta =
    DESK_OBJECTS.find((o) => o.id === selectedObject) ?? DESK_OBJECTS[0];
  const oppMeta = opponentHovered
    ? DESK_OBJECTS.find((o) => o.id === opponentHovered)
    : null;
  const oppLockedMeta = opponentLocked
    ? DESK_OBJECTS.find((o) => o.id === opponentLocked)
    : null;

  const availableIds = DESK_OBJECTS.filter(
    (o) => unlockedIds.includes(o.id) && opponentLocked !== o.id,
  ).map((o) => o.id);

  const stepSelection = (delta: number) => {
    if (isLocked || availableIds.length === 0) return;
    const idx = availableIds.indexOf(selectedObject);
    const nextIdx =
      idx === -1
        ? 0
        : (idx + delta + availableIds.length) % availableIds.length;
    onSelectPreview(availableIds[nextIdx]);
  };

  const canLock =
    !isLocked &&
    unlockedIds.includes(selectedObject) &&
    opponentLocked !== selectedObject;

  const selectedIndex = DESK_OBJECTS.findIndex((o) => o.id === activeMeta.id);

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reducedMotion ? undefined : { opacity: 0 }}
      transition={{ duration: 0.22 }}
      className="fixed inset-0 z-30 flex flex-col bg-[#0e0b09]/72 text-[#fbf2e1] overflow-y-auto bb-scroll"
      data-testid="object-select-screen"
    >
      <div className="max-w-3xl w-full mx-auto min-h-full flex flex-col justify-between px-4 py-4 sm:px-6 sm:py-6 gap-4">
        {/* Sharp Header Row */}
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onCancel}
              aria-label="Back to home menu"
              className="w-10 h-10 bb-panel bb-panel-hover flex items-center justify-center text-[#fbf2e1] shrink-0 cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold text-[#fbf2e1] leading-tight truncate">
                Pick an object
              </h1>
              <p className="text-xs text-[#fbf2e1]/70 truncate">
                {activePlayerName} ({activeSlot}) · vs {opponentName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden sm:block text-right">
              <div className="text-[11px] uppercase tracking-wider text-[#fbf2e1]/55">
                {opponentName}
              </div>
              <div className="text-xs font-semibold text-[#fbf2e1]/85">
                {oppLockedMeta
                  ? `Locked: ${oppLockedMeta.name}`
                  : oppMeta
                    ? `Looking at: ${oppMeta.name}`
                    : 'Choosing...'}
              </div>
            </div>

            {isOnline && onSendChat && (
              <button
                type="button"
                onClick={() => setChatOpen((v) => !v)}
                aria-expanded={chatOpen}
                aria-label={
                  unreadCount > 0
                    ? `Toggle room chat, ${unreadCount} unread`
                    : 'Toggle room chat'
                }
                className={`px-2.5 py-2 rounded-[2px] border flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                  chatOpen
                    ? 'bg-[#fbf2e1] text-[#120e0b] border-[#fbf2e1]'
                    : 'bb-panel bb-panel-hover text-[#fbf2e1]'
                }`}
              >
                <MessageSquare
                  className={`w-4 h-4 ${
                    chatOpen ? 'text-[#120e0b]' : 'text-[#ff5a0a]'
                  }`}
                />
                <span className="hidden sm:inline">Chat</span>
                {unreadCount > 0 && (
                  <span className="text-[#ff5a0a] tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>
            )}

            <div
              className={`px-3 py-1.5 rounded-[2px] border flex items-center gap-1.5 font-display-condensed font-bold text-xl tabular-nums ${
                secondsLeft <= 5
                  ? 'bg-red-500/20 border-red-400/75 text-red-200'
                  : 'bg-[#0e0b09] border-[#fff4e4]/20 text-[#fbf2e1]'
              }`}
              aria-label={`${secondsLeft} seconds remaining`}
            >
              <Clock
                className={`w-4 h-4 ${
                  secondsLeft <= 5 ? 'text-red-300' : 'text-[#ff5a0a]'
                }`}
              />
              {secondsLeft}s
            </div>
          </div>
        </header>

        {/* Center 3D Wooden Desk Turntable Preview */}
        <section className="flex flex-col gap-3">
          <div className="w-full h-56 sm:h-64 rounded-[2px] border border-[#fff4e4]/17 overflow-hidden bg-[#1a110b] relative">
            <ObjectTurntableCanvas
              objectId={selectedObject}
              owner={activeSlot}
              reducedMotion={reducedMotion}
            />
            <div className="pointer-events-none absolute top-3 left-3 px-2 py-0.5 rounded-[2px] bg-[#0e0b09]/85 border border-[#fff4e4]/17 text-[11px] font-bold uppercase tracking-wider text-[#ff5a0a]">
              {activeSlot === 'P1' ? 'Amber Accent' : 'Cobalt Accent'}
            </div>
            <div className="pointer-events-none absolute top-3 right-3 px-2 py-0.5 rounded-[2px] bg-[#0e0b09]/85 border border-[#fff4e4]/17 text-[11px] font-semibold uppercase tracking-wider text-[#fbf2e1]/80">
              {activeMeta.motionStyle}
            </div>
          </div>

          {/* Stepper & Active Metadata Row */}
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={isLocked}
              onClick={() => stepSelection(-1)}
              aria-label="Previous desk object"
              className="w-11 h-11 bb-panel bb-panel-hover flex items-center justify-center text-[#fbf2e1] disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <div className="text-center min-w-0 flex-1">
              <div className="text-lg sm:text-xl font-bold text-[#fbf2e1] truncate">
                {activeMeta.name}
              </div>
              <div className="text-xs text-[#fbf2e1]/70 truncate">
                {activeMeta.tagline}
              </div>
              <div className="text-[11px] text-[#fbf2e1]/50 tabular-nums mt-0.5">
                {selectedIndex + 1} of {DESK_OBJECTS.length}
              </div>
            </div>

            <button
              type="button"
              disabled={isLocked}
              onClick={() => stepSelection(1)}
              aria-label="Next desk object"
              className="w-11 h-11 bb-panel bb-panel-hover flex items-center justify-center text-[#fbf2e1] disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </section>

        {/* Bottom Sharp Object Grid + Full-width Orange Lock In */}
        <section className="flex flex-col gap-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {DESK_OBJECTS.map((obj) => {
              const unlocked = unlockedIds.includes(obj.id);
              const takenByOpp = opponentLocked === obj.id;
              const isSelected = selectedObject === obj.id;
              const disabled = !unlocked || takenByOpp || isLocked;

              return (
                <button
                  key={obj.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => onSelectPreview(obj.id)}
                  onMouseEnter={() => {
                    if (!disabled) onSelectPreview(obj.id);
                  }}
                  aria-label={`${obj.name}${
                    !unlocked
                      ? ` locked, win ${obj.unlockWinsRequired} matches to unlock`
                      : takenByOpp
                        ? ' taken by opponent'
                        : ''
                  }`}
                  className={`relative text-left p-3 rounded-[2px] border transition-colors min-h-[72px] flex flex-col justify-between ${
                    takenByOpp
                      ? 'border-[#fff4e4]/10 bg-[#0e0b09]/45 opacity-45 cursor-not-allowed'
                      : !unlocked
                        ? 'border-[#fff4e4]/10 bg-[#0e0b09]/60 opacity-60 cursor-not-allowed'
                        : isSelected
                          ? 'border-[#fbf2e1] bg-[#19130f] border-b-2 border-b-[#ff5a0a] cursor-pointer'
                          : 'border-[#fff4e4]/17 bg-[#0e0b09]/85 hover:border-[#fff4e4]/45 cursor-pointer'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className="w-2.5 h-2.5 rounded-[1px] shrink-0"
                      style={{ backgroundColor: obj.accentColor }}
                    />
                    {!unlocked && (
                      <span className="inline-flex items-center gap-1 text-[10px] text-[#fbf2e1]/65 tabular-nums">
                        <Lock className="w-3 h-3" />
                        {obj.unlockWinsRequired}W
                      </span>
                    )}
                    {takenByOpp && (
                      <span className="text-[10px] uppercase font-bold text-[#fbf2e1]/60">
                        Taken
                      </span>
                    )}
                    {isSelected && isLocked && (
                      <Check className="w-4 h-4 text-[#ff5a0a]" />
                    )}
                  </div>
                  <div className="mt-1.5">
                    <div className="text-xs sm:text-sm font-bold text-[#fbf2e1] leading-tight truncate">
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

          <button
            type="button"
            disabled={!canLock}
            onClick={onLockIn}
            data-testid="lock-in-button"
            className={`w-full py-3.5 px-5 rounded-[2px] font-display-condensed font-extrabold text-xl uppercase tracking-wider transition-colors ${
              isLocked
                ? 'bg-[#1a1410] border border-[#ff5a0a]/55 text-[#ff5a0a] cursor-default'
                : canLock
                  ? 'bg-[#ff5a0a] hover:bg-[#ff6d24] text-[#120e0b] cursor-pointer'
                  : 'bg-[#1a1410] border border-[#fff4e4]/15 text-[#fbf2e1]/45 cursor-not-allowed'
            }`}
          >
            {isLocked ? 'LOCKED IN · WAITING FOR OPPONENT' : 'LOCK IN'}
          </button>
        </section>
      </div>

      {isOnline && onSendChat && chatOpen && (
        <div className="pointer-events-none fixed bottom-4 right-3 sm:right-6 z-40">
          <MatchChatPanel
            open={chatOpen}
            messages={chatMessages}
            localSlot={activeSlot}
            opponentName={opponentName}
            sending={chatSending}
            error={chatError}
            reducedMotion={reducedMotion}
            onClose={() => setChatOpen(false)}
            onSend={onSendChat}
          />
        </div>
      )}
    </motion.div>
  );
}
