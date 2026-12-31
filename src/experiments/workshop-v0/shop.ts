/**
 * What the workshop owns: material, hearts, finished golems, the plan on the bench, and the one
 * expedition under way. Pure and savable; time only comes in as an argument.
 *
 * Making uses material up, expeditions leave wear behind, and what golems do to a place stays done.
 * The heart is the golem and the body its vessel: a heart that moves takes its name and past along, and what
 * was worked into a body stays in that body. A lost body is lost; its heart can be fetched and wake again.
 */
import type { RuneType, TraitType } from '../../types';
import { FOES, SEALS, STEP, advance, createWorld, layerAt, recall as callBack, type Foe, type FoeKind, type Layer, type Report, type SimEvent, type World, type Wreck } from '../live-expedition-v0/sim';
import { BODIES, BODY_NAME, ELEMENTS, ELEMENT_NAME, FIRST_ID, MAX_GAINS, RUNES, callName, castOf, dice, firstHeart, forgeHeart, fullOf, gainOf, giftsOf, golemName, madeOf, quicken, shapeOf, type Boost, type Element, type Gain, type Golem, type Heart, type Mat, type Plan, type Tale } from './model';
import { RECORDS, legendTitle, legendsOf } from './lore';
import { PLACES, ROOM, SITES, type PlaceId } from './places';

export const SHOP_KEY = 'golem_builder_workshop_v0_state'; /** A workshop from before hearts carried the names, as it was. */ export const OLD_KEY = `${SHOP_KEY}_before_v4`;
/** Room in the waiting hall, and on the shelf. */
export const MAX_GOLEMS = 6; export const MAX_HEARTS = 12;
/** One body is about what one trip to a first layer brings home. */
export const BODY_COST = 6; export const BODY_BACK = 3; export const HEART_COST = 2; export const HEART_BACK = 1;
/** One piece of the same material mends this much, in this many milliseconds. */
export const MEND = 25; export const MEND_MS = 8000;
/** How many expeditions a beaten keeper stays away. */
export const FOE_AWAY = 3;
/** How many designs can be kept. */
export const MAX_DESIGNS = 12;
/** What the first, second and third strengthening take, in the golem's own material. */
export const GROW_COST = [4, 6, 8];
/** How long a name may be, how much of a golem's past is written out, and how many departed ones are remembered. */
export const NAME_MAX = 10; export const LOG_MAX = 5; export const GONE_MAX = 40;
export { SEALS };

/** A design is not a golem: it only remembers what went into one, never its condition or its heart. */
export interface Design { id: string; body: Mat; rune: RuneType; element: Element }

/** One that is no more: a heart that was broken up, or, from older workshops, a golem whose heart is not known. */
export interface Gone { id: string; name: string; element?: Element; tale?: Tale; body?: Mat; rune?: RuneType; gains?: Gain[]; /** Where it was lost. */ place?: PlaceId; layer?: Layer; broken?: true }

export interface TripReport extends Report {
  name: string; heart: Heart; place: PlaceId; found: Record<Element, number>; runes: Record<RuneType, number>;
  /** Hearts of lost golems it brought back. */ rescued: Heart[];
  /** It broke the way open. */ opened: boolean;
  /** The seal gave way to what it brought. */ unsealed: boolean;
  /** With what it brought home, the last room is found. */ room?: true;
}
/** What past expeditions have done to a place. */
export interface Spot { rubble: number; wrecks: Wreck[]; /** Keepers that were beaten, and until how many expeditions have set out they stay away. One that stands alone stays beaten. */ away: Record<string, number> }
export interface Shop {
  v: 4; nextId: number; trips: number; serials: Record<Element, number>;
  stock: Record<Mat, number>; cores: Record<Element, number>; runes: Record<RuneType, number>;
  hearts: Heart[]; /** Hearts lying somewhere out there with a wreck. */ strayed: Heart[];
  golems: Golem[];
  /** The plan on the bench. With `of`, a finished golem is being rebuilt. Nothing is used up until it wakes. */
  plan: Plan & { of?: string };
  /** Designs worth making again. */ designs: Design[];
  /** Abilities that have appeared in a golem at least once. */ seen: TraitType[];
  /** Those that are no more, newest first. */ gone: Gone[];
  /** Signs and records that golems came home with. */ found: string[];
  /** The golem that has just woken and still stands on the wheel. */ fresh?: string;
  /** Places one of its golems can get into, or could. */ places: PlaceId[]; /** Those a golem has set foot in: only they have a name. */ reached: PlaceId[]; spots: Record<PlaceId, Spot>;
  /** Warped crystals set into the seal of the ruins. */ seals: number;
  away?: { id: string; place: PlaceId; world: World; at: number };
  report?: TripReport;
  orders: { place: PlaceId; layer: Layer; keep: number };
  /** Steps already done once; their button no longer glows. */ knows: string[];
}

