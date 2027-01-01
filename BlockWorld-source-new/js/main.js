import * as THREE from 'three';
import { CROPS, ANIMALS, PRODUCTS, PIECES, PLOTS, MARKET, PAINTS, MAX_LEVELS, TREES, FARM_SECTIONS, SPRINKLER, VILLAGE, ENTRANCE, xpForLevel } from './config.js';
import * as S from './state.js';
import { createWorld } from './world.js';
import { mat } from './models.js';
import { createPlayer } from './player.js';
import { input, initControls, releaseAll } from './controls.js';
import { initFarm, updateFarm, animalPosition } from './farm.js';
import { loadBuildings, buildColliders, targetCell, updateGhost, place, remove, restore, problem, levelOf, updateBuildings, nearestBed } from './building.js';
import { initUI, open, close, isOpen, toast, updateCoins, refresh } from './ui.js';
import { initVillage, updateVillage, villageColliders, nearVillager, nearBush, bushPosition, neighbourAt } from './village.js';
import { initUnder, updateUnder, spotAt, isUnder, underColliders } from './under.js';
import { storyQuest, questReady, petName, applyPetRule } from './quests.js';
import { initPet, updatePet, nearPet, cuddle } from './pet.js';
import { createSky, clockText } from './daynight.js';
import { initNature, updateNature, refreshNature, natureColliders, sectionAt, nearestTree, nearestPond, spotProblem, shake } from './nature.js';

const $ = id => document.getElementById(id);
const canvas = $('game');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
} catch (error) {
  $('loading').textContent = 'This browser cannot show 3D graphics. Try the latest Chrome.';
  window.blockWorldReady = true;
  throw error;
}
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.5, 100);
const levelNotes = [...S.applyLevelRules(), ...applyPetRule()];
const world = createWorld(scene);
const player = createPlayer(scene, S.state.player);
const soilColors = [mat(0xa8713f), mat(0x5e3a22)];
initFarm(scene, world.soils);
initNature(scene, world.soils);
const updateSky = createSky(scene, world.lights);
initVillage(scene);
initUnder(scene);
initPet(scene);
// the old boulder stands where a wild tree may have grown in an earlier save
const clearEntrance = () => { S.state.trees = S.state.trees.filter(t => t.planted || Math.hypot(t.x - ENTRANCE.x, t.z - ENTRANCE.z) > 4.5); };
clearEntrance();
loadBuildings(scene);
world.setLand(S.state.land);

let seed = 'wheat', building = false, pieceType = 'floor', rot = 0, target = {}, hudTimer = 0;
let shownLevel = S.playerLevel(), snapCamera = true;
let level = 0, standing = 0, paint = 0, held = null, pondIndex = -1, sleeping = false, uiTimer = 0;

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(S.state.settings.low ? 0.75 : Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w < h ? 70 : 55;
  camera.updateProjectionMatrix();
  releaseAll();
}
addEventListener('resize', resize);
addEventListener('orientationchange', () => setTimeout(resize, 250));

function fullscreen() {
  if (document.fullscreenElement) { document.exitFullscreen?.(); return; }
  const request = document.documentElement.requestFullscreen?.();
  request?.then(() => screen.orientation?.lock?.('landscape').catch(() => {}))
    .catch(() => toast('Fullscreen is not available here', true));
}

/* what is within reach */
function findTarget() {
  const p = player.mesh.position, dist = q => Math.hypot(p.x - q.x, p.z - q.z);
  let plot = -1, beast = -1, best = 1.8;
  PLOTS.forEach((q, i) => { if (S.plotOwned(i) && dist(q) < best) { best = dist(q); plot = i; } });
  best = 3;
  S.state.animals.forEach((a, i) => {
    const q = animalPosition(i);
    if (!q) return;
    // animals with something to collect win over closer idle ones
    const score = dist(q) - (S.animalLeft(i) === 0 ? 2 : 0);
    if (dist(q) < 3 && score < best) { best = score; beast = i; }
  });
  // farm and market are on the ground, so nothing is in reach from upstairs
  const nothing = { plot: -1, beast: -1, market: false, tree: -1, pond: -1, section: -1, bed: null, villager: false, bush: -1 };
  const spot = spotAt(p) || (nearVillager(p) ? null : neighbourAt(p));
  if (spot) return { ...nothing, spot };
  if (isUnder(p)) return nothing;
  const bed = nearestBed(p);
  if (p.y > 1.5) return { plot: -1, beast: -1, market: false, tree: -1, pond: -1, section: -1, bed };
  const section = sectionAt(p);
  return { plot, beast, market: dist(MARKET) < 4.5, tree: nearestTree(p), pond: nearestPond(p), section: section >= S.state.farm ? section : -1, bed, villager: nearVillager(p), bush: nearBush(p) };
}

