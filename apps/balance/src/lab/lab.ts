/**
 * The balance lab. Run inside apps/balance:
 *
 *   npx tsx src/lab/lab.ts search  [--random 400] [--generations 8] [--seeds 8] [--final 40]
 *   npx tsx src/lab/lab.ts sweep   --gene vehicle,vehicleMargin [--plans best1,best2,base] [--seeds 40]
 *   npx tsx src/lab/lab.ts match   --players 4 [--plans best1,student,shopper,grinder] [--games 80]
 *   npx tsx src/lab/lab.ts watch   [--plans best1,student] [--seed 7]
 *   npx tsx src/lab/lab.ts compare --tune my-tuning.json [--plans best1,best2,student,shopper] [--seeds 40]
 *
 * --set gene=value,... changes those genes on every named plan, e.g. --set vehicle=sports_car,jobHop=true.
 * Every command takes --town riverton|classic (default riverton), --packs wheels_whiskers,life_of_leisure,
 * --goals money:50,happiness:150, --weeks 100 (the cap), --tune file.json (content changes for the run).
 * Reports print here and are written to apps/balance/out/ (gitignored). `search` saves its finalists
 * to out/best-<map>.json; other commands name them best1, best2... Plan names also accept
 * `base` and the archetypes (grinder, student, shopper, engineer, careerist, varied).
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { classicDefaultGoals, type GoalTargets } from '@jones2/sim';
import type { PlanScore, World } from './evaluate';
import { playGame } from './game';
import { match } from './match';
import { ARCHETYPES, BASE_PLAN, GENE_NAMES, fitPlan, planLabel, type Plan } from '@jones2/bots';
import { Pool } from './pool';
import { search } from './search';
import { sweep } from './sweep';
import { applyTuning, describeTuning, loadTuning, type Tuning } from './tuning';

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '../../out');

function arg(name: string, def?: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1]!.startsWith('--') ? process.argv[i + 1] : def;
}
const num = (name: string, def: number) => Number(arg(name, String(def)));
const seedsFrom = (start: number, n: number) => Array.from({ length: n }, (_, i) => start + i);

const command = process.argv[2] ?? 'help';
const townId = arg('town', 'riverton')!;
const expansions = (arg('packs', '') ?? '').split(',').filter(Boolean);
const goals: GoalTargets = { ...classicDefaultGoals(expansions) };
for (const part of (arg('goals', '') ?? '').split(',').filter(Boolean)) {
  const [k, v] = part.split(':');
  (goals as unknown as Record<string, number>)[k!] = Number(v);
}
const world: World = { townId, expansions, goals, maxWeeks: num('weeks', 100) };
const tuneFile = arg('tune');
const tuning: Tuning = loadTuning(tuneFile);
const worldKey = `${townId}${expansions.length ? `+${expansions.join('+')}` : ''}`;
const bestFile = resolve(OUT, `best-${worldKey}.json`);

function header(title: string): string {
  return [
    `# ${title}`,
    '',
    `Map ${townId}; packs ${expansions.join(', ') || 'none'}; goals ${JSON.stringify(goals)}; cap ${world.maxWeeks} weeks; tuning ${describeTuning(tuning)}.`,
    '',
  ].join('\n');
}

function table(rows: Record<string, string | number | null>[]): string {
  if (!rows.length) return '(none)\n';
  const cols = Object.keys(rows[0]!);
  const cell = (v: string | number | null) => (v === null ? '-' : typeof v === 'number' ? (Number.isInteger(v) ? String(v) : v.toFixed(1)) : v);
  return [`| ${cols.join(' | ')} |`, `| ${cols.map(() => '---').join(' | ')} |`, ...rows.map((r) => `| ${cols.map((c) => cell(r[c]!)).join(' | ')} |`)].join('\n') + '\n';
}

function save(name: string, text: string): void {
  mkdirSync(OUT, { recursive: true });
  const file = resolve(OUT, name);
  writeFileSync(file, text);
  console.log(text);
  console.log(`Written: ${file}`);
}

function bestPlans(): Plan[] {
  if (!existsSync(bestFile)) return [];
  return (JSON.parse(readFileSync(bestFile, 'utf8')) as { plans: Plan[] }).plans;
}

function namedPlan(name: string): Plan {
  if (name === 'base') return BASE_PLAN;
  if (ARCHETYPES[name]) return ARCHETYPES[name]!;
  const m = /^best(\d*)$/.exec(name);
  if (m) {
    const plans = bestPlans();
    const plan = plans[Number(m[1] || 1) - 1];
    if (!plan) throw new Error(`No ${name}: run "search" first for ${worldKey} (looked in ${bestFile})`);
    return plan;
  }
  throw new Error(`Unknown plan ${name}: use base, best1.., or ${Object.keys(ARCHETYPES).join(', ')}`);
}

/** --set gene=value,gene=value: changes applied to every named plan (fun takes a+b+c or none). */
function overrides(): Partial<Plan> {
  const out: Record<string, unknown> = {};
  for (const part of (arg('set', '') ?? '').split(',').filter(Boolean)) {
    const [gene, raw] = part.split('=') as [keyof Plan, string];
    if (!GENE_NAMES.includes(gene)) throw new Error(`Unknown gene ${gene}: ${GENE_NAMES.join(', ')}`);
    const sample = BASE_PLAN[gene];
    out[gene] = Array.isArray(sample) ? (raw === 'none' ? [] : raw.split('+')) : typeof sample === 'number' ? Number(raw) : typeof sample === 'boolean' ? raw === 'true' : raw;
  }
  return out as Partial<Plan>;
}

