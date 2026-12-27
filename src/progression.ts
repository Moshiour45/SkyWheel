import type {
  CheeseSkinId,
  CosmeticItemSpec,
  CosmeticLoadout,
  GameMode,
  GameOverStats,
  GhostFrame,
  GhostRun,
  HatId,
  MissionItem,
  MissionKind,
  MouseRankInfo,
  PlayerProfile,
  ScarfId,
} from './types.ts';

const PROFILE_STORAGE_KEY = 'skywheel_profile_v1';
const LEGACY_BEST_SCORE_KEY = 'skywheel_best_score_v1';
const GHOST_STORAGE_PREFIX = 'skywheel_ghost_v1_';
const MAX_GHOST_FRAMES = 600;
const DAILY_EPOCH_UTC_MS = Date.UTC(2026, 11, 1); // 2026-12-01 UTC
const MS_PER_DAY = 86_400_000;

export const COSMETIC_CATALOG: {
  cheese: readonly CosmeticItemSpec<CheeseSkinId>[];
  hats: readonly CosmeticItemSpec<HatId>[];
  scarves: readonly CosmeticItemSpec<ScarfId>[];
} = {
  cheese: [
    {
      id: 'swiss',
      category: 'cheese',
      name: 'Classic Swiss',
      previewColor: '#facc15',
      accentColor: '#d97706',
      unlockLabel: 'Free',
      unlockRule: { type: 'free', target: 0 },
    },
    {
      id: 'cheddar',
      category: 'cheese',
      name: 'Sharp Cheddar',
      previewColor: '#f97316',
      accentColor: '#c2410c',
      unlockLabel: '5 Wedges',
      unlockRule: { type: 'totalWedges', target: 5 },
    },
    {
      id: 'blue',
      category: 'cheese',
      name: 'Sky Bleu',
      previewColor: '#e2e8f0',
      accentColor: '#2563eb',
      unlockLabel: '150m Best',
      unlockRule: { type: 'bestDistance', target: 150 },
    },
    {
      id: 'gouda',
      category: 'cheese',
      name: 'Crimson Gouda',
      previewColor: '#dc2626',
      accentColor: '#facc15',
      unlockLabel: '1,500 Score',
      unlockRule: { type: 'bestScore', target: 1500 },
    },
    {
      id: 'birthday',
      category: 'cheese',
      name: 'Birthday Wheel',
      previewColor: '#f472b6',
      accentColor: '#38bdf8',
      unlockLabel: '30 Wedges',
      unlockRule: { type: 'totalWedges', target: 30 },
    },
  ],
  hats: [
    {
      id: 'none',
      category: 'hat',
      name: 'Bare Ears',
      previewColor: '#64748b',
      accentColor: '#cbd5e1',
      unlockLabel: 'Free',
      unlockRule: { type: 'free', target: 0 },
    },
    {
      id: 'goggles',
      category: 'hat',
      name: 'Sky Goggles',
      previewColor: '#38bdf8',
      accentColor: '#b45309',
      unlockLabel: '100m Best',
      unlockRule: { type: 'bestDistance', target: 100 },
    },
    {
      id: 'chef',
      category: 'hat',
      name: 'Chef Toque',
      previewColor: '#f8fafc',
      accentColor: '#cbd5e1',
      unlockLabel: '1 Strike',
      unlockRule: { type: 'totalStrikes', target: 1 },
    },
    {
      id: 'crown',
      category: 'hat',
      name: 'Cheese Crown',
      previewColor: '#facc15',
      accentColor: '#ef4444',
      unlockLabel: '5,000 Score',
      unlockRule: { type: 'bestScore', target: 5000 },
    },
  ],
  scarves: [
    {
      id: 'classicRed',
      category: 'scarf',
      name: 'Classic Red',
      previewColor: '#ef4444',
      accentColor: '#fca5a5',
      unlockLabel: 'Free',
      unlockRule: { type: 'free', target: 0 },
    },
    {
      id: 'royalBlue',
      category: 'scarf',
      name: 'Royal Blue',
      previewColor: '#2563eb',
      accentColor: '#93c5fd',
      unlockLabel: '8 Wedges',
      unlockRule: { type: 'totalWedges', target: 8 },
    },
    {
      id: 'emeraldGold',
      category: 'scarf',
      name: 'Emerald Gold',
      previewColor: '#10b981',
      accentColor: '#facc15',
      unlockLabel: '300m Best',
      unlockRule: { type: 'bestDistance', target: 300 },
    },
    {
      id: 'sunsetStripe',
      category: 'scarf',
      name: 'Sunset Stripe',
      previewColor: '#f97316',
      accentColor: '#ec4899',
      unlockLabel: '2,500 Score',
      unlockRule: { type: 'bestScore', target: 2500 },
    },
    {
      id: 'aurora',
      category: 'scarf',
      name: 'Aurora Glow',
      previewColor: '#2dd4bf',
      accentColor: '#a855f7',
      unlockLabel: '600m Best',
      unlockRule: { type: 'bestDistance', target: 600 },
    },
  ],
} as const;

