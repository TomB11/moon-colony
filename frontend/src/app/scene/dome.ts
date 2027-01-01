import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ModelKit, box, cylinder, material, paint, ring } from './kit';
import { SUN_DIRECTION } from './light';
import { ASPHALT, CONCRETE, CONCRETE_DARK, GRASS, STEEL, STEEL_DARK, WHITE_PAINT } from './palette';

export const PLOT_SIZE = 2;
/** The streets between the plots lie this much lower. */
export const STREET_DEPTH = 0.045;
const RIBS = 24;
/** The dome is flatter than half a ball. */
export const FLATTEN = 0.62;
const SIGNAL_ON = 0xff9a3c;
const SIGNAL_OFF = 0x5a3a20;
const MAX_GRID = 13;
/** How long the dome takes to grow, in seconds. */
const GROWTH_TIME = 5.5;

/** The dome reaches just past the corner plots. */
export function domeRadius(grid: number): number {
  return (grid / 2) * PLOT_SIZE * Math.SQRT2 + 0.9;
}

const NO_TINT = new THREE.Color(1, 1, 1);

/** The glass dome, its frame and the deck with the plots. All of it grows together. */
export class Dome {
  readonly object = new THREE.Group();

  private readonly shell = new THREE.Group();
  private readonly deck: THREE.Mesh;
  private readonly lawn: THREE.Mesh;
  private readonly rim = new THREE.Group();
  private readonly signals = new THREE.MeshBasicMaterial({ color: SIGNAL_ON });
  private readonly glass = glassMaterial();
  private readonly frame = frameMaterial();
  private readonly plots: THREE.InstancedMesh;

  private tints = new Map<string, THREE.Color | null>();
  private radius = 0;
  private grid = 0;
  private growth: { from: number; to: number; time: number; done: () => void } | null = null;

