/**
 * LIVE_EXPEDITION_V0 — pure, deterministic expedition simulation (no DOM, no clock).
 *
 * The player never steers a golem. They forge it, carve three orders into it
 * (where to go, when the load is enough, how worn it may get) and send it off.
 * Everything that happens afterwards follows from the build and those orders.
 */
import { calculateGolemStats } from '../../data/gameData';
import type { BodyType, CoreType, GolemStats, RuneType } from '../../types';

export const STEP = 1 / 60;
export const MAX_GOLEMS = 3;
export const FORGE_SECONDS = 5;
export const FRAME_COST = 3;
export const SEALS = 5;
export const WORLD_END = 100;

export type Layer = 1 | 2 | 3;
/** Clay, cores and runes are only dug in WORKSHOP_V0. Which core or rune it is depends on the place. */
export type Ore = 'wood' | 'stone' | 'iron' | 'crystal' | 'clay' | 'core' | 'rune';
export type Stocked = Exclude<Ore, 'clay' | 'core' | 'rune'>;

export const LAYERS: Record<Layer, { name: string; from: number; to: number }> = {
  1: { name: '浅層', from: 0, to: 34 },
  2: { name: '中層', from: 34, to: 66 },
  3: { name: '深層', from: 66, to: WORLD_END },
};
export const ORE_WEIGHT: Record<Ore, number> = { wood: 1, stone: 1, iron: 1, crystal: 2, clay: 1, core: 1, rune: 1 };
export const ORE_NAME: Record<Ore, string> = { wood: '霊木', stone: '石材', iron: '鉄塊', crystal: '歪み結晶', clay: '魔力粘土', core: '核', rune: 'ルーン' };
export const FIELDS = [{ from: 36, to: 48, g: 1 }, { from: 72, to: 84, g: 1.9 }] as const;
export const ROCKFALLS = [{ from: 15, to: 29, every: 8 }, { from: 49, to: 61, every: 6.5 }, { from: 86, to: 100, every: 4 }] as const;
export const RUBBLE_X = 64;
export const VEINS: ReadonlyArray<{ id: string; x: number; layer: Layer; ore: Ore; units: number }> = [
  { id: 'w1', x: 11, layer: 1, ore: 'wood', units: 5 },
  { id: 'w2', x: 19, layer: 1, ore: 'wood', units: 4 },
  { id: 's1', x: 27, layer: 1, ore: 'stone', units: 5 },
  { id: 'i1', x: 50, layer: 2, ore: 'iron', units: 5 },
  { id: 's2', x: 54, layer: 2, ore: 'stone', units: 4 },
  { id: 'i2', x: 59, layer: 2, ore: 'iron', units: 5 },
  { id: 'c1', x: 70, layer: 3, ore: 'crystal', units: 1 },
  { id: 'c2', x: 80, layer: 3, ore: 'crystal', units: 1 },
  { id: 'c3', x: 92, layer: 3, ore: 'crystal', units: 5 },
];
/** What lies along the way. A world without its own place is the ruin above. */
export interface Place {
  veins: ReadonlyArray<{ id: string; x: number; layer: Layer; ore: Ore; units: number }>;
  fields: ReadonlyArray<{ from: number; to: number; g: number }>;
  rocks: ReadonlyArray<{ from: number; to: number; every: number }>;
  /** Where fallen stone bars the way. */ rubble?: number;
  /** Roots that catch slow feet. */ snags?: ReadonlyArray<{ from: number; to: number }>;
  /** Stretches that wear a golem down in a way of their own: damage per second at a factor of 1. */ hazes?: ReadonlyArray<{ from: number; to: number; rate: number; kind: HazeKind }>;
  /** Burning ground: damage per second. */ embers?: ReadonlyArray<{ from: number; to: number; rate: number }>;
}
/** Wind pulls at the load, deep water presses on the shell, and fumes eat at the heart. */
export type HazeKind = 'gust' | 'deep' | 'fume';
export const RUIN: Place = { veins: VEINS, fields: FIELDS, rocks: ROCKFALLS, rubble: RUBBLE_X };

