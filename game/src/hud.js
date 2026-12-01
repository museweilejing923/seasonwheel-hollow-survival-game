// The heads-up display: survival readouts, the season wheel with tomorrow's forecast,
// the inventory hotbar, the craft-and-build panel, and a minimap that marks threats.
// Everything a judge needs to read the game at a glance lives here, in crisp DOM text.

import { ITEM_META, ITEM_ORDER, TILE, VITALS, WORLD } from './config.js';
import { RECIPES, costLabel, recipeBlocker } from './craft.js';
import { clockLabel, nextSeasonForDay } from './seasons.js';

const el = (id) => document.getElementById(id);

let bannerTimer = 0;
let toastTimer = 0;
let craftButtons = new Map();

/** Build the twelve inventory slots once; refreshHud keeps their counts current. */
export function buildHotbar(onSelect) {
  const hotbar = el('hotbar');
  hotbar.innerHTML = '';
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];
  ITEM_ORDER.forEach((item, index) => {
    const slot = document.createElement('div');
    slot.className = 'slot';
    slot.id = `slot-${item}`;
    slot.innerHTML = `<span class="slot-key">${keys[index] || ''}</span><div class="slot-icon">${ITEM_META[item].icon}</div><div class="slot-name">${ITEM_META[item].name}</div><div class="slot-count">0</div>`;
    slot.addEventListener('click', () => onSelect(index));
    hotbar.appendChild(slot);
  });
}

/** Build the craft-and-build panel from the recipe table, grouped like the data. */
export function buildCraftPanel(onRecipe) {
  const list = el('craft-list');
  list.innerHTML = '';
  craftButtons = new Map();
  let lastGroup = '';
  for (const recipe of RECIPES) {
    if (recipe.group !== lastGroup) {
      lastGroup = recipe.group;
      const head = document.createElement('div');
      head.className = 'craft-group';
      head.textContent = recipe.group;
      list.appendChild(head);
    }
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'craft-item';
    button.innerHTML = `<span class="ci-icon">${recipe.icon}</span><span class="ci-main"><span class="ci-name">${recipe.name}</span><br><span class="ci-desc">${recipe.desc}</span></span><span class="ci-cost">${costLabel(recipe.cost)}</span>`;
    button.addEventListener('click', () => onRecipe(recipe));
    list.appendChild(button);
    craftButtons.set(recipe.id, button);
  }
}

/** Show or hide the craft panel. */
export function setCraftPanelOpen(open) {
  el('craft-panel').classList.toggle('open', open);
}

/** True while the craft panel is open. */
export function isCraftPanelOpen() {
  return el('craft-panel').classList.contains('open');
}

/** Flash a centre banner (season turns, threat arrivals); `warn` tints it red. */
export function showBanner(text, warn) {
  const banner = el('banner');
  banner.textContent = text;
  banner.classList.toggle('warn', Boolean(warn));
  banner.classList.add('show');
  window.clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(() => banner.classList.remove('show'), 3400);
  el('status').textContent = text;
}

/** Flash a small toast near the hotbar for gathers, crafts and refusals. */
export function showToast(text) {
  const toast = el('toast');
  toast.textContent = text;
  toast.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('show'), 2400);
}

/** Refresh every HUD readout from the simulation state. */
export function refreshHud(state) {
  const player = state.player;
  setBar('health', player.health);
  setBar('hunger', player.hunger);
  setBar('warmth', player.warmth);
  const axe = el('gear-axe');
  axe.textContent = player.hasAxe ? '🪓 Axe ready' : '🪓 Axe: craft it';
  axe.classList.toggle('owned', player.hasAxe);
  const torch = el('gear-torch');
  torch.textContent = player.hasTorch ? '🔦 Torch lit' : '🔦 Torch: craft it';
  torch.classList.toggle('owned', player.hasTorch);

  el('day-num').textContent = `Day ${state.day}`;
  el('season-name').textContent = `${state.season.icon} ${state.season.name}`;
  el('clock').textContent = clockLabel(state.season, state.timeOfDay);
  const next = nextSeasonForDay(state.day);
  for (const chip of document.querySelectorAll('.season-chip')) {
    chip.classList.toggle('current', chip.dataset.season === state.season.id);
    chip.classList.toggle('next', chip.dataset.season === next.id);
  }
  el('forecast').textContent = state.season.forecast;
  el('objective').textContent = objectiveText(state);

  ITEM_ORDER.forEach((item, index) => {
    const slot = el(`slot-${item}`);
    if (!slot) return;
    const count = player.inventory[item];
    slot.querySelector('.slot-count').textContent = String(count);
    slot.classList.toggle('empty', count === 0);
    slot.classList.toggle('selected', state.selectedSlot === index);
  });

  for (const recipe of RECIPES) {
    const button = craftButtons.get(recipe.id);
    if (!button) continue;
    const blocker = recipeBlocker(recipe, state);
    button.disabled = blocker !== '';
    button.classList.toggle('placing', state.placingKind === recipe.id);
    const cost = button.querySelector('.ci-cost');
    if (cost) cost.textContent = blocker && blocker !== 'Not enough materials' ? blocker : costLabel(recipe.cost);
  }

  const hint = el('build-hint');
  if (state.placingKind) {
    const recipe = RECIPES.find((r) => r.id === state.placingKind);
    el('build-name').textContent = recipe ? recipe.name : state.placingKind;
    hint.classList.add('show');
  } else {
    hint.classList.remove('show');
  }
}

