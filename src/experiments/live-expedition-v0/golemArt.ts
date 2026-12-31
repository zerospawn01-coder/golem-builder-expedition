/** Procedural golem figure. The build decides the silhouette: frame = mass and texture, reactor = light, sigil = limbs and gear. */
import type { BodyType, CoreType, RuneType } from '../../types';
import type { Ore } from './sim';

export interface Look { body: BodyType; core: CoreType; rune: RuneType }
export interface Pose {
  /** Walk phase in radians; ignored unless walking. */
  stride: number;
  walking: boolean;
  /** 0–1: how far down on its knee. */
  kneel: number;
  /** 0–1 swing of the working arm, or undefined when it is not working. */
  swing?: number;
  fn: number;
  cargo: Ore[];
  capacity: number;
  time: number;
}

type Ctx = CanvasRenderingContext2D;
interface Palette { base: string; light: string; dark: string; line: string }
const PALETTE: Record<BodyType, Palette> = {
  stone: { base: '#7d7a74', light: '#b3aea3', dark: '#45433f', line: '#1d1c1a' },
  iron: { base: '#515e6c', light: '#93a5b6', dark: '#28313b', line: '#10151a' },
  wood: { base: '#80592f', light: '#c49a5c', dark: '#452c14', line: '#1e1207' },
  clay: { base: '#a05a38', light: '#d8946a', dark: '#5b2c18', line: '#2a120a' },
};
export const CORE_LIGHT: Record<CoreType, string> = { fire: '#ff8a4a', water: '#5fb8ff', wind: '#6ff0d8', earth: '#f0c25a' };
export const ORE_LIGHT: Record<Ore, [string, string]> = { wood: ['#a87842', '#5a3a1a'], stone: ['#a39e94', '#55524c'], iron: ['#8fa3b8', '#36414d'], crystal: ['#9fe9ff', '#3f7fe0'], clay: ['#c07a55', '#5e3020'], core: ['#ffd9a0', '#8a5a20'], rune: ['#6ff0d8', '#1d6a5e'] };
const SIZE: Record<BodyType, { w: number; h: number; limb: number; head: number; round: number }> = {
  stone: { w: 68, h: 52, limb: 20, head: 25, round: 5 },
  iron: { w: 64, h: 52, limb: 18, head: 23, round: 3 },
  wood: { w: 43, h: 50, limb: 11, head: 19, round: 4 },
  clay: { w: 60, h: 50, limb: 18, head: 25, round: 18 },
};

