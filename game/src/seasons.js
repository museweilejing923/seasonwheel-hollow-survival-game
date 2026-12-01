// The season wheel: spring, summer, autumn and winter turn one per day, and each season
// rewrites the hollow's colours, weather, food and threat. Preparing for tomorrow's season
// is the game's core decision, so the forecast always names what is coming.

import { DAY_SECONDS, VITALS } from './config.js';
import { clamp, lerp } from './random.js';

export const SEASONS = [
  {
    id: 'spring',
    name: 'Spring',
    icon: '🌸',
    dawnBanner: 'Spring — rain, blossom and bees',
    forecast: 'Tomorrow: Summer — stock berries and find the pond',
    objective: 'Gather berries and fiber. Rain chills you: build a canopy or a fire.',
    threat: 'bee',
    daylight: 0.62,
    palette: {
      grassA: '#7fb85c', grassB: '#74ac52', dirt: '#9a7d55', water: '#5aa7c9',
      canopyA: '#f4b8cf', canopyB: '#8fce6e', canopyC: '#6db457', trunk: '#7a5230',
      accent: '#ffd7e8',
    },
    weather: 'rain',
    warmthRate: -0.55,
    hungerScale: 1,
    nodeBonus: { bush: 1.6, grass: 1.4, hive: 1.2, shrooms: 0.5 },
  },
  {
    id: 'summer',
    name: 'Summer',
    icon: '☀',
    dawnBanner: 'Summer — long light and wasps',
    forecast: 'Tomorrow: Autumn — cook meals before the bear comes',
    objective: 'Mind the midday heat: drink at the pond and rest in shade.',
    threat: 'wasp',
    daylight: 0.72,
    palette: {
      grassA: '#8fc95e', grassB: '#82bd54', dirt: '#a8895c', water: '#4fb3d9',
      canopyA: '#4f9e4d', canopyB: '#5fae52', canopyC: '#3f8a42', trunk: '#6e4a2c',
      accent: '#ffe9a3',
    },
    weather: 'heat',
    warmthRate: 0.72,
    hungerScale: 1.15,
    nodeBonus: { bush: 1.4, grass: 1.2, hive: 1.3, shrooms: 0.2 },
  },
  {
    id: 'autumn',
    name: 'Autumn',
    icon: '🍂',
    dawnBanner: 'Autumn — mushrooms ripen, bears wake hungry',
    forecast: 'Tomorrow: Winter — stockpile firewood and insulate the hut',
    objective: 'Cook meals and guard your food: a bear visits at dusk.',
    threat: 'bear',
    daylight: 0.56,
    palette: {
      grassA: '#b5a558', grassB: '#a8974e', dirt: '#96754d', water: '#5d97b5',
      canopyA: '#e8833a', canopyB: '#d95f35', canopyC: '#c9a13b', trunk: '#6b4527',
      accent: '#ffb36b',
    },
    weather: 'leaves',
    warmthRate: -0.12,
    hungerScale: 1.05,
    nodeBonus: { bush: 0.8, grass: 0.8, hive: 0.6, shrooms: 2.2 },
  },
  {
    id: 'winter',
    name: 'Winter',
    icon: '❄',
    dawnBanner: 'Winter — short days, long wolf nights',
    forecast: 'Tomorrow: Spring — hold on, the wheel is turning',
    objective: 'Stay by the fire after dark. Wolves circle the light. On Day 8, the Hollow Bear comes at dusk.',
    threat: 'wolf',
    daylight: 0.44,
    palette: {
      grassA: '#dfe9ee', grassB: '#d2dee6', dirt: '#b9c4cb', water: '#a9cfe3',
      canopyA: '#eef5f8', canopyB: '#d9e7ee', canopyC: '#c3d5df', trunk: '#5d4630',
      accent: '#ffffff',
    },
    weather: 'snow',
    warmthRate: -1.35,
    hungerScale: 1.2,
    nodeBonus: { bush: 0.15, grass: 0.4, hive: 0.1, shrooms: 0.4 },
  },
];