function describe() {
  const { plot, beast, market, tree, pond, section, bed, villager, bush, spot } = target;
  if (spot) return { info: spot.info, action: spot.button === 'action' ? spot.label : 'Action' };
  if (building) {
    if (!target.cell) return { info: 'Walk to the building area with yellow corners', action: 'Place' };
    const cost = Object.entries(PIECES[pieceType].cost).map(([m, n]) => `${n} ${m} (${S.state.materials[m]})`).join(', ');
    return { info: `${held ? 'Moving ' : ''}${PIECES[pieceType].name}: ${cost}`, action: 'Place' };
  }
  if (villager) return { info: `${VILLAGE.name}: tap Talk`, action: 'Action' };
  if (bush >= 0) return { info: S.playerLevel() < VILLAGE.level ? `Thick bushes. Too tough until level ${VILLAGE.level}` : 'Thick bushes. Something is behind them', action: 'Cut' };
  if (plot >= 0) {
    const s = S.cropStatus(plot);
    const water = S.state.sprinklers.includes(plot) ? 'Sprinkler here' : `Interact adds a sprinkler (${SPRINKLER.price} + ${SPRINKLER.wood} wood)`;
    if (s.stage === 'empty') return { info: `Empty plot. ${water}`, action: 'Plant', seeds: true };
    const name = CROPS[s.crop].name;
    if (s.stage === 'dry') return { info: `${name} needs water`, action: 'Water' };
    if (s.stage === 'ready') return { info: `${name} is ready`, action: 'Harvest' };
    return { info: `${name} ready in ${s.left}s`, action: 'Wait' };
  }
  if (beast >= 0) {
    const def = ANIMALS[S.state.animals[beast].type], left = S.animalLeft(beast);
    return { info: left ? `${def.name}: ${PRODUCTS[def.product].name} in ${left}s` : `${def.name} has ${PRODUCTS[def.product].name.toLowerCase()} for you`, action: left ? 'Wait' : 'Collect' };
  }
  if (market) return { info: 'Shopkeeper: tap Talk to trade', action: 'Action' };
  if (bed) return { info: 'Bed: tap Sleep to rest until morning', action: 'Action' };
  if (section >= 0) {
    const f = FARM_SECTIONS[section];
    return { info: section === S.state.farm ? `${f.name} is locked. Interact to buy for ${f.price}` : `${f.name} is locked. Buy the earlier field first`, action: 'Action' };
  }
  if (pond >= 0) return { info: 'Fish pond: tap Pond to manage', action: 'Action' };
  if (tree >= 0) {
    const t = S.state.trees[tree], s = S.treeStatus(t);
    if (s.stage === 'grown') return { info: `${TREES[t.kind].name}: ${Math.ceil(TREES[t.kind].hits - (t.hits || 0))} more hits`, action: 'Chop' };
    return { info: `${TREES[t.kind].name} ${s.stage}: grown in ${s.left}s`, action: 'Wait' };
  }
  return { info: '', action: 'Action' };
}

