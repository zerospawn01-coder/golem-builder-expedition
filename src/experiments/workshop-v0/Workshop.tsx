import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './workshop.css';
import { surfaceOf } from './golem3d';
import { BODIES, BODY_NAME, ELEMENTS, ELEMENT_COLOR, ELEMENT_NAME, FLAWS, RUNES, RUNE_NAME, TRAITS, giftName, golemName, heartName, levelName, looksOf, statsFor, type Element, type Golem, type Heart, type Mat, type Plan } from './model';
import { FOES, LAYERS, ORE_NAME, capacityOf, statsOf, weightOf, type Layer, type Ore, type SimEvent } from '../live-expedition-v0/sim';
import { PLACES, SITES, type PlaceId } from './places';
import { BODY_BACK, HEART_BACK, HEART_COST, MAX_GOLEMS, SEALS, awaken, barred, bill, breakUp, canForge, clearPlan, conditionOf, foesAt, forge, giftsIn, golemOf, heartOf, holderOf, lacks, learn, loadShop, mend, mendCost, mount, progress, rebuild, recall, saveShop, send, setBody, setRune, takeApart, tend, toHall, waiting, type Bar, type Lack, type Shop, type TripReport } from './shop';
import { FIGURE } from './sigil';
import { sound } from './sound';
import { Stage, type Away } from './stage';

type Mode = 'heart' | 'build' | 'yard' | 'go';
const LAYER_IDS: Layer[] = [1, 2, 3]; const ORES: Ore[] = ['clay', 'wood', 'stone', 'iron', 'crystal'];
const ORE_DOT: Record<Ore, string> = { wood: '#b0834c', stone: '#a39e94', iron: '#8fa3b8', crystal: '#7fd0ff', clay: '#c07a55' };
const WHY = { LOAD: '荷が満ちて戻った', WORN: '回収機能が限界を割って戻った', EMPTY: '掘る物が尽きて戻った', RECALL: '呼び戻した' } as const;
const LACK: Record<Lack, string> = { heart: '目覚め', body: '素材不足', rune: 'ルーン不足', room: '満員' };
const BARRED: Record<Bar, string> = { away: '遠征中', heart: '心臓がない', mending: '修理中', key: '入れない', worn: '修理が要る' };
const tint = (color: string) => ({ '--c': color } as React.CSSProperties);
const buildOf = (shop: Shop, plan: Plan) => looksOf(plan.body, plan.rune, heartOf(shop, plan));
/** What the bench shows: the golem that has just woken, or the plan. */
const onWheel = (shop: Shop): Plan => golemOf(shop, shop.fresh) ?? shop.plan;
const layerOf = (x: number): Layer => (x < LAYERS[2].from ? 1 : x < LAYERS[3].from ? 2 : 3);
const abroadOf = (shop: Shop): Away | undefined => { const { away } = shop; const golem = golemOf(shop, away?.id); return away && golem ? { id: golem.id + golem.heart, place: away.place, build: buildOf(shop, golem), world: away.world } : undefined; };

const HeartCard: React.FC<{ heart: Heart; note?: string; onBreak?: () => void }> = ({ heart, note, onBreak }) => <section className="ws-heart" style={tint(ELEMENT_COLOR[heart.element])}>
  <header><strong>{heartName(heart)}</strong><em>{note ?? (heart.runs ? `${heart.runs}度帰還` : '')}</em>{onBreak && <button type="button" onClick={onBreak}>分解（核+{HEART_BACK}）</button>}</header>
  <dl>{([['攻撃力', heart.output], ['安定性', heart.stability]] as const).map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{levelName(value)}</dd><i><b style={{ width: `${value}%` }} /></i></div>)}</dl>
  <ul><li><b>{TRAITS[heart.trait].name}</b><span>{TRAITS[heart.trait].note}</span></li><li><b>{FLAWS[heart.flaw].name}</b><span>{FLAWS[heart.flaw].note}</span></li></ul>
</section>;

