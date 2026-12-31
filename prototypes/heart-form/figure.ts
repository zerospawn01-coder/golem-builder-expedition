/** A golem grown from its heart: every mass is hewn for this one body. Prototype for review; standing pose only. */
import * as THREE from 'three';
import { CarvedSurface, carvedMaterial, coreMaterial, halo, makeAura, parts, rand, surfaceOf } from '@/src/experiments/workshop-v0/golem3d';
import { castOf, dice, hueOf, looksOf, type Heart, type Mat } from '@/src/experiments/workshop-v0/model';
import type { RuneType } from '@/src/types';
import { formOf, type Form } from './form';

const { lerp } = THREE.MathUtils; const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
interface Mass { w: number; h: number; d: number; /** 2 is a boulder, 12 a squared block. */ n?: number; top?: number; bottom?: number; topZ?: number; bottomZ?: number; belly?: number; cuts?: number; bite?: number; seed: number; seg?: number; moss?: number }

function mass(o: Mass): THREE.BufferGeometry {
  const { w, h, d, seed } = o; const n = o.n ?? 8; const seg = o.seg ?? 10; const g = new THREE.BoxGeometry(2, 2, 2, seg, seg, seg);
  const pos = g.attributes.position as THREE.BufferAttribute; const nor = g.attributes.normal as THREE.BufferAttribute; const uv = g.attributes.uv as THREE.BufferAttribute; const small = Math.min(w, h, d);
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < pos.count; i += 1) {
    const warp = (v: number) => lerp(v, Math.sin((v * Math.PI) / 2), n > 5 ? 0.55 : 0.15); const c = V(warp(pos.getX(i)), warp(pos.getY(i)), warp(pos.getZ(i)));
    const k = (Math.abs(c.x) ** n + Math.abs(c.y) ** n + Math.abs(c.z) ** n) ** (1 / n); c.divideScalar(k); const t = c.y / 2 + 0.5; const swell = 1 + (o.belly ?? 0) * Math.sin(Math.PI * t);
    pts.push(V((c.x * w * 0.5) * lerp(o.bottom ?? 1, o.top ?? 1, t) * swell, c.y * h * 0.5, (c.z * d * 0.5) * lerp(o.bottomZ ?? o.bottom ?? 1, o.topZ ?? o.top ?? 1, t) * swell));
  }
  const chipped = new Float32Array(pts.length); const cuts = o.cuts ?? 16; const plane = V(0, 0, 0);
  for (let i = 0; i < cuts; i += 1) { plane.set(rand(seed + i * 3) * 2 - 1, rand(seed + i * 3 + 1) * 2 - 1, rand(seed + i * 3 + 2) * 2 - 1).normalize(); let reach = 0; for (const p of pts) reach = Math.max(reach, p.dot(plane)); reach *= 1 - (o.bite ?? 0.17) * (0.35 + 0.65 * rand(seed + i * 7)); pts.forEach((p, k) => { const over = p.dot(plane) - reach; if (over > 0) { p.addScaledVector(plane, -over); chipped[k] = Math.max(chipped[k], Math.min(1, over / (small * 0.05))); } }); }
  const wave = (p: THREE.Vector3, f: number) => Math.sin(p.x * f + seed) * Math.sin(p.y * f * 1.3 + seed * 2.1) * Math.sin(p.z * f * 0.9 - seed);
  const color = new Float32Array(pos.count * 3); const carve = new Float32Array(pos.count * 2);
  pts.forEach((p, i) => {
    const r = wave(p, 9 / Math.max(0.3, small)) * 0.6 + wave(p, 21 / Math.max(0.3, small)) * 0.4; p.multiplyScalar(1 + r * 0.035); pos.setXYZ(i, p.x, p.y, p.z); const face = Math.floor(i / ((seg + 1) * (seg + 1))); const [nx, ny] = [nor.getX(i), nor.getY(i)];
    carve[i * 2] = ((face % 3) + 0.03 + uv.getX(i) * 0.94) / 3; carve[i * 2 + 1] = (Math.floor(face / 3) + 0.03 + uv.getY(i) * 0.94) * 0.5;
    const s = 1.05; const j = seed * 0.37; if (nx) uv.setXY(i, p.z * s + j, p.y * s + j * 0.3); else if (ny) uv.setXY(i, p.x * s + j, p.z * s); else uv.setXY(i, p.x * s + j * 1.6, p.y * s + j * 0.5);
    const t = p.y / h + 0.5; const shade = 0.74 + 0.28 * t + chipped[i] * 0.2 + r * 0.22; const moss = Math.max(0, Math.min(1, (p.y / h + 0.02 + wave(p, 5) * 0.5) * 2.2)) * (o.moss ?? 0);
    color[i * 3] = shade * (1 - moss * 0.62); color[i * 3 + 1] = shade * (1 - moss * 0.12); color[i * 3 + 2] = shade * (1 - moss * 0.78);
  });
  g.setAttribute('uv1', new THREE.BufferAttribute(carve, 2)); g.setAttribute('color', new THREE.BufferAttribute(color, 3)); g.computeVertexNormals(); g.userData.faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]; return g;
}
function shard(r: number, l: number, seed: number, bend = 0) { const g = new THREE.CylinderGeometry(r * 0.08, r, l, 5, 5); g.translate(0, l / 2, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i += 1) { const t = p.getY(i) / l; p.setX(i, p.getX(i) + bend * t * t * l + (rand(seed + Math.round(t * 5)) - 0.5) * r * 0.35 * t); } g.computeVertexNormals(); return g; }

