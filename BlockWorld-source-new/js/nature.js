/* Visuals for trees, fish ponds, sprinklers and farm sections; the rules live in state.js. */
import * as THREE from 'three';
import { box, tree, pond, sprinklerModel, mat } from './models.js';
import { PLOTS, TREES, FISH, FARM_SECTIONS } from './config.js';
import { state, treeStatus, growFish, plotOwned } from './state.js';
import { openGround, wildTrees } from './world.js';

let scene, soils, shownFarm = -1, shownSprinklers = '', timer = 0, clock = 0;
const trees = new Map(), ponds = new Map(), fields = [], locks = [], sprinklers = [];
export const natureColliders = [];

export function initNature(s, soilMeshes) {
  scene = s; soils = soilMeshes;
  state.trees ||= wildTrees();
  trees.forEach(m => scene.remove(m));
  ponds.forEach(p => scene.remove(p.group));
  trees.clear(); ponds.clear();
  shownFarm = -1; shownSprinklers = null; timer = 0;
  if (fields.length) return;
  for (const section of FARM_SECTIONS) {
    const xs = section.plots.map(p => p.x), zs = section.plots.map(p => p.z);
    const x1 = Math.min(...xs) - 1.3, x2 = Math.max(...xs) + 1.3, z1 = Math.min(...zs) - 1.3, z2 = Math.max(...zs) + 1.3;
    section.bounds = { x1, x2, z1, z2 };
    fields.push(box(scene, x2 - x1, 0.1, z2 - z1, 0x7d9a6a, (x1 + x2) / 2, 0.01, (z1 + z2) / 2));
    for (const p of section.plots) soils.push(box(scene, 2.2, 0.14, 2.2, 0x6f7d5c, p.x, 0.05, p.z));
    const lock = new THREE.Group();
    lock.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
    box(lock, 0.9, 0.7, 0.4, 0xffc93c, 0, 0.7, 0);
    for (const x of [-0.25, 0.25]) box(lock, 0.14, 0.5, 0.14, 0x8c9bb0, x, 1.25, 0);
    box(lock, 0.64, 0.14, 0.14, 0x8c9bb0, 0, 1.5, 0);
    scene.add(lock);
    locks.push(lock);
  }
}

function drawFarm() {
  shownFarm = state.farm;
  FARM_SECTIONS.forEach((section, n) => {
    const owned = n < state.farm;
    fields[n].material = mat(owned ? 0x9a7446 : 0x7d9a6a);
    locks[n].visible = !owned;
    locks[n].children[0].material = mat(n === state.farm ? 0xffc93c : 0x777f8c);
    section.plots.forEach((_, i) => { soils[section.from + i].position.y = owned ? 0.08 : 0.03; });
    if (!owned) section.plots.forEach((_, i) => { soils[section.from + i].material = mat(0x6f8a5c); });
  });
}

export const sectionAt = pos => FARM_SECTIONS.findIndex(({ bounds: b }) => pos.x > b.x1 && pos.x < b.x2 && pos.z > b.z1 && pos.z < b.z2);

export function nearestTree(pos) {
  let best = -1, dist = 2.2;
  state.trees.forEach((t, i) => {
    const d = Math.hypot(pos.x - t.x, pos.z - t.z);
    if (d < dist && treeStatus(t).stage !== 'stump') { dist = d; best = i; }
  });
  return best;
}
export const nearestPond = pos => state.ponds.findIndex(p => Math.hypot(pos.x - p.x, pos.z - p.z) < 4);

/* Why something cannot be placed in front of the player, or an empty string. */
export function spotProblem(spot, radius) {
  if (!openGround(spot.x, spot.z, radius)) return 'Face some open grass (try east of the market)';
  if (state.trees.some(t => Math.hypot(t.x - spot.x, t.z - spot.z) < radius + 1.4)) return 'Too close to a tree';
  if (state.ponds.some(p => Math.hypot(p.x - spot.x, p.z - spot.z) < radius + 2.6)) return 'Too close to a pond';
  return '';
}

export function shake(index) { const m = trees.get(state.trees[index]); if (m) m.userData.shake = 0.35; }

