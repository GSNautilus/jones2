/** The balance lab: plans, tuning, and that its players play real, legal, rule-following games. */
import { describe, expect, it } from 'vitest';
import { classic, classicDefaultGoals } from '@jones2/sim';
import { summarise } from '../src/lab/evaluate';
import { playGame, type GameSpec } from '../src/lab/game';
import { ARCHETYPES, BASE_PLAN, GENES, GENE_NAMES, fitPlan, mulberry, mutate, planKey, planLabel, randomPlan } from '../src/lab/plan';
import { geneEffects } from '../src/lab/search';
import { applyTuning } from '../src/lab/tuning';

const world = { townId: 'riverton', expansions: [] as string[], goals: classicDefaultGoals([]), maxWeeks: 60 };

function solo(plan = BASE_PLAN, seed = 1, record = false): ReturnType<typeof playGame> {
  return playGame({ seats: [{ id: 'p0', name: 'P', plan }], seed, ...world, record });
}

describe('plans', () => {
  it('labels a plan by what differs from the base', () => {
    expect(planLabel(BASE_PLAN)).toBe('base');
    expect(planLabel({ ...BASE_PLAN, vehicle: 'bicycle', fun: [] })).toBe('fun=none vehicle=bicycle');
  });

  it('drops choices the game has no pack for', () => {
    const p = { ...BASE_PLAN, vehicle: 'sports_car' as const, pet: 'cat' as const, fun: ['relax', 'pets', 'outings'] as typeof BASE_PLAN.fun };
    expect(fitPlan(p, [])).toMatchObject({ vehicle: 'none', pet: 'none', fun: ['relax'] });
    expect(fitPlan(p, ['wheels_whiskers', 'life_of_leisure'])).toMatchObject({ vehicle: 'sports_car', pet: 'cat', fun: ['relax', 'pets', 'outings'] });
  });

  it('draws random plans and mutations from the gene values', () => {
    const r = mulberry(3);
    for (let i = 0; i < 50; i++) {
      const p = randomPlan(r);
      for (const g of GENE_NAMES) if (g !== 'fun') expect(GENES[g] as readonly unknown[]).toContain(p[g]);
      const m = mutate(p, r);
      const changed = GENE_NAMES.filter((g) => JSON.stringify(p[g]) !== JSON.stringify(m[g]));
      expect(changed.length).toBeLessThanOrEqual(2);
    }
    expect(planKey(BASE_PLAN)).toBe(planKey({ ...BASE_PLAN }));
  });
});

describe('tuning', () => {
  it('patches a content number and refuses a path that does not exist', () => {
    const before = classic.EXPANSION_ITEMS.sports_car!.price;
    try {
      applyTuning({ 'EXPANSION_ITEMS.sports_car.price': 3000 });
      expect(classic.EXPANSION_ITEMS.sports_car!.price).toBe(3000);
    } finally {
      applyTuning({ 'EXPANSION_ITEMS.sports_car.price': before });
    }
    expect(() => applyTuning({ 'NOPE.x': 1 })).toThrow(/no content table/);
    expect(() => applyTuning({ 'EXPANSION_ITEMS.sports_car.nope': 1 })).toThrow(/no such path/);
    expect(() => applyTuning({ 'GOAL_MAX.x': 1 })).toThrow(/plain constant/);
  });
});

describe('lab games', () => {
  it('a solo game is deterministic, legal and won', () => {
    const a = solo();
    const b = solo();
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(a.seats.p0!.refused).toBe(0);
    expect(a.wonWeek).not.toBeNull();
    expect(a.wonWeek!).toBeLessThan(40);
  });

  it('players keep the core rules: they never starve and never fall behind on rent', () => {
    const r = mulberry(11);
    const games = [
      ...Object.entries(ARCHETYPES).flatMap(([name, plan]) => [1, 2, 3, 4].map((seed) => ({ name, plan, seed }))),
      ...Array.from({ length: 20 }, (_, i) => ({ name: `random${i}`, plan: randomPlan(r), seed: 100 + i })),
    ];
    for (const g of games) {
      const result = solo(g.plan, g.seed, true);
      const text = result.transcript!.join('\n');
      expect(text, `${g.name} seed ${g.seed} starved`).not.toMatch(/\[starvation\]/);
      expect(text, `${g.name} seed ${g.seed} owes rent`).not.toMatch(/back rent/);
      expect(result.seats.p0!.refused, `${g.name} seed ${g.seed}`).toBe(0);
    }
  });

  it('a 2-player game goes through the online merge and ends with one winner', () => {
    const spec: GameSpec = {
      seats: [
        { id: 's0', name: 'A', plan: BASE_PLAN },
        { id: 's1', name: 'B', plan: ARCHETYPES.student! },
      ],
      seed: 9,
      ...world,
      online: true,
    };
    const r = playGame(spec);
    expect(['s0', 's1']).toContain(r.winner);
    expect(r.seats.s0!.refused + r.seats.s1!.refused).toBe(0);
    expect(JSON.stringify(playGame(spec))).toBe(JSON.stringify(r));
  });

  it('records the week each expansion good is bought', () => {
    const r = playGame({
      seats: [{ id: 'p0', name: 'P', plan: { ...BASE_PLAN, vehicle: 'bicycle', vehicleMargin: 0 } }],
      seed: 1,
      ...world,
      expansions: ['wheels_whiskers'],
    });
    const bike = r.seats.p0!.bought.find((b) => b.item === 'bicycle');
    expect(bike?.week).toBeGreaterThanOrEqual(1);
    const score = summarise(BASE_PLAN, [r], world.maxWeeks);
    expect(score.bought.bicycle?.games).toBe(1);
  });
});

describe('gene effects', () => {
  it('averages scores per gene value, and per fun source on or off', () => {
    const mk = (vehicle: 'none' | 'bicycle', fun: typeof BASE_PLAN.fun, score: number) =>
      ({ ...summarise({ ...BASE_PLAN, vehicle, fun }, [], 60), games: 1, wins: 1, score });
    const effects = geneEffects([mk('none', ['relax'], 30), mk('bicycle', [], 20), mk('bicycle', ['relax'], 24)]);
    expect(effects.find((e) => e.gene === 'vehicle' && e.value === 'bicycle')!.meanScore).toBe(22);
    expect(effects.find((e) => e.gene === 'fun' && e.value === 'relax:on')!.meanScore).toBe(27);
    expect(effects.find((e) => e.gene === 'fun' && e.value === 'relax:off')!.meanScore).toBe(20);
  });
});
