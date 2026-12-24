/**
 * The rules bench: which numbers make the best five-player game? For every rule set the playing
 * styles (styles.ts) first re-learn the game, then meet at five-seat tables, and the games are
 * scored (tables.ts). It tries each change alone, stacks the ones that help, and plays the result
 * against the game as it is on seeds neither has seen, with styles tuned afresh.
 *
 * How well the styles happen to adapt is luck too. So the unchanged rules are put through the same
 * re-learning several times: their mean is what a change is compared with, and their spread is
 * part of every ±.
 */
import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { classicDefaultGoals } from '@jones2/sim';
import { planLabel, type Plan } from '@jones2/bots';
import { currentValue } from './constants';
import type { World } from './evaluate';
import type { GameResult } from './game';
import { Pool } from './pool';
import { stylesFor, tuneStyles, type TuneOptions } from './styles';
import { DEFAULT_WEIGHTS, compareRules, dealTables, factsOf, mean, scoreRules, winShares, type GameFacts, type RuleScore, type Weights } from './tables';
import { applyTuning, withGoals, type Tuning } from './tuning';

/** A bench file (tuning/bench-*.json). */
export interface BenchFile {
  town?: string;
  packs?: string[];
  players?: number;
  /** Tables per rule set. */
  games?: number;
  /** The game length wanted; left out, the length of the game as it is. */
  targetWeeks?: number;
  weights?: Partial<Weights>;
  /** Rule paths (tuning.ts) and the values to try. */
  knobs: Record<string, unknown[]>;
  /** Named rule sets of several changes, tried beside the single ones. */
  variants?: Record<string, Tuning>;
}

export interface RuleRun {
  name: string;
  tuning: Tuning;
  score: RuleScore;
  facts: GameFacts[];
  shares: ReturnType<typeof winShares>;
  plans: Record<string, Plan>;
  /** Each style's mean weeks to win alone. */
  soloWeeks: Record<string, number>;
  /** Against the game as it is, on the same tables; ± counts both the games' luck and the re-learning's. */
  diff: number;
  se: number;
  /** Every game came out exactly as before: the rule does nothing here. */
  inert: boolean;
}

export interface BenchResult {
  file: Required<Omit<BenchFile, 'variants'>> & { variants: Record<string, Tuning> };
  baseline: RuleRun;
  /** How far one run of the same rules lands from another (standard deviation of the score). */
  noise: number;
  singles: RuleRun[];
  /** The changes stacked, in the order they were accepted. */
  steps: { added: string; accepted: boolean; run: RuleRun }[];
  best: Tuning;
  /** The game as it is and the best rules, on fresh seeds. */
  check: { before: RuleRun; after: RuleRun; holds: boolean } | null;
  retries: number;
}

export function loadBench(file: string): BenchFile {
  const b = JSON.parse(readFileSync(file, 'utf8')) as BenchFile;
  if (!b.knobs || !Object.keys(b.knobs).length) throw new Error('A bench file needs "knobs": { "RULE.path": [values] }');
  return b;
}

const seedsFrom = (start: number, n: number) => Array.from({ length: n }, (_, i) => start + i);

interface Setup {
  world: World;
  players: number;
  games: number;
  tune: Pick<TuneOptions, 'random' | 'generations' | 'children' | 'seeds' | 'pickSeeds'>;
  start?: Record<string, Plan[]>;
  seedBase: number;
  rngSeed: number;
  workers?: number;
}

type Played = Omit<RuleRun, 'score' | 'diff' | 'se' | 'inert'> & { retries: number; top: Record<string, Plan[]> };

/** Let the styles adapt to a rule set, then play its tables. */
export async function playRules(name: string, tuning: Tuning, s: Setup): Promise<Played> {
  const world: World = { ...s.world, goals: withGoals(s.world.goals, tuning) };
  const pool = await Pool.create(tuning, s.workers);
  try {
    const tuned = await tuneStyles(pool, world, { ...s.tune, rngSeed: s.rngSeed, start: s.start });
    const specs = dealTables(tuned.map((t) => ({ name: t.style.name, plan: t.best.plan })), s.players, s.games, s.seedBase, world);
    const results = await Promise.all(specs.map((spec) => pool.run<GameResult>({ kind: 'game', spec })));
    const facts = results.map((r, i) => factsOf(specs[i]!, r));
    return {
      name,
      tuning,
      facts,
      shares: winShares(facts),
      plans: Object.fromEntries(tuned.map((t) => [t.style.name, t.best.plan])),
      soloWeeks: Object.fromEntries(tuned.map((t) => [t.style.name, t.best.score])),
      top: Object.fromEntries(tuned.map((t) => [t.style.name, t.top])),
      retries: pool.retries,
    };
  } finally {
    await pool.close();
  }
}

