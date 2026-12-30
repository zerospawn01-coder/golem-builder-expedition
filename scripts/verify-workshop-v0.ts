/** WORKSHOP_V0: no heart is simply best, none is worthless, nothing appears from thin air, and the expedition and its fights tell them apart. */
import assert from 'node:assert/strict';
import { calculateGolemStats } from '../src/data/gameData';
import { BODIES, ELEMENTS, RUNES, forgeHeart, looksOf, madeOf, oddsOf, statsFor, type Flaw, type Heart, type Mat, type Trait } from '../src/experiments/workshop-v0/model';
import { BODY_COST, HEART_BACK, HEART_COST, MAX_GOLEMS, MAX_HEARTS, SHOP_KEY, awaken, breakUp, createShop, forge, freeBody, heartOf, holderOf, loadShop, mount, onBench, progress, saveShop, send, setBody, setRune, sleep, startNext, takeApart, toBench, type Shop, type TripReport } from '../src/experiments/workshop-v0/shop';
import { FOES, blowOf, createWorld, dispatch, dodgeOf, guardOf, advance, wakeFoes, type FoeKind, type SimEvent } from '../src/experiments/live-expedition-v0/sim';
import type { RuneType } from '../src/types';

let state = 3; const random = () => { state = (state * 16807) % 2147483647; return state / 2147483647; }; const any = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)];
const batch = Array.from({ length: 2000 }, (_, i) => forgeHeart({ fire: 1 }, i * 7919 + 11, `h${i}`, i + 1));

// --- Hearts: the same seed gives the same heart; the same material does not.
assert.deepEqual(forgeHeart({ fire: 1 }, 42, 'a', 1), forgeHeart({ fire: 1 }, 42, 'a', 1), 'a seed fixes the heart');
assert.ok(new Set(batch.map((h) => `${h.output}/${h.stability}/${h.trait}/${h.flaw}`)).size > 1200, 'hearts of one material differ');
const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length; const mo = mean(batch.map((h) => h.output)); const ms = mean(batch.map((h) => h.stability));
const slope = mean(batch.map((h) => (h.output - mo) * (h.stability - ms))) / Math.sqrt(mean(batch.map((h) => (h.output - mo) ** 2)) * mean(batch.map((h) => (h.stability - ms) ** 2)));
assert.ok(slope < -0.7, `output is paid for with stability (${slope.toFixed(2)})`);
const best = batch.filter((h) => h.output >= 72 && h.stability >= 72).length; const worst = batch.filter((h) => h.output < 28 && h.stability < 28).length;
assert.ok(best <= 10 && worst <= 10, `no jackpots, no blanks (${best}, ${worst} of 2000)`);
assert.ok(!batch.some((h) => (h.trait === 'surge' && h.flaw === 'dull') || (h.trait === 'steady' && h.flaw === 'overheat')), 'traits and flaws never cancel out');
const share = (test: (h: Heart) => boolean, of = batch) => of.filter(test).length / of.length; const fierce = batch.filter((h) => h.output > 65); const calm = batch.filter((h) => h.stability > 65);
for (const trait of ['surge', 'steady', 'mender', 'light'] as Trait[]) assert.ok(share((h) => h.trait === trait) > 0.08, `${trait} turns up`);
for (const flaw of ['overheat', 'dull', 'drag', 'brittle'] as Flaw[]) assert.ok(share((h) => h.flaw === flaw) > 0.08, `${flaw} turns up`);
assert.ok(share((h) => h.trait === 'surge', fierce) > 2 * share((h) => h.trait === 'surge', calm) && share((h) => h.trait === 'steady', calm) > 2 * share((h) => h.trait === 'steady', fierce), 'traits follow the temper');
assert.deepEqual(Object.keys(oddsOf(0.5, { fire: 1 }).traits).length, 4);

// --- Canonical bodies, cores and runes keep their values; an average heart adds nothing.
const heart = (output: number, stability: number, trait: Trait, flaw: Flaw): Heart => ({ id: 'h1', serial: 1, element: 'fire', recipe: { fire: 1 }, seed: 5, output, stability, trait, flaw, runs: 0 });
for (const body of BODIES) for (const rune of RUNES) { const { power, armor, mobility, work } = calculateGolemStats(body, 'fire', rune); assert.deepEqual(statsFor(body, rune, heart(50, 50, 'light', 'drag')), { ...calculateGolemStats(body, 'fire', rune), power, armor, mobility, work }); }

