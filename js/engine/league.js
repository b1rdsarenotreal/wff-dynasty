// Dynasty state: nations, calendar, qualification, year rollover.
import { NATIONS, DEFAULT_CONFEDS, DEFAULT_SETTINGS, DEFAULT_HOSTS, flagFromIso2 } from './data.js';
import { rand, normal, pick } from './rng.js';
import { initialPoints, rankingTable, snapshotRankings, refreshAllPoints } from './rankings.js';
import { makeCompetition, startCompetition, recordResult, nextRound } from './tournament.js';
import { simulateGame } from './sim.js';

export const SAVE_VERSION = 1;

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const deepCopy = o => JSON.parse(JSON.stringify(o));

export function isOlympicYear(y) {
  return y >= 2024 && y % 4 === 0;
}
export function isWorldCupYear(y) {
  return y % 4 === 2;
}
export function isConfedYear(y) {
  return y % 2 === 1;
}

export function createLeague(seed = Date.now() % 2147483647) {
  const league = {
    version: SAVE_VERSION,
    name: 'World Fastpitch Federation',
    rngState: seed | 0,
    year: DEFAULT_SETTINGS.startYear,
    settings: deepCopy(DEFAULT_SETTINGS),
    confeds: deepCopy(DEFAULT_CONFEDS),
    hosts: { ...DEFAULT_HOSTS },
    nations: {},
    competitions: [],
    nationsLeagueCore: [],
    rankHistory: [],
    log: [],
  };
  for (const [code, name, iso2, confed, ovr] of NATIONS) {
    const v = () => normal(league) * 3;
    const rating = {
      off: clamp(Math.round(ovr + v()), 10, 99),
      pit: clamp(Math.round(ovr + v()), 10, 99),
      def: clamp(Math.round(ovr + v()), 10, 99),
    };
    league.nations[code] = {
      code,
      name,
      flag: flagFromIso2(iso2),
      confed,
      rating,
      potential: ovr,
      elo: initialPoints(ovr),
      bonuses: [],
      points: initialPoints(ovr),
    };
  }
  snapshotRankings(league, '2021 start');
  league.nationsLeagueCore = rankingTable(league).slice(0, league.settings.nationsLeagueSize).map(n => n.code);
  generateYear(league);
  return league;
}

export function overall(n) {
  return Math.round(0.35 * n.rating.off + 0.45 * n.rating.pit + 0.2 * n.rating.def);
}

export function nationsInConfed(league, confedId) {
  return Object.values(league.nations).filter(n => n.confed === confedId);
}

function confedName(league, id) {
  return league.confeds.find(c => c.id === id)?.short || id;
}

export function hostFor(league, key, preferredPool) {
  if (league.hosts[key] && league.nations[league.hosts[key]]) return league.hosts[key];
  const pool = preferredPool || rankingTable(league).slice(0, 24).map(n => n.code);
  // Rotate confederations: avoid the confed of the most recent host of this event type.
  const prefix = key.slice(0, 2);
  const prev = Object.entries(league.hosts)
    .filter(([k]) => k.startsWith(prefix))
    .sort((a, b) => b[0].localeCompare(a[0]))[0];
  const prevConfed = prev ? league.nations[prev[1]]?.confed : null;
  const options = pool.filter(c => league.nations[c].confed !== prevConfed);
  league.hosts[key] = pick(league, options.length ? options : pool);
  return league.hosts[key];
}

function confedFormat(n) {
  // Groups of 4, then an 8- or 4-team bracket.
  const groups = Math.max(1, Math.floor(n / 4));
  const koSize = groups >= 3 ? 8 : 4;
  return { groups, koSize, thirdPlace: true };
}

/** Next year's major event key that this year's confed championships qualify for. */
function majorKey(y) {
  if (isWorldCupYear(y)) return `WC${y}`;
  if (isOlympicYear(y)) return `OG${y}`;
  return null;
}