const VALID_CHEESE_IDS = new Set<string>(COSMETIC_CATALOG.cheese.map((c) => c.id));
const VALID_HAT_IDS = new Set<string>(COSMETIC_CATALOG.hats.map((h) => h.id));
const VALID_SCARF_IDS = new Set<string>(COSMETIC_CATALOG.scarves.map((s) => s.id));

export interface MouseRankSpec {
  rank: number;
  title: string;
  minXp: number;
  scoreBonusPct: number;
}

export const MOUSE_RANKS: readonly MouseRankSpec[] = [
  { rank: 1, title: 'Apprentice Nibbler', minXp: 0, scoreBonusPct: 0 },
  { rank: 2, title: 'Crumb Scout', minXp: 100, scoreBonusPct: 5 },
  { rank: 3, title: 'Rim Runner', minXp: 250, scoreBonusPct: 10 },
  { rank: 4, title: 'Cheddar Carve', minXp: 450, scoreBonusPct: 15 },
  { rank: 5, title: 'Sky Hopper', minXp: 700, scoreBonusPct: 20 },
  { rank: 6, title: 'Gouda Glider', minXp: 1000, scoreBonusPct: 25 },
  { rank: 7, title: 'Cloud Acrobat', minXp: 1400, scoreBonusPct: 30 },
  { rank: 8, title: 'Nimbus Legend', minXp: 1900, scoreBonusPct: 35 },
  { rank: 9, title: 'Royal Brie', minXp: 2500, scoreBonusPct: 40 },
  { rank: 10, title: 'Grand Fromage', minXp: 3200, scoreBonusPct: 45 },
] as const;

interface MissionTemplate {
  id: string;
  kind: MissionKind;
  label: string;
  target: number;
  xpReward: number;
}

const MISSION_POOL: readonly MissionTemplate[] = [
  { id: 'm_wedges_8', kind: 'wedges', label: 'Collect 8 Cheese Wedges', target: 8, xpReward: 50 },
  { id: 'm_bounce_3', kind: 'bouncePads', label: 'Hit 3 Cracker Bounce Pads', target: 3, xpReward: 55 },
  { id: 'm_tricks_3', kind: 'tricks', label: 'Land 3 Mid-Air Tricks', target: 3, xpReward: 65 },
  { id: 'm_dist_250', kind: 'distance', label: 'Roll 250m in a Run', target: 250, xpReward: 60 },
  { id: 'm_powerups_2', kind: 'powerUps', label: 'Grab 2 Sky Power-Ups', target: 2, xpReward: 55 },
  { id: 'm_close_3', kind: 'closeCalls', label: 'Survive 3 Close Calls', target: 3, xpReward: 65 },
  { id: 'm_banked_1', kind: 'bankedTrack', label: 'Carve a Banked Curve', target: 1, xpReward: 50 },
  { id: 'm_strike_1', kind: 'strike', label: 'Bowl a Pin Strike', target: 1, xpReward: 70 },
  { id: 'm_tricks_6', kind: 'tricks', label: 'Land 6 Mid-Air Tricks', target: 6, xpReward: 95 },
  { id: 'm_wedges_18', kind: 'wedges', label: 'Collect 18 Cheese Wedges', target: 18, xpReward: 85 },
  { id: 'm_dist_550', kind: 'distance', label: 'Reach 550m Altitude', target: 550, xpReward: 110 },
  { id: 'm_powerups_4', kind: 'powerUps', label: 'Collect 4 Sky Power-Ups', target: 4, xpReward: 90 },
] as const;

