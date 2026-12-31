/** A body grown from its heart. Every mass is hewn for this one golem; what moves together is merged, so that six of them stay light. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CarvedSurface, Figure, GolemFigure, carvedMaterial, halo, parts, rand, surfaceOf, type BlockName, type Pose } from './golem3d';
import { dice, type Boost, type Build, type Carving, type Mat } from './model';
import type { Form } from './form';

const { lerp } = THREE.MathUtils; const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
interface Mass { w: number; h: number; d: number; /** 2 is a boulder, 12 a squared block. */ n?: number; top?: number; bottom?: number; topZ?: number; bottomZ?: number; belly?: number; cuts?: number; bite?: number; seg?: number; /** Which part of a carved surface its front shows. */ cell?: number }
/** How each material takes the chisel. */
const HEWN: Record<Mat, { cuts: number; bite: number; upright: number; rough: number; square: number }> = { stone: { cuts: 1, bite: 1, upright: 1, rough: 0.035, square: 1 }, wood: { cuts: 0.6, bite: 0.8, upright: 0.14, rough: 0.03, square: 0.8 }, clay: { cuts: 0.35, bite: 0.45, upright: 1, rough: 0.045, square: 0.55 }, iron: { cuts: 0.3, bite: 0.5, upright: 1, rough: 0.004, square: 1.25 } };

function mass(o: Mass, mat: Mat, seed: number, moss: number): THREE.BufferGeometry {
  const { w, h, d } = o; const way = HEWN[mat]; const n = Math.max(2.2, (o.n ?? 8) * way.square); const seg = o.seg ?? 8; const g = new THREE.BoxGeometry(2, 2, 2, seg, seg, seg); const small = Math.min(w, h, d);
  const pos = g.attributes.position as THREE.BufferAttribute; const nor = g.attributes.normal as THREE.BufferAttribute; const uv = g.attributes.uv as THREE.BufferAttribute; const pts: THREE.Vector3[] = []; const warp = (v: number) => lerp(v, Math.sin((v * Math.PI) / 2), n > 5 ? 0.55 : 0.15);
  for (let i = 0; i < pos.count; i += 1) {
    const c = V(warp(pos.getX(i)), warp(pos.getY(i)), warp(pos.getZ(i))); c.divideScalar((Math.abs(c.x) ** n + Math.abs(c.y) ** n + Math.abs(c.z) ** n) ** (1 / n)); const t = c.y / 2 + 0.5; const swell = 1 + (o.belly ?? 0) * Math.sin(Math.PI * t);
    pts.push(V(c.x * w * 0.5 * lerp(o.bottom ?? 1, o.top ?? 1, t) * swell, c.y * h * 0.5, c.z * d * 0.5 * lerp(o.bottomZ ?? o.bottom ?? 1, o.topZ ?? o.top ?? 1, t) * swell));
  }
  const chipped = new Float32Array(pts.length); const plane = V(0, 0, 0); const cuts = Math.round((o.cuts ?? 14) * way.cuts);
  for (let i = 0; i < cuts; i += 1) { plane.set(rand(seed + i * 3) * 2 - 1, (rand(seed + i * 3 + 1) * 2 - 1) * way.upright, rand(seed + i * 3 + 2) * 2 - 1).normalize(); let reach = 0; for (const p of pts) reach = Math.max(reach, p.dot(plane)); reach *= 1 - (o.bite ?? 0.17) * way.bite * (0.35 + 0.65 * rand(seed + i * 7)); pts.forEach((p, k) => { const over = p.dot(plane) - reach; if (over > 0) { p.addScaledVector(plane, -over); chipped[k] = Math.max(chipped[k], Math.min(1, over / (small * 0.05))); } }); }
  const wave = (p: THREE.Vector3, f: number) => Math.sin(p.x * f + seed) * Math.sin(p.y * f * 1.3 + seed * 2.1) * Math.sin(p.z * f * 0.9 - seed); const f = 1 / Math.max(0.3, small); const color = new Float32Array(pos.count * 3); const carve = new Float32Array(pos.count * 2);
  pts.forEach((p, i) => {
    const r = wave(p, 9 * f) * 0.6 + wave(p, 21 * f) * 0.4; p.multiplyScalar(1 + r * way.rough); pos.setXYZ(i, p.x, p.y, p.z); const face = Math.floor(i / ((seg + 1) * (seg + 1))); const cell = o.cell === undefined ? face : face === 4 ? o.cell : 5; const nx = nor.getX(i); const ny = nor.getY(i);
    carve[i * 2] = ((cell % 3) + 0.03 + uv.getX(i) * 0.94) / 3; carve[i * 2 + 1] = (Math.floor(cell / 3) + 0.03 + uv.getY(i) * 0.94) * 0.5;
    const s = 1.05; const j = seed * 0.37; if (nx) uv.setXY(i, p.z * s + j, p.y * s + j * 0.3); else if (ny) uv.setXY(i, p.x * s + j, p.z * s); else uv.setXY(i, p.x * s + j * 1.6, p.y * s + j * 0.5);
    const t = p.y / h + 0.5; const shade = 0.74 + 0.28 * t + chipped[i] * 0.2 + r * 0.22; const green = Math.max(0, Math.min(1, (p.y / h + 0.02 + wave(p, 5) * 0.5) * 2.2)) * moss;
    color[i * 3] = shade * (1 - green * 0.62); color[i * 3 + 1] = shade * (1 - green * 0.12); color[i * 3 + 2] = shade * (1 - green * 0.78);
  });
  g.setAttribute('uv1', new THREE.BufferAttribute(carve, 2)); g.setAttribute('color', new THREE.BufferAttribute(color, 3)); g.computeVertexNormals(); g.userData.faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]; return g;
}
function shard(r: number, l: number, seed: number) { const g = new THREE.CylinderGeometry(r * 0.08, r, l, 5, 4); g.translate(0, l / 2, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i += 1) { const t = p.getY(i) / l; p.setX(i, p.getX(i) + (rand(seed + Math.round(t * 4)) - 0.5) * r * 0.35 * t); } g.computeVertexNormals(); return g; }
/** One horn, thick at the root, that sweeps out and up. */
function sweep(r: number, size: number) { const path = new THREE.CatmullRomCurve3([V(0, 0, 0), V(0.2, -0.01, 0), V(0.34, 0.1, 0.02), V(0.36, 0.3, 0.04), V(0.3, 0.46, 0.05)].map((p) => p.multiplyScalar(size))); const g = new THREE.TubeGeometry(path, 14, r, 7); const p = g.attributes.position; const c = V(0, 0, 0); const v = V(0, 0, 0); for (let i = 0; i <= 14; i += 1) { path.getPointAt(i / 14, c); const k = Math.max(0.03, (1 - i / 14) ** 0.75) * (i % 4 === 1 ? 1.07 : 1); for (let j = 0; j <= 7; j += 1) { v.fromBufferAttribute(p, i * 8 + j).sub(c).multiplyScalar(k).add(c); p.setXYZ(i * 8 + j, v.x, v.y, v.z); } } g.computeVertexNormals(); return g; }
/** A six-sided crystal with a pointed end. */
const prism = (r: number, l: number) => new THREE.LatheGeometry([[0, 0], [r * 0.8, 0], [r, l * 0.62], [0, l]].map(([x, y]) => new THREE.Vector2(x, y)), 6);
const turned = (profile: Array<[number, number]>, k: number, sides: number) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r * k, y * k)), sides);

