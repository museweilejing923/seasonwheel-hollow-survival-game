// Screenshot scenes behind ?shot=cover|spring|summer|winter. Each scene plays the real
// rules forward with a survival autopilot: it walks to nodes and gathers them, crafts and
// builds through the same functions a player uses, eats, drinks, refuels the fire, swings
// at beasts, and shelters by the fire at night. The frame is what a real run looks like,
// and the same seed always gives the same frame.

import { DAY_SECONDS, TILE } from './config.js';
import { dist } from './random.js';
import { sunlightAt } from './seasons.js';
import { TILE_WATER, isWalkable, nearestNodeOfKind, nearestStructure, tileAt } from './world.js';

const MAX_STEPS = 60 * 60 * 14;

/** Steer the intent toward a world point for one step; returns the remaining distance. */
function steerTo(api, tx, ty, sprint) {
  const p = api.state.player;
  const d = dist(p.x, p.y, tx, ty);
  api.intent.moveX = Math.abs(tx - p.x) > 7 ? Math.sign(tx - p.x) : 0;
  api.intent.moveY = Math.abs(ty - p.y) > 7 ? Math.sign(ty - p.y) : 0;
  api.intent.sprint = Boolean(sprint);
  api.intent.aimX = tx;
  api.intent.aimY = ty;
  return d;
}

/**
 * Steer toward a point with obstacle avoidance: when the survivor barely moves while
 * trying to walk (a tree, rock or fence in the way), escape sideways, then backwards,
 * then the other side, until the way is clear.
 */
function steerAvoid(api, tx, ty, sprint) {
  const state = api.state;
  const p = state.player;
  if (!state._nav) state._nav = { lastX: p.x, lastY: p.y, stuck: 0, sidestep: 0, escapes: 0, moveX: 0, moveY: 0 };
  const nav = state._nav;
  const moved = Math.abs(p.x - nav.lastX) + Math.abs(p.y - nav.lastY);
  nav.lastX = p.x;
  nav.lastY = p.y;
  if (nav.sidestep > 0) {
    nav.sidestep -= 1;
    api.intent.moveX = nav.moveX;
    api.intent.moveY = nav.moveY;
    api.intent.sprint = Boolean(sprint);
    api.intent.aimX = tx;
    api.intent.aimY = ty;
    return dist(p.x, p.y, tx, ty);
  }
  const d = steerTo(api, tx, ty, sprint);
  if ((api.intent.moveX !== 0 || api.intent.moveY !== 0) && moved < 0.4) {
    nav.stuck += 1;
    if (nav.stuck >= 3) {
      nav.stuck = 0;
      nav.escapes += 1;
      nav.sidestep = 20;
      const dx = Math.sign(tx - p.x);
      const dy = Math.sign(ty - p.y);
      if (nav.escapes % 3 === 2) {
        nav.moveX = -dx;
        nav.moveY = -dy;
      } else if (Math.abs(ty - p.y) > Math.abs(tx - p.x)) {
        nav.moveX = nav.escapes % 2 === 0 ? 1 : -1;
        nav.moveY = 0;
      } else {
        nav.moveX = 0;
        nav.moveY = nav.escapes % 2 === 0 ? 1 : -1;
      }
      if (nav.moveX === 0 && nav.moveY === 0) nav.moveY = 1;
    }
  } else {
    nav.stuck = 0;
  }
  return d;
}

/** Stop all movement intent. */
function standStill(api) {
  api.intent.moveX = 0;
  api.intent.moveY = 0;
  api.intent.sprint = false;
  api.intent.gather = false;
}

/** Walk to a point, sidestepping obstacles, giving up when arrived or out of patience. */
function walkTo(api, tx, ty, sprint, fight) {
  for (let i = 0; i < 60 * 30; i += 1) {
    eatIfHungry(api);
    if (fight !== false) defend(api);
    if (api.state.player.warmth < 26 || api.state.player.warmth > 88) break;
    if (steerAvoid(api, tx, ty, sprint) < 24) break;
    api.step();
  }
  standStill(api);
}

