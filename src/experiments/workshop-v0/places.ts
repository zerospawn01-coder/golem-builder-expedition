/**
 * The places a golem can be sent to.
 *
 * Four are the canonical regions: names, entry traits, materials and dangers come from
 * EXPEDITION_REGIONS. The other four are named in the canonical traits that lead there; the owner
 * decided what they hold: cores and runes rather than body material, one place for each body.
 * What is added here is only where things lie along the way. Every place has the same three layers, and the first is
 * always safe. A place that asks for a trait appears once a golem with that trait has been made.
 */
import { EXPEDITION_REGIONS } from '../../data/gameData';
import type { CoreType, ExpeditionRegion, RuneType, TraitType } from '../../types';
import type { FoeKind, Layer, Ore, Place } from '../live-expedition-v0/sim';

export type PlaceId = 'region_quarry' | 'region_forest' | 'region_mine' | 'region_volcano' | 'region_sky' | 'region_sea' | 'region_marsh' | 'region_ruins';
export const PLACES: PlaceId[] = ['region_quarry', 'region_forest', 'region_mine', 'region_volcano', 'region_sky', 'region_sea', 'region_marsh', 'region_ruins'];

export interface Site extends Place {
  id: PlaceId; name: string; key?: TraitType;
  /** What to build to get in, in the workshop's own words. */ recipe?: string;
  ores: Ore[]; foes: ReadonlyArray<{ kind: FoeKind; x: number }>;
  /** What turns up besides the ore, and how readily: 1 is common for its kind. */
  cores: Partial<Record<CoreType, number>>; runes: Partial<Record<RuneType, number>>;
  dangers: Record<Layer, string[]>;
  /** What falls in other places bursts out of the ground here. */ molten?: boolean;
}

const RARE: Record<string, number> = { common: 1, uncommon: 1, rare: 0.35 };
const region = (id: PlaceId): ExpeditionRegion => EXPEDITION_REGIONS.find((item) => item.id === id)!;
const loot = <T extends string>(id: PlaceId, category: 'core' | 'rune') => Object.fromEntries(region(id).possibleLoot.filter((item) => item.category === category).map((item) => [item.id, RARE[item.rarity] ?? 0.35])) as Partial<Record<T, number>>;
const site = (id: PlaceId, more: Omit<Site, 'id' | 'name' | 'key' | 'cores' | 'runes' | 'ores'>): Site => ({
  id, name: region(id).name, key: region(id).accessTrait, cores: loot<CoreType>(id, 'core'), runes: loot<RuneType>(id, 'rune'), ores: [...new Set(more.veins.map((vein) => vein.ore))], ...more,
});
type Named = 'region_volcano' | 'region_sky' | 'region_sea' | 'region_marsh';
const named = (id: Named, name: string, key: TraitType, recipe: string, core: CoreType, rune: RuneType, more: Pick<Site, 'dangers' | 'hazes' | 'molten'> & { rocks?: Place['rocks'] }): Site => ({
  id, name, key, recipe, cores: { [core]: 1 }, runes: { [rune]: 1 }, ores: ['core', 'rune'], foes: [], fields: [], rocks: [], ...more,
  veins: veins([[11, 'core', 1], [19, 'core', 1], [27, 'core', 1], [46, 'core', 3], [53, 'rune', 1], [61, 'core', 3], [76, 'core', 3], [84, 'rune', 3], [93, 'core', 7]]),
});
const veins = (list: Array<[number, Ore, number]>): Place['veins'] => list.map(([x, ore, units]) => ({ id: `${ore[0]}${x}`, x, ore, units, layer: x < 34 ? 1 : x < 66 ? 2 : 3 }));

