/**
 * What can be learned out there. Told as the world document asks: through signs, work records and
 * repair notes, and never settling where it all came from. All wording is the owner's or accepted by
 * the owner, except the two `-still` entries (what is left to learn once the quarry's engine has stopped), which
 * are provisional.
 *
 * The player's master spent a life looking for the heart of the first golem that ever walked, and left a testament:
 * it is there from the start and says what it is all for. The legends are waymarks cut by the master's own golems,
 * which is why they are true; none of them got further than the seal.
 *
 * A legend tells of a place nobody in the workshop has seen. Its title is what the place is called until a golem
 * gets there. It hints at what kind of golem did, and never says it outright; every hint is true.
 */
import type { PlaceId } from './places';

export type LegendId = 'lg-sea' | 'lg-sky' | 'lg-mine' | 'lg-volcano' | 'lg-marsh' | 'lg-ruins-1' | 'lg-ruins-2' | 'lg-ruins-3';
export type DocId = 'will' | LegendId | 'marks' | 'hum' | 'hum-still' | 'engine' | 'engine-still' | 'wreck' | 'make' | 'draft' | 'log';
const TORN = '破れた伝承';
export const DOCS: Record<DocId, { title: string; /** For the report of the golem that found it. */ news: string; lines: string[]; /** The place a legend tells of. */ to?: PlaceId }> = {
  will: { title: '師の遺言', news: '', lines: ['この世で最初に歩いたゴーレムが、今もどこかで眠っている。', '私は生涯をかけて、その心臓を探した。', 'だが、私の作った者たちは届かなかった。', '雲の上、火の河、毒の沼。五つの封印の、さらに奥だ。', '見つけたら、体を作ってやってくれ。もう一度、歩けるように。', '名は、お前が付けてやれ。'] },
  'lg-sea': { title: '潮の引かぬ洞', news: '師の道しるべ「潮の引かぬ洞」を見つけた', to: 'region_sea', lines: ['海の底に、涸れぬ水の心が眠る。', 'これを抱かぬ者に、最後の扉は応えない。', '木は浮き、鉄は錆び、潮が全てを押し潰す。', '火も風も持たぬ土の者だけが、抱いて帰った。'] },
  'lg-sky': { title: '雲の上の庭', news: '師の道しるべ「雲の上の庭」を見つけた', to: 'region_sky', lines: ['主のいない庭が、雲の上に浮かんでいる。', '一つ目の道しるべは、そこに刻まれた。', '石は落ち、鉄は届かず、風は荷ごとさらう。', '風を胸に抱いた木の者が、昇っていった。'] },
  'lg-mine': { title: '灯の消える坑', news: '師の道しるべ「灯の消える坑」を見つけた', to: 'region_mine', lines: ['光の届かぬ底に、黒い鉄の山がある。', 'その鉄の体なくして、毒の沼は越えられない。', '岩が降り、闇の奥では何かが番をしている。', '胸に火を灯した木の者が、鉄を背負って帰った。'] },
  'lg-volcano': { title: '赤い河', news: '師の道しるべ「赤い河」を見つけた', to: 'region_volcano', lines: ['燃える河の底に、消えぬ火と戦の印が沈む。', '二つ目の道しるべは、その岸に立つ。', '木は灰に、鉄は飴になった。', '火を抱く石か、傷の塞がる石だけが渡った。'] },
  'lg-marsh': { title: '鳥の落ちる沼', news: '師の道しるべ「鳥の落ちる沼」を見つけた', to: 'region_marsh', lines: ['霧の底に、大地の心と守りの印が眠る。', '三つ目の道しるべも、そこに沈んだ。', '息をするものは、岸で倒れる。', 'その心か印を既に持つ、鉄の者だけが進んだ。'] },
  'lg-ruins-1': { title: `${TORN}　一`, news: `一つ目の道しるべ「${TORN}」を見つけた`, to: 'region_ruins', lines: ['……五つの歪んだ結晶が、封印を解く。', '水の心を持つ者が、扉の前に立った。'] },
  'lg-ruins-2': { title: `${TORN}　二`, news: `二つ目の道しるべ「${TORN}」を見つけた`, to: 'region_ruins', lines: ['……その印には、角が三つあった。', '一撃が、古い番人を退けた。'] },
  'lg-ruins-3': { title: `${TORN}　三`, news: `三つ目の道しるべ「${TORN}」を見つけた`, to: 'region_ruins', lines: ['……奥の嵐は、重い者から連れていく。', '越えた先に、最初の足音が残っている。'] },
  marks: { title: '削られた岩壁', news: '不自然に削られた岩壁を見つけた', lines: ['採石場の浅層。', '同じ深さ、同じ間隔の削り跡が続いている。', '人の道具の跡ではない。'] },
  hum: { title: '地中の機械音', news: '地中から機械音が聞こえた', lines: ['採石場の中層。', '岩の奥から、同じ調子の音がする。', '止まる気配はない。'] },
  'hum-still': { title: '地中の掘り跡', news: '地中に続く掘り跡を見つけた', lines: ['採石場の中層。', '岩の奥まで、同じ太さの穴が続いている。', '音は、もうしない。'] },
  engine: { title: '暴走した魔導機', news: '暴走した採掘用魔導機と遭遇した', lines: ['採石場の深層。採掘用の魔導機。', '呼びかけに応えず、掘り続けている。', '肩に「第七区画」の刻印。'] },
  'engine-still': { title: '停止した魔導機', news: '停止した採掘用魔導機を調べた', lines: ['採石場の深層。採掘用の魔導機。', '地に刃を当てたまま、止まっている。', '肩に「第七区画」の刻印。'] },
  wreck: { title: '同型機の残骸', news: '採掘用魔導機と同じ型の残骸を見つけた', lines: ['製造施設の入口。', '採石場の魔導機と同じ形、同じ「第七区画」の刻印。', '胸にある心臓の座は、空だった。'] },
  make: { title: '製造記録', news: '製造記録を見つけた', lines: ['製造施設　第七区画', '同一設計にて第四一二号機まで製造完了。', '全機に同時に歩行命令を送信。', '最初の一歩から、足音が揃わない。'] },
  draft: { title: '失われた設計図', news: '失われた設計図を見つけた', lines: ['体の外側だけが読み取れる。', '継ぎ目も、留め具も無い。', '今の工房の技術では作れない。'] },
  log: { title: '破損した管理記録', news: '破損した管理記録を見つけた', lines: ['製造施設　第七区画', '管理者からの応答なし。', '探索機の帰還を確認。', '心臓の回収を優先せよ。', '機体の再製造は可能。', '心臓の再現は不可能。'] },
};
export const DOC_IDS = Object.keys(DOCS) as DocId[];
/** Everything that tells of a place: one legend, or the pieces of a torn one. */
export const legendsOf = (place: PlaceId) => DOC_IDS.filter((id) => DOCS[id].to === place);
export const legendTitle = (place: PlaceId) => { const all = legendsOf(place); return all.length > 1 ? TORN : DOCS[all[0]]?.title; };
export const isDoc = (id: string): id is DocId => id in DOCS;
/** What the works give away layer by layer. Whoever has all three knows where the last room is. */
export const RECORDS: DocId[] = ['make', 'draft', 'log'];
