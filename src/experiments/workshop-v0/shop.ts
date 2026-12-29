/** What the workshop owns: golems, raw material, and what the maker has found out. Pure and savable. */
import { CORE_IDS, FALLS, LIMITS, MATS, PARTS, costs, emptyMix, nameOf, natureOf, natureOfBuild, newBuild, type Build, type Carving, type Mat, type Mix, type Part, type PartSpec } from './model';
import { KNOWN, type SigilKind } from './sigil';
import { STEP, advance, createWorld, recall as callBack, type Layer, type Report, type SimEvent, type World } from '../live-expedition-v0/sim';

export const SHOP_KEY = 'golem_builder_workshop_v0_state';
export const MAX_MADE = 3;
export interface Made { id: string; build: Build; awake: boolean }
export interface Shop {
  v: 1; nextId: number;
  /** Everything owned, including what is currently part of a golem. Clay never runs out. */
  stock: Record<Mat | 'crystal', number>;
  made: Made[]; bench: string;
  cores: string[]; sigils: SigilKind[];
  /** Movements the player has already made with their own hands; those hints never return. */
  knows: string[];
  /** One golem at a time goes out to prove itself, following what it was told. */
  away?: { id: string; world: World; at: number };
  report?: Report & { name: string };
  orders: { layer: Layer; keep: number };
  /** Unknown sigils glimpsed in the ruins. */
  seen: SigilKind[];
  rubble: number;
}

export function createShop(): Shop {
  return { v: 1, nextId: 2, stock: { clay: 999, wood: 9, stone: 16, iron: 6, crystal: 0 }, made: [{ id: 'm1', build: newBuild('stone'), awake: false }], bench: 'm1', cores: [], sigils: [...KNOWN], knows: [], orders: { layer: 1, keep: 40 }, seen: [], rubble: 100 };
}
export const learn = (shop: Shop, what: string): Shop => (shop.knows.includes(what) ? shop : { ...shop, knows: [...shop.knows, what] });
export const onBench = (shop: Shop) => shop.made.find((item) => item.id === shop.bench)!;
/** Material left over once every golem has been accounted for. Taking a golem apart gives all of it back. */
export function free(shop: Shop, mat: Mat): number {
  if (mat === 'clay') return 999;
  return shop.stock[mat] - shop.made.reduce((sum, item) => sum + costs(item.build)[mat], 0);
}
const withBench = (shop: Shop, change: (made: Made) => Made): Shop => ({ ...shop, made: shop.made.map((item) => (item.id === shop.bench ? change(item) : item)) });
const enough = (shop: Shop) => MATS.every((mat) => free(shop, mat) >= 0);

/** Any change to a part puts the golem back to sleep; nothing is ever spent by trying. */
export function editPart(shop: Shop, part: Part, change: Partial<PartSpec>): Shop {
  const limit = LIMITS[part];
  const next = withBench(shop, (item) => {
    const spec = { ...item.build.parts[part], ...change };
    spec.girth = Math.max(limit.girth[0], Math.min(limit.girth[1], spec.girth)); spec.length = Math.max(limit.length[0], Math.min(limit.length[1], spec.length));
    return { ...item, awake: false, build: { ...item.build, parts: { ...item.build.parts, [part]: spec } } };
  });
  return enough(next) ? next : shop;
}
export function carve(shop: Shop, part: Part, carving: Carving | undefined): Shop {
  const next = withBench(shop, (item) => ({ ...item, awake: false, build: { ...item.build, parts: { ...item.build.parts, [part]: { ...item.build.parts[part], carving } } } }));
  return carving && !shop.sigils.includes(carving.kind) ? { ...next, sigils: [...shop.sigils, carving.kind] } : next;
}
export function setCore(shop: Shop, core: Mix | undefined): Shop { return withBench(shop, (item) => ({ ...item, awake: false, build: { ...item.build, core } })); }
/** Remember a reactor the first time it is made. */
export function learnCore(shop: Shop, mix: Mix): Shop { const { id } = natureOf(mix); return CORE_IDS.includes(id) && !shop.cores.includes(id) ? { ...shop, cores: [...shop.cores, id] } : shop; }
export const canStand = (build: Build) => natureOfBuild(build).strain < FALLS;
export function awaken(shop: Shop): Shop { const { build } = onBench(shop); return build.core && canStand(build) ? withBench(shop, (item) => ({ ...item, awake: true })) : shop; }
export function sleep(shop: Shop): Shop { return withBench(shop, (item) => ({ ...item, awake: false })); }

