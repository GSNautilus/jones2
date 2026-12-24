/**
 * Life of Leisure's variety rule as the interface sees it: which happiness kind an action earns,
 * and the smiley for it. The rule itself is applied in effects.ts `happy`.
 */
import {
  CLASSIC_CLOTHES,
  CLASSIC_FOODS,
  HAPPINESS_KINDS,
  HAPPINESS_KIND_OF,
  OUTINGS,
  freshnessFace,
  ALL_CLASSIC_ITEMS,
  type Freshness,
  type HappinessKind,
} from '../content/classic';
import type { Action, PlayerState } from '../types';

/** The kind of wearing happiness an action earns, or null if it earns none that wears. */
export function actionKind(a: Action): HappinessKind | null {
  switch (a.type) {
    case 'activity':
      return OUTINGS[a.activityId]?.kind ?? null;
    case 'buyFood': {
      const food = CLASSIC_FOODS[a.foodId];
      return food?.happiness ? (HAPPINESS_KIND_OF[`buy_${food.id}`] ?? null) : null;
    }
    case 'buyItem':
      return ALL_CLASSIC_ITEMS[a.itemId]?.category === 'ticket' ? (HAPPINESS_KIND_OF[`buy_${a.itemId}`] ?? null) : null;
    case 'buyClothing':
      return CLASSIC_CLOTHES.find((o) => o.tier === a.tier && o.store === a.store)?.happiness ? 'shopping' : null;
    case 'lottery':
      return 'gambling';
    case 'relax':
      return 'home';
    default:
      return null;
  }
}

/** What a kind would pay now: its freshness, or a frown once it has been used this turn. */
export function kindFace(p: PlayerState, kind: HappinessKind): Freshness {
  const c = p.classic;
  if (c?.week.enjoyed?.includes(kind)) return 'frown';
  return freshnessFace(c?.variety?.[kind] ?? 0);
}

/** The smiley for an action, or undefined without the pack or for happiness that does not wear. */
export function actionFace(p: PlayerState, a: Action): Freshness | undefined {
  if (!p.classic?.variety) return undefined;
  const kind = actionKind(a);
  return kind ? kindFace(p, kind) : undefined;
}

/**
 * The kinds a building offers and their smileys, for the map tooltip. Empty without the pack.
 * Relaxing counts only at the player's own apartment.
 */
export function placeFaces(p: PlayerState, locationId: string): { kind: HappinessKind; name: string; face: Freshness }[] {
  const c = p.classic;
  if (!c?.variety) return [];
  return Object.values(HAPPINESS_KINDS)
    .filter((k) => k.places.includes(locationId) && (k.id !== 'home' || locationId === c.housing))
    .map((k) => ({ kind: k.id, name: k.name, face: kindFace(p, k.id) }));
}
