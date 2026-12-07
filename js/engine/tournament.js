// Generic tournament engine: optional round-robin groups, then a knockout bracket.
import { applyMatchPoints, applyBonus, snapshotRankings, revertMatchPoints } from './rankings.js';

const GROUP_NAMES = 'ABCDEFGH';

export function makeCompetition({ id, type, name, short, year, confed = null, host = null, entrants, format, qualifiesFor = null }) {
  return {
    id,
    type,
    name,
    short: short || name,
    year,
    confed,
    host,
    entrants: entrants.slice(),
    format: { groups: 1, koSize: 4, thirdPlace: true, ...format },
    groups: [],
    matches: [],
    koRounds: [],
    status: 'scheduled',
    placements: [],
    bonus: {},
    qualifiesFor,
    qualified: null,
    seq: 0,
  };
}

function newMatch(comp, { away, home, stage, round, ko = false, group = null }) {
  const isHostGame = comp.host && (away === comp.host || home === comp.host);
  if (isHostGame && away === comp.host) [away, home] = [home, away];
  const m = {
    id: `${comp.id}-${++comp.seq}`,
    away,
    home,
    stage,
    group,
    round,
    ko,
    neutral: !isHostGame,
    result: null,
    points: null,
  };
  comp.matches.push(m);
  return m;
}

function roundRobin(teams) {
  const t = teams.slice();
  if (t.length % 2) t.push(null);
  const n = t.length;
  const rounds = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs = [];
    for (let i = 0; i < n / 2; i++) {
      const x = t[i];
      const y = t[n - 1 - i];
      if (x && y) pairs.push(r % 2 ? [x, y] : [y, x]);
    }
    rounds.push(pairs);
    t.splice(1, 0, t.pop());
  }
  return rounds;
}

function byPoints(league) {
  return (a, b) => league.nations[b].points - league.nations[a].points;
}

export function startCompetition(league, comp) {
  if (comp.status !== 'scheduled') return;
  let seeded = comp.entrants.slice().sort(byPoints(league));
  if (comp.host && seeded.includes(comp.host)) seeded = [comp.host, ...seeded.filter(c => c !== comp.host)];
  comp.entrants = seeded;
  comp.status = 'active';
  const g = comp.format.groups;
  if (g > 0) {
    comp.groups = Array.from({ length: g }, (_, i) => ({ name: `Group ${GROUP_NAMES[i]}`, teams: [] }));
    seeded.forEach((code, i) => {
      const row = Math.floor(i / g);
      const col = row % 2 === 0 ? i % g : g - 1 - (i % g); // serpentine
      comp.groups[col].teams.push(code);
    });
    let maxRounds = 0;
    const perGroup = comp.groups.map(gr => roundRobin(gr.teams));
    perGroup.forEach(r => (maxRounds = Math.max(maxRounds, r.length)));
    for (let r = 0; r < maxRounds; r++) {
      perGroup.forEach((rounds, gi) => {
        (rounds[r] || []).forEach(([away, home]) =>
          newMatch(comp, { away, home, stage: comp.groups[gi].name, group: gi, round: r + 1 }),
        );
      });
    }
  } else {
    buildBracket(league, comp, seeded.slice(0, comp.format.koSize).map(c => ({ code: c, group: null })));
  }
}

export function groupStandings(league, comp, gi) {
  const teams = comp.groups[gi].teams;
  const rows = {};
  teams.forEach(c => (rows[c] = { code: c, gp: 0, w: 0, l: 0, rf: 0, ra: 0 }));
  const games = comp.matches.filter(m => m.group === gi && !m.ko && m.result);
  for (const m of games) {
    const A = rows[m.away];
    const H = rows[m.home];
    A.gp++;
    H.gp++;
    A.rf += m.result.away;
    A.ra += m.result.home;
    H.rf += m.result.home;
    H.ra += m.result.away;
    if (m.result.away > m.result.home) {
      A.w++;
      H.l++;
    } else {
      H.w++;
      A.l++;
    }
  }
  const list = Object.values(rows);
  list.forEach(r => {
    r.pct = r.gp ? r.w / r.gp : 0;
    r.rd = r.rf - r.ra;
  });
  const h2h = (a, b) => {
    const m = games.find(x => (x.away === a && x.home === b) || (x.away === b && x.home === a));
    if (!m) return 0;
    const winner = m.result.away > m.result.home ? m.away : m.home;
    return winner === a ? -1 : 1;
  };
  list.sort((a, b) => {
    if (b.w !== a.w) return b.w - a.w;
    const tied = list.filter(x => x.w === a.w);
    if (tied.length === 2) {
      const h = h2h(a.code, b.code);
      if (h) return h;
    }
    return b.rd - a.rd || a.ra - b.ra || league.nations[b.code].points - league.nations[a.code].points;
  });
  list.forEach((r, i) => (r.pos = i + 1));
  return list;
}

