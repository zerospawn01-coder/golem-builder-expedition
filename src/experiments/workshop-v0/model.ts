/**
 * WORKSHOP_V0 — what a hand-made golem is, and what follows from how it was made.
 *
 * Nothing here is picked from a list of finished parts. Shape, material, carving and
 * reactor are all continuous results of the player's hands; abilities are only ever
 * derived from them. Pure functions: no DOM, no clock, no randomness.
 */
import type { SigilKind } from './sigil';

export type Mat = 'clay' | 'wood' | 'stone' | 'iron';
export type Part = 'head' | 'torso' | 'arms' | 'legs';
export type Essence = 'fire' | 'water' | 'wind' | 'earth' | 'warp';

export const MATS: Mat[] = ['clay', 'wood', 'stone', 'iron'];
export const PARTS: Part[] = ['head', 'torso', 'arms', 'legs'];
export const ESSENCES: Essence[] = ['fire', 'water', 'wind', 'earth', 'warp'];

export const MAT_NAME: Record<Mat, string> = { clay: '粘土', wood: '霊木', stone: '石', iron: '鉄' };
/** weight per volume, hardness of the edge, how much a column of it can bear. */
export const MATTER: Record<Mat, { density: number; hard: number; bear: number }> = {
  clay: { density: 0.85, hard: 0.55, bear: 0.68 },
  wood: { density: 0.5, hard: 0.7, bear: 0.72 },
  stone: { density: 1.2, hard: 1.15, bear: 1.08 },
  iron: { density: 1.85, hard: 1.6, bear: 1.6 },
};

export interface Carving {
  kind: SigilKind;
  /** 0–1: how true the hand was. Shows as brightness. */
  score: number;
  /** Which block of the part carries it, and the player's own lines in that block's surface coordinates. */
  mesh: string;
  strokes: number[][];
}
export interface PartSpec { mat: Mat; girth: number; length: number; carving?: Carving }
export type Mix = Record<Essence, number>;
export interface Build { parts: Record<Part, PartSpec>; core?: Mix }

export const LIMITS: Record<Part, { girth: [number, number]; length: [number, number] }> = {
  head: { girth: [0.6, 1.5], length: [0.65, 1.6] },
  torso: { girth: [0.62, 1.5], length: [0.7, 1.4] },
  arms: { girth: [0.55, 1.75], length: [0.72, 1.4] },
  legs: { girth: [0.55, 1.75], length: [0.6, 1.5] },
};
const VOLUME: Record<Part, number> = { head: 0.7, torso: 3.4, arms: 2.4, legs: 2.2 };

export const emptyMix = (): Mix => ({ fire: 0, water: 0, wind: 0, earth: 0, warp: 0 });
export function newBuild(mat: Mat = 'stone'): Build {
  const part = (): PartSpec => ({ mat, girth: 1, length: 1 });
  return { parts: { head: part(), torso: part(), arms: part(), legs: part() } };
}

export const volumeOf = (part: Part, spec: PartSpec) => VOLUME[part] * spec.girth ** 1.8 * spec.length;
/** Whole pieces of material a part takes. */
export const costOf = (part: Part, spec: PartSpec) => Math.max(1, Math.round(volumeOf(part, spec) * 0.9));
export function costs(build: Build): Record<Mat, number> {
  const total: Record<Mat, number> = { clay: 0, wood: 0, stone: 0, iron: 0 };
  for (const part of PARTS) total[build.parts[part].mat] += costOf(part, build.parts[part]);
  return total;
}

// ---------------------------------------------------------------- reactor

export interface CoreNature { id: string; name: string; purity: number; color: string }
const PURE: Record<Essence, { name: string; color: string }> = {
  fire: { name: '焔', color: '#ff7a33' }, water: { name: '潮', color: '#3f9dff' }, wind: { name: '嵐', color: '#5ff0c8' },
  earth: { name: '岩', color: '#e8b04a' }, warp: { name: '歪', color: '#b06cff' },
};
const BLEND: Record<string, { name: string; color: string }> = {
  'fire+water': { name: '蒸気', color: '#ffd9d0' }, 'fire+wind': { name: '雷', color: '#fff06a' }, 'earth+fire': { name: '熔岩', color: '#ff4a1c' },
  'water+wind': { name: '氷', color: '#a8ecff' }, 'earth+water': { name: '苔', color: '#8fdc5a' }, 'earth+wind': { name: '砂', color: '#e9cf96' },
  'fire+warp': { name: '紫焔', color: '#ff5ab0' }, 'warp+water': { name: '深淵', color: '#5a6cff' }, 'warp+wind': { name: '浮', color: '#c6a2ff' }, 'earth+warp': { name: '磁', color: '#d678a8' },
};
export const CORE_IDS = [...ESSENCES, ...Object.keys(BLEND)];
export const mixTotal = (mix: Mix) => ESSENCES.reduce((sum, id) => sum + mix[id], 0);

/** One strong essence makes a pure reactor, two in balance make something new, three or more turn muddy. */
export function natureOf(mix: Mix): CoreNature {
  const total = mixTotal(mix) || 1;
  const ranked = ESSENCES.map((id) => ({ id, share: mix[id] / total })).sort((a, b) => b.share - a.share);
  const [first, second, third] = ranked;
  if (third.share > 0.2) return { id: 'mud', name: '濁り', purity: 0.3, color: '#8a7a62' };
  if (second.share < 0.25) return { id: first.id, ...PURE[first.id], purity: Math.min(1, 0.35 + 0.65 * ((first.share - 0.5) / 0.5)) };
  const id = [first.id, second.id].sort().join('+');
  return { id, ...BLEND[id], purity: Math.max(0.35, 1 - (first.share - second.share) * 1.1 - third.share * 1.6) };
}