const VALID_MISSION_KINDS = new Set<string>([
  'bouncePads',
  'tricks',
  'closeCalls',
  'wedges',
  'strike',
  'distance',
  'bankedTrack',
  'powerUps',
]);

const MAX_ACTIVE_MISSIONS = 3;

export function getMouseRankInfo(rankXp: number): MouseRankInfo {
  const safeXp = Number.isFinite(rankXp) && rankXp > 0 ? Math.floor(rankXp) : 0;
  let idx = 0;
  for (let i = MOUSE_RANKS.length - 1; i >= 0; i--) {
    if (safeXp >= MOUSE_RANKS[i].minXp) {
      idx = i;
      break;
    }
  }
  const current = MOUSE_RANKS[idx];
  const next = MOUSE_RANKS[Math.min(idx + 1, MOUSE_RANKS.length - 1)];
  return {
    rank: current.rank,
    title: current.title,
    scoreBonusPct: current.scoreBonusPct,
    currentXp: safeXp,
    nextRankXp: next.minXp,
  };
}

function createMissionFromTemplate(tpl: MissionTemplate): MissionItem {
  return {
    id: tpl.id,
    kind: tpl.kind,
    label: tpl.label,
    target: tpl.target,
    progress: 0,
    completed: false,
    xpReward: tpl.xpReward,
  };
}

function pickNextMissionTemplate(
  activeIds: Set<string>,
  activeKinds: Set<MissionKind>,
  completedIds: Set<string>,
): MissionTemplate | null {
  const uncompletedPool = MISSION_POOL.filter(
    (tpl) => !activeIds.has(tpl.id) && !completedIds.has(tpl.id),
  );
  if (uncompletedPool.length > 0) {
    const distinctKind = uncompletedPool.find((tpl) => !activeKinds.has(tpl.kind));
    return distinctKind ?? uncompletedPool[0];
  }

  // Fallback when all 12 pool missions have been completed: cycle cleanly
  const fallbackPool = MISSION_POOL.filter((tpl) => !activeIds.has(tpl.id));
  if (fallbackPool.length === 0) return null;
  const distinctKind = fallbackPool.find((tpl) => !activeKinds.has(tpl.kind));
  return distinctKind ?? fallbackPool[0];
}

export function ensureActiveMissions(profile: PlayerProfile): MissionItem[] {
  if (!Array.isArray(profile.activeMissions)) {
    profile.activeMissions = [];
  }
  if (!Array.isArray(profile.completedMissionIds)) {
    profile.completedMissionIds = [];
  }

  // Deduplicate and cap at MAX_ACTIVE_MISSIONS
  const seenIds = new Set<string>();
  const cleaned: MissionItem[] = [];
  for (const item of profile.activeMissions) {
    if (
      item &&
      typeof item.id === 'string' &&
      !seenIds.has(item.id) &&
      VALID_MISSION_KINDS.has(item.kind) &&
      typeof item.target === 'number' &&
      item.target > 0
    ) {
      seenIds.add(item.id);
      cleaned.push(item);
      if (cleaned.length >= MAX_ACTIVE_MISSIONS) break;
    }
  }
  profile.activeMissions = cleaned;

  const activeKinds = new Set<MissionKind>(profile.activeMissions.map((m) => m.kind));
  const completedSet = new Set<string>(profile.completedMissionIds);

  while (profile.activeMissions.length < MAX_ACTIVE_MISSIONS) {
    let nextTpl = pickNextMissionTemplate(seenIds, activeKinds, completedSet);
    if (!nextTpl) break;

    // If we had to wrap around because every non-active mission was completed, reset cycle history
    if (completedSet.has(nextTpl.id)) {
      profile.completedMissionIds = [];
      completedSet.clear();
      nextTpl = pickNextMissionTemplate(seenIds, activeKinds, completedSet) ?? nextTpl;
    }

    const mission = createMissionFromTemplate(nextTpl);
    profile.activeMissions.push(mission);
    seenIds.add(mission.id);
    activeKinds.add(mission.kind);
  }

  return profile.activeMissions;
}

