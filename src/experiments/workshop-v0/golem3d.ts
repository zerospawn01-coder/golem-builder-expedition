/** The figure itself: hewn blocks regenerated from the build, brass joints, carvings that hold light, and poses. */
import * as THREE from 'three';
import { ELEMENT_COLOR, type Boost, type Build, type Carving, type Element, type Mat, type Part, type PartSpec } from './model';

export type BlockName = 'head' | 'torso' | 'upper' | 'fore' | 'thigh' | 'shin';
export const BLOCK_PART: Record<BlockName, Part> = { head: 'head', torso: 'torso', upper: 'arms', fore: 'arms', thigh: 'legs', shin: 'legs' };

// ---------------------------------------------------------------- noise and surface textures

const fract = (n: number) => n - Math.floor(n);
export const rand = (n: number) => fract(Math.sin(n * 127.1 + 311.7) * 43758.5453);
const hash3 = (x: number, y: number, z: number) => fract(Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453);
const ease = (t: number) => t * t * (3 - 2 * t);
function noise3(x: number, y: number, z: number) {
  const xi = Math.floor(x); const yi = Math.floor(y); const zi = Math.floor(z); const u = ease(x - xi); const v = ease(y - yi); const w = ease(z - zi);
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const plane = (k: number) => mix(mix(hash3(xi, yi, k), hash3(xi + 1, yi, k), u), mix(hash3(xi, yi + 1, k), hash3(xi + 1, yi + 1, k), u), v);
  return mix(plane(zi), plane(zi + 1), w);
}
function tile(x: number, y: number, period: number, seed: number) {
  const xi = Math.floor(x); const yi = Math.floor(y); const u = ease(x - xi); const v = ease(y - yi);
  const at = (a: number, b: number) => hash3(((a % period) + period) % period, ((b % period) + period) % period, seed);
  return (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - v) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * v;
}
function cloud(x: number, y: number, base: number, octaves: number, seed: number) {
  let sum = 0; let gain = 0.5; let total = 0;
  for (let i = 0; i < octaves; i += 1) { const f = base * 2 ** i; sum += tile(x * f, y * f, f, seed + i) * gain; total += gain; gain *= 0.55; }
  return sum / total;
}

type Shade = (u: number, v: number) => { rgb: [number, number, number]; h: number };
const SURFACE: Record<Mat, Shade> = {
  stone: (u, v) => {
    const n = cloud(u, v, 5, 5, 3); const crack = Math.abs(cloud(u, v, 3, 4, 40) - 0.5) * 2; const line = Math.max(0, 1 - crack * 34) * Math.max(0, cloud(u, v, 4, 2, 90) - 0.56) * 4; const grit = hash3(Math.floor(u * 256), Math.floor(v * 256), 9);
    const l = 0.2 + n * 0.42 + (grit > 0.93 ? 0.07 : 0) - line * 0.13; const warm = cloud(u, v, 4, 2, 77) * 0.04;
    return { rgb: [l + warm, l + warm * 0.6, l * 1.0], h: n * 0.95 + grit * 0.12 - line * 0.35 };
  },
  iron: (u, v) => {
    const n = cloud(u, v, 6, 5, 13); const scratch = cloud(u, v * 0.12, 48, 2, 31); const rust = Math.max(0, cloud(u, v, 4, 5, 55) - 0.56) * 4; const pit = hash3(Math.floor(u * 128), Math.floor(v * 128), 5) > 0.975 ? 0.3 : 0;
    const l = 0.25 + n * 0.16 + scratch * 0.1;
    return { rgb: [l * 0.92 + rust * 0.2, l * 0.98 + rust * 0.07, l * 1.08], h: 0.5 + n * 0.25 + rust * 0.2 - pit };
  },
  wood: (u, v) => {
    const bend = cloud(u, v, 3, 3, 21) * 0.16; const g = (u + bend) * 9; const ring = Math.abs(fract(g) - 0.5) * 2; const fine = cloud(u, v * 0.125, 32, 3, 8); const l = 0.2 + ring * 0.07 + fine * 0.3;
    return { rgb: [l * 1.18, l * 0.8, l * 0.5], h: ring * 0.35 + fine * 0.7 };
  },
  clay: (u, v) => {
    const n = cloud(u, v, 3, 4, 61); const smear = cloud(u * 0.6, v * 3, 8, 3, 17); const l = 0.4 + n * 0.22 + smear * 0.1;
    return { rgb: [l * 1.04, l * 0.55, l * 0.37], h: n * 0.6 + smear * 0.5 };
  },
};
export function surfaceTexture(shade: Shade, size = 256) {
  const color = document.createElement('canvas'); const bump = document.createElement('canvas'); color.width = color.height = bump.width = bump.height = size;
  const a = color.getContext('2d')!; const b = bump.getContext('2d')!; const ai = a.createImageData(size, size); const bi = b.createImageData(size, size);
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    const { rgb, h } = shade(x / size, y / size); const i = (y * size + x) * 4;
    for (let c = 0; c < 3; c += 1) { ai.data[i + c] = Math.max(0, Math.min(255, rgb[c] * 255)); bi.data[i + c] = Math.max(0, Math.min(255, h * 255)); }
    ai.data[i + 3] = bi.data[i + 3] = 255;
  }
  a.putImageData(ai, 0, 0); b.putImageData(bi, 0, 0);
  const wrap = (canvas: HTMLCanvasElement, srgb: boolean) => { const t = new THREE.CanvasTexture(canvas); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: wrap(color, true), bumpMap: wrap(bump, false) };
}
const surfaces = new Map<Mat, ReturnType<typeof surfaceTexture>>();
export const surfaceOf = (mat: Mat) => { let s = surfaces.get(mat); if (!s) { s = surfaceTexture(SURFACE[mat]); surfaces.set(mat, s); } return s; };

const FINISH: Record<Mat, { roughness: number; metalness: number; bumpScale: number; flat: boolean }> = {
  stone: { roughness: 0.93, metalness: 0.02, bumpScale: 5, flat: true },
  iron: { roughness: 0.46, metalness: 0.82, bumpScale: 1.6, flat: false },
  wood: { roughness: 0.8, metalness: 0, bumpScale: 4, flat: true },
  clay: { roughness: 0.74, metalness: 0, bumpScale: 2.4, flat: false },
};

// ---------------------------------------------------------------- hewn blocks

