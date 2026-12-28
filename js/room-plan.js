/** SpaceFit schema v1 plan validation and 2D footprint checks. */
export const SCHEMA_VERSION = 1;
export const CLEARANCE_METRES = 0.05;
const EPSILON = 1e-9;

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const result = (errors) => ({ valid: errors.length === 0, errors });
function report(errors, path, code, message) { errors.push({ path, code, message }); }
function requireObject(value, path, errors) {
  if (isObject(value)) return true;
  report(errors, path, 'not_object', 'must be an object');
  return false;
}
function requireText(value, path, errors) {
  if (!isText(value)) report(errors, path, 'missing_text', 'must be a non-empty string');
}
function requireFinite(value, path, errors) {
  if (!Number.isFinite(value)) report(errors, path, 'not_finite', 'must be a finite number');
}
function requirePositive(value, path, errors) {
  if (!Number.isFinite(value) || value <= 0) report(errors, path, 'not_positive', 'must be finite and greater than 0');
}
export function cmToMetres(cm) {
  if (typeof cm !== 'number' || !Number.isFinite(cm) || cm < 0) throw new RangeError('centimetres must be a finite non-negative number');
  return cm / 100;
}
export function metresToCm(metres) {
  if (typeof metres !== 'number' || !Number.isFinite(metres)) throw new RangeError('metres must be a finite number');
  return metres * 100;
}
export function positionCmToMetres(position) {
  if (!isObject(position) || !['x', 'y', 'z'].every((axis) => Number.isFinite(position[axis]))) {
    throw new RangeError('position must contain finite x, y and z centimetre values');
  }
  return { x: position.x / 100, y: position.y / 100, z: position.z / 100 };
}
function checkDimensions(value, path, errors) {
  if (!requireObject(value, path, errors)) return;
  for (const key of ['width', 'height', 'depth']) requirePositive(value[key], `${path}.${key}`, errors);
}
function checkFurniture(value, path, errors) {
  if (!requireObject(value, path, errors)) return;
  requireText(value.id, `${path}.id`, errors);
  requireText(value.name, `${path}.name`, errors);
  checkDimensions(value.dimensions, `${path}.dimensions`, errors);
  if (value.model !== undefined) requireText(value.model, `${path}.model`, errors);
  if (value.options !== undefined) requireObject(value.options, `${path}.options`, errors);
}
function checkPlacement(value, path, errors) {
  if (!requireObject(value, path, errors)) return;
  requireText(value.id, `${path}.id`, errors);
  requireText(value.furnitureId, `${path}.furnitureId`, errors);
  if (requireObject(value.position, `${path}.position`, errors)) {
    for (const axis of ['x', 'y', 'z']) requireFinite(value.position[axis], `${path}.position.${axis}`, errors);
    if (Number.isFinite(value.position.y) && value.position.y !== 0) {
      report(errors, `${path}.position.y`, 'not_on_floor', 'must be 0 for a floor-centre placement');
    }
  }
  requireFinite(value.rotationY, `${path}.rotationY`, errors);
  if (value.scale !== undefined) requirePositive(value.scale, `${path}.scale`, errors);
  if (value.configuration !== undefined) requireObject(value.configuration, `${path}.configuration`, errors);
  if (value.groupId !== undefined) requireText(value.groupId, `${path}.groupId`, errors);
}

export function validateFurniture(furniture) {
  const errors = [];
  checkFurniture(furniture, 'furniture', errors);
  return result(errors);
}

export function validatePlacement(placement) {
  const errors = [];
  checkPlacement(placement, 'placement', errors);
  return result(errors);
}

export function getFootprint(furniture, placement) {
  const { width, depth, height } = furniture.dimensions;
  const { x, y, z } = placement.position;
  const scale = placement.scale ?? 1;
  const c = Math.abs(Math.cos(placement.rotationY));
  const s = Math.abs(Math.sin(placement.rotationY));
  const halfX = scale * (width * c + depth * s) / 2;
  const halfZ = scale * (width * s + depth * c) / 2;
  return { minX: x - halfX, maxX: x + halfX, minZ: z - halfZ, maxZ: z + halfZ, minY: y, maxY: y + scale * height };
}