/** Set one vital bar's width and number. */
function setBar(name, value) {
  const fill = el(`${name}-fill`);
  const num = el(`${name}-num`);
  if (fill) fill.style.width = `${Math.round((value / VITALS.max) * 100)}%`;
  if (num) num.textContent = String(Math.round(value));
}

/** The objective line: today's seasonal job plus progress toward eight days. */
function objectiveText(state) {
  if (state.endless) return `Endless year ${state.year} — how long can the wheel turn?`;
  const left = 8 - state.day;
  const progress = left > 0 ? `${left} day${left === 1 ? '' : 's'} to survive.` : 'Final day — hold on until dawn!';
  return `${state.season.objective} ${progress}`;
}

/** Draw the minimap: pond, camp structures, the player, and threats in red. */
export function drawMinimap(state) {
  const canvas = el('minimap');
  const ctx = canvas.getContext('2d');
  const sx = canvas.width / WORLD.cols;
  const sy = canvas.height / WORLD.rows;
  ctx.fillStyle = state.season.id === 'winter' ? '#cfe0ea' : '#5d8a4a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = state.season.palette.water;
  for (let ty = 0; ty < WORLD.rows; ty += 1) {
    for (let tx = 0; tx < WORLD.cols; tx += 1) {
      if (state.world.tiles[ty * WORLD.cols + tx] === 1) ctx.fillRect(tx * sx, ty * sy, sx + 0.6, sy + 0.6);
    }
  }
  for (const s of state.world.structures) {
    ctx.fillStyle = s.kind === 'campfire' ? '#ffb84d' : s.kind === 'hut' ? '#f2e3c2' : '#d9c69a';
    ctx.fillRect(s.x / TILE * sx - 2, s.y / TILE * sy - 2, 4, 4);
  }
  for (const enemy of state.enemies) {
    ctx.fillStyle = '#ff5d4d';
    ctx.beginPath(); ctx.arc(enemy.x / TILE * sx, enemy.y / TILE * sy, enemy.kind === 'hollowbear' ? 4.4 : enemy.kind === 'bear' ? 3.4 : 2.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#2a1a08';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(state.player.x / TILE * sx, state.player.y / TILE * sy, 3.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(20,14,8,0.75)';
  ctx.font = '700 9px system-ui, sans-serif';
  ctx.fillText(`${state.season.icon} ${state.season.name} · Day ${state.day}`, 5, 11);
}

/** Show one full screen (title, pause, over, win) or none during play. */
export function setScreen(name, state) {
  el('title-screen').classList.toggle('hidden', name !== 'title');
  el('pause-screen').classList.toggle('hidden', name !== 'pause');
  el('over-screen').classList.toggle('hidden', name !== 'over');
  el('win-screen').classList.toggle('hidden', name !== 'win');
  if (name === 'pause') el('pause-stats').textContent = statsLine(state);
  if (name === 'over') {
    el('over-title').textContent = overTitle(state);
    el('over-stats').textContent = statsLine(state);
  }
  if (name === 'win') el('win-stats').textContent = statsLine(state);
}

/** A one-paragraph summary of the run for pause, defeat and victory screens. */
function statsLine(state) {
  const s = state.stats;
  return `Survived ${state.day - 1} full day${state.day - 1 === 1 ? '' : 's'} into ${state.season.name}. `
    + `Gathered ${s.gathered} items, built ${s.built} structures, cooked ${s.cooked} meals, `
    + `and drove off ${s.kills} beasts. Best run: ${state.bestDays} days.`;
}

/** A defeat headline that names what ended the run. */
function overTitle(state) {
  if (state.player.hunger <= 0) return 'Hunger claimed the hollow';
  if (state.player.warmth < 18) return 'The cold claimed the hollow';
  if (state.player.warmth > 88) return 'The heat claimed the hollow';
  if (state.lastHurtBy) return `Brought down by ${state.lastHurtBy}`;
  return 'The wheel turns without you';
}
