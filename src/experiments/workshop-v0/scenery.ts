/** What each place looks like. Only the surroundings: everything that moves or matters is in trail.ts. */
import * as THREE from 'three';
import { halo, hewn, parts, rand, surfaceOf } from './golem3d';
import type { PlaceId, Site } from './places';
import { FIGURE } from './sigil';

export interface Air { sky: string; mist: string; floor: string; light: number; warm: string; back: string; key: number; glow: string }
export const AIR: Record<PlaceId, Air> = {
  region_quarry: { sky: '#5a4b39', mist: '#64543f', floor: '#c2b090', light: 2.3, warm: '#ffe9c8', back: '#ffd9a0', key: 130, glow: '#ffc27a' },
  region_forest: { sky: '#14251b', mist: '#1f3a28', floor: '#6f7f4c', light: 1.9, warm: '#f1ffd6', back: '#8dffb0', key: 135, glow: '#7dff9a' },
  region_mine: { sky: '#060708', mist: '#0b0c10', floor: '#7a736e', light: 1.35, warm: '#ffe0b4', back: '#8fa6cc', key: 230, glow: '#ff9a4a' },
  region_ruins: { sky: '#0d1420', mist: '#152031', floor: '#8593a6', light: 1.9, warm: '#ffe8cc', back: '#8fc0ff', key: 150, glow: '#5aa8ff' },
};
const tiled = (t: THREE.Texture, x: number, y: number) => { const c = t.clone(); c.repeat.set(x, y); c.needsUpdate = true; return c; };