  constructor() {
    const glass = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 32, 0, Math.PI * 2, 0, Math.PI / 2), this.glass);
    glass.renderOrder = 10;
    const frame = new THREE.Mesh(frameGeometry(), this.frame);
    frame.renderOrder = 11;
    this.shell.add(glass, frame);

    const slabShape = new THREE.CylinderGeometry(1, 1.02, 0.12, 128).translate(0, -0.06 - STREET_DEPTH - 0.006, 0);
    this.deck = new THREE.Mesh(paint(slabShape, CONCRETE_DARK), material('plaster'));
    this.deck.receiveShadow = true;

    // The ground around the plots is sown with grass.
    const lawnShape = new THREE.CylinderGeometry(0.93, 0.93, 0.01, 96).translate(0, -STREET_DEPTH - 0.006, 0);
    this.lawn = new THREE.Mesh(paint(lawnShape, GRASS), material('lawn'));
    this.lawn.receiveShadow = true;
    this.deck.add(this.lawn);

    // Anchors that slide outwards when the dome grows.
    const anchor = new ModelKit()
      .add(box(0.5, 0.2, 0.34), 'plaster', CONCRETE, { at: [0.06, 0.02, 0] })
      .add(box(0.2, 0.2, 0.2), 'metal', STEEL_DARK, { at: [0, 0.2, 0] })
      .add(cylinder(0.035, 0.035, 0.5, 12), 'metal', STEEL, { at: [0.36, 0.06, 0.09], turn: [0, 0, 1.25] })
      .add(cylinder(0.035, 0.035, 0.5, 12), 'metal', STEEL, { at: [0.36, 0.06, -0.09], turn: [0, 0, 1.25] })
      .build();
    for (let i = 0; i < RIBS; i++) {
      const holder = new THREE.Group();
      holder.rotation.y = (i / RIBS) * Math.PI * 2;
      const arm = anchor.clone();
      const signal = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), this.signals);
      signal.position.set(0.16, 0.16, 0);
      arm.add(signal);
      holder.add(arm);
      this.rim.add(holder);
    }

    this.plots = new THREE.InstancedMesh(plotGeometry(), material('plaster'), MAX_GRID * MAX_GRID);
    this.plots.receiveShadow = true;
    for (let i = 0; i < MAX_GRID * MAX_GRID; i++) {
      this.plots.setColorAt(i, NO_TINT);
    }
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

  /** Colours for plots, by "row,col"; a plot without one keeps its own look. */
  tint(colors: Map<string, THREE.Color | null>): void {
    this.tints = colors;
    this.paintPlots();
  }

  private paintPlots(): void {
    const reach = (this.grid - 1) / 2;
    for (let i = 0; i < this.grid * this.grid; i++) {
      const plot = `${Math.floor(i / this.grid) - reach},${(i % this.grid) - reach}`;
      this.plots.setColorAt(i, this.tints.get(plot) ?? NO_TINT);
    }
    this.plots.instanceColor!.needsUpdate = true;
  }

  show(grid: number): void {
    this.growth = null;
    this.grid = grid;
    this.setRadius(domeRadius(grid));
    this.layPlots(grid, grid, 1);
    this.paintPlots();
    this.signals.color.set(SIGNAL_ON);
    this.glass.uniforms['flash'].value = 0;
    this.object.visible = this.rim.visible = this.shell.visible = this.lawn.visible = true;
    this.lawn.scale.setScalar(1);
    this.raise(1, 1);
  }

  /**
   * The first time the dome goes up. Each step runs from 0 to 1: the deck spreads, plots rise one after another,
   * ribs climb from the edge to the top, glass follows them until the dome is closed,
   * and only then grass can grow.
   */
  assemble(grid: number, steps: { deck: number; plots: number; ribs: number; glass: number; lawn: number }): void {
    this.growth = null;
    this.grid = grid;
    this.object.visible = steps.deck > 0;
    const full = domeRadius(grid);
    this.setRadius(full);
    const reach = Math.max(0.05, steps.deck);
    this.deck.scale.set((full + 0.35) * reach, 1, (full + 0.35) * reach);
    for (const holder of this.rim.children) {
      holder.children[0].position.x = full * reach;
    }
    this.layPlots(1, grid, steps.plots);
    this.rim.visible = steps.deck > 0.3;
    this.shell.visible = steps.ribs > 0;
    this.lawn.visible = steps.lawn > 0;
    this.lawn.scale.set(Math.max(0.01, steps.lawn), 1, Math.max(0.01, steps.lawn));
    this.raise(steps.ribs, steps.glass);
  }

  /** How far up the ribs and the glass reach; 1 is closed. */
  private raise(ribs: number, glass: number): void {
    this.frame.uniforms['top'].value = ribs;
    this.glass.uniforms['top'].value = glass;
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
    this.signals.color.set(Math.floor(g.time * 3) % 2 ? SIGNAL_OFF : SIGNAL_ON);
    this.glass.uniforms['flash'].value = THREE.MathUtils.clamp((g.time - 4.3) / 1.2, 0, 1);

    if (g.time >= GROWTH_TIME) {
      this.show(g.to);
      g.done();
    }
  }

  private setRadius(radius: number): void {
    this.radius = radius;
    this.shell.scale.set(radius, radius * FLATTEN, radius);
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
        count++;
      }
    }
    this.plots.count = count;
    this.plots.instanceMatrix.needsUpdate = true;
  }
}

/** An empty plot: a kerb around levelled ground, with the streets that run past it. */
function plotGeometry(): THREE.BufferGeometry {
  const kit = new ModelKit();
  const half = PLOT_SIZE / 2;
  kit.add(box(PLOT_SIZE, 0.02, PLOT_SIZE), 'plaster', ASPHALT, { at: [0, -STREET_DEPTH - 0.01, 0] });
  kit.add(box(1.66, STREET_DEPTH, 1.66), 'plaster', CONCRETE, { at: [0, -STREET_DEPTH / 2, 0] });
  kit.add(box(1.5, 0.008, 1.5), 'plaster', 0x8d8678, { at: [0, 0, 0] });
  // Half of each centre line; the neighbour brings the other half.
  for (const along of [-0.6, -0.2, 0.2, 0.6]) {
    for (const side of [-1, 1]) {
      const line = { across: side * (half - 0.005), y: -STREET_DEPTH + 0.001 };
      kit.add(box(0.2, 0.002, 0.01), 'plaster', WHITE_PAINT, { at: [along, line.y, line.across] });
      kit.add(box(0.01, 0.002, 0.2), 'plaster', WHITE_PAINT, { at: [line.across, line.y, along] });
    }
  }
  return (kit.build().children[0] as THREE.Mesh).geometry;
}

const SHELL_VERTEX = /* glsl */ `
  varying vec3 vPos; varying vec3 vNormalView; varying vec3 vNormalWorld; varying vec3 vView; varying vec3 vViewWorld;
  void main() {
    vPos = position;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vNormalWorld = normalize((vec4(vNormalView, 0.0) * viewMatrix).xyz);
    vView = normalize(-mv.xyz);
    vViewWorld = normalize(cameraPosition - (modelMatrix * vec4(position, 1.0)).xyz);
    gl_Position = projectionMatrix * mv;
  }`;

