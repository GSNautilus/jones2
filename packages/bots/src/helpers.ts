/** Building blocks shared by every scripted player: can I do this over there, and how do I start. */
import {
  classic,
  cp,
  describeAction,
  getGraph,
  type Action,
  type GameState,
  type PlayerState,
} from '@jones2/sim';
import { travelHourMultiplier } from '@jones2/town';

/** A scripted player: the next action for `pid`. */
export type Strategy = (state: GameState, pid: string, rng: () => number) => Action;

export const END: Action = { type: 'endWeek' };
export const HOUR = 60;

export function enabledAt(s: GameState, pid: string, node: string, action: Action): boolean {
  const p = s.players[pid]!;
  if (p.node === node) return describeAction(s, pid, action).enabled;
  const graph = getGraph(s.config.townId);
  const route = graph.bestRoute(p.node, node, ['walk']);
  if (!route) return false;
  const minutesLeft = p.minutesLeft - classic.travelHours(route.minutes, travelHourMultiplier(graph.town)) * HOUR;
  if (minutesLeft < 0) return false;
  const hypothetical: GameState = { ...s, players: { ...s.players, [pid]: { ...p, node, minutesLeft } } };
  return describeAction(hypothetical, pid, action).enabled;
}

/** Travel to `node` if needed, else do the action. Null when it cannot be reached or afforded. */
export function doAt(s: GameState, pid: string, node: string, action: Action): Action | null {
  if (!enabledAt(s, pid, node, action)) return null;
  return s.players[pid]!.node === node ? action : { type: 'travel', to: node };
}

export function first(...cands: (Action | null)[]): Action {
  return cands.find((a) => a !== null) ?? END;
}

export function qualifies(s: GameState, p: PlayerState, job: (typeof classic.CLASSIC_JOB_LIST)[number]): boolean {
  const c = cp(p);
  if (job.alwaysHired) return true;
  const dep = job.dependability === classic.DEPENDABILITY_TEN_IS_ZERO ? 0 : job.dependability;
  return c.experience >= job.experience && c.dependability >= dep && job.degrees.every((d) => c.degrees.includes(d));
}