/** What it achieved, then what went wrong: the two things the next making starts from. */
const Report: React.FC<{ report: TripReport }> = ({ report }) => {
  const got = [...ORES.map((ore) => [ORE_NAME[ore], report.cargo.filter((item) => item === ore).length, ORE_DOT[ore]] as const), ...ELEMENTS.map((id) => [`${ELEMENT_NAME[id]}の核`, report.found[id], ELEMENT_COLOR[id]] as const), ...RUNES.map((id) => [`${RUNE_NAME[id]}ルーン`, report.runes[id], '#6ff0d8'] as const)].filter(([, count]) => count); const { toll } = report;
  const harm = ([['敵に打たれた', (report.foes ?? []).reduce((sum, foe) => sum + foe.hits, 0), toll.foe ?? 0], ['魔力嵐の重さに傷んだ', 0, toll.kneel], ['木の根に足を取られた', 0, toll.snag ?? 0], ['灼熱の回廊で焼けた', 0, toll.ember ?? 0], ['落石に打たれた', toll.rockHits, toll.rock], ['働いて擦り減った', 0, toll.wear], ['熱で傷んだ', 0, toll.heat ?? 0]] as const).filter(([, , amount]) => amount >= 1).sort((a, b) => b[2] - a[2]).slice(0, 3);
  return <div className="ws-report" data-lost={report.lost || undefined}>
    <strong>{report.name}{report.lost ? 'は帰らなかった' : 'が帰った'}</strong>
    <span>{SITES[report.place].name}{report.lost ? `の${LAYERS[layerOf(report.x)].name}で崩れた。心臓と荷は残骸の中にある` : `・${report.reason ? WHY[report.reason] : ''}・${Math.round(report.time ?? 0)}秒`}</span>
    {!report.lost && <span className="ws-haul">{got.length ? got.map(([name, count, color]) => <b key={name}><i style={{ background: color }} />{name} {count}</b>) : '手ぶら'}</span>}
    {(!!report.foes?.length || report.opened || !!report.rescued.length) && <span className="ws-fought">{report.rescued.map((heart) => <b key={heart.id} data-won>{heartName(heart)}を取り戻した</b>)}{report.opened && <b data-won>瓦礫を砕いて道を開いた</b>}{report.foes?.map((foe) => <b key={foe.x} data-won={foe.hp <= 0 || undefined}>{FOES[foe.kind].name}{foe.hp <= 0 ? `を${foe.blows}撃で倒した` : 'に敵わなかった'}</b>)}</span>}
    {harm.map(([name, hits, amount]) => <span key={name} className="ws-cause"><span>{name}{hits ? ` ${hits}度` : ''}</span><i><b style={{ width: `${Math.min(100, amount)}%` }} /></i></span>)}
  </div>;
};

