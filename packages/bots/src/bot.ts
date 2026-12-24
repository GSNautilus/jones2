/**
 * The scripted player (computer opponents and the balance lab): one action at a time from a plan. The core rules come first and never change:
 * eat (fresh food only with a fridge), pay rent and save toward it through the month, pay a loan
 * before it defaults, keep clothes good enough for the job, hold a job, and never spend the
 * rent-and-food reserve. The plan decides the rest. The player is goal-aware: it stops
 * studying, buying fun or banking once that goal is met, because the win needs all four at once.
 */
import {
  classic,
  classicGoalValues,
  cp,
  describeAction,
  listedWage,
  type Action,
  type GameState,
  type PlayerState,
} from '@jones2/sim';
import { END, HOUR, doAt, enabledAt, first, qualifies, type Strategy } from './helpers';
import { DEGREE_PATHS, type FunSource, type Plan } from './plan';

type Job = (typeof classic.CLASSIC_JOB_LIST)[number];

/** Degrees the education goal needs. */
export function degreesForGoal(s: GameState): number {
  return Math.ceil((s.config.goals.education - classic.EDUCATION_BASE) / classic.EDUCATION_PER_DEGREE);
}

function degreeTarget(s: GameState, plan: Plan): number {
  return Math.min(11, degreesForGoal(s) + plan.extraDegrees);
}

/** Cash per hour of work at the current job (a stand-in wage when unemployed). */
function hourly(p: PlayerState): number {
  const wage = Math.max(5, cp(p).wage);
  return (wage * classic.WORK_SESSION_WAGE_MULTIPLIER) / classic.WORK_SESSION_HOURS;
}

function costAt(s: GameState, pid: string, node: string, action: Action): number {
  const p = s.players[pid]!;
  return describeAction({ ...s, players: { ...s.players, [pid]: { ...p, node } } }, pid, action).cost;
}

// --- core ------------------------------------------------------------------

/** Has this week's food: fast food eaten, or fresh food that will keep (a fridge). */
function fed(p: PlayerState): boolean {
  const c = cp(p);
  return c.ateFastFood || (c.freshFood > 0 && c.items.includes('fridge'));
}

/**
 * Never go hungry. Fresh food only with a fridge (without one it spoils before it is eaten);
 * otherwise the cheapest Monolith meal that is affordable.
 */
function feed(s: GameState, pid: string): Action | null {
  const p = s.players[pid]!;
  if (fed(p)) return null;
  if (cp(p).items.includes('fridge')) {
    for (const foodId of ['fresh_food_4_weeks', 'fresh_food_2_weeks', 'fresh_food_1_week']) {
      const a = doAt(s, pid, 'blacks_market', { type: 'buyFood', foodId });
      if (a) return a;
    }
  }
  return doAt(s, pid, 'monolith', { type: 'buyFood', foodId: 'hamburgers' }) ?? doAt(s, pid, 'monolith', { type: 'buyFood', foodId: 'fries' });
}

/**
 * Cash the player must not spend: rent saved up over the month (a quarter more each week, all of
 * it in the week it falls due, so a low wage still gets there), any rent debt, the next meal,
 * and a loan payment that is due.
 */
export function reserve(s: GameState, p: PlayerState): number {
  const c = cp(p);
  const weeksLeft = Math.max(0, c.rentDueWeek - s.week);
  const rentShare = c.rentDebt > 0 ? c.rentDebt : c.rent * Math.max(0, Math.min(1, 1 - weeksLeft / 4));
  const loan = p.loan > 0 && c.loanDueWeek <= s.week + 1 ? 50 : 0;
  // The next set of work clothes once the current ones are down to their last weeks.
  const clothes = weeksDressed(p) <= 3 ? suitPrice(s, needTier(p)) : 0;
  return Math.round(rentShare + 100 + loan + clothes);
}

/** The clothing tier the player's job needs (casual without one). */
function needTier(p: PlayerState): 'casual' | 'dress' | 'business' {
  const c = cp(p);
  return c.jobId ? classic.CLASSIC_JOBS[c.jobId]!.uniform : 'casual';
}

/** Weeks of clothes good enough for the job. */
function weeksDressed(p: PlayerState, tier = needTier(p)): number {
  const c = cp(p);
  return Math.max(0, ...classic.CLOTHING_TIER_ORDER.slice(classic.CLOTHING_TIER_ORDER.indexOf(tier)).map((t) => c.clothes[t] ?? 0));
}

