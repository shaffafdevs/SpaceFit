import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
// 1. scene, camera, renderer
const scene = new THREE.Scene();
scene.background = new THREE.Color('white');

const camera = new THREE.PerspectiveCamera(50, 4 / 3);
camera.position.set(1.4, 1.4, 1.8);
camera.lookAt(0, 0.35, 0);

const renderer = new THREE.WebGLRenderer({ alpha: true });
renderer.setSize(400, 300);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local');
document.getElementById('preview').appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight('white', 'gray', 2.5));

// 2. the table (sizes in metres)
const table = new THREE.Group();
scene.add(table);

function addBox(width, height, depth, x, y, z, color) {
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    new THREE.MeshStandardMaterial({ color: color })
  );
  box.position.set(x, y, z);
  table.add(box);
}

addBox(1.0, 0.04, 0.6, 0, 0.73, 0, 'peru');
addBox(0.05, 0.71, 0.05, 0.455, 0.355, 0.255, 'black');
addBox(0.05, 0.71, 0.05, -0.455, 0.355, 0.255, 'black');
addBox(0.05, 0.71, 0.05, 0.455, 0.355, -0.255, 'black');
addBox(0.05, 0.71, 0.05, -0.455, 0.355, -0.255, 'black');


renderer.setAnimationLoop(() => renderer.render(scene, camera)); // preview

// 3. the ring that shows where the table will go
const ring = new THREE.Mesh(
  new THREE.RingGeometry(0.08, 0.12, 32).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 'white' })
);
ring.matrixAutoUpdate = false;
ring.visible = false;
scene.add(ring);

// 4. AR
const button = document.getElementById('start-button');
const status = document.getElementById('status-message');
button.textContent = 'Start AR v4';
const controls = document.getElementById('ar-controls');
const rotateButton = document.getElementById('rotate-button');
const exitButton = document.getElementById('exit-button');

// stop button taps from also moving the table
rotateButton.addEventListener('beforexrselect', (event) => event.preventDefault());
exitButton.addEventListener('beforexrselect', (event) => event.preventDefault());
rotateButton.addEventListener('click', () => table.rotation.y += Math.PI / 4); // 45°
button.addEventListener('click', async () => {
  button.disabled = true; // stops a second tap starting AR twice

  try {
    const session = await navigator.xr.requestSession('immersive-ar', {
  requiredFeatures: ['hit-test'],
  optionalFeatures: ['dom-overlay', 'plane-detection'],
  domOverlay: { root: controls },
});
controls.hidden = false;
exitButton.onclick = () => session.end();
    session.addEventListener('end', () => location.reload());
    scene.background = null;
    table.visible = false;
    await renderer.xr.setSession(session);

    const viewer = await session.requestReferenceSpace('viewer');
    const hitSource = await session.requestHitTestSource({ space: viewer });

    session.addEventListener('select', () => {
      if (ring.visible) {
        table.position.setFromMatrixPosition(ring.matrix);
        lightAt(table.position);
        table.visible = true;
      }
    });

    renderer.setAnimationLoop((time, frame) => {
      if (!frame) return;
      const planes = frame.detectedPlanes;
exitButton.textContent = planes ? 'Exit (planes: ' + planes.size + ')' : 'Exit (no plane support)';
      const hit = frame.getHitTestResults(hitSource)[0];
      ring.visible = false;

      if (hit) {
        const pose = hit.getPose(renderer.xr.getReferenceSpace());
        ring.matrix.fromArray(pose.transform.matrix);
        ring.visible = pose.transform.matrix[5] > 0.9; // flat surfaces only
      }
      document.getElementById('ar-hint').textContent =
  table.visible ? 'Tap to move it'
  : ring.visible ? 'Tap to place it'
  : '⏳ Looking for the floor... move your phone slowly';
      renderer.render(scene, camera);
    });
  } catch (error) {
    status.textContent = 'Error: ' + error.message;
  }
});
// group the table parts so we can hide them together
const tableParts = new THREE.Group();
tableParts.add(...table.children);
table.add(tableParts);

