import { GOAL_MAX, GOAL_MIN, LEISURE_HAPPINESS_GOAL, VARIETY, hasVariety } from '../content/classic';
import type { GoalTargets } from '../types';
import { DEFAULT_GOALS } from './config';

/** Classic goals are 10..100 points each; the original's default is 50 across the board. */
export const CLASSIC_DEFAULT_GOALS: GoalTargets = { ...DEFAULT_GOALS };

/** The default goals for a game with these packs: Life of Leisure raises happiness to 150 (doubled scale). */
export function classicDefaultGoals(expansions?: readonly string[]): GoalTargets {
  return hasVariety(expansions) ? { ...DEFAULT_GOALS, happiness: LEISURE_HAPPINESS_GOAL } : { ...DEFAULT_GOALS };
}

/** The highest happiness goal: 100, or 200 with Life of Leisure's doubled scale. */
export function classicHappinessGoalMax(expansions?: readonly string[]): number {
  return hasVariety(expansions) ? GOAL_MAX * VARIETY.scale : GOAL_MAX;
}

/** Clamp a set of classic goal targets into the legal 10..100 range. */
export function clampGoals(g: GoalTargets): GoalTargets {
  const c = (v: number) => Math.min(GOAL_MAX, Math.max(GOAL_MIN, Math.round(v)));
  return { money: c(g.money), happiness: c(g.happiness), education: c(g.education), career: c(g.career) };
}
