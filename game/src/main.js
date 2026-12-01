// Seasonwheel Hollow main: game state, the fixed-step simulation, dawn transitions,
// gathering, eating, building and the win/lose flow. The season wheel turns at every
// dawn, so each day asks the player to prepare for a different season's threat.

import { BEST_KEY, DAY_SECONDS, FOODS, ITEM_ORDER, PLAYER, STEP, TILE, VIEW, VITALS, WIN_DAYS, WORLD_PX } from './config.js';
import { mulberry32, clamp, dist } from './random.js';
import { applySeasonVitals, isNight, seasonForDay, yearForDay } from './seasons.js';
import {
  burnFires, canPlaceAt, createWorld, growGardens, lightRadiusAt, nearestNode, nearestStructure,
  placeStructure, regrowAtDawn, shelterAt, strikeNode,
} from './world.js';
import { createPlayer, looseBees, movePlayer, scheduleThreats, swingAt, updateEnemies } from './entities.js';
import { BASKET_FOODS, canAfford, craftInHand, payCost, recipeBlocker, recipeById, storeFoodInBasket, takeFoodFromBasket } from './craft.js';
import { drawGame } from './render.js';
import { buildCraftPanel, buildHotbar, drawMinimap, isCraftPanelOpen, refreshHud, setCraftPanelOpen, setScreen, showBanner, showToast } from './hud.js';
import { bindInput, createIntent } from './input.js';
import {
  initAudio, sfxBear, sfxCraft, sfxDrink, sfxEat, sfxGather, sfxHit, sfxHurt,
  sfxLose, sfxSeason, sfxSting, sfxSwing, sfxWin, sfxWolf, toggleMute,
} from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const intent = createIntent();
const actions = [];

/** Create a fresh game state from a seed. */
export function createGame(seed) {
  const world = createWorld(seed);
  const state = {
    seed,
    world,
    player: createPlayer(world.spawn),
    enemies: [],
    day: 1,
    year: 1,
    season: seasonForDay(1),
    timeOfDay: 12,
    time: 0,
    rng: mulberry32(seed * 7919 + 13),
    camera: { x: 0, y: 0 },
    popups: [],
    events: [],
    stats: { gathered: 0, built: 0, cooked: 0, kills: 0 },
    selectedSlot: 3,
    placingKind: null,
    buildGhost: null,
    nearFire: false,
    nearHut: false,
    nearestBasket: null,
    lightRadius: 0,
    threatFlags: {},
    lastHurtBy: '',
    screen: 'title',
    endless: false,
    wonShown: false,
    drinkCooldown: 0,
    bestDays: Number(window.localStorage.getItem(BEST_KEY) || 0),
  };
  updateCamera(state);
  updateContext(state);
  return state;
}

let state = createGame(seedFromUrl());

/** The world seed from ?seed=, defaulting to 7 so every visit grows the same hollow. */
function seedFromUrl() {
  const seed = Number(new URLSearchParams(window.location.search).get('seed'));
  return Number.isInteger(seed) && seed > 0 ? seed : 7;
}

/** Convert a view-space point to world space through the camera. */
function toWorld(viewX, viewY) {
  return { x: viewX + state.camera.x, y: viewY + state.camera.y };
}

/** Keep the camera centred on the player, clamped to the world. */
function updateCamera(game) {
  game.camera.x = clamp(game.player.x - VIEW.width / 2, 0, Math.max(0, WORLD_PX.width - VIEW.width));
  game.camera.y = clamp(game.player.y - VIEW.height / 2, 0, Math.max(0, WORLD_PX.height - VIEW.height));
}

/** Refresh context flags the HUD and threats read: fire, hut, basket, light. */
function updateContext(game) {
  const p = game.player;
  const fire = nearestStructure(game.world, p.x, p.y, 'campfire', 120);
  game.nearFire = Boolean(fire && fire.fuel > 0);
  game.nearHut = Boolean(nearestStructure(game.world, p.x, p.y, 'hut', 130));
  game.nearestBasket = nearestStructure(game.world, p.x, p.y, 'basket', 110);
  game.lightRadius = lightRadiusAt(game.world, p);
  if (game.placingKind) {
    const tx = Math.floor(intent.aimX / TILE);
    const ty = Math.floor(intent.aimY / TILE);
    game.buildGhost = { kind: game.placingKind, tx, ty, valid: canPlaceAt(game.world, game.placingKind, tx, ty) };
  } else {
    game.buildGhost = null;
  }
}

