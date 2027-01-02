import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ball, box, cylinder } from './kit';

/**
 * The parts of a person who is 0.21 tall, stands at y = 0 and looks towards +z.
 * White parts take a colour of their own for each person: clothes, skin or hair.
 */
export const HIP = 0.1;
export const KNEE = 0.05;
export const SHOULDER = 0.157;
/** From the middle of the body to a leg and to an arm. */
export const LEG_SIDE = 0.0125;
export const ARM_SIDE = 0.0285;
export const NECK = 0.168;

const OWN = 0xffffff;
const SHOE = 0x24211f;

type Part = [shape: THREE.BufferGeometry, color: number];

function merge(parts: Part[]): THREE.BufferGeometry {
  return mergeGeometries(
    parts.map(([shape, color]) => {
      const geometry = shape.index ? shape.toNonIndexed() : shape;
      const tint = new THREE.Color(color).toArray();
      const count = geometry.getAttribute('position').count;
      const colors = Float32Array.from({ length: count * 3 }, (_, i) => tint[i % 3]);
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      return geometry;
    }),
  );
}

/** A body part that narrows, round like a limb in sleeves or trousers. It hangs down from y = 0. */
function limb(top: number, bottom: number, length: number): THREE.BufferGeometry {
  return mergeGeometries([
    cylinder(top, bottom, length, 9)
      .translate(0, -length / 2, 0)
      .toNonIndexed(),
    ball(top, 9).toNonIndexed(),
  ]);
}

/** Chest, waist and hips as one shape; flat from front to back like a real body. */
function trunk(hem: number): THREE.BufferGeometry {
  const outline: [number, number][] = [
    [0.001, hem],
    [0.0225, hem],
    [0.0225, 0.104],
    [0.0195, 0.122],
    [0.0235, 0.142],
    [0.0255, 0.153],
    [0.0205, 0.162],
    [0.009, 0.1675],
    [0.0075, 0.173],
  ];
  const points = outline.map(([r, y]) => new THREE.Vector2(r, y));
  return new THREE.LatheGeometry(points, 16).scale(1.08, 1, 0.68);
}

/** A jacket with a collar, a zip and pockets. */
export const jacket = () =>
  merge([
    [trunk(0.092), OWN],
    [new THREE.TorusGeometry(0.0095, 0.0035, 6, 14).rotateX(Math.PI / 2).translate(0, 0.1665, 0), 0xd0d0d0],
    [box(0.0016, 0.062, 0.002).translate(0, 0.13, 0.0162), 0x5a5a5a],
    [box(0.011, 0.0012, 0.002).translate(-0.0115, 0.113, 0.0125), 0x5a5a5a],
    [box(0.011, 0.0012, 0.002).translate(0.0115, 0.113, 0.0125), 0x5a5a5a],
  ]);

/** A safety vest over a shirt, with reflecting stripes and a tool belt. */
export const workwear = () =>
  merge([
    [trunk(0.094), 0xf08a24],
    [cylinder(0.0238, 0.0238, 0.006, 16).scale(1.09, 1, 0.71).translate(0, 0.113, 0), 0xf4f3d2],
    [cylinder(0.0247, 0.0247, 0.006, 16).scale(1.09, 1, 0.71).translate(0, 0.136, 0), 0xf4f3d2],
    [box(0.005, 0.045, 0.0345).translate(-0.0145, 0.1435, 0), 0xf4f3d2],
    [box(0.005, 0.045, 0.0345).translate(0.0145, 0.1435, 0), 0xf4f3d2],
    [cylinder(0.0252, 0.0252, 0.006, 16).scale(1.09, 1, 0.71).translate(0, 0.099, 0), 0x4a3524],
    [box(0.009, 0.014, 0.009).translate(0.026, 0.094, 0.004), 0x4a3524],
  ]);

/** A suit jacket, open over a white shirt and a tie. */
export const suit = () =>
  merge([
    [trunk(0.087), OWN],
    [
      new THREE.ConeGeometry(0.0095, 0.036, 3).rotateX(Math.PI).scale(1, 1, 0.35).translate(0, 0.1485, 0.0152),
      0xf5f4ef,
    ],
    [box(0.0036, 0.028, 0.002).translate(0, 0.149, 0.0192), 0x9a2d2d],
    [new THREE.TorusGeometry(0.0088, 0.0026, 6, 14).rotateX(Math.PI / 2).translate(0, 0.1685, 0), 0xf5f4ef],
    [box(0.0022, 0.0022, 0.002).translate(0, 0.12, 0.0148), 0x222222],
  ]);

