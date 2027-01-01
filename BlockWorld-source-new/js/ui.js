import { CROPS, ANIMALS, PRODUCTS, MATERIALS, MAX_ANIMALS, LAND, FARM_SECTIONS, TREES, TOOLS, SPRINKLER, FISH, POND, DAY_OPTIONS, DAILY, WORKER, VILLAGE, PETS, PET_FIND_SECONDS, PET_LEVEL } from './config.js';
import { state, save, buySeed, buyMaterial, buyAnimal, animalCount, sell, itemName, sellPrice, buyLand,
  ITEMS, sellEverything, buySection, buyTool, buySapling, stockFish, feedPond, harvestPond, removePond, growFish,
  playerLevel, dailyReady, dailyAmount, claimDaily, hireWorker, takeGift } from './state.js';

import { storyQuest, claimStory, dayQuests, claimDayQuest, petName, buyPet, choosePet, renamePet } from './quests.js';

const $ = id => document.getElementById(id);
let ctx, current = null, confirmReset = false, audio;

export function beep(freq = 660) {
  if (!state.settings.sound) return;
  try {
    audio ||= new AudioContext();
    audio.resume();
    const osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = 'square'; osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.05, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.15);
    osc.connect(gain).connect(audio.destination);
    osc.start(); osc.stop(audio.currentTime + 0.16);
  } catch { /* no audio on this device */ }
}

export function toast(text, bad = false) {
  const el = document.createElement('div');
  el.className = bad ? 'toast bad' : 'toast';
  el.textContent = text;
  const list = $('toasts');
  list.append(el);
  while (list.children.length > 2) list.firstChild.remove();
  setTimeout(() => el.remove(), 2400);
  beep(bad ? 200 : 660);
}

const hex = c => '#' + c.toString(16).padStart(6, '0');
const row = (color, title, detail, buttons) =>
  `<div class="row"><span class="sw" style="background:${hex(color)}"></span><div><b>${title}</b><small>${detail}</small></div>${buttons}</div>`;
const btn = (act, key, label, disabled) => `<button data-act="${act}" data-key="${key}" ${disabled ? 'disabled' : ''}>${label}</button>`;
const goodColor = k => ITEMS[k].color;
const fishTime = s => s >= 60 ? `${Math.floor(s / 60)}m ${Math.ceil(s % 60)}s` : `${Math.ceil(s)}s`;

