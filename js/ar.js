// Import Three.js core and OrbitControls directly from jsDelivr (pinned to v0.180.0).
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import { OrbitControls } from 'https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/controls/OrbitControls.js';

// Create the root scene container with a solid white background.
const scene = new THREE.Scene();
scene.background = new THREE.Color('white');

// Perspective camera: 50° FOV, 4:3 aspect ratio, positioned diagonally above the table.
const camera = new THREE.PerspectiveCamera(50, 4 / 3);
camera.position.set(1.4, 1.4, 1.8);
camera.lookAt(0, 0.35, 0);

// Create the WebGL renderer, fix output size to 400x300px, and append its <canvas>.
const renderer = new THREE.WebGLRenderer({ alpha: true }); // see-through background
renderer.setSize(400, 300);
document.body.appendChild(renderer.domElement);

// Enable OrbitControls so the user can drag to rotate, scroll to zoom, and right-click to pan.
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.35, 0); // Orbit around the center of the table
controls.enableDamping = true;   // Smooth inertia when dragging/releasing
controls.update();

// Group table parts so transforms applied to `table` affect the top and all legs together.
const table = new THREE.Group();
scene.add(table);

// Helper to create a colored box mesh at (x, y, z) and attach it to `table`.
function addBox(width, height, depth, x, y, z, color) {
  const shape = new THREE.BoxGeometry(width, height, depth);
  const paint = new THREE.MeshBasicMaterial({ color: color });
  const box = new THREE.Mesh(shape, paint);
  box.position.set(x, y, z);
  table.add(box);
}

// Tabletop: 1.0 x 0.04 x 0.6 centered at y=0.73 (bottom face sits at y=0.71).
addBox(1.0, 0.04, 0.6, 0, 0.73, 0, 'peru');

// Four legs: 0.05 x 0.71 x 0.05 centered at y=0.355 (spans y=0.0 to y=0.71).
// Placed symmetrically at each corner using +/- 0.455 (X) and +/- 0.255 (Z).
const legX = 0.455;
const legZ = 0.255;
for (const sx of [-1, 1]) {
  for (const sz of [-1, 1]) {
    addBox(0.05, 0.71, 0.05, sx * legX, 0.355, sz * legZ, 'black');
  }
}

// Animation loop required so OrbitControls damping and camera updates render continuously.
function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
const mount = document.getElementById('table-preview') || document.body;
mount.appendChild(renderer.domElement);
animate();
renderer.xr.enabled = true;                 // allow AR
renderer.xr.setReferenceSpaceType('local'); // start measuring from the phone

document.getElementById('start-button').addEventListener('click', async () => {
  const session = await navigator.xr.requestSession('immersive-ar');

  scene.background = null;          // remove white so the camera shows
  table.position.set(0, -1.2, -2);  // 1.2 m below and 2 m ahead of you
  await renderer.xr.setSession(session);

  renderer.setAnimationLoop(() => renderer.render(scene, camera)); // redraw every frame
  session.addEventListener('end', () => location.reload());
});
