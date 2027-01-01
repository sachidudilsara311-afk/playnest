import { START_COINS, SAVE_KEY, CROPS, ANIMALS, PRODUCTS, MATERIALS, PIECES, PLOTS, MAX_ANIMALS, LAND, MAX_PIECES, FARM_SECTIONS, TREES, STUMP_SECONDS, MAX_PLANTED, TOOLS, SPRINKLER, FISH, POND, xpForLevel, XP, DAILY, WORKER, VILLAGE, FINDS } from './config.js';

const zero = obj => Object.fromEntries(Object.keys(obj).map(k => [k, 0]));
export const ITEMS = { ...CROPS, ...PRODUCTS, ...FISH, ...FINDS };
const fresh = () => ({
  xp: 0,
  stats: {},
  quest: { story: 0, base: null },
  dayQuests: { date: '', ids: [], base: {}, claimed: [] },
  pets: { owned: [], active: null, names: {} },
  daily: { last: '', count: 0 },
  worker: { hired: false, paused: false },
  village: { cuts: [0, 0, 0], gift: false },
  under: { rock: 0, open: false, used: {}, chests: [], runes: [], vault: false, seen: [], from: 'rock' },
  farm: 0,
  sprinklers: [],
  tools: {},
  saplings: zero(TREES),
  trees: null,
  ponds: [],
  clock: 8 * 60,
  day: 1,
  energy: 100,
  dayMinutes: 10,
  coins: START_COINS,
  seeds: zero(CROPS),
  goods: zero(ITEMS),
  materials: zero(MATERIALS),
  plots: PLOTS.map(() => null),
  animals: [],
  build: {},
  land: 0,
  player: { x: 0, y: 0, z: 2 },
  tutorial: 0,
  settings: { sound: true, low: false },
});

function load() {
  const base = fresh();
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!saved) return base;
    for (const k of ['seeds', 'goods', 'materials', 'settings', 'player', 'saplings', 'daily', 'worker', 'village', 'under', 'quest', 'dayQuests', 'pets']) saved[k] = { ...base[k], ...saved[k] };
    const merged = { ...base, ...saved };
    merged.plots = PLOTS.map((_, i) => merged.plots[i] || null);
    return merged;
  } catch { return base; }
}

export let state = load();

export function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch { /* storage blocked: play continues */ }
}
export function reset() { state = fresh(); save(); }

export const itemName = k => ITEMS[k].name;
export const sellPrice = k => ITEMS[k].sell;

function spend(amount) {
  if (state.coins < amount) return false;
  state.coins -= amount;
  return true;
}
export function buySeed(k) {
  if (!spend(CROPS[k].seed)) return false;
  state.seeds[k]++; save(); return true;
}
export function buyMaterial(k) {
  const m = MATERIALS[k];
  if (!spend(m.price * m.pack)) return false;
  state.materials[k] += m.pack; save(); return true;
}
export const animalCount = type => state.animals.filter(a => a.type === type).length;
export function buyAnimal(type) {
  if (animalCount(type) >= MAX_ANIMALS || !spend(ANIMALS[type].cost)) return false;
  state.animals.push({ type, last: Date.now() }); save(); return true;
}
export function sell(k, all, bonus = 1) {
  const n = all ? state.goods[k] : Math.min(1, state.goods[k]);
  if (!n) return 0;
  state.goods[k] -= n;
  const earned = Math.round(n * sellPrice(k) * bonus);
  state.coins += earned;
  count('earned', earned);
  addXp(Math.ceil(earned / 20)); save();
  return earned;
}

/* farming */
export function cropStatus(i, now = Date.now()) {
  const p = state.plots[i];
  if (!p) return { stage: 'empty' };
  if (!p.wateredAt) return { stage: 'dry', crop: p.crop, progress: 0 };
  const grow = CROPS[p.crop].grow * 1000 * (p.rich ? 0.75 : 1);
  const progress = Math.min(1, (now - p.wateredAt) / grow);
  return { stage: progress >= 1 ? 'ready' : 'growing', crop: p.crop, progress, left: Math.ceil((grow - (now - p.wateredAt)) / 1000) };
}
export function plant(i, k, byPlayer = true) {
  if (state.plots[i] || state.seeds[k] < 1) return false;
  if (!plotOwned(i)) return false;
  state.seeds[k]--;
  state.plots[i] = { crop: k, wateredAt: sprinkled(i) ? Date.now() : 0 };
  if (state.tools.richSoil) state.plots[i].rich = true;
  if (byPlayer) count('plant');
  save(); return true;
}
export function water(i) {
  const p = state.plots[i];
  if (!p || p.wateredAt) return false;
  p.wateredAt = Date.now(); save(); return true;
}
export function harvest(i, xp = XP.harvest) {
  const s = cropStatus(i);
  if (s.stage !== 'ready') return null;
  state.goods[s.crop]++; state.plots[i] = null; addXp(xp); if (xp) count('harvest'); save(); return s.crop;
}

