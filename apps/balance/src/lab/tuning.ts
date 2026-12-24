/**
 * Tuning: change content numbers for a run without editing the game. A tuning file is JSON whose
 * keys are paths into the sim's classic content tables:
 *
 *   { "EXPANSION_ITEMS.sports_car.price": 5000, "VARIETY.weeksPerStep": 3, "OUTINGS.view.happiness": 3 }
 *
 * The tables are objects the sim reads at play time, so a patched number takes effect for every
 * game in this process (each worker applies the same file). Plain constants such as
 * `START_CASH` are not reachable this way: change those in the game itself.
 */
import { readFileSync } from 'node:fs';
import { classic } from '@jones2/sim';

export type Tuning = Record<string, unknown>;

export function loadTuning(file: string | undefined): Tuning {
  if (!file) return {};
  return JSON.parse(readFileSync(file, 'utf8')) as Tuning;
}

/** Apply a tuning; throws on a path that does not exist, so a typo never passes silently. */
export function applyTuning(t: Tuning): void {
  for (const [path, value] of Object.entries(t)) {
    const parts = path.split('.');
    const root = parts.shift()!;
    let obj = (classic as unknown as Record<string, unknown>)[root];
    if (obj === undefined) throw new Error(`Tuning: no content table ${root}`);
    if (typeof obj !== 'object' || obj === null) throw new Error(`Tuning: ${root} is a plain constant; change it in the game`);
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
