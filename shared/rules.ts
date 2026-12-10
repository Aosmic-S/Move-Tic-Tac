import {
  BOARD_SIZE,
  CELL_COUNT,
  DEFAULT_RULES_CONFIG,
  SHIFT_SCHEDULE,
  WINNING_LINES,
} from './constants';
import type {
  AdjacencyMode,
  ApplyMoveResult,
  BoardState,
  CellIndex,
  MoveIntent,
  MoveValidationResult,
  PieceInstance,
  PlayerId,
  RulesConfig,
  ShiftEvent,
  ShiftSpec,
  TurnPhase,
  GameState,
} from './types';

export function isValidCellIndex(value: number): value is CellIndex {
  return Number.isInteger(value) && value >= 0 && value < CELL_COUNT;
}

export function getCellRowCol(cell: CellIndex): { row: number; col: number } {
  return {
    row: Math.floor(cell / BOARD_SIZE),
    col: cell % BOARD_SIZE,
  };
}

export function getCellFromRowCol(row: number, col: number): CellIndex | null {
  if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) {
    return null;
  }
  return (row * BOARD_SIZE + col) as CellIndex;
}

export function getOpponent(player: PlayerId): PlayerId {
  return player === 'P1' ? 'P2' : 'P1';
}

export function getAdjacentCells(
  cell: CellIndex,
  adjacency: AdjacencyMode,
): CellIndex[] {
  const { row, col } = getCellRowCol(cell);
  const neighbors: CellIndex[] = [];

  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const isOrtho = Math.abs(dr) + Math.abs(dc) === 1;
      if (adjacency === 'orthogonal' && !isOrtho) {
        continue;
      }
      const next = getCellFromRowCol(row + dr, col + dc);
      if (next === null) continue;
      if (adjacency === 'lines' && !isOrtho && cell !== 4 && next !== 4) {
        continue;
      }
      neighbors.push(next);
    }
  }

  return neighbors;
}

export function areCellsAdjacent(
  from: CellIndex,
  to: CellIndex,
  adjacency: AdjacencyMode,
): boolean {
  if (from === to) return false;
  const a = getCellRowCol(from);
  const b = getCellRowCol(to);
  const dr = Math.abs(a.row - b.row);
  const dc = Math.abs(a.col - b.col);

  if (adjacency === 'orthogonal') {
    return dr + dc === 1;
  }
  if (adjacency === 'lines') {
    if (dr + dc === 1) return true;
    return dr === 1 && dc === 1 && (from === 4 || to === 4);
  }
  return Math.max(dr, dc) === 1;
}

export function getPlayerPieces(
  board: BoardState,
  player: PlayerId,
): Array<{ cell: CellIndex; piece: PieceInstance }> {
  const pieces: Array<{ cell: CellIndex; piece: PieceInstance }> = [];
  for (let i = 0; i < CELL_COUNT; i++) {
    const piece = board[i];
    if (piece && piece.owner === player) {
      pieces.push({ cell: i as CellIndex, piece });
    }
  }
  return pieces;
}

export function getOldestPlayerPiece(
  board: BoardState,
  player: PlayerId,
): { cell: CellIndex; piece: PieceInstance } | null {
  const pieces = getPlayerPieces(board, player);
  if (pieces.length === 0) return null;
  let oldest = pieces[0];
  for (let i = 1; i < pieces.length; i++) {
    if (pieces[i].piece.order < oldest.piece.order) {
      oldest = pieces[i];
    }
  }
  return oldest;
}

export function getTurnPhase(
  state: GameState,
  player: PlayerId = state.currentPlayer,
): TurnPhase {
  if (state.config.vanishingMarks) {
    return 'placement';
  }
  const count = getPlayerPieces(state.board, player).length;
  return count < state.config.maxPiecesPerPlayer ? 'placement' : 'movement';
}

export function findWinningLines(
  board: BoardState,
): Array<{ player: PlayerId; line: readonly [CellIndex, CellIndex, CellIndex] }> {
  const matches: Array<{
    player: PlayerId;
    line: readonly [CellIndex, CellIndex, CellIndex];
  }> = [];

  for (const line of WINNING_LINES) {
    const a = board[line[0]];
    const b = board[line[1]];
    const c = board[line[2]];
    if (a && b && c && a.owner === b.owner && b.owner === c.owner) {
      matches.push({ player: a.owner, line });
    }
  }

  return matches;
}

