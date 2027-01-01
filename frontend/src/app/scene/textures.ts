import * as THREE from 'three';

/** Repeatable "random" numbers, so the Moon looks the same on every visit. */
export function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

/** Smooth noise from 0 to 1 that repeats after `cells` in both directions. */
function tilingNoise(cells: number, seed: number): (u: number, v: number) => number {
  const random = seeded(seed);
  const grid = Float32Array.from({ length: cells * cells }, random);
  return (u, v) => {
    const x = u * cells;
    const y = v * cells;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = (x - x0) ** 2 * (3 - 2 * (x - x0));
    const fy = (y - y0) ** 2 * (3 - 2 * (y - y0));
    const at = (i: number, j: number) => grid[((j + cells) % cells) * cells + ((i + cells) % cells)];
    const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * fx;
    const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * fx;
    return top + (bottom - top) * fy;
  };
}

/** Several sizes of noise on top of each other; 0 to 1, still repeating. */
function layeredNoise(cells: number, octaves: number, seed: number): (u: number, v: number) => number {
  const layers = Array.from({ length: octaves }, (_, i) => tilingNoise(cells * 2 ** i, seed + i * 7));
  const total = 2 - 2 ** (1 - octaves);
  return (u, v) => layers.reduce((sum, layer, i) => sum + layer(u, v) / 2 ** i, 0) / total;
}

/** A repeating texture from a function that gives the brightness of each point, 0 to 1. */
function tile(size: number, shade: (u: number, v: number) => number): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < size; x++, i += 4) {
      data[i] =
        data[i + 1] =
        data[i + 2] =
          255 * THREE.MathUtils.clamp(shade((x + 0.5) / size, (y + 0.5) / size), 0, 1);
      data[i + 3] = 255;
    }
  }
  return finish(new THREE.DataTexture(data, size, size));
}

function finish(texture: THREE.DataTexture): THREE.DataTexture {
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/** Rows of blocks, every other row shifted by half. Joints are darker, and blocks differ a little. */
function masonry(columns: number, rows: number, joint: number, contrast: number, seed: number) {
  const random = seeded(seed);
  const tones = Float32Array.from({ length: columns * rows }, random);
  const grain = layeredNoise(16, 3, seed);
  return (u: number, v: number) => {
    const row = Math.floor(v * rows);
    const x = (u * columns + (row % 2) * 0.5) % columns;
    const fx = x % 1;
    const fy = (v * rows) % 1;
    const edge = Math.min(Math.min(fx, 1 - fx) * (rows / columns), Math.min(fy, 1 - fy));
    const block = 1 - contrast * tones[row * columns + Math.floor(x)];
    return (edge < joint ? 0.62 : block) * (0.88 + 0.12 * grain(u, v));
  };
}

const fine = layeredNoise(12, 4, 3);
const broad = layeredNoise(4, 4, 21);

export const plasterTile = tile(256, (u, v) => 0.84 + 0.16 * fine(u, v));
export const brickTile = tile(256, masonry(6, 16, 0.1, 0.32, 11));
export const stoneTile = tile(256, masonry(3, 6, 0.035, 0.12, 12));
export const roofTile = tile(256, (u, v) => {
  const course = (v * 12) % 1;
  return (0.62 + 0.38 * course) * (0.8 + 0.2 * fine(u, v));
});
export const woodTile = tile(128, (u, v) => ((v * 6) % 1 < 0.08 ? 0.45 : 0.75 + 0.25 * fine(u * 0.25, v)));
export const metalTile = tile(128, (u, v) => 0.8 + 0.2 * broad(u, v));
export const grassTile = tile(256, (u, v) => 0.55 + 0.45 * (0.5 * fine(u, v) + 0.5 * broad(u, v)) + 0.1 * fine(v, u));

interface Dent {
  u: number;
  v: number;
  r: number;
}

/** Moon dust: thousands of small craters on soft ground. Both textures come from the same heights. */
export function regolith(): { map: THREE.DataTexture; normalMap: THREE.DataTexture } {
  const size = 512;
  const heights = new Float32Array(size * size);
  const soft = layeredNoise(6, 6, 91);
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < size; x++, i++) {
      heights[i] = soft(x / size, y / size) * 26;
    }
  }
  const random = seeded(1969);
  const dents: Dent[] = Array.from({ length: 520 }, () => ({
    u: random() * size,
    v: random() * size,
    r: 1.6 + Math.pow(random(), 9) * 30,
  }));
  for (const { u, v, r } of dents) {
    const reach = Math.ceil(r * 1.6);
    const depth = r * (0.08 + random() * 0.24);
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) {
        const i = ((Math.floor(v) + dy + size) % size) * size + ((Math.floor(u) + dx + size) % size);
        heights[i] += craterProfile(Math.hypot(dx, dy) / r) * depth;
      }
    }
  }

  const normals = new Uint8Array(size * size * 4);
  const colors = new Uint8Array(size * size * 4);
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < size; x++, i++) {
      const here = heights[i];
      const dx = heights[y * size + ((x + 1) % size)] - heights[y * size + ((x + size - 1) % size)];
      const dy = heights[((y + 1) % size) * size + x] - heights[((y + size - 1) % size) * size + x];
      const n = new THREE.Vector3(-dx * 0.5, -dy * 0.5, 1).normalize();
      normals.set([127 + n.x * 127, 127 + n.y * 127, 127 + n.z * 127, 255], i * 4);
      const tone = THREE.MathUtils.clamp(0.74 + 0.02 * (here - 5) + 0.16 * (fine(x / 128, y / 128) - 0.5), 0.4, 1);
      colors.set([255 * tone, 255 * tone, 255 * tone, 255], i * 4);
    }
  }
  return {
    map: finish(new THREE.DataTexture(colors, size, size)),
    normalMap: finish(new THREE.DataTexture(normals, size, size)),
  };
}

/** Height of a crater at a distance from its middle, where 1 is the rim. The bowl is 1 deep. */
export function craterProfile(distance: number): number {
  if (distance < 1) {
    return 1.22 * distance * distance - 1;
  }
  return distance < 1.6 ? 0.22 * ((1.6 - distance) / 0.6) ** 2 : 0;
}
