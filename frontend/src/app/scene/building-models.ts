import * as THREE from 'three';
import { createCityHall } from './city-hall';
import {
  PANE,
  STOREY,
  addBench,
  addBins,
  addDoor,
  addFlatRoof,
  addHedge,
  addLampPost,
  addLevelSign,
  addParasol,
  addPaving,
  addRoofUnit,
  addTree,
  addWindows,
  onWall,
  wallsOf,
} from './fittings';
import { ModelKit, ball, bar, box, cylinder, gable, material, paint, ring } from './kit';
import {
  BLACK,
  BLUE,
  BRICK,
  BRICK_DARK,
  CONCRETE,
  CONCRETE_DARK,
  GRASS,
  GREEN,
  LAMPLIGHT,
  PLASTER,
  RED,
  REGOLITH,
  REGOLITH_DARK,
  SAFETY_YELLOW,
  SAND,
  SLATE,
  STEEL,
  STEEL_DARK,
  TILES,
  WATER,
  WHITE_PAINT,
  WOOD,
} from './palette';
import { companyHq, officeTower, school, smallOffice } from './office-models';

export interface BuildingModel {
  object: THREE.Group;
  /** Moves the working parts; time is in seconds. */
  animate?: (time: number) => void;
}

const { PI, sin, cos } = Math;

/** A model for every building of this version. One plot is 2 × 2 units, of which a building uses 1.62. */
const MODELS: Record<string, (level: number) => BuildingModel> = {
  city_hall: createCityHall,
  solar_plant: solarPlant,
  water_pump: waterPump,
  housing_module: housingModule,
  shop,
  restaurant,
  park,
  regolith_mine: regolithMine,
  school,
  small_office: smallOffice,
  office_tower: officeTower,
  company_hq: companyHq,
};

/** Higher levels stay on their plot and grow upwards. A lit sign at the kerb tells the level at a glance. */
export function createBuilding(type: string, level = 1): BuildingModel {
  const model = MODELS[type];
  if (!model) {
    throw new Error(`No model for building "${type}"`);
  }
  const building = model(level);
  if (level > 1) {
    const sign = new ModelKit();
    addLevelSign(sign, level);
    building.object.add(sign.build());
  }
  return building;
}

/** Rows of panels on steel frames. Higher levels add sun-tracking panels on masts. */
function solarPlant(level: number): BuildingModel {
  const kit = new ModelKit();
  addPaving(kit, 0x8f8a80);
  const row = (width: number, depth: number) => {
    const panels = new ModelKit();
    const columns = Math.round(width / 0.24);
    panels.add(box(width, 0.016, depth), 'metal', STEEL);
    // The underside: pale back sheets, rails and a junction box on each panel.
    for (const z of [-0.3, 0.3]) {
      panels.add(box(width, 0.02, 0.02), 'metal', STEEL, { at: [0, -0.03, z * depth] });
    }
    for (let i = 0; i < columns; i++) {
      const x = ((i + 0.5) / columns - 0.5) * width;
      for (const side of [-1, 1]) {
        const z = (side * depth) / 4;
        panels.add(box(width / columns - 0.016, 0.006, depth / 2 - 0.016), 'solar', 0x14233f, { at: [x, 0.01, z] });
        panels.add(box(width / columns - 0.02, 0.004, depth / 2 - 0.02), 'paint', 0xd5d8d8, { at: [x, -0.009, z] });
        panels.add(box(0.04, 0.012, 0.03), 'paint', BLACK, { at: [x, -0.016, z + side * depth * 0.1] });
        for (const line of [-1, 0, 1]) {
          panels.add(box(0.003, 0.002, depth / 2 - 0.016), 'metal', 0x7d8894, {
            at: [x + (line * width) / columns / 4, 0.0135, z],
          });
        }
      }
    }
    return panels.build();
  };
  const object = new THREE.Group();
  const field = row(1.44, 0.36);
  const tilt = 0.5;
  [-0.56, -0.1, 0.36].forEach((z, i) => {
    const panels = i ? field.clone() : field;
    panels.position.set(0, 0.17, z);
    panels.rotation.x = tilt;
    object.add(panels);
    for (const x of [-0.58, 0, 0.58]) {
      kit.add(cylinder(0.011, 0.011, 0.25, 6), 'metal', STEEL_DARK, { at: [x, 0.125, z - 0.13] });
      kit.add(cylinder(0.011, 0.011, 0.1, 6), 'metal', STEEL_DARK, { at: [x, 0.05, z + 0.13] });
    }
  });
  // Transformer and switchgear.
  kit.add(box(0.3, 0.2, 0.16), 'paint', 0x7d8b80, { at: [-0.5, 0.12, 0.69] });
  kit.add(box(0.14, 0.17, 0.13), 'paint', 0xc4c6c4, { at: [-0.2, 0.1, 0.69] });
  kit.add(box(0.05, 0.03, 0.01), 'lamp', LAMPLIGHT, { at: [-0.2, 0.14, 0.757] });
  for (const x of [-0.6, -0.5, -0.4]) {
    kit.add(cylinder(0.012, 0.018, 0.07, 8), 'plaster', WHITE_PAINT, { at: [x, 0.25, 0.69] });
  }

  const trackers: THREE.Object3D[] = [];
  const masts: [x: number, z: number, height: number][] = [
    [0.36, 0.1, 0.95],
    [-0.34, -0.3, 1.5],
  ];
  for (const [x, z, height] of masts.slice(0, level - 1)) {
    kit.add(cylinder(0.025, 0.04, height, 12), 'metal', STEEL, { at: [x, height / 2, z] });
    const head = new THREE.Group();
    const panels = row(0.96, 0.66);
    panels.rotation.x = 0.7;
    panels.position.y = 0.04;
    head.add(panels, new ModelKit().add(box(0.5, 0.05, 0.05), 'metal', STEEL_DARK, { at: [0, -0.01, 0] }).build());
    head.position.set(x, height, z);
    trackers.push(head);
  }
  object.add(kit.build(), ...trackers);
  return { object, animate: (t) => trackers.forEach((h) => (h.rotation.y = 0.75 + 0.3 * sin(t * 0.12))) };
}

