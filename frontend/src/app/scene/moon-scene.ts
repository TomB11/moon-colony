import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PlacedBuilding, Plot } from '../game/model';
import { ReachTint } from '../game/reach';
import { Verdict } from '../game/verdict';
import { BuildingModel, createBuilding } from './building-models';
import { Colonists, MOST_PEOPLE } from './colonists';
import { Dome, PLOT_SIZE } from './dome';
import { disposeModel, setPower } from './kit';
import { Landing, Shot } from './landing';
import { addLight } from './light';
import { MOON_RADIUS, createMoon } from './moon';
import { ReachMarks } from './reach-marks';
import { StreetDetails } from './street-details';
import { Crossings } from './streets';
import { MOST_VEHICLES, Traffic } from './traffic';
import { Sky } from './sky';

const FIELD_OF_VIEW = 28;
/** Angle of the camera above the ground. */
const TILT = THREE.MathUtils.degToRad(25);
const POP_TIME = 0.7;
/** Where the camera starts, as a turn around the vertical axis. */
const START_AZIMUTH = Math.PI / 4;
/** Multiplies the colour of a plot, so the ground keeps its texture and shadows. */
const PLOT_TINTS: Record<Verdict, THREE.Color | null> = {
  better: new THREE.Color(0.35, 1.25, 0.5),
  worse: new THREE.Color(1.7, 0.95, 0.25),
  banned: new THREE.Color(1.3, 0.22, 0.18),
  plain: null,
  taken: null,
};
const CURSOR_COLORS = { look: 0xf2c879, free: 0xd8f0e2, refused: 0xe0503f };
/** A press that moves further than this many pixels turns the camera instead of using a plot. */
const DRAG_LIMIT = 6;

interface Standing {
  building: PlacedBuilding;
  model: BuildingModel;
  age: number;
  leaving: boolean;
  /** Height to rise from: nothing for a new building, most of its height for an upgraded one. */
  grewFrom: number;
}

export interface SceneEvents {
  hover(plot: Plot | null): void;
  use(plot: Plot, touch: boolean): void;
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
  private readonly details = new StreetDetails();
  private readonly crossings = new Crossings();
  private readonly colonists = new Colonists(this.crossings);
  private readonly traffic = new Traffic(this.crossings);
  private readonly town = new THREE.Group();
  private readonly standing = new Map<string, Standing>();
  private readonly cursor = createCursor();
  private readonly reach = new ReachMarks();

  private grid = 0;
  private buildings: PlacedBuilding[] = [];
  /** How fast people and vehicles move; nothing for a pause. */
  private pace = 1;
  private zoom = 1;
  private landing: Landing | null = null;
  private menu = false;
  /** How far the picture stands right of and below the middle, as a share of the screen. */
  private readonly shift = new THREE.Vector2();
  private shiftSet = false;
  private ghost: { type: string; object: THREE.Group; material: THREE.MeshBasicMaterial } | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly events: SceneEvents,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.castShadows(addLight(this.renderer, this.scene));

    this.scene.add(this.sky.object, createMoon(), this.dome.object, this.colonists.object, this.traffic.object);
    this.scene.add(this.details.object, this.town, this.reach.object, this.cursor);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enablePan = false;
    this.controls.enableZoom = false;
    this.controls.enableDamping = true;
    this.controls.minPolarAngle = this.controls.maxPolarAngle = Math.PI / 2 - TILT;
    this.camera.position.setFromSphericalCoords(1, Math.PI / 2 - TILT, START_AZIMUTH);