/* animals */
export function animalLeft(i, now = Date.now()) {
  const a = state.animals[i];
  return Math.max(0, Math.ceil(ANIMALS[a.type].every - (now - a.last) / 1000));
}
export function collect(i) {
  if (animalLeft(i) > 0) return null;
  const a = state.animals[i], product = ANIMALS[a.type].product;
  state.goods[product]++; a.last = Date.now(); addXp(XP.collect); count('collect'); save(); return product;
}

/* building */
export const canAfford = type => Object.entries(PIECES[type].cost).every(([m, n]) => state.materials[m] >= n);
export const pieceLimit = () => Object.keys(state.build).length >= MAX_PIECES;
export function placePiece(key, type, rot, color) {
  if (state.build[key] || !canAfford(type) || pieceLimit()) return false;
  for (const [m, n] of Object.entries(PIECES[type].cost)) state.materials[m] -= n;
  state.build[key] = color ? { type, rot, color } : { type, rot }; save(); return true;
}
export function removePiece(key) {
  const piece = state.build[key];
  if (!piece) return false;
  for (const [m, n] of Object.entries(PIECES[piece.type].cost)) state.materials[m] += n;
  delete state.build[key]; save(); return true;
}

export function buyLand() {
  const next = LAND[state.land + 1];
  if (!next || !spend(next.price)) return false;
  state.land++; save(); return true;
}

/* a player with nothing left to earn from gets a free wheat seed */
export function rescue() {
  const stuck = state.coins < CROPS.wheat.seed && !state.animals.length &&
    Object.values(state.seeds).every(n => !n) && Object.values(state.goods).every(n => !n) && state.plots.every(p => !p);
  if (stuck) { state.seeds.wheat = 1; save(); }
  return stuck;
}

export function sellEverything() {
  return Object.keys(state.goods).reduce((sum, k) => sum + sell(k, true), 0);
}

/* farmland, tools and sprinklers */
export const plotOwned = i => i < (state.farm ? FARM_SECTIONS[state.farm - 1].from + FARM_SECTIONS[state.farm - 1].plots.length : FARM_SECTIONS[0].from);
export function buySection() {
  const next = FARM_SECTIONS[state.farm];
  if (!next || !spend(next.price)) return false;
  state.farm++; save(); return true;
}
export function buyTool(k) {
  if (state.tools[k] || !spend(TOOLS[k].price)) return false;
  state.tools[k] = true; save(); return true;
}
const apart = (a, b) => Math.hypot(PLOTS[a].x - PLOTS[b].x, PLOTS[a].z - PLOTS[b].z);
export const sprinkled = i => state.sprinklers.some(s => apart(s, i) < SPRINKLER.reach);
export const nearbyPlots = i => PLOTS.map((_, n) => n).filter(n => plotOwned(n) && apart(i, n) < SPRINKLER.reach);
export const canSprinkler = () => state.coins >= SPRINKLER.price && state.materials.wood >= SPRINKLER.wood;
export function toggleSprinkler(i) {
  const at = state.sprinklers.indexOf(i);
  if (at >= 0) {
    state.sprinklers.splice(at, 1);
    state.coins += SPRINKLER.price; state.materials.wood += SPRINKLER.wood;
    save(); return 'removed';
  }
  if (!canSprinkler()) return null;
  state.coins -= SPRINKLER.price; state.materials.wood -= SPRINKLER.wood;
  state.sprinklers.push(i);
  nearbyPlots(i).forEach(water);
  save(); return 'installed';
}