/** Swing at the nearest beast within reach; returns true when a swing was thrown. */
function defend(api) {
  const p = api.state.player;
  let nearest = null;
  let best = 150;
  for (const enemy of api.state.enemies) {
    const d = dist(p.x, p.y, enemy.x, enemy.y);
    if (d < best) { best = d; nearest = enemy; }
  }
  if (!nearest) return false;
  api.intent.aimX = nearest.x;
  api.intent.aimY = nearest.y;
  api.step();
  api.act('swing');
  return true;
}

/** Eat when hungry or hurt, keeping two berries back for cooking when possible. */
function eatIfHungry(api) {
  const p = api.state.player;
  if (p.health < 34 && p.inventory.feast > 0) {
    api.state.selectedSlot = 11;
    api.eatSelected();
    return;
  }
  if (p.health < 48 && p.inventory.stew > 0) {
    api.state.selectedSlot = 9;
    api.eatSelected();
    return;
  }
  if (p.health < 58 && p.inventory.meals > 0) {
    api.state.selectedSlot = 6;
    api.eatSelected();
    return;
  }
  if (p.health < 40 && p.inventory.honey > 0) {
    api.state.selectedSlot = 5;
    api.eatSelected();
    return;
  }
  if (p.hunger > 56) return;
  if (p.inventory.berries > 2) { api.state.selectedSlot = 3; api.eatSelected(); }
  else if (p.inventory.meals > 0 && p.hunger < 38) { api.state.selectedSlot = 6; api.eatSelected(); }
  else if (p.inventory.berries > 0) { api.state.selectedSlot = 3; api.eatSelected(); }
  else if (p.inventory.honey > 0 && p.hunger < 30) { api.state.selectedSlot = 5; api.eatSelected(); }
  else if (p.inventory.mushrooms > 1 && p.hunger < 26) { api.state.selectedSlot = 4; api.eatSelected(); }
}

/** The lit campfire nearest the player, or any campfire when none is lit. */
function campFire(api) {
  const p = api.state.player;
  const fire = nearestStructure(api.state.world, p.x, p.y, 'campfire', 5000);
  return fire;
}

/** Refuel the campfire when standing near it and it runs low. */
function tendFire(api) {
  const fire = campFire(api);
  if (!fire) return;
  const p = api.state.player;
  if (dist(p.x, p.y, fire.x, fire.y) < 100 && fire.fuel < 110 && p.inventory.wood > 0) api.interact();
}

/**
 * One survival step for idle stretches: eat, fight, cook at the fire, keep warm by the
 * fire at night, cool off at the pond or shade sail in summer heat, and refuel the fire.
 */
