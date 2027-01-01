import * as THREE from 'three';
import type { BuildingModel } from './building-models';
import {
  PANE,
  STOREY,
  addBench,
  addDoor,
  addFlatRoof,
  addHedge,
  addLampPost,
  addPaving,
  addRoofUnit,
  addTree,
  addWindows,
  onWall,
  wallsOf,
} from './fittings';
import { ModelKit, ball, box, cylinder, ring } from './kit';
import {
  BLACK,
  BLUE,
  BRICK,
  CONCRETE,
  CONCRETE_DARK,
  COPPER,
  GRASS,
  GREEN,
  LAMPLIGHT,
  LIMESTONE,
  PLASTER,
  RED,
  SAFETY_YELLOW,
  SAND,
  STEEL,
  STEEL_DARK,
  WHITE_PAINT,
} from './palette';

/** The office towers and the school. The highest tower still fits under the glass in the corner of a 7 × 7 dome. */

const { PI } = Math;
/** Storeys of an office are lower than those of a home, so that more of them fit under the dome. */
const FLOOR = 0.2;

interface Shaft {
  width: number;
  depth: number;
  /** Where the shaft starts above the ground. */
  from: number;
  floors: number;
  columns: number;
  frame: number;
  at?: [x: number, z: number];
}

/** A block with glass walls: panes between floor slabs and slim posts, some rooms with their lights on. */
function addShaft(kit: ModelKit, { width, depth, from, floors, columns, frame, at = [0, 0] }: Shaft): number {
  const [x, z] = at;
  const height = floors * FLOOR;
  kit.add(box(width, height, depth), 'glass', PANE, { at: [x, from + height / 2, z] });
  for (let floor = 0; floor <= floors; floor++) {
    kit.add(box(width + 0.03, 0.03, depth + 0.03), 'plaster', frame, { at: [x, from + floor * FLOOR, z] });
  }
  for (const wall of wallsOf(width, depth, at)) {
    const place = onWall([wall.x, from, wall.z], wall.facing);
    const count = Math.max(2, Math.round((columns * wall.length) / width));
    const step = wall.length / count;
    for (let column = 0; column <= count; column++) {
      kit.add(box(0.014, height, 0.02), 'metal', STEEL, place((column - count / 2) * step, height / 2, 0.006));
    }
    for (let floor = 0; floor < floors; floor++) {
      for (let column = 0; column < count; column++) {
        if ((floor * 7 + column * 4 + Math.round(wall.facing * 4) + floors) % 11 < 3) {
          const along = (column - (count - 1) / 2) * step;
          kit.add(box(step - 0.05, FLOOR - 0.09, 0.006), 'lamp', 0x8a6a42, place(along, (floor + 0.5) * FLOOR, 0.002));
        }
      }
    }
  }
  return from + height;
}

/** The lit entrance hall on the ground, with a glass door under a canopy. */
function addLobby(kit: ModelKit, width: number, depth: number, height: number, color: number, z = 0): void {
  kit.add(box(width, height, depth), 'stone', color, { at: [0, height / 2 + 0.02, z] });
  for (const wall of wallsOf(width, depth, [0, z])) {
    const place = onWall([wall.x, 0, wall.z], wall.facing);
    const count = Math.round(wall.length / 0.2);
    for (let i = 0; i < count; i++) {
      const along = ((i + 0.5) / count - 0.5) * wall.length;
      kit.add(box(wall.length / count - 0.05, height - 0.1, 0.014), 'lamp', 0xc99c62, place(along, height / 2, 0.004));
    }
  }
  const front = onWall([0, 0, z + depth / 2], 0);
  kit.add(box(0.26, height - 0.06, 0.03), 'metal', BLACK, front(0, height / 2 - 0.01, 0.008));
  kit.add(box(0.1, height - 0.1, 0.03), 'glass', PANE, front(-0.056, height / 2 - 0.02, 0.012));
  kit.add(box(0.1, height - 0.1, 0.03), 'glass', PANE, front(0.056, height / 2 - 0.02, 0.012));
  kit.add(box(0.42, 0.02, 0.18), 'metal', STEEL_DARK, front(0, height - 0.01, 0.09));
}

function addForecourt(kit: ModelKit): void {
  addPaving(kit);
  for (const side of [-1, 1]) {
    kit.add(box(0.44, 0.02, 0.24), 'grass', GRASS, { at: [side * 0.52, 0.022, 0.65] });
    addTree(kit, side * 0.62, 0.64, 0.4, side + 6);
    addHedge(kit, side * 0.46, 0.76, 0.3);
  }
}