export function wouldPlacementConnectThree(
  board: BoardState,
  player: PlayerId,
  toCell: CellIndex,
  config: RulesConfig,
): boolean {
  if (board[toCell] !== null) return false;
  const simBoard = [...board];
  if (config.vanishingMarks) {
    const currentPieces = getPlayerPieces(simBoard, player);
    if (currentPieces.length >= config.maxPiecesPerPlayer) {
      const oldest = getOldestPlayerPiece(simBoard, player);
      if (oldest) {
        simBoard[oldest.cell] = null;
      }
    }
  }
  simBoard[toCell] = { id: 'sim', owner: player, order: 0 };
  return findWinningLines(simBoard).some((w) => w.player === player);
}

export function getNextShiftSpec(state: GameState): ShiftSpec | null {
  if (!state.config.shiftingBoard) return null;
  return SHIFT_SCHEDULE[state.shiftCount % SHIFT_SCHEDULE.length];
}

export function willShiftOnNextTurn(state: GameState): boolean {
  if (!state.config.shiftingBoard) return false;
  if (state.config.shiftInterval <= 0) return false;
  return (state.turnCount + 1) % state.config.shiftInterval === 0;
}

export function computePositionKey(
  board: BoardState,
  currentPlayer: PlayerId,
  config: RulesConfig,
  shiftCount: number,
  turnCount: number,
): string {
  const cells = board
    .map((p) => (p === null ? '_' : p.owner === 'P1' ? '1' : '2'))
    .join('');

  const p1Count = getPlayerPieces(board, 'P1').length;
  const p2Count = getPlayerPieces(board, 'P2').length;
  const phaseTag = config.vanishingMarks
    ? 'V'
    : (currentPlayer === 'P1' ? p1Count : p2Count) < config.maxPiecesPerPlayer
      ? 'P'
      : 'M';

  let extra = '';
  if (config.vanishingMarks) {
    // In vanishing mode, which piece vanishes next affects future legal positions.
    const o1 = getOldestPlayerPiece(board, 'P1')?.cell ?? '-';
    const o2 = getOldestPlayerPiece(board, 'P2')?.cell ?? '-';
    extra += `|v:${o1},${o2}`;
  }
  if (config.shiftingBoard && config.shiftInterval > 0) {
    const intervalPhase = turnCount % config.shiftInterval;
    const schedulePhase = shiftCount % SHIFT_SCHEDULE.length;
    extra += `|s:${intervalPhase},${schedulePhase}`;
  }

  return `${cells}|${currentPlayer}|${phaseTag}${extra}`;
}

export function createInitialState(
  partialConfig?: Partial<RulesConfig>,
  startingPlayer: PlayerId = 'P1',
): GameState {
  const config: RulesConfig = {
    ...DEFAULT_RULES_CONFIG,
    ...partialConfig,
  };

  if (config.maxPiecesPerPlayer < 3 || config.maxPiecesPerPlayer > 4) {
    throw new Error('maxPiecesPerPlayer must be 3 or 4');
  }
  if (config.maxTurns < 1) {
    throw new Error('maxTurns must be >= 1');
  }
  if (config.shiftInterval < 1) {
    throw new Error('shiftInterval must be >= 1');
  }

  const board: BoardState = Array<PieceInstance | null>(CELL_COUNT).fill(null);
  const initialKey = computePositionKey(board, startingPlayer, config, 0, 0);

  return {
    board,
    currentPlayer: startingPlayer,
    turnCount: 0,
    nextPieceOrder: 1,
    config,
    status: 'playing',
    winner: null,
    winReason: null,
    winningLine: null,
    drawReason: null,
    positionHistory: { [initialKey]: 1 },
    lastMove: null,
    lastShift: null,
    shiftCount: 0,
  };
}

export function getLegalMoves(state: GameState): MoveIntent[] {
  if (state.status !== 'playing') return [];

  const phase = getTurnPhase(state);
  const moves: MoveIntent[] = [];

  if (phase === 'placement') {
    for (let i = 0; i < CELL_COUNT; i++) {
      if (state.board[i] === null) {
        const cell = i as CellIndex;
        if (
          state.config.noWinOnPlacement &&
          wouldPlacementConnectThree(
            state.board,
            state.currentPlayer,
            cell,
            state.config,
          )
        ) {
          continue;
        }
        moves.push({ type: 'place', to: cell });
      }
    }
    return moves;
  }

  const pieces = getPlayerPieces(state.board, state.currentPlayer);
  for (const { cell } of pieces) {
    const neighbors = getAdjacentCells(cell, state.config.adjacency);
    for (const to of neighbors) {
      if (state.board[to] === null) {
        moves.push({ type: 'move', from: cell, to });
      }
    }
  }

  return moves;
}

export function hasLegalMoves(state: GameState): boolean {
  return getLegalMoves(state).length > 0;
}

