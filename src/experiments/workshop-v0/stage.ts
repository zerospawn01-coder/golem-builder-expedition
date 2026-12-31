/** The workshop as something to watch: hearts being made, golems put together and woken. The player only turns the wheel. */
import * as THREE from 'three';
import { BLOCK_PART, GolemFigure, coreClock, coreMaterial, halo, hewn, oreMaterial, type BlockName, type Figure, type Pose } from './golem3d';
import { figureOf } from './grown3d';
import type { Build, Heart, Mat } from './model';
import { hueOf } from './model';
import { FLESH } from './foes';
import { buildRoom, type Room } from './room';
import { buzz, sound } from './sound';
import type { PlaceId } from './places';
import { Trail } from './trail';
import { HALL, Yard, slotAt, type Resident } from './yard';
import type { SimEvent, World } from '../live-expedition-v0/sim';

export type Mode = 'heart' | 'build';
export type View = 'bench' | 'yard' | 'mirror';
export interface Hooks { woke(): void; /** A golem in the waiting hall was touched. */ pick(id: string): void }
export interface Away { id: string; place: PlaceId; build: Build; world: World; /** The last room of the works has been found. */ room?: boolean }
const CHIP: Record<Mat, string> = { stone: '#8d867b', iron: '#6d7a88', wood: '#b0834c', clay: '#b0603f' };
const FOV = 32; const SPAN = 2 * Math.tan((FOV * Math.PI) / 360);
/** Keep the air as clear at a distance as it is close by. */
const haze = (scene: THREE.Scene, d: number, before: number, behind: number) => { const fog = scene.fog as THREE.Fog; fog.near = Math.max(8, d - before); fog.far = fog.near + before + behind; };
const damp = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt));

interface Chip { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; s: number; life: number; ground?: number }
interface Mote { p: THREE.Vector3; v: THREE.Vector3; life: number; max: number; color: THREE.Color; rise: number; home?: THREE.Vector3 }

