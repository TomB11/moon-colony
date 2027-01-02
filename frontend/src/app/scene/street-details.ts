import * as THREE from 'three';
import { PAVEMENT_HEIGHT } from './colonists';
import { PLOT_SIZE, STREET_DEPTH } from './dome';
import { ModelKit, ball, box, cylinder, instanced } from './kit';
import {
  ASPHALT,
  BLACK,
  BLUE,
  CONCRETE,
  CONCRETE_DARK,
  LAMPLIGHT,
  LEAF,
  LEAF_LIGHT,
  RED,
  REGOLITH,
  REGOLITH_DARK,
  SAFETY_YELLOW,
  STEEL,
  STEEL_DARK,
  WHITE_PAINT,
  WOOD,
} from './palette';
import { seeded } from './seeded';
import { Standing } from './streets';
import { YardStyle, streetPlan } from './street-plan';

const MOST_BUILDINGS = 81;
/** Streets and corners around a full 9 × 9 colony. */
const MOST_STREETS = 180;
const MOST_CORNERS = 100;
/** The pavement runs between these two lines, measured from the middle of the street. */
const KERB = 0.112;
const WALL = 0.17;
/** Where lamps and benches stand: on the edge of the plot, out of people's way. */
const EDGE = 0.815;

/** Pavements, crossings and street furniture beside the buildings that stand. Empty plots keep a bare street. */
export class StreetDetails {
  readonly object = new THREE.Group();
  private readonly streets = instanced(street(), MOST_STREETS);
  private readonly rims = instanced(rim(), 4 * 9);
  private readonly corners = instanced(corner(), MOST_CORNERS);
  private readonly yards: Record<YardStyle, THREE.InstancedMesh[]> = {
    town: instanced(townYard(), MOST_BUILDINGS),
    mine: instanced(mineYard(), MOST_BUILDINGS),
    office: instanced(officeYard(), MOST_BUILDINGS),
    works: instanced(worksYard(), MOST_BUILDINGS),
  };
  private shown = '';

  constructor() {
    const ground = [...this.streets, ...this.rims, ...this.corners];
    const all = [...ground, ...Object.values(this.yards).flat()];
    all.forEach((layer) => (layer.receiveShadow = true));
    // Flat things cast no shadow worth drawing.
    ground.forEach((layer) => (layer.castShadow = false));
    this.object.add(...all);
  }

  show(buildings: readonly Standing[], grid: number): void {
    const key = grid + buildings.map((b) => `${b.type}@${b.row},${b.col}`).join();
    if (key === this.shown) {
      return;
    }
    this.shown = key;
    const plan = streetPlan(buildings, grid);
    const along = ({ x, z, turn }: { x: number; z: number; turn: number }) =>
      new THREE.Matrix4().makeRotationY(turn).setPosition(x, -STREET_DEPTH, z);
    lay(this.streets, plan.streets.map(along));
    lay(this.rims, plan.rims.map(along));
    lay(
      this.corners,
      plan.corners.map(({ x, z }) => new THREE.Matrix4().makeTranslation(x, -STREET_DEPTH, z)),
    );
    for (const [style, layers] of Object.entries(this.yards)) {
      const places = plan.yards.filter((yard) => yard.style === style);
      lay(
        layers,
        places.map(({ row, col }) => new THREE.Matrix4().makeTranslation(col * PLOT_SIZE, 0, row * PLOT_SIZE)),
      );
    }
  }
}

function lay(layers: THREE.InstancedMesh[], places: THREE.Matrix4[]): void {
  for (const layer of layers) {
    places.forEach((place, i) => layer.setMatrixAt(i, place));
    layer.count = places.length;
    layer.visible = places.length > 0;
    layer.instanceMatrix.needsUpdate = true;
  }
}

const PAVING = 0xa9a59b;
const PAVING_EDGE = 0xcac6bb;

