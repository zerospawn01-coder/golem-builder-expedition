/**
 * WORKSHOP_V0 — hearts that never come out the same, and the golems built around them.
 *
 * The heart is who a golem is: its number, name, nature, aptitude and past. The body is a vessel that
 * can be exchanged: its material, rune, shape, wear, and whatever has been worked into it.
 * A heart is not better or worse, it suits different work: what it gains in output it
 * tends to lose in stability. Body and rune are the canonical ones; the heart shifts them.
 * The shape is a result of the making, never drawn by the player.
 * Pure functions: no DOM, no clock, and every bit of chance comes in as a seed.
 */
import { TRAITS as GIFTS, calculateGolemStats, getGolemTraits } from '../../data/gameData';
import type { BodyType, CoreType, GolemStats, RuneType, TraitType } from '../../types';
import { formOf, shaped, type Form } from './form';
import type { Made } from '../live-expedition-v0/sim';
import { FIGURE } from './sigil';

export type Mat = BodyType;
export type Element = CoreType;
export type Part = 'head' | 'torso' | 'arms' | 'legs';
export const BODIES: Mat[] = ['clay', 'wood', 'stone', 'iron'];
export const ELEMENTS: Element[] = ['fire', 'water', 'wind', 'earth'];
export const RUNES: RuneType[] = ['attack', 'defense', 'speed', 'regen'];
export const BODY_NAME: Record<Mat, string> = { clay: '粘土', wood: '霊木', stone: '石', iron: '鉄' };
export const ELEMENT_NAME: Record<Element, string> = { fire: '火', water: '水', wind: '風', earth: '地' };
export const ELEMENT_COLOR: Record<Element, string> = { fire: '#ff6a26', water: '#3f9dff', wind: '#46e8ba', earth: '#e8b04a' };
export const RUNE_NAME: Record<RuneType, string> = { attack: '攻撃', defense: '防御', speed: '速度', regen: '再生' };

// ---------------------------------------------------------------- hearts

export type Trait = 'surge' | 'steady' | 'mender' | 'light';
export type Flaw = 'overheat' | 'dull' | 'drag' | 'brittle';
export const TRAITS: Record<Trait, { name: string; note: string }> = {
  surge: { name: '瞬間的な出力増加', note: '動き出してしばらく、掘る・砕く・戦うが強い' },
  steady: { name: '長時間の稼働', note: '働いても擦り減りにくい' },
  mender: { name: '自己修復', note: '動きながら少しずつ直る' },
  light: { name: '難所への耐性', note: '魔力嵐、木の根、突風、水圧、毒霧の中でも傷みにくい' },
};
export const FLAWS: Record<Flaw, { name: string; note: string }> = {
  overheat: { name: '過熱しやすい', note: '長く動くと、熱で自分が傷む' },
  dull: { name: '瞬間出力が低い', note: '敵や瓦礫を砕くのが遅い' },
  drag: { name: '荷に弱い', note: '荷が増えるほど足が鈍る' },
  brittle: { name: '衝撃に弱い', note: '落石や敵の一撃で大きく傷む' },
};

/** What goes into the crucible, as shares. One element for now; mixing them is the planned next step. */
export type Recipe = Partial<Record<Element, number>>;
export interface Heart {
  id: string; serial: number; element: Element; recipe: Recipe; seed: number;
  /** 0–100 */ output: number; /** 0–100 */ stability: number;
  trait: Trait; /** Every heart made in the workshop has one. */ flaw?: Flaw;
  /** The body it grows, wherever it wakes. Hearts from before this was so have none, and keep to the old frame. */ form?: Form; /** Its body has been seen: before that nobody knows. */ shown?: true;
  /** The heart of the first golem that ever walked. */ first?: true;
  /** Expeditions it has come back from. */ runs: number;
  /** Given by the player. Without one it goes by its make and number. */ name?: string; tale?: Tale;
  /** The body it was lost with, while it lies out there. */ fell?: { body: Mat; rune: RuneType; gains?: Gain[]; place: string; layer: 1 | 2 | 3 };
}

