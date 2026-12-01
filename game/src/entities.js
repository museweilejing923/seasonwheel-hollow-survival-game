// Living things: the player and the seasonal threats. Bees defend spring honey,
// wasps own summer afternoons, the autumn bear comes for stored food at dusk, and winter
// wolves test the edge of the firelight. On the eighth day the Hollow Bear itself comes
// at dusk — twice the bear, and it does not leave. Each threat can be fought, fenced
// out, or outrun.

import { ENEMY_META, PLAYER, WIN_DAYS, WORLD_PX } from './config.js';
import { clamp, dist, randRange } from './random.js';
import { isNight, sunlightAt } from './seasons.js';
import { moveEntity, nearestStructure } from './world.js';

let nextEnemyId = 1;

/** Create the player at the world spawn with full vitals and empty pockets. */
export function createPlayer(spawn) {
  return {
    x: spawn.x,
    y: spawn.y,
    radius: PLAYER.radius,
    facing: 1,
    aimAngle: 0,
    health: 100,
    hunger: 88,
    warmth: 55,
    inventory: { wood: 0, stone: 0, fiber: 0, berries: 0, mushrooms: 0, honey: 0, meals: 0, greens: 0, jam: 0, stew: 0, tart: 0, feast: 0 },
    hasAxe: false,
    hasTorch: false,
    hasCloak: false,
    sprinting: false,
    moving: false,
    walkCycle: 0,
    swingTimer: 0,
    swingCooldown: 0,
    hurtTimer: 0,
    gatherTarget: null,
    gatherProgress: 0,
  };
}

/** Spawn one enemy of `kind` at (x, y). */
export function spawnEnemy(state, kind, x, y) {
  const meta = ENEMY_META[kind];
  const enemy = {
    id: nextEnemyId++,
    kind,
    x: clamp(x, 30, WORLD_PX.width - 30),
    y: clamp(y, 30, WORLD_PX.height - 30),
    radius: meta.radius,
    hp: meta.hp,
    maxHp: meta.hp,
    speed: meta.speed,
    damage: meta.damage,
    state: 'chase',
    timer: 0,
    stingCooldown: 0,
    hitFlash: 0,
    wobble: state.rng() * Math.PI * 2,
    hitsTaken: 0,
    stolen: false,
  };
  state.enemies.push(enemy);
  return enemy;
}

/** Loose a bee swarm from a disturbed hive. */
export function looseBees(state, hive, count) {
  for (let i = 0; i < count; i += 1) {
    spawnEnemy(state, 'bee', hive.x + randRange(state.rng, -26, 26), hive.y + randRange(state.rng, -26, 26));
  }
}

/**
 * The season's threat schedule: wasps on summer afternoons, the bear at autumn dusk,
 * a wolf pack on winter nights, and a stray spring swarm near the flowers at midday.
 * Returns banner text when a threat arrives.
 */
export function scheduleThreats(state) {
  const season = state.season;
  const t = state.timeOfDay;
  const flags = state.threatFlags;
  if (season.id === 'spring' && !flags.springSwarm && t > 52 && t < 54) {
    flags.springSwarm = true;
    const p = state.player;
    looseBees(state, { x: p.x + 320, y: p.y - 140 }, 4 + state.year);
    return 'A bee swarm drifts over the blossom!';
  }
  if (season.id === 'summer' && !flags.summerWasps && t > 62 && t < 64) {
    flags.summerWasps = true;
    const p = state.player;
    for (let i = 0; i < 2 + state.year; i += 1) {
      spawnEnemy(state, 'wasp', p.x + randRange(state.rng, -420, 420), p.y + randRange(state.rng, -300, 300));
    }
    return 'Wasps are hunting in the heat!';
  }
  if (season.id === 'autumn' && !flags.autumnBear && sunlightAt(season, t) < 0.45 && t > 40) {
    flags.autumnBear = true;
    const p = state.player;
    const angle = state.rng() * Math.PI * 2;
    spawnEnemy(state, 'bear', p.x + Math.cos(angle) * 560, p.y + Math.sin(angle) * 420);
    return 'A bear is coming for your food!';
  }
  if (season.id === 'winter' && !flags.winterWolves && isNight(season, t)) {
    flags.winterWolves = true;
    const p = state.player;
    const pack = 2 + state.year;
    for (let i = 0; i < pack; i += 1) {
      const angle = (i / pack) * Math.PI * 2 + state.rng();
      spawnEnemy(state, 'wolf', p.x + Math.cos(angle) * 520, p.y + Math.sin(angle) * 380);
    }
    return 'Wolves are circling in the dark!';
  }
  if (state.day === WIN_DAYS && !flags.hollowBear && sunlightAt(season, t) < 0.75 && t > 30) {
    flags.hollowBear = true;
    const p = state.player;
    const angle = state.rng() * Math.PI * 2;
    spawnEnemy(state, 'hollowbear', p.x + Math.cos(angle) * 600, p.y + Math.sin(angle) * 440);
    return 'The Hollow Bear has come for the hollow!';
  }
  return '';
}