const none = <T extends string>(ids: readonly T[]) => Object.fromEntries(ids.map((id) => [id, 0])) as Record<T, number>;
const openFrom = (id: PlaceId, seals: number) => !SITES[id].key && (!SITES[id].sealed || seals >= SEALS);
export function createShop(): Shop {
  return {
    v: 4, nextId: 1, trips: 0, serials: none(ELEMENTS), stock: { clay: 0, wood: 6, stone: 9, iron: 0 }, cores: { fire: 4, water: 0, wind: 4, earth: 0 }, runes: { attack: 2, defense: 0, speed: 1, regen: 0 },
    hearts: [], strayed: [], golems: [], plan: { body: 'stone', rune: 'attack' }, designs: [], seen: [], gone: [], found: [], places: PLACES.filter((id) => openFrom(id, 0)), reached: PLACES.filter((id) => openFrom(id, 0)),
    spots: Object.fromEntries(PLACES.map((id) => [id, { rubble: SITES[id].rubble ? 100 : 0, wrecks: [], away: {} }])) as Record<PlaceId, Spot>, seals: 0, orders: { place: 'region_quarry', layer: 1, keep: 40 }, knows: [],
  };
}
export const learn = (shop: Shop, what: string): Shop => (shop.knows.includes(what) ? shop : { ...shop, knows: [...shop.knows, what] });
export const heartOf = (shop: Shop, plan: Plan | undefined) => shop.hearts.find((heart) => heart.id === plan?.heart);
export const golemOf = (shop: Shop, id: string | undefined) => shop.golems.find((golem) => golem.id === id);
export const holderOf = (shop: Shop, heartId: string) => shop.golems.find((golem) => golem.heart === heartId);
export const giftsIn = (shop: Shop, plan: Plan): TraitType[] => giftsOf(plan, heartOf(shop, plan));
/** Golems standing in the waiting hall: not out, not on the bench. */
export const waiting = (shop: Shop) => shop.golems.filter((golem) => golem.id !== shop.away?.id && golem.id !== shop.fresh && golem.id !== shop.plan.of);
const change = (shop: Shop, id: string, next: Partial<Golem>): Shop => ({ ...shop, golems: shop.golems.map((golem) => (golem.id === id ? { ...golem, ...next } : golem)) });
/** Only when everything is lost does the earth under the workshop give enough for one more golem. */
function never(shop: Shop): Shop {
  if (shop.golems.some((golem) => heartOf(shop, golem))) return shop; let next = shop;
  if (!next.hearts.length && !ELEMENTS.some((id) => next.cores[id] >= HEART_COST)) next = { ...next, cores: { ...next.cores, earth: HEART_COST } };
  if (next.golems.length) return next;
  if (!BODIES.some((id) => next.stock[id] >= BODY_COST)) next = { ...next, stock: { ...next.stock, clay: BODY_COST } };
  return RUNES.some((id) => next.runes[id] > 0) ? next : { ...next, runes: { ...next.runes, attack: 1 } };
}

// ---------------------------------------------------------------- hearts

/** The shapes of the hearts made last. */
const lately = (hearts: Heart[]) => hearts.flatMap((heart) => heart.form ?? []).slice(-5);
export const canForge = (shop: Shop, element: Element) => shop.cores[element] >= HEART_COST && shop.hearts.length < MAX_HEARTS;
export function forge(shop: Shop, element: Element, seed: number): Shop {
  if (!canForge(shop, element)) return shop; const serial = shop.serials[element] + 1; const heart = quicken(forgeHeart({ [element]: 1 }, seed, `h${shop.nextId}`, serial), lately(shop.hearts));
  return { ...shop, nextId: shop.nextId + 1, serials: { ...shop.serials, [element]: serial }, cores: { ...shop.cores, [element]: shop.cores[element] - HEART_COST }, hearts: [...shop.hearts, heart] };
}
/** A heart that has been someone. */
export const storied = (heart: Heart) => !!(heart.first || heart.name || heart.tale);
/** Break a heart up for part of its material. One that is inside a golem has to come out first. This is the one end that cannot be undone. */
export function breakUp(shop: Shop, id: string): Shop {
  const heart = shop.hearts.find((item) => item.id === id); if (!heart || heart.first || holderOf(shop, id)) return shop; const { plan } = shop;
  return never({ ...shop, plan: plan.heart === id ? { ...plan, heart: undefined } : plan, hearts: shop.hearts.filter((item) => item.id !== id), gone: storied(heart) ? [{ id, name: callName(heart), element: heart.element, tale: heart.tale, broken: true as const }, ...shop.gone].slice(0, GONE_MAX) : shop.gone, cores: { ...shop.cores, [heart.element]: shop.cores[heart.element] + HEART_BACK } });
}

// ---------------------------------------------------------------- the bench: plan first, pay when it wakes

