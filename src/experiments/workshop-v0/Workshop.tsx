import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import './workshop.css';
import { surfaceOf } from './golem3d';
import { BENT_NAME, BODIES, BODY_NAME, BOOSTS, BOOST_NAME, ELEMENTS, ELEMENT_COLOR, ELEMENT_NAME, FIRST_ID, FIRST_NAME, MAX_GAINS, RUNES, RUNE_NAME, abilityOf, bentOf, callName, fullOf, gainOf, giftName, golemName, heartName, hueOf, kindName, levelName, looksOf, marksOf, shapeOf, statsFor, type Boost, type Element, type Golem, type Heart, type Mat, type Plan, type Tale as Past } from './model';
import { formNames, shaped, type Form } from './form';
import { TRAITS as GIFTS } from '../../data/gameData';
import type { TraitType } from '../../types';
import { FOES, LAYERS, ORE_NAME, capacityOf, statsOf, weightOf, type Layer, type Ore, type SimEvent } from '../live-expedition-v0/sim';
import { DOCS, DOC_IDS, isDoc, legendsOf, type DocId } from './lore';
import { MapView, Paper, newsOnMap } from './MapView';
import { PLACES, ROOM, SITES, omensOf, type PlaceId } from './places';
import { BODY_BACK, HEART_BACK, HEART_COST, MAX_DESIGNS, MAX_GOLEMS, NAME_MAX, SEALS, able, awaken, barred, bill, breakUp, bringIn, canForge, clearPlan, conditionOf, designOf, dropDesign, firstTaken, foesAt, forge, giftsIn, goBack, golemOf, groundsFor, grow, growCost, heartOf, holderOf, keepDesign, keptNext, lacks, layOut, learn, leftShop, loadShop, mend, mendCost, missing, mount, moving, placeName, progress, rebuild, recall, rename, roomFound, saveShop, send, setOut, setBody, setRune, spare, startOver, stilled, storied, stunted, takeApart, tend, toHall, told, waiting, type Bar, type Lack, type Shop, type Stunt, type TripReport } from './shop';
import { FIGURE } from './sigil';
import { sound } from './sound';
import { Stage, type Away } from './stage';

/** The workshop: heart, build. The waiting hall: yard, and going up to one golem to send it out, strengthen it or read its past. */
type Mode = 'heart' | 'build' | 'yard' | 'go' | 'order' | 'grow' | 'tale';
const LAYER_IDS: Layer[] = [1, 2, 3]; const ORES: Ore[] = ['clay', 'wood', 'stone', 'iron', 'crystal'];
const ORE_DOT: Record<Ore, string> = { wood: '#b0834c', stone: '#a39e94', iron: '#8fa3b8', crystal: '#7fd0ff', clay: '#c07a55', core: '#ffd9a0', rune: '#6ff0d8' };
const dotOf = (ore: Ore, place: PlaceId) => (ore === 'core' ? ELEMENT_COLOR[Object.keys(SITES[place].cores)[0] as Element] : ORE_DOT[ore]);
const MARK = { 1: '△', 2: '○', 3: '◎' } as const;
const WHY = { LOAD: '荷が満ちて戻った', WORN: '回収機能が限界を割って戻った', EMPTY: '掘る物が尽きて戻った', RECALL: '呼び戻した' } as const;
const MISSING: Record<Lack, string> = { heart: '心臓がない', body: '素材不足', rune: 'ルーン不足', room: '満員' };
const LACK: Record<Lack, string> = { heart: '目覚め', body: '素材不足', rune: 'ルーン不足', room: '満員' };
const BARRED: Record<Bar, string> = { away: '遠征中', heart: '心臓がない', mending: '修理中', sealed: '封印の先', key: '入れない', worn: '修理が要る' };
const STUNTED: Record<Stunt, string> = { limit: '限界まで育った', away: '遠征中', heart: '心臓がない', mending: '修理中', body: '素材不足', place: '場所を選ぶ' };
const tint = (color: string) => ({ '--c': color } as React.CSSProperties);
/** The finished body this golem or plan stands in, if there is one: it brings its build and what was worked into it. */
const vesselOf = (shop: Shop, plan: Plan & Partial<Golem> & { of?: string }): Partial<Golem> | undefined => { if (!plan.of) return plan; const own = golemOf(shop, plan.of); return own?.body === plan.body ? own : undefined; };
const buildOf = (shop: Shop, plan: Plan) => { const own = vesselOf(shop, plan); return looksOf(plan.body, plan.rune, heartOf(shop, plan), own?.gains, own?.cast); };
const statsIn = (shop: Shop, plan: Plan) => abilityOf(plan.body, plan.rune, heartOf(shop, plan), vesselOf(shop, plan)?.gains, shapeOf(heartOf(shop, plan), vesselOf(shop, plan)?.cast));
/** What the bench shows: the golem that has just woken, or the plan. */
const onWheel = (shop: Shop): Plan => golemOf(shop, shop.fresh) ?? shop.plan;
const layerOf = (x: number): Layer => (x < LAYERS[2].from ? 1 : x < LAYERS[3].from ? 2 : 3);
const abroadOf = (shop: Shop): Away | undefined => { const { away } = shop; const golem = golemOf(shop, away?.id); return away && golem ? { id: golem.id + golem.heart, place: away.place, build: buildOf(shop, golem), world: away.world, room: roomFound(shop) } : undefined; };

const HeartCard: React.FC<{ heart: Heart; note?: string; sure?: boolean; onBreak?: () => void }> = ({ heart, note, sure, onBreak }) => <section className="ws-heart" style={tint(hueOf(heart))}>
  <header><strong>{callName(heart)}</strong><em>{heart.name && <span>{heartName(heart)}</span>}{note ?? (heart.runs ? `${heart.runs}度帰還` : '')}</em>{onBreak && <button type="button" data-sure={sure || undefined} onClick={onBreak}>{sure ? '二度と戻らない' : `分解（核+${HEART_BACK}）`}</button>}</header>
  <dl>{([['攻撃力', heart.output], ['安定性', heart.stability]] as const).map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{levelName(value)}</dd><i><b style={{ width: `${value}%` }} /></i></div>)}</dl>
  <ul>{marksOf(heart).map(({ name, note: about, bad }) => <li key={name} data-bad={bad}><b>{name}</b><span>{about}</span></li>)}</ul>
  <p className="ws-bents"><span>育ち方</span>{BOOSTS.map((kind) => <b key={kind} data-bent={bentOf(heart, kind)} title={BENT_NAME[bentOf(heart, kind)]}>{BOOST_NAME[kind]}{MARK[bentOf(heart, kind)]}</b>)}</p>
</section>;

