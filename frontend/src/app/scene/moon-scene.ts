import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PlacedBuilding, Plot } from '../game/model';
import { BuildingModel, createBuilding } from './building-models';
import { Colonists } from './colonists';
import { Dome, PLOT_SIZE } from './dome';
import { disposeModel, inkMaterial, lampMaterial } from './kit';
import { MOON_RADIUS, createMoon } from './moon';
import { LIT, RED, TEAL, YELLOW } from './palette';
import { Sky } from './sky';

const FIELD_OF_VIEW = 28;
/** Angle of the camera above the ground. */
const TILT = THREE.MathUtils.degToRad(25);
const POP_TIME = 0.55;
/** A press that moves further than this many pixels turns the camera instead of using a plot. */
const DRAG_LIMIT = 6;

interface Standing {
  building: PlacedBuilding;
  model: BuildingModel;
  age: number;
  leaving: boolean;
  /** Size to pop up from: nothing for a new building, most of its height for an upgraded one. */
  grewFrom: number;
}

export interface SceneEvents {
  hover(plot: Plot | null): void;
  use(plot: Plot): void;
}

/** Draws the colony. It knows nothing about the rules; it is only told what to show. */
export class MoonScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 1, 1200);
  private readonly controls: OrbitControls;
  private readonly timer = new THREE.Timer();
  private readonly raycaster = new THREE.Raycaster();
  private readonly resizes: ResizeObserver;
  private readonly listeners = new AbortController();
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  private readonly sky = new Sky();
  private readonly dome = new Dome();
  private readonly colonists = new Colonists();
  private readonly town = new THREE.Group();
  private readonly standing = new Map<string, Standing>();
  private readonly cursor = createCursor();

  private grid = 0;
  private zoom = 1;
  private ghost: { type: string; object: THREE.Group; material: THREE.MeshBasicMaterial } | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly events: SceneEvents,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene.add(this.sky.object, createMoon(), this.dome.object, this.colonists.object, this.town, this.cursor);
    this.addLights();

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enablePan = false;
    this.controls.enableZoom = false;
    this.controls.enableDamping = true;
    this.controls.minPolarAngle = this.controls.maxPolarAngle = Math.PI / 2 - TILT;
    this.camera.position.set(1, 1, 1);

    this.listen();
    this.resizes = new ResizeObserver(() => this.resize());
    this.resizes.observe(canvas);
    this.renderer.setAnimationLoop(() => this.frame());
  }

  /** Shows the colony. Buildings that are new pop up, and missing ones sink. */
  showColony(buildings: PlacedBuilding[], colonists: number, grid: number, powered: boolean): void {
    const firstLook = this.grid === 0 || grid < this.grid;
    if (firstLook) {
      this.grid = grid;
      this.dome.show(grid);
    }
    const wanted = new Map(buildings.map((b) => [`${b.type}${b.level}@${b.row},${b.col}`, b]));
    for (const [key, s] of this.standing) {
      if (!wanted.has(key) && !s.leaving) {
        s.leaving = true;
        s.age = 0;
      }
    }
    for (const [key, building] of wanted) {
      const old = this.standing.get(key);
      if (old) {
        if (old.leaving) {
          old.leaving = false;
          old.age = 0;
        }
        continue;
      }
      const upgraded = this.clearUpgraded(building);
      const model = createBuilding(building.type, building.level);
      model.object.position.set(building.col * PLOT_SIZE, 0, building.row * PLOT_SIZE);
      model.object.userData['plot'] = { row: building.row, col: building.col };
      this.town.add(model.object);
      this.standing.set(key, {
        building,
        model,
        age: firstLook ? POP_TIME : 0,
        leaving: false,
        grewFrom: upgraded ? 0.7 : 0,
      });
    }
    this.colonists.show(colonists, this.grid);
    lampMaterial.color.set(powered ? LIT : 0x4a4d78);
  }

  /** Takes the lower level of an upgraded building away at once, so the new one grows out of it. */
  private clearUpgraded(next: PlacedBuilding): boolean {
    for (const [key, s] of this.standing) {
      const { type, row, col, level } = s.building;
      if (type === next.type && row === next.row && col === next.col && level < next.level) {
        this.town.remove(s.model.object);
        disposeModel(s.model.object);
        this.standing.delete(key);
        return true;
      }
    }
    return false;
  }

  growDome(to: number, done: () => void): void {
    this.dome.grow(to, () => {
      this.grid = to;
      done();
    });
  }

  /** Marks a plot. With a blueprint, the building is shown standing there in outline colour. */
  showCursor(plot: Plot | null, blueprint: string | null, allowed: boolean): void {
    if (this.ghost?.type !== blueprint) {
      if (this.ghost) {
        this.scene.remove(this.ghost.object);
        disposeModel(this.ghost.object);
        this.ghost.material.dispose();
        this.ghost = null;
      }
      if (blueprint) {
        this.ghost = createGhost(blueprint);
        this.scene.add(this.ghost.object);
      }
    }
    this.cursor.visible = !!plot;
    const color = blueprint ? (allowed ? TEAL : RED) : YELLOW;
    (this.cursor.material as THREE.MeshBasicMaterial).color.set(color);
    if (plot) {
      this.cursor.position.set(plot.col * PLOT_SIZE, 0.05, plot.row * PLOT_SIZE);
    }
    if (this.ghost) {
      this.ghost.object.visible = !!plot;
      this.ghost.material.color.set(allowed ? 0xb8fff4 : 0xff9aa6);
      this.ghost.object.position.copy(this.cursor.position);
    }
  }

  dispose(): void {
    this.renderer.setAnimationLoop(null);
    this.listeners.abort();
    this.resizes.disconnect();
    this.controls.dispose();
    disposeModel(this.scene);
    this.renderer.dispose();
  }

  private addLights(): void {
    const sun = new THREE.DirectionalLight(0xfff1d8, 2.7);
    sun.position.set(26, 30, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
    const reach = 18;
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 5, far: 80 });
    this.scene.add(sun, new THREE.HemisphereLight(0xb9c4ff, 0x6a5a9a, 1.5));
  }

  private listen(): void {
    const options = { signal: this.listeners.signal };
    let pressed: { x: number; y: number } | null = null;
    this.canvas.addEventListener('pointerdown', (e) => (pressed = { x: e.clientX, y: e.clientY }), options);
    this.canvas.addEventListener(
      'pointerup',
      (e) => {
        const still = pressed && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) < DRAG_LIMIT;
        pressed = null;
        const plot = still && e.button === 0 ? this.plotAt(e) : null;
        if (plot) {
          this.events.hover(plot);
          this.events.use(plot);
        }
      },
      options,
    );
    this.canvas.addEventListener(
      'pointermove',
      (e) => {
        if (!pressed && e.pointerType === 'mouse') {
          this.events.hover(this.plotAt(e));
        }
      },
      options,
    );
    this.canvas.addEventListener('pointerleave', () => this.events.hover(null), options);
    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoom = THREE.MathUtils.clamp(this.zoom * Math.exp(e.deltaY * 0.001), 0.55, 1.25);
      },
      { ...options, passive: false },
    );
  }

  private plotAt(event: PointerEvent): Plot | null {
    const area = this.canvas.getBoundingClientRect();
    const point = new THREE.Vector2(
      ((event.clientX - area.left) / area.width) * 2 - 1,
      -((event.clientY - area.top) / area.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(point, this.camera);
    // A click on a tall building means that building, unless the player is placing a new one.
    if (!this.ghost) {
      const hit = this.raycaster.intersectObject(this.town, true)[0];
      for (let o: THREE.Object3D | null = hit?.object ?? null; o; o = o.parent) {
        if (o.userData['plot']) {
          return o.userData['plot'];
        }
      }
    }
    const spot = this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0)), new THREE.Vector3());
    if (!spot) {
      return null;
    }
    const plot = { row: Math.round(spot.z / PLOT_SIZE) + 0, col: Math.round(spot.x / PLOT_SIZE) + 0 };
    const reach = (this.grid - 1) / 2;
    return Math.abs(plot.row) <= reach && Math.abs(plot.col) <= reach ? plot : null;
  }

  private resize(): void {
    const { clientWidth, clientHeight } = this.canvas;
    if (clientWidth && clientHeight) {
      this.renderer.setSize(clientWidth, clientHeight, false);
      this.camera.aspect = clientWidth / clientHeight;
      // On tall screens the cards cover the upper half, so the colony moves down.
      const lower = clientHeight > clientWidth ? clientHeight * 0.1 : 0;
      this.camera.setViewOffset(clientWidth, clientHeight, 0, -lower, clientWidth, clientHeight);
      this.camera.updateProjectionMatrix();
    }
  }

  private frame(): void {
    this.timer.update();
    const delta = Math.min(this.timer.getDelta(), 0.1);
    const time = this.timer.getElapsed();

    this.dome.update(delta);
    this.updateTown(delta, this.calm ? 0 : time);
    this.colonists.update(this.calm ? 0 : delta, this.calm ? 0 : time);
    this.cursor.scale.setScalar(this.calm ? 1 : 1 + 0.025 * Math.sin(time * 5));
    this.updateCamera();
    this.renderer.render(this.scene, this.camera);
  }

  private updateTown(delta: number, time: number): void {
    for (const [key, s] of this.standing) {
      s.age += delta;
      const t = Math.min(1, s.age / POP_TIME);
      if (s.leaving && t >= 1) {
        this.town.remove(s.model.object);
        disposeModel(s.model.object);
        this.standing.delete(key);
        continue;
      }
      const size = s.leaving ? 1 - t * t : s.grewFrom + (1 - s.grewFrom) * popUp(t);
      s.model.object.scale.set(Math.min(1, 0.6 + size * 0.4), Math.max(0.001, size), Math.min(1, 0.6 + size * 0.4));
      s.model.animate?.(time + s.building.row * 1.7 + s.building.col);
    }
  }

  /** Keeps the whole dome in view on wide and narrow screens, also while it grows. */
  private updateCamera(): void {
    const radius = this.dome.framedRadius || 1;
    const narrow = Math.max(1, 1 / this.camera.aspect);
    const distance = radius * 5.1 * narrow * this.zoom;
    this.controls.target.set(0, radius * 0.1, 0);
    const offset = this.camera.position.clone().sub(this.controls.target).setLength(distance);
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
    const height = this.camera.position.y;
    this.sky.update(this.camera, Math.acos(MOON_RADIUS / (MOON_RADIUS + height)), this.timer.getElapsed());
  }
}