const plans = (shop: Shop, next: Partial<Plan>): Shop => (shop.fresh ? shop : { ...shop, plan: { ...shop.plan, ...next } });
export const setBody = (shop: Shop, body: Mat) => plans(shop, { body });
export const setRune = (shop: Shop, rune: RuneType) => plans(shop, { rune });
export function mount(shop: Shop, id: string | undefined): Shop {
  if (id !== undefined && (!shop.hearts.some((heart) => heart.id === id) || holderOf(shop, id)?.id === (shop.away?.id ?? '-'))) return shop; return plans(shop, { heart: id });
}
/** The finished body the plan would wake up in. With another material it is another body, made new; the old one stays as it is. */
const vesselOf = (shop: Shop) => { const old = golemOf(shop, shop.plan.of); return old?.body === shop.plan.body ? old : undefined; };
/** What waking the plan would use up. A body that is there already only pays for another rune. */
export function bill(shop: Shop): { body: number; rune: number } { const own = vesselOf(shop); return { body: own ? 0 : BODY_COST, rune: own?.rune === shop.plan.rune ? 0 : 1 }; }
/** Who moves when the plan wakes: the body its heart leaves, and the heart that has to make way. */
export function moving(shop: Shop): { from?: Golem; out?: Heart } {
  const { plan } = shop; const holder = plan.heart ? holderOf(shop, plan.heart) : undefined; const own = vesselOf(shop); const out = own && plan.heart && own.heart !== plan.heart ? heartOf(shop, own) : undefined; return { ...(holder && holder.id !== own?.id ? { from: holder } : {}), ...(out ? { out } : {}) };
}
export type Lack = 'heart' | 'body' | 'rune' | 'room';
export function lacks(shop: Shop): Lack | undefined {
  const { plan } = shop; const cost = bill(shop); if (!heartOf(shop, plan)) return 'heart'; if (shop.stock[plan.body] < cost.body) return 'body'; if (shop.runes[plan.rune] < cost.rune) return 'rune'; return !vesselOf(shop) && shop.golems.length >= MAX_GOLEMS ? 'room' : undefined;
}
/** The heart wakes in the planned body. A golem with a new ability brings the place it opens into view. */
export function awaken(shop: Shop): Shop {
  if (shop.fresh || lacks(shop)) return shop; const { plan } = shop; const cost = bill(shop); const own = vesselOf(shop); const id = own?.id ?? `g${shop.nextId}`; const gifts = giftsIn(shop, plan);
  const { form: _, ...plain } = castOf(heartOf(shop, plan)!); const golem: Golem = own ? { ...own, rune: plan.rune, heart: plan.heart, cast: own.cast ?? plain } : { id, body: plan.body, rune: plan.rune, heart: plan.heart, fn: 100, cast: castOf(heartOf(shop, plan)!) };
  const rest = shop.golems.map((item) => (item.id !== id && item.heart === plan.heart ? emptied(item) : item));
  // A new body is grown by the heart that wakes in it, and from then on its shape is known.
  return { ...shop, hearts: own ? shop.hearts : shop.hearts.map((heart) => (heart.id === plan.heart && heart.form ? { ...heart, shown: true as const } : heart)), nextId: own ? shop.nextId : shop.nextId + 1, stock: { ...shop.stock, [plan.body]: shop.stock[plan.body] - cost.body }, runes: { ...shop.runes, [plan.rune]: shop.runes[plan.rune] - cost.rune }, golems: own ? rest.map((item) => (item.id === id ? golem : item)) : [...rest, golem], fresh: id, seen: [...new Set([...shop.seen, ...gifts])], plan: { body: plan.body, rune: plan.rune }, places: PLACES.filter((place) => shop.places.includes(place) || gifts.includes(SITES[place].key!)) };
}
const emptied = ({ heart: _, ...body }: Golem): Golem => body;
/** The golem on the wheel walks over to the waiting hall, and the bench is free. */
export const toHall = (shop: Shop): Shop => (shop.fresh ? { ...shop, fresh: undefined } : shop);
export function rebuild(shop: Shop, id: string): Shop { const golem = golemOf(shop, id); return !golem || golem.mend || shop.away?.id === id ? shop : { ...toHall(shop), plan: { body: golem.body, rune: golem.rune, heart: golem.heart, of: id } }; }
/** Walking over to the workshop with one of them chosen: a rebuild left half done on another must not be what stands there. */
export function bringIn(shop: Shop, id?: string): Shop { if (!id || !shop.plan.of || shop.plan.of === id) return shop; const next = rebuild(shop, id); return next.plan.of === id ? next : clearPlan(shop); }
export const clearPlan = (shop: Shop): Shop => ({ ...shop, plan: { body: shop.plan.body, rune: shop.plan.rune } });
/** Those in the hall who could leave at once. */
export const able = (shop: Shop) => waiting(shop).filter((golem) => golem.heart && !golem.mend);
/** Setting out straight from the workshop: with the golem on the wheel if it is finished and nothing about it is being changed, or else with one from the hall. A rebuild left half done stays as it is. */
export function setOut(shop: Shop, chosen?: string): { shop: Shop; id: string; own: boolean } | undefined {
  if (shop.fresh) return { shop: toHall(shop), id: shop.fresh, own: true }; const { plan } = shop; const on = plan.of ? golemOf(shop, plan.of) : undefined;
  if (on?.heart && on.body === plan.body && on.rune === plan.rune && on.heart === plan.heart) return { shop: clearPlan(shop), id: on.id, own: true };
  const ones = able(shop); const one = ones.find((golem) => golem.id === chosen) ?? ones[0] ?? waiting(shop)[0]; return one && { shop, id: one.id, own: false };
}

// ---------------------------------------------------------------- designs

