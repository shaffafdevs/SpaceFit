import {
  analyzeClearance, cmToMetres, findOverlaps, getFootprint, measureClearances,
  metresToCm, positionCmToMetres, validateRoomPlan,
} from './room-plan.js';

const $ = (id) => document.getElementById(id);
const message = $('status-message');
const itemSelect = $('item-select');
const sizeInputs = { width: $('width-input'), depth: $('depth-input'), height: $('height-input') };
const roomInputs = { width: $('room-width-input'), depth: $('room-depth-input'), height: $('room-height-input') };
const openingInputs = { width: $('opening-width'), height: $('opening-height'), offset: $('opening-offset') };
const FINISHES = { oak: '#b77b43', walnut: '#63432f', white: '#dedbd3', charcoal: '#46505b', navy: '#335c7d' };
const BASE_CM = {
  table: { width: 100, depth: 60, height: 75 }, chair: { width: 83, depth: 57, height: 69 },
  sofa: { width: 219, depth: 103, height: 79 }, pouf: { width: 61, depth: 61, height: 20 },
};
const FACTORS = { standard: 1, compact: 0.85, wide: 1.15 };
const state = {
  room: { width: 3.2, depth: 4, height: 2.5 }, furniture: [], placements: [], openings: [], notes: [],
  selectedIds: new Set(), wishlist: [],
};
let idCounter = 1;
let undoStack = [];
let redoStack = [];
let dragState = null;

function say(text) { message.textContent = text; }
function deepCopy(value) { return JSON.parse(JSON.stringify(value)); }
function snap(value, step = 0.1) { return Math.round(value / step) * step; }
function itemName(placement) {
  if (!placement) return 'Furniture';
  const item = state.furniture.find((entry) => entry.id === placement.furnitureId);
  return item?.name ?? 'Furniture';
}
function freshId(prefix, values) {
  const used = new Set(values.map((value) => value.id));
  let id;
  do { id = `${prefix}-${idCounter++}`; } while (used.has(id));
  return id;
}
function selectedFurniture() { return state.furniture.find((item) => state.placements.some((p) => state.selectedIds.has(p.id) && p.furnitureId === item.id)); }
function selectedPlacement() { return state.placements.find((placement) => state.selectedIds.has(placement.id)); }
function affectedPlacements() {
  const groups = new Set(state.placements.filter((p) => state.selectedIds.has(p.id) && p.groupId).map((p) => p.groupId));
  return state.placements.filter((p) => state.selectedIds.has(p.id) || (p.groupId && groups.has(p.groupId)));
}

function snapshot() {
  return {
    room: deepCopy(state.room), furniture: deepCopy(state.furniture), placements: deepCopy(state.placements),
    openings: deepCopy(state.openings), notes: deepCopy(state.notes), selectedIds: [...state.selectedIds],
  };
}
function restore(data) {
  state.room = data.room;
  state.furniture = data.furniture;
  state.placements = data.placements;
  state.openings = data.openings;
  state.notes = data.notes;
  state.selectedIds = new Set(data.selectedIds);
  renderAll();
}
function checkpoint() {
  undoStack.push(snapshot());
  if (undoStack.length > 80) undoStack.shift();
  redoStack = [];
}
function undo() {
  if (!undoStack.length) return;
  redoStack.push(snapshot());
  restore(undoStack.pop());
  say('Undid the last plan change.');
}
function redo() {
  if (!redoStack.length) return;
  undoStack.push(snapshot());
  restore(redoStack.pop());
  say('Reapplied the plan change.');
}