/** Add a floating popup at a world position. */
export function addPopup(game, x, y, text, color) {
  game.popups.push({ x, y, text, color: color || '#ffe9a3', born: game.time });
  if (game.popups.length > 14) game.popups.shift();
}

/** Advance the simulation one fixed step under `stepIntent`. */
export function stepGame(game, stepIntent) {
  game.time += STEP;
  game.timeOfDay += STEP;
  if (game.drinkCooldown > 0) game.drinkCooldown -= STEP;
  movePlayer(game, stepIntent, STEP);
  updateGathering(game, stepIntent);
  const threatBanner = scheduleThreats(game);
  if (threatBanner) {
    showBanner(threatBanner, true);
    if (threatBanner.toLowerCase().includes('bear')) sfxBear();
    if (threatBanner.includes('Wolves')) sfxWolf();
    if (threatBanner.includes('bee') || threatBanner.includes('Wasps')) sfxSting();
  }
  updateEnemies(game, STEP);
  processEvents(game);
  growGardens(game.world, game.season, STEP);
  const shelter = shelterAt(game.world, game.player);
  game.shelter = shelter;
  applySeasonVitals(game.player, game.season, game.timeOfDay, shelter, STEP);
  for (const fire of burnFires(game.world, STEP)) {
    showToast('A campfire burned out — feed it wood with E');
    addPopup(game, fire.x, fire.y - 18, 'Fire out', '#ffb0a3');
  }
  game.popups = game.popups.filter((p) => game.time - p.born < 1.6);
  updateContext(game);
  updateCamera(game);
  if (game.timeOfDay >= DAY_SECONDS) dawnTransition(game);
  if (game.player.health <= 0 && game.screen === 'play') defeat(game);
}

/** Gathering: hold E (or click a node) to strike it until it yields. */
function updateGathering(game, stepIntent) {
  const player = game.player;
  let target = player.gatherTarget;
  if (stepIntent.gather) {
    target = nearestNode(game.world, player.x, player.y, PLAYER.gatherRange);
    player.gatherTarget = target;
  }
  if (!target || !target.available) {
    player.gatherTarget = null;
    player.gatherProgress = 0;
    return;
  }
  if (dist(player.x, player.y, target.x, target.y) > PLAYER.gatherRange + 14) {
    player.gatherTarget = null;
    player.gatherProgress = 0;
    return;
  }
  const seconds = player.hasAxe ? PLAYER.axeGatherSeconds : PLAYER.gatherSeconds;
  player.gatherProgress += STEP / seconds;
  if (player.gatherProgress < 1) return;
  player.gatherProgress = 0;
  const result = strikeNode(game.world, target, player.hasAxe);
  sfxGather();
  if (!result) return;
  for (const item of Object.keys(result.yields)) {
    player.inventory[item] += result.yields[item];
    game.stats.gathered += result.yields[item];
    addPopup(game, target.x, target.y - 22, `+${result.yields[item]} ${item}`);
  }
  if (result.disturbed) {
    looseBees(game, target, 4 + game.year);
    showBanner('The bees are furious!', true);
    sfxSting();
  }
  player.gatherTarget = null;
}

/** Turn enemy and world events into popups, sounds and stats. */
function processEvents(game) {
  for (const event of game.events) {
    if (event.type === 'kill') {
      game.stats.kills += 1;
      if (event.kind === 'hollowbear') {
        showBanner('The Hollow Bear is defeated — the hollow is yours!', true);
        addPopup(game, event.x, event.y - 24, 'Hollow Bear defeated!', '#ffe9a3');
        sfxWin();
      } else {
        addPopup(game, event.x, event.y - 16, 'Driven off!', '#b7e6a3');
      }
    } else if (event.type === 'sting') {
      sfxSting();
      sfxHurt();
      addPopup(game, event.x, event.y - 24, 'Stung!', '#ffb0a3');
    } else if (event.type === 'wolfBite' || event.type === 'bearSwipe') {
      sfxHurt();
      addPopup(game, event.x, event.y - 24, event.type === 'wolfBite' ? 'Bitten!' : 'Swiped!', '#ffb0a3');
    } else if (event.type === 'bearStole') {
      showBanner(`The bear stole ${event.taken} food and lumbered off`, true);
      addPopup(game, event.x, event.y - 20, `-${event.taken} food`, '#ffb0a3');
    } else if (event.type === 'fenceBroken') {
      showToast('A fence was chewed through!');
      addPopup(game, event.x, event.y - 16, 'Fence broken', '#ffb0a3');
    }
  }
  game.events = [];
}

