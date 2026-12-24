/** Small shared mutators for the classic ruleset: deltas, happiness-table lookups, payments. */
import {
  CLASSIC_HAPPINESS_CAP,
  CLASSIC_HAPPINESS_MAP,
  HAPPINESS_KIND_OF,
  LEISURE_HAPPINESS_LABEL,
  LEISURE_NO_HAPPINESS,
  VARIETY,
  freshPayout,
} from '../content/classic';
import { applyDelta, clamp, round2 } from '../helpers';
import type { Delta, PlayerState } from '../types';

export function d(stat: Delta['stat'], amount: number, note?: string): Delta {
  return note ? { stat, amount, note } : { stat, amount };
}

/**
 * Apply one row of the classic happiness table by id. `override` is for the rows whose amount is
 * a range or whose value lives in another table.
 *
 * With Life of Leisure (`variety` present) every amount is doubled, a new job, a raise, a degree and a
 * loan pay nothing (`LEISURE_NO_HAPPINESS`), and a source that belongs to a happiness kind pays once a
 * turn per kind, by how fresh the kind is, and wears it a step.
 */
export function happy(p: PlayerState, id: string, deltas: Delta[], override?: number): void {
  const entry = CLASSIC_HAPPINESS_MAP[id];
  const base = override ?? (typeof entry?.amount === 'number' ? entry.amount : 0);
  if (!base) return;
  const label = entry?.label ?? LEISURE_HAPPINESS_LABEL[id] ?? id;
  const c = p.classic;
  if (!c?.variety) {
    deltas.push(applyDelta(p, d('happiness', base, label)));
    return;
  }
  if (LEISURE_NO_HAPPINESS.has(id)) return;
  let amount = base * VARIETY.scale;
  const kind = HAPPINESS_KIND_OF[id];
  if (kind && base > 0) {
    const used = c.week.enjoyed ?? [];
    if (used.includes(kind)) return;
    c.week.enjoyed = [...used, kind];
    const worn = c.variety[kind] ?? 0;
    amount = freshPayout(base, worn);
    c.variety[kind] = Math.min(VARIETY.steps, worn + VARIETY.lostPerUse);
  }
  const before = p.happiness;
  p.happiness = clamp(round2(before + amount), 0, CLASSIC_HAPPINESS_CAP * VARIETY.scale);
  const applied = round2(p.happiness - before);
  if (applied) deltas.push(d('happiness', applied, label));
}

/** Every happiness number is doubled with Life of Leisure on. */
export function happinessScale(p: PlayerState): number {
  return p.classic?.variety ? VARIETY.scale : 1;
}

/**
 * Week start with Life of Leisure: a worn kind left alone all last week counts one more week of
 * rest, and every `VARIETY.weeksPerStep` weeks of rest bring one step back; a kind used last week
 * starts its count again. Runs before the week's flags are reset.
 */
export function recoverVariety(p: PlayerState): void {
  const c = p.classic;
  if (!c?.variety) return;
  const used = c.week.enjoyed ?? [];
  const rest: Record<string, number> = {};
  for (const [kind, worn] of Object.entries(c.variety)) {
    if (used.includes(kind)) {
      rest[kind] = 0;
      continue;
    }
    const weeks = (c.varietyRest?.[kind] ?? 0) + 1;
    if (weeks < VARIETY.weeksPerStep) rest[kind] = weeks;
    else if (worn > 1) {
      c.variety[kind] = worn - 1;
      rest[kind] = 0;
    } else delete c.variety[kind];
  }
  c.varietyRest = rest;
}

/** Spend cash, floored at zero: start-of-week events never push a player negative. */
export function spend(p: PlayerState, amount: number, note: string, deltas: Delta[]): number {
  const paid = Math.min(p.cash, Math.max(0, Math.round(amount)));
  if (paid > 0) deltas.push(applyDelta(p, d('cash', -paid, note)));
  return paid;
}

/** Pay a price the caller has already checked the player can afford. */
export function pay(p: PlayerState, amount: number, note: string, deltas: Delta[]): void {
  if (amount) deltas.push(applyDelta(p, d('cash', -Math.round(amount), note)));
}

export function earn(p: PlayerState, amount: number, note: string, deltas: Delta[]): void {
  if (amount) deltas.push(applyDelta(p, d('cash', Math.round(amount), note)));
}
