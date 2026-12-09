import { describe, expect, it } from 'vitest';
import { applyMove, createInitialState, validateMove } from '../../shared';
import type { AiDifficulty, GameState, MoveIntent } from '../../shared';
import { pickAiMove } from './bot';

function applySeq(state: GameState, moves: MoveIntent[]): GameState {
  let curr = state;
  for (const m of moves) {
    const res = applyMove(curr, m);
    if (!res.ok) throw new Error(res.error);
    curr = res.state;
  }
  return curr;
}

describe('Move Tic Tac - AI Opponents', () => {
  const difficulties: AiDifficulty[] = ['easy', 'medium', 'hard', 'topper'];

  it.each(difficulties)('%s AI always returns a legal move', (difficulty) => {
    const state = createInitialState();
    const move = pickAiMove(state, difficulty, () => 0.25);
    expect(move).not.toBeNull();
    if (move) {
      expect(validateMove(state, move).valid).toBe(true);
    }
  });

  it.each(['medium', 'hard', 'topper'] as AiDifficulty[])(
    '%s AI takes an immediate winning move when placement wins are allowed',
    (difficulty) => {
      // P1 at 0, 1; P2 at 3, 4 -> P1 to move can win immediately at 2
      const state = applySeq(createInitialState({ noWinOnPlacement: false }), [
        { type: 'place', to: 0 },
        { type: 'place', to: 3 },
        { type: 'place', to: 1 },
        { type: 'place', to: 4 },
      ]);
      const move = pickAiMove(state, difficulty);
      expect(move).toEqual({ type: 'place', to: 2 });
    },
  );

  it.each(difficulties)(
    '%s AI never picks a cell that connects 3 during placement under default rules',
    (difficulty) => {
      const state = applySeq(createInitialState(), [
        { type: 'place', to: 0 },
        { type: 'place', to: 3 },
        { type: 'place', to: 1 },
        { type: 'place', to: 4 },
      ]);
      const move = pickAiMove(state, difficulty);
      expect(move).not.toBeNull();
      expect(move).not.toEqual({ type: 'place', to: 2 });
      if (move) expect(validateMove(state, move).valid).toBe(true);
    },
  );

  it.each(['medium', 'hard', 'topper'] as AiDifficulty[])(
    '%s AI blocks opponent immediate win when placement wins are allowed',
    (difficulty) => {
      // P1 at 0, 1; P2 at 4 -> P2 must place at 2 to block!
      const state = applySeq(createInitialState({ noWinOnPlacement: false }), [
        { type: 'place', to: 0 },
        { type: 'place', to: 4 },
        { type: 'place', to: 1 },
      ]);
      const move = pickAiMove(state, difficulty);
      expect(move).toEqual({ type: 'place', to: 2 });
    },
  );

  it('hard and topper work cleanly in movement phase and optional variant flags', () => {
    const state = applySeq(
      createInitialState({
        adjacency: 'orthogonal',
        vanishingMarks: false,
        shiftingBoard: true,
        shiftInterval: 4,
      }),
      [
        { type: 'place', to: 0 },
        { type: 'place', to: 1 },
        { type: 'place', to: 6 },
        { type: 'place', to: 4 },
        { type: 'place', to: 8 },
        { type: 'place', to: 5 },
      ],
    );
    const hardMove = pickAiMove(state, 'hard');
    const topperMove = pickAiMove(state, 'topper');
    expect(hardMove).not.toBeNull();
    expect(topperMove).not.toBeNull();
    if (hardMove) expect(validateMove(state, hardMove).valid).toBe(true);
    if (topperMove) expect(validateMove(state, topperMove).valid).toBe(true);
  });

  it('topper avoids threefold repetition draw when holding a winning material/positional edge', () => {
    // Clean non-winning cycle: P1 [4, 0, 5], P2 [2, 3, 7]
    let state = applySeq(createInitialState({ adjacency: 'all' }), [
      { type: 'place', to: 4 }, // P1
      { type: 'place', to: 2 }, // P2
      { type: 'place', to: 0 }, // P1
      { type: 'place', to: 3 }, // P2
      { type: 'place', to: 5 }, // P1 -> [4, 0, 5]
      { type: 'place', to: 7 }, // P2 -> [2, 3, 7]
    ]);
    state = applySeq(state, [
      { type: 'move', from: 0, to: 1 },
      { type: 'move', from: 7, to: 6 },
      { type: 'move', from: 1, to: 0 },
      { type: 'move', from: 6, to: 7 },
    ]);
    // Now P1 [4, 0, 5] can win in 1 move (5 -> 8 makes [0, 4, 8])!
    const move = pickAiMove(state, 'topper');
    expect(move).toEqual({ type: 'move', from: 5, to: 8 });
  });
});
