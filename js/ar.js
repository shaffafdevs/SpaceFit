// Import Three.js core and OrbitControls directly from jsDelivr (pinned to v0.180.0).
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';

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

const mount = document.getElementById('table-preview') || document.body;
mount.appendChild(renderer.domElement);
renderer.setAnimationLoop(() => renderer.render(scene, camera)); // draw every frame

renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local');

const message = document.getElementById('status-message');

// the white ring that shows where the table will go
const ring = new THREE.Mesh(
  new THREE.RingGeometry(0.08, 0.1, 32).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 'white' })
);
ring.matrixAutoUpdate = false;
ring.visible = false;
scene.add(ring);

document.getElementById('start-button').addEventListener('click', async () => {
  try {
    const session = await navigator.xr.requestSession('immersive-ar', {
      requiredFeatures: ['hit-test'],
    });
    scene.background = null;
    table.visible = false; // hidden until you tap
    await renderer.xr.setSession(session);

    // shoot an invisible line from the middle of the screen
    const viewer = await session.requestReferenceSpace('viewer');
    const hitSource = await session.requestHitTestSource({ space: viewer });

    // "select" means a screen tap: move the table to the ring
    session.addEventListener('select', () => {
      if (ring.visible) {
        table.position.setFromMatrixPosition(ring.matrix);
        table.visible = true;
      }
    });

    renderer.setAnimationLoop((time, frame) => {
      if (!frame) return;
      const hit = frame.getHitTestResults(hitSource)[0];
      ring.visible = false;

      if (hit) {
        const pose = hit.getPose(renderer.xr.getReferenceSpace());
        ring.matrix.fromArray(pose.transform.matrix);
        ring.visible = pose.transform.matrix[5] > 0.9; // flat surfaces only
      }
      renderer.render(scene, camera);
    });

    session.addEventListener('end', () => location.reload());
  } catch (error) {
    message.textContent = 'Error: ' + error.message;
  }
});
document.getElementById('start-button').textContent = 'Start AR v2';