/** The season in force on `day` (1-based): the wheel turns once per dawn. */
export function seasonForDay(day) {
  return SEASONS[(day - 1) % SEASONS.length];
}

/** The season that arrives at the next dawn after `day`. */
export function nextSeasonForDay(day) {
  return SEASONS[day % SEASONS.length];
}

/** Which turn of the wheel `day` is in: days 1-4 are year 1, days 5-8 year 2, and so on. */
export function yearForDay(day) {
  return Math.floor((day - 1) / SEASONS.length) + 1;
}

/**
 * Sunlight at `timeOfDay` (0 at dawn, DAY_SECONDS at the next dawn) under `season`:
 * 0 is full night, 1 is full day, with dawn and dusk ramps shaped by the season's daylight.
 */
export function sunlightAt(season, timeOfDay) {
  const t = timeOfDay / DAY_SECONDS;
  const dayEnd = season.daylight;
  const dawn = 0.07;
  const dusk = 0.09;
  if (t < dawn) return lerp(0.12, 1, t / dawn);
  if (t < dayEnd - dusk) return 1;
  if (t < dayEnd) return lerp(1, 0.08, (t - (dayEnd - dusk)) / dusk);
  return 0.08;
}

/** A friendly name for the time of day, for the HUD clock. */
export function clockLabel(season, timeOfDay) {
  const t = timeOfDay / DAY_SECONDS;
  if (t < 0.07) return 'Dawn';
  if (t < season.daylight * 0.45) return 'Morning';
  if (t < season.daylight * 0.62) return 'Midday';
  if (t < season.daylight - 0.09) return 'Afternoon';
  if (t < season.daylight) return 'Dusk';
  if (t < 0.92) return 'Night';
  return 'Late night';
}

/** True while the sun is down enough for night threats and sleep. */
export function isNight(season, timeOfDay) {
  return sunlightAt(season, timeOfDay) < 0.35;
}

/**
 * Apply one step of seasonal pressure to the player's vitals: cold, heat, rain chill and
 * hunger, softened by shelter. `shelter` is { fire, hut, insulated, canopy, sail, pond }
 * booleans describing where the player stands this step.
 */
export function applySeasonVitals(player, season, timeOfDay, shelter, dt) {
  const sun = sunlightAt(season, timeOfDay);
  let warmthRate = season.warmthRate;
  if (season.id === 'summer') warmthRate *= sun > 0.7 ? 1.25 : 0.25;
  if (season.id === 'winter') warmthRate *= sun > 0.5 ? 0.75 : 1.15;
  if (player.hasCloak && warmthRate < 0) warmthRate *= 0.5;
  if (shelter.pond && player.warmth > 60) warmthRate = -5;
  else if (shelter.fire) warmthRate = player.warmth < 72 ? VITALS.fireWarmth : -0.8;
  else if (shelter.insulated) warmthRate = player.warmth < 70 ? VITALS.insulatedWarmth : -0.5;
  else if (shelter.hut) warmthRate = player.warmth < 68 ? VITALS.hutWarmth : -0.3;
  else if (shelter.canopy && season.id === 'spring') warmthRate = 0.4;
  else if (shelter.sail && season.id === 'summer') warmthRate = -1.6;
  else if (shelter.pond) warmthRate = 1.2;
  player.warmth = clamp(player.warmth + warmthRate * dt, 0, VITALS.max);

  const sprinting = player.sprinting ? VITALS.sprintHungerScale : 1;
  player.hunger = clamp(player.hunger - VITALS.hungerDrain * season.hungerScale * sprinting * dt, 0, VITALS.max);

  if (player.hunger <= 0) player.health -= VITALS.starveDamage * dt;
  if (player.warmth < 18) player.health -= VITALS.freezeDamage * dt;
  if (player.warmth > 88) player.health -= VITALS.overheatDamage * dt;
  if (player.hunger > 55 && player.warmth >= VITALS.comfortLow && player.warmth <= VITALS.comfortHigh) {
    player.health = clamp(player.health + 0.35 * dt, 0, VITALS.max);
  }
  player.health = clamp(player.health, 0, VITALS.max);
}
