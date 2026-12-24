/**
 * The balance lab. Run inside apps/balance:
 *
 *   npx tsx src/lab/lab.ts search  [--random 400] [--generations 8] [--seeds 8] [--final 40]
 *   npx tsx src/lab/lab.ts sweep   --gene vehicle,vehicleMargin [--plans best1,best2,base] [--seeds 40]
 *   npx tsx src/lab/lab.ts match   --players 4 [--plans best1,student,shopper,grinder] [--games 80]
 *   npx tsx src/lab/lab.ts watch   [--plans best1,student] [--seed 7]
 *   npx tsx src/lab/lab.ts compare --tune my-tuning.json [--plans best1,best2,student,shopper] [--seeds 40]
 *   npx tsx src/lab/lab.ts league  [--players 5] [--generations 8] [--population 45] [--final-games 800] [--no-exploits]
 *   npx tsx src/lab/lab.ts bench   --file tuning/bench-rules.json [--rounds 5]
 *
 * `league` breeds strategies at five-seat tables and saves the winners as champ1, champ2...; `bench` tries
 * rule changes and scores the five-player games they make (its map, packs and goals come from the file).
 *
 * --set gene=value,... changes those genes on every named plan, e.g. --set vehicle=sports_car,jobHop=true.
 * Every command takes --town riverton|classic (default riverton), --packs wheels_whiskers,life_of_leisure,
 * --goals money:50,happiness:150, --weeks 100 (the cap), --tune file.json (content changes for the run).
 * Reports print here and are written to apps/balance/out/ (gitignored). `search` saves its finalists
 * to out/best-<map>.json; other commands name them best1, best2... Plan names also accept
 * the rivals (penny, walt, nora, gus, vera, max), `base` and the archetypes (grinder, student, shopper, engineer, careerist, varied).
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { classicDefaultGoals, type GoalTargets } from '@jones2/sim';
import type { PlanScore, World } from './evaluate';
import { match } from './match';
import { ARCHETYPES, BASE_PLAN, GENE_NAMES, RIVALS, fitPlan, planLabel, type Plan } from '@jones2/bots';
import { bench, checkPaths, describeStylePlans, loadBench, type RuleRun } from './bench';
import { tunedConstants } from './constants';
import type { GameResult } from './game';
import { league } from './league';
import { scoreRules } from './tables';
import { Pool } from './pool';
import { search } from './search';
import { sweep } from './sweep';
import { applyTuning, describeTuning, loadTuning, withGoals, type Tuning } from './tuning';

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
const tuneFile = arg('tune');
const tuning: Tuning = loadTuning(tuneFile);
const goals: GoalTargets = withGoals(classicDefaultGoals(expansions), tuning);
for (const part of (arg('goals', '') ?? '').split(',').filter(Boolean)) {
  const [k, v] = part.split(':');
  (goals as unknown as Record<string, number>)[k!] = Number(v);
}
const world: World = { townId, expansions, goals, maxWeeks: num('weeks', 100) };
const worldKey = `${townId}${expansions.length ? `+${expansions.join('+')}` : ''}`;
const bestFile = resolve(OUT, `best-${worldKey}.json`);
const champFile = resolve(OUT, `champ-${worldKey}.json`);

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

function savedPlans(file: string): Plan[] {
  if (!existsSync(file)) return [];
  return (JSON.parse(readFileSync(file, 'utf8')) as { plans: Plan[] }).plans;
}
const bestPlans = () => savedPlans(bestFile);

function namedPlan(name: string): Plan {
  if (name === 'base') return BASE_PLAN;
  if (ARCHETYPES[name]) return ARCHETYPES[name]!;
  if (RIVALS[name]) return RIVALS[name]!.plan;
  const m = /^(best|champ)(\d*)$/.exec(name);
  if (m) {
    const file = m[1] === 'best' ? bestFile : champFile;
    const plan = savedPlans(file)[Number(m[2] || 1) - 1];
    if (!plan) throw new Error(`No ${name}: run "${m[1] === 'best' ? 'search' : 'league'}" first for ${worldKey} (looked in ${file})`);
    return plan;
  }
  throw new Error(`Unknown plan ${name}: use base, best1.., champ1.., ${Object.keys(RIVALS).join(', ')}, or ${Object.keys(ARCHETYPES).join(', ')}`);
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

/** Child processes to use: all cores but two unless --workers says otherwise. */
const workers = arg('workers') ? num('workers', 0) : undefined;
const pct1 = (x: number) => `${Math.round(x * 100)}%`;
const signed = (x: number) => `${x >= 0 ? '+' : ''}${x.toFixed(1)}`;

