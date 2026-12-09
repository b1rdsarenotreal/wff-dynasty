// Dynamic ratings: every result nudges both nations' batting, pitching and
// fielding a little, by how they did against what was expected, plus a touch of
// luck. Changes are stored on the match so a cleared result undoes them exactly.
import { normal } from './rng.js?v=20261208230231';

const K = { olympics: 1.2, worldcup: 1.2, confed: 1, nationsleague: 1, challenger: 0.9, lcq: 0.9, confedqual: 0.8, ccqual: 0.8, confedcup: 0.8, u18conf: 1, u15conf: 1, u18wc: 1.2, u15wc: 1.2, u18confqual: 0.8, u15confqual: 0.8, friendly: 0.5 };
const EXP_RUNS = 3.9; // runs a side scores in an even game
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

function ovr(r) {
  return 0.35 * r.off + 0.45 * r.pit + 0.2 * r.def;
}

/** Fractional ratings behind the whole-number ones shown in the game. */
function exact(n) {
  if (!n.ratingF || ['off', 'pit', 'def'].some(k => Math.round(n.ratingF[k]) !== n.rating[k])) n.ratingF = { ...n.rating };
  return n.ratingF;
}

/** Apply a change and return what was actually applied (the 10–99 limits can cut it short). */
function apply(n, d, sign) {
  const f = exact(n);
  const done = {};
  for (const k of ['off', 'pit', 'def']) {
    const v = clamp(f[k] + sign * d[k], 10, 99);
    done[k] = (v - f[k]) * sign;
    f[k] = v;
    n.rating[k] = Math.round(f[k]);
  }
  return done;
}

export function applyForm(league, comp, match) {
  if (league.settings.dynamicRatings === false || !match.result) return;
  const A = league.nations[match.away];
  const H = league.nations[match.home];
  const r = match.result;
  const k = 1.6 * (K[comp.type] ?? 1) * (league.settings.formSpeed ?? 1);
  const diff = ovr(H.rating) + (match.neutral ? 0 : 1.5) - ovr(A.rating);
  const weHome = 1 / (1 + 10 ** (-diff / 14));
  const side = (rf, ra, won, we) => {
    const base = k * ((won ? 1 : 0) - we);
    // Runs measured against what a side of this strength would expect to score and allow.
    const tilt = (we - 0.5) * 5;
    const bat = 0.05 * k * clamp(rf - (EXP_RUNS + tilt), -6, 6);
    const arm = 0.05 * k * clamp(EXP_RUNS - tilt - ra, -6, 6);
    const luck = () => normal(league) * 0.12 * k;
    const round = x => Math.round(x * 1000) / 1000;
    return { off: round(0.7 * base + bat + luck()), pit: round(0.7 * base + arm + luck()), def: round(0.45 * base + 0.5 * arm + luck()) };
  };
  const homeWon = r.home > r.away;
  const dA = side(r.away, r.home, !homeWon, 1 - weHome), dH = side(r.home, r.away, homeWon, weHome);
  match.form = { away: apply(A, dA, 1), home: apply(H, dH, 1) };
}

export function revertForm(league, match) {
  if (!match.form) return;
  apply(league.nations[match.away], match.form.away, -1);
  apply(league.nations[match.home], match.form.home, -1);
  match.form = null;
}

/** Keep the exact ratings in step after a hand edit. */
export function syncExact(n) {
  n.ratingF = { ...n.rating };
}
