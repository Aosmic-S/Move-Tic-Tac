import type { ChatMessage } from '../../shared';

export const MAX_CLIENT_CHAT_MESSAGES = 50;

export function mergeChatMessage(
  existing: ChatMessage[],
  incoming: ChatMessage,
): ChatMessage[] {
  if (existing.some((m) => m.id === incoming.id)) {
    return existing;
  }
  const next = [...existing, incoming];
  if (next.length > MAX_CLIENT_CHAT_MESSAGES) {
    return next.slice(next.length - MAX_CLIENT_CHAT_MESSAGES);
  }
  return next;
}

export function mergeChatHistory(
  existing: ChatMessage[],
  history: ChatMessage[] | undefined,
): ChatMessage[] {
  if (!history || history.length === 0) return existing;
  let merged = [...existing];
  for (const msg of history) {
    merged = mergeChatMessage(merged, msg);
  }
  return merged;
}

export function formatChatTime(timestampMs: number): string {
  const date = new Date(timestampMs);
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}
