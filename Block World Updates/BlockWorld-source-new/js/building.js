import * as THREE from 'three';
import { piece, mat } from './models.js';
import { BUILD_AREA as B, PIECES, LAND, LEVEL_HEIGHT as H, MAX_LEVELS } from './config.js';
import { state, placePiece, removePiece, canAfford, pieceLimit } from './state.js';

const meshes = new Map();
export const buildColliders = [];
let scene, ghost = null, ghostType = '';

const cells = () => LAND[state.land].cells;

/*
 * Key formats: f:i,j floor | o:i,j object | r:i,j roof | h:i,j and v:i,j wall lines.
 * Upper levels add @level. Ground level keys have no suffix, so older saves still load.
 */
const join = (kind, i, j, level) => `${kind}:${i},${j}${level ? '@' + level : ''}`;
export function parseKey(key) {
  const [head, level = 0] = key.split('@');
  const [kind, pos] = head.split(':');
  const [i, j] = pos.split(',').map(Number);
  return { kind, i, j, level: Number(level) };
}
const sides = (i, j) => [['h', i, j], ['v', i + 1, j], ['h', i, j + 1], ['v', i, j]];

export function cellKey(type, i, j, rot, level) {
  const layer = PIECES[type].layer;
  if (layer !== 'edge') return join(layer[0], i, j, level);
  return join(...sides(i, j)[rot], level);
}

function transform(key, rot) {
  const { kind, i, j, level } = parseKey(key);
  const x = B.x + i * B.size, z = B.z + j * B.size, half = B.size / 2, y = level * H;
  if (kind === 'h') return { x: x + half, y, z, ry: 0 };
  if (kind === 'v') return { x, y, z: z + half, ry: Math.PI / 2 };
  return { x: x + half, y, z: z + half, ry: -rot * Math.PI / 2 };
}

function spawn(key, data) {
  const mesh = piece(data.type, data.color), t = transform(key, data.rot);
  mesh.position.set(t.x, t.y, t.z);
  mesh.rotation.y = t.ry;
  mesh.userData.type = data.type;
  mesh.userData.level = parseKey(key).level;
  mesh.userData.fade = 1;
  mesh.userData.step = 4;
  scene.add(mesh);
  meshes.set(key, mesh);
}

function rebuildColliders() {
  buildColliders.length = 0;
  for (const [key, { type, rot }] of Object.entries(state.build)) {
    const t = transform(key, 0), { kind } = parseKey(key), alongX = kind === 'h';
    const rect = (x, z, w, d, height) => buildColliders.push({ x1: x - w / 2, x2: x + w / 2, z1: z - d / 2, z2: z + d / 2, y0: t.y, h: t.y + height });
    const add = (w, d, height, off = 0) =>
      rect(t.x + (alongX ? off : 0), t.z + (alongX ? 0 : -off), alongX ? w : d, alongX ? d : w, height);
    if (['wall', 'woodwall', 'glasswall', 'window'].includes(type)) add(2, 0.2, H);
    if (type === 'fence') add(2, 0.15, 1.0);
    if (type === 'door') { add(0.2, 0.2, H, -0.9); add(0.2, 0.2, H, 0.9); }
    if (type === 'garage') { add(0.2, 0.2, H, -0.98); add(0.2, 0.2, H, 0.98); }
    // furniture blocks only its own footprint; low pieces can be jumped over
    const solidBox = (w, d, height) => rect(t.x, t.z, rot % 2 ? d : w, rot % 2 ? w : d, height);
    if (type === 'table') solidBox(1.3, 1.0, 0.85);
    if (type === 'stove') solidBox(1.2, 0.8, 0.95);
    if (type === 'bed') solidBox(1.3, 1.9, 0.65);
    if (type === 'sofa') solidBox(1.7, 0.7, 0.8);
    if (type === 'shelf') solidBox(1.6, 0.5, 2.0);
    if (type === 'stairs') {
      // stop walking into the sides or the tall end of a staircase
      const [dx, dz] = [[0, 1], [-1, 0], [0, -1], [1, 0]][rot];
      for (const s of [-0.95, 0.95]) rect(t.x + dz * s, t.z + dx * s, dx ? 2 : 0.1, dx ? 0.1 : 2, 1.6);
      rect(t.x + dx * 0.98, t.z + dz * 0.98, dx ? 0.1 : 2, dx ? 2 : 0.1, 1.8);
    }
  }
}

