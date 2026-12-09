import {
  applyMove,
  computePositionKey,
  findWinningLines,
  getLegalMoves,
  getOpponent,
  getTurnPhase,
  WINNING_LINES,
} from '../../shared';
import type {
  AiDifficulty,
  GameState,
  MoveIntent,
  PlayerId,
} from '../../shared';

const WIN_SCORE = 10000;

function evaluateBoardHeuristic(state: GameState, aiPlayer: PlayerId): number {
  const opp = getOpponent(aiPlayer);

  if (state.status === 'won') {
    return state.winner === aiPlayer ? WIN_SCORE : -WIN_SCORE;
  }
  if (state.status === 'draw') {
    return 0;
  }

  let score = 0;

  // Center & corners positional weights
  const center = state.board[4];
  if (center) {
    score += center.owner === aiPlayer ? 36 : -36;
  }
  const corners = [0, 2, 6, 8];
  for (const idx of corners) {
    const p = state.board[idx];
    if (p) {
      score += p.owner === aiPlayer ? 12 : -12;
    }
  }

  // Line potential: unblocked 2-in-a-row and 1-in-a-row lines
  for (const line of WINNING_LINES) {
    let aiCount = 0;
    let oppCount = 0;
    for (const cell of line) {
      const piece = state.board[cell];
      if (piece) {
        if (piece.owner === aiPlayer) aiCount++;
        else oppCount++;
      }
    }
    if (aiCount > 0 && oppCount === 0) {
      score += aiCount === 2 ? 55 : 10;
    } else if (oppCount > 0 && aiCount === 0) {
      score -= oppCount === 2 ? 55 : 10;
    }
  }

  // Subtle mobility term during movement phase
  if (getTurnPhase(state, aiPlayer) === 'movement') {
    const fakeStateAi: GameState = { ...state, currentPlayer: aiPlayer };
    const fakeStateOpp: GameState = { ...state, currentPlayer: opp };
    const mobDiff =
      getLegalMoves(fakeStateAi).length - getLegalMoves(fakeStateOpp).length;
    score += mobDiff * 4;
  }

  return score;
}

function orderMoves(
  state: GameState,
  moves: MoveIntent[],
  maximizingPlayer: PlayerId,
): Array<{ move: MoveIntent; nextState: GameState; scoreHint: number }> {
  const evaluated = moves.map((move) => {
    const res = applyMove(state, move);
    const nextState = res.ok ? res.state : state;
    let scoreHint = 0;
    if (nextState.status === 'won') {
      scoreHint = nextState.winner === state.currentPlayer ? 100000 : -100000;
    } else {
      const toCell = move.type === 'skip' ? -1 : move.to;
      if (toCell === 4) scoreHint += 30;
      scoreHint +=
        evaluateBoardHeuristic(nextState, state.currentPlayer) *
        (state.currentPlayer === maximizingPlayer ? 1 : 1);
    }
    return { move, nextState, scoreHint };
  });

  evaluated.sort((a, b) => b.scoreHint - a.scoreHint);
  return evaluated;
}

function evaluateDrawWithRepetition(
  state: GameState,
  aiPlayer: PlayerId,
  repetitionAware: boolean,
): number {
  if (!repetitionAware) return 0;
  // Evaluate static material/positional advantage before the draw was reached.
  const staticEval = evaluateBoardHeuristic(
    { ...state, status: 'playing', winner: null, drawReason: null },
    aiPlayer,
  );
  // If AI is ahead, avoid threefold repetition draw; if behind, welcome a draw.
  if (staticEval > 25) return -250;
  if (staticEval < -25) return 250;
  return 0;
}

interface SearchContext {
  aiPlayer: PlayerId;
  repetitionAware: boolean;
  table: Map<string, { depth: number; score: number }>;
  nodesVisited: number;
  maxNodes: number;
}

