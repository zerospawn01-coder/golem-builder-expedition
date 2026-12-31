/**
 * What kind of body a heart grows. The player chooses material, rune and heart; the shape is the heart's own.
 * Output swells the arms, stability plants the legs, and head, horns and back are pure chance. Arms, legs and torso
 * change what the golem can do, each giving something and taking something. Pure: chance comes in as the heart's seed.
 */
import type { GolemStats } from '../../types';

export type TorsoKind = 'slab' | 'boulder' | 'wedge' | 'column' | 'barrel' | 'stack';
export type ArmKind = 'plain' | 'giant' | 'uneven' | 'four' | 'reed';
export type LegKind = 'plain' | 'pillar' | 'stilt' | 'beast' | 'four';
export type HeadKind = 'none' | 'cyclops' | 'twin' | 'monolith' | 'hammer' | 'jaw' | 'sunk';
export type HornKind = 'none' | 'bull' | 'spike' | 'crown';
export type BackKind = 'none' | 'spines' | 'arch' | 'cairn' | 'tablets';
export interface Form {
  torso: TorsoKind; arms: ArmKind; legs: LegKind; head: HeadKind; horns: HornKind; back: BackKind;
  scale: number; hunch: number; tilt: number; /** Which side is the bigger one. */ strong: 1 | -1;
  /** 0–1: how strong and how calm the heart was that grew it. */ flow: number; calm: number; seed: number;
}
type Part = 'torso' | 'arms' | 'legs' | 'head' | 'horns' | 'back';
type Shift = Partial<GolemStats>;

/** Names and what each shape gives and takes. Those without an entry are nothing out of the ordinary. */
export const ARMS: Record<ArmKind, { name?: string; shift: Shift }> = {
  plain: { shift: {} }, giant: { name: '巨腕', shift: { power: 4, armor: 2, mobility: -2 } }, uneven: { name: '片腕だけ巨大', shift: { power: 2, work: -1 } },
  four: { name: '四本腕', shift: { work: 3, armor: -2 } }, reed: { name: '細い腕', shift: { mobility: 2, power: -2, armor: -1 } },
};
export const LEGS: Record<LegKind, { name?: string; shift: Shift }> = {
  plain: { shift: {} }, pillar: { name: '短い太脚', shift: { armor: 3, mobility: -2 } }, four: { name: '四つ脚', shift: { work: 2, mobility: -1 } },
  stilt: { name: '長い脚', shift: { mobility: 3, armor: -3 } }, beast: { name: '獣の脚', shift: { mobility: 2, work: -2 } },
};
export const TORSOS: Record<TorsoKind, { name?: string; shift: Shift }> = {
  slab: { shift: {} }, boulder: { name: '丸岩の胴', shift: { armor: 2, mobility: -1 } }, barrel: { name: '樽の胴', shift: { work: 2, power: -1 } },
  wedge: { name: '逆三角の胴', shift: { power: 2, armor: -1 } }, column: { name: '石柱の胴', shift: { mobility: 1, work: -1 } }, stack: { name: '三段の胴', shift: { armor: 1, power: -1 } },
};
/** What stands out about this body, arms first. */
export const formNames = (form: Form) => [ARMS[form.arms].name, LEGS[form.legs].name, TORSOS[form.torso].name].filter((name): name is string => !!name);
export const shiftOf = (form: Form): GolemStats => [ARMS[form.arms], LEGS[form.legs], TORSOS[form.torso]].reduce((sum, { shift }) => ({ power: sum.power + (shift.power ?? 0), armor: sum.armor + (shift.armor ?? 0), mobility: sum.mobility + (shift.mobility ?? 0), work: sum.work + (shift.work ?? 0) }), { power: 0, armor: 0, mobility: 0, work: 0 });

/**
 * How low a shape may bring a golem. The load is the one that matters: with nothing it can carry there is no way home
 * worth the name, so no body carries less than the weakest one ever did. The rest only has to stay above nothing.
 */
export const LEAST: GolemStats = { power: 1, armor: 1, mobility: 1, work: 4 };
export function shaped(stats: GolemStats, form: Form | undefined): GolemStats {
  if (!form) return stats; const shift = shiftOf(form); const to = (key: keyof GolemStats) => Math.max(Math.min(stats[key], LEAST[key]), stats[key] + shift[key]);
  return { power: to('power'), armor: to('armor'), mobility: to('mobility'), work: to('work') };
}

function dice(seed: number) { let state = seed | 0; return () => { state = (state + 0x6d2b79f5) | 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pick = <T extends string>(odds: Array<[T, number]>, roll: number): T => { let left = roll * odds.reduce((sum, [, weight]) => sum + weight, 0); for (const [name, weight] of odds) { left -= weight; if (left < 0) return name; } return odds[0][0]; };

/** Features of the bodies grown just before are less likely to come again, so that a row of golems does not repeat itself. */
export function formOf(heart: { output: number; stability: number; seed: number }, before: readonly Form[] = []): Form {
  const fresh = <K extends Part>(part: K, odds: Array<[Form[K], number]>) => odds.map(([name, weight]): [Form[K], number] => { const times = before.filter((form) => form[part] === name).length; const keep = part === 'arms' || part === 'legs' ? 0.4 : name === 'none' && part !== 'head' ? 0.7 : 0.15; return [name, weight * keep ** times]; });
  const roll = dice(heart.seed + 4021); for (let i = 0; i < 4; i += 1) roll();
  const o = Math.max(0, Math.min(1, (heart.output - 20) / 65)); const s = Math.max(0, Math.min(1, (heart.stability - 20) / 65));
  const arms = pick(fresh('arms', [['giant', 2.6 * o * o], ['uneven', 0.35 + 0.5 * o], ['four', 0.15 + 0.7 * o], ['reed', 1.7 * (1 - o) ** 2], ['plain', 0.25]]), roll());
  const legs = pick(fresh('legs', [['pillar', 1.5 * s], ['four', 0.9 * s * s], ['stilt', 1.3 * (1 - s) ** 1.5], ['beast', 1.2 * (1 - s)], ['plain', 0.3]]), roll());
  const torso = pick(fresh('torso', [['boulder', 0.3 + 0.8 * s], ['barrel', 0.25 + 0.7 * s], ['wedge', 0.2 + 1.1 * o], ['column', 0.2 + 0.9 * (1 - o)], ['stack', 0.55], ['slab', 0.3]]), roll());
  const head = pick(fresh('head', [['none', 0.8], ['cyclops', 1], ['twin', 0.45], ['monolith', 0.9], ['hammer', 0.9], ['jaw', 1], ['sunk', 1]]), roll());
  const horns = head === 'none' ? 'none' : pick(fresh('horns', [['none', 1.1], ['bull', 0.9], ['spike', 0.6], ['crown', 0.6]]), roll());
  const back = pick(fresh('back', [['none', 1], ['spines', 0.9], ['arch', 0.5], ['cairn', 0.8], ['tablets', 0.6]]), roll());
  const round = (value: number) => Math.round(value * 1000) / 1000;
  const hunch = round((arms === 'giant' ? 0.3 : 0.06) + (legs === 'beast' ? 0.16 : 0) + roll() * 0.14); const tilt = round((roll() - 0.5) * 0.34 * (1 - s) + (arms === 'uneven' ? 0.07 : 0));
  return { torso, arms, legs, head, horns, back, scale: round(0.84 + 0.2 * roll() + 0.1 * (o + s)), hunch, tilt, strong: roll() < 0.5 ? 1 : -1, flow: round(heart.output / 100), calm: round(heart.stability / 100), seed: heart.seed };
}
