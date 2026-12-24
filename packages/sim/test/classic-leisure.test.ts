/**
 * Life of Leisure (DESIGN decision log 2026-10-14): the Cinema, Stadium, Theme Park, Park and
 * Lookout, and the variety rule. Happiness is doubled; a repeatable source pays full / half / 0
 * by how fresh its kind is, once per turn per kind; a kind left alone two whole weeks gets a step back.
 */
import { describe, expect, it } from 'vitest';
import { availableActions, classicDefaultGoals, classicHappinessGoalMax, cp, describeAction, placeFaces, type Action, type GameState } from '../src';
import { endAll, feed, fullShelf, game, must, teleport } from './classic-helpers';

const LOL = { expansions: ['life_of_leisure'] };

function at(s: GameState, node: string, cash = 5000): GameState {
  const next = teleport(s, 'a', node);
  next.players.a!.cash = cash;
  return next;
}

/** Do an action at a node and return the happiness it earned. */
function gain(s: GameState, node: string, action: Action): { s: GameState; happy: number } {
  const start = at(s, node, Math.max(s.players.a!.cash, 5000));
  const before = start.players.a!.happiness;
  const next = must(start, 'a', action);
  return { s: next, happy: next.players.a!.happiness - before };
}

/** End the week for everyone, fed so starvation does not cost happiness. */
function nextWeek(s: GameState): GameState {
  let next = s;
  for (const id of next.playerOrder) next = feed(next, id);
  return endAll(next);
}

const MATINEE: Action = { type: 'activity', activityId: 'matinee' };
const VIEW: Action = { type: 'activity', activityId: 'view' };
const outings = (s: GameState) =>
  availableActions(s, 'a')
    .filter((o) => o.action.type === 'activity')
    .map((o) => (o.action as { activityId: string }).activityId);

describe('Life of Leisure: the buildings', () => {
  it('keeps the five buildings shut without the pack', () => {
    for (const node of ['cinema', 'stadium', 'theme_park', 'park', 'lookout']) {
      const s = at(game(), node);
      expect(outings(s)).toEqual([]);
      const r = describeAction(s, 'a', MATINEE);
      expect(r.enabled).toBe(false);
    }
    expect(describeAction(at(game(), 'cinema'), 'a', MATINEE).reason).toBe('Closed');
  });

  it('opens them with the pack, each with its decided options', () => {
    const s = game(LOL);
    expect(outings(at(s, 'cinema'))).toEqual(['matinee', 'evening_show']);
    expect(outings(at(s, 'stadium'))).toEqual(['bleachers', 'box_seats']);
    expect(outings(at(s, 'theme_park'))).toEqual(['day_pass', 'fast_pass']);
    expect(outings(at(s, 'park'))).toEqual(['stroll', 'picnic']);
    expect(outings(at(s, 'lookout'))).toEqual(['view']);
  });

  it('charges the price (economy-indexed) and the hours, and pays doubled happiness', () => {
    const s = at(game(LOL), 'theme_park');
    const o = describeAction(s, 'a', { type: 'activity', activityId: 'fast_pass' });
    expect(o.minutes).toBe(5 * 60);
    expect(o.cost).toBe(Math.max(1, Math.round(180 * s.classic!.index)));
    const p0 = s.players.a!;
    const next = must(s, 'a', { type: 'activity', activityId: 'fast_pass' });
    const p = next.players.a!;
    expect(p.cash).toBe(p0.cash - o.cost);
    expect(p.minutesLeft).toBe(p0.minutesLeft - 5 * 60);
    expect(p.happiness - p0.happiness).toBe(14);
  });

  it('sells each outing only at its own building', () => {
    const r = describeAction(at(game(LOL), 'stadium'), 'a', MATINEE);
    expect(r.enabled).toBe(false);
    expect(r.reason).toBe('Cinema only');
  });

  it('a park outing raises Relaxation like a Relax at home', () => {
    const s = at(game(LOL), 'park');
    const before = cp(s.players.a!).relaxation;
    const next = must(s, 'a', { type: 'activity', activityId: 'stroll' });
    expect(cp(next.players.a!).relaxation).toBe(before + 3);
    expect(next.players.a!.happiness - s.players.a!.happiness).toBe(4);
  });

  it('the free lookout costs only the hour', () => {
    const s = at(game(LOL), 'lookout', 0);
    const r = gain(s, 'lookout', VIEW);
    expect(r.happy).toBe(8);
    expect(describeAction(s, 'a', VIEW).cost).toBe(0);
  });

  it('defaults the happiness goal to 150 and allows up to 200 with the pack', () => {
    expect(classicDefaultGoals(['life_of_leisure']).happiness).toBe(150);
    expect(classicDefaultGoals([]).happiness).toBe(50);
    expect(classicDefaultGoals(['wheels_whiskers'])).toEqual({ money: 50, happiness: 50, education: 50, career: 50 });
    expect(classicHappinessGoalMax(['life_of_leisure'])).toBe(200);
    expect(classicHappinessGoalMax(undefined)).toBe(100);
  });
});