function lineup(def: string): { name: string; plan: Plan }[] {
  const set = overrides();
  const tag = Object.keys(set).length ? '~' : '';
  return arg('plans', def)!.split(',').map((name) => ({ name: name + tag, plan: fitPlan({ ...namedPlan(name), ...set }, expansions) }));
}

function scoreRow(s: PlanScore, extra: Record<string, string | number | null> = {}): Record<string, string | number | null> {
  return {
    ...extra,
    won: `${s.wins}/${s.games}`,
    'median wk': s.medianWeek,
    'mean wk': s.meanWeek,
    'fastest': s.bestWeek,
    'slowest': s.worstWeek,
    score: s.score,
    ...(s.refused ? { refused: s.refused } : {}),
    ...(s.lapses ? { lapses: s.lapses } : {}),
  };
}

function boughtNote(s: PlanScore): string {
  const items = Object.entries(s.bought).filter(([id]) => /car|skate|bicycle|fish|cat|dog|owl|dragon|hot_tub|computer|fridge/.test(id));
  return items.map(([id, b]) => `${id} wk ${Math.round(b.meanWeek)} (${b.games}/${s.games})`).join(', ');
}

async function main(): Promise<void> {
  if (command === 'help' || command === '--help') {
    console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0]);
    return;
  }
  // Check the tuning here first, so a bad path fails with its message before any games start.
  // (The games themselves run in pool processes, each applying it again; watch plays here.)
  applyTuning(tuning);
  if (command === 'watch') {
    const seats = lineup('best1').map((x, i) => ({ id: `s${i}`, name: x.name, plan: x.plan }));
    const seed = num('seed', 1);
    const r = playGame({ seats, seed, ...world, online: true, record: true });
    save(`watch-${worldKey}-${seats.map((x) => x.name).join('-')}-seed${seed}.md`, r.transcript!.join('\n'));
    return;
  }

  const pool = await Pool.create(tuning);
  const t0 = Date.now();
  try {
    if (command === 'search') {
      const result = await search(pool, world, {
        randomPlans: num('random', 400),
        generations: num('generations', 8),
        children: num('children', 60),
        keep: 20,
        screenSeeds: seedsFrom(1, num('seeds', 8)),
        finalSeeds: seedsFrom(1001, num('final', 40)),
        finalists: num('finalists', 10),
        rngSeed: num('rng', 1),
        onProgress: (m) => console.log(`  ${m} (${Math.round((Date.now() - t0) / 1000)}s)`),
      });
      mkdirSync(OUT, { recursive: true });
      writeFileSync(bestFile, JSON.stringify({ world, tuning, plans: result.finalists.map((f) => f.plan), scores: result.finalists }, null, 2));
      const effects = result.effects
        .filter((e) => e.plans >= 3)
        .sort((a, b) => a.gene.localeCompare(b.gene) || a.meanScore - b.meanScore)
        .map((e) => ({ gene: e.gene, value: e.value, plans: e.plans, 'mean score': e.meanScore, 'won %': Math.round(e.winRate * 100) }));
      save(
        `search-${worldKey}.md`,
        header('Plan search') +
          `${result.evaluated} plans tried in ${Math.round((Date.now() - t0) / 1000)}s on ${pool.size} workers. Score = win week, or the cap plus up to 40 for unmet goals; lower is better. Finalists re-played alone on ${num('final', 40)} fresh seeds. Bot self-check over every game: ${result.refused} refused moves, ${result.lapses} weeks started hungry or owing rent.\n\n` +
          '## Finalists\n\n' +
          table(result.finalists.map((s, i) => scoreRow(s, { '#': `best${i + 1}` }))) +
          '\n' +
          result.finalists.map((s, i) => `- **best${i + 1}**: ${s.label}${boughtNote(s) ? ` — bought ${boughtNote(s)}` : ''}`).join('\n') +
          '\n\n## What each choice is worth (random plans only)\n\n' +
          table(effects),
      );
    } else if (command === 'sweep') {
      const genes = (arg('gene', 'vehicle') ?? '').split(',') as (keyof Plan)[];
      for (const g of genes) if (!GENE_NAMES.includes(g)) throw new Error(`Unknown gene ${g}: ${GENE_NAMES.join(', ')}`);
      const bases = Object.fromEntries(lineup(bestPlans().length ? 'best1,best2,best3' : 'base').map((x) => [x.name, x.plan]));
      const rows = await sweep(pool, world, genes, bases, seedsFrom(2001, num('seeds', 40)));
      const out = rows
        .sort((a, b) => a.base.localeCompare(b.base) || a.score.score - b.score.score)
        .map((r) => scoreRow(r.score, { base: r.base + (r.own ? ' (own)' : ''), ...r.values, bought: boughtNote(r.score) }));
      save(`sweep-${worldKey}-${genes.join('+')}.md`, header(`Sweep: ${genes.join(' × ')}`) + Object.entries(bases).map(([n, p]) => `- ${n}: ${planLabel(p)}`).join('\n') + '\n\n' + table(out));
    } else if (command === 'match') {
      const players = num('players', 4);
      const r = await match(pool, world, lineup(bestPlans().length ? 'best1,student,shopper,grinder' : 'base,student,shopper,grinder'), players, num('games', 80));
      const plans = r.plans.map((p) => ({ plan: p.name, seats: p.seats, wins: p.wins, 'won %': Math.round((100 * p.wins) / p.seats), 'mean win wk': p.meanWinWeek, 'mean progress %': Math.round(p.meanProgress * 100), ...(p.refused ? { refused: p.refused } : {}), ...(p.lapses ? { lapses: p.lapses } : {}) }));
      save(
        `match-${worldKey}-${players}p.md`,
        header(`${players}-player games`) +
          `${r.games} games through the online path, seats rotating. Won: ${r.games - r.noWinner}, mean game length ${r.meanGameWeek?.toFixed(1) ?? '-'} weeks.\n\n` +
          table(plans) +
          `\nWins by seat (turn order): ${r.seatWins.map((w, i) => `seat ${i + 1}: ${w}`).join(', ')}\n`,
      );
    } else if (command === 'profile') {
      const plans = lineup(bestPlans().length ? 'best1,best2,engineer,student,shopper,careerist,grinder' : 'base,engineer,student,shopper,careerist,grinder');
      const seeds = seedsFrom(4001, num('seeds', 40));
      const scores = await Promise.all(plans.map((p) => pool.run<PlanScore>({ kind: 'evaluate', plan: p.plan, world, seeds })));
      const pct = (part: number, all: number) => (all ? Math.round((100 * part) / all) : 0);
      const goalRows = plans.map((p, i) => {
        const s = scores[i]!;
        const row: Record<string, string | number | null> = { plan: p.name, won: `${s.wins}/${s.games}`, 'median wk': s.medianWeek };
        for (const k of ['money', 'happiness', 'education', 'career']) {
          const g = s.goalWeeks[k];
          row[`${k} met wk`] = g ? `${g.meanWeek.toFixed(1)}${g.games < s.games ? ` (${g.games}/${s.games})` : ''}` : '-';
        }
        const met = Object.entries(s.goalWeeks).sort((a, b) => b[1].meanWeek - a[1].meanWeek);
        row['met last'] = met[0]?.[0] ?? '-';
        return row;
      });
      const kinds = ['work', 'study', 'travel', 'fun', 'job hunt', 'bank', 'other', 'unused'];
      const hourRows = plans.map((p, i) => {
        const h = scores[i]!.hours;
        const all = Object.values(h).reduce((a, b) => a + b, 0);
        return { plan: p.name, 'hours/game': Math.round(all), ...Object.fromEntries(kinds.map((k) => [`${k} %`, pct(h[k] ?? 0, all)])) };
      });
      const happyBlocks = plans.map((p, i) => {
        const h = scores[i]!.happy;
        const gained = Object.values(h).filter((v) => v > 0).reduce((a, b) => a + b, 0);
        const rows = Object.entries(h)
          .sort((a, b) => b[1] - a[1])
          .map(([source, v]) => ({ source, 'per game': v, '% of gains': v > 0 ? pct(v, gained) : null }));
        return `### ${p.name}\n\n${table(rows)}`;
      });
      const visitRows = plans.map((p, i) => {
        const v = Object.entries(scores[i]!.visits).sort((a, b) => b[1] - a[1]);
        return { plan: p.name, 'trips/game': Math.round(v.reduce((a, [, n]) => a + n, 0)), 'most visited': v.slice(0, 7).map(([k, n]) => `${k} ${Math.round(n)}`).join(', ') };
      });
      save(
        `profile-${worldKey}.md`,
        header('Profile: where the weeks go') +
          `Each plan alone on ${seeds.length} seeds, averaged per game. "Met wk" is the week a goal was first met: the latest is the bottleneck.\n\n` +
          plans.map((p) => `- ${p.name}: ${planLabel(p.plan)}`).join('\n') +
          '\n\n## Goal timing\n\n' + table(goalRows) +
          '\n## Hours\n\n' + table(hourRows) +
          '\n## Trips\n\n' + table(visitRows) +
          '\n## Happiness by source\n\n' + happyBlocks.join('\n'),
      );
    } else if (command === 'compare') {
      if (!tuneFile) throw new Error('compare needs --tune file.json');
      const plans = lineup(bestPlans().length ? 'best1,best2,student,shopper,grinder' : 'base,student,shopper,grinder');
      const seeds = seedsFrom(3001, num('seeds', 40));
      const base = await Pool.create({});
      try {
        const before = await Promise.all(plans.map((p) => base.run<PlanScore>({ kind: 'evaluate', plan: p.plan, world, seeds })));
        const after = await Promise.all(plans.map((p) => pool.run<PlanScore>({ kind: 'evaluate', plan: p.plan, world, seeds })));
        const rows = plans.map((p, i) => ({
          plan: p.name,
          'won before': `${before[i]!.wins}/${seeds.length}`,
          'won after': `${after[i]!.wins}/${seeds.length}`,
          'median wk before': before[i]!.medianWeek,
          'median wk after': after[i]!.medianWeek,
          'score before': before[i]!.score,
          'score after': after[i]!.score,
        }));
        save(`compare-${worldKey}.md`, header('Tuning compared with the game as it is') + table(rows));
      } finally {
        await base.close();
      }
    } else throw new Error(`Unknown command ${command}: search, sweep, match, watch, compare, profile`);
  } finally {
    if (pool.retries) console.log(`(${pool.retries} job(s) re-run after a crashed process)`);
    await pool.close();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
