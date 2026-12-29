/** WORKSHOP_V0: what is made by hand must read fairly, cost nothing to try, and decide how the expedition goes. */
import assert from 'node:assert/strict';
import { SHOP_KEY, MAX_MADE, awaken, canStand, carve, createShop, editPart, free, loadShop, onBench, progress, recall, saveShop, send, setCore, sleep, startNext, takeApart, toBench, type Shop } from '../src/experiments/workshop-v0/shop';
import { CORE_IDS, FALLS, LIMITS, MATS, PARTS, emptyMix, natureOf, natureOfBuild, newBuild, type Essence, type Mat, type Part } from '../src/experiments/workshop-v0/model';
import { FIGURE, HIDDEN, KNOWN, read, type Point, type SigilKind } from '../src/experiments/workshop-v0/sigil';

let seed = 3; const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; const shake = () => random() + random() + random() - 1.5;

// --- Sigils: an unsteady hand is still read, any starting point and direction; scribbles are not.
const sketch = (kind: SigilKind): Point[] => {
  const { path, closed } = FIGURE[kind]; let line: Point[] = []; const steps = Math.max(1, Math.round(36 / path.length));
  for (let i = 1; i < path.length; i += 1) for (let s = 0; s < steps; s += 1) line.push([path[i - 1][0] + ((path[i][0] - path[i - 1][0]) * s) / steps, path[i - 1][1] + ((path[i][1] - path[i - 1][1]) * s) / steps]);
  line.push(path[path.length - 1]);
  if (closed) { const from = Math.floor(random() * line.length); line = [...line.slice(from), ...line.slice(0, from)]; line = line.slice(0, Math.floor(line.length * (1 - random() * 0.08))); }
  if (random() < 0.5) line.reverse();
  const turn = shake() * 0.18; const wide = 0.8 + random() * 0.4; const tall = 0.8 + random() * 0.4; let ox = 0; let oy = 0;
  return line.map(([x, y]) => { ox = ox * 0.8 + shake() * 0.035; oy = oy * 0.8 + shake() * 0.035; const px = x * wide + ox; const py = y * tall + oy; return [px * Math.cos(turn) - py * Math.sin(turn), px * Math.sin(turn) + py * Math.cos(turn)] as const; });
};
const rates: string[] = [];
for (const kind of [...KNOWN, ...HIDDEN]) {
  let right = 0; let wrong = 0; for (let i = 0; i < 120; i += 1) { const reading = read(sketch(kind)); if (reading?.kind === kind) right += 1; else if (reading) wrong += 1; }
  rates.push(`${kind}=${Math.round(right / 1.2)}%`); assert.ok(right >= 108, `${kind} is read from an unsteady hand (${right}/120)`); assert.ok(wrong <= 4, `${kind} is rarely taken for another sigil (${wrong}/120)`);
}
let taken = 0; for (let i = 0; i < 200; i += 1) { let x = 0; let y = 0; let vx = 0; let vy = 0; const line: Point[] = []; for (let k = 0; k < 40; k += 1) { vx = vx * 0.8 + shake() * 0.2; vy = vy * 0.8 + shake() * 0.2; x += vx; y += vy; line.push([x, y]); } if (read(line)) taken += 1; }
assert.ok(taken <= 12, `scribbles are not mistaken for sigils (${taken}/200)`);

// --- Trying things never costs anything, and nothing can be made out of thin air.
let shop = createShop(); const before = Object.fromEntries(MATS.map((mat) => [mat, free(shop, mat)]));
for (let i = 0; i < 1500; i += 1) {
  const part = PARTS[Math.floor(random() * PARTS.length)]; const mat = MATS[Math.floor(random() * MATS.length)]; const roll = random();
  if (roll < 0.7) shop = editPart(shop, part, roll < 0.25 ? { mat } : roll < 0.5 ? { girth: random() * 2.4 } : { length: random() * 2.4 }); else if (roll < 0.8) shop = startNext(shop); else if (roll < 0.88) shop = takeApart(shop, shop.made[Math.floor(random() * shop.made.length)].id); else shop = toBench(shop, shop.made[Math.floor(random() * shop.made.length)].id);
  for (const id of MATS) assert.ok(free(shop, id) >= 0, `${id} never goes below zero`);
  assert.ok(shop.made.length >= 1 && shop.made.length <= MAX_MADE && onBench(shop), 'there is always a golem on the bench');
  for (const { build } of shop.made) for (const id of PARTS) { const spec = build.parts[id]; assert.ok(spec.girth >= LIMITS[id].girth[0] && spec.girth <= LIMITS[id].girth[1] && spec.length >= LIMITS[id].length[0] && spec.length <= LIMITS[id].length[1]); }
}
while (shop.made.length > 1) shop = takeApart(shop, shop.bench);
shop = { ...shop, made: [{ id: shop.bench, build: newBuild('stone'), awake: false }] }; for (const mat of MATS) assert.equal(free(shop, mat), before[mat], `all ${mat} is back`);

// --- Reactors: every pair makes its own thing, three at once turn muddy.
const ids: Essence[] = ['fire', 'water', 'wind', 'earth', 'warp']; const names = new Set<string>();
for (const a of ids) { names.add(natureOf({ ...emptyMix(), [a]: 10 }).name); for (const b of ids) if (a < b) names.add(natureOf({ ...emptyMix(), [a]: 5, [b]: 5 }).name); }
assert.equal(names.size, CORE_IDS.length); assert.equal(natureOf({ ...emptyMix(), fire: 4, water: 3, wind: 3 }).id, 'mud');