    this.listen();
    this.resizes = new ResizeObserver(() => this.resize());
    this.resizes.observe(canvas);
    this.renderer.setAnimationLoop(() => this.frame());
  }

  /** Shows the colony. New buildings rise from the ground, and missing ones sink. */
  showColony(buildings: PlacedBuilding[], colonists: number, grid: number, powered: boolean): void {
    this.endLanding();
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
    this.buildings = buildings;
    this.details.show(buildings, this.grid);
    this.colonists.show(colonists, buildings, this.narrow ? MOST_PEOPLE / 2 : MOST_PEOPLE);
    this.traffic.show(buildings, this.narrow ? MOST_VEHICLES / 2 : MOST_VEHICLES);
    setPower(powered);
  }

  /** Life in the streets speeds up less than the days do, so it stays calm to watch. */
  setPace(speed: number): void {
    this.pace = speed && 1 + (speed - 1) * 0.2;
  }

  /** Small screens show fewer people and vehicles. */
  private get narrow(): boolean {
    return this.canvas.clientWidth < 760;
  }

  /** Takes the lower level of an upgraded building away at once, so the new one grows out of it. */
  private clearUpgraded(next: PlacedBuilding): boolean {
    for (const [key, s] of this.standing) {
      const { type, row, col, level } = s.building;
      if (type === next.type && row === next.row && col === next.col && level < next.level) {
        this.remove(s);
        this.standing.delete(key);
        return true;
      }
    }
    return false;
  }

  /** Plays the opening of a new game on the bare Moon. It stays at its last picture until showColony. */
  land(grid: number, done: () => void): void {
    this.endLanding();
    for (const s of this.standing.values()) {
      this.remove(s);
    }
    this.standing.clear();
    this.colonists.show(0, [], 0);
    this.traffic.show([], 0);
    this.details.show([], grid);
    this.grid = 0;
    this.controls.enabled = false;
    setPower(true);
    this.landing = new Landing(this.dome, grid, done);
    this.scene.add(this.landing.object);
  }

  /** Behind the menu the camera circles the saved colony. Without one it shows the bare Moon. */
  showMenu(open: boolean, empty: boolean): void {
    if (open && empty && !this.landing) {
      this.land(5, () => {});
      this.landing!.held = true;
    }
    if (this.menu && !open) {
      this.faceHome();
    }
    this.menu = open;
    this.controls.enabled = !open && !this.landing;
  }

  /** Turns the camera to where a game starts. */
  private faceHome(): void {
    this.camera.position.setFromSphericalCoords(1, Math.PI / 2 - TILT, START_AZIMUTH).add(this.controls.target);
  }

  private endLanding(): void {
    if (this.landing) {
      this.scene.remove(this.landing.object);
      this.landing.dispose();
      this.landing = null;
      this.controls.enabled = !this.menu;
      this.faceHome();
    }
  }

  private remove(standing: Standing): void {
    this.town.remove(standing.model.object);
    disposeModel(standing.model.object);
  }

  growDome(to: number, done: () => void): void {
    // The old edge of the town is no edge any more.
    this.details.show(this.buildings, to);
    this.dome.grow(to, () => {
      this.grid = to;
      done();
    });
  }

  /** Where the top of the building on a plot is on the canvas, in CSS pixels. Null when it cannot be seen. */
  anchor(plot: Plot): { x: number; y: number } | null {
    const standing = [...this.standing.values()].find(
      (s) => !s.leaving && s.building.row === plot.row && s.building.col === plot.col,
    );
    if (!standing) {
      return null;
    }
    const top = new THREE.Box3().setFromObject(standing.model.object).max.y;
    const at = new THREE.Vector3(plot.col * PLOT_SIZE, top, plot.row * PLOT_SIZE).project(this.camera);
    if (Math.abs(at.x) > 1 || Math.abs(at.y) > 1 || at.z > 1) {
      return null;
    }
    return { x: ((at.x + 1) / 2) * this.canvas.clientWidth, y: ((1 - at.y) / 2) * this.canvas.clientHeight };
  }

  /** Colours the plots by how well they suit the chosen building; an empty list clears them. */
  tintPlots(plots: (Plot & { verdict: Verdict })[]): void {
    this.dome.tint(new Map(plots.map((p) => [`${p.row},${p.col}`, PLOT_TINTS[p.verdict]])));
  }

  /** Marks the plots a building helps or harms; an empty list clears them. */
  showReach(plots: (Plot & { tint: ReachTint })[]): void {
    this.reach.show(plots);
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
    const color = blueprint ? (allowed ? CURSOR_COLORS.free : CURSOR_COLORS.refused) : CURSOR_COLORS.look;
    (this.cursor.material as THREE.MeshBasicMaterial).color.set(color);
    if (plot) {
      this.cursor.position.set(plot.col * PLOT_SIZE, 0.012, plot.row * PLOT_SIZE);
    }
    if (this.ghost) {
      this.ghost.object.visible = !!plot;
      this.ghost.material.color.set(allowed ? 0xcfe8dc : 0xe88a7c);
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

  private castShadows(sun: THREE.DirectionalLight): void {
    sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    const reach = 17;
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 5, far: 90 });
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
          this.events.use(plot, e.pointerType === 'touch');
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
    // A finger also leaves when it lifts, but the plot it tapped stays marked.
    this.canvas.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && this.events.hover(null), options);
    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoom = THREE.MathUtils.clamp(this.zoom * Math.exp(e.deltaY * 0.001), 0.36, 1.25);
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
      this.camera.updateProjectionMatrix();
    }
  }

  /** Moves the picture out from under the cards and the menu; slowly, so that starting a game is one smooth shot. */
  private makeRoom(delta: number): void {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    const tall = height > width;
    const wanted = this.menu ? (tall ? [0, -0.16] : [0.17, 0]) : [0, tall ? 0.17 : 0];
    const pace = this.calm ? 1 : 1 - Math.exp(-delta * 2.5);
    this.shift.lerp(new THREE.Vector2(...wanted), this.shiftSet ? pace : 1);
    this.shiftSet = true;
    this.camera.setViewOffset(width, height, -this.shift.x * width, -this.shift.y * height, width, height);
  }

  private frame(): void {
    this.timer.update();
    const delta = Math.min(this.timer.getDelta(), 0.1);
    const time = this.timer.getElapsed();

    this.landing?.update(delta);
    this.dome.update(delta);
    this.updateTown(delta, this.calm ? 0 : time);
    const walked = this.calm ? 0 : delta * this.pace;
    this.colonists.update(walked);
    this.traffic.update(walked);
    this.cursor.scale.setScalar(this.calm ? 1 : 1 + 0.025 * Math.sin(time * 5));
    this.makeRoom(delta);
    this.updateCamera();
    this.renderer.render(this.scene, this.camera);
  }

  private updateTown(delta: number, time: number): void {
    for (const [key, s] of this.standing) {
      s.age += delta;
      const t = Math.min(1, s.age / POP_TIME);
      if (s.leaving && t >= 1) {
        this.remove(s);
        this.standing.delete(key);
        continue;
      }
      const size = s.leaving ? 1 - t * t : s.grewFrom + (1 - s.grewFrom) * rise(t);
      s.model.object.scale.y = Math.max(0.001, size);
      s.model.animate?.(time + s.building.row * 1.7 + s.building.col);
    }
  }

  /** Keeps the whole dome in view on wide and narrow screens, also while it grows. */
  private updateCamera(): void {
    const radius = this.dome.framedRadius || 1;
    const narrow = Math.max(1, 1 / this.camera.aspect);
    const usual: Shot = {
      target: new THREE.Vector3(0, radius * 0.1, 0),
      distance: radius * 4.2 * narrow * this.zoom,
      azimuth: START_AZIMUTH,
      elevation: TILT,
    };
    this.controls.target.copy(usual.target);
    if (this.landing) {
      const { target, distance, azimuth, elevation } = this.landing.shot(usual);
      // The same scene has to fit on a phone held upright.
      const room = Math.min(distance * Math.min(narrow, 1.5), Math.max(distance, usual.distance));
      this.camera.position.setFromSphericalCoords(room, Math.PI / 2 - elevation, azimuth).add(target);
      this.camera.lookAt(target);
    } else if (this.menu) {
      const turn = this.calm ? 0 : this.timer.getElapsed() * 0.05;
      this.camera.position
        .setFromSphericalCoords(radius * 3.3 * narrow, Math.PI / 2 - 0.2, START_AZIMUTH + turn)
        .add(usual.target);
      this.camera.lookAt(usual.target);
    } else {
      const offset = this.camera.position.clone().sub(usual.target).setLength(usual.distance);
      this.camera.position.copy(usual.target).add(offset);
      this.controls.update();
    }
    const height = this.camera.position.y;
    this.sky.update(this.camera, Math.acos(MOON_RADIUS / (MOON_RADIUS + height)), this.timer.getElapsed());
  }
}