export function applyMissionProgress(
  profile: PlayerProfile,
  counters: Partial<Record<MissionKind, number>>,
): {
  newlyCompleted: MissionItem[];
  xpGained: number;
  rankedUp: boolean;
  rankInfo: MouseRankInfo;
} {
  ensureActiveMissions(profile);

  const prevRank = getMouseRankInfo(profile.rankXp).rank;
  const newlyCompleted: MissionItem[] = [];
  let xpGained = 0;

  for (const mission of profile.activeMissions) {
    if (mission.completed) continue;
    const rawVal = counters[mission.kind];
    if (typeof rawVal !== 'number' || !Number.isFinite(rawVal) || rawVal <= 0) {
      continue;
    }

    const nextProgress = Math.min(mission.target, Math.max(mission.progress, Math.floor(rawVal)));
    mission.progress = nextProgress;

    if (mission.progress >= mission.target) {
      mission.completed = true;
      mission.progress = mission.target;
      newlyCompleted.push(mission);
      xpGained += mission.xpReward;
      profile.rankXp = Math.max(0, Math.floor(profile.rankXp)) + mission.xpReward;
      if (!profile.completedMissionIds.includes(mission.id)) {
        profile.completedMissionIds.push(mission.id);
      }
    }
  }

  const rankInfo = getMouseRankInfo(profile.rankXp);
  const rankedUp = rankInfo.rank > prevRank;

  return {
    newlyCompleted,
    xpGained,
    rankedUp,
    rankInfo,
  };
}

export function refreshCompletedMissions(profile: PlayerProfile): void {
  ensureActiveMissions(profile);
  const remaining = profile.activeMissions.filter((m) => !m.completed);
  if (remaining.length === profile.activeMissions.length) {
    return;
  }
  profile.activeMissions = remaining;
  ensureActiveMissions(profile);
}

function fnv1a32(str: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) || 1;
}

export function sanitizeNickname(raw: string): string {
  const cleaned = raw
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 8);
  return cleaned.length > 0 ? cleaned : 'MOU';
}

export function getDailySeedInfo(date: Date = new Date()): {
  dateKey: string;
  dayNumber: number;
  seed: number;
  label: string;
} {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth() + 1;
  const d = date.getUTCDate();
  const dateKey = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const utcDayMs = Date.UTC(y, m - 1, d);
  const diffDays = Math.floor((utcDayMs - DAILY_EPOCH_UTC_MS) / MS_PER_DAY);
  const dayNumber = Math.max(1, diffDays + 1);
  const seed = fnv1a32(`skywheel-daily-${dateKey}`);
  return {
    dateKey,
    dayNumber,
    seed,
    label: `Daily #${dayNumber}`,
  };
}

function createDefaultProfile(): PlayerProfile {
  return {
    totalWedges: 0,
    bestScore: 0,
    bestDistance: 0,
    dailyBestScore: 0,
    dailyBestDate: '',
    totalStrikes: 0,
    totalRuns: 0,
    unlockedCheese: ['swiss'],
    unlockedHats: ['none'],
    unlockedScarves: ['classicRed'],
    loadout: {
      cheese: 'swiss',
      hat: 'none',
      scarf: 'classicRed',
    },
    nickname: 'MOU',
    musicEnabled: true,
    rankXp: 0,
    activeMissions: [],
    completedMissionIds: [],
    totalTricks: 0,
    totalPowerUps: 0,
  };
}

function readLegacyBestScore(): number {
  try {
    const raw = window.localStorage.getItem(LEGACY_BEST_SCORE_KEY);
    if (!raw) return 0;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0;
  } catch {
    return 0;
  }
}

export function isCosmeticUnlocked(
  p: PlayerProfile,
  item: CosmeticItemSpec,
): boolean {
  if (item.category === 'cheese' && p.unlockedCheese.includes(item.id as CheeseSkinId)) {
    return true;
  }
  if (item.category === 'hat' && p.unlockedHats.includes(item.id as HatId)) {
    return true;
  }
  if (item.category === 'scarf' && p.unlockedScarves.includes(item.id as ScarfId)) {
    return true;
  }

  switch (item.unlockRule.type) {
    case 'free':
      return true;
    case 'totalWedges':
      return p.totalWedges >= item.unlockRule.target;
    case 'bestDistance':
      return p.bestDistance >= item.unlockRule.target;
    case 'bestScore':
      return p.bestScore >= item.unlockRule.target;
    case 'totalStrikes':
      return p.totalStrikes >= item.unlockRule.target;
    default:
      return false;
  }
}

