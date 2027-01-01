import * as THREE from 'three';
import { CityHallParts, DOOR_OPEN, LEG_FOLD, ROCKET, createCityHall } from './city-hall';
import { Dome } from './dome';
import { disposeModel } from './kit';
import { seeded } from './textures';

const { lerp, smootherstep, clamp } = THREE.MathUtils;

const TOUCHDOWN = 7;
/** Length of the whole scene, in seconds. */
export const LANDING_TIME = 20;
const START_HEIGHT = 36;
/** Until the deck is there, the rocket stands on the bare ground. */
const BARE_GROUND = -0.12;

/** How far along a step is at a given time, from 0 to 1, with a soft start and end. */
const step = (time: number, from: number, to: number) => smootherstep(time, from, to);

export interface Shot {
  target: THREE.Vector3;
  distance: number;
  /** Turn around the vertical axis, and height above the horizon. */
  azimuth: number;
  elevation: number;
}

/**
 * The opening of a new game: the rocket lands, the town hall unfolds out of its cargo bay,
 * and the dome rises around them and closes.
 */
export class Landing {
  readonly object = new THREE.Group();
  private readonly parts: CityHallParts;
  private readonly flames = createFlames();
  private readonly dust = createDust();
  private readonly glow = new THREE.PointLight(0xffc48a, 0, 14, 1.6);
  private readonly animateHall: (time: number) => void;
  private time = 0;
  private told = false;
  /** Waits at the first picture, the bare Moon with the Earth, until the game starts. */
  held = false;

  constructor(
    private readonly dome: Dome,
    private readonly grid: number,
    private readonly done: () => void,
  ) {
    const hall = createCityHall(1);
    this.parts = hall.parts;
    this.animateHall = hall.animate;
    this.flames.position.y = 0.12;
    this.parts.rocket.add(this.flames);
    this.object.add(hall.object, this.dust, this.glow);
    this.pose();
  }

  update(delta: number): void {
    if (this.held) {
      return;
    }
    this.time = Math.min(LANDING_TIME, this.time + delta);
    this.pose();
    if (this.time >= LANDING_TIME && !this.told) {
      this.told = true;
      this.done();
    }
  }

  dispose(): void {
    disposeModel(this.object);
  }

  private get height(): number {
    return START_HEIGHT * Math.pow(clamp(1 - this.time / TOUCHDOWN, 0, 1), 2.1);
  }

  private pose(): void {
    const t = this.time;
    const p = this.parts;
    const lifted = BARE_GROUND * (1 - step(t, 13.2, 14.4));
    this.object.position.y = lifted;
    this.animateHall(t);

    // Flight. On contact the legs give way a little and spring back.
    const left = clamp(1 - t / TOUCHDOWN, 0, 1);
    const sinceContact = t - TOUCHDOWN;
    const dip = sinceContact > 0 ? 0.035 * Math.exp(-sinceContact * 3.5) * Math.sin(sinceContact * 11) : 0;
    p.rocket.position.set(ROCKET.x + 5 * left * left, this.height - dip, ROCKET.z - 3 * left * left);
    p.rocket.rotation.z = -0.1 * Math.sin(Math.PI * Math.min(1, left * 1.2)) * left;
    p.legs.forEach((leg) => (leg.rotation.z = LEG_FOLD * (1 - step(t, 3.4, 5))));

    // Engine.
    const burning = t < TOUCHDOWN ? 1 : 1 - clamp(sinceContact / 0.25, 0, 1);
    const flicker = 1 + 0.07 * Math.sin(t * 61) + 0.05 * Math.sin(t * 97);
    this.flames.visible = burning > 0;
    this.flames.scale.set(1, Math.min(1.5, 0.2 + this.height * 0.9) * burning * flicker, 1);
    const near = Math.exp(-this.height * 0.45);
    this.glow.position.set(p.rocket.position.x, 0.35, p.rocket.position.z);
    this.glow.intensity = 16 * near * burning * flicker;
    this.dust.material.uniforms['time'].value = t;

    // The cargo bay opens and the hall unfolds out of it.
    const slid = step(t, 8.5, 10);
    p.door.rotation.z = DOOR_OPEN * (step(t, 7.7, 8.6) - step(t, 12.4, 13.3));
    p.hall.visible = slid > 0;
    p.hall.scale.x = Math.max(0.02, slid);
    p.paving.visible = t > 13.2;
    const raised = [step(t, 11, 11.8), step(t, 10.4, 11.2), step(t, 9.9, 10.7), step(t, 10.7, 11.5)];
    p.walls.forEach((wall, i) => {
      const folded = 1 - raised[i];
      wall.rotation.x = (-Math.PI / 2) * folded;
      wall.position.y = folded * 0.035 * [4, 2, 1, 3][i];
    });
    const covered = step(t, 11.7, 12.5);
    p.roof.visible = covered > 0;
    p.roof.scale.x = Math.max(0.02, covered);
    const porch = step(t, 12.2, 13);
    p.porch.visible = porch > 0;
    p.porch.scale.set(1, Math.max(0.02, porch), Math.max(0.3, porch));
    const tower = step(t, 12.4, 13.5);
    p.tower.visible = tower > 0;
    p.tower.scale.y = Math.max(0.02, tower);

    this.dome.assemble(this.grid, {
      deck: step(t, 13.2, 15.4),
      plots: clamp((t - 14) / 2.2, 0, 1),
      ribs: step(t, 15, 17.3),
      lawn: step(t, 17.2, 19.4),
      glass: t >= 18.9 ? 1 : step(t, 16.2, 18.9),
    });
  }

