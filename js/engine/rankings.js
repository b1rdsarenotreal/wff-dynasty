// WFF World Ranking: Elo-style "SUM" formula (FIFA/FIVB style)
//   P_after = P_before + I * (W - We)
//   We = 1 / (1 + 10^(-(P_team - P_opp) / divisor))
// W reflects the score, not just win/loss (like FIVB's set-score results),
// plus placement bonus points awarded when a tournament finishes.

export function resultValue(winnerRuns, loserRuns, innings, runRule) {
  const margin = winnerRuns - loserRuns;
  if (innings > 7) return 0.65; // extra-inning win
  if (runRule || margin >= 7) return 1.0;
  if (margin >= 4) return 0.9;
  if (margin >= 2) return 0.8;
  return 0.7;
}

export function expected(pTeam, pOpp, divisor = 600) {
  return 1 / (1 + Math.pow(10, -(pTeam - pOpp) / divisor));
}

export function initialPoints(overall) {
  return Math.round(1000 + (overall - 50) * 16);
}

export function importanceFor(league, comp, match) {
  const imp = league.settings.importance[comp.type] || { group: 10, ko: 10 };
  return match.ko && !match.classif ? imp.ko : imp.group; // classification games count like group games
}

const FINAL_TOURNAMENTS = new Set(['worldcup', 'olympics', 'confed', 'nationsleague']);

/** Apply ranking change for a played match; stores the change on the match. */
export function applyMatchPoints(league, comp, match) {
  const A = league.nations[match.away];
  const H = league.nations[match.home];
  const r = match.result;
  const I = importanceFor(league, comp, match);
  const div = league.settings.rankingDivisor;
  const awayWon = r.away > r.home;
  const val = awayWon
    ? resultValue(r.away, r.home, r.innings, r.runRule)
    : resultValue(r.home, r.away, r.innings, r.runRule);
  const Wa = awayWon ? val : 1 - val;
  const We = expected(A.points, H.points, div);
  let dA = I * (Wa - We);
  let dH = -dA;
  if (match.ko && !match.classif && league.settings.noLossInKnockouts && FINAL_TOURNAMENTS.has(comp.type)) {
    if (!awayWon && dA < 0) dA = 0;
    if (awayWon && dH < 0) dH = 0;
  }
  dA = Math.round(dA * 100) / 100;
  dH = Math.round(dH * 100) / 100;
  A.elo = round2(A.elo + dA);
  H.elo = round2(H.elo + dH);
  refreshPoints(league, A);
  refreshPoints(league, H);
  match.points = { away: dA, home: dH };
}

/** Undo a match's ranking change (used when editing a result). */
export function revertMatchPoints(league, match) {
  if (!match.points) return;
  const A = league.nations[match.away];
  const H = league.nations[match.home];
  A.elo = round2(A.elo - match.points.away);
  H.elo = round2(H.elo - match.points.home);
  refreshPoints(league, A);
  refreshPoints(league, H);
  match.points = null;
}

const round2 = x => Math.round(x * 100) / 100;

// Tournament bonus points count fully for the current and previous year,
// then 50% and 25%, and drop off after 4 years (like FIFA's old 4-year cycle).
export const BONUS_WEIGHTS = [1, 1, 0.5, 0.25];

export function activeBonus(league, n) {
  let total = 0;
  for (const b of n.bonuses) total += b.pts * (BONUS_WEIGHTS[league.year - b.year] || 0);
  return round2(total);
}

/** Every nation starts from a common base; its starting edge (or deficit) from the
 *  base fades on the same 4-year scale as tournament bonuses. */
export const START_BASE = 1000;
export function activeSeed(league, n) {
  if (!n.seed) return 0;
  return round2(n.seed.pts * (BONUS_WEIGHTS[league.year - n.seed.year] || 0));
}

/** Split a nation's starting points into the base (kept) and its starting edge (fades). */
export function seedNation(n, year, start = n.elo) {
  n.seed = { pts: round2(start - START_BASE), year };
  n.elo = round2(n.elo - n.seed.pts);
}

export function refreshPoints(league, n) {
  n.points = round2(n.elo + activeSeed(league, n) + activeBonus(league, n));
}

export function refreshAllPoints(league) {
  for (const n of Object.values(league.nations)) {
    n.bonuses = n.bonuses.filter(b => league.year - b.year < BONUS_WEIGHTS.length);
    refreshPoints(league, n);
  }
}

export function applyBonus(league, comp) {
  const table = league.settings.bonus[comp.type] || [];
  comp.bonus = {};
  comp.placements.forEach((code, i) => {
    const b = table[i] || 0;
    if (b) {
      const n = league.nations[code];
      n.bonuses.push({ year: comp.year, comp: comp.id, pts: b });
      refreshPoints(league, n);
      comp.bonus[code] = b;
    }
  });
}

/** Sorted list of nations by points. */
export function rankingTable(league, confed = null) {
  return Object.values(league.nations)
    .filter(n => !confed || n.confed === confed)
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
}

export function worldRankMap(league) {
  const m = {};
  rankingTable(league).forEach((n, i) => (m[n.code] = i + 1));
  return m;
}

export function snapshotRankings(league, label) {
  const pts = {};
  for (const n of Object.values(league.nations)) pts[n.code] = n.points;
  league.rankHistory.push({ label, year: league.year, points: pts });
}
