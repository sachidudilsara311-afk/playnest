import * as THREE from 'three';
import { box, boxGeo, mat, character } from './models.js';
import { BUILD_AREA as B, MARKET, PEN, PLOTS, LAND } from './config.js';

/* Colliders are boxes on the ground plane; h is the height a jump must clear. */
export const colliders = [];
const solid = (x, z, w, d, h = 99) => colliders.push({ x1: x - w / 2, x2: x + w / 2, z1: z - d / 2, z2: z + d / 2, h });

export function createWorld(scene) {
  scene.background = new THREE.Color(0x8fd3ff);
  scene.fog = new THREE.Fog(0x8fd3ff, 40, 80);
  const ambient = new THREE.HemisphereLight(0xffffff, 0x7fae5a, 1.9);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight(0xfff2d0, 1.5);
  sun.position.set(10, 20, 8);
  scene.add(sun);

  const flat = (x, z, w, d, color, top) => box(scene, w, 0.2, d, color, x, top - 0.1, z);
  flat(0, -12, 84, 108, 0x66c653, 0);
  // river, banks and bridge
  flat(0, -23.5, 84, 6.4, 0xe6cf8f, 0.01);
  flat(0, -23.5, 84, 5, 0x3aa8f0, 0.03);
  flat(0, -23.5, 4, 6.8, 0xb57a43, 0.16);
  for (const x of [-2, 2]) box(scene, 0.25, 0.7, 6.8, 0x7a4a26, x, 0.5, -23.5);
  solid(-22, -23.5, 40, 5); solid(22, -23.5, 40, 5);
  // roads
  flat(0, 0, 3.4, 82, 0xcdb48a, 0.04);
  flat(0, 2.5, 52, 2.6, 0xcdb48a, 0.05);

  // farm plots
  flat(-13.1, -3.4, 12, 9.4, 0x9a7446, 0.06);
  const soils = PLOTS.map(p => box(scene, 2.2, 0.14, 2.2, 0x8a5a33, p.x, 0.08, p.z));

  // animal pen with a gate on the north side
  flat((PEN.x1 + PEN.x2) / 2, (PEN.z1 + PEN.z2) / 2, PEN.x2 - PEN.x1, PEN.z2 - PEN.z1, 0x93cf5c, 0.03);
  const fence = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2 - x1, z2 - z1), alongX = z1 === z2, cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
    for (const y of [0.45, 0.9]) box(scene, alongX ? len : 0.12, 0.14, alongX ? 0.12 : len, 0xd9a56a, cx, y, cz);
    for (let i = 0, n = Math.ceil(len / 2); i <= n; i++) box(scene, 0.24, 1.15, 0.24, 0x9a6635, x1 + (x2 - x1) * i / n, 0.57, z1 + (z2 - z1) * i / n);
    solid(cx, cz, alongX ? len : 0.3, alongX ? 0.3 : len, 1.2);
  };
  fence(PEN.x1, PEN.z1, PEN.gate1, PEN.z1); fence(PEN.gate2, PEN.z1, PEN.x2, PEN.z1);
  fence(PEN.x1, PEN.z2, PEN.x2, PEN.z2); fence(PEN.x1, PEN.z1, PEN.x1, PEN.z2); fence(PEN.x2, PEN.z1, PEN.x2, PEN.z2);
  box(scene, 2.4, 1.6, 2, 0xd9534f, -21.5, 0.8, 21.5); box(scene, 2.8, 0.4, 2.4, 0x7a2e2a, -21.5, 1.8, 21.5);
  solid(-21.5, 21.5, 2.4, 2);

  // building area, redrawn when more land is bought
  const lot = new THREE.Group(), grid = new THREE.Group();
  scene.add(lot, grid);
  grid.visible = false;
  function setLand(level) {
    const cells = LAND[level].cells, size = cells * B.size, cx = B.x + size / 2, cz = B.z + size / 2;
    lot.remove(...lot.children);
    grid.remove(...grid.children);
    box(lot, size, 0.2, size, 0xd9e8b0, cx, -0.05, cz);
    for (let i = 0; i <= cells; i++) {
      box(grid, 0.05, 0.02, size, 0xffffff, B.x + i * B.size, 0.07, cz);
      box(grid, size, 0.02, 0.05, 0xffffff, cx, 0.07, B.z + i * B.size);
    }
    for (const x of [B.x, B.x + size]) for (const z of [B.z, B.z + size]) box(lot, 0.4, 0.7, 0.4, 0xffc93c, x, 0.35, z);
  }

  // market stall and shopkeeper
  const stall = new THREE.Group();
  stall.position.set(MARKET.x, 0, MARKET.z);
  scene.add(stall);
  flat(MARKET.x, MARKET.z + 1, 9, 7, 0xb9c4d6, 0.06);
  box(stall, 5, 1.0, 1.1, 0xb57a43, 0, 0.5, 0);
  for (const x of [-2.4, 2.4]) for (const z of [-2, 0.4]) box(stall, 0.25, 3.4, 0.25, 0x7a4a26, x, 1.7, z);
  for (let i = 0; i < 6; i++) box(stall, 0.95, 0.25, 3.2, i % 2 ? 0xffffff : 0xe4544b, -2.4 + i * 0.96, 3.5, -0.8);
  [0xf2c94c, 0xf2801f, 0xe53935, 0xffe14d, 0xfff1d0].forEach((c, i) => box(stall, 0.55, 0.35, 0.55, c, -1.8 + i * 0.9, 1.18, 0.1));
  const keeper = character(0x8e5bd9, 0x394867);
  keeper.position.set(0, 0, -1.1);
  stall.add(keeper);
  solid(MARKET.x, MARKET.z - 0.6, 5.2, 2.4);

  decorate(scene);
  return { soils, grid, keeper, setLand, lights: { ambient, sun } };
}