/** Dawn: the wheel turns, nodes regrow, and surviving eight days wins the game. */
function dawnTransition(game) {
  game.day += 1;
  game.timeOfDay = 0;
  game.year = yearForDay(game.day);
  game.season = seasonForDay(game.day);
  game.threatFlags = {};
  game.enemies = game.enemies.filter((e) => e.kind === 'bee' || e.kind === 'wasp');
  regrowAtDawn(game.world, game.day, game.rng);
  showBanner(`${game.season.icon} Day ${game.day} — ${game.season.dawnBanner}`);
  showToast(game.season.forecast);
  sfxSeason();
  if (game.day > WIN_DAYS && !game.wonShown && !game.endless) {
    game.wonShown = true;
    game.screen = 'win';
    setScreen('win', game);
    sfxWin();
    saveBest(game);
  }
}

/** Record the best run length in this browser. */
function saveBest(game) {
  const days = game.day - 1;
  if (days > game.bestDays) {
    game.bestDays = days;
    window.localStorage.setItem(BEST_KEY, String(days));
  }
}

/** End the run when health reaches zero. */
function defeat(game) {
  game.screen = 'over';
  saveBest(game);
  setScreen('over', game);
  sfxLose();
}

/** Eat the selected hotbar item when it is food. */
export function eatSelected(game) {
  const player = game.player;
  const item = ITEM_ORDER[game.selectedSlot];
  const food = FOODS[item];
  if (!food || player.inventory[item] <= 0) {
    showToast(food ? `No ${food.label.toLowerCase()} left — gather some` : 'Pick a food slot, then press F');
    return;
  }
  player.inventory[item] -= 1;
  player.hunger = clamp(player.hunger + food.hunger, 0, VITALS.max);
  player.health = clamp(player.health + food.health, 0, VITALS.max);
  if (food.risky && game.rng() < 0.25) {
    player.health = clamp(player.health - 6, 0, VITALS.max);
    addPopup(game, player.x, player.y - 26, 'Bitter mushroom! -6', '#ffb0a3');
  } else {
    addPopup(game, player.x, player.y - 26, `+${food.hunger} hunger`, '#b7e6a3');
  }
  sfxEat();
}

/** Context interaction on E when no node is in reach: drink, refuel, basket, sleep. */
export function interact(game) {
  const player = game.player;
  const shelter = shelterAt(game.world, player);
  if (shelter.pond && player.warmth > 70 && game.drinkCooldown <= 0) {
    game.drinkCooldown = 1.2;
    player.warmth = clamp(player.warmth - 16, 0, VITALS.max);
    addPopup(game, player.x, player.y - 24, 'Cool water', '#a8dcf5');
    sfxDrink();
    return;
  }
  const fire = nearestStructure(game.world, player.x, player.y, 'campfire', 110);
  if (fire && (fire.fuel <= 0 || fire.fuel < 90) && player.inventory.wood > 0) {
    player.inventory.wood -= 1;
    fire.fuel += 70;
    addPopup(game, fire.x, fire.y - 20, 'Fire fed +70s');
    sfxCraft();
    return;
  }
  const garden = nearestStructure(game.world, player.x, player.y, 'garden', 110);
  if (garden) {
    if (garden.growth >= 1) {
      garden.growth = 0.3;
      player.inventory.greens += 2;
      game.stats.gathered += 2;
      addPopup(game, garden.x, garden.y - 22, '+2 greens', '#b7e6a3');
      sfxGather();
    } else if (garden.growth <= 0) {
      garden.growth = 0.06;
      addPopup(game, garden.x, garden.y - 22, 'Planted', '#b7e6a3');
      showToast('Garden planted — greens ripen with the seasons');
      sfxCraft();
    } else {
      showToast(`Greens are ${Math.round(garden.growth * 100)}% grown`);
    }
    return;
  }
  if (game.nearestBasket) {
    let carrying = 0;
    for (const item of BASKET_FOODS) carrying += player.inventory[item];
    if (carrying > 0) {
      const moved = storeFoodInBasket(game);
      showToast(`Stored ${moved} food in the basket`);
    } else {
      const moved = takeFoodFromBasket(game);
      showToast(moved > 0 ? `Took ${moved} food from the basket` : 'The basket is empty');
    }
    sfxGather();
    return;
  }
  const hut = nearestStructure(game.world, player.x, player.y, 'hut', 120);
  if (hut && isNight(game.season, game.timeOfDay)) {
    player.hunger = clamp(player.hunger - 10, 0, VITALS.max);
    player.health = clamp(player.health + 12, 0, VITALS.max);
    game.timeOfDay = DAY_SECONDS;
    showToast('You sleep until dawn…');
    return;
  }
  if (shelter.pond && game.drinkCooldown <= 0) {
    game.drinkCooldown = 1.2;
    player.warmth = clamp(player.warmth + (player.warmth > 55 ? -16 : 6), 0, VITALS.max);
    addPopup(game, player.x, player.y - 24, 'Cool water', '#a8dcf5');
    sfxDrink();
    return;
  }
  if (hut) showToast('Sleep here after dark with E');
  else if (fire) showToast('This fire is well fed');
  else showToast('Gather with E near trees, rocks and bushes');
}