function surviveStep(api) {
  const state = api.state;
  const p = state.player;
  eatIfHungry(api);
  if (defend(api)) return;
  const night = sunlightAt(state.season, state.timeOfDay) < 0.35;
  const fire = campFire(api);
  if (fire && fire.fuel > 0 && dist(p.x, p.y, fire.x, fire.y) < 110
    && p.inventory.berries >= 4 && p.inventory.mushrooms >= 2 && p.inventory.meals < 2) {
    api.chooseRecipe('meal');
  }
  if (fire && fire.fuel > 0 && dist(p.x, p.y, fire.x, fire.y) < 110) {
    if (p.inventory.berries >= 6 && p.inventory.honey >= 1 && p.inventory.jam < 1) api.chooseRecipe('jam');
    else if (p.inventory.mushrooms >= 3 && p.inventory.greens >= 1 && p.inventory.stew < 1) api.chooseRecipe('stew');
    else if (state.day >= 6 && p.inventory.jam >= 1 && p.inventory.stew >= 1 && p.inventory.tart >= 1 && p.inventory.feast < 1) api.chooseRecipe('feast');
  }
  if (p.warmth > 76) {
    if (state.shelter && state.shelter.pond) {
      standStill(api);
      api.interact();
      api.step();
      return;
    }
    const sail = nearestStructure(state.world, p.x, p.y, 'sail', 5000);
    const pond = state.world.pond;
    if (sail && dist(p.x, p.y, sail.x, sail.y) < dist(p.x, p.y, pond.x, pond.y) && p.warmth < 86) {
      if (steerAvoid(api, sail.x + 20, sail.y + 30, true) < 30) standStill(api);
    } else {
      const shore = pondShore(api);
      if (steerAvoid(api, shore.x, shore.y, true) < 26) standStill(api);
    }
    api.step();
    return;
  }
  if (fire && fire.fuel <= 0 && p.inventory.wood > 0 && (night || p.warmth < 55)) {
    const spot = fireSpot(api);
    if (steerAvoid(api, spot.x, spot.y, true) < 30) {
      standStill(api);
      api.interact();
    }
    api.step();
    return;
  }
  if ((night || p.warmth < 44) && fire) {
    const spot = fireSpot(api);
    if (steerAvoid(api, spot.x, spot.y, p.warmth < 32) < 26) standStill(api);
    api.step();
    tendFire(api);
    return;
  }
  standStill(api);
  api.step();
  tendFire(api);
}

/** A walkable point on the pond shore nearest the player, beside the water itself. */
function pondShore(api) {
  const pond = api.state.world.pond;
  const p = api.state.player;
  let best = { x: pond.x - 200, y: pond.y + 120 };
  let bestDist = Infinity;
  for (let i = 0; i < 32; i += 1) {
    const a = (i / 32) * Math.PI * 2;
    for (const r of [180, 210, 240, 270, 300]) {
      const x = pond.x + Math.cos(a) * r;
      const y = pond.y + Math.sin(a) * r;
      if (!isWalkable(api.state.world, x, y, 15)) continue;
      const besideWater = tileAt(api.state.world, x + TILE, y) === TILE_WATER
        || tileAt(api.state.world, x - TILE, y) === TILE_WATER
        || tileAt(api.state.world, x, y + TILE) === TILE_WATER
        || tileAt(api.state.world, x, y - TILE) === TILE_WATER;
      if (!besideWater) continue;
      const d = dist(p.x, p.y, x, y);
      if (d < bestDist) { bestDist = d; best = { x, y }; }
    }
  }
  return best;
}

/** Bring warmth back into the comfort zone by the fire, pond or shade sail. */
function regulateWarmth(api) {
  const p = api.state.player;
  if (!campFire(api) && p.warmth < 42 && p.inventory.wood >= 3 && p.inventory.stone >= 2) {
    buildAt(api, 'campfire', 1, 1);
  }
  for (let i = 0; i < 60 * 30; i += 1) {
    const warmth = api.state.player.warmth;
    if (warmth >= 40 && warmth <= 78) break;
    surviveStep(api);
    if (api.state.screen === 'over') break;
  }
  standStill(api);
}

/** Gather one node of `kind`: walk to it and strike it until it yields, warming up as needed. */
function gatherKind(api, kind, fightBack) {
  const p = api.state.player;
  if (api.state.screen === 'over') return false;
  const node = nearestNodeOfKind(api.state.world, p.x, p.y, kind, 5000);
  if (!node) return false;
  for (let attempt = 0; attempt < 4 && node.available; attempt += 1) {
    regulateWarmth(api);
    walkTo(api, node.x, node.y + 34, true);
    api.intent.aimX = node.x;
    api.intent.aimY = node.y;
    for (let i = 0; i < 60 * 9 && node.available; i += 1) {
      if (p.warmth < 30 || p.warmth > 86) break;
      if (fightBack !== false && defend(api)) continue;
      api.intent.gather = true;
      api.intent.aimX = node.x;
      api.intent.aimY = node.y;
      api.step();
    }
    api.intent.gather = false;
  }
  return !node.available;
}

