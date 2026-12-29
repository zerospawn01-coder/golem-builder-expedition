import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './workshop.css';
import { surfaceOf } from './golem3d';
import { ESSENCES, MATS, MAT_NAME, emptyMix, mixTotal, nameOf, natureOf, natureOfBuild, type Essence, type Mat, type Mix, type Part } from './model';
import { LAYERS, ORE_NAME, capacityOf, statsOf, weightOf, type Layer, type Ore, type SimEvent } from '../live-expedition-v0/sim';
import { MAX_MADE, awaken, carve, editPart, free, learn, learnCore, loadShop, onBench, progress, recall, saveShop, send, setCore, sleep, startNext, takeApart, toBench, type Shop } from './shop';
import { FIGURE, HIDDEN, KNOWN, SIGIL_NAME, type SigilKind } from './sigil';
import { buzz, sound } from './sound';
import { Stage, essenceColor, type Mode } from './stage';

const FULL = 10; const POUR = 2.7;
const LAYER_ORE: Record<Layer, string> = { 1: '霊木・石', 2: '鉄・石', 3: '歪み結晶' }; const ORES: Ore[] = ['wood', 'stone', 'iron', 'crystal']; const ORE_DOT: Record<Ore, string> = { wood: '#b0834c', stone: '#a39e94', iron: '#8fa3b8', crystal: '#7fd0ff' };
const WHY = { LOAD: '荷が満ちて戻った', WORN: '回収機能が限界を割って戻った', EMPTY: '掘る物が尽きて戻った', RECALL: '呼び戻した' } as const;
const ESSENCE_NAME: Record<Essence, string> = { fire: '火', water: '水', wind: '風', earth: '地', warp: '歪' };
const pathOf = (kind: SigilKind, size = 40) => FIGURE[kind].path.map(([x, y], i) => `${i ? 'L' : 'M'}${(x * size).toFixed(1)} ${(y * size).toFixed(1)}`).join('');
interface Banner { id: number; mark: string; text?: string; fresh?: boolean; color: string }

