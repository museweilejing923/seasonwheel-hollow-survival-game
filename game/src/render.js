// Rendering the hollow: seasonal ground and trees, hand-drawn structures and beasts,
// day-night light with firelight cut into the dark, and weather that matches the season.
// Everything is drawn from simulation state and sim time, so a staged scene replays exactly.

import { TILE, VIEW, VITALS, WORLD, WORLD_PX } from './config.js';
import { clamp, tileHash } from './random.js';
import { sunlightAt } from './seasons.js';
import { TILE_DIRT, TILE_WATER } from './world.js';

const overlay = document.createElement('canvas');
overlay.width = VIEW.width;
overlay.height = VIEW.height;
const overlayCtx = overlay.getContext('2d');

/** Draw one full frame: world, structures, creatures, light, weather and popups. */
export function drawGame(ctx, state) {
  const cam = state.camera;
  ctx.save();
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  drawGround(ctx, state, cam);
  drawNodes(ctx, state, cam);
  drawStructures(ctx, state, cam);
  drawBuildGhost(ctx, state, cam);
  drawEnemies(ctx, state, cam);
  drawPlayer(ctx, state, cam);
  drawGatherRing(ctx, state, cam);
  ctx.restore();
  drawLighting(ctx, state, cam);
  drawWeather(ctx, state);
  drawPopups(ctx, state, cam);
  drawVignette(ctx, state);
}

/** Tile ground with seasonal colour, worn dirt, pond water and per-tile decoration. */
function drawGround(ctx, state, cam) {
  const palette = state.season.palette;
  const tx0 = Math.max(0, Math.floor(cam.x / TILE));
  const ty0 = Math.max(0, Math.floor(cam.y / TILE));
  const tx1 = Math.min(WORLD.cols - 1, tx0 + Math.ceil(VIEW.width / TILE) + 1);
  const ty1 = Math.min(WORLD.rows - 1, ty0 + Math.ceil(VIEW.height / TILE) + 1);
  for (let ty = ty0; ty <= ty1; ty += 1) {
    for (let tx = tx0; tx <= tx1; tx += 1) {
      const tile = state.world.tiles[ty * WORLD.cols + tx];
      const x = tx * TILE - cam.x;
      const y = ty * TILE - cam.y;
      const h = tileHash(tx, ty);
      if (tile === TILE_WATER) {
        ctx.fillStyle = palette.water;
        ctx.fillRect(x, y, TILE + 1, TILE + 1);
        ctx.fillStyle = state.season.id === 'winter' ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.22)';
        const shimmer = Math.sin(state.time * 1.6 + h * 9) * 5;
        ctx.fillRect(x + 8 + h * 18, y + 14 + shimmer * 0.3, 16, 2.5);
        ctx.fillRect(x + 16 - h * 10, y + 30 - shimmer * 0.3, 11, 2);
        continue;
      }
      const patch = tileHash(tx >> 1, ty >> 1);
      ctx.fillStyle = tile === TILE_DIRT ? palette.dirt : (patch > 0.52 ? palette.grassA : palette.grassB);
      ctx.fillRect(x, y, TILE + 1, TILE + 1);
      if (tile !== TILE_DIRT && h > 0.35) {
        ctx.fillStyle = h > 0.68 ? 'rgba(255,255,255,0.05)' : 'rgba(30,50,20,0.06)';
        ctx.beginPath(); ctx.arc(x + 8 + h * 30, y + 10 + h * 26, 5 + h * 7, 0, Math.PI * 2); ctx.fill();
      }
      drawGroundDecor(ctx, state, x, y, h);
    }
  }
  drawWorldEdge(ctx, state, cam);
}

