import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './workshop.css';
import { surfaceOf } from './golem3d';
import { BODIES, BODY_NAME, ELEMENTS, ELEMENT_COLOR, ELEMENT_NAME, FLAWS, RUNES, RUNE_NAME, TRAITS, golemName, heartName, levelName, looksOf, statsFor, type Element, type Heart, type Mat } from './model';
import { FOES, LAYERS, ORE_NAME, capacityOf, statsOf, weightOf, type Layer, type Ore, type SimEvent } from '../live-expedition-v0/sim';
import { BODY_COST, HEART_BACK, HEART_COST, MAX_GOLEMS, awaken, breakUp, canForge, forge, freeBody, heartOf, holderOf, learn, loadShop, mount, onBench, progress, recall, saveShop, send, setBody, setRune, sleep, startNext, takeApart, toBench, type Shop, type TripReport } from './shop';
import { FIGURE } from './sigil';
import { sound } from './sound';
import { Stage, type Mode } from './stage';

const LAYER_NOTE: Record<Layer, string> = { 1: '牙獣・落石', 2: 'トロール・歪み', 3: '守護像・強い歪み' }; const ORES: Ore[] = ['wood', 'stone', 'iron', 'crystal'];
const ORE_DOT: Record<Ore, string> = { wood: '#b0834c', stone: '#a39e94', iron: '#8fa3b8', crystal: '#7fd0ff' };
const WHY = { LOAD: '荷が満ちて戻った', WORN: '回収機能が限界を割って戻った', EMPTY: '掘る物が尽きて戻った', RECALL: '呼び戻した' } as const;
const tint = (color: string) => ({ '--c': color } as React.CSSProperties);
const viewOf = (shop: Shop, golem = onBench(shop)) => { const heart = heartOf(shop, golem); return { build: looksOf(golem.body, golem.rune, heart), power: statsFor(golem.body, golem.rune, heart).power }; };

const HeartCard: React.FC<{ heart: Heart; note?: string; onBreak?: () => void }> = ({ heart, note, onBreak }) => <section className="ws-heart" style={tint(ELEMENT_COLOR[heart.element])}>
  <header><strong>{heartName(heart)}</strong><em>{note ?? (heart.runs ? `${heart.runs}度帰還` : '')}</em>{onBreak && <button type="button" onClick={onBreak}>分解（核+{HEART_BACK}）</button>}</header>
  <dl>{([['攻撃力', heart.output], ['安定性', heart.stability]] as const).map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{levelName(value)}</dd><i><b style={{ width: `${value}%` }} /></i></div>)}</dl>
  <ul><li><b>{TRAITS[heart.trait].name}</b><span>{TRAITS[heart.trait].note}</span></li><li><b>{FLAWS[heart.flaw].name}</b><span>{FLAWS[heart.flaw].note}</span></li></ul>
</section>;

/** What it achieved, then what went wrong: the two things the next making starts from. */
const Report: React.FC<{ report: TripReport }> = ({ report }) => {
  const got = [...ORES.map((ore) => [ORE_NAME[ore], report.cargo.filter((item) => item === ore).length, ORE_DOT[ore]] as const), ...ELEMENTS.map((id) => [`${ELEMENT_NAME[id]}の核`, report.found[id], ELEMENT_COLOR[id]] as const)].filter(([, count]) => count);
  const harm = ([...(report.foes ?? []).filter((foe) => foe.hits).length ? [['敵に打たれた', report.foes!.reduce((sum, foe) => sum + foe.hits, 0), report.toll.foe ?? 0] as const] : [], ['歪みで膝をついた', report.toll.kneelHits, report.toll.kneel], ['落石に打たれた', report.toll.rockHits, report.toll.rock], ['働いて擦り減った', 0, report.toll.wear], ['熱で傷んだ', 0, report.toll.heat ?? 0]] as const).filter(([, , amount]) => amount >= 1).sort((a, b) => b[2] - a[2]).slice(0, 3);
  return <div className="ws-report" data-lost={report.lost || undefined}>
    <strong>{report.name}{report.lost ? 'は帰らなかった' : 'が帰った'}</strong>
    <span>{report.lost ? `${LAYERS[report.x < 34 ? 1 : report.x < 66 ? 2 : 3].name}で崩れ、心臓も失われた` : `${report.reason ? WHY[report.reason] : ''}・${Math.round(report.time ?? 0)}秒`}{report.breaking ? `・瓦礫に${Math.round(report.breaking)}秒` : ''}</span>
    {!report.lost && <span className="ws-haul">{got.length ? got.map(([name, count, color]) => <b key={name}><i style={{ background: color }} />{name} {count}</b>) : '手ぶら'}</span>}
    {!!report.foes?.length && <span className="ws-fought">{report.foes.map((foe) => <b key={foe.kind} data-won={foe.hp <= 0 || undefined}>{FOES[foe.kind].name}{foe.hp <= 0 ? `を${foe.blows}撃で倒した` : 'に敵わなかった'}</b>)}</span>}
    {harm.map(([name, hits, amount]) => <span key={name} className="ws-cause"><span>{name}{hits ? ` ${hits}度` : ''}</span><i><b style={{ width: `${Math.min(100, amount)}%` }} /></i></span>)}
  </div>;
};

