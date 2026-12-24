/**
 * A plan: the choices a lab player makes, as plain data. Every lab player follows the core rules
 * (eat, pay rent, keep clothes for the job, hold a job, pay a loan before it defaults); the plan
 * decides everything else. The search varies plans; a sweep varies one gene of a plan.
 */

/** Degree orders that respect the prerequisites. A plan takes the first N. */
export const DEGREE_PATHS: Record<string, readonly string[]> = {
  business: ['junior_college', 'business_admin', 'academic', 'trade_school', 'pre_engineering', 'engineering', 'electronics', 'graduate_school', 'post_doctoral', 'research', 'publishing'],
  engineering: ['trade_school', 'pre_engineering', 'engineering', 'junior_college', 'business_admin', 'electronics', 'academic', 'graduate_school', 'post_doctoral', 'research', 'publishing'],
  academic: ['junior_college', 'academic', 'graduate_school', 'post_doctoral', 'research', 'publishing', 'business_admin', 'trade_school', 'pre_engineering', 'engineering', 'electronics'],
  trade: ['trade_school', 'electronics', 'junior_college', 'pre_engineering', 'business_admin', 'engineering', 'academic', 'graduate_school', 'post_doctoral', 'research', 'publishing'],
};

/** Ways to buy happiness. Each is a switch; the player picks the best value among those switched on. */
export const FUN_SOURCES = ['relax', 'tickets', 'monolith', 'lottery', 'suits', 'outings', 'appliances', 'pets', 'loan'] as const;
export type FunSource = (typeof FUN_SOURCES)[number];

export interface Plan {
  /** Which degree order. */
  degreePath: string;
  /** Degrees beyond what the education goal needs (better jobs, higher dependability cap). */
  extraDegrees: number;
  /** Study takes priority over extra work in these first weeks; afterwards it fills spare hours. */
  studyWeeks: number;
  /** Work sessions done each week before anything optional. */
  workSessions: number;
  /** Pick jobs by listed wage, or by how high their dependability can climb (the career goal). */
  jobAim: 'wage' | 'career';
  raises: boolean;
  /** Fast food every week, or a fridge and fresh food once affordable. */
  food: 'fast' | 'fridge';
  /** Move to the Security Apartments once cash allows. */
  housing: 'lowcost' | 'security';
  /** Switched-on happiness sources. */
  fun: FunSource[];
  /** Cash kept back when buying happiness. */
  funFloor: number;
  /** Wheels & Whiskers vehicle to buy, and the spare cash wanted beyond its price first. */
  vehicle: 'none' | 'skateboard' | 'bicycle' | 'used_car' | 'sports_car';
  vehicleMargin: number;
  /** Wheels & Whiskers pet to buy (with the 'pets' fun source it buys the best affordable). */
  pet: 'none' | 'goldfish' | 'cat' | 'dog' | 'clownfish' | 'owl' | 'dragon';
  /** Where spare cash goes: kept, or a stock. */
  stocks: 'none' | 't_bills' | 'blue_chip' | 'gold' | 'penny_stocks';
  /** Exploit probe: switch between two jobs every week for the new-job happiness and experience. */
  jobHop: boolean;
  /** Exploit probe: pawn an owned appliance so buying it again pays the first-purchase happiness. */
  pawnCycle: boolean;
}

/** Every gene and the values the search and sweeps try. */
export const GENES: { [K in keyof Plan]: readonly Plan[K][] } = {
  degreePath: Object.keys(DEGREE_PATHS),
  extraDegrees: [0, 1, 2, 4],
  studyWeeks: [0, 8, 16, 30, 60],
  workSessions: [3, 4, 5, 6, 8],
  jobAim: ['wage', 'career'],
  raises: [true, false],
  food: ['fast', 'fridge'],
  housing: ['lowcost', 'security'],
  fun: [[], ['relax'], ['relax', 'tickets'], ['relax', 'tickets', 'appliances'], ['relax', 'tickets', 'monolith', 'lottery', 'appliances'], [...FUN_SOURCES]],
  funFloor: [100, 300, 800, 2000],
  vehicle: ['none', 'skateboard', 'bicycle', 'used_car', 'sports_car'],
  vehicleMargin: [0, 500, 2000, 5000],
  pet: ['none', 'goldfish', 'cat', 'dog', 'owl', 'dragon'],
  stocks: ['none', 't_bills', 'blue_chip', 'gold', 'penny_stocks'],
  jobHop: [false, true],
  pawnCycle: [false, true],
};

