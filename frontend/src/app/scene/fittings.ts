import * as THREE from 'three';
import { ModelKit, ball, box, cylinder } from './kit';
import { BARK, BLACK, CONCRETE, LAMPLIGHT, LEAF, LEAF_LIGHT, STEEL, STEEL_DARK, WHITE_PAINT, WOOD } from './palette';
import { seeded } from './textures';

/** Parts that many buildings share: windows, roofs, trees and street furniture. */

const { PI } = Math;
export const PANE = 0x28343d;
/** Height of one storey. */
export const STOREY = 0.3;

type Spot = { at: [number, number, number]; turn: [number, number, number] };

/** Places things on a wall: along it, up, and out from it. Facing 0 looks to +z, a quarter turn to +x. */
export function onWall(
  [x, y, z]: [number, number, number],
  facing: number,
): (along: number, up: number, out: number) => Spot {
  const [sin, cos] = [Math.sin(facing), Math.cos(facing)];
  return (along, up, out) => ({
    at: [x + along * cos + out * sin, y + up, z - along * sin + out * cos],
    turn: [0, facing, 0],
  });
}

/** The four walls of a house: which way each faces, where its middle is and how long it is. */
export function wallsOf(w: number, d: number, [x, z]: [number, number]) {
  return [
    { facing: 0, x, z: z + d / 2, length: w },
    { facing: PI / 2, x: x + w / 2, z, length: d },
    { facing: PI, x, z: z - d / 2, length: w },
    { facing: -PI / 2, x: x - w / 2, z, length: d },
  ];
}

interface WindowRow {
  /** Middle of the wall at ground level. */
  at: [x: number, y: number, z: number];
  /** The way the wall faces, as a turn around the vertical axis. 0 faces +z. */
  facing?: number;
  width: number;
  floors: number;
  columns: number;
  size?: [width: number, height: number];
  frame?: number;
  /** Columns left free, for doors. */
  skip?: (floor: number, column: number) => boolean;
  balconies?: boolean;
}

/** Framed windows with sills in a regular grid. About a third of the rooms have their lights on. */
export function addWindows(kit: ModelKit, row: WindowRow): void {
  const { at, facing = 0, width, floors, columns, size = [0.1, 0.15], frame = WHITE_PAINT } = row;
  const [w, h] = size;
  const place = onWall(at, facing);
  for (let floor = 0; floor < floors; floor++) {
    for (let column = 0; column < columns; column++) {
      if (row.skip?.(floor, column)) {
        continue;
      }
      const x = ((column + 0.5) / columns - 0.5) * width;
      const y = (floor + 0.52) * STOREY;
      const lit = (floor * 5 + column * 3 + Math.round(facing * 4)) % 7 < 2;
      kit.add(box(w + 0.03, h + 0.03, 0.014), 'paint', frame, place(x, y, 0.004));
      kit.add(box(w, h, 0.01), lit ? 'lamp' : 'glass', lit ? 0xc99c62 : PANE, place(x, y, 0.009));
      kit.add(box(0.008, h, 0.012), 'paint', frame, place(x, y, 0.011));
      kit.add(box(w + 0.05, 0.014, 0.035), 'plaster', CONCRETE, place(x, y - h / 2 - 0.02, 0.012));
      if (row.balconies && floor > 0) {
        kit.add(box(w + 0.1, 0.02, 0.1), 'plaster', CONCRETE, place(x, y - h / 2 - 0.03, 0.05));
        kit.add(box(w + 0.1, 0.07, 0.008), 'glass', 0x8fa3a8, place(x, y - h / 2 + 0.02, 0.1));
        kit.add(box(w + 0.1, 0.01, 0.014), 'metal', STEEL_DARK, place(x, y - h / 2 + 0.06, 0.1));
      }
    }
  }
}