function screenCm(input) { return cmToMetres(Number(input.value)); }
function captureDraft() {
  const base = BASE_CM[itemSelect.value];
  return {
    id: `furniture-${itemSelect.value}`,
    name: itemSelect.options[itemSelect.selectedIndex].text,
    dimensions: Object.fromEntries(Object.entries(sizeInputs).map(([key, input]) => [key, screenCm(input)])),
    options: {
      finish: $('finish-select').value,
      color: FINISHES[$('finish-select').value],
      variant: $('variant-select').value,
      component: itemSelect.value === 'table' ? $('component-select').value : 'all',
    },
    model: {
      chair: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/SheenChair/glTF-Binary/SheenChair.glb',
      sofa: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/GlamVelvetSofa/glTF-Binary/GlamVelvetSofa.glb',
      pouf: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/SpecularSilkPouf/glTF-Binary/SpecularSilkPouf.glb',
    }[itemSelect.value],
    baseDimensions: Object.fromEntries(Object.entries(base).map(([key, value]) => [key, cmToMetres(value)])),
  };
}
function syncRoomFromScreen() {
  let next;
  try { next = Object.fromEntries(Object.entries(roomInputs).map(([key, input]) => [key, screenCm(input)])); }
  catch { say('Room dimensions must be positive finite centimetre values.'); return false; }
  if (Object.values(next).some((value) => !Number.isFinite(value) || value <= 0)) {
    say('Room dimensions must be positive finite centimetre values.');
    return false;
  }
  state.room = next;
  return true;
}
function syncRendererState() {
  let draft;
  try { draft = captureDraft(); } catch (error) { say(error.message); return; }
  window.spaceFitState = {
    room: { ...state.room },
    selectedFurniture: { id: draft.id, name: draft.name, dimensions: draft.dimensions, options: draft.options },
    baseDimensions: draft.baseDimensions,
    plan: buildPlan(),
  };
  window.dispatchEvent(new CustomEvent('spacefit:configurationchange', { detail: window.spaceFitState }));
}
function buildPlan() {
  return {
    schemaVersion: 1,
    id: 'spacefit-room-plan',
    units: 'm',
    coordinateFrame: 'floor-centre-xz-y-up',
    room: { ...state.room },
    furniture: deepCopy(state.furniture),
    placements: deepCopy(state.placements),
    openings: deepCopy(state.openings),
    notes: [...state.notes],
  };
}
function setScreenFromDraft(type = itemSelect.value) {
  itemSelect.value = type in BASE_CM ? type : 'table';
  const factor = FACTORS[$('variant-select').value] ?? 1;
  for (const [key, input] of Object.entries(sizeInputs)) input.value = Math.round(BASE_CM[itemSelect.value][key] * factor);
  try { syncRendererState(); } catch { /* invalid screen input is reported by the next validation */ }
}

