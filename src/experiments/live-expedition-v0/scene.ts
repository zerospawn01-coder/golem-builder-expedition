/** The scrying mirror: draws the ruin and whatever the expedition is doing right now. Presentation only. */
import { CORE_LIGHT, drawGolem, drawWreck, glow, hash, orePiece, sigilPath, type Look } from './golemArt';
import {
  FIELDS, FORGE_SECONDS, LAYERS, ROCKFALLS, RUBBLE_X, SEALS, VEINS, WORLD_END,
  capacityOf, gravityAt, statsOf, type LiveGolem, type Ore, type SimEvent, type World,
} from './sim';

type Ctx = CanvasRenderingContext2D;
interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; light?: boolean; gravity: number }
interface Floating { x: number; y: number; text: string; life: number; color: string }
interface Flying { ore: Ore; x: number; t: number }

export interface Subject { golem?: LiveGolem; ghost?: Look }

const M = 27; // pixels per metre at 300 px height
const TEAL = '#6ff0d8';

export class Scene {
  private particles: Particle[] = [];
  private floats: Floating[] = [];
  private flying: Flying[] = [];
  private cam = 0;
  private shake = 0;
  private flash = 0;
  private time = 0;
  private stride = 0;
  private lastX = 0;
  private swing = 0;
  private rockShown = 0;

  /** React to what the simulation just did. */
  notify(event: SimEvent) {
    if (event.kind === 'kneel') { this.shake = 7; this.burst(event.x, 0, 16, '#9a927f', 60); this.say(event.x, `−${Math.round(event.amount!)}`, '#ff8f6b'); }
    if (event.kind === 'rockHit') { this.shake = 9; this.burst(event.x, 70, 12, '#b6ad9b', 110); this.say(event.x, `−${Math.round(event.amount!)}`, '#ff8f6b'); }
    if (event.kind === 'rockMiss') { this.shake = Math.max(this.shake, 3); this.burst(event.x, 0, 12, '#8d8576', 80); }
    if (event.kind === 'strike') this.burst(event.x + 1.5, 22, 7, '#ffd28a', 130, true);
    if (event.kind === 'crash') { this.shake = Math.max(this.shake, 4); this.burst(event.x - 0.3, 40, 10, '#a49a88', 100); this.swing = 1; }
    if (event.kind === 'open') { this.shake = 12; this.flash = 0.5; this.burst(event.x, 40, 40, '#a49a88', 170); }
    if (event.kind === 'ore') this.flying.push({ ore: event.ore, x: event.x + 1.6, t: 0 });
    if (event.kind === 'turn') this.flash = 0.35;
    if (event.kind === 'fallen') { this.shake = 14; this.burst(event.x, 30, 40, '#a49a88', 150); }
    if (event.kind === 'forged') { this.flash = 0.6; this.burst(-1, 40, 26, TEAL, 140, true); }
  }