function koLabel(teamsInRound) {
  return { 2: 'Final', 4: 'Semifinal', 8: 'Quarterfinal', 16: 'Round of 16' }[teamsInRound] || `Round of ${teamsInRound}`;
}

function currentMaxRound(comp) {
  return comp.matches.reduce((mx, m) => Math.max(mx, m.round), 0);
}

function buildBracket(league, comp, seeds) {
  // seeds: [{code, group}] in seed order. Standard bracket: 1v8, 4v5, 2v7, 3v6.
  const n = seeds.length;
  const order = n === 8 ? [[0, 7], [3, 4], [1, 6], [2, 5]] : n === 4 ? [[0, 3], [1, 2]] : n === 16
    ? [[0, 15], [7, 8], [3, 12], [4, 11], [1, 14], [6, 9], [2, 13], [5, 10]] : [[0, 1]];
  const pairs = order.map(([i, j]) => [seeds[i], seeds[j]]);
  // Avoid same-group rematches in the first knockout round where possible.
  for (let i = 0; i < pairs.length; i++) {
    if (pairs[i][0].group !== null && pairs[i][0].group === pairs[i][1].group) {
      for (let j = 0; j < pairs.length; j++) {
        if (j === i) continue;
        const a = pairs[i][1];
        const b = pairs[j][1];
        if (pairs[i][0].group !== b.group && pairs[j][0].group !== a.group) {
          pairs[i][1] = b;
          pairs[j][1] = a;
          break;
        }
      }
    }
  }
  const round = currentMaxRound(comp) + 1;
  const label = koLabel(n);
  const ids = pairs.map(([hi, lo]) =>
    newMatch(comp, { away: lo.code, home: hi.code, stage: label, round, ko: true }).id,
  );
  comp.koRounds.push(ids);
}

function koAdvancers(league, comp) {
  const k = comp.format.koSize;
  const g = comp.groups.length;
  const tables = comp.groups.map((_, gi) => groupStandings(league, comp, gi));
  const per = Math.max(1, Math.floor(k / g));
  const picked = [];
  tables.forEach((t, gi) => t.slice(0, per).forEach(r => picked.push({ ...r, group: gi })));
  if (picked.length < k) {
    const rest = [];
    tables.forEach((t, gi) => t.slice(per).forEach(r => rest.push({ ...r, group: gi })));
    rest.sort((a, b) => a.pos - b.pos || b.pct - a.pct || b.rd - a.rd);
    picked.push(...rest.slice(0, k - picked.length));
  }
  picked.sort((a, b) => a.pos - b.pos || b.pct - a.pct || b.rd - a.rd || a.ra - b.ra);
  return picked.slice(0, k).map(r => ({ code: r.code, group: r.group }));
}

function winnerOf(m) {
  return m.result.away > m.result.home ? m.away : m.home;
}
function loserOf(m) {
  return m.result.away > m.result.home ? m.home : m.away;
}

export function getMatch(comp, id) {
  return comp.matches.find(m => m.id === id);
}

/** Overall record across the whole competition, for ordering eliminated teams. */
function overallRecord(comp, code) {
  let w = 0, gp = 0, rd = 0;
  for (const m of comp.matches) {
    if (!m.result || (m.away !== code && m.home !== code)) continue;
    gp++;
    const isAway = m.away === code;
    const f = isAway ? m.result.away : m.result.home;
    const a = isAway ? m.result.home : m.result.away;
    rd += f - a;
    if (f > a) w++;
  }
  return { pct: gp ? w / gp : 0, rd };
}