/* The highest surface under a point that can be stepped onto from height y. */
export function groundAt(x, z, y) {
  const i = Math.floor((x - B.x) / B.size), j = Math.floor((z - B.z) / B.size);
  let ground = 0;
  for (let level = 0; level < MAX_LEVELS; level++) {
    const base = level * H, offer = top => { if (top <= y + 0.7 && top > ground) ground = top; };
    if (level && state.build[join('f', i, j, level)]) offer(base + 0.13);
    const object = state.build[join('o', i, j, level)];
    if (object?.type === 'stairs') {
      const [dx, dz] = [[0, 1], [-1, 0], [0, -1], [1, 0]][object.rot];
      const along = (x - (B.x + (i + 0.5) * B.size)) * dx + (z - (B.z + (j + 0.5) * B.size)) * dz;
      offer(base + Math.max(0, Math.min(1, along / B.size + 0.6)) * H);
    }
  }
  return ground;
}

export const levelOf = y => Math.max(0, Math.min(MAX_LEVELS - 1, Math.floor((y + 0.4) / H)));

export function loadBuildings(s) {
  scene = s;
  meshes.forEach(m => scene.remove(m));
  meshes.clear();
  for (const [key, data] of Object.entries(state.build)) spawn(key, data);
  rebuildColliders();
}

/* The cell just ahead of the player, clamped to the owned land. Null when far away. */
export function targetCell(player) {
  const fx = player.position.x + Math.sin(player.rotation.y) * 1.8;
  const fz = player.position.z + Math.cos(player.rotation.y) * 1.8;
  const i = Math.floor((fx - B.x) / B.size), j = Math.floor((fz - B.z) / B.size), n = cells();
  if (i < -1 || j < -1 || i > n || j > n) return null;
  const clamp = v => Math.max(0, Math.min(n - 1, v));
  return { i: clamp(i), j: clamp(j) };
}

/* Why a piece cannot go here, or an empty string when it can. */
export function problem(cell, type, rot, level) {
  const { i, j } = cell;
  if (state.build[cellKey(type, i, j, rot, level)]) return 'Something is already there';
  const stairBelow = level && state.build[join('o', i, j, level - 1)]?.type === 'stairs';
  if (type === 'floor' && stairBelow) return 'Keep the space above stairs open';
  if (type === 'floor' && level && state.build[join('r', i, j, level - 1)]) return 'A roof is already there';
  if (type === 'roof' && state.build[join('f', i, j, level + 1)]) return 'A floor is already there';
  if (type === 'stairs') {
    if (level >= MAX_LEVELS - 1) return 'Stairs cannot go higher';
    if (state.build[join('f', i, j, level + 1)]) return 'Remove the floor above first';
  }
  if (pieceLimit()) return 'Building limit reached';
  if (!canAfford(type)) return 'Not enough materials. Buy them in Shop';
  return '';
}

export function updateGhost(cell, type, rot, level) {
  if (!cell) { if (ghost) ghost.visible = false; return; }
  if (ghostType !== type) {
    if (ghost) scene.remove(ghost);
    ghost = piece(type);
    ghostType = type;
    ghost.traverse(o => {
      if (o.isMesh) o.material = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false });
    });
    scene.add(ghost);
  }
  const t = transform(cellKey(type, cell.i, cell.j, rot, level), rot);
  ghost.visible = true;
  ghost.position.set(t.x, t.y + 0.02, t.z);
  ghost.rotation.y = t.ry;
  const why = problem(cell, type, rot, level);
  const color = !why ? 0x35e06a : why.startsWith('Not enough') ? 0xffc93c : 0xff4d3d;
  ghost.traverse(o => { if (o.isMesh) o.material.color.setHex(color); });
}

export function place(cell, type, rot, level, color) {
  if (problem(cell, type, rot, level)) return false;
  const key = cellKey(type, cell.i, cell.j, rot, level);
  if (!placePiece(key, type, rot, color)) return false;
  spawn(key, state.build[key]);
  rebuildColliders();
  return true;
}

/* Removes the selected layer first, then whatever else is in the cell on this level. */
export function remove(cell, type, rot, level) {
  const { i, j } = cell;
  const others = [['o', i, j], ['r', i, j], ...sides(i, j), ['f', i, j]].map(([k, a, b]) => join(k, a, b, level));
  const key = [cellKey(type, i, j, rot, level), ...others].find(k => state.build[k]);
  if (!key) return null;
  const data = state.build[key];
  removePiece(key);
  scene.remove(meshes.get(key));
  meshes.delete(key);
  rebuildColliders();
  return { key, ...data };
}

/* Puts back a piece that was picked up and not placed elsewhere. */
export function restore({ key, type, rot, color }) {
  if (!placePiece(key, type, rot, color)) return false;
  spawn(key, state.build[key]);
  rebuildColliders();
  return true;
}

