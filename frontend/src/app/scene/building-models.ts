import * as THREE from 'three';
import { ModelKit, ball, box, cone, cylinder, halfBall, ring, slab } from './kit';
import {
  DUST,
  DUST_DARK,
  GLASS,
  GRASS,
  INK,
  LEAF,
  LIT,
  ORANGE,
  PANEL_BLUE,
  RED,
  STEEL,
  STEEL_DARK,
  SUIT,
  TEAL,
  WATER,
  WOOD,
  YELLOW,
} from './palette';

export interface BuildingModel {
  object: THREE.Group;
  /** Moves the working parts; time is in seconds. */
  animate?: (time: number) => void;
}

const { PI, sin, cos } = Math;

/** A model for every building of this version. One plot is 2 × 2 units. */
const MODELS: Record<string, () => BuildingModel> = {
  city_hall: cityHall,
  solar_plant: solarPlant,
  water_pump: waterPump,
  housing_module: housingModule,
  shop,
  restaurant,
  park,
  regolith_mine: regolithMine,
};

export function createBuilding(type: string): BuildingModel {
  const model = MODELS[type];
  if (!model) {
    throw new Error(`No model for building "${type}"`);
  }
  return model();
}

/** The rocket that brought the first colonists, standing for good with a town hall around its foot. */
function cityHall(): BuildingModel {
  const kit = new ModelKit();
  kit.add(cylinder(0.86, 0.92, 0.16, 32), STEEL, { at: [0, 0.08, 0] });
  kit.add(cylinder(0.7, 0.74, 0.5, 32), SUIT, { at: [0, 0.4, 0] });
  kit.add(cylinder(0.78, 0.78, 0.08, 32), ORANGE, { at: [0, 0.68, 0] });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * PI * 2;
    kit.add(box(0.14, 0.2, 0.05), LIT, { at: [sin(a) * 0.72, 0.43, cos(a) * 0.72], turn: [0, a, 0], lamp: true });
  }
  // Hull: one smooth outline turned around the axis, painted in checks like a classic moon rocket.
  const profile: [number, number][] = [
    [0.3, 0.72],
    [0.4, 1.0],
    [0.45, 1.35],
    [0.44, 1.75],
    [0.37, 2.2],
    [0.25, 2.6],
    [0.1, 2.95],
    [0, 3.05],
  ];
  const wedges = 8;
  profile.slice(0, -1).forEach((bottom, row) => {
    const points = [bottom, profile[row + 1]].map(([x, y]) => new THREE.Vector2(x, y));
    for (let i = 0; i < wedges; i++) {
      const checked = row >= 1 && row <= 3;
      const color = row >= 5 ? RED : checked && (i + row) % 2 ? RED : SUIT;
      kit.add(new THREE.LatheGeometry(points, 4, (i / wedges) * PI * 2, (PI * 2) / wedges), color, { outline: false });
    }
  });
  const hull = new THREE.LatheGeometry(
    profile.map(([x, y]) => new THREE.Vector2(Math.max(0, x - 0.01), y)),
    32,
  );
  kit.add(hull, SUIT);
  kit.add(ring(0.13, 0.035), STEEL_DARK, { at: [0.27, 2.02, 0.27], turn: [-0.18, PI / 4, 0] });
  kit.add(cylinder(0.12, 0.12, 0.06), LIT, { at: [0.27, 2.02, 0.27], turn: [PI / 2 - 0.18, 0, -PI / 4], lamp: true });
  const fin = slab(
    [
      [0.3, 0.95],
      [0.42, 1.5],
      [0.98, 0.62],
      [0.98, 0.1],
      [0.84, 0.1],
      [0.76, 0.62],
    ],
    0.08,
  );
  for (let i = 0; i < 4; i++) {
    kit.add(fin, RED, { turn: [0, (i * PI) / 2, 0] });
  }
  // Door with steps, towards the camera's starting side.
  kit.add(box(0.34, 0.42, 0.14), TEAL, { at: [0.5, 0.36, 0.5], turn: [0, PI / 4, 0] });
  kit.add(box(0.2, 0.3, 0.04), LIT, { at: [0.56, 0.33, 0.56], turn: [0, PI / 4, 0], lamp: true });
  kit.add(box(0.44, 0.1, 0.3), STEEL, { at: [0.66, 0.05, 0.66], turn: [0, PI / 4, 0] });
  kit.add(cylinder(0.018, 0.018, 0.5, 6), INK, { at: [0, 3.25, 0], outline: false });

  const beacon = new ModelKit().add(ball(0.06, 10), YELLOW, { lamp: true }).build();
  beacon.position.y = 3.52;
  const object = kit.build();
  object.add(beacon);
  return { object, animate: (t) => beacon.scale.setScalar(1 + 0.45 * Math.max(0, sin(t * 3))) };
}