/** Place the chosen build at a tile, paying its cost. Returns true on success. */
export function placeBuildAt(game, kind, tx, ty) {
  const recipe = recipeById(kind);
  if (!recipe || !canAfford(game.player.inventory, recipe.cost)) return false;
  if (!canPlaceAt(game.world, kind, tx, ty)) return false;
  payCost(game.player.inventory, recipe.cost);
  const placed = placeStructure(game.world, kind, tx, ty);
  if (!placed) return false;
  placed.bornAt = game.time;
  game.stats.built += 1;
  addPopup(game, placed.x, placed.y - 24, `${recipe.name} built`, '#b7e6a3');
  sfxCraft();
  return true;
}

/** Handle a craft-panel choice: craft in hand, or enter placement mode for builds. */
export function chooseRecipe(game, recipe) {
  const blocker = recipeBlocker(recipe, game);
  if (blocker) {
    showToast(blocker);
    return;
  }
  if (recipe.kind === 'build') {
    game.placingKind = recipe.id;
    setCraftPanelOpen(false);
    showToast(`Click the ground to place the ${recipe.name.toLowerCase()}`);
    updateContext(game);
    return;
  }
  const line = craftInHand(recipe, game);
  if (recipe.kind === 'food') game.stats.cooked += 1;
  showToast(line);
  sfxCraft();
}

/** A left click: place a build, target a node to gather, or swing toward the click. */
function handleClick(game) {
  if (game.placingKind) {
    const tx = Math.floor(intent.aimX / TILE);
    const ty = Math.floor(intent.aimY / TILE);
    if (placeBuildAt(game, game.placingKind, tx, ty)) {
      const recipe = recipeById(game.placingKind);
      if (game.placingKind !== 'fence' || !canAfford(game.player.inventory, recipe.cost)) {
        game.placingKind = null;
      }
    } else {
      showToast('Cannot build there');
    }
    updateContext(game);
    return;
  }
  const node = nearestNode(game.world, intent.aimX, intent.aimY, 60);
  if (node && dist(game.player.x, game.player.y, node.x, node.y) < PLAYER.gatherRange + 20) {
    game.player.gatherTarget = node;
    game.player.gatherProgress = 0;
    return;
  }
  swingNow(game);
}

/** Swing toward the aim point and report hits. */
function swingNow(game) {
  const hit = swingAt(game);
  sfxSwing();
  if (hit.length > 0) sfxHit();
}

/** Apply one queued one-shot action from the input layer. */
export function applyAction(game, action) {
  if (action === 'swing') swingNow(game);
  else if (action === 'eat') eatSelected(game);
  else if (action === 'click') handleClick(game);
  else if (action === 'cancelBuild') { game.placingKind = null; updateContext(game); }
  else if (action === 'craftPanel') setCraftPanelOpen(!isCraftPanelOpen());
  else if (action === 'mute') {
    const muted = toggleMute();
    document.getElementById('mute-toggle').textContent = muted ? '🔇' : '🔊';
  } else if (action === 'pause' || action === 'escape') {
    if (game.placingKind) { game.placingKind = null; updateContext(game); return; }
    if (game.screen === 'play') { game.screen = 'pause'; setScreen('pause', game); }
    else if (game.screen === 'pause') { game.screen = 'play'; setScreen('none', game); }
  } else if (action.startsWith('select:')) {
    game.selectedSlot = Number(action.split(':')[1]);
  }
}

