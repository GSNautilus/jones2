/**
 * Real games between plans: 2 to 4 seats, through the online path, seat order rotating every
 * game so no plan always moves first. Reports who wins, how fast, and whether a seat has an edge.
 */
import type { GameResult, GameSpec } from './game';
import type { World } from './evaluate';
import type { Pool } from './pool';
import { mulberry, type Plan } from '@jones2/bots';

export interface MatchPlanRow {
  name: string;
  seats: number;
  wins: number;
  meanWinWeek: number | null;
  meanProgress: number;
  refused: number;
  lapses: number;
}

export interface MatchResult {
  games: number;
  players: number;
  noWinner: number;
  meanGameWeek: number | null;
  plans: MatchPlanRow[];
  /** Wins by seat position (0 = first in turn order). */
  seatWins: number[];
  results: GameResult[];
}

export async function match(pool: Pool, world: World, lineup: { name: string; plan: Plan }[], players: number, games: number, seedBase = 5000): Promise<MatchResult> {
  const specs: GameSpec[] = [];
  for (let g = 0; g < games; g++) {
    // A fresh, seeded draw each game: who plays (with more plans than seats), who meets whom,
    // and in which turn order. With fewer plans than seats, plans repeat.
    const r = mulberry(seedBase * 31 + g);
    const pool = Array.from({ length: Math.max(players, lineup.length) }, (_, i) => lineup[i % lineup.length]!);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [pool[i], pool[j]] = [pool[j]!, pool[i]!];
    }
    const seats = pool.slice(0, players).map((entry, i) => ({ id: `s${i}`, name: entry.name, plan: entry.plan }));
    specs.push({ seats, seed: seedBase + g, ...world, online: true });
  }
  const results = await Promise.all(specs.map((spec) => pool.run<GameResult>({ kind: 'game', spec })));

  const rows = new Map<string, { seats: number; wins: number; winWeeks: number[]; progress: number[]; refused: number; lapses: number }>();
  const seatWins = Array.from({ length: players }, () => 0);
  results.forEach((r, g) => {
    for (const seat of specs[g]!.seats) {
      const row = rows.get(seat.name) ?? { seats: 0, wins: 0, winWeeks: [] as number[], progress: [] as number[], refused: 0, lapses: 0 };
      row.seats++;
      row.progress.push(r.seats[seat.id]!.progress);
      row.refused += r.seats[seat.id]!.refused;
      row.lapses += r.seats[seat.id]!.lapses;
      if (r.winner === seat.id) {
        row.wins++;
        row.winWeeks.push(r.wonWeek!);
        seatWins[Number(seat.id.slice(1))]!++;
      }
      rows.set(seat.name, row);
    }
  });
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const won = results.filter((r) => r.wonWeek !== null).map((r) => r.wonWeek!);
  return {
    games,
    players,
    noWinner: results.length - won.length,
    meanGameWeek: mean(won),
    plans: [...rows].map(([name, x]) => ({ name, seats: x.seats, wins: x.wins, meanWinWeek: mean(x.winWeeks), meanProgress: mean(x.progress)!, refused: x.refused, lapses: x.lapses })),
    seatWins,
    results,
  };
}
