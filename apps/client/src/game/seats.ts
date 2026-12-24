/** The new game screen's seats, as pure functions: each is a person, a computer opponent or empty. */
import { RIVALS, RIVAL_LIST, type RivalLevel } from '@jones2/bots';
import type { PlayerSetup } from '@jones2/sim';
import { MAX_PLAYERS } from '../classic/tokens';

export interface Seat {
  name: string;
  /** A rival's id, or '' for a person. */
  rival: string;
}

export const LEVELS: readonly { level: RivalLevel; label: string }[] = [
  { level: 'easy', label: 'Computer: easy' },
  { level: 'medium', label: 'Computer: medium' },
  { level: 'hard', label: 'Computer: hard' },
];

export function firstSeats(): Seat[] {
  return Array.from({ length: MAX_PLAYERS }, (_, i) => ({ name: ['Ann', 'Bob'][i] ?? '', rival: '' }));
}

/** Give a seat to a rival (it takes the rival's name, which can then be changed) or back to a person. */
export function setRival(seats: readonly Seat[], seat: number, rival: string): Seat[] {
  return seats.map((s, i) => {
    if (i !== seat || s.rival === rival) return s;
    if (rival) return { name: RIVALS[rival]!.name, rival };
    // A person sits down: the rival's own name goes, a typed one stays.
    return { name: s.name === RIVALS[s.rival]?.name ? '' : s.name, rival: '' };
  });
}

/** Online games are for people: the computers get up. */
export function peopleOnly(seats: readonly Seat[]): Seat[] {
  return seats.map((s) => (s.rival ? { name: '', rival: '' } : s));
}

/** Rivals of one level this seat may pick: each sits at the table once. */
export function rivalChoices(seats: readonly Seat[], seat: number, level: RivalLevel) {
  const taken = new Set(seats.filter((_, i) => i !== seat).map((s) => s.rival));
  return RIVAL_LIST.filter((r) => r.level === level && !taken.has(r.id));
}

/** The seats in play, for `GameConfig.players`. A person's seat with no name is empty. */
export function seatPlayers(seats: readonly Seat[]): PlayerSetup[] {
  return seats
    .map((s, i) => ({ id: `p${i}`, name: s.name.trim() || (RIVALS[s.rival]?.name ?? ''), ...(s.rival ? { rival: s.rival } : {}) }))
    .filter((p) => p.name !== '')
    .slice(0, MAX_PLAYERS);
}
