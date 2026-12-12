import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Send, X } from 'lucide-react';
import type { ChatMessage, PlayerId } from '../../shared';
import { formatChatTime } from '../utils/chatUtils';

const QUICK_NOTES: readonly string[] = [
  'Good luck',
  'Nice move!',
  'GG',
  'Rematch?',
];

interface MatchChatPanelProps {
  open: boolean;
  messages: ChatMessage[];
  localSlot: PlayerId | null;
  opponentName: string;
  sending?: boolean;
  error?: string | null;
  reducedMotion?: boolean;
  onClose: () => void;
  onSend: (text: string) => void;
}

export function MatchChatPanel({
  open,
  messages,
  localSlot,
  opponentName,
  sending = false,
  error = null,
  reducedMotion = false,
  onClose,
  onSend,
}: MatchChatPanelProps) {
  const [draft, setDraft] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const el = listRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [open, messages.length]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [open]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || sending) return;
    onSend(cleaned);
    setDraft('');
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.section
          role="region"
          aria-label="Room chat"
          data-testid="match-chat-panel"
          initial={reducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reducedMotion ? undefined : { opacity: 0, y: 8 }}
          transition={{ duration: 0.16 }}
          className="pointer-events-auto w-[min(350px,calc(100vw-24px))] bb-panel border border-[#fff4e4]/22 shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="px-3.5 py-2.5 border-b border-[#fff4e4]/14 bg-[#090706] flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-display-condensed font-extrabold text-base uppercase tracking-wider text-[#fbf2e1] leading-none">
                BENCH CHAT
              </div>
              <div className="text-[11px] text-[#fbf2e1]/60 truncate mt-0.5">
                vs {opponentName}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close chat"
              className="w-8 h-8 rounded-[2px] border border-[#fff4e4]/18 bg-[#14100d] hover:border-[#ff5a0a] flex items-center justify-center text-[#fbf2e1]/80 hover:text-[#fbf2e1] shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Message List */}
          <div
            ref={listRef}
            className="px-3 py-2.5 h-48 sm:h-56 overflow-y-auto bb-scroll space-y-2 bg-[#0e0b09]/92"
          >
            {messages.length === 0 ? (
              <div className="h-full flex items-center justify-center text-center px-4">
                <p className="text-xs text-[#fbf2e1]/50 leading-relaxed">
                  No notes yet. Say hello or tap a quick line below.
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                const isSelf = localSlot !== null && msg.senderSlot === localSlot;
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      isSelf ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-[10px] text-[#fbf2e1]/55 mb-0.5 px-0.5">
                      <span
                        className={`font-bold uppercase tracking-wider ${
                          isSelf ? 'text-[#ff5a0a]' : 'text-sky-300'
                        }`}
                      >
                        {isSelf ? 'You' : msg.senderName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {formatChatTime(msg.createdAtMs)}
                      </span>
                    </div>
                    <div
                      className={`max-w-[85%] px-2.5 py-1.5 rounded-[2px] border text-xs leading-snug break-words ${
                        isSelf
                          ? 'bg-[#21150e] border-[#ff5a0a]/45 text-[#fbf2e1]'
                          : 'bg-[#15110e] border-[#fff4e4]/18 text-[#fbf2e1]/92'
                      }`}
                    >
                      {msg.text}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Error Notice */}
          {error && (
            <div
              role="alert"
              className="px-3 py-1.5 bg-[#2a120d] border-t border-[#ff5a0a]/50 text-[11px] text-[#ffd6c2]"
            >
              {error}
            </div>
          )}

          {/* Quick Notes */}
          <div className="px-2.5 py-2 border-t border-[#fff4e4]/12 bg-[#120e0b] flex items-center gap-1.5 overflow-x-auto bb-scroll">
            {QUICK_NOTES.map((phrase) => (
              <button
                key={phrase}
                type="button"
                disabled={sending}
                onClick={() => onSend(phrase)}
                className="px-2.5 py-1 rounded-[2px] border border-[#fff4e4]/18 bg-[#090706] hover:border-[#ff5a0a] hover:text-[#ff5a0a] disabled:opacity-50 text-[11px] font-semibold text-[#fbf2e1]/85 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                {phrase}
              </button>
            ))}
          </div>

          {/* Input Composer */}
          <form
            onSubmit={handleSubmit}
            className="p-2.5 border-t border-[#fff4e4]/14 bg-[#090706] flex items-center gap-2"
          >
            <input
              ref={inputRef}
              type="text"
              value={draft}
              maxLength={200}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Write a note..."
              aria-label="Chat message"
              className="flex-1 min-w-0 px-3 py-2 rounded-[2px] bg-[#14100d] border border-[#fff4e4]/20 text-xs text-[#fbf2e1] placeholder:text-[#fbf2e1]/40 focus:outline-none focus:border-[#ff5a0a]"
            />
            <button
              type="submit"
              disabled={!draft.trim() || sending}
              aria-label="Send message"
              className="px-3 py-2 rounded-[2px] bg-[#ff5a0a] hover:bg-[#ff722e] disabled:opacity-45 disabled:cursor-not-allowed text-[#120e0b] inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
