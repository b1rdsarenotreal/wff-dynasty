// Generic tournament engine: round-robin groups (or Nations League pool weeks),
// then a knockout bracket. Every match carries a day of the year and a venue.
import { applyMatchPoints, applyBonus, snapshotRankings, revertMatchPoints } from './rankings.js?v=20261207123029';
import { shuffle } from './rng.js?v=20261207123029';

const LETTERS = 'ABCDEFGHIJKLMNOP';

export function makeCompetition({ id, type, name, short, year, confed = null, host = null, city = null, start, entrants, format, qualifiesFor = null, poolHosts = null }) {
  return {
    id,
    type,
    name,
    short: short || name,
    year,
    confed,
    host,
    city,
    start,
    entrants: entrants.slice(),
    format: { groups: 1, koSize: 4, thirdPlace: true, ...format },
    poolHosts,
    groups: [],
    matches: [],
    koRounds: [],
    koStart: null,
    status: 'scheduled',
    placements: [],
    bonus: {},
    qualifiesFor,
    seq: 0,
  };
}

export function newMatch(comp, { away, home, stage, round, day, ko = false, group = null, venue = null }) {
  venue = venue || (comp.host ? { code: comp.host, city: comp.city } : null);
  const homeNation = venue?.code;
  const isHostGame = homeNation && (away === homeNation || home === homeNation);
  if (isHostGame && away === homeNation) [away, home] = [home, away];
  const m = {
    id: `${comp.id}-${++comp.seq}`,
    away,
    home,
    stage,
    group,
    round,
    day,
    ko,
    neutral: !isHostGame,
    venue,
    result: null,
    points: null,
  };
  comp.matches.push(m);
  return m;
}

export function roundRobin(teams) {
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
  if (comp.format.pools) return buildPoolWeeks(league, comp);
  const g = comp.format.groups;
  if (g > 0) {
    comp.groups = Array.from({ length: g }, (_, i) => ({ name: `Group ${LETTERS[i]}`, teams: [] }));
    seeded.forEach((code, i) => {
      const row = Math.floor(i / g);
      const col = row % 2 === 0 ? i % g : g - 1 - (i % g); // serpentine
      comp.groups[col].teams.push(code);
    });
    const perGroup = comp.groups.map(gr => roundRobin(gr.teams));
    const maxRounds = Math.max(...perGroup.map(r => r.length));
    for (let r = 0; r < maxRounds; r++) {
      perGroup.forEach((rounds, gi) => {
        (rounds[r] || []).forEach(([away, home]) =>
          newMatch(comp, { away, home, stage: comp.groups[gi].name, group: gi, round: r + 1, day: comp.start + r }),
        );
      });
    }
  } else {
    comp.koStart = comp.start;
    buildBracket(league, comp, seeded.slice(0, comp.format.koSize).map(c => ({ code: c, group: null })));
  }
}

/** Nations League preliminary round: pool weeks hosted around the world, one combined table. */
function buildPoolWeeks(league, comp) {
  const teams = comp.entrants.slice();
  comp.groups = [{ name: 'Preliminary round', teams: teams.slice() }];
  const weeks = comp.poolHosts.length;
  const pools = comp.poolHosts[0].length;
  const size = Math.ceil(teams.length / pools);
  let round = 0;
  for (let w = 0; w < weeks; w++) {
    const hosts = comp.poolHosts[w].filter(h => teams.includes(h));
    const rest = shuffle(league, teams.filter(t => !hosts.includes(t)));
    const groups = comp.poolHosts[w].map((h, p) => (teams.includes(h) ? [h] : []));
    for (const t of rest) {
      const p = groups.reduce((best, g, i) => (g.length < groups[best].length ? i : best), 0);
      if (groups[p].length < size) groups[p].push(t);
    }
    const rr = groups.map(g => roundRobin(g));
    const nRounds = Math.max(...rr.map(r => r.length));
    for (let r = 0; r < nRounds; r++) {
      rr.forEach((rounds, p) => {
        const host = comp.poolHosts[w][p];
        const venue = { code: host, city: league.nations[host]?.city || host };
        (rounds[r] || []).forEach(([away, home]) =>
          newMatch(comp, {
            away,
            home,
            stage: `Week ${w + 1} · Pool ${LETTERS[p]}`,
            group: 0,
            round: round + r + 1,
            day: comp.start + w * 7 + r,
            venue,
          }),
        );
      });
    }
    round += nRounds;
  }
}

