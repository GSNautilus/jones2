/**
 * Expansion packs for the classic ruleset (DESIGN decision log 2026-09-30, "Expansions"). Each
 * pack opens some of Riverton's closed buildings and brings their goods. Chosen at new game
 * time (`GameConfig.expansions`) and fixed for the game. None of this is from the original game:
 * every number here is ours.
 */
import type { ExpansionId, ExpansionLocationId, OpenLocationId } from './ids';
import { CLASSIC_ITEMS, type ClassicItem } from './items';
import { CLASSIC_LOCATIONS, type ClassicLocation } from './locations';

export interface Expansion {
  id: ExpansionId;
  name: string;
  /** One line for the new game screen. */
  blurb: string;
  /** Towns that have its buildings. */
  towns: readonly string[];
  locations: readonly ExpansionLocationId[];
}

export const EXPANSIONS: Record<ExpansionId, Expansion> = {
  wheels_whiskers: {
    id: 'wheels_whiskers',
    name: 'Wheels & Whiskers',
    blurb: "Honest Al's Autos sells rides that cut travel time; the Pet Store sells company that cheers you up.",
    towns: ['riverton'],
    locations: ['auto', 'pet_store'],
  },
  life_of_leisure: {
    id: 'life_of_leisure',
    name: 'Life of Leisure',
    blurb:
      'A cinema, a stadium, a theme park, a park and a lookout. Fun wears out with use and comes back while you leave it alone, so vary it. Happiness counts double; the goal defaults to 150.',
    towns: ['riverton'],
    locations: ['cinema', 'stadium', 'theme_park', 'park', 'lookout'],
  },
};

/** Life of Leisure's variety rule (content/classic/leisure.ts) is on whenever the pack is. */
export function hasVariety(expansions: readonly string[] | undefined): boolean {
  return !!expansions?.includes('life_of_leisure');
}

export const EXPANSION_LIST: Expansion[] = Object.values(EXPANSIONS);

export const EXPANSION_LOCATIONS: Record<ExpansionLocationId, ClassicLocation & { expansion: ExpansionId }> = {
  auto: {
    id: 'auto',
    name: "Honest Al's Autos",
    expansion: 'wheels_whiskers',
    openingHours: 'Open every week.',
    greetings: [
      "Welcome to Honest Al's! Every vehicle comes with a full tank of optimism.",
      "Honest Al's: we put the 'used' in used car.",
      "Welcome to Honest Al's. If it rolls, we sell it. If it doesn't, we push it.",
      "Step right up! At Honest Al's the only thing we inflate is the tyres.",
    ],
  },
  pet_store: {
    id: 'pet_store',
    name: 'Pet Store',
    expansion: 'wheels_whiskers',
    openingHours: 'Open every week.',
    greetings: [
      'Welcome to the Pet Store. Everything is for sale except the cat.',
      'Welcome! Our dragons are fire-rated and mostly house-trained.',
      'Welcome to the Pet Store, where every purchase is a lifelong commitment to vacuuming.',
      'Hello! The owl has been expecting you. The owl is always expecting you.',
    ],
  },
  cinema: {
    id: 'cinema',
    name: 'Cinema',
    expansion: 'life_of_leisure',
    openingHours: 'Open every week.',
    greetings: [
      'Welcome to the Cinema. Please silence your pager.',
      "Two hours of someone else's problems. Best deal in town.",
      'Welcome! The popcorn is fresh. Mostly.',
      "Tonight's feature: a man, a car, and an explosion. Same as last week.",
    ],
  },
  stadium: {
    id: 'stadium',
    name: 'Stadium',
    expansion: 'life_of_leisure',
    openingHours: 'Open every week.',
    greetings: [
      'Welcome to the Stadium! The home team is due a win. Any year now.',
      'Peanuts! Programs! Mild disappointment!',
      'Welcome! Box seats come with a roof and a better class of hot dog.',
      'The bleachers: where the sun is free and so is the shouting.',
    ],
  },
  theme_park: {
    id: 'theme_park',
    name: 'Theme Park',
    expansion: 'life_of_leisure',
    openingHours: 'Open every week.',
    greetings: [
      'Welcome to the Theme Park! Please keep your arms inside your budget.',
      'You must be this tall to ride. And this rich to skip the queue.',
      'Welcome! The rollercoaster has been inspected. By someone.',
      'Scream all you like. Everyone else is.',
    ],
  },
  park: {
    id: 'park',
    name: 'Park',
    expansion: 'life_of_leisure',
    openingHours: 'Open every week.',
    greetings: [
      'Fresh air, free of charge. The ducks are extra.',
      'Welcome to the Park. Please do not feed the joggers.',
      'The grass is greener here. We checked.',
      'A bench, a tree, and nobody asking you to work. Bliss.',
    ],
  },
  lookout: {
    id: 'lookout',
    name: 'Lookout',
    expansion: 'life_of_leisure',
    openingHours: 'Open every week.',
    greetings: [
      'You made it! The whole town, all at once. Worth the walk.',
      'From up here even the Factory looks pretty.',
      'Take your time. The view is not going anywhere.',
      'Breathe in. Nobody can sell you anything up here.',
    ],
  },
};