/** A compact block with a stone frame and a terrace on the roof. */
export function smallOffice(level: number): BuildingModel {
  const kit = new ModelKit();
  addForecourt(kit);
  const z = -0.14;
  addLobby(kit, 1.16, 0.86, 0.32, LIMESTONE, z);
  const top = addShaft(kit, {
    width: 1.1,
    depth: 0.8,
    from: 0.34,
    floors: 3 + level * 2,
    columns: 6,
    frame: LIMESTONE,
    at: [0, z],
  });
  addFlatRoof(kit, 1.1, 0.8, top, [0, z], LIMESTONE);
  addRoofUnit(kit, -0.3, top + 0.03, z - 0.14, 1.3);
  addRoofUnit(kit, 0.02, top + 0.03, z - 0.18);
  kit.add(box(0.34, 0.1, 0.24), 'glass', PANE, { at: [0.3, top + 0.08, z + 0.1] });
  addBench(kit, -0.2, 0.52, 0);
  addLampPost(kit, 0.3, 0.52);
  return { object: kit.build() };
}

/** A slim tower that steps back once on its way up. */
export function officeTower(level: number): BuildingModel {
  const kit = new ModelKit();
  addForecourt(kit);
  const z = -0.1;
  addLobby(kit, 1.06, 0.96, 0.36, CONCRETE_DARK, z);
  const shoulder = addShaft(kit, {
    width: 0.98,
    depth: 0.88,
    from: 0.38,
    floors: 4 + level,
    columns: 6,
    frame: STEEL_DARK,
    at: [0, z],
  });
  addFlatRoof(kit, 0.98, 0.88, shoulder, [0, z], CONCRETE_DARK);
  const top = addShaft(kit, {
    width: 0.7,
    depth: 0.62,
    from: shoulder + 0.03,
    floors: 2 + level,
    columns: 4,
    frame: STEEL_DARK,
    at: [0, z],
  });
  addFlatRoof(kit, 0.7, 0.62, top, [0, z], CONCRETE_DARK);
  addRoofUnit(kit, 0.14, top + 0.03, z, 1.2);
  addRoofUnit(kit, 0.36, shoulder + 0.03, z + 0.36, 0.7);
  kit.add(cylinder(0.006, 0.01, 0.22, 8), 'metal', STEEL, { at: [-0.18, top + 0.13, z] });
  kit.add(ball(0.016, 8), 'lamp', RED, { at: [-0.18, top + 0.25, z] });
  addLampPost(kit, -0.3, 0.56);
  addLampPost(kit, 0.3, 0.56);
  return { object: kit.build() };
}

/** The tallest house on the Moon: three shafts of different height around a core, with a lit crown. */
export function companyHq(level: number): BuildingModel {
  const kit = new ModelKit();
  addForecourt(kit);
  const z = -0.1;
  addLobby(kit, 1.14, 1.04, 0.42, WHITE_PAINT, z);
  const low = addShaft(kit, {
    width: 1.04,
    depth: 0.94,
    from: 0.44,
    floors: 2 + level,
    columns: 7,
    frame: WHITE_PAINT,
    at: [0, z],
  });
  addFlatRoof(kit, 1.04, 0.94, low, [0, z], WHITE_PAINT);
  const middle = addShaft(kit, {
    width: 0.8,
    depth: 0.72,
    from: low + 0.03,
    floors: 4,
    columns: 5,
    frame: WHITE_PAINT,
    at: [0, z],
  });
  addFlatRoof(kit, 0.8, 0.72, middle, [0, z], WHITE_PAINT);
  const top = addShaft(kit, {
    width: 0.54,
    depth: 0.48,
    from: middle + 0.03,
    floors: 1 + level,
    columns: 4,
    frame: WHITE_PAINT,
    at: [0, z],
  });
  kit.add(box(0.58, 0.07, 0.52), 'lamp', LAMPLIGHT, { at: [0, top + 0.035, z] });
  kit.add(box(0.5, 0.05, 0.44), 'metal', COPPER, { at: [0, top + 0.095, z] });
  // The sign of the company above the entrance: a small Moon with its ring.
  const sign = onWall([0, 0, z + 0.49], 0);
  kit.add(ball(0.06, 16), 'lamp', LAMPLIGHT, sign(0, 0.58, 0.03));
  kit.add(ring(0.1, 0.008, 32), 'metal', STEEL, { ...sign(0, 0.58, 0.03), turn: [1.2, 0.3, 0] });

  const mast = new THREE.Group();
  const dish = new ModelKit();
  dish.add(cylinder(0.008, 0.014, 0.12, 8), 'metal', STEEL, { at: [0, 0.06, 0] });
  dish.add(new THREE.SphereGeometry(0.07, 20, 8, 0, PI * 2, 0, 0.9), 'metal', WHITE_PAINT, {
    at: [0, 0.16, 0],
    turn: [PI - 0.9, 0, 0],
  });
  mast.add(dish.build());
  mast.position.set(0.1, top + 0.12, z);
  addLampPost(kit, -0.32, 0.56);
  addLampPost(kit, 0.32, 0.56);
  const object = kit.build();
  object.add(mast);
  return { object, animate: (time) => (mast.rotation.y = time * 0.25) };
}

