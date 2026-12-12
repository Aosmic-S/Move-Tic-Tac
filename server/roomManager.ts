import crypto from 'node:crypto';
import {
  applyMove,
  createInitialState,
  DEFAULT_RULES_CONFIG,
  DESK_OBJECTS,
  DISCONNECT_GRACE_SECONDS,
  ROOM_CODE_LENGTH,
  SELECT_TIMER_SECONDS,
  TURN_TIMER_SECONDS,
} from '../shared';
import type {
  ChatMessage,
  DeskObjectId,
  GameState,
  MoveIntent,
  PlayerId,
  RoomPlayerSnapshot,
  RoomSnapshot,
  RoomStage,
  RulesConfig,
  ShiftEvent,
} from '../shared';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_CHAT_HISTORY = 50;
const MAX_CHAT_TEXT_LENGTH = 200;
const CHAT_MIN_INTERVAL_MS = 250;

interface InternalPlayer {
  slot: PlayerId;
  name: string;
  socketId: string;
  sessionToken: string;
  connected: boolean;
  hoveredObject: DeskObjectId | null;
  lockedObject: DeskObjectId | null;
  unlockedObjects: DeskObjectId[];
  disconnectDeadlineMs: number | null;
  lastChatAtMs: number;
}

interface InternalRoom {
  code: string;
  mode: 'friend' | 'casual';
  stage: RoomStage;
  config: RulesConfig;
  players: Record<PlayerId, InternalPlayer | null>;
  selectDeadlineMs: number | null;
  turnDeadlineMs: number | null;
  gameState: GameState | null;
  lastShift: ShiftEvent | null;
  rematchVotes: Set<PlayerId>;
  chatHistory: ChatMessage[];
}

interface CasualQueueItem {
  socketId: string;
  playerName: string;
  unlockedObjects: DeskObjectId[];
}

export class RoomManager {
  private rooms = new Map<string, InternalRoom>();
  private socketIndex = new Map<string, { roomCode: string; slot: PlayerId }>();
  private casualQueue: CasualQueueItem[] = [];
  private now: () => number;

  constructor(nowFn: () => number = () => Date.now()) {
    this.now = nowFn;
  }

