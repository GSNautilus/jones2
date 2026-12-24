/**
 * Runs lab jobs across CPU cores, one child process per core. Each child applies the run's
 * tuning once, then plays whatever it is sent. Jobs are plain data, so a result is the same
 * whichever child plays it.
 *
 * Child processes, not worker threads. Node 22 on this machine now and then segfaults or throws
 * a bogus DataCloneError inside structuredClone (which the sim calls on every action) under heavy
 * parallel load; it is not reproducible and not in the game code. A child that dies or fails
 * mid-job is replaced and the job re-run (twice at most); results are deterministic, so a re-run
 * gives the true answer, and the reports say how many re-runs there were.
 */
import { fork, type ChildProcess } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rmSync } from 'node:fs';
import { build } from 'esbuild';
import type { GameResult, GameSpec } from './game';
import type { PlanScore, World } from './evaluate';
import type { Plan } from '@jones2/bots';
import { constantsPlugin, tunedConstants } from './constants';
import type { Tuning } from './tuning';

const HERE = dirname(fileURLToPath(import.meta.url));

let bundles = 0;

/**
 * The worker, bundled into plain JavaScript under out/ so children start fast, with the tuning's
 * rule constants compiled in. One file per pool: pools with different rules can be open at once.
 */
async function bundleWorker(tuning: Tuning): Promise<string> {
  const outfile = resolve(HERE, `../../out/.lab-worker-${process.pid}-${bundles++}.mjs`);
  await build({
    entryPoints: [resolve(HERE, 'worker.ts')],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile,
    logLevel: 'error',
    plugins: [constantsPlugin(tunedConstants(tuning))],
  });
  return outfile;
}

export type Job =
  | { kind: 'evaluate'; plan: Plan; world: World; seeds: number[] }
  | { kind: 'game'; spec: GameSpec };

export type JobResult = PlanScore | GameResult;

type Reply = { ready: true } | { ok: true; result: JobResult } | { ok: false; error: string };

interface Task {
  job: Job;
  tries: number;
  resolve: (r: JobResult) => void;
  reject: (e: Error) => void;
}

export class Pool {
  private children = new Set<ChildProcess>();
  private idle: ChildProcess[] = [];
  private queue: Task[] = [];
  private busy = new Map<ChildProcess, Task>();
  private closing = false;
  /** Jobs re-run after a process failed or died. */
  retries = 0;

  private constructor(
    private tuning: Tuning,
    private file: string,
  ) {}

  static async create(tuning: Tuning, size = Math.max(1, availableParallelism() - 2)): Promise<Pool> {
    const pool = new Pool(tuning, await bundleWorker(tuning));
    await Promise.all(Array.from({ length: size }, () => pool.spawn()));
    return pool;
  }

  private spawn(): Promise<void> {
    return new Promise((ready) => {
      const child = fork(this.file, [JSON.stringify(this.tuning)], { serialization: 'advanced', stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
      child.on('message', (msg: Reply) => {
        if ('ready' in msg) {
          this.children.add(child);
          this.idle.push(child);
          this.next();
          ready();
          return;
        }
        const task = this.busy.get(child)!;
        this.busy.delete(child);
        if (msg.ok) {
          task.resolve(msg.result);
          this.idle.push(child);
          this.next();
          return;
        }
        // A failure in a clean process is retried in a fresh one: see the note at the top.
        this.retries++;
        if (task.tries >= 2) task.reject(new Error(msg.error));
        else this.queue.unshift({ ...task, tries: task.tries + 1 });
        child.kill();
      });
      child.on('exit', (code) => {
        this.children.delete(child);
        this.idle = this.idle.filter((c) => c !== child);
        const task = this.busy.get(child);
        this.busy.delete(child);
        if (this.closing) return;
        if (task) {
          this.retries++;
          if (task.tries >= 2) task.reject(new Error(`A lab process died (exit ${code}) on the same job three times`));
          else this.queue.unshift({ ...task, tries: task.tries + 1 });
        }
        void this.spawn().then(ready);
      });
    });
  }

  get size(): number {
    return this.children.size;
  }

  run<T extends JobResult>(job: Job): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.queue.push({ job, tries: 0, resolve: resolve as (r: JobResult) => void, reject });
      this.next();
    });
  }

  private next(): void {
    while (this.idle.length && this.queue.length) {
      const child = this.idle.pop()!;
      const task = this.queue.shift()!;
      this.busy.set(child, task);
      child.send(task.job);
    }
  }

  async close(): Promise<void> {
    this.closing = true;
    for (const c of this.children) c.kill();
    rmSync(this.file, { force: true });
  }
}