/** The thigh with a part of the hips; it hangs from the hip. */
export const thigh = () => merge([[limb(0.0125, 0.0092, KNEE), OWN]]);

/** The lower leg and a shoe; it hangs from the knee. */
export const shin = () =>
  merge([
    [limb(0.0093, 0.0072, 0.042), OWN],
    [box(0.0125, 0.007, 0.018).translate(0, -0.0465, 0.0035), SHOE],
    [cylinder(0.00625, 0.00625, 0.007, 10).translate(0, -0.0465, 0.0125), SHOE],
  ]);

/** An arm in a sleeve, a little bent at the elbow; it hangs from the shoulder. */
export const sleeve = () =>
  merge([
    [limb(0.0082, 0.0066, 0.034), OWN],
    [limb(0.0068, 0.0055, 0.03).rotateX(-0.35).translate(0, -0.033, 0), OWN],
  ]);

/** The hand at the end of that arm. */
export const hand = () => merge([[ball(0.0058, 8).scale(0.8, 1.25, 1).translate(0, -0.0665, 0.0122), OWN]]);

/** Head, face, ears and neck; it stands on the neck. */
export const head = () =>
  merge([
    [ball(0.0152, 16).scale(0.9, 1.2, 1).translate(0, 0.0235, 0), OWN],
    [ball(0.0115, 12).scale(0.92, 0.8, 1).translate(0, 0.0145, 0.0026), OWN],
    [cylinder(0.0062, 0.0072, 0.014, 10).translate(0, 0.004, -0.001), OWN],
    [new THREE.ConeGeometry(0.0026, 0.0068, 6).rotateX(-0.35).translate(0, 0.0222, 0.0158), 0xf2e6e0],
    [ball(0.0036, 8).scale(0.5, 1.1, 0.9).translate(-0.0138, 0.0225, 0), 0xf0dcd4],
    [ball(0.0036, 8).scale(0.5, 1.1, 0.9).translate(0.0138, 0.0225, 0), 0xf0dcd4],
    // Eyes, eyebrows and a mouth.
    [ball(0.0019, 8).translate(-0.0052, 0.0262, 0.0136), 0x1c1512],
    [ball(0.0019, 8).translate(0.0052, 0.0262, 0.0136), 0x1c1512],
    [box(0.0048, 0.001, 0.0012).translate(-0.0053, 0.0298, 0.0136), 0x4a382e],
    [box(0.0048, 0.001, 0.0012).translate(0.0053, 0.0298, 0.0136), 0x4a382e],
    [box(0.0062, 0.0012, 0.0012).translate(0, 0.0148, 0.0142), 0xa8605a],
  ]);

/** Part of a ball that covers the head from the top, lower at the back than at the front. */
const cap = (radius: number, reach: number, tilt: number) =>
  new THREE.SphereGeometry(radius, 16, 9, 0, Math.PI * 2, 0, reach).rotateX(-tilt);

export const shortHair = () =>
  merge([[cap(0.0165, 1.55, 0.5).scale(0.95, 1.16, 1.03).translate(0, 0.0248, -0.0006), OWN]]);

export const longHair = () =>
  merge([
    [cap(0.0168, 1.6, 0.55).scale(0.97, 1.16, 1.04).translate(0, 0.0248, -0.0006), OWN],
    [ball(0.0148, 12).scale(1.02, 1.5, 0.55).translate(0, 0.0135, -0.0105), OWN],
  ]);

export const tiedHair = () =>
  merge([
    [cap(0.0165, 1.5, 0.5).scale(0.95, 1.16, 1.03).translate(0, 0.0248, -0.0006), OWN],
    [ball(0.0066, 10).translate(0, 0.0345, -0.0165), OWN],
  ]);

/** A builder's helmet. */
export const helmet = () =>
  merge([
    [
      cap(0.0188, Math.PI / 2, 0)
        .scale(0.98, 1.05, 1.08)
        .translate(0, 0.0275, 0),
      0xf3c52f,
    ],
    [cylinder(0.0205, 0.0205, 0.0016, 18).scale(0.98, 1, 1.14).translate(0, 0.0278, 0.0012), 0xf3c52f],
    [box(0.004, 0.004, 0.036).translate(0, 0.0462, 0), 0xf7d452],
  ]);