function corners(furniture, placement) {
  const { width, depth } = furniture.dimensions;
  const scale = placement.scale ?? 1;
  const halfW = width * scale / 2;
  const halfD = depth * scale / 2;
  const c = Math.cos(placement.rotationY);
  const s = Math.sin(placement.rotationY);
  return [[-halfW, -halfD], [halfW, -halfD], [halfW, halfD], [-halfW, halfD]].map(([x, z]) => ({
    x: placement.position.x + x * c + z * s,
    z: placement.position.z - x * s + z * c,
  }));
}
function axes(points) {
  return points.map((p, i) => {
    const q = points[(i + 1) % points.length];
    const dx = q.x - p.x;
    const dz = q.z - p.z;
    const length = Math.hypot(dx, dz) || 1;
    return { x: -dz / length, z: dx / length };
  });
}
function project(points, axis) {
  const values = points.map((p) => p.x * axis.x + p.z * axis.z);
  return [Math.min(...values), Math.max(...values)];
}
function positiveAreaIntersection(a, b) {
  for (const axis of [...axes(a), ...axes(b)]) {
    const [a0, a1] = project(a, axis);
    const [b0, b1] = project(b, axis);
    if (Math.min(a1, b1) - Math.max(a0, b0) <= EPSILON) return false;
  }
  return true;
}
function pointSegmentDistance(p, a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const length2 = dx * dx + dz * dz;
  const t = length2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / length2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz));
}
function footprintGap(a, b) {
  if (positiveAreaIntersection(a, b)) return 0;
  let gap = Infinity;
  for (const p of a) for (let i = 0; i < b.length; i++) gap = Math.min(gap, pointSegmentDistance(p, b[i], b[(i + 1) % b.length]));
  for (const p of b) for (let i = 0; i < a.length; i++) gap = Math.min(gap, pointSegmentDistance(p, a[i], a[(i + 1) % a.length]));
  return gap;
}

export function findOverlaps(plan) {
  if (!isObject(plan) || !Array.isArray(plan.furniture) || !Array.isArray(plan.placements)) {
    throw new TypeError('plan must contain furniture and placements arrays');
  }
  const catalog = new Map();
  for (const item of plan.furniture) {
    if (!isObject(item) || !isText(item.id) || catalog.has(item.id)) throw new TypeError('furniture IDs must be valid and unique');
    catalog.set(item.id, item);
  }
  const ids = new Set();
  const placed = plan.placements.map((placement) => {
    if (!isObject(placement) || !isText(placement.id) || ids.has(placement.id)) {
      throw new TypeError('placement IDs must be valid and unique');
    }
    ids.add(placement.id);
    const furniture = catalog.get(placement.furnitureId);
    if (!furniture || !validateFurniture(furniture).valid || !validatePlacement(placement).valid) {
      throw new TypeError('overlap inputs must reference valid furniture and placements');
    }
    return { id: placement.id, points: corners(furniture, placement) };
  });
  const overlaps = [];
  for (let i = 0; i < placed.length; i++) {
    for (let j = i + 1; j < placed.length; j++) {
      if (positiveAreaIntersection(placed[i].points, placed[j].points)) overlaps.push([placed[i].id, placed[j].id]);
    }
  }
  return overlaps;
}

/** Check exact rectangle intersections and minimum footprint-to-wall/item gaps.
 * Call with a plan that passed validateRoomPlan. Positive-area intersections are
 * errors; zero-distance edge contact is allowed; positive gaps under 5 cm warn.
 */
