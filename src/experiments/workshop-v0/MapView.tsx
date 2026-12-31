import React, { useEffect, useRef } from 'react';
import { PLACES, SITES, type PlaceId } from './places';
import { SEALS, onMap, placeName, told, type Shop } from './shop';

/** Where things lie on the sheet, in hundredths of its width and height. */
const SPOT: Record<PlaceId | 'home', [number, number]> = {
  home: [49, 74], region_quarry: [25, 60], region_forest: [73, 58], region_sea: [18, 87], region_volcano: [15, 34], region_sky: [51, 40],
  region_mine: [85, 34], region_marsh: [83, 87], region_ruins: [36, 11], region_foundry: [79, 11],
};
/** Hand-inked signs, about forty units wide. */
const SIGN: Record<PlaceId | 'home', string> = {
  home: 'M-15 10V-4L0-15 15-4V10ZM-5 10V1H5V10M8-10V-18H12V-7',
  region_quarry: 'M-19 10L-13-3H-6L-3-10H6L9-3H14L19 10ZM-10 4H-2M3 0H9M2 6H12',
  region_forest: 'M-12 11V5M-19 5L-12-10-5 5ZM2 12V6M-6 6L2-14 10 6ZM14 11V6M8 6L14-6 20 6Z',
  region_sea: 'M-13 1Q-11-14 0-14T13 1M-18 6Q-12 0-6 6T6 6 18 6M-14 12Q-8 7-2 12T10 12',
  region_mine: 'M-18 11L-7-12H7L18 11ZM-6 11V1Q0-6 6 1V11M-6 3H6',
  region_volcano: 'M-20 11L-6-8Q0-4 6-8L20 11ZM-3-12Q-7-15-3-18M4-12Q8-15 4-19M-4-2L-7 6M4-2L6 5',
  region_sky: 'M-16 0H16L7 9 2 6-3 13-8 6ZM-9 0V-9H-4V0M4 0V-12H9V0M-20-6H-15M14-9H21',
  region_marsh: 'M-19 10H19M-12 10Q-13-2-9-9M-8 10V-3M5 10Q4 0 8-6M10 10V1M-4 4Q0 0 3 4M-16-10Q-12-14-8-11M4-11Q9-15 14-11',
  region_ruins: 'M-19 11H19M-15 11V-6H-9V11M9 11V-6H15V11M-19-6L0-17 19-6ZM-4 11V0H4V11',
  // What one goes there for, drawn as in an old book of alchemy: the heart itself. In red from the start, in black once a golem has been there.
  region_foundry: 'M-3-9V-17H2V-11Q4-15 9-14L10-9Q15-5 13 2 10 11 0 16-12 10-13 1-13-7-3-9ZM-8-8L-11-14M-3.2 1A3.2 3.2 0 1 0 3.2 1A3.2 3.2 0 1 0 -3.2 1M0 4.2V10M-3-.5L-8-3M3-.5L8-4',
};
/** How far a way swings out, where it would run over a name otherwise. */
const BEND: Partial<Record<PlaceId, number>> = { region_volcano: 0.27, region_marsh: 0.27, region_mine: 0.05 };
/** From where the way leads on: where its legend lies, or what it lies behind. */
const comesFrom = (shop: Shop, id: PlaceId): PlaceId | 'home' | undefined => {
  if (id === 'region_quarry' || id === 'region_forest') return 'home'; if (SITES[id].sealed) return shop.places.includes(id) ? 'region_ruins' : undefined;
  const found = told(shop, id)[0]; return PLACES.find((from) => SITES[from].relics?.some((relic) => (found ? relic.id === found : shop.reached.includes(id) && shop.reached.includes(from) && relic.id.startsWith(`lg-${id.slice(7)}`))));
};
/** How a place stands on the map: a mark that a legend has since been found for counts as new. */
const inkOf = (shop: Shop, id: PlaceId) => { const state = onMap(shop, id); return state && `map:${id}:${state === 'known' ? 'known' : SITES[id].sealed ? (shop.places.includes(id) ? 'open' : 'shut') : told(shop, id).length}`; };
/** Something on the map the player has not looked at yet. */
export const newsOnMap = (shop: Shop) => PLACES.flatMap((id) => { const ink = inkOf(shop, id); return ink && !shop.knows.includes(ink) ? [ink] : []; });

