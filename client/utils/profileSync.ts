import {
  BOARD_THEMES,
  DEFAULT_RULES_CONFIG,
} from '../../shared';
import type {
  AdjacencyMode,
  BoardThemeId,
  RulesConfig,
} from '../../shared';
import type { PlayerProfile, StudentAvatarId } from './storage';

const VALID_AVATAR_IDS: readonly StudentAvatarId[] = [
  'arjun',
  'pinky',
  'kabir',
  'tanya',
  'raju',
  'vikram',
];

const VALID_THEMES: readonly BoardThemeId[] = BOARD_THEMES.map((t) => t.id);

const VALID_ADJACENCY: readonly AdjacencyMode[] = [
  'lines',
  'orthogonal',
  'all',
];

export interface CloudUserProfilePayload {
  uid: string;
  playerName: string;
  avatarId: StudentAvatarId;
  wins: number;
  matchesPlayed: number;
  theme: BoardThemeId;
  soundMuted: boolean;
  reducedMotion: boolean;
  highContrast: boolean;
  rulesConfig: RulesConfig;
}

export function sanitizePlayerName(raw: string | null | undefined, fallback = 'YOU'): string {
  const cleaned = (raw ?? '').trim().slice(0, 20);
  if (cleaned.length >= 1) return cleaned;
  return fallback.trim().slice(0, 20) || 'YOU';
}

export function sanitizeRulesConfig(raw: Partial<RulesConfig> | undefined): RulesConfig {
  const base = DEFAULT_RULES_CONFIG;
  const adjacency = raw?.adjacency && VALID_ADJACENCY.includes(raw.adjacency)
    ? raw.adjacency
    : base.adjacency;

  const maxPiecesRaw = typeof raw?.maxPiecesPerPlayer === 'number' && Number.isFinite(raw.maxPiecesPerPlayer)
    ? Math.round(raw.maxPiecesPerPlayer)
    : base.maxPiecesPerPlayer;
  const maxPiecesPerPlayer = Math.max(3, Math.min(5, maxPiecesRaw));

  const maxTurnsRaw = typeof raw?.maxTurns === 'number' && Number.isFinite(raw.maxTurns)
    ? Math.round(raw.maxTurns)
    : base.maxTurns;
  const maxTurns = Math.max(10, Math.min(200, maxTurnsRaw));

  const shiftIntervalRaw = typeof raw?.shiftInterval === 'number' && Number.isFinite(raw.shiftInterval)
    ? Math.round(raw.shiftInterval)
    : base.shiftInterval;
  const shiftInterval = Math.max(1, Math.min(20, shiftIntervalRaw));

  return {
    adjacency,
    maxPiecesPerPlayer,
    maxTurns,
    vanishingMarks: typeof raw?.vanishingMarks === 'boolean' ? raw.vanishingMarks : base.vanishingMarks,
    shiftingBoard: typeof raw?.shiftingBoard === 'boolean' ? raw.shiftingBoard : base.shiftingBoard,
    shiftInterval,
    noWinOnPlacement: typeof raw?.noWinOnPlacement === 'boolean' ? raw.noWinOnPlacement : base.noWinOnPlacement,
  };
}

export function sanitizeProfileForCloud(
  uid: string,
  profile: PlayerProfile,
): CloudUserProfilePayload {
  const wins = Number.isFinite(profile.wins)
    ? Math.max(0, Math.min(100000, Math.floor(profile.wins)))
    : 0;
  const matchesRaw = Number.isFinite(profile.matchesPlayed)
    ? Math.max(0, Math.min(100000, Math.floor(profile.matchesPlayed)))
    : 0;
  const matchesPlayed = Math.max(wins, matchesRaw);

  const avatarId = VALID_AVATAR_IDS.includes(profile.avatarId)
    ? profile.avatarId
    : 'arjun';
  const theme = VALID_THEMES.includes(profile.theme)
    ? profile.theme
    : 'school_desk';

  return {
    uid,
    playerName: sanitizePlayerName(profile.playerName),
    avatarId,
    wins,
    matchesPlayed,
    theme,
    soundMuted: Boolean(profile.soundMuted),
    reducedMotion: Boolean(profile.reducedMotion),
    highContrast: Boolean(profile.highContrast),
    rulesConfig: sanitizeRulesConfig(profile.rulesConfig),
  };
}