function action() {
  if (isOpen() || sleeping) return;
  target = { ...findTarget(), cell: targetCell(player.mesh) };
  const { plot, beast, cell, tree, bush } = target;
  if (building) {
    if (!cell) return toast('Move into the building area', true);
    if (place(cell, pieceType, rot, level, PAINTS[paint])) {
      toast(`${PIECES[pieceType].name} placed`);
      if (held) { held = null; updateMove(); }
    } else toast(problem(cell, pieceType, rot, level), true);
  } else if (target.spot) { if (target.spot.button === 'action') useSpot(target.spot); }
  else if (bush >= 0) cutBush(bush);
  else if (plot >= 0) {
    const s = S.cropStatus(plot);
    if (s.stage === 'empty') {
      if (S.plant(plot, seed)) toast(`${CROPS[seed].name} planted`);
      else toast(`No ${CROPS[seed].name} seeds. Buy them in Shop`, true);
    } else if (s.stage === 'dry') {
      (S.state.tools.bigCan ? S.nearbyPlots(plot) : [plot]).forEach(i => S.water(i));
      toast('Watered. Now it grows');
    } else if (s.stage === 'ready') {
      const got = (S.state.tools.scythe ? S.nearbyPlots(plot) : [plot]).map(i => S.harvest(i)).filter(Boolean);
      toast(got.length > 1 ? `Harvested ${got.length} crops` : `+1 ${CROPS[s.crop].name}`);
    }
    else toast(`Ready in ${s.left}s`);
  } else if (beast >= 0) {
    const product = S.collect(beast);
    toast(product ? `+1 ${PRODUCTS[product].name}` : `Not ready yet: ${S.animalLeft(beast)}s`, !product);
  } else if (tree >= 0) chopTree(tree);
  else toast('Stand next to a plot, animal or grown tree', true);
  hudTimer = 0;
}

function interact() {
  if (isOpen() || sleeping) return;
  target = { ...findTarget(), cell: targetCell(player.mesh) };
  if (building) {
    if (held) return toast('Place the piece you are moving first', true);
    const removed = target.cell && remove(target.cell, pieceType, rot, level);
    if (removed) toast(`${PIECES[removed.type].name} removed, materials returned`);
    else toast('Nothing to remove here', true);
  } else if (target.market) {
    if (S.rescue()) toast('Shopkeeper: here is a free wheat seed');
    open('shop', 'sell');
  } else if (target.spot) { if (target.spot.button === 'interact') useSpot(target.spot); }
  else if (target.villager) open('village');
  else if (target.bed) goToSleep(target.bed);
  else if (target.plot >= 0) {
    const result = S.toggleSprinkler(target.plot);
    if (result) toast(result === 'installed' ? 'Sprinkler installed' : 'Sprinkler picked up, cost returned');
    else toast(`A sprinkler needs ${SPRINKLER.price} coins and ${SPRINKLER.wood} wood`, true);
  } else if (target.section >= 0) {
    if (target.section === S.state.farm && S.buySection()) toast(`${FARM_SECTIONS[target.section].name} is yours. Plant away`);
    else toast(target.section === S.state.farm ? 'Not enough coins yet' : 'Buy the earlier field first', true);
  } else if (target.pond >= 0) { pondIndex = target.pond; open('pond'); }
  else if (nearPet(player.mesh.position)) { cuddle(); toast(`${petName(S.state.pets.active)} is happy`); }
  else if (target.beast >= 0 || target.tree >= 0) toast(describe().info);
  else toast('Walk to the shopkeeper, a bed, a pond or a plot', true);
  hudTimer = 0;
}

function chopTree(index) {
  if (player.busy()) return;
  const t = S.state.trees[index];
  if (S.treeStatus(t).stage !== 'grown') return toast('This tree is still growing', true);
  player.chopSwing(t.x, t.z);
  shake(index);
  const result = S.chop(index);
  if (result?.done) { toast(`Timber! +${result.wood} wood`); refreshNature(); }
}

function cutBush(n) {
  if (player.busy()) return;
  if (S.playerLevel() < VILLAGE.level) return toast(`Come back at level ${VILLAGE.level}`, true);
  const at = bushPosition(n);
  player.chopSwing(at.x, at.z);
  const result = S.cutBush(n);
  if (result?.found) toast('You found a hidden village!');
  else if (result) toast(result.gone ? 'Bush cleared. Cut the others' : 'Cut again');
}

function travel({ x, z }) {
  releaseAll();
  player.mesh.position.set(x, 0, z);
  player.mesh.rotation.y = Math.PI;
  input.yaw = 0;
  snapCamera = true;
  savePosition();
}
function useSpot(spot) {
  if (player.busy()) return;
  if (spot.swing) player.chopSwing(spot.x, spot.z);
  const result = spot.run();
  if (result?.go) { travel(result.go); toast(result.text); }
  else toast(result);
}

