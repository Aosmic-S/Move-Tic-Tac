import { describe, expect, it } from 'vitest';
import {
  applyMove,
  areCellsAdjacent,
  createInitialState,
  DEFAULT_RULES_CONFIG,
  getAdjacentCells,
  getLegalMoves,
  getTurnPhase,
  validateMove,
  WINNING_LINES,
} from './index';
import type { CellIndex, GameState, MoveIntent } from './types';

function playSequence(
  initial: GameState,
  moves: MoveIntent[],
  options?: { allowSkip?: boolean },
): GameState {
  let state = initial;
  for (const move of moves) {
    const res = applyMove(state, move, options);
    expect(res.ok, `Move ${JSON.stringify(move)} failed: ${res.ok ? '' : res.error}`).toBe(true);
    state = res.state;
  }
  return state;
}

describe('Move Tic Tac - Shared Rules Engine', () => {
  describe('initial state & defaults', () => {
    it('starts with optional variant flags OFF and noWinOnPlacement ON by default', () => {
      const state = createInitialState();
      expect(DEFAULT_RULES_CONFIG.vanishingMarks).toBe(false);
      expect(DEFAULT_RULES_CONFIG.shiftingBoard).toBe(false);
      expect(DEFAULT_RULES_CONFIG.noWinOnPlacement).toBe(true);
      expect(DEFAULT_RULES_CONFIG.adjacency).toBe('lines');
      expect(state.config.vanishingMarks).toBe(false);
      expect(state.config.shiftingBoard).toBe(false);
      expect(state.config.noWinOnPlacement).toBe(true);
      expect(state.config.adjacency).toBe('lines');
      expect(state.board).toHaveLength(9);
      expect(state.board.every((c) => c === null)).toBe(true);
      expect(state.currentPlayer).toBe('P1');
      expect(state.status).toBe('playing');
      expect(getTurnPhase(state)).toBe('placement');
    });

    it('rejects invalid config values', () => {
      expect(() => createInitialState({ maxPiecesPerPlayer: 2 })).toThrow();
      expect(() => createInitialState({ maxTurns: 0 })).toThrow();
      expect(() => createInitialState({ shiftInterval: 0 })).toThrow();
    });
  });

  describe('placement & movement phases', () => {
    it('transitions each player from placement (3 pieces) to movement phase', () => {
      let state = createInitialState();
      // P1 places 1
      state = playSequence(state, [{ type: 'place', to: 0 }]);
      expect(state.currentPlayer).toBe('P2');
      expect(getTurnPhase(state)).toBe('placement');

      // P2 places 1, P1 places 2, P2 places 2, P1 places 3
      state = playSequence(state, [
        { type: 'place', to: 1 },
        { type: 'place', to: 4 },
        { type: 'place', to: 2 },
        { type: 'place', to: 6 },
      ]);
      // Now P1 has 3 pieces (0,4,6), P2 has 2 pieces (1,2) -> P2 still places!
      expect(state.currentPlayer).toBe('P2');
      expect(getTurnPhase(state)).toBe('placement');

      // P2 places 3rd piece at 7
      state = playSequence(state, [{ type: 'place', to: 7 }]);
      // Now P1 has 3 pieces and enters movement phase
      expect(state.currentPlayer).toBe('P1');
      expect(getTurnPhase(state)).toBe('movement');

      // Rejects placement once in movement phase
      const badPlace = validateMove(state, { type: 'place', to: 3 });
      expect(badPlace.valid).toBe(false);
    });

    it('rejects movement during placement phase and moving opponent pieces', () => {
      let state = createInitialState();
      state = playSequence(state, [{ type: 'place', to: 0 }]);
      const earlyMove = validateMove(state, { type: 'move', from: 0, to: 1 });
      expect(earlyMove.valid).toBe(false);

      // Move to movement phase
      state = playSequence(state, [
        { type: 'place', to: 1 },
        { type: 'place', to: 3 },
        { type: 'place', to: 2 },
        { type: 'place', to: 7 },
        { type: 'place', to: 5 },
      ]);
      // Current player is P1; moving P2's piece at 1 must fail
      const stealMove = validateMove(state, { type: 'move', from: 1, to: 4 });
      expect(stealMove.valid).toBe(false);
    });

    it('rejects placing or moving onto occupied cells', () => {
      let state = createInitialState();
      state = playSequence(state, [{ type: 'place', to: 4 }]);
      expect(validateMove(state, { type: 'place', to: 4 }).valid).toBe(false);
    });
  });

  describe('adjacency config', () => {
    it('enforces orthogonal-only adjacency when configured', () => {
      expect(getAdjacentCells(0, 'orthogonal').sort()).toEqual([1, 3]);
      expect(getAdjacentCells(4, 'orthogonal').sort()).toEqual([1, 3, 5, 7]);
      expect(areCellsAdjacent(0, 4, 'orthogonal')).toBe(false);
      expect(areCellsAdjacent(1, 3, 'orthogonal')).toBe(false);

      const state = playSequence(createInitialState({ adjacency: 'orthogonal' }), [
        { type: 'place', to: 0 }, // P1
        { type: 'place', to: 1 }, // P2
        { type: 'place', to: 6 }, // P1
        { type: 'place', to: 2 }, // P2
        { type: 'place', to: 8 }, // P1
        { type: 'place', to: 5 }, // P2
      ]);

      // P1 at 0 cannot slide diagonally to center 4 in orthogonal mode
      const diagAttempt = validateMove(state, { type: 'move', from: 0, to: 4 });
      expect(diagAttempt.valid).toBe(false);

      // P1 at 0 CAN slide orthogonally to 3
      const orthoAttempt = validateMove(state, { type: 'move', from: 0, to: 3 });
      expect(orthoAttempt.valid).toBe(true);
    });

    it('allows diagonal adjacency when configured as all', () => {
      expect(getAdjacentCells(0, 'all').sort()).toEqual([1, 3, 4]);
      expect(getAdjacentCells(4, 'all').sort()).toEqual([0, 1, 2, 3, 5, 6, 7, 8]);
      expect(areCellsAdjacent(0, 4, 'all')).toBe(true);

      const state = playSequence(createInitialState({ adjacency: 'all' }), [
        { type: 'place', to: 0 }, // P1
        { type: 'place', to: 1 }, // P2
        { type: 'place', to: 6 }, // P1
        { type: 'place', to: 2 }, // P2
        { type: 'place', to: 8 }, // P1
        { type: 'place', to: 5 }, // P2
      ]);

      const diagAttempt = validateMove(state, { type: 'move', from: 0, to: 4 });
      expect(diagAttempt.valid).toBe(true);
    });

    it('restricts movement to drawn board lines by default (blocks edge-midpoint diagonals)', () => {
      // Corner 0 (sketch "1") connects to 1, 3, and center 4 (sketch "5")
      expect(getAdjacentCells(0, 'lines').sort()).toEqual([1, 3, 4]);
      // Edge midpoint 7 (sketch "8") connects to 4, 6, 8 ("8 to 7" in sketch = 7->8)
      expect(getAdjacentCells(7, 'lines').sort()).toEqual([4, 6, 8]);
      // Edge midpoint 5 (sketch "6") connects to 2, 4, 8 ("6 to 3" in sketch = 5->2)
      expect(getAdjacentCells(5, 'lines').sort()).toEqual([2, 4, 8]);
      // Center 4 connects to all 8 surrounding stations
      expect(getAdjacentCells(4, 'lines').sort()).toEqual([0, 1, 2, 3, 5, 6, 7, 8]);

      // Edge-midpoint diagonals are NOT connected by lines on the board
      expect(areCellsAdjacent(1, 3, 'lines')).toBe(false);
      expect(areCellsAdjacent(1, 5, 'lines')).toBe(false);
      expect(areCellsAdjacent(3, 7, 'lines')).toBe(false);
      expect(areCellsAdjacent(5, 7, 'lines')).toBe(false);

      // Verify in live match state
      const state = playSequence(createInitialState(), [
        { type: 'place', to: 1 }, // P1
        { type: 'place', to: 0 }, // P2
        { type: 'place', to: 6 }, // P1
        { type: 'place', to: 2 }, // P2
        { type: 'place', to: 8 }, // P1
        { type: 'place', to: 5 }, // P2
      ]);

      // P1 at 1 cannot jump diagonally to empty cell 3 (no line drawn between 1 and 3)
      expect(validateMove(state, { type: 'move', from: 1, to: 3 }).valid).toBe(false);
      // P1 at 1 CAN slide along drawn vertical line to center 4
      expect(validateMove(state, { type: 'move', from: 1, to: 4 }).valid).toBe(true);
      // P1 at 6 CAN slide along bottom line to 7
      expect(validateMove(state, { type: 'move', from: 6, to: 7 }).valid).toBe(true);
    });
  });

  describe('win detection', () => {
    it.each(WINNING_LINES.map((line, idx) => ({ idx, line })))(
      'detects immediate win on winning line #$idx ($line)',
      ({ line }) => {
        const [a, b, c] = line;
        const allCells: CellIndex[] = [0, 1, 2, 3, 4, 5, 6, 7, 8];
        const p2Cells = allCells.filter((cell) => !line.includes(cell));

        const state = playSequence(createInitialState({ noWinOnPlacement: false }), [
          { type: 'place', to: a },
          { type: 'place', to: p2Cells[0] },
          { type: 'place', to: b },
          { type: 'place', to: p2Cells[1] },
          { type: 'place', to: c },
        ]);

        expect(state.status).toBe('won');
        expect(state.winner).toBe('P1');
        expect(state.winReason).toBe('line_of_three');
        expect(state.winningLine).toEqual(line);
        expect(getLegalMoves(state)).toEqual([]);
      },
    );

    it('detects win during movement phase immediately', () => {
      const state = playSequence(createInitialState({ adjacency: 'orthogonal' }), [
        { type: 'place', to: 0 }, // P1
        { type: 'place', to: 3 }, // P2
        { type: 'place', to: 1 }, // P1
        { type: 'place', to: 4 }, // P2
        { type: 'place', to: 5 }, // P1 -> P1 has 0, 1, 5
        { type: 'place', to: 6 }, // P2 -> P2 has 3, 4, 6
        { type: 'move', from: 5, to: 2 }, // P1 slides 5 -> 2 for [0, 1, 2]
      ]);

      expect(state.status).toBe('won');
      expect(state.winner).toBe('P1');
      expect(state.winningLine).toEqual([0, 1, 2]);
    });
  });

  describe('rule: noWinOnPlacement', () => {
    it('prevents connecting 3 in a row during placement by default, while allowing movement-phase wins', () => {
      let state = playSequence(createInitialState(), [
        { type: 'place', to: 0 }, // P1
        { type: 'place', to: 3 }, // P2
        { type: 'place', to: 1 }, // P1
        { type: 'place', to: 6 }, // P2
      ]);

      // Cell 2 would complete [0, 1, 2] during placement -> must be blocked!
      const blocked = validateMove(state, { type: 'place', to: 2 });
      expect(blocked.valid).toBe(false);
      expect(applyMove(state, { type: 'place', to: 2 }).ok).toBe(false);
      expect(getLegalMoves(state)).not.toContainEqual({ type: 'place', to: 2 });

      // Placing elsewhere (e.g. cell 5) succeeds, then P2 places at 7
      state = playSequence(state, [
        { type: 'place', to: 5 }, // P1 has 0, 1, 5
        { type: 'place', to: 7 }, // P2 has 3, 6, 7
      ]);
      expect(getTurnPhase(state)).toBe('movement');

      // In movement phase, P1 CAN slide 5 -> 2 to complete [0, 1, 2] and win!
      state = playSequence(state, [{ type: 'move', from: 5, to: 2 }]);
      expect(state.status).toBe('won');
      expect(state.winner).toBe('P1');
      expect(state.winningLine).toEqual([0, 1, 2]);
    });

    it('blocks winning placements even when oldest mark vanishes under vanishingMarks + noWinOnPlacement', () => {
      const state = playSequence(
        createInitialState({ vanishingMarks: true, noWinOnPlacement: true }),
        [
          { type: 'place', to: 6 }, // P1 oldest -> will vanish on P1's 4th
          { type: 'place', to: 3 }, // P2
          { type: 'place', to: 0 }, // P1
          { type: 'place', to: 4 }, // P2
          { type: 'place', to: 1 }, // P1
          { type: 'place', to: 8 }, // P2
        ],
      );
      // Placing at 2 would vanish 6 and leave [0, 1, 2] -> blocked!
      expect(validateMove(state, { type: 'place', to: 2 }).valid).toBe(false);
      expect(getLegalMoves(state)).not.toContainEqual({ type: 'place', to: 2 });
      // Non-connecting empty cell 5 is allowed
      expect(validateMove(state, { type: 'place', to: 5 }).valid).toBe(true);
    });
  });

  describe('draws: threefold repetition & turn cap', () => {
    it('triggers a draw on threefold repetition in movement phase', () => {
      // Setup non-winning 3v3 board at turn 6 (P1 to move)
      // P1: 0, 2, 7 | P2: 1, 6, 8
      let state = playSequence(createInitialState({ adjacency: 'orthogonal', maxTurns: 100 }), [
        { type: 'place', to: 0 }, // P1
        { type: 'place', to: 1 }, // P2
        { type: 'place', to: 2 }, // P1
        { type: 'place', to: 6 }, // P2
        { type: 'place', to: 7 }, // P1
        { type: 'place', to: 8 }, // P2 -> pos A (1st time)
      ]);
      expect(state.status).toBe('playing');

      // Cycle 1: P1 0->3, P2 1->4, P1 3->0, P2 4->1 -> pos A (2nd time)
      state = playSequence(state, [
        { type: 'move', from: 0, to: 3 },
        { type: 'move', from: 1, to: 4 },
        { type: 'move', from: 3, to: 0 },
        { type: 'move', from: 4, to: 1 },
      ]);
      expect(state.status).toBe('playing');

      // Cycle 2: P1 0->3, P2 1->4, P1 3->0, P2 4->1 -> pos A (3rd time!)
      state = playSequence(state, [
        { type: 'move', from: 0, to: 3 },
        { type: 'move', from: 1, to: 4 },
        { type: 'move', from: 3, to: 0 },
        { type: 'move', from: 4, to: 1 },
      ]);
      expect(state.status).toBe('draw');
      expect(state.drawReason).toBe('threefold_repetition');
      expect(state.winner).toBeNull();
    });

    it('triggers a draw when configurable turn cap is reached without a win', () => {
      const state = playSequence(createInitialState({ maxTurns: 6 }), [
        { type: 'place', to: 0 }, // 1
        { type: 'place', to: 1 }, // 2
        { type: 'place', to: 2 }, // 3
        { type: 'place', to: 4 }, // 4
        { type: 'place', to: 7 }, // 5
        { type: 'place', to: 6 }, // 6 -> turn cap reached
      ]);
      expect(state.turnCount).toBe(6);
      expect(state.status).toBe('draw');
      expect(state.drawReason).toBe('turn_cap');
    });
  });

  describe('optional flag: vanishingMarks', () => {
    it('stays in placement phase and removes oldest piece when placing a 4th piece', () => {
      let state = createInitialState({ vanishingMarks: true });
      // P1 places at 0 (order 1), 2 (order 3), 7 (order 5)
      // P2 places at 1 (order 2), 4 (order 4), 6 (order 6)
      state = playSequence(state, [
        { type: 'place', to: 0 }, // P1 #1
        { type: 'place', to: 1 }, // P2 #1
        { type: 'place', to: 2 }, // P1 #2
        { type: 'place', to: 4 }, // P2 #2
        { type: 'place', to: 7 }, // P1 #3
        { type: 'place', to: 6 }, // P2 #3
      ]);

      expect(getTurnPhase(state)).toBe('placement');
      expect(state.board[0]?.owner).toBe('P1');

      // P1 places at 8 -> oldest piece at cell 0 must vanish!
      const res = applyMove(state, { type: 'place', to: 8 });
      expect(res.ok).toBe(true);
      state = res.state;

      expect(state.board[0]).toBeNull();
      expect(state.board[8]?.owner).toBe('P1');
      expect(state.board[2]?.owner).toBe('P1');
      expect(state.board[7]?.owner).toBe('P1');
      expect(state.lastMove?.vanished?.cell).toBe(0);

      // P2 places at 5 -> oldest P2 piece at cell 1 must vanish!
      const res2 = applyMove(state, { type: 'place', to: 5 });
      expect(res2.ok).toBe(true);
      expect(res2.state.board[1]).toBeNull();
      expect(res2.state.board[5]?.owner).toBe('P2');
      expect(res2.state.lastMove?.vanished?.cell).toBe(1);
    });

    it('can win on placement while oldest piece vanishes when noWinOnPlacement is off', () => {
      let state = createInitialState({
        vanishingMarks: true,
        noWinOnPlacement: false,
      });
      state = playSequence(state, [
        { type: 'place', to: 6 }, // P1 oldest -> will vanish on P1's 4th
        { type: 'place', to: 3 }, // P2
        { type: 'place', to: 0 }, // P1
        { type: 'place', to: 4 }, // P2
        { type: 'place', to: 1 }, // P1
        { type: 'place', to: 8 }, // P2
      ]);
      // P1 has 6, 0, 1. Placing at 2 vanishes 6 and leaves P1 at [0, 1, 2] -> WIN!
      const res = applyMove(state, { type: 'place', to: 2 });
      expect(res.ok).toBe(true);
      expect(res.state.board[6]).toBeNull();
      expect(res.state.status).toBe('won');
      expect(res.state.winner).toBe('P1');
      expect(res.state.winningLine).toEqual([0, 1, 2]);
    });
  });

  describe('optional flag: shiftingBoard', () => {
    it('shifts a row or column deterministically every N turns', () => {
      // First shift spec in SHIFT_SCHEDULE is row 0 right (+1): [0,1,2] -> [2,0,1]
      let state = createInitialState({ shiftingBoard: true, shiftInterval: 4 });
      state = playSequence(state, [
        { type: 'place', to: 0 }, // turn 1: P1 at 0
        { type: 'place', to: 4 }, // turn 2: P2 at 4
        { type: 'place', to: 1 }, // turn 3: P1 at 1
      ]);
      expect(state.shiftCount).toBe(0);

      // Turn 4: P2 places at 8 -> triggers row 0 right shift!
      // P1 at 0 -> 1, P1 at 1 -> 2, cell 2 was empty -> cell 0 becomes empty.
      const res = applyMove(state, { type: 'place', to: 8 });
      expect(res.ok).toBe(true);
      if (!res.ok) throw new Error(res.error);
      expect(res.shift).not.toBeNull();
      expect(res.shift?.axis).toBe('row');
      expect(res.shift?.index).toBe(0);
      expect(res.shift?.direction).toBe(1);

      state = res.state;
      expect(state.shiftCount).toBe(1);
      expect(state.board[0]).toBeNull();
      expect(state.board[1]?.owner).toBe('P1');
      expect(state.board[2]?.owner).toBe('P1');
      expect(state.board[4]?.owner).toBe('P2');
      expect(state.board[8]?.owner).toBe('P2');
    });

    it('awards immediate win before shifting if the move completes a line on turn N', () => {
      let state = createInitialState({
        shiftingBoard: true,
        shiftInterval: 5,
        noWinOnPlacement: false,
      });
      state = playSequence(state, [
        { type: 'place', to: 0 }, // 1: P1
        { type: 'place', to: 3 }, // 2: P2
        { type: 'place', to: 1 }, // 3: P1
        { type: 'place', to: 4 }, // 4: P2
      ]);
      // Turn 5 (multiple of 5): P1 places at 2 -> wins immediately, no shift should occur!
      const res = applyMove(state, { type: 'place', to: 2 });
      expect(res.ok).toBe(true);
      if (!res.ok) throw new Error(res.error);
      expect(res.shift).toBeNull();
      expect(res.state.status).toBe('won');
      expect(res.state.winner).toBe('P1');
      expect(res.state.shiftCount).toBe(0);
    });

    it('detects a win created by the board shift itself', () => {
      // Shift 1 (turn 6) is row 0 right (+1): cell 0->1, 1->2, 2->0.
      const state = playSequence(createInitialState({ shiftingBoard: true, shiftInterval: 6 }), [
        { type: 'place', to: 1 }, // 1: P1
        { type: 'place', to: 3 }, // 2: P2
        { type: 'place', to: 5 }, // 3: P1
        { type: 'place', to: 4 }, // 4: P2
        { type: 'place', to: 8 }, // 5: P1 -> P1 has [1, 5, 8]
      ]);
      // Turn 6: P2 places at 7 (not winning) -> row 0 shifts right -> P1 at 1 moves to 2 -> [2, 5, 8] WIN!
      const res = applyMove(state, { type: 'place', to: 7 });
      expect(res.ok).toBe(true);
      if (!res.ok) throw new Error(res.error);
      expect(res.shift).not.toBeNull();
      expect(res.state.status).toBe('won');
      expect(res.state.winner).toBe('P1');
      expect(res.state.winningLine).toEqual([2, 5, 8]);
    });

    it('declares simultaneous_line draw if board shift completes lines for both players', () => {
      // Shift 1 is row 0 right (+1): 0->1, 1->2, 2->0.
      // P1 at [0, 4, 7] -> row 0 shifts 0->1 -> [1, 4, 7] (col 1 WIN!)
      // P2 at [1, 5, 8] -> row 0 shifts 1->2 -> [2, 5, 8] (col 2 WIN!)
      const state = playSequence(createInitialState({ shiftingBoard: true, shiftInterval: 6 }), [
        { type: 'place', to: 0 }, // 1: P1
        { type: 'place', to: 1 }, // 2: P2
        { type: 'place', to: 4 }, // 3: P1
        { type: 'place', to: 5 }, // 4: P2
        { type: 'place', to: 7 }, // 5: P1 -> [0, 4, 7]
      ]);
      // Turn 6: P2 places at 8 -> [1, 5, 8] (no immediate line), then row 0 shifts right -> both win!
      const res = applyMove(state, { type: 'place', to: 8 });
      expect(res.ok).toBe(true);
      if (!res.ok) throw new Error(res.error);
      expect(res.shift).not.toBeNull();
      expect(res.state.status).toBe('draw');
      expect(res.state.drawReason).toBe('simultaneous_line');
      expect(res.state.winner).toBeNull();
    });
  });

  describe('skip turn support', () => {
    it('disallows voluntary skip unless allowSkip is passed', () => {
      const state = createInitialState();
      expect(validateMove(state, { type: 'skip' }).valid).toBe(false);
      expect(validateMove(state, { type: 'skip' }, { allowSkip: true }).valid).toBe(true);

      const res = applyMove(state, { type: 'skip' }, { allowSkip: true });
      expect(res.ok).toBe(true);
      expect(res.state.currentPlayer).toBe('P2');
      expect(res.state.turnCount).toBe(1);
    });
  });
});
