/* Visuals for crops and animals; the rules live in state.js. */
import { crop, animal, box } from './models.js';
import { CROPS, PLOTS, PEN } from './config.js';
import { state, cropStatus, animalLeft, plotOwned } from './state.js';

const crops = [], herd = [];
let scene, soils;

export function initFarm(s, soilMeshes) {
  scene = s; soils = soilMeshes;
  crops.forEach(c => c && scene.remove(c.group, c.marker));
  herd.forEach(h => scene.remove(h.mesh));
  crops.length = herd.length = 0;
}

const random = (a, b) => a + Math.random() * (b - a);
const spot = () => ({ x: random(PEN.x1 + 2, PEN.x2 - 2), z: random(PEN.z1 + 2, PEN.z2 - 5) });

export function updateFarm(dt, time, soilColors) {
  PLOTS.forEach((p, i) => {
    const s = cropStatus(i);
    if (!plotOwned(i)) return;
    let c = crops[i];
    if (c && (s.stage === 'empty' || c.type !== s.crop)) { scene.remove(c.group, c.marker); c = crops[i] = null; }
    if (!c && s.stage !== 'empty') {
      const def = CROPS[s.crop];
      const group = crop(s.crop, def.color, def.height);
      group.position.set(p.x, 0.15, p.z);
      const marker = box(scene, 0.34, 0.34, 0.34, 0xffc93c, p.x, 2.6, p.z);
      scene.add(group);
      c = crops[i] = { type: s.crop, group, marker };
    }
    soils[i].material = soilColors[s.stage === 'growing' || s.stage === 'ready' ? 1 : 0];
    if (c) {
      const g = 0.25 + 0.75 * s.progress;
      c.group.scale.set(g, g, g);
      c.marker.visible = s.stage === 'ready';
      c.marker.rotation.y = time * 2;
      c.marker.position.y = 2.5 + Math.sin(time * 3) * 0.15;
    }
  });

  state.animals.forEach((a, i) => {
    let h = herd[i];
    if (!h) {
      const mesh = animal(a.type), start = spot();
      mesh.position.set(start.x, 0, start.z);
      scene.add(mesh);
      h = herd[i] = { mesh, goal: spot(), wait: random(0, 3), phase: 0 };
    }
    const { mesh } = h, { legs, head, marker } = mesh.userData;
    const dx = h.goal.x - mesh.position.x, dz = h.goal.z - mesh.position.z, dist = Math.hypot(dx, dz);
    let swing = 0;
    if (h.wait > 0) h.wait -= dt;
    else if (dist < 0.2) { h.goal = spot(); h.wait = random(1.5, 5); }
    else {
      mesh.position.x += dx / dist * dt;
      mesh.position.z += dz / dist * dt;
      mesh.rotation.y = Math.atan2(dx, dz);
      h.phase += dt * 8;
      swing = Math.sin(h.phase) * 0.5;
    }
    legs.forEach((l, n) => { l.rotation.x = (n % 3 ? -1 : 1) * swing; });
    head.rotation.x = h.wait > 0 ? Math.max(0, Math.sin(time * 2 + i)) * 0.35 : 0;
    marker.visible = animalLeft(i) === 0;
    marker.rotation.y = time * 2;
  });
}

export const animalPosition = i => herd[i]?.mesh.position;