/* trees: at = time the sapling starts growing (a future time means a bare stump) */
export function treeStatus(t, now = Date.now()) {
  const progress = (now - t.at) / (TREES[t.kind].grow * 1000);
  if (progress < 0) return { stage: 'stump', progress: 0 };
  if (progress >= 1) return { stage: 'grown', progress: 1 };
  return { stage: progress < 0.33 ? 'sapling' : progress < 0.66 ? 'young' : 'growing', progress, left: Math.ceil(TREES[t.kind].grow * (1 - progress)) };
}
export function chop(index) {
  const t = state.trees[index];
  if (!t || treeStatus(t).stage !== 'grown') return null;
  const def = TREES[t.kind];
  t.hits = (t.hits || 0) + (state.tools.ironAxe ? 2 : 1) * (state.energy > 0 ? 1 : 0.5);
  state.energy = Math.max(0, state.energy - 3);
  if (t.hits < def.hits) { save(); return { done: false, left: def.hits - t.hits }; }
  state.materials.wood += def.wood;
  addXp(XP.chop);
  count('chop');
  if (t.planted) state.trees.splice(index, 1);
  else { t.hits = 0; t.at = Date.now() + STUMP_SECONDS * 1000; }
  save();
  return { done: true, wood: def.wood };
}
export function buySapling(k) {
  if (!spend(TREES[k].sapling)) return false;
  state.saplings[k]++; save(); return true;
}
export const plantedCount = () => state.trees.filter(t => t.planted).length;
export function plantTree(kind, x, z) {
  if (state.saplings[kind] < 1 || plantedCount() >= MAX_PLANTED) return false;
  state.saplings[kind]--;
  state.trees.push({ kind, x, z, at: Date.now(), planted: true });
  save(); return true;
}

/* fish ponds: fish only grow while the pond is fed */
export function buildPond(x, z) {
  if (state.ponds.length >= POND.max || state.coins < POND.price || state.materials.wood < POND.wood) return false;
  state.coins -= POND.price; state.materials.wood -= POND.wood;
  state.ponds.push({ x, z, fish: [], fedUntil: 0, updated: Date.now() });
  save(); return true;
}
export function growFish(pond, now = Date.now()) {
  const fed = Math.max(0, Math.min(now, pond.fedUntil) - pond.updated) / 1000;
  for (const f of pond.fish) f.age = Math.min(FISH[f.kind].grow, f.age + fed);
  pond.updated = now;
}
export function stockFish(n, kind) {
  const pond = state.ponds[n];
  growFish(pond);
  if (pond.fish.length >= POND.capacity || !spend(FISH[kind].cost)) return false;
  pond.fish.push({ kind, age: 0 }); save(); return true;
}
export function feedPond(n) {
  const pond = state.ponds[n];
  growFish(pond);
  if (pond.fedUntil > Date.now() + 1000 || !pond.fish.length || !spend(POND.feedPrice)) return false;
  pond.fedUntil = Date.now() + POND.feedSeconds * 1000; save(); return true;
}
export function harvestPond(n) {
  const pond = state.ponds[n];
  growFish(pond);
  const ready = pond.fish.filter(f => f.age >= FISH[f.kind].grow);
  ready.forEach(f => state.goods[f.kind]++);
  addXp(ready.length * XP.fish);
  count('fish', ready.length);
  pond.fish = pond.fish.filter(f => !ready.includes(f));
  save(); return ready.length;
}
export function removePond(n) {
  if (state.ponds[n].fish.length) return false;
  state.ponds.splice(n, 1);
  state.coins += Math.floor(POND.price / 2); state.materials.wood += Math.floor(POND.wood / 2);
  save(); return true;
}

export function sleep() {
  if (state.clock >= 6.5 * 60) state.day++;
  state.clock = 6.5 * 60; state.energy = 100; save();
}

/* levels: every new level pays 50 coins times the level */
export function playerLevel() {
  let level = 1;
  while (state.xp >= xpForLevel(level + 1)) level++;
  return level;
}
export function addXp(amount) {
  const before = playerLevel();
  state.xp += amount;
  for (let level = before + 1; level <= playerLevel(); level++) state.coins += 50 * level;
}

/* daily reward: once per calendar day; missing days does not set you back */
export const today = () => new Date().toLocaleDateString('en-CA');
export const dailyReady = () => state.daily.last < today();
export const dailyAmount = () => DAILY[state.daily.count % DAILY.length];
export function claimDaily() {
  if (!dailyReady()) return 0;
  const amount = dailyAmount();
  state.coins += amount;
  state.daily = { last: today(), count: state.daily.count + 1 };
  save(); return amount;
}