/** Keepers taken from the hazards of the canonical regions. Only met in worlds that have `foes`. */
export type FoeKind = 'beast' | 'troll' | 'statue' | 'engine';
export interface Foe { kind: FoeKind; x: number; hp: number; /** Times it was struck, and times it struck back. */ blows: number; hits: number }
export const FOES: Record<FoeKind, { name: string; hp: number; might: number; every: number }> = {
  beast: { name: '牙獣', hp: 56, might: 3, every: 1.2 },
  troll: { name: '洞窟トロール', hp: 76, might: 3.6, every: 1.7 },
  statue: { name: '古代守護像', hp: 104, might: 4.2, every: 1.9 },
  engine: { name: '採掘用魔導機', hp: 112, might: 7, every: 2.4 },
};
/** How far apart the two stand, and how long one swing of the golem takes. */
export const REACH = 2.1;
export const SWING = 0.8;

const BODY_MASS: Record<BodyType, number> = { wood: 1, clay: 2, stone: 3, iron: 3.4 };

export interface Orders { layer: Layer; load: 0.5 | 0.75 | 1; keep: number }
export type ReturnReason = 'LOAD' | 'WORN' | 'EMPTY' | 'RECALL';
export type Mode = 'walk' | 'dig' | 'break' | 'kneel' | 'fallen' | 'fight';

export interface Trip {
  x: number;
  dir: 1 | -1;
  mode: Mode;
  /** Seconds spent in the current mode (drives kneeling and animation). */
  modeTime: number;
  time: number;
  strain: number;
  cargo: Ore[];
  dug: Record<string, number>;
  digging?: string;
  work: number;
  reason?: ReturnReason;
  recalled?: boolean;
  rockTimer: number;
  rock?: { x: number; t: number };
  toll: { kneel: number; kneelHits: number; rock: number; rockHits: number; wear: number; heat?: number; foe?: number; snag?: number; ember?: number } & Partial<Record<HazeKind, number>>;
  /** Hearts picked up from golems that never came back. */
  hearts?: string[];
  /** What it came upon and can tell of. */ relics?: string[];
  /** Seconds until the foe strikes. */
  threat?: number;
  /** Seconds spent breaking through the rubble. */
  breaking?: number;
}

/** How one particular heart behaves at work. Factors of 1 (or 0 for drag, lift and mend) change nothing. */
export interface Made {
  stats: GolemStats;
  wear: number; poise: number; shock: number; burst: number; drag: number; lift: number; mend: number;
  surge?: { seconds: number; by: number };
  heat?: { after: number; rate: number };
  /** Burning ground does not harm it. */
  fireproof?: boolean;
  /** Where its collection function tops out, if not at 100. */ full?: number;
  /** The share of this place's hazards it has learned to shrug off, 0–1. */ adapt?: number;
}

export interface LiveGolem {
  id: string;
  body: BodyType;
  core: CoreType;
  rune: RuneType;
  /** 回収機能: remaining ability to work, 0–100. */
  fn: number;
  orders: Orders;
  forging?: number;
  trip?: Trip;
  /** Set for golems from WORKSHOP_V0, whose hearts differ from one another. */
  made?: Made;
  /** Which heart it carries, so that it can be found again. */
  heart?: string;
}

export interface Wreck { id: string; x: number; body: BodyType; core: CoreType; rune: RuneType; cargo: Ore[]; hearts?: string[] }

export interface Report {
  golemId: string;
  body: BodyType;
  lost: boolean;
  reason?: ReturnReason;
  x: number;
  fn: number;
  cargo: Ore[];
  toll: Trip['toll'];
  time?: number;
  breaking?: number;
  /** Hearts it brought home, or that now lie with it. */
  hearts?: string[];
  /** Relics it brought home. */ relics?: string[];
  /** The foes it met, as it left them. */
  foes?: Foe[];
}

