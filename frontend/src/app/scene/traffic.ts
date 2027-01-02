import * as THREE from 'three';
import { STREET_DEPTH } from './dome';
import { ModelKit, box, cylinder, instanced } from './kit';
import { BLACK, LAMPLIGHT, REGOLITH, STEEL, STEEL_DARK, WHITE_PAINT } from './palette';
import { seeded } from './seeded';
import { Crossings, Standing } from './streets';
import { TrafficFlow, VehicleKind } from './traffic-flow';

/** The most vehicles that are ever shown. */
export const MOST_VEHICLES = 14;
/** The models are drawn this much larger, so that they can be told apart from above. */
const SCALE = 1.12;
const COLORS: Record<VehicleKind, number[]> = {
  car: [0xc8443a, 0x3f7fb5, 0xf0eee6, 0xe0b040, 0x5f9a72, 0x8a939c],
  van: [0xf4f1e8, 0x6fa3c7, 0xe9c46a],
  truck: [0xe0a526, 0xd98a2b],
};

/** Small electric cars, delivery vans and mine trucks on the streets beside buildings. */
export class Traffic {
  readonly object = new THREE.Group();
  private readonly flow: TrafficFlow;
  private readonly models: Record<VehicleKind, THREE.InstancedMesh[]> = {
    car: instanced(car(), MOST_VEHICLES),
    van: instanced(van(), MOST_VEHICLES),
    truck: instanced(truck(), MOST_VEHICLES),
  };

  constructor(crossings: Crossings) {
    this.flow = new TrafficFlow(crossings, seeded(77));
    for (const [kind, layers] of Object.entries(this.models)) {
      const colors = COLORS[kind as VehicleKind];
      for (const layer of layers) {
        for (let i = 0; layer.name === 'paint' && i < MOST_VEHICLES; i++) {
          layer.setColorAt(i, new THREE.Color(colors[i % colors.length]));
        }
        this.object.add(layer);
      }
    }
  }

  show(buildings: readonly Standing[], limit: number): void {
    this.flow.show(buildings, limit);
  }

  update(delta: number): void {
    this.flow.update(delta);
    const turn = new THREE.Quaternion();
    const matrix = new THREE.Matrix4();
    for (const [kind, layers] of Object.entries(this.models)) {
      const shown = this.flow.vehicles.filter((v) => v.kind === kind);
      shown.forEach(({ at, heading, size }, i) => {
        turn.setFromAxisAngle(UP, heading);
        const scale = Math.max(0.001, size) * SCALE;
        matrix.compose(new THREE.Vector3(at.x, -STREET_DEPTH, at.z), turn, new THREE.Vector3(scale, scale, scale));
        layers.forEach((layer) => layer.setMatrixAt(i, matrix));
      });
      for (const layer of layers) {
        layer.count = shown.length;
        layer.visible = shown.length > 0;
        layer.instanceMatrix.needsUpdate = true;
      }
    }
  }
}

const UP = new THREE.Vector3(0, 1, 0);
const WINDOWS = 0x1d2730;
/** Takes the colour of each vehicle. */
const OWN = 0xffffff;

/** Every vehicle drives towards +z. */
function addWheels(kit: ModelKit, width: number, places: number[], radius: number): void {
  for (const z of places) {
    for (const side of [-1, 1]) {
      const at = (out: number): [number, number, number] => [side * (width / 2 - out), radius, z];
      const turn: [number, number, number] = [0, 0, Math.PI / 2];
      kit.add(cylinder(radius, radius, 0.016, 12), 'plaster', BLACK, { at: at(0.006), turn });
      kit.add(cylinder(radius * 0.5, radius * 0.5, 0.018, 10), 'metal', STEEL, { at: at(0.006), turn });
    }
  }
}

function addLights(kit: ModelKit, width: number, length: number, y: number): void {
  for (const side of [-1, 1]) {
    const x = side * (width / 2 - 0.016);
    kit.add(box(0.016, 0.01, 0.004), 'lamp', LAMPLIGHT, { at: [x, y, length / 2 + 0.001] });
    kit.add(box(0.014, 0.01, 0.004), 'plaster', 0xd0261c, { at: [x, y, -length / 2 - 0.001] });
  }
}