/** Old paper: drawn once for its size, never while the map is in use. */
function drawPaper(canvas: HTMLCanvasElement, rose: boolean) {
  const w = canvas.clientWidth; const h = canvas.clientHeight; const c = canvas.getContext('2d'); if (!w || !h || !c) return; const ratio = Math.min(2, window.devicePixelRatio || 1); canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); c.scale(ratio, ratio);
  let seed = 7; const roll = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  // The edge is torn: a slow wander with small bites taken out of it.
  const edge: Array<[number, number]> = []; const round = 2 * (w + h); let drift = 0;
  for (let at = 0; at < round; at += 5) { drift = drift * 0.86 + (roll() - 0.5) * 2.6; const bite = 5 + drift + (roll() < 0.05 ? roll() * 5 : 0); edge.push(at < w ? [at, bite] : at < w + h ? [w - bite, at - w] : at < 2 * w + h ? [2 * w + h - at, h - bite] : [bite, round - at]); }
  const trace = () => { c.beginPath(); edge.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
  c.save(); trace(); c.shadowColor = '#000c'; c.shadowBlur = 12; c.shadowOffsetY = 4; c.fillStyle = '#c69d61'; c.fill(); c.restore();
  c.save(); trace(); c.clip(); const wide = Math.max(w, h);
  const glow = c.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, wide * 0.72); glow.addColorStop(0, '#dcbb80'); glow.addColorStop(0.55, '#cba467'); glow.addColorStop(0.85, '#a87b43'); glow.addColorStop(1, '#6f4720'); c.fillStyle = glow; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i += 1) { const x = roll() * w; const y = roll() * h; const r = 12 + roll() * roll() * 95; const stain = c.createRadialGradient(x, y, r * 0.2, x, y, r); const tone = i % 3 ? '92,56,20' : '244,218,160'; stain.addColorStop(0, `rgba(${tone},${0.03 + roll() * 0.06})`); stain.addColorStop(1, `rgba(${tone},0)`); c.fillStyle = stain; c.fillRect(x - r, y - r, r * 2, r * 2); }
  for (let i = 0; i < w * h / 230; i += 1) { const x = roll() * w; const y = roll() * h; const a = roll() * 6.3; const l = 2 + roll() * 7; c.strokeStyle = roll() < 0.6 ? 'rgba(74,42,14,.09)' : 'rgba(255,236,190,.11)'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); }
  // It has been folded many times.
  const crease = (x: number, y: number, u: number, v: number) => { const across = x === u; for (const [off, tone] of [[0, 'rgba(70,38,12,.26)'], [1.2, 'rgba(255,238,196,.3)']] as const) { c.strokeStyle = tone; c.lineWidth = 1; c.beginPath(); c.moveTo(x + (across ? off : 0), y + (across ? 0 : off)); c.lineTo(u + (across ? off : 0), v + (across ? 0 : off)); c.stroke(); } };
  crease(w * 0.335, 0, w * 0.335, h); crease(w * 0.67, 0, w * 0.67, h); crease(0, h * 0.505, w, h * 0.505);
  trace(); c.strokeStyle = 'rgba(48,24,6,.5)'; c.lineWidth = 9; c.filter = 'blur(4px)'; c.stroke(); c.filter = 'none'; c.lineWidth = 1.6; c.stroke();
  // A compass rose in the corner; the rest is left for the golems to fill.
  if (rose) { c.translate(31, 34); c.strokeStyle = c.fillStyle = 'rgba(58,32,12,.62)'; c.lineWidth = 1; c.beginPath(); c.arc(0, 0, 9, 0, 6.3); c.stroke(); for (let i = 0; i < 8; i += 1) { const long = i % 2 ? 9 : 17; c.beginPath(); c.moveTo(0, -long); c.lineTo(2.6, 0); c.lineTo(0, 0); c.closePath(); c.fill(); c.beginPath(); c.moveTo(0, -long); c.lineTo(-2.6, 0); c.lineTo(0, 0); c.closePath(); c.stroke(); c.rotate(Math.PI / 4); } }
  c.restore();
}
/** A sheet of it, as large as what it lies under. */
export const Paper: React.FC<{ rose?: boolean }> = ({ rose = false }) => {
  const paper = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const canvas = paper.current; if (!canvas) return undefined; let size = ''; const draw = () => { const next = `${canvas.clientWidth}x${canvas.clientHeight}`; if (next !== size) { size = next; drawPaper(canvas, rose); } }; draw(); const watch = new ResizeObserver(draw); watch.observe(canvas); return () => watch.disconnect(); }, [rose]);
  return <canvas ref={paper} aria-hidden />;
};