export function generateYear(league) {
  const y = league.year;
  const s = league.settings;
  const comps = [];
  const table = rankingTable(league).map(n => n.code);

  // Nations League (annual)
  const core = league.nationsLeagueCore.filter(c => league.nations[c]);
  comps.push(
    makeCompetition({
      id: `${y}-NL`,
      type: 'nationsleague',
      name: `${y} WFF Nations League`,
      short: 'Nations League',
      year: y,
      entrants: core,
      format: { groups: 1, koSize: 4, thirdPlace: true },
    }),
  );
  // Challenger Cup: next best nations, winner promoted to the Nations League
  const challengers = table.filter(c => !core.includes(c)).slice(0, s.challengerSize);
  comps.push(
    makeCompetition({
      id: `${y}-CC`,
      type: 'challenger',
      name: `${y} WFF Challenger Cup`,
      short: 'Challenger Cup',
      year: y,
      entrants: challengers,
      format: { groups: 0, koSize: challengers.length >= 8 ? 8 : 4, thirdPlace: false },
    }),
  );

  if (isConfedYear(y)) {
    const target = majorKey(y + 1);
    if (target) hostFor(league, target);
    for (const cf of league.confeds) {
      const members = table.filter(c => league.nations[c].confed === cf.id);
      if (members.length < 4) continue;
      const n = Math.min(s.confedMaxEntrants, members.length - (members.length % 4));
      const entrants = members.slice(0, n);
      comps.push(
        makeCompetition({
          id: `${y}-CF-${cf.id}`,
          type: 'confed',
          name: `${y} ${cf.short} Championship`,
          short: `${cf.short} Champ.`,
          year: y,
          confed: cf.id,
          entrants,
          format: confedFormat(n),
          qualifiesFor: target,
        }),
      );
    }
  } else if (isWorldCupYear(y) || isOlympicYear(y)) {
    const isWC = isWorldCupYear(y);
    const key = isWC ? `WC${y}` : `OG${y}`;
    const host = hostFor(league, key);
    const entrants = qualifyFor(league, key, host);
    comps.push(
      makeCompetition({
        id: `${y}-${isWC ? 'WC' : 'OG'}`,
        type: isWC ? 'worldcup' : 'olympics',
        name: isWC ? `${y} WFF World Cup` : `${y} Olympic Softball Tournament`,
        short: isWC ? 'World Cup' : 'Olympics',
        year: y,
        host,
        entrants,
        format: isWC ? { groups: 4, koSize: 8, thirdPlace: true } : { groups: 2, koSize: 4, thirdPlace: true },
      }),
    );
  }
  league.competitions.push(...comps);
  return comps;
}

/** Build the field for a World Cup / Olympics from last year's confed championships. */
export function qualifyFor(league, key, host) {
  const isWC = key.startsWith('WC');
  const size = isWC ? league.settings.worldCupSize : league.settings.olympicsSize;
  const slots = isWC ? league.settings.worldCupSlots : league.settings.olympicSlots;
  const year = +key.slice(2);
  const qualified = [];
  const notes = {};
  if (host) {
    qualified.push(host);
    notes[host] = 'Host';
  }
  for (const cf of league.confeds) {
    const n = slots[cf.id] || 0;
    if (!n) continue;
    const champ = league.competitions.find(c => c.type === 'confed' && c.confed === cf.id && c.year === year - 1 && c.status === 'done');
    const order = champ
      ? champ.placements
      : rankingTable(league, cf.id).map(x => x.code);
    let taken = 0;
    for (const code of order) {
      if (taken >= n || qualified.length >= size) break;
      if (qualified.includes(code) || league.nations[code]?.confed !== cf.id) continue;
      qualified.push(code);
      notes[code] = champ ? `${confedName(league, cf.id)} #${champ.placements.indexOf(code) + 1}` : `${confedName(league, cf.id)} ranking`;
      taken++;
    }
  }
  for (const n of rankingTable(league)) {
    if (qualified.length >= size) break;
    if (!qualified.includes(n.code)) {
      qualified.push(n.code);
      notes[n.code] = 'Ranking wildcard';
    }
  }
  league.qualificationNotes = league.qualificationNotes || {};
  league.qualificationNotes[key] = notes;
  return qualified;
}

export function yearCompetitions(league, year = league.year) {
  return league.competitions.filter(c => c.year === year && c.type !== 'friendly');
}

export function currentCompetition(league) {
  return yearCompetitions(league).find(c => c.status !== 'done') || null;
}

export function findCompetition(league, id) {
  return league.competitions.find(c => c.id === id);
}

export function findMatch(league, matchId) {
  for (const c of league.competitions) {
    if (!matchId.startsWith(c.id + '-')) continue;
    const m = c.matches.find(x => x.id === matchId);
    if (m) return { comp: c, match: m };
  }
  return null;
}

export function ensureStarted(league, comp) {
  if (comp.status === 'scheduled') startCompetition(league, comp);
}

export function isManagedMatch(league, m) {
  const set = league.settings.managed;
  return set.includes(m.away) || set.includes(m.home);
}

export function simMatch(league, comp, match) {
  const A = league.nations[match.away];
  const H = league.nations[match.home];
  const res = simulateGame(league, A.rating, H.rating, { neutral: match.neutral });
  recordResult(league, comp, match, res);
  return res;
}

/**
 * Bulk simulation. scope: 'game' | 'round' | 'comp' | 'year'.
 * Stops before a managed nation's game (if enabled) and returns {stoppedAt}.
 */