export default function Workshop() {
  const canvasRef = useRef<HTMLCanvasElement>(null); const benchRef = useRef<HTMLDivElement>(null); const stageRef = useRef<Stage | null>(null);
  const [shop, setShop] = useState<Shop>(() => tend(loadShop(), Date.now())); const shopRef = useRef(shop); const [mode, setMode] = useState<Mode>(shop.golems.length && !shop.fresh ? 'yard' : 'heart'); const [pick, setPick] = useState<string>(); const [chosen, setChosen] = useState<string>(); const [asked, setAsked] = useState<PlaceId>(); const [news, setNews] = useState<PlaceId[]>([]);
  const [busy, setBusy] = useState(false); const [mirror, setMirror] = useState(false); const mirrorRef = useRef(mirror); mirrorRef.current = mirror; const [reading, setReading] = useState(false); const [sure, setSure] = useState(false); const [on, setOn] = useState(true); const [broken, setBroken] = useState(false); const [now, setNow] = useState(Date.now);

  const commit = useCallback((next: Shop) => { shopRef.current = next; setShop(next); saveShop(next); const plan = onWheel(next); stageRef.current?.sync(buildOf(next, plan), !!next.fresh, statsFor(plan.body, plan.rune, heartOf(next, plan)).power); }, []);
  const choose = useCallback((id: string) => { sound.wake(); sound.tap(); setChosen(id); setSure(false); setReading(false); setAsked(undefined); }, []);
  useEffect(() => {
    let stage: Stage; const { current } = shopRef; const plan = onWheel(current);
    try { stage = new Stage(canvasRef.current!, { pick: choose, woke: () => { const before = shopRef.current; const next = awaken(learn(before, 'wake')); setBusy(false); setNews(next.places.filter((id) => !before.places.includes(id))); if (next.places.length > before.places.length) sound.bell('regen', 1); commit(next); } }); } catch { setBroken(true); return undefined; }
    stage.setBench(buildOf(current, plan), !!current.fresh, statsFor(plan.body, plan.rune, heartOf(current, plan)).power); stageRef.current = stage; if ((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV) (window as unknown as { __stage: Stage }).__stage = stage;
    return () => { stage.dispose(); stageRef.current = null; };
  }, [commit, choose]);
  useEffect(() => { const el = benchRef.current; if (!el) return undefined; const measure = () => { const side = window.matchMedia('(orientation: landscape) and (max-height: 560px)').matches; stageRef.current?.setInset(side ? 0 : el.offsetHeight, side ? el.offsetWidth : 0); }; const watch = new ResizeObserver(measure); watch.observe(el); measure(); return () => watch.disconnect(); }, []);

  const hall = waiting(shop); const golem = hall.find((item) => item.id === chosen) ?? hall[0]; const wheel = onWheel(shop); const inHall = mode === 'yard' || mode === 'go'; const { orders, report, plan } = shop; const heart = heartOf(shop, wheel); const subject = inHall && golem ? golem : wheel; const stats = statsFor(subject.body, subject.rune, heartOf(shop, subject));
  const mending = shop.golems.some((item) => item.mend); const guests = hall.map((item) => ({ id: item.id, slot: shop.golems.indexOf(item), build: buildOf(shop, item), alive: !!heartOf(shop, item), fn: Math.round(conditionOf(item, now) / 5) / 20, mending: !!item.mend })); const guestKey = JSON.stringify(guests);
  useEffect(() => { stageRef.current?.setYard(guests, golem?.id, mode === 'go'); }, [guestKey, golem?.id, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { stageRef.current?.look2(mirror ? 'mirror' : inHall ? 'yard' : 'bench'); }, [mirror, inHall]);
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

  const go = (next: Mode) => { sound.wake(); sound.tap(); setPick(undefined); setReading(false); setSure(false); setAsked(undefined); if (next !== 'build' && shopRef.current.fresh) { setChosen(shopRef.current.fresh); setNews([]); commit(toHall(shopRef.current)); } if (next === 'go' && golem && barred({ ...shopRef.current, away: undefined }, golem.id) === 'key') commit({ ...shopRef.current, orders: { ...shopRef.current.orders, place: 'region_quarry' } }); setMode(next); if (next === 'heart' || next === 'build') stageRef.current?.setMode(next); };
  const make = (element: Element) => { if (busy) return; sound.wake(); const next = forge(learn(shopRef.current, 'forge'), element, Math.floor(Math.random() * 2 ** 31)); const born = next.hearts[next.hearts.length - 1]; if (next.hearts.length === shopRef.current.hearts.length) return; setBusy(true); setPick(undefined); commit(next); stageRef.current?.brew(born, () => { setPick(born.id); setBusy(false); }); };
  const look = (item: Heart) => { sound.tap(); const same = pick === item.id; setPick(same ? undefined : item.id); stageRef.current?.show(same ? undefined : item); };
  const fit = (item: Heart) => { if (busy) return; setMode('build'); setPick(undefined); stageRef.current?.setMode('build'); setBusy(true); stageRef.current?.seat(item, () => { setBusy(false); commit(mount(learn(shopRef.current, 'mount'), item.id)); }); };
  const smash = (item: Heart) => { sound.shatter(); setPick(undefined); stageRef.current?.show(undefined); commit(breakUp(shopRef.current, item.id)); };
  const wake = () => { sound.wake(); setBusy(true); stageRef.current?.wake(); };
  const fix = (item: Golem) => { sound.wake(); sound.place(item.body); setNow(Date.now()); commit(mend(learn(shopRef.current, 'mend'), item.id, Date.now())); };
  const alter = (item: Golem) => { sound.tap(); setNews([]); commit(rebuild(shopRef.current, item.id)); setMode('build'); stageRef.current?.setMode('build'); };
  const undo = (item: Golem) => { if (!sure) { sound.tap(); setSure(true); return; } setSure(false); sound.shatter(); stageRef.current?.crumble(item.id); commit(takeApart(shopRef.current, item.id)); };
  const depart = () => { if (!golem) return; const next = send(learn(shopRef.current, 'send'), golem.id, Date.now()); if (!next.away) return; commit(next); stageRef.current?.follow(abroadOf(next)); setMode('yard'); setMirror(true); sound.bell('speed', 0.9); };
  const order = (next: Partial<Shop['orders']>) => { sound.tap(); commit({ ...shopRef.current, orders: { ...shopRef.current.orders, ...next } }); };
  if (broken) return <div className="ws ws--broken">この端末では立体の工房を表示できません。</div>;

  const shelf = (onPick: (item: Heart) => void, current?: string) => <div className="ws-shelf">{shop.hearts.map((item) => <button key={item.id} type="button" className="ws-orb" style={tint(ELEMENT_COLOR[item.element])} aria-pressed={current === item.id} data-in={holderOf(shop, item.id) ? true : undefined} disabled={busy || isAway(item.id)} aria-label={`${heartName(item)} 攻撃力${levelName(item.output)} 安定性${levelName(item.stability)}`} onClick={() => onPick(item)}><i /><span>{item.serial}</span><u><b style={{ width: `${item.output}%` }} /><b style={{ width: `${item.stability}%` }} /></u></button>)}</div>;
  const reportOpen = !!report && reading && !mirror; const cost = bill(shop); const lack = lacks(shop); const gifts = heart ? giftsIn(shop, wheel) : []; const bar = golem ? barred(shop, golem.id) : 'heart'; const site = SITES[orders.place]; const golemGifts = golem ? giftsIn(shop, golem) : [];
  const opens = (list: string[]) => PLACES.filter((id) => SITES[id].key && list.includes(SITES[id].key!)); const gist = (item: Heart) => <><b>{TRAITS[item.trait].name}</b><b>{FLAWS[item.flaw].name}</b></>;
  const keepers = foesAt(shop, orders.place); const passed = (danger: string, layer: Layer) => (danger === '瓦礫' ? shop.spots[orders.place].rubble === 0 : keepers.some((foe) => danger.includes(FOES[foe.kind].name) && layerOf(foe.x) === layer) && keepers.filter((foe) => layerOf(foe.x) === layer).every((foe) => foe.hp <= 0));

  const stockTray = <>
    <div className="ws-tray">{BODIES.map((id) => <button key={id} type="button" className="ws-pick" aria-pressed={plan.body === id} disabled={busy} data-short={shop.stock[id] < cost.body || undefined} onClick={() => { sound.wake(); commit(setBody(shopRef.current, id)); }}><i style={{ backgroundImage: swatches[id] }} /><span>{BODY_NAME[id]}</span><small>{shop.stock[id]}</small></button>)}</div>
    <div className="ws-tray">{RUNES.map((id) => <button key={id} type="button" className="ws-pick" aria-pressed={plan.rune === id} disabled={busy} data-short={shop.runes[id] < 1 || undefined} onClick={() => { sound.wake(); sound.bell(id, 0.8); commit(setRune(shopRef.current, id)); }}><svg viewBox="-52 -52 104 104" aria-hidden><path d={FIGURE[id].map(([x, y], i) => `${i ? 'L' : 'M'}${(x * 40).toFixed(1)} ${(y * 40).toFixed(1)}`).join('')} /></svg><span>{RUNE_NAME[id]}</span><small>{shop.runes[id]}</small></button>)}</div>
  </>;
  const heartPanel = <>
    {shop.hearts.length > 0 && shelf(look, pick)}
    {picked ? <HeartCard heart={picked} note={holderOf(shop, picked.id) ? '搭載中' : undefined} onBreak={holderOf(shop, picked.id) ? undefined : () => smash(picked)} /> : !knows('forge') && <p className="ws-empty">核{HEART_COST}つから心臓を1つ作る。同じ核でも、同じ物は二つとできない。</p>}
    <div className="ws-tray">{ELEMENTS.map((id) => <button key={id} type="button" className="ws-pick ws-element" style={tint(ELEMENT_COLOR[id])} data-hint={(!knows('forge') && canForge(shop, id)) || undefined} disabled={busy || !canForge(shop, id)} aria-label={`${ELEMENT_NAME[id]}の心臓を作る。核は残り${shop.cores[id]}`} onClick={() => make(id)}><i /><span>{ELEMENT_NAME[id]}</span><small>{shop.cores[id]}</small></button>)}</div>
  </>;
  const freshPanel = <>
    <strong className="ws-name">{golemName(wheel, heart)}</strong>{heart && <p className="ws-gist">{gist(heart)}</p>}
    {news.map((id) => <p key={id} className="ws-news"><b>{SITES[id].name}</b>への道が現れた<small>「{giftName(SITES[id].key!)}」を持つゴーレムだけが入れる</small></p>)}
  </>;
  const buildPanel = <>
    {plan.of && <div className="ws-title"><strong className="ws-name">組み替え中</strong><button type="button" onClick={() => { sound.tap(); setChosen(plan.of); commit(clearPlan(shopRef.current)); setMode('yard'); }}>やめる</button></div>}
    {stockTray}
    {shop.hearts.length ? shelf((item) => { if (item.id === plan.heart) { sound.tap(); commit(mount(shopRef.current, undefined)); } else fit(item); }, plan.heart) : <p className="ws-empty">心臓がまだない</p>}
    <p className="ws-cost">{cost.body + cost.rune > 0 && <span>{cost.body > 0 && <b data-short={lack === 'body' || undefined}>{BODY_NAME[plan.body]} {cost.body}</b>}{cost.rune > 0 && <b data-short={shop.runes[plan.rune] < 1 || undefined}>{RUNE_NAME[plan.rune]}ルーン 1</b>}を使う</span>}{gifts.map((gift) => <em key={gift}>{giftName(gift)}{opens([gift]).map((id) => `：${SITES[id].name}へ`)}</em>)}</p>
  </>;
  const yardPanel = <>
    <div className="ws-slots">{Array.from({ length: MAX_GOLEMS }, (_, i) => { const item = shop.golems[i]; if (!item) return <span key={i} className="ws-slot" />; const inside = heartOf(shop, item); const out = item.id === shop.away?.id; const fn = out ? abroad?.fn ?? 0 : conditionOf(item, now); return <button key={item.id} type="button" className="ws-slot" style={tint(inside ? ELEMENT_COLOR[inside.element] : '#8d7a5c')} aria-pressed={item.id === golem?.id} disabled={out || item.id === plan.of} aria-label={`${golemName(item, inside)}を選ぶ`} onClick={() => choose(item.id)}><b>{inside ? ELEMENT_NAME[inside.element] : '－'}{BODY_NAME[item.body]}</b><i data-low={fn < 40 || undefined}><u style={{ width: `${fn}%` }} /></i><small>{out ? '遠征中' : item.mend ? '修理中' : item.id === plan.of ? '作業台' : inside ? `${Math.round(fn)}%` : '眠り'}</small></button>; })}</div>
    {golem ? <><p className="ws-who"><strong>{golemName(golem, heartOf(shop, golem))}</strong>{golemGifts.map((gift) => <em key={gift}>{giftName(gift)}</em>)}</p>
      <div className="ws-works"><button type="button" disabled={mendCost(shop, golem) < 1} data-hint={(golem.fn < 60 && mendCost(shop, golem) > 0 && !knows('mend')) || undefined} onClick={() => fix(golem)}>修理<small>{golem.mend ? 'あと' + Math.max(1, Math.ceil((golem.mend.end - now) / 1000)) + '秒' : golem.fn >= 100 ? '傷なし' : mendCost(shop, golem) ? `${BODY_NAME[golem.body]} −${mendCost(shop, golem)}` : `${BODY_NAME[golem.body]}がない`}</small></button><button type="button" disabled={!!golem.mend} onClick={() => alter(golem)}>組み替え<small>心臓・ルーン</small></button><button type="button" data-sure={sure || undefined} onClick={() => undo(golem)}>{sure ? '本当に？' : '解体'}<small>{BODY_NAME[golem.body]} +{BODY_BACK}</small></button></div></>
      : <p className="ws-empty">{shop.away ? 'ほかには誰もいない。遠征の間に次の一体を作れる。' : 'まだ誰もいない。組み立てて目覚めさせると、ここに並ぶ。'}</p>}
  </>;
  const lockedAsk = asked && SITES[asked].recipe ? SITES[asked] : undefined;
  const goPanel = <>
    <div className="ws-places">{PLACES.map((id) => { const { key, name, ores } = SITES[id]; const known = shop.places.includes(id); const fits = !key || golemGifts.includes(key); return <button key={id} type="button" className="ws-place" aria-pressed={orders.place === id && fits} data-locked={!fits || undefined} onClick={() => { if (fits) { setAsked(undefined); order({ place: id }); } else { sound.tap(); setAsked(asked === id ? undefined : id); } }}><span>{known ? name : '？？？'}</span><small>{fits ? ores.map((ore) => <i key={ore} style={{ background: ORE_DOT[ore] }} />) : `${giftName(key!)}が要る`}{id === 'region_ruins' && known && <u>封印 {shop.seals}/{SEALS}</u>}</small></button>; })}</div>
    {lockedAsk ? <p className="ws-ask"><b>{giftName(lockedAsk.key!)}</b>は、{lockedAsk.recipe}で宿る</p> : bar === 'key' ? <p className="ws-ask">このゴーレムは{site.name}へ入れない</p> : <p className="ws-loot">{site.ores.map((ore) => ORE_NAME[ore]).join('・')}<span>{[...Object.keys(site.cores).map((id) => `${ELEMENT_NAME[id as Element]}の核`), ...Object.keys(site.runes).map((id) => `${RUNE_NAME[id as keyof typeof RUNE_NAME]}ルーン`)].join('・')}{orders.layer < 3 ? '（奥ほど多い）' : ''}</span></p>}
    <div className="ws-tray ws-tray--orders">{LAYER_IDS.map((layer) => <button key={layer} type="button" className="ws-dest" aria-pressed={orders.layer === layer} onClick={() => order({ layer })}><span>{LAYERS[layer].name}{shop.spots[orders.place].wrecks.some((wreck) => layerOf(wreck.x) === layer) && <mark>残骸</mark>}</span><small>{site.dangers[layer].length ? site.dangers[layer].map((danger) => (passed(danger, layer) ? <s key={danger}>{danger}</s> : <b key={danger}>{danger}</b>)) : '安全'}</small></button>)}</div>
    {orders.layer > 1 ? <label className="ws-keep"><span>荷が満ちるか、回収機能が <b>{orders.keep}%</b> を割ったら戻れ</span><input type="range" min={10} max={80} step={5} value={orders.keep} onChange={(e) => commit({ ...shopRef.current, orders: { ...orders, keep: Number(e.target.value) } })} aria-label="引き返す回収機能の割合" /></label> : <p className="ws-ask">浅層なら、傷んでいても必ず帰ってくる</p>}
  </>;

  return <div className="ws">
    <canvas ref={canvasRef} className="ws-canvas" aria-label={inHall ? '待機場所のゴーレムたち。触れると選べる' : '作業台のゴーレム。なぞると回る'} />
    <header className="ws-top">
      {!mirror && <dl className="ws-stats">{([['力', stats.power], ['守', stats.armor], ['速', stats.mobility], ['荷', stats.work]] as const).map(([name, value]) => <div key={name}><dt>{name}</dt><dd><i style={{ width: `${Math.min(100, (value / 16) * 100)}%` }} /></dd></div>)}</dl>}
      {mirror && trip && <div className="ws-stats ws-gauges"><div><span>荷</span><i><b style={{ width: `${(weightOf(trip.cargo) / capacityOf(statsOf(abroad!))) * 100}%` }} /></i></div><div data-low={abroad!.fn < abroad!.orders.keep || undefined}><span>回収機能</span><i><b style={{ width: `${abroad!.fn}%` }} />{abroad!.orders.keep > 0 && <u style={{ left: `${abroad!.orders.keep}%` }} />}</i></div></div>}
      {trip && <button type="button" className="ws-mini ws-eye" data-fight={rival ? true : undefined} data-low={abroad!.fn < abroad!.orders.keep || undefined} onClick={() => { sound.tap(); setMirror(!mirror); }} aria-label={mirror ? '工房へ戻る' : '遠見の鏡で見る'}><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" /><circle cx="20" cy="20" r="17" pathLength={100} strokeDasharray={`${abroad!.fn} 100`} className="ws-ring" /></svg><b>鏡</b></button>}
      {report && !reading && !trip && <button type="button" className="ws-mini ws-back" data-lost={report.lost || undefined} onClick={() => { sound.tap(); setReading(true); }}>{report.lost ? '未帰還' : '帰還'}</button>}
      <button type="button" className="ws-mini" aria-label={on ? '音を消す' : '音を出す'} data-off={!on || undefined} onClick={() => { sound.wake(); setOn(sound.toggle()); }}>♪</button>
    </header>
    {mirror && rival && <div className="ws-foe"><b>{FOES[rival.kind].name}</b><i><b style={{ width: `${(rival.hp / FOES[rival.kind].hp) * 100}%` }} /></i></div>}

    <div className="ws-bench" ref={benchRef}>
      {mirror ? null : reportOpen ? <Report report={report} /> : mode === 'heart' ? heartPanel : mode === 'build' ? (shop.fresh ? freshPanel : buildPanel) : mode === 'go' && golem ? goPanel : yardPanel}
      {mirror ? <nav className="ws-nav ws-nav--mirror"><button type="button" disabled={trip?.dir === -1} onClick={() => { sound.tap(); commit(recall(shopRef.current)); }}>{trip?.dir === -1 ? '帰路' : '呼び戻す'}</button><button type="button" className="ws-main" onClick={() => { sound.tap(); setMirror(false); }}>工房へ</button></nav>
        : reportOpen ? <nav className="ws-nav ws-nav--two">{([['heart', '心臓を作る'], ['yard', '待機場所へ']] as const).map(([id, label]) => <button key={id} type="button" className="ws-main" onClick={() => { go(id); commit({ ...shopRef.current, report: undefined }); }}>{label}</button>)}</nav>
        : mode === 'go' && golem ? <nav className="ws-nav ws-nav--mirror"><button type="button" onClick={() => go('yard')}>戻る</button><button type="button" className="ws-main" disabled={!!bar} data-hint={(!bar && !knows('send')) || undefined} onClick={depart}>{bar ? BARRED[bar] : '送り出す'}</button></nav>
        : <nav className="ws-nav">
          {([['heart', '心臓'], ['build', '組立'], ['yard', '待機場所']] as const).map(([id, label]) => <button key={id} type="button" aria-pressed={mode === id || (id === 'yard' && mode === 'go')} disabled={busy} onClick={() => go(id)}>{label}</button>)}
          {mode === 'heart' ? <button type="button" className="ws-main" disabled={busy || !picked || isAway(picked.id) || picked.id === plan.heart} data-hint={(picked && !knows('mount')) || undefined} onClick={() => picked && fit(picked)}>搭載する</button>
            : mode === 'build' ? (shop.fresh ? <button type="button" className="ws-main" disabled={busy} data-hint={!knows('send') || undefined} onClick={() => go('yard')}>待機場所へ</button> : <button type="button" className="ws-main" disabled={!!lack || busy} data-hint={(!lack && !busy && !knows('wake')) || undefined} onClick={wake}>{lack ? LACK[lack] : '目覚め'}</button>)
            : <button type="button" className="ws-main" disabled={!golem} data-hint={(golem && !knows('send')) || undefined} onClick={() => go('go')}>行き先へ</button>}
        </nav>}
    </div>
  </div>;
}