function roomGeometry() {
  const width = Math.max(0.2, Number(state.room.width) || 0.2);
  const depth = Math.max(0.2, Number(state.room.depth) || 0.2);
  const scale = Math.min(600 / width, 460 / depth);
  return { width, depth, scale, left: (700 - width * scale) / 2, top: (540 - depth * scale) / 2 };
}
function svgElement(tag, attrs = {}) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}
function worldToSvg(x, z, geometry) {
  return { x: geometry.left + (x + geometry.width / 2) * geometry.scale, y: geometry.top + (geometry.depth / 2 - z) * geometry.scale };
}
function drawOpenings(svg, geometry) {
  for (const opening of state.openings) {
    const along = opening.offset * geometry.scale;
    const half = opening.width * geometry.scale / 2;
    let line;
    if (opening.wall === 'north' || opening.wall === 'south') {
      const y = opening.wall === 'north' ? geometry.top : geometry.top + geometry.depth * geometry.scale;
      const centerX = geometry.left + (geometry.width / 2 + opening.offset) * geometry.scale;
      line = svgElement('line', { x1: centerX - half, x2: centerX + half, y1: y, y2: y, class: opening.type });
    } else {
      const x = opening.wall === 'east' ? geometry.left + geometry.width * geometry.scale : geometry.left;
      const centerY = geometry.top + (geometry.depth / 2 - opening.offset) * geometry.scale;
      line = svgElement('line', { x1: x, x2: x, y1: centerY - half, y2: centerY + half, class: opening.type });
    }
    line.setAttribute('aria-label', `${opening.type} on ${opening.wall} wall`);
    line.setAttribute('data-opening-id', opening.id);
    line.setAttribute('tabindex', '0');
    line.setAttribute('role', 'button');
    line.addEventListener('click', () => {
      checkpoint();
      state.openings = state.openings.filter((entry) => entry.id !== opening.id);
      renderAll();
      say(`${opening.type} marker removed.`);
    });
    line.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); line.click(); }
    });
    svg.append(line);
  }
}
function setGroupTransform(group, placement, geometry) {
  const center = worldToSvg(placement.position.x, placement.position.z, geometry);
  group.setAttribute('transform', `translate(${center.x} ${center.y}) rotate(${-placement.rotationY * 180 / Math.PI})`);
}
function drawPlan() {
  const svg = $('room-plan-svg');
  svg.replaceChildren();
  const g = roomGeometry();
  const gridStep = Math.max(0.5, Math.max(g.width, g.depth) / 32);
  svg.setAttribute('viewBox', '0 0 700 540');
  svg.append(svgElement('rect', { x: 0, y: 0, width: 700, height: 540, class: 'plan-background' }));
  for (let x = 0; x <= g.width + 1e-6; x += gridStep) {
    const px = g.left + x * g.scale;
    svg.append(svgElement('line', { x1: px, x2: px, y1: g.top, y2: g.top + g.depth * g.scale, class: 'grid-line' }));
  }
  for (let z = 0; z <= g.depth + 1e-6; z += gridStep) {
    const py = g.top + z * g.scale;
    svg.append(svgElement('line', { x1: g.left, x2: g.left + g.width * g.scale, y1: py, y2: py, class: 'grid-line' }));
  }
  svg.append(svgElement('rect', { x: g.left, y: g.top, width: g.width * g.scale, height: g.depth * g.scale, class: 'room-boundary' }));
  drawOpenings(svg, g);

  for (const placement of state.placements) {
    const item = state.furniture.find((candidate) => candidate.id === placement.furnitureId);
    if (!item) continue;
    const group = svgElement('g', { class: `plan-item ${state.selectedIds.has(placement.id) ? 'is-selected' : ''}`, tabindex: 0, role: 'button', 'aria-label': `${item.name}, select or drag`, 'data-id': placement.id });
    setGroupTransform(group, placement, g);
    group.append(svgElement('rect', { x: -item.dimensions.width * g.scale / 2, y: -item.dimensions.depth * g.scale / 2, width: item.dimensions.width * g.scale, height: item.dimensions.depth * g.scale, rx: 6, fill: item.options?.color ?? '#b77b43' }));
    const label = svgElement('text', { x: 0, y: 4, 'text-anchor': 'middle', class: 'item-label' });
    label.textContent = item.name;
    group.append(label);
    group.addEventListener('pointerdown', (event) => startDrag(event, placement.id, svg, g));
    group.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectPlacement(placement.id, event.shiftKey); }
    });
    svg.append(group);
  }
  const center = worldToSvg(0, 0, g);
  svg.append(svgElement('circle', { cx: center.x, cy: center.y, r: 4, class: 'origin-mark' }));
}
function startDrag(event, placementId, svg, geometry) {
  event.preventDefault();
  selectPlacement(placementId, event.shiftKey, false);
  checkpoint();
  const pointerToWorld = (clientX, clientY) => {
    const matrix = svg.getScreenCTM();
    const point = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse());
    return { x: (point.x - geometry.left) / geometry.scale - geometry.width / 2, z: geometry.depth / 2 - (point.y - geometry.top) / geometry.scale };
  };
  dragState = { svg, geometry, start: pointerToWorld(event.clientX, event.clientY), original: new Map(state.placements.filter((p) => state.selectedIds.has(p.id)).map((p) => [p.id, { ...p.position }])) };
  svg.setPointerCapture(event.pointerId);
}
function updateDrag(event) {
  if (!dragState) return;
  const matrix = dragState.svg.getScreenCTM();
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  const world = { x: (point.x - dragState.geometry.left) / dragState.geometry.scale - dragState.geometry.width / 2, z: dragState.geometry.depth / 2 - (point.y - dragState.geometry.top) / dragState.geometry.scale };
  let dx = world.x - dragState.start.x;
  let dz = world.z - dragState.start.z;
  if ($('grid-snap').checked) { dx = snap(dx); dz = snap(dz); }
  for (const placement of state.placements) {
    const origin = dragState.original.get(placement.id);
    if (!origin) continue;
    placement.position.x = origin.x + dx;
    placement.position.z = origin.z + dz;
    const group = dragState.svg.querySelector(`[data-id="${placement.id}"]`);
    if (group) setGroupTransform(group, placement, dragState.geometry);
  }
}
function endDrag() {
  if (!dragState) return;
  dragState = null;
  renderAll();
}
function selectPlacement(id, additive = false, redraw = true) {
  if (!additive) state.selectedIds.clear();
  if (additive && state.selectedIds.has(id)) state.selectedIds.delete(id);
  else state.selectedIds.add(id);
  if (state.selectedIds.size === 1) {
    const placement = selectedPlacement();
    const definition = state.furniture.find((item) => item.id === placement?.furnitureId);
    if (definition) {
      const type = Object.keys(BASE_CM).find((key) => definition.id.startsWith(`furniture-${key}`));
      if (type) itemSelect.value = type;
      for (const [key, input] of Object.entries(sizeInputs)) input.value = metresToCm(definition.dimensions[key]);
      $('finish-select').value = definition.options?.finish ?? 'oak';
      $('component-select').value = definition.options?.component ?? 'all';
      $('variant-select').value = definition.options?.variant ?? 'standard';
      syncRendererState();
    }
  }
  if (redraw) renderAll();
}

