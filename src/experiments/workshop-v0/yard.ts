/** The waiting hall: six niches where finished golems stand, are mended, and are taken apart. */
import * as THREE from 'three';
import { halo, hewn, parts, rand, surfaceOf, type Figure } from './golem3d';
import { figureOf } from './grown3d';
import type { Build, Mat } from './model';
import { circleTexture } from './room';

export interface Resident { id: string; slot: number; build: Build; /** Has a heart. */ alive: boolean; /** 0–1 */ fn: number; mending: boolean }
const WIDE = 1.72; const TALL = 2.72; const COLUMNS = 3;
export const SLOTS = 6;
/** The most that fits a niche; a body that grew beyond it is shown smaller there. */
const ROOM = { w: 1.9, h: 2.5 };
/** Where the feet of the golem in this niche stand. The lower row fills first. */
export const slotAt = (slot: number) => new THREE.Vector3((slot % COLUMNS - 1) * WIDE, Math.floor(slot / COLUMNS) * TALL, 0);
export const HALL = { width: WIDE * COLUMNS, height: TALL * 2, row: TALL };

export class Yard {
  readonly scene = new THREE.Scene(); private residents = new Map<string, { figure: Figure; key: string; at: Resident }>(); private rings: THREE.MeshBasicMaterial[] = []; private spot: THREE.SpotLight; private chosen?: string;