/** Small deterministic generator (mulberry32). */
export function dice(seed: number) {
  let state = seed | 0;
  return () => { state = (state + 0x6d2b79f5) | 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function draw<T extends string>(odds: Partial<Record<T, number>>, roll: number): T {
  const list = Object.entries(odds) as Array<[T, number]>; let left = roll * list.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [id, weight] of list) { left -= weight; if (left <= 0) return id; } return list[list.length - 1][0];
}
/**
 * How likely each trait and flaw is. `temper` runs from calm (0) to fierce (1).
 * This is where a mixed recipe will lean the odds; a single element leaves them alone.
 */
export function oddsOf(temper: number, _recipe: Recipe) {
  const calm = 1 - temper;
  return {
    traits: { surge: 0.1 + 1.6 * temper ** 2, steady: 0.1 + 1.6 * calm ** 2, mender: 0.25 + 0.4 * calm, light: 0.45 } as Record<Trait, number>,
    flaws: { overheat: 0.1 + 1.6 * temper ** 2, dull: 0.1 + 1.6 * calm ** 2, drag: 0.45, brittle: 0.25 + 0.4 * temper } as Record<Flaw, number>,
  };
}
/** Pairs that would cancel each other out never appear together. */
const CLASH: Partial<Record<Trait, Flaw>> = { surge: 'dull', steady: 'overheat' };
export const mainOf = (recipe: Recipe) => (Object.entries(recipe) as Array<[Element, number]>).sort((a, b) => b[1] - a[1])[0][0];

/** A heart that has never woken learns what body it will grow. */
export const quicken = (heart: Heart, before: readonly Form[] = []): Heart => ({ ...heart, form: formOf(heart, before) });
export function forgeHeart(recipe: Recipe, seed: number, id: string, serial: number): Heart {
  const roll = dice(seed); roll(); const temper = roll(); const swing = () => (roll() + roll() - 1) * 13; const level = (value: number) => Math.round(Math.max(8, Math.min(98, value)));
  const { traits, flaws } = oddsOf(temper, recipe); const trait = draw(traits, roll()); const clash = CLASH[trait]; if (clash) delete (flaws as Partial<Record<Flaw, number>>)[clash];
  return { id, serial, element: mainOf(recipe), recipe, seed, output: level(26 + 56 * temper + swing()), stability: level(26 + 56 * (1 - temper) + swing()), trait, flaw: draw(flaws, roll()), runs: 0 };
}

/**
 * The one heart that was not made here: that of the first golem that ever walked. All four elements burn in it, so a
 * body takes on everything it is able to with it. It has no flaw, but it is long since finished: strengthening gives little.
 * It cannot be made again, so it is never broken up, and no design can promise it.
 */
export const FIRST_ID = 'first'; export const FIRST_NAME = '最初に歩いた者';
export const firstHeart = (): Heart => ({ id: FIRST_ID, serial: 0, element: 'water', recipe: { fire: 1, water: 1, wind: 1, earth: 1 }, seed: 412, output: 72, stability: 72, trait: 'mender', runs: 0, first: true });
export const FIRST_COLOR = '#fff0cc';
export const hueOf = (heart: Pick<Heart, 'element' | 'first'>) => (heart.first ? FIRST_COLOR : ELEMENT_COLOR[heart.element]);
/** What makes a heart its own: what helps, and what holds it back. */
export const marksOf = (heart: Heart): Array<{ name: string; note: string; bad?: true }> => [...(heart.first ? [{ name: '四つの灯', note: 'その体で宿せる特性を、全て宿す' }] : []), TRAITS[heart.trait], ...(heart.flaw ? [{ ...FLAWS[heart.flaw], bad: true as const }] : [])];
/** What it is called, in a body or on the shelf. */
export const callName = (heart: Heart) => heart.name ?? heartName(heart);
export const heartName = (heart: Heart) => heart.first ? `${FIRST_NAME}の心臓` : `${ELEMENT_NAME[heart.element]}の心臓 ${String(heart.serial).padStart(3, '0')}`;
export const levelName = (value: number) => (value >= 72 ? '高い' : value >= 58 ? 'やや高い' : value >= 42 ? '普通' : value >= 28 ? 'やや低い' : '低い');

// ---------------------------------------------------------------- strengthening

/** What can still be worked into a body, three times in all. How much each gives is up to the heart inside at that moment; it stays with the body. */
export type Boost = 'load' | 'full' | 'pace' | 'adapt';
export const BOOSTS: Boost[] = ['load', 'full', 'pace', 'adapt'];
export const BOOST_NAME: Record<Boost, string> = { load: '積載', full: '耐久', pace: '機動', adapt: '耐性' };
export const MAX_GAINS = 3;
/** One strengthening, with what it gave. `place` is where a golem has grown used to the ground. */
export interface Gain { kind: Boost; by: number; place?: string }
/** Weak, ordinary, strong. */
export type Bent = 1 | 2 | 3;
export const BENT_NAME: Record<Bent, string> = { 1: '苦手', 2: '普通', 3: '得意' };
/** Every trait raises one of them and every flaw lowers one; a very high or very low output or stability does too. */
const LEANS: Record<Boost, ['output' | 'stability', Trait, Flaw]> = { load: ['output', 'steady', 'drag'], full: ['stability', 'mender', 'brittle'], pace: ['output', 'surge', 'dull'], adapt: ['stability', 'light', 'overheat'] };
export function bentOf(heart: Heart, kind: Boost): Bent {
  if (heart.first) return 1; const [side, good, bad] = LEANS[kind]; return Math.max(1, Math.min(3, Math.round(2 + (heart[side] - 50) / 60 + (heart.trait === good ? 1 : 0) - (heart.flaw === bad ? 1 : 0)))) as Bent;
}
const YIELD: Record<Boost, Record<Bent, number>> = { load: { 1: 1, 2: 2, 3: 3 }, full: { 1: 10, 2: 15, 3: 20 }, pace: { 1: 1, 2: 2, 3: 3 }, adapt: { 1: 25, 2: 35, 3: 50 } };
export const gainOf = (heart: Heart, kind: Boost) => YIELD[kind][bentOf(heart, kind)];
const sumOf = (gains: Gain[] | undefined, kind: Boost) => (gains ?? []).reduce((sum, gain) => sum + (gain.kind === kind ? gain.by : 0), 0);
/** Where the collection function of this golem tops out. */
export const fullOf = (golem: { gains?: Gain[] }) => 100 + sumOf(golem.gains, 'full');

// ---------------------------------------------------------------- golems

/** What a heart has been through, in whatever bodies. */
export interface Tale {
  trips: number; /** Pieces brought home. */ haul: number; /** Keepers beaten. */ foes: number; /** The worst condition it came home in. */ low?: number;
  /** The latest expeditions, newest first. */ log: Array<{ place: string; layer: 1 | 2 | 3; fn: number; haul: number }>;
}

/** What a golem is made of. A plan on the bench has nothing more; a finished golem also has its condition. */
export interface Plan { body: Mat; rune: RuneType; heart?: string }
/** A finished body. With a heart inside it is a golem; without one it stands empty. */
export interface Golem extends Plan {
  id: string;
  /** 回収機能, from 1 up to `fullOf`. Wear stays until it is mended. */ fn: number;
  /** What it has been strengthened with, in order. */ gains?: Gain[];
  /** The heart it was made for gave it its shape, and it keeps that shape. */ cast?: Cast;
  /** Being mended: from one condition to another, between two moments. */ mend?: { from: number; to: number; start: number; end: number };
}
/** The canonical abilities that appear when body, heart and rune come together. They decide where it can go. */
export const giftsOf = (plan: Plan, heart?: Heart): TraitType[] => (!heart ? [] : heart.first ? [...new Set(ELEMENTS.flatMap((element) => getGolemTraits(plan.body, element, plan.rune)))] : getGolemTraits(plan.body, heart.element, plan.rune));
export const giftName = (gift: TraitType) => GIFTS[gift].name;
/** The shape a plan would stand in, as far as anyone knows: that of the finished body, or the one its heart has already shown. */
export const shapeOf = (heart: Heart | undefined, cast?: Cast): Form | undefined => (cast ? cast.form : heart?.shown ? heart.form : undefined);
export function statsFor(body: Mat, rune: RuneType, heart?: Heart): GolemStats {
  if (!heart) { const { power, armor, mobility, work } = calculateGolemStats(body, 'fire', rune); return { power: power - 4, armor, mobility, work }; }
  const base = calculateGolemStats(body, heart.element, rune); return { ...base, power: Math.max(1, base.power + Math.round((heart.output - 50) / 9)) };
}
/** The same in the shape it has, and with what the golem has been strengthened by. */
export function abilityOf(body: Mat, rune: RuneType, heart: Heart | undefined, gains?: Gain[], form?: Form): GolemStats { const base = shaped(statsFor(body, rune, heart), form); return { ...base, work: base.work + sumOf(gains, 'load'), mobility: base.mobility + sumOf(gains, 'pace') }; }
/** Everything the expedition needs to know about how this heart behaves at work. */
export function madeOf(body: Mat, rune: RuneType, heart: Heart, gains?: Gain[], place?: string, form?: Form): Made {
  const used = gains?.find((gain) => gain.kind === 'adapt' && gain.place === place)?.by;
  return {
    stats: abilityOf(body, rune, heart, gains, form), ...(gains?.length ? { full: fullOf({ gains }) } : {}), ...(used ? { adapt: used / 100 } : {}),
    wear: (1.45 - 0.9 * (heart.stability / 100)) * (heart.trait === 'steady' ? 0.5 : 1),
    poise: 1.05 - 0.75 * (heart.stability / 100),
    shock: heart.flaw === 'brittle' ? 1.7 : 1, burst: heart.flaw === 'dull' ? 0.65 : 1, drag: heart.flaw === 'drag' ? 0.4 : 0,
    lift: heart.trait === 'light' ? 0.45 : 0, mend: heart.trait === 'mender' ? 0.3 : 0,
    ...(heart.trait === 'surge' ? { surge: { seconds: 40, by: 1.8 } } : {}), ...(heart.flaw === 'overheat' ? { heat: { after: 55, rate: 1 } } : {}),
    ...(giftsOf({ body, rune }, heart).includes('heat_proof') ? { fireproof: true } : {}),
  };
}
export const kindName = (golem: Plan, heart?: Heart) => (heart?.first ? FIRST_NAME : heart ? `${ELEMENT_NAME[heart.element]}の${BODY_NAME[golem.body]}人形 ${String(heart.serial).padStart(3, '0')}` : `${BODY_NAME[golem.body]}の体`);
export const golemName = (golem: Plan, heart?: Heart) => heart?.name ?? kindName(golem, heart);
export type Cast = Pick<Heart, 'element' | 'output' | 'stability' | 'seed' | 'form'>;
export const castOf = ({ element, output, stability, seed, form }: Heart): Cast => ({ element, output, stability, seed, ...(form ? { form } : {}) });

// ---------------------------------------------------------------- what it ends up looking like

/** Lines cut into one block: [face, x, y, x, y, …] in that face's 0–1 coordinates. */
export interface Carving { mesh: string; score: number; strokes: number[][] }
export interface PartSpec { mat: Mat; girth: number; length: number; carving?: Carving }
export interface Build { parts: Record<Part, PartSpec>; glow?: { element: Element; color: string; /** 0–1 */ flicker: number; embers: boolean }; /** Brass and light added by strengthening. */ marks?: Boost[]; /** A body grown from its heart, in place of the old frame. */ form?: Form; /** What the heart inside adds to such a body, and what it does to it. */ sign?: { gift: Trait; flaw?: Flaw } }

const FRAME: Record<Mat, Record<Part, [number, number]>> = {
  stone: { head: [1, 1], torso: [1.04, 1], arms: [1, 1], legs: [1.02, 0.96] },
  wood: { head: [0.92, 1.12], torso: [0.84, 1.04], arms: [0.78, 1.14], legs: [0.8, 1.24] },
  iron: { head: [0.86, 0.9], torso: [1.12, 0.96], arms: [1.14, 0.98], legs: [1.08, 0.94] },
  clay: { head: [1.14, 0.84], torso: [1.12, 0.92], arms: [0.96, 0.92], legs: [1.12, 0.8] },
};
const LEAN: Record<Element, Partial<Record<Part, [number, number]>>> = {
  fire: { arms: [0.12, 0], head: [-0.06, 0.06] }, water: { torso: [0.1, 0.02], head: [0.08, 0] }, wind: { legs: [-0.08, 0.16], arms: [-0.06, 0.1] }, earth: { legs: [0.14, -0.05], torso: [0.05, 0.06] },
};
const RUNE_SPOT: Record<RuneType, { part: Part; mesh: string }> = { attack: { part: 'arms', mesh: 'fore' }, defense: { part: 'arms', mesh: 'upper' }, speed: { part: 'legs', mesh: 'shin' }, regen: { part: 'legs', mesh: 'thigh' } };

/** The build comes from the body, the light in it from the heart. */
export function looksOf(body: Mat, rune: RuneType, heart?: Heart, gains?: Gain[], cast: Cast | undefined = heart): Build {
  const form = shapeOf(heart, cast === heart ? undefined : cast); const marks = { ...(gains?.length ? { marks: gains.map((gain) => gain.kind) } : {}), ...(form ? { form, ...(heart ? { sign: { gift: heart.trait, ...(heart.flaw ? { flaw: heart.flaw } : {}) } } : {}) } : {}) };
  const fierce = cast ? (cast.output - 50) / 50 : -0.1; const calm = cast ? (cast.stability - 50) / 50 : 0; const chance = dice((cast?.seed ?? 1) + 99); const odd = () => (cast ? (chance() - 0.5) * 0.12 : 0);
  const heartShape: Record<Part, [number, number]> = { head: [-0.1 * fierce, 0.08 * fierce], torso: [0.16 * fierce, 0.08 * calm], arms: [0.42 * fierce, 0.08 * fierce], legs: [0.3 * calm, -0.1 * calm] };
  const part = (id: Part): PartSpec => { const lean = (cast && LEAN[cast.element][id]) ?? [0, 0]; const size = (i: 0 | 1) => Math.max(0.6, Math.min(1.55, FRAME[body][id][i] + heartShape[id][i] + lean[i] + odd())); return { mat: body, girth: size(0), length: size(1) }; };
  const parts = { head: part('head'), torso: part('torso'), arms: part('arms'), legs: part('legs') };
  const spot = RUNE_SPOT[rune]; parts[spot.part].carving = { mesh: spot.mesh, score: 0.75, strokes: [[4, ...FIGURE[rune].flatMap(([x, y]) => [+(0.5 + x * 0.32).toFixed(3), +(0.5 - y * 0.32).toFixed(3)])]] };
  if (!heart) return { parts, ...marks };
  // Its power runs out from the socket through the chest: many veins when fierce, jagged ones when unstable.
  const roll = dice(heart.seed + 99); for (let i = 0; i < 8; i += 1) roll();
  const count = 4 + Math.round(heart.output / 14); const jag = 0.012 + 0.09 * (1 - heart.stability / 100); const strokes: number[][] = [];
  for (let i = 0; i < count; i += 1) { let angle = Math.PI * (0.94 + (1.12 * (i + 0.5)) / count) + (roll() - 0.5) * 0.2; let x = 0.5 + Math.cos(angle) * 0.13; let y = 0.73 + Math.sin(angle) * 0.13; const line = [4, x, y]; const steps = 4 + Math.round(heart.output / 25); for (let k = 0; k < steps; k += 1) { angle += (roll() - 0.5) * 14 * jag; x += Math.cos(angle) * 0.085 + (roll() - 0.5) * jag; y += Math.sin(angle) * 0.085 + (roll() - 0.5) * jag; if (x < 0.06 || x > 0.94 || y < 0.05 || y > 0.95) break; line.push(+x.toFixed(3), +y.toFixed(3)); } if (line.length >= 7) strokes.push(line); }
  parts.torso.carving = { mesh: 'torso', score: 0.35 + 0.65 * (heart.output / 100), strokes };
  return { parts, ...marks, glow: { element: heart.element, color: hueOf(heart), flicker: 1 - heart.stability / 100, embers: heart.flaw === 'overheat' } };
}
