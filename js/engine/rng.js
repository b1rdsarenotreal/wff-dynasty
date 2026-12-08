// Deterministic RNG whose state lives in the save file (league.rngState),
// so a dynasty can be reproduced from a save.

export function rand(league) {
  let s = (league.rngState = (league.rngState + 0x6d2b79f5) | 0);
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randInt(league, lo, hi) {
  return lo + Math.floor(rand(league) * (hi - lo + 1));
}

export function normal(league) {
  const u = Math.max(rand(league), 1e-12);
  const v = rand(league);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function poisson(league, lambda) {
  if (lambda <= 0) return 0;
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rand(league);
  } while (p > L && k < 60);
  return k - 1;
}

export function pick(league, arr) {
  return arr[Math.floor(rand(league) * arr.length)];
}

export function shuffle(league, arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand(league) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** A stable 32-bit hash of a string, for orderings that mustn't use (or disturb) the league RNG. */
export function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}