/** The way out: a sheet that starts nearly blank, marked by what golems bring home and drawn in where they have been. */
export const MapView: React.FC<{ shop: Shop; asked?: PlaceId; bloom: string[]; canEnter: (id: PlaceId) => boolean; onPick: (id: PlaceId) => void }> = ({ shop, asked, bloom, canEnter, onPick }) => {
  const shown = PLACES.flatMap((id) => { const state = onMap(shop, id); return state ? [{ id, state, from: comesFrom(shop, id), fresh: bloom.indexOf(inkOf(shop, id)!) }] : []; });
  return <div className="ws-map"><div className="ws-sheet">
    <Paper rose />
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>{shown.map(({ id, state, from, fresh }) => { if (!from) return null; const [x, y] = SPOT[from]; const [u, v] = SPOT[id]; const bend = BEND[id] ?? 0.13; return <path key={id + state} d={`M${x} ${y}Q${(x + u) / 2 + (v - y) * bend} ${(y + v) / 2 - (u - x) * bend} ${u} ${v}`} vectorEffect="non-scaling-stroke" data-dim={state === 'mark' || undefined} data-fresh={fresh >= 0 || undefined} />; })}</svg>
    <span className="ws-pin" style={{ left: `${SPOT.home[0]}%`, top: `${SPOT.home[1]}%` }}><svg viewBox="-22 -22 44 44" aria-hidden><path d={SIGN.home} /></svg><b>工房</b></span>
    {shown.map(({ id, state, fresh }) => { const pieces = told(shop, id).length; const torn = id === 'region_ruins' && state === 'mark' && pieces > 0; return <button key={id + state} type="button" className="ws-pin" style={{ left: `${SPOT[id][0]}%`, top: `${SPOT[id][1]}%`, '--at': `${Math.max(0, fresh) * 0.16}s` } as React.CSSProperties} data-state={state} data-fresh={fresh >= 0 || undefined} data-shut={!canEnter(id) || undefined} data-hint={(id === 'region_quarry' && !shop.knows.includes('send')) || undefined} aria-pressed={asked === id} onClick={() => onPick(id)}>
      <svg viewBox="-22 -22 44 44" aria-hidden>{state === 'known' || SITES[id].sealed ? <path d={SIGN[id]} /> : <><circle r="17" /><path d="M-6-6L6 6M6-6L-6 6" /></>}</svg><b>{placeName(shop, id)}</b>
      {torn ? <small>{pieces}／3</small> : id === 'region_ruins' && state === 'known' ? <small>{shop.seals < SEALS ? `封印 ${shop.seals}/${SEALS}` : '開封済'}</small> : null}</button>; })}
  </div></div>;
};
