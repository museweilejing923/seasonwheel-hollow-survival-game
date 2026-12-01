// Crafting and building: tools and meals are made in hand, structures are placed on the
// ground with the mouse. Every recipe exists to answer a season: canopy for spring rain,
// sail for summer heat, basket and meals for the autumn bear, fire and insulation for winter.
// Sixteen recipes in all: the garden turns fiber and patience into greens, and greens unlock
// the stew, tart and feast line that carries a survivor through the Hollow Bear's visit.

export const RECIPES = [
  {
    id: 'axe', group: 'Tools & food', icon: '🪓', name: 'Stone axe',
    desc: 'Gather faster, hit harder. One is enough.',
    cost: { wood: 2, stone: 2, fiber: 1 }, kind: 'tool',
  },
  {
    id: 'torch', group: 'Tools & food', icon: '🔦', name: 'Torch',
    desc: 'A carried light. Wolves keep their distance.',
    cost: { wood: 1, fiber: 1 }, kind: 'tool',
  },
  {
    id: 'cloak', group: 'Tools & food', icon: '🧥', name: 'Woven cloak',
    desc: 'Thick fiber weave. Winter cold bites half as hard.',
    cost: { fiber: 5 }, kind: 'tool',
  },
  {
    id: 'meal', group: 'Tools & food', icon: '🍲', name: 'Cooked meal',
    desc: 'Cooked at a lit campfire. Big hunger and health.',
    cost: { berries: 2, mushrooms: 1 }, kind: 'food', needsFire: true,
  },
  {
    id: 'jam', group: 'Tools & food', icon: '🫙', name: 'Berry jam',
    desc: 'Berries simmered with honey. Keeps well, travels light.',
    cost: { berries: 3, honey: 1 }, kind: 'food', needsFire: true,
  },
  {
    id: 'stew', group: 'Tools & food', icon: '🍜', name: 'Mushroom stew',
    desc: 'Mushrooms and garden greens, slow-cooked. Deeply filling.',
    cost: { mushrooms: 2, greens: 1 }, kind: 'food', needsFire: true,
  },
  {
    id: 'tart', group: 'Tools & food', icon: '🥧', name: 'Berry tart',
    desc: 'A crisp tart of berries, greens and honey.',
    cost: { berries: 2, greens: 1, honey: 1 }, kind: 'food', needsFire: true,
  },
  {
    id: 'feast', group: 'Tools & food', icon: '🍽️', name: 'Hollow feast',
    desc: 'Jam, stew and tart on one platter. Eat before the final night.',
    cost: { jam: 1, stew: 1, tart: 1 }, kind: 'food', needsFire: true,
  },
  {
    id: 'campfire', group: 'Build', icon: '🔥', name: 'Campfire',
    desc: 'Warmth, light and cooking. Burns wood over time.',
    cost: { wood: 3, stone: 2 }, kind: 'build',
  },
  {
    id: 'hut', group: 'Build', icon: '🛖', name: 'Shelter hut',
    desc: 'Sleep through the night and shelter from weather.',
    cost: { wood: 6, fiber: 4 }, kind: 'build',
  },
  {
    id: 'fence', group: 'Build', icon: '🪵', name: 'Fence',
    desc: 'A sturdy segment beasts must chew through.',
    cost: { wood: 2 }, kind: 'build',
  },
  {
    id: 'basket', group: 'Build', icon: '🧺', name: 'Storage basket',
    desc: 'The bear raids the basket before it raids you.',
    cost: { fiber: 3, wood: 2 }, kind: 'build',
  },
  {
    id: 'garden', group: 'Build', icon: '🌱', name: 'Garden plot',
    desc: 'Plant with E, harvest greens when ripe. Grows fastest in spring.',
    cost: { wood: 3, fiber: 2 }, kind: 'build',
  },
  {
    id: 'canopy', group: 'Build', icon: '☂', name: 'Rain canopy',
    desc: 'Spring rain cannot chill you beneath it.',
    cost: { fiber: 4, wood: 2 }, kind: 'build',
  },
  {
    id: 'sail', group: 'Build', icon: '⛱', name: 'Shade sail',
    desc: 'Summer shade that cools you at midday.',
    cost: { fiber: 4, wood: 2 }, kind: 'build',
  },
  {
    id: 'insulate', group: 'Build', icon: '🧣', name: 'Insulate hut',
    desc: 'Thatch and stone lining. Winter-proof warmth.',
    cost: { fiber: 4, stone: 2 }, kind: 'build',
  },
];