function renderList() {
  const list = $('placement-list');
  list.replaceChildren();
  for (const placement of state.placements) {
    const item = state.furniture.find((entry) => entry.id === placement.furnitureId);
    const row = document.createElement('li');
    const select = document.createElement('button');
    select.type = 'button';
    select.className = state.selectedIds.has(placement.id) ? 'list-select selected' : 'list-select';
    select.textContent = `${item?.name ?? 'Furniture'} · (${placement.position.x.toFixed(2)}, ${placement.position.z.toFixed(2)}) m`;
    select.addEventListener('click', (event) => selectPlacement(placement.id, event.shiftKey));
    row.append(select);
    list.append(row);
  }
}

function renderFindings() {
  const box = $('spatial-findings');
  box.replaceChildren();
  const plan = buildPlan();
  const validation = validateRoomPlan(plan);
  const overlaps = validation.valid ? analyzeClearance(plan) : { errors: [], warnings: [] };
  const errors = [...validation.errors, ...overlaps.errors];
  const warnings = overlaps.warnings;
  $('plan-summary').textContent = `${state.placements.length} item${state.placements.length === 1 ? '' : 's'} · ${state.room.width.toFixed(2)} × ${state.room.depth.toFixed(2)} m`;
  if (errors.length) {
    for (const error of errors.slice(0, 8)) {
      let name = '';
      const pair = error.path?.match(/placements\[(\d+)\],placements\[(\d+)\]/);
      if (pair) name = `${itemName(state.placements[Number(pair[1])])} and ${itemName(state.placements[Number(pair[2])])}: `;
      else {
        const index = error.path?.match(/placements\[(\d+)\]/);
        if (index) name = `${itemName(state.placements[Number(index[1])])}: `;
      }
      const line = document.createElement('p');
      line.className = 'finding error';
      line.textContent = `${name}${error.message}`;
      box.append(line);
    }
  }
  for (const warning of warnings.slice(0, 8)) {
    const line = document.createElement('p');
    line.className = 'finding warning';
    line.textContent = `${warning.message}${Number.isFinite(warning.clearanceM) ? ` (${(warning.clearanceM * 100).toFixed(1)} cm)` : ''}`;
    box.append(line);
  }
  if (!errors.length && !warnings.length) {
    const line = document.createElement('p');
    line.className = 'finding okay';
    line.textContent = state.placements.length ? 'No footprint overlaps or clearances under 5 cm found.' : 'Add furniture to check overlaps and clearances.';
    box.append(line);
  }
  if (state.selectedIds.size === 1 && validation.valid) {
    const distances = measureClearances(plan).find((entry) => entry.placementId === [...state.selectedIds][0]);
    if (distances) {
      const line = document.createElement('p');
      line.className = 'finding measure';
      line.textContent = `Nearest wall: ${(distances.nearestWall.metres * 100).toFixed(1)} cm${distances.nearestItem ? ` · nearest item: ${(distances.nearestItem.metres * 100).toFixed(1)} cm` : ''}`;
      box.append(line);
    }
  }
}
function renderNotes() {
  const list = $('notes-list');
  list.replaceChildren();
  for (const note of state.notes) {
    const row = document.createElement('li');
    const text = typeof note === 'string' ? note : note.text;
    const names = typeof note === 'object' && Array.isArray(note.placementIds)
      ? note.placementIds.map((id) => itemName(state.placements.find((p) => p.id === id))).join(', ')
      : '';
    row.textContent = names ? `${names}: ${text}` : text;
    list.append(row);
  }
  const wishlist = $('wishlist-list');
  wishlist.replaceChildren();
  for (const name of state.wishlist) {
    const row = document.createElement('li'); row.textContent = `${name} · demo item`; wishlist.append(row);
  }
}
function renderAll() {
  drawPlan();
  renderList();
  renderFindings();
  renderNotes();
  syncRendererState();
  window.dispatchEvent(new CustomEvent('spacefit:planchange', { detail: buildPlan() }));
}

