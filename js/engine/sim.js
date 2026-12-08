// Inning-by-inning fastpitch game simulation.
// 7 innings, international tiebreaker (runner on 2nd) from the 8th,
// WBSC run-ahead rule: 20 after 3, 15 after 4, 7 after 5+.
import { rand, randInt, normal, poisson } from './rng.js?v=20261207212159';

export const REGULATION = 7;

export function runRuleMargin(inning) {
  if (inning >= REGULATION) return Infinity;
  if (inning >= 5) return 7;
  if (inning === 4) return 15;
  if (inning === 3) return 20;
  return Infinity;
}

function halfInningRuns(league, bat, field, inning) {
  const avgPitch = (bat.pit + field.pit) / 2;
  const base = 0.5 - 0.003 * (avgPitch - 50);
  const diff = bat.off - (0.65 * field.pit + 0.35 * field.def);
  let lambda = base * Math.exp(diff / 21);
  if (inning > REGULATION) lambda = lambda * 1.25 + 0.35; // runner starts on 2nd
  // Gamma(2) mixing gives realistic "big inning" overdispersion.
  const g = (-Math.log(Math.max(rand(league), 1e-12)) - Math.log(Math.max(rand(league), 1e-12))) / 2;
  return Math.min(poisson(league, lambda * g), 16);
}

function gameForm(league, r, homeBoost) {
  return {
    off: r.off + normal(league) * 4 + homeBoost,
    pit: r.pit + normal(league) * 5,
    def: r.def + normal(league) * 3,
  };
}

/**
 * Simulate one game. awayR/homeR are rating objects {off, pit, def}.
 * Returns a result object compatible with manual entry.
 */
export function simulateGame(league, awayR, homeR, { neutral = true } = {}) {
  const A = gameForm(league, awayR, 0);
  const H = gameForm(league, homeR, neutral ? 0 : 1.5);
  let a = 0;
  let h = 0;
  const la = [];
  const lh = [];
  let runRule = false;
  for (let inn = 1; ; inn++) {
    // Top half
    const ra = halfInningRuns(league, A, H, inn);
    a += ra;
    la.push(ra);
    if (inn >= REGULATION && h > a) {
      lh.push('X');
      break;
    }
    if (h - a >= runRuleMargin(inn)) {
      lh.push('X');
      runRule = true;
      break;
    }
    // Bottom half
    let rh = halfInningRuns(league, H, A, inn);
    if (inn >= REGULATION && h + rh > a) {
      const needed = a - h + 1;
      const extra = rh > needed && rand(league) < 0.3 ? randInt(league, 1, Math.min(3, rh - needed)) : 0;
      rh = needed + extra; // walk-off
      h += rh;
      lh.push(rh);
      break;
    }
    const m = runRuleMargin(inn);
    if (h + rh - a >= m) {
      rh = Math.max(0, a + m - h + (rand(league) < 0.3 ? randInt(league, 0, 2) : 0));
      h += rh;
      lh.push(rh);
      runRule = true;
      break;
    }
    h += rh;
    lh.push(rh);
    if (inn >= REGULATION && h !== a) break;
    if (a - h >= m) {
      runRule = true;
      break;
    }
    if (inn >= 14 && h === a) {
      // Safety valve for marathon games
      if (rand(league) < 0.5) {
        a += 1;
        la[la.length - 1] += 1;
      } else {
        h += 1;
        lh[lh.length - 1] += 1;
      }
      break;
    }
  }
  const innings = la.length;
  const hitsFor = (runs, bat, field) =>
    runs + poisson(league, Math.max(1.5, 3.4 + (bat.off - field.pit) / 25) * innings / REGULATION);
  const errorsFor = r => poisson(league, Math.max(0.15, 0.7 + (60 - r.def) / 50));
  return {
    away: a,
    home: h,
    innings,
    runRule,
    extra: innings > REGULATION,
    line: { away: la, home: lh },
    hits: { away: hitsFor(a, A, H), home: hitsFor(h, H, A) },
    errors: { away: errorsFor(A), home: errorsFor(H) },
    simulated: true,
  };
}

/**
 * Build a result from a manually-entered score. Either give run totals, or a
 * line score (runs per inning; the home side's last cell may be 'X'), which
 * then sets the totals. Hits and errors are optional.
 */
