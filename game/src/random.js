// A small seeded random number generator (mulberry32): the same seed gives the
// same ice, the same rival errors and the same screenshot scenes.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A roughly normal value in [-1, 1] from three uniform draws. */
export function bell(random) {
  return (random() + random() + random()) / 1.5 - 1;
}