// --- The look is a result: the same for the same golem, different for another heart, body or element.
const looks = (body: Mat, h?: Heart) => JSON.stringify(looksOf(body, 'attack', h)); assert.equal(looks('stone', batch[0]), looks('stone', batch[0]));
assert.equal(new Set(batch.slice(0, 200).map((h) => looks('stone', h))).size, 200, 'no two hearts give the same golem'); assert.equal(new Set(BODIES.map((body) => looks(body, batch[0]))).size, 4);
const arms = (h: Heart) => looksOf('stone', 'attack', h).parts.arms.girth; assert.ok(arms(heart(85, 25, 'surge', 'overheat')) > arms(heart(30, 80, 'steady', 'dull')) + 0.25, 'output shows in the arms');

// --- The workshop's books: 4000 random acts, and everything is still accounted for.
let shop = createShop(); const total = (s: Shop) => ELEMENTS.reduce((sum, id) => sum + s.cores[id], 0); const cores0 = total(shop); let made = 0; let broken = 0; let gifts = 0;
for (let i = 0; i < 4000; i += 1) {
  const before = shop; const roll = random(); const h = any(shop.hearts.length ? shop.hearts : [undefined]);
  if (roll < 0.2) { shop = forge(shop, any(ELEMENTS), i); if (shop !== before) made += 1; } else if (roll < 0.35) { if (h) { shop = breakUp(shop, h.id); if (shop !== before) { broken += 1; gifts += total(shop) - total(before) - HEART_BACK; } } }
  else if (roll < 0.55) shop = mount(shop, h?.id); else if (roll < 0.7) shop = setBody(shop, any(BODIES)); else if (roll < 0.78) shop = setRune(shop, any(RUNES)); else if (roll < 0.84) shop = awaken(shop); else if (roll < 0.87) shop = sleep(shop); else if (roll < 0.93) shop = startNext(shop); else if (roll < 0.96) shop = toBench(shop, any(shop.golems).id); else shop = takeApart(shop, any(shop.golems).id);
  assert.ok(BODIES.every((body) => freeBody(shop, body) >= 0) && ELEMENTS.every((id) => shop.cores[id] >= 0), 'material never goes below zero'); assert.ok(shop.golems.length <= MAX_GOLEMS && shop.hearts.length <= MAX_HEARTS && !!onBench(shop));
  const seated = shop.golems.map((g) => g.heart).filter(Boolean); assert.equal(new Set(seated).size, seated.length, 'one heart beats in one golem'); assert.ok(shop.golems.every((g) => !g.heart || heartOf(shop, g)), 'no golem holds a heart that is gone'); assert.ok(shop.golems.every((g) => !g.awake || g.heart), 'nothing wakes without a heart');
}
assert.equal(total(shop), cores0 - made * HEART_COST + broken * HEART_BACK + gifts, 'cores add up'); assert.ok(gifts <= broken * HEART_COST); assert.ok(HEART_BACK < HEART_COST, 'breaking a heart up returns only part of it');
assert.ok(shop.hearts.length > 0 || ELEMENTS.some((id) => shop.cores[id] >= HEART_COST), 'there is always a next heart');

// --- Expeditions: which heart is better depends on where it is sent.
const run = (h: Heart, body: Mat, rune: RuneType, layer: 1 | 2 | 3, keep: number, times = 12): TripReport[] => Array.from({ length: times }, (_, i) => { let s: Shop = { ...createShop(), orders: { layer, keep }, hearts: [h], golems: [{ id: 'g1', body, rune, heart: 'h1', awake: true }] }; s = send(s, 1000 + i * 777); for (let k = 0; s.away && k < 200; k += 1) s = progress(s, 5, 0); assert.ok(s.report); return s.report!; });
const rate = (list: TripReport[]) => list.reduce((sum, r) => sum + (r.lost ? 0 : r.cargo.length), 0) / list.reduce((sum, r) => sum + r.time!, 0); const lost = (list: TripReport[]) => list.filter((r) => r.lost).length;
const burst = heart(80, 30, 'surge', 'overheat'); const long = heart(50, 78, 'steady', 'dull');
const near = [run(burst, 'wood', 'regen', 1, 40), run(long, 'wood', 'regen', 1, 40)]; assert.ok(rate(near[0]) > rate(near[1]) * 1.2, `close by, the fierce heart brings more home (${rate(near[0]).toFixed(2)} / ${rate(near[1]).toFixed(2)})`);
const bestOf = (h: Heart) => Math.max(...(['speed', 'regen'] as RuneType[]).flatMap((rune) => [30, 45, 60].map((keep) => run(h, 'wood', rune, 3, keep).reduce((sum, r) => sum + (r.lost ? 0 : r.cargo.length), 0) / 12))); const deep = [bestOf(burst), bestOf(long)];
// A fierce heart can still make a quick raid in the lightest, fastest body; the calm one does not need that.
const across = (h: Heart) => { const all = BODIES.flatMap((body) => (['attack', 'defense', 'speed', 'regen'] as RuneType[]).flatMap((rune) => run(h, body, rune, 3, 50, 4))); return { haul: all.reduce((sum, r) => sum + (r.lost ? 0 : r.cargo.length), 0) / all.length, back: 1 - lost(all) / all.length }; }; const spread = [across(burst), across(long)];
assert.ok(spread[1].haul > spread[0].haul * 2 && spread[1].back > 0.9 && spread[0].back < 0.6, `over all bodies the calm heart is the one for the deep (${spread.map((x) => `${x.haul.toFixed(1)} home ${Math.round(x.back * 100)}%`).join(' / ')})`);
assert.ok(deep[1] >= deep[0] * 1.2, `even at its best the calm heart brings more home (${deep[0].toFixed(1)} / ${deep[1].toFixed(1)})`);
const far = [run(burst, 'wood', 'regen', 3, 55), run(long, 'wood', 'regen', 3, 55)]; assert.ok(lost(far[0]) >= lost(far[1]) + 6, `and the one that returns (lost ${lost(far[0])} / ${lost(far[1])} of 12)`);
assert.ok(far[0].some((r) => (r.toll.heat ?? 0) > 3), 'overheating is named in the report');
for (const trait of ['surge', 'steady', 'mender', 'light'] as Trait[]) for (const flaw of ['overheat', 'dull', 'drag', 'brittle'] as Flaw[]) assert.equal(lost(run(heart(50, 50, trait, flaw), 'wood', 'speed', 1, 40, 6)), 0, `every heart has work it can do (${trait}, ${flaw})`);
assert.notDeepEqual(madeOf('stone', 'attack', burst), madeOf('stone', 'attack', long));

