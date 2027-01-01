import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PLOT_SIZE } from './dome';
import { ball, box, seeded, solidMaterial } from './kit';
import { ORANGE, PANEL_BLUE, SUIT } from './palette';

const MOST_SHOWN = 48;
const SPEED = 0.55;

interface Walker {
  /** Street corners between plots, counted in half plots from the centre. */
  from: [number, number];
  to: [number, number];
  progress: number;
  phase: number;
}

/** Small figures in space suits who walk the streets between the plots. */
export class Colonists {
  readonly object: THREE.InstancedMesh;
  private readonly random = seeded(31);
  private readonly walkers: Walker[] = [];
  private grid = 5;

  constructor() {
    this.object = new THREE.InstancedMesh(figure(), solidMaterial, MOST_SHOWN);
    this.object.castShadow = true;
    this.object.frustumCulled = false;
    this.object.count = 0;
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
    this.object.count = wanted;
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
      // Low gravity: every step is a small hop.
      const hop = Math.abs(Math.sin(time * 4 + w.phase)) * 0.09;
      // Keep to the right, so people do not walk through each other.
      at.set(
        w.from[0] + dx * w.progress - Math.sign(dz) * 0.08,
        hop,
        w.from[1] + dz * w.progress + Math.sign(dx) * 0.08,
      );
      turn.setFromAxisAngle(up, Math.atan2(dx, dz));
      this.object.setMatrixAt(i, matrix.compose(at, turn, size));
    });
    this.object.instanceMatrix.needsUpdate = true;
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

function figure(): THREE.BufferGeometry {
  const parts: [THREE.BufferGeometry, number][] = [
    [new THREE.CapsuleGeometry(0.075, 0.1, 4, 10).translate(0, 0.17, 0), SUIT],
    [ball(0.085, 12).translate(0, 0.35, 0), SUIT],
    [ball(0.066, 10).translate(0, 0.355, 0.032), PANEL_BLUE],
    [box(0.12, 0.15, 0.07).translate(0, 0.21, -0.09), ORANGE],
  ];
  return mergeGeometries(
    parts.map(([shape, color]) => {
      const geometry = shape.toNonIndexed();
      geometry.deleteAttribute('uv');
      const tint = new THREE.Color(color);
      const colors = new Float32Array(geometry.getAttribute('position').count * 3);
      for (let i = 0; i < colors.length; i += 3) {
        tint.toArray(colors, i);
      }
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      return geometry;
    }),
  );
}
