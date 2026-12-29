/** The workshop around the bench: furnace, shelves, hanging chains, wheel and crucible. */
import * as THREE from 'three';
import { FIGURE, type SigilKind } from './sigil';
import { halo, hewn, parts, rand, surfaceOf } from './golem3d';

function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, srgb = true) { const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h; draw(canvas.getContext('2d')!); const t = new THREE.CanvasTexture(canvas); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }

/** The transmutation circle, drawn from the very sigils the player can carve. */
export function circleTexture() {
  return canvasTexture(1024, 1024, (c) => {
    c.translate(512, 512); c.strokeStyle = '#fff'; c.lineCap = 'round'; c.lineJoin = 'round';
    for (const [r, w] of [[500, 5], [470, 2], [392, 2], [372, 5], [150, 3]]) { c.lineWidth = w; c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); }
    c.lineWidth = 4; for (const turn of [0, Math.PI / 3]) { c.beginPath(); for (let i = 0; i < 4; i += 1) { const a = turn - Math.PI / 2 + (i * Math.PI * 2) / 3; c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 372, Math.sin(a) * 372); } c.stroke(); }
    const marks: SigilKind[] = ['break', 'guard', 'haste', 'bear']; c.lineWidth = 5;
    for (let i = 0; i < 24; i += 1) { c.save(); c.rotate((i / 24) * Math.PI * 2); c.translate(0, -431); c.beginPath(); const path = FIGURE[marks[i % 4]].path; path.forEach(([x, y], k) => c[k ? 'lineTo' : 'moveTo'](x * 20, y * 20)); c.stroke(); c.restore(); }
  }, false);
}

const FIRE = `varying vec2 vUv; uniform float uTime, uPower; float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){ vec2 p=vUv; float f=0.,a=.5; vec2 q=vec2(p.x*3.4,p.y*2.2-uTime*1.3); for(int i=0;i<4;i++){f+=a*n(q);q=q*2.1+vec2(3.1,-uTime*.7);a*=.5;} float body=smoothstep(1.05,.05,p.y+.55*abs(p.x-.5)-f*.62+.12); float heat=body*(.55+f); vec3 col=mix(vec3(.22,.02,.0),vec3(1.,.28,.03),smoothstep(.1,.6,heat)); col=mix(col,vec3(1.,.82,.36),smoothstep(.62,1.15,heat)); gl_FragColor=vec4(col*(.1+heat*.42)*uPower,1.); #include <colorspace_fragment>
}`.replace(' #include', '\n#include');
const LIQUID = `varying vec2 vUv; uniform float uTime, uGlow; uniform vec3 uColor; float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){ vec2 p=vUv*2.-1.; float r=length(p); float a=atan(p.y,p.x)+uTime*(1.2+uGlow*3.)*(1.1-r); vec2 q=vec2(cos(a),sin(a))*r*2.6; float f=n(q*1.6+uTime*.3)*.6+n(q*4.-uTime*.5)*.4; float bub=smoothstep(.83,.95,n(p*9.+vec2(0.,uTime*1.7)))*.8; vec3 c=uColor*(.35+f*1.1+uGlow*.8)+bub*uColor+pow(max(0.,f),6.)*vec3(1.); gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>
}`;
const UV = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';

export interface Room {
  group: THREE.Group; wheel: THREE.Group; circle: THREE.MeshBasicMaterial; wallCircle: THREE.MeshBasicMaterial;
  crucible: { group: THREE.Group; setLevel(level: number): void; color: THREE.Color; glow: { value: number }; light: THREE.PointLight; stream: THREE.Mesh; streamMaterial: THREE.MeshBasicMaterial; surfaceY(): number };
  furnaceLight: THREE.PointLight; update(time: number, dt: number): void; stoke(): void;
}

