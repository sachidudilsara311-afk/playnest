/* The hidden village, its villager, and the hired farm worker. Rules live in state.js. */
import * as THREE from 'three';
import { box, block, character, glow, mat, fadeMat } from './models.js';
import { crosses } from './building.js';
import { PLOTS, VILLAGE as V } from './config.js';
import { state, workerJob, doWork, gateOpen } from './state.js';

/* Henry's neighbours: clothes, where they potter about, and what they say */
const NEIGHBOURS = [
  { name: 'Mary', shirt: 0xd94f8a, pants: 0x6a3d7a, size: 0.72, spots: [[9, -45], [15, -45], [12, -49]], line: 'These pumpkins like a sprinkler. So do I, in the dry season.' },
  { name: 'Tom', shirt: 0x3d7fd9, pants: 0x3a3a44, size: 0.72, spots: [[17, -52], [23, -52], [24, -47]], line: 'Cold air comes up from our well. Ever looked down it?' },
  { name: 'Lucy', shirt: 0xffc93c, pants: 0x2fae55, size: 0.5, spots: [[25, -45], [28, -48], [23, -46], [28, -44]], line: 'I saw three lights under the ground! Nobody believes me.' },
];
const neighbours = [];
let revealed = false;
let scene, villager, worker = null, pause = 0, target = -1, bushSize = 0, clock = 0;
const bushes = [], staticColliders = [], walls = [];
const inside = new THREE.Group();
export const villageColliders = [];

const collider = (x1, x2, z1, z2) => ({ x1, x2, z1, z2, h: 99 });
const bushCentre = n => V.gate1 + bushSize * (n + 0.5);
const spots = [[13, -51], [22, -50], [25, -56], [16, -55], [19, -47]];