export class Grown {
  readonly root = new THREE.Group(); readonly aura = makeAura(); readonly form: Form; height = 0;
  private body = new THREE.Group(); private brass = parts().brass; private dark = parts().dark; private crystal: THREE.MeshStandardMaterial; private fire: THREE.MeshBasicMaterial; private k = 0; private cupMetal = new THREE.MeshStandardMaterial({ color: '#a8793c', metalness: 0.9, roughness: 0.4, side: THREE.DoubleSide });
  constructor(private heart: Heart, private mat: Mat, private rune: RuneType, before: Form[] = []) {
    this.form = formOf(heart, before); const hue = new THREE.Color(hueOf(heart)); this.aura.uGlow.value.copy(hue); this.aura.uPower.value = 0.9; this.root.add(this.body);
    this.crystal = new THREE.MeshStandardMaterial({ color: hue.clone().lerp(new THREE.Color('#7df0dc'), 0.65), emissive: '#1f9e8a', emissiveIntensity: 0.55, roughness: 0.18, metalness: 0.05, flatShading: true }); this.fire = new THREE.MeshBasicMaterial({ color: '#ff7a24' }); this.grow();
  }
  private get mossy() { return this.form.wound === 'dull' ? 0.62 : 0.12; }
  private put(g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) { const mesh = new THREE.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; mesh.position.set(x, y, z); parent.add(mesh); return mesh; }
  private rock(o: Omit<Mass, 'seed'>, parent: THREE.Object3D, x = 0, y = 0, z = 0, surface?: CarvedSurface) { this.k += 1; const m = this.put(mass({ moss: this.mossy, ...o, seed: (this.form.seed % 997) + this.k * 13 }), carvedMaterial(this.mat, this.aura, surface), parent, x, y, z); if (surface) surface.lit.value = 1; return m; }
  private joint(parent: THREE.Object3D, r: number, x = 0, y = 0, z = 0) { const m = this.put(parts().ball, this.brass, parent, x, y, z); m.scale.setScalar(r); return m; }
  private hoop(parent: THREE.Object3D, rx: number, rz: number, y: number, thick = 0.16) { const m = this.put(parts().ring, this.brass, parent, 0, y, 0); m.rotation.x = Math.PI / 2; m.scale.set(rx, rz, thick); return m; }
  /** A flat brass band fitted round a mass. */
  private belt(rx: number, rz: number, y: number) { const g = new THREE.CylinderGeometry(1, 1, 0.075, 36, 1, true); const p = g.attributes.position; for (let i = 0; i < p.count; i += 1) { const a = Math.atan2(p.getZ(i), p.getX(i)); const k = (Math.abs(Math.cos(a)) ** 4 + Math.abs(Math.sin(a)) ** 4) ** -0.25; p.setX(i, Math.cos(a) * k * (rx * 0.97 + 0.02)); p.setZ(i, Math.sin(a) * k * (rz * 0.97 + 0.02)); } g.computeVertexNormals(); const m = this.put(g, new THREE.MeshStandardMaterial({ color: '#a8793c', metalness: 0.85, roughness: 0.42, side: THREE.DoubleSide }), this.body, 0, y, 0); for (let i = -2; i <= 2; i += 1) this.joint(this.body, 0.026, i * rx * 0.34, y, rz * 0.98 + 0.02); return m; }
  private ray = new THREE.Raycaster();
  private hit(mesh: THREE.Mesh, x: number, y: number) { mesh.updateWorldMatrix(true, false); const from = mesh.localToWorld(V(x, y, 4)); const to = mesh.localToWorld(V(x, y, 0)); this.ray.set(from, to.sub(from).normalize()); const found = this.ray.intersectObject(mesh, false)[0]; return found ? this.body.worldToLocal(found.point.clone()) : undefined; }
  private front(mesh: THREE.Mesh, x: number, y: number) { const p = mesh.geometry.attributes.position; let best = 0; let near = Infinity; for (let i = 0; i < p.count; i += 1) { if (p.getZ(i) <= 0) continue; const far = Math.hypot(p.getX(i) - x, p.getY(i) - y) - p.getZ(i) * 0.4; if (far < near) { near = far; best = p.getZ(i); } } return best; }
  private eye(parent: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, tilt = 0) { const c = new THREE.Color(this.aura.uGlow.value).lerp(new THREE.Color('#fff'), 0.5).multiplyScalar(1.7); const half = this.form.wound === 'dull' ? 0.5 : 1; const e = this.put(parts().ball, new THREE.MeshBasicMaterial({ color: c }), parent, x, y, z); e.castShadow = false; e.scale.set(w, h * half, 0.02); e.rotation.z = tilt; const glow = halo(this.aura.uGlow.value, w * 5); glow.position.set(x, y, z + 0.05); glow.material.opacity = 0.5; parent.add(glow); }
  /** A dark slit with the light of its element behind it. */
  private gaze(parent: THREE.Object3D, mesh: THREE.Mesh, w: number, y: number, h: number, brow = true) {
    const z = this.front(mesh, 0, y - mesh.position.y) + mesh.position.z; const slit = this.put(new THREE.BoxGeometry(w, h, 0.06), this.dark, parent, 0, y, z - 0.012); slit.castShadow = false; if (brow) this.put(mass({ w: w * 1.24, h: h * 0.62, d: 0.13, seed: 3 + this.k, seg: 5, cuts: 5 }), carvedMaterial(this.mat, this.aura), parent, 0, y + h * 0.78, z + 0.005);
    const e = this.heart.element; if (e === 'fire') for (const side of [-1, 1]) this.eye(parent, side * w * 0.25, y, z + 0.022, w * 0.13, h * 0.24, side * 0.35); else if (e === 'water') this.eye(parent, 0, y, z + 0.022, w * 0.14, h * 0.4); else if (e === 'wind') this.eye(parent, 0, y, z + 0.022, w * 0.4, h * 0.13); else for (const side of [-1, 1]) this.eye(parent, side * w * 0.24, y, z + 0.022, w * 0.09, h * 0.32);
  }

