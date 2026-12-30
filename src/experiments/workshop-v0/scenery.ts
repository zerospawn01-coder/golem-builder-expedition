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
  region_volcano: { sky: '#1c0906', mist: '#2f0f08', floor: '#6b5a55', light: 1.5, warm: '#ffe0c0', back: '#ff6a2c', key: 150, glow: '#ff5a1c' },
  region_sky: { sky: '#2b4468', mist: '#4b6a92', floor: '#b0a996', light: 1.7, warm: '#fff3dc', back: '#ffd2a0', key: 135, glow: '#9ff5e0' },
  region_sea: { sky: '#052430', mist: '#07303e', floor: '#7f9a92', light: 1.9, warm: '#d8fff6', back: '#4fd0ff', key: 150, glow: '#3f9dff' },
  region_marsh: { sky: '#10150c', mist: '#232a14', floor: '#65633a', light: 1.7, warm: '#f4f0c4', back: '#c8e06a', key: 140, glow: '#b8d83a' },
  region_ruins: { sky: '#0d1420', mist: '#152031', floor: '#8593a6', light: 1.9, warm: '#ffe8cc', back: '#8fc0ff', key: 150, glow: '#5aa8ff' },
};
const tiled = (t: THREE.Texture, x: number, y: number) => { const c = t.clone(); c.repeat.set(x, y); c.needsUpdate = true; return c; };