export async function bench(input: BenchFile, o: { rounds: number; workers?: number; onProgress?: (msg: string) => void }): Promise<BenchResult> {
  const packs = input.packs ?? [];
  const players = input.players ?? 5;
  const games = input.games ?? 240;
  const weights: Weights = { ...DEFAULT_WEIGHTS, ...input.weights };
  const world: World = { townId: input.town ?? 'riverton', expansions: packs, goals: classicDefaultGoals(packs), maxWeeks: 100 };
  if (stylesFor(packs).length < players) throw new Error(`Only ${stylesFor(packs).length} styles for ${players} seats`);
  const variants = input.variants ?? {};

  // Every path and value first, so a typo costs nothing.
  const singles: { name: string; tuning: Tuning }[] = [];
  for (const [path, values] of Object.entries(input.knobs)) {
    const now = currentValue(path, world.goals);
    if (now === null) throw new Error(`Bench: no such rule ${path}`);
    for (const v of values) if (v !== now) singles.push({ name: `${path} ${JSON.stringify(now)} → ${JSON.stringify(v)}`, tuning: { [path]: v } });
  }
  for (const [name, tuning] of Object.entries(variants)) {
    for (const path of Object.keys(tuning)) if (currentValue(path, world.goals) === null) throw new Error(`Bench: no such rule ${path} in ${name}`);
    singles.push({ name, tuning });
  }

  let retries = 0;
  const play = async (name: string, tuning: Tuning, setup: Setup) => {
    const run = await playRules(name, tuning, setup);
    retries += run.retries;
    return run;
  };
  const AS_IS = 'the game as it is';
  let target = input.targetWeeks ?? 0;
  const total = (facts: GameFacts[]) => scoreRules(facts, target, weights).total;

  /** Several rule sets at once, each on its share of the processes: the waits inside one overlap another's work. */
  const LANES = 3;
  const lane = Math.max(1, Math.floor((o.workers ?? Math.max(1, availableParallelism() - 2)) / LANES));
  const inLanes = async <T, R>(xs: T[], f: (x: T, i: number) => Promise<R>): Promise<R[]> => {
    const out: R[] = [];
    let next = 0;
    await Promise.all(Array.from({ length: LANES }, async () => {
      while (next < xs.length) {
        const i = next++;
        out[i] = await f(xs[i]!, i);
      }
    }));
    return out;
  };

  /** The unchanged rules: two thorough cold tunings, then `repeats` re-learnings from both, as every change gets. */
  const reference = async (cold: Setup, repeats: number) => {
    const colds = await inLanes([0, 50], (n) => play(AS_IS, {}, { ...cold, rngSeed: cold.rngSeed + n, games: 1, tune: { ...cold.tune, random: 20, generations: 4, children: 12 } }));
    const setup: Setup = { ...cold, start: Object.fromEntries(Object.keys(colds[0]!.top).map((k) => [k, colds.flatMap((c) => c.top[k]!.slice(0, 3))])) };
    const again = await inLanes(Array.from({ length: repeats }, (_, i) => i), (i) => play(AS_IS, {}, { ...setup, rngSeed: cold.rngSeed + 100 + i }));
    if (!target) target = Math.round(mean(again.map((x) => scoreRules(x.facts, 1, weights).weeks)) * 10) / 10;
    const totals = again.map((x) => total(x.facts));
    const centre = mean(totals);
    const noise = Math.sqrt(totals.reduce((n, t) => n + (t - centre) ** 2, 0) / (repeats - 1));
    const pooled = again.flatMap((x) => x.facts);
    const base: RuleRun = { ...again[0]!, facts: pooled, shares: winShares(pooled), score: { ...scoreRules(pooled, target, weights), total: centre }, diff: 0, se: 0, inert: false };
    const against = (run: Played): RuleRun => {
      // The games' own luck is averaged over the repeats' tables; the re-learning's is the repeats' spread.
      const games = mean(again.map((x) => compareRules(x.facts, run.facts, target, weights, 60).se));
      const t = total(run.facts);
      return { ...run, score: scoreRules(run.facts, target, weights), diff: t - centre, se: Math.hypot(games, noise * Math.sqrt(1 + 1 / repeats)), inert: again.some((x) => JSON.stringify(x.facts) === JSON.stringify(run.facts)) };
    };
    return { base, noise, against, setup };
  };

  const quick = { random: 6, generations: 2, children: 8 };
  const ref = await reference({ world, players, games, tune: { ...quick, seeds: seedsFrom(11, 6), pickSeeds: seedsFrom(700, 24) }, seedBase: 30000, rngSeed: 1, workers: lane }, 4);
  // A change re-learns with the first repeat's luck, so one that does nothing comes out identical to it.
  const main: Setup = { ...ref.setup, rngSeed: 101 };
  const baseline = ref.base;
  o.onProgress?.(`the game as it is: ${baseline.score.total.toFixed(1)}, runs of it vary by ±${ref.noise.toFixed(1)}; ${singles.length} changes to try`);

  let done = 0;
  const runs = await inLanes(singles, async (s) => {
    const run: RuleRun = ref.against(await play(s.name, s.tuning, main));
    o.onProgress?.(`${++done}/${singles.length} ${s.name}: ${run.score.total.toFixed(1)} (${run.diff >= 0 ? '+' : ''}${run.diff.toFixed(1)} ± ${run.se.toFixed(1)})${run.inert ? ' — no effect' : ''}`);
    return run;
  });
  runs.sort((a, b) => b.diff - a.diff);

  // Stack: start from the best clear gain, then offer the next ones, one per rule.
  const steps: BenchResult['steps'] = [];
  let current = baseline;
  const used = new Set<string>();
  for (const s of runs.filter((x) => x.diff > 2 * x.se && !x.inert)) {
    if (steps.length >= o.rounds) break;
    if (Object.keys(s.tuning).some((p) => used.has(p))) continue;
    const name = steps.some((x) => x.accepted) ? `${current.name}; ${s.name}` : s.name;
    const run = current === baseline ? s : ref.against(await play(name, { ...current.tuning, ...s.tuning }, main));
    // Kept when the stack scores better by more than one run's luck.
    const accepted = current === baseline || run.diff - current.diff > ref.noise;
    steps.push({ added: s.name, accepted, run });
    o.onProgress?.(`stack + ${s.name}: ${run.score.total.toFixed(1)}, ${accepted ? 'kept' : 'dropped'}`);
    if (accepted) {
      current = run;
      for (const p of Object.keys(s.tuning)) used.add(p);
    }
  }

  let check: BenchResult['check'] = null;
  if (current !== baseline) {
    o.onProgress?.('checking the best rules on fresh seeds, with styles tuned afresh');
    const fresh = await reference({ ...main, start: undefined, games: games * 2, tune: { ...quick, seeds: seedsFrom(51, 6), pickSeeds: seedsFrom(800, 24) }, seedBase: 60000, rngSeed: 2 }, 3);
    const after = fresh.against(await play(current.name, current.tuning, { ...fresh.setup, rngSeed: 102 }));
    check = { before: fresh.base, after, holds: after.diff > 2 * after.se };
  }
  return { file: { town: world.townId, packs, players, games, targetWeeks: target, weights, knobs: input.knobs, variants }, baseline, noise: ref.noise, singles: runs, steps, best: current.tuning, check, retries };
}

/** A change to the rules in words the report can use. */
export function describeStylePlans(run: RuleRun): string {
  return Object.entries(run.plans)
    .sort((a, b) => run.shares[b[0]]!.share - run.shares[a[0]]!.share)
    .map(([name, plan]) => `- **${name}** won ${Math.round(run.shares[name]!.share * 100)}% of its games (${run.soloWeeks[name]!.toFixed(1)} weeks alone): ${planLabel(plan)}`)
    .join('\n');
}

/** Check a bench file's rules against this process's tables too (a bad table path throws here). */
export function checkPaths(b: BenchFile): void {
  for (const [path, values] of Object.entries(b.knobs)) {
    const now = currentValue(path, classicDefaultGoals(b.packs ?? []));
    if (!path.startsWith('goals.') && path.includes('.')) applyTuning({ [path]: now });
    if (!Array.isArray(values)) throw new Error(`Bench: ${path} needs a list of values`);
  }
}