  /** Where the camera should be. It ends exactly where the player takes over. */
  shot(end: Shot): Shot {
    const t = this.time;
    const closeness = step(t, 1.5, 7);
    const start = {
      // First the land and the Earth; then the rocket comes in from above.
      target: new THREE.Vector3(
        ROCKET.x * closeness,
        1.15 + 5.5 * (1 - Math.exp(-this.height * 0.15)),
        ROCKET.z * closeness,
      ),
      distance: lerp(34, 9.5, closeness),
      azimuth: 0.36 + 0.02 * t,
      elevation: 0.045 + 0.02 * closeness,
    };
    const look = step(t, 7.2, 10.5);
    const unfolding = {
      target: start.target.clone().lerp(new THREE.Vector3(0, 0.75, -0.1), look),
      distance: lerp(start.distance, 7.6, look),
      azimuth: lerp(start.azimuth, 0.16, look),
      elevation: lerp(start.elevation, 0.3, look),
    };
    const back = step(t, 12.8, 18.2);
    return {
      target: unfolding.target.lerp(end.target, back),
      distance: lerp(unfolding.distance, end.distance, back),
      azimuth: lerp(unfolding.azimuth, end.azimuth, back),
      elevation: lerp(unfolding.elevation, end.elevation, back),
    };
  }
}

/** Exhaust in a vacuum: pale, widening, and gone after a few metres. */
function createFlames(): THREE.Mesh {
  const shape = new THREE.CylinderGeometry(0.07, 0.2, 1, 32, 12, true).translate(0, -0.5, 0);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `varying float vDown; varying vec3 vNormalView;
      void main() {
        vDown = -position.y;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `varying float vDown; varying vec3 vNormalView;
      void main() {
        float core = pow(abs(normalize(vNormalView).z), 1.6);
        vec3 color = mix(vec3(1.0, 0.95, 0.85), vec3(1.0, 0.55, 0.25), smoothstep(0.0, 0.55, vDown));
        gl_FragColor = vec4(color * core * pow(1.0 - vDown, 1.7) * 1.1, 1.0);
      }`,
  });
  const flames = new THREE.Mesh(shape, material);
  flames.renderOrder = 5;
  return flames;
}

/** Dust blown away by the engine. Without air it does not billow; it flies off low and straight, and falls. */
function createDust(): THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const random = seeded(711);
  const grains: number[] = [];
  const count = 2600;
  for (let i = 0; i < count; i++) {
    const birth = 4.9 + Math.pow(random(), 0.6) * 2.25;
    grains.push(birth, random() * Math.PI * 2, 2 + random() * 6, random());
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute('grain', new THREE.Float32BufferAttribute(grains, 4));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time: { value: 0 }, ratio: { value: Math.min(globalThis.devicePixelRatio || 1, 2) } },
    vertexShader: `attribute vec4 grain; uniform float time; uniform float ratio; varying float vAlpha;
      void main() {
        float age = time - grain.x;
        float life = 1.1 + grain.w * 1.3;
        float away = 0.2 + grain.z * age * (1.0 - 0.18 * age);
        float rise = (0.25 + 1.1 * grain.w) * age - 0.62 * age * age;
        vec3 at = vec3(${ROCKET.x} + cos(grain.y) * away, max(rise, 0.0) + 0.04, ${ROCKET.z} + sin(grain.y) * away);
        vAlpha = age > 0.0 && age < life ? 0.2 * smoothstep(0.0, 0.12, age) * (1.0 - age / life) : 0.0;
        vec4 mv = modelViewMatrix * vec4(at, 1.0);
        gl_PointSize = vAlpha > 0.0 ? ratio * (260.0 + 520.0 * age) / -mv.z : 0.0;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vAlpha;
      void main() {
        float soft = 1.0 - smoothstep(0.0, 1.0, length(gl_PointCoord - 0.5) * 2.0);
        gl_FragColor = vec4(vec3(0.66, 0.64, 0.6), vAlpha * soft);
      }`,
  });
  const dust = new THREE.Points(geometry, material);
  dust.frustumCulled = false;
  dust.renderOrder = 4;
  return dust;
}
