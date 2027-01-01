import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PLOT_SIZE, STREET_DEPTH } from './dome';
import { ball, cylinder, material } from './kit';
import { seeded } from './textures';

const MOST_SHOWN = 48;
const SPEED = 0.34;
const COATS = [0x3f5f7d, 0x8c3b32, 0xd8d2c4, 0x4d6b4a, 0xb98a3a, 0x59606b, 0x7d5a78, 0x2f3b4c];

interface Walker {
  /** Street corners between plots, counted in half plots from the centre. */
  from: [number, number];
  to: [number, number];
  progress: number;
  phase: number;
}

/** The people of the colony, who walk the streets between the plots. */
export class Colonists {
  readonly object = new THREE.Group();
  private readonly layers: THREE.InstancedMesh[];
  private readonly random = seeded(31);
  private readonly walkers: Walker[] = [];
  private grid = 5;

  constructor() {
    this.layers = [coat(), person()].map((shape) => new THREE.InstancedMesh(shape, material('plaster'), MOST_SHOWN));
    for (const layer of this.layers) {
      layer.castShadow = true;
      layer.frustumCulled = false;
      layer.count = 0;
    }
    for (let i = 0; i < MOST_SHOWN; i++) {
      this.layers[0].setColorAt(i, new THREE.Color(COATS[i % COATS.length]));
    }
    this.object.add(...this.layers);
  }

  show(count: number, grid: number): void {
    this.grid = grid;
    const wanted = Math.min(count, MOST_SHOWN);
    this.walkers.length = Math.min(this.walkers.length, wanted);
    while (this.walkers.length < wanted) {
      const corner: [number, number] = this.walkers.length % 2 ? [1, 1] : [-1, 1];
      this.walkers.push({
        from: corner,
        to: this.nextCorner(corner),
        progress: this.random(),
        phase: this.random() * 6,
      });
    }
    this.layers.forEach((layer) => (layer.count = wanted));
  }

  update(delta: number, time: number): void {
    const matrix = new THREE.Matrix4();
    const turn = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const at = new THREE.Vector3();
    const size = new THREE.Vector3(1, 1, 1);
    this.walkers.forEach((w, i) => {
      w.progress += (delta * SPEED) / PLOT_SIZE;
      if (w.progress >= 1) {
        const came = w.from;
        w.from = w.to;
        w.to = this.nextCorner(w.from, came);
        w.progress = 0;
      }
      const dx = w.to[0] - w.from[0];
      const dz = w.to[1] - w.from[1];
      // Low gravity: every step is a slight hop.
      const hop = Math.abs(Math.sin(time * 3.4 + w.phase)) * 0.03 - STREET_DEPTH;
      // Keep to the right, so people do not walk through each other.
      at.set(
        w.from[0] + dx * w.progress - Math.sign(dz) * 0.08,
        hop,
        w.from[1] + dz * w.progress + Math.sign(dx) * 0.08,
      );
      turn.setFromAxisAngle(up, Math.atan2(dx, dz));
      matrix.compose(at, turn, size);
      this.layers.forEach((layer) => layer.setMatrixAt(i, matrix));
    });
    this.layers.forEach((layer) => (layer.instanceMatrix.needsUpdate = true));
  }

  private nextCorner(at: [number, number], avoid?: [number, number]): [number, number] {
    const edge = this.grid;
    const options = (
      [
        [at[0] + 2, at[1]],
        [at[0] - 2, at[1]],
        [at[0], at[1] + 2],
        [at[0], at[1] - 2],
      ] as [number, number][]
    ).filter(([x, z]) => Math.abs(x) <= edge && Math.abs(z) <= edge && !(x === avoid?.[0] && z === avoid[1]));
    return options[Math.floor(this.random() * options.length)];
  }
}

/** People in everyday clothes: the coat takes the colour of each person, the rest is shared. */
function coat(): THREE.BufferGeometry {
  return merge([
    [new THREE.CapsuleGeometry(0.033, 0.055, 4, 10).translate(0, 0.138, 0), 0xffffff],
    [new THREE.CapsuleGeometry(0.011, 0.06, 3, 6).rotateZ(0.14).translate(-0.042, 0.135, 0), 0xffffff],
    [new THREE.CapsuleGeometry(0.011, 0.06, 3, 6).rotateZ(-0.14).translate(0.042, 0.135, 0), 0xffffff],
  ]);
}

function person(): THREE.BufferGeometry {
  return merge([
    [cylinder(0.013, 0.011, 0.1, 8).translate(-0.016, 0.05, 0.008), 0x2b3038],
    [cylinder(0.013, 0.011, 0.1, 8).translate(0.016, 0.05, -0.008), 0x2b3038],
    [ball(0.024, 10).translate(0, 0.215, 0), 0xb98567],
    [ball(0.026, 10).translate(0, 0.222, -0.005), 0x3a2b20],
  ]);
}

function merge(parts: [THREE.BufferGeometry, number][]): THREE.BufferGeometry {
  return mergeGeometries(
    parts.map(([shape, color]) => {
      const geometry = shape.index ? shape.toNonIndexed() : shape;
      const tint = new THREE.Color(color);
      const count = geometry.getAttribute('position').count;
      const colors = Float32Array.from({ length: count * 3 }, (_, i) => tint.toArray()[i % 3]);
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      return geometry;
    }),
  );
}
