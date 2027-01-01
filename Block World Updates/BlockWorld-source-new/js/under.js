/* The underground world and the two hidden ways into it. Rules live in state.js. */
import * as THREE from 'three';
import { box, block, glow, mat } from './models.js';
import { UNDER as U, ENTRANCE as E, WELL, FINDS } from './config.js';
import { state, nodeReady, gather, hitRock, openChest, takeRune, openVault, discover, gateOpen } from './state.js';
import { fadeWalls } from './village.js';

export const underColliders = [];
const walls = [], nodes = [], chests = [], runes = [], slimes = [], bats = [], solids = [];
let scene, world, rock, hole, vaultDoor, clock = 0;

export const isUnder = pos => pos.x > 200;
const solid = (x, z, w, d) => ({ x1: x - w / 2, x2: x + w / 2, z1: z - d / 2, z2: z + d / 2, h: 99 });

/* positions below are relative to the middle of the underground */
const WALLS = [
  [0, -30, 62, 2], [0, 30, 62, 2], [-30, 0, 2, 60], [30, 0, 2, 60],
  [-18.5, 14, 17, 2], [-4.5, 14, 3, 2], [4.5, 14, 3, 2], [18.5, 14, 17, 2], // entry cavern
  [-10, 22, 2, 16], [10, 22, 2, 16],
  [-10, -14, 2, 32], [-10, 11, 2, 6],     // west gap at z 2..8
  [10, -16, 2, 28], [10, 9, 2, 10],       // east gap at z -2..4
  [-6, -8, 8, 2], [6, -8, 8, 2],          // north gap into the crystal tunnels
  [-4, -18, 2, 10], [4, -15, 2, 12], [0, -23, 10, 2],
  [15, -18, 8, 2], [27, -18, 6, 2], [18, -24, 2, 12], // vault
];
const AREAS = [
  { name: 'Mushroom forest', test: (x, z) => x < -11 && z < 14 },
  { name: 'Crystal tunnels', test: (x, z) => Math.abs(x) < 9 && z < -9 },
  { name: 'Old ruins', test: (x, z) => x > 11 && z < 14 },
];
/* [find, x, z, hits, seconds to return] */
const NODES = [
  ['stone', -5, 4, 2, 40], ['stone', 6, 9, 2, 40], ['copper', -7, -3, 3, 90], ['copper', 7, -4, 3, 90], ['copper', 22, 24, 3, 90],
  ['silver', -7, -13, 4, 150], ['silver', 7, -26, 4, 150], ['crystal', 0, -27, 6, 300], ['crystal', -7, -27, 6, 300],
  ['gold', 26, 8, 5, 240], ['gold', 14, -13, 5, 240], ['silver', -22, 24, 4, 150],
  ['glowcap', -15, 9, 1, 60], ['glowcap', -20, 2, 1, 60], ['glowcap', -25, 10, 1, 60], ['glowcap', -18, -9, 1, 60], ['glowcap', -26, -15, 1, 60],
  ['moonflower', -22, -22, 1, 200], ['moonflower', -14, -26, 1, 200],
];
const CHESTS = [[-26, -26, 250], [7, -20, 400], [26, -8, 600]];
const RUNES = [[-27, -5], [0, -20.5], [25, 11]];
const RUNE_COLORS = [0x6dffb0, 0x7df3ff, 0xff9a50];