/** A brick pump house and a steel water tower. */
function waterPump(level: number): BuildingModel {
  const kit = new ModelKit();
  addPaving(kit);
  const house = { x: 0.36, z: 0.16 };
  kit.add(box(0.72, 0.42, 0.62), 'brick', BRICK, { at: [house.x, 0.23, house.z] });
  kit.add(box(0.76, 0.05, 0.66), 'plaster', CONCRETE, { at: [house.x, 0.045, house.z] });
  kit.add(gable(0.7, 0.2, 0.62), 'brick', BRICK, { at: [house.x, 0.44, house.z] });
  kit.add(gable(0.82, 0.235, 0.76), 'roof', SLATE, { at: [house.x, 0.455, house.z] });
  for (const { facing, x, z, length } of wallsOf(0.72, 0.62, [house.x, house.z]).slice(1)) {
    addWindows(kit, { at: [x, 0.06, z], facing, width: length - 0.06, floors: 1, columns: 3 });
  }
  addWindows(kit, {
    at: [house.x, 0.06, house.z + 0.31],
    width: 0.66,
    floors: 1,
    columns: 3,
    skip: (_, column) => column === 1,
  });
  kit.add(box(0.15, 0.24, 0.02), 'paint', GREEN, { at: [house.x, 0.14, house.z + 0.314] });

  const towers: [x: number, z: number, lift: number, r: number][] = [
    [-0.36, -0.3, 0.62 + (level - 1) * 0.3, 0.27 + (level > 1 ? 0.04 : 0)],
  ];
  if (level > 2) {
    towers.push([0.42, -0.48, 0.66, 0.22]);
  }
  for (const [x, z, lift, r] of towers) {
    const feet = [0, 1, 2, 3].map((i) => {
      const a = PI / 4 + (i * PI) / 2;
      return { foot: [x + cos(a) * r * 1.1, z + sin(a) * r * 1.1], head: [x + cos(a) * r * 0.8, z + sin(a) * r * 0.8] };
    });
    feet.forEach(({ foot, head }, i) => {
      kit.add(bar([foot[0], 0, foot[1]], [head[0], lift, head[1]], 0.018), 'metal', STEEL);
      const next = feet[(i + 1) % 4];
      kit.add(bar([foot[0], 0.06, foot[1]], [next.head[0], lift - 0.03, next.head[1]], 0.006), 'metal', STEEL_DARK);
      kit.add(bar([next.foot[0], 0.06, next.foot[1]], [head[0], lift - 0.03, head[1]], 0.006), 'metal', STEEL_DARK);
    });
    const tall = r * 1.35;
    kit.add(cylinder(r, r * 0.35, r * 0.5, 32), 'paint', 0xc9d3d6, { at: [x, lift + r * 0.2, z] });
    kit.add(cylinder(r, r, tall, 32), 'paint', 0xdfe4e4, { at: [x, lift + r * 0.45 + tall / 2, z] });
    kit.add(cylinder(r + 0.004, r + 0.004, tall * 0.22, 32), 'paint', BLUE, {
      at: [x, lift + r * 0.45 + tall * 0.6, z],
    });
    kit.add(cylinder(0.02, r + 0.015, r * 0.42, 32), 'paint', 0xaab4b8, { at: [x, lift + r * 0.66 + tall, z] });
    kit.add(cylinder(r + 0.06, r + 0.06, 0.015, 32), 'metal', STEEL_DARK, { at: [x, lift + r * 0.42, z] });
    kit.add(ring(r + 0.06, 0.006, 32), 'metal', STEEL_DARK, {
      at: [x, lift + r * 0.42 + 0.08, z],
      turn: [PI / 2, 0, 0],
    });
    kit.add(cylinder(0.035, 0.035, lift, 12), 'metal', STEEL, { at: [x, lift / 2, z] });
  }

  // Water main with a valve wheel.
  const main = (from: [number, number, number], to: [number, number, number]) =>
    kit.add(bar(from, to, 0.032), 'paint', BLUE);
  main([-0.36, 0.1, -0.3], [-0.36, 0.1, 0.5]);
  main([-0.36, 0.1, 0.5], [0.06, 0.1, 0.5]);
  for (const [x, z] of [
    [-0.36, 0.5],
    [-0.36, 0.1],
  ]) {
    kit.add(ball(0.045, 12), 'paint', BLUE, { at: [x, 0.1, z] });
  }
  kit.add(cylinder(0.008, 0.008, 0.12, 6), 'metal', STEEL, { at: [-0.12, 0.17, 0.5] });
  const wheel = new ModelKit()
    .add(ring(0.045, 0.008, 20), 'paint', RED, { turn: [PI / 2, 0, 0] })
    .add(box(0.09, 0.006, 0.01), 'paint', RED)
    .add(box(0.01, 0.006, 0.09), 'paint', RED)
    .build();
  wheel.position.set(-0.12, 0.23, 0.5);
  const object = kit.build();
  object.add(wheel);
  return { object, animate: (t) => (wheel.rotation.y = t * 0.6) };
}

