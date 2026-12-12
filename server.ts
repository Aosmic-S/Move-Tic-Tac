import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import { Server } from 'socket.io';
import 'dotenv/config';
import type {
  ClientToServerEvents,
  PlayerId,
  ServerToClientEvents,
} from './shared';
import { DISCONNECT_GRACE_SECONDS, SELECT_TIMER_SECONDS, TURN_TIMER_SECONDS } from './shared';
import { normalizeAllowedOrigins } from './server/cors';
import { RoomManager } from './server/roomManager';

const PORT = Number(process.env.PORT || 3000);
const ALLOWED_ORIGINS = normalizeAllowedOrigins(process.env.CLIENT_ORIGIN);

const app = express();
app.use(
  cors({
    origin: ALLOWED_ORIGINS,
    credentials: ALLOWED_ORIGINS !== '*',
  }),
);
app.use(express.json());

const roomManager = new RoomManager();

app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    uptime: process.uptime(),
    rooms: roomManager.getActiveRoomCount(),
  });
});

const httpServer = http.createServer(app);
const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: {
    origin: ALLOWED_ORIGINS,
    methods: ['GET', 'POST'],
  },
});

// Room-level timers managed authoritatively on the server
const selectTimers = new Map<string, NodeJS.Timeout>();
const versusTimers = new Map<string, NodeJS.Timeout>();
const turnTimers = new Map<string, NodeJS.Timeout>();
const disconnectTimers = new Map<string, NodeJS.Timeout>();

function clearRoomTimers(roomCode: string): void {
  const s = selectTimers.get(roomCode);
  if (s) {
    clearTimeout(s);
    selectTimers.delete(roomCode);
  }
  const v = versusTimers.get(roomCode);
  if (v) {
    clearTimeout(v);
    versusTimers.delete(roomCode);
  }
  const t = turnTimers.get(roomCode);
  if (t) {
    clearTimeout(t);
    turnTimers.delete(roomCode);
  }
}

function broadcastRoom(roomCode: string): void {
  const snapshot = roomManager.getSnapshot(roomCode);
  if (!snapshot) return;
  io.to(roomCode).emit('room:state', snapshot);
}

function scheduleSelectTimer(roomCode: string): void {
  clearRoomTimers(roomCode);
  const timer = setTimeout(() => {
    selectTimers.delete(roomCode);
    const snap = roomManager.handleSelectTimeout(roomCode);
    if (snap) {
      broadcastRoom(roomCode);
      scheduleVersusTransition(roomCode);
    }
  }, SELECT_TIMER_SECONDS * 1000);
  selectTimers.set(roomCode, timer);
}

function scheduleVersusTransition(roomCode: string): void {
  clearRoomTimers(roomCode);
  const timer = setTimeout(() => {
    versusTimers.delete(roomCode);
    const snap = roomManager.startPlayingFromVersus(roomCode);
    if (snap) {
      broadcastRoom(roomCode);
      scheduleTurnTimer(roomCode);
    }
  }, 2400);
  versusTimers.set(roomCode, timer);
}

function scheduleTurnTimer(roomCode: string): void {
  const existing = turnTimers.get(roomCode);
  if (existing) clearTimeout(existing);

  const timer = setTimeout(() => {
    turnTimers.delete(roomCode);
    const snap = roomManager.handleTurnTimeout(roomCode);
    if (snap) {
      broadcastRoom(roomCode);
      if (snap.stage === 'playing') {
        scheduleTurnTimer(roomCode);
      } else {
        clearRoomTimers(roomCode);
      }
    }
  }, TURN_TIMER_SECONDS * 1000);
  turnTimers.set(roomCode, timer);
}

