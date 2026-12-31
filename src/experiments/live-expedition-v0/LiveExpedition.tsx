import React, { useCallback, useEffect, useRef, useState } from 'react';
import './live.css';
import { BODIES, CORES, RUNES } from '../../data/gameData';
import type { BodyType, CoreType, RuneType } from '../../types';
import { drawGolem, ORE_LIGHT, type Look } from './golemArt';
import { Scene } from './scene';
import {
  FRAME_COST, LAYERS, MAX_GOLEMS, ORE_NAME, SEALS, STEP,
  advance, capacityOf, createWorld, dispatch, forge, frameAvailable, layerAt, recall, setOrders, statsOf, unmake, weightOf,
  type Layer, type LiveGolem, type Ore, type Orders, type Report, type SimEvent, type World,
} from './sim';
import { clearWorld, loadWorld, MAX_AWAY_SECONDS, saveWorld } from './storage';

const BODY_ORDER: BodyType[] = ['clay', 'wood', 'stone', 'iron'];
const CORE_ORDER: CoreType[] = ['fire', 'water', 'wind', 'earth'];
const RUNE_ORDER: RuneType[] = ['attack', 'defense', 'speed', 'regen'];
const RUNE_NAME: Record<RuneType, string> = { attack: '破砕', defense: '守護', speed: '疾走', regen: '再生' };
const LAYER_ORE: Record<Layer, string> = { 1: '霊木・石材', 2: '鉄塊・石材', 3: '歪み結晶' };
const LOADS: Array<{ value: Orders['load']; label: string }> = [{ value: 0.5, label: '半分' }, { value: 0.75, label: '七分' }, { value: 1, label: '満杯' }];
const ORES: Ore[] = ['wood', 'stone', 'iron', 'crystal'];
const REASON = { LOAD: '荷が満ちた', WORN: '回収機能が限界を割った', EMPTY: '掘る物が尽きた', RECALL: '呼び戻した' } as const;

const nameOf = (look: Look) => `${CORES[look.core].name.replace('の核', '')}と${BODIES[look.body].name}の${RUNE_NAME[look.rune]}像`;

function Figure({ look, fn = 100, ghost = false }: { look: Look; fn?: number; ghost?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const wear = Math.round(fn / 8);
  useEffect(() => {
    const canvas = ref.current; const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, 160, 160);
    ctx.setTransform(1.12, 0, 0, 1.12, 84, 146); ctx.globalAlpha = ghost ? 0.5 : 1;
    drawGolem(ctx, look, { stride: 0, walking: false, kneel: 0, fn, cargo: [], capacity: capacityOf(statsOf(look)), time: 0.4 });
  }, [look.body, look.core, look.rune, wear, ghost]);
  return <canvas ref={ref} width={160} height={160} className="lx-figure" aria-hidden />;
}

function Choices<T extends string | number>({ label, items, value, onPick }: {
  label: string; value: T; onPick: (value: T) => void;
  items: Array<{ value: T; text: string; sub?: string; off?: boolean; dot?: string }>;
}) {
  return <div className="lx-row" role="group" aria-label={label}>
    <span className="lx-rowname">{label}</span>
    <div className="lx-choices">
      {items.map((item) => <button key={item.value} type="button" className="lx-choice" aria-pressed={item.value === value} data-off={item.off || undefined} onClick={() => onPick(item.value)}>
        <span>{item.dot && <i style={{ background: item.dot }} />}{item.text}</span>{item.sub && <small>{item.sub}</small>}
      </button>)}
    </div>
  </div>;
}

function Stats({ look }: { look: Look }) {
  const stats = statsOf(look);
  return <dl className="lx-stats">
    {([['力', stats.power], ['硬さ', stats.armor], ['速さ', stats.mobility], ['積載', stats.work]] as const).map(([name, amount]) => <div key={name}><dt>{name}</dt><dd><i style={{ width: `${Math.min(100, (amount / 16) * 100)}%` }} /></dd></div>)}
  </dl>;
}

