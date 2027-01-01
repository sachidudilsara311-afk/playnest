export const START_COINS = 500;
export const SAVE_KEY = 'blockworld-save-v1';

export const CROPS = {
  wheat:  { name: 'Wheat',  seed: 10, grow: 30,  sell: 18, color: 0xf2c94c, height: 1.1 },
  carrot: { name: 'Carrot', seed: 15, grow: 45,  sell: 30, color: 0xf2801f, height: 0.7 },
  tomato: { name: 'Tomato', seed: 25, grow: 70,  sell: 55, color: 0xe53935, height: 1.0 },
  corn:   { name: 'Corn',   seed: 40, grow: 100, sell: 95, color: 0xffe14d, height: 1.7 },
  potato: { name: 'Potato', seed: 12, grow: 35,  sell: 22, color: 0xc9a06a, height: 0.6 },
  strawberry: { name: 'Strawberry', seed: 35, grow: 60, sell: 72, color: 0xff3b6b, height: 0.55 },
  pumpkin: { name: 'Pumpkin', seed: 60, grow: 150, sell: 160, color: 0xff8c1a, height: 0.6 },
};

export const ANIMALS = {
  chicken: { name: 'Chicken', cost: 100, every: 40, product: 'egg' },
  sheep:   { name: 'Sheep',   cost: 220, every: 60, product: 'wool' },
  cow:     { name: 'Cow',     cost: 300, every: 70, product: 'milk' },
};
export const MAX_ANIMALS = 4;

export const PRODUCTS = {
  egg:  { name: 'Egg',  sell: 15, color: 0xfff1d0 },
  wool: { name: 'Wool', sell: 40, color: 0xeeeeee },
  milk: { name: 'Milk', sell: 55, color: 0xdcefff },
};

export const MATERIALS = {
  wood:  { name: 'Wood',  price: 5,  pack: 10, color: 0xb57a43 },
  brick: { name: 'Brick', price: 8,  pack: 10, color: 0xc4573f },
  glass: { name: 'Glass', price: 12, pack: 4,  color: 0x9fe3ff },
};

/* layer decides how a piece occupies a grid cell: floor, edge (wall line), object or roof */
export const PIECES = {
  floor:  { name: 'Floor',  layer: 'floor',  cost: { wood: 2 } },
  wall:   { name: 'Brick wall', layer: 'edge', cost: { brick: 3 } },
  woodwall:  { name: 'Wood wall',  layer: 'edge', cost: { wood: 3 } },
  glasswall: { name: 'Glass wall', layer: 'edge', cost: { glass: 3 } },
  window: { name: 'Window', layer: 'edge',   cost: { brick: 2, glass: 1 } },
  door:   { name: 'Door',   layer: 'edge',   cost: { wood: 4 } },
  roof:   { name: 'Roof',   layer: 'roof',   cost: { wood: 3, brick: 1 } },
  garage: { name: 'Garage door', layer: 'edge', cost: { wood: 3, brick: 1 } },
  fence:  { name: 'Railing', layer: 'edge', cost: { wood: 1 } },
  stairs: { name: 'Stairs', layer: 'object', cost: { wood: 6 } },
  bed:    { name: 'Bed',    layer: 'object', cost: { wood: 4 } },
  sofa:   { name: 'Sofa',   layer: 'object', cost: { wood: 3 } },
  stove:  { name: 'Stove',  layer: 'object', cost: { brick: 3 } },
  shelf:  { name: 'Shelf',  layer: 'object', cost: { wood: 3 } },
  table:  { name: 'Table',  layer: 'object', cost: { wood: 3 } },
  lamp:   { name: 'Lamp',   layer: 'object', cost: { wood: 1, glass: 1 } },
  flower: { name: 'Flowers',layer: 'object', cost: { brick: 1 } },
};