export function hireWorker() {
  if (state.worker.hired || playerLevel() < WORKER.level || !spend(WORKER.price)) return false;
  state.worker.hired = true; save(); return true;
}
/* the one thing the worker would do next on a plot, or null */
export function workerJob(i) {
  if (!plotOwned(i)) return null;
  const stage = cropStatus(i).stage;
  if (stage === 'ready') return 'harvest';
  if (stage === 'dry') return 'water';
  if (stage === 'empty' && Object.values(state.seeds).some(n => n > 0)) return 'plant';
  return null;
}
export function doWork(i) {
  const job = workerJob(i);
  if (job === 'harvest') harvest(i, 0);
  if (job === 'water') water(i);
  if (job === 'plant') plant(i, Object.keys(state.seeds).sort((a, b) => state.seeds[b] - state.seeds[a])[0], false);
  return job;
}

/* hidden village */
export const gateOpen = () => playerLevel() >= VILLAGE.level && state.village.cuts.every(c => c >= VILLAGE.bushHits);
export function cutBush(n) {
  if (playerLevel() < VILLAGE.level || state.village.cuts[n] >= VILLAGE.bushHits) return null;
  state.village.cuts[n]++;
  const found = gateOpen();
  if (found) addXp(XP.village);
  save(); return { gone: state.village.cuts[n] >= VILLAGE.bushHits, found };
}
export function takeGift() {
  if (state.village.gift) return false;
  state.village.gift = true;
  state.coins += 200; state.seeds.pumpkin += 5; state.materials.wood += 20;
  save(); return true;
}

/* Saves made under the earlier level rules are brought into line with the new ones. */
export function applyLevelRules() {
  const notes = [];
  if (state.worker.hired && playerLevel() < WORKER.level) {
    state.worker.hired = false; state.coins += WORKER.price;
    notes.push(`The worker now joins at level ${WORKER.level}. ${WORKER.price} coins returned`);
  }
  if (playerLevel() < VILLAGE.level) {
    state.village.cuts = [0, 0, 0];
    const p = state.player;
    if (p.x > VILLAGE.x1 && p.x < VILLAGE.x2 && p.z < VILLAGE.z2 && p.z > VILLAGE.z1) state.player = { x: 0, y: 0, z: 2 };
  }
  if (notes.length) save();
  return notes;
}

/* underground: nodes come back after a while; chests and runes are found once */
export const nodeReady = (id, now = Date.now()) => now >= (state.under.used[id] || 0);
export function gather(id, find, hits, regrow, xp, needPick) {
  if (!nodeReady(id) || (needPick && !state.tools.pickaxe)) return null;
  const key = '_' + id;
  state.under.used[key] = (state.under.used[key] || 0) + 1;
  if (state.under.used[key] < hits) return { done: false, left: hits - state.under.used[key] };
  delete state.under.used[key];
  const amount = state.under.vault && needPick ? 2 : 1;
  state.goods[find] += amount;
  state.under.used[id] = Date.now() + regrow * 1000;
  addXp(xp); if (needPick) count('mine'); save();
  return { done: true, amount };
}
export function hitRock() {
  if (state.under.open || !state.tools.pickaxe) return null;
  state.under.rock++;
  if (state.under.rock >= 3) { state.under.open = true; addXp(40); }
  save(); return state.under.open;
}
export function openChest(n, coins) {
  if (state.under.chests.includes(n)) return false;
  state.under.chests.push(n); state.coins += coins; addXp(40); save(); return true;
}
export function takeRune(n) {
  if (state.under.runes.includes(n)) return false;
  state.under.runes.push(n); addXp(30); save(); return true;
}
export function openVault() {
  if (state.under.vault || state.under.runes.length < 3) return false;
  state.under.vault = true; state.coins += 1500; state.goods.idol++; addXp(150); save(); return true;
}
/* first visit to a place pays XP once */
export function discover(name) {
  if (state.under.seen.includes(name)) return false;
  state.under.seen.push(name); addXp(25); save(); return true;
}

export function count(stat, amount = 1) { state.stats[stat] = (state.stats[stat] || 0) + amount; }
