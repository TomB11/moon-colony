import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { solidMaterial, ModelKit, box, cylinder, ring } from './kit';
import { DECK, DECK_ALT, ORANGE, STEEL, STEEL_DARK, SUIT, YELLOW } from './palette';

export const PLOT_SIZE = 2;
const RIBS = 16;
const MAX_GRID = 13;
/** How long the dome takes to grow, in seconds. */
const GROWTH_TIME = 5.5;

/** The dome reaches just past the corner plots. */
export function domeRadius(grid: number): number {
  return (grid / 2) * PLOT_SIZE * Math.SQRT2 + 0.9;
}

/** The glass dome, its frame and the deck with the plots. All of it grows together. */
export class Dome {
  readonly object = new THREE.Group();

  private readonly shell = new THREE.Group();
  private readonly deck: THREE.Mesh;
  private readonly rim = new THREE.Group();
  private readonly lamps: THREE.MeshBasicMaterial;
  private readonly glass: THREE.ShaderMaterial;
  private readonly plots: THREE.InstancedMesh;

  private radius = 0;
  private grid = 0;
  private growth: { from: number; to: number; time: number; done: () => void } | null = null;

  constructor() {
    this.glass = glassMaterial();
    const glass = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2), this.glass);
    glass.renderOrder = 10;
    const frame = new THREE.Mesh(frameGeometry(), frameMaterial());
    frame.renderOrder = 11;
    this.shell.add(glass, frame);

    this.deck = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1.03, 0.16, 96).translate(0, -0.1, 0),
      new THREE.MeshToonMaterial({ color: STEEL_DARK, gradientMap: solidMaterial.gradientMap }),
    );
    this.deck.receiveShadow = true;

    // Feet that slide outwards when the dome grows.
    this.lamps = new THREE.MeshBasicMaterial({ color: YELLOW });
    const foot = new ModelKit()
      .add(box(0.7, 0.5, 0.62), SUIT, { at: [0, 0.16, 0] })
      .add(box(0.5, 0.16, 0.74), ORANGE, { at: [0.1, 0.48, 0] })
      .add(cylinder(0.09, 0.09, 0.9, 10), STEEL, { at: [0.45, 0.1, 0.2], turn: [0, 0, Math.PI / 2] })
      .add(cylinder(0.09, 0.09, 0.9, 10), STEEL, { at: [0.45, 0.1, -0.2], turn: [0, 0, Math.PI / 2] })
      .build();
    for (let i = 0; i < RIBS; i++) {
      const holder = new THREE.Group();
      holder.rotation.y = (i / RIBS) * Math.PI * 2;
      const arm = foot.clone();
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), this.lamps);
      lamp.position.set(0.2, 0.62, 0);
      arm.add(lamp);
      holder.add(arm);
      this.rim.add(holder);
    }

    this.rim.scale.y = 0.8;

    const plate = box(1.86, 0.1, 1.86).translate(0, -0.05, 0);
    this.plots = new THREE.InstancedMesh(
      plate,
      new THREE.MeshToonMaterial({ gradientMap: solidMaterial.gradientMap }),
      MAX_GRID * MAX_GRID,
    );
    this.plots.receiveShadow = true;
    this.plots.count = 0;
    this.plots.frustumCulled = false;
    this.object.add(this.deck, this.rim, this.plots, this.shell);
  }

  /** The radius the camera should frame. It follows late, so the player sees the dome outgrow the picture first. */
  get framedRadius(): number {
    const g = this.growth;
    if (!g) {
      return this.radius;
    }
    const late = THREE.MathUtils.smootherstep(g.time, 2.4, GROWTH_TIME);
    return THREE.MathUtils.lerp(domeRadius(g.from), domeRadius(g.to), late);
  }

  show(grid: number): void {
    this.growth = null;
    this.grid = grid;
    this.setRadius(domeRadius(grid));
    this.layPlots(grid, grid, 1);
    this.lamps.color.set(YELLOW);
    this.glass.uniforms['flash'].value = 0;
  }

  grow(to: number, done: () => void): void {
    this.growth = { from: this.grid, to, time: 0, done };
  }

  update(delta: number): void {
    if (!this.growth) {
      return;
    }
    const g = this.growth;
    g.time = Math.min(GROWTH_TIME, g.time + delta);

    // The frame unlocks, slides out in three pushes, then plates rise and the glass seals.
    const slide = THREE.MathUtils.clamp((g.time - 0.7) / 2.6, 0, 1);
    const push = Math.min(2, Math.floor(slide * 3));
    const part = slide * 3 - push;
    const progress = (push + 1 - Math.pow(1 - part, 3)) / 3;
    this.setRadius(THREE.MathUtils.lerp(domeRadius(g.from), domeRadius(g.to), progress));
    this.layPlots(g.from, g.to, THREE.MathUtils.clamp((g.time - 2.2) / 2.3, 0, 1));
    this.lamps.color.set(Math.floor(g.time * 5) % 2 ? ORANGE : YELLOW);
    this.glass.uniforms['flash'].value = THREE.MathUtils.clamp((g.time - 4.3) / 1.2, 0, 1);

    if (g.time >= GROWTH_TIME) {
      this.show(g.to);
      g.done();
    }
  }

  private setRadius(radius: number): void {
    this.radius = radius;
    this.shell.scale.set(radius, radius * 0.62, radius);
    this.deck.scale.set(radius + 0.35, 1, radius + 0.35);
    for (const holder of this.rim.children) {
      holder.children[0].position.x = radius;
    }
  }

  /** Lays all plots of the smaller grid, and lets the new ones rise one after another. */
  private layPlots(from: number, to: number, progress: number): void {
    const matrix = new THREE.Matrix4();
    const reach = (to - 1) / 2;
    const oldReach = (from - 1) / 2;
    const newPlots = to * to - from * from;
    let count = 0;
    let risen = 0;
    for (let row = -reach; row <= reach; row++) {
      for (let col = -reach; col <= reach; col++) {
        let height = 0;
        if (Math.max(Math.abs(row), Math.abs(col)) > oldReach) {
          const order = risen++ / newPlots;
          const own = THREE.MathUtils.clamp((progress * 1.4 - order) / 0.4, 0, 1);
          if (own <= 0) {
            continue;
          }
          height = -0.4 * Math.pow(1 - own, 2) + 0.35 * Math.sin(own * Math.PI);
        }
        matrix.makeTranslation(col * PLOT_SIZE, height, row * PLOT_SIZE);
        this.plots.setMatrixAt(count, matrix);
        this.plots.setColorAt(count, (row + col) % 2 ? deckAlt : deckMain);
        count++;
      }
    }
    this.plots.count = count;
    this.plots.instanceMatrix.needsUpdate = true;
    if (this.plots.instanceColor) {
      this.plots.instanceColor.needsUpdate = true;
    }
  }
}