export class Stage {
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 160); private room: Room;
  private ray = new THREE.Raycaster(); figure!: Figure; /** The body its heart will grow, ready for the moment it wakes. */ private grown?: { build: Build; figure: Figure }; private yard?: Yard; private guests: Resident[] = []; private chosen?: string; private near = false; private hall = { x: 0, y: HALL.row, d: 0 }; private frame = 0; private last = 0; private time = 0; private slow = 0; private ratio = Math.min(2, window.devicePixelRatio || 1);
  private mode: Mode = 'heart'; private power = 6; private build!: Build; private awake = false; private inset = 170; private side = 0; private w = 1; private h = 1;
  private yaw = -0.45; private spin = 0; private yawGoal?: number; private view = { x: 0, y: 1, z: 0, d: 8, pitch: 0.09 }; private lean = 0.09; private zoom = 1; private shake = 0;
  private pointers = new Map<number, { x: number; y: number }>(); private pinch = 0; private moved = 0; private look: [number, number] = [0, 0];
  private chips: Chip[] = []; private chipMesh: THREE.InstancedMesh; private chipNext = 0; private motes: Mote[] = []; private moteGeometry = new THREE.BufferGeometry();
  private orb = new THREE.Group(); private orbBall: THREE.Mesh<THREE.IcosahedronGeometry, THREE.ShaderMaterial>; private orbHalo = halo('#fff', 1); private orbHeart?: Heart; private orbFly?: { t: number; from: THREE.Vector3; done: () => void }; private brewing?: { heart: Heart; t: number; done: () => void };
  private act?: { name: 'wake'; t: number; cue: number; strikes?: number; hit?: number }; private charge = 0; private charging = false; private rock?: THREE.Mesh; private rockV = 0; private glowKick = 0;
  private view2: View = 'bench'; private trail?: Trail; private away?: Away; private points: THREE.Points; private camX = 0; private camD = 0;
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

  setBench(build: Build, awake: boolean, power: number) {
    this.awake = awake; this.power = power; this.raise(build); this.act = undefined; this.charge = 0; this.charging = false; this.dropRock(); this.heart();
  }
  /** Puts this body on the bench in place of the last. */
  private raise(build: Build, figure = figureOf(build)) { this.figure?.drop(); this.build = build; this.figure = figure; this.scene.add(figure.root); figure.root.rotation.y = this.yaw; }
  /** Who stands in the waiting hall, who is chosen, and whether to step up close to it. */
  setYard(guests: Resident[], chosen: string | undefined, near: boolean) { this.guests = guests; this.chosen = chosen; this.near = near; this.yard?.set(guests, chosen); }
  /** It falls apart where it stands. */
  crumble(id: string) { const guest = this.guests.find((item) => item.id === id); if (!guest || this.view2 !== 'yard') return; const at = slotAt(guest.slot); for (const y of [0.4, 0.9, 1.4]) this.spray(at.clone().add(new THREE.Vector3(0, y, 0.3)), guest.build.parts.torso.mat, 22, 1.5, 2); this.shake = this.calm ? 0 : 0.05; }
  /** New metal is worked into it where it stands. */
  temper(id: string) { const guest = this.guests.find((item) => item.id === id); if (!guest || this.view2 !== 'yard') return; const at = slotAt(guest.slot); for (const y of [0.4, 0.9, 1.4]) this.spray(at.clone().add(new THREE.Vector3(0, y, 0.4)), 'iron', 10, 1.2, 1); for (let i = 0; i < 50; i += 1) this.mote(at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.1, Math.random() * 1.7, 0.45)), i % 2 ? '#ffd08a' : '#6ff0d8', 1.4, 1.1); }
  /** Something about the golem on the bench changed: it is rebuilt around that. */
  sync(build: Build, awake: boolean, power: number) {
    const changed = JSON.stringify(build) !== JSON.stringify(this.build); if (!changed && awake === this.awake) return; const before = this.build.parts.torso.mat; const mat = build.parts.torso.mat; const old = !this.build.form && !build.form; this.power = power; if (!awake) { this.act = undefined; this.dropRock(); this.charge = 0; this.charging = false; } this.awake = awake;
    if (changed) { if (old && this.figure instanceof GolemFigure) { this.build = build; this.figure.build = structuredClone(build); this.figure.shape(); } else this.raise(build); if (before !== mat) { for (const y of [0.5, 1, 1.4]) this.spray(new THREE.Vector3(0, y, 0.45), mat, 14, 1.3); sound.place(mat); buzz(24); } } this.heart();
  }
  private heart() { const { glow } = this.build; this.figure.setHeart(glow?.color, this.awake ? 1 : 0.35); this.figure.setEyes(this.awake ? 1 : 0); if (!glow) this.figure.aura.uGlow.value.set('#6ff0d8'); this.room.circle.color.copy(this.figure.aura.uGlow.value); }
  setMode(mode: Mode) { this.mode = mode; if (mode === 'heart') this.yawGoal = 0; else this.dropOrb(); }
  /** How much of the picture the controls cover: along the bottom, or down the right side on a phone held sideways. */
  setInset(px: number, side = 0, top = this.top) { this.inset = px; this.side = side; this.top = top; }
  /** Room kept free for the strip along the top, so nothing ever sits on the golem's head. */
  private top = 52;

  // -------------------------------------------------------------- the scrying mirror

  follow(away: Away | undefined) { this.away = away; if (!away && this.view2 === 'mirror') this.look2('bench'); }
  look2(view: View) {
    if (view === this.view2 || (view === 'mirror' && !this.away)) return; this.view2 = view; this.motes = []; for (const chip of this.chips) if (chip) chip.life = 0.01; this.camD = 0; this.hall.d = 0;
    if (view === 'mirror') { const { id, place, build, world, room } = this.away!; if (this.trail?.place !== place) { this.trail?.dispose(); this.trail = new Trail(this.scene.environment, place); } this.trail.open = !!room; this.trail.enter(id, build, world); this.camX = world.golems[0]?.trip?.x ?? 0; }
    if (view === 'yard') { this.yard ??= new Yard(this.scene.environment); this.yard.set(this.guests, this.chosen); }
    const home = view === 'mirror' ? this.trail!.scene : view === 'yard' ? this.yard!.scene : this.scene; home.add(this.chipMesh, this.points);
  }
  /** Something happened out there. Only felt while the player is watching. */
  tell(event: SimEvent) {
    if (this.view2 !== 'mirror' || !this.trail) return; this.trail.react(event); const at = this.trail.spot(event); const shake = (n: number) => { this.shake = this.calm ? 0 : n; };
    if (this.trail.molten && (event.kind === 'rockHit' || event.kind === 'rockMiss')) for (let i = 0; i < 60; i += 1) this.mote(new THREE.Vector3(event.x, 0.2 + Math.random() * 1.6, 0.2), i % 3 ? '#ff6a26' : '#ffd08a', 2.6, 0.9);
    if (event.kind === 'relic') { const chest = new THREE.Vector3(this.trail.x - this.trail.dir * 0.6, 1.4, -0.2); for (let i = 0; i < 26; i += 1) this.mote(new THREE.Vector3(event.x + 0.9, 0.8, -0.4), '#9fd8ff', 0.8, 1.1, chest); sound.bell('speed', 0.5); buzz(25); } const rubble: Mat = this.trail.falls ? 'iron' : 'stone';
    if (event.kind === 'rockHit') { this.spray(at, rubble, 22, 1.5, 1.4); if (this.trail.falls) sound.work('iron', false); sound.shatter(); buzz(60); shake(0.09); } if (event.kind === 'rockMiss') { this.spray(new THREE.Vector3(at.x, 0.1, 0), 'stone', 16, 1.3, 1.2); if (this.trail.falls) sound.work('iron', false); sound.thud(0.6); shake(0.03); }
    if (event.kind === 'strike') { this.spray(at, 'stone', 4, 1); for (let i = 0; i < 9; i += 1) this.mote(at, '#ffc27a', 1.6, 0.4); sound.work('stone', false); } if (event.kind === 'ore') { const chest = new THREE.Vector3(this.trail.x - this.trail.dir * 0.6, 1.4, -0.2); for (let i = 0; i < 16; i += 1) this.mote(at, event.ore === 'crystal' ? '#7fd0ff' : event.ore === 'rune' ? '#6ff0d8' : '#ffdba0', 0.8, 0.9, chest); sound.work(event.ore === 'crystal' || event.ore === 'core' || event.ore === 'rune' ? 'iron' : event.ore, true); }
    if (event.kind === 'heart') { const chest = new THREE.Vector3(this.trail.x - this.trail.dir * 0.6, 1.4, -0.2); for (let i = 0; i < 50; i += 1) this.mote(at, '#ffd9a0', 0.9, 1.4, chest); sound.condense(); buzz([20, 40, 60]); }
    if (event.kind === 'blow') { const flesh = FLESH[event.foe]; this.spray(at, flesh, 7, 1.3); for (let i = 0; i < 12; i += 1) this.mote(at, '#ffd9a0', 2, 0.35); sound.work(flesh, false); shake(0.025); } if (event.kind === 'foeHit') { this.spray(at, 'stone', 10, 1.4); for (let i = 0; i < 10; i += 1) this.mote(at, '#ff7a52', 1.8, 0.4); sound.thud(0.8); buzz(30); shake(0.06); } if (event.kind === 'foeMiss') sound.tap(); if (event.kind === 'foeDown') { this.spray(at, FLESH[event.foe], 26, 1.8, 1.4); sound.shatter(); sound.bell('attack', 0.8); buzz([30, 30, 70]); shake(0.09); }
    if (event.kind === 'crash') { this.spray(at, 'stone', 12, 1.6, 1.5); sound.thud(0.9); shake(0.05); } if (event.kind === 'open') { this.spray(at, 'stone', 60, 2.4, 2.4); sound.shatter(); shake(0.12); } if (event.kind === 'turn') sound.bell('defense', 0.7); if (event.kind === 'fallen') { sound.shatter(); buzz([80, 40, 120]); }
  }
  private mirrorFrame(dt: number) {
    const top = this.top + 44; // the keeper's name and strength sit under the strip
    const golem = this.away!.world.golems.find((g) => g.trip); const trail = this.trail!; if (golem) { trail.update(dt, this.time, this.away!.world, golem); if (trail.throb) sound.throb(trail.throb); if (trail.trod) { sound.thud(trail.trod * 0.35); this.spray(new THREE.Vector3(trail.x + trail.dir * 0.3, 0.06, 0.2), 'stone', 2 + Math.round(trail.trod * 4), 0.7); this.shake = this.calm ? 0 : Math.max(this.shake, trail.trod * 0.012); } } this.particles(dt); this.shake = Math.max(0, this.shake - dt * 0.12);
    const usable = (this.h - this.inset - top) / this.h; const { tall = 0, wide = 0 } = trail.figure ?? {}; const d = Math.max(Math.max(3.9, tall + 0.6) / (SPAN * usable), Math.max(4.7, wide + 2) / (SPAN * ((this.w - this.side) / this.h))) * this.zoom; this.camD = this.camD ? damp(this.camD, d, 4, dt) : d; haze(trail.scene, this.camD, 4.5, 8.5); const aim = trail.gaze; this.camX = Math.abs(aim - this.camX) > 1.6 ? aim : damp(this.camX, aim, 3.4, dt); const s = this.shake;
    this.camera.position.set(this.camX - 0.5 + (Math.random() - 0.5) * s, 2.5 + (Math.random() - 0.5) * s, this.camD); this.camera.lookAt(this.camX, 1.8, 0); this.camera.setViewOffset(this.w, this.h, this.side / 2, (this.inset - top) / 2, this.w, this.h); this.camera.updateProjectionMatrix(); this.renderer.render(trail.scene, this.camera);
  }

  private yardFrame(dt: number) {
    const yard = this.yard!; yard.update(dt, this.time); for (const { at, mat } of yard.working) { if (Math.random() < dt * 26) this.mote(at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.9, 0.3 + Math.random() * 1.4, 0.5)), '#ffb45a', 1.1, 0.6); if (Math.random() < dt * 1.3) { this.spray(at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.7, 0.5 + Math.random(), 0.55)), mat, 3, 0.8); sound.work(mat, false); } }
    this.particles(dt); this.shake = Math.max(0, this.shake - dt * 0.12); const usable = (this.h - this.inset - this.top) / this.h; const aspect = (this.w - this.side) / this.h; const fit = (height: number, width: number) => Math.max(height / (SPAN * usable), width / (SPAN * aspect)) * this.zoom; const spot = yard.get(this.chosen)?.figure.root.position ?? slotAt(1); const crowded = this.guests.some((guest) => guest.slot > 2);
    const goal = this.near ? { x: spot.x, y: spot.y + 1.12, d: fit(2.75, 2.5) } : { x: 0, y: crowded || usable * this.h > (this.w - this.side) * 0.95 ? HALL.height / 2 - 0.05 : HALL.row / 2, d: fit(crowded ? HALL.height + 0.1 : HALL.row + 0.1, HALL.width + 0.25) }; const v = this.hall; if (!v.d) Object.assign(v, goal); v.x = damp(v.x, goal.x, 5, dt); v.y = damp(v.y, goal.y, 5, dt); v.d = damp(v.d, goal.d, 5, dt); const s = this.shake;
    haze(yard.scene, v.d, 3, 9); this.camera.position.set(v.x + (Math.random() - 0.5) * s, v.y + 0.25 + (Math.random() - 0.5) * s, v.d); this.camera.lookAt(v.x, v.y, 0); this.camera.setViewOffset(this.w, this.h, this.side / 2, (this.inset - this.top) / 2, this.w, this.h); this.camera.updateProjectionMatrix(); this.renderer.render(yard.scene, this.camera);
  }

  // -------------------------------------------------------------- crucible

  /** Material goes in, and after a moment a heart rises that nobody has seen before. */
  brew(heart: Heart, done: () => void) {
    this.dropOrb(); this.brewing = { heart, t: 0, done }; const c = this.room.crucible; c.color.set(hueOf(heart)); c.streamMaterial.color.set(hueOf(heart)); this.room.stoke();
  }
  /** Take a heart from the shelf to look at it. */
  show(heart: Heart | undefined) { if (this.brewing) return; if (!heart) { this.dropOrb(); return; } if (this.orbHeart?.id === heart.id && this.orb.visible) return; this.present(heart); this.orb.position.y += 0.35; }
  private present(heart: Heart) {
    const color = hueOf(heart); this.orbHeart = heart; this.orbFly = undefined; this.orb.visible = true; this.orbBall.material.uniforms.uColor.value.set(color); this.orbHalo.material.color.set(color); this.orb.position.copy(this.room.crucible.group.position).add(new THREE.Vector3(0, 0.5, 0));
  }
  private condense() { const { heart, done } = this.brewing!; this.brewing = undefined; this.room.crucible.setLevel(0.12); this.present(heart); sound.pour(0, false); sound.condense(); buzz([20, 40, 20]); const color = hueOf(heart); for (let i = 0; i < 30 + heart.output * 0.5; i += 1) this.mote(this.orb.position, color, 0.8 + heart.output / 70, 1.2); done(); }
  dropOrb() { this.orb.visible = false; this.orbHeart = undefined; this.orbFly = undefined; }
  /** The heart flies into the chest. */
  seat(heart: Heart, done: () => void) { if (this.orbHeart?.id !== heart.id || !this.orb.visible) { this.present(heart); this.orb.position.set(0, 0.7, 1.7); } this.yawGoal = 0; this.orbFly = { t: 0, from: this.orb.position.clone(), done }; }

  // -------------------------------------------------------------- waking

  /** Light gathers in the chest; when it bursts out, the body stands there that this heart grows. */
  wake(build: Build) { if (this.act || this.awake || !this.build.glow) return; this.grown?.figure.drop(); this.grown = JSON.stringify(build) === JSON.stringify(this.build) ? undefined : { build, figure: figureOf(build) }; this.charging = true; this.yawGoal = 0; }
  private rise() {
    const { grown } = this; this.grown = undefined; if (grown) { for (const y of [0.5, 1, 1.5]) this.spray(new THREE.Vector3(0, y, 0.4), grown.build.parts.torso.mat, 24, 1.7, 1.6); this.raise(grown.build, grown.figure); this.heart(); this.figure.root.updateMatrixWorld(true); this.figure.pose({ awake: 0, sag: 0.06, time: this.time }); }
    this.charging = false; this.charge = 0; sound.charge(0); sound.awaken(); buzz([30, 40, 60, 40, 140]); this.glowKick = 1; this.shake = this.calm ? 0 : 0.05; this.act = { name: 'wake', t: 0, cue: 0 }; const at = this.figure.aura.uHeart.value; for (let i = 0; i < 90; i += 1) this.mote(at, this.build.glow!.color, 2.4, 1.6);
  }

  // -------------------------------------------------------------- hands

  private hit(x: number, y: number, objects: THREE.Object3D[], deep = false) { const box = this.canvas.getBoundingClientRect(); const px = x - box.left; const py = y - box.top; this.ray.setFromCamera(new THREE.Vector2((px / this.w) * 2 - 1, 1 - (py / this.h) * 2), this.camera); return this.ray.intersectObjects(objects, deep)[0]; }
  private down = (e: PointerEvent) => {
    sound.wake(); this.canvas.setPointerCapture?.(e.pointerId); this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.moved = 0; this.spin = 0; this.yawGoal = undefined;
    if (this.pointers.size === 2) { const [a, b] = [...this.pointers.values()]; this.pinch = Math.hypot(a.x - b.x, a.y - b.y); }
  };
  private move = (e: PointerEvent) => {
    const before = this.pointers.get(e.pointerId); this.look = [(e.clientX / this.w) * 2 - 1, 1 - (e.clientY / (this.h - this.inset)) * 2]; if (!before) return; const dx = e.clientX - before.x; const dy = e.clientY - before.y; this.moved += Math.hypot(dx, dy);
    if (this.pointers.size === 2) { this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); const [a, b] = [...this.pointers.values()]; const wide = Math.hypot(a.x - b.x, a.y - b.y); this.zoom = Math.max(0.55, Math.min(1.6, this.zoom * (this.pinch / (wide || 1)))); this.pinch = wide; return; }
    this.yaw += dx * 0.011; this.spin = dx * 0.011 * 60; this.lean = Math.max(-0.08, Math.min(0.6, this.lean + dy * 0.003));
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  private up = (e: PointerEvent) => {
    if (!this.pointers.delete(e.pointerId)) return; const tap = this.moved < 9;
    if (!tap || this.view2 === 'mirror') return; if (this.view2 === 'yard') { let o: THREE.Object3D | null = this.hit(e.clientX, e.clientY, this.yard!.bodies, true)?.object ?? null; while (o && !o.userData.golem) o = o.parent; if (o) this.hooks.pick(o.userData.golem as string); return; } const hit = this.hit(e.clientX, e.clientY, this.figure.touch);
    if (hit && this.awake) { sound.work(this.build.parts[BLOCK_PART[hit.object.userData.block as BlockName]].mat, true); this.glowKick = 0.6; for (let i = 0; i < 12; i += 1) this.mote(hit.point, '#' + this.figure.aura.uGlow.value.getHexString(), 0.9, 0.8); return; }
  };
  // -------------------------------------------------------------- particles

  private spray(at: THREE.Vector3, mat: Mat, count: number, force: number, scale = 1) { const color = new THREE.Color(CHIP[mat]); for (let i = 0; i < count; i += 1) { const k = this.chipNext; this.chipNext = (k + 1) % 150; const out = this.view2 !== 'bench' ? new THREE.Vector3() : at.clone().setY(0).normalize(); this.chips[k] = { p: at.clone(), v: new THREE.Vector3((Math.random() - 0.5) * 1.6 + out.x * 0.7, 0.5 + Math.random() * 1.7, (Math.random() - 0.5) * 1.6 + out.z * 0.7 + 0.4).multiplyScalar(force), r: new THREE.Euler(Math.random() * 6, Math.random() * 6, 0), s: (0.012 + Math.random() * 0.026) * scale, life: 1.8, ground: this.view2 === 'yard' ? Math.floor(Math.max(0, at.y) / HALL.row) * HALL.row + 0.01 : undefined }; this.chipMesh.setColorAt(k, color.clone().multiplyScalar(0.7 + Math.random() * 0.6)); } if (this.chipMesh.instanceColor) this.chipMesh.instanceColor.needsUpdate = true; }
  private mote(at: THREE.Vector3, color: string, speed: number, life: number, home?: THREE.Vector3) { if (this.motes.length >= 360) this.motes.shift(); const a = Math.random() * Math.PI * 2; const u = Math.random() * 2 - 1; const s = speed * (0.3 + Math.random() * 0.7); const f = Math.sqrt(1 - u * u); this.motes.push({ p: at.clone(), v: new THREE.Vector3(Math.cos(a) * f * s, u * s, Math.sin(a) * f * s), life: life * (0.5 + Math.random() * 0.5), max: life, color: new THREE.Color(color), rise: 0.35, home }); }
  private particles(dt: number) {
    const m = new THREE.Matrix4(); const q = new THREE.Quaternion(); const s = new THREE.Vector3();
    this.chips.forEach((c, i) => { if (!c || c.life <= 0) return; c.life -= dt; c.v.y -= 6.5 * dt; c.p.addScaledVector(c.v, dt); const ground = c.ground ?? (this.view2 === 'mirror' || Math.hypot(c.p.x, c.p.z) < 1.25 ? 0.01 : -0.33); if (c.p.y < ground) { c.p.y = ground; c.v.y *= -0.3; c.v.x *= 0.6; c.v.z *= 0.6; } else { c.r.x += dt * 9; c.r.y += dt * 7; } this.chipMesh.setMatrixAt(i, m.compose(c.p, q.setFromEuler(c.r), s.setScalar(c.life > 0 ? c.s * Math.min(1, c.life * 3) : 0))); }); this.chipMesh.instanceMatrix.needsUpdate = true;
    if (this.view2 === 'bench' && Math.random() < dt * 9) { const p = new THREE.Vector3(-1.6 + (Math.random() - 0.5) * 0.8, 0.3 + Math.random() * 0.6, -2.5); this.mote(p, '#ff8a3a', 0.35, 2.6); }
    const pos = this.moteGeometry.attributes.position as THREE.BufferAttribute; const col = this.moteGeometry.attributes.color as THREE.BufferAttribute; this.motes = this.motes.filter((mote) => mote.life > 0);
    for (let i = 0; i < 360; i += 1) { const mote = this.motes[i]; if (!mote) { col.setXYZ(i, 0, 0, 0); continue; } mote.life -= dt; if (mote.home) mote.v.lerp(mote.home.clone().sub(mote.p).multiplyScalar(4), 1 - Math.exp(-5 * dt)); else { mote.v.multiplyScalar(1 - 1.5 * dt); mote.v.y += mote.rise * dt; } mote.p.addScaledVector(mote.v, dt); const f = Math.max(0, mote.life / mote.max); pos.setXYZ(i, mote.p.x, mote.p.y, mote.p.z); col.setXYZ(i, mote.color.r * f * 1.5, mote.color.g * f * 1.5, mote.color.b * f * 1.5); } pos.needsUpdate = col.needsUpdate = true;
  }

  // -------------------------------------------------------------- standing, striking, falling apart

  private dropRock() { if (this.rock) { this.scene.remove(this.rock); this.rock.geometry.dispose(); this.rock = undefined; } }
  private play(dt: number): Partial<Pose> {
    const a = this.act; if (!a) return {}; a.t += dt;
    if (a.name === 'wake') {
      const up = Math.min(1, Math.max(0, (a.t - 0.35) / 1.1)); const s = up * up * (3 - 2 * up); this.figure.setHeart(this.build.glow!.color, 0.4 + 0.6 * s); this.figure.setEyes(Math.min(1, Math.max(0, (a.t - 0.75) * 3)));
      if (a.t > 1.5 && a.cue === 0) { a.cue = 1; this.awake = true; this.hooks.woke(); }
      // Prove the arms: a boulder drops in front of it, and how many blows it takes says how strong it is.
      const { power } = this; const need = power >= 10 ? 1 : power >= 6 ? 2 : 3; const period = 0.85;
      if (a.t > 2.1 && a.cue === 1) { a.cue = 2; this.rock = new THREE.Mesh(hewn({ w: 0.62, h: 0.52, d: 0.52, seed: 200 + Math.floor(Math.random() * 40) }, 'stone', 8), oreMaterial('stone')); this.rock.castShadow = true; this.rock.position.set(this.figure.strike[0], Math.max(3.4, this.figure.tall + 1), this.figure.strike[1]); this.rockV = 0; this.scene.add(this.rock); }
      if (this.rock && a.cue === 2) { this.rockV += 11 * dt; this.rock.position.y -= this.rockV * dt; if (this.rock.position.y < 0.25) { this.rock.position.y = 0.25; a.cue = 3; a.hit = a.t + 0.45; a.strikes = 0; sound.thud(); buzz(30); this.shake = this.calm ? 0 : 0.03; } }
      if (a.cue === 3 && a.hit !== undefined) {
        const f = (a.t - a.hit) / period; if (f >= 0 && this.rock) { const n = Math.floor(f); const within = f - n; const swing = within < 0.55 ? 1 - within / 0.55 : within < 0.68 ? (within - 0.55) / 0.13 : 1; if (within > 0.66 && a.strikes === n) { a.strikes = n + 1; const last = a.strikes >= need; this.spray(this.rock.position, 'stone', last ? 40 : 12, last ? 2.4 : 1.5, last ? 2.2 : 1.2); this.shake = this.calm ? 0 : 0.04; if (last) { sound.shatter(); buzz([40, 20, 60]); this.dropRock(); } else { sound.thud(0.7); sound.work('stone', false); buzz(25); this.rock.scale.multiplyScalar(0.9); this.rock.rotation.y += 0.3; } } return { awake: 1, swing }; }
        if (!this.rock && a.t > a.hit + need * period + 0.2) this.act = undefined;
      }
      return { awake: s };
    }
    return {};
  }

  // -------------------------------------------------------------- every frame

  private loop = (now: number) => {
    this.frame = requestAnimationFrame(this.loop); const real = Math.max(0, now - this.last) / 1000; this.last = now; const dt = Math.min(0.05, real); this.time += dt; if (!this.figure) return;
    // Give up sharpness before smoothness on slower phones.
    this.slow = damp(this.slow, real, 1.2, dt); if (this.slow > 0.03 && this.ratio > 1 && this.time > 3) { this.ratio = Math.max(1, this.ratio - 0.25); this.slow = 0.016; this.w = 0; }
    const w = this.canvas.clientWidth; const h = this.canvas.clientHeight; if (!w || !h) return; if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; }

    coreClock(this.time); if (this.view2 === 'mirror' && this.away) { this.mirrorFrame(dt); return; } if (this.view2 === 'yard') { this.yardFrame(dt); return; }

    // Waking pushes light out from the chest.
    const { glow } = this.build;
    if (this.charging) { this.charge = Math.min(1, this.charge + dt / 1.5); sound.charge(this.charge); if (Math.random() < dt * 60) { const a = Math.random() * 7; this.mote(new THREE.Vector3(Math.cos(a) * 1.5, 0.05 + Math.random() * 1.6, Math.sin(a) * 1.5), this.build.glow!.color, 0.2, 0.9, this.figure.aura.uHeart.value.clone()); } if (this.charge >= 1) this.rise(); } else if (this.charge > 0) { this.charge = Math.max(0, this.charge - dt * 1.6); sound.charge(this.charge > 0.02 ? this.charge * 0.6 : 0); }
    const moves = this.play(dt); const { aura } = this.figure; aura.uFront.value = this.charge > 0.01 ? this.charge * 1.9 : -1; this.glowKick = Math.max(0, this.glowKick - dt * 0.9); aura.uPower.value = (this.awake ? 0.85 + 0.15 * Math.sin(this.time * 2) - (glow?.flicker ?? 0) * 0.45 * Math.max(0, Math.sin(this.time * 13) * Math.sin(this.time * 3.7)) : glow ? 0.42 : 0.34) + this.charge * 0.7 + this.glowKick * 0.9;
    this.room.circle.opacity = 0.2 + (this.awake ? 0.16 : 0) + this.charge * 0.6 + this.glowKick * 0.3; this.room.circle.color.lerp(aura.uGlow.value, 0.1); this.room.wallCircle.opacity = 0.3 + this.charge * 0.4 + this.glowKick * 0.25;
    if (glow?.embers && this.awake && Math.random() < dt * 16) this.mote(new THREE.Vector3((Math.random() - 0.5) * 0.9, 0.9 + Math.random() * 0.7, 0.3), '#ff6a2a', 0.25, 1.3);

    if (this.yawGoal !== undefined) { this.yaw = damp(this.yaw, this.yawGoal, 7, dt); if (Math.abs(this.yaw - this.yawGoal) < 0.003) this.yawGoal = undefined; } else if (!this.pointers.size) { this.yaw += this.spin * dt; this.spin *= Math.exp(-2.6 * dt); }
    if (this.awake && this.yawGoal === undefined && this.act && !this.pointers.size) this.yaw = damp(this.yaw, Math.round((this.yaw + 0.32) / (Math.PI * 2)) * Math.PI * 2 - 0.32, 3, dt);
    this.figure.root.rotation.y = this.yaw; this.room.wheel.rotation.y = this.yaw; this.figure.root.updateMatrixWorld(true); this.figure.pose({ awake: this.awake && !this.act ? 1 : 0, sag: 0.06, time: this.time, look: this.look, ...moves });

    this.crucible(dt); this.room.update(this.time, dt); this.particles(dt); this.cameraWork(dt); this.renderer.render(this.scene, this.camera);
  };
  private crucible(dt: number) {
    const c = this.room.crucible; const here = this.mode === 'heart' && !this.act && !this.charging; const brew = this.brewing;
    if (brew) { brew.t += dt; const level = Math.min(1, Math.max(0, (brew.t - 0.35) / 0.75)); if (brew.t > 0.35) { c.setLevel(level); sound.pour(level, true); } if (brew.t > 1.35) this.condense(); }
    c.group.position.x = damp(c.group.position.x, here ? 0 : 3.4, 5, dt); c.glow.value = damp(c.glow.value, brew ? 0.6 : 0, 4, dt); c.light.color.copy(c.color); c.light.intensity = this.orb.visible ? 0.4 : c.surfaceY() > 0.13 ? 1.3 + c.glow.value * 2 : 0; c.stream.visible = !!brew && brew.t > 0.3 && brew.t < 1.15;
    if (c.stream.visible) { const y = c.surfaceY(); c.stream.position.set(Math.sin(this.time * 9) * 0.012, y, 0); c.stream.scale.set(1 + Math.sin(this.time * 31) * 0.14, 2.6 - y, 1); if (Math.random() < dt * 40) this.mote(c.group.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, y + 0.02, (Math.random() - 0.5) * 0.4)), '#' + c.color.getHexString(), 0.5, 0.7); }
    if (!this.orb.visible) return; this.orb.userData.age += dt; const pulse = 1 + Math.sin(this.time * 5) * 0.06; this.orbHalo.scale.setScalar(0.85 * pulse); this.orbBall.rotation.y += dt; const heart = this.figure.aura.uHeart.value;
    // Fierce hearts burn larger, unstable ones never quite hold still.
    const h = this.orbHeart!; const wild = 1 - h.stability / 100; this.orb.scale.setScalar((0.85 + h.output / 170) * (1 + wild * 0.12 * Math.sin(this.time * 19) * Math.sin(this.time * 5.3))); this.orbBall.material.uniforms.uPower.value = 0.75 + 0.35 * (h.output / 100) - wild * 0.4 * Math.max(0, Math.sin(this.time * 15) * Math.sin(this.time * 4.1));
    if (this.orbFly) { const fly = this.orbFly; fly.t += dt * 2.1; const t = Math.min(1, fly.t); const e = t * t * (3 - 2 * t); this.orb.position.lerpVectors(fly.from, heart, e); this.orb.position.z += Math.sin(t * Math.PI) * 0.35; if (t >= 1) { const color = hueOf(h); this.dropOrb(); sound.seat(); buzz([30, 20, 50]); this.glowKick = 1; this.shake = this.calm ? 0 : 0.03; for (let k = 0; k < 40; k += 1) this.mote(heart, color, 1.5, 1); fly.done(); return; } } else { const rest = c.group.position.clone(); rest.y += 0.98 + Math.sin(this.time * 2) * 0.04; this.orb.position.lerp(rest, 1 - Math.exp(-5 * dt)); }
    if (this.orb.visible && Math.random() < dt * 14) this.mote(this.orb.position, '#' + this.orbHalo.material.color.getHexString(), 0.4, 0.8);
  }
  private cameraWork(dt: number) {
    // On a short screen little is left above the controls: the air around the golem goes first, never the golem.
    const usable = Math.max(0.12, (this.h - this.inset - this.top) / this.h); const air = Math.min(1, Math.max(0, (usable * this.h - 120) / 140)); const aspect = (this.w - this.side) / this.h; const { tall, wide } = this.figure; const fit = (height: number, width: number) => Math.max(height / (SPAN * usable), width / (SPAN * aspect)); const goal = { x: 0, y: tall * 0.5 - 0.02, z: 0, d: fit(tall * (1 + 0.85 * air) + 0.1, 1.8 + wide), pitch: this.lean };
    if (this.mode === 'heart' && !this.act && !this.charging) Object.assign(goal, { y: tall * 0.44 - 0.12, z: 0.7, d: fit(tall + (usable * this.h > 280 ? 1.95 : 0.55 + 0.5 * air), 3.2), pitch: 0.26 });
    else if (this.charge > 0.01 || this.act?.name === 'wake') { goal.d *= 0.9; goal.pitch = -0.02; if (this.act && this.act.cue >= 2) { goal.d *= 1.08; goal.z = 0.3; goal.pitch = 0.1; } }
    const v = this.view; const rate = 4; v.x = damp(v.x, goal.x, rate, dt); v.y = damp(v.y, goal.y, rate, dt); v.z = damp(v.z, goal.z, rate, dt); v.d = damp(v.d, goal.d * this.zoom, rate, dt); v.pitch = damp(v.pitch, goal.pitch, rate, dt); this.shake = Math.max(0, this.shake - dt * 0.12);
    haze(this.scene, v.d, 2.8, 6.2); const s = this.shake; this.camera.position.set(v.x + (Math.random() - 0.5) * s, Math.max(0.05, v.y + Math.sin(v.pitch) * v.d) + (Math.random() - 0.5) * s, v.z + Math.cos(v.pitch) * v.d); this.camera.lookAt(v.x, v.y, v.z); this.camera.setViewOffset(this.w, this.h, this.side / 2, (this.inset - this.top) / 2, this.w, this.h); this.camera.updateProjectionMatrix();
  }
}