const views = {
  seeds: () => Object.entries(CROPS).map(([k, c]) =>
    row(c.color, `${c.name} seed`, `Grows in ${c.grow}s · sells for ${c.sell} · you have ${state.seeds[k]}`,
      btn('seed', k, `Buy ${c.seed}`, state.coins < c.seed))).join(''),
  animals: () => Object.entries(ANIMALS).map(([k, a]) =>
    row(PRODUCTS[a.product].color, a.name, `${PRODUCTS[a.product].name} every ${a.every}s · owned ${animalCount(k)}/${MAX_ANIMALS}`,
      btn('animal', k, animalCount(k) >= MAX_ANIMALS ? 'Full' : `Buy ${a.cost}`, state.coins < a.cost || animalCount(k) >= MAX_ANIMALS))).join(''),
  materials: () => Object.entries(MATERIALS).map(([k, m]) =>
    row(m.color, `${m.name} × ${m.pack}`, `${m.price} coins each · you have ${state.materials[k]}`,
      btn('material', k, `Buy ${m.price * m.pack}`, state.coins < m.price * m.pack))).join(''),
  land: () => {
    const size = LAND[state.land].cells, next = LAND[state.land + 1];
    return row(0xd9e8b0, 'Building land', next ? `Now ${size} × ${size}. Grow to ${next.cells} × ${next.cells}` : `${size} × ${size}. You own all the land`,
      next ? btn('land', '', `Buy ${next.price}`, state.coins < next.price) : '');
  },
  farm: () => FARM_SECTIONS.map((f, n) => row(n < state.farm ? 0x9a7446 : 0x7d9a6a, f.name,
      `${f.plots.length} plots · ${n < state.farm ? 'owned' : n === state.farm ? 'available now' : 'locked until the field before it is yours'}`,
      n < state.farm ? '<b>Owned</b>' : btn('section', '', `Buy ${f.price}`, n !== state.farm || state.coins < f.price))).join('') +
    Object.entries(TOOLS).map(([k, t]) => row(0x8c9bb0, t.name, t.detail,
      state.tools[k] ? '<b>Owned</b>' : btn('tool', k, `Buy ${t.price}`, state.coins < t.price))).join('') +
    row(0x2479e8, 'Sprinkler', `Stand on a plot and tap Interact. ${SPRINKLER.price} coins + ${SPRINKLER.wood} wood. Waters the plots around it`, `<b>${state.sprinklers.length} in use</b>`),
  trees: () => `<p>Buy a sapling, then tap Plant. It goes on the nearest free grass. You have ${state.materials.wood} wood.</p>` +
    Object.entries(TREES).map(([k, t]) => row(t.leaf, t.name, `Grows in ${fishTime(t.grow)} · gives ${t.wood} wood · you have ${state.saplings[k]}`,
      btn('sapling', k, `Buy ${t.sapling}`, state.coins < t.sapling) + btn('plantTree', k, 'Plant', !state.saplings[k]))).join(''),
  fish: () => row(0x3aa8f0, 'Fish pond', `${POND.price} coins + ${POND.wood} wood · ${state.ponds.length}/${POND.max} built. It is dug on the nearest free grass`,
      btn('dig', '', 'Dig here', state.ponds.length >= POND.max || state.coins < POND.price || state.materials.wood < POND.wood)) +
    Object.values(FISH).map(f => row(f.color, f.name, `${f.cost} coins · grows in ${fishTime(f.grow)} of feeding · sells for ${f.sell}`, '')).join('') +
    '<p>Stand beside your pond and tap Pond to add fish, feed and harvest.</p>',
  pond: () => {
    const pond = state.ponds[ctx.pondIndex()];
    if (!pond) return '';
    growFish(pond);
    const fed = Math.max(0, (pond.fedUntil - Date.now()) / 1000);
    const ready = pond.fish.filter(f => f.age >= FISH[f.kind].grow).length;
    return row(0x3aa8f0, `${pond.fish.length}/${POND.capacity} fish`, fed ? `Fed for ${fishTime(fed)} more` : 'Hungry. Fish only grow while fed',
        btn('feed', '', `Feed ${POND.feedPrice}`, fed > 1 || !pond.fish.length || state.coins < POND.feedPrice) + btn('catch', '', `Harvest ${ready}`, !ready)) +
      pond.fish.map(f => row(FISH[f.kind].color, FISH[f.kind].name, f.age >= FISH[f.kind].grow ? 'Ready to harvest' : `${fishTime(FISH[f.kind].grow - f.age)} of feeding left`, '')).join('') +
      Object.entries(FISH).map(([k, f]) => row(f.color, `Add ${f.name}`, `Sells for ${f.sell}`, btn('stock', k, `Buy ${f.cost}`, state.coins < f.cost || pond.fish.length >= POND.capacity))).join('') +
      row(0x9aa7b8, 'Fill in this pond', 'Only when empty. Returns half the cost', btn('unpond', '', 'Remove', pond.fish.length > 0));
  },
  daily: () => {
    const ready = dailyReady(), next = state.daily.count % DAILY.length;
    return row(0xffc93c, ready ? `Today's gift: ${dailyAmount()} coins` : 'Collected. Come back tomorrow', 'Missing a day does not set you back',
        btn('claim', '', 'Collect', !ready)) +
      DAILY.map((coins, n) => row(n < next ? 0x2fae55 : n === next ? 0xffc93c : 0xc5d6ee, `Gift ${n + 1}`, n < next ? 'Collected' : n === next ? 'Next' : '', `<b>${coins}</b>`)).join('');
  },
  workers: () => state.worker.hired
    ? row(0x2fae9a, `${WORKER.name}, farm worker`, state.worker.paused ? 'Resting' : 'Harvests, waters, and plants your seeds', btn('rest', '', state.worker.paused ? 'Back to work' : 'Rest'))
    : row(0x2fae9a, `${WORKER.name}, farm worker`, `Harvests, waters, and plants your seeds. Needs level ${WORKER.level}; you are level ${playerLevel()}. Works while the game is open`,
        btn('hire', '', `Hire ${WORKER.price}`, playerLevel() < WORKER.level || state.coins < WORKER.price)),
  village: () => row(0xd9702e, VILLAGE.name, state.village.gift ? 'Good to see you again. I pay more than the town does' : 'A visitor! Please, take this for your farm',
      state.village.gift ? '' : btn('gift', '', 'Take gift')) +
    `<p>${VILLAGE.name} buys at ${Math.round((VILLAGE.bonus - 1) * 100)}% above market price.</p>` +
    (Object.keys(state.goods).filter(k => state.goods[k]).map(k => row(goodColor(k), itemName(k), `${Math.round(sellPrice(k) * VILLAGE.bonus)} coins each · you have ${state.goods[k]}`,
      btn('vsell1', k, 'Sell 1') + btn('vsellAll', k, 'All'))).join('') || '<p>You have nothing to sell yet.</p>'),
  quests: () => {
    const quest = storyQuest();
    const line = (color, q, button) => row(color, q.text, `${q.have}/${q.goal} · reward ${q.coins} coins, ${q.xp} XP`, button);
    return '<p><b>Story</b></p>' + (quest ? line(0xffc93c, quest, btn('story', '', 'Claim', !quest.done)) : '<p>Every story quest is complete.</p>') +
      '<p><b>Today</b></p>' + dayQuests().map(q => line(0x2479e8, q, q.claimed ? '<b>Done</b>' : btn('dayq', q.id, 'Claim', !q.done))).join('');
  },
  pets: () => `<p>A pet follows you everywhere and digs up a few coins every ${PET_FIND_SECONDS / 60} minutes of play.</p>` +
    (playerLevel() < PET_LEVEL ? `<p><b>Pets come at level ${PET_LEVEL}. You are level ${playerLevel()}.</b></p>` : '') +
    Object.entries(PETS).map(([k, p]) => {
      const owned = state.pets.owned.includes(k);
      return row({ dog: 0xc98a4b, cat: 0xf29a38, rabbit: 0xd9dee8 }[k], owned ? petName(k) : p.name, owned ? (state.pets.active === k ? 'With you' : 'Waiting at home') : 'For sale',
        owned ? btn('pet', k, state.pets.active === k ? 'Send home' : 'Call') : btn('buypet', k, `Buy ${p.price}`, state.coins < p.price || playerLevel() < PET_LEVEL)) +
        (owned ? `<div class="row"><input id="name-${k}" data-name="${k}" maxlength="14" value="${petName(k)}" aria-label="Pet name">${btn('rename', k, 'Save name')}</div>` : '');
    }).join(''),
  sell: () => {
    const near = ctx.nearMarket();
    return (near ? '' : '<p>Walk to the shopkeeper at the red and white stall to sell.</p>') +
      row(0xffc93c, 'Sell everything', 'All crops, products and fish', btn('sellEverything', '', 'Sell all', !near || !Object.values(state.goods).some(n => n))) +
      Object.keys(state.goods).map(k => row(goodColor(k), itemName(k), `${sellPrice(k)} coins each · you have ${state.goods[k]}`,
        btn('sell1', k, 'Sell 1', !near || !state.goods[k]) + btn('sellAll', k, 'All', !near || !state.goods[k]))).join('');
  },
  bag: () => {
    const list = (title, entries) => `<p><b>${title}</b></p>` + (entries.filter(e => e[2] > 0).map(([color, name, n]) => row(color, name, '', `<b>× ${n}</b>`)).join('') || '<p>Nothing yet.</p>');
    return list('Harvest and products', Object.entries(state.goods).map(([k, n]) => [goodColor(k), itemName(k), n])) +
      list('Seeds', Object.entries(state.seeds).map(([k, n]) => [CROPS[k].color, `${CROPS[k].name} seed`, n])) +
      list('Building materials', Object.entries(state.materials).map(([k, n]) => [MATERIALS[k].color, MATERIALS[k].name, n]));
  },
  settings: () =>
    row(0x2479e8, 'Sound', 'Game beeps', btn('sound', '', state.settings.sound ? 'On' : 'Off')) +
    row(0x2fae55, 'Graphics', 'Use Low if the game stutters', btn('quality', '', state.settings.low ? 'Low' : 'Normal')) +
    row(0x1d2a44, 'Quest message', 'The line at the top of the screen', btn('goal', '', state.settings.noGoal ? 'Off' : 'On')) +
    row(0xf7a98a, 'Day length', 'Real minutes for one game day', btn('day', '', `${state.dayMinutes} min`)) +
    row(0x8e5bd9, 'Fullscreen', 'Not available in every app', btn('full', '', 'Toggle', !document.documentElement.requestFullscreen)) +
    row(0xffc93c, 'How to play', 'Left stick moves (push far to run). Drag the screen to turn the camera. Green button farms and collects. Yellow button talks and checks.', '') +
    row(0x9aa7b8, 'Game version', 'Version 9', '') +
    row(0xe4544b, 'Reset game', confirmReset ? 'This erases all progress. Tap again to confirm.' : 'Start over with 500 coins', btn('reset', '', confirmReset ? 'Yes, erase' : 'Reset')),
};