function alphabeta(
  state: GameState,
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean,
  ctx: SearchContext,
): number {
  ctx.nodesVisited++;

  if (state.status === 'won') {
    return state.winner === ctx.aiPlayer
      ? WIN_SCORE + depth * 10
      : -WIN_SCORE - depth * 10;
  }
  if (state.status === 'draw') {
    return evaluateDrawWithRepetition(state, ctx.aiPlayer, ctx.repetitionAware);
  }
  if (depth <= 0 || ctx.nodesVisited >= ctx.maxNodes) {
    let heuristic = evaluateBoardHeuristic(state, ctx.aiPlayer);
    if (ctx.repetitionAware) {
      const key = computePositionKey(
        state.board,
        state.currentPlayer,
        state.config,
        state.shiftCount,
        state.turnCount,
      );
      const seen = state.positionHistory[key] ?? 0;
      if (seen >= 2) {
        // Discourage stepping into a 2nd repetition if ahead, encourage if behind.
        heuristic += heuristic > 20 ? -80 : heuristic < -20 ? 80 : 0;
      }
    }
    return heuristic;
  }

  const cacheKey = `${computePositionKey(
    state.board,
    state.currentPlayer,
    state.config,
    state.shiftCount,
    state.turnCount,
  )}|${maximizing ? '1' : '0'}`;

  const cached = ctx.table.get(cacheKey);
  if (cached && cached.depth >= depth) {
    return cached.score;
  }

  const legalMoves = getLegalMoves(state);
  if (legalMoves.length === 0) {
    const skipRes = applyMove(state, { type: 'skip' }, { allowSkip: true });
    return skipRes.ok
      ? alphabeta(skipRes.state, depth - 1, alpha, beta, !maximizing, ctx)
      : 0;
  }

  const ordered = orderMoves(state, legalMoves, ctx.aiPlayer);

  let bestScore = maximizing ? -Infinity : Infinity;
  for (const { nextState } of ordered) {
    const val = alphabeta(nextState, depth - 1, alpha, beta, !maximizing, ctx);
    if (maximizing) {
      if (val > bestScore) bestScore = val;
      if (val > alpha) alpha = val;
      if (beta <= alpha) break;
    } else {
      if (val < bestScore) bestScore = val;
      if (val < beta) beta = val;
      if (beta <= alpha) break;
    }
  }

  ctx.table.set(cacheKey, { depth, score: bestScore });
  return bestScore;
}

function pickMediumMove(state: GameState): MoveIntent {
  const aiPlayer = state.currentPlayer;
  const opp = getOpponent(aiPlayer);
  const legalMoves = getLegalMoves(state);
  if (legalMoves.length === 0) return { type: 'skip' };

  // 1. Immediate win
  for (const move of legalMoves) {
    const res = applyMove(state, move);
    if (res.ok && res.state.status === 'won' && res.state.winner === aiPlayer) {
      return move;
    }
  }

  // 2. Check which moves do NOT let opponent win immediately next turn
  const safeMoves: Array<{ move: MoveIntent; score: number }> = [];
  for (const move of legalMoves) {
    const res = applyMove(state, move);
    if (!res.ok) continue;
    const afterAi = res.state;
    if (afterAi.status !== 'playing') {
      safeMoves.push({
        move,
        score: evaluateBoardHeuristic(afterAi, aiPlayer),
      });
      continue;
    }

    const oppMoves = getLegalMoves(afterAi);
    let oppHasWin = false;
    for (const om of oppMoves) {
      const oppRes = applyMove(afterAi, om);
      if (
        oppRes.ok &&
        oppRes.state.status === 'won' &&
        oppRes.state.winner === opp
      ) {
        oppHasWin = true;
        break;
      }
    }

    // Also inspect if opponent already had 2-in-a-row threat that this move blocked
    const oppLinesBefore = findWinningLines(state.board).length;
    void oppLinesBefore;

    const score =
      (oppHasWin ? -5000 : 0) + evaluateBoardHeuristic(afterAi, aiPlayer);
    safeMoves.push({ move, score });
  }

  safeMoves.sort((a, b) => b.score - a.score);
  return safeMoves[0]?.move ?? legalMoves[0];
}

export function pickAiMove(
  state: GameState,
  difficulty: AiDifficulty,
  rng: () => number = Math.random,
): MoveIntent | null {
  if (state.status !== 'playing') return null;

  const legalMoves = getLegalMoves(state);
  if (legalMoves.length === 0) {
    return { type: 'skip' };
  }

  if (difficulty === 'easy') {
    const idx = Math.floor(rng() * legalMoves.length);
    return legalMoves[idx] ?? legalMoves[0];
  }

  if (difficulty === 'medium') {
    return pickMediumMove(state);
  }

  const aiPlayer = state.currentPlayer;
  const maxDepth = difficulty === 'hard' ? 4 : 6;
  const repetitionAware = difficulty === 'topper';
  const ctx: SearchContext = {
    aiPlayer,
    repetitionAware,
    table: new Map(),
    nodesVisited: 0,
    maxNodes: difficulty === 'hard' ? 6000 : 18000,
  };

  const ordered = orderMoves(state, legalMoves, aiPlayer);
  let bestMove = ordered[0].move;
  let bestScore = -Infinity;
  let alpha = -Infinity;
  const beta = Infinity;

  for (const { move, nextState } of ordered) {
    // Immediate win fast-path
    if (nextState.status === 'won' && nextState.winner === aiPlayer) {
      return move;
    }
    const score = alphabeta(
      nextState,
      maxDepth - 1,
      alpha,
      beta,
      false,
      ctx,
    );
    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }
    if (score > alpha) {
      alpha = score;
    }
  }

  return bestMove;
}
