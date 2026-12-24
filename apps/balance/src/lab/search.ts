/**
 * The plan search: random plans first (an unbiased sample, which also gives each gene value's
 * average effect), then a few generations of mutation and crossover from the best, then the
 * finalists re-played on fresh seeds so the ranking is not fitted to the screening seeds.
 */
import type { PlanScore, World } from './evaluate';
import type { Pool } from './pool';
import { ARCHETYPES, BASE_PLAN, GENE_NAMES, cross, fitPlan, mulberry, mutate, planKey, randomPlan, type Plan } from '@jones2/bots';

export interface SearchOptions {
  randomPlans: number;
  generations: number;
  children: number;
  keep: number;
  screenSeeds: number[];
  finalSeeds: number[];
  finalists: number;
  rngSeed: number;
  onProgress?: (msg: string) => void;
}

export interface GeneEffect {
  gene: string;
  value: string;
  plans: number;
  /** Mean score of the random plans with this value (lower is better). */
  meanScore: number;
  /** Share of their games won. */
  winRate: number;
}

export interface SearchResult {
  finalists: PlanScore[];
  /** Bot refusals and core-rule lapses over every game the search played (both should be 0). */
  refused: number;
  lapses: number;
  effects: GeneEffect[];
  evaluated: number;
}

function valueKey(v: unknown): string {
  return Array.isArray(v) ? (v.length ? v.join('+') : 'none') : String(v);
}

/** Average outcome per gene value over a set of scored plans. */
export function geneEffects(scores: PlanScore[]): GeneEffect[] {
  const out: GeneEffect[] = [];
  for (const gene of GENE_NAMES) {
    const groups = new Map<string, PlanScore[]>();
    for (const s of scores) {
      if (gene === 'fun') {
        // Each fun source on its own: plans with it against plans without.
        for (const f of new Set(scores.flatMap((x) => x.plan.fun))) {
          const key = `${f}:${s.plan.fun.includes(f) ? 'on' : 'off'}`;
          groups.set(key, [...(groups.get(key) ?? []), s]);
        }
        continue;
      }
      const key = valueKey(s.plan[gene]);
      groups.set(key, [...(groups.get(key) ?? []), s]);
    }
    for (const [value, xs] of groups) {
      const games = xs.reduce((a, x) => a + x.games, 0);
      out.push({
        gene,
        value,
        plans: xs.length,
        meanScore: xs.reduce((a, x) => a + x.score, 0) / xs.length,
        winRate: xs.reduce((a, x) => a + x.wins, 0) / games,
      });
    }
  }
  return out;
}

export async function search(pool: Pool, world: World, o: SearchOptions): Promise<SearchResult> {
  const r = mulberry(o.rngSeed);
  const seen = new Map<string, PlanScore>();
  const evalAll = async (plans: Plan[], seeds: number[]) => {
    const fresh = plans.map((p) => fitPlan(p, world.expansions)).filter((p) => !seen.has(planKey(p)));
    const unique = [...new Map(fresh.map((p) => [planKey(p), p])).values()];
    const scores = await Promise.all(unique.map((plan) => pool.run<PlanScore>({ kind: 'evaluate', plan, world, seeds })));
    for (const s of scores) seen.set(planKey(s.plan), s);
    return scores;
  };

  const starters = [BASE_PLAN, ...Object.values(ARCHETYPES)];
  const randoms = Array.from({ length: o.randomPlans }, () => randomPlan(r));
  o.onProgress?.(`screening ${starters.length + randoms.length} plans on ${o.screenSeeds.length} seeds`);
  const randomScores = await evalAll([...starters, ...randoms], o.screenSeeds);
  const effects = geneEffects(randomScores);

  const ranked = () => [...seen.values()].sort((a, b) => a.score - b.score);
  for (let g = 0; g < o.generations; g++) {
    const top = ranked().slice(0, o.keep);
    const kids: Plan[] = [];
    for (let i = 0; i < o.children; i++) {
      const a = top[Math.floor(r() * top.length)]!.plan;
      const b = top[Math.floor(r() * top.length)]!.plan;
      kids.push(r() < 0.3 ? mutate(cross(a, b, r), r) : mutate(a, r));
    }
    await evalAll(kids, o.screenSeeds);
    const best = ranked()[0]!;
    o.onProgress?.(`generation ${g + 1}/${o.generations}: best score ${best.score.toFixed(1)} (${best.wins}/${best.games} won, median week ${best.medianWeek ?? '-'})`);
  }

  const finalPlans = ranked().slice(0, o.finalists).map((x) => x.plan);
  o.onProgress?.(`re-playing ${finalPlans.length} finalists on ${o.finalSeeds.length} fresh seeds`);
  const finalists = await Promise.all(finalPlans.map((plan) => pool.run<PlanScore>({ kind: 'evaluate', plan, world, seeds: o.finalSeeds })));
  finalists.sort((a, b) => a.score - b.score);
  const all = [...seen.values(), ...finalists];
  return {
    finalists,
    effects,
    evaluated: seen.size,
    refused: all.reduce((a, x) => a + x.refused, 0),
    lapses: all.reduce((a, x) => a + x.lapses, 0),
  };
}