/** Level 1 is a pair of town houses; then a block of flats takes their place. */
function housingModule(level: number): BuildingModel {
  const kit = new ModelKit();
  addPaving(kit);
  for (const z of [-0.68, 0.6]) {
    kit.add(box(1.58, 0.02, z < 0 ? 0.22 : 0.36), 'grass', GRASS, { at: [0, 0.018, z] });
  }
  if (level === 1) {
    const house = (x: number, color: number, door: number, outer: number) => {
      const [w, d, h] = [0.7, 0.86, STOREY * 2 + 0.03];
      const z = -0.12;
      kit.add(box(w, h, d), 'plaster', color, { at: [x, h / 2 + 0.02, z] });
      kit.add(box(w + 0.02, 0.07, d + 0.02), 'stone', CONCRETE_DARK, { at: [x, 0.05, z] });
      kit.add(gable(w, 0.3, d), 'plaster', color, { at: [x, h + 0.02, z] });
      for (const side of [-1, 1]) {
        kit.add(box(w + 0.1, 0.03, 0.6), 'roof', TILES, {
          at: [x, h + 0.165, z + side * 0.235],
          turn: [side * 0.61, 0, 0],
        });
      }
      kit.add(box(0.1, 0.26, 0.1), 'brick', BRICK_DARK, { at: [x - 0.2, h + 0.3, z - 0.16] });
      addWindows(kit, {
        at: [x, 0.03, z + d / 2],
        width: w - 0.06,
        floors: 2,
        columns: 3,
        skip: (floor, column) => floor === 0 && column === 1,
      });
      addWindows(kit, {
        at: [x + (outer * w) / 2, 0.03, z],
        facing: (outer * PI) / 2,
        width: d - 0.1,
        floors: 2,
        columns: 3,
      });
      // A window in the gable, and a garden door at the back.
      const gableWall = onWall([x + (outer * w) / 2, 0, z], (outer * PI) / 2);
      kit.add(cylinder(0.055, 0.055, 0.014, 20), 'paint', WHITE_PAINT, {
        ...gableWall(0, h + 0.12, 0.003),
        turn: [0, 0, PI / 2],
      });
      kit.add(cylinder(0.042, 0.042, 0.02, 20), 'glass', PANE, {
        ...gableWall(0, h + 0.12, 0.004),
        turn: [0, 0, PI / 2],
      });
      addWindows(kit, {
        at: [x, 0.03, z - d / 2],
        facing: PI,
        width: w - 0.06,
        floors: 2,
        columns: 3,
        skip: (floor, column) => floor === 0 && column === 1,
      });
      addDoor(kit, onWall([x, 0.01, z - d / 2], PI), 0, door);
      kit.add(box(0.3, 0.014, 0.18), 'wood', WOOD, { at: [x, 0.03, z - d / 2 - 0.11] });
      kit.add(box(0.13, 0.22, 0.02), 'wood', door, { at: [x, 0.13, z + d / 2 + 0.006] });
      kit.add(box(0.22, 0.02, 0.12), 'roof', TILES, { at: [x, 0.27, z + d / 2 + 0.05], turn: [0.25, 0, 0] });
      kit.add(box(0.12, 0.012, 0.46), 'plaster', CONCRETE, { at: [x, 0.026, 0.56] });
    };
    house(-0.36, PLASTER, GREEN, -1);
    house(0.36, 0xc99e7c, BLUE, 1);
  } else {
    const floors = level === 2 ? 4 : 6;
    const [w, d, z] = [1.36, 0.82, -0.18];
    const h = floors * STOREY + 0.05;
    kit.add(box(w, h, d), 'plaster', PLASTER, { at: [0, h / 2 + 0.02, z] });
    kit.add(box(w + 0.01, STOREY, d + 0.01), 'brick', BRICK, { at: [0, STOREY / 2 + 0.02, z] });
    kit.add(box(0.3, h + 0.14, d + 0.03), 'brick', BRICK, { at: [0, (h + 0.14) / 2 + 0.02, z] });
    for (const side of [-1, 1]) {
      for (const facing of [0, PI]) {
        addWindows(kit, {
          at: [side * 0.41, 0.03, z + (facing ? -d : d) / 2],
          facing,
          width: 0.52,
          floors,
          columns: 2,
          size: [0.14, 0.17],
          balconies: true,
        });
      }
      addWindows(kit, { at: [(side * w) / 2, 0.03, z], facing: (side * PI) / 2, width: d - 0.1, floors, columns: 3 });
    }
    for (const facing of [0, PI]) {
      addWindows(kit, {
        at: [0, 0.03, z + (facing ? -1 : 1) * (d / 2 + 0.015)],
        facing,
        width: 0.2,
        floors,
        columns: 1,
        size: [0.12, 0.2],
        skip: (floor) => floor === 0,
      });
    }
    addDoor(kit, onWall([0, 0.01, z - d / 2 - 0.015], PI), 0, GREEN);
    kit.add(box(0.2, 0.24, 0.02), 'lamp', 0xc99c62, { at: [0, 0.14, z + d / 2 + 0.018] });
    kit.add(box(0.4, 0.025, 0.2), 'metal', STEEL_DARK, { at: [0, 0.3, z + d / 2 + 0.1] });
    addFlatRoof(kit, w, d, h + 0.02, [0, z], CONCRETE);
    addRoofUnit(kit, -0.42, h + 0.05, z - 0.1, 1.3);
    addRoofUnit(kit, 0.45, h + 0.05, z + 0.12, 1.1);
    kit.add(box(0.3, 0.012, 0.44), 'plaster', CONCRETE, { at: [0, 0.026, 0.58] });
  }
  addTree(kit, -0.7, 0.62, 0.42, 4);
  addTree(kit, level === 1 ? 0.02 : 0.7, 0.62, 0.4, 7);
  addHedge(kit, -0.36, 0.76, 0.5);
  addHedge(kit, 0.4, 0.76, 0.5);
  addHedge(kit, -0.45, -0.76, 0.6);
  addHedge(kit, 0.45, -0.76, 0.6);
  return { object: kit.build() };
}

