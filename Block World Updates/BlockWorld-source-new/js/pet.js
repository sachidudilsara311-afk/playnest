/* The pet that follows the player around. */
import * as THREE from 'three';
import { box } from './models.js';
import { PET_FIND_SECONDS } from './config.js';
import { state, save } from './state.js';
import { groundAt } from './building.js';

let scene, pet = null, kind = null, clock = 0, search = 0, joy = 0;

export function initPet(s) { scene = s; }

function model(type) {
  const g = new THREE.Group(), tail = new THREE.Group(), legs = [];
  const coat = { dog: 0xc98a4b, cat: 0xf29a38, rabbit: 0xf4f4f4 }[type];
  const dark = { dog: 0x6e4526, cat: 0xc96f1c, rabbit: 0xffb3c1 }[type];
  box(g, 0.42, 0.36, 0.7, coat, 0, 0.42, 0);
  box(g, 0.42, 0.4, 0.38, coat, 0, 0.72, 0.42);
  for (const x of [-0.11, 0.11]) box(g, 0.07, 0.08, 0.03, 0x16161c, x, 0.78, 0.62);
  box(g, 0.1, 0.07, 0.05, type === 'rabbit' ? 0xff8fa8 : 0x2b1a12, 0, 0.68, 0.63);
  for (const x of [-0.17, 0.17]) {
    if (type === 'rabbit') box(g, 0.1, 0.46, 0.08, dark, x * 0.7, 1.13, 0.36);
    else if (type === 'cat') box(g, 0.12, 0.18, 0.1, dark, x, 0.99, 0.42);
    else box(g, 0.1, 0.3, 0.18, dark, x * 1.45, 0.74, 0.4);
  }
  for (const x of [-0.13, 0.13]) for (const z of [-0.24, 0.24]) legs.push(box(g, 0.11, 0.25, 0.11, coat, x, 0.13, z));
  tail.position.set(0, 0.55, -0.36);
  if (type === 'rabbit') box(tail, 0.18, 0.18, 0.14, 0xffffff, 0, 0, -0.04);
  else box(tail, 0.1, type === 'cat' ? 0.55 : 0.36, 0.1, dark, 0, type === 'cat' ? 0.25 : 0.16, -0.05);
  g.add(tail);
  const heart = box(g, 0.22, 0.22, 0.22, 0xff4d7d, 0, 1.6, 0.2);
  g.userData = { tail, legs, heart };
  return g;
}

export const nearPet = pos => Boolean(pet) && Math.hypot(pos.x - pet.position.x, pos.z - pet.position.z) < 2.2;
export function cuddle() { joy = 2; }

/* Returns the number of coins the pet just dug up, or 0. */
export function updatePet(dt, player) {
  clock += dt;
  if (kind !== state.pets.active) {
    if (pet) scene.remove(pet);
    kind = state.pets.active;
    pet = kind ? model(kind) : null;
    if (pet) { pet.position.set(player.position.x - 1.2, player.position.y, player.position.z + 0.8); scene.add(pet); }
  }
  if (!pet) return 0;
  const p = player.position, q = pet.position;
  // heel a little behind and to one side
  const a = player.rotation.y + Math.PI * 0.58;
  const goal = { x: p.x + Math.sin(a) * 1.7, z: p.z + Math.cos(a) * 1.7 };
  let dx = goal.x - q.x, dz = goal.z - q.z, d = Math.hypot(dx, dz);
  if (d > 12) { q.set(goal.x, p.y, goal.z); d = 0; }
  const moving = d > 0.35;
  if (moving) {
    const step = Math.min(d, Math.min(9, 2 + d * 2.5) * dt);
    q.x += dx / d * step; q.z += dz / d * step;
    pet.rotation.y = Math.atan2(dx, dz);
  } else pet.rotation.y = Math.atan2(p.x - q.x, p.z - q.z);
  const hop = moving ? Math.abs(Math.sin(clock * (kind === 'rabbit' ? 9 : 13))) * (kind === 'rabbit' ? 0.4 : 0.1) : joy > 0 ? Math.abs(Math.sin(clock * 10)) * 0.35 : 0;
  q.y = groundAt(q.x, q.z, p.y) + hop;
  const { tail, legs, heart } = pet.userData;
  legs.forEach((leg, i) => { leg.rotation.x = moving ? Math.sin(clock * 14 + (i % 3 ? Math.PI : 0)) * 0.6 : 0; });
  tail.rotation.z = Math.sin(clock * (joy > 0 ? 18 : 5)) * 0.5;
  joy = Math.max(0, joy - dt);
  heart.visible = joy > 0;
  heart.rotation.y = clock * 3;

  search += dt;
  if (search < PET_FIND_SECONDS) return 0;
  search = 0;
  const coins = 10 + Math.floor(Math.random() * 21);
  state.coins += coins; joy = 2; save();
  return coins;
}