export function validateMove(
  state: GameState,
  intent: MoveIntent,
  options?: { allowSkip?: boolean },
): MoveValidationResult {
  if (state.status !== 'playing') {
    return { valid: false, reason: 'Game has already ended.' };
  }

  if (intent.type === 'skip') {
    if (options?.allowSkip || !hasLegalMoves(state)) {
      return { valid: true };
    }
    return { valid: false, reason: 'Cannot skip when legal moves exist.' };
  }

  const phase = getTurnPhase(state);

  if (intent.type === 'place') {
    if (phase !== 'placement') {
      return {
        valid: false,
        reason: 'Placement phase is complete; you must slide an existing piece.',
      };
    }
    if (!isValidCellIndex(intent.to)) {
      return { valid: false, reason: 'Target cell index is out of bounds.' };
    }
    if (state.board[intent.to] !== null) {
      return { valid: false, reason: 'Target cell is already occupied.' };
    }
    if (
      state.config.noWinOnPlacement &&
      wouldPlacementConnectThree(
        state.board,
        state.currentPlayer,
        intent.to,
        state.config,
      )
    ) {
      return {
        valid: false,
        reason: 'Cannot connect 3 in a row during placement.',
      };
    }
    return { valid: true };
  }

  if (intent.type === 'move') {
    if (phase !== 'movement') {
      return {
        valid: false,
        reason: 'Still in placement phase; place all pieces before sliding.',
      };
    }
    if (!isValidCellIndex(intent.from) || !isValidCellIndex(intent.to)) {
      return { valid: false, reason: 'Cell index is out of bounds.' };
    }
    const piece = state.board[intent.from];
    if (!piece) {
      return { valid: false, reason: 'No piece at source cell.' };
    }
    if (piece.owner !== state.currentPlayer) {
      return { valid: false, reason: 'You can only move your own pieces.' };
    }
    if (state.board[intent.to] !== null) {
      return { valid: false, reason: 'Destination cell is already occupied.' };
    }
    if (!areCellsAdjacent(intent.from, intent.to, state.config.adjacency)) {
      return {
        valid: false,
        reason: 'Destination cell is not adjacent under current rules.',
      };
    }
    return { valid: true };
  }

  return { valid: false, reason: 'Unknown move type.' };
}

export function applyBoardShift(
  board: BoardState,
  spec: ShiftSpec,
  turnCount: number,
): { board: BoardState; event: ShiftEvent } {
  const nextBoard = [...board];
  const indices: [CellIndex, CellIndex, CellIndex] =
    spec.axis === 'row'
      ? [
          (spec.index * 3) as CellIndex,
          (spec.index * 3 + 1) as CellIndex,
          (spec.index * 3 + 2) as CellIndex,
        ]
      : [
          spec.index as CellIndex,
          (spec.index + 3) as CellIndex,
          (spec.index + 6) as CellIndex,
        ];

  const movedPieces: ShiftEvent['movedPieces'] = [];

  for (let i = 0; i < 3; i++) {
    const fromCell = indices[i];
    const targetPos = (i + spec.direction + 3) % 3;
    const toCell = indices[targetPos];
    const piece = board[fromCell];
    nextBoard[toCell] = piece;
    if (piece) {
      movedPieces.push({
        pieceId: piece.id,
        owner: piece.owner,
        from: fromCell,
        to: toCell,
      });
    }
  }

  return {
    board: nextBoard,
    event: {
      ...spec,
      turnCount,
      movedPieces,
    },
  };
}