/** Gather `kind` until the inventory holds at least `target` of `item`. */
function gatherUntil(api, kind, item, target) {
  for (let i = 0; i < 16 && api.state.player.inventory[item] < target; i += 1) {
    if (!gatherKind(api, kind)) break;
  }
}

/** Build `kind` at a tile, trying nearby tiles when the first is blocked. */
function buildAtTile(api, kind, tx, ty) {
  const offsets = [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [2, 0], [0, 2], [-2, 0], [0, -2]];
  api.chooseRecipe(kind);
  for (const [dx, dy] of offsets) {
    if (api.placeBuildAt(kind, tx + dx, ty + dy)) {
      api.state.placingKind = null;
      api.refresh();
      return true;
    }
  }
  api.state.placingKind = null;
  api.refresh();
  return false;
}

/** Build `kind` at a camp-relative tile offset. */
function buildAt(api, kind, dxTiles, dyTiles) {
  const camp = api.state.world.campTile;
  return buildAtTile(api, kind, camp.tx + dxTiles, camp.ty + dyTiles);
}

/** A walkable standing spot beside the campfire, clear of fences and structures. */
function fireSpot(api) {
  const fire = campFire(api);
  if (!fire) return null;
  const offsets = [[-46, 34], [-52, 0], [0, 54], [-46, -34], [46, 34], [52, 0], [0, -54], [46, -34]];
  for (const [dx, dy] of offsets) {
    const x = fire.x + dx;
    const y = fire.y + dy;
    if (isWalkable(api.state.world, x, y, 15)) return { x, y };
  }
  return { x: fire.x - 46, y: fire.y + 34 };
}

/** Stand by the campfire, refuelling it first so cooking and warmth work. */
function standByFire(api, fightBack) {
  const fire = campFire(api);
  if (!fire) return;
  const spot = fireSpot(api);
  walkTo(api, spot.x, spot.y, false, fightBack);
  api.refresh();
  for (let i = 0; i < 3 && fire.fuel < 90 && api.state.player.inventory.wood > 0; i += 1) {
    api.interact();
    api.refresh();
  }
}

/** Cook meals at the fire while ingredients allow, keeping `keepBerries` in hand. */
function cookMeals(api, maxMeals) {
  standByFire(api);
  for (let i = 0; i < maxMeals; i += 1) {
    const p = api.state.player;
    if (p.inventory.berries < 2 || p.inventory.mushrooms < 1) break;
    api.chooseRecipe('meal');
  }
}

/** Play forward until the clock reaches `seconds` into the current day. */
function playUntil(api, seconds) {
  for (let i = 0; i < MAX_STEPS; i += 1) {
    if (api.state.timeOfDay >= seconds) break;
    surviveStep(api);
    if (api.state.screen === 'over') break;
  }
}

/** Play through whole days until `day` dawns, surviving each night by the fire. */
function playToDay(api, day) {
  for (let i = 0; i < MAX_STEPS && api.state.day < day; i += 1) {
    surviveStep(api);
    if (api.state.screen === 'over') break;
  }
}

/** Frame the camp for the camera: stand by the fire, face the nearest threat, eat a berry. */
function frameCamp(api) {
  standByFire(api);
  const p = api.state.player;
  let threat = null;
  let best = Infinity;
  for (const enemy of api.state.enemies) {
    const d = dist(p.x, p.y, enemy.x, enemy.y);
    if (d < best) { best = d; threat = enemy; }
  }
  if (threat) {
    api.intent.aimX = threat.x;
    api.intent.aimY = threat.y;
    if (threat.x < p.x) p.facing = -1;
    else p.facing = 1;
  }
  if (p.inventory.berries > 0 && p.hunger < 92) {
    api.state.selectedSlot = 3;
    api.eatSelected();
  }
  for (let i = 0; i < 8; i += 1) api.step();
  api.refresh();
}

