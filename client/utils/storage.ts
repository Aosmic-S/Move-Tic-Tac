import {
  DEFAULT_RULES_CONFIG,
  DESK_OBJECTS,
} from '../../shared';
import type {
  BoardThemeId,
  DeskObjectId,
  RulesConfig,
} from '../../shared';

const STORAGE_KEY = 'move_tic_tac_profile_v1';

export interface PlayerProfile {
  playerName: string;
  wins: number;
  matchesPlayed: number;
  theme: BoardThemeId;
  soundMuted: boolean;
  reducedMotion: boolean;
  highContrast: boolean;
  rulesConfig: RulesConfig;
}

const DEFAULT_PROFILE: PlayerProfile = {
  playerName: 'Bench Ace',
  wins: 0,
  matchesPlayed: 0,
  theme: 'school_desk',
  soundMuted: false,
  reducedMotion: false,
  highContrast: false,
  rulesConfig: { ...DEFAULT_RULES_CONFIG },
};

export function loadProfile(): PlayerProfile {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROFILE, rulesConfig: { ...DEFAULT_RULES_CONFIG } };
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    return {
      ...DEFAULT_PROFILE,
      ...parsed,
      rulesConfig: {
        ...DEFAULT_RULES_CONFIG,
        ...(parsed.rulesConfig ?? {}),
      },
    };
  } catch {
    return { ...DEFAULT_PROFILE, rulesConfig: { ...DEFAULT_RULES_CONFIG } };
  }
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function isObjectUnlocked(objectId: DeskObjectId, wins: number): boolean {
  const meta = DESK_OBJECTS.find((o) => o.id === objectId);
  if (!meta) return false;
  return wins >= meta.unlockWinsRequired;
}

export function getUnlockedObjectIds(wins: number): DeskObjectId[] {
  return DESK_OBJECTS.filter((o) => wins >= o.unlockWinsRequired).map(
    (o) => o.id,
  );
}

export function getNewlyUnlockedObjects(
  prevWins: number,
  nextWins: number,
): DeskObjectId[] {
  return DESK_OBJECTS.filter(
    (o) => prevWins < o.unlockWinsRequired && nextWins >= o.unlockWinsRequired,
  ).map((o) => o.id);
}
