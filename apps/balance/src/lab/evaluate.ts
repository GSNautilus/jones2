/** Scoring a plan over many seeds, and summarising many games. */
import type { GoalTargets } from '@jones2/sim';
import { GOAL_KEYS, playGame, type GameResult } from './game';
import { planLabel, type Plan } from '@jones2/bots';

export interface World {
  townId: string;
  expansions: string[];
  goals: GoalTargets;
  maxWeeks: number;
}

export interface PlanScore {
  plan: Plan;
  label: string;
  games: number;
  wins: number;
  /** Mean win week over the won games. */
  meanWeek: number | null;
  medianWeek: number | null;
  /** Fastest and slowest wins. */
  bestWeek: number | null;
  worstWeek: number | null;
  /** Lower is better: the win week, or the cap plus a penalty for how far off the goals it ended. */
  score: number;
  /** Bot refusals across the games (should be 0). */
  refused: number;
  /** Weeks started hungry or owing rent across the games (should be 0). */
  lapses: number;
  /** Per game, on average: hours by kind, happiness by source, trips by destination. */
  hours: Record<string, number>;
  happy: Record<string, number>;
  visits: Record<string, number>;
  /** Mean week each goal was first met (over the games that met it), and how many did. */
  goalWeeks: Record<string, { games: number; meanWeek: number }>;
  /** Week each expansion good was bought, averaged over the games that bought it. */
  bought: Record<string, { games: number; meanWeek: number }>;
}

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** A solo game's cost: the win week, or the cap plus up to 40 weeks for unmet goals. */
export function gameScore(r: GameResult, maxWeeks: number): number {
  const seat = Object.values(r.seats)[0]!;
  return r.wonWeek ?? maxWeeks + 40 * (1 - seat.progress);
}

/** Play a plan alone on each seed. Solo games measure how fast a plan can win, with no rivals. */
export function evaluatePlan(plan: Plan, world: World, seeds: readonly number[]): PlanScore {
  const results = seeds.map((seed) =>
    playGame({ seats: [{ id: 'p0', name: 'P', plan }], seed, ...world }),
  );
  return summarise(plan, results, world.maxWeeks);
}

export function summarise(plan: Plan, results: GameResult[], maxWeeks: number): PlanScore {
  const weeks = results.filter((r) => r.wonWeek !== null).map((r) => r.wonWeek!);
  const bought: Record<string, number[]> = {};
  let refused = 0;
  let lapses = 0;
  for (const r of results) {
    const seat = Object.values(r.seats)[0]!;
    refused += seat.refused;
    lapses += seat.lapses;
    for (const b of seat.bought) (bought[b.item] ??= []).push(b.week);
  }
  const perGame = (pick: (seat: GameResult['seats'][string]) => Record<string, number>) => {
    const out: Record<string, number> = {};
    for (const r of results) for (const [k, v] of Object.entries(pick(Object.values(r.seats)[0]!))) out[k] = (out[k] ?? 0) + v / results.length;
    return out;
  };
  const goalWeeks: PlanScore['goalWeeks'] = {};
  for (const k of GOAL_KEYS) {
    const ws = results.map((r) => Object.values(r.seats)[0]!.firstMet[k]).filter((w): w is number => w !== null);
    if (ws.length) goalWeeks[k] = { games: ws.length, meanWeek: mean(ws)! };
  }
  return {
    plan,
    label: planLabel(plan),
    hours: perGame((x) => x.hours),
    happy: perGame((x) => x.happy),
    visits: perGame((x) => x.visits),
    goalWeeks,
    games: results.length,
    wins: weeks.length,
    meanWeek: mean(weeks),
    medianWeek: median(weeks),
    bestWeek: weeks.length ? Math.min(...weeks) : null,
    worstWeek: weeks.length ? Math.max(...weeks) : null,
    score: mean(results.map((r) => gameScore(r, maxWeeks)))!,
    refused,
    lapses,
    bought: Object.fromEntries(Object.entries(bought).map(([k, ws]) => [k, { games: ws.length, meanWeek: mean(ws)! }])),
  };
}
