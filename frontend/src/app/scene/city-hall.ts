import * as THREE from 'three';
import { STOREY, addFlatRoof, addPaving, addWindows } from './fittings';
import { ModelKit, bar, box, cylinder, ring, slab } from './kit';
import { BLACK, BLUE, CONCRETE, COPPER, LAMPLIGHT, LIMESTONE, STEEL, STEEL_DARK, WHITE_PAINT, WOOD } from './palette';

const { PI, sin } = Math;

/** Size of the hall without its porch, and where the rocket stands beside it on the same plot. */
const WIDTH = 1.02;
const DEPTH = 1.1;
const HALL = { x: 0.22, z: -0.2 };
export const ROCKET = { x: 0.53, z: -0.46 };
const HULL = 0.17;
const LEG_JOINT = 0.56;

/** The pieces that move while the hall unfolds from the rocket. */
export interface CityHallParts {
  paving: THREE.Object3D;
  /** Everything of the hall. Its origin is at the side of the rocket, so it can slide out from there. */
  hall: THREE.Group;
  /** Turned to -90° around x, a wall lies folded on the floor. */
  walls: THREE.Object3D[];
  roof: THREE.Object3D;
  porch: THREE.Object3D;
  tower: THREE.Object3D;
  rocket: THREE.Group;
  /** Turned around z by LEG_FOLD, a leg lies along the hull. */
  legs: THREE.Object3D[];
  /** The cargo door, hinged at its lower edge. */
  door: THREE.Object3D;
}

export const LEG_FOLD = 2.75;
export const DOOR_OPEN = 1.9;

/** A town hall like many on Earth, with the rocket that brought it standing beside it. */
export function createCityHall(level: number): { object: THREE.Group; parts: CityHallParts; animate(t: number): void } {
  const floors = level + 1;
  const height = floors * STOREY + 0.06;

  const pavingKit = new ModelKit();
  addPaving(pavingKit);
  pavingKit.add(cylinder(0.27, 0.28, 0.03, 32), 'plaster', 0x8f8c86, { at: [ROCKET.x, 0.02, ROCKET.z] });
  const paving = pavingKit.build();

  const hall = new THREE.Group();
  hall.position.set(HALL.x, 0.02, HALL.z);
  const floor = new ModelKit()
    .add(box(WIDTH + 0.06, 0.04, DEPTH + 0.06), 'stone', CONCRETE, { at: [-WIDTH / 2, 0.02, 0] })
    .build();
  hall.add(floor);

  const walls = [
    wall(WIDTH, height, floors, 5, true),
    wall(WIDTH, height, floors, 5, true),
    wall(DEPTH, height, floors, 5, false),
    wall(DEPTH, height, floors, 5, false),
  ];
  const stands: [x: number, z: number, facing: number][] = [
    [-WIDTH / 2, DEPTH / 2, 0],
    [-WIDTH / 2, -DEPTH / 2, PI],
    [-WIDTH, 0, -PI / 2],
    [0, 0, PI / 2],
  ];
  walls.forEach((panel, i) => {
    const holder = new THREE.Group();
    const [x, z, facing] = stands[i];
    holder.position.set(x, 0.04, z);
    holder.rotation.y = facing;
    holder.add(panel);
    hall.add(holder);
  });

  const roofKit = new ModelKit();
  roofKit.add(box(WIDTH + 0.1, 0.035, DEPTH + 0.1), 'stone', LIMESTONE, { at: [-WIDTH / 2, 0.02, 0] });
  addFlatRoof(roofKit, WIDTH, DEPTH, 0.035, [-WIDTH / 2, 0], LIMESTONE);
  const roof = roofKit.build();
  roof.position.y = height + 0.04;

  const porch = createPorch();
  porch.position.set(-WIDTH / 2, 0, DEPTH / 2);

  const { object: tower, flag } = createTower(0.28 + (level - 1) * 0.3);
  tower.position.set(-WIDTH / 2, height + 0.06, 0.2);
  hall.add(roof, porch, tower);

  const { rocket, legs, door, beacon } = createRocket();
  rocket.position.set(ROCKET.x, 0, ROCKET.z);

  const object = new THREE.Group();
  object.add(paving, hall, rocket);
  return {
    object,
    parts: { paving, hall, walls, roof, porch, tower, rocket, legs, door },
    animate: (t) => {
      flag.rotation.y = 0.5 + 0.22 * sin(t * 1.3);
      beacon.visible = t % 1.6 < 0.8;
    },
  };
}