export function getCosmeticProgressLabel(
  p: PlayerProfile,
  item: CosmeticItemSpec,
): string {
  const { type, target } = item.unlockRule;
  switch (type) {
    case 'free':
      return 'Free';
    case 'totalWedges':
      return `${Math.min(p.totalWedges, target)}/${target} Wedges`;
    case 'bestDistance':
      return `${Math.min(Math.floor(p.bestDistance), target)}/${target}m`;
    case 'bestScore':
      return `${Math.min(Math.round(p.bestScore), target).toLocaleString('en-US')}/${target.toLocaleString('en-US')} pts`;
    case 'totalStrikes':
      return `${Math.min(p.totalStrikes, target)}/${target} Strike${target === 1 ? '' : 's'}`;
  }
}

function normalizeProfile(raw: Partial<PlayerProfile> | null): PlayerProfile {
  const base = createDefaultProfile();
  if (!raw || typeof raw !== 'object') {
    base.bestScore = readLegacyBestScore();
    return syncUnlocksInPlace(base);
  }

  const safeNum = (v: unknown, fallback = 0): number =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fallback;

  const profile: PlayerProfile = {
    totalWedges: Math.floor(safeNum(raw.totalWedges, 0)),
    bestScore: Math.max(Math.round(safeNum(raw.bestScore, 0)), readLegacyBestScore()),
    bestDistance: Math.floor(safeNum(raw.bestDistance, 0)),
    dailyBestScore: Math.round(safeNum(raw.dailyBestScore, 0)),
    dailyBestDate: typeof raw.dailyBestDate === 'string' ? raw.dailyBestDate : '',
    totalStrikes: Math.floor(safeNum(raw.totalStrikes, 0)),
    totalRuns: Math.floor(safeNum(raw.totalRuns, 0)),
    unlockedCheese: Array.isArray(raw.unlockedCheese)
      ? raw.unlockedCheese.filter((id): id is CheeseSkinId => VALID_CHEESE_IDS.has(String(id)))
      : ['swiss'],
    unlockedHats: Array.isArray(raw.unlockedHats)
      ? raw.unlockedHats.filter((id): id is HatId => VALID_HAT_IDS.has(String(id)))
      : ['none'],
    unlockedScarves: Array.isArray(raw.unlockedScarves)
      ? raw.unlockedScarves.filter((id): id is ScarfId => VALID_SCARF_IDS.has(String(id)))
      : ['classicRed'],
    loadout: {
      cheese:
        raw.loadout && VALID_CHEESE_IDS.has(String(raw.loadout.cheese))
          ? (raw.loadout.cheese as CheeseSkinId)
          : 'swiss',
      hat:
        raw.loadout && VALID_HAT_IDS.has(String(raw.loadout.hat))
          ? (raw.loadout.hat as HatId)
          : 'none',
      scarf:
        raw.loadout && VALID_SCARF_IDS.has(String(raw.loadout.scarf))
          ? (raw.loadout.scarf as ScarfId)
          : 'classicRed',
    },
    nickname: typeof raw.nickname === 'string' ? sanitizeNickname(raw.nickname) : 'MOU',
    musicEnabled: typeof raw.musicEnabled === 'boolean' ? raw.musicEnabled : true,
    rankXp: Math.floor(safeNum(raw.rankXp, 0)),
    activeMissions: Array.isArray(raw.activeMissions)
      ? raw.activeMissions
          .filter(
            (m): m is MissionItem =>
              Boolean(m) &&
              typeof m === 'object' &&
              typeof m.id === 'string' &&
              VALID_MISSION_KINDS.has(String(m.kind)) &&
              typeof m.label === 'string' &&
              typeof m.target === 'number' &&
              Number.isFinite(m.target) &&
              m.target > 0,
          )
          .slice(0, MAX_ACTIVE_MISSIONS)
          .map((m) => ({
            id: m.id,
            kind: m.kind,
            label: m.label,
            target: Math.max(1, Math.floor(m.target)),
            progress: Math.min(
              Math.max(1, Math.floor(m.target)),
              Math.floor(safeNum(m.progress, 0)),
            ),
            completed: Boolean(m.completed),
            xpReward: Math.max(10, Math.floor(safeNum(m.xpReward, 50))),
          }))
      : [],
    completedMissionIds: Array.isArray(raw.completedMissionIds)
      ? raw.completedMissionIds.filter((id): id is string => typeof id === 'string')
      : [],
    totalTricks: Math.floor(safeNum(raw.totalTricks, 0)),
    totalPowerUps: Math.floor(safeNum(raw.totalPowerUps, 0)),
  };

  syncUnlocksInPlace(profile);

  // Ensure active loadout only selects unlocked items
  const safeLoadout: CosmeticLoadout = {
    cheese: profile.unlockedCheese.includes(profile.loadout.cheese)
      ? profile.loadout.cheese
      : 'swiss',
    hat: profile.unlockedHats.includes(profile.loadout.hat) ? profile.loadout.hat : 'none',
    scarf: profile.unlockedScarves.includes(profile.loadout.scarf)
      ? profile.loadout.scarf
      : 'classicRed',
  };
  profile.loadout = safeLoadout;

  return profile;
}

