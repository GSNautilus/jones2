/** Life of Leisure's outings: the Cinema, Stadium, Theme Park, Park and Lookout (content/classic/leisure.ts). */
import { OUTINGS, RELAXATION, outingHappinessId } from '../content/classic';
import type { Action, Delta } from '../types';
import { priceOf, type Ctx, type Spec } from './context';
import { d, happy, pay } from './effects';

/** An outing, or null if the action is not one. The building is closed in a game without the pack. */
export function leisureSpec(cx: Ctx, a: Action): Spec | string | null {
  if (a.type !== 'activity') return null;
  const o = OUTINGS[a.activityId];
  if (!o) return null;
  const { state, p, c, at } = cx;
  const price = o.price ? priceOf(state, o.price) : 0;
  return {
    label: price ? `${o.name} ($${price})` : o.name,
    hours: o.hours,
    cost: price,
    check: () => at(o.location),
    run: () => {
      const deltas: Delta[] = [];
      pay(p, price, o.name, deltas);
      if (o.relaxes) {
        const before = c.relaxation;
        c.relaxation = Math.min(RELAXATION.max, c.relaxation + RELAXATION.relaxGain);
        if (c.relaxation !== before) deltas.push(d('relaxation', c.relaxation - before, 'relaxing'));
      }
      happy(p, outingHappinessId(o.id), deltas, o.happiness);
      return { text: o.text, deltas };
    },
  };
}
