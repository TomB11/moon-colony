import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Plot } from '../game/model';
import { ReachTint } from '../game/reach';
import { PLOT_SIZE } from './dome';

const GOOD = new THREE.Color(0x35d86a);
const BAD = new THREE.Color(0xff4a3a);
/** The largest reach has 24 plots. */
const MOST = 24;
/** Half of a mark. It is a little smaller than a plot, so neighbouring marks stay apart. */
const HALF = 0.96;
const WIDTH = 0.07;

const bar = (x: number, z: number, width: number, depth: number) =>
  new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2).translate(x, 0, z);

/** Four sides, each of the given pieces along it. */
function frame(pieces: [at: number, length: number][]): THREE.BufferGeometry {
  const line = HALF - WIDTH / 2;
  return mergeGeometries(
    pieces.flatMap(([at, length]) => [
      bar(at, -line, length, WIDTH),
      bar(at, line, length, WIDTH),
      bar(-line, at, WIDTH, length),
      bar(line, at, WIDTH, length),
    ]),
  );
}

/**
 * Frames around the plots that a building changes. What an upgrade would add is dashed.
 * They are drawn over the buildings, because in a dense town nothing of the ground can be seen.
 */
export class ReachMarks {
  readonly object = new THREE.Group();
  private readonly fill = marks(bar(0, 0, HALF * 2, HALF * 2), 0.24);
  private readonly solid = marks(frame([[0, HALF * 2]]), 0.9);
  private readonly dashed = marks(frame([-0.78, -0.39, 0, 0.39, 0.78].map((at): [number, number] => [at, 0.24])), 1);

  constructor() {
    this.object.add(this.fill, this.solid, this.dashed);
  }

  show(plots: (Plot & { tint: ReachTint })[]): void {
    const now = plots.filter(({ tint }) => tint === 'help' || tint === 'harm');
    const next = plots.filter(({ tint }) => tint === 'helpNext' || tint === 'harmNext');
    for (const [mesh, shown] of [
      [this.fill, now],
      [this.solid, now],
      [this.dashed, next],
    ] as const) {
      mesh.count = shown.length;
      mesh.visible = shown.length > 0;
      shown.forEach(({ row, col, tint }, i) => {
        mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(col * PLOT_SIZE, 0.014, row * PLOT_SIZE));
        mesh.setColorAt(i, tint.startsWith('help') ? GOOD : BAD);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) {
        mesh.instanceColor.needsUpdate = true;
      }
    }
  }
}

function marks(shape: THREE.BufferGeometry, opacity: number): THREE.InstancedMesh {
  const look = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new THREE.InstancedMesh(shape, look, MOST);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  mesh.visible = false;
  return mesh;
}