/** Move the player by the current intent, honouring sprint and world collision. */
export function movePlayer(state, intent, dt) {
  const player = state.player;
  player.sprinting = intent.sprint && (intent.moveX !== 0 || intent.moveY !== 0);
  const speed = player.sprinting ? PLAYER.sprintSpeed : PLAYER.speed;
  const len = Math.hypot(intent.moveX, intent.moveY) || 1;
  const dx = (intent.moveX / len) * speed * dt;
  const dy = (intent.moveY / len) * speed * dt;
  player.moving = intent.moveX !== 0 || intent.moveY !== 0;
  if (player.moving) {
    moveEntity(state.world, player, dx, dy);
    player.walkCycle += dt * (player.sprinting ? 11 : 8);
    if (intent.moveX !== 0) player.facing = intent.moveX > 0 ? 1 : -1;
    player.gatherTarget = null;
    player.gatherProgress = 0;
  }
  player.aimAngle = Math.atan2(intent.aimY - player.y, intent.aimX - player.x);
  if (player.swingCooldown > 0) player.swingCooldown -= dt;
  if (player.swingTimer > 0) player.swingTimer -= dt;
  if (player.hurtTimer > 0) player.hurtTimer -= dt;
}

/**
 * Swing the axe (or fists) toward the aim point: enemies in the arc take damage and
 * knockback. Returns the enemies hit, for sound and popups.
 */
export function swingAt(state) {
  const player = state.player;
  if (player.swingCooldown > 0) return [];
  player.swingCooldown = PLAYER.swingCooldown;
  player.swingTimer = 0.22;
  const damage = player.hasAxe ? 2 : 1;
  const hit = [];
  for (const enemy of state.enemies) {
    const d = dist(player.x, player.y, enemy.x, enemy.y);
    if (d > PLAYER.swingRange + enemy.radius) continue;
    const angle = Math.atan2(enemy.y - player.y, enemy.x - player.x);
    let diff = Math.abs(angle - player.aimAngle);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff > 1.15) continue;
    enemy.hp -= damage;
    enemy.hitsTaken += 1;
    enemy.hitFlash = 0.18;
    const knock = enemy.kind === 'bear' || enemy.kind === 'hollowbear' ? 8 : 34;
    moveEntity(state.world, enemy, Math.cos(angle) * knock, Math.sin(angle) * knock);
    hit.push(enemy);
  }
  return hit;
}

/** Damage the player, respecting the brief invulnerability after each hit. */
export function hurtPlayer(state, amount, sourceLabel) {
  const player = state.player;
  if (player.hurtTimer > 0) return false;
  player.hurtTimer = PLAYER.hurtInvulnerable;
  player.health = clamp(player.health - amount, 0, 100);
  state.lastHurtBy = sourceLabel;
  return true;
}

/** Steer an enemy toward a point, sliding around fences by chewing them when blocked. */
function chasePoint(state, enemy, tx, ty, dt, speedScale) {
  const d = dist(enemy.x, enemy.y, tx, ty);
  if (d < 4) return d;
  const step = enemy.speed * speedScale * dt;
  const dx = ((tx - enemy.x) / d) * step;
  const dy = ((ty - enemy.y) / d) * step;
  const beforeX = enemy.x;
  const beforeY = enemy.y;
  moveEntity(state.world, enemy, dx, dy);
  const moved = Math.abs(enemy.x - beforeX) + Math.abs(enemy.y - beforeY);
  if (moved < step * 0.25) {
    const fence = nearestStructure(state.world, enemy.x, enemy.y, 'fence', 46);
    if (fence) {
      fence.hp -= enemy.damage * dt * 2.2;
      enemy.timer = 0.2;
      if (fence.hp <= 0) state.events.push({ type: 'fenceBroken', x: fence.x, y: fence.y });
    }
  }
  return d;
}

/** One step of bee and wasp behaviour: chase, sting, then drift away when their timer ends. */
function updateFlyer(state, enemy, dt) {
  const player = state.player;
  enemy.wobble += dt * 9;
  enemy.timer += dt;
  const d = dist(enemy.x, enemy.y, player.x, player.y);
  const life = enemy.kind === 'bee' ? 26 : 70;
  if (enemy.timer > life) { enemy.state = 'leave'; }
  if (enemy.state === 'leave') {
    chasePoint(state, enemy, enemy.x + Math.cos(enemy.wobble) * 200, enemy.y - 240, dt, 1.1);
    if (enemy.timer > life + 4) enemy.hp = 0;
    return;
  }
  chasePoint(state, enemy, player.x + Math.sin(enemy.wobble) * 12, player.y + Math.cos(enemy.wobble * 1.3) * 10, dt, 1);
  enemy.stingCooldown -= dt;
  if (d < enemy.radius + player.radius + 4 && enemy.stingCooldown <= 0) {
    enemy.stingCooldown = 1.1;
    if (hurtPlayer(state, enemy.damage, enemy.kind === 'bee' ? 'bee stings' : 'wasp stings')) {
      state.events.push({ type: 'sting', x: player.x, y: player.y, kind: enemy.kind });
    }
  }
}