const heavyBody = (body: BodyType) => body === 'stone' || body === 'iron';
const glowCache = new Map<string, HTMLCanvasElement>();
/** Soft light drawn additively; cached so phones never pay for blur. */
export function glow(ctx: Ctx, x: number, y: number, radius: number, color: string, alpha = 1) {
  let sprite = glowCache.get(color);
  if (!sprite) {
    sprite = document.createElement('canvas');
    sprite.width = sprite.height = 96;
    const g = sprite.getContext('2d')!;
    const fade = g.createRadialGradient(48, 48, 0, 48, 48, 48);
    fade.addColorStop(0, color); fade.addColorStop(0.35, `${color}66`); fade.addColorStop(1, `${color}00`);
    g.fillStyle = fade; g.fillRect(0, 0, 96, 96);
    glowCache.set(color, sprite);
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha *= Math.max(0, Math.min(1, alpha));
  ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
  ctx.restore();
}

export const hash = (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

function joint(ax: number, ay: number, bx: number, by: number, l1: number, l2: number, bend: number): [number, number] {
  const dx = bx - ax; const dy = by - ay;
  const d = Math.min(l1 + l2 - 0.5, Math.max(1, Math.hypot(dx, dy)));
  const a = Math.atan2(dy, dx) + bend * Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
  return [ax + Math.cos(a) * l1, ay + Math.sin(a) * l1];
}

function segment(ctx: Ctx, ax: number, ay: number, bx: number, by: number, w1: number, w2: number, p: Palette, far: boolean, round: number) {
  const len = Math.hypot(bx - ax, by - ay);
  ctx.save();
  ctx.translate(ax, ay); ctx.rotate(Math.atan2(by - ay, bx - ax));
  const shade = ctx.createLinearGradient(0, -w1 / 2, 0, w1 / 2);
  shade.addColorStop(0, far ? p.dark : p.base); shade.addColorStop(0.45, far ? p.dark : p.base); shade.addColorStop(1, far ? p.line : p.light);
  ctx.fillStyle = shade; ctx.strokeStyle = p.line; ctx.lineWidth = 1.6;
  ctx.beginPath();
  const r = Math.min(round, w2 / 2);
  ctx.moveTo(-w1 * 0.25, -w1 / 2); ctx.lineTo(len, -w2 / 2 );
  ctx.quadraticCurveTo(len + r, 0, len, w2 / 2); ctx.lineTo(-w1 * 0.25, w1 / 2);
  ctx.quadraticCurveTo(-w1 * 0.25 - r, 0, -w1 * 0.25, -w1 / 2);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

function knob(ctx: Ctx, x: number, y: number, r: number, p: Palette, brass: boolean) {
  ctx.fillStyle = brass ? '#8a6532' : p.dark; ctx.strokeStyle = p.line; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  if (brass) { ctx.fillStyle = '#e0bb78'; ctx.beginPath(); ctx.arc(x + r * 0.2, y - r * 0.3, r * 0.35, 0, Math.PI * 2); ctx.fill(); }
}

function blockPath(ctx: Ctx, x: number, y: number, w: number, h: number, body: BodyType, round: number) {
  ctx.beginPath();
  if (body === 'clay') { ctx.roundRect(x, y, w, h, round); return; }
  // Chipped, uneven corners for hewn material; shoulders are wider than the waist.
  const c = body === 'iron' ? 7 : body === 'wood' ? 5 : 9;
  const waist = w * (body === 'wood' ? 0.12 : 0.16);
  ctx.moveTo(x + c, y); ctx.lineTo(x + w - c * 1.2, y); ctx.lineTo(x + w, y + c);
  ctx.lineTo(x + w, y + h * 0.52); ctx.lineTo(x + w - waist, y + h); ctx.lineTo(x + waist, y + h);
  ctx.lineTo(x, y + h * 0.55); ctx.lineTo(x, y + c * 1.1); ctx.closePath();
}

function texture(ctx: Ctx, body: BodyType, x: number, y: number, w: number, h: number, p: Palette) {
  ctx.strokeStyle = p.line; ctx.lineWidth = 1; ctx.globalAlpha *= 0.55;
  ctx.beginPath();
  if (body === 'wood') for (let i = 1; i < 5; i += 1) { const gx = x + (w * i) / 5; ctx.moveTo(gx, y); ctx.bezierCurveTo(gx + 3, y + h * 0.3, gx - 3, y + h * 0.6, gx + 1, y + h); }
  else if (body === 'stone') { ctx.moveTo(x, y + h * 0.42); ctx.lineTo(x + w * 0.4, y + h * 0.38); ctx.lineTo(x + w * 0.5, y + h * 0.7); ctx.lineTo(x + w, y + h * 0.62); ctx.moveTo(x + w * 0.42, y + h * 0.38); ctx.lineTo(x + w * 0.58, y); }
  else if (body === 'iron') { ctx.moveTo(x, y + h * 0.6); ctx.lineTo(x + w, y + h * 0.6); ctx.moveTo(x + w * 0.24, y); ctx.lineTo(x + w * 0.24, y + h); }
  else for (let i = 1; i < 4; i += 1) { ctx.moveTo(x + 3, y + (h * i) / 4); ctx.quadraticCurveTo(x + w / 2, y + (h * i) / 4 + 5, x + w - 3, y + (h * i) / 4 - 1); }
  ctx.stroke();
  ctx.globalAlpha /= 0.55;
  if (body === 'iron') { ctx.fillStyle = '#c79b58'; for (const [rx, ry] of [[0.1, 0.1], [0.9, 0.16], [0.1, 0.5], [0.9, 0.5], [0.35, 0.1], [0.65, 0.1]]) { ctx.beginPath(); ctx.arc(x + w * rx, y + h * ry, 1.7, 0, 7); ctx.fill(); } }
}

/** The carved order: a different mark for each control sigil. */
export function sigilPath(ctx: Ctx, rune: RuneType, x: number, y: number, r: number) {
  ctx.beginPath();
  if (rune === 'attack') { ctx.moveTo(x, y - r); ctx.lineTo(x, y + r); ctx.moveTo(x - r * 0.7, y - r * 0.25); ctx.lineTo(x, y - r); ctx.lineTo(x + r * 0.7, y - r * 0.25); ctx.moveTo(x - r * 0.5, y + r * 0.45); ctx.lineTo(x + r * 0.5, y + r * 0.45); }
  else if (rune === 'defense') { ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.8, y - r * 0.35); ctx.lineTo(x + r * 0.55, y + r * 0.6); ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.55, y + r * 0.6); ctx.lineTo(x - r * 0.8, y - r * 0.35); ctx.closePath(); ctx.moveTo(x, y - r * 0.4); ctx.lineTo(x, y + r * 0.4); }
  else if (rune === 'speed') { for (const o of [-0.55, 0.05, 0.65]) { ctx.moveTo(x - r * 0.7 + o * 4, y + o * r + r * 0.25); ctx.lineTo(x + o * 4, y + o * r - r * 0.3); ctx.lineTo(x + r * 0.7 + o * 4, y + o * r + r * 0.25); } }
  else { ctx.arc(x, y, r * 0.45, 0, Math.PI * 2); ctx.moveTo(x, y - r); ctx.lineTo(x, y - r * 0.45); ctx.moveTo(x, y + r); ctx.lineTo(x, y + r * 0.45); ctx.moveTo(x - r, y); ctx.lineTo(x - r * 0.45, y); ctx.moveTo(x + r, y); ctx.lineTo(x + r * 0.45, y); }
}

export function orePiece(ctx: Ctx, ore: Ore, x: number, y: number, s: number, seed: number) {
  const [light, dark] = ORE_LIGHT[ore];
  ctx.save(); ctx.translate(x, y); ctx.rotate((hash(seed) - 0.5) * 1.2);
  ctx.fillStyle = dark; ctx.strokeStyle = '#0c0a09'; ctx.lineWidth = 1;
  ctx.beginPath();
  if (ore === 'crystal') { ctx.moveTo(0, -s * 1.5); ctx.lineTo(s * 0.7, -s * 0.4); ctx.lineTo(s * 0.4, s * 0.7); ctx.lineTo(-s * 0.4, s * 0.7); ctx.lineTo(-s * 0.7, -s * 0.4); }
  else if (ore === 'wood') ctx.roundRect(-s, -s * 0.45, s * 2, s * 0.9, 2);
  else { ctx.moveTo(-s * 0.9, -s * 0.2); ctx.lineTo(-s * 0.2, -s * 0.85); ctx.lineTo(s * 0.8, -s * 0.4); ctx.lineTo(s * 0.8, s * 0.5); ctx.lineTo(-s * 0.5, s * 0.75); }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = light; ctx.beginPath();
  if (ore === 'crystal') { ctx.moveTo(0, -s * 1.5); ctx.lineTo(0, s * 0.6); ctx.lineTo(-s * 0.4, s * 0.7); ctx.lineTo(-s * 0.7, -s * 0.4); }
  else if (ore === 'wood') ctx.rect(-s, -s * 0.45, s * 2, s * 0.35);
  else { ctx.moveTo(-s * 0.2, -s * 0.85); ctx.lineTo(s * 0.8, -s * 0.4); ctx.lineTo(0, -s * 0.05); }
  ctx.closePath(); ctx.fill();
  ctx.restore();
  if (ore === 'crystal') glow(ctx, x, y - s * 0.3, s * 3, '#6fd0ff', 0.6);
}

/** Draws the golem standing at the origin (feet on y = 0), facing +x. About 118 px tall at scale 1. */
export function drawGolem(ctx: Ctx, look: Look, pose: Pose) {
  const p = PALETTE[look.body];
  const size = SIZE[look.body];
  const light = CORE_LIGHT[look.core];
  const worn = 1 - pose.fn / 100;
  const quick = look.rune === 'speed';
  const limb = size.limb * (quick ? 0.86 : 1);
  const leg = quick ? 26 : heavyBody(look.body) ? 19 : 22;
  const heavy = heavyBody(look.body);
  const breath = Math.sin(pose.time * 1.6) * 0.8;
  const step = pose.walking ? pose.stride : 0;
  const bob = pose.walking ? Math.abs(Math.sin(step)) * (heavy ? 3.4 : 2.4) : breath;
  const k = pose.kneel;
  const swing = pose.swing;
  const lean = (pose.walking ? 0.12 : 0.06) + k * 0.55 + worn * 0.13 + (swing !== undefined ? 0.16 + swing * 0.14 : 0);

  const hipY = -(leg * 1.86) + bob + k * leg * 1.05;
  const hipX = -k * 3;
  const hips = size.w * 0.26;

  const foot = (offset: number): [number, number] => {
    if (!pose.walking) return [offset === 0 ? -size.w * 0.2 : size.w * 0.26, 0];
    const t = (((step / Math.PI + offset) % 2) + 2) % 2;
    const reach = quick ? 21 : 16;
    return t < 1 ? [reach - t * reach * 2, 0] : [-reach + (t - 1) * reach * 2, -Math.sin((t - 1) * Math.PI) * 9];
  };
  const drawLeg = (offset: number, far: boolean) => {
    let [fx, fy] = foot(offset);
    const sx = hipX + (far ? hips * 0.6 : -hips * 0.4);
    if (k > 0) { fx = far ? fx * (1 - k) + 17 * k : fx * (1 - k) - 22 * k; fy *= 1 - k; }
    const [kx, ky] = joint(sx, hipY, fx, fy - 5, leg, leg, -1);
    segment(ctx, sx, hipY, kx, ky, limb * 1.12, limb * 0.92, p, far, size.round);
    segment(ctx, kx, ky, fx, fy - 5, limb * 0.92, limb * 1.05, p, far, size.round);
    knob(ctx, kx, ky, limb * 0.36, p, look.body !== 'clay');
    ctx.fillStyle = far ? p.dark : p.base; ctx.strokeStyle = p.line; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(fx - limb * 0.62, fy - 8, limb * 1.6, 8, [size.round, size.round, 1, 1]); ctx.fill(); ctx.stroke();
  };

  // Shoulder frame, rotated about the hips.
  const cos = Math.cos(lean); const sin = Math.sin(lean);
  const at = (lx: number, ly: number): [number, number] => [hipX + lx * cos - ly * sin, hipY + lx * sin + ly * cos];
  const nearShoulder = at(-size.w * 0.2, -size.h * 0.8);
  const farShoulder = at(size.w * 0.42, -size.h * 0.78);
  const armLen = quick ? 25 : 26;

  const drawArm = (far: boolean) => {
    const shoulder = far ? farShoulder : nearShoulder;
    const sway = pose.walking ? Math.sin(step + (far ? 0 : Math.PI)) * 9 : 0;
    let hx = shoulder[0] + (far ? 6 : 3) + sway; let hy = shoulder[1] + 43 + worn * 3;
    if (k > 0) { const gx = far ? shoulder[0] + 9 : shoulder[0] + 24; hx = hx * (1 - k) + gx * k; hy = hy * (1 - k) + (far ? -7 : -17) * k; }
    if (swing !== undefined && !far) {
      const a = -1.9 + swing * 2.55;
      hx = shoulder[0] + Math.cos(a) * 48; hy = shoulder[1] + Math.sin(a) * 44;
    } else if (swing !== undefined) { hx = shoulder[0] + 20; hy = shoulder[1] + 30; }
    const [ex, ey] = joint(shoulder[0], shoulder[1], hx, hy, armLen, armLen, swing !== undefined && !far ? -1 : 1);
    segment(ctx, shoulder[0], shoulder[1], ex, ey, limb * 1.05, limb * 0.86, p, far, size.round);
    segment(ctx, ex, ey, hx, hy, limb * 0.9, limb * 1.25, p, far, size.round);
    knob(ctx, ex, ey, limb * 0.34, p, look.body !== 'clay');
    if (!far) drawTool(ctx, look, hx, hy, Math.atan2(hy - ey, hx - ex), limb, p);
  };

  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  drawArm(true);
  drawLeg(1, true);

  // Pack frame on the back, sized by what this golem can carry, filling as it works.
  ctx.save();
  ctx.translate(hipX, hipY); ctx.rotate(lean);
  const rows = Math.ceil(pose.capacity / 3);
  const crateH = 15 + rows * 8; const crateW = 31;
  const cx = -size.w * 0.44 - crateW; const cy = -size.h * 0.12 - crateH;
  ctx.strokeStyle = '#3a2814'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(cx + crateW - 2, cy + 7); ctx.lineTo(-size.w * 0.1, -size.h * 0.9); ctx.moveTo(cx + crateW - 2, cy + crateH - 5); ctx.lineTo(-size.w * 0.2, -size.h * 0.12); ctx.stroke();
  ctx.fillStyle = '#1b130c'; ctx.fillRect(cx, cy + 4, crateW, crateH - 4);
  for (let i = 0; i < rows + 1; i += 1) {
    const y = cy + crateH - 4 - i * 8; ctx.fillStyle = i % 2 ? '#5d4122' : '#6b4b28'; ctx.globalAlpha *= 0.82; ctx.fillRect(cx, y, crateW, 3.4); ctx.globalAlpha /= 0.82;
  }
  let used = 0;
  pose.cargo.forEach((ore, index) => {
    const slot = used; used += ore === 'crystal' ? 2 : 1;
    orePiece(ctx, ore, cx + 6.5 + (slot % 3) * 9, cy + crateH - 6 - Math.floor(slot / 3) * 8, ore === 'crystal' ? 6.5 : 5.8, index + 3);
  });
  ctx.fillStyle = '#7b5830'; ctx.strokeStyle = '#1a1008'; ctx.lineWidth = 1.2;
  for (const px of [cx - 2, cx + crateW - 3]) { ctx.beginPath(); ctx.rect(px, cy - 2, 5, crateH + 4); ctx.fill(); ctx.stroke(); }
  ctx.fillStyle = '#d3a866'; for (const px of [cx - 2, cx + crateW - 3]) for (const py of [cy + 1, cy + crateH - 3]) ctx.fillRect(px + 1.4, py, 2.2, 2.2);
  ctx.restore();

  drawLeg(0, false);

  // Torso.
  ctx.save();
  ctx.translate(hipX, hipY); ctx.rotate(lean);
  const tx = -size.w / 2; const ty = -size.h;
  ctx.fillStyle = p.dark; ctx.strokeStyle = p.line; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.roundRect(-size.w * 0.3, -9, size.w * 0.6, 15, size.round); ctx.fill(); ctx.stroke();
  const shade = ctx.createLinearGradient(tx, 0, -tx, ty * 0.4);
  shade.addColorStop(0, p.dark); shade.addColorStop(0.55, p.base); shade.addColorStop(1, p.light);
  blockPath(ctx, tx, ty, size.w, size.h, look.body, size.round); ctx.fillStyle = shade; ctx.fill();
  ctx.save(); ctx.clip(); texture(ctx, look.body, tx, ty, size.w, size.h, p);
  // Cracks open as the golem wears down.
  const cracks = Math.floor(worn * 9);
  ctx.strokeStyle = '#080605'; ctx.lineWidth = 1.7; ctx.beginPath();
  for (let i = 0; i < cracks; i += 1) {
    let x = tx + hash(i + 2) * size.w; let y = ty + hash(i + 31) * size.h; ctx.moveTo(x, y);
    for (let j = 0; j < 3; j += 1) { x += (hash(i * 7 + j) - 0.5) * 18; y += (hash(i * 5 + j + 9) - 0.3) * 13; ctx.lineTo(x, y); }
  }
  ctx.stroke(); ctx.restore();
  blockPath(ctx, tx, ty, size.w, size.h, look.body, size.round); ctx.strokeStyle = p.line; ctx.lineWidth = 1.8; ctx.stroke();
  // Cool rim light from the ruin behind it.
  ctx.strokeStyle = 'rgba(150,200,225,0.35)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(tx + 7, ty + 1.5); ctx.lineTo(-tx - 9, ty + 1.5); ctx.stroke();

  // Reactor behind the carved sigil: dims and flickers with wear.
  const flicker = worn > 0.55 ? 0.55 + 0.45 * Math.sin(pose.time * 23) * Math.sin(pose.time * 7.3) : 1;
  const power = (0.35 + 0.65 * (pose.fn / 100)) * flicker;
  const sx = size.w * 0.2; const sy = -size.h * 0.5; const sr = Math.min(12.5, size.w * 0.22);
  ctx.fillStyle = '#0b0908'; ctx.strokeStyle = '#8a6532'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(sx, sy, sr + 2.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  glow(ctx, sx, sy, sr * 2.7, light, 0.5 * power);
  ctx.save(); ctx.globalAlpha *= 0.35 + 0.65 * Math.max(0, power); ctx.strokeStyle = light; ctx.lineWidth = 2; sigilPath(ctx, look.rune, sx, sy, sr * 0.72); ctx.stroke(); ctx.restore();

  // Head, set low between the shoulders.
  const hx = size.w * 0.27; const hy = ty - size.head * 0.24 + worn * 4;
  const headShade = ctx.createLinearGradient(hx - size.head * 0.5, hy, hx + size.head * 0.6, hy - size.head * 0.3); headShade.addColorStop(0, p.dark); headShade.addColorStop(0.6, p.base); headShade.addColorStop(1, p.light);
  ctx.fillStyle = headShade; ctx.strokeStyle = p.line; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.roundRect(hx - size.head * 0.5, hy - size.head * 0.36, size.head * 1.08, size.head * 0.86, [size.round + 3, size.round + 1, 3, 3]); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#070606'; ctx.beginPath(); ctx.roundRect(hx - size.head * 0.06, hy - size.head * 0.1, size.head * 0.6, size.head * 0.26, 2); ctx.fill();
  ctx.save(); ctx.globalAlpha *= 0.25 + 0.75 * Math.max(0, power); ctx.fillStyle = light; ctx.fillRect(hx + size.head * 0.12, hy - size.head * 0.03, size.head * 0.3, size.head * 0.12); ctx.restore();
  glow(ctx, hx + size.head * 0.3, hy + 1, size.head * 0.62, light, 0.6 * power);
  if (look.body === 'wood') { ctx.strokeStyle = p.dark; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(hx - 4, hy - 7); ctx.lineTo(hx - 9, hy - 17); ctx.lineTo(hx - 15, hy - 20); ctx.moveTo(hx - 8, hy - 14); ctx.lineTo(hx - 4, hy - 22); ctx.stroke(); }

  if (look.rune === 'regen') {
    for (let i = 0; i < 7; i += 1) { ctx.fillStyle = i % 2 ? '#5f8a4c' : '#88b060'; ctx.beginPath(); ctx.ellipse(tx + 5 + hash(i) * size.w * 0.75, ty + 1 - hash(i + 4) * 4, 4.4, 2.6, hash(i + 9) * 3, 0, 7); ctx.fill(); }
  }
  ctx.restore();

  drawArm(false);
  if (look.rune === 'defense') {
    // Pauldron over the near shoulder.
    ctx.save(); ctx.translate(nearShoulder[0], nearShoulder[1]); ctx.rotate(lean); ctx.scale(size.limb / 15, size.limb / 15);
    ctx.fillStyle = '#6d5230'; ctx.strokeStyle = '#1d1409'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(-15, 9); ctx.lineTo(-16, -6); ctx.quadraticCurveTo(0, -20, 16, -6); ctx.lineTo(17, 10); ctx.quadraticCurveTo(0, 2, -15, 9); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#d3a866'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-13, -5); ctx.quadraticCurveTo(0, -16, 13, -5); ctx.stroke(); ctx.restore();
  }
}

function drawTool(ctx: Ctx, look: Look, x: number, y: number, angle: number, limb: number, p: Palette) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
  if (look.rune === 'attack') {
    // A hammer-fist for breaking.
    ctx.fillStyle = '#4c5661'; ctx.strokeStyle = '#0f1215'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.roundRect(-2, -limb * 0.95 - 3, 17, limb * 1.9 + 6, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#c79b58'; ctx.fillRect(1, -limb * 0.95 - 1, 3, limb * 1.9 + 2);
  } else {
    ctx.fillStyle = p.base; ctx.strokeStyle = p.line; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(2, 0, limb * 0.68, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#9aa6b1';
    for (const o of [-0.5, 0, 0.5]) { ctx.beginPath(); ctx.moveTo(limb * 0.4, o * limb - 2.6); ctx.lineTo(limb * 1.3, o * limb * 0.6); ctx.lineTo(limb * 0.4, o * limb + 2.6); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  }
  ctx.restore();
}

export function drawWreck(ctx: Ctx, look: Look, cargo: Ore[], seed: number) {
  const p = PALETTE[look.body]; const size = SIZE[look.body];
  ctx.save(); ctx.lineJoin = 'round';
  for (let i = 0; i < 6; i += 1) {
    const x = (hash(seed + i) - 0.5) * 78; const w = size.limb * (0.9 + hash(seed + i * 3) * 0.8);
    ctx.save(); ctx.translate(x, -w * 0.35); ctx.rotate((hash(seed + i * 5) - 0.5) * 1.4);
    ctx.fillStyle = i % 2 ? p.dark : p.base; ctx.strokeStyle = p.line; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect(-w * 0.7, -w * 0.4, w * 1.4, w * 0.8, size.round); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  ctx.save(); ctx.translate(4, -13); ctx.rotate(-0.42);
  ctx.fillStyle = p.base; ctx.strokeStyle = p.line; ctx.lineWidth = 1.8; blockPath(ctx, -size.w / 2, -size.h * 0.4, size.w, size.h * 0.8, look.body, size.round); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#0b0908'; ctx.beginPath(); ctx.arc(4, 0, 11, 0, 7); ctx.fill();
  ctx.strokeStyle = '#4a4640'; ctx.lineWidth = 1.6; sigilPath(ctx, look.rune, 4, 0, 7); ctx.stroke(); ctx.restore();
  cargo.forEach((ore, index) => orePiece(ctx, ore, -34 + (index % 6) * 9, -5 - Math.floor(index / 6) * 7, 5, index + seed));
  ctx.restore();
}