/** Walk to the garden plot and plant or harvest it, whichever it needs. */
function tendGarden(api) {
  const garden = nearestStructure(api.state.world, api.state.player.x, api.state.player.y, 'garden', 5000);
  if (!garden) return;
  walkTo(api, garden.x + 42, garden.y + 30, false);
  api.refresh();
  api.interact();
  api.refresh();
}

/** The shared opening: axe and campfire first, then hut, fences, basket and garden. */
function buildCamp(api, withCanopy, withSail) {
  gatherUntil(api, 'tree', 'wood', 6);
  gatherUntil(api, 'rock', 'stone', 4);
  gatherUntil(api, 'grass', 'fiber', 2);
  api.chooseRecipe('axe');
  buildAt(api, 'campfire', 1, 1);
  api.chooseRecipe('torch');
  gatherUntil(api, 'bush', 'berries', 6);
  gatherUntil(api, 'tree', 'wood', 24);
  gatherUntil(api, 'rock', 'stone', 4);
  gatherUntil(api, 'grass', 'fiber', 14);
  buildAt(api, 'hut', -2, -1);
  buildAt(api, 'fence', 2, 0);
  buildAt(api, 'fence', 2, 1);
  buildAt(api, 'fence', 1, 2);
  buildAt(api, 'fence', 0, 2);
  buildAt(api, 'basket', -1, 1);
  buildAt(api, 'garden', -2, 1);
  if (withCanopy) buildAt(api, 'canopy', 0, -2);
  if (withSail) buildAt(api, 'sail', 3, -1);
  tendGarden(api);
  gatherUntil(api, 'bush', 'berries', 6);
  standByFire(api);
}

/**
 * Cover scene: Day 8 at winter dusk. The camp is stocked, the feast is eaten, the
 * cloak is on — and the Hollow Bear comes out of the golden dark toward the fire.
 */
function stageCover(api) {
  buildCamp(api, false, true);
  playToDay(api, 3);
  gatherUntil(api, 'shrooms', 'mushrooms', 4);
  gatherUntil(api, 'bush', 'berries', 6);
  tendGarden(api);
  cookMeals(api, 2);
  playToDay(api, 5);
  gatherKind(api, 'hive');
  gatherUntil(api, 'bush', 'berries', 6);
  gatherUntil(api, 'tree', 'wood', 8);
  playToDay(api, 7);
  gatherKind(api, 'hive');
  gatherKind(api, 'hive');
  gatherUntil(api, 'bush', 'berries', 8);
  gatherUntil(api, 'shrooms', 'mushrooms', 4);
  tendGarden(api);
  standByFire(api);
  api.chooseRecipe('jam');
  api.chooseRecipe('stew');
  api.chooseRecipe('tart');
  api.chooseRecipe('feast');
  gatherUntil(api, 'grass', 'fiber', 5);
  api.chooseRecipe('cloak');
  gatherUntil(api, 'tree', 'wood', 7);
  playToDay(api, 8);
  tendGarden(api);
  gatherUntil(api, 'tree', 'wood', 7);
  standByFire(api);
  playUntil(api, 50);
  let bear = null;
  for (let i = 0; i < 60 * 30; i += 1) {
    surviveStep(api);
    bear = api.state.enemies.find((e) => e.kind === 'hollowbear');
    if (bear && dist(bear.x, bear.y, api.state.player.x, api.state.player.y) < 300) break;
  }
  const fire = campFire(api);
  if (bear && fire) {
    const dx = fire.x - bear.x;
    const dy = fire.y - bear.y;
    const len = Math.hypot(dx, dy) || 1;
    walkTo(api, bear.x + (dx / len) * 150, bear.y + (dy / len) * 150, true, false);
  } else if (fire) {
    walkTo(api, fire.x - 62, fire.y + 56, true, false);
  }
  const p = api.state.player;
  bear = api.state.enemies.find((e) => e.kind === 'hollowbear') || bear;
  if (bear) {
    api.intent.aimX = bear.x;
    api.intent.aimY = bear.y;
    p.facing = bear.x < p.x ? -1 : 1;
  }
  if (p.inventory.stew > 0 && p.hunger < 94) {
    api.state.selectedSlot = 9;
    api.eatSelected();
  } else if (p.inventory.berries > 0 && p.hunger < 92) {
    api.state.selectedSlot = 3;
    api.eatSelected();
  }
  for (let i = 0; i < 3; i += 1) api.step();
  api.refresh();
}