export function initVillage(s) {
  scene = s;
  bushSize = (V.gate2 - V.gate1) / V.bushes;
  const cx = (V.x1 + V.x2) / 2, cz = (V.z1 + V.z2) / 2;
  scene.add(inside);
  box(inside, V.x2 - V.x1, 0.1, V.z2 - V.z1, 0x9ccf5a, cx, 0.02, cz);

  // a tall green thicket right across the far bank; the village cannot be seen past it
  const thicket = (from, to) => {
    for (let x = from, i = 0; x < to - 0.1; i++) {
      const w = Math.min(4, to - x), h = 4.6 + (i % 3) * 1.1;
      block(scene, walls, w + 0.2, h, 2.6, i % 2 ? 0x55ad49 : 0x4a9e42, x + w / 2, h / 2, V.z2);
      x += w;
    }
    staticColliders.push(collider(from, to, V.z2 - 1.3, V.z2 + 1.3));
  };
  thicket(-42, V.gate1);
  thicket(V.gate2, 42);
  for (let x = V.x1; x < V.x2; x += 3.25) block(scene, walls, 3.4, 5.6, 2, 0x2c7a3a, x + 1.6, 2.8, V.z1);
  staticColliders.push(collider(V.x1, V.x2, V.z1 - 1, V.z1 + 1));
  for (const x of [V.x1, V.x2]) {
    for (let z = V.z1 + 2, i = 0; z < V.z2 - 2; z += 3, i++) block(scene, walls, 1.8, 4.4 + (i % 2), 3.2, 0x2c7a3a, x, 2.3, z);
    staticColliders.push(collider(x - 0.9, x + 0.9, V.z1, V.z2));
  }
  // a few old stepping stones hint at the way from the bridge
  [[2.5, -29], [5.5, -31.5], [9, -34], [12.5, -36], [15.5, -38.5], [17.6, -40]].forEach(([x, z]) => box(scene, 0.8, 0.08, 0.8, 0x9aa7b8, x, 0.05, z));

  for (let n = 0; n < V.bushes; n++) {
    const g = new THREE.Group();
    g.position.set(bushCentre(n), 0, V.z2);
    box(g, bushSize, 3.6, 2.4, 0x3f9b3a, 0, 1.8, 0);
    box(g, bushSize * 0.75, 1.0, 2.0, 0x56b847, 0, 4.0, 0);
    for (const [x, y] of [[0.4, 1.0], [-0.35, 1.9], [0.15, 2.7]]) box(g, 0.2, 0.2, 0.2, 0xe53935, x, y, 1.24);
    scene.add(g);
    bushes.push(g);
  }

  const hut = (x, z, wall, roof) => {
    box(inside, 3.4, 2.4, 3, wall, x, 1.2, z);
    box(inside, 4, 0.5, 3.6, roof, x, 2.65, z);
    box(inside, 2.8, 0.5, 2.4, roof, x, 3.15, z);
    box(inside, 0.9, 1.7, 0.1, 0x5a3a22, x, 0.85, z + 1.52);
    const pane = box(inside, 0.6, 0.6, 0.1, 0xfff176, x + 1.1, 1.4, z + 1.52);
    pane.material = glow(0xfff176);
    staticColliders.push(collider(x - 1.7, x + 1.7, z - 1.5, z + 1.5));
  };
  hut(10.5, -57, 0xe8c48a, 0xb5522f);
  hut(20, -58.5, 0xf4e3c1, 0x8a6a2f);
  hut(28, -53, 0xd9a56a, 0xb5522f);
  // well
  box(inside, 1.6, 0.9, 1.6, 0x9aa7b8, 19, 0.45, -52);
  box(inside, 1.1, 0.06, 1.1, 0x3aa8f0, 19, 0.92, -52);
  for (const x of [18.3, 19.7]) box(inside, 0.15, 1.6, 0.15, 0x7a4a26, x, 1.6, -52);
  box(inside, 2, 0.2, 1, 0xb5522f, 19, 2.45, -52);
  staticColliders.push(collider(18.2, 19.8, -52.8, -51.2));
  // vegetable rows
  for (let r = 0; r < 3; r++) {
    box(inside, 7, 0.1, 0.9, 0x8a5a33, 12, 0.1, -46 - r * 1.6);
    for (let i = 0; i < 6; i++) box(inside, 0.4, 0.5, 0.4, r === 1 ? 0xff8c1a : 0x4caf50, 9.5 + i, 0.35, -46 - r * 1.6);
  }
  villager = makeWalker(0xd9702e, 0x5a4634, 16, -50);
  // straw hat
  box(villager.mesh, 1.2, 0.12, 1.2, 0xe8c66a, 0, 2.86, 0);
  box(villager.mesh, 0.7, 0.35, 0.7, 0xe8c66a, 0, 3.05, 0);
  inside.add(villager.mesh);
  for (const person of NEIGHBOURS) {
    const walker = makeWalker(person.shirt, person.pants, ...person.spots[0]);
    walker.mesh.scale.set(person.size, person.size, person.size);
    inside.add(walker.mesh);
    neighbours.push({ ...person, walker });
  }
}

function makeWalker(shirt, pants, x, z) {
  const mesh = character(shirt, pants);
  mesh.position.set(x, 0, z);
  scene.add(mesh);
  return { mesh, goal: null, wait: 1, phase: 0 };
}

/* Moves towards a point; returns true on arrival. */
function walk(w, x, z, dt, speed) {
  const p = w.mesh.position, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
  const [l1, l2] = w.mesh.userData.legs, [a1, a2] = w.mesh.userData.arms;
  if (d < 0.3) { l1.rotation.x = l2.rotation.x = a1.rotation.x = a2.rotation.x = 0; return true; }
  p.x += dx / d * speed * dt; p.z += dz / d * speed * dt;
  w.mesh.rotation.y = Math.atan2(dx, dz);
  w.phase += dt * speed * 2.4;
  const swing = Math.sin(w.phase) * 0.6;
  l1.rotation.x = swing; l2.rotation.x = -swing; a1.rotation.x = -swing; a2.rotation.x = swing;
  return false;
}

export const nearVillager = pos => revealed && Math.hypot(pos.x - villager.mesh.position.x, pos.z - villager.mesh.position.z) < 2.8;
/* index of an uncut bush within reach, or -1 */
export const nearBush = pos => state.village.cuts.findIndex((c, n) =>
  c < V.bushHits && Math.abs(pos.z - V.z2) < 2.6 && Math.abs(pos.x - bushCentre(n)) < bushSize / 2 + 0.35);
export const bushPosition = n => ({ x: bushCentre(n), z: V.z2 });