/** Overshoots a little and settles, like something inflated quickly. */
function popUp(t: number): number {
  const s = 1.9;
  const u = t - 1;
  return 1 + (s + 1) * u * u * u + s * u * u;
}

function createCursor(): THREE.Mesh {
  const outer = 0.99;
  const inner = 0.86;
  const shape = new THREE.Shape([
    new THREE.Vector2(-outer, -outer),
    new THREE.Vector2(outer, -outer),
    new THREE.Vector2(outer, outer),
    new THREE.Vector2(-outer, outer),
  ]);
  shape.holes.push(
    new THREE.Path([
      new THREE.Vector2(-inner, -inner),
      new THREE.Vector2(-inner, inner),
      new THREE.Vector2(inner, inner),
      new THREE.Vector2(inner, -inner),
    ]),
  );
  const cursor = new THREE.Mesh(
    new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: YELLOW }),
  );
  cursor.visible = false;
  return cursor;
}

function createGhost(type: string) {
  const object = createBuilding(type).object;
  const material = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55 });
  object.traverse((child) => {
    if (child instanceof THREE.Mesh && child.material !== inkMaterial) {
      child.material = material;
      child.castShadow = false;
    }
  });
  return { type, object, material };
}

/** Pictures of the buildings for the menu, drawn from the same models that stand in the colony. */
export function drawPortraits(types: string[]): Record<string, string> {
  const size = 224;
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(size, size, false);
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xfff1d8, 2.7);
  sun.position.set(5, 6, 2);
  scene.add(sun, new THREE.HemisphereLight(0xb9c4ff, 0x6a5a9a, 1.5));
  const camera = new THREE.OrthographicCamera();

  const portraits: Record<string, string> = {};
  for (const type of types) {
    const model = createBuilding(type);
    model.animate?.(0.6);
    scene.add(model.object);
    const bounds = new THREE.Box3().setFromObject(model.object).getBoundingSphere(new THREE.Sphere());
    camera.position.copy(bounds.center).add(new THREE.Vector3(10, 7.5, 10));
    camera.lookAt(bounds.center);
    const half = bounds.radius * 1.0;
    Object.assign(camera, { left: -half, right: half, top: half, bottom: -half });
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    portraits[type] = renderer.domElement.toDataURL();
    scene.remove(model.object);
    disposeModel(model.object);
  }
  renderer.dispose();
  renderer.forceContextLoss();
  return portraits;
}