/** Restart the run from Day 1 with the same seed. */
function restart() {
  state = createGame(seedFromUrl());
  state.screen = 'play';
  setScreen('none', state);
  showBanner(`${state.season.icon} Day 1 — ${state.season.dawnBanner}`);
}

/** Wire buttons and panels, then start the loop (or stage a screenshot scene). */
function boot() {
  buildHotbar((index) => { state.selectedSlot = index; });
  buildCraftPanel((recipe) => chooseRecipe(state, recipe));
  bindInput(canvas, intent, actions, toWorld);
  const startRun = () => {
    initAudio();
    state.screen = 'play';
    setScreen('none', state);
    showBanner(`${state.season.icon} Day 1 — ${state.season.dawnBanner}`);
  };
  document.getElementById('start-button').addEventListener('click', startRun);
  window.addEventListener('keydown', (event) => {
    if (state.screen === 'title' && (event.code === 'Enter' || event.code === 'Space')) {
      event.preventDefault();
      startRun();
    }
  });
  document.getElementById('resume-button').addEventListener('click', () => { state.screen = 'play'; setScreen('none', state); });
  document.getElementById('restart-button').addEventListener('click', restart);
  document.getElementById('again-button').addEventListener('click', restart);
  document.getElementById('win-restart-button').addEventListener('click', restart);
  document.getElementById('endless-button').addEventListener('click', () => {
    state.endless = true;
    state.screen = 'play';
    setScreen('none', state);
  });
  document.getElementById('craft-toggle').addEventListener('click', () => setCraftPanelOpen(!isCraftPanelOpen()));
  document.getElementById('craft-close').addEventListener('click', () => setCraftPanelOpen(false));
  document.getElementById('mute-toggle').addEventListener('click', () => applyAction(state, 'mute'));

  const shot = new URLSearchParams(window.location.search).get('shot');
  if (shot) {
    stageShot(shot, shotApi());
    state.screen = 'play';
    setScreen('none', state);
    document.getElementById('toast').classList.remove('show');
    showBanner(`${state.season.icon} Day ${state.day} — ${state.season.dawnBanner}`);
    drawGame(ctx, state);
    refreshHud(state);
    drawMinimap(state);
    window.__shotReady = true;
    return;
  }
  setScreen('title', state);
  requestAnimationFrame(frame);
}

/** The api the screenshot staging drives: the same step, actions and recipes as play. */
function shotApi() {
  return {
    get state() { return state; },
    intent,
    step: () => stepGame(state, intent),
    act: (action) => applyAction(state, action),
    chooseRecipe: (id) => chooseRecipe(state, recipeById(id)),
    placeBuildAt: (kind, tx, ty) => placeBuildAt(state, kind, tx, ty),
    eatSelected: () => eatSelected(state),
    interact: () => interact(state),
    popup: (x, y, text, color) => addPopup(state, x, y, text, color),
    refresh: () => { updateContext(state); updateCamera(state); },
  };
}

let lastFrame = 0;
let accumulator = 0;

/** The render loop: fixed-step simulation, one draw per animation frame. */
function frame(now) {
  requestAnimationFrame(frame);
  if (!lastFrame) lastFrame = now;
  accumulator += Math.min(0.25, (now - lastFrame) / 1000);
  lastFrame = now;
  while (actions.length > 0) {
    const action = actions.shift();
    if (state.screen === 'play' || action === 'escape' || action === 'pause') applyAction(state, action);
  }
  if (state.screen === 'play') {
    if (intent.gather && !nearestNode(state.world, state.player.x, state.player.y, PLAYER.gatherRange)) {
      // E with nothing to gather becomes the context interaction, once per press.
      if (!frame.eHeld) { interact(state); frame.eHeld = true; }
    } else {
      frame.eHeld = false;
    }
    while (accumulator >= STEP) {
      stepGame(state, intent);
      accumulator -= STEP;
    }
  } else {
    accumulator = 0;
  }
  drawGame(ctx, state);
  refreshHud(state);
  drawMinimap(state);
}

boot();