export function initUnder(s) {
  scene = s;
  world = new THREE.Group();
  world.position.set(U.x, 0, U.z);
  scene.add(world);
  box(world, 62, 0.2, 62, 0x7a72a6, 0, -0.1, 0);
  WALLS.forEach(([x, z, w, d], i) => {
    // wall blocks are kept in scene coordinates so the fading test matches the player
    block(world, walls, w, 3.0, d, i % 2 ? 0xb3a6d9 : 0xa597cc, x, 1.5, z);
    // a pale rim makes every wall edge easy to see
    block(world, walls, w + 0.04, 0.22, d + 0.04, 0xf1e9ff, x, 3.11, z);
    for (const part of walls.slice(-2)) part.bounds = [U.x + x - w / 2, 0, U.z + z - d / 2, U.x + x + w / 2, 3.22, U.z + z + d / 2];
    solids.push(solid(U.x + x, U.z + z, w, d));
  });

  const shine = (parent, w, h, d, color, x, y, z) => { const m = box(parent, w, h, d, color, x, y, z); m.material = glow(color); return m; };

  // exit ladder
  for (const x of [-0.5, 0.5]) box(world, 0.15, 4, 0.15, 0x8a5a33, x, 2, 28.4);
  for (let y = 0.4; y < 4; y += 0.5) box(world, 1, 0.1, 0.12, 0x8a5a33, 0, y, 28.4);
  shine(world, 1.6, 0.08, 1.6, 0xfff176, 0, 0.06, 27.6);
  // stone tablet with the only clue to the vault
  box(world, 1.6, 2, 0.3, 0x8d8aa3, 5, 1, 17);
  for (let i = 0; i < 3; i++) shine(world, 0.25, 0.25, 0.05, RUNE_COLORS[i], 4.6 + i * 0.4, 1.4, 17.18);
  solids.push(solid(U.x + 5, U.z + 17, 1.6, 0.5));

  // giant mushrooms make the underground forest
  [[-15, 4, 0xe4544b], [-23, 6, 0x9a6bff], [-19, -4, 0x35c9d9], [-27, 3, 0xff8ac2], [-14, -15, 0x9a6bff], [-23, -13, 0xe4544b], [-18, -19, 0x35c9d9], [-27, -21, 0xff8ac2], [-13, -3, 0x35c9d9]]
    .forEach(([x, z, color], i) => {
      const h = 2.4 + (i % 3) * 0.7;
      box(world, 0.6, h, 0.6, 0xe8dcc8, x, h / 2, z);
      shine(world, 2.4, 0.5, 2.4, color, x, h + 0.25, z);
      box(world, 1.4, 0.4, 1.4, color, x, h + 0.7, z);
      solids.push(solid(U.x + x, U.z + z, 0.6, 0.6));
    });
  // crystal clusters light the tunnels
  [[-8.5, -11], [8.5, -12], [-8.5, -22], [8.5, -28], [-2, -13], [2, -25.5], [-8.5, -28.5], [2.5, -10]].forEach(([x, z], i) => {
    const color = i % 2 ? 0x7df3ff : 0xcbb6ff;
    shine(world, 0.35, 1.4, 0.35, color, x, 0.7, z); shine(world, 0.25, 0.8, 0.25, color, x + 0.4, 0.4, z + 0.2);
  });
  // broken pillars and a statue in the ruins
  [[15, 8], [21, 8], [15, -2], [21, -2], [15, -10], [21, -10]].forEach(([x, z], i) => {
    const h = 1.2 + (i % 3);
    box(world, 1.2, h, 1.2, 0xbdb6a3, x, h / 2, z); box(world, 1.5, 0.3, 1.5, 0xd6cfba, x, h + 0.15, z);
    solids.push(solid(U.x + x, U.z + z, 1.2, 1.2));
  });
  box(world, 2.4, 0.8, 2.4, 0x9c96a8, 18, 0.4, 3); box(world, 1, 2, 0.8, 0xbdb6a3, 18, 1.8, 3); box(world, 0.8, 0.8, 0.8, 0xbdb6a3, 18, 3.2, 3);
  solids.push(solid(U.x + 18, U.z + 3, 2.4, 2.4));

  NODES.forEach(([find, x, z, hits, regrow], n) => {
    const g = new THREE.Group(), color = FINDS[find].color;
    g.position.set(x, 0, z);
    const plant = hits === 1;
    if (plant) {
      box(g, 0.14, 0.5, 0.14, 0x4f8f6a, 0, 0.25, 0);
      shine(g, find === 'moonflower' ? 0.6 : 0.5, 0.25, find === 'moonflower' ? 0.6 : 0.5, color, 0, 0.62, 0);
      shine(g, 0.25, 0.2, 0.25, color, 0.35, 0.3, 0.2);
    } else {
      box(g, 1.2, 0.9, 1.1, 0x6f6884, 0, 0.45, 0);
      for (const [a, b, c] of [[-0.3, 0.95, 0.1], [0.3, 0.8, 0.45], [0.55, 0.5, -0.2], [-0.5, 0.4, 0.5]]) shine(g, 0.3, 0.3, 0.3, color, a, b, c);
    }
    world.add(g);
    nodes.push({ id: 'n' + n, find, hits, regrow, plant, mesh: g, x: U.x + x, z: U.z + z });
  });

  CHESTS.forEach(([x, z, coins], n) => {
    box(world, 1.1, 0.6, 0.8, 0x8a5a33, x, 0.3, z);
    const lid = box(world, 1.16, 0.3, 0.86, 0xb57a43, x, 0.75, z);
    shine(world, 0.2, 0.25, 0.05, 0xffd23f, x, 0.5, z + 0.43);
    chests.push({ n, coins, lid, x: U.x + x, z: U.z + z });
    solids.push(solid(U.x + x, U.z + z, 1.1, 0.8));
  });
  RUNES.forEach(([x, z], n) => {
    box(world, 0.8, 0.5, 0.8, 0x8d8aa3, x, 0.25, z);
    runes.push({ n, x: U.x + x, z: U.z + z, mesh: shine(world, 0.45, 0.6, 0.45, RUNE_COLORS[n], x, 0.9, z) });
  });

  // the sealed vault and what waits inside
  vaultDoor = box(world, 4.2, 3.2, 1.2, 0x7b6a3a, 21.5, 1.6, -18);
  for (let i = 0; i < 3; i++) shine(vaultDoor, 0.4, 0.4, 0.1, RUNE_COLORS[i], -1 + i, 0.2, 0.62);
  box(world, 1.2, 1, 1.2, 0x9c96a8, 24, 0.5, -26);
  shine(world, 0.7, 1.1, 0.5, 0xffb300, 24, 1.55, -26);

  for (const [x, z] of [[-17, 7], [-21, -17], [7, -12], [16, 5]]) {
    const g = new THREE.Group();
    shine(g, 0.9, 0.6, 0.9, 0x8cff66, 0, 0.3, 0);
    for (const s2 of [-0.2, 0.2]) box(g, 0.14, 0.16, 0.05, 0x14301a, s2, 0.38, 0.46);
    world.add(g);
    slimes.push({ id: 's' + slimes.length, mesh: g, home: [x, z] });
  }
  for (let i = 0; i < 5; i++) {
    const g = new THREE.Group();
    box(g, 0.25, 0.2, 0.3, 0x241c33);
    const wings = [-0.3, 0.3].map(x => box(g, 0.45, 0.04, 0.24, 0x3b2d52, x, 0, 0));
    world.add(g);
    bats.push({ mesh: g, wings, i });
  }

  // surface entrance: a cracked boulder ringed by old stones, in the far corner
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    box(scene, 0.6, 1 + (i % 3) * 0.4, 0.6, 0x8d93a1, E.x + Math.cos(a) * 3.2, 0.5, E.z + Math.sin(a) * 3.2);
  }
  rock = new THREE.Group();
  rock.position.set(E.x, 0, E.z);
  box(rock, 2.4, 1.5, 2.2, 0x777d8c, 0, 0.75, 0); box(rock, 1.5, 0.6, 1.4, 0x868c9b, 0.2, 1.8, 0);
  box(rock, 0.1, 1.2, 0.05, 0x22252e, -0.2, 0.8, 1.12); box(rock, 0.6, 0.1, 0.05, 0x22252e, 0.05, 1.0, 1.12);
  scene.add(rock);
  hole = new THREE.Group();
  hole.position.set(E.x, 0, E.z);
  box(hole, 2, 0.1, 2, 0x0b0a1c, 0, 0.08, 0);
  for (const s2 of [-1.15, 1.15]) { box(hole, 0.35, 0.4, 2.6, 0x777d8c, s2, 0.2, 0); box(hole, 2, 0.4, 0.35, 0x777d8c, 0, 0.2, s2); }
  scene.add(hole);
}