export function hydrateProfileFromCloud(
  raw: Record<string, unknown>,
  fallback: PlayerProfile,
): PlayerProfile {
  const avatarCandidate = raw.avatarId as StudentAvatarId | undefined;
  const themeCandidate = raw.theme as BoardThemeId | undefined;
  const wins = typeof raw.wins === 'number' && Number.isFinite(raw.wins)
    ? Math.max(0, Math.min(100000, Math.floor(raw.wins)))
    : fallback.wins;
  const matchesRaw = typeof raw.matchesPlayed === 'number' && Number.isFinite(raw.matchesPlayed)
    ? Math.max(0, Math.min(100000, Math.floor(raw.matchesPlayed)))
    : fallback.matchesPlayed;

  return {
    playerName: sanitizePlayerName(
      typeof raw.playerName === 'string' ? raw.playerName : fallback.playerName,
    ),
    avatarId:
      avatarCandidate && VALID_AVATAR_IDS.includes(avatarCandidate)
        ? avatarCandidate
        : fallback.avatarId,
    wins,
    matchesPlayed: Math.max(wins, matchesRaw),
    theme:
      themeCandidate && VALID_THEMES.includes(themeCandidate)
        ? themeCandidate
        : fallback.theme,
    soundMuted:
      typeof raw.soundMuted === 'boolean' ? raw.soundMuted : fallback.soundMuted,
    reducedMotion:
      typeof raw.reducedMotion === 'boolean'
        ? raw.reducedMotion
        : fallback.reducedMotion,
    highContrast:
      typeof raw.highContrast === 'boolean'
        ? raw.highContrast
        : fallback.highContrast,
    rulesConfig: sanitizeRulesConfig(
      (raw.rulesConfig as Partial<RulesConfig> | undefined) ?? fallback.rulesConfig,
    ),
  };
}

export function mergeGuestWithCloud(
  cloud: PlayerProfile | null,
  guest: PlayerProfile,
  googleDisplayName?: string | null,
): { merged: PlayerProfile; needsCloudWrite: boolean } {
  const fallbackName = sanitizePlayerName(googleDisplayName, 'YOU');

  if (!cloud) {
    const initialName =
      guest.playerName.trim().toUpperCase() === 'YOU' || !guest.playerName.trim()
        ? fallbackName
        : sanitizePlayerName(guest.playerName);
    const wins = Math.max(0, Math.min(100000, Math.floor(guest.wins)));
    const matchesPlayed = Math.max(
      wins,
      Math.min(100000, Math.floor(guest.matchesPlayed)),
    );
    return {
      merged: {
        ...guest,
        playerName: initialName,
        wins,
        matchesPlayed,
        rulesConfig: sanitizeRulesConfig(guest.rulesConfig),
      },
      needsCloudWrite: true,
    };
  }

  const wins = Math.max(cloud.wins, guest.wins);
  const matchesPlayed = Math.max(cloud.matchesPlayed, guest.matchesPlayed, wins);
  const mergedName =
    cloud.playerName.trim().toUpperCase() === 'YOU' && fallbackName !== 'YOU'
      ? fallbackName
      : cloud.playerName;

  const needsCloudWrite =
    wins !== cloud.wins ||
    matchesPlayed !== cloud.matchesPlayed ||
    mergedName !== cloud.playerName;

  return {
    merged: {
      ...cloud,
      playerName: mergedName,
      wins,
      matchesPlayed,
    },
    needsCloudWrite,
  };
}
