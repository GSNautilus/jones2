/**
 * One lab game. Every seat plays its week alone from the week-start snapshot, exactly as an
 * online player does on their own device; then the turns are merged and the week resolved by the
 * server's own code (`resolveOnlineWeek`). A solo game skips the merge (the result is the same)
 * to run faster. Optionally records a readable transcript.
 */
import {
  applyAction,
  classicGoalValues,
  cp,
  createGame,
  goalProgress,
  resolveOnlineWeek,
  resolveWeek,
  type Action,
  type GameState,
  type GoalTargets,
} from '@jones2/sim';
import { planBot } from '@jones2/bots';
import { fitPlan, planLabel, type Plan } from '@jones2/bots';

export const GOAL_KEYS = ['money', 'happiness', 'education', 'career'] as const;
export type GoalKey = (typeof GOAL_KEYS)[number];

export interface Seat {
  id: string;
  name: string;
  plan: Plan;
}

export interface GameSpec {
  seats: Seat[];
  seed: number;
  townId: string;
  expansions: string[];
  goals: GoalTargets;
  maxWeeks: number;
  /**
   * Merge turns through the server's code (the default with two or more seats). False plays like a
   * game on one screen: each seat moves on from the last one's state. Same rules, about half the time.
   */
  online?: boolean;
  record?: boolean;
}

export interface SeatResult {
  firstMet: Record<GoalKey, number | null>;
  final: Record<GoalKey, number>;
  /** 0..1, all four goals capped and averaged at the end. */
  progress: number;
  /** Expansion goods and big purchases, with the week bought. */
  bought: { item: string; week: number }[];
  /** Actions the bot proposed that the sim refused (a bot bug if not zero). */
  refused: number;
  /** Weeks that started hungry or owing rent: the core rules failed (a bot bug if not zero). */
  lapses: number;
  degrees: number;
  job: string | null;
  /** Hours spent over the game, by kind of action ('unused' = left on the clock). */
  hours: Record<string, number>;
  /** Happiness gained or lost over the game, by source (the sim's delta notes). */
  happy: Record<string, number>;
  /** Trips taken over the game, by destination. */
  visits: Record<string, number>;
}

/** How an action's hours are counted in the profile. */
export function hourKind(a: Action): string {
  switch (a.type) {
    case 'travel':
      return 'travel';
    case 'work':
      return 'work';
    case 'class':
    case 'enroll':
      return 'study';
    case 'relax':
    case 'activity':
      return 'fun';
    case 'apply':
    case 'raise':
      return 'job hunt';
    case 'broker':
    case 'buyStock':
    case 'sellStock':
    case 'bank':
    case 'applyLoan':
    case 'loanPayment':
      return 'bank';
    default:
      return 'other';
  }
}

function add(m: Record<string, number>, k: string, v: number): void {
  m[k] = Math.round(((m[k] ?? 0) + v) * 100) / 100;
}

export interface GameResult {
  seed: number;
  winner: string | null;
  /** Week the game was won (the week whose start found all four goals met). */
  wonWeek: number | null;
  weeks: number;
  seats: Record<string, SeatResult>;
  /** Each seat's progress (0..1, the four goals averaged) at the start of every week, and at the end. */
  track: Record<string, number[]>;
  transcript?: string[];
}

const MAX_ACTIONS = 400;

/** Play one seat's week alone on the snapshot. */
function playTurn(snapshot: GameState, pid: string, bot: ReturnType<typeof planBot>, seat: SeatResult): { actions: Action[]; state: GameState; refused: number; log: string[] } {
  let state = snapshot;
  const actions: Action[] = [];
  const log: string[] = [];
  let refused = 0;
  seat.hours.__week = 0;
  for (const card of cp(snapshot.players[pid]!).weekStart) for (const d of card.deltas) if (d.stat === 'happiness' && d.amount) add(seat.happy, d.note ?? card.step, d.amount);
  for (let i = 0; i < MAX_ACTIONS && !state.players[pid]!.weekDone; i++) {
    let action = bot(state, pid, Math.random);
    let r = applyAction(state, pid, action);
    if (!r.ok) {
      refused++;
      log.push(`  !! refused ${JSON.stringify(action)}: ${r.reason}`);
      action = { type: 'endWeek' };
      r = applyAction(state, pid, action);
      if (!r.ok) break;
    }
    state = r.state;
    actions.push(action);
    const charged = (state.players[pid]!.minutesBudget - state.players[pid]!.minutesLeft) / 60;
    add(seat.hours, hourKind(action), charged - seat.hours.__week!);
    seat.hours.__week = charged;
    for (const d of r.event.deltas) if (d.stat === 'happiness' && d.amount) add(seat.happy, d.note ?? 'other', d.amount);
    if (action.type === 'travel') add(seat.visits, action.to, 1);
    const hours = Math.round(r.event.duration / 60);
    if (action.type !== 'endWeek') log.push(`  ${hours ? `${hours}h ` : ''}${r.event.text}`);
  }
  if (!state.players[pid]!.weekDone) {
    const r = applyAction(state, pid, { type: 'endWeek' });
    if (r.ok) {
      state = r.state;
      actions.push({ type: 'endWeek' });
    }
  }
  const p = state.players[pid]!;
  add(seat.hours, 'unused', p.minutesLeft / 60);
  delete seat.hours.__week;
  return { actions, state, refused, log };
}