const sun = new THREE.DirectionalLight('white', 1.5);
sun.position.set(1, 3, 2);
scene.add(sun);

let chair; // empty until the download finishes
new GLTFLoader().load(
  'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/SheenChair/glTF-Binary/SheenChair.glb',
  (file) => {
    chair = file.scene;
    document.getElementById('loading-message').hidden = true;
    castShadows(chair);
    table.add(chair);
    showItem();
  },
  undefined,
  () => { document.getElementById('loading-message').textContent = 'Chair could not load. Check your internet.'; }
);

// real sizes in cm
const SIZES = {
  table: { width: 100, depth: 60, height: 75 },
  chair: { width: 83, depth: 57, height: 69 },
  sofa: { width: 219, depth: 103, height: 79 },
pouf: { width: 61, depth: 61, height: 20 },
};

const itemSelect = document.getElementById('item-select');
const widthInput = document.getElementById('width-input');
const depthInput = document.getElementById('depth-input');
const heightInput = document.getElementById('height-input');

function resizeItem() {
  const size = SIZES[itemSelect.value];
  table.scale.set(
    (widthInput.value || size.width) / size.width,
    (heightInput.value || size.height) / size.height,
    (depthInput.value || size.depth) / size.depth
  );
}
const models = {}; // extra downloaded furniture
function showItem() {
  const size = SIZES[itemSelect.value];
  widthInput.value = size.width;
  depthInput.value = size.depth;
  heightInput.value = size.height;
  tableParts.visible = itemSelect.value === 'table';
  if (chair) chair.visible = itemSelect.value === 'chair';
  for (const name in models) models[name].visible = itemSelect.value === name;
  resizeItem();
}

itemSelect.addEventListener('change', showItem);
widthInput.addEventListener('input', resizeItem);
depthInput.addEventListener('input', resizeItem);
heightInput.addEventListener('input', resizeItem);
showItem();
renderer.shadowMap.enabled = true;
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -1.5, right: 1.5, top: 1.5, bottom: -1.5 });
table.add(sun, sun.target); // the light travels with the furniture

// an invisible floor that shows only shadows
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(4, 4).rotateX(-Math.PI / 2),
  new THREE.ShadowMaterial({ opacity: 0.35 })
);
floor.receiveShadow = true;
table.add(floor);

function castShadows(object) {
  object.traverse((part) => { if (part.isMesh) part.castShadow = true; });
}
castShadows(tableParts);
// one shared floor and light, so every item gets a shadow
floor.geometry = new THREE.PlaneGeometry(10, 10).rotateX(-Math.PI / 2);
scene.add(floor, sun, sun.target);
sun.shadow.camera.updateProjectionMatrix();

function lightAt(position) {
  floor.position.copy(position);
  sun.position.copy(position).add(new THREE.Vector3(1, 3, 2));
  sun.target.position.copy(position);
}

const keepButton = document.getElementById('keep-button');
const switchButton = document.getElementById('switch-button');
keepButton.addEventListener('beforexrselect', (event) => event.preventDefault());
switchButton.addEventListener('beforexrselect', (event) => event.preventDefault());

// Keep: leave a copy here, then place another
keepButton.addEventListener('click', () => {
  if (!table.visible) return;
  scene.add(table.clone());
  table.visible = false;
});

switchButton.addEventListener('click', () => {
  const names = Object.keys(SIZES);
itemSelect.value = names[(names.indexOf(itemSelect.value) + 1) % names.length];
  showItem();
});
function addModel(name, folder, width, depth, height) {
  SIZES[name] = { width, depth, height };
  const url = 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/'
    + folder + '/glTF-Binary/' + folder + '.glb';

  new GLTFLoader().load(url, (file) => {
    models[name] = file.scene;
    castShadows(file.scene);
    table.add(file.scene);
    showItem();
  });
}

addModel('sofa', 'GlamVelvetSofa', 219, 103, 79);
addModel('pouf', 'SpecularSilkPouf', 61, 61, 20);