/** One side of a street with its kerb stones and joints, from one crossing to the next along +x. */
function addPavement(kit: ModelKit, side: number, from: number, to: number): void {
  const middle = (from + to) / 2;
  const place = (z: number, y: number): [number, number, number] => [middle, y, side * z];
  kit.add(box(to - from, PAVEMENT_HEIGHT, WALL - KERB), 'stone', PAVING, {
    at: place((WALL + KERB) / 2, PAVEMENT_HEIGHT / 2),
  });
  kit.add(box(to - from, PAVEMENT_HEIGHT + 0.002, 0.009), 'plaster', PAVING_EDGE, {
    at: place(KERB + 0.0045, PAVEMENT_HEIGHT / 2 + 0.001),
  });
}

/** Lies along +x from a corner at the origin to the next corner, 2 units further. */
function street(): THREE.Group {
  const kit = new ModelKit();
  for (const side of [-1, 1]) {
    addPavement(kit, side, WALL, 2 - WALL);
    // A drain at the kerb.
    const drain = [side > 0 ? 0.62 : 1.38, 0.002, side * (KERB - 0.014)] as const;
    kit.add(box(0.05, 0.003, 0.02), 'metal', STEEL_DARK, { at: [...drain] });
    for (const bar of [-0.015, 0, 0.015]) {
      kit.add(box(0.006, 0.0036, 0.015), 'plaster', BLACK, { at: [drain[0] + bar, drain[1], drain[2]] });
    }
  }
  // A zebra crossing and a stop line at each end.
  for (const [end, inward] of [
    [0, 1],
    [2, -1],
  ]) {
    for (let i = 0; i < 5; i++) {
      kit.add(box(0.056, 0.003, 0.022), 'plaster', WHITE_PAINT, {
        at: [end + inward * 0.142, 0.0015, (i - 2) * 0.042],
      });
    }
    kit.add(box(0.01, 0.003, 0.09), 'plaster', WHITE_PAINT, { at: [end + inward * 0.19, 0.0015, -inward * 0.055] });
  }
  // A manhole.
  kit.add(cylinder(0.024, 0.024, 0.003, 18), 'metal', STEEL_DARK, { at: [0.83, 0.0015, 0.055] });
  return kit.build();
}

/** The outer half of a street at the edge of the colony, on the right-hand side of +x. */
function rim(): THREE.Group {
  const kit = new ModelKit();
  kit.add(box(2 + 2 * WALL, 0.01, WALL), 'plaster', ASPHALT, { at: [1, -0.0035, WALL / 2] });
  return kit.build();
}

function corner(): THREE.Group {
  const kit = new ModelKit();
  const size = WALL - KERB;
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const at: [number, number, number] = [(x * (WALL + KERB)) / 2, PAVEMENT_HEIGHT / 2, (z * (WALL + KERB)) / 2];
      kit.add(box(size, PAVEMENT_HEIGHT, size), 'stone', PAVING, { at });
    }
  }
  return kit.build();
}

type Side = 0 | 1 | 2 | 3;

/** A place at the kerb: so far along a side of the plot, front, right, back or left. */
function kerb(side: Side, along: number, out = EDGE): { at: [number, number, number]; turn: [number, number, number] } {
  const angle = (side * Math.PI) / 2;
  return {
    at: [along * Math.cos(angle) + out * Math.sin(angle), 0, out * Math.cos(angle) - along * Math.sin(angle)],
    turn: [0, angle, 0],
  };
}

/** Adds boxes that are given as if the kerb ran along x and the street lay towards +z. */
function furnish(side: Side, along: number) {
  const spot = kerb(side, along);
  const turned = new THREE.Matrix4().makeRotationY(spot.turn[1]).setPosition(...spot.at);
  return (x: number, y: number, z: number) => ({
    at: new THREE.Vector3(x, y, z).applyMatrix4(turned).toArray() as [number, number, number],
    turn: spot.turn,
  });
}

