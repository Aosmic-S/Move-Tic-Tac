import {
  DEFAULT_RULES_CONFIG,
  DESK_OBJECTS,
} from '../../shared';
import type {
  BoardThemeId,
  DeskObjectId,
  RulesConfig,
} from '../../shared';

const LEGACY_STORAGE_KEY = 'move_tic_tac_profile_v1';
const STORAGE_KEY = 'move_tic_tac_profile_v2';

export type StudentAvatarId = 'arjun' | 'pinky' | 'kabir' | 'tanya' | 'raju' | 'vikram';

export interface BenchRankInfo {
  id: 'new_admission' | 'middle_bench' | 'last_bench' | 'legend';
  label: string;
  minWins: number;
  nextLabel: string | null;
  nextWins: number | null;
}

export const BENCH_RANKS: readonly {
  id: BenchRankInfo['id'];
  label: string;
  minWins: number;
}[] = [
  { id: 'new_admission', label: 'New Admission', minWins: 0 },
  { id: 'middle_bench', label: 'Middle Bench', minWins: 3 },
  { id: 'last_bench', label: 'Last Bench', minWins: 8 },
  { id: 'legend', label: 'Legend', minWins: 15 },
];

export function getBenchRank(wins: number): BenchRankInfo {
  let idx = 0;
  for (let i = BENCH_RANKS.length - 1; i >= 0; i--) {
    if (wins >= BENCH_RANKS[i].minWins) {
      idx = i;
      break;
    }
  }
  const current = BENCH_RANKS[idx];
  const next = BENCH_RANKS[idx + 1] ?? null;
  return {
    id: current.id,
    label: current.label,
    minWins: current.minWins,
    nextLabel: next ? next.label : null,
    nextWins: next ? next.minWins : null,
  };
}

export interface PlayerProfile {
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

const DEFAULT_PROFILE: PlayerProfile = {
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

export function loadProfile(): PlayerProfile {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
      return {
        ...DEFAULT_PROFILE,
        ...parsed,
        avatarId: parsed.avatarId ?? DEFAULT_PROFILE.avatarId,
        rulesConfig: {
          ...DEFAULT_RULES_CONFIG,
          adjacency: 'lines',
          vanishingMarks: false,
          shiftingBoard: false,
          noWinOnPlacement: true,
        },
      };
    }

    const legacyRaw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as Partial<PlayerProfile>;
      return {
        ...DEFAULT_PROFILE,
        ...legacy,
        rulesConfig: {
          ...DEFAULT_RULES_CONFIG,
          adjacency: 'lines',
          vanishingMarks: false,
          shiftingBoard: false,
          noWinOnPlacement: true,
        },
      };
    }

    return { ...DEFAULT_PROFILE, rulesConfig: { ...DEFAULT_RULES_CONFIG } };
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