function fmt(v: Record<GoalKey, number>): string {
  return `wealth ${Math.round(v.money)} happy ${Math.round(v.happiness)} edu ${Math.round(v.education)} career ${Math.round(v.career)}`;
}

/** 0..1: the four goals, each capped at met, averaged. */
function progressOf(s: GameState, id: string): number {
  const g = goalProgress(s, s.players[id]!);
  return (Math.min(1, g.money) + Math.min(1, g.happiness) + Math.min(1, g.education) + Math.min(1, g.career)) / 4;
}

export function playGame(spec: GameSpec): GameResult {
  let s = createGame({
    mode: 'classic',
    ruleset: 'classic',
    goals: spec.goals,
    seed: spec.seed,
    townId: spec.townId,
    ...(spec.expansions.length ? { expansions: spec.expansions } : {}),
    players: spec.seats.map((x) => ({ id: x.id, name: x.name })),
  });
  const bots = Object.fromEntries(spec.seats.map((x) => [x.id, planBot(fitPlan(x.plan, spec.expansions))]));
  const seats: Record<string, SeatResult> = {};
  for (const x of spec.seats) {
    seats[x.id] = {
      firstMet: { money: null, happiness: null, education: null, career: null },
      final: { money: 0, happiness: 0, education: 0, career: 0 },
      progress: 0,
      bought: [],
      refused: 0,
      lapses: 0,
      degrees: 0,
      job: null,
      hours: {},
      happy: {},
      visits: {},
    };
  }
  const transcript: string[] | undefined = spec.record ? [] : undefined;
  transcript?.push(`# Seed ${spec.seed}, ${spec.townId}${spec.expansions.length ? ` + ${spec.expansions.join(', ')}` : ''}, goals ${JSON.stringify(spec.goals)}`);
  for (const x of spec.seats) transcript?.push(`- ${x.name}: ${planLabel(x.plan)}`);

  const track: Record<string, number[]> = Object.fromEntries(spec.seats.map((x) => [x.id, []]));
  const sample = (state: GameState) => {
    for (const x of spec.seats) {
      track[x.id]!.push(Math.round(progressOf(state, x.id) * 1000) / 1000);
      const v = classicGoalValues(state, state.players[x.id]!);
      for (const k of GOAL_KEYS) if (seats[x.id]!.firstMet[k] === null && v[k] >= spec.goals[k]) seats[x.id]!.firstMet[k] = state.week;
    }
  };

  const online = spec.online ?? spec.seats.length > 1;
  while (s.phase === 'playing' && s.week <= spec.maxWeeks) {
    sample(s);
    transcript?.push(`\n## Week ${s.week}`);
    const snapshot = s;
    const turns: Record<string, Action[]> = {};
    let shared = snapshot;
    for (const x of spec.seats) {
      const before = new Set(cp(snapshot.players[x.id]!).items);
      const t = playTurn(online ? snapshot : shared, x.id, bots[x.id]!, seats[x.id]!);
      turns[x.id] = t.actions;
      seats[x.id]!.refused += t.refused;
      for (const id of cp(t.state.players[x.id]!).items) if (!before.has(id)) seats[x.id]!.bought.push({ item: id, week: s.week });
      if (transcript) {
        transcript.push(`### ${x.name}`);
        for (const card of cp(snapshot.players[x.id]!).weekStart) transcript.push(`  [${card.step}] ${card.text}`);
        transcript.push(...t.log);
        const p = t.state.players[x.id]!;
        transcript.push(`  = $${Math.round(p.cash)} cash, ${Math.round(p.minutesLeft / 60)}h unused; ${fmt(classicGoalValues(t.state, p))}`);
      }
      if (!online) shared = t.state;
    }
    if (online) s = resolveOnlineWeek(snapshot, turns).state;
    else s = resolveWeek(shared).state;
    for (const x of spec.seats) {
      const c = cp(s.players[x.id]!);
      if (c.weekStart.some((card) => card.step === 'starvation') || c.rentDebt > 0) seats[x.id]!.lapses++;
    }
  }
  sample(s);

  for (const x of spec.seats) {
    const p = s.players[x.id]!;
    const r = seats[x.id]!;
    r.final = classicGoalValues(s, p);
    r.progress = progressOf(s, x.id);
    r.degrees = cp(p).degrees.length;
    r.job = cp(p).jobId;
  }
  const wonWeek = s.winner ? s.week : null;
  transcript?.push(`\n## Result: ${s.winner ? `${spec.seats.find((x) => x.id === s.winner)?.name} won at week ${wonWeek}` : `no winner by week ${spec.maxWeeks}`}`);
  return { seed: spec.seed, winner: s.winner, wonWeek, weeks: s.history.length, seats, track, transcript };
}
