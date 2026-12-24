/**
 * Computer opponents: named rivals, each a plan (plan.ts) in one of three strengths, and the code
 * that plays their weeks. A seat is a computer's when its `PlayerSetup.rival` names one.
 *
 * Strength is how soon a rival wins alone at the default goals, measured with the balance lab
 * (30 seeds each, 2026-12-24): hard about week 20 on the ring, 23 on Riverton, 28 with Life of
 * Leisure; medium 23 / 27-30 / 32-38; easy 33-37 / 39-52 / 44-60. A plan must hold its level with
 * and without the packs: the lab's best base-game plan needs 66 weeks once Life of Leisure is on.
 */
import { applyAction, type GameState, type PlayerId } from '@jones2/sim';
import { planBot } from './bot';
import { END } from './helpers';
import { BASE_PLAN, fitPlan, type Plan } from './plan';

export type RivalLevel = 'easy' | 'medium' | 'hard';

export interface Rival {
  id: string;
  name: string;
  level: RivalLevel;
  /** A few words on how they play, for the new game screen. */
  style: string;
  plan: Plan;
}

const STRONG: Plan = {
  ...BASE_PLAN,
  extraDegrees: 0,
  studyWeeks: 60,
  workSessions: 3,
  raises: false,
  food: 'fridge',
  fun: ['relax', 'tickets', 'monolith', 'lottery', 'suits', 'outings', 'appliances', 'pets'],
  funFloor: 800,
  vehicle: 'bicycle',
};

export const RIVAL_LIST: readonly Rival[] = [
  {
    id: 'penny',
    name: 'Penny',
    level: 'easy',
    style: 'big spender',
    plan: {
      ...BASE_PLAN,
      extraDegrees: 0,
      studyWeeks: 0,
      workSessions: 6,
      fun: ['relax', 'tickets', 'monolith', 'lottery', 'suits', 'appliances'],
      funFloor: 100,
      vehicle: 'skateboard',
      pet: 'cat',
    },
  },
  {
    id: 'walt',
    name: 'Walt',
    level: 'easy',
    style: 'lives for the job',
    plan: { ...BASE_PLAN, jobAim: 'career', workSessions: 6, fun: ['relax', 'tickets', 'monolith', 'appliances'], vehicle: 'bicycle' },
  },
  {
    id: 'nora',
    name: 'Nora',
    level: 'medium',
    style: 'eternal student',
    plan: { ...BASE_PLAN, extraDegrees: 3, studyWeeks: 30, workSessions: 3, fun: ['relax', 'tickets', 'monolith', 'appliances', 'outings'] },
  },
  {
    id: 'gus',
    name: 'Gus',
    level: 'medium',
    style: 'cars and pets',
    plan: { ...STRONG, degreePath: 'trade', extraDegrees: 1, studyWeeks: 16, workSessions: 5, raises: true, food: 'fast', funFloor: 150, vehicle: 'used_car' },
  },
  { id: 'vera', name: 'Vera', level: 'hard', style: 'wastes nothing', plan: { ...STRONG, degreePath: 'trade' } },
  {
    id: 'max',
    name: 'Max',
    level: 'hard',
    style: 'does it all',
    plan: { ...STRONG, degreePath: 'engineering', workSessions: 4, studyWeeks: 16, funFloor: 300, pet: 'cat' },
  },
];

export const RIVALS: Readonly<Record<string, Rival>> = Object.fromEntries(RIVAL_LIST.map((r) => [r.id, r]));

/** The rival playing a seat, or null for a person. An id this build does not know still gets played. */
export function rivalOf(state: GameState, playerId: PlayerId): Rival | null {
  const id = state.config.players.find((p) => p.id === playerId)?.rival;
  return id ? (RIVALS[id] ?? RIVALS.nora!) : null;
}

/** Far more than any week needs; only stops a bot that would never end its week. */
const MAX_ACTIONS = 400;

/** Play one computer seat's whole week and end it. Deterministic: the same state gives the same week. */
export function playRivalWeek(state: GameState, playerId: PlayerId, rival: Rival): GameState {
  const bot = planBot(fitPlan(rival.plan, state.config.expansions ?? []));
  let s = state;
  for (let i = 0; i < MAX_ACTIONS && !s.players[playerId]!.weekDone; i++) {
    const r = applyAction(s, playerId, bot(s, playerId, () => 0));
    if (!r.ok) break;
    s = r.state;
  }
  if (!s.players[playerId]!.weekDone) {
    const r = applyAction(s, playerId, END);
    if (!r.ok) throw new Error(`${rival.name} could not end the week: ${r.reason}`);
    s = r.state;
  }
  return s;
}

/**
 * Play every computer seat whose turn has come: in turn order, up to the next person who still
 * has a week to play (or to the end of the week). A state with no computers comes back as it is.
 */
export function playRivals(state: GameState): GameState {
  let s = state;
  while (s.phase === 'playing') {
    const next = s.playerOrder.find((id) => !s.players[id]!.weekDone);
    const rival = next ? rivalOf(s, next) : null;
    if (!next || !rival) break;
    s = playRivalWeek(s, next, rival);
  }
  return s;
}