export const GENE_NAMES = Object.keys(GENES) as (keyof Plan)[];

/** A sensible all-rounder: the starting point for sweeps. */
export const BASE_PLAN: Plan = {
  degreePath: 'business',
  extraDegrees: 1,
  studyWeeks: 16,
  workSessions: 4,
  jobAim: 'wage',
  raises: true,
  food: 'fast',
  housing: 'lowcost',
  fun: ['relax', 'tickets', 'appliances'],
  funFloor: 300,
  vehicle: 'none',
  vehicleMargin: 500,
  pet: 'none',
  stocks: 'none',
  jobHop: false,
  pawnCycle: false,
};

/**
 * Archetypes: human-like plans the tournaments seat beside the search's winners. Each still
 * follows the core rules.
 */
export const ARCHETYPES: Record<string, Plan> = {
  grinder: { ...BASE_PLAN, extraDegrees: 0, studyWeeks: 0, workSessions: 8, fun: ['relax'], funFloor: 800 },
  student: { ...BASE_PLAN, extraDegrees: 2, studyWeeks: 30, workSessions: 3 },
  shopper: { ...BASE_PLAN, extraDegrees: 0, studyWeeks: 0, workSessions: 5, fun: ['relax', 'tickets', 'monolith', 'lottery', 'suits', 'appliances'], funFloor: 100 },
  engineer: { ...BASE_PLAN, degreePath: 'engineering', extraDegrees: 2, studyWeeks: 30, jobAim: 'wage' },
  careerist: { ...BASE_PLAN, jobAim: 'career', workSessions: 6, extraDegrees: 1 },
  varied: { ...BASE_PLAN, fun: [...FUN_SOURCES], funFloor: 150, workSessions: 5 },
};

/** Drop choices the game's packs do not allow. */
export function fitPlan(plan: Plan, expansions: readonly string[]): Plan {
  const ww = expansions.includes('wheels_whiskers');
  const lol = expansions.includes('life_of_leisure');
  return {
    ...plan,
    vehicle: ww ? plan.vehicle : 'none',
    pet: ww ? plan.pet : 'none',
    fun: plan.fun.filter((f) => (f === 'pets' ? ww : f === 'outings' ? lol : true)),
  };
}

/** A short, stable label: only the genes that differ from the base plan. */
export function planLabel(plan: Plan): string {
  const parts: string[] = [];
  for (const g of GENE_NAMES) {
    const v = plan[g];
    const b = BASE_PLAN[g];
    if (JSON.stringify(v) === JSON.stringify(b)) continue;
    parts.push(`${g}=${Array.isArray(v) ? (v.length ? v.join('+') : 'none') : String(v)}`);
  }
  return parts.length ? parts.join(' ') : 'base';
}

export function planKey(plan: Plan): string {
  return JSON.stringify(GENE_NAMES.map((g) => plan[g]));
}

type Rand = () => number;

function pick<T>(r: Rand, xs: readonly T[]): T {
  return xs[Math.floor(r() * xs.length)]!;
}

/** A random plan. Fun sources are switched on one by one, not only from the preset lists. */
export function randomPlan(r: Rand): Plan {
  const p = {} as Record<string, unknown>;
  for (const g of GENE_NAMES) p[g] = pick(r, GENES[g] as readonly unknown[]);
  p.fun = FUN_SOURCES.filter(() => r() < 0.5);
  return p as unknown as Plan;
}

/** Change one or two genes. */
export function mutate(plan: Plan, r: Rand): Plan {
  const next: Plan = { ...plan, fun: [...plan.fun] };
  const n = r() < 0.6 ? 1 : 2;
  for (let i = 0; i < n; i++) {
    const g = pick(r, GENE_NAMES);
    if (g === 'fun') {
      const f = pick(r, FUN_SOURCES);
      next.fun = next.fun.includes(f) ? next.fun.filter((x) => x !== f) : FUN_SOURCES.filter((x) => x === f || next.fun.includes(x));
    } else (next as unknown as Record<string, unknown>)[g] = pick(r, GENES[g] as readonly unknown[]);
  }
  return next;
}

/** Mix two plans gene by gene. */
export function cross(a: Plan, b: Plan, r: Rand): Plan {
  const out = {} as Record<string, unknown>;
  for (const g of GENE_NAMES) out[g] = r() < 0.5 ? a[g] : b[g];
  return out as unknown as Plan;
}

export function mulberry(seed: number): Rand {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