/** The recipe with this id, or null. */
export function recipeById(id) {
  for (const recipe of RECIPES) if (recipe.id === id) return recipe;
  return null;
}

/** True when `inventory` holds every item in `cost`. */
export function canAfford(inventory, cost) {
  for (const item of Object.keys(cost)) {
    if ((inventory[item] || 0) < cost[item]) return false;
  }
  return true;
}

/** Remove `cost` from `inventory`; call only after canAfford. */
export function payCost(inventory, cost) {
  for (const item of Object.keys(cost)) inventory[item] -= cost[item];
}

/** A short "2 wood · 1 fiber" cost line for buttons and toasts. */
export function costLabel(cost) {
  const names = { wood: 'wood', stone: 'stone', fiber: 'fiber', berries: 'berries', mushrooms: 'mushroom', honey: 'honey', meals: 'meal', greens: 'greens', jam: 'jam', stew: 'stew', tart: 'tart' };
  return Object.keys(cost).map((item) => `${cost[item]} ${names[item] || item}`).join(' · ');
}

/**
 * Why a recipe cannot be used right now, or '' when it can. Tools already owned, meals
 * away from a fire, and insulation with no hut nearby are refused with a reason.
 */
export function recipeBlocker(recipe, state) {
  const player = state.player;
  if (recipe.id === 'axe' && player.hasAxe) return 'Already crafted';
  if (recipe.id === 'torch' && player.hasTorch) return 'Already crafted';
  if (recipe.id === 'cloak' && player.hasCloak) return 'Already crafted';
  if (!canAfford(player.inventory, recipe.cost)) return 'Not enough materials';
  if (recipe.needsFire && !state.nearFire) return 'Needs a lit campfire';
  if (recipe.id === 'insulate' && !state.nearHut) return 'Stand by a hut';
  return '';
}

/** Apply a non-build recipe: grant the tool or the meal. Returns a toast line. */
export function craftInHand(recipe, state) {
  payCost(state.player.inventory, recipe.cost);
  if (recipe.id === 'axe') { state.player.hasAxe = true; return 'Stone axe crafted — gathering is faster now'; }
  if (recipe.id === 'torch') { state.player.hasTorch = true; return 'Torch crafted — wolves fear the light'; }
  if (recipe.id === 'cloak') { state.player.hasCloak = true; return 'Woven cloak on — winter cold bites half as hard'; }
  if (recipe.id === 'meal') { state.player.inventory.meals += 1; return 'Cooked meal ready — press F to eat'; }
  if (recipe.id === 'jam') { state.player.inventory.jam += 1; return 'Berry jam sealed — sweet and keeping'; }
  if (recipe.id === 'stew') { state.player.inventory.stew += 1; return 'Mushroom stew steaming — press F to eat'; }
  if (recipe.id === 'tart') { state.player.inventory.tart += 1; return 'Berry tart baked — crisp and bright'; }
  if (recipe.id === 'feast') { state.player.inventory.feast += 1; return 'Hollow feast laid out — eat it before the final night'; }
  return `${recipe.name} crafted`;
}

export const BASKET_FOODS = ['berries', 'mushrooms', 'honey', 'meals', 'greens', 'jam', 'stew', 'tart', 'feast'];

/** Move carried food into the nearest storage basket; returns how many items were stored. */
export function storeFoodInBasket(state) {
  const basket = state.nearestBasket;
  if (!basket) return 0;
  let moved = 0;
  for (const item of BASKET_FOODS) {
    moved += state.player.inventory[item];
    basket.stored[item] += state.player.inventory[item];
    state.player.inventory[item] = 0;
  }
  return moved;
}

/** Take all food back out of the nearest storage basket; returns how many items were taken. */
export function takeFoodFromBasket(state) {
  const basket = state.nearestBasket;
  if (!basket) return 0;
  let moved = 0;
  for (const item of BASKET_FOODS) {
    moved += basket.stored[item];
    state.player.inventory[item] += basket.stored[item];
    basket.stored[item] = 0;
  }
  return moved;
}
