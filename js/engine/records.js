// Derived history: season summaries, head-to-head, titles and the record book.
import { winnerOf } from './tournament.js?v=20261208231151';

const PLACE_TEXT = ['Champion', 'Runner-up', 'Third', 'Fourth'];

/** Every played game in date order. */
/** Played games, oldest first. Youth games are left out unless asked for ({ youth: true }),
 *  so senior records, forms and head-to-heads stay senior. */
export function playedGames(league, filter = null, { youth = false } = {}) {
  const out = [];
  for (const c of league.competitions) {
    if (!youth && (c.age || /^u1[58]/.test(c.type))) continue;
    for (const m of c.matches) if (m.result && (!filter || filter(c, m))) out.push({ comp: c, match: m });
  }
  out.sort((a, b) => a.comp.year - b.comp.year || a.match.day - b.match.day || a.match.round - b.match.round);
  return out;
}

export function teamView(m, code) {
  const isAway = m.away === code;
  const f = isAway ? m.result.away : m.result.home;
  const a = isAway ? m.result.home : m.result.away;
  return { opp: isAway ? m.home : m.away, f, a, won: f > a, isAway };
}

export function record(games, code) {
  let w = 0, l = 0, rf = 0, ra = 0;
  for (const { match: m } of games) {
    const t = teamView(m, code);
    t.won ? w++ : l++;
    rf += t.f;
    ra += t.a;
  }
  return { w, l, rf, ra };
}

export function finishText(comp, code) {
  const i = comp.placements.indexOf(code);
  if (i < 0) return '';
  if (comp.type === 'confedcup') {
    const div = 'ABCDEFGHIJ'[comp.division] || comp.division + 1;
    const n = comp.placements.length;
    const tag = comp.division === 0 && i < comp.places ? ' · Challenger Cup' : comp.division > 0 && i < comp.places ? ' · Promoted' : comp.down && (comp.relegated ? comp.relegated.includes(code) : i >= n - comp.down) ? ' · Relegated' : '';
    return `Div. ${div} ${ordinal(i + 1)}${tag}`;
  }
  if (comp.places && comp.type !== 'confed' && comp.playoff) return comp.qualified?.includes(code) ? (comp.playoff.direct.includes(code) ? 'Qualified' : 'Qualified (playoff)') : comp.playoff.ties.some(t => t.hi === code || t.lo === code) ? 'Lost playoff' : 'Eliminated';
  if (comp.places && comp.type !== 'confed') return comp.qualified?.includes(code) ? 'Qualified' : comp.koRounds.flat().some(id => { const m = comp.matches.find(x => x.id === id); return m.away === code || m.home === code; }) ? 'Knockout' : 'Eliminated';
  if (i < 4 && comp.koRounds.length) return PLACE_TEXT[i];
  if (comp.koRounds.length) {
    const inKO = comp.koRounds.flat().some(id => {
      const m = comp.matches.find(x => x.id === id);
      return m.away === code || m.home === code;
    });
    if (inKO) {
      const lastKO = comp.matches.filter(m => m.ko && (m.away === code || m.home === code)).pop();
      return lastKO ? `${lastKO.stage}s` : `${i + 1}th`;
    }
    return comp.groups.length > 1 ? 'Group stage' : `${ordinal(i + 1)}`;
  }
  return ordinal(i + 1);
}

export function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** A nation's year: record, events and finishes, year-end rank. */
export function nationYear(league, code, year) {
  const games = playedGames(league, (c, m) => c.year === year && (m.away === code || m.home === code));
  const rec = record(games, code);
  const events = league.competitions
    .filter(c => c.year === year && c.type !== 'friendly' && c.entrants.includes(code))
    .map(c => ({ comp: c, finish: c.status === 'done' ? finishText(c, code) : 'In progress', place: c.placements.indexOf(code) }));
  const snap = league.rankHistory.find(h => h.label === `${year} end`);
  let rankEnd = null;
  if (snap) rankEnd = Object.keys(snap.points).sort((a, b) => snap.points[b] - snap.points[a]).indexOf(code) + 1 || null;
  return { year, games, ...rec, events, rankEnd };
}

export function nationYears(league, code) {
  const years = [...new Set(league.competitions.map(c => c.year))].sort((a, b) => b - a);
  return years.map(y => nationYear(league, code, y)).filter(y => y.games.length || y.events.length);
}