export interface World {
  v: 1;
  rng: number;
  nextId: number;
  golems: LiveGolem[];
  stock: Record<Stocked, number>;
  rubble: number;
  wrecks: Wreck[];
  foes?: Foe[];
  /** Things to come upon, each only once. A golem stops for them before it digs. */ relics?: Array<{ id: string; x: number }>;
  seals: number;
  report?: Report;
  trips: number;
}

/** Things the picture reacts to. Not part of the save. */
export type SimEvent =
  | { kind: 'kneel' | 'rockHit' | 'rockMiss' | 'strike' | 'crash' | 'open' | 'fallen'; x: number; amount?: number }
  | { kind: 'blow' | 'foeHit' | 'foeMiss' | 'foeDown'; x: number; foe: FoeKind; amount?: number }
  | { kind: 'ore'; x: number; ore: Ore }
  | { kind: 'turn'; x: number; reason: ReturnReason }
  | { kind: 'home' | 'heart' | 'relic'; x: number }
  | { kind: 'forged'; x: number; id: string };

export const DEFAULT_ORDERS: Orders = { layer: 1, load: 1, keep: 40 };

export function createWorld(seed = 7): World {
  return {
    v: 1, rng: seed, nextId: 2, stock: { wood: 3, stone: 0, iron: 0, crystal: 0 }, rubble: 100, wrecks: [], seals: 0, trips: 0,
    // The first golem is strong but heavy: its first trip shows what the gravity anomaly does to weight.
    golems: [{ id: 'g1', body: 'stone', core: 'earth', rune: 'defense', fn: 100, orders: { layer: 2, load: 1, keep: 50 } }],
  };
}

export const statsOf = (golem: { body: BodyType; core: CoreType; rune: RuneType; made?: { stats: GolemStats } }): GolemStats => golem.made?.stats ?? calculateGolemStats(golem.body, golem.core, golem.rune);
export const capacityOf = (stats: GolemStats) => stats.work;
export const weightOf = (cargo: Ore[]) => cargo.reduce((sum, ore) => sum + ORE_WEIGHT[ore], 0);
export const layerAt = (x: number): Layer => (x < LAYERS[2].from ? 1 : x < LAYERS[3].from ? 2 : 3);
export const gravityAt = (x: number, place: Place = RUIN) => place.fields.find((field) => x >= field.from && x <= field.to)?.g ?? 0;

export function speedOf(stats: GolemStats, fn: number, loadRatio: number, gravity: number) {
  return (1.8 + 0.2 * stats.mobility) * (1 - 0.3 * Math.min(1, loadRatio)) * (0.68 + 0.32 * Math.min(1, fn / 100)) * (gravity ? 0.8 : 1);
}
export const rockDamage = (stats: GolemStats) => Math.max(3, 20 - 1.2 * stats.armor);
/** Digging itself wears the working parts; a strong golem bites cleanly. */
export const digWear = (stats: GolemStats, layer: Layer) => [1.2, 3.2, 6.5][layer - 1] * Math.max(0.35, 1.35 - 0.08 * stats.power);
export const burdenOf = (body: BodyType, cargoWeight: number) => BODY_MASS[body] + cargoWeight * 0.25;
const burden = (golem: LiveGolem, cargoWeight: number) => burdenOf(golem.body, cargoWeight) * (1 - (golem.made?.lift ?? 0));
/** How hard an anomaly bears down on a golem and its load. */
const PRESS_WEAR = 0.6;
const pressOf = (golem: LiveGolem, cargoWeight: number, gravity: number) => (gravity ? Math.max(0, gravity * burden(golem, cargoWeight) * 0.13 - 0.08) : 0);
const surgeOf = (golem: LiveGolem, trip: Trip) => (golem.made?.surge && trip.time < golem.made.surge.seconds ? golem.made.surge.by : 1);
/** How badly roots catch a golem: nearly nothing for a quick one, everything for a slow one. */
export const snagOf = (stats: GolemStats) => Math.max(0.05, Math.min(1, (9 - stats.mobility) / 7));
const SNAG_WEAR = 1.3;
/** Gusts come and go: 0 is still air. */
export const gustAt = (time: number) => Math.max(0, Math.sin(time * 1.3));
/** How hard a stretch is on this golem: a full load catches the wind, armour holds against water, a calm heart against fumes. */
export const hazeOn = (kind: HazeKind, golem: LiveGolem, stats: GolemStats, load: number) => (kind === 'gust' ? (0.3 + 1.2 * load) * (golem.made?.poise ?? 1) : kind === 'deep' ? guardOf(stats) : golem.made?.wear ?? 1) * (1 - (golem.made?.lift ?? 0));
/** Strength decides what a blow does, armour what gets through, quickness how often it is slipped. */
export const blowOf = (stats: GolemStats) => 3 + stats.power;
export const guardOf = (stats: GolemStats) => Math.max(0.3, 1.35 - 0.08 * stats.armor);
export const dodgeOf = (stats: GolemStats) => Math.min(0.6, 0.045 * stats.mobility);
export const frameAvailable = (world: World, body: BodyType) => body === 'clay' || world.stock[body] >= FRAME_COST;