const TABS = { shop: [['seeds', 'Seeds'], ['animals', 'Animals'], ['materials', 'Materials'], ['farm', 'Farm'], ['trees', 'Trees'], ['fish', 'Fish'], ['workers', 'Workers'], ['pets', 'Pets'], ['land', 'House land'], ['sell', 'Sell']], bag: [['bag', 'Bag']], settings: [['settings', 'Settings']], pond: [['pond', 'Fish pond']], daily: [['daily', 'Daily gift']], village: [['village', 'Hidden village']], quests: [['quests', 'Quests']] };
let group = 'shop';

function render() {
  $('tabs').innerHTML = TABS[group].map(([k, n]) => `<button data-tab="${k}" class="${k === current ? 'on' : ''}">${n}</button>`).join('');
  $('panelBody').innerHTML = views[current]();
}
export function open(name, tab) {
  group = name; current = tab || TABS[name][0][0]; confirmReset = false;
  ctx.onOpen();
  $('modal').hidden = false;
  render();
}
let pressing = false;
addEventListener('pointerdown', () => { pressing = true; }, true);
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => setTimeout(() => { pressing = false; }, 50), true);
export const refresh = () => { if (current && !pressing) render(); };
export function close() { $('modal').hidden = true; current = null; }
export const isOpen = () => current !== null;