  private grow() {
    const { form: f, body } = this; const c = { ...castOf(this.heart) }; const o = c.output / 100; const st = c.stability / 100;
    // Legs first: they set how high everything rides.
    const L = { plain: { thigh: 0.36, shin: 0.38, thick: 0.34, x: 0.27 }, pillar: { thigh: 0.2, shin: 0.3, thick: 0.46, x: 0.34 }, stilt: { thigh: 0.66, shin: 0.72, thick: 0.21, x: 0.22 }, beast: { thigh: 0.46, shin: 0.44, thick: 0.3, x: 0.3 }, four: { thigh: 0.22, shin: 0.3, thick: 0.31, x: 0.38 } }[f.legs];
    const T = { slab: { w: 1.06, h: 0.96, d: 0.74 }, boulder: { w: 1.34, h: 1.14, d: 1.12 }, wedge: { w: 1.46, h: 1.0, d: 0.76 }, column: { w: 0.74, h: 1.36, d: 0.64 }, barrel: { w: 1.02, h: 1.02, d: 0.94 }, stack: { w: 1.16, h: 1.2, d: 0.8 } }[f.torso];
    const hip = this.legs(L, T); body.position.y = hip; body.rotation.set(f.hunch, 0, f.tilt * 0.5);
    const chest = new CarvedSurface(); let torso: THREE.Mesh; let heartY = 0.66; const pelvis = this.put(parts().ball, this.dark, body, 0, 0.02, 0); pelvis.scale.set(T.w * 0.26, 0.17, T.d * 0.3); const waist = f.torso === 'wedge' ? 0.2 : f.torso === 'stack' ? 0.27 : 0.29; this.hoop(body, T.w * waist, T.d * (f.torso === 'wedge' ? 0.3 : 0.33), 0.06);
    if (f.torso === 'boulder') { torso = this.rock({ ...T, n: 2.5, cuts: 26, bite: 0.13, seg: 14 }, body, 0, T.h * 0.52, 0, chest); heartY = 0.5; }
    else if (f.torso === 'wedge') { torso = this.rock({ ...T, n: 7, top: 1.06, bottom: 0.4, topZ: 1.05, bottomZ: 0.62, cuts: 18, seg: 13 }, body, 0, T.h * 0.52, 0, chest); heartY = 0.68; }
    else if (f.torso === 'column') { torso = this.rock({ ...T, n: 7, top: 1.12, bottom: 0.78, cuts: 16, seg: 13 }, body, 0, T.h * 0.52, 0, chest); heartY = 0.74; this.rock({ w: T.w * 1.7, h: 0.3, d: T.d * 1.12, n: 5, cuts: 12 }, body, 0, T.h * 0.96, -0.03); }
    else if (f.torso === 'barrel') { torso = this.rock({ ...T, n: 3, top: 0.8, bottom: 0.86, belly: 0.24, cuts: 22, bite: 0.12, seg: 14 }, body, 0, T.h * 0.52, 0, chest); heartY = 0.46; }
    else if (f.torso === 'stack') {
      this.rock({ w: T.w * 0.62, h: T.h * 0.26, d: T.d * 0.74, n: 6, cuts: 10 }, body, 0.03 * f.strong, T.h * 0.15, 0).rotation.y = 0.2; this.rock({ w: T.w * 0.86, h: T.h * 0.24, d: T.d * 0.86, n: 6, cuts: 10 }, body, -0.05 * f.strong, T.h * 0.42, 0).rotation.y = -0.16;
      for (const y of [0.29, 0.555]) { const seam = this.put(new THREE.CylinderGeometry(T.w * 0.26, T.w * 0.26, T.h * 0.05, 12), new THREE.MeshBasicMaterial({ color: this.aura.uGlow.value }), body, 0, T.h * y, 0); seam.castShadow = false; }
      torso = this.rock({ w: T.w * 1.12, h: T.h * 0.46, d: T.d * 1.06, n: 6, top: 1.04, bottom: 0.84, cuts: 14, seg: 12 }, body, 0, T.h * 0.79, 0, chest); heartY = 0.5;
    } else { torso = this.rock({ ...T, n: 9, top: 1.1, bottom: 0.76, cuts: 16, seg: 12 }, body, 0, T.h * 0.52, 0, chest); heartY = 0.68; }
    if (f.head === 'none') heartY = Math.min(heartY, f.torso === 'stack' ? 0.34 : 0.46);
    const face = torso.geometry.userData.faces[4] as [number, number]; const th = face[1];
    // The socket for the heart, and its light running out from it.
    const hy = (heartY - 0.5) * th; const z = this.front(torso, 0, hy); const r = 0.145; const at = V(0, torso.position.y + hy, z + 0.012); const rim = this.put(parts().ring, this.brass, body, at.x, at.y, at.z); rim.scale.set(r, r, r); const hole = this.put(new THREE.CircleGeometry(r * 1.05, 28), this.dark, body, at.x, at.y, at.z + 0.004); hole.castShadow = false;
    for (let i = 0; i < 6; i += 1) { const a = (i / 6) * Math.PI * 2 + 0.3; this.joint(body, r * 0.17, at.x + Math.cos(a) * r * 1.2, at.y + Math.sin(a) * r * 1.2, at.z + r * 0.12); }
    const orb = this.put(new THREE.IcosahedronGeometry(1, 5), coreMaterial(hueOf(this.heart)), body, at.x, at.y, at.z + r * 0.3); orb.scale.setScalar(r * 0.76); orb.castShadow = false; const glow = halo(this.aura.uGlow.value, r * 6.5); glow.position.set(at.x, at.y, at.z + 0.14); glow.material.opacity = 0.42; body.add(glow);
    this.aura.uHeart.value.set(0, at.y + hip, at.z); this.veins(chest, torso, heartY, o, st);
    const top = f.torso === 'stack' ? T.h * 1.01 : f.torso === 'column' ? T.h * 1.08 : T.h * 1.0;
    this.arms(T, top, hip, o); this.head(T, top, torso); this.back(T, top); this.marks(T, top, torso); this.root.scale.setScalar(f.scale); this.height = (hip + top) * f.scale;
  }

