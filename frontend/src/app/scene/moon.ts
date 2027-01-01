import * as THREE from 'three';
import { ModelKit, box, cylinder, seeded } from './kit';
import { DUST, DUST_DARK, INK, ORANGE, STEEL_DARK, SUIT } from './palette';

/** The Moon is drawn much smaller than it is, so its curve and the sky fit in the picture. */
export const MOON_RADIUS = 270;
const LAND_RADIUS = 210;

interface Crater {
  x: number;
  z: number;
  r: number;
}

function craters(): Crater[] {
  const random = seeded(77);
  const list: Crater[] = [];
  for (let tries = 0; list.length < 90 && tries < 2000; tries++) {
    const angle = random() * Math.PI * 2;
    const distance = 16 + Math.pow(random(), 1.4) * 110;
    const r = 0.8 + Math.pow(random(), 3) * (2 + distance * 0.07);
    const crater = { x: Math.cos(angle) * distance, z: Math.sin(angle) * distance, r };
    const clear = distance - r > 14 && list.every((c) => Math.hypot(c.x - crater.x, c.z - crater.z) > (c.r + r) * 1.15);
    if (clear) {
      list.push(crater);
    }
  }
  return list;
}

const CRATERS = craters();

/** Ground height. Flat where the dome stands. */
function ground(x: number, z: number): number {
  const distance = Math.hypot(x, z);
  const wild = THREE.MathUtils.smoothstep(distance, 14, 45);
  let height = -(distance * distance) / (2 * MOON_RADIUS) - 0.12;
  height += wild * (Math.sin(x * 0.11 + 1.3) * Math.cos(z * 0.09) * 0.9 + Math.sin(x * 0.043 - z * 0.05) * 1.1);
  for (const c of CRATERS) {
    const d = Math.hypot(x - c.x, z - c.z) / c.r;
    if (d < 1) {
      height += c.r * 0.12 * (d * d - 1);
    }
  }
  return height;
}

export function createMoon(): THREE.Object3D {
  const moon = new THREE.Group();
  moon.add(createLand(), createRocks(), createRover());
  return moon;
}

/** Rings of ground that get wider with distance, so detail sits where the player looks. */
function createLand(): THREE.Mesh {
  const rings = 110;
  const sectors = 180;
  const positions: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const r = LAND_RADIUS * Math.pow(i / rings, 1.7);
    for (let j = 0; j <= sectors; j++) {
      const a = (j / sectors) * Math.PI * 2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      positions.push(x, ground(x, z), z);
      uvs.push(x / (2 * PAINTED) + 0.5, 0.5 - z / (2 * PAINTED));
      if (i < rings && j < sectors) {
        const k = i * (sectors + 1) + j;
        index.push(k, k + 1, k + sectors + 1, k + 1, k + sectors + 2, k + sectors + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const land = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ map: paintDust() }));
  land.receiveShadow = true;
  return land;
}

/** Half the width of the painted ground; further out the plain dust colour goes on. */
const PAINTED = 130;

/** Paints the dust from above: soft plains, and craters in flat tones with an ink line. */
function paintDust(): THREE.CanvasTexture {
  const size = 4096;
  const scale = size / (2 * PAINTED);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const pen = canvas.getContext('2d')!;
  const random = seeded(5);
  const blob = (x: number, z: number, r: number, color: string, wobble = 0.05) => {
    const phase = random() * 6;
    pen.fillStyle = color;
    pen.beginPath();
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const own = r * (1 + wobble * Math.sin(a * 3 + phase) + wobble * 0.6 * Math.sin(a * 5 - phase));
      pen.lineTo((x + PAINTED + Math.cos(a) * own) * scale, (z + PAINTED + Math.sin(a) * own) * scale);
    }
    pen.closePath();
    pen.fill();
  };

  pen.fillStyle = '#b6afc8';
  pen.fillRect(0, 0, size, size);
  for (let i = 0; i < 70; i++) {
    const r = 5 + random() * 13;
    const spread = () => (random() * 2 - 1) * (PAINTED - r * 1.3);
    blob(spread(), spread(), r, i % 2 ? '#bfb9d0' : '#aca4c0', 0.16);
  }
  for (let i = 0; i < 900; i++) {
    const spread = () => (random() * 2 - 1) * 70;
    blob(spread(), spread(), 0.06 + random() * 0.16, i % 3 ? '#9890b0' : '#cfc9dc');
  }
  for (const c of CRATERS) {
    blob(c.x, c.z, c.r * 1.22, '#d3cde0');
    pen.strokeStyle = '#3a3863';
    pen.lineWidth = Math.max(1.5, 0.05 * scale * Math.min(2, Math.sqrt(c.r)));
    blob(c.x, c.z, c.r, '#726a94', 0.02);
    pen.stroke();
    // The wall nearest the Sun is in shade, and light falls on the far side of the bowl.
    pen.save();
    pen.clip();
    blob(c.x - c.r * 0.24, c.z - c.r * 0.08, c.r * 0.93, '#978fb0', 0.02);
    blob(c.x - c.r * 0.5, c.z - c.r * 0.16, c.r * 0.72, '#aea7c2', 0.03);
    pen.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function createRocks(): THREE.Object3D {
  const random = seeded(4242);
  const kit = new ModelKit();
  for (let i = 0; i < 130; i++) {
    const mountain = i < 26;
    const angle = random() * Math.PI * 2;
    const distance = mountain ? 62 + random() * 45 : 13.5 + Math.pow(random(), 1.6) * 50;
    const size = mountain ? 3 + random() * 6 : 0.12 + Math.pow(random(), 3) * 1.1;
    const x = Math.cos(angle) * distance;
    const z = Math.sin(angle) * distance;
    kit.add(new THREE.IcosahedronGeometry(size, mountain ? 1 : 0), mountain ? DUST_DARK : DUST, {
      at: [x, ground(x, z) + (mountain ? -size * 0.25 : size * 0.3), z],
      turn: [random() * 6, random() * 6, random() * 6],
      scale: [1, mountain ? 0.9 + random() * 0.6 : 0.8, 1],
    });
  }
  return kit.build();
}

/** A parked rover and its tracks: somebody was here before the player. */
function createRover(): THREE.Object3D {
  const kit = new ModelKit();
  kit.add(box(1.5, 0.22, 0.9), SUIT, { at: [0, 0.48, 0] });
  kit.add(box(0.5, 0.5, 0.7), ORANGE, { at: [-0.35, 0.8, 0] });
  kit.add(box(0.06, 0.4, 0.6), INK, { at: [-0.08, 0.8, 0], outline: false });
  kit.add(cylinder(0.02, 0.02, 1, 6), INK, { at: [0.6, 1, 0.3], outline: false });
  kit.add(box(0.34, 0.22, 0.02), ORANGE, { at: [0.78, 1.36, 0.3] });
  for (const x of [-0.55, 0, 0.55]) {
    for (const z of [-0.5, 0.5]) {
      kit.add(cylinder(0.24, 0.24, 0.16, 14), STEEL_DARK, { at: [x, 0.24, z], turn: [Math.PI / 2, 0, 0] });
    }
  }
  for (let i = 0; i < 26; i++) {
    for (const z of [-0.5, 0.5]) {
      kit.add(box(0.16, 0.02, 0.18), DUST_DARK, { at: [-1.1 - i * 0.34, 0.03 + i * 0.004, z], outline: false });
    }
  }
  const rover = kit.build();
  rover.position.set(13, ground(13, -7), -7);
  rover.rotation.y = -0.5;
  return rover;
}
