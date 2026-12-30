/** The ruin seen through the scrying mirror: the same golem, at work, following the orders it was given. */
import * as THREE from 'three';
import { REACH, SWING, gravityAt, gustAt, statsOf, type LiveGolem, type SimEvent, type World, type Wreck } from '../live-expedition-v0/sim';
import { GolemFigure, halo, hewn, oreMaterial, orePiece, parts, rand, type Pose } from './golem3d';
import { FoeLine } from './foes';
import { ELEMENT_COLOR, type Build } from './model';
import { SITES, type PlaceId, type Site } from './places';
import { AIR, dress, roots } from './scenery';

const VEIL = `varying vec2 vUv; uniform float uTime, uForce, uPace; uniform vec3 uColor; float h(float n){return fract(sin(n*127.1)*43758.5453);} void main(){ float c=floor(vUv.x*46.); float s=h(c); float y=fract(vUv.y+uTime*(.35+s*.5)*uPace+s*7.); float line=smoothstep(.0,.05,y)*smoothstep(.2,.05,y)*step(.5,s)*smoothstep(.5,.2,abs(fract(vUv.x*46.)-.5)); float edge=smoothstep(0.,.1,vUv.x)*smoothstep(1.,.9,vUv.x); float base=.035+.06*(1.-vUv.y); gl_FragColor=vec4(uColor*(line*.42+base)*edge*uForce,1.);
#include <colorspace_fragment>
}`;

export class Trail {
  readonly scene = new THREE.Scene(); figure?: GolemFigure; private id = ''; private stride = 0; private lastX = 0; private veins = new Map<string, THREE.Object3D[]>(); private rubble: THREE.Mesh[] = []; private time = { value: 0 };
  private rock = new THREE.Mesh(hewn({ w: 0.7, h: 0.62, d: 0.6, seed: 77 }, 'stone', 7), oreMaterial('stone')); private mark: THREE.Mesh; private key: THREE.SpotLight; private glow = new THREE.PointLight('#5aa8ff', 0, 7, 1.5); private marks: THREE.MeshBasicMaterial[] = [];
  private foes: FoeLine; private flinch = 0; private dodge = 0; x = 0; dir: 1 | -1 = 1; /** Where to look: halfway between the two while they fight. */ gaze = 0; fighting = false;

  private site: Site; private remains = new Map<string, { group: THREE.Group; light: THREE.Sprite }>();

  /** Bursts of fire from the ground, in place of falling rock. */ readonly molten: boolean; private spout = new THREE.Group(); private burst = 0; private gusts: Array<{ value: number }> = []; private readonly core: string;