  private legs(L: { thigh: number; shin: number; thick: number; x: number }, T: { w: number; d: number }) {
    const { form: f, root } = this; const foot = 0.15; const t = L.thick; let hip = L.thigh + L.shin + foot;
    const leg = (x: number, z: number, side: number, kind: Form['legs']) => {
      const g = new THREE.Group(); root.add(g); g.position.set(x, 0, z);
      if (kind === 'beast') {
        // Thigh forward, shank back, and up on its toes.
        hip = 1.02; this.joint(g, t * 0.62, 0, hip, 0); const thigh = this.rock({ w: t * 1.35, h: 0.56, d: t * 1.6, n: 4, top: 1.05, bottom: 0.7, seg: 8 }, g, side * 0.03, hip - 0.2, 0.12); thigh.rotation.x = -0.62; this.joint(g, t * 0.42, side * 0.04, 0.62, 0.29); const shank = this.rock({ w: t * 0.86, h: 0.52, d: t * 0.86, n: 6, top: 1.1, bottom: 0.72, seg: 8 }, g, side * 0.04, 0.42, 0.1); shank.rotation.x = 0.78; this.joint(g, t * 0.34, side * 0.04, 0.24, -0.1);
        const paw = this.rock({ w: t * 1.1, h: 0.4, d: t * 0.8, n: 6, top: 0.7, seg: 7 }, g, side * 0.04, 0.13, 0.0); paw.rotation.x = -0.55; for (const i of [-1, 0, 1]) { const claw = this.put(shard(t * 0.17, t * 0.66, i + 4), parts().steel, g, side * 0.04 + i * t * 0.34, 0.05, 0.14); claw.rotation.x = 1.45; } return;
      }
      const y = L.thigh + L.shin + foot; const round = kind === 'pillar' || kind === 'four' ? 3.4 : 7; this.joint(g, t * (kind === 'pillar' ? 0.42 : 0.52), 0, y, 0); this.rock({ w: t * 1.12, h: L.thigh * 1.06, d: t * 1.2, n: round, top: 1.1, bottom: 0.84, seg: 8 }, g, 0, y - L.thigh * 0.5, 0); this.joint(g, t * (kind === 'pillar' ? 0.44 : 0.5), 0, foot + L.shin, 0);
      this.rock({ w: t * (kind === 'stilt' ? 1.05 : 1.24), h: L.shin * 1.02, d: t * 1.28, n: round, top: 0.84, bottom: kind === 'pillar' ? 1.24 : 1.08, seg: 8 }, g, 0, foot + L.shin * 0.48, 0); if (kind === 'stilt') { this.hoop(g, t * 0.62, t * 0.7, foot + L.shin * 0.92, 0.09); this.hoop(g, t * 0.6, t * 0.72, foot + 0.1, 0.09); }
      this.rock({ w: t * (kind === 'stilt' ? 1.9 : 1.5), h: foot, d: t * (kind === 'stilt' ? 2.7 : 1.95), n: 6, top: 0.76, seg: 7 }, g, 0, foot * 0.5, t * 0.26);
    };
    if (f.legs === 'four') { for (const side of [-1, 1]) { leg(side * L.x * 1.1, 0.24, side, 'four'); leg(side * L.x * 1.28, -0.52, side, 'four'); } const rear = this.rock({ w: Math.max(0.92, T.w * 0.78), h: 0.5, d: 1.18, n: 3.4, cuts: 18, seg: 12 }, root, 0, hip + 0.02, -0.16); rear.rotation.x = 0.06; return hip + 0.16; }
    const wide = f.torso === 'boulder' || f.torso === 'barrel' ? 1.12 : f.torso === 'column' ? 0.9 : 1; leg(L.x * wide, 0.02, 1, f.legs); leg(-L.x * wide, f.legs === 'stilt' ? 0.1 : -0.02, -1, f.legs); return hip;
  }