const deckMain = new THREE.Color(DECK);
const deckAlt = new THREE.Color(DECK_ALT);

function glassMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { flash: { value: 0 } },
    vertexShader: `varying vec3 vPos; varying vec3 vNormalView; varying vec3 vView;
      void main() {
        vPos = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform float flash; varying vec3 vPos; varying vec3 vNormalView; varying vec3 vView;
      void main() {
        float edge = 1.0 - abs(dot(normalize(vNormalView), normalize(vView)));
        // A drawn dome: thin film in the middle, two clear bands towards the edge.
        float alpha = 0.035 + 0.07 * step(0.55, edge) + 0.14 * step(0.76, edge) + 0.25 * step(0.9, edge);
        vec3 color = vec3(0.56, 0.90, 0.97);
        // Two slanted reflections on the side facing the Sun.
        float slant = vPos.x * 0.8 - vPos.z * 0.6 + vPos.y * 0.25;
        float streak = step(0.50, slant) * step(slant, 0.58) + step(0.62, slant) * step(slant, 0.645);
        float lit = step(0.25, vPos.y) * step(vPos.y, 0.8) * step(0.0, dot(vNormalView, vView));
        alpha += 0.11 * streak * lit;
        float band = 1.0 - smoothstep(0.0, 0.09, abs(vPos.y - flash * 1.1));
        alpha += band * 0.7 * step(0.001, flash) * step(flash, 0.999);
        gl_FragColor = vec4(mix(color, vec3(1.0), band * 0.6), min(alpha, 0.85));
      }`,
  });
}

/** Arches and hoops on a dome of radius 1. */
function frameGeometry(): THREE.BufferGeometry {
  const thickness = 0.007;
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < RIBS / 2; i++) {
    parts.push(new THREE.TorusGeometry(1, thickness, 6, 64, Math.PI).rotateY((i / (RIBS / 2)) * Math.PI));
  }
  for (const y of [0.42, 0.78]) {
    parts.push(
      ring(Math.sqrt(1 - y * y), thickness, 96)
        .rotateX(Math.PI / 2)
        .translate(0, y, 0),
    );
  }
  parts.push(
    ring(1, thickness * 2.2, 96)
      .rotateX(Math.PI / 2)
      .translate(0, 0.01, 0),
  );
  return mergeGeometries(parts);
}

/** The frame fades on the near side, so it never hides the buildings. */
function frameMaterial(): THREE.ShaderMaterial {
  const color = new THREE.Color(SUIT);
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { color: { value: color } },
    vertexShader: `varying float vFacing; varying float vY;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vFacing = dot(normalize(normalMatrix * normalize(position)), normalize(-mv.xyz));
        vY = position.y;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform vec3 color; varying float vFacing; varying float vY;
      void main() {
        float near = smoothstep(0.05, 0.4, vFacing) * smoothstep(0.02, 0.12, vY);
        gl_FragColor = vec4(color, mix(0.95, 0.3, near));
      }`,
  });
}