/* two units ahead of the player, where a tree or pond would go */
const ahead = distance => ({
  x: player.mesh.position.x + Math.sin(player.mesh.rotation.y) * distance,
  z: player.mesh.position.z + Math.cos(player.mesh.rotation.y) * distance,
});
/* The spot ahead if it is free, otherwise the closest free spot around the player. */
function freeSpot(distance, radius) {
  const p = player.mesh.position;
  const first = ahead(distance);
  if (!spotProblem(first, radius)) return first;
  for (let r = distance; r <= 45; r += 1) {
    for (let n = 0; n < 32; n++) {
      const a = player.mesh.rotation.y + n / 32 * Math.PI * 2;
      const spot = { x: p.x + Math.sin(a) * r, z: p.z + Math.cos(a) * r };
      if (!spotProblem(spot, radius)) return spot;
    }
  }
  return null;
}
/* turn the player and the camera towards something just placed */
function lookAt(spot) {
  const p = player.mesh.position, angle = Math.atan2(spot.x - p.x, spot.z - p.z);
  player.mesh.rotation.y = angle;
  input.yaw = angle + Math.PI;
}
function plantTree(kind) {
  close();
  if (isUnder(player.mesh.position)) return toast('Go up to the surface first', true);
  const spot = freeSpot(2, 0.6);
  if (!spot) return toast('There is no free grass for a tree', true);
  if (S.plantTree(kind, spot.x, spot.z)) { lookAt(spot); toast(`${TREES[kind].name} planted`); refreshNature(); }
  else toast('You cannot plant more trees', true);
}
function digPond() {
  close();
  if (isUnder(player.mesh.position)) return toast('Go up to the surface first', true);
  const spot = freeSpot(3.6, 2.1);
  if (!spot) return toast('There is no free space for a pond', true);
  if (!S.buildPond(spot.x, spot.z)) return;
  lookAt(spot);
  refreshNature();
  const steps = Math.round(Math.hypot(spot.x - player.mesh.position.x, spot.z - player.mesh.position.z));
  toast(steps > 5 ? `Pond dug ${steps} steps ahead of you. Walk to it` : 'Pond ready. Tap Pond to add fish');
}

function goToSleep(bed) {
  if (player.busy()) return toast('Stand still before sleeping', true);
  const hour = S.state.clock / 60;
  if (hour >= 6 && hour < 18 && S.state.energy >= 40) return toast('Not tired yet. Sleep after 18:00 or when energy is low', true);
  releaseAll();
  sleeping = true;
  const body = player.mesh, from = body.position.clone(), turn = body.rotation.y;
  // lie down with the head on the pillow
  body.rotation.order = 'YXZ';
  body.rotation.set(-Math.PI / 2, bed.rotation.y, 0);
  body.position.set(bed.position.x + Math.sin(bed.rotation.y) * 0.95, bed.position.y + 0.85, bed.position.z + Math.cos(bed.rotation.y) * 0.95);
  $('sleep').hidden = false;
  setTimeout(() => S.sleep(), 1500);
  setTimeout(() => {
    body.rotation.set(0, turn, 0);
    body.position.copy(from);
    $('sleep').hidden = true;
    sleeping = false;
    savePosition();
    toast('Good morning. Energy restored');
  }, 3000);
}

/* HUD */
function renderChoices() {
  $('seeds').innerHTML = Object.entries(CROPS).map(([k, c]) =>
    `<button data-seed="${k}" class="${k === seed ? 'on' : ''}">${c.name} ${S.state.seeds[k]}</button>`).join('');
  $('pieces').innerHTML = Object.entries(PIECES).map(([k, p]) =>
    `<button data-piece="${k}" class="${k === pieceType ? 'on' : ''}">${p.name}<small>${Object.entries(p.cost).map(([m, n]) => n + ' ' + m).join(' + ')}</small></button>`).join('');
}
$('seeds').addEventListener('click', e => {
  const b = e.target.closest('[data-seed]');
  if (b) { seed = b.dataset.seed; renderChoices(); }
});
$('pieces').addEventListener('click', e => {
  const b = e.target.closest('[data-piece]');
  if (!b) return;
  if (held) return toast('Place or cancel the piece you are moving', true);
  selectPiece(b.dataset.piece);
});