function solarPlant(): BuildingModel {
  const kit = new ModelKit();
  kit.add(cylinder(0.1, 0.16, 0.5), STEEL, { at: [0, 0.25, 0] });
  kit.add(box(0.46, 0.34, 0.34), ORANGE, { at: [-0.5, 0.17, 0.6] });
  kit.add(box(0.22, 0.08, 0.02), LIT, { at: [-0.5, 0.22, 0.78], lamp: true });
  kit.add(box(0.24, 0.24, 0.3), SUIT, { at: [-0.1, 0.12, 0.64] });

  // Two wings on a shared axle that slowly follow the Sun.
  const wings = new ModelKit();
  wings.add(cylinder(0.05, 0.05, 1.7, 10), STEEL_DARK, { turn: [0, 0, PI / 2] });
  for (const side of [-1, 1]) {
    wings.add(box(0.72, 0.06, 1.24), SUIT, { at: [side * 0.45, 0.04, 0] });
    for (let i = 0; i < 2; i++) {
      for (let j = 0; j < 4; j++) {
        wings.add(box(0.29, 0.03, 0.25), (i + j) % 2 ? PANEL_BLUE : 0x4470e8, {
          at: [side * 0.45 + (i - 0.5) * 0.33, 0.08, (j - 1.5) * 0.29],
          outline: false,
        });
      }
    }
  }
  const array = wings.build();
  array.position.y = 0.72;
  const object = kit.build();
  object.add(array);
  return { object, animate: (t) => array.rotation.set(0.5 + 0.1 * sin(t * 0.25), 0, 0) };
}

function waterPump(): BuildingModel {
  const kit = new ModelKit();
  kit.add(box(1.5, 0.1, 1.5), STEEL, { at: [0, 0.05, 0] });
  // Tank on legs.
  for (const [x, z] of [
    [-0.7, -0.6],
    [-0.1, -0.6],
    [-0.7, 0],
    [-0.1, 0],
  ]) {
    kit.add(cylinder(0.035, 0.035, 0.6, 8), STEEL_DARK, { at: [x, 0.4, z] });
  }
  kit.add(ball(0.46, 24), WATER, { at: [-0.4, 1.0, -0.3] });
  kit.add(ring(0.47, 0.045), SUIT, { at: [-0.4, 1.0, -0.3], turn: [PI / 2, 0, 0] });
  kit.add(cylinder(0.1, 0.1, 0.1), SUIT, { at: [-0.4, 1.47, -0.3] });
  kit.add(ball(0.07, 8), GLASS, { at: [-0.18, 1.24, 0.04], outline: false });
  // Pipes to the well.
  kit.add(cylinder(0.06, 0.06, 0.95, 10), TEAL, { at: [0.15, 0.24, 0.3], turn: [0, 0, PI / 2] });
  kit.add(cylinder(0.06, 0.06, 0.55, 10), TEAL, { at: [-0.34, 0.42, 0.3] });
  kit.add(cylinder(0.2, 0.24, 0.3), ORANGE, { at: [0.55, 0.25, 0.3] });
  kit.add(box(0.09, 0.9, 0.09), STEEL_DARK, { at: [0.55, 0.5, -0.34] });
  kit.add(box(0.05, 0.1, 0.02), LIT, { at: [0.55, 0.26, 0.54], lamp: true });

  const beam = new ModelKit()
    .add(box(0.12, 0.12, 1.15), YELLOW, { at: [0, 0, 0.06] })
    .add(box(0.2, 0.3, 0.16), RED, { at: [0, -0.04, 0.64] })
    .add(box(0.22, 0.24, 0.2), STEEL_DARK, { at: [0, 0, -0.5] })
    .build();
  beam.position.set(0.55, 1.0, -0.34);
  const rod = new ModelKit().add(cylinder(0.03, 0.03, 0.55, 8), SUIT).build();
  rod.position.set(0.55, 0.6, 0.3);
  const object = kit.build();
  object.add(beam, rod);
  return {
    object,
    animate: (t) => {
      const swing = sin(t * 2.2);
      beam.rotation.x = swing * 0.2;
      rod.position.y = 0.62 - swing * 0.12;
    },
  };
}

