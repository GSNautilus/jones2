/**
 * Life of Leisure (DESIGN decision log 2026-10-14, "Second expansion, Life of Leisure" and "Life of
 * Leisure buildings"). Two halves, both data:
 *  - the outings the five new buildings sell, and
 *  - the variety rule: every repeatable happiness source belongs to a kind, and a kind wears out
 *    with use (a step a use) and recovers while left alone (a step per two whole weeks unused).
 *    One kind pays once per turn.
 * With the pack on every happiness number is doubled (`VARIETY.scale`), so the three freshness steps
 * pay full / half / 0 in whole numbers. None of this is from the original game.
 */
import type { ExpansionLocationId } from './ids';

export type HappinessKind =
  | 'fast_food'
  | 'groceries'
  | 'shows'
  | 'sports'
  | 'films'
  | 'thrills'
  | 'outdoors'
  | 'scenery'
  | 'shopping'
  | 'home'
  | 'gambling';

/** The one shared setting every kind wears and recovers by (decision (d)). */
export const VARIETY = {
  /** Freshness steps below full: full, half, spent. */
  steps: 2,
  /** Steps a use costs. */
  lostPerUse: 1,
  /** Whole weeks a kind must be left alone to get one step back; a use starts the count again. */
  weeksPerStep: 2,
  /** Every happiness number is multiplied by this with the pack on. */
  scale: 2,
} as const;

/**
 * Happiness the pack switches off: progress elsewhere (a new job, a raise, a degree) and borrowing
 * would otherwise pay most of the happiness goal by the way, and the pack's happiness should come
 * from leisure (DESIGN decision log 2026-10-14, "Life of Leisure: no happiness from progress").
 * Penalties (a refused job or loan) still apply.
 */
export const LEISURE_NO_HAPPINESS: ReadonlySet<string> = new Set(['new_job', 'raise', 'new_degree', 'bank_loan']);

/** The pack's default happiness goal, on the doubled scale (75 classic points). */
export const LEISURE_HAPPINESS_GOAL = 150;

/** Happiness is capped at 100 classic points; doubled with the pack. */
export const CLASSIC_HAPPINESS_CAP = 100;

export interface HappinessKindInfo {
  id: HappinessKind;
  name: string;
  /** The buildings where this kind is earned, for the map tooltip. */
  places: readonly string[];
}

export const HAPPINESS_KINDS: Record<HappinessKind, HappinessKindInfo> = {
  fast_food: { id: 'fast_food', name: 'Fast food', places: ['monolith'] },
  groceries: { id: 'groceries', name: 'Groceries', places: ['blacks_market'] },
  shows: { id: 'shows', name: 'Shows', places: ['zmart'] },
  sports: { id: 'sports', name: 'Sports', places: ['zmart', 'stadium'] },
  films: { id: 'films', name: 'Films', places: ['cinema'] },
  thrills: { id: 'thrills', name: 'Thrills', places: ['theme_park'] },
  outdoors: { id: 'outdoors', name: 'Outdoors', places: ['park'] },
  scenery: { id: 'scenery', name: 'Scenery', places: ['lookout'] },
  shopping: { id: 'shopping', name: 'Shopping', places: ['qt_clothing'] },
  home: { id: 'home', name: 'Relaxing', places: ['lowcost', 'security_apts'] },
  gambling: { id: 'gambling', name: 'Gambling', places: ['blacks_market'] },
};

export type LeisureLocationId = Extract<ExpansionLocationId, 'cinema' | 'stadium' | 'theme_park' | 'park' | 'lookout'>;

export interface Outing {
  id: string;
  name: string;
  location: LeisureLocationId;
  /** Base price, economy-indexed like Z-Mart's. 0 = free. */
  price: number;
  /** Hours charged to the week, on top of travel. */
  hours: number;
  /** Happiness in classic points (doubled in play). */
  happiness: number;
  kind: HappinessKind;
  /** Also raises the Relaxation stat as a Relax at home does. */
  relaxes?: boolean;
  /** What the event log says. */
  text: string;
}