  constructor(environment: THREE.Texture | null, readonly place: PlaceId) {
    const { scene } = this; this.site = SITES[place]; const { site } = this; this.molten = !!site.molten; this.core = `core-${Object.keys(site.cores)[0]}`; const air = AIR[place]; scene.environment = environment; scene.environmentIntensity = place === 'region_mine' ? 0.2 : 0.3; const { dark } = parts(); const { block: pillarMaterial, pulse } = dress(scene, site); this.marks = pulse;
    this.key = new THREE.SpotLight(air.warm, air.key, 18, place === 'region_mine' ? 0.46 : 0.62, 0.8, 1.6); this.key.castShadow = true; this.key.shadow.mapSize.set(1024, 1024); this.key.shadow.bias = -0.0008; this.key.shadow.normalBias = 0.02; this.glow.color.set(air.glow); scene.add(this.key, this.key.target, this.glow);
    const veil = (from: number, to: number, color: string, force: number, up = false, across = false) => { const strength = { value: force }; const sheet = new THREE.Mesh(new THREE.PlaneGeometry(to - from, 6.4), new THREE.ShaderMaterial({ uniforms: { uTime: this.time, uColor: { value: new THREE.Color(color) }, uForce: strength, uPace: { value: force } }, vertexShader: `varying vec2 vUv; void main(){vUv=uv${across ? '.yx' : ''};gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: VEIL, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); sheet.scale.y = up ? -1 : 1; sheet.position.set((from + to) / 2, 3.2, across ? 1.2 : -2.2); scene.add(sheet); return strength; };
    for (const zone of site.hazes ?? []) { const hard = zone.rate > 1.65; if (zone.kind === 'gust') this.gusts.push(veil(zone.from - 2, zone.to + 2, '#7f9fc8', 1.4, false, true)); else if (zone.kind === 'deep') veil(zone.from, zone.to, hard ? '#1c4fff' : '#2a9dd0', hard ? 1.1 : 0.7); else veil(zone.from, zone.to, hard ? '#c8e020' : '#93b82a', hard ? 1.1 : 0.7, true); }
    for (const field of site.fields) veil(field.from, field.to, field.g > 1.5 ? '#a24dff' : '#3f86ff', field.g > 1.5 ? 1.25 : 0.8);
    for (const zone of site.embers ?? []) { veil(zone.from, zone.to, '#ff5a1c', 1.1, true); for (let i = 0; i < 6; i += 1) { const fire = halo('#ff6a26', 1.8 + rand(i) * 1.2); fire.position.set(zone.from + ((i + 0.5) * (zone.to - zone.from)) / 6, 0.15, i % 2 ? -1.3 : 1.3); fire.material.opacity = 0.5; scene.add(fire); } }
    if (site.snags) roots(scene, site.snags);
    if (!site.molten) for (const area of site.rocks) for (let i = 0; i < 4; i += 1) { const x = area.from + 1.5 + ((area.to - area.from - 3) * i) / 3; const block = new THREE.Mesh(hewn({ w: 0.8, h: 0.7, d: 0.8, seed: 320 + i }, 'stone', 6), pillarMaterial); block.position.set(x, 4.6 + rand(i) * 0.6, -0.9); const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 3, 5), dark); chain.position.set(x, 6.4, -0.9); scene.add(block, chain); }
    for (const vein of site.veins) { const pieces: THREE.Object3D[] = []; const at = vein.x + 1.25; const count = vein.units * 2 + 2; for (let i = 0; i < count; i += 1) { const seed = vein.x * 3 + i; const size = vein.ore === 'crystal' ? 0.13 + rand(seed) * 0.13 : vein.ore === 'wood' ? 0.13 : 0.2 + rand(seed) * 0.14; const kind = vein.ore === 'core' && i % 2 ? 'stone' : this.look(vein.ore); const piece = new THREE.Mesh(orePiece(kind, seed, size), oreMaterial(kind)); const tilt = (rand(seed + 5) - 0.5) * 1.1; piece.position.set(at + (rand(seed + 1) - 0.4) * 1.1, vein.ore === 'crystal' ? size * 1.05 : vein.ore === 'wood' ? 0.16 : 0.12 + (i % 2) * 0.2, -0.35 + (rand(seed + 2) - 0.5) * 1); piece.rotation.set(tilt * 0.7, rand(seed) * 6, vein.ore === 'wood' ? 0.6 + tilt : tilt); piece.castShadow = true; pieces.push(piece); scene.add(piece); } this.veins.set(vein.id, pieces); }
    if (site.rubble) for (let i = 0; i < 12; i += 1) { const m = new THREE.Mesh(hewn({ w: 0.95, h: 0.75, d: 0.9, seed: 340 + i }, 'stone', 6), pillarMaterial); m.position.set(site.rubble + 0.05 + (i % 2) * 0.5, 0.35 + Math.floor(i / 3) * 0.66, -0.9 + (i % 3) * 0.85); m.rotation.set(rand(i), rand(i + 3) * 3, rand(i + 6) * 0.5); m.castShadow = true; this.rubble.push(m); scene.add(m); }
    this.rock.castShadow = true; this.rock.visible = false; this.mark = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 32), new THREE.MeshBasicMaterial({ color: '#ff3b1e', transparent: true, depthWrite: false })); this.mark.rotation.x = -Math.PI / 2; this.mark.position.y = 0.03; this.mark.visible = false; scene.add(this.rock, this.mark);
    for (const { x } of site.veins.filter((vein) => vein.ore === 'crystal')) { const h = halo('#4a9dff', 3.6); h.position.set(x + 1.3, 0.5, -0.3); h.material.opacity = 0.4; scene.add(h); }
    for (let i = 0; i < 9; i += 1) { const flame = halo(i % 3 ? '#ff5a1c' : '#ffb04a', 1.9 - i * 0.14); flame.position.set((rand(i * 7) - 0.5) * 0.3, 0.2 + i * 0.36, 0.1); flame.material.opacity = 0.8; this.spout.add(flame); } this.spout.visible = false; scene.add(this.spout);
    this.foes = new FoeLine(scene, site.foes);
    for (let i = 0; i < 6; i += 1) { const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 48), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.035; ring.visible = false; this.ripples.push({ ring, t: 1 }); scene.add(ring); }
  }

  /** Cores take the colour of the place they lie in. */
  private look(ore: string) { return ore === 'core' ? this.core : ore; }
  enter(id: string, build: Build, world: World) { this.foes.meet(world.foes); if (this.id === id && this.figure) return; if (this.figure) this.scene.remove(this.figure.root); this.id = id; this.figure = new GolemFigure(structuredClone(build)); if (build.glow) this.figure.setHeart(build.glow.color, 1); this.figure.setEyes(1); this.scene.add(this.figure.root); this.lastX = 0; }

  private ripples: Array<{ ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>; t: number }> = []; private foot = 0; /** Set for one frame when a foot comes down hard inside an anomaly. */ trod = 0;
  /** Inside an anomaly every footfall presses a ring of light into the ground: weight is shown by the step, not by stumbling. */
  private tread(dt: number, gravity: number, strain: number) {
    this.trod = 0; const foot = Math.floor(this.stride / Math.PI); if (foot !== this.foot) { this.foot = foot; if (gravity) { const spare = this.ripples.reduce((a, b) => (b.t > a.t ? b : a)); spare.t = 0; spare.ring.position.set(this.x + this.dir * 0.3, 0.035, foot % 2 ? 0.34 : -0.3); spare.ring.material.color.set(gravity > 1.5 ? '#8a2bff' : '#1f74ff'); spare.ring.userData.reach = 0.9 + strain * 1.1; this.trod = 0.35 + strain * 0.65; } }
    for (const ripple of this.ripples) { ripple.t = Math.min(1, ripple.t + dt * 1.5); const out = 1 - (1 - ripple.t) ** 2; ripple.ring.visible = ripple.t < 1; ripple.ring.scale.setScalar(0.25 + out * (ripple.ring.userData.reach ?? 1)); ripple.ring.material.opacity = (1 - ripple.t) * 0.85; }
  }
  react(event: SimEvent) { this.foes.react(event); if (this.molten && (event.kind === 'rockHit' || event.kind === 'rockMiss')) { this.burst = 1; this.spout.position.x = event.x; } if (event.kind === 'foeHit') this.flinch = 1; if (event.kind === 'foeMiss') this.dodge = 1; }

  update(dt: number, time: number, world: World, golem: LiveGolem) {
    const trip = golem.trip!; const { figure } = this; if (!figure) return; this.time.value = time; this.x = trip.x; this.dir = trip.dir; const moved = Math.abs(trip.x - this.lastX); this.lastX = trip.x; if (moved < 3) this.stride += (moved * 1.75) / Math.max(0.6, figure.build.parts.legs.length); const fn = golem.fn / 100;
    const pose: Pose = { awake: 1, sag: (1 - fn) * 0.3, lean: trip.strain, time, tremble: fn < 0.3 ? 0.2 : 0 };
    const gale = this.site.hazes?.some((zone) => zone.kind === 'gust' && trip.x >= zone.from && trip.x <= zone.to) ? gustAt(trip.time) : 0; for (const gust of this.gusts) gust.value = 0.15 + gustAt(trip.time) * 1.5; pose.lean = Math.max(pose.lean ?? 0, gale * 2.2); if (trip.mode === 'walk') pose.walk = this.stride;
    if (trip.mode === 'dig') { const f = (trip.work * 4) % 1; pose.swing = f < 0.7 ? 1 - f / 0.7 : (f - 0.7) / 0.3; } if (trip.mode === 'break') { const f = trip.work / 0.8; pose.swing = f < 0.65 ? 1 - f / 0.65 : (f - 0.65) / 0.35; }
    this.fighting = trip.mode === 'fight'; this.gaze = trip.x + (this.fighting ? REACH * 0.5 : trip.dir * 0.45); this.flinch = Math.max(0, this.flinch - dt * 3.2); this.dodge = Math.max(0, this.dodge - dt * 2.4); if (this.fighting) { const f = trip.work / SWING; pose.swing = f < 0.7 ? 1 - f / 0.7 : (f - 0.7) / 0.3; pose.sag += this.flinch * 0.12; } const step = this.fighting ? Math.max(0, (trip.work / SWING - 0.7) / 0.3) * 0.28 - this.flinch * 0.22 - Math.sin(this.dodge * Math.PI) * 0.6 : 0;
    this.tread(dt, trip.mode === 'walk' ? gravityAt(trip.x, this.site) : 0, trip.strain); this.foes.update(dt, time, world.foes, trip.x, trip.threat); figure.root.position.set(trip.x + step, 0, 0); figure.root.rotation.y = THREE.MathUtils.damp(figure.root.rotation.y, trip.dir * 1.32, 6, dt); figure.setPack(statsOf(golem).work, trip.cargo.map((ore) => this.look(ore))); const flicker = fn < 0.4 ? 0.55 + 0.45 * Math.abs(Math.sin(time * 17) * Math.sin(time * 5.3)) : 1; figure.setEyes((0.35 + 0.65 * fn) * flicker); figure.aura.uPower.value = (0.3 + 0.7 * fn) * flicker; figure.root.updateMatrixWorld(true); figure.pose(pose);
    this.key.position.set(trip.x + 2, 6, 5); this.key.target.position.set(trip.x, 0.6, 0); const lode = this.site.veins.reduce((a, b) => (Math.abs(b.x - trip.x) < Math.abs(a.x - trip.x) ? b : a)); this.glow.position.set(lode.x + 1.2, 1, 0.4); this.glow.intensity = 3; this.wrecks(world.wrecks);
    for (const vein of this.site.veins) { const pieces = this.veins.get(vein.id)!; const left = 1 - (trip.dug[vein.id] ?? 0) / vein.units; pieces.forEach((piece, i) => { piece.visible = i / pieces.length < left || left > 0.99; }); } this.rubble.forEach((m, i) => { m.visible = i < Math.ceil((world.rubble / 100) * this.rubble.length); }); this.marks.forEach((m, i) => { m.opacity = 0.42 + 0.25 * Math.sin(time * 1.3 + i * 2); });
    this.rock.visible = this.mark.visible = !!trip.rock; if (trip.rock) { const fall = Math.max(0, (0.4 - trip.rock.t) / 0.4); this.mark.position.x = trip.rock.x; (this.mark.material as THREE.MeshBasicMaterial).opacity = 0.5 + 0.5 * Math.sin(time * 22); this.rock.position.set(trip.rock.x, 6.2 - fall * fall * 4.4, 0); this.rock.rotation.set(time * 3, time * 2, 0); this.rock.visible = fall > 0 && !this.molten; }
    this.burst = Math.max(0, this.burst - dt * 2.6); this.spout.visible = this.burst > 0; this.spout.scale.set(1 + (1 - this.burst) * 0.5, 0.25 + Math.sin(Math.min(1, (1 - this.burst) * 1.6 + 0.35) * Math.PI) * 0.95, 1);
  }
  /** What is left of golems that never came back; a heart still glows in the heap. */
  private wrecks(list: Wreck[]) {
    for (const [id, left] of this.remains) if (!list.some((wreck) => wreck.id === id)) left.group.visible = false;
    for (const wreck of list) {
      let left = this.remains.get(wreck.id);
      if (!left) { const group = new THREE.Group(); const material = oreMaterial(wreck.body); for (let i = 0; i < 7; i += 1) { const size = i < 2 ? 0.62 : 0.34; const piece = new THREE.Mesh(hewn({ w: size, h: size * 0.8, d: size * 0.8, seed: 500 + i }, wreck.body, 6), material); piece.position.set((rand(i + 2) - 0.5) * 1.5, size * 0.36 + (i === 2 ? 0.42 : 0), -0.5 + (rand(i + 8) - 0.5) * 0.9); piece.rotation.set(rand(i) * 2, rand(i + 5) * 6, rand(i + 7)); piece.castShadow = piece.receiveShadow = true; group.add(piece); } const light = halo(ELEMENT_COLOR[wreck.core], 1.5); light.position.set(0.1, 0.62, 0.05); group.add(light); group.position.x = wreck.x + 0.9; this.scene.add(group); left = { group, light }; this.remains.set(wreck.id, left); }
      left.light.visible = !!wreck.hearts?.length; left.light.material.opacity = 0.65 + 0.3 * Math.sin(this.time.value * 3); left.group.visible = left.light.visible || wreck.cargo.length > 0;
    }
  }
  dispose() { this.scene.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); }
  /** Where in the ruin an event happened, for dust and sparks. */
  spot(event: SimEvent): THREE.Vector3 { if (event.kind === 'blow' || event.kind === 'foeDown') return new THREE.Vector3(event.x - 0.55, 1.15, 0.4); if (event.kind === 'foeHit' || event.kind === 'foeMiss') return new THREE.Vector3(event.x + 0.5, 1.2, 0.4); const low = event.kind === 'strike' || event.kind === 'ore'; return new THREE.Vector3(event.x + (low ? 1.05 : event.kind === 'crash' ? 0.2 : 0), event.kind === 'rockHit' ? 2 : event.kind === 'crash' ? 1.2 : low ? 0.4 : 0.1, 0.2); }
}