export const SITES: Record<PlaceId, Site> = {
  // The first proving ground: crumbling faces, nothing that fights. A little clay lies first, so that even a small pack brings some home.
  region_quarry: site('region_quarry', {
    veins: veins([[11, 'clay', 2], [19, 'stone', 8], [27, 'clay', 3], [44, 'clay', 2], [52, 'stone', 9], [60, 'clay', 4], [74, 'clay', 3], [79, 'stone', 9], [93, 'clay', 5]]),
    fields: [], rocks: [{ from: 40, to: 63, every: 6.5 }, { from: 69, to: 98, every: 3.4 }], foes: [],
    dangers: { 1: [], 2: ['落石'], 3: ['激しい落石'] },
  }),
  // Roots catch slow feet, and tusked beasts hold their ground.
  region_forest: site('region_forest', {
    veins: veins([[11, 'wood', 5], [19, 'wood', 4], [27, 'wood', 5], [46, 'wood', 5], [53, 'wood', 5], [61, 'wood', 5], [79, 'wood', 6], [87, 'wood', 6], [94, 'wood', 6]]),
    fields: [], rocks: [], snags: [{ from: 38, to: 50 }, { from: 70, to: 90 }], foes: [{ kind: 'beast', x: 34.5 }, { kind: 'beast', x: 68 }],
    dangers: { 1: [], 2: ['牙獣', '木の根'], 3: ['牙獣二頭', '深い根'] },
  }),
  // Dark, collapsed, and kept by a troll behind the fallen shaft.
  region_mine: site('region_mine', {
    veins: veins([[11, 'iron', 4], [19, 'iron', 4], [27, 'iron', 4], [47, 'iron', 5], [54, 'iron', 5], [60, 'iron', 5], [77, 'iron', 6], [86, 'iron', 6], [94, 'iron', 6]]),
    fields: [], rocks: [{ from: 42, to: 61, every: 4.6 }, { from: 82, to: 98, every: 4 }], rubble: 64, foes: [{ kind: 'troll', x: 68 }],
    dangers: { 1: [], 2: ['連なる落石'], 3: ['瓦礫', '洞窟トロール', '落石'] },
  }),
  // Storms of weight, a burning corridor, and a statue before the crystals that open the seal.
  region_ruins: site('region_ruins', {
    veins: veins([[11, 'iron', 4], [19, 'iron', 4], [27, 'iron', 4], [50, 'iron', 5], [62, 'iron', 5], [70, 'crystal', 1], [80, 'crystal', 1], [92, 'crystal', 5]]),
    fields: [{ from: 36, to: 48, g: 1 }, { from: 72, to: 84, g: 1.9 }], rocks: [], embers: [{ from: 53, to: 60, rate: 0.8 }], foes: [{ kind: 'statue', x: 87.8 }],
    dangers: { 1: [], 2: ['魔力嵐', '灼熱の回廊'], 3: ['強い魔力嵐', '古代守護像'] },
  }),
  region_volcano: named('region_volcano', '火山深部', 'heat_proof', '石＋火の心臓、または 石＋再生ルーン', 'fire', 'attack', { molten: true, rocks: [{ from: 40, to: 63, every: 5 }, { from: 69, to: 98, every: 3.9 }], dangers: { 1: [], 2: ['溶岩の噴出'], 3: ['激しい噴出'] } }),
  region_sky: named('region_sky', '天空の浮遊遺跡', 'flight', '霊木＋風の心臓、または 霊木＋速度ルーン', 'wind', 'speed', { hazes: [{ from: 40, to: 58, rate: 1.6, kind: 'gust' }, { from: 69, to: 98, rate: 2.9, kind: 'gust' }], dangers: { 1: [], 2: ['突風'], 3: ['激しい突風'] } }),
  region_sea: named('region_sea', '水没海洞', 'water_action', '粘土＋水の心臓、または 粘土＋地の心臓', 'water', 'regen', { hazes: [{ from: 40, to: 63, rate: 0.9, kind: 'deep' }, { from: 68, to: 98, rate: 1.95, kind: 'deep' }], dangers: { 1: [], 2: ['水圧'], 3: ['深い水圧'] } }),
  region_marsh: named('region_marsh', '毒霧湿原', 'poison_proof', '鉄＋地の心臓、または 鉄＋防御ルーン', 'earth', 'defense', { hazes: [{ from: 40, to: 60, rate: 0.9, kind: 'fume' }, { from: 68, to: 98, rate: 1.7, kind: 'fume' }], dangers: { 1: [], 2: ['毒霧'], 3: ['濃い毒霧'] } }),
};
SITES.region_mine.recipe = '霊木＋火の心臓、または 地の心臓＋再生ルーン';
SITES.region_ruins.recipe = '水の心臓＋攻撃ルーン';