/** A flat roof with a raised edge. */
export function addFlatRoof(kit: ModelKit, w: number, d: number, y: number, at: [number, number], edge: number): void {
  const [x, z] = at;
  kit.add(box(w, 0.03, d), 'plaster', 0x6f6d69, { at: [x, y + 0.015, z] });
  for (const side of [-1, 1]) {
    kit.add(box(w + 0.05, 0.08, 0.035), 'plaster', edge, { at: [x, y + 0.03, z + (side * d) / 2] });
    kit.add(box(0.035, 0.08, d + 0.05), 'plaster', edge, { at: [x + (side * w) / 2, y + 0.03, z] });
  }
}

/** Air conditioning, as on any roof in town. */
export function addRoofUnit(kit: ModelKit, x: number, y: number, z: number, scale = 1): void {
  kit.add(box(0.18 * scale, 0.1 * scale, 0.13 * scale), 'paint', 0xc4c6c4, { at: [x, y + 0.05 * scale, z] });
  kit.add(cylinder(0.045 * scale, 0.045 * scale, 0.012, 14), 'metal', STEEL_DARK, { at: [x, y + 0.105 * scale, z] });
  kit.add(box(0.185 * scale, 0.012, 0.135 * scale), 'metal', STEEL_DARK, { at: [x, y + 0.02, z] });
}

/** The paved plot a building stands on. */
export function addPaving(kit: ModelKit, color = CONCRETE): void {
  kit.add(box(1.62, 0.02, 1.62), 'plaster', color, { at: [0, 0.01, 0] });
}

export function addLampPost(kit: ModelKit, x: number, z: number, height = 0.42): void {
  kit.add(cylinder(0.008, 0.013, height, 8), 'metal', STEEL_DARK, { at: [x, height / 2, z] });
  kit.add(ball(0.03, 10), 'lamp', LAMPLIGHT, { at: [x, height + 0.02, z] });
  kit.add(cylinder(0.012, 0.036, 0.016, 10), 'metal', BLACK, { at: [x, height + 0.05, z] });
}

export function addBench(kit: ModelKit, x: number, z: number, facing: number): void {
  const bench = (part: THREE.BufferGeometry, finish: 'wood' | 'metal', color: number, y: number, back: number) =>
    kit.add(part, finish, color, {
      at: [x - back * Math.sin(facing), y, z - back * Math.cos(facing)],
      turn: [0, facing, 0],
    });
  bench(box(0.2, 0.012, 0.07), 'wood', WOOD, 0.065, 0);
  bench(box(0.2, 0.05, 0.012), 'wood', WOOD, 0.11, 0.035);
  bench(box(0.16, 0.06, 0.05), 'metal', STEEL_DARK, 0.03, 0);
}

/** A round table under a parasol, with two stools. */
export function addParasol(kit: ModelKit, x: number, y: number, z: number, color: number): void {
  kit.add(cylinder(0.006, 0.006, 0.3, 6), 'metal', STEEL, { at: [x, y + 0.15, z] });
  kit.add(new THREE.ConeGeometry(0.17, 0.07, 8), 'plaster', color, { at: [x, y + 0.3, z] });
  kit.add(cylinder(0.065, 0.065, 0.01, 16), 'wood', WOOD, { at: [x, y + 0.1, z] });
  for (const side of [-1, 1]) {
    kit.add(cylinder(0.025, 0.02, 0.06, 10), 'wood', WOOD, { at: [x + side * 0.1, y + 0.03, z + side * 0.03] });
  }
}