function wall(width: number, height: number, floors: number, columns: number, entrance: boolean): THREE.Group {
  const kit = new ModelKit();
  kit.add(box(width, height, 0.03), 'stone', LIMESTONE, { at: [0, height / 2, -0.015] });
  kit.add(box(width + 0.03, 0.07, 0.03), 'stone', CONCRETE, { at: [0, 0.035, 0.002] });
  kit.add(box(width + 0.03, 0.025, 0.03), 'plaster', WHITE_PAINT, { at: [0, STOREY + 0.02, 0.006] });
  for (const side of [-1, 1]) {
    kit.add(box(0.07, height, 0.03), 'stone', 0xe6dcc8, { at: [side * (width / 2 - 0.03), height / 2, 0.004] });
  }
  addWindows(kit, {
    at: [0, 0.03, 0],
    width: width - 0.12,
    floors,
    columns,
    size: [0.085, 0.17],
    skip: (floor, column) => entrance && floor === 0 && column === 2,
  });
  if (entrance) {
    kit.add(box(0.19, 0.26, 0.02), 'stone', 0xe6dcc8, { at: [0, 0.14, 0.006] });
    kit.add(box(0.14, 0.23, 0.02), 'wood', WOOD, { at: [0, 0.125, 0.012] });
    kit.add(box(0.14, 0.04, 0.02), 'lamp', LAMPLIGHT, { at: [0, 0.22, 0.014] });
  }
  return kit.build();
}

/** Steps, four columns and a pediment. */
function createPorch(): THREE.Group {
  const kit = new ModelKit();
  const width = 0.66;
  for (let i = 0; i < 4; i++) {
    kit.add(box(width + 0.16 - i * 0.05, 0.022, 0.4 - i * 0.055), 'stone', CONCRETE, {
      at: [0, 0.011 + i * 0.02, 0.2 - i * 0.027],
    });
  }
  const top = 0.52;
  for (let i = 0; i < 4; i++) {
    const x = ((i + 0.5) / 4 - 0.5) * width;
    kit.add(cylinder(0.026, 0.032, top - 0.1, 16), 'plaster', 0xe9e0ce, { at: [x, 0.08 + (top - 0.1) / 2, 0.22] });
    for (const y of [0.09, top - 0.01]) {
      kit.add(box(0.078, 0.022, 0.078), 'plaster', 0xe9e0ce, { at: [x, y, 0.22] });
    }
  }
  kit.add(box(width + 0.04, 0.07, 0.29), 'stone', 0xe9e0ce, { at: [0, top + 0.035, 0.13] });
  const gableEnd = (w: number, h: number): [number, number][] => [
    [-w / 2, 0],
    [w / 2, 0],
    [0, h],
  ];
  kit.add(slab(gableEnd(width + 0.1, 0.19), 0.31), 'plaster', 0xe9e0ce, { at: [0, top + 0.07, 0.135] });
  kit.add(slab(gableEnd(width - 0.08, 0.125), 0.01), 'stone', 0xb9ab90, { at: [0, top + 0.085, 0.293] });
  return kit.build();
}

/** The clock tower on the roof, with a copper cap and the flag. */
function createTower(height: number): { object: THREE.Group; flag: THREE.Object3D } {
  const kit = new ModelKit();
  const w = 0.28;
  kit.add(box(w + 0.05, 0.05, w + 0.05), 'stone', 0xe6dcc8, { at: [0, 0.025, 0] });
  kit.add(box(w, height, w), 'stone', LIMESTONE, { at: [0, height / 2, 0] });
  const clock = height - 0.11;
  for (let i = 0; i < 4; i++) {
    const a = (i * PI) / 2;
    const face = (out: number): [number, number, number] => [sin(a) * out, clock, Math.cos(a) * out];
    kit.add(cylinder(0.09, 0.09, 0.012, 28), 'plaster', 0xf6f3ea, { at: face(w / 2 + 0.004), turn: [PI / 2, 0, -a] });
    kit.add(ring(0.09, 0.009, 28), 'metal', STEEL_DARK, { at: face(w / 2 + 0.01), turn: [0, a, 0] });
    for (const [length, angle] of [
      [0.05, 0.9],
      [0.07, -0.5],
    ]) {
      const hand = box(0.01, length, 0.006)
        .translate(0, length / 2, 0)
        .rotateZ(angle)
        .translate(0, 0, w / 2 + 0.014);
      kit.add(hand, 'paint', BLACK, { at: [0, clock, 0], turn: [0, a, 0] });
    }
  }
  kit.add(box(w + 0.06, 0.03, w + 0.06), 'stone', 0xe6dcc8, { at: [0, height + 0.01, 0] });
  for (const [x, z] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    kit.add(box(0.035, 0.13, 0.035), 'stone', 0xe6dcc8, { at: [x * 0.1, height + 0.09, z * 0.1] });
  }
  kit.add(cylinder(0.035, 0.05, 0.07, 14), 'metal', 0xb08a4a, { at: [0, height + 0.1, 0] });
  kit.add(box(w + 0.02, 0.025, w + 0.02), 'stone', 0xe6dcc8, { at: [0, height + 0.165, 0] });
  kit.add(new THREE.ConeGeometry(0.2, 0.26, 4, 1).rotateY(PI / 4), 'roof', COPPER, { at: [0, height + 0.305, 0] });
  kit.add(cylinder(0.006, 0.008, 0.32, 6), 'metal', STEEL, { at: [0, height + 0.55, 0] });
  const object = kit.build();
  const flag = new ModelKit()
    .add(box(0.2, 0.12, 0.004), 'plaster', BLUE, { at: [0.105, 0, 0] })
    .add(cylinder(0.035, 0.035, 0.008, 20), 'plaster', WHITE_PAINT, { at: [0.105, 0, 0], turn: [PI / 2, 0, 0] })
    .build();
  flag.position.y = height + 0.64;
  object.add(flag);
  return { object, flag };
}

