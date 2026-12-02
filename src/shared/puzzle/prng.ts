import type { DifficultyTier } from './types.ts';

/**
 * FNV-1a 32-bit string hash for deterministic cross-platform seeding.
 */
export function hashString(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Mulberry32 deterministic PRNG returning floats in [0, 1).
 */
export function createPrng(seedStr: string): () => number {
  let state = hashString(seedStr) || 0x9e3779b9;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randInt(rng: () => number, minInclusive: number, maxInclusive: number): number {
  return minInclusive + Math.floor(rng() * (maxInclusive - minInclusive + 1));
}

export function pickRandom<T>(rng: () => number, items: readonly T[]): T | undefined {
  if (items.length === 0) return undefined;
  return items[Math.floor(rng() * items.length)];
}

export function shuffleInPlace<T>(rng: () => number, arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const a = arr[i];
    const b = arr[j];
    if (a !== undefined && b !== undefined) {
      arr[i] = b;
      arr[j] = a;
    }
  }
  return arr;
}

/** Launch epoch for PrismVault puzzle numbering (#1 = 2026-11-30 UTC). */
const LAUNCH_EPOCH_UTC_MS = Date.UTC(2026, 10, 30);
const MS_PER_DAY = 86_400_000;

/**
 * Returns today's UTC date string in YYYY-MM-DD format.
 */
export function getTodayDateKey(now: Date = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isValidDateKey(dateKey: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(dateKey);
}

/**
 * Returns YYYY-MM-DD for the calendar day immediately preceding `dateKey` (UTC).
 */
export function getPreviousDateKey(dateKey: string): string {
  const parts = dateKey.split('-').map((p) => Number.parseInt(p, 10));
  const y = parts[0] ?? 2026;
  const m = parts[1] ?? 11;
  const d = parts[2] ?? 30;
  const prev = new Date(Date.UTC(y, m - 1, d) - MS_PER_DAY);
  return getTodayDateKey(prev);
}

/**
 * Computes the sequential Daily Vault number (#1 on 2026-11-30 UTC).
 */
export function getPuzzleNumber(dateKey: string): number {
  const parts = dateKey.split('-').map((p) => Number.parseInt(p, 10));
  const y = parts[0] ?? 2026;
  const m = parts[1] ?? 11;
  const d = parts[2] ?? 30;
  const targetMs = Date.UTC(y, m - 1, d);
  const diffDays = Math.floor((targetMs - LAUNCH_EPOCH_UTC_MS) / MS_PER_DAY);
  return Math.max(1, diffDays + 1);
}

/**
 * Returns the UTC day of week (0 = Sun, 1 = Mon, ..., 6 = Sat) for a YYYY-MM-DD key.
 */
export function getUtcDayOfWeek(dateKey: string): number {
  const parts = dateKey.split('-').map((p) => Number.parseInt(p, 10));
  const y = parts[0] ?? 2026;
  const m = parts[1] ?? 11;
  const d = parts[2] ?? 30;
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/**
 * Weekly Daily Vault difficulty rhythm (NYT-style escalation):
 * Mon-Wed: Standard | Thu-Fri: Hard | Sat: Weekend Expert | Sun: Weekend Master
 */
export function getDailyDifficultyForDate(dateKey: string): DifficultyTier {
  const dow = getUtcDayOfWeek(dateKey);
  if (dow === 0) return 'master';
  if (dow === 6) return 'expert';
  if (dow === 4 || dow === 5) return 'hard';
  return 'standard';
}

export function getDailyDifficultyLabel(tier: DifficultyTier): string {
  switch (tier) {
    case 'standard':
      return 'Standard';
    case 'hard':
      return 'Hard';
    case 'expert':
      return 'Weekend Expert';
    case 'master':
      return 'Weekend Master';
  }
}

/**
 * Returns milliseconds remaining until the next UTC midnight vault reset.
 */
export function getMsUntilNextUtcDay(now: Date = new Date()): number {
  const nextMidnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1
  );
  return Math.max(0, nextMidnight - now.getTime());
}
