/**
 * Tuning: change the rules' numbers for a run without editing the game. A tuning file is JSON:
 *
 *   {
 *     "EXPANSION_ITEMS.sports_car.price": 5000,       a path into a content table
 *     "DEPENDABILITY_WEEKLY_DECAY": 2,                 a plain constant (content/classic, classic/config.ts)
 *     "TOWNS.riverton.travelHourMultiplier": 1.5,      a map's own number
 *     "goals.career": 80                               a goal dial of the game played
 *   }
 *
 * Tables and maps are objects the sim reads at play time, so `applyTuning` patches them in the
 * process. A constant is compiled in: pool.ts bundles its workers from sources with the number
 * changed (constants.ts), so anything derived from it follows. Goals belong to the game's
 * config, not the rules: `withGoals` moves them there. A path that does not exist always throws.
 */
import { readFileSync } from 'node:fs';
import { classic, type GoalTargets } from '@jones2/sim';
import { TOWNS } from '@jones2/town';

export type Tuning = Record<string, unknown>;

export function loadTuning(file: string | undefined): Tuning {
  if (!file) return {};
  return JSON.parse(readFileSync(file, 'utf8')) as Tuning;
}

export const isGoal = (path: string) => path.startsWith('goals.');
export const isConstant = (path: string) => !path.includes('.');

/** The goals with the tuning's `goals.*` applied. */
export function withGoals(goals: GoalTargets, t: Tuning): GoalTargets {
  const out = { ...goals } as unknown as Record<string, number>;
  for (const [path, value] of Object.entries(t)) {
    if (!isGoal(path)) continue;
    const key = path.slice('goals.'.length);
    if (!(key in out)) throw new Error(`Tuning: no goal ${key}`);
    out[key] = Number(value);
  }
  return out as unknown as GoalTargets;
}

/** Patch the content tables and maps in this process (goals and constants are not its job). Throws on a path that does not exist, so a typo never passes silently. */
export function applyTuning(t: Tuning): void {
  for (const [path, value] of Object.entries(t)) {
    if (isGoal(path) || isConstant(path)) continue;
    const parts = path.split('.');
    const root = parts.shift()!;
    let obj: unknown = root === 'TOWNS' ? TOWNS : (classic as unknown as Record<string, unknown>)[root];
    if (typeof obj !== 'object' || obj === null) throw new Error(`Tuning: no content table ${root}`);
    while (parts.length > 1) {
      obj = (obj as Record<string, unknown>)[parts.shift()!];
      if (typeof obj !== 'object' || obj === null) throw new Error(`Tuning: no such path ${path}`);
    }
    const last = parts[0]!;
    if (!(last in (obj as object))) throw new Error(`Tuning: no such path ${path}`);
    (obj as Record<string, unknown>)[last] = value;
  }
}

export function describeTuning(t: Tuning): string {
  const entries = Object.entries(t);
  return entries.length ? entries.map(([k, v]) => `${k}=${JSON.stringify(v)}`).join(', ') : 'none';
}
