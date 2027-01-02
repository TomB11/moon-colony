import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAMPLIGHT } from './palette';
import { brickTile, grassTile, metalTile, plasterTile, roofTile, stoneTile, woodTile } from './textures';

interface FinishLook extends THREE.MeshStandardMaterialParameters {
  /** Brightness pattern; it colours the surface and makes it uneven. */
  pattern?: THREE.Texture;
  /** How strongly the pattern stands out as relief. */
  relief?: number;
}

function surface({ pattern, relief, ...look }: FinishLook): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    ...(pattern && { map: pattern }),
    ...(pattern && relief && { bumpMap: pattern, bumpScale: relief }),
    ...look,
  });
}

const wideGrass = grassTile.clone();
wideGrass.repeat.set(9, 9);

const LAMP_GLOW = 0.6;

/** What things are made of. Every building shares these materials. */
const FINISHES = {
  plaster: surface({ pattern: plasterTile, roughness: 0.92 }),
  stone: surface({ pattern: stoneTile, relief: 0.6, roughness: 0.85 }),
  brick: surface({ pattern: brickTile, relief: 0.8, roughness: 0.9 }),
  roof: surface({ pattern: roofTile, relief: 0.8, roughness: 0.8 }),
  wood: surface({ pattern: woodTile, roughness: 0.75 }),
  paint: surface({ pattern: metalTile, roughness: 0.42, metalness: 0.1 }),
  metal: surface({ pattern: metalTile, roughness: 0.34, metalness: 0.85 }),
  grass: surface({ pattern: grassTile, relief: 1, roughness: 1 }),
  /** Grass laid out as one big disc; the pattern repeats across it. */
  lawn: surface({ pattern: wideGrass, roughness: 1 }),
  leaves: surface({ roughness: 0.85, side: THREE.DoubleSide }),
  /** Clothes, skin and hair. */
  cloth: surface({ roughness: 0.85 }),
  /** Window panes and water. */
  glass: surface({ roughness: 0.08, metalness: 0.35 }),
  solar: surface({ roughness: 0.22, metalness: 0.45 }),
  /** Windows of rooms in use, and lamps. They go dark together when electricity runs out. */
  lamp: surface({ roughness: 0.25, emissive: LAMPLIGHT, emissiveIntensity: LAMP_GLOW }),
};
export type Finish = keyof typeof FINISHES;

export function setPower(on: boolean): void {
  FINISHES.lamp.emissiveIntensity = on ? LAMP_GLOW : 0;
}

export const material = (finish: Finish): THREE.MeshStandardMaterial => FINISHES[finish];

type Vec = [x: number, y: number, z: number];

export interface Placement {
  at?: Vec;
  turn?: Vec;
  scale?: Vec | number;
}

/** Patterns repeat this many times per unit. One unit is about ten metres. */
const PATTERN_DENSITY = 1.6;

/** Collects simple shapes and melts them into one mesh per material, so a full colony stays cheap to draw. */
export class ModelKit {
  private readonly parts = new Map<Finish, THREE.BufferGeometry[]>();

  add(shape: THREE.BufferGeometry, finish: Finish, color: number, place: Placement = {}): this {
    const geometry = shape.index ? shape.toNonIndexed() : shape.clone();
    const scale = place.scale ?? 1;
    const size = typeof scale === 'number' ? new THREE.Vector3().setScalar(scale) : new THREE.Vector3(...scale);
    layPattern(geometry, size);
    geometry.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(...(place.at ?? [0, 0, 0])),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...(place.turn ?? [0, 0, 0]))),
        size,
      ),
    );
    paint(geometry, color);
    const list = this.parts.get(finish) ?? [];
    list.push(geometry);
    this.parts.set(finish, list);
    return this;
  }

  build(): THREE.Group {
    const group = new THREE.Group();
    for (const [finish, parts] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(parts), FINISHES[finish]);
      mesh.name = finish;
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }
}

/** One drawing of a model that can stand in many places; each layer is named after its material. */
export function instanced(model: THREE.Group, most: number): THREE.InstancedMesh[] {
  return (model.children as THREE.Mesh[]).map((part) => {
    const layer = new THREE.InstancedMesh(part.geometry, part.material, most);
    layer.name = part.name;
    layer.castShadow = true;
    layer.frustumCulled = false;
    layer.count = 0;
    return layer;
  });
}

/** Gives every face a texture position by looking at it straight on, so patterns keep one size everywhere. */
function layPattern(geometry: THREE.BufferGeometry, size: THREE.Vector3): void {
  const position = geometry.getAttribute('position');
  const uvs = new Float32Array(position.count * 2);
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i).multiply(size);
    b.fromBufferAttribute(position, i + 1).multiply(size);
    c.fromBufferAttribute(position, i + 2).multiply(size);
    const normal = b.clone().sub(a).cross(c.clone().sub(a));
    const [nx, ny, nz] = [Math.abs(normal.x), Math.abs(normal.y), Math.abs(normal.z)];
    [a, b, c].forEach((p, k) => {
      const [u, v] = ny >= nx && ny >= nz ? [p.x, p.z] : nx >= nz ? [p.z, p.y] : [p.x, p.y];
      uvs.set([u * PATTERN_DENSITY, v * PATTERN_DENSITY], (i + k) * 2);
    });
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

/** One colour, darker near the ground, where less light gets in. */
export function paint(geometry: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const tint = new THREE.Color(color);
  const position = geometry.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const open = 0.74 + 0.26 * THREE.MathUtils.smoothstep(position.getY(i), 0, 0.3);
    colors.set([tint.r * open, tint.g * open, tint.b * open], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const cylinder = (top: number, bottom: number, h: number, sides = 20) =>
  new THREE.CylinderGeometry(top, bottom, h, sides);
export const ball = (r: number, detail = 18) => new THREE.SphereGeometry(r, detail, Math.ceil(detail * 0.7));
export const ring = (r: number, tube: number, sides = 28) => new THREE.TorusGeometry(r, tube, 8, sides);
export const cone = (r: number, h: number, sides = 16) => new THREE.ConeGeometry(r, h, sides);

/** A flat slab cut from an outline, standing up and facing +z. */
export function slab(points: [number, number][], depth: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
}

/** A roof with two slopes; the ridge runs along x. */
export function gable(w: number, h: number, d: number): THREE.BufferGeometry {
  return slab(
    [
      [-d / 2, 0],
      [d / 2, 0],
      [0, h],
    ],
    w,
  ).rotateY(Math.PI / 2);
}

/** A straight bar between two points. */
export function bar(from: Vec, to: Vec, thickness: number): THREE.BufferGeometry {
  const a = new THREE.Vector3(...from);
  const along = new THREE.Vector3(...to).sub(a);
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.clone().normalize());
  const middle = a.addScaledVector(along, 0.5);
  return new THREE.CylinderGeometry(thickness, thickness, along.length(), 6)
    .applyQuaternion(turn)
    .translate(middle.x, middle.y, middle.z);
}

/** Frees geometry only; the materials are shared. */
export function disposeModel(object: THREE.Object3D): void {
  object.traverse((child) => {
    if (child instanceof THREE.Mesh || child instanceof THREE.Points) {
      child.geometry.dispose();
    }
  });
}