function suitPrice(s: GameState, tier: string): number {
  const o = classic.CLASSIC_CLOTHES.find((x) => x.tier === tier && x.store === 'qt_clothing')!;
  return Math.round(o.price * (s.classic?.index ?? 1));
}

function payRent(s: GameState, pid: string): Action | null {
  const p = s.players[pid]!;
  const c = cp(p);
  if (c.rentDebt <= 0 && s.week < c.rentDueWeek) return null;
  return doAt(s, pid, 'rent_office', { type: 'payRent' });
}

/**
 * Rent due this week and not enough cash: work for it first, but stop while there are still the
 * hours to walk to the Rent Office and pay.
 */
function workForRent(s: GameState, pid: string): Action | null {
  const p = s.players[pid]!;
  const c = cp(p);
  const owed = c.rentDebt > 0 ? c.rentDebt : s.week >= c.rentDueWeek ? c.rent : 0;
  if (!owed || p.cash >= owed || !c.jobId) return null;
  const employer = classic.CLASSIC_JOBS[c.jobId]!.employer;
  const atWork = { ...s, players: { ...s.players, [pid]: { ...p, node: employer } } };
  const trip = describeAction(atWork, pid, { type: 'travel', to: 'rent_office' }).minutes;
  const toWork = p.node === employer ? 0 : describeAction(s, pid, { type: 'travel', to: employer }).minutes;
  if (p.minutesLeft - toWork - classic.WORK_SESSION_HOURS * HOUR < trip) return null;
  return work(s, pid, 99);
}

/** Clothes good enough for the job (or casual), restocked a week early; never a lower tier. */
function dress(s: GameState, pid: string): Action | null {
  const p = s.players[pid]!;
  const need = needTier(p);
  if (weeksDressed(p) > 1) return null;
  const qt = doAt(s, pid, 'qt_clothing', { type: 'buyClothing', tier: need, store: 'qt_clothing' });
  if (qt) return qt;
  if (need !== 'business') {
    const zm = doAt(s, pid, 'zmart', { type: 'buyClothing', tier: need, store: 'zmart' });
    if (zm) return zm;
  }
  // Cannot dress for the job: at least keep something casual, so a casual job stays open.
  if (weeksDressed(p, 'casual') > 0) return null;
  return doAt(s, pid, 'zmart', { type: 'buyClothing', tier: 'casual', store: 'zmart' }) ?? doAt(s, pid, 'qt_clothing', { type: 'buyClothing', tier: 'casual', store: 'qt_clothing' });
}

/** Pay the loan before it defaults (a payment covers the month). */
function loanDue(s: GameState, pid: string): Action | null {
  const p = s.players[pid]!;
  const c = cp(p);
  if (p.loan <= 0 || c.week.paidLoan || c.loanDueWeek > s.week) return null;
  return doAt(s, pid, 'bank', { type: 'loanPayment' });
}

function jobScore(s: GameState, p: PlayerState, job: Job, aim: Plan['jobAim']): [number, number] {
  const wage = listedWage(s, job.id);
  if (aim === 'wage') return [wage, 0];
  const dep = job.dependability === classic.DEPENDABILITY_TEN_IS_ZERO ? 0 : job.dependability;
  return [classic.maxDependability(dep, cp(p).degrees.length), wage];
}

function better(a: [number, number], b: [number, number]): boolean {
  return a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]);
}

/** Jobs the player qualifies for and can dress for, best first by the plan's aim. */
function jobChoices(s: GameState, pid: string, plan: Plan): Job[] {
  const p = s.players[pid]!;
  const c = cp(p);
  const suit = (tier: string) => {
    const o = classic.CLASSIC_CLOTHES.find((x) => x.tier === tier && x.store === 'qt_clothing')!;
    return Math.round(o.price * (s.classic?.index ?? 1));
  };
  return classic.CLASSIC_JOB_LIST.filter((j) => qualifies(s, p, j) && !c.week.turnedDown.includes(j.id))
    .filter((j) => (c.clothes[j.uniform] ?? 0) > 1 || classic.CLOTHING_TIER_ORDER.slice(classic.CLOTHING_TIER_ORDER.indexOf(j.uniform)).some((t) => c.clothes[t] > 1) || p.cash >= suit(j.uniform) + 100)
    .sort((x, y) => {
      const a = jobScore(s, p, x, plan.jobAim);
      const b = jobScore(s, p, y, plan.jobAim);
      return b[0] - a[0] || b[1] - a[1];
    });
}

