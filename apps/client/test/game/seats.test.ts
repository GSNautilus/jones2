import { describe, expect, it } from 'vitest';
import { RIVAL_LIST } from '@jones2/bots';
import { createGame, classicDefaultGoals } from '@jones2/sim';
import { LEVELS, firstSeats, peopleOnly, rivalChoices, seatPlayers, setRival } from '../../src/game/seats';

describe('new game seats', () => {
  it('starts with two people and leaves the empty seats out', () => {
    expect(seatPlayers(firstSeats())).toEqual([{ id: 'p0', name: 'Ann' }, { id: 'p1', name: 'Bob' }]);
  });

  it('a computer takes the rival’s name, and gives the seat back empty', () => {
    const seats = setRival(firstSeats(), 1, 'vera');
    expect(seatPlayers(seats)[1]).toEqual({ id: 'p1', name: 'Vera', rival: 'vera' });
    expect(setRival(seats, 1, 'gus')[1]).toEqual({ name: 'Gus', rival: 'gus' });
    expect(setRival(seats, 1, '')[1]).toEqual({ name: '', rival: '' });
    const renamed = seats.map((s, i) => (i === 1 ? { ...s, name: 'Grandma' } : s));
    expect(seatPlayers(renamed)[1]).toEqual({ id: 'p1', name: 'Grandma', rival: 'vera' });
    expect(setRival(renamed, 1, '')[1]).toEqual({ name: 'Grandma', rival: '' });
    expect(seatPlayers(seats.map((s) => ({ ...s, name: '' })))).toEqual([{ id: 'p1', name: 'Vera', rival: 'vera' }]);
  });

  it('offers each rival once, at every level', () => {
    const seats = setRival(firstSeats(), 1, 'vera');
    const ids = (seat: number) => LEVELS.flatMap(({ level }) => rivalChoices(seats, seat, level).map((r) => r.id));
    expect(ids(1).sort()).toEqual(RIVAL_LIST.map((r) => r.id).sort());
    expect(ids(2)).not.toContain('vera');
  });

  it('an online game seats people only', () => {
    const players = seatPlayers(peopleOnly(setRival(firstSeats(), 1, 'max')));
    expect(players).toEqual([{ id: 'p0', name: 'Ann' }]);
  });

  it('the sim keeps the rival on the config, where a saved game finds it', () => {
    const players = seatPlayers(setRival(firstSeats(), 1, 'max'));
    const s = createGame({ mode: 'classic', ruleset: 'classic', goals: classicDefaultGoals([]), seed: 1, townId: 'classic', players });
    expect(s.config.players[1]!.rival).toBe('max');
  });
});