/** Spring scene: Day 1, rain and blossom, garden planted, jam cooked, bees in pursuit. */
function stageSpring(api) {
  gatherUntil(api, 'tree', 'wood', 6);
  gatherUntil(api, 'rock', 'stone', 4);
  gatherUntil(api, 'grass', 'fiber', 2);
  api.chooseRecipe('axe');
  buildAt(api, 'campfire', 1, 1);
  api.chooseRecipe('torch');
  gatherUntil(api, 'tree', 'wood', 16);
  gatherUntil(api, 'grass', 'fiber', 14);
  buildAt(api, 'canopy', 0, -2);
  buildAt(api, 'hut', -2, -1);
  buildAt(api, 'basket', -1, 1);
  buildAt(api, 'garden', -2, 1);
  tendGarden(api);
  gatherKind(api, 'bush', false);
  gatherKind(api, 'bush', false);
  gatherKind(api, 'hive', false);
  standByFire(api, false);
  api.chooseRecipe('jam');
  const spot = fireSpot(api);
  if (spot) walkTo(api, spot.x, spot.y, true, false);
  for (let i = 0; i < 46; i += 1) {
    steerAvoid(api, api.state.player.x - 320, api.state.player.y + 30, true);
    api.step();
  }
  standStill(api);
  for (let i = 0; i < 60 * 6; i += 1) {
    standStill(api);
    api.step();
    const bees = api.state.enemies.filter((e) => e.kind === 'bee');
    const nearest = bees.reduce((m, b) => Math.min(m, dist(b.x, b.y, api.state.player.x, api.state.player.y)), Infinity);
    if (bees.length >= 2 && nearest < 230) break;
  }
  const p = api.state.player;
  const bee = api.state.enemies.find((e) => e.kind === 'bee');
  if (bee) {
    api.intent.aimX = bee.x;
    api.intent.aimY = bee.y;
    p.facing = bee.x < p.x ? -1 : 1;
  }
  if (p.inventory.berries > 0 && p.hunger < 92) {
    api.state.selectedSlot = 3;
    api.eatSelected();
  }
  for (let i = 0; i < 3; i += 1) api.step();
  api.refresh();
}

/** Summer scene: Day 2 midday at the pond, garden greens in hand, wasps hunting. */
function stageSummer(api) {
  buildCamp(api, false, true);
  playToDay(api, 2);
  tendGarden(api);
  gatherUntil(api, 'bush', 'berries', 6);
  gatherUntil(api, 'grass', 'fiber', 10);
  gatherUntil(api, 'tree', 'wood', 12);
  const shore = pondShore(api);
  walkTo(api, shore.x, shore.y, true);
  const tx = Math.floor(shore.x / TILE);
  const ty = Math.floor(shore.y / TILE);
  buildAtTile(api, 'sail', tx + 1, ty);
  buildAtTile(api, 'fence', tx + 2, ty + 1);
  buildAtTile(api, 'basket', tx + 3, ty + 1);
  buildAtTile(api, 'garden', tx + 1, ty + 1);
  const pondGarden = nearestStructure(api.state.world, shore.x, shore.y, 'garden', 400);
  if (pondGarden) {
    walkTo(api, pondGarden.x + 42, pondGarden.y + 30, false);
    api.refresh();
    api.interact();
    api.refresh();
  }
  playUntil(api, 66);
  for (let i = 0; i < 60 * 8; i += 1) {
    standStill(api);
    api.step();
    eatIfHungry(api);
    const wasp = api.state.enemies.find((e) => e.kind === 'wasp');
    if (wasp && dist(wasp.x, wasp.y, api.state.player.x, api.state.player.y) < 300) break;
  }
  gatherUntil(api, 'bush', 'berries', 4);
  gatherKind(api, 'shrooms');
  const shore2 = pondShore(api);
  walkTo(api, shore2.x, shore2.y, false, false);
  api.interact();
  const p = api.state.player;
  const wasp = api.state.enemies.find((e) => e.kind === 'wasp');
  if (wasp) {
    api.intent.aimX = wasp.x;
    api.intent.aimY = wasp.y;
    p.facing = wasp.x < p.x ? -1 : 1;
  }
  if (p.inventory.berries > 0 && p.hunger < 92) {
    api.state.selectedSlot = 3;
    api.eatSelected();
  }
  for (let i = 0; i < 6; i += 1) api.step();
  api.refresh();
}

