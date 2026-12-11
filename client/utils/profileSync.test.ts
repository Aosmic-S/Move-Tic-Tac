import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES_CONFIG } from '../../shared';
import {
  hydrateProfileFromCloud,
  mergeGuestWithCloud,
  sanitizePlayerName,
  sanitizeProfileForCloud,
  sanitizeRulesConfig,
} from './profileSync';
import type { PlayerProfile } from './storage';

const BASE_PROFILE: PlayerProfile = {
  playerName: 'YOU',
  avatarId: 'arjun',
  wins: 0,
  matchesPlayed: 0,
  theme: 'school_desk',
  soundMuted: false,
  reducedMotion: false,
  highContrast: false,
  rulesConfig: { ...DEFAULT_RULES_CONFIG },
};

describe('profileSync helpers', () => {
  it('enforces 1..20 chars and defaults blank names', () => {
    expect(sanitizePlayerName('   ')).toBe('YOU');
    expect(sanitizePlayerName('')).toBe('YOU');
    expect(sanitizePlayerName('   Aarav   ')).toBe('Aarav');
    expect(sanitizePlayerName('ABCDEFGHIJKLMNOPQRSTUVWXYZ').length).toBe(20);
  });

  it('clamps wins, matchesPlayed, and rules boundaries for Firestore', () => {
    const dirty: PlayerProfile = {
      ...BASE_PROFILE,
      playerName: '   ',
      wins: 7,
      matchesPlayed: 2,
      rulesConfig: {
        ...DEFAULT_RULES_CONFIG,
        maxTurns: 9999,
        maxPiecesPerPlayer: 99,
        shiftInterval: -4,
      },
    };

    const payload = sanitizeProfileForCloud('user_123', dirty);
    expect(payload.uid).toBe('user_123');
    expect(payload.playerName).toBe('YOU');
    expect(payload.wins).toBe(7);
    expect(payload.matchesPlayed).toBe(7);
    expect(payload.rulesConfig.maxTurns).toBe(200);
    expect(payload.rulesConfig.maxPiecesPerPlayer).toBe(5);
    expect(payload.rulesConfig.shiftInterval).toBe(1);
  });

  it('uses Google displayName for new cloud profiles when local name is YOU', () => {
    const guest: PlayerProfile = {
      ...BASE_PROFILE,
      wins: 2,
      matchesPlayed: 3,
      avatarId: 'pinky',
    };

    const { merged, needsCloudWrite } = mergeGuestWithCloud(
      null,
      guest,
      'Rohan Sharma',
    );
    expect(needsCloudWrite).toBe(true);
    expect(merged.playerName).toBe('Rohan Sharma');
    expect(merged.wins).toBe(2);
    expect(merged.matchesPlayed).toBe(3);
    expect(merged.avatarId).toBe('pinky');
  });

  it('preserves higher progress when merging guest wins into existing cloud profile', () => {
    const cloud: PlayerProfile = {
      ...BASE_PROFILE,
      playerName: 'CloudAce',
      avatarId: 'tanya',
      wins: 4,
      matchesPlayed: 6,
    };
    const guest: PlayerProfile = {
      ...BASE_PROFILE,
      wins: 6,
      matchesPlayed: 8,
    };

    const { merged, needsCloudWrite } = mergeGuestWithCloud(
      cloud,
      guest,
      'Ignored Name',
    );
    expect(needsCloudWrite).toBe(true);
    expect(merged.playerName).toBe('CloudAce');
    expect(merged.avatarId).toBe('tanya');
    expect(merged.wins).toBe(6);
    expect(merged.matchesPlayed).toBe(8);
  });

  it('rejects unknown enums and recovers safely on cloud hydration', () => {
    const hydrated = hydrateProfileFromCloud(
      {
        playerName: 'Topper',
        avatarId: 'unknown_id',
        theme: 'neon_space',
        wins: -5,
        matchesPlayed: 3,
      },
      BASE_PROFILE,
    );
    expect(hydrated.playerName).toBe('Topper');
    expect(hydrated.avatarId).toBe('arjun');
    expect(hydrated.theme).toBe('school_desk');
    expect(hydrated.wins).toBe(0);
    expect(hydrated.matchesPlayed).toBe(3);
    expect(sanitizeRulesConfig(undefined)).toEqual(DEFAULT_RULES_CONFIG);
  });

  it('strips custom modes so vanishingMarks and shiftingBoard are always disabled', () => {
    const legacyExtreme = sanitizeRulesConfig({
      adjacency: 'all',
      vanishingMarks: true,
      shiftingBoard: true,
      noWinOnPlacement: false,
    });
    expect(legacyExtreme.adjacency).toBe('lines');
    expect(legacyExtreme.vanishingMarks).toBe(false);
    expect(legacyExtreme.shiftingBoard).toBe(false);
    expect(legacyExtreme.noWinOnPlacement).toBe(true);
  });
});
