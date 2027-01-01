import * as THREE from 'three';

const geos = new Map(), mats = new Map();
export function mat(color) {
  if (!mats.has(color)) mats.set(color, new THREE.MeshLambertMaterial({ color }));
  return mats.get(color);
}
/* unlit material, for things that shine at night */
const glows = new Map();
export function glow(color) {
  if (!glows.has(color)) glows.set(color, new THREE.MeshBasicMaterial({ color, fog: false }));
  return glows.get(color);
}
const clear = new Map();
export function fadeMat(color) {
  if (!clear.has(color)) clear.set(color, new THREE.MeshLambertMaterial({ color, transparent: true, opacity: 0.2, depthWrite: false }));
  return clear.get(color);
}
export function boxGeo(w, h, d) {
  const key = `${w},${h},${d}`;
  if (!geos.has(key)) geos.set(key, new THREE.BoxGeometry(w, h, d));
  return geos.get(key);
}
export function box(parent, w, h, d, color, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(boxGeo(w, h, d), mat(color));
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

export function character(shirt, pants) {
  const g = new THREE.Group();
  const skin = 0xffd3a1;
  box(g, 0.9, 1.0, 0.5, shirt, 0, 1.5, 0);
  const head = box(g, 0.7, 0.7, 0.7, skin, 0, 2.38, 0);
  box(head, 0.76, 0.22, 0.76, 0x5a3a22, 0, 0.34, 0);
  box(head, 0.11, 0.14, 0.04, 0x222222, -0.16, 0.04, 0.36);
  box(head, 0.11, 0.14, 0.04, 0x222222, 0.16, 0.04, 0.36);
  box(head, 0.28, 0.07, 0.04, 0x8a3b2b, 0, -0.18, 0.36);
  const limb = (x, y, color, w) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    box(pivot, w, 1.0, 0.42, color, 0, -0.5, 0);
    g.add(pivot);
    return pivot;
  };
  g.scale.set(0.72, 0.72, 0.72);
  g.userData = {
    legs: [limb(-0.23, 1.0, pants, 0.42), limb(0.23, 1.0, pants, 0.42)],
    arms: [limb(-0.63, 2.0, skin, 0.32), limb(0.63, 2.0, skin, 0.32)],
  };
  return g;
}

export function animal(type) {
  const g = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(), legs = [];
  g.add(body);
  const leg = (x, z, h, color, w) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, h, z);
    box(pivot, w, h, w, color, 0, -h / 2, 0);
    g.add(pivot); legs.push(pivot);
  };
  if (type === 'chicken') {
    box(body, 0.55, 0.5, 0.7, 0xffffff, 0, 0.6, 0);
    box(head, 0.35, 0.4, 0.35, 0xffffff);
    box(head, 0.18, 0.1, 0.22, 0xffa000, 0, -0.02, 0.27);
    box(head, 0.1, 0.16, 0.22, 0xe53935, 0, 0.27, 0);
    head.position.set(0, 1.0, 0.38);
    leg(-0.14, 0, 0.36, 0xffa000, 0.1); leg(0.14, 0, 0.36, 0xffa000, 0.1);
  } else {
    const cow = type === 'cow';
    const coat = cow ? 0xffffff : 0xf4f0e6, face = cow ? 0x333333 : 0x4a4038;
    box(body, cow ? 1.0 : 1.05, cow ? 0.85 : 0.95, cow ? 1.6 : 1.3, coat, 0, 1.05, 0);
    if (cow) {
      box(body, 1.04, 0.4, 0.5, 0x333333, 0, 1.2, -0.25);
      box(body, 0.45, 0.2, 0.4, 0xffa8b5, 0, 0.55, -0.35);
    }
    box(head, 0.6, 0.6, 0.55, cow ? coat : face);
    box(head, 0.62, 0.22, 0.12, cow ? 0xffa8b5 : face, 0, -0.18, 0.3);
    box(head, 0.09, 0.09, 0.04, 0x111111, -0.17, 0.08, 0.29);
    box(head, 0.09, 0.09, 0.04, 0x111111, 0.17, 0.08, 0.29);
    box(head, 0.9, 0.14, 0.14, cow ? face : coat, 0, 0.27, 0);
    head.position.set(0, 1.45, cow ? 1.0 : 0.85);
    for (const x of [-0.32, 0.32]) for (const z of [-0.45, 0.45]) leg(x, z, 0.65, face, 0.24);
  }
  g.add(head);
  const marker = box(g, 0.34, 0.34, 0.34, 0xffc93c, 0, 2.4, 0);
  g.userData = { legs, head, marker };
  return g;
}