  private arms(T: { w: number; h: number; d: number }, top: number, hip: number, o: number) {
    const { form: f, body } = this; const reach = f.torso === 'column' ? T.w * 0.86 : f.torso === 'stack' ? T.w * 0.6 : f.torso === 'boulder' || f.torso === 'barrel' ? T.w * 0.5 : T.w * 0.54; const y = top * (f.torso === 'boulder' ? 0.7 : f.torso === 'barrel' ? 0.78 : 0.86);
    const arm = (side: number, spec: { t: number; length: number; hand: 'claw' | 'maul' | 'slim'; pad: number }, dy = 0, fwd = -0.05, out = 0.13, bend = -0.34) => {
      const mirror = new THREE.Group(); mirror.scale.x = side; body.add(mirror); const { t, length } = spec; const g = new THREE.Group(); g.position.set(reach + t * 0.42, y + dy, 0.02); g.rotation.set(fwd - f.hunch * 0.9, 0, out - f.tilt * 0.5 * side); mirror.add(g);
      const upper = length * 0.42; const fore = length * 0.44; this.joint(g, t * 0.6); if (spec.pad) { const pad = this.rock({ w: t * 1.5 * spec.pad, h: t * 1.02 * spec.pad, d: t * 1.6 * spec.pad, n: 3.4, cuts: 14, seg: 9 }, g, t * 0.12, t * 0.3 * spec.pad, 0); pad.rotation.z = -0.28; }
      this.rock({ w: t * 1.08, h: upper, d: t * 1.1, n: 6, top: 1.08, bottom: 0.8, seg: 8 }, g, 0, -upper * 0.52, 0); const mid = new THREE.Group(); mid.position.y = -upper; mid.rotation.x = bend; g.add(mid); this.joint(mid, t * 0.48);
      const rune = new CarvedSurface(); const heavy = spec.hand === 'maul'; const block = this.rock({ w: t * (heavy ? 1.62 : 1.3), h: fore, d: t * (heavy ? 1.7 : 1.36), n: heavy ? 4.4 : 7, top: 0.74, bottom: heavy ? 1.18 : 1.1, cuts: 16, seg: 10 }, mid, 0, -fore * 0.54, 0, rune);
      const shape = looksOf(this.mat, this.rune, this.heart).parts; const carving = Object.values(shape).map((p) => p.carving).find((v) => v && v.mesh !== 'torso'); if (carving) rune.redraw(carving, block.geometry.userData.faces);
      const end = new THREE.Group(); end.position.y = -fore * 1.02; mid.add(end); end.rotation.x = -bend * 0.7;
      if (heavy) { this.rock({ w: t * 1.72, h: t * 1.16, d: t * 1.72, n: 4.2, cuts: 16, seg: 9 }, end, 0, -t * 0.5, 0.02); for (let i = 0; i < 3; i += 1) this.rock({ w: t * 0.5, h: t * 0.66, d: t * 0.5, n: 4, cuts: 7, seg: 5 }, end, (i - 1) * t * 0.5, -t * 0.82, t * 0.66); this.hoop(end, t * 0.72, t * 0.76, t * 0.04, 0.12); return; }
      const palm = spec.hand === 'slim' ? 0.86 : 1.04; this.rock({ w: t * palm, h: t * 0.62, d: t * 1.12, n: 6, seg: 6 }, end, 0, -t * 0.22, 0); const long = spec.hand === 'slim' ? 1.5 : 1;
      for (let i = 0; i < 4; i += 1) { const thumb = i === 3; const finger = new THREE.Group(); finger.position.set(thumb ? -t * 0.48 : t * 0.1, -t * 0.46, thumb ? t * 0.16 : (i - 1) * t * 0.4); finger.rotation.z = thumb ? -0.5 : 0.2; end.add(finger); this.rock({ w: t * 0.32, h: t * 0.56 * long, d: t * 0.32, n: 6, seg: 5, cuts: 6 }, finger, 0, -t * 0.2 * long, 0); const claw = this.put(shard(t * 0.14, t * 0.46 * long, i), parts().steel, finger, 0, -t * 0.4 * long, 0); claw.rotation.z = Math.PI + (thumb ? 0.5 : -0.3); }
    };
    const down = (hip + y) - 0.16; const giant = { t: 0.4 + 0.12 * o, length: Math.max(1.0, down * 1.02), hand: 'maul' as const, pad: 1.12 }; const slim = { t: 0.17, length: Math.min(1.5, down * 0.94), hand: 'slim' as const, pad: 0.9 }; const plain = { t: 0.27, length: 1.04, hand: 'claw' as const, pad: 0 };
    if (f.arms === 'giant') { arm(1, giant, 0, -0.16, 0.15, -0.24); arm(-1, giant, 0, 0.04, 0.17, -0.36); } else if (f.arms === 'uneven') { arm(f.strong, { ...giant, length: giant.length * 0.96, pad: 1.3 }, 0, -0.1, 0.13, -0.3); arm(-f.strong, { ...slim, t: 0.18, length: 0.92, pad: 0 }, 0, -0.1, 0.16, -0.5); } else if (f.arms === 'four') { for (const side of [1, -1]) { arm(side, { t: 0.27, length: 1.04, hand: 'claw', pad: 0.95 }, 0.05, 0.1 * side - 0.1, 0.5, -0.34); arm(side, { t: 0.2, length: 0.84, hand: 'claw', pad: 0 }, -0.33, -0.55, 0.2, -0.85); } } else if (f.arms === 'reed') { arm(1, slim, 0, -0.06, 0.13, -0.2); arm(-1, slim, 0, 0.03, 0.15, -0.28); } else { arm(1, plain); arm(-1, plain, 0, 0.02); }
  }