export function headToHead(league, code) {
  const map = {};
  for (const g of playedGames(league, (c, m) => m.away === code || m.home === code)) {
    const t = teamView(g.match, code);
    const r = (map[t.opp] = map[t.opp] || { opp: t.opp, w: 0, l: 0, rf: 0, ra: 0, last: null });
    t.won ? r.w++ : r.l++;
    r.rf += t.f;
    r.ra += t.a;
    r.last = g;
  }
  return Object.values(map).sort((a, b) => b.w + b.l - (a.w + a.l) || b.w - a.w);
}

export function titles(league) {
  const t = {};
  for (const c of league.competitions) {
    if (c.status !== 'done' || !TITLE_TYPES.includes(c.type)) continue;
    const code = c.placements[0];
    t[code] = t[code] || { code, olympics: 0, worldcup: 0, nationsleague: 0, confed: 0, challenger: 0, medals: [0, 0, 0] };
    t[code][c.type]++;
    if (c.type === 'olympics' || c.type === 'worldcup') {
      c.placements.slice(0, 3).forEach((p, i) => {
        t[p] = t[p] || { code: p, olympics: 0, worldcup: 0, nationsleague: 0, confed: 0, challenger: 0, medals: [0, 0, 0] };
        t[p].medals[i]++;
      });
    }
  }
  return Object.values(t);
}

export function recordBook(league) {
  const games = playedGames(league);
  const biggest = games
    .map(g => ({ ...g, margin: Math.abs(g.match.result.away - g.match.result.home) }))
    .sort((a, b) => b.margin - a.margin)
    .slice(0, 10);
  const mostRuns = [];
  for (const g of games) {
    mostRuns.push({ ...g, code: g.match.away, runs: g.match.result.away });
    mostRuns.push({ ...g, code: g.match.home, runs: g.match.result.home });
  }
  mostRuns.sort((a, b) => b.runs - a.runs);
  const noHitters = [];
  for (const g of games) {
    const h = g.match.result.hits;
    if (!h) continue;
    if (h.away === 0) noHitters.push({ ...g, pitching: g.match.home, victim: g.match.away });
    if (h.home === 0 && g.match.result.innings >= 5) noHitters.push({ ...g, pitching: g.match.away, victim: g.match.home });
  }
  const longest = [];
  for (const g of games) {
    const ex = g.match.result.innings;
    if (ex > 7) longest.push({ ...g, innings: ex });
  }
  longest.sort((a, b) => b.innings - a.innings);
  // Win streaks across all games
  const cur = {}, start = {}, best = [];
  for (const g of games) {
    const w = winnerOf(g.match);
    const l = w === g.match.away ? g.match.home : g.match.away;
    if (!cur[w]) start[w] = g;
    cur[w] = (cur[w] || 0) + 1;
    if (cur[l]) best.push({ code: l, n: cur[l], from: start[l], to: g });
    cur[l] = 0;
  }
  for (const [code, n] of Object.entries(cur)) if (n) best.push({ code, n, from: start[code], to: null, active: true });
  best.sort((a, b) => b.n - a.n);
  // Best seasons
  const seasons = [];
  const years = [...new Set(league.competitions.map(c => c.year))];
  for (const y of years) {
    for (const code of Object.keys(league.nations)) {
      const yr = games.filter(g => g.comp.year === y && (g.match.away === code || g.match.home === code));
      if (yr.length < 10) continue;
      const r = record(yr, code);
      seasons.push({ code, year: y, ...r, pct: r.w / (r.w + r.l) });
    }
  }
  seasons.sort((a, b) => b.pct - a.pct || b.w - a.w);
  return {
    biggest,
    mostRuns: mostRuns.slice(0, 10),
    noHitters: noHitters.reverse().slice(0, 15),
    noHitterCount: noHitters.length,
    longest: longest.slice(0, 10),
    streaks: best.slice(0, 10),
    seasons: seasons.slice(0, 10),
    totalGames: games.length,
  };
}