function syncUnlocksInPlace(profile: PlayerProfile): PlayerProfile {
  for (const item of COSMETIC_CATALOG.cheese) {
    if (isCosmeticUnlocked(profile, item) && !profile.unlockedCheese.includes(item.id)) {
      profile.unlockedCheese.push(item.id);
    }
  }
  for (const item of COSMETIC_CATALOG.hats) {
    if (isCosmeticUnlocked(profile, item) && !profile.unlockedHats.includes(item.id)) {
      profile.unlockedHats.push(item.id);
    }
  }
  for (const item of COSMETIC_CATALOG.scarves) {
    if (isCosmeticUnlocked(profile, item) && !profile.unlockedScarves.includes(item.id)) {
      profile.unlockedScarves.push(item.id);
    }
  }
  return profile;
}

export function loadProfile(): PlayerProfile {
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) {
      return normalizeProfile(null);
    }
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    return normalizeProfile(parsed);
  } catch {
    return normalizeProfile(null);
  }
}

export function saveProfile(p: PlayerProfile): void {
  try {
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(p));
    window.localStorage.setItem(LEGACY_BEST_SCORE_KEY, String(Math.round(p.bestScore)));
  } catch {
    // Ignore storage quota or private-mode errors gracefully
  }
}

export function recordRunProgress(
  p: PlayerProfile,
  run: {
    score: number;
    distanceMeters: number;
    wedges: number;
    strikes: number;
    mode: GameMode;
    dateKey: string;
    tricks?: number;
    powerUps?: number;
  },
): { profile: PlayerProfile; newlyUnlocked: string[]; isNewBest: boolean } {
  const score = Math.max(0, Math.round(run.score));
  const dist = Math.max(0, Math.floor(run.distanceMeters));
  const wedges = Math.max(0, Math.floor(run.wedges));
  const strikes = Math.max(0, Math.floor(run.strikes));
  const tricks = Math.max(0, Math.floor(run.tricks ?? 0));
  const powerUps = Math.max(0, Math.floor(run.powerUps ?? 0));

  const prevCheese = new Set<CheeseSkinId>(p.unlockedCheese);
  const prevHats = new Set<HatId>(p.unlockedHats);
  const prevScarves = new Set<ScarfId>(p.unlockedScarves);

  const prevDailyBest = p.dailyBestDate === run.dateKey ? p.dailyBestScore : 0;
  const isNewDailyBest = run.mode === 'daily' && score > prevDailyBest && score > 0;
  const isNewAllTimeBest = score > p.bestScore && score > 0;
  const isNewBest = run.mode === 'daily' ? isNewDailyBest || isNewAllTimeBest : isNewAllTimeBest;

  const next: PlayerProfile = {
    ...p,
    totalRuns: p.totalRuns + 1,
    totalWedges: p.totalWedges + wedges,
    totalStrikes: p.totalStrikes + strikes,
    totalTricks: (p.totalTricks ?? 0) + tricks,
    totalPowerUps: (p.totalPowerUps ?? 0) + powerUps,
    bestScore: Math.max(p.bestScore, score),
    bestDistance: Math.max(p.bestDistance, dist),
    dailyBestScore:
      run.mode === 'daily' ? Math.max(prevDailyBest, score) : p.dailyBestScore,
    dailyBestDate: run.mode === 'daily' ? run.dateKey : p.dailyBestDate,
    unlockedCheese: [...p.unlockedCheese],
    unlockedHats: [...p.unlockedHats],
    unlockedScarves: [...p.unlockedScarves],
    loadout: { ...p.loadout },
    activeMissions: p.activeMissions ? p.activeMissions.map((m) => ({ ...m })) : [],
    completedMissionIds: p.completedMissionIds ? [...p.completedMissionIds] : [],
  };

  const newlyUnlocked: string[] = [];

  for (const item of COSMETIC_CATALOG.cheese) {
    if (!prevCheese.has(item.id) && isCosmeticUnlocked(next, item)) {
      next.unlockedCheese.push(item.id);
      newlyUnlocked.push(`🧀 ${item.name}`);
    }
  }
  for (const item of COSMETIC_CATALOG.hats) {
    if (!prevHats.has(item.id) && isCosmeticUnlocked(next, item)) {
      next.unlockedHats.push(item.id);
      newlyUnlocked.push(`🎩 ${item.name}`);
    }
  }
  for (const item of COSMETIC_CATALOG.scarves) {
    if (!prevScarves.has(item.id) && isCosmeticUnlocked(next, item)) {
      next.unlockedScarves.push(item.id);
      newlyUnlocked.push(`🧣 ${item.name}`);
    }
  }

  saveProfile(next);

  return {
    profile: next,
    newlyUnlocked,
    isNewBest,
  };
}