/** A corner shop in brick, with offices above it at higher levels. */
function shop(level: number): BuildingModel {
  const kit = new ModelKit();
  addPaving(kit);
  const [w, d, z] = [1.4, 0.94, -0.18];
  const front = z + d / 2;
  const ground = 0.4;
  const upper = (level - 1) * STOREY;
  const h = ground + upper + (level > 1 ? 0.04 : 0);
  kit.add(box(w, h, d), 'brick', BRICK, { at: [0, h / 2 + 0.02, z] });
  kit.add(box(w + 0.02, 0.06, d + 0.02), 'stone', CONCRETE_DARK, { at: [0, 0.05, z] });

  // Shop windows with lit shelves behind them, on both sides of the corner that faces the player.
  const shopWindow = (x: number, width: number) => {
    kit.add(box(width + 0.04, 0.25, 0.02), 'metal', BLACK, { at: [x, 0.185, front + 0.006] });
    kit.add(box(width, 0.21, 0.02), 'lamp', 0xb98e58, { at: [x, 0.185, front + 0.01] });
    const goods = [RED, BLUE, SAFETY_YELLOW, GREEN, WHITE_PAINT];
    for (let i = 0; i < width / 0.07 - 1; i++) {
      kit.add(box(0.045, 0.04 + (i % 3) * 0.015, 0.02), 'plaster', goods[i % 5], {
        at: [x - width / 2 + 0.05 + i * 0.07, 0.115 + (i % 3) * 0.007, front + 0.014],
      });
    }
  };
  shopWindow(-0.4, 0.46);
  shopWindow(0.42, 0.42);
  kit.add(box(0.2, 0.28, 0.02), 'metal', BLACK, { at: [0.02, 0.16, front + 0.006] });
  kit.add(box(0.16, 0.25, 0.02), 'glass', PANE, { at: [0.02, 0.155, front + 0.011] });
  const walls = wallsOf(w, d, [0, z]);
  for (const { facing, x, z: middle } of [walls[1], walls[3]]) {
    const place = onWall([x, 0, middle], facing);
    for (const along of [-0.22, 0.22]) {
      kit.add(box(0.36, 0.25, 0.02), 'metal', BLACK, place(along, 0.185, 0.006));
      kit.add(box(0.32, 0.21, 0.02), 'lamp', 0xb98e58, place(along, 0.185, 0.01));
      kit.add(box(0.012, 0.21, 0.024), 'metal', BLACK, place(along, 0.185, 0.01));
      kit.add(box(0.4, 0.012, 0.1), 'plaster', GREEN, {
        ...place(along, 0.335, 0.045),
        turn: [0.4 * cos(facing), facing, 0],
      });
    }
  }
  // Delivery entrance at the back: a roller door under a canopy, and a door for the staff.
  const back = onWall([0, 0, z - d / 2], PI);
  kit.add(box(0.44, 0.3, 0.02), 'metal', STEEL_DARK, back(0.3, 0.17, 0.004));
  for (let i = 0; i < 9; i++) {
    kit.add(box(0.4, 0.024, 0.02), 'paint', 0xaeb3b2, back(0.3, 0.035 + i * 0.031, 0.008));
  }
  kit.add(box(0.56, 0.02, 0.13), 'metal', STEEL_DARK, back(0.3, 0.35, 0.065));
  addDoor(kit, back, -0.14, GREEN);
  addWindows(kit, { at: [0.48, 0.02, z - d / 2], facing: PI, width: 0.3, floors: 1, columns: 2 });
  addBins(kit, 0.5, z - d / 2 - 0.08);
  for (let i = 0; i < 14; i++) {
    kit.add(box(0.1, 0.012, 0.25), 'plaster', i % 2 ? WHITE_PAINT : GREEN, {
      at: [(i - 6.5) * 0.1, 0.345, front + 0.11],
      turn: [0.42, 0, 0],
    });
  }
  kit.add(box(w + 0.03, 0.03, d + 0.03), 'plaster', CONCRETE, { at: [0, ground + 0.02, z] });
  for (const { facing, x, z: middle, length } of walls) {
    addWindows(kit, {
      at: [x, ground + 0.03, middle],
      facing,
      width: length - 0.08,
      floors: level - 1,
      columns: length > 1 ? 6 : 4,
    });
  }
  addFlatRoof(kit, w, d, h + 0.02, [0, z], CONCRETE);
  addRoofUnit(kit, -0.4, h + 0.05, z - 0.2, 1.4);
  addRoofUnit(kit, 0.1, h + 0.05, z - 0.25);

  // A roof sign with a shopping bag, lit at night like in any town.
  const sign = { x: 0.42, y: h + 0.06 };
  for (const side of [-0.1, 0.1]) {
    kit.add(box(0.014, 0.12, 0.014), 'metal', STEEL_DARK, { at: [sign.x + side, sign.y + 0.04, front - 0.06] });
  }
  kit.add(box(0.34, 0.34, 0.05), 'paint', GREEN, { at: [sign.x, sign.y + 0.26, front - 0.06] });
  kit.add(box(0.17, 0.16, 0.06), 'lamp', LAMPLIGHT, { at: [sign.x, sign.y + 0.22, front - 0.06] });
  kit.add(new THREE.TorusGeometry(0.045, 0.01, 8, 16, PI), 'lamp', LAMPLIGHT, {
    at: [sign.x, sign.y + 0.3, front - 0.06],
    scale: [1, 1, 3.4],
  });

  // Crates of fruit and vegetables on the pavement.
  for (const [x, fruit] of [
    [-0.56, 0xb5502a],
    [-0.38, 0x6d8a3c],
    [-0.2, 0xc99a2c],
  ]) {
    kit.add(box(0.15, 0.08, 0.1), 'wood', WOOD, { at: [x, 0.07, front + 0.14] });
    for (let i = 0; i < 6; i++) {
      kit.add(ball(0.022, 8), 'plaster', fruit, {
        at: [x - 0.045 + (i % 3) * 0.045, 0.118, front + 0.12 + Math.floor(i / 3) * 0.04],
      });
    }
  }
  addLampPost(kit, -0.72, 0.72);
  return { object: kit.build() };
}