// ---------- Federation views ----------
export const FAMILIES = [
  { key: 'olympics', name: 'Olympic Softball Tournament', short: 'Olympics', every: 'Every four years (2024, 2028, …)' },
  { key: 'worldcup', name: 'WFF World Cup', short: 'World Cup', every: 'Every four years (2022, 2026, …)' },
  { key: 'nationsleague', name: 'WFF Nations League', short: 'Nations League', every: 'Every year' },
  { key: 'confed', name: 'Confederation Championships', short: 'Confed Championships', every: 'Every odd year' },
  { key: 'challenger', name: 'WFF Challenger Cup', short: 'Challenger Cup', every: 'Every year' },
  { key: 'lcq', name: 'Last-Chance Qualifier', short: 'Last-Chance Qualifier', every: 'Odd years, after the confederation championships', qual: true },
  { key: 'confedqual', name: 'Confederation Championship Qualifiers', short: 'Confed Qualifiers', every: 'Even years, for the next year’s championships', qual: true },
  { key: 'confedcup', name: 'Confederation Cups', short: 'Confederation Cups', every: 'Every spring, in divisions with promotion and relegation', qual: true },
  { key: 'u18wc', name: 'WFF U-18 World Cup', short: 'U-18 World Cup', every: 'Every odd year', youth: true },
  { key: 'u15wc', name: 'WFF U-15 World Cup', short: 'U-15 World Cup', every: 'Every odd year', youth: true },
  { key: 'u18conf', name: 'U-18 Confederation Championships', short: 'U-18 Confed Championships', every: 'Every even year', youth: true },
  { key: 'u15conf', name: 'U-15 Confederation Championships', short: 'U-15 Confed Championships', every: 'Every even year', youth: true },
  { key: 'u18confqual', name: 'U-18 Championship Qualifiers', short: 'U-18 Qualifiers', every: 'Even years, in spring', youth: true, qual: true },
  { key: 'u15confqual', name: 'U-15 Championship Qualifiers', short: 'U-15 Qualifiers', every: 'Even years, in spring', youth: true, qual: true },
  { key: 'ccqual', name: 'Challenger Cup Qualifiers', short: 'Challenger Cup Qualifiers', every: 'Every spring', qual: true },
];
const TITLE_TYPES = ['olympics', 'worldcup', 'nationsleague', 'confed', 'challenger'];

/** Ranking position at every release (snapshot). */
export function rankAt(snap, code) {
  return Object.keys(snap.points).sort((a, b) => snap.points[b] - snap.points[a]).indexOf(code) + 1 || null;
}

export function rankStats(league, code) {
  let hi = null, lo = null;
  for (const h of league.rankHistory) {
    const r = rankAt(h, code);
    if (!r) continue;
    if (!hi || r < hi.rank) hi = { rank: r, label: h.label };
    if (!lo || r > lo.rank) lo = { rank: r, label: h.label };
  }
  return { hi, lo };
}

/** Releases spent at No. 1, per nation. */
export function weeksAtTop(league) {
  const out = {};
  for (const h of league.rankHistory) {
    const top = Object.keys(h.points).sort((a, b) => h.points[b] - h.points[a])[0];
    out[top] = (out[top] || 0) + 1;
  }
  return out;
}

export function form(league, code, n = 10) {
  return playedGames(league, (c, m) => m.away === code || m.home === code).slice(-n).map(g => ({ ...g, ...teamView(g.match, code) }));
}

/** Every edition a nation entered, by competition family. */
export function tournamentRecord(league, code) {
  const out = {};
  for (const f of FAMILIES) out[f.key] = [];
  for (const c of league.competitions) {
    if (c.type === 'friendly' || !c.entrants.includes(code) || c.status === 'scheduled') continue;
    const games = playedGames(league, (cc, m) => cc === c && (m.away === code || m.home === code), { youth: true });
    const r = record(games, code);
    out[c.type].push({ comp: c, ...r, finish: c.status === 'done' ? finishText(c, code) : 'In progress', place: c.placements.indexOf(code) });
  }
  return out;
}

/** Current holder of each title (confed titles per confederation). */
export function titleHolders(league) {
  const out = [];
  for (const f of FAMILIES.filter(x => !x.qual && !x.youth)) {
    if (f.key === 'confed') {
      for (const cf of league.confeds) {
        const c = league.competitions.filter(x => x.type === 'confed' && x.confed === cf.id && x.status === 'done').pop();
        out.push({ family: f, confed: cf, comp: c || null });
      }
    } else {
      const c = league.competitions.filter(x => x.type === f.key && x.status === 'done').pop();
      out.push({ family: f, comp: c || null });
    }
  }
  return out;
}

/** World Cup / Olympic appearances. */
export function appearances(league) {
  const out = {};
  for (const c of league.competitions) {
    if (c.type !== 'worldcup' && c.type !== 'olympics') continue;
    for (const code of c.entrants) {
      out[code] = out[code] || { code, worldcup: 0, olympics: 0 };
      out[code][c.type]++;
    }
  }
  return Object.values(out);
}
