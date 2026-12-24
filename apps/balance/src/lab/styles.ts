/**
 * Playing styles: each is a commitment a person might make ("I study first", "I work all week"),
 * written as the plan values it allows. Everything a style leaves open is tuned for the rules in
 * play (`tuneStyles`), so a rule change is judged with players who have adapted to it. The
 * commitments exclude one another, so two styles winning means two different ways to play win.
 */
import { ARCHETYPES, BASE_PLAN, FUN_SOURCES, RIVAL_LIST, cross, fitPlan, mulberry, mutate, planKey, randomPlan, type FunSource, type Plan } from '@jones2/bots';
import type { PlanScore, World } from './evaluate';
import type { Pool } from './pool';

type Allowed = { [K in Exclude<keyof Plan, 'fun'>]?: readonly Plan[K][] };

export interface Style {
  name: string;
  blurb: string;
  /** Only with this expansion. */
  pack?: string;
  allowed: Allowed;
  /** Fun sources it must use, and how many at most. */
  funMust?: readonly FunSource[];
  funMax?: number;
}

export const STYLES: readonly Style[] = [
  { name: 'scholar', blurb: 'studies first, and past the goal', allowed: { studyWeeks: [60], extraDegrees: [2, 4], workSessions: [3, 4] } },
  { name: 'worker', blurb: 'works long weeks, studies in what is left', allowed: { studyWeeks: [0], extraDegrees: [0], workSessions: [6, 8], stocks: ['none'] } },
  { name: 'climber', blurb: 'takes the job that builds the most career', allowed: { jobAim: ['career'], raises: [true], studyWeeks: [8, 16], extraDegrees: [0, 1], workSessions: [4, 5], stocks: ['none'] } },
  { name: 'investor', blurb: 'puts spare cash in the market', allowed: { stocks: ['t_bills', 'blue_chip', 'gold', 'penny_stocks'], funFloor: [800, 2000], studyWeeks: [8, 16, 30], extraDegrees: [0, 1], workSessions: [5, 6] } },
  { name: 'socialite', blurb: 'fun every week, spends to the floor', allowed: { funFloor: [100], studyWeeks: [0, 8], extraDegrees: [0], workSessions: [3, 4, 5], stocks: ['none'] }, funMust: ['relax', 'tickets', 'monolith', 'lottery', 'suits', 'outings'] },
  { name: 'homebody', blurb: 'fridge, simple pleasures, no luxuries', allowed: { food: ['fridge'], vehicle: ['none'], pet: ['none'], housing: ['lowcost'], stocks: ['none'], studyWeeks: [16, 30], extraDegrees: [0, 1], workSessions: [4, 5] }, funMust: ['relax'], funMax: 3 },
  { name: 'motorist', blurb: 'buys a car, then a pet', pack: 'wheels_whiskers', allowed: { vehicle: ['used_car', 'sports_car'], pet: ['cat', 'dog', 'owl', 'dragon'], studyWeeks: [8, 16, 30], extraDegrees: [0, 1], workSessions: [4, 5, 6], stocks: ['none'] } },
];

export function stylesFor(expansions: readonly string[]): Style[] {
  return STYLES.filter((s) => !s.pack || expansions.includes(s.pack));
}

/** Bend a plan to a style: every value outside the commitment is redrawn from what it allows. */
export function shape(plan: Plan, style: Style, r: () => number): Plan {
  // The exploit probes are not a way anyone plays.
  const out = { ...plan, fun: [...plan.fun], jobHop: false, pawnCycle: false } as Plan;
  for (const [gene, values] of Object.entries(style.allowed) as [keyof Allowed, readonly unknown[]][]) {
    if (!values.includes(out[gene])) (out as unknown as Record<string, unknown>)[gene] = values[Math.floor(r() * values.length)];
  }
  const must = style.funMust ?? [];
  let fun = FUN_SOURCES.filter((f) => must.includes(f) || out.fun.includes(f));
  while (style.funMax !== undefined && fun.length > style.funMax) {
    const spare = fun.filter((f) => !must.includes(f));
    const drop = spare[Math.floor(r() * spare.length)];
    fun = fun.filter((f) => f !== drop);
  }
  out.fun = fun;
  return out;
}

export interface TuneOptions {
  /** Random plans per style in the first round, then generations of children from the best. */
  random: number;
  generations: number;
  children: number;
  seeds: number[];
  /** The best few are re-played on these before one is picked, so a lucky plan is not mistaken for a good one. */
  pickSeeds: number[];
  rngSeed: number;
  /** Plans to start each style from (what it played under other rules). Left out, a full cold start. */
  start?: Record<string, Plan[]>;
}

export interface TunedStyle {
  style: Style;
  best: PlanScore;
  /** The best few plans, best first. */
  top: Plan[];
}

/** The fastest plan found for every style under these rules, alone (rivals hardly touch each other). */
export async function tuneStyles(pool: Pool, world: World, o: TuneOptions): Promise<TunedStyle[]> {
  return Promise.all(
    stylesFor(world.expansions).map(async (style, index) => {
      const r = mulberry(o.rngSeed * 101 + index);
      const seen = new Map<string, PlanScore>();
      const evalAll = async (plans: Plan[]) => {
        const fresh = new Map(plans.map((p) => fitPlan(shape(p, style, r), world.expansions)).map((p) => [planKey(p), p]));
        for (const k of [...fresh.keys()]) if (seen.has(k)) fresh.delete(k);
        const scores = await Promise.all([...fresh.values()].map((plan) => pool.run<PlanScore>({ kind: 'evaluate', plan, world, seeds: o.seeds })));
        for (const s of scores) seen.set(planKey(s.plan), s);
      };
      const top = () => [...seen.values()].sort((a, b) => a.score - b.score).slice(0, 6);
      const start = o.start?.[style.name] ?? [BASE_PLAN, ...Object.values(ARCHETYPES), ...RIVAL_LIST.map((x) => x.plan)];
      await evalAll([...start, ...Array.from({ length: o.random }, () => randomPlan(r))]);
      for (let g = 0; g < o.generations; g++) {
        const parents = top();
        const pickOne = () => parents[Math.floor(r() * parents.length)]!.plan;
        await evalAll(Array.from({ length: o.children }, () => (r() < 0.3 ? mutate(cross(pickOne(), pickOne(), r), r) : mutate(pickOne(), r))));
      }
      const finals = await Promise.all(top().map((s) => pool.run<PlanScore>({ kind: 'evaluate', plan: s.plan, world, seeds: o.pickSeeds })));
      finals.sort((a, b) => a.score - b.score);
      return { style, best: finals[0]!, top: finals.map((s) => s.plan) };
    }),
  );
}
