import * as THREE from 'three';
import { SUNLIGHT } from './palette';

/** Low enough for long shadows, high enough to light the streets. */
export const SUN_DIRECTION = new THREE.Vector3(0.72, 0.62, 0.2).normalize();

/** The Sun, a little light scattered by the dome, and what shiny surfaces reflect. */
export function addLight(renderer: THREE.WebGLRenderer, scene: THREE.Scene): THREE.DirectionalLight {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  const sun = new THREE.DirectionalLight(SUNLIGHT, 4.6);
  sun.position.copy(SUN_DIRECTION).multiplyScalar(42);
  scene.add(sun, new THREE.HemisphereLight(0xc4d4ea, 0x6e675c, 0.5));
  // Light thrown back by the sunlit ground, so the shaded side of a house can be seen too.
  const bounce = new THREE.DirectionalLight(0xd5dbe6, 1.1);
  bounce.position.set(-0.7, 0.45, -0.6);
  scene.add(bounce);
  scene.environment = reflections(renderer);
  scene.environmentIntensity = 0.55;
  return sun;
}

/** A small stand-in for the surroundings: dark sky, sunlit ground and the Sun itself. */
function reflections(renderer: THREE.WebGLRenderer): THREE.Texture {
  const world = new THREE.Scene();
  const add = (shape: THREE.BufferGeometry, color: THREE.Color, at: THREE.Vector3) => {
    const mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
    mesh.position.copy(at);
    world.add(mesh);
  };
  const origin = new THREE.Vector3();
  const dome = new THREE.SphereGeometry(50, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  add(dome, new THREE.Color(0.2, 0.25, 0.33), origin);
  add(new THREE.CylinderGeometry(49, 49, 9, 24, 1, true), new THREE.Color(0.6, 0.63, 0.66), origin);
  add(new THREE.CircleGeometry(50, 24).rotateX(-Math.PI / 2), new THREE.Color(0.42, 0.4, 0.37), origin);
  add(new THREE.SphereGeometry(4, 12, 8), new THREE.Color(30, 28, 25), SUN_DIRECTION.clone().multiplyScalar(40));
  const generator = new THREE.PMREMGenerator(renderer);
  const { texture } = generator.fromScene(world, 0.02);
  generator.dispose();
  world.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      o.material.dispose();
    }
  });
  return texture;
}
