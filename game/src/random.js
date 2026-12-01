// Deterministic randomness: one seeded generator per stream, so the same seed always grows
// the same hollow and a staged screenshot scene replays frame for frame.

/** A mulberry32 generator seeded with `seed`; returns a function giving floats in [0, 1). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A stable 0..1 hash of two integers, for per-tile decoration that never changes between frames. */
export function tileHash(x, y) {
  let h = Math.imul(x + 1, 374761393) + Math.imul(y + 1, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** An integer in [min, max] drawn from `rng`. */
export function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** A float in [min, max) drawn from `rng`. */
export function randRange(rng, min, max) {
  return min + rng() * (max - min);
}

/** One element of `list` chosen by `rng`. */
export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

/** Clamp `value` into [min, max]. */
export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

/** Linear interpolation from `a` to `b` by `t`. */
export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** The distance between two points. */
export function dist(x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  return Math.sqrt(dx * dx + dy * dy);
}
