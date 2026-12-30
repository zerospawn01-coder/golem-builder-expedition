/** The keepers of the three layers: tusked beast, cave troll, ancient guardian statue. Built from the same hewn blocks as everything else. */
import * as THREE from 'three';
import { REACH, type Foe, type FoeKind } from '../live-expedition-v0/sim';
import { halo, hewn, parts, rand, surfaceOf } from './golem3d';
import type { Mat } from './model';

type Vec = [number, number, number];
const TINT: Record<FoeKind, string> = { beast: '#7d5a40', troll: '#6d8069', statue: '#a79f93' };
const EYE: Record<FoeKind, string> = { beast: '#ffb02e', troll: '#ff5a3c', statue: '#c77dff' };
/** What flies off when it is struck. */
export const FLESH: Record<FoeKind, Mat> = { beast: 'wood', troll: 'clay', statue: 'stone' };

class FoeFigure {
  readonly root = new THREE.Group(); private body = new THREE.Group(); private arm = new THREE.Group(); private head = new THREE.Group(); private legs: THREE.Group[] = []; private eyes: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = []; private glow: THREE.Sprite; private lunge = 0; private struck = 0; private down = 0; private power = 1;

  constructor(readonly kind: FoeKind, readonly x: number) {
    const mat = FLESH[kind]; const { map, bumpMap } = surfaceOf(mat); const skin = new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: 4, roughness: 0.92, vertexColors: true, flatShading: mat === 'stone', color: TINT[kind] }); const { brass, dark, bark } = parts(); const bone = new THREE.MeshStandardMaterial({ color: '#d9cba8', roughness: 0.6 }); let seed = { beast: 400, troll: 430, statue: 460 }[kind];
    const add = (geometry: THREE.BufferGeometry, material: THREE.Material, at: Vec, to: THREE.Object3D, turn: Vec = [0, 0, 0]) => { const m = new THREE.Mesh(geometry, material); m.position.set(...at); m.rotation.set(...turn); m.castShadow = m.receiveShadow = true; to.add(m); return m; };
    const block = (w: number, h: number, d: number, at: Vec, to: THREE.Object3D, more: { top?: number; bottom?: number; turn?: Vec } = {}) => add(hewn({ w, h, d, top: more.top, bottom: more.bottom, seed: (seed += 1) }, mat, 8), skin, at, to, more.turn);
    const tusk = (size: number, at: Vec, to: THREE.Object3D, turn: Vec) => add(new THREE.ConeGeometry(size * 0.17, size, 7), bone, at, to, turn); const eye = (x: number, y: number, z: number, size: number) => { const m = new THREE.Mesh(new THREE.SphereGeometry(size, 8, 6), new THREE.MeshBasicMaterial({ color: EYE[kind] })); m.scale.y = 0.6; m.position.set(x, y, z); this.head.add(m); this.eyes.push(m); };
    const limb = (x: number, y: number, z: number) => { const g = new THREE.Group(); g.position.set(x, y, z); this.root.add(g); this.legs.push(g); return g; };
    this.root.add(this.body); this.body.add(this.head, this.arm);
    if (kind === 'beast') {
      this.body.position.y = 0.86; block(0.82, 0.86, 1.05, [0, 0.12, 0.3], this.body, { top: 0.72 }); block(0.68, 0.66, 0.95, [0, 0, -0.5], this.body, { top: 0.7 });
      this.head.position.set(0, 0.1, 0.92); block(0.52, 0.5, 0.56, [0, 0, 0.08], this.head, { top: 0.8 }); block(0.32, 0.28, 0.42, [0, -0.11, 0.46], this.head, { top: 0.85 }); for (const s of [-1, 1]) { tusk(0.46, [s * 0.21, 0.02, 0.62], this.head, [0.5, 0, s * -0.32]); block(0.12, 0.26, 0.1, [s * 0.2, 0.33, -0.04], this.head, { top: 0.3, turn: [0, 0, s * -0.35] }); eye(s * 0.2, 0.1, 0.35, 0.045); }
      for (let i = 0; i < 8; i += 1) add(new THREE.ConeGeometry(0.085, 0.42 - i * 0.025, 5), dark, [(rand(i + 3) - 0.5) * 0.14, 0.62 - i * 0.055, 0.66 - i * 0.21], this.body, [-0.6, 0, (rand(i) - 0.5) * 0.4]);
      for (const [x, z] of [[-0.3, 0.52], [0.3, 0.52], [-0.26, -0.72], [0.26, -0.72]]) { const g = limb(x, 0.8, z); block(0.27, 0.5, 0.32, [0, -0.2, 0], g, { bottom: 0.7 }); block(0.18, 0.42, 0.2, [0, -0.58, 0.03], g); add(new THREE.BoxGeometry(0.2, 0.09, 0.26), dark, [0, -0.76, 0.06], g); }
    } else if (kind === 'troll') {
      this.body.position.y = 0.86; block(1.3, 1.05, 0.95, [0, 0.42, 0], this.body, { top: 0.94, bottom: 0.82, turn: [0.12, 0, 0] }); block(1.42, 0.62, 0.86, [0, 1.06, 0.06], this.body, { top: 0.72, turn: [0.3, 0, 0] });
      this.head.position.set(0, 1.28, 0.46); block(0.5, 0.48, 0.46, [0, 0, 0], this.head, { top: 0.78 }); block(0.44, 0.2, 0.28, [0, -0.16, 0.18], this.head); block(0.13, 0.17, 0.16, [0, 0.01, 0.28], this.head); for (const s of [-1, 1]) { tusk(0.24, [s * 0.15, -0.02, 0.32], this.head, [0.15, 0, s * -0.12]); eye(s * 0.13, 0.08, 0.25, 0.04); }
      for (const s of [-1, 1]) { const g = limb(s * 0.36, 0.92, 0); block(0.42, 0.5, 0.46, [0, -0.2, 0], g, { bottom: 0.86 }); block(0.36, 0.42, 0.4, [0, -0.6, 0], g, { top: 0.85 }); block(0.42, 0.16, 0.58, [0, -0.84, 0.1], g); }
      const rest = new THREE.Group(); rest.position.set(0.76, 1.04, 0.1); rest.rotation.set(-0.3, 0, 0.16); this.body.add(rest); block(0.38, 0.74, 0.4, [0, -0.32, 0], rest); block(0.34, 0.7, 0.36, [0.03, -0.94, 0.12], rest, { bottom: 1.18, turn: [-0.3, 0, 0] });
      this.arm.position.set(-0.76, 1.04, 0.1); block(0.38, 0.74, 0.4, [0, -0.32, 0], this.arm); block(0.36, 0.66, 0.36, [0, -0.86, 0.16], this.arm, { bottom: 1.15, turn: [-0.45, 0, 0] }); add(new THREE.CylinderGeometry(0.21, 0.08, 1.5, 7), bark, [0, -1.06, 0.92], this.arm, [1.35, 0, 0]); for (let i = 0; i < 4; i += 1) add(new THREE.ConeGeometry(0.05, 0.17, 5), dark, [Math.cos(i * 1.6) * 0.2, -1.0 + Math.sin(i * 1.6) * 0.2, 1.42], this.arm, [0, 0, i * 1.6 - 1.57]);
    } else {
      this.body.position.y = 0.95; block(1.0, 0.36, 0.9, [0, -0.76, 0], this.root, { top: 0.9 }).position.y = 0.18; block(0.86, 0.95, 0.62, [0, -0.12, 0], this.body, { top: 0.8, bottom: 1.05 }); block(1.12, 0.98, 0.66, [0, 0.82, 0], this.body, { bottom: 0.68 }); add(new THREE.TorusGeometry(0.42, 0.045, 6, 20), brass, [0, 0.36, 0], this.body, [Math.PI / 2, 0, 0]).scale.set(1, 0.78, 1);
      this.head.position.set(0, 1.62, 0.04); block(0.44, 0.54, 0.44, [0, 0, 0], this.head, { bottom: 0.82 }); block(0.6, 0.2, 0.5, [0, 0.32, -0.02], this.head, { top: 0.7 }); add(new THREE.ConeGeometry(0.1, 0.42, 4), brass, [0, 0.58, 0], this.head); for (const s of [-1, 1]) eye(s * 0.1, 0.04, 0.225, 0.045);
      const sign = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.022, 6, 4), new THREE.MeshBasicMaterial({ color: EYE.statue })); sign.position.set(0, 0.94, 0.35); this.body.add(sign); this.eyes.push(sign);
      const shield = new THREE.Group(); shield.position.set(0.68, 1.08, 0.04); this.body.add(shield); block(0.34, 0.9, 0.36, [0, -0.36, 0], shield); block(0.7, 1.15, 0.16, [0.06, -0.62, 0.36], shield, { bottom: 0.62 }); add(new THREE.SphereGeometry(0.1, 10, 8), brass, [0.06, -0.55, 0.45], shield);
      this.arm.position.set(-0.68, 1.08, 0.04); block(0.34, 0.62, 0.36, [0, -0.24, 0], this.arm); block(0.3, 0.56, 0.32, [0, -0.62, 0.18], this.arm, { turn: [-0.7, 0, 0] }); add(new THREE.CylinderGeometry(0.045, 0.045, 0.4, 7), brass, [0, -0.78, 0.44], this.arm, [1.25, 0, 0]); block(0.2, 1.35, 0.09, [0, -0.6, 1.22], this.arm, { top: 0.55, turn: [1.32, 0, 0] });
    }
    this.glow = halo(EYE[kind], 0.9); this.glow.position.set(0, 0.04, 0.3); this.head.add(this.glow); this.root.rotation.y = -1.24; this.root.position.x = x;
  }
  lash(hard: boolean) { this.lunge = hard ? 1 : 0.8; }
  hurt() { this.struck = 1; }
  /** Already beaten before anyone looked. */
  rest(foe: Foe) { this.down = foe.hp > 0 ? 0 : 1; }
  update(dt: number, time: number, foe: Foe, threat: number | undefined) {
    this.lunge = Math.max(0, this.lunge - dt * 2.6); this.struck = Math.max(0, this.struck - dt * 4.5); this.down = foe.hp > 0 ? 0 : Math.min(1, this.down + dt * 1.5);
    const out = this.lunge > 0 ? Math.sin(Math.min(1, (1 - this.lunge) * 2.4 + 0.25) * Math.PI) : 0; const wind = threat !== undefined && threat < 0.55 && !this.down ? 1 - threat / 0.55 : 0; const breath = Math.sin(time * (this.kind === 'beast' ? 3.2 : 1.8)) * (this.down ? 0 : 1); const fall = this.down * this.down * (3 - 2 * this.down); const beast = this.kind === 'beast';
    this.root.position.x = this.x + wind * 0.16 - out * (beast ? 0.7 : 0.38) + this.struck * 0.14; this.body.position.y = (this.kind === 'statue' ? 0.95 : 0.86) + breath * 0.012;
    this.body.rotation.set((beast ? -0.05 : -0.14) * wind + out * (beast ? 0.12 : 0.24) - this.struck * 0.16, 0, 0); this.head.rotation.set(beast ? wind * 0.45 - out * 0.7 : wind * -0.15 + out * 0.2, beast ? 0 : Math.sin(time * 0.9) * 0.08, 0); if (!beast) this.arm.rotation.set(-0.25 - wind * 1.9 + out * 0.75, 0, -0.1 + wind * 0.1);
    this.legs.forEach((leg, i) => { leg.rotation.x = beast ? (i < 2 ? -wind * 0.25 - out * 0.5 : out * 0.45) : (i ? -1 : 1) * out * 0.25; });
    this.root.rotation.set(0, -1.24, 0); this.root.position.y = 0; if (fall) { this.root.rotateX(-fall * (beast ? 0 : 1.42)); this.root.rotateZ(beast ? fall * 1.45 : 0); this.root.position.y = fall * (beast ? 0.36 : 0.42); this.root.position.z = -fall * 1.05; } else this.root.position.z = 0;
    this.power = foe.hp > 0 ? 0.75 + 0.25 * Math.sin(time * 4) + wind * 0.8 : Math.max(0, this.power - dt * 1.4); for (const m of this.eyes) m.material.color.set(EYE[this.kind]).multiplyScalar(0.12 + this.power * 0.9); (this.glow.material as THREE.SpriteMaterial).opacity = Math.min(1, this.power * 0.55);
  }
}