  private say(x: number, text: string, color: string) { this.floats.push({ x, y: 128, text, life: 1.4, color }); }
  private burst(x: number, y: number, count: number, color: string, speed: number, light = false) {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI; const v = speed * (0.35 + Math.random() * 0.8);
      const life = 0.35 + Math.random() * 0.6;
      this.particles.push({ x: x * M + (Math.random() - 0.5) * 20, y: y + Math.random() * 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, size: 1.5 + Math.random() * (light ? 1.5 : 4), color, light, gravity: light ? 260 : 320 });
    }
    if (this.particles.length > 260) this.particles.splice(0, this.particles.length - 260);
  }

  draw(ctx: Ctx, width: number, height: number, dt: number, world: World, subject: Subject) {
    this.time += dt;
    const away = world.golems.find((golem) => golem.trip);
    const trip = away?.trip;
    const zoom = height / 300;
    const viewW = width / zoom; // work in 300-px-tall space
    const targetCam = trip ? trip.x + trip.dir * 1.6 : -1.2;
    this.cam += (targetCam - this.cam) * (Math.abs(targetCam - this.cam) > 25 ? 1 : Math.min(1, dt * 3.2));
    this.shake = Math.max(0, this.shake - dt * 22);
    this.flash = Math.max(0, this.flash - dt);

    ctx.save();
    ctx.scale(zoom, zoom);
    ctx.clearRect(0, 0, viewW, 300);
    const ox = this.shake ? (Math.random() - 0.5) * this.shake : 0; const oy = this.shake ? (Math.random() - 0.5) * this.shake * 0.6 : 0;
    ctx.save();
    ctx.translate(ox, oy);
    const left = this.cam * M - viewW / 2;
    this.backdrop(ctx, viewW, left);
    ctx.save();
    ctx.translate(-left, 238); // ground line; world px from here, y up is negative
    this.ground(ctx, left, viewW);
    this.gate(ctx, world);
    this.fields(ctx, left, viewW);
    this.veins(ctx, left, viewW, trip?.dug);
    this.chains(ctx, left, viewW);
    for (const wreck of world.wrecks) if (wreck.x * M > left - 80 && wreck.x * M < left + viewW + 80) { ctx.save(); ctx.translate(wreck.x * M, 4); drawWreck(ctx, wreck, wreck.cargo, Number(wreck.id.replace(/\D/g, '')) || 1); ctx.restore(); }
    this.rubble(ctx, world.rubble);
    if (away) this.traveller(ctx, away, dt); else this.home(ctx, subject);
    this.rockfall(ctx, trip?.rock);
    this.effects(ctx, dt, trip);
    ctx.restore();
    this.foreground(ctx, viewW, left);
    ctx.restore();
    if (this.flash > 0) { ctx.fillStyle = `rgba(111,240,216,${this.flash * 0.35})`; ctx.fillRect(0, 0, viewW, 300); }
    if (away && trip) this.route(ctx, viewW, away, world);
    ctx.restore();
  }

  private backdrop(ctx: Ctx, w: number, left: number) {
    const depth = Math.max(0, Math.min(1, this.cam / WORLD_END));
    const sky = ctx.createLinearGradient(0, 0, 0, 240);
    const mix = (a: number[], b: number[]) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * depth)).join(',')})`;
    sky.addColorStop(0, mix([17, 24, 34], [14, 10, 26])); sky.addColorStop(0.55, mix([52, 70, 86], [48, 38, 80])); sky.addColorStop(1, mix([24, 32, 42], [22, 16, 38]));
    ctx.fillStyle = sky; ctx.fillRect(-20, -20, w + 40, 340);

    // Far arches.
    const far = 0.22; const gap = 150;
    for (let i = Math.floor((left * far) / gap) - 1; i * gap - left * far < w + gap; i += 1) {
      const x = i * gap - left * far; const tall = 150 + hash(i) * 50;
      ctx.fillStyle = `rgba(${mix([30, 42, 54], [30, 24, 52]).slice(4, -1)},0.9)`;
      ctx.beginPath(); ctx.moveTo(x, 240); ctx.lineTo(x, 240 - tall); ctx.lineTo(x + 150, 240 - tall); ctx.lineTo(x + 150, 240); ctx.lineTo(x + 122, 240);
      ctx.lineTo(x + 122, 240 - tall * 0.55); ctx.quadraticCurveTo(x + 75, 240 - tall * 1.02, x + 28, 240 - tall * 0.55); ctx.lineTo(x + 28, 240); ctx.closePath(); ctx.fill();
      ctx.fillStyle = mix([20, 29, 38], [20, 15, 36]); ctx.fillRect(x - 4, 240 - tall - 9, 158, 10);
    }
    // Light shafts through the broken vault.
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i += 1) {
      const x = ((((i * 190 - left * 0.3) % 760) + 760) % 760) - 120;
      const shaft = ctx.createLinearGradient(x, 0, x + 60, 240);
      shaft.addColorStop(0, `rgba(150,195,225,${0.17 * (1 - depth * 0.75)})`); shaft.addColorStop(1, 'rgba(150,195,225,0)');
      ctx.fillStyle = shaft; ctx.beginPath(); ctx.moveTo(x, -10); ctx.lineTo(x + 34, -10); ctx.lineTo(x + 130, 240); ctx.lineTo(x + 50, 240); ctx.fill();
    }
    ctx.restore();
    // Fog bank.
    const fog = ctx.createLinearGradient(0, 150, 0, 240); fog.addColorStop(0, 'rgba(110,140,160,0)'); fog.addColorStop(1, depth > 0.6 ? 'rgba(120,95,180,0.28)' : 'rgba(120,155,175,0.26)');
    ctx.fillStyle = fog; ctx.fillRect(-20, 150, w + 40, 90);

    // Carved pillars.
    const mid = 0.55; const step = 205;
    for (let i = Math.floor((left * mid) / step) - 1; i * step - left * mid < w + step; i += 1) {
      const x = i * step - left * mid + hash(i + 50) * 60; const pw = 40 + hash(i + 7) * 16; const broken = hash(i + 21) > 0.72 ? 70 + hash(i) * 60 : -20;
      const shade = ctx.createLinearGradient(x, 0, x + pw, 0); shade.addColorStop(0, '#0e1319'); shade.addColorStop(0.35, mix([49, 58, 66], [48, 42, 68])); shade.addColorStop(1, '#0a0d12');
      ctx.fillStyle = shade; ctx.beginPath(); ctx.moveTo(x, 240); ctx.lineTo(x, broken + 8); ctx.lineTo(x + pw * 0.4, broken); ctx.lineTo(x + pw * 0.6, broken + 12); ctx.lineTo(x + pw, broken + 4); ctx.lineTo(x + pw, 240); ctx.fill();
      ctx.fillStyle = '#141a21'; ctx.fillRect(x - 6, 222, pw + 12, 18); if (broken < 0) ctx.fillRect(x - 6, 24, pw + 12, 10);
      ctx.strokeStyle = 'rgba(5,7,10,0.7)'; ctx.lineWidth = 1.2; ctx.beginPath();
      for (let y = 64; y < 220; y += 36) if (y > broken + 14) { ctx.moveTo(x, y); ctx.lineTo(x + pw, y + 2); } ctx.stroke();
      const pulse = 0.35 + 0.3 * Math.sin(this.time * 1.1 + i * 2);
      ctx.save(); ctx.globalAlpha = pulse; ctx.strokeStyle = depth > 0.62 ? '#c79bff' : TEAL; ctx.lineWidth = 1.7;
      for (let g = 0; g < 3; g += 1) { const gy = 92 + g * 40; if (gy > broken + 26) { sigilPath(ctx, (['speed', 'defense', 'regen', 'attack'] as const)[Math.floor(hash(i * 3 + g) * 4)], x + pw / 2, gy, 8); ctx.stroke(); } }
      ctx.restore();
    }
  }

  private ground(ctx: Ctx, left: number, w: number) {
    const floor = ctx.createLinearGradient(0, 0, 0, 62); floor.addColorStop(0, '#4a4c4d'); floor.addColorStop(0.12, '#2b2c2e'); floor.addColorStop(1, '#0b0a0b');
    ctx.fillStyle = floor; ctx.fillRect(left - 20, 0, w + 40, 80);
    ctx.strokeStyle = 'rgba(8,8,9,0.8)'; ctx.lineWidth = 1.4; ctx.beginPath();
    for (let i = Math.floor(left / 46) - 1; i * 46 < left + w + 46; i += 1) { const x = i * 46 + hash(i) * 14; ctx.moveTo(x, 1); ctx.lineTo(x - 12, 18); ctx.moveTo(x - 12 + 20, 18); ctx.lineTo(x - 12, 42); }
    ctx.moveTo(left - 20, 18); ctx.lineTo(left + w + 20, 18); ctx.moveTo(left - 20, 42); ctx.lineTo(left + w + 20, 42); ctx.stroke();
    ctx.fillStyle = 'rgba(190,205,210,0.22)'; ctx.fillRect(left - 20, 0, w + 40, 1.4);
    for (let i = Math.floor(left / 24) - 1; i * 24 < left + w + 24; i += 1) { if (hash(i + 90) < 0.55) continue; const s = 2 + hash(i) * 6; ctx.fillStyle = '#2f3032'; ctx.beginPath(); ctx.moveTo(i * 24, 1); ctx.lineTo(i * 24 + s * 0.4, -s); ctx.lineTo(i * 24 + s * 1.6, -s * 0.7); ctx.lineTo(i * 24 + s * 2, 1); ctx.fill(); }
  }

  /** Workshop side: furnace light, brass ring and the forging circle. */
  private gate(ctx: Ctx, world: World) {
    if (this.cam > 14) return;
    const x = -7.6 * M;
    ctx.fillStyle = '#120d09'; ctx.fillRect(x - 330, -260, 320, 262);
    glow(ctx, x - 40, -70, 210, '#ff9a4a', 0.55 + 0.08 * Math.sin(this.time * 7));
    ctx.fillStyle = '#241a11'; ctx.fillRect(x - 34, -240, 44, 242);
    ctx.fillStyle = '#6d4c26'; ctx.fillRect(x + 6, -240, 5, 242); ctx.fillStyle = '#c79b58'; for (let y = -228; y < 0; y += 26) { ctx.beginPath(); ctx.arc(x + 8.5, y, 2.4, 0, 7); ctx.fill(); }
    // The five seals of the inner door hang above the gate as a goal the player can see filling.
    ctx.save(); ctx.translate(-1 * M, -166);
    ctx.strokeStyle = '#7d5a2d'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(0, 0, 45, 0, 7); ctx.stroke(); ctx.strokeStyle = '#d3a866'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(0, 0, 48, 0, 7); ctx.moveTo(36, 0); ctx.arc(0, 0, 36, 0, 7); ctx.stroke();
    ctx.save(); ctx.rotate(this.time * 0.08); ctx.globalAlpha = 0.55; ctx.strokeStyle = TEAL; ctx.lineWidth = 1.2; ctx.beginPath(); for (let i = 0; i < 6; i += 1) { const a = (i * Math.PI * 2) / 3 + (i > 2 ? Math.PI / 3 : 0); const px = Math.cos(a) * 33; const py = Math.sin(a) * 33; if (i % 3 === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); if (i % 3 === 2) ctx.closePath(); } ctx.stroke(); ctx.restore();
    for (let i = 0; i < SEALS; i += 1) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / SEALS; const px = Math.cos(a) * 45; const py = Math.sin(a) * 45;
      ctx.fillStyle = '#0c0a09'; ctx.strokeStyle = '#c79b58'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(px, py, 8, 0, 7); ctx.fill(); ctx.stroke();
      if (i < world.seals) orePiece(ctx, 'crystal', px, py + 1.5, 5, i);
    }
    ctx.restore();
    // Forging circle on the floor.
    ctx.save(); ctx.translate(-1 * M, 7); ctx.scale(1, 0.2); ctx.strokeStyle = TEAL; ctx.globalAlpha = 0.5 + 0.2 * Math.sin(this.time * 2); ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(0, 0, 62, 0, 7); ctx.moveTo(50, 0); ctx.arc(0, 0, 50, 0, 7); ctx.stroke(); ctx.rotate(this.time * 0.25); ctx.beginPath(); for (let i = 0; i < 6; i += 1) { ctx.moveTo(Math.cos(i) * 50, Math.sin(i) * 50); ctx.lineTo(Math.cos(i + 2.1) * 50, Math.sin(i + 2.1) * 50); } ctx.stroke(); ctx.restore();
  }

  private fields(ctx: Ctx, left: number, w: number) {
    for (const field of FIELDS) {
      const from = field.from * M; const to = field.to * M;
      if (to < left - 40 || from > left + w + 40) continue;
      const strong = field.g > 1.5; const rgb = strong ? '178,96,255' : '86,150,255'; const color = strong ? '#b874ff' : '#6aa8ff';
      const veil = ctx.createLinearGradient(from, 0, to, 0); veil.addColorStop(0, `rgba(${rgb},0)`); veil.addColorStop(0.15, `rgba(${rgb},${strong ? 0.26 : 0.18})`); veil.addColorStop(0.85, `rgba(${rgb},${strong ? 0.26 : 0.18})`); veil.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = veil; ctx.fillRect(from, -260, to - from, 262);
      ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 1.3;
      for (let i = 0; i < (strong ? 34 : 20); i += 1) {
        const x = from + 14 + hash(i + 3) * (to - from - 28); const run = (this.time * (strong ? 1.5 : 0.9) * (0.7 + hash(i) * 0.6) + hash(i + 40)) % 1;
        ctx.globalAlpha = 0.5 * Math.sin(run * Math.PI); ctx.beginPath(); ctx.moveTo(x, -240 + run * 225); ctx.lineTo(x, -240 + run * 225 + 20); ctx.stroke();
      }
      ctx.globalAlpha = 0.55; ctx.lineWidth = 1.6;
      for (let i = 0; i < 4; i += 1) { const r = (((this.time * 0.35 + i / 4) % 1)) * (to - from) * 0.5; ctx.globalAlpha = 0.5 * (r / ((to - from) * 0.5)); ctx.beginPath(); ctx.ellipse((from + to) / 2, 6, (to - from) * 0.5 - r, 10 * (1 - r / ((to - from) * 0.5)) + 2, 0, 0, 7); ctx.stroke(); }
      ctx.restore();
      for (let i = 0; i < 9; i += 1) { const x = from + 20 + hash(i + 70) * (to - from - 40); const y = -8 - Math.abs(Math.sin(this.time * 9 + i)) * 1.5; ctx.fillStyle = '#33343a'; ctx.fillRect(x, y, 5 + hash(i) * 5, 5); }
    }
  }

  private veins(ctx: Ctx, left: number, w: number, dug?: Record<string, number>) {
    for (const vein of VEINS) {
      const x = (vein.x + 1.9) * M;
      if (x < left - 80 || x > left + w + 80) continue;
      const rest = 1 - (dug?.[vein.id] ?? 0) / vein.units;
      ctx.save(); ctx.translate(x, 3);
      if (vein.ore === 'crystal') {
        glow(ctx, 0, -26, 105, '#5aa8ff', 0.4 + 0.35 * rest);
        const count = 3 + Math.round(rest * 6);
        for (let i = 0; i < count; i += 1) {
          const h = (24 + hash(i + vein.x) * 48) * (0.55 + 0.45 * rest); const cx = (i - (count - 1) / 2) * 11; const tilt = (cx / 60) * 0.8; const cw = 7 + hash(i * 3) * 6;
          ctx.save(); ctx.translate(cx, 2); ctx.rotate(tilt);
          ctx.fillStyle = '#2f62c8'; ctx.beginPath(); ctx.moveTo(-cw, 0); ctx.lineTo(-cw * 0.8, -h * 0.75); ctx.lineTo(0, -h); ctx.lineTo(cw * 0.8, -h * 0.7); ctx.lineTo(cw, 0); ctx.fill();
          ctx.fillStyle = '#9fe4ff'; ctx.beginPath(); ctx.moveTo(-cw, 0); ctx.lineTo(-cw * 0.8, -h * 0.75); ctx.lineTo(0, -h); ctx.lineTo(-cw * 0.15, -h * 0.6); ctx.lineTo(-cw * 0.1, 0); ctx.fill();
          ctx.strokeStyle = 'rgba(225,248,255,0.8)'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(0, -h); ctx.lineTo(-cw * 0.15, -h * 0.6); ctx.lineTo(-cw * 0.1, 0); ctx.stroke(); ctx.restore();
        }
      } else if (vein.ore === 'wood') {
        ctx.lineCap = 'round';
        for (let i = 0; i < 2 + Math.round(rest * 4); i += 1) { const cx = (i - 2) * 13; const h = 40 + hash(i + vein.x) * 34; ctx.strokeStyle = '#2b1a0c'; ctx.lineWidth = 11; const path = () => { ctx.beginPath(); ctx.moveTo(cx - 12, 4); ctx.bezierCurveTo(cx - 6, -h * 0.4, cx + 20, -h * 0.5, cx + 6 + hash(i) * 14, -h); }; path(); ctx.stroke(); ctx.strokeStyle = '#8c6232'; ctx.lineWidth = 6.5; path(); ctx.stroke(); ctx.strokeStyle = '#c79b5c'; ctx.lineWidth = 1.6; path(); ctx.stroke(); }
        glow(ctx, 6, -40, 44, '#9fd070', 0.35 * rest);
      } else {
        const iron = vein.ore === 'iron';
        for (let i = 0; i < 4 + Math.round(rest * 5); i += 1) { const s = 11 + hash(i + vein.x) * 11; const cx = ((i % 5) - 2) * 15; const cy = i < 5 ? -s * 0.5 : -s * 0.6 - 17; orePiece(ctx, vein.ore, cx, cy, s, i + vein.x); if (iron) { ctx.fillStyle = '#d98a4c'; ctx.fillRect(cx - 3, cy - 2, 3, 3); ctx.fillRect(cx + 4, cy + 3, 2.4, 2.4); } }
      }
      ctx.restore();
    }
  }

  /** Counterweights hang wherever the vault is failing, so danger is visible before it falls. */
  private chains(ctx: Ctx, left: number, w: number) {
    ROCKFALLS.forEach((area, n) => {
      for (let i = 0; i < 4; i += 1) {
        const x = (area.from + 1.5 + ((area.to - area.from - 3) * i) / 3) * M; if (x < left - 60 || x > left + w + 60) continue;
        const sway = Math.sin(this.time * 0.9 + i * 2 + n) * 3; const y = -186 + hash(i + n * 9) * 26;
        ctx.strokeStyle = '#17181b'; ctx.lineWidth = 3; ctx.setLineDash([5, 3]); ctx.beginPath(); ctx.moveTo(x, -262); ctx.lineTo(x + sway, y); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = '#26282c'; ctx.strokeStyle = '#0a0b0c'; ctx.lineWidth = 2; ctx.fillRect(x + sway - 17, y, 34, 30); ctx.strokeRect(x + sway - 17, y, 34, 30); ctx.strokeRect(x + sway - 11, y + 6, 22, 18);
      }
    });
  }

  private rubble(ctx: Ctx, strength: number) {
    const x = RUBBLE_X * M + 14; const rows = strength > 0 ? 2 + Math.ceil(strength / 20) : 1;
    for (let row = 0; row < rows; row += 1) for (let i = 0; i < 3; i += 1) {
      const s = 24 + hash(row * 3 + i) * 10; const bx = x + (i - 1) * 21 + (row % 2) * 8 + (strength > 0 ? 0 : (i - 1) * 26); const by = -row * 21 - s * 0.45;
      orePiece(ctx, 'stone', bx, by, s * 0.62, row * 5 + i);
    }
  }

  private home(ctx: Ctx, subject: Subject) {
    ctx.save(); ctx.translate(-1 * M, 5);
    const golem = subject.golem; const look = golem ?? subject.ghost;
    if (look) {
      const pose = { stride: 0, walking: false, kneel: 0, fn: golem?.fn ?? 100, cargo: [] as Ore[], capacity: capacityOf(statsOf(look)), time: this.time };
      if (golem?.forging !== undefined) {
        const done = 1 - golem.forging / FORGE_SECONDS;
        glow(ctx, 0, -20, 130, TEAL, 0.5 + 0.3 * Math.sin(this.time * 12));
        ctx.save(); ctx.beginPath(); ctx.rect(-120, -done * 150, 240, done * 150 + 8); ctx.clip(); ctx.translate((Math.random() - 0.5) * 1.6, (1 - done) * 18); drawGolem(ctx, look, pose); ctx.restore();
        ctx.fillStyle = TEAL; ctx.globalAlpha = 0.85; ctx.fillRect(-46, -done * 150, 92, 1.6); ctx.globalAlpha = 1;
        if (Math.random() < 0.5) this.particles.push({ x: -1 * M + (Math.random() - 0.5) * 90, y: 0, vx: 0, vy: 70 + Math.random() * 90, life: 0.9, max: 0.9, size: 1.8, color: TEAL, light: true, gravity: 0 });
      } else { if (!golem) ctx.globalAlpha = 0.5 + 0.1 * Math.sin(this.time * 2.4); drawGolem(ctx, look, pose); }
    }
    ctx.restore();
  }

  private traveller(ctx: Ctx, golem: LiveGolem, dt: number) {
    const trip = golem.trip!; const stats = statsOf(golem);
    const moved = Math.abs(trip.x - this.lastX); this.lastX = trip.x;
    if (moved < 3) this.stride += (moved * M) / (golem.rune === 'speed' ? 13.4 : 10.2);
    const t = trip.modeTime;
    const kneel = trip.mode === 'kneel' ? Math.min(1, t / 0.18) * Math.min(1, Math.max(0, (1.9 - t) / 0.45)) : 0;
    let swing: number | undefined;
    if (trip.mode === 'dig') { const f = (trip.work * 4) % 1; swing = f < 0.7 ? 1 - f / 0.7 : (f - 0.7) / 0.3; }
    if (trip.mode === 'break') { const f = trip.work / 0.8; swing = f < 0.65 ? 1 - f / 0.65 : (f - 0.65) / 0.35; }
    const g = gravityAt(trip.x);
    ctx.save(); ctx.translate(trip.x * M, 5);
    glow(ctx, 0, -50, 120, CORE_LIGHT[golem.core], 0.17 * (golem.fn / 100) + 0.05);
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.ellipse(0, 1, 44, 6, 0, 0, 7); ctx.fill();
    ctx.scale(trip.dir, 1);
    // Weight is something you can see: it presses the figure down before the knee gives.
    if (g && trip.mode !== 'kneel') { const press = Math.min(1, trip.strain); ctx.translate(press > 0.6 ? (Math.random() - 0.5) * 2.2 * press : 0, 0); ctx.scale(1 + press * 0.03, 1 - press * 0.07); }
    drawGolem(ctx, golem, { stride: this.stride, walking: trip.mode === 'walk', kneel, swing, fn: golem.fn, cargo: trip.cargo, capacity: capacityOf(stats), time: this.time });
    ctx.restore();
    if (trip.mode === 'walk' && golem.fn < 35 && Math.random() < dt * 9) this.particles.push({ x: trip.x * M, y: 60 + Math.random() * 40, vx: (Math.random() - 0.5) * 80, vy: 50, life: 0.4, max: 0.4, size: 1.8, color: '#ffc27a', light: true, gravity: 300 });

    // Working ability above its head, with a notch where its orders tell it to turn back.
    const bw = 66; const bx = trip.x * M - bw / 2; const by = -143;
    const color = golem.fn < golem.orders.keep ? '#ff7a52' : golem.fn < golem.orders.keep + 15 ? '#f0b45a' : TEAL;
    ctx.fillStyle = 'rgba(6,5,4,0.8)'; ctx.fillRect(bx - 2, by - 2, bw + 4, 8); ctx.fillStyle = color; ctx.fillRect(bx, by, (bw * golem.fn) / 100, 4);
    ctx.fillStyle = '#f4e6c4'; ctx.fillRect(bx + (bw * golem.orders.keep) / 100 - 0.8, by - 4, 1.8, 12);
  }

  private rockfall(ctx: Ctx, rock?: { x: number; t: number }) {
    if (!rock) { this.rockShown = 0; return; }
    const x = rock.x * M; const warn = 1 - rock.t / 1.1; this.rockShown = warn;
    ctx.save(); ctx.strokeStyle = '#ff5a3c'; ctx.globalAlpha = 0.45 + 0.5 * Math.abs(Math.sin(this.time * 11)); ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.ellipse(x, 5, 34 - warn * 8, 6.5, 0, 0, 7); ctx.moveTo(x + 18, 5); ctx.ellipse(x, 5, 18, 3.4, 0, 0, 7); ctx.stroke(); ctx.restore();
    for (let i = 0; i < 6; i += 1) { const y = -250 + (((this.time * 1.7 + i / 6) % 1) * 200); ctx.fillStyle = `rgba(200,190,170,${0.45 * (1 - (y + 250) / 200)})`; ctx.fillRect(x + (hash(i) - 0.5) * 26, y, 2, 7); }
    const fall = Math.max(0, (0.36 - rock.t) / 0.36);
    if (fall > 0) { ctx.save(); ctx.translate(x, -270 + fall * fall * 215); ctx.rotate(this.time * 3); orePiece(ctx, 'stone', 0, 0, 20, Math.round(rock.x * 10)); ctx.restore(); }
  }

  private effects(ctx: Ctx, dt: number, trip?: { x: number; dir: number }) {
    for (const item of this.flying) {
      item.t += dt * 2; const goal = trip ? trip.x - trip.dir * 1.5 : item.x; const t = Math.min(1, item.t);
      orePiece(ctx, item.ore, (item.x + (goal - item.x) * t) * M, -20 - t * 58 - Math.sin(t * Math.PI) * 62, 7, 4);
    }
    this.flying = this.flying.filter((item) => item.t < 1);
    for (const p of this.particles) {
      p.life -= dt; p.vy -= p.gravity * dt; p.x += p.vx * dt; p.y = Math.max(0, p.y + p.vy * dt);
      const a = Math.max(0, p.life / p.max);
      if (p.light) glow(ctx, p.x, -p.y, p.size * 4, p.color, a); else { ctx.globalAlpha = a; ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, -p.y, p.size, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    ctx.textAlign = 'center'; ctx.font = '700 17px "Shippori Mincho", serif';
    for (const f of this.floats) { f.life -= dt; f.y += dt * 20; ctx.globalAlpha = Math.min(1, Math.max(0, f.life)); ctx.lineWidth = 4; ctx.strokeStyle = '#0a0706'; ctx.strokeText(f.text, f.x * M, -f.y - 26); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x * M, -f.y - 26); }
    ctx.globalAlpha = 1; this.floats = this.floats.filter((f) => f.life > 0);
  }

  private foreground(ctx: Ctx, w: number, left: number) {
    const near = 1.45; const gap = 260;
    for (let i = Math.floor((left * near) / gap) - 1; i * gap - left * near < w + gap; i += 1) {
      const x = i * gap - left * near + hash(i + 13) * 90; const h = 18 + hash(i) * 26;
      ctx.fillStyle = '#060507'; ctx.beginPath(); ctx.moveTo(x - 50, 305); ctx.lineTo(x - 30, 300 - h * 0.6); ctx.lineTo(x - 6, 298 - h); ctx.lineTo(x + 22, 300 - h * 0.7); ctx.lineTo(x + 60, 305); ctx.fill();
    }
    const vignette = ctx.createRadialGradient(w / 2, 140, 90, w / 2, 150, Math.max(w, 300) * 0.68);
    vignette.addColorStop(0, 'rgba(0,0,0,0)'); vignette.addColorStop(1, 'rgba(4,3,5,0.78)');
    ctx.fillStyle = vignette; ctx.fillRect(-20, -20, w + 40, 340);
  }

  /** Whole route on one line: where it is, what is ahead, how far home. */
  private route(ctx: Ctx, w: number, golem: LiveGolem, world: World) {
    const trip = golem.trip!; const x0 = 18; const len = w - 36; const y = 284; const px = (x: number) => x0 + (Math.max(0, Math.min(WORLD_END, x)) / WORLD_END) * len;
    ctx.fillStyle = 'rgba(6,5,5,0.72)'; ctx.fillRect(0, 264, w, 36);
    const goal = LAYERS[golem.orders.layer]; ctx.fillStyle = 'rgba(111,240,216,0.16)'; ctx.fillRect(px(goal.from), 270, px(goal.to) - px(goal.from), 24);
    ctx.fillStyle = '#6d4c26'; ctx.fillRect(x0, y - 1, len, 2);
    for (const field of FIELDS) { ctx.fillStyle = field.g > 1.5 ? 'rgba(178,96,255,0.75)' : 'rgba(86,150,255,0.7)'; ctx.fillRect(px(field.from), y - 3, px(field.to) - px(field.from), 6); }
    for (const vein of VEINS) { ctx.fillStyle = { wood: '#c79b5c', stone: '#a39e94', iron: '#8fa3b8', crystal: '#7fdcff' }[vein.ore]; ctx.beginPath(); ctx.arc(px(vein.x), y, 2.5, 0, 7); ctx.fill(); }
    if (world.rubble > 0) { ctx.fillStyle = '#8d8576'; ctx.fillRect(px(RUBBLE_X) - 1.5, y - 6, 3, 12); }
    for (const wreck of world.wrecks) { ctx.strokeStyle = '#ff7a52'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(px(wreck.x) - 3, y - 3); ctx.lineTo(px(wreck.x) + 3, y + 3); ctx.moveTo(px(wreck.x) + 3, y - 3); ctx.lineTo(px(wreck.x) - 3, y + 3); ctx.stroke(); }
    const gx = px(trip.x); glow(ctx, gx, y, 15, CORE_LIGHT[golem.core], 0.9);
    ctx.fillStyle = '#fff4d8'; ctx.beginPath(); ctx.moveTo(gx + trip.dir * 6, y); ctx.lineTo(gx - trip.dir * 4, y - 5); ctx.lineTo(gx - trip.dir * 4, y + 5); ctx.fill();
  }
}
