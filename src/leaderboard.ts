import { sanitizeNickname } from './progression.ts';
import type { GameMode, LeaderboardEntry, LeaderboardScope } from './types.ts';

const LOCAL_LB_STORAGE_KEY = 'skywheel_leaderboard_runs_v1';
const MAX_LOCAL_RUNS = 80;
const TOP_LIMIT = 20;
const REMOTE_TIMEOUT_MS = 2500;

interface RivalTemplate {
  tag: string;
  baseScore: number;
  baseDistance: number;
}

const RIVAL_MICE: readonly RivalTemplate[] = [
  { tag: 'CHZ', baseScore: 9400, baseDistance: 640 },
  { tag: 'GOU', baseScore: 7850, baseDistance: 545 },
  { tag: 'SKY', baseScore: 6520, baseDistance: 465 },
  { tag: 'BRIE', baseScore: 5480, baseDistance: 398 },
  { tag: 'WHL', baseScore: 4620, baseDistance: 342 },
  { tag: 'PIP', baseScore: 3890, baseDistance: 294 },
  { tag: 'SWI', baseScore: 3180, baseDistance: 248 },
  { tag: 'NIB', baseScore: 2540, baseDistance: 202 },
  { tag: 'CHED', baseScore: 1960, baseDistance: 162 },
  { tag: 'MOZ', baseScore: 1480, baseDistance: 126 },
  { tag: 'FETA', baseScore: 1050, baseDistance: 92 },
  { tag: 'ROQ', baseScore: 720, baseDistance: 64 },
];

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) || 1;
}

function getRemoteEndpoint(): string | null {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    const url = env?.VITE_LEADERBOARD_URL?.trim();
    return url && url.length > 0 ? url : null;
  } catch {
    return null;
  }
}

function buildRivalEntries(scope: LeaderboardScope, dateKey: string): LeaderboardEntry[] {
  if (scope === 'allTime') {
    return RIVAL_MICE.map((rival, idx) => ({
      id: `rival-all-${idx}-${rival.tag}`,
      tag: rival.tag,
      score: rival.baseScore,
      distanceMeters: rival.baseDistance,
      mode: 'classic',
      isPlayer: false,
    }));
  }

  const rng = mulberry32(hashSeed(`skywheel-rivals-daily-${dateKey}`));
  return RIVAL_MICE.map((rival, idx) => {
    // Deterministic daily jitter scaled slightly softer than all-time highs so top 3 feels lively
    const scale = 0.62 + rng() * 0.28;
    const score = Math.max(250, Math.round((rival.baseScore * scale) / 10) * 10);
    const distanceMeters = Math.max(28, Math.round(rival.baseDistance * (0.64 + rng() * 0.26)));
    return {
      id: `rival-daily-${dateKey}-${idx}-${rival.tag}`,
      tag: rival.tag,
      score,
      distanceMeters,
      mode: 'daily',
      dateKey,
      isPlayer: false,
    };
  });
}

function loadLocalEntries(): LeaderboardEntry[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_LB_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const entries: LeaderboardEntry[] = [];
    for (const item of parsed) {
      if (
        item &&
        typeof item === 'object' &&
        typeof (item as LeaderboardEntry).id === 'string' &&
        typeof (item as LeaderboardEntry).score === 'number'
      ) {
        const e = item as LeaderboardEntry;
        entries.push({
          id: e.id,
          tag: sanitizeNickname(typeof e.tag === 'string' ? e.tag : 'MOU'),
          score: Math.max(0, Math.round(e.score)),
          distanceMeters: Math.max(0, Math.floor(Number(e.distanceMeters) || 0)),
          mode: e.mode === 'daily' ? 'daily' : 'classic',
          dateKey: typeof e.dateKey === 'string' ? e.dateKey : undefined,
          isPlayer: true,
        });
      }
    }
    return entries;
  } catch {
    return [];
  }
}

function saveLocalEntries(entries: LeaderboardEntry[]): void {
  try {
    window.localStorage.setItem(
      LOCAL_LB_STORAGE_KEY,
      JSON.stringify(entries.slice(0, MAX_LOCAL_RUNS)),
    );
  } catch {
    // Ignore storage errors gracefully
  }
}