/** Share of the way from the edge to the top, for a point on a dome of radius 1. */
const CLIMB = /* glsl */ `float climb(float y) { return asin(clamp(y, 0.0, 1.0)) / 1.5708; }`;

/** Clear glass: almost invisible face on, brighter towards the edge, with the Sun and the bright ground in it. */
function glassMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { flash: { value: 0 }, top: { value: 1 }, sun: { value: SUN_DIRECTION } },
    vertexShader: SHELL_VERTEX,
    fragmentShader: `uniform float flash; uniform float top; uniform vec3 sun;
      varying vec3 vPos; varying vec3 vNormalView; varying vec3 vNormalWorld; varying vec3 vView; varying vec3 vViewWorld;
      ${CLIMB}
      void main() {
        float height = climb(vPos.y);
        if (height > top) discard;
        vec3 view = normalize(vView);
        float facing = dot(normalize(vNormalView), view);
        float fresnel = 0.03 + 0.5 * pow(1.0 - abs(facing), 3.2);
        vec3 normal = normalize(vNormalWorld) * sign(facing);
        vec3 bounce = reflect(-normalize(vViewWorld), normal);
        vec3 color = mix(vec3(0.62, 0.66, 0.70), vec3(0.34, 0.44, 0.56), smoothstep(-0.1, 0.5, bounce.y));
        float glare = pow(max(dot(bounce, sun), 0.0), 700.0) * 0.5 + 0.07 * pow(max(dot(bounce, sun), 0.0), 24.0);
        float alpha = fresnel + glare;
        color = mix(color, vec3(1.0, 0.97, 0.9), clamp(glare * 1.6, 0.0, 1.0));
        float seam = 1.0 - smoothstep(0.0, 0.03, abs(height - top));
        seam *= step(top, 0.999);
        float band = (1.0 - smoothstep(0.0, 0.06, abs(vPos.y - flash * 1.1))) * step(0.001, flash) * step(flash, 0.999);
        float glow = max(seam, band);
        gl_FragColor = vec4(mix(color, vec3(1.0, 0.86, 0.66), glow), min(alpha + glow * 0.5, 0.95));
      }`,
  });
}

/** Steel arches and hoops on a dome of radius 1. */
function frameGeometry(): THREE.BufferGeometry {
  const thickness = 0.0042;
  const parts: THREE.BufferGeometry[] = [];
  const crown = 0.1;
  for (let i = 0; i < RIBS; i++) {
    parts.push(
      new THREE.TorusGeometry(1, thickness, 6, 40, Math.PI / 2 - crown)
        .rotateY((i / RIBS) * Math.PI * 2)
        .toNonIndexed(),
    );
  }
  for (const share of [0.2, 0.4, 0.6, 0.8, 1 - (crown * 2) / Math.PI]) {
    const angle = (share * Math.PI) / 2;
    parts.push(hoop(Math.cos(angle), thickness * 0.8, Math.sin(angle)));
  }
  parts.push(hoop(1, thickness * 2.4, 0.012));
  return mergeGeometries(parts);
}

const hoop = (radius: number, thickness: number, y: number) =>
  ring(radius, thickness, 128)
    .rotateX(Math.PI / 2)
    .translate(0, y, 0)
    .toNonIndexed();

/** The frame fades on the near side, so it never hides the buildings. */
function frameMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { top: { value: 1 }, sun: { value: SUN_DIRECTION } },
    vertexShader: SHELL_VERTEX,
    fragmentShader: `uniform float top; uniform vec3 sun;
      varying vec3 vPos; varying vec3 vNormalView; varying vec3 vNormalWorld; varying vec3 vView; varying vec3 vViewWorld;
      ${CLIMB}
      void main() {
        if (climb(vPos.y) > top) discard;
        float light = 0.3 + 0.62 * max(dot(normalize(vNormalWorld), sun), 0.0);
        float facing = dot(normalize(vPos), normalize(vViewWorld));
        float near = smoothstep(0.05, 0.4, facing) * smoothstep(0.02, 0.12, vPos.y);
        gl_FragColor = vec4(vec3(0.94, 0.96, 1.0) * light, mix(1.0, 0.42, near));
      }`,
  });
}
