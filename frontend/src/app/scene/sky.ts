import * as THREE from 'three';
import { SUN_DIRECTION } from './light';
import { seeded } from './textures';

const NOISE = /* glsl */ `
  float hash(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { return 0.5 * noise(p) + 0.3 * noise(p * 2.1) + 0.2 * noise(p * 4.3); }
`;

const DISTANCE = 480;
/** The Earth hangs in this direction, as a turn from -z towards -x. */
export const EARTH_TURN = 0.5;

/** Stars and the Earth. They follow the camera, so they stay infinitely far away. */
export class Sky {
  readonly object = new THREE.Group();
  private readonly earth: THREE.Mesh;
  private readonly direction = new THREE.Vector3();

  constructor() {
    this.object.add(createBackdrop(), createStars());
    this.earth = createEarth();
    this.object.add(this.earth);
  }

  /** Keeps the Earth just above the horizon, whatever height the camera is at. */
  update(camera: THREE.Camera, horizon: number, time: number): void {
    this.object.position.copy(camera.position);
    const elevation = -horizon + 0.1;
    this.direction.set(
      -Math.cos(elevation) * Math.sin(EARTH_TURN),
      Math.sin(elevation),
      -Math.cos(elevation) * Math.cos(EARTH_TURN),
    );
    this.earth.position.copy(this.direction).multiplyScalar(DISTANCE * 0.9);
    this.earth.rotation.y = 2.6 + time * 0.006;
  }
}

function createBackdrop(): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    // Black space with the faint band of the Milky Way.
    fragmentShader: `varying vec3 vDir; ${NOISE}
      void main() {
        vec3 d = normalize(vDir);
        float across = dot(d, normalize(vec3(0.62, 0.55, -0.56)));
        float band = exp(-across * across * 22.0);
        float dust = fbm(d * 6.0 + 3.0) * 0.6 + fbm(d * 19.0) * 0.4;
        vec3 c = vec3(0.004, 0.005, 0.009) + vec3(0.06, 0.058, 0.068) * band * smoothstep(0.25, 0.8, dust);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(DISTANCE, 32, 20), material);
  mesh.renderOrder = -3;
  return mesh;
}

function createStars(): THREE.Points {
  const random = seeded(9);
  const positions: number[] = [];
  const sizes: number[] = [];
  for (let i = 0; i < 2600; i++) {
    const y = random() * 1.6 - 0.8;
    const a = random() * Math.PI * 2;
    const r = Math.sqrt(1 - y * y) * DISTANCE * 0.95;
    positions.push(Math.cos(a) * r, y * DISTANCE * 0.95, Math.sin(a) * r);
    sizes.push(1.5 + Math.pow(random(), 6) * 2.6);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('size', new THREE.Float32BufferAttribute(sizes, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { ratio: { value: Math.min(window.devicePixelRatio, 2) } },
    vertexShader: `attribute float size; uniform float ratio; varying float vSize;
      void main() { vSize = size; gl_PointSize = size * ratio; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying float vSize;
      void main() {
        float glow = 1.0 - smoothstep(0.2, 1.0, length(gl_PointCoord - 0.5) * 2.0);
        vec3 tint = mix(vec3(1.0, 0.9, 0.78), vec3(0.82, 0.9, 1.0), fract(vSize * 37.0));
        gl_FragColor = vec4(tint, glow * 1.3 * clamp(vSize * 0.42 - 0.2, 0.0, 1.0));
      }`,
  });
  const stars = new THREE.Points(geometry, material);
  stars.renderOrder = -2;
  return stars;
}

/** The real Earth, from NASA's Blue Marble pictures, lit by the same Sun as the colony. */
function createEarth(): THREE.Mesh {
  const surface = new THREE.TextureLoader().load('earth.jpg');
  surface.colorSpace = THREE.NoColorSpace;
  surface.wrapS = THREE.RepeatWrapping;
  surface.anisotropy = 4;
  const material = new THREE.ShaderMaterial({
    depthWrite: false,
    uniforms: { surface: { value: surface }, sun: { value: SUN_DIRECTION } },
    vertexShader: `varying vec2 vUv; varying vec3 vPos; varying vec3 vNormalWorld; varying vec3 vNormalView;
      void main() {
        vUv = uv;
        vPos = normalize(position);
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `uniform sampler2D surface; uniform vec3 sun;
      varying vec2 vUv; varying vec3 vPos; varying vec3 vNormalWorld; varying vec3 vNormalView; ${NOISE}
      void main() {
        vec3 c = pow(texture2D(surface, vUv).rgb, vec3(0.85)) * 1.15;
        vec3 swirl = vPos * vec3(2.6, 5.5, 2.6);
        swirl += 0.9 * vec3(fbm(swirl * 1.3 + 9.0), 0.0, fbm(swirl * 1.3 + 23.0));
        float cloud = smoothstep(0.5, 0.74, fbm(swirl * 1.5) * 0.75 + fbm(swirl * 5.0 + 4.0) * 0.3);
        c = mix(c, vec3(0.96, 0.97, 1.0), cloud * 0.9);
        float day = smoothstep(-0.12, 0.45, dot(vNormalWorld, sun));
        float rim = 1.0 - clamp(vNormalView.z, 0.0, 1.0);
        c = mix(c, vec3(0.45, 0.68, 1.0), 0.75 * pow(rim, 2.6));
        c *= 0.012 + day;
        gl_FragColor = vec4(c, 1.0 - smoothstep(0.93, 1.0, rim));
      }`,
    transparent: true,
  });
  const earth = new THREE.Mesh(new THREE.SphereGeometry(27, 64, 40), material);
  earth.rotation.set(0, 0, 0.35);
  earth.renderOrder = -1;
  return earth;
}