/* wall blocks between the camera and the player turn see-through */
export function fadeWalls(list, pos, eye) {
  const points = [0.6, 1.4].map(up => ({ x: pos.x, y: pos.y + up, z: pos.z }));
  for (const w of list) w.mesh.material = points.some(p => crosses(eye, p, w.bounds)) ? fadeMat(w.color) : mat(w.color);
}

export function updateVillage(dt, pos, eye) {
  clock += dt;
  revealed = gateOpen() || (pos.x > V.x1 && pos.x < V.x2 && pos.z > V.z1 && pos.z < V.z2);
  inside.visible = revealed;
  fadeWalls(walls, pos, eye);
  villageColliders.length = 0;
  villageColliders.push(...staticColliders);
  bushes.forEach((g, n) => {
    const cut = state.village.cuts[n];
    g.visible = cut < V.bushHits;
    g.scale.set(1, 1 - cut * 0.3, 1);
    if (g.visible) villageColliders.push(collider(bushCentre(n) - bushSize / 2, bushCentre(n) + bushSize / 2, V.z2 - 1.25, V.z2 + 1.25));
  });

  // the villager stops to face a visitor, otherwise potters between chores
  if (nearVillager(pos)) {
    const p = villager.mesh.position;
    walk(villager, p.x, p.z, dt, 0);
    villager.mesh.rotation.y = Math.atan2(pos.x - p.x, pos.z - p.z);
  } else {
    villager.goal ||= spots[Math.floor(Math.random() * spots.length)];
    if (villager.wait > 0) {
      villager.wait -= dt;
      villager.mesh.userData.arms[1].rotation.x = -0.6 - Math.abs(Math.sin(clock * 4)) * 0.7;
    } else if (walk(villager, villager.goal[0], villager.goal[1], dt, 1.6)) {
      villager.goal = null;
      villager.wait = 2 + Math.random() * 3;
    }
  }
  for (const n of neighbours) updateNeighbour(n, dt, pos);
  updateWorker(dt);
}

/* stops to face a visitor, otherwise walks between a few favourite places */
function updateNeighbour({ walker, spots }, dt, pos) {
  const p = walker.mesh.position;
  if (Math.hypot(pos.x - p.x, pos.z - p.z) < 2.4) {
    walk(walker, p.x, p.z, dt, 0);
    walker.mesh.rotation.y = Math.atan2(pos.x - p.x, pos.z - p.z);
  } else if (walker.wait > 0) walker.wait -= dt;
  else {
    walker.goal ||= spots[Math.floor(Math.random() * spots.length)];
    if (walk(walker, walker.goal[0], walker.goal[1], dt, 1.4)) { walker.goal = null; walker.wait = 1.5 + Math.random() * 3; }
  }
}

export function neighbourAt(pos) {
  if (!revealed) return null;
  const n = neighbours.find(({ walker }) => Math.hypot(pos.x - walker.mesh.position.x, pos.z - walker.mesh.position.z) < 2.2);
  return n ? { info: `${n.name}: tap Talk`, button: 'interact', label: 'Talk', run: () => `${n.name}: ${n.line}` } : null;
}

function updateWorker(dt) {
  if (!state.worker.hired) {
    if (worker) { scene.remove(worker.mesh); worker = null; }
    return;
  }
  if (!worker) {
    worker = makeWalker(0x2fae9a, 0x33415c, -6, -3);
    box(worker.mesh, 1.0, 0.25, 1.0, 0xffc93c, 0, 2.9, 0);
    target = -1; pause = 0;
  }
  if (state.worker.paused) { walk(worker, -6, -3, dt, 3); return; }
  if (pause > 0) {
    pause -= dt;
    worker.mesh.userData.arms[1].rotation.x = -1.2 * Math.abs(Math.sin(clock * 7));
    return;
  }
  if (target < 0 || !workerJob(target)) {
    const p = worker.mesh.position;
    target = -1;
    let best = Infinity;
    PLOTS.forEach((q, i) => {
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < best && workerJob(i)) { best = d; target = i; }
    });
    if (target < 0) { walk(worker, -6, -3, dt, 3); return; }
  }
  if (walk(worker, PLOTS[target].x, PLOTS[target].z + 0.9, dt, 3)) {
    doWork(target);
    target = -1;
    pause = 0.9;
  }
}

export const workerPosition = () => worker?.mesh.position;
