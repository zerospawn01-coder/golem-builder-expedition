/** What the workshop owns: material, hearts, golems, and the one expedition under way. Pure and savable. */
import type { RuneType } from '../../types';
import { STEP, advance, createWorld, recall as callBack, wakeFoes, type Layer, type Report, type SimEvent, type World } from '../live-expedition-v0/sim';
import { BODIES, ELEMENTS, dice, forgeHeart, golemName, madeOf, type Element, type Golem, type Heart, type Mat } from './model';

export const SHOP_KEY = 'golem_builder_workshop_v0_state';
export const MAX_GOLEMS = 3; export const MAX_HEARTS = 12;
export const BODY_COST = 3; export const HEART_COST = 2; export const HEART_BACK = 1;
export interface TripReport extends Report { name: string; heart: Heart; found: Record<Element, number> }
export interface Shop {
  v: 2; nextId: number; serials: Record<Element, number>;
  /** Everything owned, including what golems are currently built from. Clay never runs out. */
  stock: Record<Mat, number>;
  cores: Record<Element, number>; hearts: Heart[];
  golems: Golem[]; bench: string;
  away?: { id: string; world: World; at: number };
  report?: TripReport;
  orders: { layer: Layer; keep: number };
  /** Steps already done once; their button no longer glows. */
  knows: string[];
}

export function createShop(): Shop {
  return { v: 2, nextId: 2, serials: { fire: 0, water: 0, wind: 0, earth: 0 }, stock: { clay: 999, wood: 3, stone: 6, iron: 3 }, cores: { fire: 8, water: 4, wind: 4, earth: 4 }, hearts: [], golems: [{ id: 'g1', body: 'stone', rune: 'attack', awake: false }], bench: 'g1', orders: { layer: 1, keep: 40 }, knows: [] };
}
export const learn = (shop: Shop, what: string): Shop => (shop.knows.includes(what) ? shop : { ...shop, knows: [...shop.knows, what] });
export const onBench = (shop: Shop) => shop.golems.find((golem) => golem.id === shop.bench)!;
export const heartOf = (shop: Shop, golem: Golem | undefined) => shop.hearts.find((heart) => heart.id === golem?.heart);
export const holderOf = (shop: Shop, heartId: string) => shop.golems.find((golem) => golem.heart === heartId);
export const freeBody = (shop: Shop, body: Mat) => (body === 'clay' ? 999 : shop.stock[body] - BODY_COST * shop.golems.filter((golem) => golem.body === body).length);
const change = (shop: Shop, id: string, next: Partial<Golem>): Shop => ({ ...shop, golems: shop.golems.map((golem) => (golem.id === id ? { ...golem, ...next } : golem)) });
/** Whatever is lost, the earth under the workshop always yields enough for one more heart. */
const never = (shop: Shop): Shop => (shop.hearts.length || ELEMENTS.some((id) => shop.cores[id] >= HEART_COST) ? shop : { ...shop, cores: { ...shop.cores, earth: HEART_COST } });

// ---------------------------------------------------------------- hearts

export const canForge = (shop: Shop, element: Element) => shop.cores[element] >= HEART_COST && shop.hearts.length < MAX_HEARTS;
export function forge(shop: Shop, element: Element, seed: number): Shop {
  if (!canForge(shop, element)) return shop; const serial = shop.serials[element] + 1; const heart = forgeHeart({ [element]: 1 }, seed, `h${shop.nextId}`, serial);
  return { ...shop, nextId: shop.nextId + 1, serials: { ...shop.serials, [element]: serial }, cores: { ...shop.cores, [element]: shop.cores[element] - HEART_COST }, hearts: [...shop.hearts, heart] };
}
/** Break a heart up for part of its material. One that is inside a golem has to come out first. */
export function breakUp(shop: Shop, id: string): Shop {
  const heart = shop.hearts.find((item) => item.id === id); if (!heart || holderOf(shop, id)) return shop;
  return never({ ...shop, hearts: shop.hearts.filter((item) => item.id !== id), cores: { ...shop.cores, [heart.element]: shop.cores[heart.element] + HEART_BACK } });
}

// ---------------------------------------------------------------- putting golems together

export function setBody(shop: Shop, body: Mat): Shop { const golem = onBench(shop); return golem.body === body || freeBody(shop, body) < BODY_COST ? shop : change(shop, golem.id, { body, awake: false }); }
export function setRune(shop: Shop, rune: RuneType): Shop { return change(shop, shop.bench, { rune, awake: false }); }
/** Hearts move freely between golems at home; the one that gives its heart away falls asleep. */
export function mount(shop: Shop, id: string | undefined): Shop {
  if (id === undefined) return change(shop, shop.bench, { heart: undefined, awake: false });
  const holder = holderOf(shop, id); if (!shop.hearts.some((heart) => heart.id === id) || (holder && holder.id === shop.away?.id) || holder?.id === shop.bench) return shop;
  return change(holder ? change(shop, holder.id, { heart: undefined, awake: false }) : shop, shop.bench, { heart: id, awake: false });
}
export const awaken = (shop: Shop): Shop => (heartOf(shop, onBench(shop)) ? change(shop, shop.bench, { awake: true }) : shop);
export const sleep = (shop: Shop): Shop => change(shop, shop.bench, { awake: false });
export function startNext(shop: Shop): Shop {
  if (shop.golems.length >= MAX_GOLEMS) return shop; const body = (['stone', 'wood', 'iron', 'clay'] as Mat[]).find((id) => freeBody(shop, id) >= BODY_COST)!; const id = `g${shop.nextId}`;
  return { ...shop, nextId: shop.nextId + 1, bench: id, golems: [...shop.golems, { id, body, rune: 'attack', awake: false }] };
}
export const toBench = (shop: Shop, id: string): Shop => (shop.golems.some((golem) => golem.id === id) && shop.away?.id !== id ? { ...shop, bench: id } : shop);
/** Its material goes back on the shelf, and its heart too. */
export function takeApart(shop: Shop, id: string): Shop {
  if (shop.away?.id === id) return shop; const golems = shop.golems.filter((golem) => golem.id !== id); const home = golems.filter((golem) => golem.id !== shop.away?.id); const rest = { ...shop, golems };
  if (home.some((golem) => golem.id === shop.bench)) return rest; return home.length ? { ...rest, bench: home[home.length - 1].id } : startNext(rest);
}