export function formatShareText(stats: GameOverStats): string {
  const modeHeader =
    stats.mode === 'daily'
      ? `SkyWheel ${stats.dailyLabel || 'Daily Skyway'}`
      : 'SkyWheel Classic Skyway';

  const scoreStr = Math.max(0, Math.round(stats.score)).toLocaleString('en-US');
  const distStr = `${Math.max(0, Math.floor(stats.distanceMeters)).toLocaleString('en-US')}m`;
  const peakMult = `${Math.max(1, stats.peakMultiplier).toFixed(1)}x`;

  // Crisp 5-block Wordle-style altitude/progression bar
  const filledBlocks = Math.min(5, Math.max(1, Math.ceil(stats.distanceMeters / 120)));
  const blocks: string[] = [];
  for (let i = 0; i < 5; i++) {
    if (i < filledBlocks) {
      blocks.push(i >= 4 ? '🟪' : i >= 2 ? '🟨' : '🟩');
    } else {
      blocks.push('⬜');
    }
  }
  const bar = blocks.join('');

  const lines = [
    `🧀 ${modeHeader}${stats.isNewBest ? ' 🏆 NEW BEST!' : ''}`,
    `${bar} ${distStr} • ${stats.biomeName}`,
    `⭐ ${scoreStr} pts | 🔥 ${peakMult} | 🧀 ${stats.wedgesCollected}`,
  ];

  const highlightParts: string[] = [];
  if (stats.tricksLanded > 0) highlightParts.push(`🤸 ${stats.tricksLanded} Trick${stats.tricksLanded === 1 ? '' : 's'}`);
  if (stats.strikes > 0) highlightParts.push(`🎳 ${stats.strikes} Strike${stats.strikes === 1 ? '' : 's'}`);
  if (stats.closeCalls > 0) highlightParts.push(`⚡ ${stats.closeCalls} Close Call${stats.closeCalls === 1 ? '' : 's'}`);
  highlightParts.push(`🪜 ${stats.stepsCleared} Steps`);
  lines.push(highlightParts.join(' • '));

  return lines.join('\n');
}

export async function copyShareText(stats: GameOverStats): Promise<boolean> {
  const text = formatShareText(stats);

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to textarea copy fallback
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}

function getGhostStorageKey(mode: GameMode, seedKey: string): string {
  return `${GHOST_STORAGE_PREFIX}${mode}_${seedKey}`;
}

