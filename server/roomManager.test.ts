import { describe, expect, it } from 'vitest';
import { RoomManager } from './roomManager';

describe('RoomManager (Authoritative Multiplayer)', () => {
  it('creates 6-char rooms, joins P2, prevents duplicate object locks, and validates moves', () => {
    let fakeNow = 1000;
    const manager = new RoomManager(() => fakeNow);

    const created = manager.createRoom('sock-1', 'Alice');
    expect(created.roomCode).toHaveLength(6);
    expect(created.slot).toBe('P1');
    expect(created.snapshot.stage).toBe('waiting');

    const joined = manager.joinRoom('sock-2', created.roomCode, 'Bob');
    expect(joined.ok).toBe(true);
    if (!joined.ok) throw new Error(joined.error);
    expect(joined.slot).toBe('P2');
    expect(joined.snapshot.stage).toBe('selecting');

    // P1 locks eraser
    const lock1 = manager.lockObject('sock-1', 'eraser');
    expect(lock1.ok).toBe(true);
    if (!lock1.ok) throw new Error(lock1.error);
    expect(lock1.bothLocked).toBe(false);

    // P2 cannot duplicate eraser
    const dupLock = manager.lockObject('sock-2', 'eraser');
    expect(dupLock.ok).toBe(false);

    // P2 locks pen_cap -> versus stage
    const lock2 = manager.lockObject('sock-2', 'pen_cap');
    expect(lock2.ok).toBe(true);
    if (!lock2.ok) throw new Error(lock2.error);
    expect(lock2.bothLocked).toBe(true);
    expect(lock2.snapshot.stage).toBe('versus');

    // Start playing
    const playing = manager.startPlayingFromVersus(created.roomCode);
    expect(playing?.stage).toBe('playing');
    expect(playing?.gameState?.currentPlayer).toBe('P1');

    // P2 cannot move out of turn
    const outOfTurn = manager.submitMove('sock-2', { type: 'place', to: 4 });
    expect(outOfTurn.ok).toBe(false);

    // P1 places at 4
    const p1Move = manager.submitMove('sock-1', { type: 'place', to: 4 });
    expect(p1Move.ok).toBe(true);
    if (!p1Move.ok) throw new Error(p1Move.error);
    expect(p1Move.snapshot.gameState?.currentPlayer).toBe('P2');
    expect(p1Move.snapshot.gameState?.board[4]?.owner).toBe('P1');
  });

  it('handles disconnect grace period, reconnect restoration, and forfeit on timeout', () => {
    let fakeNow = 5000;
    const manager = new RoomManager(() => fakeNow);

    const created = manager.createRoom('sock-1', 'Alice');
    const joined = manager.joinRoom('sock-2', created.roomCode, 'Bob');
    if (!joined.ok) throw new Error(joined.error);

    manager.lockObject('sock-1', 'eraser');
    manager.lockObject('sock-2', 'pen_cap');
    manager.startPlayingFromVersus(created.roomCode);

    // Bob disconnects -> grace period starts
    const dc = manager.handleDisconnect('sock-2');
    expect(dc?.startGrace).toBe(true);
    expect(dc?.snapshot?.players.P2?.connected).toBe(false);

    // Bob reconnects with sessionToken -> restored!
    const rejoined = manager.joinRoom(
      'sock-2-re',
      created.roomCode,
      'Bob',
      joined.sessionToken,
    );
    expect(rejoined.ok).toBe(true);
    if (!rejoined.ok) throw new Error(rejoined.error);
    expect(rejoined.slot).toBe('P2');
    expect(rejoined.snapshot.players.P2?.connected).toBe(true);

    // Forfeit if still disconnected when timer fires
    manager.handleDisconnect('sock-2-re');
    const forfeited = manager.handleDisconnectForfeit(created.roomCode, 'P2');
    expect(forfeited?.stage).toBe('finished');
    expect(forfeited?.gameState?.winner).toBe('P1');
    expect(forfeited?.gameState?.winReason).toBe('opponent_forfeit');
  });
});