export class FoeLine {
  private figures: FoeFigure[];
  constructor(scene: THREE.Scene, foes: ReadonlyArray<{ kind: FoeKind; x: number }>) { this.figures = foes.map(({ kind, x }) => new FoeFigure(kind, x)); for (const figure of this.figures) scene.add(figure.root); }
  meet(foes: Foe[] = []) { for (const foe of foes) this.figures.find((figure) => figure.x === foe.x)?.rest(foe); }
  react(event: { kind: string; x: number; foe?: FoeKind }) { if (!event.foe) return; const figure = this.figures.reduce((a, b) => (Math.abs(b.x - event.x) < Math.abs(a.x - event.x) ? b : a)); if (event.kind === 'blow') figure.hurt(); if (event.kind === 'foeHit' || event.kind === 'foeMiss') figure.lash(event.kind === 'foeHit'); }
  update(dt: number, time: number, foes: Foe[] | undefined, x: number, threat: number | undefined) { for (const figure of this.figures) { const foe = foes?.find((item) => item.x === figure.x); figure.root.visible = !!foe && Math.abs(foe.x - x) < 16; if (foe && figure.root.visible) figure.update(dt, time, foe, foe.hp > 0 && Math.abs(foe.x - x) < REACH + 0.2 ? threat : undefined); } }
}
