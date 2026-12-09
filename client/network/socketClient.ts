import { io } from 'socket.io-client';
import type { Socket } from 'socket.io-client';
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from '../../shared';

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

declare global {
  interface Window {
    __MOVE_TIC_TAC_CONFIG__?: {
      serverUrl?: string;
    };
  }
}

export function resolveServerBaseUrl(overrideUrl?: string): string {
  const configured =
    overrideUrl ??
    (typeof window !== 'undefined'
      ? window.__MOVE_TIC_TAC_CONFIG__?.serverUrl
      : undefined);
  const raw = configured?.trim();
  if (!raw) {
    return typeof window !== 'undefined' ? window.location.origin : '';
  }
  const clean = raw.replace(/\/+$/, '');
  if (clean.startsWith('http://') || clean.startsWith('https://')) {
    return clean;
  }
  if (clean.startsWith('localhost') || clean.startsWith('127.0.0.1')) {
    return `http://${clean}`;
  }
  return `https://${clean}`;
}

export async function wakeServer(
  onWakingChange: (waking: boolean) => void,
  signal?: AbortSignal,
): Promise<boolean> {
  const baseUrl = resolveServerBaseUrl();
  let wokeSlowly = false;
  const slowTimer = window.setTimeout(() => {
    wokeSlowly = true;
    onWakingChange(true);
  }, 320);

  try {
    const maxAttempts = 8;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      if (signal?.aborted) return false;
      try {
        const res = await fetch(`${baseUrl}/health`, {
          method: 'GET',
          signal,
        });
        if (res.ok) {
          window.clearTimeout(slowTimer);
          if (wokeSlowly) onWakingChange(false);
          return true;
        }
      } catch {
        if (signal?.aborted) return false;
        wokeSlowly = true;
        onWakingChange(true);
      }
      await new Promise((r) => setTimeout(r, 1200));
    }
    return false;
  } finally {
    window.clearTimeout(slowTimer);
    onWakingChange(false);
  }
}

export function createGameSocket(): GameSocket {
  const baseUrl = resolveServerBaseUrl();
  return io(baseUrl, {
    transports: ['websocket', 'polling'],
    autoConnect: true,
    reconnectionAttempts: 8,
    reconnectionDelay: 600,
  });
}