  private head(T: { w: number; d: number }, top: number, torso: THREE.Mesh) {
    const { form: f, body } = this; const g = new THREE.Group(); body.add(g); const low = f.torso === 'boulder' || f.torso === 'barrel'; g.position.set(0, top - (low ? 0.1 : 0.03), T.d * (low ? 0.24 : 0.2)); g.rotation.x = -f.hunch * 0.9; g.rotation.z = -f.tilt * 0.5; let horn: { w: number; y: number } | undefined;
    if (f.head === 'none') { const y = torso.position.y + (torso.geometry.userData.faces[4][1] as number) * (low ? 0.29 : 0.36); this.gaze(body, torso, T.w * 0.42, y, 0.09); const cap = this.rock({ w: T.w * 0.5, h: 0.2, d: T.d * 0.6, n: 3, seg: 8 }, body, 0, top - 0.03, -0.05); cap.rotation.y = 0.4; return; }
    const neck = this.put(parts().ball, this.dark, g, 0, 0, -0.06); neck.scale.set(0.15, 0.12, 0.13);
    if (f.head === 'cyclops') { const m = this.rock({ w: 0.44, h: 0.42, d: 0.44, n: 2.8, cuts: 14, seg: 9 }, g, 0, 0.22, 0); const z = this.front(m, 0, 0) + 0.006; const ring = this.put(parts().ring, this.brass, g, 0, 0.22, z); ring.scale.setScalar(0.105); const hole = this.put(new THREE.CircleGeometry(0.11, 24), this.dark, g, 0, 0.22, z + 0.004); hole.castShadow = false; this.eye(g, 0, 0.22, z + 0.02, 0.058, 0.058); horn = { w: 0.2, y: 0.36 }; }
    else if (f.head === 'twin') { for (const side of [-1, 1]) { const h = new THREE.Group(); g.add(h); h.position.set(side * 0.25, side === f.strong ? 0.05 : -0.02, 0); h.rotation.set(0, side * 0.3, -side * 0.16); const m = this.rock({ w: 0.33, h: 0.34, d: 0.36, n: 6, top: 0.86, seg: 8 }, h, 0, 0.19, 0); this.gaze(h, m, 0.22, 0.2, 0.07); } horn = { w: 0.4, y: 0.3 }; }
    else if (f.head === 'monolith') { const m = this.rock({ w: 0.42, h: 0.78, d: 0.42, n: 8, top: 0.82, bottom: 1.04, cuts: 14, seg: 10 }, g, 0, 0.38, 0); this.gaze(g, m, 0.3, 0.47, 0.085); this.rock({ w: 0.12, h: 0.24, d: 0.14, n: 7, top: 0.7, seg: 5, cuts: 6 }, g, 0, 0.3, this.front(m, 0, -0.08) + 0.01); horn = { w: 0.2, y: 0.62 }; }
    else if (f.head === 'hammer') { const m = this.rock({ w: 0.92, h: 0.3, d: 0.4, n: 7, cuts: 12, seg: 9 }, g, 0, 0.2, 0); this.gaze(g, m, 0.44, 0.19, 0.075); horn = { w: 0.4, y: 0.28 }; }
    else if (f.head === 'jaw') { const m = this.rock({ w: 0.46, h: 0.28, d: 0.56, n: 6, top: 0.8, cuts: 12, seg: 9 }, g, 0, 0.27, 0.05); this.gaze(g, m, 0.32, 0.27, 0.07); const jaw = this.rock({ w: 0.54, h: 0.16, d: 0.62, n: 6, top: 1.04, bottom: 0.76, seg: 8 }, g, 0, 0.05, 0.12); jaw.rotation.x = 0.12; for (const i of [-1.5, -0.6, 0.6, 1.5]) this.put(shard(0.034, Math.abs(i) > 1 ? 0.2 : 0.12, i + 9), this.brass, g, i * 0.12, 0.1, 0.37); horn = { w: 0.22, y: 0.36 }; }
    else { const m = this.rock({ w: 0.62, h: 0.34, d: 0.56, n: 2.8, cuts: 14, seg: 9 }, g, 0, 0.06, -0.02); this.gaze(g, m, 0.4, 0.07, 0.08); horn = { w: 0.28, y: 0.18 }; }
    if (!horn || f.horns === 'none') return; const stone = () => carvedPlain(this.mat, this.mossy);
    if (f.horns === 'bull') { const horned = stone().clone(); horned.side = THREE.DoubleSide; for (const side of [-1, 1]) { const m = this.put(sweep(0.085, 0.95), horned, g, side * horn.w * 0.72, horn.y - 0.06, -0.01); m.scale.x = side; } }
    else if (f.horns === 'spike') { const one = this.put(shard(0.085, 0.52, 5, -0.12), stone(), g, 0, horn.y - 0.04, 0.03); one.rotation.x = 0.14; }
    else for (let i = 0; i < 7; i += 1) { const a = (i / 6 - 0.5) * 2; const s = this.put(shard(0.05, 0.34 - Math.abs(a) * 0.14, i, 0), stone(), g, a * horn.w * 0.95, horn.y - 0.06 - Math.abs(a) * 0.04, -0.03); s.rotation.z = -a * 0.42; }
  }

  private back(T: { w: number; h: number; d: number }, top: number) {
    const { form: f, body } = this; const roll = dice(f.seed + 77); const z = -T.d * 0.4; const stone = carvedPlain(this.mat, this.mossy);
    if (f.back === 'spines') for (let i = 0; i < 7; i += 1) { const a = i / 6 - 0.5; const l = 0.72 - Math.abs(a) * 0.62 + roll() * 0.16; const s = this.put(shard(0.12, l, i * 5), stone, body, a * T.w * 0.95, top * (0.9 - Math.abs(a) * 0.3), z); s.rotation.set(-0.42, 0, -a * 1.5); }
    if (f.back === 'cairn') for (let i = 0; i < 6; i += 1) { const w = 0.52 - i * 0.045; this.rock({ w, h: w * 0.7, d: w * 0.9, n: 3, cuts: 12, seg: 8 }, body, (roll() - 0.5) * T.w * 0.5 + f.strong * T.w * 0.16, top * 0.82 + i * 0.12, z - 0.06 + (roll() - 0.5) * 0.16).rotation.set(roll(), roll() * 3, roll()); }
    if (f.back === 'tablets') for (const side of [-1, 1]) { const tall = side === f.strong ? 1.14 : 0.86; const m = this.rock({ w: 0.36, h: tall, d: 0.17, n: 9, top: 0.84, cuts: 12, seg: 9 }, body, side * T.w * 0.3, top * 0.92 + tall * 0.12, z - 0.12); m.rotation.set(-0.16, 0, -side * 0.17); }
    if (f.back === 'arch') { const R = 0.72; const g = new THREE.Group(); g.position.set(0, top * 0.98, z - 0.14); g.rotation.x = -0.12; body.add(g); for (let i = 0; i < 11; i += 1) { if (i === 5 && f.wound === 'brittle') continue; const a = Math.PI * (-0.14 + (1.28 * i) / 10); const m = this.rock({ w: 0.21, h: 0.205, d: 0.17, n: 8, top: 1.14, bottom: 0.88, seg: 6, cuts: 8 }, g, Math.cos(a) * R, Math.sin(a) * R, 0); m.rotation.z = a - Math.PI / 2; } const inner = this.put(new THREE.TorusGeometry(R - 0.12, 0.013, 6, 48, Math.PI * 1.28), new THREE.MeshBasicMaterial({ color: this.aura.uGlow.value }), g); inner.rotation.z = -Math.PI * 0.14; inner.castShadow = false; }
  }

