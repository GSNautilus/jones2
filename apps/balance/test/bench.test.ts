/** The rules bench and the league: tunable constants, styles, table scoring, and small real runs. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { classicDefaultGoals } from '@jones2/sim';
import { BASE_PLAN, RIVAL_LIST, mulberry, randomPlan } from '@jones2/bots';
import { bench } from '../src/lab/bench';
import { currentValue, ruleConstants, tunedConstants } from '../src/lab/constants';
import type { World } from '../src/lab/evaluate';
import { playGame, type GameResult, type GameSpec } from '../src/lab/game';
import { league, tablePoints } from '../src/lab/league';
import { Pool } from '../src/lab/pool';
import { STYLES, shape, stylesFor } from '../src/lab/styles';
import { DEFAULT_WEIGHTS, compareRules, dealTables, factsOf, scoreRules, winShares, type GameFacts } from '../src/lab/tables';
import { applyTuning, withGoals } from '../src/lab/tuning';

const world: World = { townId: 'riverton', expansions: [], goals: classicDefaultGoals([]), maxWeeks: 60 };
const five = (seed: number, online?: boolean): GameSpec => ({
  seats: RIVAL_LIST.slice(1).map((r, i) => ({ id: `s${i}`, name: r.name, plan: r.plan })),
  seed,
  ...world,
  online,
});

describe('tuning every rule number', () => {
  it('reads the constants and refuses unknown names, text values and unknown goals', () => {
    expect(ruleConstants().LESSONS_PER_DEGREE).toBe(10);
    expect(ruleConstants().START_CASH).toBe(200);
    expect(tunedConstants({ LESSONS_PER_DEGREE: 8, 'goals.career': 80 })).toEqual({ LESSONS_PER_DEGREE: 8 });
    expect(() => tunedConstants({ LESSONS_PER_DEGRE: 8 })).toThrow(/no rule number/);
    expect(() => tunedConstants({ LESSONS_PER_DEGREE: '8' })).toThrow(/takes a number/);
    expect(withGoals(world.goals, { 'goals.career': 80 }).career).toBe(80);
    expect(() => withGoals(world.goals, { 'goals.fame': 80 })).toThrow(/no goal/);
    expect(currentValue('TOWNS.riverton.travelHourMultiplier', world.goals)).toBe(2);
    expect(currentValue('OUTINGS.nope.price', world.goals)).toBeNull();
    expect(() => applyTuning({ 'TOWNS.riverton.nope': 1 })).toThrow(/no such path/);
  });
});

describe('real games in the pool', () => {
  const pools: Pool[] = [];
  let plain: Pool;
  let rich: Pool;
  beforeAll(async () => {
    [plain, rich] = await Promise.all([Pool.create({}, 3), Pool.create({ START_CASH: 5000 }, 1)]);
    pools.push(plain, rich);
  }, 30000);
  afterAll(async () => {
    await Promise.all(pools.map((p) => p.close()));
  });

  it('a tuned constant changes the game, and only in its own pool', async () => {
    const spec = five(3, false);
    const [a, b] = await Promise.all([plain.run<GameResult>({ kind: 'game', spec }), rich.run<GameResult>({ kind: 'game', spec })]);
    expect(JSON.stringify(a)).toBe(JSON.stringify(playGame(spec)));
    expect(b.weeks).toBeLessThan(a.weeks);
  });

  it('one screen and the online merge give the same five-player game', async () => {
    const [a, b] = await Promise.all([true, false].map((online) => plain.run<GameResult>({ kind: 'game', spec: five(5, online) })));
    expect(b!.winner).toBe(a!.winner);
    expect(b!.track).toEqual(a!.track);
  });

  it('a small league returns ranked champions and puts the easy rivals last', async () => {
    const r = await league(plain, world, { players: 5, random: 6, population: 8, generations: 2, seatsPerPlan: 5, finalists: 4, finalGames: 40, rngSeed: 1, noExploits: true });
    expect(r.champions).toHaveLength(4);
    expect(r.champions.every((p) => !p.jobHop && !p.pawnCycle)).toBe(true);
    expect(r.rows.reduce((n, x) => n + x.wins, 0)).toBe(40);
    const share = (name: string) => r.rows.find((x) => x.name.startsWith(name))!.share;
    expect(share('champ1')).toBeGreaterThan(share('Penny'));
  }, 60000);
});

describe('styles', () => {
  it('bends any plan to its commitment, never with an exploit', () => {
    const r = mulberry(2);
    for (const style of STYLES) {
      for (let i = 0; i < 30; i++) {
        const p = shape(randomPlan(r), style, r);
        for (const [gene, values] of Object.entries(style.allowed)) expect(values as readonly unknown[]).toContain(p[gene as keyof typeof p]);
        for (const f of style.funMust ?? []) expect(p.fun).toContain(f);
        if (style.funMax) expect(p.fun.length).toBeLessThanOrEqual(style.funMax);
        expect(p.jobHop || p.pawnCycle).toBe(false);
      }
    }
  });

  it('offers the motorist only with cars in the game', () => {
    expect(stylesFor([]).some((s) => s.name === 'motorist')).toBe(false);
    expect(stylesFor(['wheels_whiskers'])).toHaveLength(STYLES.length);
  });
});

describe('tables', () => {
  const entries = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((name) => ({ name, plan: BASE_PLAN }));

  it('deals everyone in equally often, nobody twice at a table, the same way every time', () => {
    const specs = dealTables(entries, 5, 70, 1, world);
    const sat: Record<string, number> = {};
    for (const s of specs) {
      expect(new Set(s.seats.map((x) => x.name)).size).toBe(5);
      for (const x of s.seats) sat[x.name] = (sat[x.name] ?? 0) + 1;
    }
    expect(Object.values(sat)).toEqual(Array(7).fill(50));
    expect(JSON.stringify(dealTables(entries, 5, 70, 1, world))).toBe(JSON.stringify(specs));
  });

  it('reads upsets, lead changes and gaps off a game', () => {
    const seat = (progress: number, week: number) => ({ progress, firstMet: { money: week, happiness: 8, education: 9, career: 4 }, refused: 0, lapses: 0 });
    const g = {
      winner: 's1',
      weeks: 10,
      seats: { s0: seat(0.9, 5), s1: seat(1, 10), s2: seat(0.5, 5) },
      track: { s0: [0, 0.3, 0.5, 0.6, 0.9], s1: [0, 0.2, 0.4, 0.7, 1], s2: [0, 0.1, 0.2, 0.3, 0.5] },
    } as unknown as GameResult;
    const spec = { seats: entries.slice(0, 3).map((e, i) => ({ ...e, id: `s${i}` })) } as unknown as GameSpec;
    const f = factsOf(spec, g);
    expect(f).toMatchObject({ winner: 'b', winnerSeat: 1, upset: true, leadChanges: 1, firstGoal: 0.4, lastGoalKey: 'money' });
    expect(f.gap).toBeCloseTo(0.1);
    expect(f.behind).toBeCloseTo(0.3);
    expect(tablePoints(g, ['s0', 's1', 's2'])).toEqual({ s0: 1, s1: 2, s2: 0 });
  });

  const fact = (winner: string, over: Partial<GameFacts> = {}): GameFacts => ({
    names: ['a', 'b', 'c', 'd', 'e'], winner, winnerSeat: 0, weeks: 25, upset: false, leadChanges: 2, gap: 0.05, behind: 0.1, firstGoal: 0.5, lastGoalKey: null, refused: 0, lapses: 0, ...over,
  });

  it('scores shared wins above one style winning everything', () => {
    const one = Array.from({ length: 50 }, () => fact('a'));
    const all = Array.from({ length: 50 }, (_, i) => fact('abcde'[i % 5]!));
    expect(scoreRules(one, 25).liveStyles).toBeCloseTo(1);
    expect(scoreRules(all, 25).liveStyles).toBeCloseTo(5);
    expect(winShares(all).a).toMatchObject({ seats: 50, wins: 10, share: 0.2 });
    const c = compareRules(one, all, 25, DEFAULT_WEIGHTS);
    expect(c.diff).toBeCloseTo(30);
    expect(compareRules(one, one, 25, DEFAULT_WEIGHTS)).toEqual({ diff: 0, se: 0 });
  });

  it('marks down a game twice too long or decided at halfway', () => {
    const base = scoreRules([fact('a', { upset: true }), fact('b')], 25).parts;
    expect(base).toMatchObject({ comeback: 1, length: 1 });
    expect(scoreRules([fact('a'), fact('b')], 25).parts.comeback).toBe(0);
    expect(scoreRules([fact('a', { weeks: 50 })], 25).parts.length).toBe(0);
  });
});

describe('the bench', () => {
  it('refuses a mistyped rule before playing anything', async () => {
    await expect(bench({ knobs: { LESSONS_PER_DEGRE: [8] }, packs: ['wheels_whiskers'] }, { rounds: 0 })).rejects.toThrow(/no such rule/);
  });
});