/* The box a fixed piece fills, used to test whether it hides the player. */
function boundsOf(m) {
  const { type } = m.userData, p = m.position;
  const layer = PIECES[type].layer;
  if (layer === 'edge') {
    const alongX = Math.abs(Math.sin(m.rotation.y)) < 0.5, height = type === 'fence' ? 1 : H;
    const w = alongX ? 1.1 : 0.12, d = alongX ? 0.12 : 1.1;
    return [p.x - w, p.y, p.z - d, p.x + w, p.y + height, p.z + d];
  }
  if (type === 'floor') return [p.x - 1, p.y, p.z - 1, p.x + 1, p.y + 0.13, p.z + 1];
  if (type === 'roof') return [p.x - 1, p.y + 2.6, p.z - 1, p.x + 1, p.y + 3.3, p.z + 1];
  const height = type === 'stairs' ? H : type === 'shelf' || type === 'lamp' ? 2 : 1;
  return [p.x - 0.8, p.y, p.z - 0.8, p.x + 0.8, p.y + height, p.z + 0.8];
}

export function crosses(a, b, box) {
  let near = 0, far = 1;
  const from = [a.x, a.y, a.z], to = [b.x, b.y, b.z];
  for (let n = 0; n < 3; n++) {
    const d = to[n] - from[n];
    if (Math.abs(d) < 1e-6) { if (from[n] < box[n] || from[n] > box[n + 3]) return false; continue; }
    let t1 = (box[n] - from[n]) / d, t2 = (box[n + 3] - from[n]) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    near = Math.max(near, t1); far = Math.min(far, t2);
    if (near > far) return false;
  }
  return true;
}

/* Swaps in shared see-through materials, so many pieces can fade without new allocations. */
const faded = new Map();
function setStep(m, step) {
  if (m.userData.step === step) return;
  m.userData.step = step;
  m.traverse(o => {
    if (!o.isMesh) return;
    o.userData.solid ||= o.material;
    if (step === 4) { o.material = o.userData.solid; return; }
    const color = o.userData.solid.color.getHex(), key = color + ':' + step;
    if (!faded.has(key)) faded.set(key, new THREE.MeshLambertMaterial({ color, transparent: true, opacity: 0.16 + step * 0.21, depthWrite: false }));
    o.material = faded.get(key);
  });
}

/*
 * Doors open nearby. Only the pieces that actually stand between the camera and the
 * player fade, a few sight lines wide, and they fade back when the view is clear.
 * While building, storeys above the chosen one are faded too.
 */
export function updateBuildings(dt, pos, buildLevel, eye) {
  const side = { x: eye.z - pos.z, z: pos.x - eye.x };
  const len = Math.hypot(side.x, side.z) || 1;
  const points = [[0, 0.5], [0, 1.2], [0, 1.9], [-0.9, 1.1], [0.9, 1.1]]
    .map(([s, up]) => ({ x: pos.x + side.x / len * s, y: pos.y + up, z: pos.z + side.z / len * s }));
  meshes.forEach(m => {
    const { level, type, hinge, lift } = m.userData;
    m.userData.bounds ||= boundsOf(m);
    const bounds = m.userData.bounds;
    // the surface the player stands on is never faded
    const underfoot = bounds[4] <= pos.y + 0.3;
    // low furniture never hides the player enough to matter
    const low = ['table', 'bed', 'sofa', 'stove', 'flower'].includes(type);
    const hides = !underfoot && !low && points.some(p => crosses(eye, p, bounds));
    const above = buildLevel !== null && level > buildLevel;
    const goal = hides || above ? 0 : 1;
    m.userData.fade += (goal - m.userData.fade) * Math.min(1, dt * 9);
    setStep(m, Math.round(m.userData.fade * 4));
    if (hinge || lift) {
      const open = Math.hypot(pos.x - m.position.x, pos.z - m.position.z) < 2.2 && Math.abs(pos.y - m.position.y) < 1.5;
      const ease = Math.min(1, dt * 8);
      if (hinge) hinge.rotation.y += ((open ? -1.7 : 0) - hinge.rotation.y) * ease;
      if (lift) lift.position.y += ((open ? 2.3 : 0) - lift.position.y) * ease;
    }
  });
}

/* A bed within reach on the player's own storey. */
export function nearestBed(pos) {
  for (const m of meshes.values())
    if (m.userData.type === 'bed' && Math.abs(pos.y - m.position.y) < 1 && Math.hypot(pos.x - m.position.x, pos.z - m.position.z) < 1.9) return m;
  return null;
}