let kit: { crystal: THREE.MeshStandardMaterial; fire: THREE.MeshBasicMaterial; cup: THREE.MeshStandardMaterial; lit: THREE.MeshStandardMaterial; hoop: THREE.MeshStandardMaterial } | undefined;
const things = () => (kit ??= { crystal: new THREE.MeshStandardMaterial({ color: '#7fdccb', emissive: '#1f9e8a', emissiveIntensity: 0.55, roughness: 0.18, metalness: 0.05, flatShading: true }), fire: new THREE.MeshBasicMaterial({ color: '#ff7a24' }), cup: new THREE.MeshStandardMaterial({ color: '#a8793c', metalness: 0.88, roughness: 0.4, side: THREE.DoubleSide }), lit: new THREE.MeshStandardMaterial({ color: '#2c4a45', emissive: '#6ff0d8', emissiveIntensity: 0.75, roughness: 0.4, side: THREE.DoubleSide }), hoop: new THREE.MeshStandardMaterial({ color: '#c8924a', metalness: 0.55, roughness: 0.42, side: THREE.DoubleSide }) });
const bare = new Map<string, THREE.MeshStandardMaterial>();
/** The same material for horns and spines, which carry no carvings. */
function plainOf(mat: Mat, moss: number) { const key = mat + moss; let m = bare.get(key); if (!m) { m = new THREE.MeshStandardMaterial({ map: surfaceOf(mat).map, color: new THREE.Color('#d8d2c8').lerp(new THREE.Color('#5d7040'), moss * 0.5), roughness: 0.9, metalness: mat === 'iron' ? 0.6 : 0.02, flatShading: true, side: THREE.DoubleSide }); bare.set(key, m); } return m; }

interface Leg { root: THREE.Group; mid: THREE.Group; hock?: THREE.Group; end: THREE.Group; phase: number }
interface Arm { root: THREE.Group; mid: THREE.Group; end: THREE.Group; side: 1 | -1; /** 1 strikes, 0.5 helps, 0 keeps still. */ part: number; at: THREE.Vector3; rest: { fwd: number; out: number; bend: number }; upper: number; fore: number; hand: number; /** Half as thick as the hand is. */ palm: number; sway: number }
const LEG = { plain: { thigh: 0.36, shin: 0.38, thick: 0.34, x: 0.27 }, pillar: { thigh: 0.2, shin: 0.3, thick: 0.46, x: 0.35 }, stilt: { thigh: 0.66, shin: 0.72, thick: 0.21, x: 0.22 }, beast: { thigh: 0.46, shin: 0.46, thick: 0.3, x: 0.3 }, four: { thigh: 0.22, shin: 0.3, thick: 0.31, x: 0.38 } };
const TRUNK = { slab: { w: 1.06, h: 0.96, d: 0.74 }, boulder: { w: 1.34, h: 1.14, d: 1.12 }, wedge: { w: 1.46, h: 1, d: 0.76 }, column: { w: 0.74, h: 1.36, d: 0.64 }, barrel: { w: 1.02, h: 1.02, d: 0.94 }, stack: { w: 1.16, h: 1.2, d: 0.8 } };
/** No body stands taller than this, horns and all: beyond it the head would leave the picture out on an expedition. */
const HIGHEST = 3.4;
const FOOT = 0.15; const HOCK = 0.26; const PAW = 0.1;

export class Grown extends Figure {
  private form: Form; private mat: Mat; private frame = new THREE.Group(); private trunk = new THREE.Group(); private haunch = new THREE.Group(); private legs: Leg[] = []; private arms: Arm[] = []; private stone: THREE.Material; private k = 0; private top = 1; private across = 1; /** Height and depth of the load that rests on the hindquarters of a four-legged body. */ private load: [number, number] = [0, 0]; private box = new THREE.Box3(); private ray = new THREE.Raycaster();
  constructor(build: Build, shadows = true) {
    super(build, shadows); this.form = build.form!; this.mat = build.parts.torso.mat; this.stone = carvedMaterial(this.mat, this.aura); this.root.add(this.frame); this.frame.add(this.body, this.haunch); this.body.add(this.trunk); this.frame.scale.setScalar(this.form.scale); this.grow();
    for (const [group, block] of [[this.trunk, 'torso'], [this.headPivot, 'head'], [this.haunch, 'torso'], ...this.legs.flatMap((leg) => [[leg.root, 'thigh'], [leg.mid, 'shin'], ...(leg.hock ? [[leg.hock, 'shin']] : []), [leg.end, 'shin']]), ...this.arms.flatMap((arm) => [[arm.root, 'upper'], [arm.mid, 'fore'], [arm.end, 'fore']])] as Array<[THREE.Group, BlockName]>) this.bake(group, block);
    this.pose({ awake: 1, sag: 0.05, time: 0 }); this.measure(); const over = this.box.max.y / HIGHEST; if (over > 1) { this.frame.scale.divideScalar(over); this.measure(); }
  }
  /** Its height with everything on it; its width without the wards that hang in the air beside it. */
  private measure() { this.root.updateMatrixWorld(true); this.box.makeEmpty(); this.root.traverse((o) => { if (o instanceof THREE.Mesh) this.box.expandByObject(o); }); this.across = TRUNK[this.form.torso].w * 0.55 * this.frame.scale.x; for (const arm of this.arms) { const b = new THREE.Box3().setFromObject(arm.root); this.across = Math.max(this.across, b.max.x, -b.min.x); } }
  get tall() { return this.box.max.y; }
  get wide() { return this.across * 2; }
  get leg() { const { thigh, shin } = LEG[this.form.legs]; return ((thigh + shin) * this.frame.scale.x) / 0.65; }
  get strike(): [number, number] { const arm = this.arms.find((item) => item.part === 1)!; return [arm.side * arm.at.x * 0.85 * this.frame.scale.x, Math.max(0.95, Math.min(1.3, (arm.upper + arm.fore) * 0.85 * this.frame.scale.x))]; }
  protected crate(h: number, d: number) {
    const T = TRUNK[this.form.torso]; const w = Math.min(0.95, Math.max(0.62, T.w * 0.72)); if (this.form.legs === 'four') { this.load = [0.1 + h / 2, -0.62 - (this.form.torso === 'boulder' || this.form.torso === 'barrel' ? 0.12 : 0)]; return { w: Math.min(0.8, w), y: this.load[0], z: this.load[1] }; }
    return { w, y: Math.max(0.05 + h / 2, T.h * 0.4), z: -T.d * 0.5 - d * 0.5 - (this.form.back === 'none' ? 0.02 : 0.2) };
  }

