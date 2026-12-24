/** Dealing five-player tables, and what makes a game at one good to play. */
import { mulberry, type Plan } from '@jones2/bots';
import type { World } from './evaluate';
import { GOAL_KEYS, type GameResult, type GameSpec } from './game';

export interface Entry {
  name: string;
  plan: Plan;
}

function shuffle<T>(xs: T[], r: () => number): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/**
 * Deal `games` tables so every entry sits down as near equally often as can be, with fresh company
 * and a fresh turn order each time. The deal depends only on the seed: two rule sets given the same
 * seed play the same tables.
 */
export function dealTables(entries: Entry[], players: number, games: number, seedBase: number, world: World): GameSpec[] {
  const r = mulberry(seedBase * 31 + 7);
  const sat = entries.map(() => 0);
  return Array.from({ length: games }, (_, g) => {
    // Whoever has played least sits first; ties are drawn.
    const order = shuffle(entries.map((_, i) => i), r).sort((a, b) => sat[a]! - sat[b]!);
    const chosen = shuffle(Array.from({ length: players }, (_, i) => order[i % order.length]!), r);
    for (const i of chosen) sat[i]!++;
    return { seats: chosen.map((e, i) => ({ id: `s${i}`, name: entries[e]!.name, plan: entries[e]!.plan })), seed: seedBase + g, ...world, online: false };
  });
}

/** One finished game, boiled down to what the scores need. */
export interface GameFacts {
  names: string[];
  winner: string | null;
  winnerSeat: number | null;
  weeks: number;
  /** Did the player ahead at the halfway week go on to lose? */
  upset: boolean;
  /** How many times the lead changed hands. */
  leadChanges: number;
  /** How far the runner-up still had to go when the game ended (0 = right behind). */
  gap: number;
  /** The same for everyone who lost, on average. */
  behind: number;
  /** When the winner's first and last goals were met, as shares of the game. */
  firstGoal: number;
  lastGoalKey: string | null;
  refused: number;
  lapses: number;
}

export function factsOf(spec: GameSpec, g: GameResult): GameFacts {
  const ids = spec.seats.map((s) => s.id);
  const at = (week: number) => ids.map((id) => g.track[id]![week]!);
  const leaders = (week: number) => {
    const p = at(week);
    const best = Math.max(...p);
    return ids.filter((_, i) => p[i]! >= best);
  };
  const last = g.track[ids[0]!]!.length - 1;
  let holder: string | null = null;
  let leadChanges = 0;
  for (let w = 1; w <= last; w++) {
    const l = leaders(w);
    if (holder && l.includes(holder)) continue;
    // A tie among others is not a change of lead until one of them is alone in front.
    if (l.length > 1) continue;
    if (holder) leadChanges++;
    holder = l[0]!;
  }
  const half = leaders(Math.floor(last / 2));
  const others = ids.filter((id) => id !== g.winner).map((id) => g.seats[id]!.progress);
  const met = g.winner ? g.seats[g.winner]!.firstMet : null;
  const weeksMet = met ? GOAL_KEYS.map((k) => [k, met[k] ?? g.weeks] as const).sort((a, b) => a[1] - b[1]) : [];
  return {
    names: spec.seats.map((s) => s.name),
    winner: g.winner ? spec.seats.find((s) => s.id === g.winner)!.name : null,
    winnerSeat: g.winner ? ids.indexOf(g.winner) : null,
    weeks: g.weeks,
    upset: g.winner !== null && !half.includes(g.winner),
    leadChanges,
    gap: g.winner && others.length ? 1 - Math.max(...others) : 1,
    behind: g.winner && others.length ? 1 - mean(others) : 1,
    firstGoal: weeksMet.length ? weeksMet[0]![1] / Math.max(1, g.weeks) : 0,
    lastGoalKey: weeksMet.length ? weeksMet[3]![0] : null,
    refused: Object.values(g.seats).reduce((a, s) => a + s.refused, 0),
    lapses: Object.values(g.seats).reduce((a, s) => a + s.lapses, 0),
  };
}