function act(action, key) {
  if (action === 'seed' && buySeed(key)) toast(`Bought ${CROPS[key].name} seed -${CROPS[key].seed}`);
  if (action === 'material' && buyMaterial(key)) toast(`Bought ${MATERIALS[key].pack} ${MATERIALS[key].name}`);
  if (action === 'animal' && buyAnimal(key)) toast(`${ANIMALS[key].name} is in the animal pen`);
  if (action === 'land' && buyLand()) { toast('Your building land is bigger'); ctx.onLand(); }
  if (action === 'sellEverything') { const earned = sellEverything(); if (earned) { toast(`Sold everything +${earned} coins`); ctx.onSold(); } }
  if (action === 'section' && buySection()) toast(`${FARM_SECTIONS[state.farm - 1].name} is yours. Plant away`);
  if (action === 'tool' && buyTool(key)) toast(`${TOOLS[key].name} bought`);
  if (action === 'sapling' && buySapling(key)) toast(`${TREES[key].name} sapling bought`);
  if (action === 'plantTree') return ctx.plantTree(key);
  if (action === 'dig') return ctx.digPond();
  const n = ctx.pondIndex();
  if (action === 'stock' && stockFish(n, key)) toast(`${FISH[key].name} added. Feed the pond`);
  if (action === 'feed' && feedPond(n)) toast('Fish fed');
  if (action === 'catch') { const count = harvestPond(n); if (count) toast(`+${count} fish in your bag`); }
  if (action === 'unpond' && removePond(n)) { close(); ctx.refreshNature(); return; }
  if (['stock', 'catch'].includes(action)) ctx.refreshNature();
  if (action === 'day') { state.dayMinutes = DAY_OPTIONS[(DAY_OPTIONS.indexOf(state.dayMinutes) + 1) % DAY_OPTIONS.length]; save(); }
  if (action === 'claim') { const coins = claimDaily(); if (coins) toast(`Daily gift +${coins} coins`); }
  if (action === 'hire' && hireWorker()) toast(`${WORKER.name} is heading to your farm`);
  if (action === 'rest') { state.worker.paused = !state.worker.paused; save(); }
  if (action === 'gift' && takeGift()) toast('+200 coins, 5 pumpkin seeds, 20 wood');
  if (action === 'vsell1' || action === 'vsellAll') {
    const earned = sell(key, action === 'vsellAll', VILLAGE.bonus);
    if (earned) toast(`Sold ${itemName(key)} +${earned} coins`);
  }
  if (action === 'story') { const q = claimStory(); if (q) toast(`Quest done! +${q.coins} coins, +${q.xp} XP`); }
  if (action === 'dayq') { const q = claimDayQuest(key); if (q) toast(`+${q.coins} coins, +${q.xp} XP`); }
  if (action === 'buypet' && buyPet(key)) toast(`${PETS[key].name} is yours`);
  if (action === 'pet') choosePet(key);
  if (action === 'rename') { renamePet(key, $(`name-${key}`).value); toast(`Name saved: ${petName(key)}`); }
  if (action === 'goal') { state.settings.noGoal = !state.settings.noGoal; save(); }
  if (action === 'sell1' || action === 'sellAll') {
    const earned = sell(key, action === 'sellAll');
    if (earned) { toast(`Sold ${itemName(key)} +${earned} coins`); ctx.onSold(); }
  }
  if (action === 'sound') { state.settings.sound = !state.settings.sound; save(); }
  if (action === 'quality') { state.settings.low = !state.settings.low; save(); ctx.resize(); }
  if (action === 'full') ctx.fullscreen();
  if (action === 'reset') {
    if (!confirmReset) confirmReset = true;
    else { confirmReset = false; ctx.reset(); close(); toast('New game started'); return; }
  }
  render();
}

export function initUI(context) {
  ctx = context;
  document.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => open(b.dataset.open)));
  $('closeBtn').addEventListener('click', close);
  $('panel').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.tab) { current = b.dataset.tab; render(); }
    if (b.dataset.act) act(b.dataset.act, b.dataset.key);
  });
}

let coinShown;
export function updateCoins() {
  if (coinShown !== state.coins) $('coinText').textContent = coinShown = state.coins;
}
