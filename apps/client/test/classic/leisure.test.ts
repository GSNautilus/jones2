/** Life of Leisure in the client: the five buildings, the freshness smileys, the goal default. */
import { describe, expect, it } from 'vitest';
import { applyAction, createGame, CLASSIC_DEFAULT_GOALS, placeFaces, type GameConfig, type GameState } from '@jones2/sim';
import { C, createSurface } from '@jones2/pixelart';
import { riverton } from '@jones2/town';
import { buildLocationWindow, locationPanel } from '../../src/classic/menu';
import { closedNodes, greetingFor, isClosedLocation, locationName, portraitFor } from '../../src/classic/locations';
import { FACE_FILL, FACE_ROWS, paintFace } from '../../src/classic/faces';
import { retargetGoals } from '../../src/game/expansions';
import type { Town } from '@jones2/town';

const TOWN = riverton as Town;

const LOL = ['life_of_leisure'];
const BUILDINGS = ['cinema', 'stadium', 'theme_park', 'park', 'lookout'];

function game(expansions?: string[]): GameState {
  const config: GameConfig = {
    ruleset: 'classic',
    mode: 'classic',
    goals: { ...CLASSIC_DEFAULT_GOALS },
    seed: 11,
    townId: 'riverton',
    players: [{ id: 'p0', name: 'Ann' }],
    ...(expansions ? { expansions } : {}),
  };
  return createGame(config);
}

function standAt(s: GameState, node: string, cash = 5000): GameState {
  const p = { ...s.players.p0!, node, cash };
  return { ...s, players: { ...s.players, p0: p } };
}

describe('Life of Leisure buildings', () => {
  it('opens the five buildings only with the pack', () => {
    for (const id of BUILDINGS) {
      expect(isClosedLocation(id)).toBe(true);
      expect(isClosedLocation(id, LOL)).toBe(false);
      expect(greetingFor(id, 0).length).toBeGreaterThan(0);
    }
    const closed = closedNodes(TOWN, LOL).map((c) => c.location);
    for (const id of BUILDINGS) expect(closed).not.toContain(id);
    expect(locationName('theme_park')).toBe('Theme Park');
    expect(portraitFor('lookout')).toBe('lookout');
  });

  it("lists each building's outings as priced rows with hours and a smiley", () => {
    const w = buildLocationWindow(standAt(game(LOL), 'cinema'), 'p0', 'cinema');
    expect(w.title).toBe('CINEMA');
    expect(w.rows.map((r) => [r.text, r.hours, r.face])).toEqual([
      ['Matinee', '2h', 'smile'],
      ['Evening show with popcorn', '3h', 'smile'],
    ]);
    expect(w.rows[0]!.price).toMatch(/^\$\d+$/);
    const free = buildLocationWindow(standAt(game(LOL), 'lookout'), 'p0', 'lookout');
    expect(free.rows.map((r) => [r.text, r.price, r.hours])).toEqual([['Take in the view', '', '1h']]);
    expect(locationPanel(w).rows[0]!.face).toBe('smile');
  });

  it('turns the smiley as a kind is used, and only on rows whose happiness wears', () => {
    let s = standAt(game(LOL), 'cinema');
    const r = applyAction(s, 'p0', { type: 'activity', activityId: 'matinee' });
    if (!r.ok) throw new Error(r.reason);
    s = r.state;
    // Used this turn: the evening show would pay nothing more now.
    expect(buildLocationWindow(s, 'p0', 'cinema').rows.map((x) => x.face)).toEqual(['frown', 'frown']);
    // Monolith: the burgers and drinks that earn happiness smile; plain hamburgers and fries do not.
    const mono = buildLocationWindow(standAt(game(LOL), 'monolith'), 'p0', 'monolith').rows;
    expect(mono.find((x) => x.text.includes('Hamburgers'))!.face).toBeUndefined();
    expect(mono.find((x) => x.text.includes('Shakes'))!.face).toBe('smile');
  });

  it('shows no smileys in a game without the pack', () => {
    const mono = buildLocationWindow(standAt(game(), 'monolith'), 'p0', 'monolith').rows;
    expect(mono.every((x) => x.face === undefined)).toBe(true);
    expect(placeFaces(game().players.p0!, 'monolith')).toEqual([]);
  });
});

describe('the freshness smiley', () => {
  it('is three 7x7 faces that differ only in the mouth', () => {
    for (const rows of Object.values(FACE_ROWS)) {
      expect(rows).toHaveLength(7);
      for (const r of rows) expect(r).toHaveLength(7);
    }
    expect(FACE_ROWS.smile.slice(0, 4)).toEqual(FACE_ROWS.frown.slice(0, 4));
    expect(new Set(Object.values(FACE_ROWS).map((r) => r.join('|'))).size).toBe(3);
  });

  it('paints in the face colour with an ink outline', () => {
    const s = createSurface(9, 9, 0);
    paintFace(s, 1, 1, 'meh');
    expect(s.pixels[1 * 9 + 2]).toBe(C.ink); // top edge
    expect(s.pixels[2 * 9 + 2]).toBe(FACE_FILL.meh); // inside
    expect(s.pixels[0]).toBe(0);
  });
});

describe('the new game screen goal', () => {
  const base = { ...CLASSIC_DEFAULT_GOALS };

  it('moves the happiness default to 150 when the pack is ticked, and back', () => {
    const on = retargetGoals(base, undefined, LOL);
    expect(on).toEqual({ ...base, happiness: 150 });
    expect(retargetGoals(on, LOL, undefined).happiness).toBe(50);
  });

  it('keeps a goal the player typed, cut to the new maximum', () => {
    expect(retargetGoals({ ...base, happiness: 70 }, undefined, LOL).happiness).toBe(70);
    expect(retargetGoals({ ...base, happiness: 180 }, LOL, undefined).happiness).toBe(100);
    expect(retargetGoals(base, undefined, ['wheels_whiskers'])).toEqual(base);
  });
});