export function analyzeClearance(plan, clearanceM = CLEARANCE_METRES) {
  if (!Number.isFinite(clearanceM) || clearanceM < 0) throw new RangeError('clearance must be a finite non-negative metre value');
  const errors = [];
  const warnings = [];
  const room = plan.room;
  const catalog = new Map(plan.furniture.map((item) => [item.id, item]));
  const placed = plan.placements.map((placement, index) => ({
    index,
    placement,
    points: corners(catalog.get(placement.furnitureId), placement),
  }));

  for (const { index, points } of placed) {
    const path = `placements[${index}]`;
    const sides = [
      ['left wall', Math.min(...points.map((p) => p.x)) + room.width / 2],
      ['right wall', room.width / 2 - Math.max(...points.map((p) => p.x))],
      ['back wall', Math.min(...points.map((p) => p.z)) + room.depth / 2],
      ['front wall', room.depth / 2 - Math.max(...points.map((p) => p.z))],
    ];
    for (const [side, gap] of sides) {
      if (gap > EPSILON && gap < clearanceM - EPSILON) {
        warnings.push({ path, code: 'low_wall_clearance', clearanceM: gap, message: `has less than ${clearanceM} m clearance to the ${side}` });
      }
    }
  }

  for (let i = 0; i < placed.length; i++) {
    for (let j = i + 1; j < placed.length; j++) {
      const a = placed[i];
      const b = placed[j];
      const gap = footprintGap(a.points, b.points);
      const path = `placements[${i}],placements[${j}]`;
      if (positiveAreaIntersection(a.points, b.points)) {
        errors.push({ path, code: 'overlap', message: 'furniture footprints intersect' });
      } else if (gap > EPSILON && gap < clearanceM - EPSILON) {
        warnings.push({ path, code: 'low_item_clearance', clearanceM: gap, message: `items have less than ${clearanceM} m clearance` });
      }
    }
  }
  return { valid: errors.length === 0, errors, warnings };
}

export function measureClearances(plan) {
  if (!validateRoomPlan(plan).valid) throw new TypeError('plan must be valid before measuring clearances');
  const catalog = new Map(plan.furniture.map((item) => [item.id, item]));
  return plan.placements.map((placement, index) => {
    const points = corners(catalog.get(placement.furnitureId), placement);
    const wallGaps = [
      { side: 'west wall', metres: Math.min(...points.map((p) => p.x)) + plan.room.width / 2 },
      { side: 'east wall', metres: plan.room.width / 2 - Math.max(...points.map((p) => p.x)) },
      { side: 'south wall', metres: Math.min(...points.map((p) => p.z)) + plan.room.depth / 2 },
      { side: 'north wall', metres: plan.room.depth / 2 - Math.max(...points.map((p) => p.z)) },
    ].sort((a, b) => a.metres - b.metres);
    const itemGaps = plan.placements.filter((other) => other.id !== placement.id).map((other) => ({
      placementId: other.id,
      metres: footprintGap(points, corners(catalog.get(other.furnitureId), other)),
    })).sort((a, b) => a.metres - b.metres);
    return { placementId: placement.id, index, nearestWall: wallGaps[0], nearestItem: itemGaps[0] ?? null };
  });
}

