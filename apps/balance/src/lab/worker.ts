/** A pool child (pool.ts): applies the run's tuning (argv[2], JSON), then plays the jobs it is sent. */
import { evaluatePlan } from './evaluate';
import { playGame } from './game';
import type { Job } from './pool';
import { applyTuning, type Tuning } from './tuning';

applyTuning(JSON.parse(process.argv[2] ?? '{}') as Tuning);

process.on('message', (job: Job) => {
  try {
    const result = job.kind === 'evaluate' ? evaluatePlan(job.plan, job.world, job.seeds) : playGame(job.spec);
    process.send!({ ok: true, result });
  } catch (e) {
    process.send!({ ok: false, error: e instanceof Error ? `${e.message}\n${e.stack}` : String(e) });
  }
});
// The parent going away ends the child.
process.on('disconnect', () => process.exit(0));

process.send!({ ready: true });