/** Two half-buried living tubes joined by an airlock. */
function housingModule(): BuildingModel {
  const kit = new ModelKit();
  const tube = (x: number, stripe: number) => {
    kit.add(new THREE.CylinderGeometry(0.4, 0.4, 1.3, 20, 1, false, -PI / 2, PI), SUIT, {
      at: [x, 0.12, 0],
      turn: [-PI / 2, 0, 0],
    });
    for (const z of [-0.45, 0.45]) {
      kit.add(new THREE.CylinderGeometry(0.425, 0.425, 0.14, 20, 1, false, -PI / 2, PI), stripe, {
        at: [x, 0.12, z],
        turn: [-PI / 2, 0, 0],
      });
    }
    kit.add(cylinder(0.17, 0.17, 0.05), STEEL_DARK, { at: [x, 0.3, 0.66], turn: [PI / 2, 0, 0] });
    kit.add(cylinder(0.12, 0.12, 0.05), LIT, { at: [x, 0.3, 0.68], turn: [PI / 2, 0, 0], lamp: true });
    for (const z of [-0.18, 0.14]) {
      for (const side of [-1, 1]) {
        kit.add(box(0.04, 0.14, 0.18), LIT, {
          at: [x + side * 0.37, 0.3, z],
          turn: [0, 0, side * 0.45],
          lamp: true,
        });
      }
    }
  };
  kit.add(box(1.72, 0.12, 1.5), STEEL, { at: [0, 0.06, 0] });
  tube(-0.43, TEAL);
  tube(0.43, ORANGE);
  kit.add(box(0.42, 0.44, 0.34), STEEL, { at: [0, 0.32, -0.1] });
  kit.add(cylinder(0.016, 0.016, 0.5, 6), INK, { at: [0, 0.78, -0.1], outline: false });

  const dish = new ModelKit()
    .add(new THREE.SphereGeometry(0.2, 16, 8, 0, PI * 2, 0, 1.1), SUIT, { turn: [PI - 0.9, 0, 0] })
    .add(ball(0.04, 8), RED, { at: [0, 0.03, 0.06] })
    .build();
  dish.position.set(0, 1.08, -0.1);
  const object = kit.build();
  object.add(dish);
  return { object, animate: (t) => (dish.rotation.y = 0.8 * sin(t * 0.5)) };
}

function shop(): BuildingModel {
  const kit = new ModelKit();
  kit.add(box(1.6, 0.1, 1.5), STEEL, { at: [0, 0.05, 0] });
  kit.add(box(1.36, 0.78, 0.95), TEAL, { at: [0, 0.49, -0.18] });
  kit.add(box(1.46, 0.1, 1.05), SUIT, { at: [0, 0.92, -0.18] });
  kit.add(box(0.62, 0.36, 0.03), LIT, { at: [-0.26, 0.48, 0.3], lamp: true });
  kit.add(box(0.28, 0.52, 0.04), SUIT, { at: [0.42, 0.36, 0.3] });
  kit.add(box(0.18, 0.2, 0.05), LIT, { at: [0.42, 0.46, 0.31], lamp: true });
  for (let i = 0; i < 7; i++) {
    kit.add(box(0.2, 0.04, 0.44), i % 2 ? SUIT : RED, { at: [(i - 3) * 0.2, 0.79, 0.46], turn: [0.42, 0, 0] });
  }
  // Goods on display.
  kit.add(box(0.26, 0.2, 0.22), WOOD, { at: [-0.5, 0.2, 0.56] });
  kit.add(ball(0.07, 10), ORANGE, { at: [-0.55, 0.33, 0.56] });
  kit.add(ball(0.07, 10), GRASS, { at: [-0.43, 0.33, 0.58] });
  kit.add(box(0.22, 0.2, 0.22), YELLOW, { at: [-0.18, 0.2, 0.58] });

  // A shopping bag on the roof says what this is from any distance.
  const bag = new ModelKit()
    .add(box(0.5, 0.52, 0.26), YELLOW, { at: [0, 0.26, 0] })
    .add(new THREE.TorusGeometry(0.13, 0.03, 8, 16, PI), INK, { at: [0, 0.52, 0], outline: false })
    .add(slab(star(0.15, 0.065), 0.3), RED, { at: [0, 0.25, 0], outline: false })
    .build();
  bag.position.set(0, 0.98, -0.18);
  const object = kit.build();
  object.add(bag);
  return { object, animate: (t) => (bag.rotation.y = 0.45 + 0.45 * sin(t * 0.8)) };
}