const near = (pos, x, z, r = 1.9) => Math.hypot(pos.x - x, pos.z - z) < r;

/*
 * What the player can do here: { info, button: 'action'|'interact', label, run() }.
 * run returns a message to show, or { text, go } to move somewhere else.
 */
export function spotAt(pos, surface) {
  const u = state.under;
  if (!isUnder(pos)) {
    if (near(pos, E.x, E.z, 2.8)) {
      if (!u.open) return {
        info: state.tools.pickaxe ? 'A cracked boulder. Break it' : 'A cracked boulder. A pickaxe could break it', button: 'action', label: 'Break',
        run() { const open = hitRock(); if (open === null) return 'You need a pickaxe'; return open ? 'There is a way down!' : 'The crack grows. Hit again'; },
      };
      return { info: 'A dark hole goes down', button: 'interact', label: 'Climb down', run: () => enter('rock') };
    }
    if (gateOpen() && near(pos, WELL.x, WELL.z, 2.4))
      return { info: 'The old well has a ladder inside', button: 'interact', label: 'Climb down', run: () => enter('well') };
    return null;
  }
  if (near(pos, U.x, U.z + 27.6, 2))
    return { info: 'The ladder back to the surface', button: 'interact', label: 'Climb up', run: () => ({ text: 'Fresh air again', go: u.from === 'well' ? { x: WELL.x, z: WELL.z + 2.2 } : { x: E.x + 2.4, z: E.z } }) };
  if (near(pos, U.x + 5, U.z + 17, 2))
    return { info: '"Three lights sleep below: among the tall caps, past the shining stone, beside fallen kings."', button: 'interact', label: 'Read', run: () => `Runes found: ${u.runes.length} of 3` };
  const rune = runes.find(r => !u.runes.includes(r.n) && near(pos, r.x, r.z));
  if (rune) return { info: 'A glowing rune stone', button: 'interact', label: 'Take', run() { takeRune(rune.n); return `Rune ${state.under.runes.length} of 3`; } };
  const chest = chests.find(c => !u.chests.includes(c.n) && near(pos, c.x, c.z));
  if (chest) return { info: 'A forgotten chest', button: 'interact', label: 'Open', run() { openChest(chest.n, chest.coins); return `Treasure! +${chest.coins} coins`; } };
  if (!u.vault && near(pos, U.x + 21.5, U.z - 18, 3))
    return { info: u.runes.length < 3 ? `A sealed door with three empty marks (${u.runes.length}/3)` : 'The runes are glowing', button: 'interact', label: 'Open',
      run: () => openVault() ? 'The vault opens! Golden idol, 1500 coins, and ore now doubles' : 'It will not move yet' };
  const node = nodes.find(n => nodeReady(n.id) && near(pos, n.x, n.z));
  if (node) {
    const name = FINDS[node.find].name;
    return {
      info: node.plant ? name : state.tools.pickaxe ? `${name} rock` : `${name} rock. You need a pickaxe`, button: 'action', label: node.plant ? 'Pick' : 'Mine', swing: !node.plant && state.tools.pickaxe, x: node.x, z: node.z,
      run() {
        const result = gather(node.id, node.find, node.hits, node.regrow, node.plant ? 6 : 8, !node.plant);
        if (!result) return 'You need a pickaxe (Shop, Farm tab)';
        return result.done ? `+${result.amount} ${name}` : `${result.left} more hits`;
      },
    };
  }
  const slime = slimes.find(s => nodeReady(s.id) && near(pos, U.x + s.mesh.position.x, U.z + s.mesh.position.z));
  if (slime) return { info: 'A friendly cave slime', button: 'action', label: 'Collect', run() { gather(slime.id, 'gel', 1, 90, 8, false); return '+1 Slime gel'; } };
  return null;
}

