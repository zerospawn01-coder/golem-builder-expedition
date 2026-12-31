import assert from 'node:assert/strict';
import {
  STEP, SEALS, advance, createWorld, dispatch, forge, isAway, recall, setOrders, statsOf, unmake, weightOf,
  type LiveGolem, type Orders, type World,
} from '../src/experiments/live-expedition-v0/sim';
import { LIVE_STATE_KEY, loadWorld, saveWorld } from '../src/experiments/live-expedition-v0/storage';

const BODIES = ['wood', 'clay', 'stone', 'iron'] as const;
const CORES = ['fire', 'water', 'wind', 'earth'] as const;
const RUNES = ['attack', 'defense', 'speed', 'regen'] as const;
const CHUNK = 600;

function world(golem: Partial<LiveGolem>, orders: Partial<Orders>, seed = 1, extra: Partial<World> = {}): World {
  const base = createWorld(seed * 7919);
  return { ...base, ...extra, golems: [{ id: 't', body: 'wood', core: 'wind', rune: 'speed', fn: 100, ...golem, orders: { layer: 1, load: 1, keep: 40, ...orders } }] };
}
function run(start: World): World {
  let now = dispatch(start, start.golems[0].id);
  for (let i = 0; i < 60 && isAway(now); i += 1) now = advance(now, CHUNK);
  assert.ok(!isAway(now), 'every expedition ends');
  return now;
}

// Same start, same result; the caller's state is never modified.
const start = dispatch(world({ body: 'stone' }, { layer: 2 }), 't');
const frozen = JSON.stringify(start);
const whole = advance(start, 3000);
let parts = start; for (let i = 0; i < 100; i += 1) parts = advance(parts, 30);
assert.deepEqual(parts, whole); assert.equal(JSON.stringify(start), frozen);

// Order 1: the load. A golem turns back once it carries what it was told to.
for (const load of [0.5, 0.75, 1] as const) {
  const report = run(world({ core: 'earth' }, { load, keep: 10 })).report!;
  const capacity = statsOf({ body: 'wood', core: 'earth', rune: 'speed' }).work;
  assert.equal(report.reason, 'LOAD'); assert.equal(weightOf(report.cargo), Math.ceil(capacity * load));
}
// Order 2: remaining working ability. It turns back on its own, with nobody watching.
let worn = dispatch(world({ body: 'stone', core: 'earth', rune: 'defense' }, { layer: 2, keep: 60 }), 't');
let turnedAt: number | undefined;
for (let i = 0; i < 9000 && turnedAt === undefined; i += 1) { worn = advance(worn, 1); if (worn.golems[0]?.trip?.reason) turnedAt = worn.golems[0].fn; }
assert.ok(turnedAt !== undefined && turnedAt < 60 && turnedAt > 40, `turned at ${turnedAt}`);
// Manual recall stays available.
assert.equal(run(world({}, {})).report!.lost, false);
let called = advance(dispatch(world({}, { layer: 3 }), 't'), 120); called = advance(recall(called), 1);
assert.equal(called.golems[0].trip!.reason, 'RECALL');

// The build shows in behaviour: weight buckles in the anomaly, light frames do not.
const kneels = (body: LiveGolem['body']) => [1, 2, 3, 4].reduce((sum, seed) => sum + run(world({ body, core: 'earth', rune: 'attack' }, { layer: 2, keep: 60 }, seed)).report!.toll.kneelHits, 0);
assert.ok(kneels('stone') > kneels('wood') * 1.5, 'heavy frames kneel more often');

// One at a time; losses leave cargo behind that the next golem picks up; clay never runs out.
assert.equal(dispatch(start, 't'), start);
const salvage = run({ ...world({ core: 'earth' }, {}), wrecks: [{ id: 'wreck-g9', x: 9, body: 'iron', core: 'fire', rune: 'attack', cargo: ['crystal'] }] });
assert.equal(salvage.stock.crystal, 1); assert.equal(salvage.seals, 1);
const bare = { ...createWorld(), golems: [], stock: { wood: 0, stone: 0, iron: 0, crystal: 0 } };
assert.equal(forge(bare, 'clay', 'earth', 'regen').golems.length, 1); assert.equal(forge(bare, 'iron', 'earth', 'regen'), bare);
assert.equal(unmake(start, 't').golems.length, 1, 'a golem on expedition cannot be unmade');
assert.equal(setOrders(start, 't', { keep: 80 }).golems[0].orders.keep, 40, 'orders are carved before leaving');

// The opening trip teaches by showing: the heavy starter buckles, turns back by itself and limps home.
const opening = run(createWorld()).report!;
assert.ok(!opening.lost && opening.reason === 'WORN' && opening.toll.kneelHits >= 4 && opening.fn < 40 && opening.cargo.length > 0, JSON.stringify(opening));

// Closed app: orders keep being followed, and only this experiment's key is touched.
const data = new Map<string, string>();
const store = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); }, removeItem: (key: string) => { data.delete(key); } };
saveWorld(start, 1_000, store);
assert.deepEqual([...data.keys()], [LIVE_STATE_KEY]);
const plain = (value: World) => JSON.parse(JSON.stringify(value)); // absent and undefined are the same save
assert.deepEqual(plain(loadWorld(11_000, store)), plain(advance(start, Math.floor(10 / STEP))));
data.set(LIVE_STATE_KEY, '{broken'); assert.equal(loadWorld(0, store).golems.length, 1);

// Balance: across all 64 builds the return threshold must be a real choice, and the goal reachable.
const deep: Record<number, { lost: number; crystals: number }> = {};
for (const keep of [10, 40, 70]) {
  deep[keep] = { lost: 0, crystals: 0 };
  for (const body of BODIES) for (const core of CORES) for (const rune of RUNES) {
    const { report } = run(world({ body, core, rune }, { layer: 3, keep }, 3, { rubble: 0 }));
    if (report!.lost) deep[keep].lost += 1; else deep[keep].crystals += report!.cargo.length;
  }
}
assert.ok(deep[10].lost > deep[40].lost && deep[40].lost > deep[70].lost, 'daring costs golems');
assert.ok(deep[70].crystals > SEALS, 'the goal is reachable');
const best = (layer: 1 | 3, keep: number) => run(world({ body: 'wood', core: 'water', rune: 'regen' }, { layer, keep }, 3, { rubble: 0 })).report!.cargo.length;
assert.ok(best(3, 45) >= best(3, 75), 'turning back too early costs cargo');
console.log(`LIVE_EXPEDITION_V0 verification: PASS (deep layer, lost of 64 by threshold: 10%=${deep[10].lost} 40%=${deep[40].lost} 70%=${deep[70].lost})`);