// ---------------------------------------------------------------- expeditions

/** Expeditions run a little faster than life; the workshop is where the time should go. */
export const PACE = 1.7; export const MAX_ABSENCE = 900;
export function send(shop: Shop, now: number): Shop {
  const golem = onBench(shop); const heart = heartOf(shop, golem); if (shop.away || !golem.awake || !heart) return shop; const { layer, keep } = shop.orders;
  const world: World = { ...createWorld(now % 1000003), stock: { wood: 0, stone: 0, iron: 0, crystal: 0 }, rubble: 100, trips: 1, foes: wakeFoes(), golems: [{
    id: golem.id, body: golem.body, core: heart.element, rune: golem.rune, fn: 100, orders: { layer, load: 1, keep }, made: madeOf(golem.body, golem.rune, heart),
    trip: { x: 0, dir: 1, mode: 'walk', modeTime: 0, time: 0, strain: 0, cargo: [], dug: {}, work: 0, rockTimer: 2.5, toll: { kneel: 0, kneelHits: 0, rock: 0, rockHits: 0, wear: 0 } },
  }] };
  const gone: Shop = { ...shop, report: undefined, away: { id: golem.id, world, at: now } }; const idle = shop.golems.find((other) => other.id !== golem.id); return idle ? { ...gone, bench: idle.id } : startNext(gone);
}
export const recall = (shop: Shop): Shop => (shop.away ? { ...shop, away: { ...shop.away, world: callBack(shop.away.world) } } : shop);

/** Where which core turns up: wood holds wind, stone earth or water, iron fire, warped crystal anything. */
function sift(cargo: Report['cargo'], seed: number): Record<Element, number> {
  const roll = dice(seed); const found: Record<Element, number> = { fire: 0, water: 0, wind: 0, earth: 0 };
  for (const ore of cargo) { if (ore === 'crystal') { for (let i = 0; i < 3; i += 1) found[ELEMENTS[Math.floor(roll() * 4)]] += 1; continue; } if (roll() < 0.5) found[ore === 'wood' ? 'wind' : ore === 'iron' ? 'fire' : roll() < 0.5 ? 'earth' : 'water'] += 1; }
  return found;
}
/** Let the expedition go on for some seconds. Settles up when it ends. */
export function progress(shop: Shop, seconds: number, now: number, onEvent?: (event: SimEvent) => void): Shop {
  const { away } = shop; if (!away) return shop; const world = advance(away.world, Math.max(0, Math.round((Math.min(MAX_ABSENCE, seconds) * PACE) / STEP)), onEvent);
  const { report } = world; if (!report) return { ...shop, away: { id: away.id, world, at: now } };
  const golem = shop.golems.find((item) => item.id === away.id)!; const heart = heartOf(shop, golem)!; const found = report.lost ? { fire: 0, water: 0, wind: 0, earth: 0 } : sift(report.cargo, world.rng); const stock = { ...shop.stock }; const cores = { ...shop.cores }; let { golems, hearts } = shop;
  if (report.lost) { if (golem.body !== 'clay') stock[golem.body] -= BODY_COST; golems = golems.filter((item) => item.id !== golem.id); hearts = hearts.filter((item) => item.id !== heart.id); }
  else { for (const ore of report.cargo) if (ore !== 'crystal') stock[ore] += 1; for (const id of ELEMENTS) cores[id] += found[id]; hearts = hearts.map((item) => (item.id === heart.id ? { ...item, runs: item.runs + 1 } : item)); }
  return never({ ...shop, stock, cores, golems, hearts, away: undefined, report: { ...report, name: golemName(golem, heart), heart, found } });
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const browserStore = (): Store | undefined => { try { return globalThis.localStorage; } catch { return undefined; } };
export function loadShop(store: Store | undefined = browserStore()): Shop {
  try {
    const saved = JSON.parse(store?.getItem(SHOP_KEY) ?? 'null') as Shop | null;
    if (saved?.v !== 2 || !saved.golems?.some((golem) => golem.id === saved.bench) || !Array.isArray(saved.hearts) || !saved.golems.every((golem) => BODIES.includes(golem.body))) return createShop();
    return { ...createShop(), ...saved };
  } catch { return createShop(); }
}
export function saveShop(shop: Shop, store: Store | undefined = browserStore()) { try { store?.setItem(SHOP_KEY, JSON.stringify(shop)); } catch { /* keep working without a save */ } }