export const BUILD_AREA = { x: 6, z: 6, cells: 10, size: 2 };
export const LEVEL_HEIGHT = 2.6;
export const MAX_LEVELS = 6;
export const MAX_PIECES = 400;
/* each land purchase makes the building area this many cells wide */
export const LAND = [{ cells: 10, price: 0 }, { cells: 12, price: 300 }, { cells: 14, price: 600 }];
/* paint choices; null keeps the piece's own colour */
export const PAINTS = [null, 0xf4f1e8, 0xf2c94c, 0x6fcf6f, 0x4aa3ef, 0xa77bea, 0xef7fb1, 0x555f73];
export const MARKET = { x: 11, z: -10 };
export const PEN = { x1: -24, x2: -6, z1: 9, z2: 24, gate1: -12, gate2: -8 };
export const PLOTS = Array.from({ length: 12 }, (_, i) => ({ x: -17 + (i % 4) * 2.6, z: -6 + Math.floor(i / 4) * 2.6 }));

/* farmland sold in order; cols and rows are plot positions 2.6 apart */
const grid = (x, z, cols, rows) => Array.from({ length: cols * rows }, (_, n) => ({ x: x + (n % cols) * 2.6, z: z + Math.floor(n / cols) * 2.6 }));
export const FARM_SECTIONS = [
  { name: 'North field', price: 200, plots: grid(-17, -13.8, 4, 2) },
  { name: 'West field', price: 450, plots: grid(-24.8, -6, 3, 3) },
  { name: 'North-west field', price: 800, plots: grid(-24.8, -13.8, 3, 2) },
  { name: 'Great meadow', price: 1500, plots: grid(-32.6, -13.8, 3, 6) },
];
/* indices 0-11 are the original plots, so old saves keep their crops */
for (const section of FARM_SECTIONS) {
  section.from = PLOTS.length;
  PLOTS.push(...section.plots);
}

export const TREES = {
  birch: { name: 'Birch', sapling: 8,  grow: 90,  wood: 3, hits: 3, leaf: 0x8ed05a, trunk: 0xe8e2d0 },
  pine:  { name: 'Pine',  sapling: 12, grow: 150, wood: 5, hits: 4, leaf: 0x1f7a4d, trunk: 0x6e4526 },
  oak:   { name: 'Oak',   sapling: 20, grow: 240, wood: 8, hits: 6, leaf: 0x2f9e4f, trunk: 0x8a5a33 },
};
export const STUMP_SECONDS = 60;
export const MAX_PLANTED = 60;

export const TOOLS = {
  ironAxe:   { name: 'Iron axe', price: 150, detail: 'Chops twice as fast' },
  bigCan:    { name: 'Big watering can', price: 200, detail: 'Waters the plots around you too' },
  scythe:    { name: 'Scythe', price: 350, detail: 'Harvests the ripe plots around you too' },
  pickaxe:   { name: 'Pickaxe', price: 300, detail: 'Breaks rock and mines ore' },
  richSoil:  { name: 'Rich soil', price: 500, detail: 'Crops planted from now grow 25% faster' },
};
export const SPRINKLER = { price: 60, wood: 10, reach: 3.8 };

export const FISH = {
  tilapia:  { name: 'Tilapia', cost: 20,  grow: 90,  sell: 48,   color: 0xb9c4d6 },
  catfish:  { name: 'Catfish', cost: 45,  grow: 180, sell: 115,  color: 0x6b6f7d },
  koi:      { name: 'Koi',     cost: 120, grow: 300, sell: 320,  color: 0xff8a3d },
  arowana:  { name: 'Golden arowana (rare)', cost: 400, grow: 600, sell: 1200, color: 0xffd23f },
};
export const POND = { price: 150, wood: 20, max: 4, capacity: 6, feedPrice: 5, feedSeconds: 120 };

export const DAY_OPTIONS = [5, 10, 20]; // real minutes for one game day