function findJob(s: GameState, pid: string, plan: Plan, tried: Set<string>): Action | null {
  const p = s.players[pid]!;
  const c = cp(p);
  const options = jobChoices(s, pid, plan).filter((j) => !tried.has(j.id));
  // A job the player cannot dress for, and cannot afford to, is no job at all.
  const current = c.jobId && (weeksDressed(p) > 0 || p.cash >= suitPrice(s, needTier(p))) ? classic.CLASSIC_JOBS[c.jobId]! : null;
  const best = options.find((j) => j.id !== c.jobId);
  if (!best) return null;
  if (current) {
    const a = jobScore(s, p, best, plan.jobAim);
    const b = jobScore(s, p, current, plan.jobAim);
    const cur: [number, number] = plan.jobAim === 'wage' ? [c.wage * 1.15, 0] : b;
    if (!better(a, cur)) return null;
  }
  return doAt(s, pid, 'employment', { type: 'apply', jobId: best.id });
}

/** Exploit probe: a different job every week, for the +3 new-job happiness and +2 experience. */
function hopJob(s: GameState, pid: string, plan: Plan, tried: Set<string>): Action | null {
  const c = cp(s.players[pid]!);
  if (!plan.jobHop || !c.jobId || c.week.workSessions > 0) return null;
  const alt = jobChoices(s, pid, plan).find((j) => j.id !== c.jobId && !tried.has(j.id));
  return alt ? doAt(s, pid, 'employment', { type: 'apply', jobId: alt.id }) : null;
}

function raise(s: GameState, pid: string, plan: Plan, tried: Set<string>): Action | null {
  const c = cp(s.players[pid]!);
  if (!plan.raises || !c.jobId || tried.has('raise')) return null;
  if (listedWage(s, c.jobId) <= c.wage) return null;
  return doAt(s, pid, 'employment', { type: 'raise' });
}

function work(s: GameState, pid: string, sessions: number): Action | null {
  const p = s.players[pid]!;
  const c = cp(p);
  if (!c.jobId || c.week.workSessions >= sessions) return null;
  if (p.minutesLeft < classic.WORK_SESSION_HOURS * HOUR) return null;
  return doAt(s, pid, classic.CLASSIC_JOBS[c.jobId]!.employer, { type: 'work' });
}

function study(s: GameState, pid: string, plan: Plan): Action | null {
  const p = s.players[pid]!;
  const c = cp(p);
  if (c.degrees.length >= degreeTarget(s, plan)) return null;
  const open = c.enrolled.find((id) => !c.degrees.includes(id));
  if (open) return doAt(s, pid, 'university', { type: 'class', degreeId: open });
  const next = DEGREE_PATHS[plan.degreePath]!.find((id) => {
    if (c.degrees.includes(id)) return false;
    const deg = classic.CLASSIC_DEGREE_LIST.find((x) => x.id === id)!;
    return !deg.prereq || c.degrees.includes(deg.prereq);
  });
  if (!next) return null;
  const enroll: Action = { type: 'enroll', degreeId: next };
  // The fee must not eat into the rent and food money.
  if (p.cash - costAt(s, pid, 'university', enroll) < reserve(s, p)) return null;
  return doAt(s, pid, 'university', enroll);
}

// --- purchases -------------------------------------------------------------

function buyOnce(s: GameState, pid: string, node: string, itemId: string, margin: number): Action | null {
  const p = s.players[pid]!;
  if (cp(p).items.includes(itemId)) return null;
  const action: Action = { type: 'buyItem', itemId };
  if (p.cash < costAt(s, pid, node, action) + margin + reserve(s, p)) return null;
  return doAt(s, pid, node, action);
}

function purchases(s: GameState, pid: string, plan: Plan): Action | null {
  const p = s.players[pid]!;
  const c = cp(p);
  return (
    (plan.food === 'fridge' ? buyOnce(s, pid, 'socket_city', 'fridge', 300) : null) ??
    (plan.vehicle !== 'none' ? buyOnce(s, pid, 'auto', plan.vehicle, plan.vehicleMargin) : null) ??
    (plan.pet !== 'none' ? buyOnce(s, pid, 'pet_store', plan.pet, plan.funFloor) : null) ??
    (plan.housing === 'security' && c.housing === 'lowcost' && p.cash >= 1500 + reserve(s, p)
      ? doAt(s, pid, 'rent_office', { type: 'rent', housingId: 'security_apts' })
      : null)
  );
}