/** A bistro with a terrace; higher levels add a dining room and a roof terrace. */
function restaurant(level: number): BuildingModel {
  const kit = new ModelKit();
  addPaving(kit, 0xa8957c);
  const [w, d, x, z] = [1.2, 0.84, -0.14, -0.33];
  const front = z + d / 2;
  const h = level * 0.34 + 0.04;
  kit.add(box(w, h, d), 'plaster', 0xd9c7a6, { at: [x, h / 2 + 0.02, z] });
  kit.add(box(w + 0.02, 0.08, d + 0.02), 'stone', CONCRETE_DARK, { at: [x, 0.05, z] });
  for (const { facing, x: wx, z: wz, length } of wallsOf(w, d, [x, z])) {
    const place = onWall([wx, 0, wz], facing);
    const columns = length > 1 ? 4 : 3;
    for (let floor = 0; floor < level; floor++) {
      const y = 0.2 + floor * 0.34;
      for (let i = 0; i < columns; i++) {
        const along = ((i + 0.5) / columns - 0.5) * (length - 0.08);
        const door = floor === 0 && i === 1 && (facing === 0 || facing === PI);
        kit.add(box(0.23, 0.25, 0.02), 'wood', 0x4f3626, place(along, y, 0.005));
        kit.add(box(0.19, 0.21, 0.02), door ? 'wood' : 'lamp', door ? 0x6e3b2a : 0xb98a52, place(along, y, 0.01));
        kit.add(box(0.01, 0.21, 0.02), 'wood', 0x4f3626, place(along, y, 0.013));
      }
    }
  }
  for (let floor = 0; floor < level; floor++) {
    kit.add(box(w + 0.03, 0.022, d + 0.03), 'plaster', WHITE_PAINT, { at: [x, 0.37 + floor * 0.34, z] });
  }
  // Kitchen side: an extractor pipe up the wall and the bins.
  const vent: [number, number] = [x - w / 2 - 0.035, z - d / 2 + 0.06];
  kit.add(cylinder(0.022, 0.022, h, 12), 'metal', STEEL, { at: [vent[0], h / 2 + 0.06, vent[1]] });
  addBins(kit, 0.62, -0.1, PI / 2);
  for (let i = 0; i < 4; i++) {
    kit.add(box(0.28, 0.012, 0.18), 'plaster', 0x7a2c26, {
      at: [x + ((i + 0.5) / 4 - 0.5) * (w - 0.08), 0.355, front + 0.08],
      turn: [0.45, 0, 0],
    });
  }
  if (level < 3) {
    kit.add(gable(w + 0.1, 0.28, d + 0.12), 'roof', TILES, { at: [x, h + 0.02, z] });
  } else {
    // A roof terrace instead of the tiled roof.
    addFlatRoof(kit, w, d, h + 0.02, [x, z], WHITE_PAINT);
    addParasol(kit, x - 0.36, h + 0.05, z + 0.18, 0x7a2c26);
    addParasol(kit, x + 0.06, h + 0.05, z + 0.2, 0xe6dcc8);
    addParasol(kit, x + 0.4, h + 0.05, z - 0.02, 0x7a2c26);
    kit.add(box(0.34, 0.24, 0.26), 'plaster', 0xd9c7a6, { at: [x - 0.38, h + 0.14, z - 0.26] });
  }
  const stack = h + (level < 3 ? 0.3 : 0.2);
  kit.add(box(0.13, 0.34, 0.13), 'brick', BRICK_DARK, { at: [x + 0.32, stack, z - 0.24] });
  kit.add(cylinder(0.035, 0.035, 0.08, 10), 'metal', STEEL_DARK, { at: [x + 0.32, stack + 0.2, z - 0.24] });

  // Hanging sign with a knife and fork.
  const sign: [number, number, number] = [x + w / 2 + 0.17, 0.5, front - 0.05];
  kit.add(box(0.3, 0.014, 0.014), 'metal', BLACK, { at: [sign[0] - 0.03, 0.64, sign[2]] });
  kit.add(cylinder(0.11, 0.11, 0.025, 28), 'paint', 0x3a2a22, { at: sign, turn: [PI / 2, 0, 0] });
  for (const side of [-1, 1]) {
    kit.add(box(0.014, 0.14, 0.04), 'lamp', LAMPLIGHT, { at: [sign[0] + side * 0.03, sign[1], sign[2]] });
    kit.add(box(side < 0 ? 0.038 : 0.022, 0.05, 0.04), 'lamp', LAMPLIGHT, {
      at: [sign[0] + side * 0.03, sign[1] + 0.045, sign[2]],
    });
  }
  // Terrace.
  kit.add(box(1.5, 0.02, 0.56), 'wood', 0x9a7350, { at: [0, 0.03, 0.48] });
  addParasol(kit, -0.5, 0.04, 0.5, 0xe6dcc8);
  addParasol(kit, -0.02, 0.04, 0.56, 0x7a2c26);
  addParasol(kit, 0.46, 0.04, 0.48, 0xe6dcc8);
  addHedge(kit, 0, 0.77, 1.3);
  addTree(kit, 0.66, -0.56, 0.5, 9);
  return { object: kit.build() };
}