function random(world: World) {
  world.rng = (world.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(world.rng ^ (world.rng >>> 15), 1 | world.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function forge(world: World, body: BodyType, core: CoreType, rune: RuneType): World {
  if (world.golems.length >= MAX_GOLEMS || !frameAvailable(world, body)) return world;
  const stock = body === 'clay' ? world.stock : { ...world.stock, [body]: world.stock[body] - FRAME_COST };
  const golem: LiveGolem = { id: `g${world.nextId}`, body, core, rune, fn: 100, orders: { ...DEFAULT_ORDERS }, forging: FORGE_SECONDS };
  return { ...world, stock, nextId: world.nextId + 1, golems: [...world.golems, golem] };
}

export const isAway = (world: World) => world.golems.some((golem) => golem.trip);

export function dispatch(world: World, id: string): World {
  if (isAway(world)) return world;
  return {
    ...world, report: undefined, trips: world.trips + 1,
    golems: world.golems.map((golem) => (golem.id !== id || golem.forging ? golem : {
      ...golem,
      trip: { x: 0, dir: 1, mode: 'walk', modeTime: 0, time: 0, strain: 0, cargo: [], dug: {}, work: 0, rockTimer: 2.5, toll: { kneel: 0, kneelHits: 0, rock: 0, rockHits: 0, wear: 0 } },
    })),
  };
}

export function setOrders(world: World, id: string, orders: Partial<Orders>): World {
  return { ...world, golems: world.golems.map((golem) => (golem.id === id && !golem.trip ? { ...golem, orders: { ...golem.orders, ...orders } } : golem)) };
}

export function unmake(world: World, id: string): World {
  return { ...world, golems: world.golems.filter((golem) => golem.id !== id || golem.trip) };
}

export function recall(world: World): World {
  return { ...world, golems: world.golems.map((golem) => (golem.trip && golem.trip.dir === 1 ? { ...golem, trip: { ...golem.trip, recalled: true } } : golem)) };
}

/** Advance by whole fixed steps. Mutates a private copy; the input is untouched. */
export function advance(source: World, steps: number, onEvent?: (event: SimEvent) => void, place: Place = RUIN): World {
  const world: World = structuredClone(source);
  for (let i = 0; i < steps; i += 1) tick(world, place, onEvent ?? (() => {}));
  return world;
}

function tick(world: World, place: Place, emit: (event: SimEvent) => void) {
  for (const golem of [...world.golems]) {
    if (golem.forging !== undefined) {
      golem.forging -= STEP;
      if (golem.forging <= 0) { delete golem.forging; emit({ kind: 'forged', x: 0, id: golem.id }); }
    } else if (golem.trip) tickTrip(world, place, golem, golem.trip, emit);
    else golem.fn = Math.min(100, golem.fn + 2.5 * STEP);
  }
}

function setMode(trip: Trip, mode: Mode) { trip.mode = mode; trip.modeTime = 0; }

function turnBack(trip: Trip, reason: ReturnReason, emit: (event: SimEvent) => void) {
  if (trip.dir === -1) return;
  trip.dir = -1;
  trip.reason = reason;
  trip.digging = undefined;
  if (trip.mode !== 'kneel') setMode(trip, 'walk');
  emit({ kind: 'turn', x: trip.x, reason });
}

function tickTrip(world: World, place: Place, golem: LiveGolem, trip: Trip, emit: (event: SimEvent) => void) {
  const stats = statsOf(golem);
  const capacity = capacityOf(stats);
  const weight = weightOf(trip.cargo);
  const gravity = gravityAt(trip.x, place);
  const within = (item: { from: number; to: number }) => trip.x >= item.from && trip.x <= item.to;
  trip.time += STEP;
  trip.modeTime += STEP;

  // Slow influences: the deep wears runes down, a regeneration sigil mends them.
  const wearing = golem.made?.wear ?? 1;
  const drain = (layerAt(trip.x) === 3 ? 0.35 : layerAt(trip.x) === 2 ? 0.08 : 0) * wearing;
  golem.fn -= drain * STEP;
  trip.toll.wear += drain * STEP;
  if (golem.made) {
    golem.fn = Math.min(golem.made.full ?? 100, golem.fn + golem.made.mend * STEP);
    const { heat } = golem.made;
    if (heat && trip.time > heat.after) { golem.fn -= heat.rate * STEP; trip.toll.heat = (trip.toll.heat ?? 0) + heat.rate * STEP; }
  }
  else if (golem.rune === 'regen') golem.fn = Math.min(100, golem.fn + 0.45 * STEP);

  const used = 1 - (golem.made?.adapt ?? 0);
  const snag = place.snags?.some(within) ? snagOf(stats) * (1 - (golem.made?.lift ?? 0)) : 0;
  if (snag) { const damage = SNAG_WEAR * snag * wearing * used * STEP; golem.fn -= damage; trip.toll.snag = (trip.toll.snag ?? 0) + damage; }
  const haze = place.hazes?.find(within); const gust = haze?.kind === 'gust' ? gustAt(trip.time) : 0;
  if (haze) { const damage = haze.rate * hazeOn(haze.kind, golem, stats, weight / capacity) * (haze.kind === 'gust' ? gust * 2 : 1) * used * STEP; golem.fn -= damage; trip.toll[haze.kind] = (trip.toll[haze.kind] ?? 0) + damage; }
  const ember = golem.made?.fireproof ? undefined : place.embers?.find(within);
  if (ember) { golem.fn -= ember.rate * used * STEP; trip.toll.ember = (trip.toll.ember ?? 0) + ember.rate * used * STEP; }

  tickRock(world, place, golem, trip, stats, emit);
  // Whatever makes it back to the first layer makes it home.
  if (golem.made && layerAt(trip.x) === 1) golem.fn = Math.max(1, golem.fn);
  if (golem.fn <= 0) { collapse(world, golem, trip, emit); return; }

  // Carved orders are checked every moment, whatever the golem is doing.
  if (trip.recalled) turnBack(trip, 'RECALL', emit);
  if (golem.fn < golem.orders.keep) turnBack(trip, 'WORN', emit);

  if (trip.mode === 'kneel') {
    if (trip.modeTime >= 1.9) setMode(trip, 'walk');
    return;
  }

  if (golem.made) {
    // It leans into the weight and keeps walking: slower and wearing, but it never drops to its knees.
    const press = pressOf(golem, weight, gravity);
    trip.strain += (Math.min(1, press) - trip.strain) * Math.min(1, 3 * STEP);
    const damage = press * (2 + 1.15 * burden(golem, weight)) * golem.made.poise * PRESS_WEAR * used * STEP;
    golem.fn -= damage;
    trip.toll.kneel += damage;
  } else if (gravity) {
    trip.strain += (gravity * burden(golem, weight) * 0.13 - 0.08) * STEP * (trip.mode === 'walk' ? 1 : 0.6);
    if (trip.strain >= 1) {
      const damage = (2 + 1.15 * burden(golem, weight)) * (golem.made?.poise ?? 1);
      trip.strain = 0;
      golem.fn -= damage;
      trip.toll.kneel += damage;
      trip.toll.kneelHits += 1;
      setMode(trip, 'kneel');
      emit({ kind: 'kneel', x: trip.x, amount: damage });
      if (golem.fn <= 0) collapse(world, golem, trip, emit);
      return;
    }
  } else trip.strain = Math.max(0, trip.strain - 0.3 * STEP);

  if (trip.mode === 'fight') { tickFight(world, golem, trip, stats, emit); return; }
  if (trip.mode === 'dig') { tickDig(world, place, golem, trip, stats, emit); return; }

  if (trip.mode === 'break') {
    trip.work += STEP;
    if (golem.made) trip.breaking = (trip.breaking ?? 0) + STEP;
    if (trip.work >= 0.8) {
      trip.work = 0;
      world.rubble = Math.max(0, world.rubble - stats.power * 1.1 * (golem.made?.burst ?? 1) * surgeOf(golem, trip));
      golem.fn -= 0.6 * wearing;
      trip.toll.wear += 0.6 * wearing;
      emit({ kind: 'crash', x: place.rubble ?? trip.x });
      if (world.rubble === 0) { setMode(trip, 'walk'); emit({ kind: 'open', x: place.rubble ?? trip.x }); }
    }
    return;
  }

  // Walking.
  const next = trip.x + trip.dir * speedOf(stats, golem.fn, weight / capacity, gravity) * (1 - (golem.made?.drag ?? 0) * (weight / capacity)) / (golem.made ? 1 + 0.4 * pressOf(golem, weight, gravity) : 1) / (1 + 0.9 * snag) / (1 + gust * (1 - (golem.made?.lift ?? 0))) * STEP;
  if (trip.dir === 1) {
    if (place.rubble && world.rubble > 0 && next >= place.rubble - 1.6 && trip.x < place.rubble) { trip.work = 0; setMode(trip, 'break'); return; }
    const foe = world.foes?.find((item) => item.hp > 0 && trip.x < item.x && next >= item.x - REACH);
    if (foe) { trip.x = Math.max(trip.x, foe.x - REACH); trip.work = 0; trip.threat = FOES[foe.kind].every; setMode(trip, 'fight'); return; }
    const stop = nextStop(world, place, golem, trip, capacity);
    if (!stop) { trip.x = next; turnBack(trip, 'EMPTY', emit); return; }
    if (next >= stop.x) { trip.x = stop.x; trip.digging = stop.id; trip.work = 0; setMode(trip, 'dig'); return; }
  }
  trip.x = next;
  if (trip.dir === -1 && trip.x <= 0) arrive(world, golem, trip, emit);
}

/** The next vein or wreck ahead that this golem has been told to work on. */
function nextStop(world: World, place: Place, golem: LiveGolem, trip: Trip, capacity: number) {
  const free = capacity - weightOf(trip.cargo);
  // A golem from the workshop only searches as deep as it was sent, and a lost heart comes before any ore.
  const wrecks = world.wrecks.filter((wreck) => !golem.made || wreck.x <= LAYERS[golem.orders.layer].to);
  const hearts = wrecks.filter((wreck) => wreck.hearts?.length && wreck.x >= trip.x - 0.01).sort((a, b) => a.x - b.x);
  if (hearts.length) return hearts[0];
  const relics = (world.relics ?? []).filter((relic) => relic.x >= trip.x - 0.01).sort((a, b) => a.x - b.x);
  if (relics.length) return relics[0];
  const stops = [
    ...place.veins.filter((vein) => vein.layer === golem.orders.layer && (trip.dug[vein.id] ?? 0) < vein.units && ORE_WEIGHT[vein.ore] <= free),
    ...wrecks.filter((wreck) => wreck.cargo.length > 0 && ORE_WEIGHT[wreck.cargo[0]] <= free),
  ].filter((stop) => stop.x >= trip.x - 0.01).sort((a, b) => a.x - b.x);
  return stops[0];
}

function tickDig(world: World, place: Place, golem: LiveGolem, trip: Trip, stats: GolemStats, emit: (event: SimEvent) => void) {
  if (world.relics?.some((relic) => relic.id === trip.digging)) {
    trip.work += STEP / 0.9;
    if (trip.work >= 1) { trip.work = 0; trip.relics = [...(trip.relics ?? []), trip.digging!]; world.relics = world.relics.filter((relic) => relic.id !== trip.digging); trip.digging = undefined; setMode(trip, 'walk'); emit({ kind: 'relic', x: trip.x }); }
    return;
  }
  const vein = place.veins.find((item) => item.id === trip.digging);
  const wreck = world.wrecks.find((item) => item.id === trip.digging);
  if (wreck?.hearts?.length) {
    trip.work += STEP / 0.9;
    if (trip.work >= 1) { trip.work = 0; trip.hearts = [...(trip.hearts ?? []), wreck.hearts.shift()!]; emit({ kind: 'heart', x: trip.x }); }
    return;
  }
  const ore = vein?.ore ?? wreck?.cargo[0];
  const left = vein ? vein.units - (trip.dug[vein.id] ?? 0) : wreck?.cargo.length ?? 0;
  const free = capacityOf(stats) - weightOf(trip.cargo);
  if (!ore || left <= 0 || ORE_WEIGHT[ore] > free) { trip.digging = undefined; setMode(trip, 'walk'); return; }

  const seconds = vein ? (3.4 / (0.4 + 0.12 * stats.work)) * (ore === 'crystal' ? 1.5 : 1) / surgeOf(golem, trip) : 0.7;
  const before = Math.floor(trip.work * 4);
  trip.work += (STEP / seconds) * (0.4 + 0.6 * Math.min(1, golem.fn / 100));
  if (Math.floor(trip.work * 4) !== before) emit({ kind: 'strike', x: trip.x });
  if (trip.work < 1) return;

  trip.work = 0;
  if (vein) {
    const wear = digWear(stats, vein.layer) * (golem.made?.wear ?? 1);
    golem.fn -= wear;
    trip.toll.wear += wear;
  }
  trip.cargo.push(ore);
  if (vein) trip.dug[vein.id] = (trip.dug[vein.id] ?? 0) + 1;
  else wreck!.cargo.shift();
  emit({ kind: 'ore', x: trip.x, ore });
  if (weightOf(trip.cargo) >= capacityOf(stats) * golem.orders.load) turnBack(trip, 'LOAD', emit);
}

/** Blow for blow until one gives way. Turning back mid-fight is allowed: a keeper does not leave its ground. */
function tickFight(world: World, golem: LiveGolem, trip: Trip, stats: GolemStats, emit: (event: SimEvent) => void) {
  const foe = world.foes?.find((item) => item.hp > 0 && item.x > trip.x);
  if (!foe) { setMode(trip, 'walk'); return; }
  const { might, every } = FOES[foe.kind]; const swing = () => 0.9 + 0.25 * random(world);
  trip.work += STEP;
  if (trip.work >= SWING) {
    trip.work = 0;
    const amount = blowOf(stats) * (golem.made?.burst ?? 1) * surgeOf(golem, trip) * swing();
    foe.hp = Math.max(0, foe.hp - amount); foe.blows += 1;
    emit({ kind: 'blow', x: foe.x, foe: foe.kind, amount });
    if (foe.hp === 0) { trip.threat = undefined; emit({ kind: 'foeDown', x: foe.x, foe: foe.kind }); setMode(trip, 'walk'); return; }
  }
  trip.threat = (trip.threat ?? every) - STEP;
  if (trip.threat > 0) return;
  trip.threat = every;
  if (random(world) < dodgeOf(stats)) { emit({ kind: 'foeMiss', x: trip.x, foe: foe.kind }); return; }
  const damage = might * guardOf(stats) * (golem.made ? golem.made.shock * golem.made.poise : 1) * swing();
  golem.fn -= damage; foe.hits += 1; trip.toll.foe = (trip.toll.foe ?? 0) + damage;
  emit({ kind: 'foeHit', x: trip.x, foe: foe.kind, amount: damage });
}

function tickRock(world: World, place: Place, golem: LiveGolem, trip: Trip, stats: GolemStats, emit: (event: SimEvent) => void) {
  if (trip.rock) {
    trip.rock.t -= STEP;
    if (trip.rock.t > 0) return;
    const hit = Math.abs(trip.rock.x - trip.x) < 1.3;
    if (hit) {
      const damage = rockDamage(stats) * (golem.made?.shock ?? 1) * (1 - (golem.made?.adapt ?? 0));
      golem.fn -= damage;
      trip.toll.rock += damage;
      trip.toll.rockHits += 1;
      emit({ kind: 'rockHit', x: trip.rock.x, amount: damage });
    } else emit({ kind: 'rockMiss', x: trip.rock.x });
    trip.rock = undefined;
    return;
  }
  const area = place.rocks.find((item) => trip.x >= item.from && trip.x <= item.to);
  if (!area) return;
  trip.rockTimer -= STEP;
  if (trip.rockTimer > 0) return;
  trip.rockTimer = area.every * (0.7 + 0.6 * random(world));
  // Aimed at where the golem might be a moment later: quick golems slip out from under it.
  const ahead = trip.mode === 'walk' ? trip.dir * speedOf(stats, golem.fn, 0, 0) * 1.1 * random(world) : 0;
  trip.rock = { x: trip.x + ahead + (random(world) * 2 - 1) * 1.8, t: 1.1 };
}

function finishReport(world: World, golem: LiveGolem, trip: Trip, lost: boolean): Report {
  return { golemId: golem.id, body: golem.body, lost, reason: trip.reason, x: trip.x, fn: Math.max(0, golem.fn), cargo: [...trip.cargo], toll: { ...trip.toll }, ...(golem.made ? { time: trip.time, breaking: trip.breaking, hearts: [...(trip.hearts ?? [])] } : {}), ...(trip.relics && !lost ? { relics: [...trip.relics] } : {}), ...(world.foes ? { foes: world.foes.filter((foe) => foe.blows || foe.hits) } : {}) };
}

function collapse(world: World, golem: LiveGolem, trip: Trip, emit: (event: SimEvent) => void) {
  emit({ kind: 'fallen', x: trip.x });
  world.report = finishReport(world, golem, trip, true);
  world.wrecks = [...world.wrecks, { id: `wreck-${golem.id}`, x: trip.x, body: golem.body, core: golem.core, rune: golem.rune, cargo: [...trip.cargo], ...(golem.heart ? { hearts: [golem.heart, ...(trip.hearts ?? [])] } : {}) }].slice(golem.made ? 0 : -4);
  world.golems = world.golems.filter((item) => item.id !== golem.id);
}

function arrive(world: World, golem: LiveGolem, trip: Trip, emit: (event: SimEvent) => void) {
  world.report = finishReport(world, golem, trip, false);
  for (const ore of trip.cargo) if (ore in world.stock) world.stock[ore as Stocked] += 1;
  world.seals = Math.min(SEALS, world.seals + trip.cargo.filter((ore) => ore === 'crystal').length);
  delete golem.trip;
  emit({ kind: 'home', x: 0 });
}