  /** Everything in this group that never moves against the rest of it becomes one mesh for each material. */
  private bake(group: THREE.Object3D, block: BlockName) {
    const heaps = new Map<THREE.Material, THREE.BufferGeometry[]>(); const lights: THREE.Sprite[] = [];
    const walk = (o: THREE.Object3D, m: THREE.Matrix4) => { for (const child of [...o.children]) { if (child.userData.limb) continue; child.updateMatrix(); const at = m.clone().multiply(child.matrix); if (child instanceof THREE.Mesh) { const g = (child.geometry as THREE.BufferGeometry).clone().applyMatrix4(at); if (at.determinant() < 0 && g.index) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) [a[i], a[i + 2]] = [a[i + 2], a[i]]; } const heap = heaps.get(child.material as THREE.Material) ?? []; heap.push(g); heaps.set(child.material as THREE.Material, heap); if (child.geometry.userData.own) child.geometry.dispose(); } else if (child instanceof THREE.Sprite) { child.position.setFromMatrixPosition(at); lights.push(child); } walk(child, at); } };
    walk(group, new THREE.Matrix4()); for (const child of [...group.children]) if (!child.userData.limb) group.remove(child); for (const light of lights) group.add(light);
    for (const [material, heap] of heaps) { const names = Object.keys(heap[0].attributes).filter((name) => heap.every((g) => g.attributes[name])); for (const g of heap) for (const name of Object.keys(g.attributes)) if (!names.includes(name)) g.deleteAttribute(name); const merged = mergeGeometries(heap)!; merged.userData.own = true; for (const g of heap) g.dispose(); const solid = !(material instanceof THREE.MeshBasicMaterial); const mesh = this.mesh(merged, material, group, solid ? block : undefined); mesh.castShadow = this.shadows && solid; }
  }
  private get moss() { return this.build.sign?.flaw === 'dull' ? 0.62 : 0.12; }
  private put(g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) { const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); parent.add(mesh); return mesh; }
  private rock(o: Mass, parent: THREE.Object3D, x = 0, y = 0, z = 0, material = this.stone) { this.k += 1; const g = mass(o, this.mat, (this.form.seed % 997) + this.k * 13, this.moss); g.userData.own = true; return this.put(g, material, parent, x, y, z); }
  private joint(parent: THREE.Object3D, r: number, x = 0, y = 0, z = 0) { const m = this.put(parts().ball, parts().brass, parent, x, y, z); m.scale.setScalar(r); return m; }
  private hoop(parent: THREE.Object3D, rx: number, rz: number, y: number, thick = 0.16) { const m = this.put(parts().ring, parts().brass, parent, 0, y, 0); m.rotation.x = Math.PI / 2; m.scale.set(rx, rz, thick); return m; }
  /** A flat band fitted round a mass at some height of it. */
  private belt(mesh: THREE.Mesh, at: number, material: THREE.Material, tall = 0.075) {
    const pos = mesh.geometry.attributes.position; const h = (mesh.geometry.userData.faces as Array<[number, number]>)[4][1]; let rx = 0; let rz = 0; for (let i = 0; i < pos.count; i += 1) if (Math.abs(pos.getY(i) - at * h) < h * 0.09) { rx = Math.max(rx, Math.abs(pos.getX(i))); rz = Math.max(rz, Math.abs(pos.getZ(i))); }
    const g = new THREE.CylinderGeometry(1, 1, tall, 28, 1, true); const p = g.attributes.position; for (let i = 0; i < p.count; i += 1) { const a = Math.atan2(p.getZ(i), p.getX(i)); const k = (Math.abs(Math.cos(a)) ** 4 + Math.abs(Math.sin(a)) ** 4) ** -0.25; p.setX(i, Math.cos(a) * k * (rx * 0.97 + 0.02)); p.setZ(i, Math.sin(a) * k * (rz * 0.97 + 0.02)); } g.computeVertexNormals(); this.put(g, material, mesh, 0, at * h, 0); for (let i = -1; i <= 1; i += 1) this.joint(mesh, tall * 0.35, i * rx * 0.55, at * h, rz * 0.98 + 0.02);
  }
  private front(mesh: THREE.Mesh, x: number, y: number) { const p = mesh.geometry.attributes.position; let best = 0; let near = Infinity; for (let i = 0; i < p.count; i += 1) { if (p.getZ(i) <= 0) continue; const far = Math.hypot(p.getX(i) - x, p.getY(i) - y) - p.getZ(i) * 0.4; if (far < near) { near = far; best = p.getZ(i); } } return best; }
  /** The point of the chest right behind this one, if there is any. */
  private hit(mesh: THREE.Mesh, x: number, y: number) { this.ray.set(V(x, y, 4), V(0, 0, -1)); const still = mesh.matrixWorld.clone(); mesh.matrixWorld.identity(); const found = this.ray.intersectObject(mesh, false)[0]; mesh.matrixWorld.copy(still); return found?.point.clone().add(mesh.position); }
  private carved(carving: Carving | undefined, faces: Array<[number, number]>, lit: number) { const surface = new CarvedSurface(); surface.lit.value = lit; if (faces.length) surface.redraw(carving, faces); const material = carvedMaterial(this.mat, this.aura, surface); material.userData.own = () => surface.texture.dispose(); material.userData.surface = surface; return material; }

  private eye(parent: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, tilt = 0) { const e = this.put(parts().ball, this.eyes, parent, x, y, z); e.scale.set(w, h * (this.build.sign?.flaw === 'dull' ? 0.5 : 1), 0.02); e.rotation.z = tilt; const glow = new THREE.Sprite(this.eyeHalo.material); glow.scale.setScalar(w * 5); glow.position.set(x, y, z + 0.05); parent.add(glow); }
  /** A dark slit; the element of the heart decides the look in it. */
  private gaze(parent: THREE.Object3D, mesh: THREE.Mesh, w: number, y: number, h: number) {
    const z = this.front(mesh, 0, y - mesh.position.y) + mesh.position.z; const slit = new THREE.BoxGeometry(w, h, 0.06); slit.userData.own = true; this.put(slit, parts().dark, parent, 0, y, z - 0.012); this.rock({ w: w * 1.24, h: h * 0.62, d: 0.13, seg: 4, cuts: 5 }, parent, 0, y + h * 0.78, z + 0.005);
    const e = this.build.glow?.element ?? 'earth'; if (e === 'fire') for (const side of [-1, 1]) this.eye(parent, side * w * 0.25, y, z + 0.022, w * 0.13, h * 0.24, side * 0.35); else if (e === 'water') this.eye(parent, 0, y, z + 0.022, w * 0.14, h * 0.4); else if (e === 'wind') this.eye(parent, 0, y, z + 0.022, w * 0.4, h * 0.13); else for (const side of [-1, 1]) this.eye(parent, side * w * 0.24, y, z + 0.022, w * 0.09, h * 0.32);
  }

  private grow() {
    const { form: f, trunk } = this; const T = TRUNK[f.torso]; this.stand(T); const at = T.h * 0.52; let torso: THREE.Mesh; let socket = 0.66; const skin = this.carved(undefined, [], 0.5 + 0.5 * f.flow); const chest = skin.userData.surface as CarvedSurface;
    const pelvis = this.put(parts().ball, parts().dark, trunk, 0, 0.02, 0); pelvis.scale.set(T.w * 0.26, 0.17, T.d * 0.3); this.hoop(trunk, T.w * (f.torso === 'wedge' ? 0.2 : f.torso === 'stack' ? 0.27 : 0.29), T.d * (f.torso === 'wedge' ? 0.3 : 0.33), 0.06);
    if (f.torso === 'boulder') { torso = this.rock({ ...T, n: 2.5, cuts: 26, bite: 0.13, seg: 12 }, trunk, 0, at, 0, skin); socket = 0.5; }
    else if (f.torso === 'wedge') { torso = this.rock({ ...T, n: 7, top: 1.06, bottom: 0.4, topZ: 1.05, bottomZ: 0.62, cuts: 18, seg: 11 }, trunk, 0, at, 0, skin); socket = 0.68; }
    else if (f.torso === 'column') { torso = this.rock({ ...T, n: 7, top: 1.12, bottom: 0.78, cuts: 16, seg: 11 }, trunk, 0, at, 0, skin); socket = 0.74; this.rock({ w: T.w * 1.7, h: 0.3, d: T.d * 1.12, n: 5, cuts: 12 }, trunk, 0, T.h * 0.96, -0.03); }
    else if (f.torso === 'barrel') { torso = this.rock({ ...T, n: 3, top: 0.8, bottom: 0.86, belly: 0.24, cuts: 22, bite: 0.12, seg: 12 }, trunk, 0, at, 0, skin); socket = 0.46; }
    else if (f.torso === 'stack') {
      this.rock({ w: T.w * 0.62, h: T.h * 0.26, d: T.d * 0.74, n: 6, cuts: 10, seg: 7 }, trunk, 0.03 * f.strong, T.h * 0.15, 0).rotation.y = 0.2; this.rock({ w: T.w * 0.86, h: T.h * 0.24, d: T.d * 0.86, n: 6, cuts: 10, seg: 7 }, trunk, -0.05 * f.strong, T.h * 0.42, 0).rotation.y = -0.16;
      for (const y of [0.29, 0.555]) { const seam = new THREE.CylinderGeometry(T.w * 0.26, T.w * 0.26, T.h * 0.05, 12); seam.userData.own = true; this.put(seam, this.eyes, trunk, 0, T.h * y, 0); } torso = this.rock({ w: T.w * 1.12, h: T.h * 0.46, d: T.d * 1.06, n: 6, top: 1.04, bottom: 0.84, cuts: 14, seg: 10 }, trunk, 0, T.h * 0.79, 0, skin); socket = 0.5;
    } else { torso = this.rock({ ...T, n: 9, top: 1.1, bottom: 0.76, cuts: 16, seg: 10 }, trunk, 0, at, 0, skin); socket = 0.68; }
    if (f.head === 'none') socket = Math.min(socket, f.torso === 'stack' ? 0.34 : 0.46);
    // The socket for the heart, and the cuts its light runs out along.
    const [, th] = torso.geometry.userData.faces[4] as [number, number]; const r = 0.145; const low = (socket - 0.5) * th; const y = torso.position.y + low; const at3 = (dy: number) => this.hit(torso, 0, low + dy)?.z ?? this.front(torso, 0, low + dy); const z = at3(0) + 0.012;
    // The seat lies against the chest however round that is, with a collar that reaches back into it.
    const seat = new THREE.Group(); seat.position.set(0, y, z); seat.rotation.x = Math.max(-0.5, Math.min(0.5, Math.atan2(at3(-0.12) - at3(0.12), 0.24))) * -1; trunk.add(seat); this.put(parts().ring, parts().brass, seat).scale.setScalar(r); const hole = new THREE.CircleGeometry(r * 1.05, 24); hole.userData.own = true; this.put(hole, parts().dark, seat, 0, 0, -0.012); const collar = new THREE.CylinderGeometry(r * 1.08, r * 1.2, 0.12, 24, 1, true); collar.userData.own = true; this.put(collar, things().cup, seat, 0, 0, -0.06).rotation.x = Math.PI / 2;
    for (let i = 0; i < 6; i += 1) { const a = (i / 6) * Math.PI * 2 + 0.3; this.joint(seat, r * 0.17, Math.cos(a) * r * 1.2, Math.sin(a) * r * 1.2, r * 0.12); }
    this.heart.position.set(0, y, z).add(V(0, 0, r * 0.12).applyEuler(seat.rotation)); this.orb.scale.setScalar(r * 0.76); this.heartHalo.scale.setScalar(r * 6.2); chest.redraw({ mesh: 'torso', score: 1, strokes: this.veins(torso, socket) }, torso.geometry.userData.faces);
    this.top = f.torso === 'stack' ? T.h * 1.01 : f.torso === 'column' ? T.h * 1.08 : T.h; this.limbs(T); this.crown(T, torso); this.burden(T); this.signs(T, torso); const full = this.count('full'); [-0.42, -0.36, -0.24].slice(0, full).forEach((level) => this.belt(torso, level, things().hoop, 0.055));
  }
  private count(kind: Boost) { return (this.build.marks ?? []).filter((mark) => mark === kind).length; }

  private stand(T: { w: number }) {
    const { form: f } = this; const L = LEG[f.legs]; const t = L.thick; const quad = f.legs === 'four'; const round = f.legs === 'pillar' || quad ? 3.4 : 7; const stilt = f.legs === 'stilt';
    const leg = (x: number, z: number, side: number, phase: number) => {
      const [root, mid, end] = [new THREE.Group(), new THREE.Group(), new THREE.Group()]; for (const g of [root, mid, end]) g.userData.limb = true; root.position.set(x, 0, z); this.frame.add(root); root.add(mid); mid.position.y = -L.thigh; let shin: THREE.Mesh;
      if (f.legs === 'beast') {
        // Thigh forward, shank back, and up on its toes.
        const hock = new THREE.Group(); hock.userData.limb = true; mid.add(hock); hock.position.y = -L.shin; hock.add(end); end.position.y = -HOCK; this.joint(root, t * 0.62); this.rock({ w: t * 1.35, h: L.thigh * 1.2, d: t * 1.6, n: 4, top: 1.05, bottom: 0.7, seg: 7 }, root, side * 0.03, -L.thigh * 0.46, 0); this.joint(mid, t * 0.42); shin = this.rock({ w: t * 0.9, h: L.shin * 1.05, d: t * 0.92, n: 6, top: 1.1, bottom: 0.72, seg: 7 }, mid, 0, -L.shin * 0.5, 0); this.joint(hock, t * 0.36);
        this.rock({ w: t * 0.84, h: HOCK * 1.1, d: t * 0.72, n: 6, top: 0.8, seg: 5 }, hock, 0, -HOCK * 0.5, 0); this.rock({ w: t * 1.14, h: PAW * 1.3, d: t * 1.25, n: 5, top: 0.82, seg: 5 }, end, 0, -PAW * 0.4, t * 0.3); for (const i of [-1, 0, 1]) { const claw = this.put(shard(t * 0.16, t * 0.5, i + 4), parts().steel, end, i * t * 0.36, -PAW * 0.62, t * 0.78); claw.rotation.x = 1.5; } this.legs.push({ root, mid, hock, end, phase });
      } else {
        mid.add(end); end.position.y = -L.shin; this.joint(root, t * (f.legs === 'pillar' ? 0.42 : 0.52)); this.rock({ w: t * 1.12, h: L.thigh * 1.06, d: t * 1.2, n: round, top: 1.1, bottom: 0.84, seg: 7 }, root, 0, -L.thigh * 0.5, 0); this.joint(mid, t * (f.legs === 'pillar' ? 0.44 : 0.5)); shin = this.rock({ w: t * (stilt ? 1.05 : 1.24), h: L.shin * 1.02, d: t * 1.28, n: round, top: 0.84, bottom: f.legs === 'pillar' ? 1.24 : 1.08, seg: 7 }, mid, 0, -L.shin * 0.52, 0); if (stilt) { this.hoop(mid, t * 0.62, t * 0.7, -L.shin * 0.08, 0.09); this.hoop(mid, t * 0.6, t * 0.72, -L.shin + 0.02, 0.09); }
        this.rock({ w: t * (stilt ? 1.9 : 1.5), h: FOOT, d: t * (stilt ? 2.7 : 1.95), n: 6, top: 0.76, seg: 6 }, end, 0, -FOOT * 0.5, t * 0.26); this.legs.push({ root, mid, end, phase });
      }
      for (let i = 0; i < this.count('pace'); i += 1) this.belt(shin, 0.2 - i * 0.24, things().hoop, 0.05);
    };
    if (quad) { leg(L.x * 1.1, 0.24, 1, 0); leg(-L.x * 1.1, 0.24, -1, Math.PI); leg(L.x * 1.28, -0.52, 1, Math.PI); leg(-L.x * 1.28, -0.52, -1, 0); this.rock({ w: Math.max(0.92, T.w * 0.78), h: 0.5, d: 1.18, n: 3.4, cuts: 18, seg: 10 }, this.haunch, 0, 0.02, -0.16).rotation.x = 0.06; return; }
    const wide = f.torso === 'boulder' || f.torso === 'barrel' ? 1.12 : f.torso === 'column' && f.legs !== 'pillar' ? 0.9 : 1; leg(L.x * wide, 0.02, 1, 0); leg(-L.x * wide, stilt ? 0.1 : -0.02, -1, Math.PI);
  }

  private limbs(T: { w: number; h: number; d: number }) {
    const { form: f, top } = this; const reach = f.torso === 'column' ? T.w * 0.86 : f.torso === 'stack' ? T.w * 0.6 : f.torso === 'boulder' || f.torso === 'barrel' ? T.w * 0.5 : T.w * 0.54; const y = top * (f.torso === 'boulder' ? 0.7 : f.torso === 'barrel' ? 0.78 : 0.86); const L = LEG[f.legs]; const hip = f.legs === 'beast' ? 1.02 : L.thigh + L.shin + FOOT + (f.legs === 'four' ? 0.16 : 0); const down = hip + y - 0.16; const rune = Object.values(this.build.parts).map((part) => part.carving).find((carving) => carving && carving.mesh !== 'torso'); const skins = new Map<string, THREE.Material>();
    interface Spec { t: number; length: number; hand: 'claw' | 'maul' | 'slim'; pad: number }
    const arm = (side: 1 | -1, { t, length, hand, pad }: Spec, part: number, dy = 0, fwd = -0.05, out = 0.13, bend = -0.34, sway = 0.42) => {
      const mirror = new THREE.Group(); mirror.scale.x = side; this.body.add(mirror); const [root, mid, end] = [new THREE.Group(), new THREE.Group(), new THREE.Group()]; for (const g of [root, mid, end]) g.userData.limb = true; mirror.add(root); root.add(mid); mid.add(end); const at = V(reach + t * 0.42, y + dy, 0.02); root.position.copy(at); const upper = length * 0.42; const fore = length * 0.44; const heavy = hand === 'maul';
      this.joint(root, t * 0.6); if (pad) this.rock({ w: t * 1.5 * pad, h: t * 1.02 * pad, d: t * 1.6 * pad, n: 3.4, cuts: 14, seg: 7 }, root, t * 0.12, t * 0.3 * pad, 0).rotation.z = -0.28; this.rock({ w: t * 1.08, h: upper, d: t * 1.1, n: 6, top: 1.08, bottom: 0.8, seg: 6 }, root, 0, -upper * 0.52, 0); mid.position.y = -upper; this.joint(mid, t * 0.48);
      const w = t * (heavy ? 1.62 : 1.3); const d = t * (heavy ? 1.7 : 1.36); const key = `${w}/${fore}`; const skin = skins.get(key) ?? this.carved(rune, [[d, fore], [d, fore], [w, d], [w, d], [w, fore], [w, fore]], 0.85); skins.set(key, skin); const block = this.rock({ w, h: fore, d, n: heavy ? 4.4 : 7, top: 0.74, bottom: heavy ? 1.18 : 1.1, cuts: 16, seg: 8 }, mid, 0, -fore * 0.54, 0, skin); for (let i = 0; i < this.count('adapt'); i += 1) this.belt(block, -0.32 + i * 0.36, things().lit, t * 0.14);
      for (let i = 0; i < this.count('load'); i += 1) { const plate = this.joint(root, 1, t * 0.08, t * ((pad ? 0.62 * pad : 0.4) + i * 0.17), 0); plate.scale.set(t * (0.86 - i * 0.16), t * 0.24, t * (0.9 - i * 0.16)); plate.rotation.z = -0.2; }
      end.position.y = -fore * 1.02; let low: number;
      if (heavy) { this.rock({ w: t * 1.72, h: t * 1.16, d: t * 1.72, n: 4.2, cuts: 16, seg: 7 }, end, 0, -t * 0.5, 0.02); for (let i = 0; i < 3; i += 1) this.rock({ w: t * 0.5, h: t * 0.66, d: t * 0.5, n: 4, cuts: 7, seg: 4 }, end, (i - 1) * t * 0.5, -t * 0.82, t * 0.66); this.hoop(end, t * 0.72, t * 0.76, t * 0.04, 0.12); low = t * 1.16; }
      else {
        const long = hand === 'slim' ? 1.5 : 1; low = t * (0.5 + 0.86 * long); this.rock({ w: t * (hand === 'slim' ? 0.86 : 1.04), h: t * 0.62, d: t * 1.12, n: 6, seg: 5 }, end, 0, -t * 0.22, 0);
        for (let i = 0; i < 4; i += 1) { const thumb = i === 3; const finger = new THREE.Group(); finger.position.set(thumb ? -t * 0.48 : t * 0.1, -t * 0.46, thumb ? t * 0.16 : (i - 1) * t * 0.4); finger.rotation.z = thumb ? -0.5 : 0.2; end.add(finger); this.rock({ w: t * 0.32, h: t * 0.56 * long, d: t * 0.32, n: 6, seg: 3, cuts: 6 }, finger, 0, -t * 0.2 * long, 0); const claw = this.put(shard(t * 0.14, t * 0.46 * long, i), parts().steel, finger, 0, -t * 0.4 * long, 0); claw.rotation.z = Math.PI + (thumb ? 0.5 : -0.3); }
      }
      this.arms.push({ root, mid, end, side, part, at, rest: { fwd, out, bend }, upper, fore: fore * 1.02, hand: low, palm: t * (heavy ? 1.05 : 0.6), sway });
    };
    const giant: Spec = { t: 0.4 + 0.12 * f.flow, length: Math.max(0.94, down * 0.86), hand: 'maul', pad: 1.12 }; const slim: Spec = { t: 0.17, length: Math.min(1.5, down * 0.94), hand: 'slim', pad: 0.9 }; const plain: Spec = { t: 0.27, length: 1.04, hand: 'claw', pad: 0 };
    if (f.arms === 'giant') { arm(1, giant, 1, 0, -0.1, 0.13, -0.26, 0.28); arm(-1, giant, 0, 0, 0, 0.13, -0.32, 0.28); }
    else if (f.arms === 'uneven') { arm(f.strong, { ...giant, length: giant.length * 0.96, pad: 1.3 }, 1, 0, -0.06, 0.12, -0.3, 0.26); arm(-f.strong as 1 | -1, { ...slim, t: 0.18, length: 0.92, pad: 0 }, 0, 0, -0.1, 0.16, -0.5); }
    else if (f.arms === 'four') { for (const side of [1, -1] as const) { arm(side, { t: 0.27, length: 1.04, hand: 'claw', pad: 0.95 }, side === 1 ? 1 : 0, 0.05, -0.04, 0.42, -0.34); arm(side, { t: 0.2, length: 0.84, hand: 'claw', pad: 0 }, side === 1 ? 0.5 : 0, -0.33, -0.5, 0.16, -0.8, 0.2); } }
    else if (f.arms === 'reed') { arm(1, slim, 1, 0, -0.04, 0.13, -0.22); arm(-1, slim, 0, 0, 0.02, 0.14, -0.28); } else { arm(1, plain, 1); arm(-1, plain, 0, 0, 0.02); }
  }

  private crown(T: { w: number; d: number }, torso: THREE.Mesh) {
    const { form: f, top } = this; const g = this.headPivot; const low = f.torso === 'boulder' || f.torso === 'barrel'; g.position.set(0, top - (low ? 0.1 : 0.03), T.d * (low ? 0.24 : 0.2)); let horn: { w: number; y: number } | undefined;
    if (f.head === 'none') { this.gaze(this.trunk, torso, T.w * 0.42, torso.position.y + (torso.geometry.userData.faces[4][1] as number) * (low ? 0.29 : 0.36), 0.09); this.rock({ w: T.w * 0.5, h: 0.2, d: T.d * 0.6, n: 3, seg: 7 }, this.trunk, 0, top - 0.03, -0.05).rotation.y = 0.4; return; }
    const neck = this.put(parts().ball, parts().dark, g, 0, 0, -0.06); neck.scale.set(0.15, 0.12, 0.13);
    if (f.head === 'cyclops') { const m = this.rock({ w: 0.44, h: 0.42, d: 0.44, n: 2.8, cuts: 14, seg: 8 }, g, 0, 0.22, 0); const z = this.front(m, 0, 0) + 0.006; const ring = this.put(parts().ring, parts().brass, g, 0, 0.22, z); ring.scale.setScalar(0.105); const hole = new THREE.CircleGeometry(0.11, 20); hole.userData.own = true; this.put(hole, parts().dark, g, 0, 0.22, z + 0.004); this.eye(g, 0, 0.22, z + 0.02, 0.058, 0.058); horn = { w: 0.2, y: 0.36 }; }
    else if (f.head === 'twin') { for (const side of [-1, 1]) { const h = new THREE.Group(); g.add(h); h.position.set(side * 0.25, side === f.strong ? 0.05 : -0.02, 0); h.rotation.set(0, side * 0.3, -side * 0.16); const m = this.rock({ w: 0.33, h: 0.34, d: 0.36, n: 6, top: 0.86, seg: 7 }, h, 0, 0.19, 0); this.gaze(h, m, 0.22, 0.2, 0.07); } horn = { w: 0.4, y: 0.3 }; }
    else if (f.head === 'monolith') { const m = this.rock({ w: 0.42, h: 0.78, d: 0.42, n: 8, top: 0.82, bottom: 1.04, cuts: 14, seg: 9 }, g, 0, 0.38, 0); this.gaze(g, m, 0.3, 0.47, 0.085); this.rock({ w: 0.12, h: 0.24, d: 0.14, n: 7, top: 0.7, seg: 4, cuts: 6 }, g, 0, 0.3, this.front(m, 0, -0.08) + 0.01); horn = { w: 0.2, y: 0.62 }; }
    else if (f.head === 'hammer') { const m = this.rock({ w: 0.92, h: 0.3, d: 0.4, n: 7, cuts: 12, seg: 8 }, g, 0, 0.2, 0); this.gaze(g, m, 0.44, 0.19, 0.075); horn = { w: 0.4, y: 0.28 }; }
    else if (f.head === 'jaw') { const m = this.rock({ w: 0.46, h: 0.28, d: 0.56, n: 6, top: 0.8, cuts: 12, seg: 8 }, g, 0, 0.27, 0.05); this.gaze(g, m, 0.32, 0.27, 0.07); this.rock({ w: 0.54, h: 0.16, d: 0.62, n: 6, top: 1.04, bottom: 0.76, seg: 7 }, g, 0, 0.05, 0.12).rotation.x = 0.12; for (const i of [-1.5, -0.6, 0.6, 1.5]) this.put(shard(0.034, Math.abs(i) > 1 ? 0.2 : 0.12, i + 9), parts().brass, g, i * 0.12, 0.1, 0.37); horn = { w: 0.22, y: 0.36 }; }
    else { const m = this.rock({ w: 0.62, h: 0.34, d: 0.56, n: 2.8, cuts: 14, seg: 8 }, g, 0, 0.06, -0.02); this.gaze(g, m, 0.4, 0.07, 0.08); horn = { w: 0.28, y: 0.18 }; }
    if (f.horns === 'none') return; const stone = plainOf(this.mat, this.moss);
    if (f.horns === 'bull') for (const side of [-1, 1]) this.put(sweep(0.085, 0.95), stone, g, side * horn.w * 0.72, horn.y - 0.06, -0.01).scale.x = side; else if (f.horns === 'spike') this.put(shard(0.085, 0.52, 5), stone, g, 0, horn.y - 0.04, 0.03).rotation.x = 0.14;
    else for (let i = 0; i < 7; i += 1) { const a = (i / 6 - 0.5) * 2; this.put(shard(0.05, 0.34 - Math.abs(a) * 0.14, i), stone, g, a * horn.w * 0.95, horn.y - 0.06 - Math.abs(a) * 0.04, -0.03).rotation.z = -a * 0.42; }
  }

  /** What stands on its back and shoulders. */
  private burden(T: { w: number; d: number }) {
    const { form: f, trunk, top } = this; const roll = dice(f.seed + 77); const z = -T.d * 0.4;
    if (f.back === 'spines') for (let i = 0; i < 7; i += 1) { const a = i / 6 - 0.5; this.put(shard(0.12, 0.72 - Math.abs(a) * 0.62 + roll() * 0.16, i * 5), plainOf(this.mat, this.moss), trunk, a * T.w * 0.95, top * (0.9 - Math.abs(a) * 0.3), z).rotation.set(-0.42, 0, -a * 1.5); }
    if (f.back === 'cairn') for (let i = 0; i < 6; i += 1) { const w = 0.52 - i * 0.045; this.rock({ w, h: w * 0.7, d: w * 0.9, n: 3, cuts: 12, seg: 6 }, trunk, (roll() - 0.5) * T.w * 0.5 + f.strong * T.w * 0.16, top * 0.82 + i * 0.12, z - 0.06 + (roll() - 0.5) * 0.16).rotation.set(roll(), roll() * 3, roll()); }
    if (f.back === 'tablets') for (const side of [-1, 1]) { const tall = side === f.strong ? 1.14 : 0.86; this.rock({ w: 0.36, h: tall, d: 0.17, n: 9, top: 0.84, cuts: 12, seg: 7 }, trunk, side * T.w * 0.3, top * 0.92 + tall * 0.12, z - 0.12).rotation.set(-0.16, 0, -side * 0.17); }
    if (f.back === 'arch') { const R = 0.72; const g = new THREE.Group(); g.position.set(0, top * 0.98, z - 0.14); g.rotation.x = -0.12; trunk.add(g); for (let i = 0; i < 11; i += 1) { const a = Math.PI * (-0.14 + (1.28 * i) / 10); this.rock({ w: 0.21, h: 0.205, d: 0.17, n: 8, top: 1.14, bottom: 0.88, seg: 4, cuts: 8 }, g, Math.cos(a) * R, Math.sin(a) * R, 0).rotation.z = a - Math.PI / 2; } const inner = new THREE.TorusGeometry(R - 0.12, 0.013, 5, 40, Math.PI * 1.28); inner.userData.own = true; this.put(inner, this.eyes, g).rotation.z = -Math.PI * 0.14; }
  }

  /** The gift of the heart inside shows as something added to the body, its flaw as something wrong with it. */
  private signs(T: { w: number; h: number; d: number }, torso: THREE.Mesh) {
    const { sign, glow } = this.build; if (!sign || !glow) return; const { form: f, trunk, top } = this; const roll = dice(f.seed + 311); const [tw, th] = torso.geometry.userData.faces[4] as [number, number]; const on = (x: number, y: number) => V(x * tw, torso.position.y + y * th, this.front(torso, x * tw, y * th)); const shine = (color: string, size: number, at: THREE.Vector3, power: number, parent: THREE.Object3D = trunk) => { const g = halo(color, size); g.position.copy(at); g.material.opacity = power; parent.add(g); };
    if (sign.gift === 'mender') for (const [cx, cy, big] of [[0.36 * f.strong, 0.36, 1.25], [-0.34 * f.strong, -0.22, 0.8]] as const) { const p = on(cx, cy); const nest = new THREE.Group(); nest.position.copy(p); nest.rotation.set(0.75, 0, -Math.sign(cx) * 0.5); trunk.add(nest); for (let i = 0; i < 8; i += 1) { const a = i * 2.4; const k = Math.sqrt(i / 8); this.put(prism((0.062 - k * 0.022) * big, (0.36 - k * 0.2 + roll() * 0.08) * big), things().crystal, nest, Math.cos(a) * k * 0.13 * big, -0.05, Math.sin(a) * k * 0.11 * big).rotation.set(Math.sin(a) * k * 0.8, roll() * 3, -Math.cos(a) * k * 0.8); } shine('#58e6cd', 0.7 * big, p.setZ(p.z + 0.16), 0.2); }
    if (sign.gift === 'steady') for (const level of [-0.3, -0.18]) this.belt(torso, level, things().cup);
    if (sign.gift === 'surge') for (const side of [-1, 1]) for (let i = 0; i < 3; i += 1) {
      // Fires standing on its shoulders in old brass cups.
      const big = 1 - i * 0.2; const cup = this.put(turned([[0.05, 0], [0.022, 0.03], [0.02, 0.1], [0.05, 0.13], [0.078, 0.2], [0.07, 0.2], [0.04, 0.15]], big, 12), things().cup, trunk, side * tw * (0.3 + i * 0.09), top - 0.05 - i * 0.05, -T.d * 0.04); cup.rotation.z = -side * (0.08 + i * 0.1);
      for (const [size, wide] of [[1, 1], [0.66, 0.55]]) { const flame = this.put(turned([[0, 0], [0.04 * wide, 0.04 * size], [0.05 * wide, 0.09 * size], [0.034 * wide, 0.17 * size], [0.012 * wide, 0.26 * size], [0, 0.3 * size]], big, 8), size === 1 ? things().fire : this.eyes, cup, 0, 0.17 * big, wide < 1 ? 0.022 * big : 0); flame.rotation.z = (roll() - 0.5) * 0.2; } if (i < 2) shine(glow.color, 0.55 * big, V(0, 0.3 * big, 0.04), 0.4, cup);
    }
    if (sign.gift === 'light') {
      // Ward stones that hang in the air beside it, each cut with a sign.
      const circle = Array.from({ length: 13 }, (_, n) => [0.5 + Math.cos((n / 12) * Math.PI * 2) * 0.26, 0.56 + Math.sin((n / 12) * Math.PI * 2) * 0.18]).flat(); const size: [number, number] = [0.27, 0.4]; const skin = this.carved({ mesh: 'torso', score: 1, strokes: [0, 1, 2].flatMap((n) => [[n, ...circle], [n, ...[[0.5, 0.86, 0.5, 0.2], [0.24, 0.3, 0.76, 0.3], [0.3, 0.2, 0.5, 0.42, 0.7, 0.2]][n]]]) }, Array.from({ length: 6 }, () => size), 1);
      for (const side of [-1, 1]) for (let i = 0; i < 3; i += 1) this.rock({ w: 0.27, h: 0.4, d: 0.08, n: 5, top: 0.86, seg: 6, cuts: 9, bite: 0.1, cell: i }, trunk, side * (T.w * 0.42 + 0.08 + i * 0.27), top + (f.arms === 'giant' || f.arms === 'uneven' ? 0.62 : 0.42) + (i === 1 ? 0.12 : i === 2 ? 0.02 : 0), -0.02 - i * 0.05, skin).rotation.set(0.04, 0, -side * (0.06 + i * 0.13));
    }
    if (sign.flaw === 'overheat') {
      // Split open from the shoulder down, with the furnace showing through.
      const s = -f.strong; const split = (x: number, y: number, a: number, steps: number, wide: number) => { for (let i = 0; i < steps; i += 1) { a += (roll() - 0.5) * 1.5; const nx = x + Math.cos(a) * 0.05; const ny = y + Math.sin(a) * 0.05; if (Math.abs(nx) > 0.47 || Math.abs(ny) > 0.47) break; const A = this.hit(torso, x * tw, y * th); const B = this.hit(torso, nx * tw, ny * th); if (!A || !B) break; const path = B.clone().sub(A); const w = wide * (1 - (i / steps) * 0.75); for (const [k, material, deep] of [[2.1, parts().dark, 0.004], [1, things().fire, 0.009]] as const) { const g = new THREE.BoxGeometry(w * k, path.length() * 1.2, 0.012); g.userData.own = true; this.put(g, material, trunk, (A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2 + deep).quaternion.setFromUnitVectors(V(0, 1, 0), path.clone().normalize()); } if (i === 2 && steps > 5) split(nx, ny, a + 1.1 * s, 4, w * 0.7); x = nx; y = ny; } };
      split(0.36 * s, 0.42, -Math.PI / 2 - 0.2 * s, 8, 0.032); split(0.22 * s, 0.44, -Math.PI / 2 + 0.1 * s, 5, 0.022); split(0.4 * s, -0.05, -Math.PI / 2 - 0.5 * s, 6, 0.024); const p = on(0.34 * s, 0.3); shine('#ff6a1c', 0.7, p.setZ(p.z + 0.1), 0.3);
    }
    if (sign.flaw === 'drag') for (const side of [-1, 1]) { const x = side * T.w * 0.22; for (let i = 0; i < 6; i += 1) { const link = this.put(parts().ring, parts().dark, trunk, x + i * side * 0.012, 0.02 - i * 0.085, T.d * 0.42); link.scale.set(0.034, 0.05, 0.034); link.rotation.y = i % 2 ? Math.PI / 2 : 0; } this.rock({ w: 0.19, h: 0.2, d: 0.19, n: 3, seg: 5, cuts: 9 }, trunk, x + side * 0.08, -0.54, T.d * 0.42).rotation.y = side; }
    if (sign.flaw === 'brittle') { const p = on(0.3 * f.strong, 0.3); for (let i = 0; i < 5; i += 1) this.rock({ w: 0.13 - i * 0.012, h: 0.1, d: 0.1, n: 3, seg: 4, cuts: 8 }, trunk, p.x + f.strong * (0.06 + i * 0.08), p.y + 0.16 - i * 0.13, p.z + 0.06 + (i % 2) * 0.06).rotation.set(i, i * 2, i); }
  }

  private veins(mesh: THREE.Mesh, socket: number) {
    const { flow, calm, seed } = this.form; const roll = dice(seed + 99); const strokes: number[][] = []; const count = 4 + Math.round(flow * 7); const jag = 0.012 + 0.09 * (1 - calm); const [w, h] = mesh.geometry.userData.faces[4] as [number, number]; const k = w / h;
    for (let i = 0; i < count; i += 1) { let a = (Math.PI * 2 * (i + roll() * 0.4)) / count; let x = 0.5 + (Math.cos(a) * 0.15) / Math.max(1, k); let y = socket + Math.sin(a) * 0.15 * Math.max(1, Math.min(1.6, k)); const line = [4, x, y]; const steps = 4 + Math.round(flow * 4); for (let s = 0; s < steps; s += 1) { a += (roll() - 0.5) * 14 * jag; x += (Math.cos(a) * 0.09) / Math.max(1, k); y += Math.sin(a) * 0.09; if (x < 0.05 || x > 0.95 || y < 0.05 || y > 0.95) break; line.push(x, y); } if (line.length >= 7) strokes.push(line); }
    return strokes;
  }

  pose(p: Pose) {
    const { form: f } = this; const L = LEG[f.legs]; const { awake } = p; const breath = Math.sin(p.time * 1.7) * 0.5 + 0.5; const shake = (p.tremble ?? 0) * Math.sin(p.time * 61) * 0.02; const bend = Math.min(0.3, 0.05 + p.sag * 0.4 + (1 - awake) * 0.1) + awake * breath * 0.02; /* Worn out it stoops, but never goes down on its knees. */ const walking = p.walk !== undefined; const step = p.walk ?? 0; let hip = 0;
    for (const leg of this.legs) {
      const phase = step + leg.phase; const go = walking ? Math.sin(phase) : 0; const lift = walking ? Math.max(0, Math.cos(phase)) : 0;
      if (leg.hock) { const a = -0.6 - bend * 0.3 + go * 0.4; const b = 0.76 + bend * 0.3 + go * 0.36 + lift * 0.5; const c = -0.52 + go * 0.3 + lift * 0.55; leg.root.rotation.x = a; leg.mid.rotation.x = b - a; leg.hock.rotation.x = c - b; leg.end.rotation.x = -c; hip = Math.max(hip, L.thigh * Math.cos(a) + L.shin * Math.cos(b) + HOCK * Math.cos(c) + PAW); }
      else { const reach = f.legs === 'four' ? 0.36 : f.legs === 'stilt' ? 0.38 : 0.44; const a = -bend + go * reach; const b = bend * 2 + lift * 0.6; leg.root.rotation.x = a; leg.mid.rotation.x = b; leg.end.rotation.x = -a - b; hip = Math.max(hip, L.thigh * Math.cos(a) + L.shin * Math.cos(a + b) + FOOT); }
    }
    for (const leg of this.legs) leg.root.position.y = hip; this.haunch.position.y = hip; this.body.position.set(shake, hip + (f.legs === 'four' ? 0.16 : 0), 0); const [lx, ly] = p.look ?? [0, 0];
    const lean = Math.min(0.44, f.hunch + p.sag * 0.2 + (1 - awake) * 0.1 + (walking ? 0.04 : 0)) + (p.lean ?? 0) * 0.1 + (p.swing !== undefined ? 0.06 + p.swing * 0.16 : 0); this.body.rotation.set(lean, (walking ? Math.sin(step) * 0.07 : 0) + (f.head === 'none' ? lx * 0.14 * awake : 0), f.tilt * 0.5 + (walking ? Math.sin(step) * 0.04 : shake * 0.8));
    if (f.legs === 'four') { const [y, z] = this.load; this.pack.position.set(0, y * Math.cos(lean) + z * Math.sin(lean), z * Math.cos(lean) - y * Math.sin(lean)); this.pack.rotation.x = -lean; }
    for (const arm of this.arms) {
      let a = arm.rest.fwd + 0.04 - p.sag * 0.2 - lean * 0.9; let b = arm.rest.bend - awake * 0.08; const out = arm.rest.out - f.tilt * 0.5 * arm.side + awake * 0.03 + breath * 0.012;
      if (walking) { a += Math.sin(step + (arm.side === 1 ? Math.PI : 0)) * arm.sway; b -= 0.1; }
      if (p.swing !== undefined) { if (arm.part === 1) { a = -2.35 + p.swing * 1.95; b = -0.7 + p.swing * 0.55; } else if (arm.part) { a = -1.7 + p.swing * 1.1; b = -0.9 + p.swing * 0.5; } else if (arm.sway > 0.3) { a = -0.6 - lean * 0.5; b = -0.75; } }
      // A hand never goes into the ground: the elbow gives way until it clears.
      const roll = this.body.rotation.z; const side = out + roll * arm.side; const shoulder = this.body.position.y + arm.at.y * Math.cos(lean) + arm.side * arm.at.x * Math.sin(roll); for (let i = 0; i < 24; i += 1) { const turn = lean + a + b * 0.3; const low = shoulder - (arm.upper * Math.cos(lean + a) + arm.fore * Math.cos(lean + a + b) + arm.hand * Math.cos(turn)) * Math.cos(side) - arm.palm * (Math.abs(Math.sin(turn)) + Math.abs(Math.sin(side))); if (low > 0.02) break; b -= 0.1; a += 0.025; }
      arm.root.rotation.set(a, 0, out); arm.mid.rotation.x = b; arm.end.rotation.x = -b * 0.7;
    }
    this.headPivot.rotation.set((1 - awake) * 0.2 - ly * 0.3 * awake + p.sag * 0.1 - lean * 0.8, lx * 0.6 * awake, -f.tilt * 0.5); this.body.updateWorldMatrix(true, true); this.heart.getWorldPosition(this.aura.uHeart.value);
  }
}
/** The figure for this build: grown from its heart, or in the old frame. */
export const figureOf = (build: Build, shadows = true): Figure => (build.form ? new Grown(structuredClone(build), shadows) : new GolemFigure(structuredClone(build), shadows));
