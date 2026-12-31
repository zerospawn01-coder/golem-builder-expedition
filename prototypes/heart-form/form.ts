/** What kind of body a heart grows. Pure: the same heart always gives the same form. */
import { dice, type Flaw, type Heart, type Trait } from '@/src/experiments/workshop-v0/model';

export type TorsoKind = 'slab' | 'boulder' | 'wedge' | 'column' | 'barrel' | 'stack';
export type ArmKind = 'plain' | 'giant' | 'uneven' | 'four' | 'reed';
export type LegKind = 'plain' | 'pillar' | 'stilt' | 'beast' | 'four';
export type HeadKind = 'none' | 'cyclops' | 'twin' | 'monolith' | 'hammer' | 'jaw' | 'sunk';
export type HornKind = 'none' | 'bull' | 'spike' | 'crown';
export type BackKind = 'none' | 'spines' | 'arch' | 'cairn' | 'tablets';
export interface Form { scale: number; torso: TorsoKind; arms: ArmKind; legs: LegKind; head: HeadKind; horns: HornKind; back: BackKind; hunch: number; tilt: number; strong: 1 | -1; mark: Trait; wound?: Flaw; seed: number }

const pick = <T extends string>(odds: Array<[T, number]>, roll: number): T => { let left = roll * odds.reduce((sum, [, w]) => sum + Math.max(0, w), 0); for (const [name, w] of odds) { left -= Math.max(0, w); if (left < 0) return name; } return odds[0][0]; };

/** Features already standing among the bodies made just before are less likely to come again, so a row of golems never repeats itself. */
export function formOf(heart: Heart, before: Form[] = []): Form {
  const fresh = <K extends 'torso' | 'arms' | 'legs' | 'head' | 'horns' | 'back'>(part: K, odds: Array<[Form[K], number]>): Array<[Form[K], number]> => odds.map(([name, w]) => { const times = before.filter((f) => f[part] === name).length; const keep = part === 'arms' || part === 'legs' ? 0.4 : name === 'none' && part !== 'head' ? 0.7 : 0.15; return [name, w * keep ** times]; });
  const roll = dice(heart.seed + 4021); for (let i = 0; i < 4; i += 1) roll();
  const o = Math.max(0, Math.min(1, (heart.output - 20) / 65)); const s = Math.max(0, Math.min(1, (heart.stability - 20) / 65));
  // Output swells the arms, stability plants the legs.
  const arms = pick<ArmKind>(fresh('arms', [['giant', 2.6 * o * o], ['uneven', 0.35 + 0.5 * o], ['four', 0.15 + 0.7 * o], ['reed', 1.7 * (1 - o) ** 2], ['plain', 0.25]]), roll());
  const legs = pick<LegKind>(fresh('legs', [['pillar', 1.5 * s], ['four', 0.9 * s * s], ['stilt', 1.3 * (1 - s) ** 1.5], ['beast', 1.2 * (1 - s)], ['plain', 0.3]]), roll());
  const torso = pick<TorsoKind>(fresh('torso', [['boulder', 0.3 + 0.8 * s], ['barrel', 0.25 + 0.7 * s], ['wedge', 0.2 + 1.1 * o], ['column', 0.2 + 0.9 * (1 - o)], ['stack', 0.55], ['slab', 0.3]]), roll());
  const head = pick<HeadKind>(fresh('head', [['none', 0.8], ['cyclops', 1], ['twin', 0.45], ['monolith', 0.9], ['hammer', 0.9], ['jaw', 1], ['sunk', 1]]), roll());
  const horns = head === 'none' ? 'none' : pick<HornKind>(fresh('horns', [['none', 1.1], ['bull', 0.9], ['spike', 0.6], ['crown', 0.6]]), roll());
  const back = pick<BackKind>(fresh('back', [['none', 1], ['spines', 0.9], ['arch', 0.5], ['cairn', 0.8], ['tablets', 0.6]]), roll());
  const hunch = (arms === 'giant' ? 0.3 : 0.06) + (legs === 'beast' ? 0.16 : 0) + roll() * 0.14;
  const tilt = (roll() - 0.5) * 0.34 * (1 - s) + (arms === 'uneven' ? 0.07 : 0);
  return { scale: 0.84 + 0.2 * roll() + 0.2 * ((o + s) / 2), torso, arms, legs, head, horns, back, hunch, tilt, strong: roll() < 0.5 ? 1 : -1, mark: heart.trait!, wound: heart.flaw, seed: heart.seed };
}