export function validateRoomPlan(plan) {
  const errors = [];
  if (!requireObject(plan, 'plan', errors)) return result(errors);
  if (plan.schemaVersion !== SCHEMA_VERSION) report(errors, 'schemaVersion', 'unsupported_version', `must be ${SCHEMA_VERSION}`);
  requireText(plan.id, 'id', errors);
  if (plan.units !== 'm') report(errors, 'units', 'unsupported_units', "must be 'm'");
  if (plan.coordinateFrame !== undefined && plan.coordinateFrame !== 'floor-centre-xz-y-up') {
    report(errors, 'coordinateFrame', 'unsupported_coordinate_frame', "must be 'floor-centre-xz-y-up'");
  }
  const roomStart = errors.length;
  checkDimensions(plan.room, 'room', errors);
  const roomOk = errors.length === roomStart;

  if (plan.openings !== undefined) {
    if (!Array.isArray(plan.openings)) report(errors, 'openings', 'not_array', 'must be an array when present');
    else {
      const openingIds = new Set();
      for (let i = 0; i < plan.openings.length; i++) {
        const opening = plan.openings[i];
        const path = `openings[${i}]`;
        if (!requireObject(opening, path, errors)) continue;
        requireText(opening.id, `${path}.id`, errors);
        if (isText(opening.id)) {
          if (openingIds.has(opening.id)) report(errors, `${path}.id`, 'duplicate_id', `'${opening.id}' is already used`);
          openingIds.add(opening.id);
        }
        if (!['door', 'window'].includes(opening.type)) report(errors, `${path}.type`, 'unknown_opening_type', "must be 'door' or 'window'");
        if (!['north', 'south', 'east', 'west'].includes(opening.wall)) report(errors, `${path}.wall`, 'unknown_wall', 'must name a room wall');
        requireFinite(opening.offset, `${path}.offset`, errors);
        requirePositive(opening.width, `${path}.width`, errors);
        requirePositive(opening.height, `${path}.height`, errors);
        if (roomOk && ['north', 'south', 'east', 'west'].includes(opening.wall) && Number.isFinite(opening.offset) && Number.isFinite(opening.width) && Number.isFinite(opening.height)) {
          const wallLength = opening.wall === 'north' || opening.wall === 'south' ? plan.room.width : plan.room.depth;
          if (Math.abs(opening.offset) + opening.width / 2 > wallLength / 2 + EPSILON) report(errors, path, 'opening_outside_wall', 'opening extends past its wall');
          if (opening.height > plan.room.height + EPSILON) report(errors, `${path}.height`, 'opening_too_tall', 'opening extends above the room');
        }
      }
    }
  }

  const catalog = new Map();
  if (!Array.isArray(plan.furniture)) report(errors, 'furniture', 'not_array', 'must be an array');
  else for (let i = 0; i < plan.furniture.length; i++) {
    const item = plan.furniture[i];
    const path = `furniture[${i}]`;
    const start = errors.length;
    checkFurniture(item, path, errors);
    if (!isObject(item) || !isText(item.id)) continue;
    if (catalog.has(item.id)) report(errors, `${path}.id`, 'duplicate_id', `'${item.id}' is already used`);
    else catalog.set(item.id, errors.length === start ? item : null);
  }

  const placementIds = new Set();
  if (!Array.isArray(plan.placements)) report(errors, 'placements', 'not_array', 'must be an array');
  else for (let i = 0; i < plan.placements.length; i++) {
    const placement = plan.placements[i];
    const path = `placements[${i}]`;
    const start = errors.length;
    checkPlacement(placement, path, errors);
    const fieldsOk = errors.length === start;
    if (!isObject(placement)) continue;
    if (isText(placement.id)) {
      if (placementIds.has(placement.id)) report(errors, `${path}.id`, 'duplicate_id', `'${placement.id}' is already used`);
      placementIds.add(placement.id);
    }
    if (!isText(placement.furnitureId)) continue;
    if (!catalog.has(placement.furnitureId)) {
      report(errors, `${path}.furnitureId`, 'unknown_furniture', `no furniture with id '${placement.furnitureId}'`);
      continue;
    }
    const item = catalog.get(placement.furnitureId);
    if (roomOk && fieldsOk && item) {
      const box = getFootprint(item, placement);
      const checks = [
        [box.minX < -plan.room.width / 2 - EPSILON, 'outside_min_x'],
        [box.maxX > plan.room.width / 2 + EPSILON, 'outside_max_x'],
        [box.minZ < -plan.room.depth / 2 - EPSILON, 'outside_min_z'],
        [box.maxZ > plan.room.depth / 2 + EPSILON, 'outside_max_z'],
        [box.maxY > plan.room.height + EPSILON, 'outside_ceiling'],
      ];
      for (const [outside, code] of checks) if (outside) report(errors, path, code, `extends past the room's ${code.replace('outside_', '').replace('_', ' ')} limit`);
    }
  }
  if (plan.notes !== undefined) {
    if (!Array.isArray(plan.notes)) report(errors, 'notes', 'not_array', 'must be an array when present');
    else for (let i = 0; i < plan.notes.length; i++) {
      const note = plan.notes[i];
      const path = `notes[${i}]`;
      if (typeof note === 'string') continue;
      if (!requireObject(note, path, errors)) continue;
      requireText(note.text, `${path}.text`, errors);
      if (note.id !== undefined) requireText(note.id, `${path}.id`, errors);
      if (note.placementIds !== undefined) {
        if (!Array.isArray(note.placementIds)) report(errors, `${path}.placementIds`, 'not_array', 'must be an array when present');
        else for (let j = 0; j < note.placementIds.length; j++) {
          requireText(note.placementIds[j], `${path}.placementIds[${j}]`, errors);
          if (isText(note.placementIds[j]) && !placementIds.has(note.placementIds[j])) {
            report(errors, `${path}.placementIds[${j}]`, 'unknown_placement', 'note references an unknown placement');
          }
        }
      }
    }
  }
  return result(errors);
}