// --- happiness ---------------------------------------------------------------

interface Fun {
  source: FunSource;
  node: string;
  action: Action;
  /** Classic points if it pays in full now. */
  points: number;
  /** Does it pay now (once-per-turn rules, freshness)? 0..1. */
  share: number;
}

const FACE_SHARE = { smile: 1, meh: 0.5, frown: 0 } as const;

const APPLIANCES = ['microwave', 'vcr', 'stereo', 'color_tv', 'freezer', 'hot_tub', 'computer', 'stove'];
const BOOKS = ['atlas', 'dictionary', 'encyclopedia'];
const PETS = ['dragon', 'owl', 'clownfish', 'dog', 'cat', 'goldfish'];

/** Every happiness purchase or activity the plan allows, with whether it pays right now. */
function funOptions(s: GameState, pid: string, plan: Plan, tried: Set<string>): Fun[] {
  const p = s.players[pid]!;
  const c = cp(p);
  const w = c.week;
  const on = new Set(plan.fun);
  const out: Fun[] = [];
  const add = (source: FunSource, node: string, action: Action, points: number, vanillaPays: boolean) => {
    const face = describeAction(s, pid, action).face;
    const share = face ? FACE_SHARE[face] : vanillaPays ? 1 : 0;
    if (share > 0) out.push({ source, node, action, points, share });
  };
  if (on.has('relax')) add('relax', c.housing, { type: 'relax', minutes: classic.RELAXATION.relaxHours * HOUR }, 2, !w.relaxed);
  if (on.has('tickets')) {
    for (const id of ['theatre_tickets', 'concert_tickets', 'baseball_tickets']) {
      if (c.items.includes(id) || w.ticketsBought.includes(id)) continue;
      add('tickets', 'zmart', { type: 'buyItem', itemId: id }, 2, true);
    }
  }
  if (on.has('monolith')) {
    add('monolith', 'monolith', { type: 'buyFood', foodId: 'shakes' }, 2, !w.softDrinkHappiness);
    add('monolith', 'monolith', { type: 'buyFood', foodId: 'astro_chicken' }, 2, !w.fastFoodHappiness);
  }
  if (on.has('lottery')) add('lottery', 'blacks_market', { type: 'lottery' }, 2, !w.lotteryHappiness);
  if (on.has('suits')) add('suits', 'qt_clothing', { type: 'buyClothing', tier: 'business', store: 'qt_clothing' }, 2, true);
  if (on.has('outings')) {
    for (const o of classic.OUTING_LIST) add('outings', o.location, { type: 'activity', activityId: o.id }, o.happiness, false);
  }
  if (on.has('appliances')) {
    for (const id of APPLIANCES) {
      if (c.items.includes(id)) continue;
      const item = classic.CLASSIC_ITEMS[id]!;
      out.push({ source: 'appliances', node: 'socket_city', action: { type: 'buyItem', itemId: id }, points: classic.CLASSIC_HAPPINESS_MAP[`buy_${id}_socket`]?.amount as number ?? item.happiness, share: 1 });
    }
    for (const id of BOOKS) if (!c.items.includes(id)) out.push({ source: 'appliances', node: 'zmart', action: { type: 'buyItem', itemId: id }, points: 1, share: 1 });
  }
  if (on.has('pets')) {
    for (const id of PETS) if (!c.items.includes(id)) out.push({ source: 'pets', node: 'pet_store', action: { type: 'buyItem', itemId: id }, points: classic.EXPANSION_ITEMS[id]!.happiness + (classic.EXPANSION_ITEMS[id]!.weekly?.amount ?? 0) * 4, share: 1 });
  }
  // Life of Leisure pays nothing for a loan.
  const loanPays = !(c.variety && classic.LEISURE_NO_HAPPINESS.has('bank_loan'));
  if (on.has('loan') && loanPays && c.jobId && !c.inDefault && !tried.has('loan')) add('loan', 'bank', { type: 'applyLoan' }, 5, true);
  return out;
}

/**
 * The best happiness for the time and money: points that would pay now, over the hours it takes
 * (travel included) plus its price in hours of work. Keeps `funFloor` and the reserve back.
 */
