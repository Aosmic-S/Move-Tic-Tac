import type {
  DeskObjectId,
  GameState,
  MoveIntent,
  PlayerId,
  RulesConfig,
  ShiftEvent,
} from './types';

export type RoomStage =
  | 'waiting'
  | 'selecting'
  | 'versus'
  | 'playing'
  | 'finished';

export interface RoomPlayerSnapshot {
  slot: PlayerId;
  name: string;
  connected: boolean;
  hoveredObject: DeskObjectId | null;
  lockedObject: DeskObjectId | null;
  disconnectDeadlineMs: number | null;
}

export interface ChatMessage {
  id: string;
  senderSlot: PlayerId;
  senderName: string;
  text: string;
  createdAtMs: number;
}

export interface RoomSnapshot {
  code: string;
  mode: 'friend' | 'casual';
  stage: RoomStage;
  config: RulesConfig;
  players: Record<PlayerId, RoomPlayerSnapshot | null>;
  selectDeadlineMs: number | null;
  turnDeadlineMs: number | null;
  gameState: GameState | null;
  lastShift: ShiftEvent | null;
  rematchVotes: PlayerId[];
  chatHistory: ChatMessage[];
}

export interface ClientToServerEvents {
  'room:create': (
    payload: {
      playerName: string;
      config?: Partial<RulesConfig>;
      unlockedObjects: DeskObjectId[];
    },
    ack: (res: { ok: true; roomCode: string; slot: PlayerId; sessionToken: string; snapshot: RoomSnapshot } | { ok: false; error: string }) => void,
  ) => void;

  'room:join': (
    payload: {
      roomCode: string;
      playerName: string;
      sessionToken?: string;
      unlockedObjects: DeskObjectId[];
    },
    ack: (res: { ok: true; roomCode: string; slot: PlayerId; sessionToken: string; snapshot: RoomSnapshot } | { ok: false; error: string }) => void,
  ) => void;

  'casual:enqueue': (
    payload: {
      playerName: string;
      unlockedObjects: DeskObjectId[];
    },
    ack: (res: { ok: true; queued: boolean; match?: { roomCode: string; slot: PlayerId; sessionToken: string; snapshot: RoomSnapshot } } | { ok: false; error: string }) => void,
  ) => void;

  'casual:cancel': () => void;

  'select:hover': (payload: { objectId: DeskObjectId }) => void;

  'select:lock': (
    payload: { objectId: DeskObjectId },
    ack?: (res: { ok: true } | { ok: false; error: string }) => void,
  ) => void;

  'game:move': (
    payload: { intent: MoveIntent },
    ack?: (res: { ok: true } | { ok: false; error: string }) => void,
  ) => void;

  'game:rematch': () => void;

  'chat:send': (
    payload: { text: string },
    ack?: (res: { ok: true; message: ChatMessage } | { ok: false; error: string }) => void,
  ) => void;

  'room:leave': () => void;
}

export interface ServerToClientEvents {
  'room:state': (snapshot: RoomSnapshot) => void;
  'casual:matched': (payload: {
    roomCode: string;
    slot: PlayerId;
    sessionToken: string;
    snapshot: RoomSnapshot;
  }) => void;
  'chat:message': (message: ChatMessage) => void;
  'room:error': (payload: { message: string }) => void;
}