interface Gift { power?: number; armor?: number; speed?: number; carry?: number; mend?: number; lift?: number; weight?: number }
const GIFTS: Record<string, Gift> = {
  fire: { power: 5 }, water: { armor: 5 }, wind: { speed: 4.5 }, earth: { carry: 5 }, warp: { lift: 0.4 },
  'fire+water': { power: 3, speed: 3.5 }, 'fire+wind': { speed: 7, mend: -0.12 }, 'earth+fire': { power: 5, armor: 3.5, weight: 1.6 },
  'water+wind': { armor: 4, speed: 2.5 }, 'earth+water': { carry: 2, mend: 0.42 }, 'earth+wind': { carry: 3.5, speed: 3 },
  'fire+warp': { power: 8, mend: -0.2 }, 'warp+water': { armor: 6, lift: 0.2 }, 'warp+wind': { lift: 0.75, speed: 1 }, 'earth+warp': { carry: 7, lift: 0.15 },
  mud: {},
};
export const giftOf = (id: string) => GIFTS[id] ?? {};

// ---------------------------------------------------------------- what the making amounts to

export interface Nature {
  power: number; armor: number; speed: number; carry: number;
  mass: number;
  /** Weight against what the legs can bear. Under 1 it stands; well over 1 it cannot. */
  strain: number;
  /** How much the legs can bear, plain stone legs being 1. */
  legs: number;
  /** Working ability mended per second. */
  mend: number;
  /** 0–0.9: how much of the anomaly's pull it shrugs off. */
  lift: number;
}
export const SAGS = 0.95;
export const FALLS = 1.3;
const HOME: Record<SigilKind, Part[]> = { break: ['arms'], guard: ['torso', 'head'], haste: ['legs'], bear: ['torso', 'arms'], float: ['legs', 'torso'], mend: ['torso', 'head'] };
/** A sigil works anywhere, but only fully where it belongs. */
export const fitOf = (part: Part, carving: Carving) => carving.score * (HOME[carving.kind].includes(part) ? 1 : 0.35);
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

export function natureOfBuild(build: Build): Nature {
  const { head, torso, arms, legs } = build.parts;
  const sigil = { break: 0, guard: 0, haste: 0, bear: 0, float: 0, mend: 0 };
  for (const part of PARTS) { const carving = build.parts[part].carving; if (carving) sigil[carving.kind] += fitOf(part, carving); }
  const core = build.core ? natureOf(build.core) : undefined;
  const gift = core ? giftOf(core.id) : {};
  const purity = core?.purity ?? 0;

  const lift = clamp(0.55 * sigil.float + (gift.lift ?? 0) * purity, 0, 0.9);
  const mass = PARTS.reduce((sum, part) => sum + volumeOf(part, build.parts[part]) * MATTER[build.parts[part].mat].density, 0) + (gift.weight ?? 0) * purity;
  const standing = mass - volumeOf('legs', legs) * MATTER[legs.mat].density * 0.5;
  const bears = (legs.girth ** 1.8 * MATTER[legs.mat].bear * (1.25 - 0.25 * legs.length)) / MATTER.stone.bear;
  const strain = (standing * (1 - 0.3 * lift)) / (12.3 * bears);

  const reach = 0.7 + 0.3 * arms.length;
  return {
    power: clamp(4.2 * arms.girth ** 1.7 * MATTER[arms.mat].hard * reach + 4.5 * sigil.break + (gift.power ?? 0) * purity, 1, 16),
    armor: clamp(4.4 * torso.girth ** 1.4 * MATTER[torso.mat].hard + 0.9 * head.girth * MATTER[head.mat].hard + 4.5 * sigil.guard + (gift.armor ?? 0) * purity, 1, 16),
    speed: clamp(8 * legs.length ** 0.9 * clamp(1.28 - strain * 0.8, 0.18, 1.1) + 4.5 * sigil.haste + (gift.speed ?? 0) * purity, 1, 16),
    carry: clamp(3.6 * torso.girth ** 1.2 * torso.length + 1.6 * arms.length * arms.girth ** 0.6 + 4.5 * sigil.bear + (gift.carry ?? 0) * purity, 2, 16),
    mass, strain, lift, legs: bears,
    mend: 0.42 * sigil.mend + (gift.mend ?? 0) * purity,
  };
}

/** Named after what stands out in it, so two builds rarely share a name. */
export function nameOf(build: Build): string {
  const nature = natureOfBuild(build);
  const core = build.core ? natureOf(build.core).name : '';
  const heart = MAT_NAME[build.parts.torso.mat];
  const { arms, legs, torso } = build.parts;
  const trait = nature.speed >= 12 ? '疾き' : nature.power >= 12 ? '砕く' : nature.armor >= 12 ? '堅き' : nature.carry >= 12 ? '担う'
    : arms.girth > 1.35 ? '剛腕の' : legs.length > 1.25 ? '長脚の' : torso.girth > 1.25 ? '巨躯の' : nature.mass < 5 ? '軽き' : '';
  return `${trait}${core ? `${core}の` : ''}${heart}人形`;
}