export default function Workshop() {
  const canvasRef = useRef<HTMLCanvasElement>(null); const benchRef = useRef<HTMLDivElement>(null); const stageRef = useRef<Stage | null>(null);
  const [shop, setShop] = useState<Shop>(loadShop); const shopRef = useRef(shop); const [mode, setMode] = useState<Mode>('heart'); const [pick, setPick] = useState<string>(); const [busy, setBusy] = useState(false);
  const [mirror, setMirror] = useState(false); const mirrorRef = useRef(mirror); mirrorRef.current = mirror; const [reading, setReading] = useState(false); const [sure, setSure] = useState(false); const [on, setOn] = useState(true); const [broken, setBroken] = useState(false);

  const commit = useCallback((next: Shop) => { const same = next.bench === shopRef.current.bench; shopRef.current = next; setShop(next); saveShop(next); if (same) { const { build, power } = viewOf(next); stageRef.current?.sync(build, onBench(next).awake, power); } }, []);
  useEffect(() => {
    let stage: Stage;
    try { stage = new Stage(canvasRef.current!, { woke: () => { setBusy(false); commit(awaken(learn(shopRef.current, 'wake'))); }, visit: (id) => commit(toBench(shopRef.current, id)) }); } catch { setBroken(true); return undefined; }
    stageRef.current = stage; if ((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV) (window as unknown as { __stage: Stage }).__stage = stage;
    return () => { stage.dispose(); stageRef.current = null; };
  }, [commit]);
  useEffect(() => { const { build, power } = viewOf(shopRef.current); stageRef.current?.setBench(build, onBench(shopRef.current).awake, power); setSure(false); setBusy(false); }, [shop.bench]);
  useEffect(() => { stageRef.current?.setRack(shop.golems.filter((golem) => golem.id !== shop.bench && golem.id !== shop.away?.id).map((golem) => ({ id: golem.id, build: viewOf(shop, golem).build, awake: golem.awake }))); }, [shop.golems, shop.hearts, shop.bench, shop.away?.id]);
  useEffect(() => { stageRef.current?.look2(mirror ? 'mirror' : 'bench'); }, [mirror]);
  useEffect(() => { const el = benchRef.current; if (!el) return undefined; const measure = () => { const side = window.matchMedia('(orientation: landscape) and (max-height: 560px)').matches; stageRef.current?.setInset(side ? 0 : el.offsetHeight, side ? el.offsetWidth : 0); }; const watch = new ResizeObserver(measure); watch.observe(el); measure(); return () => watch.disconnect(); }, []);

  // The expedition runs on its own; the workshop only listens.
  useEffect(() => {
    let frame = 0; let beat = 0; let kept = 0;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick); const stage = stageRef.current; const { away } = shopRef.current; if (!stage || !away) return;
      const at = Date.now(); const next = progress(shopRef.current, (at - away.at) / 1000, at, at - away.at < 1000 ? (event: SimEvent) => stage.tell(event) : undefined); shopRef.current = next;
      if (!next.away) { saveShop(next); setShop(next); if (mirrorRef.current) setReading(true); setMirror(false); stage.follow(undefined); if (next.report?.lost) sound.fail(); else sound.seat(); return; }
      const golem = next.golems.find((item) => item.id === next.away!.id)!; stage.follow({ id: golem.id + golem.heart, build: viewOf(next, golem).build, world: next.away.world });
      if (now - beat > 120) { beat = now; setShop(next); } if (now - kept > 2000) { kept = now; saveShop(next); }
    };
    frame = requestAnimationFrame(tick); return () => cancelAnimationFrame(frame);
  }, []);

  const golem = onBench(shop); const heart = heartOf(shop, golem); const stats = statsFor(golem.body, golem.rune, heart); const { awake } = golem; const { orders, report } = shop; const knows = (what: string) => shop.knows.includes(what);
  const picked = shop.hearts.find((item) => item.id === pick); const abroad = shop.away?.world.golems[0]; const trip = abroad?.trip; const rival = trip?.mode === 'fight' ? shop.away?.world.foes?.find((foe) => foe.hp > 0) : undefined; const here = shop.golems.filter((item) => item.id !== shop.away?.id); const isAway = (id: string) => !!shop.away && holderOf(shop, id)?.id === shop.away.id;
  const swatches = useMemo(() => Object.fromEntries(BODIES.map((id) => [id, typeof document === 'undefined' ? '' : `url(${(surfaceOf(id).map.image as HTMLCanvasElement).toDataURL('image/jpeg', 0.8)})`])) as Record<Mat, string>, []);

  const go = (next: Mode) => { sound.wake(); sound.tap(); setMode(next); setPick(undefined); setReading(false); setSure(false); stageRef.current?.setMode(next); };
  const make = (element: Element) => { if (busy) return; sound.wake(); const next = forge(learn(shopRef.current, 'forge'), element, Math.floor(Math.random() * 2 ** 31)); const born = next.hearts[next.hearts.length - 1]; if (next.hearts.length === shopRef.current.hearts.length) return; setBusy(true); setPick(undefined); commit(next); stageRef.current?.brew(born, () => { setPick(born.id); setBusy(false); }); };
  const look = (item: Heart) => { sound.tap(); const same = pick === item.id; setPick(same ? undefined : item.id); stageRef.current?.show(same ? undefined : item); };
  const fit = (item: Heart) => { if (busy) return; setMode('build'); setPick(undefined); stageRef.current?.setMode('build'); setBusy(true); stageRef.current?.seat(item, () => { setBusy(false); commit(mount(learn(shopRef.current, 'mount'), item.id)); }); };
  const smash = (item: Heart) => { sound.shatter(); setPick(undefined); stageRef.current?.show(undefined); commit(breakUp(shopRef.current, item.id)); };
  const wake = () => { sound.wake(); setBusy(true); stageRef.current?.wake(); };
  const depart = () => { const next = send(learn(shopRef.current, 'send'), Date.now()); if (!next.away) return; commit(next); stageRef.current?.follow({ id: golem.id + golem.heart, build: viewOf(next, golem).build, world: next.away.world }); setMirror(true); sound.bell('speed', 0.9); };
  if (broken) return <div className="ws ws--broken">この端末では立体の工房を表示できません。</div>;

  const shelf = (onPick: (item: Heart) => void, current?: string) => <div className="ws-shelf">{shop.hearts.map((item) => <button key={item.id} type="button" className="ws-orb" style={tint(ELEMENT_COLOR[item.element])} aria-pressed={current === item.id} data-in={holderOf(shop, item.id) ? true : undefined} disabled={busy || isAway(item.id)} aria-label={`${heartName(item)} 攻撃力${levelName(item.output)} 安定性${levelName(item.stability)}`} onClick={() => onPick(item)}><i /><span>{item.serial}</span><u><b style={{ width: `${item.output}%` }} /><b style={{ width: `${item.stability}%` }} /></u></button>)}</div>;
  const reportOpen = !!report && reading && !mirror;

  return <div className="ws">
    <canvas ref={canvasRef} className="ws-canvas" aria-label="作業台のゴーレム。なぞると回る" />
    <header className="ws-top">
      {!mirror && <dl className="ws-stats">{([['力', stats.power], ['守', stats.armor], ['速', stats.mobility], ['荷', stats.work]] as const).map(([name, value]) => <div key={name}><dt>{name}</dt><dd><i style={{ width: `${Math.min(100, (value / 16) * 100)}%` }} /></dd></div>)}</dl>}
      {mirror && trip && <div className="ws-stats ws-gauges"><div><span>荷</span><i><b style={{ width: `${(weightOf(trip.cargo) / capacityOf(statsOf(abroad!))) * 100}%` }} /></i></div><div data-low={abroad!.fn < abroad!.orders.keep || undefined}><span>回収機能</span><i><b style={{ width: `${abroad!.fn}%` }} /><u style={{ left: `${abroad!.orders.keep}%` }} /></i></div></div>}
      {trip && <button type="button" className="ws-mini ws-eye" data-fight={rival ? true : undefined} data-low={abroad!.fn < abroad!.orders.keep || undefined} onClick={() => { sound.tap(); setMirror(!mirror); }} aria-label={mirror ? '工房へ戻る' : '遠見の鏡で見る'}><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" /><circle cx="20" cy="20" r="17" pathLength={100} strokeDasharray={`${abroad!.fn} 100`} className="ws-ring" /></svg><b>鏡</b></button>}
      {report && !reading && !trip && <button type="button" className="ws-mini ws-back" data-lost={report.lost || undefined} onClick={() => { sound.tap(); setReading(true); }}>{report.lost ? '未帰還' : '帰還'}</button>}
      <button type="button" className="ws-mini" aria-label={on ? '音を消す' : '音を出す'} data-off={!on || undefined} onClick={() => { sound.wake(); setOn(sound.toggle()); }}>♪</button>
    </header>
    {mirror && rival && <div className="ws-foe"><b>{FOES[rival.kind].name}</b><i><b style={{ width: `${(rival.hp / FOES[rival.kind].hp) * 100}%` }} /></i></div>}
    {!mirror && here.length > 1 && <nav className="ws-rack" aria-label="ゴーレムを選ぶ">{here.map((item) => { const inside = heartOf(shop, item); return <button key={item.id} type="button" aria-pressed={item.id === shop.bench} data-awake={item.awake || undefined} disabled={busy} style={tint(inside ? ELEMENT_COLOR[inside.element] : '#8d7a5c')} aria-label={`${golemName(item, inside)}を台に載せる`} onClick={() => { if (item.id === shopRef.current.bench) return; sound.tap(); setReading(false); commit(toBench(shopRef.current, item.id)); }}>{inside ? ELEMENT_NAME[inside.element] : '・'}</button>; })}</nav>}

    <div className="ws-bench" ref={benchRef}>
      {mirror ? null : reportOpen ? <Report report={report} />
        : mode === 'heart' ? <>
          {shop.hearts.length > 0 && shelf(look, pick)}
          {picked ? <HeartCard heart={picked} note={holderOf(shop, picked.id) ? '搭載中' : undefined} onBreak={holderOf(shop, picked.id) ? undefined : () => smash(picked)} /> : !knows('forge') && <p className="ws-empty">核{HEART_COST}つから心臓を1つ作る。同じ核でも、同じ物は二つとできない。</p>}
          <div className="ws-tray">{ELEMENTS.map((id) => <button key={id} type="button" className="ws-pick ws-element" style={tint(ELEMENT_COLOR[id])} data-hint={!knows('forge') || undefined} disabled={busy || !canForge(shop, id)} aria-label={`${ELEMENT_NAME[id]}の心臓を作る。核は残り${shop.cores[id]}`} onClick={() => make(id)}><i /><span>{ELEMENT_NAME[id]}</span><small>{shop.cores[id]}</small></button>)}</div>
        </> : awake ? <>
          <div className="ws-title"><button type="button" onClick={() => { sound.tap(); commit(sleep(shopRef.current)); }}>組み替え</button><strong className="ws-name">{golemName(golem, heart)}</strong>
            {shop.golems.length < MAX_GOLEMS ? <button type="button" onClick={() => { sound.tap(); commit(startNext(shopRef.current)); }}>次の一体</button> : <button type="button" data-sure={sure || undefined} onClick={() => { if (!sure) { sound.tap(); setSure(true); return; } sound.shatter(); commit(takeApart(shopRef.current, golem.id)); }}>{sure ? '本当に？' : '解体'}</button>}</div>
          {heart && <p className="ws-gist"><b>{TRAITS[heart.trait].name}</b><b>{FLAWS[heart.flaw].name}</b></p>}
          <div className="ws-tray ws-tray--orders">{([1, 2, 3] as Layer[]).map((layer) => <button key={layer} type="button" className="ws-dest" aria-pressed={orders.layer === layer} onClick={() => { sound.tap(); commit({ ...shopRef.current, orders: { ...orders, layer } }); }}><span>{LAYERS[layer].name}</span><small>{LAYER_NOTE[layer]}</small></button>)}</div>
          <label className="ws-keep"><span>荷が満ちるか、回収機能が <b>{orders.keep}%</b> を割ったら戻れ</span><input type="range" min={10} max={80} step={5} value={orders.keep} onChange={(e) => commit({ ...shopRef.current, orders: { ...orders, keep: Number(e.target.value) } })} aria-label="引き返す回収機能の割合" /></label>
        </> : <>
          <div className="ws-tray">{BODIES.map((id) => <button key={id} type="button" className="ws-pick" aria-pressed={golem.body === id} disabled={busy || (golem.body !== id && freeBody(shop, id) < BODY_COST)} onClick={() => { sound.wake(); commit(setBody(shopRef.current, id)); }}><i style={{ backgroundImage: swatches[id] }} /><span>{BODY_NAME[id]}</span></button>)}</div>
          <div className="ws-tray">{RUNES.map((id) => <button key={id} type="button" className="ws-pick" aria-pressed={golem.rune === id} disabled={busy} onClick={() => { sound.wake(); sound.bell(id, 0.8); commit(setRune(shopRef.current, id)); }}><svg viewBox="-52 -52 104 104" aria-hidden><path d={FIGURE[id].map(([x, y], i) => `${i ? 'L' : 'M'}${(x * 40).toFixed(1)} ${(y * 40).toFixed(1)}`).join('')} /></svg><span>{RUNE_NAME[id]}</span></button>)}</div>
          {shop.hearts.length ? shelf((item) => { if (item.id === golem.heart) { sound.tap(); commit(mount(shopRef.current, undefined)); } else fit(item); }, golem.heart) : <p className="ws-empty">心臓がまだない</p>}
          {heart && <p className="ws-gist"><b>{TRAITS[heart.trait].name}</b><b>{FLAWS[heart.flaw].name}</b></p>}
        </>}

      {mirror ? <nav className="ws-nav ws-nav--mirror"><button type="button" disabled={trip?.dir === -1} onClick={() => { sound.tap(); commit(recall(shopRef.current)); }}>{trip?.dir === -1 ? '帰路' : '呼び戻す'}</button><button type="button" className="ws-main" onClick={() => { sound.tap(); setMirror(false); }}>工房へ</button></nav>
        : reportOpen ? <nav className="ws-nav ws-nav--two">{([['heart', '心臓を作る'], ['build', '組み立てる']] as const).map(([id, label]) => <button key={id} type="button" className="ws-main" onClick={() => { go(id); commit({ ...shopRef.current, report: undefined }); }}>{label}</button>)}</nav>
        : <nav className="ws-nav">
          {([['heart', '心臓'], ['build', '組み立て']] as const).map(([id, label]) => <button key={id} type="button" aria-pressed={mode === id} disabled={busy} onClick={() => go(id)}>{label}</button>)}
          {mode === 'heart' ? <button type="button" className="ws-main" disabled={busy || !picked || isAway(picked.id) || picked.id === golem.heart} data-hint={(picked && !knows('mount')) || undefined} onClick={() => picked && fit(picked)}>搭載する</button>
            : awake ? <button type="button" className="ws-main" disabled={!!shop.away} data-hint={!knows('send') || undefined} onClick={depart}>{shop.away ? '遠征中' : '送り出す'}</button>
            : <button type="button" className="ws-main" disabled={!heart || busy} data-hint={(heart && !busy && !knows('wake')) || undefined} onClick={wake}>目覚め</button>}
        </nav>}
    </div>
  </div>;
}