function candidateFor(item, existing = state.placements) {
  const choices = [];
  const step = Math.max(0.25, Math.max(state.room.width, state.room.depth) / 20);
  for (const rotationY of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
    const c = Math.abs(Math.cos(rotationY));
    const s = Math.abs(Math.sin(rotationY));
    const halfX = (item.dimensions.width * c + item.dimensions.depth * s) / 2;
    const halfZ = (item.dimensions.width * s + item.dimensions.depth * c) / 2;
    const minX = -state.room.width / 2 + halfX;
    const maxX = state.room.width / 2 - halfX;
    const minZ = -state.room.depth / 2 + halfZ;
    const maxZ = state.room.depth / 2 - halfZ;
    if (minX > maxX || minZ > maxZ) continue;
    for (let z = minZ; z <= maxZ + 1e-6; z += step) for (let x = minX; x <= maxX + 1e-6; x += step) {
      const placement = { id: 'candidate', furnitureId: item.id, position: { x: snap(x, 0.05), y: 0, z: snap(z, 0.05) }, rotationY, scale: 1 };
      const trialFurniture = state.furniture.some((entry) => entry.id === item.id) ? state.furniture : [...state.furniture, item];
      const trial = { ...buildPlan(), furniture: trialFurniture, placements: [...existing, placement] };
      if (!validateRoomPlan(trial).valid) continue;
      const analysis = analyzeClearance(trial);
      const score = analysis.errors.length * 1000 + analysis.warnings.length * 4 + Math.hypot(x, z) * 0.02;
      choices.push({ placement, score });
    }
  }
  choices.sort((a, b) => a.score - b.score);
  return choices[0]?.placement ?? null;
}
function addCurrentItem() {
  if (!syncRoomFromScreen()) return;
  let draft;
  try { draft = captureDraft(); } catch (error) { say(error.message); return; }
  if (Object.values(draft.dimensions).some((value) => !Number.isFinite(value) || value <= 0)) { say('Furniture dimensions must be positive finite values.'); return; }
  checkpoint();
  const item = { id: freshId(draft.id, state.furniture), name: draft.name, dimensions: draft.dimensions, model: draft.model, options: draft.options };
  const placement = candidateFor(item);
  if (!placement) { undoStack.pop(); say('This furniture does not fit inside the room with the current dimensions.'); return; }
  placement.id = freshId('placement', state.placements);
  state.furniture.push(item);
  state.placements.push(placement);
  state.selectedIds = new Set([placement.id]);
  renderAll();
  say(`${item.name} added. Drag it, use arrow controls, or shift-click to move a group.`);
}
function duplicateSelected() {
  const source = selectedPlacement();
  if (!source) { say('Select a placed item to duplicate.'); return; }
  const original = state.furniture.find((item) => item.id === source.furnitureId);
  const item = { ...deepCopy(original), id: freshId(`${original.id}-copy`, state.furniture), name: `${original.name} comparison` };
  const placement = candidateFor(item);
  if (!placement) { say('No room for another comparison copy.'); return; }
  const compare = { ...placement, position: { x: source.position.x + 0.5, y: 0, z: source.position.z } };
  const trial = { ...buildPlan(), furniture: [...state.furniture, item], placements: [...state.placements, compare] };
  const placeBeside = validateRoomPlan(trial).valid && !findOverlaps(trial).some((pair) => pair.includes(compare.id));
  checkpoint();
  state.furniture.push(item);
  placement.id = freshId('placement', state.placements);
  if (placeBeside) placement.position = compare.position;
  state.placements.push(placement);
  state.selectedIds = new Set([placement.id]);
  renderAll();
}
function moveSelected(dx, dz) {
  if (!state.selectedIds.size) { say('Select one or more items first.'); return; }
  checkpoint();
  for (const p of affectedPlacements()) {
    const x = p.position.x + dx;
    const z = p.position.z + dz;
    p.position.x = $('grid-snap').checked ? snap(x) : x;
    p.position.z = $('grid-snap').checked ? snap(z) : z;
  }
  renderAll();
}
function rotateSelected() {
  if (!state.selectedIds.size) { say('Select one or more items first.'); return; }
  checkpoint();
  const moving = affectedPlacements();
  const center = moving.reduce((sum, p) => ({ x: sum.x + p.position.x / moving.length, z: sum.z + p.position.z / moving.length }), { x: 0, z: 0 });
  const angle = Math.PI / 12;
  for (const p of moving) {
    const x = p.position.x - center.x;
    const z = p.position.z - center.z;
    p.position.x = center.x + x * Math.cos(angle) + z * Math.sin(angle);
    p.position.z = center.z - x * Math.sin(angle) + z * Math.cos(angle);
    p.rotationY += angle;
  }
  renderAll();
}
function groupSelected() {
  if (state.selectedIds.size < 2) { say('Shift-click at least two items, then group them.'); return; }
  checkpoint();
  const groupId = freshId('group', state.placements.filter((p) => p.groupId).map((p) => ({ id: p.groupId })));
  for (const p of state.placements) if (state.selectedIds.has(p.id)) p.groupId = groupId;
  renderAll();
  say('Items grouped. Moving or rotating one member affects the whole group.');
}
function ungroupSelected() {
  if (!state.selectedIds.size) return;
  checkpoint();
  const groups = new Set(state.placements.filter((p) => state.selectedIds.has(p.id)).map((p) => p.groupId).filter(Boolean));
  for (const p of state.placements) if (state.selectedIds.has(p.id) || groups.has(p.groupId)) delete p.groupId;
  renderAll();
}
function wallSnapSelected() {
  if (!state.selectedIds.size) { say('Select one or more items first.'); return; }
  checkpoint();
  for (const p of affectedPlacements()) {
    const item = state.furniture.find((entry) => entry.id === p.furnitureId);
    const box = getFootprint(item, p);
    const options = [
      { d: box.minX + state.room.width / 2, change: () => { p.position.x += -state.room.width / 2 - box.minX; } },
      { d: state.room.width / 2 - box.maxX, change: () => { p.position.x += state.room.width / 2 - box.maxX; } },
      { d: box.minZ + state.room.depth / 2, change: () => { p.position.z += -state.room.depth / 2 - box.minZ; } },
      { d: state.room.depth / 2 - box.maxZ, change: () => { p.position.z += state.room.depth / 2 - box.maxZ; } },
    ].sort((a, b) => a.d - b.d);
    options[0].change();
  }
  renderAll();
  say('Selected furniture snapped to the nearest wall.');
}
function removeSelected() {
  if (!state.selectedIds.size) return;
  checkpoint();
  const removed = state.placements.filter((p) => state.selectedIds.has(p.id));
  const furnitureIds = new Set(removed.map((p) => p.furnitureId));
  state.placements = state.placements.filter((p) => !state.selectedIds.has(p.id));
  state.furniture = state.furniture.filter((item) => !furnitureIds.has(item.id) || state.placements.some((p) => p.furnitureId === item.id));
  state.notes = state.notes.map((note) => typeof note === 'object' && Array.isArray(note.placementIds)
    ? { ...note, placementIds: note.placementIds.filter((id) => !state.selectedIds.has(id)) }
    : note);
  state.selectedIds.clear();
  renderAll();
}
function applyCustomization() {
  const target = selectedFurniture();
  if (!target) { say('Select a placed item to apply these settings.'); return; }
  let draft;
  try { draft = captureDraft(); } catch (error) { say(error.message); return; }
  checkpoint();
  target.dimensions = draft.dimensions;
  target.model = draft.model;
  target.options = draft.options;
  renderAll();
  say('Dimensions and finish applied to the selected furniture definition.');
}
function addOpening() {
  if (!syncRoomFromScreen()) return;
  let width; let height; let offset;
  try {
    width = screenCm(openingInputs.width);
    height = screenCm(openingInputs.height);
    offset = positionCmToMetres({ x: Number(openingInputs.offset.value), y: 0, z: 0 }).x;
  } catch (error) { say(error.message); return; }
  const opening = { id: freshId('opening', state.openings), type: $('opening-type').value, wall: $('opening-wall').value, width, height, offset };
  const trial = { ...buildPlan(), openings: [...state.openings, opening] };
  const validation = validateRoomPlan(trial);
  if (!validation.valid) { say(validation.errors.map((error) => error.message).join('; ')); return; }
  checkpoint(); state.openings.push(opening); renderAll();
}
function optimizeLayout() {
  if (!state.placements.length) { say('Add furniture before asking for a layout suggestion.'); return; }
  checkpoint();
  const arranged = [];
  const previous = state.placements;
  for (const placement of previous) {
    const item = state.furniture.find((entry) => entry.id === placement.furnitureId);
    const candidate = candidateFor(item, arranged);
    if (candidate) arranged.push({ ...placement, position: candidate.position, rotationY: candidate.rotationY });
    else arranged.push(placement);
  }
  state.placements = arranged;
  renderAll();
  say('Local geometry suggestion applied. Review the warnings and adjust the layout as needed.');
}
function runLocalCommand() {
  const command = $('assistant-command').value.toLowerCase().trim();
  if (command.includes('rotate')) rotateSelected();
  else if (command.includes('wall') || command.includes('snap')) wallSnapSelected();
  else if (command.includes('left')) moveSelected(-0.1, 0);
  else if (command.includes('right')) moveSelected(0.1, 0);
  else if (command.includes('up')) moveSelected(0, 0.1);
  else if (command.includes('down')) moveSelected(0, -0.1);
  else if (command.includes('center') || command.includes('centre')) {
    if (!state.selectedIds.size) return say('Select an item first.');
    checkpoint(); for (const p of state.placements) if (state.selectedIds.has(p.id)) p.position = { x: 0, y: 0, z: 0 }; renderAll();
  } else if (command.includes('suggest') || command.includes('optimi')) optimizeLayout();
  else say('Try “move selected left”, “rotate selected”, “wall snap”, or “suggest layout”.');
}

