// The hollow itself: a seeded tile world of trees, rocks, berry bushes, grass, mushroom
// patches, beehives and a pond, plus the structures the player builds in it. Nodes regrow
// with the seasons, so yesterday's bare bush may fruit again at dawn.

import { NODE_META, TILE, VITALS, WORLD, WORLD_PX } from './config.js';
import { mulberry32, randInt, randRange, dist } from './random.js';
import { seasonForDay } from './seasons.js';

export const TILE_GRASS = 0;
export const TILE_WATER = 1;
export const TILE_DIRT = 2;

const NODE_COUNTS = { tree: 92, rock: 34, grass: 120, bush: 30, shrooms: 16, hive: 7 };
const SOLID_NODES = new Set(['tree', 'rock']);

/** Build a fresh world from `seed`: tiles, resource nodes, and empty structure lists. */
export function createWorld(seed) {
  const rng = mulberry32(seed);
  const tiles = new Uint8Array(WORLD.cols * WORLD.rows);
  const pond = placePond(rng, tiles);
  scatterDirt(rng, tiles);
  const nodes = [];
  let id = 1;
  for (const kind of Object.keys(NODE_COUNTS)) {
    for (let i = 0; i < NODE_COUNTS[kind]; i += 1) {
      const spot = findNodeSpot(rng, tiles, nodes);
      if (!spot) continue;
      nodes.push({
        id: id++,
        kind,
        x: spot.x,
        y: spot.y,
        hitsLeft: NODE_META[kind].hits,
        available: true,
        variant: rng(),
        sway: rng() * Math.PI * 2,
      });
    }
  }
  const spawn = findSpawn(tiles, nodes, pond);
  return {
    seed,
    tiles,
    pond,
    nodes,
    structures: [],
    spawn,
    campTile: { tx: Math.floor(spawn.x / TILE), ty: Math.floor(spawn.y / TILE) },
    nextStructureId: 1,
  };
}

/** Carve an irregular pond of water tiles and return its centre. */
function placePond(rng, tiles) {
  const cx = randInt(rng, 34, 44);
  const cy = randInt(rng, 8, 15);
  const rx = randInt(rng, 4, 6);
  const ry = randInt(rng, 3, 4);
  for (let y = 0; y < WORLD.rows; y += 1) {
    for (let x = 0; x < WORLD.cols; x += 1) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      if (nx * nx + ny * ny + (rng() - 0.5) * 0.35 < 1) tiles[y * WORLD.cols + x] = TILE_WATER;
    }
  }
  return { x: (cx + 0.5) * TILE, y: (cy + 0.5) * TILE };
}

/** Sprinkle soft dirt clearings that read as worn paths and camp ground. */
function scatterDirt(rng, tiles) {
  for (let i = 0; i < 30; i += 1) {
    const cx = randInt(rng, 3, WORLD.cols - 4);
    const cy = randInt(rng, 3, WORLD.rows - 4);
    const r = randInt(rng, 1, 2);
    for (let y = cy - r; y <= cy + r; y += 1) {
      for (let x = cx - r; x <= cx + r; x += 1) {
        if (x < 0 || y < 0 || x >= WORLD.cols || y >= WORLD.rows) continue;
        const falloff = 1 - Math.hypot(x - cx, y - cy) / (r + 1.2);
        const idx = y * WORLD.cols + x;
        if (tiles[idx] === TILE_GRASS && rng() < falloff * 0.85) tiles[idx] = TILE_DIRT;
      }
    }
  }
}

/** Find a free grass or dirt tile centre for a new node, away from other nodes. */
function findNodeSpot(rng, tiles, nodes) {
  for (let tries = 0; tries < 60; tries += 1) {
    const tx = randInt(rng, 2, WORLD.cols - 3);
    const ty = randInt(rng, 2, WORLD.rows - 3);
    if (tiles[ty * WORLD.cols + tx] === TILE_WATER) continue;
    const x = (tx + 0.5) * TILE + randRange(rng, -9, 9);
    const y = (ty + 0.5) * TILE + randRange(rng, -9, 9);
    let clear = true;
    for (const node of nodes) {
      if (dist(x, y, node.x, node.y) < 44) { clear = false; break; }
    }
    if (clear) return { x, y };
  }
  return null;
}