function setBuilding(on) {
  if (!on && held) putBack();
  building = on;
  level = standing = levelOf(player.mesh.position.y);
  updateTools();
  world.grid.visible = on;
  $('buildBar').hidden = !on;
  $('hud').classList.toggle('building', on);
  $('buildBtn').classList.toggle('on', on);
  $('interactBtn').textContent = on ? 'Remove' : 'Interact';
  if (!on) updateGhost(null);
  else if (!targetCell(player.mesh)) toast('Go to the building area (yellow corners)');
  renderChoices();
  hudTimer = 0;
}
$('buildBtn').addEventListener('click', () => {
  if (isUnder(player.mesh.position)) return toast('You can only build on the surface', true);
  setBuilding(!building);
});
$('doneBtn').addEventListener('click', () => setBuilding(false));
$('rotateBtn').addEventListener('click', () => { rot = (rot + 1) % 4; });
function updateTools() {
  $('levelText').textContent = `Level ${level + 1}`;
  $('downBtn').disabled = level === 0;
  $('upBtn').disabled = level === MAX_LEVELS - 1;
  const color = PAINTS[paint];
  $('swatch').style.background = color ? '#' + color.toString(16).padStart(6, '0') : 'linear-gradient(135deg,#d9694c 50%,#b57a43 50%)';
}
function updateMove() {
  $('moveBtn').textContent = held ? 'Cancel' : 'Move';
  $('moveBtn').classList.toggle('on', Boolean(held));
  hudTimer = 0;
}
function putBack() {
  if (restore(held)) toast('Put back where it was');
  held = null;
  updateMove();
}
function selectPiece(type) {
  pieceType = type;
  const left = $('pieces').scrollLeft;
  renderChoices();
  $('pieces').scrollLeft = left;
}
$('downBtn').addEventListener('click', () => { level = Math.max(0, level - 1); updateTools(); });
$('upBtn').addEventListener('click', () => { level = Math.min(MAX_LEVELS - 1, level + 1); updateTools(); });
$('paintBtn').addEventListener('click', () => { paint = (paint + 1) % PAINTS.length; updateTools(); });
$('moveBtn').addEventListener('click', () => {
  if (held) return putBack();
  const cell = targetCell(player.mesh);
  const picked = cell && remove(cell, pieceType, rot, level);
  if (!picked) return toast('Face a piece on this level, then tap Move', true);
  held = picked;
  rot = picked.rot;
  paint = Math.max(0, PAINTS.indexOf(picked.color ?? null));
  selectPiece(picked.type);
  updateTools();
  updateMove();
  toast('Walk to the new spot and tap Place');
});
$('goalClose').addEventListener('click', () => {
  S.state.settings.noGoal = true;
  S.save();
  $('goal').hidden = true;
  toast('Hidden. Turn it back on in Settings');
});
$('anywayBtn').addEventListener('click', () => document.body.classList.add('anyway'));

const GOALS = [
  ['Tap Shop and buy a seed', s => Object.values(s.seeds).some(n => n) || s.plots.some(p => p)],
  ['Walk to the brown farm plots (left of the road) and tap Plant', s => s.plots.some(p => p)],
  ['Tap Water so the crop can grow', s => s.plots.some(p => p?.wateredAt)],
  ['When the yellow block appears, tap Harvest', s => Object.keys(CROPS).some(k => s.goods[k])],
  ['Take it to the shopkeeper and sell it', () => false],
  ['Buy an animal in Shop, or buy materials and tap Build', s => s.animals.length || Object.keys(s.build).length],
];
function updateGoal() {
  const s = S.state;
  while (s.tutorial < GOALS.length && GOALS[s.tutorial][1](s)) { s.tutorial++; S.save(); }
  // the first-steps tutorial gives way to the current story quest
  const learning = s.tutorial < GOALS.length, quest = learning ? null : storyQuest();
  $('goal').hidden = s.settings.noGoal || (!learning && !quest);
  if (learning) $('goalText').textContent = GOALS[s.tutorial][0];
  else if (quest) $('goalText').textContent = quest.done ? 'Quest complete! Tap Quests to claim' : `${quest.text} · ${quest.have}/${quest.goal}`;
}