/** Shelf order within each building. */
export const OUTINGS: Record<string, Outing> = {
  matinee: { id: 'matinee', name: 'Matinee', location: 'cinema', price: 15, hours: 2, happiness: 3, kind: 'films', text: 'Caught a matinee.' },
  evening_show: {
    id: 'evening_show', name: 'Evening show with popcorn', location: 'cinema', price: 30, hours: 3, happiness: 4, kind: 'films',
    text: 'Saw the evening show, with popcorn.',
  },
  bleachers: { id: 'bleachers', name: 'Bleachers', location: 'stadium', price: 25, hours: 4, happiness: 3, kind: 'sports', text: 'Cheered from the bleachers.' },
  box_seats: { id: 'box_seats', name: 'Box seats', location: 'stadium', price: 120, hours: 4, happiness: 5, kind: 'sports', text: 'Watched the game from a box.' },
  day_pass: { id: 'day_pass', name: 'Day pass', location: 'theme_park', price: 90, hours: 8, happiness: 7, kind: 'thrills', text: 'Spent the day riding everything.' },
  fast_pass: { id: 'fast_pass', name: 'Fast pass', location: 'theme_park', price: 180, hours: 5, happiness: 7, kind: 'thrills', text: 'Skipped every queue with a fast pass.' },
  stroll: { id: 'stroll', name: 'Stroll', location: 'park', price: 0, hours: 2, happiness: 2, kind: 'outdoors', relaxes: true, text: 'Took a stroll in the park.' },
  picnic: { id: 'picnic', name: 'Picnic', location: 'park', price: 15, hours: 3, happiness: 3, kind: 'outdoors', relaxes: true, text: 'Had a picnic in the park.' },
  view: { id: 'view', name: 'Take in the view', location: 'lookout', price: 0, hours: 1, happiness: 4, kind: 'scenery', text: 'Took in the view from the lookout.' },
};

export const OUTING_LIST: Outing[] = Object.values(OUTINGS);

/** The happiness-table id an outing's happiness is applied under. */
export function outingHappinessId(id: string): string {
  return `outing_${id}`;
}

/**
 * Which kind each repeatable happiness source wears, by its happiness-table id. One-time sources
 * (a new job, a raise, a degree, an item's first purchase) and passive weekly comfort (stove or
 * microwave, pets) are not here: they never wear. Z-Mart's Baseball Tickets share the Stadium's
 * "sports"; Theatre and Concert Tickets share "shows". Monolith's food and drinks are one kind.
 */
export const HAPPINESS_KIND_OF: Record<string, HappinessKind> = {
  buy_cheeseburger: 'fast_food',
  buy_astro_chicken: 'fast_food',
  buy_colas: 'fast_food',
  buy_shakes: 'fast_food',
  buy_fresh_food_1_week: 'groceries',
  buy_fresh_food_2_weeks: 'groceries',
  buy_fresh_food_4_weeks: 'groceries',
  buy_baseball_tickets: 'sports',
  buy_theatre_tickets: 'shows',
  buy_concert_tickets: 'shows',
  buy_dress_clothes: 'shopping',
  buy_business_suit: 'shopping',
  relax_first_this_turn: 'home',
  buy_lottery_tickets: 'gambling',
  ...Object.fromEntries(OUTING_LIST.map((o) => [outingHappinessId(o.id), o.kind])),
};

/** Delta notes for the outings' happiness ids. */
export const LEISURE_HAPPINESS_LABEL: Record<string, string> = Object.fromEntries(
  OUTING_LIST.map((o) => [outingHappinessId(o.id), o.name]),
);

/** How fresh a kind is, as the smiley shows it. */
export type Freshness = 'smile' | 'meh' | 'frown';

/** Steps worn (0 = fresh) to the smiley. */
export function freshnessFace(worn: number): Freshness {
  if (worn <= 0) return 'smile';
  return worn >= VARIETY.steps ? 'frown' : 'meh';
}

/** What a use pays on the doubled scale, `worn` steps below full: full / half / 0. */
export function freshPayout(classicPoints: number, worn: number): number {
  const left = Math.max(0, VARIETY.steps - worn);
  return Math.round((classicPoints * VARIETY.scale * left) / VARIETY.steps);
}