/** Pick a spawn clearing: dry land with trees and berries nearby and the pond in reach. */
function findSpawn(tiles, nodes, pond) {
  let best = { x: WORLD_PX.width / 2, y: WORLD_PX.height / 2 };
  let bestScore = -Infinity;
  for (let ty = 6; ty < WORLD.rows - 6; ty += 2) {
    for (let tx = 6; tx < WORLD.cols - 6; tx += 2) {
      if (tiles[ty * WORLD.cols + tx] === TILE_WATER) continue;
      const x = (tx + 0.5) * TILE;
      const y = (ty + 0.5) * TILE;
      let score = -Math.abs(dist(x, y, pond.x, pond.y) - 520) / 40;
      for (const node of nodes) {
        const d = dist(x, y, node.x, node.y);
        if (d < 70) score -= 30;
        else if (d < 340) score += node.kind === 'tree' ? 2 : node.kind === 'bush' ? 3 : 1;
      }
      if (score > bestScore) { bestScore = score; best = { x, y }; }
    }
  }
  return best;
}

/** The tile kind at a pixel position. */
export function tileAt(world, x, y) {
  const tx = Math.floor(x / TILE);
  const ty = Math.floor(y / TILE);
  if (tx < 0 || ty < 0 || tx >= WORLD.cols || ty >= WORLD.rows) return TILE_WATER;
  return world.tiles[ty * WORLD.cols + tx];
}

/** True when a circle at (x, y) with `radius` can stand there: dry land, no solid node or structure. */
export function isWalkable(world, x, y, radius) {
  if (x < radius + 6 || y < radius + 6 || x > WORLD_PX.width - radius - 6 || y > WORLD_PX.height - radius - 6) return false;
  if (tileAt(world, x, y) === TILE_WATER) return false;
  for (const node of world.nodes) {
    if (!node.available || !SOLID_NODES.has(node.kind)) continue;
    if (dist(x, y, node.x, node.y) < radius + 13) return false;
  }
  for (const s of world.structures) {
    if (s.kind === 'campfire' || s.kind === 'basket' || s.kind === 'garden') continue;
    if (dist(x, y, s.x, s.y) < radius + (s.kind === 'fence' ? 15 : 24)) return false;
  }
  return true;
}

/** Move an entity by (dx, dy), sliding along obstacles axis by axis. */
export function moveEntity(world, entity, dx, dy) {
  if (isWalkable(world, entity.x + dx, entity.y, entity.radius)) entity.x += dx;
  if (isWalkable(world, entity.x, entity.y + dy, entity.radius)) entity.y += dy;
}

/** The nearest available node of any kind within `range` of (x, y), or null. */
export function nearestNode(world, x, y, range) {
  let best = null;
  let bestDist = range;
  for (const node of world.nodes) {
    if (!node.available) continue;
    const d = dist(x, y, node.x, node.y);
    if (d < bestDist) { best = node; bestDist = d; }
  }
  return best;
}

/** The nearest available node of one `kind` within `range`, or null. */
export function nearestNodeOfKind(world, x, y, kind, range) {
  let best = null;
  let bestDist = range;
  for (const node of world.nodes) {
    if (!node.available || node.kind !== kind) continue;
    const d = dist(x, y, node.x, node.y);
    if (d < bestDist) { best = node; bestDist = d; }
  }
  return best;
}

/**
 * Strike a node once: returns the gathered items when the node is used up, else null.
 * A hive strike also reports `disturbed` so the caller can loose the bees.
 */
export function strikeNode(world, node, hasAxe) {
  node.hitsLeft -= 1;
  if (node.hitsLeft > 0) return null;
  node.available = false;
  const meta = NODE_META[node.kind];
  const yields = hasAxe && meta.axeYields ? meta.axeYields : meta.yields;
  return { yields, disturbed: node.kind === 'hive' };
}

/** Regrow nodes at dawn, weighted by the new season's abundance for each kind. */
export function regrowAtDawn(world, day, rng) {
  const season = seasonForDay(day);
  for (const node of world.nodes) {
    if (node.available) continue;
    const bonus = season.nodeBonus[node.kind] ?? 1;
    if (rng() < 0.45 * bonus) {
      node.available = true;
      node.hitsLeft = NODE_META[node.kind].hits;
    }
  }
}

/** The structure of `kind` nearest to (x, y) within `range`, or null. */
export function nearestStructure(world, x, y, kind, range) {
  let best = null;
  let bestDist = range;
  for (const s of world.structures) {
    if (s.kind !== kind) continue;
    const d = dist(x, y, s.x, s.y);
    if (d < bestDist) { best = s; bestDist = d; }
  }
  return best;
}