interface Shape { w: number; h: number; d: number; top?: number; bottom?: number; topZ?: number; bottomZ?: number; seed: number }
const CELL = 1 / 3;

/** A block of the given real size, worked the way that material is worked. */
export function hewn(shape: Shape, mat: Mat, seg = 9): THREE.BufferGeometry {
  const { w, h, d, seed } = shape; const small = Math.min(w, h, d);
  const bevel = small * { stone: 0.13, iron: 0.09, wood: 0.17, clay: 0.42 }[mat];
  const geometry = new THREE.BoxGeometry(1, 1, 1, seg, seg, seg);
  const pos = geometry.attributes.position as THREE.BufferAttribute; const nor = geometry.attributes.normal as THREE.BufferAttribute; const uv = geometry.attributes.uv as THREE.BufferAttribute;
  const carve = new Float32Array(pos.count * 2); const color = new Float32Array(pos.count * 3);
  // Grid lines gather at the edges so bevels stay crisp at any size.
  const line = (t: number, half: number) => { const k = Math.round((t + 0.5) * seg); const e = Math.min(k, seg - k); const at = e === 0 ? half : e === 1 ? half - bevel * 0.32 : e === 2 ? half - bevel : (half - bevel) * (1 - (e - 2) / (seg / 2 - 2)); return k < seg / 2 ? -at : at; };
  const planes: Array<[THREE.Vector3, number]> = [];
  const cuts = mat === 'stone' ? 15 : mat === 'wood' ? 9 : 0;
  for (let i = 0; i < cuts; i += 1) {
    const n = new THREE.Vector3(rand(seed + i * 3) * 2 - 1, (rand(seed + i * 3 + 1) * 2 - 1) * (mat === 'wood' ? 0.12 : 1), rand(seed + i * 3 + 2) * 2 - 1).normalize();
    const reach = Math.abs(n.x) * w * 0.5 + Math.abs(n.y) * h * 0.5 + Math.abs(n.z) * d * 0.5;
    planes.push([n, reach * (mat === 'stone' ? 0.8 + rand(seed + i * 7) * 0.13 : 0.82 + rand(seed + i * 7) * 0.1)]);
  }
  const p = new THREE.Vector3(); const q = new THREE.Vector3(); const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 1) {
    p.set(line(pos.getX(i), w / 2), line(pos.getY(i), h / 2), line(pos.getZ(i), d / 2));
    q.set(THREE.MathUtils.clamp(p.x, -w / 2 + bevel, w / 2 - bevel), THREE.MathUtils.clamp(p.y, -h / 2 + bevel, h / 2 - bevel), THREE.MathUtils.clamp(p.z, -d / 2 + bevel, d / 2 - bevel));
    n.copy(p).sub(q); const out = n.length(); if (out > 1e-6) { n.divideScalar(out); p.copy(q).addScaledVector(n, bevel); }
    const edge = Math.min(1, [Math.abs(p.x) / (w / 2), Math.abs(p.y) / (h / 2), Math.abs(p.z) / (d / 2)].filter((r) => r > 0.86).length - 1);
    let chipped = 0;
    for (const [normal, reach] of planes) { const over = p.dot(normal) - reach; if (over > 0) { p.addScaledVector(normal, -over); chipped = Math.max(chipped, Math.min(1, over / (small * 0.04))); } }
    const face = Math.floor(i / ((seg + 1) * (seg + 1))); const nx = nor.getX(i); const ny = nor.getY(i); const nz = nor.getZ(i);
    const nPos = [p.x / w * 2.2 + seed, p.y / h * 2.2 + seed * 1.7, p.z / d * 2.2 - seed] as const;
    const rough = noise3(...nPos) - 0.5;
    const swell = { stone: 0.05, iron: 0.004, wood: 0.05, clay: 0.13 }[mat] * small * rough * 2;
    p.x += nx * swell; p.y += ny * swell; p.z += nz * swell;
    const t = p.y / h + 0.5;
    p.x *= THREE.MathUtils.lerp(shape.bottom ?? 1, shape.top ?? 1, t); p.z *= THREE.MathUtils.lerp(shape.bottomZ ?? shape.bottom ?? 1, shape.topZ ?? shape.top ?? 1, t);
    pos.setXYZ(i, p.x, p.y, p.z);
    carve[i * 2] = (face % 3 + 0.03 + uv.getX(i) * 0.94) * CELL; carve[i * 2 + 1] = (Math.floor(face / 3) + 0.03 + uv.getY(i) * 0.94) * 0.5;
    const s = 1.25;
    if (nx) uv.setXY(i, p.z * s + seed * 0.37, p.y * s + seed * 0.11); else if (ny) uv.setXY(i, p.x * s + seed * 0.23, p.z * s); else uv.setXY(i, p.x * s + seed * 0.61, p.y * s + seed * 0.19);
    // Worn edges are lighter, undersides and hollows darker, and moss settles on top of stone.
    const shade = 0.78 + 0.22 * t + (edge > 0 ? 0.3 : 0) * (mat === 'clay' ? 0.2 : 1) + chipped * 0.16 + rough * 0.3; const moss = mat === 'stone' && ny > 0 ? Math.max(0, noise3(p.x * 6 + seed, 1, p.z * 6) - 0.42) * 2 : 0;
    color[i * 3] = shade * (1 - moss * 0.5); color[i * 3 + 1] = shade * (1 - moss * 0.1); color[i * 3 + 2] = shade * (1 - moss * 0.6);
  }
  geometry.setAttribute('uv1', new THREE.BufferAttribute(carve, 2)); geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
  geometry.computeVertexNormals(); geometry.computeBoundingSphere(); geometry.computeBoundingBox();
  geometry.userData.faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  return geometry;
}

// ---------------------------------------------------------------- material that can be carved

export interface Aura { uGlow: { value: THREE.Color }; uPower: { value: number }; uHeart: { value: THREE.Vector3 }; uFront: { value: number }; }
export const makeAura = (): Aura => ({ uGlow: { value: new THREE.Color('#6ff0d8') }, uPower: { value: 0.5 }, uHeart: { value: new THREE.Vector3() }, uFront: { value: -1 } });