  /** The gift shows as something added to the body, the flaw as something wrong with it. */
  private marks(T: { w: number; h: number; d: number }, top: number, torso: THREE.Mesh) {
    const { form: f, body } = this; const roll = dice(f.seed + 311); const [tw, th] = torso.geometry.userData.faces[4] as [number, number]; const on = (x: number, y: number) => V(x * tw, torso.position.y + y * th, this.front(torso, x * tw, y * th));
    if (f.mark === 'mender') for (const [cx, cy, big] of [[0.36 * f.strong, 0.36, 1.25], [-0.34 * f.strong, -0.22, 0.8]] as const) { const p = on(cx, cy); const nest = new THREE.Group(); nest.position.copy(p); nest.rotation.set(0.75, 0, -Math.sign(cx) * 0.5); body.add(nest); for (let i = 0; i < 8; i += 1) { const a = i * 2.4; const k = Math.sqrt(i / 8); const m = this.put(prism((0.062 - k * 0.022) * big, (0.36 - k * 0.2 + roll() * 0.08) * big), this.crystal, nest, Math.cos(a) * k * 0.13 * big, -0.05, Math.sin(a) * k * 0.11 * big); m.rotation.set(Math.sin(a) * k * 0.8, roll() * 3, -Math.cos(a) * k * 0.8); } const g = halo('#58e6cd', 0.7 * big); g.position.set(p.x, p.y + 0.1, p.z + 0.16); g.material.opacity = 0.22; body.add(g); }
    if (f.mark === 'steady') { const girdle = (y: number, mesh: THREE.Mesh) => { const pos = mesh.geometry.attributes.position; let [rx, rz] = [0, 0]; for (let i = 0; i < pos.count; i += 1) if (Math.abs(pos.getY(i) + mesh.position.y - y) < 0.07) { rx = Math.max(rx, Math.abs(pos.getX(i))); rz = Math.max(rz, Math.abs(pos.getZ(i))); } return [rx, rz] as const; }; for (const y of [-0.3, -0.16]) { const at = torso.position.y + y * th; const [rx, rz] = girdle(at, torso); this.belt(rx, rz, at); } }
    if (f.mark === 'surge') for (const side of [-1, 1]) for (let i = 0; i < 3; i += 1) {
      // Fires standing on its shoulders in old brass cups.
      const big = 1 - i * 0.2; const x = side * tw * (0.3 + i * 0.09); const y = top - 0.05 - i * 0.05; const cup = this.put(new THREE.LatheGeometry([[0.05, 0], [0.022, 0.03], [0.02, 0.1], [0.05, 0.13], [0.078, 0.2], [0.07, 0.2], [0.04, 0.15]].map(([r, h]) => new THREE.Vector2(r * big, h * big)), 14), this.cupMetal, body, x, y, -T.d * 0.04); cup.rotation.z = -side * (0.08 + i * 0.1);
      const hue = new THREE.Color(this.aura.uGlow.value); for (const [k, l, w] of [[0.1, 1, 0.9], [0.55, 0.66, 1.25]] as const) { const flame = this.put(new THREE.LatheGeometry([[0, 0], [0.04, 0.04], [0.05, 0.09], [0.034, 0.17], [0.012, 0.26], [0, 0.3]].map(([r, h]) => new THREE.Vector2(r * big * (k > 0.3 ? 0.55 : 1), h * big * l)), 10), new THREE.MeshBasicMaterial({ color: hue.clone().lerp(new THREE.Color('#fff1c8'), k).multiplyScalar(w), transparent: true, opacity: k > 0.3 ? 1 : 0.72, depthWrite: k > 0.3 }), cup, 0, 0.17 * big, 0); flame.castShadow = false; flame.rotation.z = (roll() - 0.5) * 0.2; }
      const g = halo(hue, 0.55 * big); g.position.set(0, 0.3 * big, 0.04); g.material.opacity = 0.45; cup.add(g);
    }
    if (f.mark === 'light') for (const side of [-1, 1]) for (let i = 0; i < 3; i += 1) {
      // Ward stones that hang in the air beside it, each cut with a sign.
      const sign = new CarvedSurface(); const m = this.rock({ w: 0.27, h: 0.4, d: 0.08, n: 5, top: 0.86, seg: 8, cuts: 9, bite: 0.1 }, body, side * (T.w * 0.5 + 0.12 + i * 0.32), top + (f.arms === 'giant' ? 0.62 : 0.42) + (i === 1 ? 0.12 : i === 2 ? 0.02 : 0), -0.02 - i * 0.05, sign); m.rotation.set(0.04, 0, -side * (0.06 + i * 0.13));
      const ring = Array.from({ length: 13 }, (_, n) => [0.5 + Math.cos((n / 12) * Math.PI * 2) * 0.26, 0.56 + Math.sin((n / 12) * Math.PI * 2) * 0.18]).flat(); sign.redraw({ mesh: 'torso', score: 1, strokes: [[4, ...ring], [[4, 0.5, 0.86, 0.5, 0.2], [4, 0.24, 0.3, 0.76, 0.3], [4, 0.3, 0.2, 0.5, 0.42, 0.7, 0.2]][i]] }, m.geometry.userData.faces);
    }
    if (f.wound === 'overheat') {
      // Split open from the shoulder down, with the furnace showing through.
      const s = -f.strong; const split = (x: number, y: number, a: number, steps: number, wide: number) => { for (let i = 0; i < steps; i += 1) { a += (roll() - 0.5) * 1.5; const nx = x + Math.cos(a) * 0.05; const ny = y + Math.sin(a) * 0.05; if (Math.abs(nx) > 0.47 || Math.abs(ny) > 0.47) break; const [A, B] = [this.hit(torso, x * tw, y * th), this.hit(torso, nx * tw, ny * th)]; if (!A || !B) break; const way = B.clone().sub(A); const w = wide * (1 - (i / steps) * 0.75); for (const [k, material, deep] of [[2.1, this.dark, 0.004], [1, this.fire, 0.009]] as const) { const m = this.put(new THREE.BoxGeometry(w * k, way.length() * 1.2, 0.012), material, body, (A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2 + deep); m.quaternion.setFromUnitVectors(V(0, 1, 0), way.clone().normalize()); m.castShadow = false; } if (i === 2 && steps > 5) split(nx, ny, a + 1.1 * s, 4, w * 0.7); x = nx; y = ny; } };
      split(0.36 * s, 0.42, -Math.PI / 2 - 0.2 * s, 8, 0.032); split(0.22 * s, 0.44, -Math.PI / 2 + 0.1 * s, 5, 0.022); split(0.4 * s, -0.05, -Math.PI / 2 - 0.5 * s, 6, 0.024);
      const p = on(0.34 * s, 0.3); const g = halo('#ff6a1c', 0.7); g.position.set(p.x, p.y, p.z + 0.1); g.material.opacity = 0.3; body.add(g); for (let i = 0; i < 10; i += 1) { const e = halo('#ff9a3c', 0.05 + roll() * 0.05); e.position.set(p.x + (roll() - 0.5) * 0.45, p.y + 0.15 + roll() * 0.8, p.z + (roll() - 0.5) * 0.3); body.add(e); }
    }
    if (f.wound === 'drag') for (const side of [-1, 1]) { const chain = new THREE.Group(); body.add(chain); for (let i = 0; i < 7; i += 1) { const link = this.put(parts().ring, this.dark, chain, side * tw * 0.22 + i * side * 0.012, 0.02 - i * 0.085, T.d * 0.42); link.scale.set(0.034, 0.05, 0.034); link.rotation.y = i % 2 ? Math.PI / 2 : 0; } const lump = this.rock({ w: 0.2, h: 0.22, d: 0.2, n: 3, seg: 6, cuts: 9 }, body, side * tw * 0.22 + side * 0.09, -0.66, T.d * 0.42); lump.rotation.y = side; }
    if (f.wound === 'brittle') { const p = on(0.3 * f.strong, 0.3); for (let i = 0; i < 4; i += 1) this.rock({ w: 0.12, h: 0.1, d: 0.1, n: 3, seg: 5, cuts: 8 }, body, p.x + f.strong * (0.1 + i * 0.09), p.y + 0.12 - i * 0.12, p.z + 0.1); }
  }

  private veins(surface: CarvedSurface, mesh: THREE.Mesh, heartY: number, o: number, st: number) {
    const roll = dice(this.heart.seed + 99); const strokes: number[][] = []; const count = 4 + Math.round(o * 7); const jag = 0.012 + 0.09 * (1 - st); const [w, h] = mesh.geometry.userData.faces[4] as [number, number]; const k = w / h;
    for (let i = 0; i < count; i += 1) { let a = (Math.PI * 2 * (i + roll() * 0.4)) / count; let x = 0.5 + (Math.cos(a) * 0.15) / Math.max(1, k); let y = heartY + Math.sin(a) * 0.15 * Math.max(1, Math.min(1.6, k)); const line = [4, x, y]; const steps = 4 + Math.round(o * 4); for (let s = 0; s < steps; s += 1) { a += (roll() - 0.5) * 14 * jag; x += (Math.cos(a) * 0.09) / Math.max(1, k); y += Math.sin(a) * 0.09; if (x < 0.05 || x > 0.95 || y < 0.05 || y > 0.95) break; line.push(x, y); } if (line.length >= 7) strokes.push(line); }
    surface.redraw({ mesh: 'torso', score: 1, strokes }, mesh.geometry.userData.faces);
  }
}
/** One horn, thick at the root, that sweeps out and up. */
function sweep(r: number, size: number) { const path = new THREE.CatmullRomCurve3([V(0, 0, 0), V(0.2, -0.01, 0), V(0.34, 0.1, 0.02), V(0.36, 0.3, 0.04), V(0.3, 0.46, 0.05)].map((p) => p.multiplyScalar(size))); const g = new THREE.TubeGeometry(path, 16, r, 7); const p = g.attributes.position; const c = new THREE.Vector3(); const v = new THREE.Vector3(); for (let i = 0; i <= 16; i += 1) { path.getPointAt(i / 16, c); const k = Math.max(0.03, (1 - i / 16) ** 0.75) * (i % 4 === 1 ? 1.07 : 1); for (let j = 0; j <= 7; j += 1) { const n = i * 8 + j; v.fromBufferAttribute(p, n).sub(c).multiplyScalar(k).add(c); p.setXYZ(n, v.x, v.y, v.z); } } g.computeVertexNormals(); return g; }
/** A six-sided crystal with a pointed end. */
function prism(r: number, l: number) { const g = new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(r * 0.8, 0), new THREE.Vector2(r, l * 0.62), new THREE.Vector2(0, l)], 6); return g; }
const plain = new Map<string, THREE.MeshStandardMaterial>();
/** The same rock for horns and spines, which carry no carvings. */
function carvedPlain(mat: Mat, moss: number) { const key = mat + moss; let m = plain.get(key); if (!m) { m = new THREE.MeshStandardMaterial({ map: surfaceOf(mat).map, color: new THREE.Color('#d8d2c8').lerp(new THREE.Color('#5d7040'), moss * 0.5), roughness: 0.9, metalness: mat === 'iron' ? 0.7 : 0.02, flatShading: true }); plain.set(key, m); } return m; }