function exportPlan() {
  const plan = buildPlan();
  const validation = validateRoomPlan(plan);
  if (!validation.valid) { say(`Cannot export: ${validation.errors.map((error) => error.message).join('; ')}`); return null; }
  return plan;
}
function downloadPlan() {
  const plan = exportPlan();
  if (!plan) return;
  const blob = new Blob([`${JSON.stringify(plan, null, 2)}\n`], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = 'spacefit-room-plan.json';
  document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  say('Room plan JSON downloaded. No plan was saved automatically.');
}
async function sharePlan() {
  const plan = exportPlan();
  if (!plan) return;
  const text = JSON.stringify(plan, null, 2);
  try {
    if (navigator.share) await navigator.share({ title: 'SpaceFit room plan', text });
    else { await navigator.clipboard.writeText(text); say('Plan JSON copied. Share it with the other person to continue the handoff.'); }
  } catch (error) {
    if (error.name !== 'AbortError') say(`Could not share this plan: ${error.message}`);
  }
}
async function importPlanFile(file) {
  try {
    const plan = JSON.parse(await file.text());
    const validation = validateRoomPlan(plan);
    if (!validation.valid) throw new Error(validation.errors.map((error) => `${error.path}: ${error.message}`).join('; '));
    checkpoint();
    state.room = { ...plan.room };
    state.furniture = deepCopy(plan.furniture);
    state.placements = deepCopy(plan.placements);
    state.openings = deepCopy(plan.openings ?? []);
    state.notes = Array.isArray(plan.notes) ? plan.notes.map((note) => typeof note === 'string' ? { text: note, placementIds: [] } : note) : [];
    state.selectedIds = new Set(plan.placements[0] ? [plan.placements[0].id] : []);
    for (const [key, input] of Object.entries(roomInputs)) input.value = metresToCm(state.room[key]);
    const selectedPlacement = state.placements.find((placement) => state.selectedIds.has(placement.id));
    const first = state.furniture.find((item) => item.id === selectedPlacement?.furnitureId) ?? state.furniture[0];
    if (first) {
      const type = Object.keys(BASE_CM).find((key) => first.id.startsWith(`furniture-${key}`)) ?? 'table';
      itemSelect.value = type;
      for (const [key, input] of Object.entries(sizeInputs)) input.value = metresToCm(first.dimensions[key]);
      $('finish-select').value = first.options?.finish ?? 'oak';
      $('component-select').value = first.options?.component ?? 'all';
      $('variant-select').value = first.options?.variant ?? 'standard';
    }
    renderAll();
    say('Plan imported into this session. It has not been saved.');
  } catch (error) { say(`Import failed: ${error.message}`); }
}

function addNote() {
  const text = $('design-note').value.trim();
  if (!text) return;
  checkpoint(); state.notes.push({ id: freshId('note', state.notes), text, placementIds: [...state.selectedIds] }); $('design-note').value = ''; renderAll();
}

function addToWishlist() {
  const name = itemSelect.options[itemSelect.selectedIndex].text;
  if (!state.wishlist.includes(name)) state.wishlist.push(name);
  renderNotes();
  say(`${name} added to this-session wishlist. It will clear when the page closes.`);
}

function setView(mode) {
  const twoD = mode === '2d';
  $('plan-2d-wrap').hidden = !twoD;
  $('plan-3d-wrap').hidden = twoD;
  $('view-2d-button').classList.toggle('selected', twoD);
  $('view-3d-button').classList.toggle('selected', !twoD);
  if (!twoD) window.dispatchEvent(new CustomEvent('spacefit:planchange', { detail: buildPlan() }));
}

$('next-button').addEventListener('click', () => { $('home-screen').hidden = true; $('setup-screen').hidden = false; renderAll(); });
itemSelect.addEventListener('change', () => setScreenFromDraft(itemSelect.value));
$('variant-select').addEventListener('change', () => setScreenFromDraft(itemSelect.value));
$('finish-select').addEventListener('change', syncRendererState);
$('component-select').addEventListener('change', syncRendererState);
for (const input of Object.values(roomInputs)) input.addEventListener('change', () => { checkpoint(); if (syncRoomFromScreen()) renderAll(); else undoStack.pop(); });
for (const input of Object.values(sizeInputs)) input.addEventListener('input', syncRendererState);
$('add-item-button').addEventListener('click', addCurrentItem);
$('apply-size-button')?.addEventListener('click', applyCustomization);
$('compare-button').addEventListener('click', duplicateSelected);
$('wishlist-button').addEventListener('click', addToWishlist);
$('add-opening-button').addEventListener('click', addOpening);
$('undo-button').addEventListener('click', undo);
$('redo-button').addEventListener('click', redo);
$('move-left').addEventListener('click', () => moveSelected(-0.1, 0));
$('move-right').addEventListener('click', () => moveSelected(0.1, 0));
$('move-up').addEventListener('click', () => moveSelected(0, 0.1));
$('move-down').addEventListener('click', () => moveSelected(0, -0.1));
$('rotate-item').addEventListener('click', rotateSelected);
$('group-items').addEventListener('click', groupSelected);
$('ungroup-items').addEventListener('click', ungroupSelected);
$('wall-snap').addEventListener('click', wallSnapSelected);
$('remove-item').addEventListener('click', removeSelected);
$('optimise-button').addEventListener('click', optimizeLayout);
$('run-command-button').addEventListener('click', runLocalCommand);
$('assistant-command').addEventListener('keydown', (event) => { if (event.key === 'Enter') runLocalCommand(); });
$('view-2d-button').addEventListener('click', () => setView('2d'));
$('view-3d-button').addEventListener('click', () => setView('3d'));
$('export-button').addEventListener('click', downloadPlan);
$('share-button').addEventListener('click', sharePlan);
$('import-button').addEventListener('click', () => $('import-file').click());
$('import-file').addEventListener('change', (event) => { if (event.target.files[0]) importPlanFile(event.target.files[0]); event.target.value = ''; });
$('add-note-button').addEventListener('click', addNote);
$('room-plan-svg').addEventListener('pointermove', updateDrag);
$('room-plan-svg').addEventListener('pointerup', endDrag);
$('room-plan-svg').addEventListener('pointercancel', endDrag);

setScreenFromDraft('table');
syncRoomFromScreen();
renderAll();
if (navigator.xr?.isSessionSupported) {
  navigator.xr.isSessionSupported('immersive-ar').then((supported) => say(supported ? 'AR is available. Room layout and AR remain separate coordinate views.' : 'AR is unavailable on this device; room planning and the non-AR preview are ready.')).catch(() => say('AR support could not be checked; room planning and the non-AR preview are ready.'));
} else say('AR is unavailable here; room planning and the non-AR preview are ready.');

export { buildPlan };
