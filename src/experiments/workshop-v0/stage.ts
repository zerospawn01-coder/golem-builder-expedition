/** Turns fingers into work on the golem, and the state of the build into something to watch. */
import * as THREE from 'three';
import { BLOCK_PART, GolemFigure, coreClock, coreMaterial, faceAt, halo, hewn, oreMaterial, type BlockName, type Pose } from './golem3d';
import { FALLS, SAGS, natureOf, natureOfBuild, type Build, type Mat, type Mix, type Part } from './model';
import { buildRoom, type Room } from './room';
import { read, type Point, type Reading } from './sigil';
import { buzz, sound } from './sound';
import { Trail } from './trail';
import type { SimEvent, World } from '../live-expedition-v0/sim';

export type Mode = 'shape' | 'carve' | 'core';
export interface Hooks {
  resize(part: Part, girth: number, length: number): boolean;
  paint(part: Part): boolean;
  carve(part: Part, block: BlockName, reading: Reading, strokes: number[][]): void;
  seat(): void;
  focus(part: Part | undefined): void;
  woke(stood: boolean): void;
  visit(id: string): void;
}
const CHIP: Record<Mat, string> = { stone: '#8d867b', iron: '#6d7a88', wood: '#b0834c', clay: '#b0603f' };
const FOV = 32; const SPAN = 2 * Math.tan((FOV * Math.PI) / 360);
const damp = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt));

interface Chip { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; s: number; life: number }
interface Mote { p: THREE.Vector3; v: THREE.Vector3; life: number; max: number; color: THREE.Color; rise: number; home?: THREE.Vector3 }
interface Debris { o: THREE.Object3D; v: THREE.Vector3; w: THREE.Vector3; r: number; from: THREE.Matrix4; p0: THREE.Vector3; q0: THREE.Quaternion }

