/**
 * What can be learned out there. Told as the world document asks: through signs, work records and
 * repair notes, and never settling where it all came from. `log` is the owner's text; the wording
 * of the others is provisional.
 */
export type DocId = 'marks' | 'hum' | 'engine' | 'wreck' | 'make' | 'draft' | 'log';
export const DOCS: Record<DocId, { title: string; /** For the report of the golem that found it. */ news: string; lines: string[] }> = {
  marks: { title: '削られた岩壁', news: '不自然に削られた岩壁を見つけた', lines: ['採石場の浅層。', '同じ深さ、同じ間隔の削り跡が続いている。', '人の道具の跡ではない。'] },
  hum: { title: '地中の機械音', news: '地中から機械音が聞こえた', lines: ['採石場の中層。', '岩の奥から、同じ調子の音がする。', '止まる気配はない。'] },
  engine: { title: '暴走した魔導機', news: '暴走した採掘用魔導機と遭遇した', lines: ['採石場の深層。採掘用の魔導機。', '呼びかけに応えず、掘り続けている。', '肩に「第七区画」の刻印。'] },
  wreck: { title: '同型機の残骸', news: '採掘用魔導機と同じ型の残骸を見つけた', lines: ['製造施設の入口。', '採石場の魔導機と同じ形、同じ「第七区画」の刻印。', '胸にある心臓の座は、空だった。'] },
  make: { title: '製造記録', news: '製造記録を見つけた', lines: ['製造施設　第七区画', '同型機、第四一二号まで完成。', '設計は、すべて同一。', '動きは、一体ごとに異なる。'] },
  draft: { title: '失われた設計図', news: '失われた設計図を見つけた', lines: ['体の外側だけが読み取れる。', '継ぎ目も、留め具も無い。', '今の工房の技術では作れない。'] },
  log: { title: '破損した管理記録', news: '破損した管理記録を見つけた', lines: ['製造施設　第七区画', '管理者からの応答なし。', '探索機の帰還を確認。', '心臓の回収を優先せよ。', '機体の再製造は可能。', '心臓の再現は不可能。'] },
};
export const DOC_IDS = Object.keys(DOCS) as DocId[];
export const isDoc = (id: string): id is DocId => id in DOCS;