/** True when tile (tx, ty) can hold a new structure of `kind`. */
export function canPlaceAt(world, kind, tx, ty) {
  if (tx < 1 || ty < 1 || tx >= WORLD.cols - 1 || ty >= WORLD.rows - 1) return false;
  if (world.tiles[ty * WORLD.cols + tx] === TILE_WATER) return false;
  const x = (tx + 0.5) * TILE;
  const y = (ty + 0.5) * TILE;
  for (const s of world.structures) {
    if (dist(x, y, s.x, s.y) < TILE * 0.9) return false;
  }
  for (const node of world.nodes) {
    if (node.available && SOLID_NODES.has(node.kind) && dist(x, y, node.x, node.y) < 34) return false;
  }
  if (kind === 'insulate') return nearestStructure(world, x, y, 'hut', TILE * 1.6) !== null;
  return true;
}

/** Add a structure at tile (tx, ty) and return it. */
export function placeStructure(world, kind, tx, ty) {
  if (kind === 'insulate') {
    const hut = nearestStructure(world, (tx + 0.5) * TILE, (ty + 0.5) * TILE, 'hut', TILE * 1.6);
    if (hut) hut.insulated = true;
    return hut;
  }
  const structure = {
    id: world.nextStructureId++,
    kind,
    x: (tx + 0.5) * TILE,
    y: (ty + 0.5) * TILE,
    tx,
    ty,
    hp: kind === 'fence' ? 30 : 999,
    fuel: kind === 'campfire' ? 200 : 0,
    insulated: false,
    growth: 0,
    stored: { berries: 0, mushrooms: 0, honey: 0, meals: 0, greens: 0, jam: 0, stew: 0, tart: 0, feast: 0 },
    bornAt: 0,
  };
  world.structures.push(structure);
  return structure;
}

/**
 * What shelters the player at their position this step: firelight, hut, canopy, sail,
 * and standing in the pond's shallows.
 */
export function shelterAt(world, player) {
  const shelter = { fire: false, hut: false, insulated: false, canopy: false, sail: false, pond: false };
  for (const s of world.structures) {
    const d = dist(player.x, player.y, s.x, s.y);
    if (s.kind === 'campfire' && s.fuel > 0 && d < VITALS.fireRadius) shelter.fire = true;
    if (s.kind === 'hut' && d < 95) { shelter.hut = true; if (s.insulated) shelter.insulated = true; }
    if (s.kind === 'canopy' && d < 85) shelter.canopy = true;
    if (s.kind === 'sail' && d < 85) shelter.sail = true;
  }
  const ptx = Math.floor(player.x / TILE);
  const pty = Math.floor(player.y / TILE);
  for (let dy = -1; dy <= 1 && !shelter.pond; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const tx = ptx + dx;
      const ty = pty + dy;
      if (tx < 0 || ty < 0 || tx >= WORLD.cols || ty >= WORLD.rows) continue;
      if (world.tiles[ty * WORLD.cols + tx] === TILE_WATER) { shelter.pond = true; break; }
    }
  }
  return shelter;
}

/** Burn campfire fuel down and report fires that just went out. */
export function burnFires(world, dt) {
  const wentOut = [];
  for (const s of world.structures) {
    if (s.kind !== 'campfire' || s.fuel <= 0) continue;
    s.fuel -= dt;
    if (s.fuel <= 0) { s.fuel = 0; wentOut.push(s); }
  }
  return wentOut;
}

/** Light radius at a point from fires and the player's torch, for night rendering and wolf fear. */
export function lightRadiusAt(world, player) {
  let radius = 0;
  for (const s of world.structures) {
    if (s.kind === 'campfire' && s.fuel > 0) radius = Math.max(radius, VITALS.fireRadius);
  }
  if (player.hasTorch) radius = Math.max(radius, VITALS.torchRadius);
  return radius;
}

const GARDEN_GROWTH = { spring: 1.6, summer: 1.25, autumn: 0.8, winter: 0.25 };

/**
 * Advance every planted garden plot toward ripe: a full crop takes about 70 seconds
 * of spring growth, longer in colder seasons. Unplanted plots (growth 0) stay bare
 * until the player plants them with E.
 */
export function growGardens(world, season, dt) {
  const rate = (GARDEN_GROWTH[season.id] ?? 1) / 70;
  for (const s of world.structures) {
    if (s.kind !== 'garden' || s.growth <= 0 || s.growth >= 1) continue;
    s.growth = Math.min(1, s.growth + rate * dt);
  }
}