export const mean = (xs: number[]): number => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** Share of the seats each name took that it won. */
export function winShares(facts: GameFacts[]): Record<string, { seats: number; wins: number; share: number }> {
  const out: Record<string, { seats: number; wins: number; share: number }> = {};
  for (const f of facts) {
    for (const n of f.names) (out[n] ??= { seats: 0, wins: 0, share: 0 }).seats++;
    if (f.winner) out[f.winner]!.wins++;
  }
  for (const x of Object.values(out)) x.share = x.wins / x.seats;
  return out;
}

export interface Weights {
  variety: number;
  comeback: number;
  close: number;
  length: number;
  goals: number;
}

/** Judgment calls, set in the bench file: what a good game is worth. */
export const DEFAULT_WEIGHTS: Weights = { variety: 3, comeback: 2, close: 2, length: 2, goals: 1 };

export interface RuleScore {
  /** 0..100, the weighted mean of the parts below (each 0..1). */
  total: number;
  parts: Record<keyof Weights, number>;
  /** How many styles effectively share the wins: 1 = one always wins, N = all equal. */
  liveStyles: number;
  weeks: number;
  upsets: number;
  leadChanges: number;
  gap: number;
  behind: number;
  firstGoal: number;
  noWinner: number;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/**
 * Score a rule set's games.
 *   variety   the effective number of styles that win, out of those at the tables
 *   comeback  full marks when the halfway leader loses 40-65% of the time: less and the game is
 *             over early, more and the first half did not matter (five equal players give 80%)
 *   close     full marks when every loser is done too, none when they average a quarter short
 *   length    full marks within 10% of the target weeks, none at 50% off
 *   goals     full marks when the winner's first goal is met no sooner than 70% of the way in
 */
export function scoreRules(facts: GameFacts[], targetWeeks: number, weights: Weights = DEFAULT_WEIGHTS): RuleScore {
  const shares = Object.values(winShares(facts)).map((x) => x.share);
  const sum = shares.reduce((a, b) => a + b, 0);
  const liveStyles = sum ? 1 / shares.reduce((a, s) => a + (s / sum) ** 2, 0) : 0;
  const weeks = mean(facts.map((f) => f.weeks));
  const upsets = mean(facts.map((f) => (f.upset ? 1 : 0)));
  const gap = mean(facts.map((f) => f.gap));
  const behind = mean(facts.map((f) => f.behind));
  const firstGoal = mean(facts.map((f) => f.firstGoal));
  const parts = {
    variety: shares.length > 1 ? clamp01((liveStyles - 1) / (shares.length - 1)) : 0,
    comeback: clamp01(1 - Math.max(0, 0.4 - upsets, upsets - 0.65) / 0.4),
    close: clamp01(1 - behind / 0.25),
    length: clamp01(1 - (Math.abs(weeks / targetWeeks - 1) - 0.1) / 0.4),
    goals: clamp01(firstGoal / 0.7),
  };
  const keys = Object.keys(parts) as (keyof Weights)[];
  const total = (100 * keys.reduce((a, k) => a + weights[k] * parts[k], 0)) / keys.reduce((a, k) => a + weights[k], 0);
  return { total, parts, liveStyles, weeks, upsets, leadChanges: mean(facts.map((f) => f.leadChanges)), gap, behind, firstGoal, noWinner: facts.filter((f) => !f.winner).length };
}

/**
 * The difference in score between two rule sets that played the same tables, with its standard
 * error: games are redrawn in pairs (a bootstrap), so luck the two share cancels out.
 */
export function compareRules(a: GameFacts[], b: GameFacts[], targetWeeks: number, weights: Weights, draws = 200): { diff: number; se: number } {
  if (a.length !== b.length) throw new Error('compareRules needs the same tables on both sides');
  const r = mulberry(4242);
  const diffs: number[] = [];
  for (let d = 0; d < draws; d++) {
    const idx = Array.from(a, () => Math.floor(r() * a.length));
    diffs.push(scoreRules(idx.map((i) => b[i]!), targetWeeks, weights).total - scoreRules(idx.map((i) => a[i]!), targetWeeks, weights).total);
  }
  const m = mean(diffs);
  return { diff: scoreRules(b, targetWeeks, weights).total - scoreRules(a, targetWeeks, weights).total, se: Math.sqrt(mean(diffs.map((x) => (x - m) ** 2))) };
}