function ReportCard({ report, onClose }: { report: Report; onClose: () => void }) {
  const counts = ORES.map((ore) => [ore, report.cargo.filter((item) => item === ore).length] as const).filter(([, count]) => count > 0);
  const causes = [
    { name: '歪みで膝をついた', hits: report.toll.kneelHits, amount: report.toll.kneel },
    { name: '落石に打たれた', hits: report.toll.rockHits, amount: report.toll.rock },
    { name: '掘って擦り減った', hits: 0, amount: report.toll.wear },
  ].filter((cause) => cause.amount >= 1).sort((a, b) => b.amount - a.amount);
  return <button type="button" className="lx-report" data-lost={report.lost || undefined} onClick={onClose} aria-label="報告を閉じる">
    <strong>{report.lost ? '帰らなかった' : '帰還'}</strong>
    <span className="lx-reason">{report.lost ? `${LAYERS[layerAt(report.x)].name}で崩れた。残した荷は次の一体が拾える` : report.reason ? REASON[report.reason] : ''}</span>
    {!report.lost && <span className="lx-haul">{counts.length ? counts.map(([ore, count]) => <b key={ore}><i style={{ background: ORE_LIGHT[ore][0] }} />{ORE_NAME[ore]} {count}</b>) : '手ぶら'}</span>}
    {causes.map((cause) => <span key={cause.name} className="lx-cause"><span>{cause.name}{cause.hits ? ` ${cause.hits}度` : ''}</span><i><b style={{ width: `${Math.min(100, cause.amount)}%` }} /></i></span>)}
  </button>;
}