export function applyMove(
  state: GameState,
  intent: MoveIntent,
  options?: { allowSkip?: boolean },
): ApplyMoveResult {
  const validation = validateMove(state, intent, options);
  if (!validation.valid) {
    return { ok: false, error: validation.reason, state };
  }

  let nextBoard = [...state.board];
  let nextPieceOrder = state.nextPieceOrder;
  let movedPieceId: string | null = null;
  let vanished: { pieceId: string; cell: CellIndex } | null = null;

  if (intent.type === 'place') {
    const currentPieces = getPlayerPieces(nextBoard, state.currentPlayer);
    if (
      state.config.vanishingMarks &&
      currentPieces.length >= state.config.maxPiecesPerPlayer
    ) {
      const oldest = getOldestPlayerPiece(nextBoard, state.currentPlayer);
      if (oldest) {
        nextBoard[oldest.cell] = null;
        vanished = { pieceId: oldest.piece.id, cell: oldest.cell };
      }
    }

    const pieceId = `${state.currentPlayer}-${nextPieceOrder}`;
    nextBoard[intent.to] = {
      id: pieceId,
      owner: state.currentPlayer,
      order: nextPieceOrder,
    };
    nextPieceOrder += 1;
    movedPieceId = pieceId;
  } else if (intent.type === 'move') {
    const piece = nextBoard[intent.from]!;
    nextBoard[intent.from] = null;
    nextBoard[intent.to] = piece;
    movedPieceId = piece.id;
  }

  const nextTurnCount = state.turnCount + 1;
  const lastMove = {
    player: state.currentPlayer,
    intent,
    pieceId: movedPieceId,
    vanished,
    turnNumber: nextTurnCount,
  };

  // Immediate win check after player's move (before any board shift).
  const immediateWins = findWinningLines(nextBoard);
  if (immediateWins.length > 0) {
    const winMatch =
      immediateWins.find((w) => w.player === state.currentPlayer) ??
      immediateWins[0];
    return {
      ok: true,
      shift: null,
      state: {
        ...state,
        board: nextBoard,
        turnCount: nextTurnCount,
        nextPieceOrder,
        status: 'won',
        winner: winMatch.player,
        winReason: 'line_of_three',
        winningLine: winMatch.line,
        drawReason: null,
        lastMove,
        lastShift: null,
      },
    };
  }

  // Optional shiftingBoard mechanic every N turns.
  let shiftEvent: ShiftEvent | null = null;
  let nextShiftCount = state.shiftCount;
  if (
    state.config.shiftingBoard &&
    state.config.shiftInterval > 0 &&
    nextTurnCount % state.config.shiftInterval === 0
  ) {
    const spec = getNextShiftSpec(state);
    if (spec) {
      const shifted = applyBoardShift(nextBoard, spec, nextTurnCount);
      nextBoard = shifted.board;
      shiftEvent = shifted.event;
      nextShiftCount += 1;

      const shiftWins = findWinningLines(nextBoard);
      if (shiftWins.length > 0) {
        const distinctWinners = new Set(shiftWins.map((w) => w.player));
        if (distinctWinners.size > 1) {
          return {
            ok: true,
            shift: shiftEvent,
            state: {
              ...state,
              board: nextBoard,
              turnCount: nextTurnCount,
              nextPieceOrder,
              status: 'draw',
              winner: null,
              winReason: null,
              winningLine: null,
              drawReason: 'simultaneous_line',
              lastMove,
              lastShift: shiftEvent,
              shiftCount: nextShiftCount,
            },
          };
        }

        const winMatch = shiftWins[0];
        return {
          ok: true,
          shift: shiftEvent,
          state: {
            ...state,
            board: nextBoard,
            turnCount: nextTurnCount,
            nextPieceOrder,
            status: 'won',
            winner: winMatch.player,
            winReason: 'line_of_three',
            winningLine: winMatch.line,
            drawReason: null,
            lastMove,
            lastShift: shiftEvent,
            shiftCount: nextShiftCount,
          },
        };
      }
    }
  }

  const nextPlayer = getOpponent(state.currentPlayer);
  const posKey = computePositionKey(
    nextBoard,
    nextPlayer,
    state.config,
    nextShiftCount,
    nextTurnCount,
  );
  const nextHistory = {
    ...state.positionHistory,
    [posKey]: (state.positionHistory[posKey] ?? 0) + 1,
  };

  if (nextHistory[posKey] >= 3) {
    return {
      ok: true,
      shift: shiftEvent,
      state: {
        ...state,
        board: nextBoard,
        currentPlayer: nextPlayer,
        turnCount: nextTurnCount,
        nextPieceOrder,
        status: 'draw',
        winner: null,
        winReason: null,
        winningLine: null,
        drawReason: 'threefold_repetition',
        positionHistory: nextHistory,
        lastMove,
        lastShift: shiftEvent,
        shiftCount: nextShiftCount,
      },
    };
  }

  if (nextTurnCount >= state.config.maxTurns) {
    return {
      ok: true,
      shift: shiftEvent,
      state: {
        ...state,
        board: nextBoard,
        currentPlayer: nextPlayer,
        turnCount: nextTurnCount,
        nextPieceOrder,
        status: 'draw',
        winner: null,
        winReason: null,
        winningLine: null,
        drawReason: 'turn_cap',
        positionHistory: nextHistory,
        lastMove,
        lastShift: shiftEvent,
        shiftCount: nextShiftCount,
      },
    };
  }

  return {
    ok: true,
    shift: shiftEvent,
    state: {
      ...state,
      board: nextBoard,
      currentPlayer: nextPlayer,
      turnCount: nextTurnCount,
      nextPieceOrder,
      status: 'playing',
      positionHistory: nextHistory,
      lastMove,
      lastShift: shiftEvent,
      shiftCount: nextShiftCount,
    },
  };
}
