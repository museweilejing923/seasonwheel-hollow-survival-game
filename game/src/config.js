// Seasonwheel Hollow tuning: every number the simulation and renderer share, in one place.
// The playfield is a fixed 1280x720 logical view over a larger tile world; the canvas scales
// to the window, so no rule depends on the screen size.

export const VIEW = { width: 1280, height: 720 };
export const TILE = 48;
export const WORLD = { cols: 56, rows: 36 };
export const WORLD_PX = { width: WORLD.cols * TILE, height: WORLD.rows * TILE };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One in-game day lasts 150 seconds; each dawn advances the season wheel by one. */
export const DAY_SECONDS = 150;
export const WIN_DAYS = 8;

export const PLAYER = {
  radius: 17,
  speed: 215,
  sprintSpeed: 305,
  gatherRange: 78,
  swingRange: 64,
  swingCooldown: 0.42,
  gatherSeconds: 0.55,
  axeGatherSeconds: 0.32,
  hurtInvulnerable: 0.6,
};

export const VITALS = {
  max: 100,
  hungerDrain: 0.34,
  sprintHungerScale: 1.9,
  starveDamage: 1.6,
  comfortLow: 35,
  comfortHigh: 75,
  freezeDamage: 2.2,
  overheatDamage: 1.4,
  fireWarmth: 7.5,
  hutWarmth: 2.4,
  insulatedWarmth: 4.6,
  fireRadius: 150,
  torchRadius: 105,
};

export const FOODS = {
  berries: { hunger: 15, health: 2, label: 'Berries' },
  mushrooms: { hunger: 9, health: 0, label: 'Raw mushrooms', risky: true },
  honey: { hunger: 24, health: 7, label: 'Honey' },
  meals: { hunger: 46, health: 16, label: 'Cooked meal' },
  greens: { hunger: 12, health: 3, label: 'Garden greens' },
  jam: { hunger: 30, health: 8, label: 'Berry jam' },
  stew: { hunger: 52, health: 20, label: 'Mushroom stew' },
  tart: { hunger: 38, health: 12, label: 'Berry tart' },
  feast: { hunger: 82, health: 34, label: 'Hollow feast' },
};

export const ITEM_ORDER = ['wood', 'stone', 'fiber', 'berries', 'mushrooms', 'honey', 'meals', 'greens', 'jam', 'stew', 'tart', 'feast'];

export const ITEM_META = {
  wood: { icon: '🪵', name: 'Wood' },
  stone: { icon: '🪨', name: 'Stone' },
  fiber: { icon: '🌿', name: 'Fiber' },
  berries: { icon: '🫐', name: 'Berries' },
  mushrooms: { icon: '🍄', name: 'Mushroom' },
  honey: { icon: '🍯', name: 'Honey' },
  meals: { icon: '🍲', name: 'Meal' },
  greens: { icon: '🥬', name: 'Greens' },
  jam: { icon: '🫙', name: 'Jam' },
  stew: { icon: '🍜', name: 'Stew' },
  tart: { icon: '🥧', name: 'Tart' },
  feast: { icon: '🍽️', name: 'Feast' },
};

export const NODE_META = {
  tree: { hits: 3, yields: { wood: 2 }, axeYields: { wood: 3 }, label: 'Tree' },
  rock: { hits: 3, yields: { stone: 2 }, axeYields: { stone: 3 }, label: 'Rock' },
  grass: { hits: 1, yields: { fiber: 1 }, label: 'Grass tuft' },
  bush: { hits: 1, yields: { berries: 2 }, label: 'Berry bush' },
  shrooms: { hits: 1, yields: { mushrooms: 2 }, label: 'Mushrooms' },
  hive: { hits: 1, yields: { honey: 1 }, label: 'Beehive' },
};

export const ENEMY_META = {
  bee: { hp: 1, speed: 158, damage: 4, radius: 9, label: 'Bee' },
  wasp: { hp: 2, speed: 176, damage: 6, radius: 11, label: 'Wasp' },
  bear: { hp: 14, speed: 122, damage: 11, radius: 26, label: 'Bear' },
  wolf: { hp: 4, speed: 188, damage: 8, radius: 16, label: 'Wolf' },
  hollowbear: { hp: 36, speed: 134, damage: 16, radius: 34, label: 'Hollow Bear' },
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const BEST_KEY = 'seasonwheel-hollow.best';