/** A lamp on a curved arm over the pavement. */
function addStreetLamp(kit: ModelKit, side: Side, along: number): void {
  const place = furnish(side, along);
  kit.add(cylinder(0.006, 0.011, 0.4, 8), 'metal', STEEL_DARK, place(0, 0.2, 0));
  kit.add(cylinder(0.016, 0.018, 0.03, 8), 'metal', STEEL_DARK, place(0, 0.015, 0));
  kit.add(box(0.008, 0.008, 0.09), 'metal', STEEL_DARK, place(0, 0.4, 0.04));
  kit.add(box(0.024, 0.01, 0.05), 'metal', BLACK, place(0, 0.402, 0.085));
  kit.add(box(0.018, 0.005, 0.04), 'lamp', LAMPLIGHT, place(0, 0.395, 0.085));
}

function addSeat(kit: ModelKit, side: Side, along: number): void {
  const place = furnish(side, along);
  for (const z of [-0.011, 0.002, 0.015]) {
    kit.add(box(0.13, 0.006, 0.01), 'wood', WOOD, place(0, 0.045, z));
  }
  for (const y of [0.06, 0.074]) {
    kit.add(box(0.13, 0.009, 0.005), 'wood', WOOD, place(0, y, -0.018));
  }
  for (const x of [-0.05, 0.05]) {
    kit.add(box(0.006, 0.044, 0.032), 'metal', STEEL_DARK, place(x, 0.022, 0.001));
    kit.add(box(0.006, 0.05, 0.005), 'metal', STEEL_DARK, place(x, 0.055, -0.0155));
  }
}

function addLitterBin(kit: ModelKit, side: Side, along: number): void {
  const place = furnish(side, along);
  kit.add(cylinder(0.017, 0.014, 0.05, 12), 'paint', 0x3f5a45, place(0, 0.03, 0));
  kit.add(cylinder(0.019, 0.019, 0.008, 12), 'metal', STEEL_DARK, place(0, 0.058, 0));
}

function addPlanter(kit: ModelKit, side: Side, along: number, flowers: number[]): void {
  const place = furnish(side, along);
  kit.add(box(0.13, 0.036, 0.042), 'stone', CONCRETE, place(0, 0.02, 0));
  kit.add(box(0.118, 0.006, 0.031), 'plaster', 0x3b2b20, place(0, 0.038, 0));
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 0.02;
    const z = i % 2 ? 0.007 : -0.007;
    kit.add(ball(0.012, 6), 'leaves', i % 2 ? LEAF : LEAF_LIGHT, place(x, 0.045, z));
    kit.add(ball(0.0065, 6), 'plaster', flowers[i % flowers.length], place(x, 0.057, z));
  }
}

/** A bush cut into a ball in a square tub. */
function addTopiary(kit: ModelKit, side: Side, along: number): void {
  const place = furnish(side, along);
  kit.add(box(0.05, 0.045, 0.046), 'paint', 0x2f3338, place(0, 0.025, 0));
  kit.add(cylinder(0.004, 0.005, 0.05, 6), 'wood', 0x5b4636, place(0, 0.07, 0));
  kit.add(ball(0.032, 12), 'leaves', LEAF, place(0, 0.115, 0));
}

function addHydrant(kit: ModelKit, side: Side, along: number): void {
  const place = furnish(side, along);
  kit.add(cylinder(0.011, 0.013, 0.044, 10), 'paint', RED, place(0, 0.024, 0));
  kit.add(ball(0.0115, 10), 'paint', RED, place(0, 0.047, 0));
  kit.add(box(0.036, 0.011, 0.011), 'paint', RED, place(0, 0.034, 0));
}

/** Streets with homes, shops and parks: benches, flowers and bins. */
function townYard(): THREE.Group {
  const kit = new ModelKit();
  addStreetLamp(kit, 0, -0.5);
  addStreetLamp(kit, 1, 0.4);
  addStreetLamp(kit, 2, 0.5);
  addSeat(kit, 1, -0.12);
  addLitterBin(kit, 1, 0.02);
  addLitterBin(kit, 0, 0.62);
  addPlanter(kit, 1, -0.45, [0xe05a4f, 0xf2c14e]);
  addPlanter(kit, 3, 0.3, [0xd77fb0, 0xf4f1ea]);
  addSeat(kit, 3, -0.05);
  return kit.build();
}