export function groupStandings(league, comp, gi) {
  const teams = comp.groups[gi].teams;
  const rows = {};
  teams.forEach(c => (rows[c] = { code: c, gp: 0, w: 0, l: 0, rf: 0, ra: 0, streak: '' }));
  const games = comp.matches.filter(m => m.group === gi && !m.ko && m.result).sort((a, b) => a.day - b.day);
  for (const m of games) {
    const A = rows[m.away];
    const H = rows[m.home];
    if (!A || !H) continue;
    A.gp++;
    H.gp++;
    A.rf += m.result.away;
    A.ra += m.result.home;
    H.rf += m.result.home;
    H.ra += m.result.away;
    const aw = m.result.away > m.result.home;
    (aw ? A : H).w++;
    (aw ? H : A).l++;
    for (const [row, won] of [[A, aw], [H, !aw]]) {
      const k = won ? 'W' : 'L';
      row.streak = row.streak[0] === k ? k + (+row.streak.slice(1) + 1) : k + 1;
    }
  }
  const list = Object.values(rows);
  list.forEach(r => {
    r.pct = r.gp ? r.w / r.gp : 0;
    r.rd = r.rf - r.ra;
  });
  const h2h = (a, b) => {
    let wa = 0, wb = 0;
    for (const x of games) {
      if (!((x.away === a && x.home === b) || (x.away === b && x.home === a))) continue;
      const winner = x.result.away > x.result.home ? x.away : x.home;
      winner === a ? wa++ : wb++;
    }
    return wb - wa;
  };
  list.sort((a, b) => {
    if (b.w !== a.w) return b.w - a.w;
    if (a.gp !== b.gp) return b.pct - a.pct;
    const tied = list.filter(x => x.w === a.w);
    if (tied.length === 2) {
      const h = h2h(a.code, b.code);
      if (h) return h;
    }
    return b.rd - a.rd || a.ra - b.ra || league.nations[b.code].points - league.nations[a.code].points;
  });
  list.forEach((r, i) => {
    r.pos = i + 1;
    r.gb = ((list[0].w - r.w) + (r.l - list[0].l)) / 2;
  });
  return list;
}

export function koLabel(teamsInRound) {
  return { 2: 'Final', 4: 'Semifinal', 8: 'Quarterfinal', 16: 'Round of 16' }[teamsInRound] || `Round of ${teamsInRound}`;
}

function currentMaxRound(comp) {
  return comp.matches.reduce((mx, m) => Math.max(mx, m.round), 0);
}

function buildBracket(league, comp, seeds) {
  const n = seeds.length;
  const order = n === 8 ? [[0, 7], [3, 4], [1, 6], [2, 5]] : n === 4 ? [[0, 3], [1, 2]] : n === 16
    ? [[0, 15], [7, 8], [3, 12], [4, 11], [1, 14], [6, 9], [2, 13], [5, 10]] : [[0, 1]];
  const pairs = order.map(([i, j]) => [seeds[i], seeds[j]]);
  for (let i = 0; i < pairs.length; i++) {
    if (pairs[i][0].group !== null && pairs[i][0].group === pairs[i][1].group && comp.groups.length > 1) {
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
  if (comp.koStart == null) {
    const lastDay = comp.matches.reduce((mx, m) => Math.max(mx, m.day), comp.start);
    comp.koStart = comp.format.koStartOffset != null ? comp.start + comp.format.koStartOffset : lastDay + 2;
  }
  comp.seeds = seeds.map(s => s.code);
  const round = currentMaxRound(comp) + 1;
  const label = koLabel(n);
  const venue = comp.finalsHost ? { code: comp.finalsHost, city: league.nations[comp.finalsHost]?.city } : null;
  const ids = pairs.map(([hi, lo]) =>
    newMatch(comp, { away: lo.code, home: hi.code, stage: label, round, ko: true, day: comp.koStart, venue }).id,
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
  let out = picked.slice(0, k);
  // Finals host qualifies automatically (Nations League)
  const fh = comp.finalsHost;
  if (fh && comp.format.hostInKO && !out.some(r => r.code === fh)) {
    const row = tables.flat().find(r => r.code === fh);
    out = [...out.slice(0, k - 1), { ...row, group: 0 }];
  }
  return out.map(r => ({ code: r.code, group: r.group }));
}

export function winnerOf(m) {
  return m.result.away > m.result.home ? m.away : m.home;
}
export function loserOf(m) {
  return m.result.away > m.result.home ? m.home : m.away;
}

export function getMatch(comp, id) {
  return comp.matches.find(m => m.id === id);
}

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
  const champ = league.nations[comp.placements[0]];
  const final = comp.matches.find(m => m.stage === 'Final');
  const score = final ? ` (${Math.max(final.result.away, final.result.home)}–${Math.min(final.result.away, final.result.home)} over ${league.nations[loserOf(final)].name})` : '';
  league.log.unshift({ year: comp.year, day: final?.day || comp.start, kind: comp.type, comp: comp.id, text: `${champ.name} win the ${comp.name}${score}` });
}

function progress(league, comp) {
  if (comp.koRounds.length === 0) {
    if (!comp.matches.every(m => m.result)) return;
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
  const day = comp.koStart + comp.koRounds.length;
  const venue = comp.finalsHost ? { code: comp.finalsHost, city: league.nations[comp.finalsHost]?.city } : null;
  const winners = main.map(winnerOf);
  const ids = [];
  if (winners.length === 2 && comp.format.thirdPlace) {
    const losers = main.map(loserOf);
    ids.push(newMatch(comp, { away: losers[1], home: losers[0], stage: 'Third place', round, ko: true, day, venue }).id);
  }
  for (let i = 0; i < winners.length; i += 2) {
    ids.push(newMatch(comp, { away: winners[i + 1], home: winners[i], stage: koLabel(winners.length), round, ko: true, day, venue }).id);
  }
  comp.koRounds.push(ids);
}

export function recordResult(league, comp, match, result) {
  if (match.result) throw new Error('Match already has a result.');
  if (result.away === result.home) throw new Error('Fastpitch games need a winner.');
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