  private generateRoomCode(): string {
    for (let attempt = 0; attempt < 20; attempt++) {
      let code = '';
      for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
        const idx = crypto.randomInt(0, CODE_ALPHABET.length);
        code += CODE_ALPHABET[idx];
      }
      if (!this.rooms.has(code)) return code;
    }
    throw new Error('Failed to generate unique room code');
  }

  private sanitizeUnlocked(list?: DeskObjectId[]): DeskObjectId[] {
    const validIds = new Set(DESK_OBJECTS.map((o) => o.id));
    const starterIds = DESK_OBJECTS.filter((o) => o.unlockWinsRequired === 0).map(
      (o) => o.id,
    );
    const merged = new Set<DeskObjectId>(starterIds);
    for (const id of list ?? []) {
      if (validIds.has(id)) merged.add(id);
    }
    return [...merged];
  }

  private toPlayerSnapshot(p: InternalPlayer | null): RoomPlayerSnapshot | null {
    if (!p) return null;
    return {
      slot: p.slot,
      name: p.name,
      connected: p.connected,
      hoveredObject: p.hoveredObject,
      lockedObject: p.lockedObject,
      disconnectDeadlineMs: p.disconnectDeadlineMs,
    };
  }

  public getSnapshot(roomCode: string): RoomSnapshot | null {
    const room = this.rooms.get(roomCode.toUpperCase());
    if (!room) return null;
    return {
      code: room.code,
      mode: room.mode,
      stage: room.stage,
      config: room.config,
      players: {
        P1: this.toPlayerSnapshot(room.players.P1),
        P2: this.toPlayerSnapshot(room.players.P2),
      },
      selectDeadlineMs: room.selectDeadlineMs,
      turnDeadlineMs: room.turnDeadlineMs,
      gameState: room.gameState,
      lastShift: room.lastShift,
      rematchVotes: [...room.rematchVotes],
      chatHistory: [...room.chatHistory],
    };
  }

  public getRoomSockets(roomCode: string): string[] {
    const room = this.rooms.get(roomCode.toUpperCase());
    if (!room) return [];
    const ids: string[] = [];
    if (room.players.P1?.connected) ids.push(room.players.P1.socketId);
    if (room.players.P2?.connected) ids.push(room.players.P2.socketId);
    return ids;
  }

  public getSocketMembership(socketId: string) {
    return this.socketIndex.get(socketId) ?? null;
  }

  public createRoom(
    socketId: string,
    playerName: string,
    partialConfig?: Partial<RulesConfig>,
    unlockedObjects?: DeskObjectId[],
    mode: 'friend' | 'casual' = 'friend',
  ): {
    roomCode: string;
    slot: PlayerId;
    sessionToken: string;
    snapshot: RoomSnapshot;
  } {
    this.leaveCurrentRoom(socketId);

    const code = this.generateRoomCode();
    const sessionToken = crypto.randomUUID();
    const config: RulesConfig = {
      ...DEFAULT_RULES_CONFIG,
      ...partialConfig,
    };

    const room: InternalRoom = {
      code,
      mode,
      stage: 'waiting',
      config,
      players: {
        P1: {
          slot: 'P1',
          name: playerName.trim().slice(0, 20) || 'Player 1',
          socketId,
          sessionToken,
          connected: true,
          hoveredObject: 'eraser',
          lockedObject: null,
          unlockedObjects: this.sanitizeUnlocked(unlockedObjects),
          disconnectDeadlineMs: null,
          lastChatAtMs: 0,
        },
        P2: null,
      },
      selectDeadlineMs: null,
      turnDeadlineMs: null,
      gameState: null,
      lastShift: null,
      rematchVotes: new Set(),
      chatHistory: [],
    };

    this.rooms.set(code, room);
    this.socketIndex.set(socketId, { roomCode: code, slot: 'P1' });

    return {
      roomCode: code,
      slot: 'P1',
      sessionToken,
      snapshot: this.getSnapshot(code)!,
    };
  }

  public joinRoom(
    socketId: string,
    rawRoomCode: string,
    playerName: string,
    sessionToken?: string,
    unlockedObjects?: DeskObjectId[],
  ):
    | {
        ok: true;
        roomCode: string;
        slot: PlayerId;
        sessionToken: string;
        snapshot: RoomSnapshot;
      }
    | { ok: false; error: string } {
    const code = rawRoomCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: 'Room not found. Check the 6-character code.' };
    }

    // Reconnect attempt via sessionToken
    if (sessionToken) {
      for (const slot of ['P1', 'P2'] as PlayerId[]) {
        const player = room.players[slot];
        if (player && player.sessionToken === sessionToken) {
          this.leaveCurrentRoom(socketId);
          if (player.socketId !== socketId) {
            this.socketIndex.delete(player.socketId);
          }
          player.socketId = socketId;
          player.connected = true;
          player.disconnectDeadlineMs = null;
          this.socketIndex.set(socketId, { roomCode: code, slot });
          return {
            ok: true,
            roomCode: code,
            slot,
            sessionToken,
            snapshot: this.getSnapshot(code)!,
          };
        }
      }
    }

    if (room.players.P2 !== null) {
      return { ok: false, error: 'Room is already full.' };
    }

    this.leaveCurrentRoom(socketId);
    const newToken = crypto.randomUUID();
    room.players.P2 = {
      slot: 'P2',
      name: playerName.trim().slice(0, 20) || 'Player 2',
      socketId,
      sessionToken: newToken,
      connected: true,
      hoveredObject: 'pen_cap',
      lockedObject: null,
      unlockedObjects: this.sanitizeUnlocked(unlockedObjects),
      disconnectDeadlineMs: null,
      lastChatAtMs: 0,
    };
    this.socketIndex.set(socketId, { roomCode: code, slot: 'P2' });

    room.stage = 'selecting';
    room.selectDeadlineMs = this.now() + SELECT_TIMER_SECONDS * 1000;

    return {
      ok: true,
      roomCode: code,
      slot: 'P2',
      sessionToken: newToken,
      snapshot: this.getSnapshot(code)!,
    };
  }

  public enqueueCasual(
    socketId: string,
    playerName: string,
    unlockedObjects?: DeskObjectId[],
  ): {
    queued: boolean;
    match?: {
      roomCode: string;
      p1SocketId: string;
      p2SocketId: string;
      p1Result: { roomCode: string; slot: PlayerId; sessionToken: string };
      p2Result: { roomCode: string; slot: PlayerId; sessionToken: string };
      snapshot: RoomSnapshot;
    };
  } {
    this.cancelCasual(socketId);
    this.leaveCurrentRoom(socketId);

    const safeUnlocked = this.sanitizeUnlocked(unlockedObjects);
    const opponent = this.casualQueue.shift();

    if (!opponent) {
      this.casualQueue.push({
        socketId,
        playerName,
        unlockedObjects: safeUnlocked,
      });
      return { queued: true };
    }

    const created = this.createRoom(
      opponent.socketId,
      opponent.playerName,
      DEFAULT_RULES_CONFIG,
      opponent.unlockedObjects,
      'casual',
    );
    const joined = this.joinRoom(
      socketId,
      created.roomCode,
      playerName,
      undefined,
      safeUnlocked,
    );
    if (!joined.ok) {
      return { queued: true };
    }

    return {
      queued: false,
      match: {
        roomCode: created.roomCode,
        p1SocketId: opponent.socketId,
        p2SocketId: socketId,
        p1Result: {
          roomCode: created.roomCode,
          slot: 'P1',
          sessionToken: created.sessionToken,
        },
        p2Result: {
          roomCode: joined.roomCode,
          slot: 'P2',
          sessionToken: joined.sessionToken,
        },
        snapshot: joined.snapshot,
      },
    };
  }

  public cancelCasual(socketId: string): void {
    this.casualQueue = this.casualQueue.filter((q) => q.socketId !== socketId);
  }

  public hoverObject(socketId: string, objectId: DeskObjectId): RoomSnapshot | null {
    const mem = this.socketIndex.get(socketId);
    if (!mem) return null;
    const room = this.rooms.get(mem.roomCode);
    if (!room || room.stage !== 'selecting') return null;
    const player = room.players[mem.slot];
    if (!player || player.lockedObject) return null;
    player.hoveredObject = objectId;
    return this.getSnapshot(room.code);
  }

  public lockObject(
    socketId: string,
    objectId: DeskObjectId,
  ):
    | { ok: true; bothLocked: boolean; snapshot: RoomSnapshot }
    | { ok: false; error: string } {
    const mem = this.socketIndex.get(socketId);
    if (!mem) return { ok: false, error: 'Not in a room.' };
    const room = this.rooms.get(mem.roomCode);
    if (!room || room.stage !== 'selecting') {
      return { ok: false, error: 'Room is not in object select stage.' };
    }
    const player = room.players[mem.slot];
    const opp = room.players[mem.slot === 'P1' ? 'P2' : 'P1'];
    if (!player) return { ok: false, error: 'Player slot missing.' };

    if (!player.unlockedObjects.includes(objectId)) {
      return { ok: false, error: 'Object is not unlocked yet.' };
    }
    if (opp?.lockedObject === objectId) {
      return { ok: false, error: 'Opponent already locked that object.' };
    }

    player.hoveredObject = objectId;
    player.lockedObject = objectId;

    const bothLocked = Boolean(
      room.players.P1?.lockedObject && room.players.P2?.lockedObject,
    );
    if (bothLocked) {
      this.transitionToVersus(room);
    }

    return {
      ok: true,
      bothLocked,
      snapshot: this.getSnapshot(room.code)!,
    };
  }

  public handleSelectTimeout(roomCode: string): RoomSnapshot | null {
    const room = this.rooms.get(roomCode.toUpperCase());
    if (!room || room.stage !== 'selecting') return null;

    for (const slot of ['P1', 'P2'] as PlayerId[]) {
      const player = room.players[slot];
      const opp = room.players[slot === 'P1' ? 'P2' : 'P1'];
      if (player && !player.lockedObject) {
        const free = player.unlockedObjects.filter(
          (id) => id !== opp?.lockedObject,
        );
        const pick =
          free[crypto.randomInt(0, Math.max(1, free.length))] ??
          DESK_OBJECTS[0].id;
        player.hoveredObject = pick;
        player.lockedObject = pick;
      }
    }

    this.transitionToVersus(room);
    return this.getSnapshot(room.code);
  }

  private transitionToVersus(room: InternalRoom): void {
    room.stage = 'versus';
    room.selectDeadlineMs = null;
  }

  public startPlayingFromVersus(roomCode: string): RoomSnapshot | null {
    const room = this.rooms.get(roomCode.toUpperCase());
    if (!room || room.stage !== 'versus') return null;

    room.stage = 'playing';
    room.gameState = createInitialState(room.config, 'P1');
    room.lastShift = null;
    room.turnDeadlineMs = this.now() + TURN_TIMER_SECONDS * 1000;
    return this.getSnapshot(room.code);
  }

  public submitMove(
    socketId: string,
    intent: MoveIntent,
  ):
    | { ok: true; snapshot: RoomSnapshot }
    | { ok: false; error: string } {
    const mem = this.socketIndex.get(socketId);
    if (!mem) return { ok: false, error: 'Not in a room.' };
    const room = this.rooms.get(mem.roomCode);
    if (!room || room.stage !== 'playing' || !room.gameState) {
      return { ok: false, error: 'Match is not active.' };
    }

    if (room.gameState.currentPlayer !== mem.slot) {
      return { ok: false, error: 'Not your turn.' };
    }

    const res = applyMove(room.gameState, intent, { allowSkip: true });
    if (!res.ok) {
      return { ok: false, error: res.error };
    }

    room.gameState = res.state;
    room.lastShift = res.shift;

    if (res.state.status === 'playing') {
      room.turnDeadlineMs = this.now() + TURN_TIMER_SECONDS * 1000;
    } else {
      room.stage = 'finished';
      room.turnDeadlineMs = null;
    }

    return { ok: true, snapshot: this.getSnapshot(room.code)! };
  }

  public handleTurnTimeout(roomCode: string): RoomSnapshot | null {
    const room = this.rooms.get(roomCode.toUpperCase());
    if (!room || room.stage !== 'playing' || !room.gameState) return null;

    const res = applyMove(
      room.gameState,
      { type: 'skip' },
      { allowSkip: true },
    );
    if (!res.ok) return null;

    room.gameState = res.state;
    room.lastShift = res.shift;
    if (res.state.status === 'playing') {
      room.turnDeadlineMs = this.now() + TURN_TIMER_SECONDS * 1000;
    } else {
      room.stage = 'finished';
      room.turnDeadlineMs = null;
    }
    return this.getSnapshot(room.code);
  }

  public voteRematch(socketId: string): RoomSnapshot | null {
    const mem = this.socketIndex.get(socketId);
    if (!mem) return null;
    const room = this.rooms.get(mem.roomCode);
    if (!room || room.stage !== 'finished') return null;

    room.rematchVotes.add(mem.slot);
    if (
      room.rematchVotes.has('P1') &&
      room.rematchVotes.has('P2') &&
      room.players.P1?.connected &&
      room.players.P2?.connected
    ) {
      room.rematchVotes.clear();
      room.stage = 'selecting';
      room.gameState = null;
      room.lastShift = null;
      room.turnDeadlineMs = null;
      room.players.P1.lockedObject = null;
      room.players.P2.lockedObject = null;
      room.selectDeadlineMs = this.now() + SELECT_TIMER_SECONDS * 1000;
    }

    return this.getSnapshot(room.code);
  }

  public addChatMessage(
    socketId: string,
    rawText: string,
  ):
    | { ok: true; roomCode: string; message: ChatMessage }
    | { ok: false; error: string } {
    const mem = this.socketIndex.get(socketId);
    if (!mem) {
      return { ok: false, error: 'Join an online room before sending chat messages.' };
    }
    const room = this.rooms.get(mem.roomCode);
    if (!room) {
      return { ok: false, error: 'Room no longer exists.' };
    }
    const player = room.players[mem.slot];
    if (!player) {
      return { ok: false, error: 'Player slot missing.' };
    }

    const cleaned =
      typeof rawText === 'string'
        ? rawText.replace(/\s+/g, ' ').trim().slice(0, MAX_CHAT_TEXT_LENGTH)
        : '';
    if (!cleaned) {
      return { ok: false, error: 'Cannot send an empty message.' };
    }

    const nowMs = this.now();
    if (
      player.lastChatAtMs > 0 &&
      nowMs - player.lastChatAtMs < CHAT_MIN_INTERVAL_MS
    ) {
      return { ok: false, error: 'Sending messages too quickly. Wait a moment.' };
    }
    player.lastChatAtMs = nowMs;

    const message: ChatMessage = {
      id: crypto.randomUUID(),
      senderSlot: player.slot,
      senderName: player.name,
      text: cleaned,
      createdAtMs: nowMs,
    };
    room.chatHistory.push(message);
    if (room.chatHistory.length > MAX_CHAT_HISTORY) {
      room.chatHistory.splice(0, room.chatHistory.length - MAX_CHAT_HISTORY);
    }

    return { ok: true, roomCode: room.code, message };
  }

  public handleDisconnect(socketId: string): {
    roomCode: string;
    slot: PlayerId;
    snapshot: RoomSnapshot | null;
    startGrace: boolean;
  } | null {
    this.cancelCasual(socketId);
    const mem = this.socketIndex.get(socketId);
    if (!mem) return null;

    this.socketIndex.delete(socketId);
    const room = this.rooms.get(mem.roomCode);
    if (!room) return null;

    const player = room.players[mem.slot];
    if (!player) return null;
    player.connected = false;

    if (room.stage === 'waiting' || room.stage === 'finished') {
      if (
        !room.players.P1?.connected &&
        (!room.players.P2 || !room.players.P2.connected)
      ) {
        this.rooms.delete(room.code);
        return { roomCode: room.code, slot: mem.slot, snapshot: null, startGrace: false };
      }
      return {
        roomCode: room.code,
        slot: mem.slot,
        snapshot: this.getSnapshot(room.code),
        startGrace: false,
      };
    }

    player.disconnectDeadlineMs = this.now() + DISCONNECT_GRACE_SECONDS * 1000;
    return {
      roomCode: room.code,
      slot: mem.slot,
      snapshot: this.getSnapshot(room.code),
      startGrace: true,
    };
  }

  public handleDisconnectForfeit(
    roomCode: string,
    disconnectedSlot: PlayerId,
  ): RoomSnapshot | null {
    const room = this.rooms.get(roomCode.toUpperCase());
    if (!room) return null;

    const player = room.players[disconnectedSlot];
    if (!player || player.connected) return null; // reconnected in time!

    if (room.stage === 'finished') return null;

    const winnerSlot: PlayerId = disconnectedSlot === 'P1' ? 'P2' : 'P1';
    const baseState = room.gameState ?? createInitialState(room.config, 'P1');
    room.gameState = {
      ...baseState,
      status: 'won',
      winner: winnerSlot,
      winReason: 'opponent_forfeit',
      winningLine: null,
      drawReason: null,
    };
    room.stage = 'finished';
    room.selectDeadlineMs = null;
    room.turnDeadlineMs = null;
    return this.getSnapshot(room.code);
  }

  public leaveCurrentRoom(socketId: string): {
    roomCode: string;
    snapshot: RoomSnapshot | null;
  } | null {
    this.cancelCasual(socketId);
    const mem = this.socketIndex.get(socketId);
    if (!mem) return null;
    this.socketIndex.delete(socketId);

    const room = this.rooms.get(mem.roomCode);
    if (!room) return null;
    const player = room.players[mem.slot];
    if (player) {
      player.connected = false;
    }

    // Immediate forfeit if leaving mid-match
    if (
      room.stage === 'selecting' ||
      room.stage === 'versus' ||
      room.stage === 'playing'
    ) {
      const snap = this.handleDisconnectForfeit(room.code, mem.slot);
      return { roomCode: room.code, snapshot: snap };
    }

    if (
      !room.players.P1?.connected &&
      (!room.players.P2 || !room.players.P2.connected)
    ) {
      this.rooms.delete(room.code);
      return { roomCode: room.code, snapshot: null };
    }

    return { roomCode: room.code, snapshot: this.getSnapshot(room.code) };
  }

  public getActiveRoomCount(): number {
    return this.rooms.size;
  }
}
