import * as THREE from 'three';
import { character, box } from './models.js';
import { state } from './state.js';
import { colliders } from './world.js';
import { input, moveVector } from './controls.js';
import { groundAt } from './building.js';

const RADIUS = 0.35, GRAVITY = 24, JUMP = 9;
const inside = (c, x, z) => x > c.x1 - RADIUS && x < c.x2 + RADIUS && z > c.z1 - RADIUS && z < c.z2 + RADIUS;

export function createPlayer(scene, start) {
  const mesh = character(0x2479e8, 0x2fae55);
  mesh.position.set(start.x, start.y || 0, start.z);
  scene.add(mesh);
  const shadow = box(scene, 0.7, 0.02, 0.7, 0x3d7a34, start.x, 0.19, start.z);
  let vy = 0, phase = 0, grounded = true;

  function update(dt, ...extra) {
    const p = mesh.position, v = moveVector();
    const power = Math.hypot(v.x, v.y);
    if (power > 0.08) {
      const running = power > 0.85 && state.energy > 0;
      if (running) state.energy = Math.max(0, state.energy - dt * 0.6);
      const speed = running ? 7.5 : 4;
      const s = Math.sin(input.yaw), c = Math.cos(input.yaw);
      const dx = (v.x * c + v.y * s) / power, dz = (-v.x * s + v.y * c) / power;
      const blocked = (x, z) => [colliders, ...extra].some(list => list.some(o => p.y < o.h - 0.25 && p.y + 1.9 > (o.y0 || 0) && inside(o, x, z) && !inside(o, p.x, p.z)));
      const under = p.x > 200;
      const nx = Math.max(under ? 270 : -40, Math.min(under ? 330 : 40, p.x + dx * speed * dt));
      if (!blocked(nx, p.z)) p.x = nx;
      const nz = Math.max(-64, Math.min(40, p.z + dz * speed * dt));
      if (!blocked(p.x, nz)) p.z = nz;
      const turn = Math.atan2(dx, dz) - mesh.rotation.y;
      mesh.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 14);
      phase += dt * speed * 2;
    } else state.energy = Math.min(100, state.energy + dt * 0.4);
    if (input.jump && grounded) { vy = JUMP; grounded = false; }
    input.jump = false;
    vy -= GRAVITY * dt;
    let y = p.y + vy * dt;
    const ground = groundAt(p.x, p.z, p.y);
    // stay on the surface when walking down stairs, fall when stepping off a ledge
    if (vy <= 0 && (y <= ground || (grounded && p.y - ground < 0.6))) { y = ground; vy = 0; grounded = true; }
    else grounded = false;
    p.y = y;

    const swing = power > 0.08 ? Math.sin(phase) * (power > 0.85 ? 1.0 : 0.55) : 0;
    const air = !grounded;
    const [l1, l2] = mesh.userData.legs, [a1, a2] = mesh.userData.arms;
    l1.rotation.x = air ? 0.5 : swing; l2.rotation.x = air ? -0.3 : -swing;
    a1.rotation.x = air ? -2.6 : -swing; a2.rotation.x = air ? -2.6 : swing;
    shadow.position.x = p.x; shadow.position.z = p.z;
    shadow.position.y = groundAt(p.x, p.z, p.y) + 0.19;
  }
  // axe in the right hand, shown while chopping
  const axe = new THREE.Group();
  box(axe, 0.12, 0.9, 0.12, 0x7a4a26, 0, -1.2, 0.2);
  box(axe, 0.14, 0.3, 0.45, 0xb9c4d6, 0, -1.55, 0.35);
  axe.visible = false;
  mesh.userData.arms[1].add(axe);
  let swingTime = 0;
  function chopSwing(x, z) { swingTime = 0.45; mesh.rotation.y = Math.atan2(x - mesh.position.x, z - mesh.position.z); }
  function animateAxe(dt) {
    axe.visible = swingTime > 0;
    if (swingTime <= 0) return;
    swingTime -= dt;
    mesh.userData.arms[1].rotation.x = -2.4 * Math.sin(Math.max(0, swingTime) / 0.45 * Math.PI);
  }
  return { mesh, update, chopSwing, animateAxe, busy: () => swingTime > 0 || !grounded };
}