/**
 * One step of bear behaviour: raid the basket or the player's food, then lumber off.
 * The Hollow Bear raids the same way but never lumbers off: it stays until it falls
 * or the survivor does, and it does not flinch from firelight.
 */
function updateBear(state, enemy, dt) {
  const player = state.player;
  const hollow = enemy.kind === 'hollowbear';
  const basket = nearestStructure(state.world, enemy.x, enemy.y, 'basket', 4000);
  const target = basket && foodInBasket(basket) > 0 ? basket : player;
  const fire = nearestStructure(state.world, enemy.x, enemy.y, 'campfire', 170);
  const wary = !hollow && fire && fire.fuel > 0 ? 0.55 : 1;
  if (!hollow && (enemy.hitsTaken >= 4 || enemy.stolen)) {
    enemy.state = 'leave';
    chasePoint(state, enemy, enemy.x + (enemy.x - player.x), enemy.y + (enemy.y - player.y), dt, 1.15);
    if (dist(enemy.x, enemy.y, player.x, player.y) > 700) enemy.hp = 0;
    return;
  }
  const d = chasePoint(state, enemy, target.x, target.y, dt, wary);
  enemy.stingCooldown -= dt;
  if (target === basket && d < 44) {
    stealFromBasket(state, basket, enemy);
    if (hollow) enemy.stolen = false;
  } else if (target === player && d < enemy.radius + player.radius + 6 && enemy.stingCooldown <= 0) {
    enemy.stingCooldown = hollow ? 1.1 : 1.4;
    if (hurtPlayer(state, enemy.damage, hollow ? 'the Hollow Bear' : 'the bear')) {
      stealFromPlayer(state, enemy);
      if (hollow) enemy.stolen = false;
      state.events.push({ type: 'bearSwipe', x: player.x, y: player.y });
    }
  }
}

/** Count the food items stored in a basket. */
function foodInBasket(basket) {
  let total = 0;
  for (const item of STEAL_ORDER) total += basket.stored[item] || 0;
  return total;
}

const STEAL_ORDER = ['feast', 'stew', 'tart', 'jam', 'meals', 'honey', 'greens', 'berries', 'mushrooms'];

/** The bear empties up to three food items from the basket and leaves. */
function stealFromBasket(state, basket, enemy) {
  let taken = 0;
  for (const item of STEAL_ORDER) {
    while (basket.stored[item] > 0 && taken < 3) { basket.stored[item] -= 1; taken += 1; }
  }
  enemy.stolen = true;
  state.events.push({ type: 'bearStole', x: basket.x, y: basket.y, taken });
}

/** The bear snatches up to two food items from the player's pockets. */
function stealFromPlayer(state, enemy) {
  let taken = 0;
  for (const item of STEAL_ORDER) {
    while (state.player.inventory[item] > 0 && taken < 2) { state.player.inventory[item] -= 1; taken += 1; }
  }
  if (taken > 0) enemy.stolen = true;
}

/** One step of wolf behaviour: circle the firelight, lunge when the player leaves it. */
function updateWolf(state, enemy, dt) {
  const player = state.player;
  enemy.wobble += dt * 2.2;
  const d = dist(enemy.x, enemy.y, player.x, player.y);
  const light = state.lightRadius;
  const playerLit = light > 0 && d < light + 40;
  if (!isNight(state.season, state.timeOfDay)) {
    chasePoint(state, enemy, enemy.x + (enemy.x - player.x), enemy.y + (enemy.y - player.y), dt, 1.2);
    if (d > 640) enemy.hp = 0;
    return;
  }
  if (playerLit) {
    const orbit = enemy.wobble + enemy.id;
    const tx = player.x + Math.cos(orbit) * (light + 55);
    const ty = player.y + Math.sin(orbit) * (light + 45);
    chasePoint(state, enemy, tx, ty, dt, 0.92);
  } else {
    chasePoint(state, enemy, player.x, player.y, dt, 1);
  }
  enemy.stingCooldown -= dt;
  if (d < enemy.radius + player.radius + 5 && enemy.stingCooldown <= 0) {
    enemy.stingCooldown = 1.2;
    if (hurtPlayer(state, enemy.damage, 'wolves')) {
      state.events.push({ type: 'wolfBite', x: player.x, y: player.y });
    }
  }
}

/** Advance every enemy one step and remove the dead, reporting kills as events. */
export function updateEnemies(state, dt) {
  for (const enemy of state.enemies) {
    if (enemy.hitFlash > 0) enemy.hitFlash -= dt;
    if (enemy.kind === 'bee' || enemy.kind === 'wasp') updateFlyer(state, enemy, dt);
    else if (enemy.kind === 'bear' || enemy.kind === 'hollowbear') updateBear(state, enemy, dt);
    else if (enemy.kind === 'wolf') updateWolf(state, enemy, dt);
  }
  const survivors = [];
  for (const enemy of state.enemies) {
    if (enemy.hp > 0) survivors.push(enemy);
    else if (enemy.state !== 'leave') state.events.push({ type: 'kill', kind: enemy.kind, x: enemy.x, y: enemy.y });
  }
  state.enemies = survivors;
  state.world.structures = state.world.structures.filter((s) => s.kind !== 'fence' || s.hp > 0);
}