/* total XP needed to reach a level: 0, 50, 150, 300, 500 ... */
export const xpForLevel = level => 25 * level * (level - 1);
export const XP = { harvest: 5, collect: 6, chop: 10, fish: 15, village: 50 };
export const DAILY = [50, 75, 100, 150, 200, 250, 400];
export const WORKER = { price: 500, level: 13, name: 'Jack' };
/* the hidden village lies north of the river, closed in by a hedge with a bushy gap */
export const VILLAGE = { x1: 6, x2: 32, z1: -62, z2: -42, gate1: 16, gate2: 20.8, bushes: 3, bushHits: 2, bonus: 1.3, level: 5, name: 'Henry' };

/* found underground; all of it can be sold */
export const FINDS = {
  stone:    { name: 'Stone',      sell: 6,    color: 0x9aa0ab },
  copper:   { name: 'Copper ore', sell: 25,   color: 0xd98048 },
  silver:   { name: 'Silver ore', sell: 60,   color: 0xdfe8f2 },
  gold:     { name: 'Gold ore',   sell: 140,  color: 0xffd23f },
  crystal:  { name: 'Crystal',    sell: 220,  color: 0x7df3ff },
  glowcap:  { name: 'Glowcap',    sell: 35,   color: 0x6dffb0 },
  moonflower: { name: 'Moonflower', sell: 90, color: 0xcbb6ff },
  gel:      { name: 'Slime gel',  sell: 45,   color: 0x8cff66 },
  idol:     { name: 'Golden idol', sell: 3000, color: 0xffb300 },
};
/* the underground is its own area, far to the east of the surface map */
export const UNDER = { x: 300, z: 0, half: 30 };
export const ENTRANCE = { x: -33, z: 31 };
export const WELL = { x: 19, z: -52 };

export const PETS = {
  dog:    { name: 'Puppy',  price: 400 },
  cat:    { name: 'Kitten', price: 350 },
  rabbit: { name: 'Bunny',  price: 250 },
};
export const PET_FIND_SECONDS = 180;
export const PET_LEVEL = 8;

/* story quests run in order. "stat" counts from when the quest starts; "flag" is read from the save */
export const STORY = [
  { text: 'Harvest 5 crops', stat: 'harvest', goal: 5, coins: 60, xp: 40 },
  { text: 'Collect 3 animal products', stat: 'collect', goal: 3, coins: 100, xp: 60 },
  { text: 'Cut down 3 grown trees', stat: 'chop', goal: 3, coins: 100, xp: 60 },
  { text: 'Earn 300 coins by selling', stat: 'earned', goal: 300, coins: 120, xp: 80 },
  { text: 'Harvest 3 fish from a pond', stat: 'fish', goal: 3, coins: 200, xp: 120 },
  { text: 'Look past the thicket across the river (level 5)', flag: 'village', goal: 1, coins: 300, xp: 150 },
  { text: 'Harvest 30 crops', stat: 'harvest', goal: 30, coins: 300, xp: 200 },
  { text: 'Mine 10 rocks somewhere deep', stat: 'mine', goal: 10, coins: 400, xp: 250 },
  { text: 'Find the three rune stones', flag: 'runes', goal: 3, coins: 500, xp: 300 },
  { text: 'Open what the runes keep shut', flag: 'vault', goal: 1, coins: 1000, xp: 500 },
];
/* three of these are offered each day */
export const DAILY_QUESTS = {
  harvest: { text: 'Harvest 10 crops', goal: 10 },
  plant:   { text: 'Plant 10 seeds', goal: 10 },
  earned:  { text: 'Earn 200 coins by selling', goal: 200 },
  chop:    { text: 'Cut down 3 trees', goal: 3 },
  collect: { text: 'Collect 3 animal products', goal: 3 },
  fish:    { text: 'Harvest 2 fish', goal: 2 },
  mine:    { text: 'Mine 5 rocks', goal: 5 },
};
export const DAILY_QUEST_REWARD = { coins: 80, xp: 50 };