// --- Shape decides whether it can stand.
const rich = (mat: Mat, parts: Partial<Record<Part, object>> = {}, core: object = { fire: 10 }, marks: Partial<Record<Part, SigilKind>> = {}): Shop => {
  let made: Shop = { ...createShop(), stock: { clay: 999, wood: 99, stone: 99, iron: 99, crystal: 1 }, made: [{ id: 'm1', build: newBuild(mat), awake: false }] };
  for (const [part, change] of Object.entries(parts)) made = editPart(made, part as Part, change); for (const [part, kind] of Object.entries(marks)) made = carve(made, part as Part, { kind: kind!, score: 0.9, mesh: 'x', strokes: [] }); return setCore(made, { ...emptyMix(), ...core });
};
for (const mat of MATS) assert.ok(onBench(awaken(rich(mat))).awake, `a plain ${mat} golem stands`);
const topHeavy = rich('stone', { torso: { mat: 'iron', girth: 1.4, length: 1.2 }, arms: { girth: 1.4 }, legs: { mat: 'wood', girth: 0.6 } });
assert.ok(!canStand(onBench(topHeavy).build) && !onBench(awaken(topHeavy)).awake, 'thin legs give way'); assert.ok(natureOfBuild(onBench(topHeavy).build).strain > FALLS);
const braced = editPart(topHeavy, 'legs', { mat: 'stone', girth: 1.3 }); assert.ok(onBench(awaken(braced)).awake, 'the same body on better legs stands');
assert.ok(!onBench(awaken(setCore(rich('stone'), undefined))).awake, 'nothing wakes without a reactor'); assert.ok(!onBench(editPart(awaken(rich('stone')), 'arms', { girth: 1.2 })).awake, 'reshaping puts it back to sleep');

// --- The expedition confirms the making: same golem, same ruin, results follow the design.
const run = (from: Shop, layer: 1 | 2 | 3, keep: number, start: number, rubble = 100) => { let now = send({ ...awaken(from), orders: { layer, keep }, rubble }, start); assert.ok(now.away, 'it leaves'); assert.notEqual(now.bench, now.away!.id, 'the bench is free while it is out'); for (let i = 0; i < 300 && now.away; i += 1) now = progress(now, 4, 0); assert.ok(now.report, 'it always ends'); return now; };
const plain = rich('stone'); const runs = [11, 222, 3333, 44444, 555555, 66]; const lost = (from: Shop, layer: 1 | 2 | 3, keep: number, rubble = 100) => runs.filter((start) => run(from, layer, keep, start, rubble).report!.lost).length;
assert.equal(lost(plain, 1, 40), 0, 'the shallow layer is safe for a first golem'); assert.ok(lost(plain, 3, 25) >= 4, 'the deep layer is not');
const floating = rich('wood', { arms: { mat: 'iron', girth: 1.2 } }, { wind: 5, warp: 5 }, { legs: 'float', arms: 'break', torso: 'mend' }); assert.equal(lost(floating, 3, 25), 0, 'a golem made for the deep comes back from it');
const home = run(plain, 1, 40, 11); assert.deepEqual(home.report!.reason, 'LOAD'); assert.equal(home.stock.wood + home.stock.stone - plain.stock.wood - plain.stock.stone, home.report!.cargo.length, 'what it dug is on the shelf');
const gone = runs.map((start) => run(plain, 3, 25, start)).find((item) => item.report!.lost)!; assert.equal(gone.made.length, 1); assert.ok(gone.stock.stone < plain.stock.stone, 'a lost golem takes its material with it'); for (const mat of MATS) assert.ok(free(gone, mat) >= 0);
let called = send({ ...awaken(plain), orders: { layer: 2, keep: 10 } }, 5); called = recall(progress(called, 4, 0)); for (let i = 0; i < 60 && called.away; i += 1) called = progress(called, 4, 0); assert.equal(called.report!.reason, 'RECALL');
assert.equal(send(sleep(awaken(plain)), 1).away, undefined, 'a sleeping golem cannot be sent'); const out = send(awaken(plain), 1); assert.equal(takeApart(out, out.away!.id), out, 'the one away cannot be taken apart'); assert.equal(toBench(out, out.away!.id), out);
assert.ok(run(floating, 3, 25, 11, 0).seen.includes('mend') && run(floating, 3, 25, 11, 0).seen.includes('float'), 'the ruins show the unknown sigils'); assert.deepEqual(createShop().seen, []);

// --- Saves stay in their own drawer and survive damage.
const drawer = new Map<string, string>(); const store = { getItem: (key: string) => drawer.get(key) ?? null, setItem: (key: string, value: string) => void drawer.set(key, value), removeItem: (key: string) => void drawer.delete(key) };
saveShop(out, store); assert.deepEqual([...drawer.keys()], [SHOP_KEY]); assert.notEqual(SHOP_KEY, 'golem_builder_expedition_save_v2'); assert.deepEqual(loadShop(store), JSON.parse(JSON.stringify(out))); drawer.set(SHOP_KEY, '{broken'); assert.equal(loadShop(store).made.length, 1);
console.log(`WORKSHOP_V0 verification: PASS (read from unsteady hands: ${rates.join(' ')}; scribbles taken ${taken}/200)`);