export function buildRoom(): Room {
  const group = new THREE.Group(); const { brass, dark, steel, ball, ring } = parts(); const stone = surfaceOf('stone'); const wood = surfaceOf('wood');
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D = group) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
  const tiled = (t: THREE.Texture, x: number, y: number) => { const c = t.clone(); c.repeat.set(x, y); c.needsUpdate = true; return c; };

  const floor = mesh(new THREE.PlaneGeometry(18, 14), new THREE.MeshStandardMaterial({ map: canvasTexture(1024, 1024, (c) => {
    c.fillStyle = '#17130f'; c.fillRect(0, 0, 1024, 1024); for (let r = 0; r < 8; r += 1) for (let k = -1; k < 6; k += 1) { const x = k * 190 + (r % 2) * 95; const l = 34 + rand(r * 9 + k) * 20; c.fillStyle = `rgb(${l + 10},${l + 4},${l - 2})`; c.beginPath(); c.roundRect(x + 4, r * 128 + 4, 182, 120, 9); c.fill(); for (let i = 0; i < 60; i += 1) { c.fillStyle = `rgba(${rand(i + r) > 0.5 ? '255,235,210' : '0,0,0'},.05)`; c.fillRect(x + rand(i * 3 + k + r * 7) * 180, r * 128 + rand(i * 5 + k * 3 + r) * 120, 3 + rand(i) * 16, 2); } }
  }), roughness: 0.82, bumpMap: tiled(stone.bumpMap, 5, 4), bumpScale: 2 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.34; floor.castShadow = false; const floorMap = (floor.material as THREE.MeshStandardMaterial).map!; floorMap.wrapS = floorMap.wrapT = THREE.RepeatWrapping; floorMap.repeat.set(2.6, 2);

  // Masonry: real blocks near the furnace, a textured wall behind.
  const wall = mesh(new THREE.PlaneGeometry(18, 11), new THREE.MeshStandardMaterial({ color: '#8d8276', map: canvasTexture(1024, 1024, (c) => {
    c.fillStyle = '#0f0c0a'; c.fillRect(0, 0, 1024, 1024); for (let r = 0; r < 9; r += 1) for (let k = -1; k < 6; k += 1) { const x = k * 205 + (r % 2) * 102 + rand(r * 3 + k) * 8; const l = 40 + rand(r * 11 + k * 5) * 24; const g = c.createLinearGradient(0, r * 114, 0, r * 114 + 114); g.addColorStop(0, `rgb(${l + 22},${l + 15},${l + 9})`); g.addColorStop(1, `rgb(${l - 6},${l - 10},${l - 12})`); c.fillStyle = g; c.beginPath(); c.roundRect(x + 5, r * 114 + 5, 193, 104, 10); c.fill(); }
  }), bumpMap: tiled(stone.bumpMap, 6, 4), bumpScale: 4, roughness: 0.95 })); wall.position.set(0, 4.6, -3.1); wall.castShadow = false; const wallMap = (wall.material as THREE.MeshStandardMaterial).map!; wallMap.wrapS = wallMap.wrapT = THREE.RepeatWrapping; wallMap.repeat.set(2.4, 1.5);

  const fire = { uTime: { value: 0 }, uPower: { value: 1 } }; const mouth = new THREE.Shape(); mouth.moveTo(-0.62, 0); mouth.lineTo(-0.62, 0.95); mouth.absarc(0, 0.95, 0.62, Math.PI, 0, true); mouth.lineTo(0.62, 0); mouth.closePath();
  const mouthGeometry = new THREE.ShapeGeometry(mouth, 20); const muv = mouthGeometry.attributes.uv; for (let i = 0; i < muv.count; i += 1) muv.setXY(i, (muv.getX(i) + 0.62) / 1.24, muv.getY(i) / 1.57);
  const furnace = new THREE.Group(); furnace.position.set(-1.62, -0.05, -2.86); group.add(furnace);
  const flame = new THREE.Mesh(mouthGeometry, new THREE.ShaderMaterial({ uniforms: fire, vertexShader: UV, fragmentShader: FIRE })); furnace.add(flame);
  const masonry = new THREE.MeshStandardMaterial({ map: stone.map, bumpMap: stone.bumpMap, bumpScale: 5, roughness: 0.95, flatShading: true, vertexColors: true, color: '#8a7a6a' });
  for (let i = 0; i < 9; i += 1) { const a = Math.PI - (i / 8) * Math.PI; const b = mesh(hewn({ w: 0.36, h: 0.3, d: 0.4, seed: 100 + i }, 'stone', 6), masonry, furnace); b.position.set(Math.cos(a) * 0.82, 0.95 + Math.sin(a) * 0.82, 0.08); b.rotation.z = a; }
  for (let i = 0; i < 6; i += 1) { const b = mesh(hewn({ w: 0.42, h: 0.34, d: 0.42, seed: 120 + i }, 'stone', 6), masonry, furnace); b.position.set(i % 2 ? 0.83 : -0.83, 0.08 + Math.floor(i / 2) * 0.33, 0.08); }
  const hood = mesh(new THREE.CylinderGeometry(0.42, 1.12, 1.7, 4, 1), new THREE.MeshStandardMaterial({ color: '#3b2f25', metalness: 0.75, roughness: 0.5 }), furnace); hood.rotation.y = Math.PI / 4; hood.position.set(0, 2.75, 0.1); hood.scale.z = 0.5;
  for (let i = 0; i < 4; i += 1) { const bar = mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.22, 6), dark, furnace); bar.rotation.z = Math.PI / 2; bar.position.set(0, 0.12 + i * 0.09, 0.1); }
  const furnaceHalo = halo('#ff7a2c', 4.2); furnaceHalo.position.set(0, 0.8, 0.5); furnaceHalo.material.opacity = 0.42; furnace.add(furnaceHalo);
  const furnaceLight = new THREE.PointLight('#ff8238', 26, 9, 1.7); furnaceLight.position.set(-1.5, 1.0, -1.9); group.add(furnaceLight);

  // Shelf of essences and hanging tools on the right.
  const plank = new THREE.MeshStandardMaterial({ map: tiled(wood.map, 2, 0.4), bumpMap: tiled(wood.bumpMap, 2, 0.4), bumpScale: 2, roughness: 0.85, color: '#b79c82' }); const glass = ['#ff7a33', '#3f9dff', '#5ff0c8', '#e8b04a', '#b06cff'];
  for (let s = 0; s < 2; s += 1) { const y = 1.35 + s * 0.78; const board = mesh(new THREE.BoxGeometry(1.7, 0.06, 0.34), plank); board.position.set(1.72, y, -2.88);
    for (let i = 0; i < 6; i += 1) { const x = 1.06 + i * 0.25 + rand(i + s * 8) * 0.05; const h = 0.18 + rand(i * 3 + s) * 0.18; const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, h, 10), new THREE.MeshStandardMaterial({ color: glass[(i + s * 2) % 5], emissive: glass[(i + s * 2) % 5], emissiveIntensity: 0.55, roughness: 0.15 })); jar.position.set(x, y + 0.03 + h / 2, -2.84); group.add(jar); const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.07, 8), plank); cork.position.set(x, y + 0.06 + h, -2.84); group.add(cork); } }
  const tool = (x: number, y: number, length: number, head: () => THREE.Object3D) => { const g = new THREE.Group(); const handle = mesh(new THREE.CylinderGeometry(0.022, 0.026, length, 8), plank, g); handle.position.y = -length / 2; const top = head(); top.position.y = -length; g.add(top); g.position.set(x, y, -2.9); g.rotation.z = rand(x * 9) * 0.1 - 0.05; group.add(g); };
  tool(1.15, 1.18, 0.62, () => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.12), steel); m.castShadow = true; return m; }); tool(1.5, 1.18, 0.7, () => new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.2, 6).rotateX(Math.PI), steel)); tool(1.85, 1.18, 0.55, () => new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.02, 6, 16), steel)); tool(2.2, 1.18, 0.66, () => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.1), brass); return m; });

  const chains: THREE.InstancedMesh[] = []; for (const [x, z, n] of [[-0.95, -1.9, 15], [1.05, -2.1, 11], [2.0, -0.9, 13], [-2.1, -0.6, 10]] as const) { const inst = new THREE.InstancedMesh(new THREE.TorusGeometry(0.055, 0.016, 6, 10), dark, n); const m = new THREE.Object3D(); for (let i = 0; i < n; i += 1) { m.position.set(0, -i * 0.09, 0); m.rotation.set(0, i % 2 ? Math.PI / 2 : 0, 0); m.scale.set(0.8, 1.15, 0.8); m.updateMatrix(); inst.setMatrixAt(i, m.matrix); } inst.position.set(x, 4.5, z); chains.push(inst); group.add(inst); }

  const circleMap = circleTexture(); const wallCircle = new THREE.MeshBasicMaterial({ map: circleMap, alphaMap: circleMap, color: '#c99a55', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.4 });
  const wallRing = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3), wallCircle); wallRing.position.set(0.05, 2.75, -3.02); group.add(wallRing);

  const chalk = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.5, color: '#e9dcc4', map: canvasTexture(256, 256, (c) => { c.translate(128, 128); c.lineCap = 'round'; for (let k = 0; k < 3; k += 1) { c.strokeStyle = `rgba(255,255,255,${0.75 - k * 0.22})`; c.lineWidth = 7 - k * 2; c.beginPath(); FIGURE.float.path.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x * 100 + (rand(i + k * 60) - 0.5) * 3, y * 100 + (rand(i * 2 + k * 60) - 0.5) * 3)); c.stroke(); } }) });
  const scribble = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.46), chalk); scribble.position.set(0.98, 2.62, -3.05); scribble.rotation.z = 0.2; group.add(scribble);

  // The turning wheel the golem stands on.
  const wheel = new THREE.Group(); group.add(wheel); const top = mesh(new THREE.CylinderGeometry(1.24, 1.3, 0.16, 48), new THREE.MeshStandardMaterial({ map: tiled(stone.map, 3, 3), bumpMap: tiled(stone.bumpMap, 3, 3), bumpScale: 3, roughness: 0.85, color: '#9b9083' }), wheel); top.position.y = -0.08;
  const rim = mesh(ring, brass, wheel); rim.scale.set(1.29, 1.29, 0.18); rim.rotation.x = Math.PI / 2; rim.position.y = -0.05; for (let i = 0; i < 16; i += 1) { const a = (i / 16) * Math.PI * 2; const stud = mesh(ball, brass, wheel); stud.scale.setScalar(0.035); stud.position.set(Math.cos(a) * 1.33, -0.04, Math.sin(a) * 1.33); }
  const circle = new THREE.MeshBasicMaterial({ map: circleMap, alphaMap: circleMap, color: '#6ff0d8', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.35 }); const disc = new THREE.Mesh(new THREE.PlaneGeometry(2.36, 2.36), circle); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.004; wheel.add(disc);
  const base = mesh(new THREE.CylinderGeometry(0.7, 1.0, 0.26, 12), dark); base.position.y = -0.28;

  // The crucible, wheeled in front of the bench when a reactor is being made.
  const cg = new THREE.Group(); group.add(cg); const pot = mesh(new THREE.LatheGeometry([[0.02, 0], [0.22, 0.02], [0.38, 0.14], [0.45, 0.34], [0.42, 0.52], [0.47, 0.58], [0.44, 0.6], [0.385, 0.52], [0.4, 0.34], [0.33, 0.17], [0.02, 0.08]].map(([x, y]) => new THREE.Vector2(x, y)), 36), new THREE.MeshStandardMaterial({ color: '#3a3532', metalness: 0.7, roughness: 0.55, bumpMap: tiled(surfaceOf('iron').bumpMap, 4, 1), bumpScale: 2, side: THREE.DoubleSide }), cg);
  const lip = mesh(ring, brass, cg); lip.scale.set(0.45, 0.45, 0.14); lip.rotation.x = Math.PI / 2; lip.position.y = 0.59; for (let i = 0; i < 3; i += 1) { const a = (i / 3) * Math.PI * 2 + 0.5; const from = new THREE.Vector3(Math.cos(a) * 0.36, 0.22, Math.sin(a) * 0.36); const to = new THREE.Vector3(Math.cos(a) * 0.5, -0.24, Math.sin(a) * 0.5); const leg = mesh(new THREE.CylinderGeometry(0.036, 0.028, from.distanceTo(to), 8), brass, cg); leg.position.copy(from).lerp(to, 0.5); leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), from.clone().sub(to).normalize()); }
  const color = new THREE.Color('#222'); const glow = { value: 0 }; const liquidTime = { value: 0 }; const liquid = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.ShaderMaterial({ uniforms: { uTime: liquidTime, uGlow: glow, uColor: { value: color } }, vertexShader: UV, fragmentShader: LIQUID })); liquid.rotation.x = -Math.PI / 2; cg.add(liquid);
  const light = new THREE.PointLight('#fff', 0, 3.4, 1.6); light.position.y = 0.95; cg.add(light); const streamMaterial = new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }); const streamGeometry = new THREE.CylinderGeometry(0.012, 0.028, 1, 10); streamGeometry.translate(0, 0.5, 0); const stream = new THREE.Mesh(streamGeometry, streamMaterial); stream.visible = false; cg.add(stream); void pot;
  let level = 0; const surfaceY = () => 0.12 + level * 0.4;
  const setLevel = (value: number) => { level = value; liquid.visible = value > 0.01; liquid.position.y = surfaceY(); const y = surfaceY(); liquid.scale.setScalar(y < 0.17 ? 0.24 : y < 0.34 ? 0.33 + (y - 0.17) * 0.4 : 0.4 - Math.max(0, y - 0.34) * 0.05); }; setLevel(0);

  let stoked = 0;
  return {
    group, wheel, circle, wallCircle, furnaceLight, crucible: { group: cg, setLevel, color, glow, light, stream, streamMaterial, surfaceY },
    stoke() { stoked = 1; },
    update(time, dt) { fire.uTime.value = time; stoked = Math.max(0, stoked - dt * 0.8); const flick = 0.85 + 0.15 * Math.sin(time * 11) * Math.sin(time * 6.3) + stoked * 0.8; fire.uPower.value = 1 + stoked * 0.8; furnaceLight.intensity = 26 * flick; furnaceHalo.material.opacity = 0.22 * flick; liquidTime.value = time; wallRing.rotation.z = time * 0.03; chains.forEach((c, i) => { c.rotation.z = Math.sin(time * 0.6 + i * 2) * 0.02; }); },
  };
}