export function manualResult({ away, home, innings, line = null, hits = null, errors = null }) {
  const num = v => (v === '' || v == null ? null : Math.max(0, Math.floor(+v)));
  if (line) {
    const a = line.away.map(num);
    const h = line.home.map(v => (String(v).toUpperCase() === 'X' ? 'X' : num(v)));
    const n = Math.max(a.findLastIndex(v => v != null), h.findLastIndex(v => v != null)) + 1;
    if (n > 0) {
      line = { away: a.slice(0, n).map(v => v ?? 0), home: h.slice(0, n).map(v => v ?? 0) };
      away = line.away.reduce((x, y) => x + y, 0);
      home = line.home.reduce((x, y) => x + (y === 'X' ? 0 : y), 0);
      innings = n;
    } else line = null;
  }
  away = num(away);
  home = num(home);
  innings = num(innings) || REGULATION;
  if (away == null || home == null) throw new Error('Enter both scores.');
  if (away === home) throw new Error('Fastpitch games cannot end in a tie.');
  const he = (o, k) => (o && num(o[k]) != null ? num(o[k]) : null);
  const hasH = hits && he(hits, 'away') != null && he(hits, 'home') != null;
  const hasE = errors && he(errors, 'away') != null && he(errors, 'home') != null;
  // Boxes typed by hand (the rest can be estimated).
  const typed = { hits: { away: he(hits, 'away'), home: he(hits, 'home') }, errors: { away: he(errors, 'away'), home: he(errors, 'home') } };
  for (const k of ['hits', 'errors']) for (const s2 of ['away', 'home']) if (typed[k][s2] == null) delete typed[k][s2];
  return {
    away,
    home,
    innings,
    runRule: innings < REGULATION,
    extra: innings > REGULATION,
    line,
    hits: hasH ? { away: he(hits, 'away'), home: he(hits, 'home') } : null,
    errors: hasE ? { away: he(errors, 'away'), home: he(errors, 'home') } : null,
    typed,
    simulated: false,
  };
}

// ---------- hits and errors for entered scores ----------
/**
 * Fill in hits and errors for a hand-entered score from the two teams' ratings,
 * with the same model the simulator uses (hits = runs + extra base hits that
 * didn't score; errors from fielding), plus a nudge so teams that allowed more
 * runs tend to have made more errors. Values typed by hand are kept. Uses a
 * private random sequence keyed to the game, so the estimate is the same every
 * time for the same score and never changes the dynasty's own results.
 */
export function estimateHitsErrors(awayR, homeR, result, { neutral = true, key = '' } = {}) {
  let seed = 0;
  for (const ch of `${key}|${result.away}-${result.home}|${result.innings}`) seed = (seed * 31 + ch.charCodeAt(0)) | 0;
  const rng = { rngState: seed };
  const A = gameForm(rng, awayR, 0);
  const H = gameForm(rng, homeR, neutral ? 0 : 1.5);
  const innings = result.innings || REGULATION;
  const hitsFor = (runs, bat, field) => runs + poisson(rng, Math.max(1.5, 3.4 + (bat.off - field.pit) / 25) * innings / REGULATION);
  const errorsFor = (r, allowed) => poisson(rng, Math.max(0.15, 0.55 + (60 - r.def) / 50 + 0.04 * allowed) * Math.min(1.3, innings / REGULATION));
  const est = {
    hits: { away: hitsFor(result.away, A, H), home: hitsFor(result.home, H, A) },
    errors: { away: errorsFor(A, result.home), home: errorsFor(H, result.away) },
  };
  const keep = (typed, k) => ({ away: typed?.[k]?.away ?? est[k].away, home: typed?.[k]?.home ?? est[k].home });
  return { hits: keep(result.typed, 'hits'), errors: keep(result.typed, 'errors') };
}

// ---------- win probability ----------
// Estimated by simulating the matchup on a private random sequence (so it never
// changes the dynasty's own results). Cached per pair of ratings.
const probCache = new Map();
export function winProbability(awayR, homeR, { neutral = true } = {}) {
  const key = `${awayR.off},${awayR.pit},${awayR.def}|${homeR.off},${homeR.pit},${homeR.def}|${neutral ? 1 : 0}`;
  if (probCache.has(key)) return probCache.get(key);
  let seed = 0;
  for (const ch of key) seed = (seed * 31 + ch.charCodeAt(0)) | 0;
  const scratch = { rngState: seed };
  const N = 500;
  let away = 0;
  for (let i = 0; i < N; i++) {
    const r = simulateGame(scratch, awayR, homeR, { neutral });
    if (r.away > r.home) away++;
  }
  const p = { away: away / N, home: 1 - away / N };
  if (probCache.size > 5000) probCache.clear();
  probCache.set(key, p);
  return p;
}