function instanced(scene, geo, color, list) {
  const mesh = new THREE.InstancedMesh(geo, mat(color), list.length);
  const o = new THREE.Object3D();
  list.forEach(([x, y, z, s = 1], i) => {
    o.position.set(x, y, z); o.scale.set(s, s, s); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
  });
  scene.add(mesh);
}

let busy;
function decorate(scene) {
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  busy = (x, z) => Math.abs(x) < 3.5 || Math.abs(z - 2.5) < 3 || (z < -19 && z > -28) ||
    (x > -35 && x < -4 && z > -17 && z < 27) || (x > 3 && x < 37 && z > 3 && z < 37) || (x > 4 && x < 19 && z > -17 && z < -3);
  for (const color of [0xff5fa2, 0xffe14d, 0xffffff]) {
    const list = [];
    while (list.length < 40) { const x = rand() * 70 - 35, z = rand() * 70 - 35; if (!busy(x, z)) list.push([x, 0.15, z]); }
    instanced(scene, boxGeo(0.24, 0.3, 0.24), color, list);
  }
  for (let i = 0; i < 12; i++) {
    const x = -44 + i * 8;
    box(scene, 9, 5 + (i % 3) * 2, 5, i % 2 ? 0x55ad49 : 0x4a9e42, x, 2, -68);
  }
}

/* Starting positions of the wild trees, and whether open grass at a point is free to use. */
export function wildTrees() {
  let seed = 11;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const list = [], kinds = ['oak', 'pine', 'birch'];
  for (let tries = 0; list.length < 40 && tries < 2000; tries++) {
    const x = Math.round((rand() * 74 - 37) * 10) / 10, z = Math.round((rand() * 74 - 37) * 10) / 10;
    if (!busy(x, z) && list.every(t => Math.hypot(t.x - x, t.z - z) > 3.5)) list.push({ kind: kinds[list.length % 3], x, z, at: 0 });
  }
  return list;
}
export const openGround = (x, z, r) => Math.abs(x) <= 37 && Math.abs(z) <= 37 &&
  [[0, 0], [-r, -r], [r, -r], [-r, r], [r, r], [r, 0], [-r, 0], [0, r], [0, -r]].every(([a, b]) => !busy(x + a, z + b));