export default function LiveExpedition() {
  const worldRef = useRef<World>(null as unknown as World);
  if (!worldRef.current) worldRef.current = loadWorld(Date.now());
  const [, setBeat] = useState(0);
  const refresh = useCallback(() => setBeat((beat) => beat + 1), []);
  const [selected, setSelected] = useState<string>(() => worldRef.current.golems[0]?.id ?? 'new');
  const [design, setDesign] = useState<Look>({ body: 'wood', core: 'wind', rune: 'speed' });
  const [fast, setFast] = useState(false);
  const [armed, setArmed] = useState<'reset' | 'unmake' | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const live = useRef({ selected, design, fast });
  live.current = { selected, design, fast };

  const world = worldRef.current;
  const commit = (next: World) => { worldRef.current = next; saveWorld(next, Date.now()); refresh(); };

  useEffect(() => {
    if (!armed) return undefined;
    const timer = window.setTimeout(() => setArmed(null), 2500);
    return () => window.clearTimeout(timer);
  }, [armed]);

  useEffect(() => {
    const canvas = canvasRef.current; const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return undefined;
    const scene = new Scene();
    let frame = 0; let last = Date.now(); let owed = 0; let beat = 0; let saved = 0;
    const loop = () => {
      frame = requestAnimationFrame(loop);
      const now = Date.now(); const real = Math.min(MAX_AWAY_SECONDS, Math.max(0, (now - last) / 1000)); last = now;
      owed += real * (live.current.fast && real < 1 ? 2 : 1);
      const steps = Math.floor(owed / STEP); owed -= steps * STEP;
      if (steps > 0) {
        const events: SimEvent[] = [];
        worldRef.current = advance(worldRef.current, steps, (event) => { if (real < 1) events.push(event); });
        events.forEach((event) => scene.notify(event));
      }
      const scale = Math.min(2, window.devicePixelRatio || 1); const w = canvas.clientWidth; const h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * scale) || canvas.height !== Math.round(h * scale)) { canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale); }
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      const { selected: id, design: ghost } = live.current;
      const golem = worldRef.current.golems.find((item) => item.id === id);
      scene.draw(ctx, w, h, Math.min(0.05, real), worldRef.current, { golem, ghost: golem ? undefined : ghost });
      if (now - beat > 120) { beat = now; refresh(); }
      if (now - saved > 2000) { saved = now; saveWorld(worldRef.current, now); }
    };
    frame = requestAnimationFrame(loop);
    const keep = () => saveWorld(worldRef.current, Date.now());
    window.addEventListener('pagehide', keep);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('pagehide', keep); keep(); };
  }, [refresh]);

  // A lost golem leaves its place empty.
  const golem = world.golems.find((item) => item.id === selected);
  useEffect(() => { if (!golem && selected !== 'new') setSelected('new'); }, [golem, selected]);

  const away = world.golems.find((item) => item.trip);
  const full = world.golems.length >= MAX_GOLEMS;
  const idleHint = !!away && world.trips === 1 && world.golems.length === 1;

  const makeGolem = () => {
    const next = forge(world, design.body, design.core, design.rune);
    if (next === world) return;
    commit(next); setSelected(next.golems[next.golems.length - 1].id);
  };
  const reset = () => {
    if (armed !== 'reset') { setArmed('reset'); return; }
    clearWorld(); setArmed(null); commit(createWorld()); setSelected('g1');
  };

  return <div className="lx">
    <section className="lx-mirror" aria-label="遠見の鏡">
      <canvas ref={canvasRef} />
      <div className="lx-top">
        <div className="lx-seals" role="img" aria-label={`封印 ${world.seals} / ${SEALS}`}>{Array.from({ length: SEALS }, (_, index) => <i key={index} data-lit={index < world.seals || undefined} />)}</div>
        <div className="lx-tools">
          <button type="button" aria-pressed={fast} onClick={() => setFast(!fast)} aria-label="時間を早める">{fast ? '×2' : '×1'}</button>
          <button type="button" onClick={reset} aria-label="最初からやり直す" data-armed={armed === 'reset' || undefined}>{armed === 'reset' ? '初めから？' : '↺'}</button>
        </div>
      </div>
      {world.report && !away && <ReportCard report={world.report} onClose={() => commit({ ...world, report: undefined })} />}
      {world.seals >= SEALS && !away && !world.report && <div className="lx-won">五つの封印が灯った</div>}
    </section>

    <section className="lx-bench" aria-label="工廠">
      <div className="lx-slots">
        {world.golems.map((item) => <button key={item.id} type="button" className="lx-slot" aria-pressed={item.id === selected} aria-label={`${nameOf(item)}${item.trip ? '・遠征中' : ''}`} onClick={() => setSelected(item.id)} data-away={item.trip ? true : undefined}>
          <Figure look={item} fn={item.fn} />
          <span className="lx-fn"><i style={{ width: `${item.fn}%` }} data-low={item.fn < item.orders.keep || undefined} /></span>
          <em>{item.trip ? (item.trip.dir === 1 ? '遠征中' : '帰路') : item.forging !== undefined ? '錬成中' : item.fn < 99 ? '修復中' : '待機'}</em>
        </button>)}
        {!full && <button type="button" className="lx-slot lx-slot--new" aria-pressed={selected === 'new'} data-hint={idleHint && selected !== 'new' ? true : undefined} onClick={() => setSelected('new')} aria-label="新しく錬成する">
          {selected === 'new' ? <Figure look={design} ghost /> : <span className="lx-plus">＋</span>}
          <em>錬成</em>
        </button>}
      </div>

      {golem
        ? <OrdersPanel golem={golem} busy={!!away && away.id !== golem.id} first={world.trips === 0} armed={armed === 'unmake'}
            onOrders={(orders) => commit(setOrders(world, golem.id, orders))}
            onDispatch={() => commit(dispatch(world, golem.id))}
            onRecall={() => commit(recall(world))}
            onUnmake={() => { if (armed !== 'unmake') { setArmed('unmake'); return; } setArmed(null); commit(unmake(world, golem.id)); setSelected(world.golems.find((item) => item.id !== golem.id)?.id ?? 'new'); }} />
        : <div className="lx-panel">
            <Choices label="骨格" value={design.body} onPick={(body) => setDesign({ ...design, body })}
              items={BODY_ORDER.map((id) => ({ value: id, text: BODIES[id].name, sub: id === 'clay' ? '尽きない' : `${world.stock[id]} / ${FRAME_COST}`, off: !frameAvailable(world, id) }))} />
            <Choices label="炉心" value={design.core} onPick={(core) => setDesign({ ...design, core })}
              items={CORE_ORDER.map((id) => ({ value: id, text: CORES[id].name.replace('の核', ''), dot: { fire: '#ff8a4a', water: '#5fb8ff', wind: '#6ff0d8', earth: '#f0c25a' }[id] }))} />
            <Choices label="刻印" value={design.rune} onPick={(rune) => setDesign({ ...design, rune })} items={RUNE_ORDER.map((id) => ({ value: id, text: RUNE_NAME[id] }))} />
            <Stats look={design} />
            <button type="button" className="lx-go" disabled={!frameAvailable(world, design.body)} onClick={makeGolem}>{frameAvailable(world, design.body) ? '錬成する' : `${BODIES[design.body].name}が足りない`}</button>
          </div>}
    </section>
  </div>;
}