/**
 * Vehicles and pets, in shelf order. A vehicle's `travelFactor` scales the walking charge: on
 * Riverton a walk costs 2h per hour band, so 0.75 / 0.625 / 0.5 / 0.375 give ×1.5 / ×1.25 / ×1 /
 * ×0.75, rounded to whole hours (`rideHours`). Vehicles break down like appliances (1/51 a week
 * new, 1/36 second-hand) and the repair bill is a share of what was paid, so a sports car costs
 * the most to fix. Pets give happiness on purchase and, all but the goldfish, a `weekly` bonus
 * while owned; only the best pet paying that week counts, on top of the stove/microwave comfort.
 * Priced against the original's happiness (DESIGN decision log 2026-10-14, "Pet rebalance"): the
 * goldfish is a book, the cat and dog half a microwave, the clownfish and owl a hot tub plus one.
 */
export const EXPANSION_ITEMS: Record<string, ClassicItem> = {
  skateboard: {
    id: 'skateboard', name: 'Skateboard', category: 'vehicle', store: 'auto', price: 80, happiness: 1,
    travelFactor: 0.75, verb: 'Skated', notes: 'Travel ×1.5 instead of ×2 on Riverton.', wildWillyExempt: false,
  },
  bicycle: {
    id: 'bicycle', name: 'Bicycle', category: 'vehicle', store: 'auto', price: 240, happiness: 1,
    travelFactor: 0.625, verb: 'Cycled', notes: 'Travel ×1.25 instead of ×2 on Riverton.', wildWillyExempt: false,
  },
  used_car: {
    id: 'used_car', name: 'Used Car', category: 'vehicle', store: 'auto', price: 1500, happiness: 2,
    travelFactor: 0.5, verb: 'Drove', notes: 'Travel ×1 instead of ×2 on Riverton.', wildWillyExempt: false,
  },
  sports_car: {
    id: 'sports_car', name: 'Sports Car', category: 'vehicle', store: 'auto', price: 7500, happiness: 4,
    travelFactor: 0.375, verb: 'Raced', notes: 'Travel ×0.75 instead of ×2 on Riverton.', wildWillyExempt: false,
  },
  goldfish: {
    id: 'goldfish', name: 'Goldfish', category: 'pet', store: 'pet_store', price: 40, happiness: 1,
    notes: 'Swims along behind you.', wildWillyExempt: true,
  },
  cat: {
    id: 'cat', name: 'Cat', category: 'pet', store: 'pet_store', price: 300, happiness: 2,
    weekly: { amount: 1, every: 2 },
    notes: 'Follows you, when it feels like it.', wildWillyExempt: true,
  },
  dog: {
    id: 'dog', name: 'Dog', category: 'pet', store: 'pet_store', price: 400, happiness: 3,
    weekly: { amount: 1, every: 2 },
    notes: 'Follows you everywhere.', wildWillyExempt: true,
  },
  clownfish: {
    id: 'clownfish', name: 'Clownfish', category: 'pet', store: 'pet_store', price: 1000, happiness: 3,
    weekly: { amount: 1, every: 1 },
    notes: 'Follows you around town. Do not ask how.', wildWillyExempt: true,
  },
  owl: {
    id: 'owl', name: 'Owl', category: 'pet', store: 'pet_store', price: 1000, happiness: 3,
    weekly: { amount: 1, every: 1 },
    notes: 'Flies along behind you.', wildWillyExempt: true,
  },
  dragon: {
    id: 'dragon', name: 'Dragon', category: 'pet', store: 'pet_store', price: 5000, happiness: 5,
    weekly: { amount: 2, every: 1 },
    notes: 'Flies along behind you. Mind the hedges.', wildWillyExempt: true,
  },
};

export const EXPANSION_ITEM_LIST: ClassicItem[] = Object.values(EXPANSION_ITEMS);

/** Every item the classic ruleset knows: the original's 19 and the expansions' goods. */
export const ALL_CLASSIC_ITEMS: Record<string, ClassicItem> = { ...CLASSIC_ITEMS, ...EXPANSION_ITEMS };

/** Name, greetings and quotes for any openable building. */
export function locationInfo(id: string): ClassicLocation | undefined {
  return CLASSIC_LOCATIONS[id as keyof typeof CLASSIC_LOCATIONS] ?? EXPANSION_LOCATIONS[id as ExpansionLocationId];
}

/** The expansions a town can host. */
export function expansionsFor(townId: string): Expansion[] {
  return EXPANSION_LIST.filter((x) => x.towns.includes(townId));
}

/** Is this building open in a game with these expansions? The 13 classic buildings always are. */
export function isOpenLocation(id: string | null | undefined, expansions: readonly string[] | undefined): id is OpenLocationId {
  if (!id) return false;
  if (CLASSIC_LOCATIONS[id as keyof typeof CLASSIC_LOCATIONS]) return true;
  const x = EXPANSION_LOCATIONS[id as ExpansionLocationId];
  return !!x && !!expansions?.includes(x.expansion);
}

/** Why a config's expansions are not playable, or null. */
export function expansionProblem(townId: string, expansions: readonly string[] | undefined): string | null {
  for (const id of expansions ?? []) {
    const x = EXPANSIONS[id as ExpansionId];
    if (!x) return `Unknown expansion: ${id}`;
    if (!x.towns.includes(townId)) return `${x.name} needs the Jones 2 map`;
  }
  return null;
}