/** Fills the scene and returns what has to be kept in motion. */
export function dress(scene: THREE.Scene, site: Site): { block: THREE.Material; pulse: THREE.MeshBasicMaterial[] } {
  const air = AIR[site.id]; const { dark, bark } = parts(); const stone = surfaceOf('stone'); const wood = surfaceOf('wood'); const pulse: THREE.MeshBasicMaterial[] = [];
  scene.background = new THREE.Color(air.sky); scene.fog = new THREE.Fog(air.mist, 8, 21); scene.add(new THREE.HemisphereLight('#c3cfdf', '#3a2c22', air.light)); const back = new THREE.DirectionalLight(air.back, site.id === 'region_mine' ? 1.2 : 1.5); back.position.set(2, 4, -5); scene.add(back);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(130, 28), new THREE.MeshStandardMaterial({ map: tiled(stone.map, 44, 10), bumpMap: tiled(stone.bumpMap, 44, 10), bumpScale: 5, roughness: 0.95, color: air.floor })); floor.rotation.x = -Math.PI / 2; floor.position.set(50, 0, 6); floor.receiveShadow = true; scene.add(floor);
  const rough = (color: string) => new THREE.MeshStandardMaterial({ map: stone.map, bumpMap: stone.bumpMap, bumpScale: 5, roughness: 0.95, vertexColors: true, flatShading: true, color }); const timber = new THREE.MeshStandardMaterial({ map: wood.map, bumpMap: wood.bumpMap, bumpScale: 4, roughness: 0.95, color: site.id === 'region_forest' ? '#6e6a4e' : '#8a6f55' });
  const put = new THREE.Object3D(); const many = (geometry: THREE.BufferGeometry, material: THREE.Material, count: number, at: (i: number) => void) => { const inst = new THREE.InstancedMesh(geometry, material, count); for (let i = 0; i < count; i += 1) { put.rotation.set(0, 0, 0); put.scale.setScalar(1); at(i); put.updateMatrix(); inst.setMatrixAt(i, put.matrix); } inst.receiveShadow = true; inst.frustumCulled = false; scene.add(inst); return inst; };
  const pebbles = (material: THREE.Material, count = 90) => many(hewn({ w: 0.5, h: 0.4, d: 0.5, seed: 303 }, 'stone', 5), material, count, (i) => { put.position.set(-6 + (i * 112) / count + rand(i), 0.08, rand(i * 3) > 0.35 ? -1.7 - rand(i * 5) * 1.2 : 1.7 + rand(i * 7) * 1.4); put.rotation.set(rand(i) * 3, rand(i + 9) * 3, 0); put.scale.setScalar(0.3 + rand(i * 11) * 0.9); });

  if (site.id === 'region_quarry') {
    // Cut terraces under a dusty sky, with the cranes nobody works any more.
    const block = rough('#b7a68a'); for (const [z, y, n, w] of [[-3.6, 0.75, 30, 3.7], [-5.6, 2.3, 26, 4.3], [-7.8, 4, 24, 4.7]] as const) many(hewn({ w, h: 1.75, d: 2, seed: 400 + n }, 'stone', 7), block, n, (i) => { put.position.set(-8 + i * (w * 1.02) + rand(i + n) * 0.3, y + (rand(i * 3 + n) - 0.5) * 0.5, z + rand(i * 7 + n) * 0.7); put.rotation.y = rand(i * 5) > 0.5 ? Math.PI : 0; });
    many(new THREE.CylinderGeometry(0.1, 0.13, 6.4, 7), timber, 12, (i) => { put.position.set(4 + Math.floor(i / 2) * 18 + (i % 2) * 1.5, 3, -2.4); put.rotation.z = i % 2 ? 0.12 : -0.12; }); many(new THREE.CylinderGeometry(0.08, 0.09, 4.4, 7), timber, 6, (i) => { put.position.set(5.6 + i * 18, 5.9, -1.7); put.rotation.set(0.9, 0, 0.5); }); many(new THREE.CylinderGeometry(0.018, 0.018, 3, 4), dark, 6, (i) => put.position.set(4.8 + i * 18, 5, -0.8));
    pebbles(block, 130); return { block, pulse };
  }
  if (site.id === 'region_forest') {
    const block = rough('#5f7350'); const leaf = new THREE.MeshStandardMaterial({ color: '#2f5a35', roughness: 1, flatShading: true }); const moss = new THREE.MeshStandardMaterial({ color: '#47703c', roughness: 1, flatShading: true });
    many(new THREE.CylinderGeometry(0.34, 0.62, 10, 9), timber, 74, (i) => { const row = i % 3; put.position.set(-8 + i * 1.55 + rand(i) * 1.2, 4.6, [-2.7, -4.6, -7][row] - rand(i * 3) * 0.8); put.rotation.set(0, rand(i) * 6, (rand(i * 7) - 0.5) * 0.14); const k = 0.7 + rand(i * 5) * 0.75; put.scale.set(k, 1, k); });
    many(new THREE.IcosahedronGeometry(1.7, 1), leaf, 90, (i) => { put.position.set(-8 + i * 1.28, 5.4 + rand(i * 3) * 2, -2.4 - rand(i * 5) * 4.4); put.scale.set(1 + rand(i) * 0.6, 0.45 + rand(i * 9) * 0.3, 1); put.rotation.y = i; }); many(new THREE.IcosahedronGeometry(0.5, 1), moss, 110, (i) => { const front = i % 5 === 0; put.position.set(-6 + i * 1.02 + rand(i), 0.06, front ? 2 + rand(i * 3) : -1.7 - rand(i * 3) * 1.6); put.scale.set(0.6 + rand(i * 7) * 1.1, 0.35 + rand(i) * 0.6, 0.8); });
    for (let i = 0; i < 9; i += 1) { const ray = new THREE.MeshBasicMaterial({ color: '#c8ffb0', transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); const shaft = new THREE.Mesh(new THREE.PlaneGeometry(1.3 + rand(i), 8), ray); shaft.position.set(4 + i * 12, 3.6, -2.1); shaft.rotation.z = -0.35; scene.add(shaft); }
    pebbles(block, 50); return { block, pulse };
  }
  if (site.id === 'region_mine') {
    // No light but its own: props, a rail, and rock on every side.
    const block = rough('#8a807a'); many(hewn({ w: 3.2, h: 2.4, d: 1.4, seed: 421 }, 'stone', 7), block, 76, (i) => { put.position.set(-10 + Math.floor(i / 2) * 3.1, 1 + (i % 2) * 2.35, -3.3 - rand(i) * 0.7); put.rotation.y = rand(i * 3) > 0.5 ? Math.PI : 0; }); many(hewn({ w: 3.4, h: 1.2, d: 3.4, seed: 422 }, 'stone', 7), block, 38, (i) => { put.position.set(-10 + i * 3.1, 5.6 + rand(i) * 0.5, -1.7); put.rotation.x = rand(i * 5) * 0.2; });
    many(new THREE.BoxGeometry(0.26, 4.7, 0.26), timber, 24, (i) => { put.position.set(-6 + i * 4.8, 2.3, -2.15); put.rotation.z = (rand(i) - 0.5) * 0.08; }); many(new THREE.BoxGeometry(0.3, 0.3, 4.6), timber, 24, (i) => { put.position.set(-6 + i * 4.8, 4.62, 0); put.rotation.z = (rand(i) - 0.5) * 0.06; }); many(new THREE.BoxGeometry(4.8, 0.18, 0.2), timber, 24, (i) => put.position.set(-3.6 + i * 4.8, 4.35, -2.2));
    many(new THREE.BoxGeometry(0.22, 0.07, 1.5), bark, 100, (i) => { put.position.set(-6 + i * 1.12, 0.03, 0.9); put.rotation.y = (rand(i) - 0.5) * 0.1; }); for (const z of [0.42, 1.38]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(112, 0.08, 0.06), dark); rail.position.set(50, 0.1, z); rail.receiveShadow = true; scene.add(rail); }
    for (let i = 0; i < 12; i += 1) { const lamp = halo('#ff9a4a', 0.9); lamp.position.set(-1.2 + i * 9.6, 3.7, -2); lamp.material.opacity = 0.25; scene.add(lamp); }
    pebbles(block); return { block, pulse };
  }
  const block = rough('#73829a'); const every = 4.6; const n = 26;
  many(hewn({ w: 1.05, h: 2.1, d: 1, seed: 301 }, 'stone', 7), block, n * 3, (i) => { const k = Math.floor(i / 3); const up = i % 3; const broken = rand(k + 4) > 0.74 && up === 2; put.position.set(-6 + k * every + rand(k) * 0.9, broken ? 0.4 : 1.03 + up * 2.05, broken ? -1.9 : -3.3); put.rotation.set(0, Math.floor(rand(i) * 4) * 1.57, broken ? 1.4 : 0); });
  many(hewn({ w: 5, h: 1, d: 1.3, seed: 302 }, 'stone', 7), block, 24, (i) => put.position.set(-4 + i * 4.9, 6.6, -3.4)); many(hewn({ w: 3.4, h: 3.4, d: 1, seed: 305 }, 'stone', 7), block, 60, (i) => put.position.set(-10 + Math.floor(i / 2) * 4, 1.4 + (i % 2) * 3.4, -6.6)); pebbles(block);
  // Old runes on the pillars.
  for (let k = 0; k < n; k += 1) { const kind = (['defense', 'attack', 'regen', 'speed'] as const)[k % 4]; const canvas = document.createElement('canvas'); canvas.width = canvas.height = 96; const c = canvas.getContext('2d')!; c.translate(48, 48); c.strokeStyle = '#fff'; c.lineWidth = 6; c.lineCap = c.lineJoin = 'round'; c.beginPath(); FIGURE[kind].forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x * 36, y * 36)); c.stroke(); const material = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), color: '#58d6c0', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }); const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.72), material); plate.position.set(-6 + k * every + rand(k) * 0.9, 2.5, -2.72); pulse.push(material); scene.add(plate); }
  return { block, pulse };
}

/** Roots across the way, thick enough to catch a slow foot. */
export function roots(scene: THREE.Scene, zones: ReadonlyArray<{ from: number; to: number }>) {
  const { bark } = parts(); for (const zone of zones) for (let i = 0; i < (zone.to - zone.from) * 1.6; i += 1) { const seed = zone.from * 7 + i; const across = i % 3 === 0; const r = across ? 0.32 + rand(seed) * 0.12 : 0.45 + rand(seed) * 0.6; const root = new THREE.Mesh(new THREE.TorusGeometry(r, across ? 0.05 : 0.07 + rand(seed + 1) * 0.06, 6, 14, Math.PI), bark); root.castShadow = root.receiveShadow = true; root.position.set(zone.from + i / 1.6, -0.06 - (across ? 0.14 : 0), across ? (rand(seed + 2) - 0.5) * 0.8 : rand(seed + 2) > 0.4 ? -0.9 - rand(seed + 3) * 0.9 : 1 + rand(seed + 3) * 0.7); root.rotation.y = across ? 1.3 + rand(seed) * 0.5 : rand(seed + 4) * 3; scene.add(root); }
}