/** Winter scene: Day 4 night, wolves at the firelight edge, cloak on, hut insulated. */
function stageWinter(api) {
  buildCamp(api, false, false);
  playToDay(api, 3);
  gatherUntil(api, 'shrooms', 'mushrooms', 4);
  gatherUntil(api, 'bush', 'berries', 5);
  tendGarden(api);
  cookMeals(api, 2);
  standByFire(api);
  api.chooseRecipe('stew');
  gatherUntil(api, 'grass', 'fiber', 9);
  api.chooseRecipe('cloak');
  gatherUntil(api, 'tree', 'wood', 9);
  gatherUntil(api, 'grass', 'fiber', 6);
  gatherUntil(api, 'rock', 'stone', 4);
  const hut = nearestStructure(api.state.world, api.state.player.x, api.state.player.y, 'hut', 5000);
  if (hut) walkTo(api, hut.x + 60, hut.y + 30, false);
  api.refresh();
  buildAt(api, 'insulate', -2, -1);
  playToDay(api, 4);
  gatherUntil(api, 'tree', 'wood', 7);
  standByFire(api);
  tendFire(api);
  playUntil(api, DAY_SECONDS * 0.5);
  for (let i = 0; i < 60 * 20; i += 1) {
    standStill(api);
    api.step();
    eatIfHungry(api);
    if (api.state.enemies.some((e) => e.kind === 'wolf')) break;
  }
  const p = api.state.player;
  let wolf = null;
  let best = Infinity;
  for (const enemy of api.state.enemies) {
    if (enemy.kind !== 'wolf') continue;
    const d = dist(enemy.x, enemy.y, p.x, p.y);
    if (d < best) { best = d; wolf = enemy; }
  }
  if (wolf) {
    for (let i = 0; i < 60 * 9; i += 1) {
      if (dist(wolf.x, wolf.y, p.x, p.y) < 205) break;
      steerAvoid(api, wolf.x, wolf.y, false);
      api.step();
    }
    standStill(api);
    api.intent.aimX = wolf.x;
    api.intent.aimY = wolf.y;
    p.facing = wolf.x < p.x ? -1 : 1;
  }
  if (p.inventory.meals > 0 && p.hunger < 92) {
    api.state.selectedSlot = 6;
    api.eatSelected();
  }
  for (let i = 0; i < 4; i += 1) api.step();
  api.refresh();
}

export { buildCamp, cookMeals, frameCamp, gatherUntil, playToDay, stageCover, stageSpring, stageSummer, stageWinter, surviveStep };

/** Stage the named screenshot scene by playing the real game forward. */
export function stageShot(name, api) {
  api.state.screen = 'play';
  if (name === 'spring') stageSpring(api);
  else if (name === 'summer') stageSummer(api);
  else if (name === 'winter') stageWinter(api);
  else stageCover(api);
  for (let i = 0; i < 12; i += 1) api.step();
  api.refresh();
}