async function runLeague(pool: Pool, t0: number): Promise<void> {
  const players = num('players', 5);
  const r = await league(pool, world, {
    players,
    random: num('random', 300),
    population: num('population', 45),
    generations: num('generations', 8),
    seatsPerPlan: num('seats', 24),
    finalists: num('finalists', 10),
    finalGames: num('final-games', 800),
    rngSeed: num('rng', 1),
    noExploits: process.argv.includes('--no-exploits'),
    onProgress: (m) => console.log(`  ${m} (${Math.round((Date.now() - t0) / 1000)}s)`),
  });
  mkdirSync(OUT, { recursive: true });
  writeFileSync(champFile, JSON.stringify({ world, tuning, plans: r.champions }, null, 2));
  const weeks = scoreRules(r.facts, 1).weeks;
  const chance = 1 / players;
  save(
    `league-${worldKey}-${players}p.md`,
    header(`Strategy league, ${players} players`) +
      `${r.games} games in ${Math.round((Date.now() - t0) / 1000)}s. The final: ${num('final-games', 800)} games on fresh seeds, ${weeks.toFixed(1)} weeks on average. An even player wins ${pct1(chance)}. Self-check over the final: ${r.facts.reduce((a, f) => a + f.refused, 0)} refused moves, ${r.facts.reduce((a, f) => a + f.lapses, 0)} weeks started hungry or owing rent.\n\n` +
      table(r.rows.map((x) => ({ player: x.name, games: x.seats, wins: x.wins, 'won %': Math.round(x.share * 100), '± %': Math.round(100 * Math.sqrt((x.share * (1 - x.share)) / x.seats)) }))) +
      '\n## The champions\n\n' +
      r.champions.map((p, i) => `- **champ${i + 1}**: ${planLabel(p)}`).join('\n') +
      '\n\n## What the finalists agree on\n\n' +
      table(r.consensus.map((c) => ({ choice: c.gene, 'most common': c.value, finalists: `${c.count}/${c.of}` }))),
  );
}