export function crop(k, color, height) {
  const g = new THREE.Group();
  for (const [x, z] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5], [0, 0]]) {
    box(g, 0.12, height, 0.12, 0x3f9b3a, x, height / 2, z);
    box(g, 0.45, 0.08, 0.16, 0x4caf50, x, height * 0.45, z);
    if (k === 'wheat') box(g, 0.24, 0.4, 0.24, color, x, height, z);
    else if (k === 'carrot') box(g, 0.28, 0.34, 0.28, color, x, 0.17, z);
    else if (k === 'tomato') { box(g, 0.28, 0.28, 0.28, color, x + 0.14, height * 0.75, z); box(g, 0.22, 0.22, 0.22, color, x - 0.14, height * 0.45, z); }
    else box(g, 0.24, 0.55, 0.24, color, x + 0.12, height * 0.75, z);
  }
  return g;
}

/* Pieces are modelled around the cell centre; edge pieces run along local X. */
export function piece(type, paint) {
  const g = new THREE.Group();
  const brick = paint || 0xd9694c, wood = 0xb57a43, dark = 0x7a4a26, glass = 0x9fe3ff;
  if (type === 'floor') box(g, 1.98, 0.12, 1.98, paint || 0xd2a06a, 0, 0.07, 0);
  if (type === 'wall') { box(g, 2.2, 2.6, 0.2, brick, 0, 1.3, 0); box(g, 2.22, 0.12, 0.24, 0xf3e3c3, 0, 2.54, 0); }
  if (type === 'window') {
    box(g, 2.2, 1.0, 0.2, brick, 0, 0.5, 0); box(g, 2.2, 0.6, 0.2, brick, 0, 2.3, 0);
    for (const x of [-0.85, 0.85]) box(g, 0.5, 1.0, 0.2, brick, x, 1.5, 0);
    box(g, 1.2, 1.0, 0.08, glass, 0, 1.5, 0); box(g, 0.08, 1.0, 0.12, 0xffffff, 0, 1.5, 0);
  }
  if (type === 'door') {
    for (const x of [-0.9, 0.9]) box(g, 0.4, 2.6, 0.22, brick, x, 1.3, 0);
    box(g, 1.4, 0.2, 0.22, brick, 0, 2.5, 0);
    const hinge = new THREE.Group();
    hinge.position.set(-0.7, 0, 0);
    box(hinge, 1.4, 2.4, 0.12, paint ? 0x7a4a26 : dark, 0.7, 1.2, 0);
    box(hinge, 0.12, 0.12, 0.24, 0xffc93c, 1.2, 1.1, 0);
    g.add(hinge);
    g.userData.hinge = hinge;
  }
  if (type === 'woodwall') {
    box(g, 2.2, 2.6, 0.18, paint || wood, 0, 1.3, 0);
    for (const x of [-0.7, 0, 0.7]) box(g, 0.08, 2.5, 0.22, dark, x, 1.3, 0);
  }
  if (type === 'glasswall') {
    box(g, 2.1, 2.5, 0.08, glass, 0, 1.3, 0);
    const frame = paint || 0xffffff;
    for (const x of [-1.02, 0, 1.02]) box(g, 0.1, 2.6, 0.18, frame, x, 1.3, 0);
    for (const y of [0.06, 2.54]) box(g, 2.14, 0.12, 0.18, frame, 0, y, 0);
  }
  if (type === 'garage') {
    for (const x of [-0.98, 0.98]) box(g, 0.24, 2.6, 0.24, brick, x, 1.3, 0);
    box(g, 2.2, 0.3, 0.24, brick, 0, 2.45, 0);
    const lift = new THREE.Group();
    for (let i = 0; i < 4; i++) box(lift, 1.72, 0.54, 0.1, i % 2 ? 0xb9c4d6 : 0xd5deea, 0, 0.28 + i * 0.56, 0);
    g.add(lift);
    g.userData.lift = lift;
  }
  if (type === 'stairs') {
    for (let i = 0; i < 8; i++) box(g, 1.6, 0.325 * (i + 1), 0.25, paint || (i % 2 ? wood : 0xc98d52), 0, 0.1625 * (i + 1), -0.875 + i * 0.25);
  }
  if (type === 'bed') {
    // 1.4 wide and 1.96 long: room for one 2-unit-tall sleeper
    box(g, 1.4, 0.36, 1.96, dark, 0, 0.28, 0); box(g, 1.3, 0.22, 1.84, paint || 0x4aa3ef, 0, 0.55, 0);
    box(g, 0.9, 0.16, 0.45, 0xffffff, 0, 0.72, -0.65); box(g, 1.4, 1.05, 0.12, dark, 0, 0.6, -0.93);
  }
  if (type === 'sofa') {
    const c = paint || 0xe4544b;
    box(g, 1.55, 0.3, 0.85, c, 0, 0.42, 0); box(g, 1.55, 0.8, 0.22, c, 0, 0.9, -0.34);
    for (const x of [-0.84, 0.84]) box(g, 0.2, 0.7, 0.85, c, x, 0.5, 0);
  }
  if (type === 'stove') {
    box(g, 1.3, 0.92, 0.85, paint || 0xdfe6ee, 0, 0.47, 0); box(g, 0.9, 0.5, 0.06, 0x333333, 0, 0.45, 0.44);
    for (const x of [-0.32, 0.32]) box(g, 0.4, 0.08, 0.4, 0x222222, x, 0.97, 0);
  }
  if (type === 'shelf') {
    for (const x of [-0.8, 0.8]) box(g, 0.12, 2.0, 0.55, paint || dark, x, 1.0, 0);
    for (const y of [0.2, 0.85, 1.5, 1.95]) box(g, 1.6, 0.1, 0.55, paint || wood, 0, y, 0);
    [0xf2c94c, 0x6fcf6f, 0xe53935].forEach((c, i) => box(g, 0.34, 0.34, 0.34, c, -0.45 + i * 0.45, 0.42 + i * 0.65, 0));
  }
  if (type === 'roof') {
    for (let i = 0; i < 3; i++) box(g, 2.04, 0.22, 2.04 - i * 0.62, paint || (i % 2 ? 0x3567c9 : 0x2a54a8), 0, 2.72 + i * 0.22, 0);
  }
  if (type === 'fence') {
    for (const x of [-0.9, 0, 0.9]) box(g, 0.18, 1.0, 0.18, wood, x, 0.5, 0);
    for (const y of [0.4, 0.8]) box(g, 2.0, 0.12, 0.08, wood, 0, y, 0);
  }
  if (type === 'table') {
    box(g, 1.4, 0.12, 1.1, paint || wood, 0, 0.78, 0);
    for (const x of [-0.55, 0.55]) for (const z of [-0.42, 0.42]) box(g, 0.14, 0.72, 0.14, dark, x, 0.36, z);
    box(g, 0.22, 0.22, 0.22, 0xe53935, 0.2, 0.95, 0);
  }
  if (type === 'lamp') { box(g, 0.5, 0.15, 0.5, 0x444444, 0, 0.15, 0); box(g, 0.12, 1.5, 0.12, 0x444444, 0, 0.9, 0); const bulb = box(g, 0.5, 0.45, 0.5, 0xfff176, 0, 1.85, 0); bulb.material = glow(0xfff176); }
  if (type === 'flower') {
    box(g, 0.9, 0.4, 0.9, 0xc4573f, 0, 0.3, 0);
    [0xff5fa2, 0xffe14d, 0xb06bff, 0xffffff].forEach((c, i) => {
      const x = i % 2 ? 0.22 : -0.22, z = i < 2 ? -0.22 : 0.22;
      box(g, 0.08, 0.4, 0.08, 0x3f9b3a, x, 0.65, z); box(g, 0.24, 0.24, 0.24, c, x, 0.9, z);
    });
  }
  return g;
}