  constructor(environment: THREE.Texture | null) {
    const { scene } = this; scene.background = new THREE.Color('#0b0806'); scene.fog = new THREE.Fog('#120c08', 8, 24); scene.environment = environment; scene.environmentIntensity = 0.5;
    const { brass, dark } = parts(); const stone = surfaceOf('stone'); const masonry = new THREE.MeshStandardMaterial({ map: stone.map, bumpMap: stone.bumpMap, bumpScale: 5, roughness: 0.95, flatShading: true, vertexColors: true, color: '#9a8873' }); const shade = masonry.clone(); shade.color.set('#7a6b5b');
    scene.add(new THREE.HemisphereLight('#c9bbaa', '#3a2412', 1.7)); const warm = new THREE.DirectionalLight('#ffb070', 1.1); warm.position.set(-4, 5, 5); scene.add(warm); const cool = new THREE.DirectionalLight('#79a9e6', 0.7); cool.position.set(5, 3, 2); scene.add(cool);
    this.spot = new THREE.SpotLight('#ffe6c4', 90, 14, 0.36, 0.8, 1.5); this.spot.castShadow = true; this.spot.shadow.mapSize.set(1024, 1024); this.spot.shadow.bias = -0.0008; this.spot.shadow.normalBias = 0.02; scene.add(this.spot, this.spot.target);
    const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); return m; };
    // Back wall and floor, then piers, slabs and arches that make the niches.
    const put = new THREE.Object3D(); const many = (geometry: THREE.BufferGeometry, material: THREE.Material, spots: Array<[number, number, number, number, number]>) => { const inst = new THREE.InstancedMesh(geometry, material, spots.length); spots.forEach(([x, y, z, ry, rz], i) => { put.position.set(x, y, z); put.rotation.set(0, ry, rz); put.updateMatrix(); inst.setMatrixAt(i, put.matrix); }); inst.receiveShadow = true; inst.frustumCulled = false; scene.add(inst); };
    const wall = hewn({ w: 1.15, h: 0.68, d: 0.4, seed: 610 }, 'stone', 2); const bricks = Array.from({ length: 16 * 26 }, (_, n) => { const r = Math.floor(n / 26); const k = n % 26; return [-14.6 + k * 1.17 + (r % 2) * 0.58, -0.3 + r * 0.69, -1.25 - rand(r * 13 + k) * 0.08, 0, rand(r * 7 + k) > 0.5 ? Math.PI : 0] as [number, number, number, number, number]; });
    many(wall, masonry, bricks.filter((_, n) => Math.floor(n / 26) % 3 === 0)); many(wall, shade, bricks.filter((_, n) => Math.floor(n / 26) % 3 !== 0));
    many(hewn({ w: 0.34, h: 0.9, d: 1.15, seed: 611 }, 'stone', 4), masonry, Array.from({ length: (COLUMNS + 1) * 6 }, (_, n) => [(Math.floor(n / 6) - 1.5) * WIDE, 0.42 + (n % 6) * 0.905, -0.6, n % 2 ? Math.PI : 0, 0]));
    for (let row = 0; row < 3; row += 1) for (let c = 0; c < COLUMNS; c += 1) add(hewn({ w: WIDE + 0.06, h: 0.2, d: 1.9, seed: 612 + row }, 'stone', 7), masonry, (c - 1) * WIDE, row * TALL - 0.12, -0.35);
    for (let slot = 0; slot < SLOTS; slot += 1) { const at = slotAt(slot); for (let i = 0; i < 5; i += 1) { const a = Math.PI * (0.14 + (i / 4) * 0.72); const b = add(hewn({ w: 0.4, h: 0.24, d: 0.34, seed: 620 + i }, 'stone', 3), masonry, at.x + Math.cos(a) * 0.74, at.y + TALL - 0.72 + Math.sin(a) * 0.4, -0.16); b.rotation.z = a - Math.PI / 2; } const lamp = halo('#ffae5a', 0.55); lamp.position.set(at.x + WIDE / 2 - 0.02, at.y + 1.75, 0.1); lamp.material.opacity = 0.7; scene.add(lamp); const holder = add(new THREE.CylinderGeometry(0.05, 0.03, 0.16, 8), brass, at.x + WIDE / 2 - 0.02, at.y + 1.62, 0.06); holder.castShadow = true; }
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(24, 14), new THREE.MeshStandardMaterial({ map: stone.map, bumpMap: stone.bumpMap, bumpScale: 3, roughness: 0.9, color: '#4a4038' })); ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.24, 5); ground.receiveShadow = true; scene.add(ground);
    for (const x of [-3.1, 3.1]) { const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 9, 5), dark); chain.position.set(x, 4, 0.4); scene.add(chain); }
    const map = circleTexture(); for (let slot = 0; slot < SLOTS; slot += 1) { const material = new THREE.MeshBasicMaterial({ map, alphaMap: map, color: '#c99a55', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.2 }); const ring = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), material); ring.rotation.x = -Math.PI / 2; ring.position.copy(slotAt(slot)).setY(slotAt(slot).y + 0.012); ring.position.z = 0.02; this.rings.push(material); scene.add(ring); }
  }

  set(list: Resident[], chosen?: string) {
    this.chosen = chosen; for (const [id, resident] of this.residents) if (!list.some((item) => item.id === id)) { resident.figure.drop(); this.residents.delete(id); }
    for (const item of list) {
      const key = JSON.stringify(item.build); let resident = this.residents.get(item.id); if (resident && resident.key !== key) { resident.figure.drop(); resident = undefined; }
      if (!resident) { const figure = figureOf(item.build); if (item.build.form) figure.root.scale.setScalar(Math.min(1, ROOM.w / figure.wide, ROOM.h / figure.tall)); figure.heartLight.visible = false; figure.root.userData.golem = item.id; this.scene.add(figure.root); resident = { figure, key, at: item }; this.residents.set(item.id, resident); }
      resident.at = item; resident.figure.root.position.copy(slotAt(item.slot)); resident.figure.setHeart(item.build.glow?.color, item.alive ? 0.35 + 0.5 * item.fn : 0); resident.figure.setEyes(item.alive ? 0.25 + 0.7 * item.fn : 0); resident.figure.aura.uPower.value = item.alive ? 0.25 + 0.6 * item.fn : 0.1;
    }
  }
  get(id: string | undefined) { return id ? this.residents.get(id) : undefined; }
  get bodies() { return [...this.residents.values()].map((resident) => resident.figure.root); }
  /** Where work is being done right now, for sparks. */
  get working(): Array<{ at: THREE.Vector3; mat: Mat }> { return [...this.residents.values()].filter((resident) => resident.at.mending).map((resident) => ({ at: resident.figure.root.position, mat: resident.at.build.parts.torso.mat })); }

  update(dt: number, time: number) {
    let i = 0; for (const [id, { figure, at }] of this.residents) { i += 1; const picked = id === this.chosen; figure.root.rotation.y = THREE.MathUtils.damp(figure.root.rotation.y, picked ? -0.12 + Math.sin(time * 0.6) * 0.16 : [0.22, 0, -0.22][at.slot % COLUMNS], 4, dt); figure.root.updateMatrixWorld(true); figure.pose({ awake: at.alive ? 1 : 0, sag: 0.05 + (1 - at.fn) * 0.22, time: time + i * 1.7, tremble: at.mending ? 0.5 : 0 }); }
    this.rings.forEach((material, slot) => { const owner = [...this.residents.values()].find((resident) => resident.at.slot === slot); const goal = !owner ? 0.1 : owner.at.id === this.chosen ? 0.95 : 0.3; material.opacity = THREE.MathUtils.damp(material.opacity, goal, 6, dt); material.color.set(owner?.at.mending ? '#ff9a4a' : owner?.at.id === this.chosen ? '#6ff0d8' : '#c99a55'); });
    const target = this.get(this.chosen)?.figure.root.position ?? slotAt(1); this.spot.target.position.lerp(target.clone().setY(target.y + 0.9), 1 - Math.exp(-6 * dt)); this.spot.position.set(this.spot.target.position.x + 1.2, this.spot.target.position.y + 3, 7);
  }
}