/** Put a new rough figure on the bench, of whatever is plentiful enough. */
export function startNext(shop: Shop): Shop {
  if (shop.made.length >= MAX_MADE) return shop;
  const mat = (['stone', 'wood', 'iron', 'clay'] as Mat[]).find((item) => free(shop, item) >= costs(newBuild(item))[item]) ?? 'clay'; const id = `m${shop.nextId}`;
  return { ...shop, nextId: shop.nextId + 1, bench: id, made: [...shop.made, { id, build: newBuild(mat), awake: false }] };
}
export const toBench = (shop: Shop, id: string): Shop => (shop.made.some((item) => item.id === id) && shop.away?.id !== id ? { ...shop, bench: id } : shop);
/** Everything it was made of goes back on the shelf. The one out in the ruins cannot be touched. */
export function takeApart(shop: Shop, id: string): Shop {
  if (shop.away?.id === id) return shop;
  const made = shop.made.filter((item) => item.id !== id); const left = made.filter((item) => item.id !== shop.away?.id); const rest = { ...shop, made };
  if (left.some((item) => item.id === shop.bench)) return rest;
  return left.length ? { ...rest, bench: left[left.length - 1].id } : startNext(rest);
}

// ---------------------------------------------------------------- proving the work

/** Expeditions run a little faster than life; the workshop is where the time should go. */
export const PACE = 1.7;
export const MAX_ABSENCE = 900;

export function send(shop: Shop, now: number): Shop {
  const item = onBench(shop); if (shop.away || !item.awake) return shop;
  const nature = natureOfBuild(item.build); const base = createWorld(now % 1000003);
  const world: World = { ...base, stock: { wood: 0, stone: 0, iron: 0, crystal: 0 }, rubble: shop.rubble, trips: 1, golems: [{
    id: item.id, body: item.build.parts.torso.mat, core: 'earth', rune: 'defense', fn: 100, orders: { layer: shop.orders.layer, load: 1, keep: shop.orders.keep },
    made: { stats: { power: nature.power, armor: nature.armor, mobility: nature.speed, work: Math.max(2, Math.round(nature.carry)) }, mass: nature.strain * 3.3, haul: 0.13 / nature.legs, mend: nature.mend, lift: nature.lift },
    trip: { x: 0, dir: 1, mode: 'walk', modeTime: 0, time: 0, strain: 0, cargo: [], dug: {}, work: 0, rockTimer: 2.5, toll: { kneel: 0, kneelHits: 0, rock: 0, rockHits: 0, wear: 0 } },
  }] };
  const gone: Shop = { ...shop, report: undefined, away: { id: item.id, world, at: now } };
  // The bench is free again: another golem steps up, or a new one is begun.
  const idle = shop.made.find((other) => other.id !== item.id);
  return idle ? { ...gone, bench: idle.id } : startNext(gone);
}
export const recall = (shop: Shop): Shop => (shop.away ? { ...shop, away: { ...shop.away, world: callBack(shop.away.world) } } : shop);

/** Let the expedition go on for some seconds. Settles up when it ends. */
export function progress(shop: Shop, seconds: number, now: number, onEvent?: (event: SimEvent) => void): Shop {
  const { away } = shop; if (!away) return shop;
  const world = advance(away.world, Math.max(0, Math.round((Math.min(MAX_ABSENCE, seconds) * PACE) / STEP)), onEvent); const reach = Math.max(0, ...world.golems.map((golem) => golem.trip?.x ?? 0)); let { seen } = shop;
  if (reach > 42 && !seen.includes('mend')) seen = [...seen, 'mend']; if (reach > 74 && !seen.includes('float')) seen = [...seen, 'float'];
  const { report } = world; if (!report) return { ...shop, seen, away: { id: away.id, world, at: now } };
  const item = shop.made.find((made) => made.id === away.id)!; const stock = { ...shop.stock }; let { made } = shop;
  if (report.lost) { const spent = costs(item.build); for (const mat of MATS) if (mat !== 'clay') stock[mat] -= spent[mat]; made = made.filter((other) => other.id !== away.id); } else for (const ore of report.cargo) stock[ore] += 1;
  return { ...shop, seen, stock, made, rubble: world.rubble, away: undefined, report: { ...report, name: nameOf(item.build) } };
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const browserStore = (): Store | undefined => { try { return globalThis.localStorage; } catch { return undefined; } };
export function loadShop(store: Store | undefined = browserStore()): Shop {
  try {
    const saved = JSON.parse(store?.getItem(SHOP_KEY) ?? 'null') as Shop | null;
    if (saved?.v !== 1 || !saved.made?.length || !saved.made.some((item) => item.id === saved.bench)) return createShop();
    for (const item of saved.made) for (const part of PARTS) if (!item.build.parts[part]) return createShop();
    for (const item of saved.made) if (item.build.core) item.build.core = { ...emptyMix(), ...item.build.core };
    return { ...createShop(), ...saved };
  } catch { return createShop(); }
}
export function saveShop(shop: Shop, store: Store | undefined = browserStore()) { try { store?.setItem(SHOP_KEY, JSON.stringify(shop)); } catch { /* keep working without a save */ } }