async function fetchRemoteEntries(
  endpoint: string,
  scope: LeaderboardScope,
  dateKey: string,
): Promise<LeaderboardEntry[]> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), REMOTE_TIMEOUT_MS);
  try {
    const sep = endpoint.includes('?') ? '&' : '?';
    const url = `${endpoint}${sep}scope=${encodeURIComponent(scope)}&dateKey=${encodeURIComponent(dateKey)}`;
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const payload = (await res.json()) as unknown;
    const rawList = Array.isArray(payload)
      ? payload
      : payload && typeof payload === 'object' && Array.isArray((payload as { entries?: unknown[] }).entries)
        ? (payload as { entries: unknown[] }).entries
        : [];

    const parsed: LeaderboardEntry[] = [];
    for (const item of rawList) {
      if (!item || typeof item !== 'object') continue;
      const e = item as Partial<LeaderboardEntry>;
      if (typeof e.score !== 'number' || !Number.isFinite(e.score)) continue;
      parsed.push({
        id: typeof e.id === 'string' ? e.id : `remote-${parsed.length}-${e.score}`,
        tag: sanitizeNickname(typeof e.tag === 'string' ? e.tag : 'MOU'),
        score: Math.max(0, Math.round(e.score)),
        distanceMeters: Math.max(0, Math.floor(Number(e.distanceMeters) || 0)),
        mode: e.mode === 'daily' ? 'daily' : 'classic',
        dateKey: typeof e.dateKey === 'string' ? e.dateKey : undefined,
        isPlayer: Boolean(e.isPlayer),
      });
    }
    return parsed;
  } catch {
    return [];
  } finally {
    window.clearTimeout(timeout);
  }
}

async function postRemoteEntry(endpoint: string, entry: LeaderboardEntry): Promise<void> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), REMOTE_TIMEOUT_MS);
  try {
    await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entry),
      signal: controller.signal,
    });
  } catch {
    // Offline or endpoint unavailable; local board remains authoritative fallback
  } finally {
    window.clearTimeout(timeout);
  }
}

function mergeAndRank(entries: LeaderboardEntry[]): LeaderboardEntry[] {
  const byId = new Map<string, LeaderboardEntry>();
  for (const e of entries) {
    const existing = byId.get(e.id);
    if (!existing || e.score > existing.score) {
      byId.set(e.id, e);
    }
  }
  return Array.from(byId.values())
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.distanceMeters - a.distanceMeters;
    })
    .slice(0, TOP_LIMIT);
}

export async function getLeaderboard(
  scope: LeaderboardScope,
  dateKey: string,
): Promise<LeaderboardEntry[]> {
  const rivals = buildRivalEntries(scope, dateKey);
  const localAll = loadLocalEntries();
  const localScoped =
    scope === 'daily'
      ? localAll.filter((e) => e.mode === 'daily' && e.dateKey === dateKey)
      : localAll;

  const endpoint = getRemoteEndpoint();
  let remoteEntries: LeaderboardEntry[] = [];
  if (endpoint) {
    remoteEntries = await fetchRemoteEntries(endpoint, scope, dateKey);
  }

  return mergeAndRank([...rivals, ...localScoped, ...remoteEntries]);
}

export async function submitLeaderboardScore(entry: {
  tag: string;
  score: number;
  distanceMeters: number;
  mode: GameMode;
  dateKey: string;
}): Promise<LeaderboardEntry[]> {
  const cleanScore = Math.max(0, Math.round(entry.score));
  const cleanDist = Math.max(0, Math.floor(entry.distanceMeters));
  const cleanTag = sanitizeNickname(entry.tag);
  const scope: LeaderboardScope = entry.mode === 'daily' ? 'daily' : 'allTime';

  if (cleanScore > 0) {
    const newEntry: LeaderboardEntry = {
      id: `player-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      tag: cleanTag,
      score: cleanScore,
      distanceMeters: cleanDist,
      mode: entry.mode,
      dateKey: entry.dateKey,
      isPlayer: true,
    };

    const existing = loadLocalEntries();
    existing.push(newEntry);
    existing.sort((a, b) => b.score - a.score);
    saveLocalEntries(existing);

    const endpoint = getRemoteEndpoint();
    if (endpoint) {
      await postRemoteEntry(endpoint, newEntry);
    }
  }

  return getLeaderboard(scope, entry.dateKey);
}