function car(): THREE.Group {
  const kit = new ModelKit();
  kit.add(box(0.084, 0.03, 0.196), 'paint', OWN, { at: [0, 0.033, 0] });
  kit.add(box(0.078, 0.012, 0.17), 'paint', OWN, { at: [0, 0.053, -0.004] });
  // A cabin with slanted front and back: a narrower box on a wider one.
  kit.add(box(0.074, 0.02, 0.118), 'glass', WINDOWS, { at: [0, 0.068, -0.01] });
  kit.add(box(0.068, 0.016, 0.092), 'glass', WINDOWS, { at: [0, 0.084, -0.014] });
  kit.add(box(0.066, 0.006, 0.082), 'paint', OWN, { at: [0, 0.095, -0.016] });
  kit.add(box(0.087, 0.01, 0.2), 'plaster', STEEL_DARK, { at: [0, 0.019, 0] });
  addWheels(kit, 0.09, [-0.06, 0.06], 0.02);
  addLights(kit, 0.084, 0.196, 0.038);
  return kit.build();
}

function van(): THREE.Group {
  const kit = new ModelKit();
  kit.add(box(0.092, 0.1, 0.18), 'paint', OWN, { at: [0, 0.074, -0.042] });
  kit.add(box(0.09, 0.045, 0.08), 'paint', OWN, { at: [0, 0.046, 0.092] });
  kit.add(box(0.084, 0.035, 0.05), 'glass', WINDOWS, { at: [0, 0.084, 0.07] });
  kit.add(box(0.084, 0.006, 0.045), 'paint', OWN, { at: [0, 0.104, 0.064] });
  // A painted stripe with the sign of the shop.
  kit.add(box(0.094, 0.018, 0.17), 'plaster', 0x2f6d54, { at: [0, 0.07, -0.042] });
  kit.add(box(0.095, 0.03, 0.03), 'plaster', WHITE_PAINT, { at: [0, 0.084, -0.05] });
  kit.add(box(0.003, 0.08, 0.002), 'plaster', STEEL_DARK, { at: [0, 0.074, -0.133] });
  kit.add(box(0.094, 0.01, 0.264), 'plaster', STEEL_DARK, { at: [0, 0.02, 0] });
  addWheels(kit, 0.096, [-0.085, 0.085], 0.022);
  addLights(kit, 0.09, 0.264, 0.042);
  return kit.build();
}

function truck(): THREE.Group {
  const kit = new ModelKit();
  kit.add(box(0.098, 0.085, 0.075), 'paint', OWN, { at: [0, 0.075, 0.125] });
  kit.add(box(0.09, 0.034, 0.004), 'glass', WINDOWS, { at: [0, 0.092, 0.164] });
  kit.add(box(0.1, 0.03, 0.045), 'glass', WINDOWS, { at: [0, 0.092, 0.13] });
  kit.add(box(0.06, 0.016, 0.32), 'metal', STEEL_DARK, { at: [0, 0.035, 0] });
  // The skip, open at the top, with a load of regolith.
  kit.add(box(0.1, 0.012, 0.21), 'paint', OWN, { at: [0, 0.052, -0.055] });
  for (const side of [-1, 1]) {
    kit.add(box(0.008, 0.055, 0.21), 'paint', OWN, { at: [side * 0.046, 0.082, -0.055] });
    kit.add(box(0.1, 0.055, 0.008), 'paint', OWN, { at: [0, 0.082, -0.055 + side * 0.101] });
  }
  kit.add(new THREE.IcosahedronGeometry(0.05, 1), 'plaster', REGOLITH, {
    at: [0, 0.088, -0.095],
    scale: [0.84, 0.6, 1.05],
  });
  kit.add(new THREE.IcosahedronGeometry(0.05, 1), 'plaster', REGOLITH, {
    at: [0.004, 0.09, -0.02],
    scale: [0.8, 0.75, 1],
  });
  kit.add(box(0.03, 0.008, 0.012), 'lamp', 0xffa23c, { at: [0, 0.121, 0.125] });
  addWheels(kit, 0.102, [-0.115, -0.06, 0.115], 0.026);
  addLights(kit, 0.098, 0.324, 0.046);
  return kit.build();
}