/** Flowers, leaf litter, pebbles and snow sparkle scattered by tile hash, per season. */
function drawGroundDecor(ctx, state, x, y, h) {
  const season = state.season.id;
  const h2 = tileHash(x * 0.37 + 11, y * 0.53 + 7);
  if (season === 'spring' && h > 0.62) {
    ctx.fillStyle = h > 0.85 ? '#ffffff' : '#ffb7d5';
    ctx.beginPath(); ctx.arc(x + 10 + h * 26, y + 12 + h * 20, 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath(); ctx.arc(x + 12 + h * 22, y + 26 - h * 8, 1.8, 0, Math.PI * 2); ctx.fill();
  } else if (season === 'summer' && h > 0.7) {
    ctx.fillStyle = '#fff3a6';
    ctx.beginPath(); ctx.arc(x + 8 + h * 28, y + 10 + h * 24, 2, 0, Math.PI * 2); ctx.fill();
  } else if (season === 'autumn' && h > 0.45) {
    ctx.fillStyle = h > 0.75 ? '#c96a2e' : '#a85a2a';
    ctx.save();
    ctx.translate(x + 10 + h * 24, y + 12 + h * 20);
    ctx.rotate(h * 3);
    ctx.fillRect(-3, -1.6, 6, 3.2);
    ctx.restore();
  } else if (season === 'winter' && h > 0.55) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(x + 9 + h * 26, y + 11 + h * 22, 1.7, 0, Math.PI * 2); ctx.fill();
  }
  if (h2 > 0.72) {
    ctx.fillStyle = season === 'winter' ? 'rgba(150,165,175,0.55)' : 'rgba(120,110,95,0.5)';
    ctx.beginPath(); ctx.ellipse(x + 8 + h2 * 28, y + 30 - h2 * 10, 2.6 + h2 * 2, 1.6 + h2, h2 * 2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.ellipse(x + 7 + h2 * 28, y + 29 - h2 * 10, 1.2, 0.7, 0, 0, Math.PI * 2); ctx.fill();
  }
  if (h < 0.42) {
    ctx.strokeStyle = season === 'winter' ? 'rgba(120,140,150,0.5)' : 'rgba(60,90,40,0.4)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x + 12 + h * 30, y + 34);
    ctx.lineTo(x + 14 + h * 30, y + 27);
    ctx.moveTo(x + 17 + h * 30, y + 34);
    ctx.lineTo(x + 20 + h * 30, y + 28);
    ctx.moveTo(x + 22 + h * 30, y + 35);
    ctx.lineTo(x + 26 + h * 30, y + 29);
    ctx.stroke();
  }
}

/** A soft dark rim where the world ends, so the hollow feels enclosed. */
function drawWorldEdge(ctx, state, cam) {
  ctx.strokeStyle = 'rgba(30,40,26,0.55)';
  ctx.lineWidth = 10;
  ctx.strokeRect(-cam.x + 5, -cam.y + 5, WORLD_PX.width - 10, WORLD_PX.height - 10);
}

/** Every resource node in view, dressed for the season. */
function drawNodes(ctx, state, cam) {
  const nodes = state.world.nodes
    .filter((n) => n.x > cam.x - 70 && n.x < cam.x + VIEW.width + 70 && n.y > cam.y - 90 && n.y < cam.y + VIEW.height + 70)
    .sort((a, b) => a.y - b.y);
  for (const node of nodes) {
    const x = node.x - cam.x;
    const y = node.y - cam.y;
    if (node.kind === 'tree') drawTree(ctx, state, node, x, y);
    else if (node.kind === 'rock') drawRock(ctx, state, node, x, y);
    else if (node.kind === 'grass') drawGrassTuft(ctx, state, node, x, y);
    else if (node.kind === 'bush') drawBush(ctx, state, node, x, y);
    else if (node.kind === 'shrooms') drawShrooms(ctx, state, node, x, y);
    else if (node.kind === 'hive') drawHive(ctx, state, node, x, y);
  }
}

/** A tree: trunk, seasonal canopy, blossom in spring, bare snowy branches in winter. */
function drawTree(ctx, state, node, x, y) {
  const palette = state.season.palette;
  const sway = Math.sin(state.time * 1.1 + node.sway) * 1.6;
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath(); ctx.ellipse(x, y + 14, 20, 6, 0, 0, Math.PI * 2); ctx.fill();
  if (!node.available) {
    ctx.fillStyle = palette.trunk;
    ctx.fillRect(x - 6, y + 2, 12, 12);
    ctx.fillStyle = '#c9a06b';
    ctx.beginPath(); ctx.ellipse(x, y + 2, 6, 3, 0, 0, Math.PI * 2); ctx.fill();
    return;
  }
  ctx.fillStyle = palette.trunk;
  ctx.fillRect(x - 4, y - 6, 8, 22);
  if (state.season.id === 'winter') {
    ctx.strokeStyle = palette.trunk;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, y - 4); ctx.lineTo(x - 14 + sway, y - 24);
    ctx.moveTo(x, y - 8); ctx.lineTo(x + 13 + sway, y - 28);
    ctx.moveTo(x, y - 12); ctx.lineTo(x + 2 + sway, y - 34);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.ellipse(x - 8 + sway, y - 20, 9, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 9 + sway, y - 26, 8, 3.6, 0, 0, Math.PI * 2); ctx.fill();
    return;
  }
  const colors = [palette.canopyA, palette.canopyB, palette.canopyC];
  const main = colors[Math.floor(node.variant * 3) % 3];
  ctx.fillStyle = main;
  ctx.beginPath(); ctx.arc(x + sway, y - 24, 21, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = colors[(Math.floor(node.variant * 3) + 1) % 3];
  ctx.beginPath(); ctx.arc(x - 13 + sway, y - 14, 14, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 13 + sway, y - 15, 15, 0, Math.PI * 2); ctx.fill();
  if (state.season.id === 'spring') {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 5; i += 1) {
      const a = node.variant * 9 + i * 1.7;
      ctx.beginPath(); ctx.arc(x + sway + Math.cos(a) * 13, y - 22 + Math.sin(a) * 9, 2.2, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (state.season.id === 'autumn') {
    ctx.fillStyle = 'rgba(255,180,90,0.55)';
    ctx.beginPath(); ctx.arc(x - 6 + sway, y - 28, 7, 0, Math.PI * 2); ctx.fill();
  }
}

/** A grey rock cluster, snow-capped in winter, rubble once mined. */
function drawRock(ctx, state, node, x, y) {
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath(); ctx.ellipse(x, y + 10, 17, 5, 0, 0, Math.PI * 2); ctx.fill();
  if (!node.available) {
    ctx.fillStyle = '#8d9299';
    ctx.beginPath(); ctx.arc(x - 6, y + 6, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 6, y + 7, 4, 0, Math.PI * 2); ctx.fill();
    return;
  }
  ctx.fillStyle = '#9aa1a8';
  ctx.beginPath();
  ctx.moveTo(x - 15, y + 9); ctx.lineTo(x - 9, y - 8); ctx.lineTo(x + 2, y - 14);
  ctx.lineTo(x + 13, y - 6); ctx.lineTo(x + 15, y + 9);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7e868f';
  ctx.beginPath();
  ctx.moveTo(x + 2, y - 14); ctx.lineTo(x + 13, y - 6); ctx.lineTo(x + 15, y + 9); ctx.lineTo(x + 4, y + 9);
  ctx.closePath(); ctx.fill();
  if (state.season.id === 'winter') {
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath(); ctx.ellipse(x + 1, y - 12, 9, 3.4, 0, 0, Math.PI * 2); ctx.fill();
  }
}

/** A grass tuft that yields fiber, taller in spring and summer. */
function drawGrassTuft(ctx, state, node, x, y) {
  if (!node.available) return;
  const tall = state.season.id === 'winter' ? 7 : 13;
  ctx.strokeStyle = state.season.id === 'autumn' ? '#b39a4a' : state.season.id === 'winter' ? '#a9b8a4' : '#4e8a3d';
  ctx.lineWidth = 2;
  const sway = Math.sin(state.time * 1.6 + node.sway) * 1.5;
  ctx.beginPath();
  for (let i = -2; i <= 2; i += 1) {
    ctx.moveTo(x + i * 3, y + 6);
    ctx.quadraticCurveTo(x + i * 3 + sway, y - tall * 0.6, x + i * 4 + sway * 1.6, y - tall);
  }
  ctx.stroke();
}

/** A berry bush: green and dotted with fruit in season, bare twigs in winter. */
function drawBush(ctx, state, node, x, y) {
  ctx.fillStyle = 'rgba(0,0,0,0.15)';
  ctx.beginPath(); ctx.ellipse(x, y + 10, 16, 5, 0, 0, Math.PI * 2); ctx.fill();
  if (state.season.id === 'winter') {
    ctx.strokeStyle = '#6b4a30';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x, y + 8); ctx.lineTo(x - 10, y - 8);
    ctx.moveTo(x, y + 8); ctx.lineTo(x + 2, y - 12);
    ctx.moveTo(x, y + 8); ctx.lineTo(x + 11, y - 6);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.ellipse(x + 1, y - 10, 7, 3, 0, 0, Math.PI * 2); ctx.fill();
    return;
  }
  ctx.fillStyle = state.season.id === 'autumn' ? '#7d8f43' : '#4f9440';
  ctx.beginPath(); ctx.arc(x, y - 2, 14, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x - 9, y + 3, 9, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 9, y + 3, 9, 0, Math.PI * 2); ctx.fill();
  if (node.available) {
    ctx.fillStyle = '#4a5fd9';
    for (let i = 0; i < 7; i += 1) {
      const a = node.variant * 7 + i * 0.95;
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * 9, y - 1 + Math.sin(a) * 6, 2.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.arc(x - 3, y - 5, 1.2, 0, Math.PI * 2); ctx.fill();
  }
}

/** A mushroom patch, plentiful in autumn. */
function drawShrooms(ctx, state, node, x, y) {
  if (!node.available) return;
  for (let i = 0; i < 4; i += 1) {
    const ox = (i - 1.5) * 8 + (node.variant - 0.5) * 4;
    const oy = (i % 2) * 5;
    ctx.fillStyle = '#efe6d4';
    ctx.fillRect(x + ox - 1.6, y + oy - 2, 3.2, 6);
    ctx.fillStyle = i % 2 ? '#c95f3d' : '#b44a32';
    ctx.beginPath(); ctx.arc(x + ox, y + oy - 2, 5.4, Math.PI, 0); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.arc(x + ox - 1.6, y + oy - 4.6, 1.1, 0, Math.PI * 2); ctx.fill();
  }
}

/** A beehive hanging from a branch stub, with two lazy bees when full. */
function drawHive(ctx, state, node, x, y) {
  ctx.strokeStyle = '#6b4a30';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x - 12, y - 18); ctx.lineTo(x + 4, y - 14); ctx.stroke();
  if (!node.available) {
    ctx.fillStyle = '#a8842f';
    ctx.beginPath(); ctx.ellipse(x + 2, y - 4, 6, 8, 0, 0, Math.PI * 2); ctx.fill();
    return;
  }
  ctx.fillStyle = '#e0a83c';
  ctx.beginPath(); ctx.ellipse(x + 2, y - 4, 9, 12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#b97f22';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x + 2, y - 8, 7.6, 0.2, Math.PI - 0.2); ctx.stroke();
  ctx.beginPath(); ctx.arc(x + 2, y - 2, 8.4, 0.2, Math.PI - 0.2); ctx.stroke();
  ctx.fillStyle = '#5d4310';
  ctx.beginPath(); ctx.arc(x + 2, y + 4, 2.6, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 2; i += 1) {
    const a = state.time * 2.4 + i * 3.1 + node.sway;
    const bx = x + 2 + Math.cos(a) * 15;
    const by = y - 4 + Math.sin(a * 1.3) * 7;
    ctx.fillStyle = '#f7c948';
    ctx.beginPath(); ctx.arc(bx, by, 2.8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath(); ctx.ellipse(bx, by - 3, 3, 1.6, 0, 0, Math.PI * 2); ctx.fill();
  }
}

/** All placed structures, sorted so southern ones overlap northern ones. */
function drawStructures(ctx, state, cam) {
  const list = [...state.world.structures].sort((a, b) => a.y - b.y);
  for (const s of list) {
    const x = s.x - cam.x;
    const y = s.y - cam.y;
    if (x < -80 || y < -100 || x > VIEW.width + 80 || y > VIEW.height + 80) continue;
    if (s.kind === 'campfire') drawCampfire(ctx, state, s, x, y);
    else if (s.kind === 'hut') drawHut(ctx, state, s, x, y);
    else if (s.kind === 'fence') drawFence(ctx, state, s, x, y);
    else if (s.kind === 'basket') drawBasket(ctx, state, s, x, y);
    else if (s.kind === 'garden') drawGarden(ctx, state, s, x, y);
    else if (s.kind === 'canopy') drawCanopy(ctx, state, s, x, y);
    else if (s.kind === 'sail') drawSail(ctx, state, s, x, y);
  }
}

/** A campfire: stone ring, logs, animated flames and embers while fuel lasts. */
function drawCampfire(ctx, state, s, x, y) {
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath(); ctx.ellipse(x, y + 8, 20, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8d9299';
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath(); ctx.arc(x + Math.cos(a) * 15, y + 4 + Math.sin(a) * 6, 4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = '#6e4a2c';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(x - 9, y + 6); ctx.lineTo(x + 8, y - 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 9, y + 6); ctx.lineTo(x - 8, y - 2); ctx.stroke();
  if (s.fuel <= 0) {
    ctx.fillStyle = '#4a4a4a';
    ctx.beginPath(); ctx.arc(x, y + 2, 5, 0, Math.PI * 2); ctx.fill();
    return;
  }
  const flicker = Math.sin(state.time * 11 + s.id * 3) * 2.2 + Math.sin(state.time * 23) * 1.2;
  const flame = (w, h, color, dy) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - w, y + 4);
    ctx.quadraticCurveTo(x - w * 0.4, y - h * 0.5, x + flicker * 0.4, y - h + dy);
    ctx.quadraticCurveTo(x + w * 0.5, y - h * 0.45, x + w, y + 4);
    ctx.closePath(); ctx.fill();
  };
  flame(11, 30, '#e85d26', flicker);
  flame(7.5, 22, '#f59b2e', -flicker * 0.6);
  flame(4.2, 14, '#ffd94d', flicker * 0.4);
  ctx.fillStyle = 'rgba(255,200,90,0.85)';
  for (let i = 0; i < 3; i += 1) {
    const rise = (state.time * 14 + i * 9 + s.id * 5) % 26;
    ctx.beginPath(); ctx.arc(x + Math.sin(state.time * 3 + i * 2) * 4, y - 12 - rise, 1.5, 0, Math.PI * 2); ctx.fill();
  }
}

/** A shelter hut with a thatch roof; insulated huts get stone lining and chimney smoke. */
function drawHut(ctx, state, s, x, y) {
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath(); ctx.ellipse(x, y + 18, 30, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = s.insulated ? '#a08b74' : '#8a6a48';
  ctx.fillRect(x - 22, y - 12, 44, 30);
  ctx.strokeStyle = 'rgba(60,40,20,0.5)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath(); ctx.moveTo(x - 22, y - 4 + i * 7); ctx.lineTo(x + 22, y - 4 + i * 7); ctx.stroke();
  }
  ctx.fillStyle = s.insulated ? '#7d7468' : '#b58a4e';
  ctx.beginPath();
  ctx.moveTo(x - 28, y - 10); ctx.lineTo(x, y - 34); ctx.lineTo(x + 28, y - 10);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(80,55,20,0.45)';
  ctx.beginPath(); ctx.moveTo(x - 18, y - 16); ctx.lineTo(x + 18, y - 16); ctx.stroke();
  if (state.season.id === 'winter') {
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.moveTo(x - 20, y - 15); ctx.lineTo(x, y - 34); ctx.lineTo(x + 20, y - 15); ctx.lineTo(x + 10, y - 19); ctx.lineTo(x, y - 28); ctx.lineTo(x - 10, y - 19);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#4c3420';
  ctx.fillRect(x - 6, y + 2, 12, 16);
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath(); ctx.arc(x + 3, y + 10, 1.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffe9a3';
  ctx.fillRect(x - 18, y - 4, 7, 7);
  ctx.fillRect(x + 11, y - 4, 7, 7);
  if (s.insulated) {
    ctx.fillStyle = 'rgba(240,240,240,0.55)';
    for (let i = 0; i < 3; i += 1) {
      const rise = (state.time * 10 + i * 12) % 30;
      ctx.beginPath(); ctx.arc(x + 14 + Math.sin(state.time + i) * 2, y - 30 - rise, 3 + rise * 0.12, 0, Math.PI * 2); ctx.fill();
    }
  }
}

/** A fence segment that links visually to neighbouring fences. */
function drawFence(ctx, state, s, x, y) {
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath(); ctx.ellipse(x, y + 9, 18, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8a6a48';
  ctx.fillRect(x - 16, y - 6, 32, 4);
  ctx.fillRect(x - 16, y + 2, 32, 4);
  ctx.fillStyle = '#75552f';
  ctx.fillRect(x - 14, y - 12, 5, 22);
  ctx.fillRect(x + 9, y - 12, 5, 22);
  ctx.beginPath();
  ctx.moveTo(x - 14, y - 12); ctx.lineTo(x - 11.5, y - 16); ctx.lineTo(x - 9, y - 12);
  ctx.moveTo(x + 9, y - 12); ctx.lineTo(x + 11.5, y - 16); ctx.lineTo(x + 14, y - 12);
  ctx.fill();
  if (s.hp < 16) {
    ctx.strokeStyle = 'rgba(40,25,10,0.7)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x - 4, y - 6); ctx.lineTo(x + 1, y + 5); ctx.stroke();
  }
  if (state.season.id === 'winter') {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillRect(x - 16, y - 8, 32, 2.6);
  }
}

/** A woven storage basket; stored food shows as coloured mounds. */
function drawBasket(ctx, state, s, x, y) {
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath(); ctx.ellipse(x, y + 9, 16, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#b58a4e';
  ctx.beginPath();
  ctx.moveTo(x - 13, y - 4); ctx.lineTo(x + 13, y - 4); ctx.lineTo(x + 9, y + 10); ctx.lineTo(x - 9, y + 10);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#8a6a34';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(x - 12, y + 1); ctx.lineTo(x + 12, y + 1); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - 10, y + 6); ctx.lineTo(x + 10, y + 6); ctx.stroke();
  const stored = s.stored.berries + s.stored.mushrooms + s.stored.honey + s.stored.meals
    + (s.stored.greens || 0) + (s.stored.jam || 0) + (s.stored.stew || 0) + (s.stored.tart || 0) + (s.stored.feast || 0);
  if (stored > 0) {
    ctx.fillStyle = '#4a5fd9';
    ctx.beginPath(); ctx.arc(x - 5, y - 6, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c95f3d';
    ctx.beginPath(); ctx.arc(x + 4, y - 6, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e0a83c';
    ctx.beginPath(); ctx.arc(x, y - 8, 3, 0, Math.PI * 2); ctx.fill();
  }
}

/** A garden plot: tilled rows that sprout, leaf out, and glow ripe with greens. */
function drawGarden(ctx, state, s, x, y) {
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath(); ctx.ellipse(x, y + 13, 24, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#6e5136';
  ctx.beginPath();
  ctx.roundRect(x - 21, y - 13, 42, 26, 5);
  ctx.fill();
  ctx.strokeStyle = '#553d28';
  ctx.lineWidth = 2;
  for (let row = -1; row <= 1; row += 1) {
    ctx.beginPath();
    ctx.moveTo(x - 17, y + row * 7);
    ctx.lineTo(x + 17, y + row * 7);
    ctx.stroke();
  }
  ctx.strokeStyle = '#8a6a48';
  ctx.lineWidth = 2.4;
  ctx.strokeRect(x - 21, y - 13, 42, 26);
  const growth = s.growth || 0;
  if (growth <= 0) {
    ctx.fillStyle = '#d9c69a';
    ctx.font = '700 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('E: plant', x, y + 3);
    ctx.textAlign = 'left';
    return;
  }
  const ripe = growth >= 1;
  const leaf = ripe ? '#57b24a' : '#6fae56';
  for (let row = -1; row <= 1; row += 1) {
    for (let col = -2; col <= 2; col += 1) {
      const px = x + col * 8;
      const py = y + row * 7;
      const size = 2 + growth * 4.4;
      ctx.strokeStyle = '#3f7d34';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(px, py + 2);
      ctx.lineTo(px, py - size);
      ctx.stroke();
      ctx.fillStyle = leaf;
      ctx.beginPath(); ctx.ellipse(px - size * 0.55, py - size * 0.8, size * 0.62, size * 0.34, -0.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(px + size * 0.55, py - size * 0.9, size * 0.62, size * 0.34, 0.5, 0, Math.PI * 2); ctx.fill();
      if (ripe) {
        ctx.fillStyle = '#8fd07a';
        ctx.beginPath(); ctx.arc(px, py - size - 1, 2.1, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  if (ripe) {
    const sparkle = 0.55 + Math.sin(state.time * 3 + s.id) * 0.3;
    ctx.fillStyle = `rgba(255,240,170,${sparkle.toFixed(2)})`;
    ctx.beginPath(); ctx.arc(x + 14, y - 12, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x - 15, y - 8, 1.7, 0, Math.PI * 2); ctx.fill();
  }
}

/** A rain canopy on four poles, dripping at the edges in spring. */
function drawCanopy(ctx, state, s, x, y) {
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.beginPath(); ctx.ellipse(x, y + 14, 26, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#75552f';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x - 18, y + 12); ctx.lineTo(x - 15, y - 14); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 18, y + 12); ctx.lineTo(x + 15, y - 14); ctx.stroke();
  ctx.fillStyle = '#7fae5a';
  ctx.beginPath();
  ctx.moveTo(x - 24, y - 12); ctx.quadraticCurveTo(x, y - 24, x + 24, y - 12);
  ctx.quadraticCurveTo(x, y - 4, x - 24, y - 12);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#67934a';
  ctx.beginPath();
  ctx.moveTo(x - 24, y - 12); ctx.quadraticCurveTo(x, y - 18, x + 24, y - 12);
  ctx.quadraticCurveTo(x, y - 8, x - 24, y - 12);
  ctx.closePath(); ctx.fill();
  if (state.season.id === 'spring') {
    ctx.fillStyle = 'rgba(170,215,245,0.8)';
    const drip = (state.time * 22 + s.id * 7) % 14;
    ctx.fillRect(x - 20, y - 10 + drip, 1.8, 4);
    ctx.fillRect(x + 18, y - 10 + ((drip + 6) % 14), 1.8, 4);
  }
}

/** A triangular shade sail for summer afternoons. */
function drawSail(ctx, state, s, x, y) {
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath(); ctx.ellipse(x + 6, y + 16, 27, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#75552f';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x - 18, y + 12); ctx.lineTo(x - 16, y - 18); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 19, y + 12); ctx.lineTo(x + 17, y - 12); ctx.stroke();
  const flutter = Math.sin(state.time * 2.2 + s.id) * 1.6;
  ctx.fillStyle = '#f2e3c2';
  ctx.beginPath();
  ctx.moveTo(x - 16, y - 18);
  ctx.quadraticCurveTo(x + 2, y - 10 + flutter, x + 17, y - 12);
  ctx.lineTo(x + 2, y + 2);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#d9c69a';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(x - 16, y - 18); ctx.lineTo(x + 2, y + 2); ctx.stroke();
}

/** The translucent placement ghost while building, green when the tile is valid. */
function drawBuildGhost(ctx, state, cam) {
  const ghost = state.buildGhost;
  if (!ghost) return;
  const x = ghost.tx * TILE - cam.x;
  const y = ghost.ty * TILE - cam.y;
  ctx.fillStyle = ghost.valid ? 'rgba(143,208,122,0.4)' : 'rgba(255,122,107,0.4)';
  ctx.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
  ctx.strokeStyle = ghost.valid ? '#8fd07a' : '#ff7a6b';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 2, y + 2, TILE - 4, TILE - 4);
  ctx.globalAlpha = 0.65;
  const fake = { id: 0, kind: ghost.kind, x: ghost.tx * TILE + TILE / 2, y: ghost.ty * TILE + TILE / 2, hp: 30, fuel: 100, insulated: false, stored: { berries: 0, mushrooms: 0, honey: 0, meals: 0 } };
  const gx = fake.x - cam.x;
  const gy = fake.y - cam.y;
  if (ghost.kind === 'campfire') drawCampfire(ctx, state, fake, gx, gy);
  else if (ghost.kind === 'hut') drawHut(ctx, state, fake, gx, gy);
  else if (ghost.kind === 'fence') drawFence(ctx, state, fake, gx, gy);
  else if (ghost.kind === 'basket') drawBasket(ctx, state, fake, gx, gy);
  else if (ghost.kind === 'garden') drawGarden(ctx, state, fake, gx, gy);
  else if (ghost.kind === 'canopy') drawCanopy(ctx, state, fake, gx, gy);
  else if (ghost.kind === 'sail') drawSail(ctx, state, fake, gx, gy);
  ctx.globalAlpha = 1;
}

/** The player: a little survivor whose coat and hat change with the season. */
function drawPlayer(ctx, state, cam) {
  const p = state.player;
  const x = p.x - cam.x;
  const y = p.y - cam.y;
  const bob = p.moving ? Math.abs(Math.sin(p.walkCycle)) * 2.8 : Math.sin(state.time * 2) * 0.7;
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(x, y + 17, 16, 5.4, 0, 0, Math.PI * 2); ctx.fill();
  if (p.hasCloak) {
    const sway = Math.sin(state.time * 3.2) * 1.6 - p.facing * 3;
    ctx.fillStyle = '#6e2f3a';
    ctx.beginPath();
    ctx.moveTo(x - 6, y - 8 - bob);
    ctx.quadraticCurveTo(x + sway - p.facing * 8, y + 8 - bob, x - p.facing * 13, y + 16 - bob);
    ctx.quadraticCurveTo(x + sway, y + 12 - bob, x + 6, y - 6 - bob);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#84384a';
    ctx.beginPath();
    ctx.moveTo(x - 4, y - 7 - bob);
    ctx.quadraticCurveTo(x + sway - p.facing * 5, y + 6 - bob, x - p.facing * 8, y + 12 - bob);
    ctx.quadraticCurveTo(x + sway, y + 9 - bob, x + 4, y - 5 - bob);
    ctx.closePath(); ctx.fill();
  }
  const coats = { spring: '#5d9e52', summer: '#d9b45c', autumn: '#b45f2e', winter: '#9e3d3d' };
  const coat = p.hurtTimer > 0.35 ? '#ff8a7a' : coats[state.season.id];
  ctx.fillStyle = coat;
  ctx.beginPath(); ctx.ellipse(x, y + 2 - bob, 13, 14.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath(); ctx.ellipse(x, y + 9 - bob, 13, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2c9a0';
  ctx.beginPath(); ctx.arc(x, y - 14 - bob, 9, 0, Math.PI * 2); ctx.fill();
  if (state.season.id === 'summer') {
    ctx.fillStyle = '#e8cf7a';
    ctx.beginPath(); ctx.ellipse(x, y - 19 - bob, 13.4, 4.1, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y - 20 - bob, 6.5, Math.PI, 0); ctx.fill();
  } else if (state.season.id === 'winter') {
    ctx.fillStyle = '#9e3d3d';
    ctx.beginPath(); ctx.arc(x, y - 18 - bob, 9.2, Math.PI, 0); ctx.fill();
    ctx.fillRect(x - 9.2, y - 18 - bob, 18.4, 3.6);
    ctx.fillStyle = '#f2e3c2';
    ctx.beginPath(); ctx.arc(x, y - 26 - bob, 3.1, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = '#6b4a30';
    ctx.beginPath(); ctx.arc(x, y - 18.5 - bob, 8.7, Math.PI, 0); ctx.fill();
  }
  ctx.fillStyle = '#33241a';
  ctx.beginPath(); ctx.arc(x + p.facing * 3.1, y - 13 - bob, 1.6, 0, Math.PI * 2); ctx.fill();
  drawHeldTool(ctx, state, x, y - bob);
  if (p.swingTimer > 0) {
    const progress = 1 - p.swingTimer / 0.22;
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(x, y - 4, 36, p.aimAngle - 1 + progress * 1.6, p.aimAngle - 0.4 + progress * 1.6);
    ctx.stroke();
  }
}

/** The axe or torch in the player's hand, angled toward the aim point. */
function drawHeldTool(ctx, state, x, y) {
  const p = state.player;
  const hx = x + Math.cos(p.aimAngle) * 11;
  const hy = y + 2 + Math.sin(p.aimAngle) * 8;
  if (p.hasAxe) {
    ctx.strokeStyle = '#7a5230';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(hx, hy + 6); ctx.lineTo(hx + Math.cos(p.aimAngle) * 7, hy - 6); ctx.stroke();
    ctx.fillStyle = '#9aa1a8';
    ctx.beginPath();
    ctx.moveTo(hx + Math.cos(p.aimAngle) * 7 - 2, hy - 9);
    ctx.lineTo(hx + Math.cos(p.aimAngle) * 7 + 6, hy - 6);
    ctx.lineTo(hx + Math.cos(p.aimAngle) * 7 - 1, hy - 2);
    ctx.closePath(); ctx.fill();
  }
  if (p.hasTorch) {
    const tx = x - Math.cos(p.aimAngle) * 11;
    const ty = y + 2 - Math.sin(p.aimAngle) * 6;
    ctx.strokeStyle = '#7a5230';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(tx, ty + 5); ctx.lineTo(tx, ty - 5); ctx.stroke();
    const flicker = Math.sin(state.time * 12) * 1.2;
    ctx.fillStyle = '#f59b2e';
    ctx.beginPath(); ctx.ellipse(tx, ty - 9 + flicker * 0.3, 3.6, 5.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath(); ctx.ellipse(tx, ty - 8, 1.8, 3, 0, 0, Math.PI * 2); ctx.fill();
  }
}

/** A progress ring over the node being gathered. */
function drawGatherRing(ctx, state, cam) {
  const p = state.player;
  if (!p.gatherTarget) return;
  const x = p.gatherTarget.x - cam.x;
  const y = p.gatherTarget.y - cam.y;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y - 6, 17, -Math.PI / 2, -Math.PI / 2 + p.gatherProgress * Math.PI * 2);
  ctx.stroke();
}

/** Bees, wasps, the bear and wolves, each with a readable silhouette. */
function drawEnemies(ctx, state, cam) {
  const list = [...state.enemies].sort((a, b) => a.y - b.y);
  for (const enemy of list) {
    const x = enemy.x - cam.x;
    const y = enemy.y - cam.y;
    if (x < -70 || y < -70 || x > VIEW.width + 70 || y > VIEW.height + 70) continue;
    if (enemy.kind === 'bee') drawBee(ctx, state, enemy, x, y, '#f7c948', 1.3);
    else if (enemy.kind === 'wasp') drawBee(ctx, state, enemy, x, y, '#f08c2e', 1.65);
    else if (enemy.kind === 'bear' || enemy.kind === 'hollowbear') drawBear(ctx, state, enemy, x, y);
    else if (enemy.kind === 'wolf') {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1.2, 1.2);
      ctx.translate(-x, -y);
      drawWolf(ctx, state, enemy, x, y);
      ctx.restore();
    }
    if (enemy.maxHp > 1 && enemy.hp < enemy.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(x - 14, y - enemy.radius - 14, 28, 4.4);
      ctx.fillStyle = '#ff7a6b';
      ctx.fillRect(x - 13, y - enemy.radius - 13.2, 26 * clamp(enemy.hp / enemy.maxHp, 0, 1), 2.8);
    }
  }
}

/** A striped flyer with blurred wings; wasps are larger and orange. */
function drawBee(ctx, state, enemy, x, y, color, scale) {
  const hover = Math.sin(state.time * 16 + enemy.wobble) * 2;
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath(); ctx.ellipse(x, y + 12, 7 * scale, 2.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.beginPath(); ctx.ellipse(x - 4 * scale, y - 6 * scale + hover, 5 * scale, 2.6 * scale, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x + 4 * scale, y - 6 * scale + hover, 5 * scale, 2.6 * scale, 0.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = enemy.hitFlash > 0 ? '#ffffff' : color;
  ctx.beginPath(); ctx.ellipse(x, y + hover * 0.4, 7.4 * scale, 5.6 * scale, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#4a3510';
  ctx.lineWidth = 2 * scale;
  ctx.beginPath(); ctx.moveTo(x - 2 * scale, y - 5 * scale + hover * 0.4); ctx.lineTo(x - 2 * scale, y + 5 * scale + hover * 0.4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 2.4 * scale, y - 5 * scale + hover * 0.4); ctx.lineTo(x + 2.4 * scale, y + 5 * scale + hover * 0.4); ctx.stroke();
  if (enemy.kind === 'wasp') {
    ctx.fillStyle = '#4a3510';
    ctx.beginPath();
    ctx.moveTo(x - 8 * scale, y + hover * 0.4); ctx.lineTo(x - 13 * scale, y + 2 + hover * 0.4); ctx.lineTo(x - 8 * scale, y + 3 + hover * 0.4);
    ctx.closePath(); ctx.fill();
  }
}

/**
 * A bear: a heavy brown body, round ears and a food-seeking nose. The Hollow Bear is
 * half again as large, ash-dark, scarred across one eye, with ember eyes at dusk.
 */
function drawBear(ctx, state, enemy, x, y) {
  const hollow = enemy.kind === 'hollowbear';
  const s = hollow ? 1.5 : 1;
  const step = Math.sin(state.time * 6 + enemy.wobble) * 2 * s;
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(x, y + 20 * s, 26 * s, 7 * s, 0, 0, Math.PI * 2); ctx.fill();
  const fur = enemy.hitFlash > 0 ? '#e8d8c8' : hollow ? '#4c3a2e' : '#7a5230';
  ctx.fillStyle = fur;
  ctx.beginPath(); ctx.ellipse(x - 13 * s, y + 14 * s + step * 0.4, 6 * s, 9 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x + 13 * s, y + 14 * s - step * 0.4, 6 * s, 9 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x, y, 26 * s, 19 * s, 0, 0, Math.PI * 2); ctx.fill();
  if (hollow) {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(x - 4 * s, y - 8 * s, 16 * s, 9 * s, -0.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = enemy.hitFlash > 0 ? '#ffffff' : hollow ? '#5d4736' : '#8a5f38';
  ctx.beginPath(); ctx.arc(x + 17 * s, y - 12 * s, 12 * s, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 10 * s, y - 22 * s, 4.6 * s, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 24 * s, y - 22 * s, 4.6 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c9a06b';
  ctx.beginPath(); ctx.ellipse(x + 25 * s, y - 8 * s, 6 * s, 4.4 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#33241a';
  ctx.beginPath(); ctx.arc(x + 29 * s, y - 9 * s, 2.2 * s, 0, Math.PI * 2); ctx.fill();
  if (hollow) {
    ctx.fillStyle = '#ff7a3d';
    ctx.beginPath(); ctx.arc(x + 19 * s, y - 14 * s, 2.4 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,122,61,0.3)';
    ctx.beginPath(); ctx.arc(x + 19 * s, y - 14 * s, 5.4 * s, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d8c4ae';
    ctx.lineWidth = 1.8 * s;
    ctx.beginPath();
    ctx.moveTo(x + 14 * s, y - 20 * s);
    ctx.lineTo(x + 22 * s, y - 9 * s);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#33241a';
    ctx.beginPath(); ctx.arc(x + 19, y - 14, 1.8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 1.8 * s;
  ctx.beginPath(); ctx.moveTo(x + 16 * s, y + 4 * s); ctx.lineTo(x + 19 * s, y + 9 * s); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 21 * s, y + 4 * s); ctx.lineTo(x + 24 * s, y + 9 * s); ctx.stroke();
}

/** A winter wolf: grey body, bushy tail, and red eyes that glow at night. */
function drawWolf(ctx, state, enemy, x, y) {
  const night = sunlightAt(state.season, state.timeOfDay) < 0.35;
  const step = Math.sin(state.time * 9 + enemy.wobble) * 2.4;
  if (night) {
    ctx.fillStyle = 'rgba(255,77,61,0.13)';
    ctx.beginPath(); ctx.ellipse(x, y + 4, 26, 15, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(x, y + 13, 18, 5.4, 0, 0, Math.PI * 2); ctx.fill();
  const fur = enemy.hitFlash > 0 ? '#ffffff' : '#7d8794';
  ctx.fillStyle = fur;
  ctx.beginPath(); ctx.ellipse(x - 9, y + 9 + step * 0.4, 4, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x + 9, y + 9 - step * 0.4, 4, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x, y, 17, 10.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = fur;
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(x - 16, y - 2); ctx.quadraticCurveTo(x - 24, y - 6 + step, x - 22, y + 3); ctx.stroke();
  ctx.fillStyle = fur;
  ctx.beginPath(); ctx.arc(x + 14, y - 7, 8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + 9, y - 13); ctx.lineTo(x + 11, y - 19); ctx.lineTo(x + 14, y - 13);
  ctx.moveTo(x + 15, y - 13); ctx.lineTo(x + 18, y - 19); ctx.lineTo(x + 20, y - 13);
  ctx.fill();
  ctx.fillStyle = '#98a2ae';
  ctx.beginPath(); ctx.ellipse(x + 21, y - 4, 5, 3.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = night ? '#ff4d3d' : '#33241a';
  ctx.beginPath(); ctx.arc(x + 16, y - 8, 1.7, 0, Math.PI * 2); ctx.fill();
  if (night) {
    ctx.fillStyle = 'rgba(255,77,61,0.25)';
    ctx.beginPath(); ctx.arc(x + 16, y - 8, 4.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.moveTo(x + 19, y - 1); ctx.lineTo(x + 21, y + 2.6); ctx.lineTo(x + 23, y - 1); ctx.closePath(); ctx.fill();
}

/**
 * Night and dusk light: a dark blue veil with firelight and torchlight cut out of it,
 * plus a warm glow over each flame and a soft dusk tint at golden hour.
 */
function drawLighting(ctx, state, cam) {
  const sun = sunlightAt(state.season, state.timeOfDay);
  const darkness = clamp((1 - sun) * 0.58, 0, 0.5);
  const duskGlow = sun > 0.18 && sun < 0.8 ? (0.8 - Math.abs(sun - 0.45)) * 0.24 : 0;
  if (duskGlow > 0.01) {
    ctx.fillStyle = `rgba(255,150,60,${duskGlow.toFixed(3)})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    grad.addColorStop(0, 'rgba(255,120,70,0.10)');
    grad.addColorStop(1, 'rgba(120,60,120,0.08)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
  if (darkness <= 0.02) return;
  overlayCtx.clearRect(0, 0, VIEW.width, VIEW.height);
  overlayCtx.fillStyle = `rgba(10,16,38,${darkness.toFixed(3)})`;
  overlayCtx.fillRect(0, 0, VIEW.width, VIEW.height);
  overlayCtx.globalCompositeOperation = 'destination-out';
  const punch = (x, y, radius, strength) => {
    const grad = overlayCtx.createRadialGradient(x, y, radius * 0.15, x, y, radius);
    grad.addColorStop(0, `rgba(0,0,0,${strength})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    overlayCtx.fillStyle = grad;
    overlayCtx.beginPath(); overlayCtx.arc(x, y, radius, 0, Math.PI * 2); overlayCtx.fill();
  };
  for (const s of state.world.structures) {
    if (s.kind === 'campfire' && s.fuel > 0) punch(s.x - cam.x, s.y - cam.y, VITALS.fireRadius + 95, 0.94);
  }
  if (state.player.hasTorch) punch(state.player.x - cam.x, state.player.y - cam.y, VITALS.torchRadius + 55, 0.88);
  punch(state.player.x - cam.x, state.player.y - cam.y, 120, 0.35);
  overlayCtx.globalCompositeOperation = 'source-over';
  ctx.drawImage(overlay, 0, 0);
  ctx.globalCompositeOperation = 'lighter';
  for (const s of state.world.structures) {
    if (s.kind !== 'campfire' || s.fuel <= 0) continue;
    const x = s.x - cam.x;
    const y = s.y - cam.y;
    const grad = ctx.createRadialGradient(x, y, 6, x, y, VITALS.fireRadius);
    grad.addColorStop(0, 'rgba(255,170,60,0.20)');
    grad.addColorStop(1, 'rgba(255,170,60,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(x, y, VITALS.fireRadius, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
}

/** Seasonal weather in view space: spring rain, summer motes, autumn leaves, winter snow. */
function drawWeather(ctx, state) {
  const kind = state.season.weather;
  const t = state.time;
  if (kind === 'rain') {
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 120; i += 1) {
      const h = tileHash(i, 77);
      const h2 = tileHash(i, 78);
      const x = (h * VIEW.width + t * (40 + h2 * 50)) % (VIEW.width + 30);
      const y = (h2 * 731 + t * (520 + h * 260)) % (VIEW.height + 30);
      ctx.strokeStyle = `rgba(180,220,250,${(0.3 + h2 * 0.35).toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 3 - h * 3, y + 9 + h2 * 7);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(120,170,220,0.16)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  } else if (kind === 'snow') {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 130; i += 1) {
      const h = tileHash(i, 31);
      const x = (h * VIEW.width + Math.sin(t * 0.8 + i) * 22 + t * 14) % VIEW.width;
      const y = (h * 977 + t * (46 + h * 40)) % VIEW.height;
      ctx.beginPath(); ctx.arc(x, y, 1.4 + h * 2, 0, Math.PI * 2); ctx.fill();
    }
  } else if (kind === 'leaves') {
    for (let i = 0; i < 46; i += 1) {
      const h = tileHash(i, 53);
      const x = (h * VIEW.width + Math.sin(t * 1.1 + i * 1.7) * 30 + t * 22) % VIEW.width;
      const y = (h * 613 + t * (30 + h * 26)) % VIEW.height;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(t * 1.4 + i);
      ctx.fillStyle = h > 0.6 ? '#d97b35' : '#b85c2a';
      ctx.fillRect(-3.4, -2, 6.8, 4);
      ctx.restore();
    }
  } else if (kind === 'heat') {
    ctx.fillStyle = 'rgba(255,240,190,0.75)';
    for (let i = 0; i < 40; i += 1) {
      const h = tileHash(i, 91);
      const x = (h * VIEW.width + Math.sin(t * 0.6 + i * 2.3) * 18) % VIEW.width;
      const y = (h * 547 + Math.sin(t * 0.9 + i) * 12 + t * 7) % VIEW.height;
      ctx.beginPath(); ctx.arc(x, y, 1.5, 0, Math.PI * 2); ctx.fill();
    }
    const sun = sunlightAt(state.season, state.timeOfDay);
    if (sun > 0.8) {
      const grad = ctx.createRadialGradient(VIEW.width * 0.72, -40, 30, VIEW.width * 0.72, -40, 420);
      grad.addColorStop(0, 'rgba(255,220,120,0.22)');
      grad.addColorStop(1, 'rgba(255,220,120,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
  }
}

/** Floating gather and event popups that rise and fade. */
function drawPopups(ctx, state, cam) {
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const popup of state.popups) {
    const age = state.time - popup.born;
    if (age > 1.5) continue;
    const alpha = clamp(1.4 - age, 0, 1);
    const x = popup.x - cam.x;
    const y = popup.y - cam.y - age * 26;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(20,14,8,0.65)';
    const w = ctx.measureText(popup.text).width + 14;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - 15, w, 21, 8);
    ctx.fill();
    ctx.fillStyle = popup.color || '#ffe9a3';
    ctx.fillText(popup.text, x, y);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

/** A gentle vignette, deeper at night, to keep the eye on the camp. */
function drawVignette(ctx, state) {
  const sun = sunlightAt(state.season, state.timeOfDay);
  const strength = 0.16 + (1 - sun) * 0.14;
  const grad = ctx.createRadialGradient(VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.42, VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.95);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, `rgba(8,6,4,${strength.toFixed(3)})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}
