/**
 * The rules' plain numbers (`export const LESSONS_PER_DEGREE = 10;`), read from the sim's sources,
 * and the esbuild plugin that compiles them with other values. For the lab's main process only:
 * the bundled workers have no sources to read.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'esbuild';
import { classic, type GoalTargets } from '@jones2/sim';
import { TOWNS } from '@jones2/town';
import { isConstant, isGoal, type Tuning } from './tuning';

const SIM = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../packages/sim/src');
const CONTENT = resolve(SIM, 'content/classic');
const CONSTANT_FILES = [...readdirSync(CONTENT).map((f) => resolve(CONTENT, f)), resolve(SIM, 'classic/config.ts')].filter((f) => f.endsWith('.ts'));
const CONSTANT = /^export const ([A-Z][A-Z0-9_]*)((?:: *number)?) = (-?\d+(?:\.\d+)?);/gm;

/** Every plain number the rules define, by name. */
export function ruleConstants(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const file of CONSTANT_FILES) for (const m of readFileSync(file, 'utf8').matchAll(CONSTANT)) out[m[1]!] = Number(m[3]);
  return out;
}

/** The tuning's constants, checked: each must exist and take a number. */
export function tunedConstants(t: Tuning): Record<string, number> {
  const known = ruleConstants();
  const out: Record<string, number> = {};
  for (const [name, value] of Object.entries(t)) {
    if (!isConstant(name)) continue;
    if (!(name in known)) throw new Error(`Tuning: no rule number called ${name}`);
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`Tuning: ${name} takes a number`);
    out[name] = value;
  }
  return out;
}

/** esbuild plugin: compile the sim with these constants changed. */
export function constantsPlugin(constants: Record<string, number>): Plugin {
  const files = new Set(CONSTANT_FILES.map((f) => f.toLowerCase()));
  return {
    name: 'rule-constants',
    setup(build) {
      build.onLoad({ filter: /\.ts$/ }, (args) => {
        if (!files.has(resolve(args.path).toLowerCase())) return undefined;
        const contents = readFileSync(args.path, 'utf8').replace(CONSTANT, (line, name: string, type: string) =>
          name in constants ? `export const ${name}${type} = ${constants[name]};` : line,
        );
        return { contents, loader: 'ts', resolveDir: dirname(args.path) };
      });
    },
  };
}

/** What a tuning path is set to in the game as it is (null if it is not a number the lab can read). */
export function currentValue(path: string, goals: GoalTargets): unknown {
  if (isGoal(path)) return (goals as unknown as Record<string, number>)[path.slice('goals.'.length)] ?? null;
  if (isConstant(path)) return ruleConstants()[path] ?? null;
  const [root, ...rest] = path.split('.');
  let obj: unknown = root === 'TOWNS' ? TOWNS : (classic as unknown as Record<string, unknown>)[root!];
  for (const k of rest) obj = (obj as Record<string, unknown> | undefined)?.[k];
  return obj ?? null;
}