/** A flying-saucer diner under a burger with a ring like Saturn's. */
function restaurant(): BuildingModel {
  const kit = new ModelKit();
  kit.add(cylinder(0.34, 0.5, 0.24, 24), STEEL_DARK, { at: [0, 0.12, 0] });
  kit.add(cylinder(0.84, 0.5, 0.2, 32), RED, { at: [0, 0.34, 0] });
  kit.add(cylinder(0.76, 0.76, 0.24, 32), SUIT, { at: [0, 0.56, 0] });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * PI * 2;
    kit.add(box(0.22, 0.15, 0.04), LIT, { at: [sin(a) * 0.76, 0.56, cos(a) * 0.76], turn: [0, a, 0], lamp: true });
  }
  kit.add(cylinder(0.42, 0.86, 0.18, 32), RED, { at: [0, 0.77, 0] });
  kit.add(box(0.34, 0.06, 0.66), STEEL, { at: [0.52, 0.15, 0.52], turn: [0.3, PI / 4, 0] });

  const burger = new ModelKit()
    .add(cylinder(0.32, 0.28, 0.1, 24), WOOD, { at: [0, 0.05, 0] })
    .add(cylinder(0.36, 0.36, 0.05, 9), GRASS, { at: [0, 0.13, 0] })
    .add(cylinder(0.33, 0.33, 0.08, 24), 0x7a4630, { at: [0, 0.19, 0] })
    .add(box(0.5, 0.03, 0.5), YELLOW, { at: [0, 0.25, 0], turn: [0, 0.5, 0] })
    .add(halfBall(0.34), 0xe59a4d, { at: [0, 0.27, 0], scale: [1, 0.85, 1] })
    .add(ring(0.56, 0.035, 36), YELLOW, { at: [0, 0.24, 0], turn: [PI / 2 - 0.3, 0.2, 0] })
    .build();
  burger.position.y = 0.9;
  const object = kit.build();
  object.add(burger);
  return { object, animate: (t) => (burger.rotation.y = t * 0.5) };
}

function park(): BuildingModel {
  const kit = new ModelKit();
  kit.add(cylinder(0.94, 0.96, 0.12, 40), SUIT, { at: [0, 0.06, 0] });
  kit.add(cylinder(0.88, 0.88, 0.06, 40), GRASS, { at: [0, 0.13, 0], outline: false });
  kit.add(box(0.26, 0.03, 1.66), 0xe8d9b0, { at: [0.12, 0.16, 0], turn: [0, 0.55, 0], outline: false });
  const tree = (x: number, z: number, size: number, color: number) => {
    kit.add(cylinder(0.05 * size, 0.07 * size, 0.4 * size, 8), WOOD, { at: [x, 0.16 + 0.2 * size, z] });
    kit.add(ball(0.3 * size, 12), color, { at: [x, 0.16 + 0.62 * size, z], scale: [1, 1.05, 1] });
    kit.add(ball(0.2 * size, 10), color, { at: [x + 0.16 * size, 0.16 + 0.88 * size, z - 0.06 * size] });
  };
  tree(-0.5, -0.3, 1.1, LEAF);
  tree(-0.12, -0.64, 0.8, GRASS);
  tree(-0.62, 0.32, 0.7, GRASS);
  tree(0.66, -0.34, 0.75, LEAF);
  // Pond and bench.
  kit.add(cylinder(0.3, 0.3, 0.04, 24), SUIT, { at: [0.46, 0.17, 0.3], scale: [1.1, 1, 0.9] });
  kit.add(cylinder(0.25, 0.25, 0.05, 24), WATER, { at: [0.46, 0.18, 0.3], scale: [1.1, 1, 0.9], outline: false });
  kit.add(box(0.36, 0.04, 0.14), ORANGE, { at: [-0.22, 0.28, 0.54], turn: [0, 0.3, 0] });
  kit.add(box(0.28, 0.12, 0.08), STEEL_DARK, { at: [-0.22, 0.2, 0.54], turn: [0, 0.3, 0], outline: false });
  for (const [x, z, color] of [
    [0.0, 0.76, RED],
    [0.16, 0.72, YELLOW],
    [0.3, 0.7, RED],
    [0.5, -0.64, YELLOW],
    [0.36, -0.7, RED],
  ]) {
    kit.add(ball(0.05, 8), color, { at: [x, 0.2, z] });
  }
  const jet = new ModelKit();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2;
    jet.add(ball(0.04, 8), GLASS, { at: [cos(a) * 0.08, 0.16, sin(a) * 0.08], outline: false });
  }
  jet.add(cylinder(0.02, 0.035, 0.24, 8), GLASS, { at: [0, 0.12, 0], outline: false });
  const fountain = jet.build();
  fountain.position.set(0.46, 0.2, 0.3);
  const object = kit.build();
  object.add(fountain);
  return { object, animate: (t) => fountain.scale.setY(1 + 0.25 * sin(t * 4)) };
}