/** Trimmed bushes in a row and clean paving. */
function officeYard(): THREE.Group {
  const kit = new ModelKit();
  for (const along of [-0.55, -0.3, 0.3, 0.55]) {
    addTopiary(kit, 0, along);
    addTopiary(kit, 1, along);
  }
  addStreetLamp(kit, 0, 0.42);
  addStreetLamp(kit, 1, -0.42);
  addStreetLamp(kit, 2, 0.5);
  addPlanter(kit, 1, 0, [0xf4f1ea, 0x8fb4de]);
  addPlanter(kit, 3, 0, [0xf4f1ea, 0x8fb4de]);
  addSeat(kit, 3, 0.3);
  addLitterBin(kit, 3, 0.42);
  return kit.build();
}

/** Power plants and pumps: only what is needed. */
function worksYard(): THREE.Group {
  const kit = new ModelKit();
  addStreetLamp(kit, 0, -0.5);
  addStreetLamp(kit, 1, 0.5);
  addHydrant(kit, 1, -0.3);
  // A cable box.
  const place = furnish(0, 0.45);
  kit.add(box(0.06, 0.07, 0.032), 'paint', 0x8c9a8f, place(0, 0.037, 0));
  kit.add(box(0.064, 0.005, 0.036), 'paint', STEEL, place(0, 0.074, 0));
  kit.add(box(0.014, 0.014, 0.002), 'plaster', SAFETY_YELLOW, place(0, 0.05, 0.017));
  return kit.build();
}

/** Crates, barrels and the dust that the trucks spread. */
function mineYard(): THREE.Group {
  const kit = new ModelKit();
  const random = seeded(19);
  addStreetLamp(kit, 0, 0.5);
  addStreetLamp(kit, 2, 0.5);
  const crate = (side: Side, along: number, y: number, size: number) => {
    const place = furnish(side, along);
    kit.add(box(size, size, size * 0.8), 'wood', WOOD, place(0, y + size / 2, 0));
    for (const edge of [-1, 1]) {
      kit.add(
        box(size * 1.04, size * 0.14, size * 0.84),
        'wood',
        0x6d4a30,
        place(0, y + size * (0.5 + edge * 0.36), 0),
      );
    }
  };
  crate(1, -0.45, 0, 0.055);
  crate(1, -0.385, 0, 0.05);
  crate(1, -0.42, 0.055, 0.045);
  crate(0, 0.2, 0, 0.055);
  for (const [i, along] of [-0.2, -0.155].entries()) {
    const place = furnish(1, along);
    kit.add(cylinder(0.018, 0.018, 0.055, 12), 'paint', i ? SAFETY_YELLOW : BLUE, place(0, 0.0275, 0));
    for (const y of [0.014, 0.041]) {
      kit.add(cylinder(0.0188, 0.0188, 0.003, 12), 'metal', STEEL_DARK, place(0, y, 0));
    }
  }
  // Flat spots of dust on the road and the pavement, thicker near the kerb.
  for (const side of [0, 1, 2, 3] as Side[]) {
    for (let i = 0; i < 9; i++) {
      const out = 0.86 + random() ** 1.5 * 0.13;
      const spot = kerb(side, (random() - 0.5) * 1.4, out);
      const size = 0.02 + random() * 0.035;
      const onPavement = 1 - out > KERB - 0.01;
      const height = (onPavement ? PAVEMENT_HEIGHT + 0.0025 : 0.0025) - STREET_DEPTH;
      kit.add(cylinder(size, size, 0.001, 7), 'plaster', i % 3 ? REGOLITH : REGOLITH_DARK, {
        at: [spot.at[0], height, spot.at[2]],
        turn: [0, random() * 3, 0],
        scale: [1.5, 1, 0.8],
      });
    }
  }
  const heap = furnish(0, -0.15);
  kit.add(new THREE.ConeGeometry(0.05, 0.035, 9), 'plaster', CONCRETE_DARK, {
    ...heap(0, 0.0175, 0),
    scale: [1.3, 1, 0.6],
  });
  return kit.build();
}