/** Lawn, old trees, a pond with a fountain. Trees grow with the level, and level 3 has a bandstand. */
function park(level: number): BuildingModel {
  const kit = new ModelKit();
  addPaving(kit);
  kit.add(box(1.54, 0.03, 1.54), 'grass', GRASS, { at: [0, 0.02, 0] });
  const path = 0.036;
  kit.add(box(0.2, 0.01, 1.6), 'plaster', SAND, { at: [0.02, path, 0] });
  kit.add(box(0.78, 0.01, 0.18), 'plaster', SAND, { at: [-0.4, path, 0.12] });
  const grown = 1 + (level - 1) * 0.3;
  const trees: [x: number, z: number, height: number][] = [
    [-0.5, -0.42, 0.9],
    [-0.16, -0.62, 0.66],
    [-0.62, 0.46, 0.7],
    [0.58, -0.5, 0.78],
    [0.3, -0.66, 0.55],
    [-0.28, 0.62, 0.55],
    [0.64, 0.66, 0.5],
    [-0.68, -0.08, 0.6],
  ];
  trees.slice(0, 4 + level).forEach(([x, z, height], i) => addTree(kit, x, z, height * grown, i + 1));

  const pond = { x: 0.44, z: 0.16 };
  kit.add(cylinder(0.27, 0.29, 0.05, 36), 'stone', CONCRETE, { at: [pond.x, 0.045, pond.z] });
  kit.add(cylinder(0.24, 0.24, 0.012, 36), 'glass', WATER, { at: [pond.x, 0.068, pond.z] });
  kit.add(cylinder(0.05, 0.07, 0.09, 16), 'stone', CONCRETE, { at: [pond.x, 0.1, pond.z] });
  addBench(kit, -0.14, 0.32, 0.9);
  addBench(kit, 0.42, 0.56, PI);
  addLampPost(kit, 0.16, 0.68);
  addLampPost(kit, -0.1, -0.24);
  addHedge(kit, 0.74, -0.05, 0.6, PI / 2);
  const beds = [RED, SAFETY_YELLOW, 0xb06a86, 0xe6e0d4];
  for (let i = 0; i < 18; i++) {
    kit.add(ball(0.014, 6), 'plaster', beds[i % 4], {
      at: [0.18 + (i % 6) * 0.034, 0.055, 0.42 + Math.floor(i / 6) * 0.035],
    });
  }
  if (level > 2) {
    const stand = { x: -0.34, z: 0.3 };
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI * 2;
      kit.add(cylinder(0.01, 0.01, 0.34, 8), 'paint', WHITE_PAINT, {
        at: [stand.x + sin(a) * 0.17, 0.25, stand.z + cos(a) * 0.17],
      });
    }
    kit.add(cylinder(0.2, 0.22, 0.06, 24), 'stone', CONCRETE, { at: [stand.x, 0.06, stand.z] });
    kit.add(cylinder(0.02, 0.24, 0.16, 6), 'roof', SLATE, { at: [stand.x, 0.5, stand.z] });
  }

  const drops = 40;
  const spray = new THREE.InstancedMesh(paint(ball(0.008, 5), 0xe4eef2), material('plaster'), drops);
  const matrix = new THREE.Matrix4();
  const animate = (time: number) => {
    for (let i = 0; i < drops; i++) {
      const age = (time * 0.7 + i / drops) % 1;
      const a = i * 2.4;
      const away = 0.15 * age;
      spray.setMatrixAt(
        i,
        matrix.makeTranslation(
          pond.x + cos(a) * away,
          0.15 + 0.85 * age * (1 - age) - 0.06 * age,
          pond.z + sin(a) * away,
        ),
      );
    }
    spray.instanceMatrix.needsUpdate = true;
  };
  animate(0);
  spray.frustumCulled = false;
  const object = kit.build();
  object.add(spray);
  return { object, animate };
}