/** Fills the scene and returns what has to be kept in motion. */
export function dress(scene: THREE.Scene, site: Site): { block: THREE.Material; pulse: THREE.MeshBasicMaterial[] } {
  const air = AIR[site.id]; const { dark, bark } = parts(); const stone = surfaceOf('stone'); const wood = surfaceOf('wood'); const pulse: THREE.MeshBasicMaterial[] = [];
  scene.background = new THREE.Color(air.sky); scene.fog = new THREE.Fog(air.mist, 8, 21); scene.add(new THREE.HemisphereLight('#c3cfdf', '#3a2c22', air.light)); const back = new THREE.DirectionalLight(air.back, site.id === 'region_mine' ? 1.2 : 1.5); back.position.set(2, 4, -5); scene.add(back);
  const aloft = site.id === 'region_sky'; const floor = new THREE.Mesh(new THREE.PlaneGeometry(130, aloft ? 4.6 : 28), new THREE.MeshStandardMaterial({ map: tiled(stone.map, 44, aloft ? 1.7 : 10), bumpMap: tiled(stone.bumpMap, 44, aloft ? 1.7 : 10), bumpScale: 5, roughness: 0.95, color: air.floor })); floor.rotation.x = -Math.PI / 2; floor.position.set(50, 0, aloft ? -0.1 : 6); floor.receiveShadow = true; scene.add(floor);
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
  if (site.id === 'region_volcano') {
    // Columns of cooled stone along a river that never cools.
    const block = rough('#6a5652'); const column = new THREE.MeshStandardMaterial({ map: stone.map, bumpMap: stone.bumpMap, bumpScale: 4, roughness: 0.9, flatShading: true, color: '#4b3f3e' }); const lava = new THREE.MeshBasicMaterial({ map: tiled(stone.map, 40, 1), color: new THREE.Color('#ff5a14').multiplyScalar(3.2), fog: false });
    many(new THREE.CylinderGeometry(0.5, 0.54, 7, 6), column, 170, (i) => { const row = i % 2; put.position.set(-8 + i * 0.68, [0.2, 1.7][row] - rand(i) * 1.9 - (Math.sin(i * 0.31) + 1) * 0.8, [-4.4, -5.6][row] - rand(i * 3) * 0.5); put.rotation.y = rand(i) * 3; }); many(new THREE.CylinderGeometry(0.34, 0.38, 1.4, 6), column, 60, (i) => { put.position.set(-6 + i * 1.8 + rand(i), -0.5 + rand(i * 3) * 0.6, i % 4 ? -2 - rand(i * 5) * 0.5 : 2.2 + rand(i) * 0.6); });
    const river = new THREE.Mesh(new THREE.PlaneGeometry(130, 2), lava); river.rotation.x = -Math.PI / 2; river.position.set(50, 0.05, -3.1); scene.add(river); for (let i = 0; i < 24; i += 1) { const glow = halo('#ff5a1c', 3.4); glow.position.set(-4 + i * 4.7, 0.5, -3.2); glow.material.opacity = 0.3; scene.add(glow); }
    for (const zone of site.rocks) for (let x = zone.from; x < zone.to; x += 1.7) { const crack = halo('#ff6a26', 0.8); crack.position.set(x + rand(x), 0.03, (rand(x * 3) - 0.5) * 2.4); crack.material.opacity = 0.4; scene.add(crack); }
    pebbles(block, 120); return { block, pulse };
  }
  if (aloft) {
    // A causeway of broken masonry with nothing under it but cloud.
    const block = rough('#c4bba6'); const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128; const c = canvas.getContext('2d')!; for (let i = 0; i < 9; i += 1) { const x = 30 + rand(i) * 68; const y = 62 + (rand(i + 4) - 0.5) * 34; const r = 20 + rand(i + 9) * 16; const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, '#ffffff66'); g.addColorStop(1, '#ffffff00'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); }
    const puff = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false, color: '#b9cbe4', opacity: 0.7 }); many(new THREE.PlaneGeometry(9, 5), puff, 90, (i) => { const low = i % 3 !== 0; put.position.set(-12 + i * 1.4, low ? -2.6 + rand(i) * 1.2 : 2 + rand(i) * 6, low ? 2.4 - rand(i * 3) * 6 : -9 - rand(i * 5) * 3); });
    many(hewn({ w: 2.5, h: 0.9, d: 0.8, seed: 431 }, 'stone', 6), block, 92, (i) => { const front = i % 2; put.position.set(-6 + Math.floor(i / 2) * 2.45 + front, -0.46 - rand(i) * 0.12, front ? 2.05 + rand(i) * 0.25 : -2.3 - rand(i) * 0.2); put.rotation.y = rand(i * 3) > 0.5 ? Math.PI : 0; }); many(hewn({ w: 2.2, h: 2.2, d: 2, seed: 432 }, 'stone', 5), block, 40, (i) => { put.position.set(-6 + i * 2.8, -1.7 - rand(i) * 0.8, -0.2); put.rotation.set(rand(i), rand(i * 3) * 3, 0); put.scale.setScalar(0.7 + rand(i * 7) * 0.6); });
    const isle = rough('#a3a58f'); many(hewn({ w: 3, h: 0.9, d: 2, seed: 433 }, 'stone', 6), isle, 16, (i) => { put.position.set(-4 + i * 6.8 + rand(i) * 2, 1.4 + rand(i * 3) * 3.6, -6.5 - rand(i * 5) * 3); }); many(new THREE.ConeGeometry(1.2, 2.6, 7), isle, 16, (i) => { put.position.set(-4 + i * 6.8 + rand(i) * 2, -0.2 + rand(i * 3) * 3.6, -6.5 - rand(i * 5) * 3); put.rotation.x = Math.PI; });
    many(hewn({ w: 0.7, h: 1.7, d: 0.7, seed: 434 }, 'stone', 6), block, 44, (i) => { const k = Math.floor(i / 2); const gone = rand(k * 3) > 0.6 && i % 2; put.position.set(-5 + k * 4.9 + rand(k), gone ? 0.36 : 0.85 + (i % 2) * 1.68, -1.95); put.rotation.z = gone ? 1.5 : 0; }); pebbles(block, 60); return { block, pulse };
  }
  if (site.id === 'region_sea') {
    // Drowned rock, weed that never stops swaying, and light that barely reaches the sand.
    const block = rough('#56786f'); const weed = new THREE.MeshStandardMaterial({ color: '#2f7a5c', roughness: 0.8, side: THREE.DoubleSide }); const coral = new THREE.MeshStandardMaterial({ color: '#c0607a', roughness: 0.8, flatShading: true }); const pale = new THREE.MeshStandardMaterial({ color: '#d8b48a', roughness: 0.85, flatShading: true });
    many(hewn({ w: 3.4, h: 3, d: 1.8, seed: 441 }, 'stone', 7), block, 60, (i) => { put.position.set(-10 + Math.floor(i / 2) * 3.8 + rand(i), 0.9 + (i % 2) * 2.9, -4.6 - rand(i) * 1.6); put.rotation.set(0, rand(i * 3) > 0.5 ? Math.PI : 0, (rand(i * 5) - 0.5) * 0.3); }); many(new THREE.TorusGeometry(2.6, 0.5, 7, 16, Math.PI), block, 9, (i) => { put.position.set(6 + i * 11.6, -0.2, -2.9); put.rotation.y = 0.3; });
    many(new THREE.PlaneGeometry(0.16, 3.4, 1, 6), weed, 150, (i) => { put.position.set(-8 + i * 0.76 + rand(i), 1.2 + rand(i * 3) * 0.6, i % 6 ? -2 - rand(i * 5) * 1.6 : 2.5 + rand(i) * 0.4); put.rotation.set(0, rand(i * 7) * 3, (rand(i * 9) - 0.5) * 0.5); put.scale.y = 0.4 + rand(i * 11) * 0.9; });
    for (const [material, seed] of [[coral, 1], [pale, 2]] as const) many(new THREE.ConeGeometry(0.09, 0.9, 5), material, 130, (i) => { const k = Math.floor(i / 5); put.position.set(-6 + k * 4.2 + seed * 1.7 + (rand(i) - 0.5) * 0.5, 0.36, k % 3 ? -1.9 - rand(k) * 0.6 : 2 + rand(k) * 0.4); put.rotation.set((rand(i * 3) - 0.5) * 1.2, 0, (rand(i * 5) - 0.5) * 1.4); });
    for (let i = 0; i < 12; i += 1) { const shaft = new THREE.Mesh(new THREE.PlaneGeometry(1 + rand(i), 9), new THREE.MeshBasicMaterial({ color: '#6fe0ff', transparent: true, opacity: 0.055, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); shaft.position.set(2 + i * 9, 3.8, -2); shaft.rotation.z = 0.28; scene.add(shaft); }
    pebbles(block, 70); return { block, pulse };
  }
  if (site.id === 'region_marsh') {
    // Dead trees over standing water, and caps that glow with what the ground breathes out.
    const block = rough('#5c6040'); const water = new THREE.MeshStandardMaterial({ color: '#27301a', roughness: 0.08, metalness: 0.5 }); const cap = new THREE.MeshStandardMaterial({ color: '#8f9a3a', emissive: '#a8d02a', emissiveIntensity: 0.35, roughness: 0.6 }); const reed = new THREE.MeshStandardMaterial({ color: '#7a7a3c', roughness: 1 });
    many(new THREE.CylinderGeometry(0.1, 0.34, 6.5, 7), timber, 44, (i) => { put.position.set(-8 + i * 2.55 + rand(i), 2.8, -2.7 - rand(i * 3) * 3.8); put.rotation.z = (rand(i * 5) - 0.5) * 0.36; }); many(new THREE.CylinderGeometry(0.03, 0.1, 2.3, 5), timber, 88, (i) => { const k = Math.floor(i / 2); put.position.set(-8 + k * 2.55 + rand(k) + (i % 2 ? 0.75 : -0.75), 3.6 + rand(i) * 1.8, -2.7 - rand(k * 3) * 3.8); put.rotation.z = i % 2 ? -1 : 1; });
    many(new THREE.CircleGeometry(1, 20), water, 50, (i) => { put.position.set(-6 + i * 2.2 + rand(i), 0.012 + i * 0.0002, i % 2 ? -1.9 - rand(i) : 1.9 + rand(i) * 1.6); put.rotation.x = -Math.PI / 2; put.scale.set(1 + rand(i * 3) * 1.3, 0.4 + rand(i * 5) * 0.5, 1); }); many(new THREE.ConeGeometry(0.025, 1.3, 4), reed, 260, (i) => { const k = Math.floor(i / 6); put.position.set(-6 + k * 2.5 + rand(i) * 0.9, 0.5, k % 3 ? -1.6 - rand(i * 3) * 0.7 : 1.9 + rand(i * 3) * 0.5); put.rotation.z = (rand(i * 7) - 0.5) * 0.5; });
    many(new THREE.SphereGeometry(0.2, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), cap, 70, (i) => { put.position.set(-6 + i * 1.6 + rand(i), 0.2 + rand(i * 3) * 0.25, i % 4 ? -1.7 - rand(i * 5) * 0.8 : 1.8 + rand(i) * 0.4); put.scale.setScalar(0.5 + rand(i * 7)); }); for (let i = 0; i < 26; i += 1) { const breath = halo('#a8d02a', 3 + rand(i) * 2); breath.position.set(-4 + i * 4.2, 0.5 + rand(i * 3) * 0.8, -1.8); breath.material.opacity = 0.09; scene.add(breath); }
    pebbles(block, 50); return { block, pulse };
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
