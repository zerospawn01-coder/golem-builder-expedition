/** The last room of the works: a doorway, and the first golem that ever walked, sitting where it stopped. */
import * as THREE from 'three';
import { halo, hewn, oreMaterial, parts } from './golem3d';
import { FIRST_COLOR } from './model';

export class LastRoom {
  readonly group = new THREE.Group(); private slab: THREE.Mesh; private body = new THREE.Group(); private light = halo(FIRST_COLOR, 2.2); private lamp = new THREE.PointLight(FIRST_COLOR, 0, 6, 1.6); private ember: THREE.MeshBasicMaterial;

  constructor(x: number) {
    const { group } = this; const { dark, brass } = parts(); const wall = oreMaterial('stone'); const old = new THREE.MeshStandardMaterial({ map: (wall as THREE.MeshStandardMaterial).map, bumpMap: (wall as THREE.MeshStandardMaterial).bumpMap, bumpScale: 4, roughness: 1, color: '#c9bda6' });
    const put = (geometry: THREE.BufferGeometry, material: THREE.Material, at: [number, number, number], turn: [number, number, number] = [0, 0, 0], to: THREE.Object3D = group) => { const m = new THREE.Mesh(geometry, material); m.position.set(...at); m.rotation.set(...turn); m.castShadow = m.receiveShadow = true; to.add(m); return m; };
    // The alcove: two posts, a lintel, and nothing but dark behind.
    put(new THREE.PlaneGeometry(3.4, 3.7), new THREE.MeshBasicMaterial({ color: '#050403' }), [0, 1.85, -1.28]); for (const s of [-1, 1]) put(hewn({ w: 0.62, h: 3.9, d: 0.9, seed: 520 + s }, 'stone', 7), wall, [s * 1.95, 1.95, -1.1]); put(hewn({ w: 4.8, h: 0.62, d: 1, seed: 523 }, 'stone', 7), wall, [0, 4.1, -1.1]); put(hewn({ w: 2, h: 0.62, d: 0.9, seed: 524 }, 'stone', 7), wall, [0, 0.31, -0.95]);
    // It sits with its hands on its knees and its head bowed, plainer than anything made since.
    const { body } = this; body.position.set(0, 0.62, -0.92); group.add(body); const part = (shape: Parameters<typeof hewn>[0], at: [number, number, number], turn?: [number, number, number]) => put(hewn(shape, 'stone', 7), old, at, turn, body);
    part({ w: 0.98, h: 1, d: 0.62, seed: 531, bottom: 0.8 }, [0, 0.54, 0], [0.12, 0, 0]); part({ w: 0.46, h: 0.44, d: 0.44, seed: 532 }, [0, 1.2, 0.2], [0.5, 0, 0]);
    for (const s of [-1, 1]) { part({ w: 0.4, h: 0.38, d: 0.86, seed: 534 + s }, [s * 0.29, 0.14, 0.52]); part({ w: 0.36, h: 0.74, d: 0.38, seed: 537 + s }, [s * 0.3, -0.27, 0.86]); part({ w: 0.32, h: 0.72, d: 0.34, seed: 540 + s }, [s * 0.66, 0.68, 0.08], [-0.24, 0, s * 0.1]); part({ w: 0.29, h: 0.72, d: 0.3, seed: 543 + s }, [s * 0.6, 0.4, 0.46], [-1.2, 0, -s * 0.14]); }
    put(new THREE.CircleGeometry(0.15, 22), new THREE.MeshBasicMaterial({ color: '#040302' }), [0, 0.66, 0.36], [0.12, 0, 0], body); put(new THREE.TorusGeometry(0.17, 0.03, 8, 26), brass, [0, 0.66, 0.37], [0.12, 0, 0], body); this.ember = new THREE.MeshBasicMaterial({ color: FIRST_COLOR }); const heart = put(new THREE.SphereGeometry(0.1, 16, 12), this.ember, [0, 0.66, 0.38], [0, 0, 0], body); heart.castShadow = false;
    this.light.position.set(0, 0.66, 0.5); body.add(this.light); this.lamp.position.set(0, 0.9, 1.3); body.add(this.lamp);
    this.slab = put(hewn({ w: 3.9, h: 3.95, d: 0.3, seed: 526, top: 1, bottom: 1 }, 'stone', 7), wall, [0, 1.95, -0.72]); for (const y of [1.15, 1.9, 2.65]) put(new THREE.BoxGeometry(2.3, 0.05, 0.04), y === 1.9 ? brass : dark, [0, y - 1.87, 0.17], [0, 0, 0], this.slab); group.position.x = x;
  }

  /** Shut until the three records say where it is; lit for as long as the heart is there. */
  update(time: number, open: boolean, asleep: boolean) {
    this.slab.visible = !open; this.body.visible = open; const beat = 0.62 + 0.38 * Math.sin(time * 1.1) ** 2; this.ember.color.set(asleep ? FIRST_COLOR : '#040302').multiplyScalar(asleep ? beat : 1); this.light.visible = open && asleep; this.light.material.opacity = 0.75 * beat; this.lamp.intensity = open && asleep ? 5 * beat : 0;
  }
}