/* Call after planting, chopping or building a pond so the next frame redraws. */
export function refreshNature() { timer = 0; }

export function updateNature(dt, pos) {
  clock += dt; timer -= dt;
  if (shownFarm !== state.farm) drawFarm();
  const key = state.sprinklers.join();
  if (key !== shownSprinklers) {
    shownSprinklers = key;
    sprinklers.splice(0).forEach(m => scene.remove(m));
    for (const i of state.sprinklers) {
      const m = sprinklerModel();
      m.position.set(PLOTS[i].x + 1.15, 0.1, PLOTS[i].z + 1.15);
      scene.add(m); sprinklers.push(m);
    }
  }
  for (const s of sprinklers) s.userData.head.rotation.y += dt * 5;

  if (timer <= 0) {
    timer = 0.3;
    natureColliders.length = 0;
    const alive = new Set(state.trees);
    trees.forEach((m, t) => { if (!alive.has(t)) { scene.remove(m); trees.delete(t); } });
    for (const t of state.trees) {
      let m = trees.get(t);
      if (!m) { m = tree(t.kind, TREES[t.kind]); m.position.set(t.x, 0, t.z); trees.set(t, m); scene.add(m); }
      const { stage, progress } = treeStatus(t);
      const stump = stage === 'stump';
      m.userData.top.visible = !stump;
      const size = stump ? 1 : 0.25 + 0.75 * progress;
      m.scale.set(size, stump ? 0.25 : size, size);
      m.visible = Math.hypot(pos.x - t.x, pos.z - t.z) < 60;
      if (stage === 'grown' || stage === 'growing') natureColliders.push({ x1: t.x - 0.25, x2: t.x + 0.25, z1: t.z - 0.25, z2: t.z + 0.25, h: 99 });
    }

    const current = new Set(state.ponds);
    ponds.forEach((v, p) => { if (!current.has(p)) { scene.remove(v.group); ponds.delete(p); } });
    for (const p of state.ponds) {
      let v = ponds.get(p);
      if (!v) {
        v = { group: pond(), fish: [] };
        v.group.position.set(p.x, 0, p.z);
        v.marker = box(v.group, 0.34, 0.34, 0.34, 0xffc93c, 0, 1.8, 0);
        scene.add(v.group); ponds.set(p, v);
      }
      growFish(p);
      while (v.fish.length > p.fish.length) v.group.remove(v.fish.pop().mesh);
      p.fish.forEach((f, n) => {
        if (v.fish[n]?.kind !== f.kind) {
          if (v.fish[n]) v.group.remove(v.fish[n].mesh);
          const mesh = new THREE.Group();
          box(mesh, 0.22, 0.14, 0.6, FISH[f.kind].color);
          box(mesh, 0.06, 0.14, 0.2, FISH[f.kind].color, 0, 0, -0.38);
          v.group.add(mesh); v.fish[n] = { kind: f.kind, mesh };
        }
        const s = 0.5 + 0.5 * f.age / FISH[f.kind].grow;
        v.fish[n].mesh.scale.set(s, s, s);
      });
      v.marker.visible = p.fish.some(f => f.age >= FISH[f.kind].grow);
      natureColliders.push({ x1: p.x - 2, x2: p.x + 2, z1: p.z - 2, z2: p.z + 2, h: 0.45 });
    }
  }

  trees.forEach(m => {
    if (!m.userData.shake) return;
    m.userData.shake = Math.max(0, m.userData.shake - dt);
    m.rotation.z = Math.sin(clock * 45) * m.userData.shake * 0.25;
  });
  ponds.forEach((v, p) => {
    const speed = p.fedUntil > Date.now() ? 1.2 : 0.35;
    v.fish.forEach(({ mesh }, n) => {
      const a = clock * speed + n * 1.05, r = 0.7 + (n % 3) * 0.35;
      mesh.position.set(Math.cos(a) * r, 0.22, Math.sin(a) * r);
      mesh.rotation.y = -a;
    });
    v.marker.rotation.y += dt * 2;
  });
}