/** Someone the workshop knows of: a heart in a body, on the shelf, or lost out there, or a record of one that is no more. */
interface Life { id: string; name: string; heart?: Heart; element?: Element; body?: Mat; rune?: Golem['rune']; gains?: Golem['gains']; tale?: Past; state: 'here' | 'shelf' | 'lost' | 'gone'; end?: string }
const spotName = (place: string, layer: Layer = 1) => `${SITES[place as PlaceId].name}の${LAYERS[layer].name}`;
const livesOf = (shop: Shop): Life[] => [
  ...shop.golems.flatMap((item): Life[] => { const heart = heartOf(shop, item); return heart ? [{ id: heart.id, name: golemName(item, heart), heart, element: heart.element, body: item.body, rune: item.rune, gains: item.gains, tale: heart.tale, state: 'here' }] : []; }),
  ...shop.hearts.filter((heart) => storied(heart) && !holderOf(shop, heart.id)).map((heart): Life => ({ id: heart.id, name: callName(heart), heart, element: heart.element, tale: heart.tale, state: 'shelf' })),
  ...shop.strayed.map((heart): Life => ({ id: heart.id, name: callName(heart), heart, element: heart.element, tale: heart.tale, ...(heart.fell ? { ...(heart.first && !heart.tale ? {} : { body: heart.fell.body, rune: heart.fell.rune, gains: heart.fell.gains }), end: `${spotName(heart.fell.place, heart.fell.layer)}に心臓が残っている` } : {}), state: 'lost' })),
  ...shop.gone.map((item): Life => ({ ...item, state: 'gone', end: item.broken ? '心臓を分解した' : item.place ? `${spotName(item.place, item.layer)}で帰らなかった` : '記録だけが残っている' })),
];
/** The heart's own past first, then the body it stands in. */
const Tale: React.FC<{ of: Life; gifts?: TraitType[] }> = ({ of: { name, heart, element, body, rune, gains, tale, end, state }, gifts = [] }) => { const own = heart ? heartName(heart) : element ? `${ELEMENT_NAME[element]}の心臓` : undefined; return <div className="ws-tale">
  {own && own !== name && <p className="ws-who"><span>{own}</span></p>}
  <dl>{([['探索', `${tale?.trips ?? 0}回`], ['持ち帰り', `${tale?.haul ?? 0}個`], ['倒した敵', `${tale?.foes ?? 0}体`], ['最も危うい帰還', tale?.low === undefined ? '－' : `${tale.low}%`]] as const).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
  {end && <p className="ws-end" data-lost>{end}</p>}
  {!!tale?.log.length && <ol>{tale.log.slice(0, 3).map((trip, i) => <li key={i}><span>{SITES[trip.place as PlaceId].name}　{LAYERS[trip.layer].name}</span><b>{trip.haul}個</b><b>{trip.fn}%</b></li>)}</ol>}
  {body && <p className="ws-who ws-body"><span>{state === 'here' ? '今の体' : '失った体'}</span><b>{BODY_NAME[body]}・{RUNE_NAME[rune!]}ルーン</b>{gifts.map((gift) => <em key={gift}>{giftName(gift)}</em>)}{gains?.map((gain, i) => <em key={i} data-gain>{BOOST_NAME[gain.kind]}{gain.kind === 'adapt' ? `：${SITES[gain.place as PlaceId].name}` : `＋${gain.by}`}</em>)}</p>}
</div>; };
/** The body its heart grew: what stands out about it, and what that really gives and takes. */
const Frame: React.FC<{ of: Plan; form?: Form; heart?: Heart }> = ({ of: { body, rune }, form, heart }) => { if (!form) return null; const from = statsFor(body, rune, heart); const to = shaped(from, form); return <p className="ws-who ws-body ws-frame"><b>{formNames(form).join('・') || '均整のとれた体'}</b><span>{([['力', 'power'], ['守', 'armor'], ['速', 'mobility'], ['荷', 'work']] as const).map(([name, key]) => to[key] !== from[key] && <em key={key} data-less={to[key] < from[key] || undefined}>{name}{to[key] > from[key] ? '＋' : '−'}{Math.abs(to[key] - from[key])}</em>)}</span></p>; };
/** A line that only ever breaks after a sentence or a clause, so that no word is left hanging. */
const Line: React.FC<{ text: string }> = ({ text }) => <>{text.split(/(?<=。)/).map((sentence, i) => <span key={i} className="ws-unit">{sentence.split(/(?<=、)/).map((clause, k) => <span key={k} className="ws-unit">{clause}</span>)}</span>)}</>;
const Doc: React.FC<{ id: DocId }> = ({ id }) => <div className="ws-doc"><strong>{DOCS[id].title}</strong>{DOCS[id].lines.map((line) => <p key={line}><Line text={line} /></p>)}</div>;

/** What it achieved, then what went wrong: the two things the next making starts from. */
const Report: React.FC<{ report: TripReport }> = ({ report }) => {
  const got = [...ORES.map((ore) => [ORE_NAME[ore], report.cargo.filter((item) => item === ore).length, ORE_DOT[ore]] as const), ...ELEMENTS.map((id) => [`${ELEMENT_NAME[id]}の核`, report.found[id], ELEMENT_COLOR[id]] as const), ...RUNES.map((id) => [`${RUNE_NAME[id]}ルーン`, report.runes[id], '#6ff0d8'] as const)].filter(([, count]) => count); const { toll } = report;
  const harm = ([['敵に打たれた', (report.foes ?? []).reduce((sum, foe) => sum + foe.hits, 0), toll.foe ?? 0], ['魔力嵐の重さに傷んだ', 0, toll.kneel], ['木の根に足を取られた', 0, toll.snag ?? 0], ['灼熱の回廊で焼けた', 0, toll.ember ?? 0], [SITES[report.place].molten ? '溶岩を浴びた' : SITES[report.place].falls ? `${SITES[report.place].falls}に打たれた` : '落石に打たれた', toll.rockHits, toll.rock], ['突風に煽られた', 0, toll.gust ?? 0], ['水圧に押された', 0, toll.deep ?? 0], ['毒霧に蝕まれた', 0, toll.fume ?? 0], ['働いて擦り減った', 0, toll.wear], ['熱で傷んだ', 0, toll.heat ?? 0]] as const).filter(([, , amount]) => amount >= 1).sort((a, b) => b[2] - a[2]).slice(0, 3);
  return <div className="ws-report" data-lost={report.lost || undefined}>
    <strong>{report.name}{report.lost ? 'は帰らなかった' : 'が帰った'}</strong>
    <span>{SITES[report.place].name}{report.lost ? `の${LAYERS[layerOf(report.x)].name}で崩れた。心臓と荷は残骸の中にある` : `・${report.reason === 'EMPTY' && report.rescued.length && !got.length ? '心臓を抱いて戻った' : report.reason ? WHY[report.reason] : ''}・${Math.round(report.time ?? 0)}秒`}</span>
    {!report.lost && (got.length > 0 || !report.rescued.length) && <span className="ws-haul">{got.length ? got.map(([name, count, color]) => <b key={name}><i style={{ background: color }} />{name} {count}</b>) : '手ぶら'}</span>}
    {report.room && <span className="ws-unsealed"><b>三つの記録が揃った</b>古の工房の最深部に、まだ部屋がある</span>}
    {report.unsealed && <span className="ws-unsealed"><b>遺跡の封印が解けた</b>その奥に、まだ道が続いている</span>}
    {!!report.relics?.length && <span className="ws-fought">{report.relics.filter(isDoc).map((id) => <b key={id} data-sign>{DOCS[id].news}</b>)}</span>}
    {(!!report.foes?.length || report.opened || !!report.rescued.length) && <span className="ws-fought">{report.rescued.map((heart) => <b key={heart.id} data-won>{heart.first && !heart.tale ? `${heartName(heart)}を持ち帰った` : `${callName(heart)}${heart.name ? 'の心臓' : ''}を取り戻した`}</b>)}{report.opened && <b data-won>瓦礫を砕いて道を開いた</b>}{report.foes?.map((foe) => <b key={foe.x} data-won={foe.hp <= 0 || undefined}>{FOES[foe.kind].name}{foe.hp <= 0 ? `を${foe.blows}撃で${SITES[report.place].foes.some((item) => item.x === foe.x && item.once) ? '停止させた' : '倒した'}` : 'に敵わなかった'}</b>)}</span>}
    {harm.map(([name, hits, amount]) => <span key={name} className="ws-cause"><span>{name}{hits ? ` ${hits}度` : ''}</span><i><b style={{ width: `${Math.min(100, amount)}%` }} /></i></span>)}
  </div>;
};

/** Beginning again takes the whole room down and sets up a new one, so that nothing of the old lingers on screen. */
export default function Workshop() { const [round, setRound] = useState(0); const again = () => setRound(round + 1); return <Room key={round} onRestart={() => { startOver(); again(); }} onReturn={() => { if (goBack()) again(); }} />; }
/** The pages of the codex that ask before this workshop is given up, or left for the one kept aside. */
const RESTART = 'restart'; const RETURN = 'return';
const Room: React.FC<{ onRestart: () => void; onReturn: () => void }> = ({ onRestart, onReturn }) => {
  const left = useMemo(() => leftShop(), []);
  const rootRef = useRef<HTMLDivElement>(null); const topRef = useRef<HTMLElement>(null); const canvasRef = useRef<HTMLCanvasElement>(null); const benchRef = useRef<HTMLDivElement>(null); const stageRef = useRef<Stage | null>(null);
  const [shop, setShop] = useState<Shop>(() => tend(loadShop(), Date.now())); const shopRef = useRef(shop); const [mode, setMode] = useState<Mode>(shop.golems.length && !shop.fresh ? 'yard' : 'heart'); const [pick, setPick] = useState<string>(); const [chosen, setChosen] = useState<string>(); const [asked, setAsked] = useState<PlaceId>(); const [bloom, setBloom] = useState<string[]>([]); const [news, setNews] = useState<PlaceId[]>([]); const [drawings, setDrawings] = useState(false); const [wanted, setWanted] = useState<Element>(); const [dropping, setDropping] = useState<string>(); const [arriving, setArriving] = useState(true); const [boost, setBoost] = useState<Boost>(); const [ground, setGround] = useState<PlaceId>(); const [naming, setNaming] = useState<{ id: string; text: string }>(); const [book, setBook] = useState<'gifts' | 'tales' | 'docs'>(); const [leaf, setLeaf] = useState<string>(); /** Where 探索 was pressed: in the hall, in the workshop, or there with the golem on the wheel. */ const [origin, setOrigin] = useState<'hall' | 'shop' | 'wheel'>('hall');
  const [busy, setBusy] = useState(false); const [mirror, setMirror] = useState(false); const mirrorRef = useRef(mirror); mirrorRef.current = mirror; const [reading, setReading] = useState(false); const [sure, setSure] = useState(false); const [on, setOn] = useState(true); const [broken, setBroken] = useState(false); const [now, setNow] = useState(Date.now);

  const commit = useCallback((next: Shop) => { shopRef.current = next; setShop(next); saveShop(next); const plan = onWheel(next); stageRef.current?.sync(buildOf(next, plan), !!next.fresh, statsIn(next, plan).power); }, []);
  const choose = useCallback((id: string) => { sound.wake(); sound.tap(); setChosen(id); setSure(false); setReading(false); setAsked(undefined); setBoost(undefined); setGround(undefined); setNaming(undefined); }, []);
  useEffect(() => {
    let stage: Stage; const { current } = shopRef; const plan = onWheel(current);
    try { stage = new Stage(canvasRef.current!, { pick: choose, woke: () => { const before = shopRef.current; const next = awaken(learn(before, 'wake')); setBusy(false); setSure(false); setNews(next.places.filter((id) => !before.places.includes(id))); if (next.places.length > before.places.length) sound.bell('regen', 1); commit(next); } }); } catch { setBroken(true); return undefined; }
    stage.setBench(buildOf(current, plan), !!current.fresh, statsIn(current, plan).power); stageRef.current = stage; if ((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV) (window as unknown as { __stage: Stage }).__stage = stage;
    return () => { stage.dispose(); stageRef.current = null; };
  }, [commit, choose]);
  useEffect(() => { const el = benchRef.current; const strip = topRef.current; if (!el || !strip) return undefined; const measure = () => { const top = strip.offsetTop + strip.offsetHeight + 6; rootRef.current?.style.setProperty('--strip', `${top}px`); rootRef.current?.style.setProperty('--bench', `${el.offsetHeight}px`); rootRef.current?.style.setProperty('--side', `${el.offsetWidth}px`); const side = window.matchMedia('(orientation: landscape) and (max-height: 560px)').matches; stageRef.current?.setInset(side ? 0 : el.offsetHeight, side ? el.offsetWidth : 0, top); }; const watch = new ResizeObserver(measure); watch.observe(el); watch.observe(strip); measure(); return () => watch.disconnect(); }, []);

  const hall = waiting(shop); const golem = hall.find((item) => item.id === chosen) ?? hall[0]; const wheel = onWheel(shop); const inHall = mode !== 'heart' && mode !== 'build'; const upClose = inHall && mode !== 'yard'; const scene = mirror ? 'mirror' : inHall ? 'hall' : 'shop'; const { orders, report, plan } = shop; const heart = heartOf(shop, wheel); const inner = heartOf(shop, golem); const subject = inHall && golem ? golem : wheel; const stats = statsIn(shop, subject);
  const mending = shop.golems.some((item) => item.mend); const guests = hall.map((item) => ({ id: item.id, slot: shop.golems.indexOf(item), build: buildOf(shop, item), alive: !!heartOf(shop, item), fn: Math.round((conditionOf(item, now) / fullOf(item)) * 20) / 20, mending: !!item.mend })); const guestKey = JSON.stringify(guests);
  useEffect(() => { stageRef.current?.setYard(guests, golem?.id, upClose); }, [guestKey, golem?.id, upClose]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { stageRef.current?.look2(mirror ? 'mirror' : inHall ? 'yard' : 'bench'); }, [mirror, inHall]);
  // The buttons of a room only come up once the player has arrived in it.
  useLayoutEffect(() => { setArriving(true); const wait = setTimeout(() => setArriving(false), 520); return () => clearTimeout(wait); }, [scene]);
  // Repairs take time whether or not anyone is looking.
  useEffect(() => { if (!mending) return undefined; const beat = setInterval(() => { const at = Date.now(); const next = tend(shopRef.current, at); if (next !== shopRef.current) { sound.seat(); commit(next); } setNow(at); }, 200); return () => clearInterval(beat); }, [mending, commit]);

  // The expedition runs on its own; the workshop only listens.
  useEffect(() => {
    let frame = 0; let beat = 0; let kept = 0;
    const tick = (stamp: number) => {
      frame = requestAnimationFrame(tick); const stage = stageRef.current; const { away } = shopRef.current; if (!stage || !away) return;
      const at = Date.now(); const next = progress(shopRef.current, (at - away.at) / 1000, at, at - away.at < 1000 ? (event: SimEvent) => stage.tell(event) : undefined); shopRef.current = next;
      if (!next.away) { saveShop(next); setShop(next); setChosen(away.id); if (mirrorRef.current) setReading(true); setMirror(false); stage.follow(undefined); if (next.report?.lost) sound.fail(); else sound.seat(); return; }
      stage.follow(abroadOf(next)); if (stamp - beat > 120) { beat = stamp; setShop(next); } if (stamp - kept > 2000) { kept = stamp; saveShop(next); }
    };
    frame = requestAnimationFrame(tick); return () => cancelAnimationFrame(frame);
  }, []);

  const knows = (what: string) => shop.knows.includes(what); const picked = shop.hearts.find((item) => item.id === pick); const abroad = shop.away?.world.golems[0]; const trip = abroad?.trip; const rival = trip?.mode === 'fight' ? shop.away?.world.foes?.find((foe) => foe.hp > 0 && foe.x > trip.x) : undefined; const isAway = (id: string) => !!shop.away && holderOf(shop, id)?.id === shop.away.id;
  const swatches = useMemo(() => Object.fromEntries(BODIES.map((id) => [id, typeof document === 'undefined' ? '' : `url(${(surfaceOf(id).map.image as HTMLCanvasElement).toDataURL('image/jpeg', 0.8)})`])) as Record<Mat, string>, []);

  const go = (next: Mode) => { sound.wake(); sound.tap(); setPick(undefined); setReading(false); setSure(false); setAsked(undefined); setDrawings(false); setBoost(undefined); setGround(undefined); setNaming(undefined); setBook(undefined); if (next !== 'build' && shopRef.current.fresh) { setChosen(shopRef.current.fresh); setNews([]); commit(toHall(shopRef.current)); } let to = next; if (next !== 'go') setOrigin('hall'); if (inHall && origin !== 'shop' && (next === 'heart' || next === 'build')) { const set = bringIn(shopRef.current, golem?.id); if (set !== shopRef.current) { commit(set); to = set.plan.heart ? 'build' : 'heart'; } } if (to === 'go') { const fresh = newsOnMap(shopRef.current); setBloom(fresh); if (fresh.length) commit(fresh.reduce(learn, shopRef.current)); } setMode(to); if (to === 'heart' || to === 'build') stageRef.current?.setMode(to); };
  const bench = (): Mode => (shopRef.current.plan.heart ? 'build' : 'heart');
  const leave = () => { const out = setOut(shopRef.current, golem?.id); if (!out) return; setNews([]); if (out.shop !== shopRef.current) commit(out.shop); setChosen(out.id); go('go'); setOrigin(out.own ? 'wheel' : 'shop'); };
  const make = (element: Element) => { if (busy) return; sound.wake(); const next = forge(learn(shopRef.current, 'forge'), element, Math.floor(Math.random() * 2 ** 31)); const born = next.hearts[next.hearts.length - 1]; if (next.hearts.length === shopRef.current.hearts.length) return; setBusy(true); setPick(undefined); commit(next); stageRef.current?.brew(born, () => { setPick(born.id); setBusy(false); }); };
  const look = (item: Heart) => { sound.tap(); setSure(false); const same = pick === item.id; setPick(same ? undefined : item.id); stageRef.current?.show(same ? undefined : item); };
  const fit = (item: Heart) => { if (busy) return; setMode('build'); setPick(undefined); setWanted(undefined); stageRef.current?.setMode('build'); setBusy(true); stageRef.current?.seat(item, () => { setBusy(false); commit(mount(learn(shopRef.current, 'mount'), item.id)); }); };
  const smash = (item: Heart) => { if (storied(item) && !sure) { sound.tap(); setSure(true); return; } setSure(false); sound.shatter(); setPick(undefined); stageRef.current?.show(undefined); commit(breakUp(shopRef.current, item.id)); };
  const wake = () => { sound.wake(); setBusy(true); const next = awaken(shopRef.current); stageRef.current?.wake(buildOf(next, onWheel(next))); };
  const fix = (item: Golem) => { sound.wake(); sound.place(item.body); setNow(Date.now()); commit(mend(learn(shopRef.current, 'mend'), item.id, Date.now())); };
  const alter = (item: Golem) => { sound.tap(); setNews([]); setDrawings(false); setWanted(undefined); commit(rebuild(shopRef.current, item.id)); setMode('build'); stageRef.current?.setMode('build'); };
  const undo = (item: Golem) => { if (!sure) { sound.tap(); setSure(true); return; } setSure(false); setMode('yard'); sound.shatter(); stageRef.current?.crumble(item.id); commit(takeApart(shopRef.current, item.id)); };
  const depart = () => { if (!golem) return; const next = send(learn(shopRef.current, 'send'), golem.id, Date.now()); if (!next.away) return; commit(next); stageRef.current?.follow(abroadOf(next)); if (origin === 'hall') setMode('yard'); else { setMode(bench()); stageRef.current?.setMode(bench()); setOrigin('hall'); } setMirror(true); sound.bell('speed', 0.9); };
  const strengthen = (item: Golem) => { if (!boost) return; const next = grow(learn(shopRef.current, 'grow'), item.id, boost, ground); if (next.stock[item.body] === shopRef.current.stock[item.body]) return; sound.wake(); sound.place('iron'); sound.bell('defense', 0.9); stageRef.current?.temper(item.id); setBoost(undefined); setGround(undefined); commit(next); };
  const christen = () => { if (!naming) return; sound.wake(); sound.seat(); commit(rename(learn(shopRef.current, 'name'), naming.id, naming.text)); setNaming(undefined); };
  const keep = (from: Plan) => { sound.wake(); sound.seat(); commit(keepDesign(shopRef.current, from)); };
  const unroll = (id: string) => { sound.wake(); sound.tap(); const next = layOut(shopRef.current, id); setWanted(next.plan.heart ? undefined : shopRef.current.designs.find((item) => item.id === id)?.element); setDrawings(false); commit(next); };
  const order = (next: Partial<Shop['orders']>) => { sound.tap(); commit({ ...shopRef.current, orders: { ...shopRef.current.orders, ...next } }); };
  if (broken) return <div className="ws ws--broken">この端末では立体の工房を表示できません。</div>;

  const shelf = (onPick: (item: Heart) => void, current?: string) => <div className="ws-shelf">{shop.hearts.map((item) => <button key={item.id} type="button" className="ws-orb" style={tint(hueOf(item))} data-first={item.first} aria-pressed={current === item.id} data-in={holderOf(shop, item.id) ? true : undefined} data-hint={(mode === 'build' && !!wanted && spare(shop, wanted).includes(item)) || undefined} disabled={busy || isAway(item.id)} aria-label={`${heartName(item)} 攻撃力${levelName(item.output)} 安定性${levelName(item.stability)}`} onClick={() => onPick(item)}><i /><span>{item.first ? '始' : item.serial}</span><u><b style={{ width: `${item.output}%` }} /><b style={{ width: `${item.stability}%` }} /></u></button>)}</div>;
  const reportOpen = !!report && reading && !mirror; const cost = bill(shop); const lack = lacks(shop); const gifts = heart ? giftsIn(shop, wheel) : []; const bar = golem ? barred(shop, golem.id) : 'heart'; const site = SITES[orders.place]; const golemGifts = golem ? giftsIn(shop, golem) : [];
  const opens = (list: string[]) => PLACES.filter((id) => SITES[id].key && list.includes(SITES[id].key!)); const gist = (item: Heart) => <>{marksOf(item).map(({ name, bad }) => <b key={name} data-bad={bad}>{name}</b>)}</>;
  const keepers = foesAt(shop, orders.place); const old = golemOf(shop, plan.of); const past = old && statsIn(shop, old); const shifts = past ? ([['力', past.power, stats.power], ['守', past.armor, stats.armor], ['速', past.mobility, stats.mobility], ['荷', past.work, stats.work]] as const).filter(([, from, to]) => from !== to) : []; const passed = (danger: string, layer: Layer) => (danger === '瓦礫' ? shop.spots[orders.place].rubble === 0 : keepers.some((foe) => danger.includes(FOES[foe.kind].name) && layerOf(foe.x) === layer) && keepers.filter((foe) => layerOf(foe.x) === layer).every((foe) => foe.hp <= 0));

  const stockTray = <>
    <div className="ws-tray">{BODIES.map((id) => <button key={id} type="button" className="ws-pick" aria-pressed={plan.body === id} disabled={busy} data-short={shop.stock[id] < cost.body || undefined} onClick={() => { sound.wake(); commit(setBody(shopRef.current, id)); }}><i style={{ backgroundImage: swatches[id] }} /><span>{BODY_NAME[id]}</span><small>{shop.stock[id]}</small></button>)}</div>
    <div className="ws-tray">{RUNES.map((id) => <button key={id} type="button" className="ws-pick" aria-pressed={plan.rune === id} disabled={busy} data-short={shop.runes[id] < 1 || undefined} onClick={() => { sound.wake(); sound.bell(id, 0.8); commit(setRune(shopRef.current, id)); }}><svg viewBox="-52 -52 104 104" aria-hidden><path d={FIGURE[id].map(([x, y], i) => `${i ? 'L' : 'M'}${(x * 40).toFixed(1)} ${(y * 40).toFixed(1)}`).join('')} /></svg><span>{RUNE_NAME[id]}</span><small>{shop.runes[id]}</small></button>)}</div>
  </>;
  const heartPanel = <>
    {shop.hearts.length > 0 && shelf(look, pick)}
    {picked ? <HeartCard heart={picked} note={holderOf(shop, picked.id) ? '搭載中' : undefined} sure={sure} onBreak={picked.first || holderOf(shop, picked.id) ? undefined : () => smash(picked)} /> : !knows('forge') && <p className="ws-empty">核{HEART_COST}つから心臓を1つ作る。同じ核でも、同じ物は二つとできない。</p>}
    <div className="ws-tray">{ELEMENTS.map((id) => <button key={id} type="button" className="ws-pick ws-element" style={tint(ELEMENT_COLOR[id])} data-hint={(!knows('forge') && canForge(shop, id)) || undefined} disabled={busy || !canForge(shop, id)} aria-label={`${ELEMENT_NAME[id]}の心臓を作る。核は残り${shop.cores[id]}`} onClick={() => make(id)}><i /><span>{ELEMENT_NAME[id]}</span><small>{shop.cores[id]}</small></button>)}</div>
  </>;
  // Who goes where, said before it happens: the heart is the golem, the body is what it leaves or takes over.
  const move = moving(shop); const newBody = !!old && old.body !== plan.body; const shiftNote = !heart || shop.fresh ? '' : newBody && move.from?.id === old.id ? <><b>{callName(heart)}</b>が新しい体へ移る。今の体は強化ごと残る</> : move.from ? <><b>{callName(heart)}</b>が{old && !newBody ? 'この体' : '新しい体'}へ移る。元の体は強化ごと残る</> : move.out ? <><b>{callName(heart)}</b>がこの体に入る。{callName(move.out)}の心臓は棚へ</> : '';
  const freshPanel = <>
    <div className="ws-title"><strong className="ws-name">{golemName(wheel, heart)}</strong>{heart && <button type="button" data-hint={((!knows('name') || heart.first) && !heart.name) || undefined} onClick={() => { sound.tap(); setNaming({ id: heart.id, text: heart.name ?? '' }); }}>名付ける</button>}</div>
    {heart?.first && !heart.tale && <p className="ws-news"><b>最初の足音が、もう一度響く</b><small>師の遺言は、果たされた</small></p>}
    {heart && <div className="ws-title"><p className="ws-gist">{gist(heart)}</p><button type="button" disabled={heart.first || !!designOf(shop, wheel) || shop.designs.length >= MAX_DESIGNS} onClick={() => keep(wheel)}>{designOf(shop, wheel) ? '設計あり' : '設計を残す'}</button></div>}
    <Frame of={wheel} form={shapeOf(heart, (wheel as Partial<Golem>).cast)} heart={heart} />
    {news.map((id) => <p key={id} className="ws-news">{told(shop, id).length ? <><b>{placeName(shop, id)}</b>への道が開いた</> : <>地図に、<b>{placeName(shop, id)}</b>が浮かんだ</>}<small>「{giftName(SITES[id].key!)}」を宿した体だけが入れる</small></p>)}
  </>;
  const buildPanel = <>
    {plan.of && <div className="ws-title"><p className="ws-shift"><strong>組み替え中</strong>{heart && (shifts.length ? shifts.map(([name, from, to]) => <b key={name} data-less={to < from || undefined}>{name} {from}→{to}</b>) : <span>能力は同じ</span>)}</p><button type="button" onClick={() => { sound.tap(); setChosen(plan.of); commit(clearPlan(shopRef.current)); setMode('yard'); }}>やめる</button></div>}
    {shiftNote ? <p className="ws-ask ws-part">{shiftNote}</p> : heart?.form && !heart.shown && !(old && !newBody) && <p className="ws-ask ws-part">どんな体が育つかは、目覚めるまで分からない</p>}
    {stockTray}
    {shop.hearts.length ? shelf((item) => { if (item.id === plan.heart) { sound.tap(); commit(mount(shopRef.current, undefined)); } else fit(item); }, plan.heart) : <p className="ws-empty">心臓がまだない</p>}
    <div className="ws-title"><p className="ws-cost">{wanted && !plan.heart && <b data-short>{ELEMENT_NAME[wanted]}の心臓{spare(shop, wanted).length ? 'を選ぶ' : 'がない'}</b>}{cost.body + cost.rune > 0 && <span>{cost.body > 0 && <b data-short={lack === 'body' || undefined}>{BODY_NAME[plan.body]} {cost.body}</b>}{cost.rune > 0 && <b data-short={shop.runes[plan.rune] < 1 || undefined}>{RUNE_NAME[plan.rune]}ルーン 1</b>}を使う</span>}{gifts.map((gift) => <em key={gift}>{giftName(gift)}{opens([gift]).filter((id) => shop.reached.includes(id)).map((id) => `：${SITES[id].name}へ`)}</em>)}</p><button type="button" disabled={busy} onClick={() => { sound.tap(); setDropping(undefined); setDrawings(true); }}>設計</button></div>
  </>;
  const drawingPanel = <>
    <div className="ws-title"><strong className="ws-name">残した設計</strong><button type="button" disabled={!heart || heart.first || !!designOf(shop, plan) || shop.designs.length >= MAX_DESIGNS} onClick={() => keep(plan)}>今の形を残す</button></div>
    {shop.designs.length ? <div className="ws-draws">{shop.designs.map((item) => { const short = missing(shop, item); return <div key={item.id} className="ws-draw" style={tint(ELEMENT_COLOR[item.element])}><button type="button" onClick={() => unroll(item.id)}><i style={{ backgroundImage: swatches[item.body] }} /><span>{ELEMENT_NAME[item.element]}の{BODY_NAME[item.body]}人形</span><small>{RUNE_NAME[item.rune]}<b data-short={short || undefined}>{short ? MISSING[short] : '作れる'}</b></small></button><button type="button" aria-label="この設計を消す" data-sure={dropping === item.id || undefined} onClick={() => { sound.tap(); if (dropping === item.id) commit(dropDesign(shopRef.current, item.id)); else setDropping(item.id); }}>{dropping === item.id ? '消す' : '×'}</button></div>; })}</div>
      : <p className="ws-empty">まだ無い。気に入ったゴーレムの設計を残すと、ここから同じ形をまた作れる。けれど、同じゴーレムは二度と生まれない。</p>}
    {shop.found.includes('draft') && <p className="ws-ask ws-draft"><b>失われた設計図</b>今の工房の技術では作れない</p>}
  </>;
  const yardPanel = <>
    <div className="ws-slots">{Array.from({ length: MAX_GOLEMS }, (_, i) => { const item = shop.golems[i]; if (!item) return <span key={i} className="ws-slot" />; const inside = heartOf(shop, item); const out = item.id === shop.away?.id; const fn = out ? abroad?.fn ?? 0 : conditionOf(item, now); const share = (fn / fullOf(item)) * 100; return <button key={item.id} type="button" className="ws-slot" style={tint(inside ? hueOf(inside) : '#8d7a5c')} aria-pressed={item.id === golem?.id} disabled={out || item.id === plan.of} aria-label={`${golemName(item, inside)}を選ぶ`} onClick={() => choose(item.id)}><b data-long={[...(inside?.name ?? '')].length > 3 || undefined}>{inside?.name ?? `${!inside ? '－' : inside.first ? '始' : ELEMENT_NAME[inside.element]}${BODY_NAME[item.body]}`}</b><i data-low={fn < 40 || undefined}><u style={{ width: `${share}%` }} /></i><small>{out ? '遠征中' : item.mend ? '修理中' : item.id === plan.of ? '作業台' : inside ? `${Math.round(fn)}%` : '空の体'}</small></button>; })}</div>
    {golem ? <><p className="ws-who"><strong>{golemName(golem, heartOf(shop, golem))}</strong>{golemGifts.map((gift) => <em key={gift}>{giftName(gift)}</em>)}</p>
      <div className="ws-works"><button type="button" disabled={mendCost(shop, golem) < 1} data-hint={(golem.fn < 60 && mendCost(shop, golem) > 0 && !knows('mend')) || undefined} onClick={() => fix(golem)}>修理<small>{golem.mend ? 'あと' + Math.max(1, Math.ceil((golem.mend.end - now) / 1000)) + '秒' : golem.fn >= fullOf(golem) ? '傷なし' : mendCost(shop, golem) ? `${BODY_NAME[golem.body]} −${mendCost(shop, golem)}` : `${BODY_NAME[golem.body]}がない`}</small></button><button type="button" data-hint={(golem.fn >= 60 && !golem.gains?.length && !!inner?.tale && !knows('grow') && !stunted(shop, golem.id, 'load')) || undefined} onClick={() => go('grow')}>強化<small>{golem.gains?.length ?? 0}/{MAX_GAINS}</small></button><button type="button" disabled={!!golem.mend} onClick={() => alter(golem)}>組み替え<small>{inner ? '作業台へ' : '心臓を入れる'}</small></button><button type="button" onClick={() => go('tale')}>{inner ? '記録' : '解体'}<small>{inner ? `探索 ${inner.tale?.trips ?? 0}回` : `${BODY_NAME[golem.body]} +${BODY_BACK}`}</small></button></div></>
      : <p className="ws-empty">{shop.away ? 'ほかには誰もいない。遠征の間に次の一体を作れる。' : 'まだ誰もいない。組み立てて目覚めさせると、ここに並ぶ。'}</p>}
  </>;
  const taken = golem?.gains?.length ?? 0; const stunt = golem && boost ? stunted(shop, golem.id, boost, ground) : undefined; const grounds = golem ? groundsFor(shop, golem) : [];
  const growPanel = golem && <>
    <p className="ws-who"><strong>{golemName(golem, inner)}</strong><span>強化 {taken}/{MAX_GAINS}</span></p>
    <div className="ws-works">{BOOSTS.map((kind) => { const by = inner ? gainOf(inner, kind) : 0; const now = { load: `荷 ${stats.work}→${stats.work + by}`, full: `${fullOf(golem)}→${fullOf(golem) + by}%`, pace: `速 ${stats.mobility}→${stats.mobility + by}`, adapt: `傷み −${by}%` }[kind]; return <button key={kind} type="button" aria-pressed={boost === kind} disabled={!inner || taken >= MAX_GAINS || (kind === 'adapt' && !grounds.length)} onClick={() => { sound.tap(); setBoost(kind); setGround(undefined); }}><span>{BOOST_NAME[kind]}{inner && <mark data-bent={bentOf(inner, kind)}>{MARK[bentOf(inner, kind)]}</mark>}</span><small>{inner && taken < MAX_GAINS ? now : '－'}</small></button>; })}</div>
    {boost === 'adapt' && <div className="ws-grounds">{grounds.map((id) => <button key={id} type="button" aria-pressed={ground === id} onClick={() => { sound.tap(); setGround(id); }}>{placeName(shop, id)}</button>)}</div>}
    <p className="ws-ask">{taken >= MAX_GAINS ? 'このゴーレムは限界まで育った' : boost ? <><b data-short={stunt === 'body' || undefined}>{BODY_NAME[golem.body]} {growCost(golem)}</b> を使う。{boost === 'adapt' ? '選んだ場所でだけ効き、' : '一度施すと、'}元に戻せない</> : inner ? '伸び方は心臓で決まり、強化は体に残る' : '心臓の無い体は強化できない'}</p>
  </>;
  const talePanel = golem && <>
    <div className="ws-title"><strong className="ws-name">{golemName(golem, inner)}</strong>{inner && <button type="button" data-hint={(!knows('name') && !inner.name) || undefined} onClick={() => { sound.tap(); setNaming({ id: inner.id, text: inner.name ?? '' }); }}>名付ける</button>}</div>
    {inner ? <Tale of={livesOf(shop).find((life) => life.id === inner.id)!} gifts={golemGifts} /> : <p className="ws-ask">心臓の無い、空の体{taken ? `。強化 ${taken}/${MAX_GAINS}` : ''}</p>}
    <Frame of={golem} form={golem.cast?.form} heart={inner} />
    <div className="ws-works ws-works--two"><button type="button" disabled={!inner || inner.first || !!designOf(shop, golem) || shop.designs.length >= MAX_DESIGNS} onClick={() => keep(golem)}>設計を残す<small>{inner?.first ? 'この心臓は二度と作れない' : designOf(shop, golem) ? '残してある' : '同じ形をまた作れる'}</small></button><button type="button" data-sure={sure || undefined} onClick={() => undo(golem)}>{sure ? '本当に解体する？' : '解体'}<small>{sure && taken ? '強化は体と共に消える' : `${BODY_NAME[golem.body]} +${BODY_BACK}${inner ? '・心臓は残る' : ''}`}</small></button></div>
  </>;
  const gifted = Object.keys(GIFTS) as TraitType[]; const known = leaf && shop.seen.includes(leaf as TraitType); const everyone = book === 'tales' ? livesOf(shop) : []; const page = everyone.find((life) => life.id === leaf); const docs = DOC_IDS.filter((id) => id === 'will' || shop.found.includes(id)); const unread = docs.some((id) => !knows(`read:${id}`));
  const bookPanel = book === 'gifts' ? <>
    <div className="ws-places">{gifted.map((id) => <button key={id} type="button" className="ws-place" aria-pressed={leaf === id} data-locked={!shop.seen.includes(id) || undefined} onClick={() => { sound.tap(); setLeaf(id); }}><span>{giftName(id)}</span><small>{shop.seen.includes(id) ? '宿した' : 'まだ宿していない'}</small></button>)}</div>
    <p className="ws-ask ws-leaf">{leaf && GIFTS[leaf as TraitType] ? known ? <><span>{GIFTS[leaf as TraitType].description.split('。')[0]}</span><b>{SITES[opens([leaf])[0]].recipe}</b></> : <span>まだ宿していない。師の道しるべに手がかりがあるかもしれない</span> : `宿した特性 ${shop.seen.length}/${gifted.length}`}</p>
  </> : book === 'docs' ? leaf && isDoc(leaf) ? <Doc id={leaf} /> : <>
    <div className="ws-places ws-places--docs">{docs.map((id) => <button key={id} type="button" className="ws-place" data-hint={!knows(`read:${id}`) || undefined} onClick={() => { sound.tap(); setLeaf(id); commit(learn(shopRef.current, `read:${id}`)); }}><span>{DOCS[id].title}</span></button>)}</div>
  </> : page ? <><strong className="ws-name">{page.name}</strong><Tale of={page} /></> : leaf === RESTART ? <div className="ws-omen ws-saying" data-end><strong>最初から始める？</strong><span>ゴーレム{shop.golems.length}体、心臓{shop.hearts.length}個、素材、</span><span>記録、文書、地図を手放す。</span>{(() => { const kept = keptNext(); return kept === 'this' ? <><small>今の工房は控えに残り、後で戻れる</small>{left && <small data-loss>前の控えは消える</small>}</> : kept === 'other' ? <><small>控えには、前の工房がそのまま残る</small><small data-loss>今の工房は消え、名付けた者にも会えない</small></> : <small data-loss>名付けた者たちにも、もう会えない</small>; })()}</div> : leaf === RETURN && left ? <div className="ws-omen ws-saying"><strong>控えの工房へ戻る？</strong><span>ゴーレム{left.golems.length}体、心臓{left.hearts.length}個、遠征{left.trips}回</span>{left.hearts.some((item) => item.name) && <span>{left.hearts.flatMap((item) => item.name ?? []).slice(0, 3).join('、')}{left.hearts.filter((item) => item.name).length > 3 ? 'たち' : ''}が待っている</span>}<small>今の工房は、代わりに控えに残る</small></div> : <>
    {everyone.length ? <div className="ws-draws ws-draws--tales">{everyone.map((item) => <button key={item.id} type="button" data-gone={item.state === 'lost' || item.state === 'gone' || undefined} style={tint(item.heart ? hueOf(item.heart) : item.element ? ELEMENT_COLOR[item.element] : '#8d7a5c')} onClick={() => { sound.tap(); setLeaf(item.id); }}><i style={item.body ? { backgroundImage: swatches[item.body] } : { background: 'var(--c)', borderRadius: '50%' }} /><span>{item.name}</span><small>{item.state === 'here' ? `探索 ${item.tale?.trips ?? 0}回` : item.state === 'shelf' ? '体を待っている' : item.end?.startsWith('心臓を') || !item.body ? item.end : `帰らず・探索 ${item.tale?.trips ?? 0}回`}</small></button>)}</div> : <p className="ws-empty">まだ誰もいない</p>}
    <div className="ws-ends">{left && <button type="button" className="ws-restart" onClick={() => { sound.tap(); setLeaf(RETURN); }}>控えの工房へ戻る</button>}<button type="button" className="ws-restart" onClick={() => { sound.tap(); setLeaf(RESTART); }}>最初から始める</button></div>
  </>;
  // What is known of the place pointed at on the map: its legend as it was found, never what to build.
  const canEnter = (id: PlaceId) => (SITES[id].sealed ? shop.places.includes(id) : !SITES[id].key) || golemGifts.includes(SITES[id].key!); const legends = asked ? told(shop, asked) : []; const mapped = !!asked && shop.reached.includes(asked);
  const goPanel = <div className="ws-omen ws-saying">{asked ? <><strong>{placeName(shop, asked)}</strong>{legends.flatMap((id) => DOCS[id].lines).map((line) => <p key={line}><Line text={line} /></p>)}
    {legends.length ? legends.length < legendsOf(asked).length && <small>残りの断片は、まだ見つかっていない</small> : SITES[asked].sealed ? canEnter(asked) ? <span>解けた扉の下に、道が続いている。</span> : <><span>雲の上、火の河、毒の沼。</span><span>五つの封印の、さらに奥だ。</span><small>師の遺言より</small></> : mapped ? <span>「{giftName(SITES[asked].key!)}」を宿した体だけが入れる</span> : <span>「{giftName(SITES[asked].key!)}」を宿した体が、道を感じ取った。</span>}</>
    : <><strong>どこを探索する？</strong>{shop.reached.length < PLACES.length && <small>空白の先は、まだ誰も知らない</small>}</>}</div>;
  // Told before it sets out, as an observation: what to do about it is for the player to find.
  const orderPanel = <>
    <strong className="ws-name">{placeName(shop, orders.place)}</strong>
    {/* What a place holds is only known once someone has been there; its dangers are told beforehand. */}
    {!shop.reached.includes(orders.place) ? <p className="ws-loot"><span>何が採れるかは、着くまで分からない</span></p> : <p className="ws-loot">{site.ores.filter((ore) => ore !== 'core' && ore !== 'rune').map((ore) => ORE_NAME[ore]).join('・')}<span>{[...Object.keys(site.cores).map((id) => `${ELEMENT_NAME[id as Element]}の核`), ...(site.ores.includes('rune') && orders.layer === 1 ? [] : Object.keys(site.runes).length === RUNES.length ? ['4種のルーン'] : Object.keys(site.runes).map((id) => `${RUNE_NAME[id as keyof typeof RUNE_NAME]}ルーン`))].join('・')}{orders.layer < 3 ? '（奥ほど多い）' : ''}</span></p>}
    <div className="ws-tray ws-tray--orders">{LAYER_IDS.map((layer) => <button key={layer} type="button" className="ws-dest" aria-pressed={orders.layer === layer} onClick={() => order({ layer })}><span>{LAYERS[layer].name}{shop.spots[orders.place].wrecks.some((wreck) => layerOf(wreck.x) === layer) && <mark>残骸</mark>}</span><small>{site.dangers[layer].length ? site.dangers[layer].map((danger) => (!passed(danger, layer) ? <b key={danger}>{danger}</b> : danger === FOES.engine.name && stilled(shop, orders.place) ? <span key={danger}>停止した魔導機</span> : <s key={danger}>{danger}</s>)) : '安全'}</small></button>)}</div>
    {orders.place === ROOM.place && orders.layer === 3 && roomFound(shop) && !firstTaken(shop) && <p className="ws-omen ws-last"><b>最深部の部屋が見つかっている</b>最初に歩いた者が、眠っているはずだ</p>}
    {omensOf(orders.place, orders.layer).map((omen) => <p key={omen.name} className="ws-omen"><b>{omen.name}を観測。</b>{omen.says}</p>)}
    {orders.layer > 1 ? <label className="ws-keep"><span>荷が満ちるか、回収機能が <b>{orders.keep}%</b> を割ったら戻れ</span><input type="range" min={10} max={80} step={5} value={orders.keep} onChange={(e) => commit({ ...shopRef.current, orders: { ...orders, keep: Number(e.target.value) } })} aria-label="引き返す回収機能の割合" /></label> : <p className="ws-ask">浅層なら、傷んでいても必ず帰ってくる</p>}
  </>;

  const whole = abroad?.made?.full ?? 100; const deepest = trip ? LAYERS[layerOf(trip.x)].name : ''; const where = scene === 'mirror' && shop.away ? SITES[shop.away.place].name : scene === 'hall' && !(mode === 'go' && origin !== 'hall') ? '待機場所' : '工房';

  return <div className="ws" ref={rootRef}>
    <canvas ref={canvasRef} className="ws-canvas" aria-label={inHall ? '待機場所のゴーレムたち。触れると選べる' : '作業台のゴーレム。なぞると回る'} />
    {mode === 'go' && golem && !mirror && !reportOpen && <MapView shop={shop} asked={asked} bloom={bloom} canEnter={canEnter} onPick={(id) => { if (shop.reached.includes(id) && canEnter(id)) { order({ place: id }); setMode('order'); } else { sound.wake(); sound.tap(); setAsked(asked === id ? undefined : id); const read = told(shop, id).map((legend) => `read:${legend}`).filter((key) => !knows(key)); if (read.length) commit(read.reduce(learn, shopRef.current)); } }} />}
    <div key={where} className="ws-veil" aria-hidden><b>{where}</b></div>
    <header className="ws-top" ref={topRef}>
      <h1 className="ws-where">{where}{scene === 'mirror' && <small>{deepest}</small>}</h1>
      {!mirror && (!inHall || golem) && mode !== 'go' && <dl className="ws-stats">{([['力', stats.power], ['守', stats.armor], ['速', stats.mobility], ['荷', stats.work]] as const).map(([name, value]) => <div key={name}><dt>{name}</dt><dd><i style={{ width: `${Math.min(100, (value / 16) * 100)}%` }} /></dd></div>)}</dl>}
      {mirror && trip && <div className="ws-stats ws-gauges"><div><span>荷</span><i><b style={{ width: `${(weightOf(trip.cargo) / capacityOf(statsOf(abroad!))) * 100}%` }} /></i></div><div data-low={abroad!.fn < abroad!.orders.keep || undefined}><span>回収機能</span><i><b style={{ width: `${(abroad!.fn / whole) * 100}%` }} />{abroad!.orders.keep > 0 && <u style={{ left: `${(abroad!.orders.keep / whole) * 100}%` }} />}</i></div></div>}
      {(mode === 'go' || mode === 'order') && golem && !shop.away && !reportOpen && (origin === 'shop' || able(shop).some((item) => item.id !== golem.id)) && <button type="button" className="ws-mini ws-goer" disabled={!able(shop).some((item) => item.id !== golem.id)} aria-label={`行く者は${inner ? inner.name ?? kindName(golem, inner) : '心臓の無い体'}。触れると替わる`} onClick={() => { sound.tap(); const ones = able(shop); setChosen(ones[(ones.findIndex((item) => item.id === golem.id) + 1) % ones.length].id); }}><b>{inner ? inner.name ?? kindName(golem, inner) : '心臓なし'}</b>{able(shop).some((item) => item.id !== golem.id) && <small>替える</small>}</button>}
      {trip && <button type="button" className="ws-mini ws-eye" data-fight={rival ? true : undefined} data-low={abroad!.fn < abroad!.orders.keep || undefined} onClick={() => { sound.tap(); setMirror(!mirror); }} aria-label={mirror ? '鏡を閉じる' : '遠見の鏡で見る'}><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" /><circle cx="20" cy="20" r="17" pathLength={100} strokeDasharray={`${(abroad!.fn / whole) * 100} 100`} className="ws-ring" /></svg><b>鏡</b></button>}
      {report && !reading && !trip && <button type="button" className="ws-mini ws-back" data-lost={report.lost || undefined} onClick={() => { sound.tap(); setReading(true); }}>{report.lost ? '未帰還' : '帰還'}</button>}
      {scene === 'shop' && !shop.fresh && !reportOpen && (knows('wake') || left) && <button type="button" className="ws-mini ws-book" aria-pressed={!!book} data-hint={(!book && unread) || undefined} disabled={busy} onClick={() => { sound.wake(); sound.tap(); setPick(undefined); setLeaf(undefined); setBook(book ? undefined : unread ? 'docs' : 'gifts'); }}>図鑑</button>}
      <button type="button" className="ws-mini" aria-label={on ? '音を消す' : '音を出す'} data-off={!on || undefined} onClick={() => { sound.wake(); setOn(sound.toggle()); }}>♪</button>
    </header>
    {reportOpen && report.unsealed && <div className="ws-veil ws-chapter" aria-hidden><b><small>第二章</small>封印の奥</b></div>}
    {mirror && rival && <div className="ws-foe"><b>{FOES[rival.kind].name}</b><i><b style={{ width: `${(rival.hp / FOES[rival.kind].hp) * 100}%` }} /></i></div>}

    {!knows('will') && <section className="ws-letter" aria-label={DOCS.will.title}><div className="ws-leafpaper"><Paper /><h2>{DOCS.will.title}</h2>{DOCS.will.lines.map((line, i) => <p key={line} style={{ animationDelay: `${0.35 + i * 0.4}s` }}><Line text={line} /></p>)}</div>
      <nav className="ws-nav ws-nav--one"><button type="button" className="ws-main" onClick={() => { sound.wake(); sound.seat(); commit(learn(learn(shopRef.current, 'will'), 'read:will')); }}>工房を受け継ぐ</button></nav></section>}
    {/* Not a form: a sandboxed frame may refuse to submit one. Enter that only settles a kana conversion is left alone. */}
    {naming && <div className="ws-naming"><input onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) christen(); }} autoFocus value={naming.text} maxLength={NAME_MAX} placeholder={(() => { const own = shop.hearts.find((item) => item.id === naming.id); const holder = own && holderOf(shop, own.id); return !own ? '' : holder ? kindName(holder, own) : heartName(own); })()} aria-label="ゴーレムの名前" enterKeyHint="done" autoComplete="off" onChange={(event) => setNaming({ ...naming, text: event.target.value })} /><button type="button" onClick={christen}>決める</button></div>}
    <div className="ws-bench" ref={benchRef} data-arriving={arriving || undefined}>
      {mirror && trip?.hearts?.includes(FIRST_ID) ? <p className="ws-sign">{FIRST_NAME}の心臓を、抱き上げた</p> : mirror && trip?.relics?.length ? <p key={trip.relics.length} className="ws-sign">{DOCS[trip.relics[trip.relics.length - 1] as DocId]?.news}</p> : null}
      {mirror ? null : reportOpen ? <Report report={report} /> : book && !inHall ? bookPanel : mode === 'heart' ? heartPanel : mode === 'build' ? (shop.fresh ? freshPanel : drawings ? drawingPanel : buildPanel) : mode === 'go' && golem ? goPanel : mode === 'order' && golem ? orderPanel : mode === 'grow' && golem ? growPanel : mode === 'tale' && golem ? talePanel : yardPanel}
      {mirror ? <nav className="ws-nav ws-nav--mirror"><button type="button" disabled={trip?.dir === -1} onClick={() => { sound.tap(); commit(recall(shopRef.current)); }}>{trip?.dir === -1 ? '帰路' : '呼び戻す'}</button><button type="button" className="ws-main" onClick={() => { sound.tap(); setMirror(false); }}>鏡を閉じる</button></nav>
        : reportOpen ? <nav className="ws-nav ws-nav--two">{((inHall ? [['heart', '工房へ'], ['yard', '閉じる']] : [[mode, '閉じる'], ['yard', '待機場所へ']]) as Array<[Mode, string]>).map(([id, label]) => <button key={id} type="button" className="ws-main" onClick={() => { go(id); commit({ ...shopRef.current, report: undefined }); }}>{label}</button>)}</nav>
        : book === 'tales' && !inHall && leaf === RESTART ? <nav className="ws-nav ws-nav--two"><button type="button" data-sure onClick={() => { sound.wake(); sound.shatter(); onRestart(); }}>最初から始める</button><button type="button" className="ws-main" onClick={() => { sound.tap(); setLeaf(undefined); }}>やめる</button></nav>
        : book === 'tales' && !inHall && leaf === RETURN ? <nav className="ws-nav ws-nav--two"><button type="button" onClick={() => { sound.tap(); setLeaf(undefined); }}>やめる</button><button type="button" className="ws-main" onClick={() => { sound.wake(); sound.seat(); onReturn(); }}>戻る</button></nav>
        : book && !inHall ? <nav className="ws-nav ws-nav--book">{page || (book === 'docs' && leaf) ? <button type="button" onClick={() => { sound.tap(); setLeaf(undefined); }}>一覧へ</button> : ([['gifts', '特性'], ['tales', '記録'], ...(docs.length ? [['docs', '文書']] : [])] as Array<[NonNullable<typeof book>, string]>).map(([id, label]) => <button key={id} type="button" aria-pressed={book === id} data-hint={(id === 'docs' && book !== id && unread) || undefined} onClick={() => { sound.tap(); setLeaf(undefined); setBook(id); }}>{label}</button>)}<button type="button" onClick={() => { sound.tap(); setBook(undefined); }}>閉じる</button></nav>
        : mode === 'grow' && golem ? <nav className="ws-nav ws-nav--mirror"><button type="button" onClick={() => go('yard')}>戻る</button><button type="button" className="ws-main" disabled={!boost || !!stunt || taken >= MAX_GAINS} onClick={() => strengthen(golem)}>{boost && stunt ? STUNTED[stunt] : '施す'}</button></nav>
        : mode === 'tale' && golem ? <nav className="ws-nav ws-nav--one"><button type="button" onClick={() => go('yard')}>戻る</button></nav>
        : mode === 'go' && golem ? <nav className="ws-nav ws-nav--mirror"><button type="button" onClick={() => go(origin === 'shop' ? bench() : 'yard')}>戻る</button><button type="button" className="ws-main" disabled={!asked || !canEnter(asked)} onClick={() => { order({ place: asked! }); setMode('order'); }}>{!asked ? '行き先を選ぶ' : canEnter(asked) ? 'ここを目指す' : SITES[asked].sealed ? '道はまだ見えない' : 'この体では辿り着けない'}</button></nav>
        : mode === 'order' && golem ? <nav className="ws-nav ws-nav--mirror"><button type="button" onClick={() => go('go')}>戻る</button><button type="button" className="ws-main" disabled={!!bar} data-hint={(!bar && !knows('send')) || undefined} onClick={depart}>{bar ? BARRED[bar] : '送り出す'}</button></nav>
        : inHall ? <nav className="ws-nav ws-nav--mirror"><button type="button" data-hint={(!golem && !shop.away) || undefined} onClick={() => go(plan.heart ? 'build' : 'heart')}>工房へ</button><button type="button" className="ws-main" disabled={!golem} data-hint={(golem && (!knows('send') || newsOnMap(shop).length > 0)) || undefined} onClick={() => go('go')}>探索</button></nav>
        : mode === 'build' && drawings && !shop.fresh ? <nav className="ws-nav ws-nav--one"><button type="button" onClick={() => { sound.tap(); setDrawings(false); }}>戻る</button></nav>
        : <nav className={`ws-nav${shop.fresh && mode === 'build' ? ' ws-nav--fresh' : ''}`}>
          {/* Only the side of the workshop one is not at; the panel above says which one this is. */}
          <button type="button" disabled={busy} onClick={() => go(mode === 'heart' ? 'build' : 'heart')}>{mode === 'heart' ? '組立' : '心臓'}</button>
          <button type="button" className="ws-move" disabled={busy} onClick={() => go('yard')}>待機場所へ</button>
          {!(shop.fresh && mode === 'build') && <button type="button" disabled={busy || !setOut(shop)} data-hint={(!busy && !!able(shop).length && (!knows('send') || newsOnMap(shop).length > 0)) || undefined} onClick={leave}>探索</button>}
          {mode === 'heart' ? <button type="button" className="ws-main" disabled={busy || !picked || isAway(picked.id) || picked.id === plan.heart} data-hint={(picked && !knows('mount')) || undefined} onClick={() => picked && fit(picked)}>搭載する</button>
            : shop.fresh ? <button type="button" className="ws-main" disabled={busy} data-hint={!knows('send') || undefined} onClick={leave}>探索</button>
            : <button type="button" className="ws-main" disabled={!!lack || busy} data-hint={(!lack && !busy && !knows('wake')) || undefined} onClick={wake}>{lack ? LACK[lack] : '目覚め'}</button>}
        </nav>}
    </div>
  </div>;
};