export function simulate(league, scope, compId = null) {
  const pause = league.settings.pauseOnManaged && league.settings.managed.length > 0;
  let played = 0;
  const target = compId ? findCompetition(league, compId) : null;
  for (let guard = 0; guard < 20000; guard++) {
    const comp = target || currentCompetition(league);
    if (!comp || comp.status === 'done') break;
    ensureStarted(league, comp);
    const round = nextRound(comp);
    if (!round.length) break;
    const roundNo = round[0].round;
    let stoppedAt = null;
    for (const m of round) {
      if (pause && isManagedMatch(league, m)) {
        stoppedAt = stoppedAt || m.id;
        continue; // leave it for the user; keep simming the rest of the round
      }
      simMatch(league, comp, m);
      played++;
      if (scope === 'game') return { played };
    }
    if (stoppedAt) return { played, stoppedAt };
    if (scope === 'round') return { played, round: roundNo };
    if (scope === 'comp' && comp.status === 'done') return { played };
  }
  return { played };
}

export function yearComplete(league) {
  return yearCompetitions(league).every(c => c.status === 'done');
}

/** Close the year: promotion/relegation, development, next calendar. */
export function advanceYear(league) {
  if (!yearComplete(league)) throw new Error('Finish all competitions first.');
  const y = league.year;
  const nl = findCompetition(league, `${y}-NL`);
  const cc = findCompetition(league, `${y}-CC`);
  let core = league.nationsLeagueCore.slice();
  if (nl && cc && cc.placements.length) {
    const relegated = nl.placements[nl.placements.length - 1];
    const promoted = cc.placements[0];
    core = core.filter(c => c !== relegated);
    core.push(promoted);
    league.log.unshift({ year: y, text: `${league.nations[promoted].name} promoted to the Nations League; ${league.nations[relegated].name} relegated` });
  }
  // Keep the league at its configured size.
  const size = league.settings.nationsLeagueSize;
  const table = rankingTable(league).map(n => n.code).filter(c => !core.includes(c));
  while (core.length < size && table.length) core.push(table.shift());
  league.nationsLeagueCore = core.slice(0, size);

  if (league.settings.yearlyDevelopment) developNations(league);
  snapshotRankings(league, `${y} end`);
  league.year = y + 1;
  refreshAllPoints(league);
  generateYear(league);
}

export function developNations(league) {
  for (const n of Object.values(league.nations)) {
    n.potential = clamp(n.potential + normal(league) * 1.2, 20, 98);
    for (const k of ['off', 'pit', 'def']) {
      const drift = normal(league) * 2 + (n.potential - n.rating[k]) * 0.15;
      n.rating[k] = clamp(Math.round(n.rating[k] + drift), 10, 99);
    }
  }
}

// ---------- Friendlies ----------
export function friendlyComp(league) {
  const id = `${league.year}-FR`;
  let c = findCompetition(league, id);
  if (!c) {
    c = makeCompetition({ id, type: 'friendly', name: `${league.year} Friendlies`, short: 'Friendly', year: league.year, entrants: [], format: { groups: 0, koSize: 0 } });
    c.status = 'active';
    league.competitions.push(c);
  }
  return c;
}

export function addFriendly(league, away, home, neutral = false) {
  if (away === home) throw new Error('Pick two different nations.');
  const c = friendlyComp(league);
  const m = {
    id: `${c.id}-${++c.seq}`,
    away,
    home,
    stage: 'Friendly',
    group: null,
    round: c.seq,
    ko: false,
    neutral,
    result: null,
    points: null,
  };
  c.matches.push(m);
  return m;
}

// ---------- Confederation management ----------
export function addConfed(league, { id, name, short }) {
  id = id.toUpperCase().trim();
  if (!id || league.confeds.some(c => c.id === id)) throw new Error('Confederation id must be unique.');
  league.confeds.push({ id, name, short: short || id });
  league.settings.worldCupSlots[id] = league.settings.worldCupSlots[id] || 0;
  league.settings.olympicSlots[id] = league.settings.olympicSlots[id] || 0;
}

export function removeConfed(league, id) {
  if (nationsInConfed(league, id).length) throw new Error('Move its nations to another confederation first.');
  league.confeds = league.confeds.filter(c => c.id !== id);
  delete league.settings.worldCupSlots[id];
  delete league.settings.olympicSlots[id];
}

export function addNation(league, { code, name, confed, overall: ovr, iso2 }) {
  code = code.toUpperCase().trim();
  if (!/^[A-Z]{3}$/.test(code)) throw new Error('Use a 3-letter code.');
  if (league.nations[code]) throw new Error('That code is taken.');
  ovr = clamp(+ovr || 40, 10, 99);
  league.nations[code] = {
    code,
    name,
    flag: flagFromIso2(iso2),
    confed,
    rating: { off: ovr, pit: ovr, def: ovr },
    potential: ovr,
    elo: initialPoints(ovr),
    bonuses: [],
    points: initialPoints(ovr),
  };
}

export { rand };