function regolithMine(): BuildingModel {
  const kit = new ModelKit();
  // Pit.
  kit.add(ring(0.56, 0.16, 20), DUST, { at: [-0.24, 0.06, -0.2], turn: [PI / 2, 0, 0], scale: [1, 1, 0.9] });
  kit.add(cylinder(0.5, 0.5, 0.05, 24), DUST_DARK, { at: [-0.24, 0.05, -0.2], outline: false });
  kit.add(cylinder(0.26, 0.26, 0.06, 20), INK, { at: [-0.24, 0.06, -0.2], outline: false });
  // Derrick.
  for (let i = 0; i < 4; i++) {
    const a = PI / 4 + (i * PI) / 2;
    kit.add(box(0.07, 1.62, 0.07), ORANGE, {
      at: [-0.24 + sin(a) * 0.33, 0.78, -0.2 + cos(a) * 0.33],
      turn: [-cos(a) * 0.24, 0, sin(a) * 0.24],
    });
  }
  kit.add(box(0.62, 0.06, 0.62), STEEL_DARK, { at: [-0.24, 0.92, -0.2] });
  kit.add(box(0.42, 0.22, 0.42), YELLOW, { at: [-0.24, 1.6, -0.2] });
  kit.add(box(0.1, 0.08, 0.1), LIT, { at: [-0.24, 1.76, -0.2], lamp: true });
  // Conveyor to a hopper of dug-up regolith.
  kit.add(box(0.2, 0.07, 1.0), STEEL_DARK, { at: [0.4, 0.42, 0.06], turn: [0.55, 0.35, 0] });
  kit.add(box(0.56, 0.34, 0.5), STEEL, { at: [0.54, 0.25, 0.6] });
  kit.add(box(0.58, 0.08, 0.52), RED, { at: [0.54, 0.16, 0.6] });
  for (const [x, y, z, r] of [
    [0.42, 0.46, 0.56, 0.14],
    [0.62, 0.48, 0.66, 0.15],
    [0.54, 0.54, 0.54, 0.12],
    [0.38, 0.52, 0.2, 0.08],
    [0.28, 0.66, -0.06, 0.08],
    [-0.4, 0.12, 0.62, 0.15],
    [-0.16, 0.08, 0.72, 0.1],
  ]) {
    kit.add(new THREE.IcosahedronGeometry(r), DUST, { at: [x, y, z], turn: [x * 5, y * 7, z] });
  }
  const drill = new ModelKit()
    .add(cylinder(0.05, 0.05, 1.3, 10), SUIT, { at: [0, 0.75, 0] })
    .add(cone(0.15, 0.34, 6), STEEL, { at: [0, 0.16, 0], turn: [PI, 0, 0] })
    .add(box(0.3, 0.05, 0.08), STEEL, { at: [0, 0.34, 0] })
    .build();
  drill.position.set(-0.24, 0.08, -0.2);
  const object = kit.build();
  object.add(drill);
  return {
    object,
    animate: (t) => {
      drill.rotation.y = t * 5;
      drill.position.y = 0.1 + 0.06 * sin(t * 1.6);
    },
  };
}

function star(outer: number, inner: number): [number, number][] {
  return Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? inner : outer;
    const a = (i / 10) * PI * 2;
    return [sin(a) * r, cos(a) * r];
  });
}
