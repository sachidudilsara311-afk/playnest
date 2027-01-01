/* Game clock, sky and lights. One game day lasts state.dayMinutes real minutes. */
import * as THREE from 'three';
import { boxGeo, glow } from './models.js';
import { state } from './state.js';

/* hour, sky, ambient light colour, ambient strength, sun colour, sun strength */
const KEYS = [
  [0,    0x0d1a3d, 0x9fb6ff, 1.0, 0x8fa8ff, 0.35],
  [5,    0x0d1a3d, 0x9fb6ff, 1.0, 0x8fa8ff, 0.35],
  [6.5,  0xf7a98a, 0xffe2cf, 1.4, 0xffb070, 0.9],
  [9,    0x8fd3ff, 0xffffff, 1.9, 0xfff2d0, 1.5],
  [15,   0x9ad8ff, 0xffffff, 1.9, 0xfff2d0, 1.5],
  [17.5, 0xffc27a, 0xffedd6, 1.6, 0xffc070, 1.2],
  [18.8, 0xe8697d, 0xffc9c0, 1.3, 0xff8a50, 0.8],
  [20.5, 0x0d1a3d, 0x9fb6ff, 1.0, 0x8fa8ff, 0.35],
  [24,   0x0d1a3d, 0x9fb6ff, 1.0, 0x8fa8ff, 0.35],
];
const mix = (a, b, t) => [16, 8, 0].reduce((out, shift) =>
  out | (Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t) << shift), 0);

export function createSky(scene, lights) {
  const stars = new THREE.InstancedMesh(boxGeo(0.22, 0.22, 0.22), glow(0xffffff), 120);
  const dot = new THREE.Object3D();
  for (let i = 0; i < 120; i++) {
    const around = i * 2.399, up = 0.02 + ((i * 37) % 100) / 100 * 0.4, r = 62;
    dot.position.set(Math.cos(around) * Math.cos(up) * r, Math.sin(up) * r - 1, Math.sin(around) * Math.cos(up) * r);
    const s = 0.6 + (i % 4) * 0.3;
    dot.scale.set(s, s, s);
    dot.updateMatrix();
    stars.setMatrixAt(i, dot.matrix);
  }
  stars.frustumCulled = false;
  scene.add(stars);

  return function update(dt, pos, under) {
    state.clock += dt * 1440 / (state.dayMinutes * 60);
    if (state.clock >= 1440) { state.clock -= 1440; state.day++; }
    const hour = state.clock / 60;
    const n = KEYS.findIndex(k => k[0] > hour), a = KEYS[n - 1], b = KEYS[n], t = (hour - a[0]) / (b[0] - a[0]);
    const sky = mix(a[1], b[1], t);
    scene.background.setHex(sky);
    scene.fog.color.setHex(sky);
    lights.ambient.color.setHex(mix(a[2], b[2], t));
    lights.ambient.intensity = a[3] + (b[3] - a[3]) * t;
    lights.sun.color.setHex(mix(a[4], b[4], t));
    lights.sun.intensity = a[5] + (b[5] - a[5]) * t;
    stars.visible = hour >= 19.5 || hour < 5.5;
    stars.position.set(pos.x, 0, pos.z);
    if (under) {
      // caves have their own dim blue light, day or night
      scene.background.setHex(0x2b2752);
      scene.fog.color.setHex(0x2b2752);
      lights.ambient.color.setHex(0xf0efff);
      lights.ambient.intensity = 2.5;
      lights.sun.color.setHex(0xffffff);
      lights.sun.intensity = 1.5;
      stars.visible = false;
    }
  };
}

export function clockText() {
  const h = Math.floor(state.clock / 60), m = Math.floor(state.clock % 60 / 10) * 10;
  const part = h < 5 || h >= 20 ? 'Night' : h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : h < 18.5 ? 'Evening' : 'Sunset';
  return `Day ${state.day} · ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} ${part}`;
}