// --- A safe place to go: nothing in the first layer can take a golem, whatever it is made of and however careless its orders.
const sample = batch.filter((_, i) => i % 50 === 0).flatMap((h, i) => [h, { ...h, element: ELEMENTS[i % 4] }]); const returned = (layer: 1 | 2 | 3, keep: number) => { let back = 0; let n = 0; for (const h of sample) for (const body of BODIES) for (const rune of layer === 1 ? RUNES : (['attack', 'regen'] as RuneType[])) { const [r] = run({ ...h, id: 'h1' }, body, rune, layer, keep, 1); n += 1; if (!r.lost) back += 1; if (layer === 1) assert.ok(!r.lost && r.cargo.length > 0 && !r.foes!.length && !r.toll.rockHits && !r.toll.kneel, `layer 1 is safe (${body}, ${rune}, ${h.trait}, ${h.flaw})`); } return back / n; };
const odds = [returned(1, 10), returned(2, 40), returned(3, 40)]; assert.ok(odds[0] === 1 && odds[1] > 0.8 && odds[1] < 1 && odds[2] > 0.3 && odds[2] < odds[1] - 0.15, `each layer is riskier than the one before (${odds.map((x) => Math.round(x * 100)).join(' / ')}%)`);
// Weight slows a golem and wears it down, but it never drops to its knees.
{ const seen: string[] = []; let s: Shop = { ...createShop(), orders: { layer: 2, keep: 40 }, hearts: [long], golems: [{ id: 'g1', body: 'iron', rune: 'regen', heart: 'h1', awake: true }] }; s = send(s, 5); const modes = new Set<string>(); while (s.away) { modes.add(s.away.world.golems[0].trip!.mode); s = progress(s, 0.1, 0, (event) => seen.push(event.kind)); } assert.ok(!modes.has('kneel') && !seen.includes('kneel') && s.report!.toll.kneel > 1, 'it walks through the anomaly on its feet'); }