/** A reusable lander: white hull with black panels, landing legs and a cargo door towards the hall. */
function createRocket() {
  const kit = new ModelKit();
  const hull: [number, number][] = [
    [0.15, 0.24],
    [HULL, 0.3],
    [HULL, 1.72],
    [0.162, 1.9],
    [0.14, 2.06],
    [0.105, 2.21],
    [0.055, 2.33],
    [0, 2.38],
  ];
  const outline = hull.map(([x, y]) => new THREE.Vector2(x, y));
  kit.add(new THREE.LatheGeometry(outline, 48), 'paint', WHITE_PAINT);
  // Painted panels all the way round, as on the big Moon rockets.
  for (let i = 0; i < 4; i++) {
    const panel = new THREE.CylinderGeometry(HULL + 0.003, HULL + 0.003, 0.3, 12, 1, true, (i * PI) / 2, PI / 4);
    kit.add(panel, 'paint', 0x232529, { at: [0, 1.38, 0] });
  }
  for (const y of [0.34, 0.5, 1.2, 1.7]) {
    kit.add(cylinder(HULL + 0.005, HULL + 0.005, 0.014, 48), 'metal', STEEL_DARK, { at: [0, y, 0] });
  }
  kit.add(cylinder(HULL + 0.002, HULL + 0.002, 0.07, 48), 'paint', 0x9c3327, { at: [0, 1.6, 0] });
  kit.add(cylinder(0.155, 0.13, 0.05, 32), 'metal', STEEL_DARK, { at: [0, 0.235, 0] });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * PI * 2;
    kit.add(new THREE.CylinderGeometry(0.028, 0.055, 0.12, 18, 1, true), 'metal', 0x6e6a66, {
      at: [sin(a) * 0.072, 0.155, Math.cos(a) * 0.072],
    });
  }
  // Crew windows high on the hull, and steering fins.
  for (let a = 0; a < PI * 2 - 0.1; a += PI / 6) {
    kit.add(cylinder(0.02, 0.02, 0.012, 14), 'lamp', 0xc99c62, {
      at: [-sin(1 + a) * 0.158, 1.93, Math.cos(1 + a) * 0.158],
      turn: [PI / 2, 0, 1 + a],
    });
  }
  for (const side of [-1, 1]) {
    kit.add(box(0.012, 0.16, 0.12), 'paint', 0x2a2c30, { at: [0, 1.82, side * 0.21] });
    kit.add(box(0.012, 0.24, 0.12), 'paint', 0x2a2c30, { at: [0, 0.5, side * 0.21] });
  }
  // Inside of the cargo bay, seen only while the door is open.
  const bay = new THREE.CylinderGeometry(HULL + 0.004, HULL + 0.004, 0.56, 16, 1, true, -PI / 2 - 0.62, 1.24);
  kit.add(bay, 'plaster', 0x141518, { at: [0, 0.86, 0] });
  kit.add(box(0.008, 0.012, 0.16), 'lamp', LAMPLIGHT, { at: [-HULL - 0.006, 1.1, 0] });
  const rocket = kit.build();

  const doorShape = new THREE.CylinderGeometry(HULL + 0.012, HULL + 0.012, 0.58, 16, 1, false, -PI / 2 - 0.66, 1.32);
  const door = new ModelKit()
    .add(doorShape, 'paint', 0xdedcd6, { at: [HULL + 0.01, 0.29, 0] })
    .add(box(0.01, 0.02, 0.1), 'metal', STEEL_DARK, { at: [-0.005, 0.5, 0] })
    .build();
  door.position.set(-HULL - 0.01, 0.57, 0);
  rocket.add(door);

  const leg = new ModelKit()
    .add(bar([0, 0, 0], [0.16, -LEG_JOINT + 0.03, 0], 0.017), 'metal', STEEL)
    .add(bar([0.005, -0.24, 0], [0.11, -0.36, 0], 0.01), 'metal', STEEL_DARK)
    .add(cylinder(0.035, 0.05, 0.025, 16), 'metal', STEEL_DARK, { at: [0.16, -LEG_JOINT + 0.03, 0] })
    .build();
  const legs = Array.from({ length: 4 }, (_, i) => {
    const holder = new THREE.Group();
    holder.rotation.y = PI / 4 + (i * PI) / 2;
    const own = leg.clone();
    own.position.set(HULL, LEG_JOINT, 0);
    holder.add(own);
    rocket.add(holder);
    return own;
  });

  const beacon = new ModelKit().add(new THREE.SphereGeometry(0.016, 8, 6), 'lamp', 0xff5a3c).build();
  beacon.position.y = 2.39;
  rocket.add(beacon);
  return { rocket, legs, door, beacon };
}