function buyFun(s: GameState, pid: string, plan: Plan, tried: Set<string>): Action | null {
  const p = s.players[pid]!;
  let best: { score: number; action: Action } | null = null;
  const perHour = hourly(p);
  const floor = Math.max(plan.funFloor, reserve(s, p));
  for (const f of funOptions(s, pid, plan, tried)) {
    if (!enabledAt(s, pid, f.node, f.action)) continue;
    const cost = costAt(s, pid, f.node, f.action);
    if (p.cash - cost < floor) continue;
    const travel = p.node === f.node ? 0 : describeAction(s, pid, { type: 'travel', to: f.node }).minutes;
    const hours = (travel + describeAction(s, pid, f.action).minutes) / HOUR;
    const score = (f.points * f.share) / (hours + cost / perHour + 0.5);
    if (!best || score > best.score) best = { score, action: p.node === f.node ? f.action : { type: 'travel', to: f.node } };
  }
  return best?.action ?? null;
}

/** Exploit probe: pawn a cheap appliance so buying it again pays the first-purchase happiness. */
function pawnForRebuy(s: GameState, pid: string, plan: Plan): Action | null {
  if (!plan.pawnCycle) return null;
  const c = cp(s.players[pid]!);
  const id = ['microwave', 'vcr'].find((x) => c.items.includes(x));
  return id ? doAt(s, pid, 'pawn', { type: 'pawnItem', itemId: id }) : null;
}

/** Spare cash into the plan's stock, at most once a week (the broker costs 2 hours). */
function invest(s: GameState, pid: string, plan: Plan, keep: number): Action | null {
  if (plan.stocks === 'none') return null;
  const p = s.players[pid]!;
  const c = cp(p);
  if (p.cash < keep + 1000) return null;
  if (!c.week.brokerOpen) return doAt(s, pid, 'bank', { type: 'broker' });
  if (p.node !== 'bank') return null;
  const unit = describeAction(s, pid, { type: 'buyStock', stockId: plan.stocks, units: 1 }).cost;
  const units = Math.floor((p.cash - keep) / Math.max(1, unit));
  return units > 0 ? { type: 'buyStock', stockId: plan.stocks, units } : null;
}

// --- the player ----------------------------------------------------------------

/**
 * A strategy that plays `plan`. It remembers, within a week, what it already tried and was
 * refused, so a refusal never loops.
 */
export function planBot(plan: Plan): Strategy {
  const tried = new Map<string, Set<string>>();
  return (s, pid) => {
    const p = s.players[pid]!;
    const c = cp(p);
    const key = `${pid}:${s.week}`;
    let mine = tried.get(key);
    if (!mine) {
      mine = new Set();
      tried.clear();
      tried.set(key, mine);
    }
    const goals = s.config.goals;
    const v = classicGoalValues(s, p);
    const happyMet = v.happiness >= goals.happiness;
    const moneyMet = v.money >= goals.money;
    const studying = s.week <= plan.studyWeeks;

    const pickJob = (a: Action | null) => {
      if (a?.type === 'apply') mine!.add(a.jobId);
      if (a?.type === 'raise') mine!.add('raise');
      // One loan application a week: a refusal costs happiness.
      if (a?.type === 'applyLoan') mine!.add('loan');
      return a;
    };

    const meal = feed(s, pid);
    const action = first(
      meal,
      // Hungry and broke: earn the price of a meal before anything else.
      fed(p) ? null : work(s, pid, 99),
      payRent(s, pid),
      loanDue(s, pid),
      dress(s, pid),
      workForRent(s, pid),
      pickJob(findJob(s, pid, plan, mine)),
      // Short of the rent and food money: work for it before anything optional.
      p.cash < reserve(s, p) ? work(s, pid, 99) : null,
      happyMet ? null : pickJob(hopJob(s, pid, plan, mine)),
      pickJob(raise(s, pid, plan, mine)),
      work(s, pid, plan.workSessions),
      studying ? study(s, pid, plan) : null,
      purchases(s, pid, plan),
      happyMet ? null : pawnForRebuy(s, pid, plan),
      happyMet ? null : pickJob(buyFun(s, pid, plan, mine)),
      moneyMet ? null : invest(s, pid, plan, Math.max(plan.funFloor, 500, reserve(s, p))),
      study(s, pid, plan),
      work(s, pid, 99),
    );
    // A job hunt with nothing to do and no job: end the week rather than wander.
    if (action === END && !c.jobId) return END;
    return action;
  };
}