function roundNum(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

export function loadGhostRun(mode: GameMode, seedKey: string): GhostRun | null {
  try {
    const raw = window.localStorage.getItem(getGhostStorageKey(mode, seedKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GhostRun>;
    if (!parsed || !Array.isArray(parsed.frames) || parsed.frames.length < 2) {
      return null;
    }

    const frames: GhostFrame[] = [];
    for (const f of parsed.frames.slice(0, MAX_GHOST_FRAMES)) {
      if (
        f &&
        typeof f.t === 'number' &&
        typeof f.x === 'number' &&
        typeof f.y === 'number' &&
        typeof f.z === 'number'
      ) {
        frames.push({
          t: f.t,
          x: f.x,
          y: f.y,
          z: f.z,
          yaw: typeof f.yaw === 'number' ? f.yaw : 0,
          spin: typeof f.spin === 'number' ? f.spin : 0,
          tilt: typeof f.tilt === 'number' ? f.tilt : 0,
        });
      }
    }

    if (frames.length < 2) return null;

    return {
      mode,
      seedKey,
      score: typeof parsed.score === 'number' ? parsed.score : 0,
      distanceMeters: typeof parsed.distanceMeters === 'number' ? parsed.distanceMeters : 0,
      frames,
    };
  } catch {
    return null;
  }
}

export function saveGhostRun(run: GhostRun): void {
  if (!run.frames || run.frames.length === 0) return;

  const compactFrames = run.frames.slice(0, MAX_GHOST_FRAMES).map((f) => ({
    t: roundNum(f.t, 2),
    x: roundNum(f.x, 3),
    y: roundNum(f.y, 3),
    z: roundNum(f.z, 3),
    yaw: roundNum(f.yaw, 3),
    spin: roundNum(f.spin, 3),
    tilt: roundNum(f.tilt, 3),
  }));

  const payload: GhostRun = {
    mode: run.mode,
    seedKey: run.seedKey,
    score: Math.round(run.score),
    distanceMeters: Math.floor(run.distanceMeters),
    frames: compactFrames,
  };

  try {
    window.localStorage.setItem(
      getGhostStorageKey(run.mode, run.seedKey),
      JSON.stringify(payload),
    );
  } catch {
    // Prune older daily ghosts on quota pressure and retry once
    try {
      const targetKey = getGhostStorageKey(run.mode, run.seedKey);
      const keysToDelete: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith(`${GHOST_STORAGE_PREFIX}daily_`) && k !== targetKey) {
          keysToDelete.push(k);
        }
      }
      for (const k of keysToDelete) {
        window.localStorage.removeItem(k);
      }
      window.localStorage.setItem(targetKey, JSON.stringify(payload));
    } catch {
      // Ignore if storage remains unavailable
    }
  }
}

function lerpAngleShortest(a: number, b: number, alpha: number): number {
  const twoPi = Math.PI * 2;
  let delta = ((b - a + Math.PI) % twoPi + twoPi) % twoPi - Math.PI;
  if (delta < -Math.PI) delta += twoPi;
  return a + delta * alpha;
}

export function sampleGhostFrame(
  run: GhostRun | null,
  elapsedSec: number,
): GhostFrame | null {
  if (!run || !run.frames || run.frames.length === 0 || !Number.isFinite(elapsedSec)) {
    return null;
  }

  const frames = run.frames;
  if (elapsedSec < 0) return null;

  const first = frames[0];
  const last = frames[frames.length - 1];

  if (elapsedSec <= first.t) {
    return { ...first };
  }
  if (elapsedSec > last.t + 0.25) {
    return null;
  }
  if (elapsedSec >= last.t) {
    return { ...last };
  }

  // Binary search for index where frames[lo].t <= elapsedSec <= frames[lo + 1].t
  let lo = 0;
  let hi = frames.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >>> 1;
    if (frames[mid].t <= elapsedSec) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  const a = frames[lo];
  const b = frames[hi];
  const span = b.t - a.t;
  const alpha = span > 1e-5 ? Math.max(0, Math.min(1, (elapsedSec - a.t) / span)) : 0;

  return {
    t: elapsedSec,
    x: a.x + (b.x - a.x) * alpha,
    y: a.y + (b.y - a.y) * alpha,
    z: a.z + (b.z - a.z) * alpha,
    yaw: lerpAngleShortest(a.yaw, b.yaw, alpha),
    spin: a.spin + (b.spin - a.spin) * alpha,
    tilt: a.tilt + (b.tilt - a.tilt) * alpha,
  };
}