const alike = (a: Omit<Design, 'id'>, b: Omit<Design, 'id'>) => a.body === b.body && a.rune === b.rune && a.element === b.element;
const drawn = (shop: Shop, plan: Plan): Omit<Design, 'id'> | undefined => { const heart = heartOf(shop, plan); return heart && !heart.first ? { body: plan.body, rune: plan.rune, element: heart.element } : undefined; };
export const designOf = (shop: Shop, plan: Plan) => { const drawing = drawn(shop, plan); return drawing && shop.designs.find((item) => alike(item, drawing)); };
export function keepDesign(shop: Shop, plan: Plan): Shop { const drawing = drawn(shop, plan); return !drawing || designOf(shop, plan) || shop.designs.length >= MAX_DESIGNS ? shop : { ...shop, nextId: shop.nextId + 1, designs: [...shop.designs, { id: `d${shop.nextId}`, ...drawing }] }; }
export const dropDesign = (shop: Shop, id: string): Shop => ({ ...shop, designs: shop.designs.filter((item) => item.id !== id) });
/** Hearts of the right element that no golem carries. The first one is nobody's spare part. */
export const spare = (shop: Shop, element: Element) => shop.hearts.filter((heart) => heart.element === element && !heart.first && !holderOf(shop, heart.id));
/** Lay a design out on the bench. No two hearts are alike, so when several would do the choice is left to the player. */
export function layOut(shop: Shop, id: string): Shop {
  const design = shop.designs.find((item) => item.id === id); if (!design || shop.fresh) return shop; const seated = heartOf(shop, shop.plan); const free = spare(shop, design.element);
  return plans(shop, { body: design.body, rune: design.rune, heart: seated && !seated.first && seated.element === design.element ? seated.id : free.length === 1 ? free[0].id : undefined });
}
/** What is missing before this design could be woken as a new golem. */
export const missing = (shop: Shop, { body, rune, element }: Design): Lack | undefined => (!spare(shop, element).length ? 'heart' : shop.stock[body] < BODY_COST ? 'body' : shop.runes[rune] < 1 ? 'rune' : shop.golems.length >= MAX_GOLEMS ? 'room' : undefined);

// ---------------------------------------------------------------- the waiting hall: mending, taking apart