function enter(from) {
  state.under.from = from;
  return { text: discover('Underground') ? 'You found the underground world' : 'Down you go', go: { x: U.x, z: U.z + 25 } };
}

/* returns the name of a newly discovered area, if any */
export function updateUnder(dt, pos, eye) {
  clock += dt;
  rock.visible = !state.under.open;
  hole.visible = state.under.open;
  underColliders.length = 0;
  if (!state.under.open) underColliders.push(solid(E.x, E.z, 2.4, 2.2));
  world.visible = isUnder(pos);
  if (!world.visible) return null;
  underColliders.push(...solids);
  if (!state.under.vault) underColliders.push(solid(U.x + 21.5, U.z - 18, 4.2, 1.2));
  vaultDoor.visible = !state.under.vault;
  fadeWalls(walls, pos, eye);
  for (const n of nodes) {
    n.mesh.visible = nodeReady(n.id);
    if (n.mesh.visible && !n.plant) underColliders.push(solid(n.x, n.z, 1.1, 1.0));
  }
  for (const c of chests) c.lid.position.y = state.under.chests.includes(c.n) ? 1.15 : 0.75;
  for (const r of runes) {
    r.mesh.visible = !state.under.runes.includes(r.n);
    r.mesh.rotation.y = clock;
    r.mesh.position.y = 0.95 + Math.sin(clock * 2 + r.n) * 0.12;
  }
  slimes.forEach(({ mesh, home, id }, i) => {
    mesh.visible = nodeReady(id);
    const a = clock * 0.35 + i * 2;
    mesh.position.set(home[0] + Math.cos(a) * 2, Math.abs(Math.sin(clock * 3 + i)) * 0.35, home[1] + Math.sin(a) * 2);
    mesh.rotation.y = -a;
  });
  bats.forEach(({ mesh, wings, i }) => {
    const a = clock * (0.5 + i * 0.08) + i * 1.3;
    mesh.position.set(Math.cos(a) * (6 + i * 3), 4 + Math.sin(clock * 2 + i) * 0.4, Math.sin(a) * (6 + i * 3));
    wings[0].rotation.z = Math.sin(clock * 14 + i) * 0.6;
    wings[1].rotation.z = -wings[0].rotation.z;
  });
  const area = AREAS.find(a => a.test(pos.x - U.x, pos.z - U.z));
  return area && discover(area.name) ? area.name : null;
}
