import * as THREE from 'three';
import { STREET_DEPTH } from './dome';
import { material } from './kit';
import {
  ARM_SIDE,
  HIP,
  KNEE,
  LEG_SIDE,
  NECK,
  SHOULDER,
  hand,
  head,
  helmet,
  jacket,
  longHair,
  shin,
  shortHair,
  sleeve,
  suit,
  thigh,
  tiedHair,
  workwear,
} from './people-models';
import { seeded } from './seeded';
import { Crossings, Standing } from './streets';
import { Person, Strolls } from './strolls';

/** The most people that are ever shown. */
export const MOST_PEOPLE = 60;
/** The pavement is this much higher than the street. */
export const PAVEMENT_HEIGHT = 0.012;
/** The way covered by two steps. It fits the swing of the legs, so feet do not slide. */
const STRIDE = 0.19;
const SWING = 0.5;

const SKIN = [0xf0c8a8, 0xd9a47e, 0x8d5a3c, 0xe8b894, 0x5f3b28, 0xb97f57];
const HAIR = [0x2a1d16, 0x6b4226, 0x14110f, 0xb98b4e, 0x8c3f1f, 0x9a9691];
const JACKETS = [0x3f6f9c, 0xb8463a, 0xe5dcc8, 0x4f7d56, 0xd59a3a, 0x6d5f94, 0x3b4654, 0xc9788a];
const TROUSERS = [0x3a4a66, 0x2f3238, 0x8a7a5e, 0x4b4f55];
const SUITS = [0x2b3442, 0x4a4d55, 0x3c3330];

interface Look {
  skin: THREE.Color;
  hair: THREE.Color;
  top: THREE.Color;
  trousers: THREE.Color;
  style: 'shortHair' | 'longHair' | 'tiedHair';
  height: number;
}

type Layer = keyof ReturnType<typeof shapes>;
const shapes = () => ({
  jacket: jacket(),
  workwear: workwear(),
  suit: suit(),
  thigh: thigh(),
  shin: shin(),
  sleeve: sleeve(),
  hand: hand(),
  head: head(),
  shortHair: shortHair(),
  longHair: longHair(),
  tiedHair: tiedHair(),
  helmet: helmet(),
});
const WHITE = new THREE.Color(1, 1, 1);
const SHIRT = new THREE.Color(0x39506b);

/** The people of the colony. Each of them is drawn from the same few body parts. */
export class Colonists {
  readonly object = new THREE.Group();
  private readonly strolls: Strolls;
  private readonly layers = {} as Record<Layer, THREE.InstancedMesh>;
  private readonly looks = new WeakMap<Person, Look>();
  private readonly random = seeded(31);

  constructor(crossings: Crossings) {
    this.strolls = new Strolls(crossings, seeded(57));
    for (const [name, shape] of Object.entries(shapes())) {
      const pair = ['thigh', 'shin', 'sleeve', 'hand'].includes(name);
      const layer = new THREE.InstancedMesh(shape, material('cloth'), MOST_PEOPLE * (pair ? 2 : 1));
      layer.castShadow = true;
      layer.frustumCulled = false;
      layer.count = 0;
      layer.setColorAt(0, WHITE);
      this.layers[name as Layer] = layer;
      this.object.add(layer);
    }
  }

  show(count: number, buildings: readonly Standing[], limit: number): void {
    this.strolls.show(count, buildings, limit);
  }

  update(delta: number): void {
    this.strolls.update(delta);
    for (const layer of Object.values(this.layers)) {
      layer.count = 0;
    }
    for (const person of this.strolls.people) {
      this.draw(person);
    }
    for (const layer of Object.values(this.layers)) {
      layer.visible = layer.count > 0;
      layer.instanceMatrix.needsUpdate = true;
      layer.instanceColor!.needsUpdate = true;
    }
  }

  private add(name: Layer, place: THREE.Matrix4, color: THREE.Color): void {
    const layer = this.layers[name];
    layer.setMatrixAt(layer.count, place);
    layer.setColorAt(layer.count, color);
    layer.count++;
  }

  private draw(person: Person): void {
    const look = this.lookOf(person);
    const phase = (person.walked / (STRIDE * look.height)) * Math.PI * 2;
    const swing = SWING * person.gait;
    // Low gravity: every step lifts the body a little.
    const hop = 0.007 * person.gait * Math.abs(Math.cos(phase));
    const ground = PAVEMENT_HEIGHT - STREET_DEPTH;
    const size = Math.max(0.001, person.size) * look.height;
    BODY.compose(
      PLACE.set(person.at.x, ground + hop, person.at.z),
      FACING.setFromAxisAngle(UP, person.heading),
      SIZE.setScalar(size),
    );

    const worker = person.outfit === 'work';
    this.add(worker ? 'workwear' : person.outfit === 'office' ? 'suit' : 'jacket', BODY, worker ? WHITE : look.top);
    for (const side of [-1, 1]) {
      const step = phase + (side > 0 ? Math.PI : 0);
      // Turning forward is negative. The knee bends while the leg swings to the front.
      joint(LIMB, BODY, side * LEG_SIDE, HIP, 0, -Math.sin(step) * swing);
      this.add('thigh', LIMB, look.trousers);
      joint(LOWER, LIMB, 0, -KNEE, 0, 0.9 * person.gait * Math.max(0, Math.cos(step)));
      this.add('shin', LOWER, look.trousers);
      joint(LIMB, BODY, side * ARM_SIDE, SHOULDER, 0, Math.sin(step) * swing * 0.85, side * 0.1);
      this.add('sleeve', LIMB, worker ? SHIRT : look.top);
      this.add('hand', LIMB, look.skin);
    }
    joint(LIMB, BODY, 0, NECK, 0, 0);
    this.add('head', LIMB, look.skin);
    if (worker) {
      this.add('helmet', LIMB, WHITE);
    }
    if (!worker || look.style === 'longHair') {
      this.add(look.style, LIMB, look.hair);
    }
  }

  private lookOf(person: Person): Look {
    const known = this.looks.get(person);
    if (known) {
      return known;
    }
    const pick = <T>(from: readonly T[]): T => from[Math.floor(this.random() * from.length)];
    const look: Look = {
      skin: new THREE.Color(pick(SKIN)),
      hair: new THREE.Color(pick(HAIR)),
      top: new THREE.Color(pick(person.outfit === 'office' ? SUITS : JACKETS)),
      trousers: new THREE.Color(pick(TROUSERS)),
      style: pick(['shortHair', 'longHair', 'shortHair', 'tiedHair'] as const),
      height: 0.92 + this.random() * 0.16,
    };
    if (person.outfit === 'office') {
      look.trousers = look.top;
    }
    this.looks.set(person, look);
    return look;
  }
}

const UP = new THREE.Vector3(0, 1, 0);
// Used again for every person, so that walking makes no work for the garbage collector.
const [BODY, LIMB, LOWER, BEND] = [0, 1, 2, 3].map(() => new THREE.Matrix4());
const [PLACE, SIZE, ONE] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(1, 1, 1)];
const FACING = new THREE.Quaternion();
const ANGLE = new THREE.Euler();

/** Where a limb is: it hangs from a point of its parent and turns to the front and to the side. */
function joint(
  out: THREE.Matrix4,
  parent: THREE.Matrix4,
  x: number,
  y: number,
  z: number,
  forward: number,
  side = 0,
): void {
  BEND.compose(PLACE.set(x, y, z), FACING.setFromEuler(ANGLE.set(forward, 0, side)), ONE);
  out.multiplyMatrices(parent, BEND);
}
