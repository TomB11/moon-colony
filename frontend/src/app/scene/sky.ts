import * as THREE from 'three';
import { seeded } from './kit';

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
    this.direction.set(-Math.cos(elevation) * Math.sin(0.5), Math.sin(elevation), -Math.cos(elevation) * Math.cos(0.5));
    this.earth.position.copy(this.direction).multiplyScalar(DISTANCE * 0.9);
    this.earth.rotation.y = time * 0.02;
  }
}

function createBackdrop(): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vDir; ${NOISE}
      void main() {
        vec3 d = normalize(vDir);
        float h = smoothstep(-0.5, 0.12, d.y);
        vec3 c = mix(vec3(0.30, 0.20, 0.52), vec3(0.085, 0.09, 0.27), h);
        float cloud = fbm(d * 5.0 + 3.0);
        c += vec3(0.16, 0.06, 0.20) * smoothstep(0.5, 0.56, cloud) * 0.5;
        c += vec3(0.05, 0.10, 0.20) * smoothstep(0.58, 0.63, cloud) * 0.8;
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
  for (let i = 0; i < 2200; i++) {
    const y = random() * 1.6 - 0.8;
    const a = random() * Math.PI * 2;
    const r = Math.sqrt(1 - y * y) * DISTANCE * 0.95;
    positions.push(Math.cos(a) * r, y * DISTANCE * 0.95, Math.sin(a) * r);
    sizes.push(1.4 + Math.pow(random(), 6) * 6);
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
    // Big stars get four points, like stars drawn with a brush.
    fragmentShader: `varying float vSize;
      void main() {
        vec2 p = abs(gl_PointCoord - 0.5) * 2.0;
        float shape = vSize > 3.2 ? step(pow(p.x, 0.55) + pow(p.y, 0.55), 1.0) : step(length(p), 0.9);
        if (shape < 0.5) discard;
        gl_FragColor = vec4(1.0, 0.95, 0.82, vSize > 3.2 ? 1.0 : 0.65);
      }`,
  });
  const stars = new THREE.Points(geometry, material);
  stars.renderOrder = -2;
  return stars;
}

function createEarth(): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    depthWrite: false,
    vertexShader: `varying vec3 vPos; varying vec3 vNormalWorld; varying vec3 vNormalView;
      void main() {
        vPos = normalize(position);
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `varying vec3 vPos; varying vec3 vNormalWorld; varying vec3 vNormalView; ${NOISE}
      void main() {
        float land = fbm(vPos * 2.3 + 11.0);
        vec3 c = vec3(0.13, 0.48, 0.86);
        c = mix(c, vec3(0.25, 0.68, 0.95), step(0.47, land));
        c = mix(c, vec3(0.35, 0.74, 0.42), step(0.51, land));
        c = mix(c, vec3(0.93, 0.80, 0.48), step(0.60, land));
        c = mix(c, vec3(0.97), step(0.9, abs(vPos.y)));
        float cloud = fbm(vPos * vec3(3.0, 7.0, 3.0) + 40.0);
        c = mix(c, vec3(1.0), step(0.59, cloud));
        float light = dot(vNormalWorld, normalize(vec3(0.75, 0.5, 0.25)));
        c *= light > 0.12 ? 1.0 : light > -0.12 ? 0.62 : 0.34;
        float rim = 1.0 - abs(vNormalView.z);
        c = mix(c, vec3(0.62, 0.90, 1.0), step(0.62, rim));
        c = mix(c, vec3(0.09, 0.094, 0.227), step(0.86, rim));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const earth = new THREE.Mesh(new THREE.SphereGeometry(27, 64, 40), material);
  earth.rotation.z = 0.35;
  earth.renderOrder = -1;
  return earth;
}
