/**
 * A sweep: hold a plan fixed and try every value of one or more genes (all combinations), to see
 * what a single choice is worth. "Does the sports car help, and bought when?" is
 * `--gene vehicle,vehicleMargin` on the best plans.
 */
import type { PlanScore, World } from './evaluate';
import type { Pool } from './pool';
import { GENES, fitPlan, planKey, type Plan } from '@jones2/bots';

export interface SweepRow {
  base: string;
  values: Record<string, string>;
  score: PlanScore;
  /** Is this the base plan's own setting? */
  own: boolean;
}

function combos(genes: (keyof Plan)[]): Partial<Plan>[] {
  let out: Partial<Plan>[] = [{}];
  for (const g of genes) {
    const next: Partial<Plan>[] = [];
    for (const partial of out) for (const v of GENES[g]) next.push({ ...partial, [g]: v });
    out = next;
  }
  return out;
}

export async function sweep(pool: Pool, world: World, genes: (keyof Plan)[], bases: Record<string, Plan>, seeds: number[]): Promise<SweepRow[]> {
  const jobs: { base: string; plan: Plan; values: Record<string, string>; own: boolean }[] = [];
  for (const [name, base] of Object.entries(bases)) {
    const seen = new Set<string>();
    for (const c of combos(genes)) {
      const plan = fitPlan({ ...base, ...c }, world.expansions);
      if (seen.has(planKey(plan))) continue; // a pack without the gene's goods folds values together
      seen.add(planKey(plan));
      const values = Object.fromEntries(genes.map((g) => [g, JSON.stringify(plan[g])]));
      jobs.push({ base: name, plan, values, own: genes.every((g) => JSON.stringify(plan[g]) === JSON.stringify(base[g])) });
    }
  }
  const scores = await Promise.all(jobs.map((j) => pool.run<PlanScore>({ kind: 'evaluate', plan: j.plan, world, seeds })));
  return jobs.map((j, i) => ({ base: j.base, values: j.values, score: scores[i]!, own: j.own }));
}