io.on('connection', (socket) => {
  socket.on('room:create', (payload, ack) => {
    try {
      const res = roomManager.createRoom(
        socket.id,
        payload.playerName,
        payload.config,
        payload.unlockedObjects,
        'friend',
      );
      socket.join(res.roomCode);
      ack({
        ok: true,
        roomCode: res.roomCode,
        slot: res.slot,
        sessionToken: res.sessionToken,
        snapshot: res.snapshot,
      });
    } catch (err) {
      ack({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to create room.',
      });
    }
  });

  socket.on('room:join', (payload, ack) => {
    const res = roomManager.joinRoom(
      socket.id,
      payload.roomCode,
      payload.playerName,
      payload.sessionToken,
      payload.unlockedObjects,
    );
    if (!res.ok) {
      ack(res);
      return;
    }

    const dcKey = `${res.roomCode}:${res.slot}`;
    const dcTimer = disconnectTimers.get(dcKey);
    if (dcTimer) {
      clearTimeout(dcTimer);
      disconnectTimers.delete(dcKey);
    }

    socket.join(res.roomCode);
    ack(res);
    broadcastRoom(res.roomCode);

    if (res.snapshot.stage === 'selecting' && !selectTimers.has(res.roomCode)) {
      scheduleSelectTimer(res.roomCode);
    }
  });

  socket.on('casual:enqueue', (payload, ack) => {
    const result = roomManager.enqueueCasual(
      socket.id,
      payload.playerName,
      payload.unlockedObjects,
    );
    if (result.queued || !result.match) {
      ack({ ok: true, queued: true });
      return;
    }

    const { roomCode, p1SocketId, p2SocketId, p1Result, p2Result, snapshot } =
      result.match;

    const p1Sock = io.sockets.sockets.get(p1SocketId);
    const p2Sock = io.sockets.sockets.get(p2SocketId);
    p1Sock?.join(roomCode);
    p2Sock?.join(roomCode);

    p1Sock?.emit('casual:matched', {
      ...p1Result,
      snapshot,
    });
    ack({
      ok: true,
      queued: false,
      match: { ...p2Result, snapshot },
    });

    scheduleSelectTimer(roomCode);
  });

  socket.on('casual:cancel', () => {
    roomManager.cancelCasual(socket.id);
  });

  socket.on('select:hover', ({ objectId }) => {
    const snap = roomManager.hoverObject(socket.id, objectId);
    if (snap) {
      broadcastRoom(snap.code);
    }
  });

  socket.on('select:lock', ({ objectId }, ack) => {
    const res = roomManager.lockObject(socket.id, objectId);
    if (!res.ok) {
      ack?.(res);
      return;
    }
    ack?.({ ok: true });
    broadcastRoom(res.snapshot.code);
    if (res.bothLocked) {
      scheduleVersusTransition(res.snapshot.code);
    }
  });

  socket.on('game:move', ({ intent }, ack) => {
    const res = roomManager.submitMove(socket.id, intent);
    if (!res.ok) {
      ack?.(res);
      return;
    }
    ack?.({ ok: true });
    broadcastRoom(res.snapshot.code);
    if (res.snapshot.stage === 'playing') {
      scheduleTurnTimer(res.snapshot.code);
    } else {
      clearRoomTimers(res.snapshot.code);
    }
  });

  socket.on('game:rematch', () => {
    const snap = roomManager.voteRematch(socket.id);
    if (!snap) return;
    broadcastRoom(snap.code);
    if (snap.stage === 'selecting') {
      scheduleSelectTimer(snap.code);
    }
  });

  socket.on('chat:send', ({ text }, ack) => {
    const res = roomManager.addChatMessage(socket.id, text);
    if (!res.ok) {
      ack?.(res);
      return;
    }
    ack?.({ ok: true, message: res.message });
    io.to(res.roomCode).emit('chat:message', res.message);
  });

  socket.on('room:leave', () => {
    const mem = roomManager.getSocketMembership(socket.id);
    const left = roomManager.leaveCurrentRoom(socket.id);
    if (mem) {
      socket.leave(mem.roomCode);
    }
    if (left?.snapshot) {
      clearRoomTimers(left.roomCode);
      broadcastRoom(left.roomCode);
    }
  });

  socket.on('disconnect', () => {
    const res = roomManager.handleDisconnect(socket.id);
    if (!res) return;
    if (res.snapshot) {
      broadcastRoom(res.roomCode);
    }
    if (res.startGrace) {
      const dcKey = `${res.roomCode}:${res.slot}`;
      const existing = disconnectTimers.get(dcKey);
      if (existing) clearTimeout(existing);
      const timer = setTimeout(() => {
        disconnectTimers.delete(dcKey);
        const forfeited = roomManager.handleDisconnectForfeit(
          res.roomCode,
          res.slot as PlayerId,
        );
        if (forfeited) {
          clearRoomTimers(res.roomCode);
          broadcastRoom(res.roomCode);
        }
      }, DISCONNECT_GRACE_SECONDS * 1000);
      disconnectTimers.set(dcKey, timer);
    }
  });
});

async function start() {
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  // Allow Firebase Google sign-in popups to keep window.opener across dev & prod
  app.use((req, res, next) => {
    if (
      req.method === 'GET' &&
      !req.path.startsWith('/api/') &&
      !req.path.startsWith('/socket.io/') &&
      !req.path.startsWith('/health')
    ) {
      res.setHeader(
        'Cross-Origin-Opener-Policy',
        'same-origin-allow-popups',
      );
    }
    next();
  });

  if (!isProd && process.env.API_ONLY !== 'true') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          if (
            filePath.endsWith('sw.js') ||
            filePath.endsWith('manifest.webmanifest')
          ) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (filePath.endsWith('.html')) {
            res.setHeader(
              'Cross-Origin-Opener-Policy',
              'same-origin-allow-popups',
            );
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      res.setHeader(
        'Cross-Origin-Opener-Policy',
        'same-origin-allow-popups',
      );
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Move Tic Tac server listening on http://0.0.0.0:${PORT}`);
  });
}

start();