function computePlacements(league, comp) {
  const placed = [];
  const add = c => !placed.includes(c) && placed.push(c);
  const sortByRecord = list =>
    list.slice().sort((a, b) => {
      const ra = overallRecord(comp, a), rb = overallRecord(comp, b);
      return rb.pct - ra.pct || rb.rd - ra.rd || league.nations[b].points - league.nations[a].points;
    });
  if (comp.koRounds.length) {
    // Walk rounds from the last back to the first.
    for (let r = comp.koRounds.length - 1; r >= 0; r--) {
      const ms = comp.koRounds[r].map(id => getMatch(comp, id));
      const final = ms.find(m => m.stage === 'Final');
      const third = ms.find(m => m.stage === 'Third place');
      if (final) {
        add(winnerOf(final));
        add(loserOf(final));
        if (third) {
          add(winnerOf(third));
          add(loserOf(third));
        }
      } else {
        sortByRecord(ms.map(loserOf).filter(c => !placed.includes(c))).forEach(add);
      }
    }
  }
  if (comp.groups.length) {
    const tables = comp.groups.map((_, gi) => groupStandings(league, comp, gi));
    const rest = [];
    tables.forEach(t => t.forEach(r => !placed.includes(r.code) && rest.push(r)));
    rest.sort((a, b) => a.pos - b.pos || b.pct - a.pct || b.rd - a.rd);
    rest.forEach(r => add(r.code));
  }
  comp.entrants.forEach(add);
  return placed;
}

function finishCompetition(league, comp) {
  comp.placements = computePlacements(league, comp);
  applyBonus(league, comp);
  comp.status = 'done';
  snapshotRankings(league, `${comp.year} ${comp.short}`);
  league.log.unshift({ year: comp.year, text: `${league.nations[comp.placements[0]].name} win the ${comp.name}` });
}

/** After a result is recorded, advance the stage if needed. */
function progress(league, comp) {
  if (comp.koRounds.length === 0) {
    const groupDone = comp.matches.every(m => m.result);
    if (!groupDone) return;
    if (comp.format.koSize >= 2) buildBracket(league, comp, koAdvancers(league, comp));
    else finishCompetition(league, comp);
    return;
  }
  const last = comp.koRounds[comp.koRounds.length - 1].map(id => getMatch(comp, id));
  if (!last.every(m => m.result)) return;
  const main = last.filter(m => m.stage !== 'Third place');
  if (main.length === 1) {
    finishCompetition(league, comp);
    return;
  }
  const round = currentMaxRound(comp) + 1;
  const winners = main.map(winnerOf);
  const ids = [];
  for (let i = 0; i < winners.length; i += 2) {
    ids.push(newMatch(comp, { away: winners[i + 1], home: winners[i], stage: koLabel(winners.length), round, ko: true }).id);
  }
  if (winners.length === 2 && comp.format.thirdPlace) {
    const losers = main.map(loserOf);
    ids.push(newMatch(comp, { away: losers[1], home: losers[0], stage: 'Third place', round, ko: true }).id);
  }
  comp.koRounds.push(ids);
}

export function recordResult(league, comp, match, result) {
  if (match.result) throw new Error('Match already has a result.');
  if (match.ko && result.away === result.home) throw new Error('Knockout games need a winner.');
  match.result = result;
  applyMatchPoints(league, comp, match);
  if (comp.type !== 'friendly') progress(league, comp);
}

export function isLocked(comp, match) {
  if (comp.type === 'friendly') return false;
  if (comp.status === 'done') return true;
  if (!match.ko) return comp.koRounds.length > 0;
  const idx = comp.koRounds.findIndex(r => r.includes(match.id));
  return idx < comp.koRounds.length - 1;
}

export function clearResult(league, comp, match) {
  if (isLocked(comp, match)) throw new Error('This result is locked because later games depend on it.');
  revertMatchPoints(league, match);
  match.result = null;
}

export function nextRound(comp) {
  const pending = comp.matches.filter(m => !m.result);
  if (!pending.length) return [];
  const r = Math.min(...pending.map(m => m.round));
  return pending.filter(m => m.round === r);
}