async function runBench(): Promise<void> {
  const file = arg('file', 'tuning/bench-rules.json')!;
  const input = loadBench(resolve(file));
  checkPaths(input);
  const t0 = Date.now();
  const r = await bench(input, { rounds: num('rounds', 5), workers, onProgress: (m) => console.log(`  ${m} (${Math.round((Date.now() - t0) / 1000)}s)`) });
  const key = basename(file).replace(/\.json$/, '');
  const row = (x: RuleRun) => ({
    score: x.score.total,
    change: x.name === r.baseline.name ? '-' : x.inert ? 'no effect' : `${signed(x.diff)} ± ${x.se.toFixed(1)}`,
    'styles that win': `${x.score.liveStyles.toFixed(1)} of ${Object.keys(x.shares).length}`,
    'halfway leader loses': pct1(x.score.upsets),
    'lead changes': x.score.leadChanges,
    'runner-up short by': pct1(x.score.gap),
    'losers short by': pct1(x.score.behind),
    weeks: x.score.weeks,
    'first goal met at': pct1(x.score.firstGoal),
    'top style': (([n, s]) => `${n} ${pct1(s.share)}`)(Object.entries(x.shares).sort((a, b) => b[1].share - a[1].share)[0]!),
    ...(x.score.noWinner ? { 'no winner': x.score.noWinner } : {}),
  });
  const all = [r.baseline, ...r.singles, ...r.steps.map((s) => s.run), ...(r.check ? [r.check.before, r.check.after] : [])];
  const self = all.reduce((a, x) => ({ refused: a.refused + x.facts.reduce((n, f) => n + f.refused, 0), lapses: a.lapses + x.facts.reduce((n, f) => n + f.lapses, 0) }), { refused: 0, lapses: 0 });
  mkdirSync(OUT, { recursive: true });
  const bestTune = resolve(OUT, `${key}-best.json`);
  if (r.check?.holds) writeFileSync(bestTune, JSON.stringify(r.best, null, 2));
  const w = r.file.weights;
  save(
    `${key}.md`,
    `# Rules bench: ${key}\n\nMap ${r.file.town}; packs ${r.file.packs.join(', ') || 'none'}; ${r.file.players} players; ${r.file.games} tables per rule set; target ${r.file.targetWeeks} weeks. ${Math.round((Date.now() - t0) / 1000)}s. Self-check over every table: ${self.refused} refused moves, ${self.lapses} weeks started hungry or owing rent.\n\n` +
      `Score (0-100) = variety ×${w.variety}, comebacks ×${w.comeback}, close finishes ×${w.close}, length ×${w.length}, goal balance ×${w.goals}. ± is one standard error, counting the luck of the games and of how the styles re-learn (runs of the unchanged rules vary by ${r.noise.toFixed(1)}); a change under twice its ± is noise.\n\n` +
      (r.check
        ? `## ${r.check.holds ? 'The best rules found' : 'No better rules found'}\n\n${r.check.holds ? '' : 'These looked better, but the gain did not hold up on fresh seeds. Treat them as no improvement:\n\n'}${Object.entries(r.best).map(([k, v]) => `- \`${k}\` = ${JSON.stringify(v)}`).join('\n')}\n\nChecked on fresh seeds, twice the tables, styles tuned afresh:\n\n${table([{ rules: 'as it is', ...row(r.check.before) }, { rules: 'best found', ...row(r.check.after) }])}${r.check.holds ? `\nSaved for --tune: ${bestTune}\n` : ''}\n`
        : '## No better rules found\n\nNo change beat the game as it is by more than twice its error.\n\n') +
      `## Each change alone\n\n${table([r.baseline, ...r.singles].map((x) => ({ rules: x.name, ...row(x) })))}\n` +
      (r.steps.length ? `## Stacking them\n\n${table(r.steps.map((s) => ({ added: s.added, kept: s.accepted ? 'yes' : 'no', score: s.run.score.total, weeks: s.run.score.weeks })))}\n` : '') +
      `## How each style plays, as it is\n\n${describeStylePlans(r.check?.before ?? r.baseline)}\n` +
      (r.check ? `\n## How each style plays, best rules\n\n${describeStylePlans(r.check.after)}\n` : ''),
  );
  if (r.retries) console.log(`(${r.retries} job(s) re-run after a crashed process)`);
}

async function main(): Promise<void> {
  if (command === 'help' || command === '--help') {
    console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0]);
    return;
  }
  // Check the tuning here first, so a bad path fails with its message before any games start.
  // (The games themselves run in pool processes, with the rules' constants compiled in.)
  tunedConstants(tuning);
  applyTuning(tuning);
  if (command === 'bench') return runBench();

  const pool = await Pool.create(tuning, workers);
  const t0 = Date.now();
  try {
    if (command === 'watch') {
    const seats = lineup('best1').map((x, i) => ({ id: `s${i}`, name: x.name, plan: x.plan }));
    const seed = num('seed', 1);
    const r = await pool.run<GameResult>({ kind: 'game', spec: { seats, seed, ...world, online: true, record: true } });
    save(`watch-${worldKey}-${seats.map((x) => x.name).join('-')}-seed${seed}.md`, r.transcript!.join('\n'));
    } else if (command === 'league') {
      await runLeague(pool, t0);
    } else if (command === 'search') {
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
    } else throw new Error(`Unknown command ${command}: search, sweep, match, watch, compare, profile, league, bench`);
  } finally {
    if (pool.retries) console.log(`(${pool.retries} job(s) re-run after a crashed process)`);
    await pool.close();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
