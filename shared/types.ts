export type PlayerId = 'P1' | 'P2';

export type CellIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export type AdjacencyMode = 'lines' | 'orthogonal' | 'all';

export type TurnPhase = 'placement' | 'movement';

export type GameStatus = 'playing' | 'won' | 'draw';

export type WinReason =
  | 'line_of_three'
  | 'opponent_forfeit'
  | 'opponent_timeout';

export type DrawReason =
  | 'threefold_repetition'
  | 'turn_cap'
  | 'no_legal_moves'
  | 'simultaneous_line';

export type DeskObjectId =
  | 'eraser'
  | 'pen_cap'
  | 'sharpener'
  | 'marble'
  | 'coin'
  | 'chalk'
  | 'bottle_cap'
  | 'paper_ball';

export type BoardThemeId =
  | 'school_desk'
  | 'notebook_page'
  | 'blackboard'
  | 'back_bench'
  | 'sand';

export type AiDifficulty = 'easy' | 'medium' | 'hard' | 'topper';

export interface DeskObjectMeta {
  id: DeskObjectId;
  name: string;
  tagline: string;
  unlockWinsRequired: number;
  motionStyle: 'skid' | 'click' | 'slide' | 'roll' | 'spin' | 'scrape' | 'clack' | 'bounce';
  accentColor: string;
}

export interface BoardThemeMeta {
  id: BoardThemeId;
  name: string;
  subtitle: string;
  previewColor: string;
}

export interface PieceInstance {
  id: string;
  owner: PlayerId;
  order: number;
}

export type BoardState = (PieceInstance | null)[];

export interface RulesConfig {
  adjacency: AdjacencyMode;
  maxPiecesPerPlayer: number;
  maxTurns: number;
  vanishingMarks: boolean;
  shiftingBoard: boolean;
  shiftInterval: number;
  noWinOnPlacement: boolean;
}

export type MoveIntent =
  | { type: 'place'; to: CellIndex }
  | { type: 'move'; from: CellIndex; to: CellIndex }
  | { type: 'skip' };

export type ShiftAxis = 'row' | 'col';
export type ShiftDirection = 1 | -1;

export interface ShiftSpec {
  axis: ShiftAxis;
  index: 0 | 1 | 2;
  direction: ShiftDirection;
}

export interface ShiftEvent extends ShiftSpec {
  turnCount: number;
  movedPieces: Array<{
    pieceId: string;
    owner: PlayerId;
    from: CellIndex;
    to: CellIndex;
  }>;
}

export interface AppliedMoveRecord {
  player: PlayerId;
  intent: MoveIntent;
  pieceId: string | null;
  vanished: { pieceId: string; cell: CellIndex } | null;
  turnNumber: number;
}

export interface GameState {
  board: BoardState;
  currentPlayer: PlayerId;
  turnCount: number;
  nextPieceOrder: number;
  config: RulesConfig;
  status: GameStatus;
  winner: PlayerId | null;
  winReason: WinReason | null;
  winningLine: readonly [CellIndex, CellIndex, CellIndex] | null;
  drawReason: DrawReason | null;
  positionHistory: Record<string, number>;
  lastMove: AppliedMoveRecord | null;
  lastShift: ShiftEvent | null;
  shiftCount: number;
}

export type MoveValidationResult =
  | { valid: true }
  | { valid: false; reason: string };

export type ApplyMoveResult =
  | { ok: true; state: GameState; shift: ShiftEvent | null }
  | { ok: false; error: string; state: GameState };
