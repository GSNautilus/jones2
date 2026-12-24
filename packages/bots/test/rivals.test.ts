/** Computer opponents: legal weeks, turn order beside people, and games that end on every map and pack mix. */
import { describe, expect, it } from 'vitest';
import { applyAction, classicDefaultGoals, cp, createGame, goalProgress, resolveWeek, type GameState, type GoalTargets, type PlayerSetup } from '@jones2/sim';
import { RIVAL_LIST, playRivalWeek, playRivals, rivalOf } from '../src';

const WORLDS = [
  { townId: 'classic', expansions: [] as string[] },
  { townId: 'riverton', expansions: [] as string[] },
  { townId: 'riverton', expansions: ['wheels_whiskers', 'life_of_leisure'] },
];

function game(players: PlayerSetup[], world = WORLDS[0]!, seed = 1, goals: GoalTargets = classicDefaultGoals(world.expansions)): GameState {
  return createGame({ mode: 'classic', ruleset: 'classic', goals, seed, townId: world.townId, players, ...(world.expansions.length ? { expansions: world.expansions } : {}) });
}
const seat = (id: string, rival?: string): PlayerSetup => ({ id, name: id, ...(rival ? { rival } : {}) });

describe('rivals', () => {
  it('has unique ids and names, and more than one at each level', () => {
    expect(new Set(RIVAL_LIST.map((r) => r.id)).size).toBe(RIVAL_LIST.length);
    expect(new Set(RIVAL_LIST.map((r) => r.name)).size).toBe(RIVAL_LIST.length);
    for (const level of ['easy', 'medium', 'hard']) expect(RIVAL_LIST.filter((r) => r.level === level).length).toBeGreaterThan(1);
  });

  it('plays only the computers before the next person, and waits for that person', () => {
    const s = playRivals(game([seat('a', 'vera'), seat('b'), seat('c', 'penny'), seat('d')]));
    expect(['a', 'b', 'c', 'd'].map((id) => s.players[id]!.weekDone)).toEqual([true, false, false, false]);
    expect(playRivals(s)).toBe(s);
    const ended = applyAction(s, 'b', { type: 'endWeek' });
    if (!ended.ok) throw new Error(ended.reason);
    const next = playRivals(ended.state);
    expect(['a', 'b', 'c', 'd'].map((id) => next.players[id]!.weekDone)).toEqual([true, true, true, false]);
    expect(next.players.c!.log.length).toBeGreaterThan(1);
  });

  it('leaves a game of people alone, and still plays a rival it does not know', () => {
    const people = game([seat('a'), seat('b')]);
    expect(playRivals(people)).toBe(people);
    expect(rivalOf(people, 'a')).toBeNull();
    expect(playRivals(game([seat('a', 'gone')])).players.a!.weekDone).toBe(true);
  });

  it('plays the same week from the same state', () => {
    const s = game([seat('a', 'max')], WORLDS[2]!);
    const r = rivalOf(s, 'a')!;
    expect(JSON.stringify(playRivalWeek(s, 'a', r))).toBe(JSON.stringify(playRivalWeek(s, 'a', r)));
  });

  for (const world of WORLDS) {
    const name = `${world.townId}${world.expansions.length ? ' with both packs' : ''}`;
    it(`a full table finishes on ${name}, nobody starving or behind on rent`, () => {
      for (const seed of [1, 2]) {
        for (const crew of [RIVAL_LIST.slice(0, 5), RIVAL_LIST.slice(1)]) {
          let s = playRivals(game(crew.map((r) => seat(r.id, r.id)), world, seed));
          while (s.phase === 'playing' && s.week < 80) {
            s = playRivals(resolveWeek(s).state);
            for (const id of s.playerOrder) {
              expect(cp(s.players[id]!).weekStart.some((c) => c.step === 'starvation'), `${id} starved in week ${s.week}`).toBe(false);
              expect(cp(s.players[id]!).rentDebt, `${id} rent, week ${s.week}`).toBe(0);
            }
          }
          expect(s.winner, `seed ${seed}`).not.toBeNull();
        }
      }
    });
  }

  it('keeps moving toward the highest and lowest goal dials', () => {
    const top = { money: 100, happiness: 100, education: 100, career: 100 };
    const low = { money: 10, happiness: 10, education: 10, career: 10 };
    for (const r of RIVAL_LIST) {
      for (const [goals, weeks] of [[top, 40], [low, 40]] as const) {
        let s = playRivals(game([seat('a', r.id)], WORLDS[1]!, 5, goals));
        for (let w = 0; w < weeks && s.phase === 'playing'; w++) s = playRivals(resolveWeek(s).state);
        const g = goalProgress(s, s.players.a!);
        if (goals === low) expect(s.winner, `${r.id} low goals`).toBe('a');
        else expect((g.money + g.happiness + g.education + g.career) / 4, `${r.id} top goals`).toBeGreaterThan(0.4);
      }
    }
  });
});
