import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { INK, LIT } from './palette';

/** Three hard steps of light instead of a smooth fade, which gives the drawn look. */
function lightSteps(): THREE.DataTexture {
  const map = new THREE.DataTexture(new Uint8Array([120, 190, 255]), 3, 1, THREE.RedFormat);
  map.minFilter = map.magFilter = THREE.NearestFilter;
  map.needsUpdate = true;
  return map;
}

const gradientMap = lightSteps();

export const solidMaterial = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap });
/** Windows and lamps. Shared by every building, so a power cut darkens the whole colony at once. */
export const lampMaterial = new THREE.MeshBasicMaterial({ color: LIT });
export const inkMaterial = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });

const INK_WIDTH = 0.022;

type Vec = [x: number, y: number, z: number];

interface Placement {
  at?: Vec;
  turn?: Vec;
  scale?: Vec | number;
  /** Lamps glow and go dark when electricity runs out. */
  lamp?: boolean;
  /** Small details look better without their own outline. */
  outline?: boolean;
}

/** Collects simple shapes and melts them into at most three meshes, so a full colony stays cheap to draw. */
export class ModelKit {
  private readonly solids: THREE.BufferGeometry[] = [];
  private readonly lamps: THREE.BufferGeometry[] = [];
  private readonly outlines: THREE.BufferGeometry[] = [];

  add(shape: THREE.BufferGeometry, color: number, place: Placement = {}): this {
    const geometry = shape.index ? shape.toNonIndexed() : shape.clone();
    const scale = place.scale ?? 1;
    geometry.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(...(place.at ?? [0, 0, 0])),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...(place.turn ?? [0, 0, 0]))),
        typeof scale === 'number' ? new THREE.Vector3().setScalar(scale) : new THREE.Vector3(...scale),
      ),
    );
    geometry.deleteAttribute('uv');
    if (place.outline !== false && !place.lamp) {
      this.outlines.push(inkShell(geometry));
    }
    const tint = new THREE.Color(color);
    const colors = new Float32Array(geometry.getAttribute('position').count * 3);
    for (let i = 0; i < colors.length; i += 3) {
      tint.toArray(colors, i);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    (place.lamp ? this.lamps : this.solids).push(geometry);
    return this;
  }

  build(): THREE.Group {
    const group = new THREE.Group();
    const layers: [THREE.BufferGeometry[], THREE.Material, boolean][] = [
      [this.solids, solidMaterial, true],
      [this.lamps, lampMaterial, false],
      [this.outlines, inkMaterial, false],
    ];
    for (const [parts, material, shadows] of layers) {
      if (parts.length) {
        const mesh = new THREE.Mesh(mergeGeometries(parts), material);
        mesh.castShadow = mesh.receiveShadow = shadows;
        group.add(mesh);
      }
    }
    return group;
  }
}

/** The same shape pushed slightly outwards. Seen from behind, only its rim shows, as an ink line. */
function inkShell(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const bare = new THREE.BufferGeometry();
  bare.setAttribute('position', geometry.getAttribute('position').clone());
  const shell = mergeVertices(bare, 1e-3);
  shell.computeVertexNormals();
  const position = shell.getAttribute('position');
  const normal = shell.getAttribute('normal');
  for (let i = 0; i < position.count; i++) {
    position.setXYZ(
      i,
      position.getX(i) + normal.getX(i) * INK_WIDTH,
      position.getY(i) + normal.getY(i) * INK_WIDTH,
      position.getZ(i) + normal.getZ(i) * INK_WIDTH,
    );
  }
  const loose = shell.toNonIndexed();
  loose.deleteAttribute('normal');
  return loose;
}

export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const cylinder = (top: number, bottom: number, h: number, sides = 20) =>
  new THREE.CylinderGeometry(top, bottom, h, sides);
export const ball = (r: number, detail = 18) => new THREE.SphereGeometry(r, detail, Math.ceil(detail * 0.7));
export const halfBall = (r: number, detail = 20) =>
  new THREE.SphereGeometry(r, detail, Math.ceil(detail / 2), 0, Math.PI * 2, 0, Math.PI / 2);
export const ring = (r: number, tube: number, sides = 28) => new THREE.TorusGeometry(r, tube, 8, sides);
export const cone = (r: number, h: number, sides = 16) => new THREE.ConeGeometry(r, h, sides);

/** A flat slab cut from an outline, standing up and facing +z. */
export function slab(points: [number, number][], depth: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
}

/** Repeatable "random" numbers, so the Moon looks the same on every visit. */
export function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

/** Frees geometry only; the materials are shared. */
export function disposeModel(object: THREE.Object3D): void {
  object.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
    }
  });
}