export default function Workshop() {
  const canvasRef = useRef<HTMLCanvasElement>(null); const benchRef = useRef<HTMLDivElement>(null); const stageRef = useRef<Stage | null>(null);
  const [shop, setShop] = useState<Shop>(loadShop); const shopRef = useRef(shop);
  const [mode, setMode] = useState<Mode>('shape'); const [mat, setMat] = useState<Mat>('iron'); const matRef = useRef(mat); matRef.current = mat;
  const [focus, setFocus] = useState<Part>(); const [guide, setGuide] = useState<SigilKind>(); const [banner, setBanner] = useState<Banner>(); const [short, setShort] = useState<Mat>();
  const [mix, setMix] = useState<Mix>(emptyMix); const mixRef = useRef(mix); const pouring = useRef<Essence | undefined>(undefined); const [orb, setOrb] = useState<Mix>(); const [charge, setCharge] = useState(0); const [busy, setBusy] = useState(false); const [on, setOn] = useState(true); const [broken, setBroken] = useState(false);
  const [mirror, setMirror] = useState(false); const mirrorRef = useRef(mirror); mirrorRef.current = mirror;
  const [reading, setReading] = useState(false); const [sure, setSure] = useState(false);
  const [hint, setHint] = useState<{ x: number; y: number; tx?: number; ty?: number; kind: string }>();

  const commit = useCallback((next: Shop, changed: Part[] = []) => { shopRef.current = next; setShop(next); const made = onBench(next); stageRef.current?.sync(made.build, made.awake, changed); saveShop(next); }, []);
  const announce = useCallback((mark: string, color: string, text?: string, fresh?: boolean) => setBanner({ id: Date.now(), mark, color, text, fresh }), []);
  const lack = useCallback((which: Mat) => { setShort(which); window.setTimeout(() => setShort(undefined), 500); }, []);

  useEffect(() => {
    let stage: Stage;
    try {
      stage = new Stage(canvasRef.current!, {
        resize(part, girth, length) { const now = shopRef.current; const next = editPart(now, part, { girth, length }); if (next === now) { lack(onBench(now).build.parts[part].mat); return false; } commit(learn(next, 'shape'), part === 'torso' ? ['torso'] : [part]); return true; },
        paint(part) { const now = shopRef.current; const spec = onBench(now).build.parts[part]; if (spec.mat === matRef.current) return false; const next = editPart(now, part, { mat: matRef.current }); if (next === now) { lack(matRef.current); sound.refuse(); return false; } commit(learn(next, 'paint'), [part]); return true; },
        carve(part, block, reading, strokes) { const now = shopRef.current; const fresh = !now.sigils.includes(reading.kind); commit(learn(carve(now, part, { ...reading, mesh: block, strokes }), 'carve')); setGuide(undefined); announce(SIGIL_NAME[reading.kind], '#8ff5df', undefined, fresh); },
        seat() { const core = orbRef.current; if (!core) return; setOrb(undefined); orbRef.current = undefined; mixRef.current = emptyMix(); setMix(mixRef.current); stageRef.current?.setMix(undefined, 0); commit(learn(setCore(shopRef.current, core), 'core')); },
        focus(part) { setFocus(part); if (!part) setGuide(undefined); else if (!shopRef.current.knows.includes('carve')) setGuide('guard'); },
        woke(stood) { setBusy(false); if (stood) { const next = awaken(learn(shopRef.current, 'wake')); commit(next); } else announce('崩', '#ff7a52', '脚が重さに耐えられなかった'); },
        visit(id) { const next = toBench(shopRef.current, id); shopRef.current = next; setShop(next); saveShop(next); },
      });
    } catch { setBroken(true); return undefined; }
    stageRef.current = stage; if ((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV) (window as unknown as { __stage: Stage }).__stage = stage;
    return () => { stage.dispose(); stageRef.current = null; };
  }, [announce, commit, lack]);
  const orbRef = useRef<Mix | undefined>(undefined);

  // Swap figures when another golem comes to the bench.
  useEffect(() => { const stage = stageRef.current; if (!stage) return; const made = onBench(shopRef.current); stage.setBench(made.build, made.awake); stage.dropOrb(); orbRef.current = undefined; setOrb(undefined); mixRef.current = emptyMix(); setMix(mixRef.current); stage.setMix(undefined, 0); setMode('shape'); stage.setMode('shape'); setSure(false); }, [shop.bench]);
  useEffect(() => { stageRef.current?.setRack(shop.made.filter((item) => item.id !== shop.bench && item.id !== shop.away?.id)); }, [shop.made, shop.bench, shop.away?.id]);
  useEffect(() => { stageRef.current?.look2(mirror ? 'mirror' : 'bench'); }, [mirror]);
  useEffect(() => { const el = benchRef.current; if (!el) return undefined; const watch = new ResizeObserver(() => stageRef.current?.setInset(el.offsetHeight)); watch.observe(el); stageRef.current?.setInset(el.offsetHeight); return () => watch.disconnect(); }, []);
  useEffect(() => { if (!banner) return undefined; const timer = window.setTimeout(() => setBanner(undefined), banner.text ? 2600 : 1700); return () => window.clearTimeout(timer); }, [banner]);

  const made = onBench(shop); const { build, awake } = made; const nature = useMemo(() => natureOfBuild(build), [build]); const knows = (what: string) => shop.knows.includes(what);

  // Pouring, charging and the wordless hints share one clock.
  useEffect(() => {
    let frame = 0; let last = performance.now(); let beat = 0; let kept = 0;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick); const dt = Math.min(0.05, (now - last) / 1000); last = now; const stage = stageRef.current; if (!stage) return;
      const abroad = shopRef.current.away; if (abroad) { const at = Date.now(); const next = progress(shopRef.current, (at - abroad.at) / 1000, at, at - abroad.at < 1000 ? (event: SimEvent) => stage.tell(event) : undefined); shopRef.current = next; if (!next.away) { saveShop(next); setShop(next); if (mirrorRef.current) setReading(true); setMirror(false); stage.follow(undefined); if (next.report?.lost) sound.fail(); else sound.seat(); } else stage.follow({ id: next.away.id, build: next.made.find((item) => item.id === next.away!.id)!.build, world: next.away.world }); if (next.away && now - kept > 2000) { kept = now; saveShop(next); } }
      const essence = pouring.current; const total = mixTotal(mixRef.current);
      if (essence && total < FULL) { const next = { ...mixRef.current, [essence]: mixRef.current[essence] + Math.min(POUR * dt, FULL - total) }; mixRef.current = next; setMix(next); const level = mixTotal(next) / FULL; stage.setMix(next, level, essenceColor(essence)); sound.pour(level, true);
        if (mixTotal(next) >= FULL - 0.001) { pouring.current = undefined; sound.pour(0, false); stage.setMix(next, 1); window.setTimeout(() => { if (!stageRef.current) return; const core = natureOf(next); orbRef.current = next; setOrb(next); stageRef.current.setMix(next, 0.12); stageRef.current.condense(next); const fresh = !shopRef.current.cores.includes(core.id) && core.id !== 'mud'; commit(learnCore(shopRef.current, next)); announce(core.name, core.color, undefined, fresh); }, 480); } }
      if (now - beat > 90) { beat = now; setCharge(stage.chargeLevel); const s = shopRef.current; if (s.away) setShop(s); const has = (w: string) => s.knows.includes(w); const b = onBench(s); let next: typeof hint;
        if (!b.awake && !mirrorRef.current) { if (modeRef.current === 'shape' && !has('shape')) { const p = stage.point('arm'); next = p && { ...p, kind: 'pull' }; } else if (modeRef.current === 'carve' && !has('carve') && !focusRef.current) { const p = stage.point('chest'); next = p && { ...p, kind: 'tap' }; } else if (modeRef.current === 'core' && orbRef.current && !has('core')) { const p = stage.point('orb'); const q = stage.point('socket'); next = p && q && { ...p, tx: q.x - p.x, ty: q.y - p.y, kind: 'carry' }; } }
        setHint(next); }
    };
    frame = requestAnimationFrame(tick); return () => cancelAnimationFrame(frame);
  }, [announce, commit]);
  const modeRef = useRef(mode); modeRef.current = mode; const focusRef = useRef(focus); focusRef.current = focus;

  const go = (next: Mode) => { sound.wake(); sound.tap(); setMode(next); setGuide(undefined); stageRef.current?.setMode(next); };
  const startPour = (essence: Essence) => (e: React.PointerEvent) => { e.preventDefault(); sound.wake(); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); if (orbRef.current || onBench(shopRef.current).build.core) return; pouring.current = essence; buzz(8); };
  const stopPour = () => { if (!pouring.current) return; pouring.current = undefined; sound.pour(0, false); stageRef.current?.setMix(mixRef.current, mixTotal(mixRef.current) / FULL); };
  const spill = () => { mixRef.current = emptyMix(); setMix(mixRef.current); orbRef.current = undefined; setOrb(undefined); stageRef.current?.dropOrb(); stageRef.current?.setMix(undefined, 0); if (build.core) commit(setCore(shopRef.current, undefined)); sound.fail(); };
  const hold = (e: React.PointerEvent) => { e.preventDefault(); sound.wake(); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); if (!build.core) return; setGuide(undefined); stageRef.current?.setCharging(true); };
  const letGo = () => { const stage = stageRef.current; if (!stage) return; stage.setCharging(false); };
  useEffect(() => { if (charge >= 0.97) setBusy(true); }, [charge]);

  const swap = (fresh: Shop) => { shopRef.current = fresh; setShop(fresh); saveShop(fresh); };
  const depart = () => { const now = Date.now(); const next = send(learn(shopRef.current, 'send'), now); if (!next.away) return; swap(next); const item = next.made.find((other) => other.id === next.away!.id)!; stageRef.current?.follow({ id: item.id, build: item.build, world: next.away.world }); setMirror(true); sound.bell('haste', 0.9); };
  const abroad = shop.away?.world.golems[0]; const trip = abroad?.trip; const report = shop.report; const here = shop.made.filter((item) => item.id !== shop.away?.id);

  const poured = mixTotal(mix); const core = build.core && natureOf(build.core); const swatches = useMemo(() => Object.fromEntries(MATS.map((id) => [id, typeof document === 'undefined' ? '' : `url(${(surfaceOf(id).map.image as HTMLCanvasElement).toDataURL('image/jpeg', 0.8)})`])) as Record<Mat, string>, []);
  if (broken) return <div className="ws ws--broken">この端末では立体の工房を表示できません。</div>;
  const orders = shop.orders; const next = !awake && !busy && (!knows('shape') ? undefined : !knows('carve') && !orb && !build.core && !poured ? 'carve' : !build.core && !orb && !knows('core') ? 'core' : build.core && !knows('wake') ? 'wake' : undefined);

  return <div className="ws" data-near={focus && mode === 'carve' || undefined}>
    <canvas ref={canvasRef} className="ws-canvas" aria-label="作業台。指で回し、つまんで形を変える" />
    <header className="ws-top">
      {!mirror && <dl className="ws-stats">{([['力', nature.power], ['守', nature.armor], ['速', nature.speed], ['荷', nature.carry]] as const).map(([name, value]) => <div key={name}><dt>{name}</dt><dd><i style={{ width: `${(value / 16) * 100}%` }} /></dd></div>)}</dl>}{mirror && trip && <div className="ws-stats ws-gauges"><div><span>荷</span><i><b style={{ width: `${(weightOf(trip.cargo) / capacityOf(statsOf(abroad!))) * 100}%` }} /></i></div><div data-low={abroad!.fn < abroad!.orders.keep || undefined}><span>回収機能</span><i><b style={{ width: `${abroad!.fn}%` }} /><u style={{ left: `${abroad!.orders.keep}%` }} /></i></div></div>}
      {trip && <button type="button" className="ws-mini ws-eye" data-low={abroad!.fn < abroad!.orders.keep || undefined} onClick={() => { sound.tap(); setMirror(!mirror); }} aria-label={mirror ? '工房へ戻る' : '遠見の鏡で見る'}><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" /><circle cx="20" cy="20" r="17" pathLength={100} strokeDasharray={`${abroad!.fn} 100`} className="ws-ring" /></svg><b>鏡</b></button>}
      {report && !reading && !trip && <button type="button" className="ws-mini ws-back" data-lost={report.lost || undefined} onClick={() => { sound.tap(); setReading(true); }}>{report.lost ? '未帰還' : '帰還'}</button>}
      <button type="button" className="ws-mini" aria-label={on ? '音を消す' : '音を出す'} data-off={!on || undefined} onClick={() => { sound.wake(); setOn(sound.toggle()); }}>♪</button>
    </header>

    {!mirror && here.length > 1 && <nav className="ws-rack" aria-label="ゴーレムを選ぶ">{here.map((item) => { const heart = item.build.core && natureOf(item.build.core); return <button key={item.id} type="button" aria-pressed={item.id === shop.bench} data-awake={item.awake || undefined} disabled={busy} style={{ '--c': heart?.color ?? '#8d7a5c' } as React.CSSProperties} aria-label={`${nameOf(item.build)}を台に載せる`} onClick={() => { if (item.id === shopRef.current.bench) return; sound.tap(); setReading(false); swap(toBench(shopRef.current, item.id)); }}>{heart ? heart.name[0] : '・'}</button>; })}</nav>}

    {banner && <div key={banner.id} className="ws-banner" style={{ '--c': banner.color } as React.CSSProperties}><b>{banner.mark}</b>{banner.fresh && <em>初めて</em>}{banner.text && <span>{banner.text}</span>}</div>}
    {guide && focus && <svg className="ws-guide" viewBox="-60 -60 120 120" aria-hidden><path d={pathOf(guide)} /><path d={pathOf(guide)} pathLength={1} className="ws-trace" /></svg>}
    {hint && !busy && <div className={`ws-hint ws-hint--${hint.kind}`} style={{ left: hint.x, top: hint.y, '--tx': `${hint.tx ?? 0}px`, '--ty': `${hint.ty ?? 0}px` } as React.CSSProperties} aria-hidden><i /></div>}

    <div className="ws-bench" ref={benchRef}>
      {mirror ? null : report && reading
        ? <div className="ws-report" data-lost={report.lost || undefined}>
          <strong>{report.name}{report.lost ? 'は帰らなかった' : 'が帰った'}</strong><span>{report.lost ? `${LAYERS[report.x < 34 ? 1 : report.x < 66 ? 2 : 3].name}で崩れ、材料ごと失われた` : report.reason && WHY[report.reason]}</span>
          {!report.lost && <span className="ws-haul">{ORES.map((ore) => [ore, report.cargo.filter((item) => item === ore).length] as const).filter(([, count]) => count).map(([ore, count]) => <b key={ore}><i style={{ background: ORE_DOT[ore] }} />{ORE_NAME[ore]} {count}</b>)}{!report.cargo.length && '手ぶら'}</span>}
          {([['脚が歪みに負けた', report.toll.kneelHits, report.toll.kneel], ['落石に打たれた', report.toll.rockHits, report.toll.rock], ['掘って擦り減った', 0, report.toll.wear]] as const).filter(([, , amount]) => amount >= 1).sort((a, b) => b[2] - a[2]).map(([name, hits, amount]) => <span key={name} className="ws-cause"><span>{name}{hits ? ` ${hits}度` : ''}</span><i><b style={{ width: `${Math.min(100, amount)}%` }} /></i></span>)}
        </div>
        : awake
        ? <><strong className="ws-name">{nameOf(build)}</strong><div className="ws-tray ws-tray--orders">{([1, 2, 3] as Layer[]).map((layer) => <button key={layer} type="button" className="ws-dest" aria-pressed={orders.layer === layer} onClick={() => { sound.tap(); swap({ ...shopRef.current, orders: { ...orders, layer } }); }}><span>{LAYERS[layer].name}</span><small>{LAYER_ORE[layer]}</small></button>)}</div>
          <label className="ws-keep"><span>荷が満ちるか、回収機能が <b>{orders.keep}%</b> を割ったら戻れ</span><input type="range" min={10} max={80} step={5} value={orders.keep} onChange={(e) => swap({ ...shopRef.current, orders: { ...orders, keep: Number(e.target.value) } })} aria-label="引き返す回収機能の割合" /></label></>
        : mode === 'shape' ? <div className="ws-tray">{MATS.map((id) => { const left = free(shop, id); return <button key={id} type="button" className="ws-lump" aria-pressed={mat === id} data-short={short === id || undefined} onClick={() => { sound.wake(); sound.work(id, true); setMat(id); }}><i style={{ backgroundImage: swatches[id] }} /><span>{MAT_NAME[id]}</span><small>{id === 'clay' ? '∞' : left}</small></button>; })}</div>
        : mode === 'carve' ? <div className="ws-tray ws-tray--sigils">{[...KNOWN, ...HIDDEN].map((kind) => shop.sigils.includes(kind)
            ? <button key={kind} type="button" className="ws-sigil" aria-pressed={guide === kind} disabled={!focus} onClick={() => { sound.tap(); setGuide(guide === kind ? undefined : kind); }}><svg viewBox="-52 -52 104 104"><path d={pathOf(kind)} /></svg><span>{SIGIL_NAME[kind]}</span></button>
            : <div key={kind} className="ws-sigil ws-sigil--unknown" aria-label={shop.seen.includes(kind) ? '遺跡で見た刻印' : 'まだ知らない刻印'}>{shop.seen.includes(kind) ? <svg viewBox="-52 -52 104 104"><path d={pathOf(kind)} /></svg> : <b>？</b>}</div>)}</div>
        : <div className="ws-tray">{core && !orb
            ? <div className="ws-core" style={{ '--c': core.color } as React.CSSProperties}><i /><strong>{core.name}の炉心</strong><button type="button" onClick={spill}>取り出す</button></div>
            : <>{ESSENCES.filter((id) => id !== 'warp' || shop.stock.crystal > 0).map((id) => <button key={id} type="button" className="ws-flask" style={{ '--c': essenceColor(id), '--fill': `${(mix[id] / FULL) * 100}%` } as React.CSSProperties} data-hint={!knows('core') && poured === 0 ? true : undefined} disabled={!!orb} onPointerDown={startPour(id)} onPointerUp={stopPour} onPointerCancel={stopPour} onContextMenu={(e) => e.preventDefault()}><i /><span>{ESSENCE_NAME[id]}</span></button>)}{(poured > 0) && <button type="button" className="ws-spill" onClick={spill} aria-label="坩堝を空ける">空</button>}</>}</div>}

      {mirror ? <nav className="ws-nav ws-nav--mirror"><button type="button" disabled={trip?.dir === -1} onClick={() => { sound.tap(); swap(recall(shopRef.current)); }}>{trip?.dir === -1 ? '帰路' : '呼び戻す'}</button><button type="button" className="ws-main" onClick={() => { sound.tap(); setMirror(false); }}>工房へ</button></nav>
        : report && reading ? <nav className="ws-nav ws-nav--one"><button type="button" className="ws-main" onClick={() => { sound.tap(); setReading(false); swap({ ...shopRef.current, report: undefined }); }}>{report.lost ? '作り直す' : '受け取る'}</button></nav>
        : awake
        ? <nav className="ws-nav ws-nav--made"><button type="button" onClick={() => { commit(sleep(shopRef.current)); go('shape'); }}>手直し</button>{shop.made.length < MAX_MADE ? <button type="button" onClick={() => { sound.tap(); swap(startNext(shopRef.current)); }}>次の一体</button>
              : <button type="button" data-sure={sure || undefined} onClick={() => { if (!sure) { sound.tap(); setSure(true); return; } sound.shatter(); swap(takeApart(shopRef.current, made.id)); }}>{sure ? '本当に？' : '解体'}</button>}<button type="button" className="ws-main" disabled={!!shop.away} data-hint={!knows('send') || undefined} onClick={depart}>{shop.away ? '遠征中' : '送り出す'}</button></nav>
        : <nav className="ws-nav" data-busy={busy || undefined}>
            {([['shape', '形'], ['carve', '刻印'], ['core', '炉心']] as const).map(([id, label]) => <button key={id} type="button" aria-pressed={mode === id} data-hint={next === id && mode !== id || undefined} disabled={busy} onClick={() => go(id)}>{label}</button>)}
            <button type="button" className="ws-wake" disabled={!build.core || busy} data-hint={next === 'wake' || undefined} style={{ '--charge': charge } as React.CSSProperties} onPointerDown={hold} onPointerUp={letGo} onPointerCancel={letGo} onContextMenu={(e) => e.preventDefault()}><i /><span>目覚め</span></button>
          </nav>}
    </div>
  </div>;
}