// --- Keepers: fought without the player, by the canonical rule of strength, armour and quickness.
const steady = heart(55, 60, 'light', 'drag'); const met = (list: TripReport[], kind: FoeKind) => list.map((r) => r.foes!.find((foe) => foe.kind === kind));
for (const [layer, kinds] of [[2, ['beast']], [3, ['beast', 'troll', 'statue']]] as Array<[2 | 3, FoeKind[]]>) assert.ok(run(steady, 'wood', 'attack', layer, 20).every((r) => r.foes!.every((foe) => kinds.includes(foe.kind)) && r.foes!.some((foe) => foe.kind === kinds[0])), `layer ${layer} is kept by ${kinds.join(', ')}`);
const total2 = (list: TripReport[], pick: (foe: { blows: number; hits: number }) => number) => list.flatMap((r) => r.foes!).reduce((sum, foe) => sum + pick(foe), 0) / list.length;
assert.ok(total2(run(steady, 'iron', 'attack', 2, 20), (f) => f.blows) < total2(run(steady, 'wood', 'speed', 2, 20), (f) => f.blows), 'strength ends a fight sooner');
const base = statsFor('wood', 'speed', steady); assert.ok(blowOf({ ...base, power: 12 }) > blowOf({ ...base, power: 4 }) && guardOf({ ...base, armor: 12 }) < guardOf({ ...base, armor: 2 }) && dodgeOf({ ...base, mobility: 10 }) > dodgeOf({ ...base, mobility: 2 }));
assert.ok(total2(run(burst, 'wood', 'attack', 2, 20), (f) => f.blows) * 2 < total2(run(long, 'wood', 'attack', 2, 20), (f) => f.blows), 'a fierce heart wins short fights');
const shy = run(steady, 'clay', 'speed', 3, 80); assert.ok(met(shy, 'troll').some((foe) => foe && foe.hp > 0) && shy.every((r) => !r.lost), 'a golem ordered to be careful leaves a fight alive');
assert.ok(run(steady, 'stone', 'attack', 3, 20).every((r) => r.foes!.every((foe) => foe.hp >= 0 && foe.hp <= FOES[foe.kind].hp))); assert.deepEqual(run(long, 'stone', 'defense', 2, 30), run(long, 'stone', 'defense', 2, 30), 'the same departure always ends the same way');
const seen: SimEvent[] = []; let quiet = dispatch(createWorld(5), 'g1'); quiet = advance(quiet, 60 * 200, (event) => seen.push(event)); assert.ok(!quiet.foes && !seen.some((event) => event.kind === 'blow') && !('foes' in quiet.report!), 'LIVE_EXPEDITION_V0 has no keepers'); assert.equal(wakeFoes().length, 3);

// --- Setting out and coming back.
let trip = createShop(); assert.equal(send(trip, 1), trip, 'a sleeping golem stays'); trip = forge(trip, 'fire', 7); const first = trip.hearts[0]; trip = awaken(setBody(mount(trip, first.id), 'wood')); trip = send({ ...trip, orders: { layer: 1, keep: 40 } }, 5); assert.ok(trip.away && trip.bench !== trip.away.id, 'the bench is free for the next one');
assert.equal(holderOf(mount(trip, first.id), first.id)?.id, trip.away!.id, 'a heart cannot be taken from a golem that is out'); assert.equal(breakUp(trip, first.id), trip); assert.equal(takeApart(trip, trip.away!.id), trip);
const cargo0 = { ...trip.stock }; while (trip.away) trip = progress(trip, 5, 0); assert.ok(!trip.report!.lost); assert.equal(trip.hearts[0].runs, 1, 'the heart remembers the trip'); assert.ok(BODIES.some((body) => body !== 'clay' && trip.stock[body] > cargo0[body]), 'material came home');
let doomed: Shop = { ...createShop(), orders: { layer: 3, keep: 10 }, hearts: [heart(80, 30, 'surge', 'overheat')], golems: [{ id: 'g1', body: 'iron', rune: 'attack', heart: 'h1', awake: true }] }; doomed = send(doomed, 9); while (doomed.away) doomed = progress(doomed, 5, 0);
assert.ok(doomed.report!.lost && !doomed.hearts.length && doomed.stock.iron === createShop().stock.iron - BODY_COST && doomed.report!.heart.id === 'h1', 'what is lost is gone, but the report still knows it');

// --- Saving stays in its own drawer.
const drawer = new Map<string, string>(); const store = { getItem: (k: string) => drawer.get(k) ?? null, setItem: (k: string, v: string) => void drawer.set(k, v), removeItem: (k: string) => void drawer.delete(k) };
saveShop(trip, store); assert.deepEqual([...drawer.keys()], [SHOP_KEY]); assert.deepEqual(loadShop(store), JSON.parse(JSON.stringify(trip)));
for (const bad of ['{', 'null', '{"v":1,"made":[]}', '{"v":2,"golems":[],"bench":"x"}']) { drawer.set(SHOP_KEY, bad); assert.deepEqual(loadShop(store), createShop(), `starts over from ${bad}`); }
assert.deepEqual(loadShop({ getItem() { throw new Error('denied'); }, setItem() {}, removeItem() {} }), createShop());

console.log(`WORKSHOP_V0 verification: PASS (output/stability ${slope.toFixed(2)}, near ${(rate(near[0]) * 60).toFixed(1)} vs ${(rate(near[1]) * 60).toFixed(1)} per min, returned ${odds.map((x) => Math.round(x * 100)).join('/')}%, deep ${spread.map((x) => `${x.haul.toFixed(1)} home ${Math.round(x.back * 100)}%`).join(' vs ')}, best ${deep[0].toFixed(1)} vs ${deep[1].toFixed(1)}, lost ${lost(far[0])} vs ${lost(far[1])} of 12)`);