const CANVAS_W = 768; const CANVAS_H = 512;
export class CarvedSurface {
  readonly canvas = document.createElement('canvas');
  readonly texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;
  readonly lit = { value: 0 };
  constructor() {
    this.canvas.width = CANVAS_W; this.canvas.height = CANVAS_H; this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas); this.texture.flipY = false; this.texture.generateMipmaps = false; this.texture.minFilter = THREE.LinearFilter; this.clear();
  }
  clear() { this.ctx.setTransform(1, 0, 0, 1, 0, 0); this.ctx.globalCompositeOperation = 'source-over'; this.ctx.fillStyle = '#000'; this.ctx.fillRect(0, 0, CANVAS_W, CANVAS_H); this.texture.needsUpdate = true; }
  /** Cut a line between two points of one face; sizes are real, so grooves are equally wide on every block. */
  cut(face: number, a: [number, number], b: [number, number], size: [number, number], width = 0.026) {
    const { ctx } = this; const cw = CANVAS_W / 3; const ch = CANVAS_H / 2;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.beginPath(); ctx.rect((face % 3) * cw, Math.floor(face / 3) * ch, cw, ch); ctx.clip();
    ctx.setTransform(cw / size[0], 0, 0, ch / size[1], (face % 3) * cw, Math.floor(face / 3) * ch);
    ctx.globalCompositeOperation = 'lighten'; ctx.lineCap = 'round';
    for (const [w, style] of [[width * 1.7, '#003000'], [width, '#30ff00'], [width * 0.5, '#ffff00']] as const) { ctx.lineWidth = w; ctx.strokeStyle = style; ctx.beginPath(); ctx.moveTo(a[0] * size[0], a[1] * size[1]); ctx.lineTo(b[0] * size[0] + 1e-4, b[1] * size[1]); ctx.stroke(); }
    ctx.restore(); this.texture.needsUpdate = true;
  }
  redraw(carving: Carving | undefined, faces: Array<[number, number]>) {
    this.clear();
    for (const line of carving?.strokes ?? []) { const face = line[0]; for (let i = 1; i + 3 < line.length; i += 2) this.cut(face, [line[i], line[i + 1]], [line[i + 2], line[i + 3]], faces[face]); }
  }
}
export function carvedMaterial(mat: Mat, aura: Aura, surface?: CarvedSurface) {
  const finish = FINISH[mat]; const { map, bumpMap } = surfaceOf(mat);
  const material = new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: finish.bumpScale, roughness: finish.roughness, metalness: finish.metalness, flatShading: finish.flat, vertexColors: true });
  const held = { value: 0 }; material.userData.held = held;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, aura, { uCarve: { value: surface?.texture ?? null }, uLit: surface?.lit ?? { value: 0 }, uHeld: held });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 uv1; varying vec2 vCarve; varying vec3 vPlace;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvCarve = uv1; vPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vCarve; varying vec3 vPlace; uniform sampler2D uCarve; uniform vec3 uGlow; uniform float uPower, uFront, uLit, uHeld; uniform vec3 uHeart;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      vec4 cut = texture2D(uCarve, vCarve); float lip = texture2D(uCarve, vCarve + vec2(0.0016, 0.0032)).g - cut.g;
      diffuseColor.rgb *= 1.0 - 0.82 * cut.g; diffuseColor.rgb += max(0.0, lip) * 0.22;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float far = distance(vPlace, uHeart); float reached = uFront < 0.0 ? 1.0 : smoothstep(uFront + 0.05, uFront - 0.25, far);
      totalEmissiveRadiance += uGlow * cut.r * uLit * uPower * reached * 2.6;
      if (uFront >= 0.0) { float ring = exp(-pow((far - uFront) * 9.0, 2.0)); totalEmissiveRadiance += uGlow * ring * 0.9; }
      totalEmissiveRadiance += vec3(1.0, 0.62, 0.3) * max(uHeld, 0.0) * 0.07 + vec3(1.0, 0.05, 0.01) * max(-uHeld, 0.0) * 0.34;
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.2, 0.15), clamp(-uHeld, 0.0, 1.0));`);
  };
  return material;
}

// ---------------------------------------------------------------- the figure

let shared: { brass: THREE.MeshStandardMaterial; dark: THREE.MeshStandardMaterial; steel: THREE.MeshStandardMaterial; ball: THREE.SphereGeometry; ring: THREE.TorusGeometry; rivet: THREE.SphereGeometry; leaf: THREE.MeshStandardMaterial; bark: THREE.MeshStandardMaterial } | undefined;
export function parts() {
  shared ??= {
    brass: new THREE.MeshStandardMaterial({ color: '#a8793c', metalness: 0.92, roughness: 0.36 }), dark: new THREE.MeshStandardMaterial({ color: '#15110e', metalness: 0.4, roughness: 0.7 }), steel: new THREE.MeshStandardMaterial({ color: '#8d99a4', metalness: 0.9, roughness: 0.34 }),
    ball: new THREE.SphereGeometry(1, 18, 12), ring: new THREE.TorusGeometry(1, 0.24, 8, 24), rivet: new THREE.SphereGeometry(1, 8, 6), leaf: new THREE.MeshStandardMaterial({ color: '#5f8a3a', roughness: 0.8, side: THREE.DoubleSide }), bark: new THREE.MeshStandardMaterial({ color: '#4d341d', roughness: 0.9 }),
  };
  return shared;
}
let haloTexture: THREE.Texture | undefined;
export function halo(color: THREE.ColorRepresentation, size: number) {
  if (!haloTexture) {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128; const c = canvas.getContext('2d')!; const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(255,255,255,.55)'); g.addColorStop(0.45, 'rgba(255,255,255,.14)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); haloTexture = new THREE.CanvasTexture(canvas);
  }
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); sprite.scale.setScalar(size); return sprite;
}

export interface Pose { /** Leaning into something heavy without giving way, 0–1. */ lean?: number;
  /** 0 = lifeless, 1 = standing on its own. */ awake: number;
  /** How far the weight presses it down, 0–1. */ sag: number;
  walk?: number; swing?: number; kneel?: number; time: number;
  /** Where it looks, −1…1. */ look?: [number, number];
  tremble?: number;
}
interface Limb { root: THREE.Group; mid: THREE.Group; end: THREE.Group }

/** What every golem on screen can do, whichever way its body is built. */
export abstract class Figure {
  readonly root = new THREE.Group();
  readonly aura = makeAura();
  /** Everything the finger can touch. */
  readonly touch: THREE.Mesh[] = [];
  readonly heart = new THREE.Group();
  readonly orb: THREE.Mesh;
  readonly heartHalo = halo('#ffffff', 0.9);
  readonly heartLight = new THREE.PointLight('#ffffff', 0, 3.2, 1.8);
  readonly pack = new THREE.Group();
  protected body = new THREE.Group(); protected headPivot = new THREE.Group(); protected eyes = new THREE.MeshBasicMaterial({ color: '#000' }); protected eyeHalo = halo('#ffffff', 0.3);

  constructor(public build: Build, protected shadows = true) {
    this.orb = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 5), coreMaterial()); this.root.add(this.body); this.body.add(this.headPivot);
    this.heart.add(this.orb, this.heartHalo, this.heartLight); this.orb.visible = this.heartHalo.visible = false; this.body.add(this.heart, this.pack); this.pack.visible = false;
  }
  abstract pose(p: Pose): void;
  /** From the ground to the top of the head, and from side to side. */ abstract readonly tall: number; abstract readonly wide: number;
  /** How long its legs are, against ordinary ones. */ abstract readonly leg: number;
  /** Where its blow lands, to the side and ahead. */ abstract readonly strike: [number, number];
  /** Where a load of this height and depth rests on its back. */ protected abstract crate(h: number, d: number): { w: number; y: number; z: number };

  protected mesh(geometry: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D, block?: BlockName) {
    const mesh = new THREE.Mesh(geometry, material); mesh.castShadow = mesh.receiveShadow = this.shadows; parent.add(mesh); mesh.userData.block = block; if (block) this.touch.push(mesh); return mesh;
  }
  /** Takes it off the scene and gives back what was made for this one alone. */
  drop() { this.root.removeFromParent(); this.root.traverse((o) => { if (!(o instanceof THREE.Mesh)) return; if (o.geometry.userData.own) o.geometry.dispose(); const m = o.material as THREE.Material; if (m.userData.own) { (m.userData.own as () => void)(); m.dispose(); } }); }
  protected clear(group: THREE.Object3D) {
    for (const child of [...group.children]) { if (child.userData.keep) continue; if (child instanceof THREE.Mesh || child instanceof THREE.InstancedMesh) { if (child.geometry.userData.own) child.geometry.dispose(); const i = this.touch.indexOf(child as THREE.Mesh); if (i >= 0) this.touch.splice(i, 1); } this.clear(child); group.remove(child); }
  }
  setHeart(color: string | undefined, power: number) {
    this.orb.visible = this.heartHalo.visible = !!color; if (!color) { this.heartLight.intensity = 0; return; }
    const c = new THREE.Color(color); const { uniforms } = this.orb.material as THREE.ShaderMaterial; uniforms.uColor.value.copy(c); uniforms.uPower.value = power; this.heartHalo.material.color.copy(c); this.heartHalo.material.opacity = 0.16 + power * 0.3; this.heartLight.color.copy(c); this.heartLight.intensity = power * 2.4; this.aura.uGlow.value.copy(c);
  }
  setEyes(power: number) { this.eyes.color.copy(this.aura.uGlow.value).lerp(new THREE.Color('#fff'), 0.45 * power).multiplyScalar(power * 1.6); this.eyeHalo.material.color.copy(this.aura.uGlow.value); this.eyeHalo.material.opacity = power * 0.7; }
  /** A slatted crate on the back that fills with what it digs. */
  setPack(capacity: number, cargo: string[]) {
    const key = `${Math.round(capacity)}:${cargo.join()}`; if (this.pack.userData.key === key) return; this.pack.userData.key = key; this.clear(this.pack); this.pack.visible = true; const { bark, brass } = parts(); const h = 0.3 + capacity * 0.034; const d = 0.36; const { w, y: high, z: back } = this.crate(h, d); this.pack.position.set(0, high, back);
    const slat = (sx: number, sy: number, sz: number, x: number, y: number, z: number, material: THREE.Material = bark) => { const m = this.mesh(new THREE.BoxGeometry(sx, sy, sz), material, this.pack); m.geometry.userData.own = true; m.position.set(x, y, z); };
    for (const x of [-1, 1]) for (const z of [-1, 1]) slat(0.05, h + 0.05, 0.05, (x * w) / 2, 0, (z * d) / 2, brass);
    for (let i = 0; i < 4; i += 1) { const y = -h / 2 + 0.03 + (i * (h - 0.06)) / 3; for (const z of [-1, 1]) slat(w, 0.045, 0.025, 0, y, (z * d) / 2); for (const x of [-1, 1]) slat(0.025, 0.045, d, (x * w) / 2, y, 0); } slat(w, 0.03, d, 0, -h / 2, 0);
    cargo.forEach((ore, i) => { const row = Math.floor(i / 4); const piece = this.mesh(orePiece(ore, i), oreMaterial(ore), this.pack); piece.geometry.userData.own = true; piece.position.set((i % 4 - 1.5) * w * 0.23, -h / 2 + 0.1 + row * 0.12, (i % 2 ? 0.07 : -0.07)); piece.rotation.set(i, i * 2, i * 0.7); });
  }
}

/** The old frame: one build of six blocks, wider here and longer there. */
export class GolemFigure extends Figure {
  readonly blocks = new Map<BlockName, THREE.Mesh>();
  readonly surfaces = new Map<BlockName, CarvedSurface>();
  private arms: Limb[] = []; private legs: Limb[] = [];
  private size = { thigh: 0.4, shin: 0.4, foot: 0.13, torsoH: 0.9, torsoW: 1, torsoD: 0.7, upper: 0.42, fore: 0.46 };

  constructor(build: Build, shadows = true) {
    super(build, shadows);
    for (const name of ['head', 'torso', 'upper', 'fore', 'thigh', 'shin'] as BlockName[]) this.surfaces.set(name, new CarvedSurface());
    for (const side of [1, -1]) for (const [list, home] of [[this.arms, this.body], [this.legs, this.root]] as const) {
      const limb: Limb = { root: new THREE.Group(), mid: new THREE.Group(), end: new THREE.Group() }; const mirror = new THREE.Group(); mirror.scale.x = side; mirror.add(limb.root); limb.root.add(limb.mid); limb.mid.add(limb.end); home.add(mirror); list.push(limb);
    }
    this.shape();
  }

  private hew(shape: Shape, mat: Mat, seg?: number) { const g = hewn(shape, mat, seg); g.userData.own = true; return g; }

  /** Rebuild the blocks of the given parts (all by default). Cheap enough to run on every drag step. */
  shape(only?: Part[]) {
    const { head, torso, arms, legs } = this.build.parts; const s = this.size; const { brass, dark, steel, ball, ring } = parts(); const doing = (part: Part) => !only || only.includes(part);
    s.torsoW = 1.08 * torso.girth; s.torsoD = 0.8 * torso.girth; s.torsoH = 0.95 * torso.length; s.thigh = 0.31 * legs.length; s.shin = 0.34 * legs.length; s.foot = 0.13 + 0.03 * legs.girth; s.upper = 0.43 * arms.length; s.fore = 0.5 * arms.length;
    const add = (block: BlockName, shape: Shape, spec: PartSpec, parent: THREE.Object3D, y: number, first: boolean) => {
      const surface = this.surfaces.get(block)!; const old = this.blocks.get(block);
      const geometry = first ? this.hew(shape, spec.mat) : old!.geometry; const material = first ? carvedMaterial(spec.mat, this.aura, surface) : old!.material as THREE.Material;
      const mesh = this.mesh(geometry, material, parent, block); mesh.position.y = y;
      if (first) { this.blocks.set(block, mesh); surface.lit.value = spec.carving?.mesh === block ? 0.45 + 0.55 * spec.carving.score : 0; }
      if (spec.mat === 'iron') this.rivets(mesh, shape); if (spec.mat === 'wood') this.band(mesh, shape);
      return mesh;
    };

    if (doing('torso')) {
      for (const child of [...this.body.children]) if (child.userData.block === 'torso' || child.userData.trim) { this.dropTouch(child); this.body.remove(child); }
      const mesh = add('torso', { w: s.torsoW, h: s.torsoH, d: s.torsoD, top: 1.08, bottom: 0.74, topZ: 0.98, bottomZ: 0.84, seed: 11 }, torso, this.body, s.torsoH * 0.52, true);
      const pelvis = this.mesh(ball, dark, this.body); pelvis.scale.set(0.27 * torso.girth, 0.15, 0.23 * torso.girth); pelvis.userData.trim = true;
      const belt = this.mesh(ring, brass, this.body); belt.scale.set(0.3 * torso.girth, 0.25 * torso.girth, 0.14); belt.rotation.x = Math.PI / 2; belt.position.y = 0.035; belt.userData.trim = true;
      // The open socket for the reactor, set high on the chest.
      const socket = new THREE.Group(); socket.userData.trim = true; const r = 0.125 * Math.min(1.2, torso.girth ** 0.7); const y = s.torsoH * 0.73; const z = this.surfaceZ(mesh, 0, y - s.torsoH * 0.52) + 0.012;
      const rim = this.mesh(ring, brass, socket); rim.scale.set(r, r, r * 0.9); const hole = this.mesh(new THREE.CircleGeometry(r * 1.02, 28), dark, socket); hole.geometry.userData.own = true; hole.castShadow = false; hole.position.z = 0.004;
      for (let i = 0; i < 6; i += 1) { const a = (i / 6) * Math.PI * 2 + 0.3; const stud = this.mesh(ball, brass, socket); stud.scale.setScalar(r * 0.17); stud.position.set(Math.cos(a) * r * 1.2, Math.sin(a) * r * 1.2, r * 0.12); }
      socket.position.set(0, y, z); socket.rotation.x = -0.04; this.body.add(socket); this.heart.position.set(0, y, z + r * 0.3); this.orb.scale.setScalar(r * 0.74); this.heartHalo.scale.setScalar(r * 6.2);
      this.surfaces.get('torso')!.redraw(torso.carving?.mesh === 'torso' ? torso.carving : undefined, mesh.geometry.userData.faces);
    }
    if (doing('head') || doing('torso')) {
      this.clear(this.headPivot); const w = 0.43 * head.girth; const h = 0.36 * head.length; const d = 0.44 * head.girth;
      this.headPivot.position.set(0, s.torsoH * 0.9, s.torsoD * 0.27);
      const neck = this.mesh(ball, dark, this.headPivot); neck.scale.set(w * 0.28, 0.08, w * 0.22); neck.position.set(0, 0.02, -d * 0.24);
      const mesh = add('head', { w, h, d, top: 0.86, bottom: 1.04, seed: 5 }, head, this.headPivot, h * 0.5 + 0.015, true);
      const front = this.surfaceZ(mesh, 0, h * 0.02); const slit = this.mesh(new THREE.BoxGeometry(w * 0.66, h * 0.2, 0.05), dark, this.headPivot); slit.geometry.userData.own = true; slit.position.set(0, h * 0.52, front - 0.008);
      const lead = this.build.glow?.element ?? 'earth';
      // The element of the heart decides the look in its eyes.
      const gaze: Array<[number, number, number, number]> = { fire: [[-0.17, 0.09, 0.045, -0.35], [0.17, 0.09, 0.045, 0.35]], water: [[0, 0.1, 0.085, 0]], wind: [[0, 0.27, 0.026, 0]], earth: [[-0.16, 0.062, 0.062, 0], [0.16, 0.062, 0.062, 0]] }[lead] as Array<[number, number, number, number]>;
      for (const [x, ew, eh, tilt] of gaze) { const eye = new THREE.Mesh(ball, this.eyes); eye.scale.set(w * ew, w * eh, 0.02); eye.position.set(w * x, h * 0.52, front + 0.02); eye.rotation.z = tilt; this.headPivot.add(eye); }
      const brow = this.mesh(new THREE.BoxGeometry(w * 0.8, h * 0.1, 0.09), steelOr(head.mat, brass, steel), this.headPivot); brow.geometry.userData.own = true; brow.position.set(0, h * 0.67, front - 0.005);
      this.eyeHalo.position.set(0, h * 0.52, front + 0.07); this.eyeHalo.scale.set(w * 1.5, w * 0.75, 1); this.headPivot.add(this.eyeHalo);
      if (head.mat === 'wood') this.antlers(this.headPivot, w, h);
      this.surfaces.get('head')!.redraw(head.carving?.mesh === 'head' ? head.carving : undefined, mesh.geometry.userData.faces);
    }
    if (doing('arms') || doing('torso')) {
      const g = arms.girth; const thick = 0.265 * g; const x = s.torsoW * 0.54 + thick * 0.42; const y = s.torsoH * 0.84;
      this.arms.forEach((limb, index) => {
        this.clear(limb.root); limb.root.add(limb.mid); limb.mid.add(limb.end); const first = index === 0; limb.root.position.set(x, y, 0.02);
        const ballJoint = this.mesh(ball, brass, limb.root); ballJoint.scale.setScalar(thick * 0.6); const collar = this.mesh(ring, dark, limb.root); collar.scale.set(thick * 0.46, thick * 0.46, thick * 0.3); collar.rotation.y = Math.PI / 2; collar.position.x = -thick * 0.42;
        add('upper', { w: thick * 1.18, h: s.upper, d: thick * 1.18, top: 1.12, bottom: 0.82, seed: 23 }, arms, limb.root, -s.upper * 0.5, first);
        limb.mid.position.y = -s.upper; const elbow = this.mesh(ball, brass, limb.mid); elbow.scale.set(thick * 0.52, thick * 0.46, thick * 0.46);
        add('fore', { w: thick * 1.42, h: s.fore, d: thick * 1.5, top: 0.8, bottom: 1.14, seed: 31 }, arms, limb.mid, -s.fore * 0.54, first);
        limb.end.position.y = -s.fore * 1.03; const palm = this.mesh(this.hew({ w: thick * 1.05, h: thick * 0.6, d: thick * 1.12, seed: 41 }, arms.mat, 6), carvedMaterial(arms.mat, this.aura), limb.end); palm.position.y = -thick * 0.2;
        for (let i = 0; i < 4; i += 1) {
          const thumb = i === 3; const finger = new THREE.Group(); finger.position.set(thumb ? -thick * 0.5 : thick * 0.12, -thick * 0.42, thumb ? thick * 0.12 : (i - 1) * thick * 0.38); finger.rotation.z = thumb ? -0.5 : 0.22;
          const a = this.mesh(this.hew({ w: thick * 0.3, h: thick * 0.52, d: thick * 0.3, bottom: 0.9, seed: 50 + i }, arms.mat, 5), carvedMaterial(arms.mat, this.aura), finger); a.position.y = -thick * 0.2;
          const claw = this.mesh(new THREE.ConeGeometry(thick * 0.14, thick * 0.4, 6), steel, finger); claw.geometry.userData.own = true; claw.position.set(-thick * 0.05, -thick * 0.6, 0); claw.rotation.z = Math.PI + (thumb ? 0.5 : -0.35); limb.end.add(finger);
        }
      });
      for (const block of ['upper', 'fore'] as const) this.surfaces.get(block)!.redraw(arms.carving?.mesh === block ? arms.carving : undefined, this.blocks.get(block)!.geometry.userData.faces);
    }
    if (doing('legs') || doing('torso')) {
      const g = legs.girth; const thick = 0.305 * g; const x = 0.16 + 0.1 * torso.girth + 0.05 * g;
      this.legs.forEach((limb, index) => {
        this.clear(limb.root); limb.root.add(limb.mid); limb.mid.add(limb.end); const first = index === 0; limb.root.position.x = x;
        const hip = this.mesh(ball, brass, limb.root); hip.scale.setScalar(thick * 0.55);
        add('thigh', { w: thick * 1.12, h: s.thigh, d: thick * 1.18, top: 1.08, bottom: 0.84, seed: 61 }, legs, limb.root, -s.thigh * 0.5, first);
        limb.mid.position.y = -s.thigh; const knee = this.mesh(ball, brass, limb.mid); knee.scale.set(thick * 0.5, thick * 0.46, thick * 0.5);
        add('shin', { w: thick * 1.22, h: s.shin, d: thick * 1.28, top: 0.86, bottom: 1.1, seed: 71 }, legs, limb.mid, -s.shin * 0.52, first);
        limb.end.position.y = -s.shin; const foot = this.mesh(this.hew({ w: thick * 1.5, h: s.foot, d: thick * 2.05, top: 0.78, seed: 81 }, legs.mat, 7), carvedMaterial(legs.mat, this.aura), limb.end); foot.position.set(0, -s.foot * 0.5, thick * 0.26);
      });
      for (const block of ['thigh', 'shin'] as const) this.surfaces.get(block)!.redraw(legs.carving?.mesh === block ? legs.carving : undefined, this.blocks.get(block)!.geometry.userData.faces);
    }
    if (!only) this.adorn();
  }
  /** What strengthening leaves on the body: bands for endurance, shoulder plates for load, shin rings for pace, lit bracelets for the ground it knows. */
  private adorn() {
    const { marks = [], parts: { arms, legs } } = this.build; if (!marks.length) return; const { brass, ball } = parts(); const s = this.size; const count = (kind: Boost) => marks.filter((mark) => mark === kind).length; const arm = 0.265 * arms.girth; const leg = 0.305 * legs.girth;
    // Flat pieces that close around a block and turn its hewn corners.
    const band = (parent: THREE.Object3D, w: number, d: number, h: number, y: number, material: THREE.Material, trim = false) => { const [x, z] = [w / 2, d / 2]; const [a, b] = [x * 0.87, z * 0.87]; const turn = [[a, z], [x, b], [x, -b], [a, -z], [-a, -z], [-x, -b], [-x, b], [-a, z]]; turn.forEach(([x0, z0], n) => { const [x1, z1] = turn[(n + 1) % 8]; const m = this.mesh(new THREE.BoxGeometry(Math.hypot(x1 - x0, z1 - z0) + 0.012, h, 0.022), material, parent); m.geometry.userData.own = true; m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); m.rotation.y = -Math.atan2(z1 - z0, x1 - x0); m.userData.trim = trim; }); for (const side of [-1, -0.5, 0.5, 1]) { const stud = this.mesh(ball, brass, parent); stud.scale.setScalar(h * 0.3); stud.position.set(a * side * 0.92, y, z + 0.014); stud.userData.trim = trim; } }; const hoop = new THREE.MeshStandardMaterial({ color: '#c8924a', metalness: 0.55, roughness: 0.42 });
    for (let i = 0; i < count('full'); i += 1) { const t = 0.26 + i * 0.13; band(this.body, s.torsoW * (0.74 + 0.34 * t), s.torsoD * (0.84 + 0.14 * t), 0.055, s.torsoH * (0.02 + t), hoop, true); }
    const lit = new THREE.MeshStandardMaterial({ color: '#2c4a45', emissive: '#6ff0d8', emissiveIntensity: 0.75, roughness: 0.4 });
    for (const limb of this.arms) {
      for (let i = 0; i < count('load'); i += 1) { const m = this.mesh(ball, brass, limb.root); m.scale.set(arm * (0.86 - i * 0.16), arm * 0.24, arm * (0.9 - i * 0.16)); m.position.set(arm * 0.06, arm * (0.44 + i * 0.17), 0); m.rotation.z = -0.2; }
      for (let i = 0; i < count('adapt'); i += 1) { const t = 0.2 + i * 0.2; const k = 1.14 - 0.34 * (1 - t); band(limb.mid, arm * 1.42 * k, arm * 1.5 * k, arm * 0.14, -s.fore * (1.04 - t), lit); }
    }
    for (const limb of this.legs) for (let i = 0; i < count('pace'); i += 1) { const t = 0.3 + i * 0.22; const k = 1.1 - 0.24 * t; band(limb.mid, leg * 1.22 * k, leg * 1.28 * k, leg * 0.15, -s.shin * (1.02 - t), hoop); }
  }
  private dropTouch(object: THREE.Object3D) { object.traverse((child) => { const i = this.touch.indexOf(child as THREE.Mesh); if (i >= 0) this.touch.splice(i, 1); }); }
  private surfaceZ(mesh: THREE.Mesh, x: number, y: number) {
    const pos = mesh.geometry.attributes.position; let best = 0; let near = Infinity;
    for (let i = 0; i < pos.count; i += 1) { if (pos.getZ(i) <= 0) continue; const distance = Math.hypot(pos.getX(i) - x, pos.getY(i) - y) - pos.getZ(i) * 0.4; if (distance < near) { near = distance; best = pos.getZ(i); } }
    return best;
  }
  private rivets(mesh: THREE.Mesh, { w, h, d, top = 1, bottom = 1, topZ = top, bottomZ = bottom }: Shape) {
    const spots: THREE.Vector3[] = []; const r = Math.min(0.02, Math.min(w, d) * 0.055);
    for (const ty of [0.13, 0.87]) { const sx = THREE.MathUtils.lerp(bottom, top, ty); const sz = THREE.MathUtils.lerp(bottomZ, topZ, ty); const y = (ty - 0.5) * h;
      for (const tx of [-0.36, 0, 0.36]) for (const side of [-1, 1]) { spots.push(new THREE.Vector3(tx * w * sx, y, side * d * 0.5 * sz)); if (tx) spots.push(new THREE.Vector3(side * w * 0.5 * sx, y, tx * d * sz)); } }
    const inst = new THREE.InstancedMesh(parts().rivet, parts().brass, spots.length); const m = new THREE.Matrix4(); spots.forEach((spot, i) => inst.setMatrixAt(i, m.makeScale(r, r, r).setPosition(spot))); inst.castShadow = false; mesh.add(inst);
  }
  private band(mesh: THREE.Mesh, { w, h, d, top = 1, bottom = 1 }: Shape) {
    if (h < 0.25) return; const t = 0.8; const s = THREE.MathUtils.lerp(bottom, top, t); const band = new THREE.Mesh(new THREE.BoxGeometry(w * s * 0.95, Math.min(0.045, h * 0.09), d * s * 0.95), parts().dark); band.geometry.userData.own = true; band.position.y = (t - 0.5) * h; band.castShadow = true; mesh.add(band);
  }
  private antlers(parent: THREE.Object3D, w: number, h: number) {
    const { bark, leaf } = parts(); const cone = (r: number, l: number) => { const g = new THREE.ConeGeometry(r, l, 6); g.translate(0, l / 2, 0); g.userData.own = true; return g; };
    for (const side of [-1, 1]) { const main = this.mesh(cone(w * 0.07, h * 1.1), bark, parent); main.position.set(side * w * 0.3, h * 0.9, 0); main.rotation.z = -side * 0.6; const twig = this.mesh(cone(w * 0.045, h * 0.55), bark, main); twig.position.y = h * 0.45; twig.rotation.z = side * 0.9;
      for (let i = 0; i < 3; i += 1) { const l = new THREE.Mesh(new THREE.CircleGeometry(w * 0.09, 5), leaf); l.geometry.userData.own = true; l.position.set(side * 0.02 * i, h * (0.6 + i * 0.2), 0.01); l.rotation.set(i, i * 2, 0.4); l.scale.y = 1.7; main.add(l); } }
  }

  /** Warm highlight on the part in hand; the legs redden while they cannot bear the weight. */
  hold(part: Part | undefined, overload = 0) { for (const [block, mesh] of this.blocks) { const own = BLOCK_PART[block]; (mesh.material as THREE.Material).userData.held.value = own === 'legs' && overload > 0 ? -overload : part === own ? 1 : 0; } }
  get tall() { const s = this.size; return s.thigh + s.shin + s.foot + s.torsoH + 0.42 * this.build.parts.head.length; }
  get wide() { return 2 + (this.build.parts.arms.girth - 1) * 0.5; }
  get leg() { return this.build.parts.legs.length; }
  get strike(): [number, number] { return [0.36 * this.build.parts.torso.girth + 0.1, 0.98]; }
  protected crate(h: number, d: number) { const s = this.size; return { w: Math.min(0.95, s.torsoW * 0.78), y: s.torsoH * 0.5 + h * 0.32, z: -s.torsoD * 0.5 - d * 0.62 }; }

  pose(p: Pose) {
    const { thigh, shin, foot } = this.size; const awake = p.awake; const breath = Math.sin(p.time * 1.7) * 0.5 + 0.5; const shake = (p.tremble ?? 0) * Math.sin(p.time * 61) * 0.02; const kneel = p.kneel ?? 0;
    const bend = 0.06 + p.sag * 0.62 + (1 - awake) * 0.12 + awake * breath * 0.02; const walking = p.walk !== undefined; const step = p.walk ?? 0;
    let hip = 0;
    this.legs.forEach((limb, i) => {
      const phase = step + (i ? Math.PI : 0); let a = -bend; let b = bend * 2;
      if (walking) { a += Math.sin(phase) * 0.46; b += Math.max(0, Math.cos(phase)) * 0.62; }
      if (kneel) { a = THREE.MathUtils.lerp(a, i ? -1.35 : -0.2, kneel); b = THREE.MathUtils.lerp(b, i ? 1.5 : 1.95, kneel); }
      limb.root.rotation.set(a, 0, 0); limb.mid.rotation.x = b; limb.end.rotation.x = kneel && !i ? THREE.MathUtils.lerp(-a - b, -0.5, kneel) : -a - b;
      hip = Math.max(hip, thigh * Math.cos(a) + shin * Math.cos(a + b) + (kneel && !i ? foot * (1 - kneel * 0.6) : foot));
    });
    this.body.position.set(shake, hip, 0); for (const limb of this.legs) limb.root.position.y = hip;
    this.body.rotation.set(0.07 + p.sag * 0.3 + (1 - awake) * 0.1 + (walking ? 0.12 : 0) + (p.lean ?? 0) * 0.1 + kneel * 0.5 + (p.swing !== undefined ? 0.16 + p.swing * 0.2 : 0), walking ? Math.sin(step) * 0.07 : 0, walking ? Math.sin(step) * 0.035 : shake * 0.8);
    this.arms.forEach((limb, i) => {
      const side = i ? Math.PI : 0; let a = 0.05 - p.sag * 0.25 - this.body.rotation.x * 0.7; let b = -0.26 - awake * 0.14; let out = 0.1 + awake * 0.05 + breath * 0.012;
      if (walking) { a += Math.sin(step + side + Math.PI) * 0.42; b -= 0.12; }
      if (p.swing !== undefined && i === 0) { a = -2.5 + p.swing * 2.1; b = -0.75 + p.swing * 0.6; } else if (p.swing !== undefined) { a = -0.7; b = -0.8; }
      if (kneel) { a = THREE.MathUtils.lerp(a, i ? -0.5 : -0.95, kneel); b = THREE.MathUtils.lerp(b, i ? -0.9 : -0.1, kneel); out += kneel * 0.1; }
      limb.root.rotation.set(a, 0, out); limb.mid.rotation.x = b;
    });
    const [lx, ly] = p.look ?? [0, 0]; this.headPivot.rotation.set((1 - awake) * 0.2 - ly * 0.3 * awake + p.sag * 0.1 - this.body.rotation.x * 0.55 * awake, lx * 0.65 * awake, 0);
    this.body.updateWorldMatrix(true, true); this.heart.getWorldPosition(this.aura.uHeart.value);
  }
}
const steelOr = (mat: Mat, brass: THREE.Material, steel: THREE.Material) => (mat === 'iron' ? steel : brass);

const CORE = `varying vec3 vN, vP; varying vec3 vO; uniform vec3 uColor; uniform float uTime, uPower;
float h(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);} float n(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){ float face=clamp(dot(normalize(vN),normalize(-vP)),0.,1.); vec3 q=vO*3.2+vec3(0.,-uTime*.5,uTime*.3); float swirl=n(q+n(q*1.7+uTime*.4)*1.8); float vein=smoothstep(.5,.62,swirl)*smoothstep(.78,.64,swirl);
  vec3 deep=uColor*.22; vec3 c=mix(deep,uColor,.35+.65*swirl); c+=uColor*vein*.9+vec3(1.)*vein*.35*face; c=mix(c,vec3(1.),pow(face,7.)*.38*uPower); c+=uColor*pow(1.-face,2.2)*.8; gl_FragColor=vec4(c*(.45+.55*uPower),1.);
  #include <colorspace_fragment>
}`;
const coreTime = { value: 0 };
export const coreClock = (time: number) => { coreTime.value = time; };
/** Living light trapped in a sphere: the colour stays readable instead of burning out to white. */
export const coreMaterial = (color = '#ffffff') => new THREE.ShaderMaterial({ uniforms: { uColor: { value: new THREE.Color(color) }, uTime: coreTime, uPower: { value: 1 } }, vertexShader: 'varying vec3 vN, vP, vO; void main(){ vN=normalMatrix*normal; vO=normalize(position); vec4 p=modelViewMatrix*vec4(position,1.); vP=p.xyz; gl_Position=projectionMatrix*p; }', fragmentShader: CORE });

const ores = new Map<string, THREE.MeshStandardMaterial>();
/** Raw material as it comes out of the ruins. */
export function oreMaterial(ore: string) {
  let m = ores.get(ore); if (m) return m;
  if (ore === 'crystal') m = new THREE.MeshStandardMaterial({ color: '#1f63a8', emissive: '#1c6fe0', emissiveIntensity: 0.55, roughness: 0.22, metalness: 0.1, flatShading: true });
  else if (ore.startsWith('core-')) m = new THREE.MeshStandardMaterial({ color: new THREE.Color(ELEMENT_COLOR[ore.slice(5) as Element]).multiplyScalar(0.35), emissive: ELEMENT_COLOR[ore.slice(5) as Element], emissiveIntensity: 0.6, roughness: 0.2 });
  else if (ore === 'rune') m = new THREE.MeshStandardMaterial({ color: '#2c4a45', emissive: '#6ff0d8', emissiveIntensity: 0.5, roughness: 0.6, flatShading: true });
  else { const { map, bumpMap } = surfaceOf(ore as Mat); m = new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: 3, roughness: ore === 'iron' ? 0.5 : 0.9, metalness: ore === 'iron' ? 0.6 : 0, flatShading: true, ...(ore === 'iron' ? { emissive: '#ff6a1c', emissiveIntensity: 0.05 } : {}) }); }
  ores.set(ore, m); return m;
}
export function orePiece(ore: string, seed: number, size = 0.085): THREE.BufferGeometry {
  if (ore === 'crystal') { const g = new THREE.CylinderGeometry(size * 0.25, size * 0.8, size * 2.6, 6); return g; } if (ore === 'wood') return new THREE.CylinderGeometry(size * 0.55, size * 0.65, size * 2.6, 7);
  if (ore.startsWith('core-')) return new THREE.IcosahedronGeometry(size * 0.8, 3); if (ore === 'rune') return new THREE.BoxGeometry(size * 1.3, size * 1.9, size * 0.45);
  const g = new THREE.DodecahedronGeometry(size * (0.9 + rand(seed) * 0.4)); g.scale(1, 0.8, 1.1); return g;
}
