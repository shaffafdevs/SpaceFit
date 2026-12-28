import * as THREE from 'three';

const host = document.getElementById('plan-preview-3d');
const scene = new THREE.Scene();
scene.background = new THREE.Color('#f2eee7');
const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 100);
camera.position.set(5, 4.4, 6);
camera.lookAt(0, 0.7, 0);
let renderer;
let furnitureGroup;
const limitMessage = document.createElement('p');
limitMessage.className = 'helper';
limitMessage.textContent = 'The imported room is too large for the illustrative 3D view.';
limitMessage.hidden = true;
const ambient = new THREE.HemisphereLight('#ffffff', '#81796c', 2.1);
scene.add(ambient);
const sun = new THREE.DirectionalLight('#fff8ed', 2.2);
sun.position.set(3, 7, 4);
sun.castShadow = true;
scene.add(sun);

try {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  host.append(renderer.domElement);
  host.append(limitMessage);
  furnitureGroup = new THREE.Group();
  scene.add(furnitureGroup);
  const resize = () => {
    const width = Math.max(320, host.clientWidth || 640);
    const height = Math.max(280, Math.min(520, width * 0.68));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  };
  if (window.ResizeObserver) new ResizeObserver(resize).observe(host);
  else window.addEventListener('resize', resize);
  resize();
} catch (error) {
  const note = document.createElement('p');
  note.textContent = `3D plan preview unavailable: ${error.message}`;
  host.append(note);
}

function drawPlan(plan) {
  if (!renderer || !plan?.room || !furnitureGroup) return;
  while (furnitureGroup.children.length) {
    const child = furnitureGroup.children[0];
    furnitureGroup.remove(child);
    child.geometry?.dispose();
    if (child.material) child.material.dispose();
  }
  const width = Math.max(0.2, plan.room.width);
  const depth = Math.max(0.2, plan.room.depth);
  const height = Math.max(0.2, plan.room.height);
  if (Math.max(width, depth, height) > 100) {
    limitMessage.hidden = false;
    return;
  }
  limitMessage.hidden = true;
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshStandardMaterial({ color: '#ddd6ca', roughness: 0.92, side: THREE.DoubleSide })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  furnitureGroup.add(floor);
  const shell = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(width, height, depth)),
    new THREE.LineBasicMaterial({ color: '#68766d', transparent: true, opacity: 0.62 })
  );
  shell.position.y = height / 2;
  furnitureGroup.add(shell);
  const catalog = new Map((plan.furniture ?? []).map((item) => [item.id, item]));
  for (const placement of plan.placements ?? []) {
    const definition = catalog.get(placement.furnitureId);
    if (!definition) continue;
    const scale = placement.scale ?? 1;
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(definition.dimensions.width * scale, definition.dimensions.height * scale, definition.dimensions.depth * scale),
      new THREE.MeshStandardMaterial({ color: definition.options?.color ?? '#b77b43', roughness: 0.72 })
    );
    box.position.set(placement.position.x, placement.position.y + definition.dimensions.height * scale / 2, placement.position.z);
    box.rotation.y = placement.rotationY;
    box.castShadow = true;
    box.receiveShadow = true;
    furnitureGroup.add(box);
  }
  const radius = Math.max(width, depth, height, 2);
  camera.far = radius * 6;
  camera.updateProjectionMatrix();
  camera.position.set(radius * 1.2, radius * 0.9, radius * 1.35);
  camera.lookAt(0, Math.min(height * 0.42, 1.2), 0);
  renderer.render(scene, camera);
}

window.addEventListener('spacefit:planchange', (event) => drawPlan(event.detail));