export function tree(kind, def) {
  const g = new THREE.Group(), top = new THREE.Group();
  box(g, 0.5, 2, 0.5, def.trunk, 0, 1, 0);
  if (kind === 'pine') [[2.2, 2.2], [1.6, 3.0], [1.0, 3.8], [0.4, 4.4]].forEach(([w, y]) => box(top, w, 0.8, w, def.leaf, 0, y, 0));
  else if (kind === 'oak') { box(top, 2.8, 1.5, 2.8, def.leaf, 0, 2.7, 0); box(top, 1.8, 1.1, 1.8, 0x46bd62, 0, 3.9, 0); }
  else { box(top, 1.6, 2.0, 1.6, def.leaf, 0, 2.9, 0); box(g, 0.53, 0.12, 0.53, 0x333333, 0, 0.8, 0); box(g, 0.53, 0.12, 0.53, 0x333333, 0, 1.45, 0); }
  g.add(top);
  g.userData.top = top;
  return g;
}

export function pond() {
  const g = new THREE.Group();
  box(g, 3.6, 0.16, 3.6, 0x3aa8f0, 0, 0.09, 0);
  for (const s of [-1.9, 1.9]) { box(g, 4.1, 0.4, 0.3, 0x9aa7b8, 0, 0.2, s); box(g, 0.3, 0.4, 3.5, 0x9aa7b8, s, 0.2, 0); }
  box(g, 0.5, 0.06, 0.5, 0x4caf50, -1.1, 0.2, 1.1);
  return g;
}

export function sprinklerModel() {
  const g = new THREE.Group();
  box(g, 0.14, 0.7, 0.14, 0x8c9bb0, 0, 0.35, 0);
  const head = box(g, 0.6, 0.12, 0.16, 0x2479e8, 0, 0.74, 0);
  g.userData.head = head;
  return g;
}

/* A wall block that can report its bounds, for fading when it hides the player. */
export function block(parent, list, w, h, d, color, x, y, z) {
  const mesh = box(parent, w, h, d, color, x, y, z);
  list.push({ mesh, color, bounds: [x - w / 2, y - h / 2, z - d / 2, x + w / 2, y + h / 2, z + d / 2] });
  return mesh;
}