function OrdersPanel({ golem, busy, first, armed, onOrders, onDispatch, onRecall, onUnmake }: {
  golem: LiveGolem; busy: boolean; first: boolean; armed: boolean;
  onOrders: (orders: Partial<Orders>) => void; onDispatch: () => void; onRecall: () => void; onUnmake: () => void;
}) {
  const { orders, trip } = golem;
  const capacity = capacityOf(statsOf(golem));
  if (trip) {
    const load = weightOf(trip.cargo);
    return <div className="lx-panel">
      <div className="lx-title"><b>{nameOf(golem)}</b></div>
      <div className="lx-gauge"><span>荷</span><i><b style={{ width: `${(load / capacity) * 100}%` }} /><u style={{ left: `${orders.load * 100}%` }} /></i><em>{load} / {capacity}</em></div>
      <div className="lx-gauge" data-low={golem.fn < orders.keep || undefined}><span>回収機能</span><i><b style={{ width: `${golem.fn}%` }} /><u style={{ left: `${orders.keep}%` }} /></i><em>{Math.round(golem.fn)}%</em></div>
      <p className="lx-state">{trip.dir === 1 ? '白い印まで来たら、自ら引き返す' : `${trip.reason ? REASON[trip.reason] : ''} — 帰路についた`}</p>
      <button type="button" className="lx-go lx-go--recall" disabled={trip.dir === -1} onClick={onRecall}>{trip.dir === -1 ? '帰還中' : '今すぐ呼び戻す'}</button>
    </div>;
  }
  return <div className="lx-panel">
    <div className="lx-title"><b>{nameOf(golem)}</b><button type="button" onClick={onUnmake} data-armed={armed || undefined}>{armed ? '本当に崩す？' : '崩す'}</button></div>
    <Choices label="行き先" value={orders.layer} onPick={(layer) => onOrders({ layer })} items={([1, 2, 3] as Layer[]).map((id) => ({ value: id, text: LAYERS[id].name, sub: LAYER_ORE[id] }))} />
    <Choices label="荷が" value={orders.load} onPick={(load) => onOrders({ load })} items={LOADS.map((item) => ({ value: item.value, text: item.label, sub: 'で戻れ' }))} />
    <label className="lx-keep">
      <span>回収機能が <b>{orders.keep}%</b> を割ったら戻れ</span>
      <input type="range" min={10} max={80} step={5} value={orders.keep} onChange={(event) => onOrders({ keep: Number(event.target.value) })} style={{ '--at': `${((orders.keep - 10) / 70) * 100}%` } as React.CSSProperties} aria-label="引き返す回収機能の割合" />
    </label>
    <button type="button" className="lx-go" data-hint={first || undefined} disabled={busy || golem.forging !== undefined} onClick={onDispatch}>{golem.forging !== undefined ? '錬成中' : busy ? '別の一体が遠征中' : '派遣する'}</button>
  </div>;
}