const isHome = (shop: Shop, id: string) => shop.golems.some((golem) => golem.id === id) && shop.away?.id !== id;
export const conditionOf = ({ fn, mend }: Golem, now: number) => (mend ? mend.from + (mend.to - mend.from) * Math.max(0, Math.min(1, (now - mend.start) / (mend.end - mend.start))) : fn);
/** Pieces of its own material a full repair takes, as far as the stock allows. */
export const mendCost = (shop: Shop, golem: Golem) => (golem.mend ? 0 : Math.min(Math.ceil((fullOf(golem) - golem.fn) / MEND), shop.stock[golem.body]));
export function mend(shop: Shop, id: string, now: number): Shop {
  const golem = golemOf(shop, id); if (!golem || !isHome(shop, id)) return shop; const pieces = mendCost(shop, golem); if (pieces <= 0) return shop;
  return { ...change(shop, id, { mend: { from: golem.fn, to: Math.min(fullOf(golem), golem.fn + pieces * MEND), start: now, end: now + pieces * MEND_MS } }), stock: { ...shop.stock, [golem.body]: shop.stock[golem.body] - pieces } };
}
/** Finish the repairs whose time has come. */
export const tend = (shop: Shop, now: number): Shop => (shop.golems.some((golem) => golem.mend && golem.mend.end <= now) ? { ...shop, golems: shop.golems.map(({ mend: work, ...golem }) => (work && work.end <= now ? { ...golem, fn: work.to } : work ? { ...golem, mend: work } : golem)) } : shop);
/** A name is given to the heart once it has woken, and can be changed. An empty one takes it back to its make and number. */
export function rename(shop: Shop, heartId: string, name: string): Shop {
  const given = [...name.replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('').trim(); return { ...shop, hearts: shop.hearts.map((heart) => { if (heart.id !== heartId) return heart; const { name: _, ...plain } = heart; return given ? { ...plain, name: given } : plain; }) };
}
export const growCost = (golem: Golem) => GROW_COST[golem.gains?.length ?? 0] ?? 0;
export type Stunt = 'limit' | 'away' | 'heart' | 'mending' | 'body' | 'place';
/** Why this golem cannot be strengthened like this, if it cannot. It can only grow used to a place it is able to enter, and only once to each. */
export function stunted(shop: Shop, id: string | undefined, kind: Boost, place?: PlaceId): Stunt | undefined {
  const golem = golemOf(shop, id); if (!golem || !isHome(shop, golem.id)) return 'away'; if ((golem.gains?.length ?? 0) >= MAX_GAINS) return 'limit'; if (!heartOf(shop, golem)) return 'heart'; if (golem.mend) return 'mending';
  if (kind === 'adapt' && !(place && groundsFor(shop, golem).includes(place))) return 'place'; return shop.stock[golem.body] < growCost(golem) ? 'body' : undefined;
}
/** Places this golem could still grow used to. */
export const groundsFor = (shop: Shop, golem: Golem): PlaceId[] => { const gifts = giftsIn(shop, golem); return shop.places.filter((id) => (!SITES[id].key || gifts.includes(SITES[id].key!)) && !golem.gains?.some((gain) => gain.kind === 'adapt' && gain.place === id)); };
/** Work more of its own material into a golem. The heart inside decides how much comes of it, and it cannot be undone. */
export function grow(shop: Shop, id: string, kind: Boost, place?: PlaceId): Shop {
  if (stunted(shop, id, kind, place)) return shop; const golem = golemOf(shop, id)!; const by = gainOf(heartOf(shop, golem)!, kind);
  return { ...change(shop, id, { gains: [...(golem.gains ?? []), { kind, by, ...(kind === 'adapt' ? { place } : {}) }], ...(kind === 'full' ? { fn: golem.fn + by } : {}) }), stock: { ...shop.stock, [golem.body]: shop.stock[golem.body] - growCost(golem) } };
}
/** Half of the body comes back. The rune is spent, and so is what was worked into it. The heart goes to the shelf with its name and past. */
export function takeApart(shop: Shop, id: string): Shop {
  const golem = golemOf(shop, id); if (!golem || !isHome(shop, id)) return shop;
  return never({ ...shop, golems: shop.golems.filter((item) => item.id !== id), stock: { ...shop.stock, [golem.body]: shop.stock[golem.body] + BODY_BACK }, fresh: shop.fresh === id ? undefined : shop.fresh, plan: shop.plan.of === id ? { body: golem.body, rune: golem.rune } : shop.plan });
}

// ---------------------------------------------------------------- expeditions

/** Expeditions run a little faster than life; the workshop is where the time should go. */
export const PACE = 1.7; export const MAX_ABSENCE = 900;
const foeKey = (foe: { kind: FoeKind; x: number }) => `${foe.kind}@${foe.x}`;
/** Whether one of this kind was ever beaten here, wherever exactly it stood. */
const stopped = (shop: Shop, place: PlaceId, kind: FoeKind) => Object.keys(shop.spots[place].away).some((key) => key.split('@')[0] === kind);
/** The keepers of a place as the next golem will find them. */
export const foesAt = (shop: Shop, place: PlaceId): Foe[] => SITES[place].foes.map(({ once, ...foe }) => ({ ...foe, hp: (once ? stopped(shop, place, foe.kind) : (shop.spots[place].away[foeKey(foe)] ?? 0) > shop.trips) ? 0 : FOES[foe.kind].hp, blows: 0, hits: 0 }));
/** The one engine that is met here has been stopped, by whoever got that far, whether or not they came home to tell. */
export const stilled = (shop: Shop, place: PlaceId) => SITES[place].foes.some((foe) => foe.once && stopped(shop, place, foe.kind));
/** What is left to come upon in a layer. A thing that can be found in two states is found in one of them. */
const relicsAt = (shop: Shop, place: PlaceId, layer: Layer) => { const still = stilled(shop, place); return (SITES[place].relics ?? []).filter((relic) => (relic.lore ? relic.layer <= layer : relic.layer === layer) && !shop.found.includes(relic.id) && !shop.found.includes(relic.still?.id ?? '')).map(({ id, x, still: after }) => (still && after ? { ...after } : { id, x })); };
/** The three records of the works say where the last room is. */
export const roomFound = (shop: Shop) => RECORDS.every((id) => shop.found.includes(id));
/** Whether the first heart has been carried out of there, wherever it is now. */
export const firstTaken = (shop: Shop) => [...shop.hearts, ...shop.strayed].some((heart) => heart.first);
/** The one who sits in the last room, for a golem that is sent that far. Kept out of the save: it is there until its heart is taken. */
const sleeperAt = (shop: Shop, place: PlaceId, layer: Layer): Wreck[] => (place === ROOM.place && layer === 3 && roomFound(shop) && !firstTaken(shop) ? [{ id: FIRST_ID, x: ROOM.x, body: 'stone', core: 'water', rune: 'regen', cargo: [], hearts: [FIRST_ID] }] : []);
/** What the map shows of a place: drawn in, only marked, or nothing at all. What the testament speaks of is marked from the start. */
export const onMap = (shop: Shop, id: PlaceId): 'known' | 'mark' | undefined => (shop.reached.includes(id) ? 'known' : shop.places.includes(id) || SITES[id].sealed || told(shop, id).length ? 'mark' : undefined);
/** What has been brought home about a place. */
export const told = (shop: Shop, id: PlaceId) => legendsOf(id).filter((legend) => shop.found.includes(legend));
/** What the workshop can call a place: its name only once a golem has been there. */
export const placeName = (shop: Shop, id: PlaceId) => (shop.reached.includes(id) ? SITES[id].name : told(shop, id).length ? legendTitle(id)! : SITES[id].sealed ? '師の示した地' : '名の無い場所');
export type Bar = 'away' | 'heart' | 'mending' | 'sealed' | 'key' | 'worn';
/** Why this golem cannot leave with these orders, if it cannot. Anyone may go to a first layer: nothing there can stop them. */
export function barred(shop: Shop, id: string | undefined): Bar | undefined {
  const golem = golemOf(shop, id); const { place, layer, keep } = shop.orders; if (shop.away) return 'away'; if (!golem || !heartOf(shop, golem)) return 'heart'; if (golem.mend) return 'mending';
  const { key, sealed } = SITES[place]; if (sealed && !shop.places.includes(place)) return 'sealed'; if (key && !giftsIn(shop, golem).includes(key)) return 'key'; return layer > 1 && golem.fn <= keep ? 'worn' : undefined;
}
export function send(shop: Shop, id: string, now: number): Shop {
  if (barred(shop, id)) return shop; const golem = golemOf(shop, id)!; const heart = heartOf(shop, golem)!; const { place, layer, keep } = shop.orders; const spot = shop.spots[place];
  const world: World = { ...createWorld(now % 1000003), stock: { wood: 0, stone: 0, iron: 0, crystal: 0 }, rubble: spot.rubble, wrecks: [...structuredClone(spot.wrecks), ...sleeperAt(shop, place, layer)], trips: 1, foes: foesAt(shop, place), relics: relicsAt(shop, place, layer), golems: [{
    id, body: golem.body, core: heart.element, rune: golem.rune, fn: golem.fn, heart: heart.id, orders: { layer, load: 1, keep: layer === 1 ? 0 : keep }, made: madeOf(golem.body, golem.rune, heart, golem.gains, place, shapeOf(heart, golem.cast)),
    trip: { x: 0, dir: 1, mode: 'walk', modeTime: 0, time: 0, strain: 0, cargo: [], dug: {}, work: 0, rockTimer: 2.5, toll: { kneel: 0, kneelHits: 0, rock: 0, rockHits: 0, wear: 0 } },
  }] };
  return { ...toHall(shop), trips: shop.trips + 1, report: undefined, reached: shop.reached.includes(place) ? shop.reached : [...shop.reached, place], plan: shop.plan.of === id ? { body: golem.body, rune: golem.rune } : shop.plan.heart === heart.id ? { ...shop.plan, heart: undefined } : shop.plan, away: { id, place, world, at: now } };
}
export const recall = (shop: Shop): Shop => (shop.away ? { ...shop, away: { ...shop.away, world: callBack(shop.away.world) } } : shop);

/** Cores and runes turn up while digging, more of them further in. A warped crystal holds three cores of any kind. */
const RICH: Record<Layer, { core: number; rune: number }> = { 1: { core: 0.36, rune: 0.09 }, 2: { core: 0.55, rune: 0.16 }, 3: { core: 0.8, rune: 0.26 } };
export function sift(cargo: Report['cargo'], place: PlaceId, layer: Layer, seed: number) {
  const roll = dice(seed); const cores = none(ELEMENTS); const runes = none(RUNES); const site = SITES[place]; const rich = RICH[layer];
  for (const ore of cargo) {
    // Where cores and runes are what lies in the ground, each piece is one, and cores come in pairs more often the deeper they lie.
    if (ore === 'core') { const id = Object.keys(site.cores)[0] as Element; cores[id] += roll() < [0, 0.25, 0.9][layer - 1] ? 2 : 1; continue; } if (ore === 'rune') { runes[Object.keys(site.runes)[0] as RuneType] += 1; continue; }
    if (ore === 'crystal') for (let i = 0; i < 3; i += 1) cores[ELEMENTS[Math.floor(roll() * 4)]] += 1;
    for (const [id, ease] of Object.entries(site.cores) as Array<[Element, number]>) if (roll() < ease * rich.core) cores[id] += 1;
    for (const [id, ease] of Object.entries(site.runes) as Array<[RuneType, number]>) if (roll() < ease * rich.rune) runes[id] += 1;
  }
  return { cores, runes };
}
/** Let the expedition go on for some seconds. Settles up when it ends. */
export function progress(shop: Shop, seconds: number, now: number, onEvent?: (event: SimEvent) => void): Shop {
  const { away } = shop; if (!away) return shop; const site = SITES[away.place]; const world = advance(away.world, Math.max(0, Math.round((Math.min(MAX_ABSENCE, seconds) * PACE) / STEP)), onEvent, site);
  const { report } = world; if (!report) return { ...shop, away: { ...away, world, at: now } };
  const golem = golemOf(shop, away.id)!; const heart = heartOf(shop, golem)!; const spot = shop.spots[away.place]; const kept = (list: Wreck[]) => list.filter((wreck) => wreck.id !== FIRST_ID && (wreck.cargo.length || wreck.hearts?.length));
  const beaten = Object.fromEntries((world.foes ?? []).filter((foe) => foe.hp <= 0 && foe.blows > 0).map((foe) => [foeKey(foe), shop.trips + FOE_AWAY]));
  const spots = { ...shop.spots, [away.place]: { rubble: world.rubble, wrecks: kept(world.wrecks), away: { ...spot.away, ...beaten } } }; const carried = report.hearts ?? []; const first = carried.includes(FIRST_ID) && !firstTaken(shop) ? [firstHeart()] : []; const base = { ...shop, spots, away: undefined };
  const seals = report.lost ? shop.seals : Math.min(SEALS, shop.seals + report.cargo.filter((ore) => ore === 'crystal').length); const unsealed = shop.seals < SEALS && seals >= SEALS;
  const story = { ...report, name: golemName(golem, heart), heart, place: away.place, opened: spot.rubble > 0 && world.rubble === 0, unsealed };
  const layer = away.world.golems[0].orders.layer; const past = heart.tale; const tale: Tale = { trips: (past?.trips ?? 0) + 1, haul: (past?.haul ?? 0) + (report.lost ? 0 : report.cargo.length), foes: (past?.foes ?? 0) + Object.keys(beaten).length, low: report.lost ? past?.low : Math.min(past?.low ?? Infinity, Math.max(1, Math.round(report.fn))), log: past?.log ?? [] };
  if (report.lost) return never({ ...base, golems: shop.golems.filter((item) => item.id !== golem.id), hearts: shop.hearts.filter((item) => item.id !== heart.id), strayed: [...shop.strayed.map((item) => (carried.includes(item.id) && item.fell ? { ...item, fell: { ...item.fell, place: away.place, layer: layerAt(report.x) } } : item)), ...first.map((item) => ({ ...item, fell: { body: golem.body, rune: golem.rune, place: away.place, layer: layerAt(report.x) } })), { ...heart, tale, fell: { body: golem.body, rune: golem.rune, ...(golem.gains ? { gains: golem.gains } : {}), place: away.place, layer: layerAt(report.x) } }], report: { ...story, found: none(ELEMENTS), runes: none(RUNES), rescued: [] } });
  const { cores: found, runes } = sift(report.cargo, away.place, layer, world.rng); const rescued = [...shop.strayed.filter((item) => carried.includes(item.id)).map(({ fell: _, ...item }): Heart => item), ...first]; const known = [...shop.found, ...(report.relics ?? [])]; const stock = { ...shop.stock }; for (const ore of report.cargo) if (ore in stock) stock[ore as Mat] += 1;
  const plus = <T extends string>(a: Record<T, number>, b: Record<T, number>) => Object.fromEntries((Object.keys(a) as T[]).map((id) => [id, a[id] + b[id]])) as Record<T, number>;
  return never({
    ...change(base, golem.id, { fn: Math.max(1, Math.round(report.fn)) }), stock, cores: plus(shop.cores, found), runes: plus(shop.runes, runes), seals, places: unsealed ? PLACES.filter((id) => shop.places.includes(id) || SITES[id].sealed) : shop.places, found: known,
    hearts: [...shop.hearts.map((item) => (item.id === heart.id ? { ...item, runs: item.runs + 1, tale: { ...tale, log: [{ place: away.place, layer, fn: Math.max(1, Math.round(report.fn)), haul: report.cargo.length }, ...tale.log].slice(0, LOG_MAX) } } : item)), ...rescued], strayed: shop.strayed.filter((item) => !carried.includes(item.id)), report: { ...story, found, runes, rescued, ...(!roomFound(shop) && roomFound({ ...shop, found: known }) ? { room: true as const } : {}) },
  });
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const browserStore = (): Store | undefined => { try { return globalThis.localStorage; } catch { return undefined; } };
export function loadShop(store: Store | undefined = browserStore()): Shop {
  try {
    const raw = store?.getItem(SHOP_KEY); const saved = JSON.parse(raw ?? 'null') as (Omit<Shop, 'v'> & { v: number }) | null; if (!saved) return createShop();
    // What an older workshop looked like is kept aside, untouched, before anything is carried over.
    if (saved.v < 4) try { if (!store!.getItem(OLD_KEY)) store!.setItem(OLD_KEY, raw!); } catch { /* carry on without */ }
    if (saved.v === 2) return fromV2(saved as unknown as V2);
    if ((saved.v !== 3 && saved.v !== 4) || !Array.isArray(saved.hearts) || !Array.isArray(saved.golems) || !saved.golems.every((golem) => BODIES.includes(golem.body)) || !BODIES.includes(saved.plan?.body) || !saved.spots?.region_quarry) return createShop();
    // Places that were added since are filled in, and golems that can already enter them bring them into view.
    const base = createShop(); const filled = { ...base, ...saved, spots: { ...base.spots, ...saved.spots } }; const shop = saved.v === 3 ? fromV3(filled as unknown as V3) : { ...filled, v: 4 as const }; const gifts = shop.golems.flatMap((golem) => giftsIn(shop, golem));
    // Hearts that never woke learn what body they will grow. Golems that stand already stay as they are, and so do their hearts.
    const hearts = shop.hearts.reduce<Heart[]>((done, heart) => [...done, heart.form || heart.first || heart.tale || heart.runs || heart.name || shop.golems.some((golem) => golem.heart === heart.id) ? heart : quicken(heart, lately(done))], []);
    const places = PLACES.filter((id) => shop.places.includes(id) || openFrom(id, shop.seals) || gifts.includes(SITES[id].key!));
    // Before there was a map every open place was known by name: whoever could go there keeps it so.
    return { ...shop, hearts, places, reached: Array.isArray(saved.reached) ? places.filter((id) => saved.reached.includes(id)) : places, seen: [...new Set([...shop.seen, ...gifts, ...places.flatMap((id) => SITES[id].key ?? [])])] };
  } catch { return createShop(); }
}
type OldGone = Omit<Gone, 'broken'> & { body: Mat; rune: RuneType };
type V3 = Omit<Shop, 'v' | 'golems' | 'gone'> & { golems: Array<Golem & { name?: string; tale?: Tale }>; gone: OldGone[] };
/** One past after another; the first is the later one. */
const joined = (late: Tale | undefined, early: Tale | undefined): Tale | undefined => (!late || !early ? late ?? early : { trips: late.trips + early.trips, haul: late.haul + early.haul, foes: late.foes + early.foes, low: late.low === undefined || early.low === undefined ? late.low ?? early.low : Math.min(late.low, early.low), log: [...late.log, ...early.log].slice(0, LOG_MAX) });
/**
 * Names and pasts used to belong to the body. They move to the heart it carries; what was worked into the body
 * stays there. A golem that was lost gives them to its heart, which still lies in its wreck. Where nothing says
 * which heart it was, the record stays in the codex as it is: nobody is forgotten, and nobody is told of twice.
 */
function fromV3(old: V3): Shop {
  const hearts = new Map([...old.hearts, ...old.strayed].map((heart) => [heart.id, heart])); const gone: Gone[] = [];
  const give = (heart: Heart, { name, tale }: { name?: string; tale?: Tale }, fell?: Heart['fell']) => { const past = joined(heart.tale, tale); hearts.set(heart.id, { ...heart, ...(heart.name ?? name ? { name: heart.name ?? name } : {}), ...(past ? { tale: past } : {}), ...(fell ? { fell } : {}) }); };
  const golems = old.golems.map(({ name, tale, ...body }): Golem => {
    const heart = body.heart ? hearts.get(body.heart) : undefined; if (heart) give(heart, { name, tale }); else if (name || tale) gone.push({ id: body.id, name: name ?? `${BODY_NAME[body.body]}人形`, body: body.body, rune: body.rune, ...(tale ? { tale } : {}) });
    return { ...body, ...(heart ? { cast: castOf(heart) } : {}) };
  });
  const wrecks = Object.values(old.spots).flatMap((spot) => spot.wrecks); const lost = new Set(old.strayed.map((heart) => heart.id));
  for (const entry of old.gone) {
    const { name, element, tale, body, rune, gains, place, layer } = entry; const number = element && new RegExp(`^${ELEMENT_NAME[element]}の${BODY_NAME[body]}人形 (\\d{3,})$`).exec(name)?.[1]; const isIt = (heart: Heart | undefined) => !!heart && heart.element === element && (!number || heart.serial === Number(number));
    const lying = hearts.get(wrecks.find((wreck) => wreck.id === `wreck-${entry.id}`)?.hearts?.[0] ?? ''); const heart = isIt(lying) && !lying!.name ? lying : number && (!gains?.length || place) ? [...hearts.values()].find(isIt) : undefined;
    // A body that was strengthened and is no more is only told of here, so such a record is left whole unless the heart can keep it.
    const fell = heart && lost.has(heart.id) && !heart.fell && place;
    if (heart && (fell || !gains?.length)) give(heart, { name: number ? undefined : name, tale }, fell ? { body, rune, ...(gains ? { gains } : {}), place, layer: layer ?? 1 } : undefined); else gone.push(entry);
  }
  return { ...old, v: 4, hearts: old.hearts.map((heart) => hearts.get(heart.id)!), strayed: old.strayed.map((heart) => hearts.get(heart.id)!), golems, gone };
}
interface V2 { nextId: number; serials: Shop['serials']; stock: Shop['stock']; cores: Shop['cores']; hearts: Heart[]; golems: Array<{ id: string; body: Mat; rune: RuneType; heart?: string; awake: boolean }>; knows: string[] }
/** Carry a much older workshop over: its hearts, material and finished golems stay. An expedition under way counts as called home. */
function fromV2(old: V2): Shop {
  const fresh = createShop(); if (!Array.isArray(old.hearts) || !Array.isArray(old.golems) || !old.golems.every((golem) => BODIES.includes(golem.body))) return fresh; const golems: Golem[] = old.golems.filter((golem) => golem.awake && old.hearts.some((heart) => heart.id === golem.heart)).map(({ id, body, rune, heart }) => ({ id, body, rune, heart, fn: 100, cast: castOf(old.hearts.find((item) => item.id === heart)!) }));
  const used = (body: Mat) => 3 * old.golems.filter((golem) => golem.awake && golem.body === body).length; const stock = Object.fromEntries(BODIES.map((id) => [id, id === 'clay' ? 0 : Math.max(0, old.stock[id] - used(id))])) as Shop['stock']; const seen = golems.flatMap((golem) => giftsOf(golem, old.hearts.find((heart) => heart.id === golem.heart)));
  const places = PLACES.filter((id) => openFrom(id, 0) || seen.includes(SITES[id].key!));
  return never({ ...fresh, nextId: old.nextId, serials: old.serials, stock, cores: old.cores, hearts: old.hearts, golems, places, reached: places, knows: old.knows.filter((what) => what !== 'send') });
}
export function saveShop(shop: Shop, store: Store | undefined = browserStore()) { try { store?.setItem(SHOP_KEY, JSON.stringify(shop)); } catch { /* keep working without a save */ } }
/** Where the workshop that was given up for a new one is kept, untouched. Of several, the one that had seen most expeditions stays. */
export const LEFT_KEY = `${SHOP_KEY}_before_restart`;
const tripsOf = (raw?: string | null) => { try { return (JSON.parse(raw ?? 'null') as Shop | null)?.trips ?? -1; } catch { return -1; } };
/** Which workshop would be the one kept aside after beginning again: this one, or the one that is there already. None where nothing can be saved. */
export function keptNext(store: Store | undefined = browserStore()): 'this' | 'other' | undefined {
  try { const raw = store?.getItem(SHOP_KEY); return raw ? (tripsOf(raw) >= tripsOf(store!.getItem(LEFT_KEY)) ? 'this' : 'other') : undefined; } catch { return undefined; }
}
/** Begin again with nothing made and an empty map. Only this workshop's own save is touched. */
export function startOver(store: Store | undefined = browserStore()): Shop {
  try { if (keptNext(store) === 'this') store!.setItem(LEFT_KEY, store!.getItem(SHOP_KEY)!); } catch { /* begin again all the same */ }
  const shop = createShop(); saveShop(shop, store); return shop;
}
/** The workshop kept aside, to look at. Nothing is changed by looking. */
export function leftShop(store: Store | undefined = browserStore()): Shop | undefined {
  try { const raw = store?.getItem(LEFT_KEY); return raw && Array.isArray((JSON.parse(raw) as Shop).golems) ? loadShop({ getItem: (key) => (key === SHOP_KEY ? raw : null), setItem() {}, removeItem() {} }) : undefined; } catch { return undefined; }
}
/** Go back to it. The two change places, so neither is lost. Says whether it could be done; if not, both are where they were. */
export function goBack(store: Store | undefined = browserStore()): boolean {
  if (!leftShop(store)) return false; const left = store!.getItem(LEFT_KEY)!; const own = store!.getItem(SHOP_KEY);
  try { store!.setItem(SHOP_KEY, left); if (own) store!.setItem(LEFT_KEY, own); else store!.removeItem(LEFT_KEY); return true; }
  catch { try { if (own) store!.setItem(SHOP_KEY, own); else store!.removeItem(SHOP_KEY); store!.setItem(LEFT_KEY, left); } catch { /* the first of the two writes changed nothing */ } return false; }
}