/** A brick school with a clock above the door and a playground in front. Classrooms are added on top. */
export function school(level: number): BuildingModel {
  const kit = new ModelKit();
  addPaving(kit, 0x9c968a);
  const [w, d, z] = [1.42, 0.7, -0.34];
  const floors = level + 1;
  const h = floors * STOREY + 0.05;
  kit.add(box(w, h, d), 'brick', BRICK, { at: [0, h / 2 + 0.02, z] });
  kit.add(box(w + 0.02, 0.07, d + 0.02), 'stone', CONCRETE_DARK, { at: [0, 0.05, z] });
  // The entrance stands out from the front and carries the clock.
  const tower = h + 0.24;
  kit.add(box(0.36, tower, d + 0.08), 'plaster', PLASTER, { at: [0, tower / 2 + 0.02, z] });
  for (const side of [-1, 1]) {
    for (const facing of [0, PI]) {
      addWindows(kit, {
        at: [side * 0.44, 0.03, z + (facing ? -d : d) / 2],
        facing,
        width: 0.5,
        floors,
        columns: 3,
        size: [0.12, 0.18],
      });
    }
    addWindows(kit, { at: [(side * w) / 2, 0.03, z], facing: (side * PI) / 2, width: d - 0.1, floors, columns: 3 });
  }
  addFlatRoof(kit, w, d, h + 0.02, [0, z], CONCRETE);
  kit.add(box(0.42, 0.03, d + 0.14), 'plaster', CONCRETE, { at: [0, tower + 0.03, z] });
  for (const facing of [0, PI]) {
    const wall = onWall([0, 0, z + ((facing ? -1 : 1) * (d + 0.08)) / 2], facing);
    addDoor(kit, wall, 0, facing ? GREEN : BLUE);
    for (let floor = 1; floor < floors; floor++) {
      kit.add(box(0.2, 0.17, 0.014), 'lamp', 0xc99c62, wall(0, (floor + 0.52) * STOREY + 0.03, 0.006));
    }
    const face = wall(0, tower - 0.11, 0.008);
    kit.add(cylinder(0.1, 0.1, 0.014, 28), 'metal', STEEL_DARK, { at: face.at, turn: [PI / 2, 0, 0] });
    kit.add(cylinder(0.086, 0.086, 0.022, 28), 'paint', WHITE_PAINT, { at: face.at, turn: [PI / 2, 0, 0] });
    kit.add(box(0.01, 0.065, 0.006), 'metal', BLACK, wall(0, tower - 0.08, 0.021));
    kit.add(box(0.05, 0.01, 0.006), 'metal', BLACK, wall(0.022, tower - 0.11, 0.021));
  }

  // The playground: a sandpit, a slide and hopscotch.
  kit.add(box(0.5, 0.012, 0.4), 'plaster', SAND, { at: [-0.5, 0.026, 0.42] });
  for (const side of [-1, 1]) {
    kit.add(box(0.54, 0.04, 0.03), 'wood', SAFETY_YELLOW, { at: [-0.5, 0.035, 0.42 + side * 0.21] });
    kit.add(box(0.03, 0.04, 0.44), 'wood', SAFETY_YELLOW, { at: [-0.5 + side * 0.26, 0.035, 0.42] });
    kit.add(box(0.014, 0.2, 0.014), 'metal', STEEL, { at: [0.36, 0.12, 0.42 + side * 0.05] });
  }
  kit.add(box(0.12, 0.014, 0.12), 'paint', BLUE, { at: [0.38, 0.22, 0.42] });
  kit.add(box(0.32, 0.014, 0.1), 'paint', RED, { at: [0.56, 0.125, 0.42], turn: [0, 0, -0.66] });
  for (let i = 0; i < 5; i++) {
    kit.add(box(0.09, 0.004, 0.07), 'paint', i % 2 ? SAFETY_YELLOW : WHITE_PAINT, {
      at: [0.06, 0.023, 0.3 + i * 0.09],
    });
  }
  addTree(kit, -0.7, 0.7, 0.42, 3);
  addTree(kit, 0.2, 0.7, 0.36, 9);
  addHedge(kit, 0.45, 0.76, 0.3);
  addBench(kit, -0.3, 0.74, PI);
  return { object: kit.build() };
}
