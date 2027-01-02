import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { ModelKit, bar, box, cylinder } from './kit';
import { CONCRETE_DARK, GOLD_FOIL, REGOLITH, REGOLITH_DARK, STEEL, STEEL_DARK, WHITE_PAINT } from './palette';
import { EARTH_TURN } from './sky';
import { seeded } from './seeded';
import { craterProfile, regolith } from './textures';

/** The Moon is drawn much smaller than it is, so its curve and the sky fit in the picture. */
export const MOON_RADIUS = 270;
const LAND_RADIUS = 210;
/** Nothing lies closer to the centre than this, so that the largest dome has room to grow. */
export const CLEAR_GROUND = 16;

interface Crater {
  x: number;
  z: number;
  r: number;
}

function craters(): Crater[] {
  const random = seeded(77);
  const list: Crater[] = [];
  for (let tries = 0; list.length < 120 && tries < 2000; tries++) {
    const angle = random() * Math.PI * 2;
    const distance = 16 + Math.pow(random(), 1.4) * 110;
    const r = 0.8 + Math.pow(random(), 3) * (2 + distance * 0.07);
    const crater = { x: Math.cos(angle) * distance, z: Math.sin(angle) * distance, r };
    const clear =
      distance - r * 1.6 > CLEAR_GROUND - 1.5 &&
      list.every((c) => Math.hypot(c.x - crater.x, c.z - crater.z) > (c.r + r) * 1.05);
    if (clear) {
      list.push(crater);
    }
  }
  return list;
}

const CRATERS = craters();

/** Direction of the Earth over the ground, measured from +x towards +z. */
const EARTH_ANGLE = Math.atan2(-Math.cos(EARTH_TURN), -Math.sin(EARTH_TURN));

/** Rounded massifs on the horizon, worn smooth by billions of years of small impacts. */
const MOUNTAINS = (() => {
  const random = seeded(408);
  return Array.from({ length: 30 }, (_, i) => {
    const angle = (i / 30) * Math.PI * 2 + random() * 0.3;
    const distance = 84 + random() * 50;
    // A gap where the Earth stands above the horizon.
    const open = Math.abs(Math.atan2(Math.sin(angle - EARTH_ANGLE), Math.cos(angle - EARTH_ANGLE)));
    return {
      x: Math.cos(angle) * distance,
      z: Math.sin(angle) * distance,
      r: 22 + random() * 22,
      height: (3 + random() * 9) * THREE.MathUtils.smoothstep(open, 0.1, 0.6),
    };
  });
})();

/** Ground height. Flat where the dome stands. */
function ground(x: number, z: number): number {
  const distance = Math.hypot(x, z);
  const wild = THREE.MathUtils.smoothstep(distance, CLEAR_GROUND - 1, 45);
  let height = -(distance * distance) / (2 * MOON_RADIUS) - 0.12;
  height += wild * (Math.sin(x * 0.11 + 1.3) * Math.cos(z * 0.09) * 0.9 + Math.sin(x * 0.043 - z * 0.05) * 1.1);
  for (const c of CRATERS) {
    const d = Math.hypot(x - c.x, z - c.z) / c.r;
    if (d < 1.6) {
      height += craterProfile(d) * c.r * 0.24;
    }
  }
  for (const m of MOUNTAINS) {
    const d = Math.hypot(x - m.x, z - m.z) / m.r;
    if (d < 1) {
      const rough = 1 + 0.16 * Math.sin(x * 0.31 + m.z) * Math.cos(z * 0.27 + m.x) + 0.07 * Math.sin(x * 0.9 + z * 0.7);
      height += m.height * rough * (1 - d * d) ** 2;
    }
  }
  return height;
}

export function createMoon(): THREE.Object3D {
  const moon = new THREE.Group();
  moon.add(createLand(), createRocks(), createRover());
  return moon;
}

/** One repeat of the dust texture covers this many units. */
const DUST_TILE = 17;

/** Rings of ground that get wider with distance, so detail sits where the player looks. */
function createLand(): THREE.Mesh {
  const rings = 230;
  const sectors = 300;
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
      uvs.push(x / DUST_TILE, z / DUST_TILE);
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
  const land = new THREE.Mesh(geometry, dustMaterial());
  land.receiveShadow = true;
  return land;
}