let lastSeeds = '';
function updateHud() {
  target = { ...findTarget(), cell: targetCell(player.mesh) };
  const d = describe();
  $('actionBtn').textContent = d.action;
  const lv = S.playerLevel();
  if (lv > shownLevel) toast(`Level ${lv}! Bonus coins added`);
  shownLevel = lv;
  $('levelLine').textContent = `Level ${lv} · ${S.state.xp - xpForLevel(lv)}/${xpForLevel(lv + 1) - xpForLevel(lv)} XP`;
  $('giftBtn').classList.toggle('ready', S.dailyReady());
  $('interactBtn').textContent = building ? 'Remove' : target.spot?.button === 'interact' ? target.spot.label : target.market || target.villager ? 'Talk' : target.bed ? 'Sleep'
    : target.plot >= 0 ? 'Sprinkler' : target.section >= 0 ? 'Buy land' : target.pond >= 0 ? 'Pond' : nearPet(player.mesh.position) ? 'Pet' : 'Interact';
  $('questBtn').classList.toggle('ready', questReady());
  $('timeText').textContent = clockText();
  $('energyFill').style.width = `${S.state.energy}%`;
  $('context').hidden = !d.info;
  $('context').textContent = d.info;
  $('seeds').hidden = !d.seeds;
  const counts = Object.values(S.state.seeds).join();
  if (counts !== lastSeeds) { lastSeeds = counts; renderChoices(); }
  updateGoal();
}

initControls(canvas, action, interact);
initUI({
  nearMarket: () => findTarget().market,
  onOpen: releaseAll,
  onSold: () => { if (S.state.tutorial === 4) { S.state.tutorial = 5; S.save(); } },
  resize,
  fullscreen,
  plantTree,
  digPond,
  refreshNature,
  pondIndex: () => pondIndex,
  onLand: () => world.setLand(S.state.land),
  reset() {
    held = null;
    updateMove();
    S.reset();
    player.mesh.position.set(S.state.player.x, 0, S.state.player.z);
    world.setLand(S.state.land);
    initFarm(scene, world.soils);
    loadBuildings(scene);
    initNature(scene, world.soils);
    clearEntrance();
    snapCamera = true;
    setBuilding(false);
  },
});

function savePosition() {
  if (sleeping) return;
  S.state.player = { x: player.mesh.position.x, y: player.mesh.position.y, z: player.mesh.position.z };
  S.save();
}
addEventListener('pagehide', savePosition);
document.addEventListener('visibilitychange', () => { if (document.hidden) { savePosition(); releaseAll(); } });
setInterval(savePosition, 5000);

const clock = new THREE.Clock();
const look = new THREE.Vector3(), wanted = new THREE.Vector3();

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05), time = clock.elapsedTime;
  if (!isOpen() && !sleeping) player.update(dt, buildColliders, natureColliders, villageColliders, underColliders);
  if (!sleeping) player.animateAxe(dt);
  updateFarm(dt, time, soilColors);
  const p = player.mesh.position;
  updateNature(dt, p);
  const dug = sleeping ? 0 : updatePet(dt, player.mesh);
  if (dug) toast(`${petName(S.state.pets.active)} dug up ${dug} coins`);
  updateSky(dt, p, isUnder(p));
  updateVillage(dt, p, camera.position);
  const area = updateUnder(dt, p, camera.position);
  if (area) toast(`Discovered: ${area}`);
  // keep fish and growth timers in the pond panel current
  uiTimer -= dt;
  if (uiTimer <= 0) { uiTimer = 1; if (pondIndex >= 0 && isOpen() && $('tabs').textContent === 'Fish pond') refresh(); }
  // follow the player up and down stairs, keeping any level picked by hand
  const now = levelOf(p.y);
  if (now !== standing) { standing = level = now; updateTools(); }
  updateBuildings(dt, p, building ? level : null, camera.position);
  if (building) updateGhost(targetCell(player.mesh), pieceType, rot, level);

  const flat = Math.cos(input.pitch) * 11;
  wanted.set(p.x + Math.sin(input.yaw) * flat, p.y + 1.2 + Math.sin(input.pitch) * 11, p.z + Math.cos(input.yaw) * flat);
  camera.position.lerp(wanted, snapCamera ? 1 : 1 - Math.exp(-dt * 10));
  look.set(p.x, p.y + 1.2, p.z);
  camera.lookAt(look);
  snapCamera = false;

  updateCoins();
  hudTimer -= dt;
  if (hudTimer <= 0) { hudTimer = 0.2; updateHud(); }
  renderer.render(scene, camera);
}

resize();
renderChoices();
updateTools();
window.blockWorldReady = true;
$('loading').remove();
levelNotes.forEach(note => toast(note));
if (S.dailyReady()) open('daily');
renderer.setAnimationLoop(frame);
