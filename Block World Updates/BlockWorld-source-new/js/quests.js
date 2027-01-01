/* Story quests, daily quests and pets: rules only. */
import { STORY, DAILY_QUESTS, DAILY_QUEST_REWARD, PETS, PET_LEVEL } from './config.js';
import { state, save, addXp, today, gateOpen, playerLevel } from './state.js';

const stat = k => state.stats[k] || 0;
const flags = { village: () => (gateOpen() ? 1 : 0), runes: () => state.under.runes.length, vault: () => (state.under.vault ? 1 : 0) };

export function storyQuest() {
  const quest = STORY[state.quest.story];
  if (!quest) return null;
  // counting starts when the quest is first shown
  state.quest.base ??= quest.stat ? stat(quest.stat) : 0;
  const have = quest.flag ? flags[quest.flag]() : stat(quest.stat) - state.quest.base;
  return { ...quest, have: Math.min(quest.goal, have), done: have >= quest.goal };
}
export function claimStory() {
  const quest = storyQuest();
  if (!quest?.done) return null;
  state.coins += quest.coins; addXp(quest.xp);
  state.quest = { story: state.quest.story + 1, base: null };
  storyQuest(); save();
  return quest;
}

/* only offer jobs the player is equipped for */
function possible(id) {
  if (id === 'collect') return state.animals.length > 0;
  if (id === 'fish') return state.ponds.some(p => p.fish.length);
  if (id === 'mine') return Boolean(state.tools.pickaxe) && state.under.seen.length > 0;
  return true;
}
export function dayQuests() {
  const date = today();
  if (state.dayQuests.date !== date) {
    const pool = Object.keys(DAILY_QUESTS).filter(possible);
    const start = Math.floor(Date.parse(date) / 86400000);
    const ids = [0, 1, 2].map(n => pool[(start + n) % pool.length]);
    state.dayQuests = { date, ids, base: Object.fromEntries(ids.map(id => [id, stat(id)])), claimed: [] };
    save();
  }
  return state.dayQuests.ids.map(id => {
    const quest = DAILY_QUESTS[id], have = stat(id) - state.dayQuests.base[id];
    return { id, ...quest, ...DAILY_QUEST_REWARD, have: Math.min(quest.goal, have), done: have >= quest.goal, claimed: state.dayQuests.claimed.includes(id) };
  });
}
export function claimDayQuest(id) {
  const quest = dayQuests().find(q => q.id === id);
  if (!quest?.done || quest.claimed) return null;
  state.dayQuests.claimed.push(id);
  state.coins += quest.coins; addXp(quest.xp); save();
  return quest;
}
export const questReady = () => Boolean(storyQuest()?.done) || dayQuests().some(q => q.done && !q.claimed);

export const petName = kind => state.pets.names[kind] || PETS[kind].name;
export function buyPet(kind) {
  if (playerLevel() < PET_LEVEL || state.pets.owned.includes(kind) || state.coins < PETS[kind].price) return false;
  state.coins -= PETS[kind].price;
  state.pets.owned.push(kind); state.pets.active = kind; save(); return true;
}
export function choosePet(kind) { state.pets.active = state.pets.active === kind ? null : kind; save(); }
export function renamePet(kind, name) {
  state.pets.names[kind] = name.replace(/[<>&"]/g, '').trim().slice(0, 14);
  save();
}

/* pets bought before the level rule are refunded; their names are kept */
export function applyPetRule() {
  if (playerLevel() >= PET_LEVEL || !state.pets.owned.length) return [];
  for (const kind of state.pets.owned) state.coins += PETS[kind].price;
  state.pets.owned = []; state.pets.active = null; save();
  return [`Pets now come at level ${PET_LEVEL}. Your coins are returned`];
}