/** A pit head: a steel headframe with a turning wheel, a conveyor, a silo and heaps of Moon dust. */
function regolithMine(level: number): BuildingModel {
  const kit = new ModelKit();
  addPaving(kit, 0x77746e);
  const shaft = { x: -0.3, z: -0.3 };
  const top = 1.05 + (level - 1) * 0.35;
  kit.add(box(0.5, 0.05, 0.5), 'plaster', CONCRETE, { at: [shaft.x, 0.04, shaft.z] });
  kit.add(box(0.26, 0.06, 0.26), 'plaster', BLACK, { at: [shaft.x, 0.042, shaft.z] });

  // Headframe: four legs with cross bracing.
  const corner = (i: number, y: number): [number, number, number] => {
    const r = 0.3 - (0.16 * y) / top;
    const a = PI / 4 + (i * PI) / 2;
    return [shaft.x + cos(a) * r, y, shaft.z + sin(a) * r];
  };
  const stages = 3 + level;
  for (let i = 0; i < 4; i++) {
    kit.add(bar(corner(i, 0.02), corner(i, top), 0.02), 'paint', SAFETY_YELLOW);
    for (let s = 0; s < stages; s++) {
      const [y0, y1] = [(s / stages) * top + 0.05, ((s + 1) / stages) * top];
      kit.add(bar(corner(i, y0), corner(i + 1, y1), 0.008), 'metal', STEEL_DARK);
      kit.add(bar(corner(i + 1, y0), corner(i, y1), 0.008), 'metal', STEEL_DARK);
      kit.add(bar(corner(i, y1), corner(i + 1, y1), 0.011), 'paint', SAFETY_YELLOW);
    }
  }
  kit.add(box(0.34, 0.025, 0.34), 'metal', STEEL_DARK, { at: [shaft.x, top, shaft.z] });
  kit.add(bar([shaft.x + 0.1, top, shaft.z + 0.06], [0.42, 0.3, -0.5], 0.006), 'metal', BLACK);

  // Winding house.
  kit.add(box(0.46, 0.34, 0.4), 'brick', BRICK, { at: [0.5, 0.19, -0.56] });
  kit.add(gable(0.52, 0.13, 0.46), 'roof', SLATE, { at: [0.5, 0.36, -0.56] });
  for (const { facing, x, z, length } of wallsOf(0.46, 0.4, [0.5, -0.56])) {
    const house = { at: [x, 0.01, z] as [number, number, number], facing };
    addWindows(kit, { ...house, width: length - 0.03, floors: 1, columns: 2, skip: (_, i) => facing === 0 && i === 0 });
    if (facing === 0) {
      addDoor(kit, onWall(house.at, facing), -0.11, GREEN);
    }
  }

  // Conveyor up to the silo; more silos at higher levels.
  const start: [number, number, number] = [shaft.x + 0.18, 0.1, shaft.z + 0.2];
  const end: [number, number, number] = [0.38, 0.74, 0.34];
  for (const side of [-0.035, 0.035]) {
    kit.add(
      bar([start[0] + side, start[1], start[2] - side], [end[0] + side, end[1], end[2] - side], 0.016),
      'paint',
      0x54585c,
    );
  }
  kit.add(bar(start, end, 0.03), 'plaster', REGOLITH_DARK);
  kit.add(bar([0.12, 0, 0.1], [0.12, 0.44, 0.1], 0.012), 'metal', STEEL_DARK);
  const silos: [x: number, z: number, height: number][] = [
    [0.46, 0.42, 0.5],
    [0.58, 0.02, 0.62],
    [0.12, 0.62, 0.72],
  ];
  for (const [x, z, height] of silos.slice(0, level)) {
    kit.add(cylinder(0.17, 0.17, height, 28), 'metal', STEEL, { at: [x, 0.16 + height / 2, z] });
    kit.add(cylinder(0.03, 0.18, 0.09, 28), 'metal', STEEL, { at: [x, 0.2 + height, z] });
    kit.add(cylinder(0.17, 0.06, 0.1, 28), 'metal', STEEL_DARK, { at: [x, 0.11, z] });
    for (const y of [0.3, 0.45]) {
      kit.add(cylinder(0.174, 0.174, 0.012, 28), 'metal', STEEL_DARK, { at: [x, y, z] });
    }
    for (let i = 0; i < 4; i++) {
      const a = PI / 4 + (i * PI) / 2;
      kit.add(box(0.02, 0.2, 0.02), 'metal', STEEL_DARK, { at: [x + cos(a) * 0.14, 0.1, z + sin(a) * 0.14] });
    }
  }
  // Heaps of dug-up regolith.
  for (const [x, z, r, h] of [
    [-0.5, 0.46, 0.27, 0.2],
    [-0.24, 0.62, 0.17, 0.12],
  ]) {
    kit.add(heap(r, h), 'plaster', REGOLITH, { at: [x, 0.02, z] });
  }
  for (let i = 0; i < 9; i++) {
    const a = i * 2.1;
    kit.add(new THREE.IcosahedronGeometry(0.02 + (i % 3) * 0.012, 0), 'plaster', i % 2 ? REGOLITH : REGOLITH_DARK, {
      at: [-0.44 + cos(a) * 0.3, 0.035, 0.5 + sin(a) * 0.24],
      turn: [i, i * 2, 0],
    });
  }
  const object = kit.build();

  const wheel = new ModelKit().add(ring(0.14, 0.014, 32), 'metal', STEEL_DARK);
  for (let i = 0; i < 4; i++) {
    wheel.add(box(0.28, 0.012, 0.012), 'metal', STEEL_DARK, { turn: [0, 0, (i * PI) / 4] });
  }
  const sheave = wheel.add(cylinder(0.02, 0.02, 0.1, 10), 'metal', STEEL, { turn: [PI / 2, 0, 0] }).build();
  sheave.position.set(shaft.x, top + 0.17, shaft.z);
  const stand = new ModelKit()
    .add(box(0.02, 0.18, 0.02), 'paint', SAFETY_YELLOW, { at: [shaft.x, top + 0.09, shaft.z + 0.05] })
    .add(box(0.02, 0.18, 0.02), 'paint', SAFETY_YELLOW, { at: [shaft.x, top + 0.09, shaft.z - 0.05] })
    .build();
  object.add(sheave, stand);
  return { object, animate: (t) => (sheave.rotation.z = t * 1.6) };
}

/** A rounded pile with uneven sides. */
function heap(r: number, h: number): THREE.BufferGeometry {
  const shape = new THREE.ConeGeometry(r, h, 18, 5);
  const position = shape.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const wobble = 1 + 0.12 * sin(x * 40 + y * 30) + 0.1 * cos(z * 37);
    position.setXYZ(i, x * wobble, y > h * 0.45 ? h * 0.42 : y, z * wobble);
  }
  shape.computeVertexNormals();
  return shape.translate(0, h / 2, 0);
}
