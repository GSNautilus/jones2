/**
 * The league: the best strategies for games with company. A population of plans sits down at
 * five-seat tables, earns points for where it finishes, and breeds; the finalists then play a long
 * series on fresh seeds against each other and the game's computer rivals.
 */
import { ARCHETYPES, BASE_PLAN, GENE_NAMES, RIVAL_LIST, cross, fitPlan, mulberry, mutate, planKey, randomPlan, type Plan } from '@jones2/bots';
import type { PlanScore, World } from './evaluate';
import type { GameResult } from './game';
import type { Pool } from './pool';
import { dealTables, factsOf, winShares, type Entry, type GameFacts } from './tables';

export interface LeagueOptions {
  players: number;
  /** Random plans tried alone first; the best `population` start the league. */
  random: number;
  population: number;
  generations: number;
  /** Games each plan plays per generation. */
  seatsPerPlan: number;
  finalists: number;
  finalGames: number;
  rngSeed: number;
  /** Leave out the two exploit probes (job hopping, pawn and rebuy). */
  noExploits?: boolean;
  onProgress?: (msg: string) => void;
}

export interface LeagueRow {
  name: string;
  plan: Plan;
  seats: number;
  wins: number;
  share: number;
}

export interface LeagueResult {
  rows: LeagueRow[];
  /** The finalists' plans, best first. */
  champions: Plan[];
  /** For each gene, the value most finalists settled on and how many did. */
  consensus: { gene: string; value: string; count: number; of: number }[];
  games: number;
  facts: GameFacts[];
}

/** 4 points for the win down to 0 for last place, by progress when the game ended. */
export function tablePoints(g: GameResult, ids: string[]): Record<string, number> {
  const score = (id: string) => g.seats[id]!.progress + (g.winner === id ? 1 : 0);
  return Object.fromEntries(ids.map((id) => [id, ids.filter((o) => score(o) < score(id)).length + ids.filter((o) => o !== id && score(o) === score(id)).length / 2]));
}

export async function league(pool: Pool, world: World, o: LeagueOptions): Promise<LeagueResult> {
  const r = mulberry(o.rngSeed);
  const clean = (p: Plan) => fitPlan(o.noExploits ? { ...p, jobHop: false, pawnCycle: false } : p, world.expansions);
  const unique = (plans: Plan[]) => [...new Map(plans.map(clean).map((p) => [planKey(p), p])).values()];

  const starters = unique([BASE_PLAN, ...Object.values(ARCHETYPES), ...RIVAL_LIST.map((x) => x.plan), ...Array.from({ length: o.random }, () => randomPlan(r))]);
  o.onProgress?.(`trying ${starters.length} plans alone`);
  const seeds = [1, 2, 3, 4, 5, 6];
  const solo = await Promise.all(starters.map((plan) => pool.run<PlanScore>({ kind: 'evaluate', plan, world, seeds })));
  let population = solo.sort((a, b) => a.score - b.score).slice(0, o.population).map((s) => s.plan);

  const table = new Map<string, { plan: Plan; points: number; seats: number }>();
  let games = 0;
  for (let g = 0; g < o.generations; g++) {
    const specs = dealTables(population.map((plan) => ({ name: planKey(plan), plan })), o.players, Math.ceil((population.length * o.seatsPerPlan) / o.players), 20000 + g * 1000, world);
    const results = await Promise.all(specs.map((spec) => pool.run<GameResult>({ kind: 'game', spec })));
    games += specs.length;
    results.forEach((res, i) => {
      const pts = tablePoints(res, specs[i]!.seats.map((s) => s.id));
      for (const s of specs[i]!.seats) {
        const row = table.get(s.name) ?? { plan: s.plan, points: 0, seats: 0 };
        row.points += pts[s.id]!;
        row.seats++;
        table.set(s.name, row);
      }
    });
    // Points are earned against this generation's company, so only plans still in it are ranked.
    const ranked = population.map((p) => table.get(planKey(p))!).sort((a, b) => b.points / b.seats - a.points / a.seats);
    o.onProgress?.(`generation ${g + 1}/${o.generations}: best plan averages ${(ranked[0]!.points / ranked[0]!.seats).toFixed(2)} of ${o.players - 1} points`);
    const keep = ranked.slice(0, Math.max(o.finalists, Math.ceil(o.population / 3))).map((x) => x.plan);
    if (g === o.generations - 1) {
      population = keep;
      break;
    }
    // Survivors start level next time: the company has got harder.
    table.clear();
    const kids: Plan[] = [];
    while (unique([...keep, ...kids]).length < o.population && kids.length < o.population * 6) {
      const pickOne = () => keep[Math.floor(r() * keep.length)]!;
      kids.push(r() < 0.35 ? mutate(cross(pickOne(), pickOne(), r), r) : mutate(pickOne(), r));
    }
    population = unique([...keep, ...kids]);
  }

  const finalists: Entry[] = population.slice(0, o.finalists).map((plan, i) => ({ name: `f${i}`, plan }));
  const rivals: Entry[] = RIVAL_LIST.map((x) => ({ name: `${x.name} (${x.level})`, plan: clean(x.plan) }));
  o.onProgress?.(`final: ${finalists.length} plans and the ${rivals.length} computer rivals, ${o.finalGames} games`);
  const specs = dealTables([...finalists, ...rivals], o.players, o.finalGames, 90000, world);
  const results = await Promise.all(specs.map((spec) => pool.run<GameResult>({ kind: 'game', spec })));
  games += specs.length;
  const facts = results.map((res, i) => factsOf(specs[i]!, res));
  const shares = winShares(facts);
  const order = [...finalists].sort((a, b) => shares[b.name]!.share - shares[a.name]!.share);
  const rename = new Map(order.map((e, i) => [e.name, `champ${i + 1}`]));
  const rows = [...order, ...rivals]
    .map((e) => ({ name: rename.get(e.name) ?? e.name, plan: e.plan, ...shares[e.name]! }))
    .sort((a, b) => b.share - a.share);
  const consensus = GENE_NAMES.map((gene) => {
    const counts = new Map<string, number>();
    for (const e of finalists) {
      const v = e.plan[gene];
      const key = Array.isArray(v) ? v.join('+') || 'none' : String(v);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const [value, count] = [...counts].sort((a, b) => b[1] - a[1])[0]!;
    return { gene, value, count, of: finalists.length };
  });
  return { rows, champions: order.map((e) => e.plan), consensus, games, facts };
}