/** The dust texture is laid twice, at two sizes, so the eye finds no repeats. */
function dustMaterial(): THREE.MeshStandardMaterial {
  const { map, normalMap } = regolith();
  const dust = new THREE.MeshStandardMaterial({ color: 0x787776, map, normalMap, roughness: 1, envMapIntensity: 0.12 });
  dust.normalScale.set(0.9, 0.9);
  dust.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        diffuseColor.rgb *= 0.15 + 1.15 * texture2D(map, vMapUv * 0.17 + 0.31).r;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        THREE.ShaderChunk.normal_fragment_maps.replace(
          'texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0',
          'texture2D(normalMap, vNormalMapUv).xyz + texture2D(normalMap, vNormalMapUv * 0.17 + 0.31).xyz - 1.0',
        ),
      );
  };
  return dust;
}

function createRocks(): THREE.Object3D {
  const random = seeded(4242);
  const kit = new ModelKit();
  for (let i = 0; i < 260; i++) {
    const angle = random() * Math.PI * 2;
    const distance = CLEAR_GROUND + Math.pow(random(), 1.5) * 55;
    const size = 0.05 + Math.pow(random(), 5) * 1.1;
    const x = Math.cos(angle) * distance;
    const z = Math.sin(angle) * distance;
    kit.add(boulder(size, i), 'plaster', i % 3 ? REGOLITH : REGOLITH_DARK, {
      at: [x, ground(x, z) + size * 0.22, z],
      turn: [random() * 0.6, random() * 6, random() * 0.6],
      scale: [1 + random() * 0.5, 0.6 + random() * 0.3, 1],
    });
  }
  return kit.build();
}

function boulder(size: number, seed: number): THREE.BufferGeometry {
  const raw = new THREE.IcosahedronGeometry(size, size > 0.25 ? 4 : 2);
  raw.deleteAttribute('uv');
  raw.deleteAttribute('normal');
  const shape = mergeVertices(raw, size * 1e-3);
  const position = shape.getAttribute('position');
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    const [x, y, z] = p.clone().divideScalar(size).toArray();
    // Large facets with smaller unevenness on top.
    const facets = Math.abs(Math.sin(x * 2.1 + seed) * Math.cos(y * 2.7 - seed) + Math.sin(z * 2.3 + seed * 2) * 0.6);
    const bumps = 0.05 * Math.sin(x * 9 + seed) * Math.sin(y * 8) * Math.cos(z * 10);
    p.multiplyScalar(0.78 + 0.26 * facets + bumps);
    position.setXYZ(i, p.x, p.y, p.z);
  }
  shape.computeVertexNormals();
  return shape;
}

/** A parked rover and its tracks: somebody was here before the player. */
function createRover(): THREE.Object3D {
  const kit = new ModelKit();
  kit.add(box(1.5, 0.1, 0.72), 'metal', STEEL, { at: [0, 0.42, 0] });
  kit.add(box(0.5, 0.26, 0.6), 'metal', GOLD_FOIL, { at: [-0.5, 0.58, 0] });
  kit.add(box(0.34, 0.16, 0.5), 'paint', WHITE_PAINT, { at: [0.52, 0.53, 0] });
  for (const z of [-0.18, 0.18]) {
    kit.add(box(0.26, 0.04, 0.26), 'plaster', CONCRETE_DARK, { at: [0.05, 0.58, z] });
    kit.add(box(0.04, 0.3, 0.26), 'plaster', CONCRETE_DARK, { at: [-0.1, 0.74, z], turn: [0, 0, 0.15] });
  }
  kit.add(bar([0.6, 0.6, 0.2], [0.6, 1.25, 0.2], 0.014), 'metal', STEEL);
  kit.add(new THREE.SphereGeometry(0.24, 20, 8, 0, Math.PI * 2, 0, 0.9), 'metal', GOLD_FOIL, {
    at: [0.6, 1.4, 0.2],
    turn: [Math.PI - 0.5, 0, 0.4],
  });
  for (const x of [-0.55, 0.55]) {
    for (const z of [-0.5, 0.5]) {
      kit.add(new THREE.TorusGeometry(0.19, 0.06, 10, 24), 'metal', STEEL_DARK, { at: [x, 0.24, z] });
      kit.add(cylinder(0.13, 0.13, 0.05, 16), 'metal', STEEL, { at: [x, 0.24, z], turn: [Math.PI / 2, 0, 0] });
      kit.add(box(0.5, 0.02, 0.16), 'paint', WHITE_PAINT, { at: [x, 0.5, z] });
    }
  }
  for (let i = 0; i < 40; i++) {
    for (const z of [-0.5, 0.5]) {
      kit.add(box(0.1, 0.008, 0.13), 'plaster', REGOLITH_DARK, { at: [-0.9 - i * 0.2, 0.03 + i * 0.002, z] });
    }
  }
  const rover = kit.build();
  const [x, z] = [16.7, -9];
  rover.position.set(x, ground(x, z), z);
  rover.rotation.y = -0.5;
  return rover;
}