/** A cloud of loose leaves around a dark core. */
function foliage(radius: number, count: number, seed: number): THREE.BufferGeometry {
  const random = seeded(seed);
  const positions: number[] = [];
  const normals: number[] = [];
  const out = new THREE.Vector3();
  const [side, up] = [new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < count; i++) {
    out.set(random() - 0.5, random() - 0.5, random() - 0.5).normalize();
    const middle = out.clone().multiplyScalar(radius * (0.8 + random() * 0.35));
    side
      .set(random() - 0.5, random() - 0.5, random() - 0.5)
      .cross(out)
      .normalize();
    up.crossVectors(out, side).addScaledVector(out, random() - 0.3);
    const size = 0.026 + random() * 0.022;
    const corner = (a: number, b: number) =>
      middle
        .clone()
        .addScaledVector(side, a * size)
        .addScaledVector(up, b * size);
    const [p, q, r, s] = [corner(-1, 0), corner(0, -1.4), corner(1, 0), corner(0, 1.4)];
    for (const point of [p, q, r, p, r, s]) {
      positions.push(...point);
      normals.push(...out);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return geometry;
}

export function addTree(kit: ModelKit, x: number, z: number, height: number, seed: number): void {
  const random = seeded(seed * 97 + 5);
  kit.add(cylinder(0.018 * height, 0.035 * height, 0.55 * height, 8), 'wood', BARK, { at: [x, 0.27 * height, z] });
  for (let i = 0; i < 4; i++) {
    const angle = i * 2.3 + seed;
    const away = i ? 0.13 * height : 0;
    const r = (i ? 0.17 : 0.23) * height;
    const at: [number, number, number] = [
      x + Math.cos(angle) * away,
      height * (i ? 0.56 + random() * 0.22 : 0.78),
      z + Math.sin(angle) * away,
    ];
    kit.add(ball(r * 0.86, 9), 'leaves', 0x2c431d, { at });
    kit.add(foliage(r, 80, seed * 31 + i + 1), 'leaves', i % 2 ? LEAF_LIGHT : LEAF, { at });
  }
}

export function addHedge(kit: ModelKit, x: number, z: number, length: number, turn = 0): void {
  kit.add(box(length, 0.09, 0.07), 'leaves', 0x2f4a20, { at: [x, 0.055, z], turn: [0, turn, 0] });
  const steps = Math.ceil(length / 0.08);
  for (let i = 0; i < steps; i++) {
    const along = ((i + 0.5) / steps - 0.5) * length;
    kit.add(foliage(0.055, 14, i * 13 + 3), 'leaves', i % 2 ? LEAF : LEAF_LIGHT, {
      at: [x + along * Math.cos(turn), 0.075, z - along * Math.sin(turn)],
    });
  }
}

/** A small lit sign at the kerb. The number of lights is the level. */
export function addLevelSign(kit: ModelKit, level: number): void {
  const turn: [number, number, number] = [0, PI / 4, 0];
  kit.add(box(0.11, 0.1 + level * 0.085, 0.035), 'metal', BLACK, { at: [0.74, (0.1 + level * 0.085) / 2, 0.74], turn });
  for (let i = 0; i < level; i++) {
    kit.add(box(0.07, 0.05, 0.05), 'lamp', LAMPLIGHT, { at: [0.74, 0.09 + i * 0.085, 0.74], turn });
  }
}

/** A plain door with a small lamp above it. */
export function addDoor(kit: ModelKit, place: ReturnType<typeof onWall>, along: number, color: number): void {
  kit.add(box(0.17, 0.25, 0.014), 'paint', WHITE_PAINT, place(along, 0.145, 0.004));
  kit.add(box(0.13, 0.22, 0.02), 'wood', color, place(along, 0.13, 0.006));
  kit.add(box(0.05, 0.02, 0.03), 'lamp', LAMPLIGHT, place(along, 0.29, 0.012));
}

/** Two bins, as behind any kitchen or shop. */
export function addBins(kit: ModelKit, x: number, z: number, turn = 0): void {
  for (const [i, color] of [0x3f5a45, 0x3c4c60].entries()) {
    const at = (i - 0.5) * 0.12;
    const [dx, dz] = [at * Math.cos(turn), -at * Math.sin(turn)];
    kit.add(box(0.09, 0.11, 0.08), 'paint', color, { at: [x + dx, 0.08, z + dz], turn: [0, turn, 0] });
    kit.add(box(0.1, 0.014, 0.09), 'paint', BLACK, { at: [x + dx, 0.142, z + dz], turn: [0, turn, 0] });
  }
}