/** Rises quickly and comes to rest gently. */
function rise(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function createCursor(): THREE.Mesh {
  const outer = 0.86;
  const inner = 0.81;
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
    new THREE.MeshBasicMaterial({ color: CURSOR_COLORS.look }),
  );
  cursor.visible = false;
  return cursor;
}

function createGhost(type: string) {
  const object = createBuilding(type).object;
  const material = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5 });
  object.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.material = material;
      child.castShadow = false;
    }
  });
  return { type, object, material };
}

/** Pictures of the buildings for the menu, drawn from the same models that stand in the colony. */
export function drawPortraits(types: string[]): Record<string, string> {
  const [width, height] = [372, 252];
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(width, height, false);
  const scene = new THREE.Scene();
  const sun = addLight(renderer, scene);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.01;
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 30, far: 50 });
  renderer.shadowMap.enabled = true;
  const camera = new THREE.OrthographicCamera();

  const portraits: Record<string, string> = {};
  for (const type of types) {
    const model = createBuilding(type);
    model.animate?.(0.6);
    scene.add(model.object);
    const bounds = new THREE.Box3().setFromObject(model.object).getBoundingSphere(new THREE.Sphere());
    camera.position.copy(bounds.center).add(new THREE.Vector3(10, 7, 10));
    camera.lookAt(bounds.center);
    const half = bounds.radius * 0.72;
    Object.assign(camera, { left: (-half * width) / height, right: (half * width) / height, top: half, bottom: -half });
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