describe('Life of Leisure: the variety rule', () => {
  it('pays full, half, then nothing on repeated weeks, and smiles accordingly', () => {
    let s = game(LOL);
    const paid: number[] = [];
    const faces: (string | undefined)[] = [];
    for (let w = 0; w < 4; w++) {
      faces.push(describeAction(at(s, 'cinema'), 'a', MATINEE).face);
      const r = gain(s, 'cinema', MATINEE);
      paid.push(r.happy);
      s = nextWeek(r.s);
    }
    expect(paid).toEqual([6, 3, 0, 0]);
    expect(faces).toEqual(['smile', 'meh', 'frown', 'frown']);
  });

  it('gets a step back for every two whole weeks a kind is left alone', () => {
    let s = game(LOL);
    s = gain(s, 'cinema', MATINEE).s;
    s = nextWeek(s);
    s = gain(s, 'cinema', MATINEE).s; // half; now spent
    expect(cp(s.players.a!).variety).toEqual({ films: 2 });
    s = nextWeek(s); // the week it was used is not a week left alone
    s = nextWeek(s); // one week alone: not yet
    expect(cp(s.players.a!).variety).toEqual({ films: 2 });
    expect(describeAction(at(s, 'cinema'), 'a', MATINEE).face).toBe('frown');
    s = nextWeek(s); // two weeks alone: a step back
    expect(cp(s.players.a!).variety).toEqual({ films: 1 });
    expect(describeAction(at(s, 'cinema'), 'a', MATINEE).face).toBe('meh');
    s = nextWeek(s);
    expect(cp(s.players.a!).variety).toEqual({ films: 1 });
    s = nextWeek(s); // two more: fresh again
    expect(cp(s.players.a!).variety).toEqual({});
    expect(gain(s, 'cinema', MATINEE).happy).toBe(6);
  });

  it('pays in full about once every three weeks when a kind is used as soon as it is fresh', () => {
    let s = game(LOL);
    const paid: number[] = [];
    for (let w = 0; w < 7; w++) {
      const fresh = describeAction(at(s, 'lookout'), 'a', VIEW).face === 'smile';
      if (fresh) {
        const r = gain(s, 'lookout', VIEW);
        paid.push(r.happy);
        s = r.s;
      } else paid.push(0);
      s = nextWeek(s);
    }
    expect(paid).toEqual([8, 0, 0, 8, 0, 0, 8]);
  });

  it('starts the two weeks again when a worn kind is used', () => {
    let s = gain(game(LOL), 'cinema', MATINEE).s; // worn 1
    s = nextWeek(s); // used: count 0
    s = nextWeek(s); // one week alone
    s = gain(s, 'cinema', MATINEE).s; // half, worn 2: the count restarts
    s = nextWeek(s);
    s = nextWeek(s); // one week alone
    expect(cp(s.players.a!).variety).toEqual({ films: 2 });
    s = nextWeek(s);
    expect(cp(s.players.a!).variety).toEqual({ films: 1 });
  });

  it('wears per kind, not per item: the evening show is as stale as the matinee', () => {
    let s = game(LOL);
    s = nextWeek(gain(s, 'cinema', MATINEE).s);
    expect(gain(s, 'cinema', { type: 'activity', activityId: 'evening_show' }).happy).toBe(4);
  });

  it('pays one option per kind per turn', () => {
    let s = gain(game(LOL), 'cinema', MATINEE).s;
    const again = gain(s, 'cinema', { type: 'activity', activityId: 'evening_show' });
    expect(again.happy).toBe(0);
    expect(describeAction(at(s, 'cinema'), 'a', MATINEE).face).toBe('frown');
    // The second use neither paid nor wore further.
    expect(cp(again.s.players.a!).variety).toEqual({ films: 1 });
    // Another kind still pays in full.
    expect(gain(again.s, 'lookout', VIEW).happy).toBe(8);
  });

  it('puts Baseball Tickets with the Stadium, and Theatre and Concert under one "shows"', () => {
    let s = fullShelf(game(LOL), 'a');
    s = gain(s, 'stadium', { type: 'activity', activityId: 'bleachers' }).s;
    expect(gain(s, 'zmart', { type: 'buyItem', itemId: 'baseball_tickets' }).happy).toBe(0);
    const theatre = gain(s, 'zmart', { type: 'buyItem', itemId: 'theatre_tickets' });
    expect(theatre.happy).toBe(4);
    expect(gain(theatre.s, 'zmart', { type: 'buyItem', itemId: 'concert_tickets' }).happy).toBe(0);
  });

  it('wears relaxing at home too, but the Relaxation stat still rises', () => {
    let s = game(LOL);
    const relax: Action = { type: 'relax', minutes: 360 };
    const paid: number[] = [];
    for (let w = 0; w < 3; w++) {
      const before = cp(s.players.a!).relaxation;
      const r = gain(s, cp(s.players.a!).housing, relax);
      paid.push(r.happy);
      expect(cp(r.s.players.a!).relaxation).toBeGreaterThan(before);
      s = nextWeek(r.s);
    }
    expect(paid).toEqual([4, 2, 0]);
  });

  it('covers Monolith, groceries and the lottery', () => {
    let s = game(LOL);
    const shake = gain(s, 'monolith', { type: 'buyFood', foodId: 'shakes' });
    expect(shake.happy).toBe(4);
    // Food and drink at Monolith are one kind: the burger after the shake pays nothing this turn.
    expect(gain(shake.s, 'monolith', { type: 'buyFood', foodId: 'astro_chicken' }).happy).toBe(0);
    expect(gain(s, 'blacks_market', { type: 'buyFood', foodId: 'fresh_food_2_weeks' }).happy).toBe(4);
    expect(gain(s, 'blacks_market', { type: 'lottery' }).happy).toBe(4);
  });

  it('pays nothing for a new job, a raise, a degree or a loan; the base game still does', () => {
    for (const [over, job, raise, degree, loan] of [[LOL, 0, 0, 0, 0], [{}, 3, 3, 5, 5]] as const) {
      const s = game(over);
      expect(gain(s, 'employment', { type: 'apply', jobId: 'monolith_cook' }).happy).toBe(job);
      const asking = at(s, 'employment');
      Object.assign(asking.players.a!.classic!, { jobId: 'monolith_cook', wage: 1, dependability: 60 });
      const raised = gain(asking, 'employment', { type: 'raise' });
      expect(cp(raised.s.players.a!).wage).toBeGreaterThan(1);
      expect(raised.happy).toBe(raise);
      const studying = at(s, 'university');
      const c = studying.players.a!.classic!;
      c.enrolled = ['junior_college'];
      c.lessons = { junior_college: 9 };
      const graduated = gain(studying, 'university', { type: 'class', degreeId: 'junior_college' });
      expect(cp(graduated.s.players.a!).degrees).toEqual(['junior_college']);
      expect(graduated.happy).toBe(degree);
      s.players.a!.classic!.jobId = 'monolith_cook';
      s.players.a!.classic!.wage = 6;
      expect(applyLoanHappiness(s)).toBe(loan);
    }
  });

  it('doubles one-time sources and penalties, which never wear', () => {
    const s = game(LOL);
    // A first-owned item: +3 classic, doubled, and no kind is worn.
    expect(gain(s, 'socket_city', { type: 'buyItem', itemId: 'hot_tub' }).happy).toBe(6);
    expect(cp(s.players.a!).variety).toEqual({});
    // Starvation: -2 classic, doubled.
    const hungry = game(LOL);
    hungry.players.a!.happiness = 50;
    const card = cp(endAll(hungry).players.a!).weekStart.find((x) => x.step === 'starvation');
    expect(card?.deltas.find((x) => x.stat === 'happiness')?.amount).toBe(-4);
  });

  it('shows the building\'s kinds and smileys in the map tooltip data', () => {
    let s = game(LOL);
    const a = s.players.a!;
    expect(placeFaces(a, 'blacks_market').map((x) => [x.kind, x.face])).toEqual([
      ['groceries', 'smile'],
      ['gambling', 'smile'],
    ]);
    expect(placeFaces(a, 'security_apts')).toEqual([]); // not their home
    expect(placeFaces(a, cp(a).housing).map((x) => x.kind)).toEqual(['home']);
    s = gain(s, 'lookout', VIEW).s;
    expect(placeFaces(s.players.a!, 'lookout')[0]!.face).toBe('frown');
    expect(placeFaces(game().players.a!, 'lookout')).toEqual([]);
  });

  it('does not touch a game without the pack', () => {
    const s = game();
    expect(cp(s.players.a!).variety).toBeUndefined();
    expect(gain(s, 'monolith', { type: 'buyFood', foodId: 'shakes' }).happy).toBe(2);
    const r = gain(s, 'monolith', { type: 'buyFood', foodId: 'shakes' });
    expect(gain(r.s, 'monolith', { type: 'buyFood', foodId: 'astro_chicken' }).happy).toBe(2);
    expect(describeAction(at(s, 'monolith'), 'a', { type: 'buyFood', foodId: 'shakes' }).face).toBeUndefined();
  });

  it('is deterministic', () => {
    const play = () => {
      let s = game(LOL);
      for (let w = 0; w < 3; w++) s = nextWeek(gain(s, 'park', { type: 'activity', activityId: 'picnic' }).s);
      return s;
    };
    expect(JSON.stringify(play())).toBe(JSON.stringify(play()));
  });
});

/** Happiness from a loan at the bank, or null if the bank refused (the rule then never ran). */
function applyLoanHappiness(s: GameState): number | null {
  const start = at(s, 'bank', 1000);
  const before = start.players.a!.happiness;
  const next = must(start, 'a', { type: 'applyLoan' });
  if (next.players.a!.loan <= 0) return null;
  return next.players.a!.happiness - before;
}