export class Stage {
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 40); private room: Room;
  private ray = new THREE.Raycaster(); figure!: GolemFigure; private rack: Array<{ id: string; figure: GolemFigure }> = []; private frame = 0; private last = 0; private time = 0; private slow = 0; private ratio = Math.min(2, window.devicePixelRatio || 1);
  private mode: Mode = 'shape'; private build!: Build; private awake = false; private inset = 170; private w = 1; private h = 1;
  private yaw = -0.45; private spin = 0; private yawGoal?: number; private view = { x: 0, y: 1, z: 0, d: 8, pitch: 0.09 }; private lean = 0.09; private zoom = 1; private shake = 0;
  private focus?: { block: BlockName; mirrored: boolean };
  private pointers = new Map<number, { x: number; y: number }>(); private pinch = 0; private moved = 0; private look: [number, number] = [0, 0]; private dirty = new Set<Part>();
  private grab?: { part: Part; mat: Mat; cx: number; cy: number; x: number; y: number; girth: number; length: number; step: number; at: THREE.Vector3; seen: [number, number] };
  private drawing?: { points: Point[]; lines: Array<{ block: BlockName; line: number[] }>; last?: { block: BlockName; face: number; at: [number, number] }; speed: number };
  private chips: Chip[] = []; private chipMesh: THREE.InstancedMesh; private chipNext = 0; private motes: Mote[] = []; private moteGeometry = new THREE.BufferGeometry(); private debris: Debris[] = [];
  private orb = new THREE.Group(); private orbBall: THREE.Mesh<THREE.IcosahedronGeometry, THREE.ShaderMaterial>; private orbHalo = halo('#fff', 1); private orbMix?: Mix; private orbHeld = false; private orbFly?: { t: number; from: THREE.Vector3 };
  private pouring?: string; private act?: { name: 'wake' | 'fall' | 'rest'; t: number; cue: number; strikes?: number; hit?: number }; private charge = 0; private charging = false; private stand = 0; private rock?: THREE.Mesh; private rockV = 0; private glowKick = 0; private failGlow = 0;
  private view2: 'bench' | 'mirror' = 'bench'; private trail?: Trail; private away?: { id: string; build: Build; world: World }; private points: THREE.Points; private camX = 0;
  private calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

  constructor(private canvas: HTMLCanvasElement, private hooks: Hooks) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.12;
    this.scene.background = new THREE.Color('#0b0806'); this.scene.fog = new THREE.Fog('#120c08', 8, 17); this.room = buildRoom(); this.scene.add(this.room.group);
    const key = new THREE.SpotLight('#ffe6c4', 95, 14, 0.62, 0.7, 1.6); key.position.set(1.9, 4.9, 4.2); key.target.position.set(0, 0.8, 0); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0008; key.shadow.normalBias = 0.02; this.scene.add(key, key.target);
    const cool = new THREE.DirectionalLight('#79a9e6', 1.5); cool.position.set(4, 3.4, -3.4); const ember = new THREE.DirectionalLight('#ff7f36', 1.5); ember.position.set(-4, 1.4, -1.6); this.scene.add(cool, ember, new THREE.HemisphereLight('#a89c90', '#241509', 0.55));
    const env = new THREE.Scene(); env.background = new THREE.Color('#15110e'); for (const [color, power, x, y, z, size] of [['#ff9c58', 7, -5, 1.4, 1, 4], ['#86b2ff', 3.4, 5, 3, -2, 4], ['#fff0d8', 5, 1, 6, 2, 4]] as const) { const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); }
    const pmrem = new THREE.PMREMGenerator(this.renderer); this.scene.environment = pmrem.fromScene(env, 0.04).texture; this.scene.environmentIntensity = 0.55; pmrem.dispose();
    this.chipMesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1), new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), 150); this.chipMesh.frustumCulled = false; const none = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < 150; i += 1) { this.chipMesh.setMatrixAt(i, none); this.chipMesh.setColorAt(i, new THREE.Color('#888')); } this.scene.add(this.chipMesh);
    this.moteGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(360 * 3), 3)); this.moteGeometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(360 * 3), 3)); const points = new THREE.Points(this.moteGeometry, new THREE.PointsMaterial({ size: 0.055, map: this.orbHalo.material.map, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); points.frustumCulled = false; this.scene.add(points); this.points = points;
    this.orbBall = new THREE.Mesh(new THREE.IcosahedronGeometry(0.125, 5), coreMaterial()); this.orb.add(this.orbBall, this.orbHalo); this.orb.visible = false; this.scene.add(this.orb); this.room.crucible.group.position.set(2.6, -0.1, 1.75);
    canvas.addEventListener('pointerdown', this.down); canvas.addEventListener('pointermove', this.move); canvas.addEventListener('pointerup', this.up); canvas.addEventListener('pointercancel', this.up);
    this.last = performance.now(); this.frame = requestAnimationFrame(this.loop);
  }
  dispose() { cancelAnimationFrame(this.frame); this.canvas.removeEventListener('pointerdown', this.down); this.canvas.removeEventListener('pointermove', this.move); this.canvas.removeEventListener('pointerup', this.up); this.canvas.removeEventListener('pointercancel', this.up); this.renderer.dispose(); }

  // -------------------------------------------------------------- what is on the bench

  setBench(build: Build, awake: boolean) {
    if (this.figure) this.scene.remove(this.figure.root); this.build = build; this.awake = awake; this.figure = new GolemFigure(structuredClone(build)); this.scene.add(this.figure.root); this.stand = awake ? 1 : 0; this.act = undefined; this.focus = undefined; this.dropRock(); this.clearDebris(); this.heart(); this.charge = 0; this.hooks.focus(undefined);
  }
  setRack(items: Array<{ id: string; build: Build; awake: boolean }>) {
    const wanted = items.map((i) => i.id).join(); if (wanted === this.rack.map((r) => r.id).join()) return;
    for (const item of this.rack) this.scene.remove(item.figure.root);
    this.rack = items.map((item, i) => { const figure = new GolemFigure(structuredClone(item.build)); figure.root.position.set(i ? 1.95 : -1.95, -0.34, i ? -1.5 : -1.05); figure.root.rotation.y = i ? -0.5 : 0.55; figure.root.userData.rack = item.id; this.scene.add(figure.root); if (item.build.core) figure.setHeart(natureOf(item.build.core).color, item.awake ? 0.6 : 0.2); figure.setEyes(item.awake ? 0.8 : 0); figure.root.updateMatrixWorld(true); figure.pose({ awake: item.awake ? 1 : 0, sag: 0.1, time: i }); return { id: item.id, figure }; });
  }
  /** The build changed in the workshop's books: catch the figure up. */
  sync(build: Build, awake: boolean, changed: Part[] = []) {
    const slept = this.awake && !awake; this.build = build; this.awake = awake; const old = this.figure.build; this.figure.build = structuredClone(build); for (const part of changed) this.dirty.add(part);
    for (const part of ['head', 'torso', 'arms', 'legs'] as Part[]) if (old.parts[part].carving !== undefined && !build.parts[part].carving) this.figure.setCarving(part);
    if (slept) { this.act = undefined; this.dropRock(); this.figure.setEyes(0); this.charge = 0; } if (!!old.core !== !!build.core || slept) this.heart();
  }
  private heart() { const { core } = this.build; this.figure.setHeart(core ? natureOf(core).color : undefined, this.awake ? 1 : 0.35); if (this.awake) this.figure.setEyes(1); if (!core) this.figure.aura.uGlow.value.set('#6ff0d8'); this.room.circle.color.copy(this.figure.aura.uGlow.value); }
  setMode(mode: Mode) { this.mode = mode; this.focus = undefined; this.zoom = 1; this.hooks.focus(undefined); if (mode === 'core') this.yawGoal = 0; }
  setInset(px: number) { this.inset = px; }
  /** Room kept free for the strip along the top, so nothing ever sits on the golem's head. */
  private top = 52;
  unfocus() { this.focus = undefined; this.hooks.focus(undefined); }

  // -------------------------------------------------------------- the scrying mirror

  follow(away: { id: string; build: Build; world: World } | undefined) { this.away = away; if (!away && this.view2 === 'mirror') this.look2('bench'); }
  look2(view: 'bench' | 'mirror') {
    if (view === this.view2 || (view === 'mirror' && !this.away)) return; this.view2 = view; this.motes = []; for (const chip of this.chips) if (chip) chip.life = 0.01;
    if (view === 'mirror') { this.trail ??= new Trail(this.scene.environment); this.trail.enter(this.away!.id, this.away!.build); this.camX = this.away!.world.golems[0]?.trip?.x ?? 0; } const home = view === 'mirror' ? this.trail!.scene : this.scene; home.add(this.chipMesh, this.points);
  }
  /** Something happened out there. Only felt while the player is watching. */
  tell(event: SimEvent) {
    if (this.view2 !== 'mirror' || !this.trail) return; const at = this.trail.spot(event); const shake = (n: number) => { this.shake = this.calm ? 0 : n; };
    if (event.kind === 'kneel') { this.spray(new THREE.Vector3(at.x, 0.1, 0.4), 'stone', 14, 1.1); sound.thud(1); buzz(40); shake(0.07); } if (event.kind === 'rockHit') { this.spray(at, 'stone', 22, 1.5, 1.4); sound.shatter(); buzz(60); shake(0.09); } if (event.kind === 'rockMiss') { this.spray(new THREE.Vector3(at.x, 0.1, 0), 'stone', 16, 1.3, 1.2); sound.thud(0.6); shake(0.03); }
    if (event.kind === 'strike') { this.spray(at, 'stone', 4, 1); for (let i = 0; i < 9; i += 1) this.mote(at, '#ffc27a', 1.6, 0.4); sound.work('stone', false); } if (event.kind === 'ore') { const chest = new THREE.Vector3(this.trail.x - this.trail.dir * 0.6, 1.4, -0.2); for (let i = 0; i < 16; i += 1) this.mote(at, event.ore === 'crystal' ? '#7fd0ff' : '#ffdba0', 0.8, 0.9, chest); sound.work(event.ore === 'crystal' ? 'iron' : event.ore, true); }
    if (event.kind === 'crash') { this.spray(at, 'stone', 12, 1.6, 1.5); sound.thud(0.9); shake(0.05); } if (event.kind === 'open') { this.spray(at, 'stone', 60, 2.4, 2.4); sound.shatter(); shake(0.12); } if (event.kind === 'turn') sound.bell('guard', 0.7); if (event.kind === 'fallen') { sound.shatter(); buzz([80, 40, 120]); }
  }
  private mirrorFrame(dt: number) {
    const golem = this.away!.world.golems.find((g) => g.trip); const trail = this.trail!; if (golem) trail.update(dt, this.time, this.away!.world, golem); this.particles(dt); this.shake = Math.max(0, this.shake - dt * 0.12);
    const usable = (this.h - this.inset - this.top) / this.h; const d = Math.max(3.5 / (SPAN * usable), 3.3 / (SPAN * (this.w / this.h))); const aim = trail.x + trail.dir * 0.45; this.camX = Math.abs(aim - this.camX) > 1.6 ? aim : damp(this.camX, aim, 3.4, dt); const s = this.shake;
    this.camera.position.set(this.camX - 0.5 + (Math.random() - 0.5) * s, 1.95 + (Math.random() - 0.5) * s, d); this.camera.lookAt(this.camX, 1.3, 0); this.camera.setViewOffset(this.w, this.h, 0, (this.inset - this.top) / 2, this.w, this.h); this.camera.updateProjectionMatrix(); this.renderer.render(trail.scene, this.camera);
  }

  // -------------------------------------------------------------- crucible

  setMix(mix: Mix | undefined, level: number, pouring?: string) {
    const c = this.room.crucible; if (mix && level > 0) c.color.set(blendColor(mix)); c.setLevel(level); this.pouring = pouring; if (pouring) { c.streamMaterial.color.set(pouring); this.room.stoke(); }
  }
  condense(mix: Mix) { this.orbMix = mix; const color = natureOf(mix).color; this.orb.visible = true; this.orb.userData.age = 0; this.orbBall.material.uniforms.uColor.value.set(color); this.orbHalo.material.color.set(color); this.orbFly = undefined; this.orb.position.copy(this.room.crucible.group.position).add(new THREE.Vector3(0, 0.5, 0)); sound.condense(); buzz([20, 40, 20]); for (let i = 0; i < 46; i += 1) this.mote(this.orb.position, color, 1.3, 1.2); }
  dropOrb() { this.orb.visible = false; this.orbMix = undefined; }
  get hasOrb() { return this.orb.visible; }

  // -------------------------------------------------------------- waking

  setCharging(on: boolean) { if (this.act || this.awake || !this.build.core) return; this.charging = on; if (on) { this.focus = undefined; this.hooks.focus(undefined); this.yawGoal = 0; } }
  get chargeLevel() { return this.charge; }
  private wake() {
    this.charging = false; this.charge = 0; sound.charge(0); sound.awaken(); buzz([30, 40, 60, 40, 140]); this.glowKick = 1; this.shake = this.calm ? 0 : 0.05; this.act = { name: 'wake', t: 0, cue: 0 }; const at = this.figure.aura.uHeart.value; for (let i = 0; i < 90; i += 1) this.mote(at, natureOf(this.build.core!).color, 2.4, 1.6);
  }

  // -------------------------------------------------------------- hands

  private hit(x: number, y: number, objects: THREE.Object3D[], deep = false) { const box = this.canvas.getBoundingClientRect(); const px = x - box.left; const py = y - box.top; this.ray.setFromCamera(new THREE.Vector2((px / this.w) * 2 - 1, 1 - (py / this.h) * 2), this.camera); return this.ray.intersectObjects(objects, deep)[0]; }
  private screen(p: THREE.Vector3): [number, number] { const v = p.clone().project(this.camera); const box = this.canvas.getBoundingClientRect(); return [box.left + ((v.x + 1) / 2) * this.w, box.top + ((1 - v.y) / 2) * this.h]; }
  private down = (e: PointerEvent) => {
    sound.wake(); this.canvas.setPointerCapture?.(e.pointerId); this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.moved = 0; this.spin = 0; this.yawGoal = undefined;
    if (this.pointers.size === 2) { const [a, b] = [...this.pointers.values()]; this.pinch = Math.hypot(a.x - b.x, a.y - b.y); this.grab = undefined; this.endDrawing(true); this.figure.hold(undefined); return; }
    if (this.act?.name === 'fall' || this.charging || this.view2 === 'mirror') return;
    if (this.mode === 'core' && this.orb.visible && !this.orbFly) { const [ox, oy] = this.screen(this.orb.position); if (Math.hypot(ox - e.clientX, oy - e.clientY) < 74) { this.orbHeld = true; buzz(10); return; } }
    if (this.awake || this.act) return;
    const hit = this.hit(e.clientX, e.clientY, this.figure.touch);
    if (this.mode === 'shape' && hit) {
      const block = hit.object.userData.block as BlockName; const part = BLOCK_PART[block]; const spec = this.build.parts[part]; const centre = new THREE.Vector3(); (hit.object as THREE.Mesh).getWorldPosition(centre); const [cx, cy] = this.screen(centre);
      this.grab = { part, mat: spec.mat, cx, cy, x: e.clientX, y: e.clientY, girth: spec.girth, length: spec.length, step: 0, at: hit.point.clone(), seen: [spec.girth, spec.length] }; this.figure.hold(part);
    } else if (this.mode === 'carve' && this.focus && hit) { this.drawing = { points: [], lines: [], speed: 0 }; this.draw(e.clientX, e.clientY); }
  };
  private move = (e: PointerEvent) => {
    const before = this.pointers.get(e.pointerId); this.look = [(e.clientX / this.w) * 2 - 1, 1 - (e.clientY / (this.h - this.inset)) * 2]; if (!before) return; const dx = e.clientX - before.x; const dy = e.clientY - before.y; this.moved += Math.hypot(dx, dy);
    if (this.pointers.size === 2) { this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); const [a, b] = [...this.pointers.values()]; const wide = Math.hypot(a.x - b.x, a.y - b.y); this.zoom = Math.max(0.6, Math.min(1.35, this.zoom * (this.pinch / (wide || 1)))); this.pinch = wide; return; }
    if (this.orbHeld) { this.ray.setFromCamera(this.ndc(e.clientX, e.clientY), this.camera); const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -Math.max(0.9, this.orb.position.z * 0.9)); const to = this.ray.ray.intersectPlane(plane, new THREE.Vector3()); if (to) this.orb.position.lerp(to, 0.6); this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); return; }
    if (this.grab) this.pull(e.clientX, e.clientY);
    else if (this.drawing) { for (const point of e.getCoalescedEvents?.() ?? [e]) this.draw(point.clientX, point.clientY); if (!(e.getCoalescedEvents?.().length)) this.draw(e.clientX, e.clientY); }
    else { this.yaw += dx * 0.011; this.spin = dx * 0.011 * 60; this.lean = Math.max(-0.08, Math.min(0.6, this.lean + dy * 0.003)); }
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  private up = (e: PointerEvent) => {
    if (!this.pointers.delete(e.pointerId)) return; const tap = this.moved < 9;
    if (this.orbHeld) { this.orbHeld = false; const [hx, hy] = this.screen(this.figure.aura.uHeart.value); if (tap || Math.hypot(hx - e.clientX, hy - e.clientY) < 105) this.orbFly = { t: 0, from: this.orb.position.clone() }; return; }
    if (this.grab) { const { part, mat, at } = this.grab; this.grab = undefined; this.figure.hold(undefined); if (tap) { if (this.hooks.paint(part)) { const now = this.build.parts[part].mat; this.spray(at, now, 26, 1.7); sound.place(now); buzz(24); } else { sound.work(mat, false); this.spray(at, mat, 5, 1); } } return; }
    if (this.drawing) { this.endDrawing(false); return; }
    if (!tap || this.view2 === 'mirror') return; const hit = this.hit(e.clientX, e.clientY, this.figure.touch);
    if (hit && this.awake) { sound.work(this.build.parts[BLOCK_PART[hit.object.userData.block as BlockName]].mat, true); this.glowKick = 0.6; for (let i = 0; i < 12; i += 1) this.mote(hit.point, '#' + this.figure.aura.uGlow.value.getHexString(), 0.9, 0.8); return; }
    if (this.mode === 'carve' && !this.act) { if (hit) this.approach(hit); else this.unfocus(); return; }
    const other = this.hit(e.clientX, e.clientY, this.rack.map((r) => r.figure.root), true); if (other) { let o: THREE.Object3D | null = other.object; while (o && !o.userData.rack) o = o.parent; if (o) this.hooks.visit(o.userData.rack as string); }
  };
  private ndc(x: number, y: number) { const box = this.canvas.getBoundingClientRect(); return new THREE.Vector2(((x - box.left) / this.w) * 2 - 1, 1 - ((y - box.top) / this.h) * 2); }

  /** Pull a surface away from its middle and the part grows that way; push it in and it is cut down. */
  private pull(x: number, y: number) {
    const g = this.grab!; let dx = x - g.x; let dy = y - g.y; if (Math.hypot(dx, dy) < 7) return; if (Math.abs(dx) < Math.abs(dy) * 0.45) dx = 0; if (Math.abs(dy) < Math.abs(dx) * 0.45) dy = 0;
    const sx = g.x >= g.cx ? 1 : -1; const hangs = g.part === 'arms' || g.part === 'legs'; const sy = Math.abs(g.y - g.cy) < 14 ? (hangs ? 1 : -1) : g.y >= g.cy ? 1 : -1; const reach = this.h * 0.3;
    const girth = g.girth + (sx * dx) / reach; const length = g.length + (sy * dy) / reach; if (!this.hooks.resize(g.part, girth, length)) { sound.refuse(); return; }
    const now = this.build.parts[g.part]; const change = now.girth - g.seen[0] + (now.length - g.seen[1]); const size = Math.abs(now.girth - g.seen[0]) + Math.abs(now.length - g.seen[1]);
    if (size > 0.035) { g.seen = [now.girth, now.length]; const grow = change > 0; sound.work(g.mat, grow); buzz(grow ? 5 : 9); const hit = this.hit(x, y, this.figure.touch); if (hit) g.at.copy(hit.point); this.spray(g.at, g.mat, grow ? 3 : 7, grow ? 0.6 : 1.5); }
  }

  private approach(hit: THREE.Intersection) {
    const block = hit.object.userData.block as BlockName; const normal = new THREE.Vector3(); const { face } = faceAt(hit.uv1!); if (face === 2 || face === 3) normal.set(0, 0, 1); else normal.set(face === 0 ? 1 : face === 1 ? -1 : 0, 0, face === 4 ? 1 : face === 5 ? -1 : 0); normal.transformDirection(hit.object.matrixWorld);
    let turn = -Math.atan2(normal.x, normal.z); while (turn > Math.PI) turn -= Math.PI * 2; while (turn < -Math.PI) turn += Math.PI * 2; this.yawGoal = this.yaw + turn; this.focus = { block, mirrored: hit.object.matrixWorld.determinant() < 0 }; this.zoom = 1; sound.tap(); this.hooks.focus(BLOCK_PART[block]);
  }
  private draw(x: number, y: number) {
    const d = this.drawing!; const prev = d.points[d.points.length - 1]; if (prev && Math.hypot(prev[0] - x, prev[1] - y) < 2.5) return; const steps = prev ? Math.max(1, Math.min(12, Math.ceil(Math.hypot(prev[0] - x, prev[1] - y) / 7))) : 1; d.points.push([x, y]); if (prev) d.speed = Math.max(d.speed, Math.hypot(prev[0] - x, prev[1] - y) / 14);
    for (let i = 1; i <= steps; i += 1) {
      const px = prev ? prev[0] + ((x - prev[0]) * i) / steps : x; const py = prev ? prev[1] + ((y - prev[1]) * i) / steps : y; const hit = this.hit(px, py, this.figure.touch); if (!hit?.uv1) { d.last = undefined; continue; }
      const block = hit.object.userData.block as BlockName; const { face, at } = faceAt(hit.uv1); const surface = this.figure.surfaces.get(block)!; const { faces } = (hit.object as THREE.Mesh).geometry.userData; surface.lit.value = Math.max(surface.lit.value, 0.35);
      if (d.last && d.last.block === block && d.last.face === face) { surface.cut(face, d.last.at, at, faces[face]); d.lines[d.lines.length - 1].line.push(+at[0].toFixed(3), +at[1].toFixed(3)); } else d.lines.push({ block, line: [face, +at[0].toFixed(3), +at[1].toFixed(3)] });
      d.last = { block, face, at }; if (Math.random() < 0.5) { this.spray(hit.point, this.build.parts[BLOCK_PART[block]].mat, 1, 0.7, 0.4); this.mote(hit.point, '#ffcf8a', 0.7, 0.35); }
    }
  }
  private endDrawing(cancel: boolean) {
    const d = this.drawing; if (!d) return; this.drawing = undefined; sound.scratch(0, 'stone'); const length = new Map<BlockName, number>(); for (const { block, line } of d.lines) length.set(block, (length.get(block) ?? 0) + line.length); const block = [...length].sort((a, b) => b[1] - a[1])[0]?.[0]; const reading = cancel ? undefined : read(d.points);
    const touched = new Set([...length.keys()].map((b) => BLOCK_PART[b]));
    if (reading && block) { const part = BLOCK_PART[block]; this.hooks.carve(part, block, reading, d.lines.filter((l) => l.block === block && l.line.length >= 5).map((l) => steady(l.line))); for (const p of touched) this.figure.setCarving(p); this.glowKick = 1; sound.bell(reading.kind, reading.score); buzz([12, 30, 30]); const mesh = this.figure.blocks.get(block)!; const at = mesh.getWorldPosition(new THREE.Vector3()); at.z += 0.35; const color = '#' + this.figure.aura.uGlow.value.getHexString(); for (let i = 0; i < 34; i += 1) this.mote(at, color, 1.2, 1); } else {
      for (const p of touched) this.figure.setCarving(p); if (d.points.length > 5 && !cancel) { sound.fail(); this.failGlow = 1; const at = block && this.figure.blocks.get(block)!.getWorldPosition(new THREE.Vector3()); if (at) { at.z += 0.3; this.spray(at, this.build.parts[BLOCK_PART[block!]].mat, 12, 0.8); } }
    }
  }

  /** Where on screen something is, for the wordless hints. */
  point(what: 'arm' | 'chest' | 'orb' | 'socket'): { x: number; y: number } | undefined {
    if (what === 'orb') { if (!this.orb.visible || this.orbFly) return undefined; const [x, y] = this.screen(this.orb.position); return { x, y }; } if (what === 'socket') { const [x, y] = this.screen(this.figure.aura.uHeart.value); return { x, y }; }
    const mesh = this.figure.blocks.get(what === 'arm' ? 'fore' : 'torso')!; const p = mesh.getWorldPosition(new THREE.Vector3()); if (what === 'chest') p.y -= 0.12; const [x, y] = this.screen(p); return { x, y };
  }

  // -------------------------------------------------------------- particles

  private spray(at: THREE.Vector3, mat: Mat, count: number, force: number, scale = 1) { const color = new THREE.Color(CHIP[mat]); for (let i = 0; i < count; i += 1) { const k = this.chipNext; this.chipNext = (k + 1) % 150; const out = this.view2 === 'mirror' ? new THREE.Vector3() : at.clone().setY(0).normalize(); this.chips[k] = { p: at.clone(), v: new THREE.Vector3((Math.random() - 0.5) * 1.6 + out.x * 0.7, 0.5 + Math.random() * 1.7, (Math.random() - 0.5) * 1.6 + out.z * 0.7 + 0.4).multiplyScalar(force), r: new THREE.Euler(Math.random() * 6, Math.random() * 6, 0), s: (0.012 + Math.random() * 0.026) * scale, life: 1.8 }; this.chipMesh.setColorAt(k, color.clone().multiplyScalar(0.7 + Math.random() * 0.6)); } if (this.chipMesh.instanceColor) this.chipMesh.instanceColor.needsUpdate = true; }
  private mote(at: THREE.Vector3, color: string, speed: number, life: number, home?: THREE.Vector3) { if (this.motes.length >= 360) this.motes.shift(); const a = Math.random() * Math.PI * 2; const u = Math.random() * 2 - 1; const s = speed * (0.3 + Math.random() * 0.7); const f = Math.sqrt(1 - u * u); this.motes.push({ p: at.clone(), v: new THREE.Vector3(Math.cos(a) * f * s, u * s, Math.sin(a) * f * s), life: life * (0.5 + Math.random() * 0.5), max: life, color: new THREE.Color(color), rise: 0.35, home }); }
  private particles(dt: number) {
    const m = new THREE.Matrix4(); const q = new THREE.Quaternion(); const s = new THREE.Vector3();
    this.chips.forEach((c, i) => { if (!c || c.life <= 0) return; c.life -= dt; c.v.y -= 6.5 * dt; c.p.addScaledVector(c.v, dt); const ground = this.view2 === 'mirror' || Math.hypot(c.p.x, c.p.z) < 1.25 ? 0.01 : -0.33; if (c.p.y < ground) { c.p.y = ground; c.v.y *= -0.3; c.v.x *= 0.6; c.v.z *= 0.6; } else { c.r.x += dt * 9; c.r.y += dt * 7; } this.chipMesh.setMatrixAt(i, m.compose(c.p, q.setFromEuler(c.r), s.setScalar(c.life > 0 ? c.s * Math.min(1, c.life * 3) : 0))); }); this.chipMesh.instanceMatrix.needsUpdate = true;
    if (this.view2 === 'bench' && Math.random() < dt * 9) { const p = new THREE.Vector3(-1.6 + (Math.random() - 0.5) * 0.8, 0.3 + Math.random() * 0.6, -2.5); this.mote(p, '#ff8a3a', 0.35, 2.6); }
    const pos = this.moteGeometry.attributes.position as THREE.BufferAttribute; const col = this.moteGeometry.attributes.color as THREE.BufferAttribute; this.motes = this.motes.filter((mote) => mote.life > 0);
    for (let i = 0; i < 360; i += 1) { const mote = this.motes[i]; if (!mote) { col.setXYZ(i, 0, 0, 0); continue; } mote.life -= dt; if (mote.home) mote.v.lerp(mote.home.clone().sub(mote.p).multiplyScalar(4), 1 - Math.exp(-5 * dt)); else { mote.v.multiplyScalar(1 - 1.5 * dt); mote.v.y += mote.rise * dt; } mote.p.addScaledVector(mote.v, dt); const f = Math.max(0, mote.life / mote.max); pos.setXYZ(i, mote.p.x, mote.p.y, mote.p.z); col.setXYZ(i, mote.color.r * f * 1.5, mote.color.g * f * 1.5, mote.color.b * f * 1.5); } pos.needsUpdate = col.needsUpdate = true;
  }

  // -------------------------------------------------------------- standing, striking, falling apart

  private dropRock() { if (this.rock) { this.scene.remove(this.rock); this.rock.geometry.dispose(); this.rock = undefined; } }
  private clearDebris() { for (const d of this.debris) this.scene.remove(d.o); this.debris = []; if (this.figure) this.figure.root.visible = true; }
  private fallApart() {
    this.figure.root.updateMatrixWorld(true); const done = new Set<THREE.Object3D>(); this.figure.root.traverse((o) => { if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || done.has(o.parent!)) return; let up: THREE.Object3D | null = o.parent; while (up) { if (up instanceof THREE.Mesh) return; up = up.parent; } done.add(o); const copy = o.clone(); copy.matrixWorld.copy(o.matrixWorld); o.matrixWorld.decompose(copy.position, copy.quaternion, copy.scale); this.scene.add(copy); o.geometry.computeBoundingSphere(); const r = (o.geometry.boundingSphere?.radius ?? 0.1) * Math.abs(copy.scale.y) * 0.55; const out = copy.position.clone().setY(0); this.debris.push({ o: copy, v: new THREE.Vector3(out.x * 1.5 + (Math.random() - 0.5) * 1.2, 0.5 + Math.random() * 1.1, out.z * 1.5 + (Math.random() - 0.5) * 1.2 + 0.3), w: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(7), r, from: new THREE.Matrix4(), p0: copy.position.clone(), q0: copy.quaternion.clone() }); });
    this.figure.root.visible = false; sound.shatter(); buzz([60, 30, 40, 30, 30]); this.shake = this.calm ? 0 : 0.09; for (const mat of new Set(Object.values(this.build.parts).map((p) => p.mat))) this.spray(new THREE.Vector3(0, 0.5, 0.3), mat, 24, 1.6);
  }
  private tumble(dt: number, back: number) {
    for (const d of this.debris) { if (back <= 0) { d.v.y -= 9 * dt; d.o.position.addScaledVector(d.v, dt); const ground = (Math.hypot(d.o.position.x, d.o.position.z) < 1.28 ? 0 : -0.34) + d.r; if (d.o.position.y < ground) { if (d.v.y < -1.4) sound.work(this.build.parts.torso.mat, false); d.o.position.y = ground; d.v.y *= -0.24; d.v.x *= 0.7; d.v.z *= 0.7; d.w.multiplyScalar(0.55); } d.o.rotateX(d.w.x * dt); d.o.rotateY(d.w.y * dt); d.o.rotateZ(d.w.z * dt); } else { const k = 1 - Math.exp(-(2 + back * 9) * dt); d.o.position.lerp(d.p0, k); d.o.quaternion.slerp(d.q0, k); } }
  }
  private play(dt: number, strain: number): Partial<Pose> {
    const a = this.act; if (!a) return {}; a.t += dt; const stands = strain < FALLS;
    if (a.name === 'wake') {
      this.stand = Math.min(1, Math.max(0, (a.t - 0.35) / 1.1)); const s = this.stand * this.stand * (3 - 2 * this.stand); this.figure.setHeart(natureOf(this.build.core!).color, 0.4 + 0.6 * s); this.figure.setEyes(Math.min(1, Math.max(0, (a.t - 0.75) * 3)) * (stands ? 1 : 0.5 + 0.5 * Math.random()));
      if (!stands) { if (a.t > 0.8) sound.creak(); if (a.t > 1.9) { this.act = { name: 'fall', t: 0, cue: 0 }; this.stand = 0; this.fallApart(); } return { awake: s * 0.7, tremble: Math.min(1, a.t) * 1.6 }; }
      if (a.t > 1.5 && a.cue === 0) { a.cue = 1; this.awake = true; this.hooks.woke(true); }
      // Prove the arms: a boulder drops in front of it, and how many blows it takes says how strong it is.
      const power = natureOfBuild(this.build).power; const need = power >= 10 ? 1 : power >= 6 ? 2 : 3; const period = 0.85;
      if (a.t > 2.1 && a.cue === 1) { a.cue = 2; this.rock = new THREE.Mesh(hewn({ w: 0.62, h: 0.52, d: 0.52, seed: 200 + Math.floor(Math.random() * 40) }, 'stone', 8), oreMaterial('stone')); this.rock.castShadow = true; this.rock.position.set(0.36 * this.build.parts.torso.girth + 0.1, 3.4, 0.98); this.rockV = 0; this.scene.add(this.rock); }
      if (this.rock && a.cue === 2) { this.rockV += 11 * dt; this.rock.position.y -= this.rockV * dt; if (this.rock.position.y < 0.25) { this.rock.position.y = 0.25; a.cue = 3; a.hit = a.t + 0.45; a.strikes = 0; sound.thud(); buzz(30); this.shake = this.calm ? 0 : 0.03; } }
      if (a.cue === 3 && a.hit !== undefined) {
        const f = (a.t - a.hit) / period; if (f >= 0 && this.rock) { const n = Math.floor(f); const within = f - n; const swing = within < 0.55 ? 1 - within / 0.55 : within < 0.68 ? (within - 0.55) / 0.13 : 1; if (within > 0.66 && a.strikes === n) { a.strikes = n + 1; const last = a.strikes >= need; this.spray(this.rock.position, 'stone', last ? 40 : 12, last ? 2.4 : 1.5, last ? 2.2 : 1.2); this.shake = this.calm ? 0 : 0.04; if (last) { sound.shatter(); buzz([40, 20, 60]); this.dropRock(); } else { sound.thud(0.7); sound.work('stone', false); buzz(25); this.rock.scale.multiplyScalar(0.9); this.rock.rotation.y += 0.3; } } return { awake: 1, swing }; }
        if (!this.rock && a.t > a.hit + need * period + 0.2) this.act = undefined;
      }
      return { awake: s };
    }
    if (a.name === 'fall') { const back = Math.max(0, a.t - 1.7); this.tumble(dt, back); this.figure.setEyes(0); if (a.t > 1.7 && a.cue === 0) { a.cue = 1; for (let i = 0; i < 50; i += 1) this.mote(new THREE.Vector3((Math.random() - 0.5) * 2, 0.1, (Math.random() - 0.5) * 2), '#ff9a5a', 0.6, 1.2, this.figure.aura.uHeart.value.clone()); } if (a.t > 3) { this.clearDebris(); this.act = undefined; this.heart(); sound.seat(); this.hooks.woke(false); } }
    return {};
  }

  // -------------------------------------------------------------- every frame

  private loop = (now: number) => {
    this.frame = requestAnimationFrame(this.loop); const real = (now - this.last) / 1000; this.last = now; const dt = Math.min(0.05, real); this.time += dt; if (!this.figure) return;
    // Give up sharpness before smoothness on slower phones.
    this.slow = damp(this.slow, real, 1.2, dt); if (this.slow > 0.03 && this.ratio > 1 && this.time > 3) { this.ratio = Math.max(1, this.ratio - 0.25); this.slow = 0.016; this.w = 0; }
    const w = this.canvas.clientWidth; const h = this.canvas.clientHeight; if (!w || !h) return; if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; }

    coreClock(this.time); if (this.view2 === 'mirror' && this.away) { this.mirrorFrame(dt); return; }

    if (this.dirty.size) { this.figure.shape([...this.dirty]); if (this.grab) this.figure.hold(this.grab.part); this.dirty.clear(); }
    const nature = natureOfBuild(this.build); const over = Math.max(0, Math.min(1, (nature.strain - SAGS) / (FALLS - SAGS))); const sag = Math.max(0, Math.min(1, (nature.strain - 0.72) / 0.75));
    if (over > 0.35 && this.grab) sound.creak(); this.figure.hold(this.grab?.part, over > 0.02 && !this.awake ? over * (0.55 + 0.45 * Math.sin(this.time * 7)) : 0);

    // Holding the seal pushes light out from the chest.
    if (this.charging) { this.charge = Math.min(1, this.charge + dt / 1.5); sound.charge(this.charge); if (Math.random() < dt * 60) { const a = Math.random() * 7; this.mote(new THREE.Vector3(Math.cos(a) * 1.5, 0.05 + Math.random() * 1.6, Math.sin(a) * 1.5), natureOf(this.build.core!).color, 0.2, 0.9, this.figure.aura.uHeart.value.clone()); } if (this.charge >= 1) this.wake(); } else if (this.charge > 0) { this.charge = Math.max(0, this.charge - dt * 1.6); sound.charge(this.charge > 0.02 ? this.charge * 0.6 : 0); }
    const moves = this.play(dt, nature.strain); const { aura } = this.figure; aura.uFront.value = this.charge > 0.01 ? this.charge * 1.9 : -1; this.glowKick = Math.max(0, this.glowKick - dt * 0.9); this.failGlow = Math.max(0, this.failGlow - dt); aura.uPower.value = (this.awake ? 0.85 + 0.15 * Math.sin(this.time * 2) : this.build.core ? 0.42 : 0.34) + this.charge * 0.7 + this.glowKick * 0.9;
    this.room.circle.opacity = 0.2 + (this.awake ? 0.16 : 0) + this.charge * 0.6 + this.glowKick * 0.3; this.room.circle.color.lerp(aura.uGlow.value, 0.1); this.room.wallCircle.opacity = 0.3 + this.charge * 0.4 + this.glowKick * 0.25;
    if (this.drawing) { this.drawing.speed *= 1 - 7 * dt; const mat = this.drawing.last ? this.build.parts[BLOCK_PART[this.drawing.last.block]].mat : 'stone'; sound.scratch(this.drawing.last ? this.drawing.speed : 0, mat); }

    if (this.yawGoal !== undefined) { this.yaw = damp(this.yaw, this.yawGoal, 7, dt); if (Math.abs(this.yaw - this.yawGoal) < 0.003) this.yawGoal = undefined; } else if (!this.pointers.size) { this.yaw += this.spin * dt; this.spin *= Math.exp(-2.6 * dt); }
    if (this.awake && this.yawGoal === undefined && this.act && !this.pointers.size) this.yaw = damp(this.yaw, Math.round((this.yaw + 0.32) / (Math.PI * 2)) * Math.PI * 2 - 0.32, 3, dt);
    this.figure.root.rotation.y = this.yaw; this.room.wheel.rotation.y = this.yaw; this.figure.root.updateMatrixWorld(true); this.figure.pose({ awake: this.awake && !this.act ? 1 : 0, sag: sag * (this.awake ? 0.75 : 1), tremble: over > 0.4 && !this.focus ? over * 0.5 : 0, time: this.time, look: this.look, ...moves });

    this.crucible(dt); this.room.update(this.time, dt); this.particles(dt); this.cameraWork(dt); this.renderer.render(this.scene, this.camera);
  };
  private crucible(dt: number) {
    const c = this.room.crucible; const here = this.mode === 'core' && !this.awake && !this.act && this.charge === 0; c.group.position.x = damp(c.group.position.x, here && (!this.build.core || this.orb.visible) ? 0 : 3.4, 5, dt); c.glow.value = damp(c.glow.value, this.pouring ? 0.5 : 0, 4, dt); c.light.color.copy(c.color); c.light.intensity = this.orb.visible ? 0.4 : c.surfaceY() > 0.13 ? 1.3 + c.glow.value * 2 : 0; c.stream.visible = !!this.pouring;
    if (this.pouring) { const y = c.surfaceY(); c.stream.position.set(Math.sin(this.time * 9) * 0.012, y, 0); c.stream.scale.set(1 + Math.sin(this.time * 31) * 0.14, 2.6 - y, 1); if (Math.random() < dt * 40) this.mote(c.group.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, y + 0.02, (Math.random() - 0.5) * 0.4)), this.pouring, 0.5, 0.7); }
    if (!this.orb.visible) return; this.orb.userData.age += dt; const pulse = 1 + Math.sin(this.time * 5) * 0.06; this.orbHalo.scale.setScalar(0.85 * pulse); this.orbBall.rotation.y += dt; const heart = this.figure.aura.uHeart.value;
    if (this.orbFly) { this.orbFly.t += dt * 2.1; const t = Math.min(1, this.orbFly.t); const e = t * t * (3 - 2 * t); this.orb.position.lerpVectors(this.orbFly.from, heart, e); this.orb.position.z += Math.sin(t * Math.PI) * 0.35; if (t >= 1) { const color = natureOf(this.orbMix!).color; this.orb.visible = false; this.orbFly = undefined; sound.seat(); buzz([30, 20, 50]); this.glowKick = 1; this.shake = this.calm ? 0 : 0.03; for (let i = 0; i < 40; i += 1) this.mote(heart, color, 1.5, 1); this.hooks.seat(); } } else if (!this.orbHeld) { const rest = c.group.position.clone(); rest.y += 0.98 + Math.sin(this.time * 2) * 0.04; this.orb.position.lerp(rest, 1 - Math.exp(-5 * dt)); }
    if (this.orb.visible && Math.random() < dt * 14) this.mote(this.orb.position, '#' + this.orbHalo.material.color.getHexString(), 0.4, 0.8);
  }
  private cameraWork(dt: number) {
    this.top = damp(this.top, this.focus ? 0 : 52, 6, dt);
    const usable = (this.h - this.inset - this.top) / this.h; const aspect = this.w / this.h; const tall = this.figure.height + 0.42 * this.build.parts.head.length; const fit = (height: number, width: number) => Math.max(height / (SPAN * usable), width / (SPAN * aspect)); const goal = { x: 0, y: tall * 0.5 - 0.02, z: 0, d: fit(tall * 1.32 + 0.1, 2.5 + (this.build.parts.arms.girth - 1) * 0.5), pitch: this.lean };
    if (this.focus) { const block = this.figure.blocks.get(this.focus.block)!; const p = block.getWorldPosition(new THREE.Vector3()); if (this.focus.mirrored) { const local = p.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -this.yaw); local.x *= -1; p.copy(local.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw)); } const box = block.geometry.boundingBox!; const bw = Math.max(box.max.x - box.min.x, box.max.z - box.min.z); const bh = box.max.y - box.min.y; Object.assign(goal, { x: p.x, y: p.y - (this.focus.block === 'torso' ? bh * 0.17 : 0), z: p.z, d: Math.max(1.7, fit(bh * 1.45, bw * 1.3) + bw * 0.5), pitch: 0.03 }); }
    else if (this.mode === 'core' && !this.awake && !this.act && this.charge === 0 && (!this.build.core || this.orb.visible)) Object.assign(goal, { y: tall * 0.44 - 0.12, z: 0.7, d: fit(tall + 1.05, 2.1), pitch: 0.26 });
    else if (this.charge > 0.01 || this.act?.name === 'wake') { goal.d *= 0.9; goal.pitch = -0.02; if (this.act && this.act.cue >= 2) { goal.d *= 1.08; goal.z = 0.3; goal.pitch = 0.1; } }
    const v = this.view; const rate = this.focus ? 5.5 : 4; v.x = damp(v.x, goal.x, rate, dt); v.y = damp(v.y, goal.y, rate, dt); v.z = damp(v.z, goal.z, rate, dt); v.d = damp(v.d, goal.d * (this.focus ? Math.min(1.2, this.zoom) : this.zoom), rate, dt); v.pitch = damp(v.pitch, goal.pitch, rate, dt); this.shake = Math.max(0, this.shake - dt * 0.12);
    const s = this.shake; this.camera.position.set(v.x + (Math.random() - 0.5) * s, Math.max(0.05, v.y + Math.sin(v.pitch) * v.d) + (Math.random() - 0.5) * s, v.z + Math.cos(v.pitch) * v.d); this.camera.lookAt(v.x, v.y, v.z); this.camera.setViewOffset(this.w, this.h, 0, (this.inset - this.top) / 2, this.w, this.h); this.camera.updateProjectionMatrix();
  }
}

/** Take the tremor out of a line without straightening the hand that drew it. */
function steady(line: number[]): number[] {
  const out = [...line]; for (let pass = 0; pass < 2; pass += 1) { const from = [...out]; for (let i = 3; i + 3 < out.length; i += 1) out[i] = +(from[i - 2] * 0.25 + from[i] * 0.5 + from[i + 2] * 0.25).toFixed(3); } return out;
}

const ESSENCE_COLOR: Record<keyof Mix, string> = { fire: '#ff6a26', water: '#2f86ff', wind: '#46e8ba', earth: '#d99a34', warp: '#a457ff' };
export const essenceColor = (id: keyof Mix) => ESSENCE_COLOR[id];
/** While still loose the liquid shows its parts; the nature only shows once it condenses. */
function blendColor(mix: Mix) { const total = Object.values(mix).reduce((a, b) => a + b, 0) || 1; const out = new THREE.Color(0, 0, 0); for (const id of Object.keys(mix) as Array<keyof Mix>) { const c = new THREE.Color(ESSENCE_COLOR[id]); out.r += (c.r * mix[id]) / total; out.g += (c.g * mix[id]) / total; out.b += (c.b * mix[id]) / total; } return out; }
