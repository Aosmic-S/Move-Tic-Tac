import { describe, expect, it } from 'vitest';
import type { ChatMessage } from '../../shared';
import {
  formatChatTime,
  MAX_CLIENT_CHAT_MESSAGES,
  mergeChatHistory,
  mergeChatMessage,
} from './chatUtils';

function makeMsg(id: string, text: string, createdAtMs = 1000): ChatMessage {
  return {
    id,
    senderSlot: 'P1',
    senderName: 'Alice',
    text,
    createdAtMs,
  };
}

describe('chatUtils', () => {
  it('merges chat messages idempotently without duplicating existing IDs', () => {
    const first = makeMsg('m1', 'Hello');
    const second = makeMsg('m2', 'Good luck');

    const step1 = mergeChatMessage([], first);
    const step2 = mergeChatMessage(step1, first);
    const step3 = mergeChatMessage(step2, second);

    expect(step3).toHaveLength(2);
    expect(step3.map((m) => m.id)).toEqual(['m1', 'm2']);
  });

  it('caps client chat history at MAX_CLIENT_CHAT_MESSAGES', () => {
    let list: ChatMessage[] = [];
    for (let i = 0; i < MAX_CLIENT_CHAT_MESSAGES + 10; i++) {
      list = mergeChatMessage(list, makeMsg(`m${i}`, `msg ${i}`, i));
    }
    expect(list).toHaveLength(MAX_CLIENT_CHAT_MESSAGES);
    expect(list[0].id).toBe('m10');
    expect(list[list.length - 1].id).toBe(`m${MAX_CLIENT_CHAT_MESSAGES + 9}`);
  });

  it('merges snapshot history without duplicating already received messages', () => {
    const local = [makeMsg('m1', 'Hey'), makeMsg('m2', 'Ready?')];
    const fromSnap = [makeMsg('m2', 'Ready?'), makeMsg('m3', 'Go!')];
    const merged = mergeChatHistory(local, fromSnap);
    expect(merged.map((m) => m.id)).toEqual(['m1', 'm2', 'm3']);
  });

  it('formats chat timestamps as HH:MM', () => {
    const d = new Date(2026, 0, 1, 9, 5, 0);
    expect(formatChatTime(d.getTime())).toBe('09:05');
  });
});
