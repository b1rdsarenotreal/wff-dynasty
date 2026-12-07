// Dynasty state: nations, the yearly calendar (dated games at host venues),
// qualification, day-by-day simulation and the year rollover.
import { NATIONS, NATION_STYLE, DEFAULT_CONFEDS, DEFAULT_SETTINGS, DEFAULT_HOSTS, DEFAULT_HOST_CITIES, EVENT_DAYS } from './data.js?v=20261207123029';
import { normal, pick, shuffle } from './rng.js?v=20261207123029';
import { initialPoints, rankingTable, snapshotRankings, refreshAllPoints } from './rankings.js?v=20261207123029';
import { makeCompetition, startCompetition, recordResult } from './tournament.js?v=20261207123029';
import { simulateGame } from './sim.js?v=20261207123029';

export const SAVE_VERSION = 2;

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const deepCopy = o => JSON.parse(JSON.stringify(o));

export const isOlympicYear = y => y >= 2024 && y % 4 === 0;
export const isWorldCupYear = y => y % 4 === 2;
export const isConfedYear = y => y % 2 === 1;

// ---------- dates ----------
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export function dayDate(year, day) {
  const d = new Date(Date.UTC(year, 0, day));
  return { wd: WEEKDAYS[d.getUTCDay()], mon: MONTHS[d.getUTCMonth()], dom: d.getUTCDate() };
}
export function dayLabel(year, day, { weekday = true } = {}) {
  const d = dayDate(year, day);
  return `${weekday ? d.wd + ', ' : ''}${d.mon} ${d.dom}`;
}

// ---------- creation ----------
function makeNation(league, { code, name, confed, ovr, style }) {
  const v = () => normal(league) * 3;
  const rating = {
    off: clamp(Math.round(ovr + v()), 10, 99),
    pit: clamp(Math.round(ovr + v()), 10, 99),
    def: clamp(Math.round(ovr + v()), 10, 99),
  };
  const [orient, c1, c2, c3, city] = style || ['h', '#555b66', '#ffffff', '#555b66', name];
  return {
    code,
    name,
    confed,
    flag: { orient, colors: [c1, c2, c3].filter(Boolean) },
    city,
    rating,
    ratingStart: { ...rating },
    potential: ovr,
    elo: initialPoints(ovr),
    bonuses: [],
    points: initialPoints(ovr),
  };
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
    hostCities: { ...DEFAULT_HOST_CITIES },
    nations: {},
    competitions: [],
    nationsLeagueCore: [],
    rankHistory: [],
    log: [],
    qualificationNotes: {},
  };
  for (const [code, name, , confed, ovr] of NATIONS) {
    league.nations[code] = makeNation(league, { code, name, confed, ovr, style: NATION_STYLE[code] });
  }
  snapshotRankings(league, '2021 start');
  league.nationsLeagueCore = rankingTable(league).slice(0, league.settings.nationsLeagueSize).map(n => n.code);
  generateYear(league);
  return league;
}

export function overall(n) {
  return Math.round(0.35 * n.rating.off + 0.45 * n.rating.pit + 0.2 * n.rating.def);
}
export function overallStart(n) {
  const r = n.ratingStart || n.rating;
  return Math.round(0.35 * r.off + 0.45 * r.pit + 0.2 * r.def);
}

export function nationsInConfed(league, confedId) {
  return Object.values(league.nations).filter(n => n.confed === confedId);
}

export function confedShort(league, id) {
  return league.confeds.find(c => c.id === id)?.short || id;
}

export function hostFor(league, key) {
  if (league.hosts[key] && league.nations[league.hosts[key]]) return league.hosts[key];
  const pool = rankingTable(league).slice(0, 24).map(n => n.code);
  const prefix = key.slice(0, 2);
  const prev = Object.entries(league.hosts)
    .filter(([k]) => k.startsWith(prefix))
    .sort((a, b) => b[0].localeCompare(a[0]))[0];
  const prevConfed = prev ? league.nations[prev[1]]?.confed : null;
  const options = pool.filter(c => league.nations[c].confed !== prevConfed);
  league.hosts[key] = pick(league, options.length ? options : pool);
  return league.hosts[key];
}

export function hostCity(league, key, code) {
  return league.hostCities?.[key] || league.nations[code]?.city || code;
}

function confedFormat(n) {
  const groups = Math.max(1, Math.floor(n / 4));
  return { groups, koSize: groups >= 3 ? 8 : 4, thirdPlace: true };
}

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
  for (const n of Object.values(league.nations)) n.ratingStart = { ...n.rating };

  // Nations League: three pool weeks hosted around the world, then a Finals week.
  const core = league.nationsLeagueCore.filter(c => league.nations[c]);
  const pools = core.length >= 8 ? 2 : 1;
  const hostOrder = shuffle(league, core);
  const poolHosts = [0, 1, 2].map(w => Array.from({ length: pools }, (_, p) => hostOrder[(w * pools + p) % hostOrder.length]));
  const finalsHost = pick(league, core.slice(0, Math.min(8, core.length)));
  const nl = makeCompetition({
    id: `${y}-NL`,
    type: 'nationsleague',
    name: `${y} WFF Nations League`,
    short: 'Nations League',
    year: y,
    start: EVENT_DAYS.nationsleague,
    entrants: core,
    poolHosts,
    format: { pools: true, groups: 1, koSize: core.length >= 10 ? 8 : 4, thirdPlace: true, hostInKO: true, koStartOffset: 28 },
  });
  nl.finalsHost = finalsHost;
  comps.push(nl);

  // Challenger Cup: the next nations by ranking; the winner is promoted.
  const challengers = table.filter(c => !core.includes(c)).slice(0, s.challengerSize);
  const ccHost = pick(league, challengers.slice(0, 4));
  comps.push(
    makeCompetition({
      id: `${y}-CC`,
      type: 'challenger',
      name: `${y} WFF Challenger Cup`,
      short: 'Challenger Cup',
      year: y,
      host: ccHost,
      city: league.nations[ccHost].city,
      start: EVENT_DAYS.challenger,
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
      const host = pick(league, entrants.slice(0, Math.min(8, n)));
      comps.push(
        makeCompetition({
          id: `${y}-CF-${cf.id}`,
          type: 'confed',
          name: `${y} ${cf.short} Championship`,
          short: `${cf.short} Championship`,
          year: y,
          confed: cf.id,
          host,
          city: league.nations[host].city,
          start: EVENT_DAYS.confed,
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
        city: hostCity(league, key, host),
        start: isWC ? EVENT_DAYS.worldcup : EVENT_DAYS.olympics,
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
    const order = champ ? champ.placements : rankingTable(league, cf.id).map(x => x.code);
    let taken = 0;
    for (const code of order) {
      if (taken >= n || qualified.length >= size) break;
      if (qualified.includes(code) || league.nations[code]?.confed !== cf.id) continue;
      qualified.push(code);
      notes[code] = champ ? `${confedShort(league, cf.id)} #${champ.placements.indexOf(code) + 1}` : `${confedShort(league, cf.id)} ranking`;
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
  league.qualificationNotes[key] = notes;
  return qualified;
}

// ---------- lookups ----------
export function yearCompetitions(league, year = league.year, { friendlies = false } = {}) {
  return league.competitions.filter(c => c.year === year && (friendlies || c.type !== 'friendly'));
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
export function* allGames(league, year = null) {
  for (const c of league.competitions) {
    if (year != null && c.year !== year) continue;
    for (const m of c.matches) yield { comp: c, match: m };
  }
}
export function ensureStarted(league, comp) {
  if (comp.status === 'scheduled') startCompetition(league, comp);
}
export function isManagedMatch(league, m) {
  const set = league.settings.managed;
  return set.includes(m.away) || set.includes(m.home);
}

/** Phase line for the home page. */
export function currentEvents(league) {
  const d = nextDay(league);
  if (d == null) return [];
  return yearCompetitions(league).filter(c => c.status !== 'done' && (c.status === 'active' ? c.matches.some(m => !m.result && m.day === d) : c.start === d));
}

// ---------- simulation ----------
/** The next day with a game to play this year (or the next event's start). */
export function nextDay(league, compId = null) {
  let best = null;
  for (const c of yearCompetitions(league, league.year, { friendlies: true })) {
    if (compId && c.id !== compId) continue;
    if (c.status === 'done') continue;
    let d = null;
    if (c.status === 'scheduled') d = c.start;
    else for (const m of c.matches) if (!m.result && (d == null || m.day < d)) d = m.day;
    if (d != null && (best == null || d < best)) best = d;
  }
  return best;
}

/** Make the draw for any event that is next on the calendar. Returns true if one was drawn. */
export function drawDue(league) {
  const d = nextDay(league);
  if (d == null) return false;
  let drawn = false;
  for (const c of yearCompetitions(league)) {
    if (c.status === 'scheduled' && c.start <= d) {
      startCompetition(league, c);
      drawn = true;
    }
  }
  return drawn;
}

export function simMatch(league, comp, match) {
  const A = league.nations[match.away];
  const H = league.nations[match.home];
  const res = simulateGame(league, A.rating, H.rating, { neutral: match.neutral });
  recordResult(league, comp, match, res);
  return res;
}

/** Play every game on one day. Managed nations' games are left for the user. */
export function simDay(league, day, compId = null) {
  const pause = league.settings.pauseOnManaged && league.settings.managed.length > 0;
  let played = 0;
  const pending = [];
  for (const c of yearCompetitions(league, league.year, { friendlies: true })) {
    if (compId && c.id !== compId) continue;
    if (c.status === 'scheduled' && c.start <= day) startCompetition(league, c);
    if (c.status !== 'active') continue;
    for (const m of c.matches.slice()) {
      if (m.result || m.day !== day) continue;
      if (pause && isManagedMatch(league, m)) {
        pending.push(m.id);
        continue;
      }
      simMatch(league, c, m);
      played++;
    }
  }
  return { played, pending };
}

/** scope: 'day' | 'week' | 'comp' | 'year'. Returns {played, stoppedAt, day}. */
export function simulate(league, scope, compId = null) {
  let played = 0;
  const first = nextDay(league, compId);
  if (first == null) return { played: 0 };
  for (let guard = 0; guard < 2000; guard++) {
    const d = nextDay(league, compId);
    if (d == null) break;
    if (scope === 'week' && d > first + 6) break;
    const r = simDay(league, d, compId);
    played += r.played;
    if (r.pending.length) return { played, stoppedAt: r.pending[0], day: d };
    if (scope === 'day') break;
  }
  return { played, day: first };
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
    league.log.unshift({ year: y, day: 366, kind: 'move', text: `${league.nations[promoted].name} promoted to the Nations League; ${league.nations[relegated].name} relegated` });
  }
  const size = league.settings.nationsLeagueSize;
  const table = rankingTable(league).map(n => n.code).filter(c => !core.includes(c));
  while (core.length < size && table.length) core.push(table.shift());
  league.nationsLeagueCore = core.slice(0, size);
  // Unplayed friendlies are dropped.
  const fr = findCompetition(league, `${y}-FR`);
  if (fr) fr.matches = fr.matches.filter(m => m.result);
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

// ---------- friendlies ----------
export function friendlyComp(league) {
  const id = `${league.year}-FR`;
  let c = findCompetition(league, id);
  if (!c) {
    c = makeCompetition({ id, type: 'friendly', name: `${league.year} International Friendlies`, short: 'Friendly', year: league.year, start: 1, entrants: [], format: { groups: 0, koSize: 0 } });
    c.status = 'active';
    league.competitions.push(c);
  }
  return c;
}

export function addFriendly(league, away, home, { neutral = false, day } = {}) {
  if (away === home) throw new Error('Pick two different nations.');
  const c = friendlyComp(league);
  day = Math.max(1, Math.min(365, Math.round(day || nextDay(league) || 120)));
  const H = league.nations[home];
  const m = {
    id: `${c.id}-${++c.seq}`,
    away,
    home,
    stage: 'Friendly',
    group: null,
    round: c.seq,
    day,
    ko: false,
    neutral,
    venue: neutral ? null : { code: home, city: H.city },
    result: null,
    points: null,
  };
  c.matches.push(m);
  return m;
}

// ---------- confederations & nations ----------
export function addConfed(league, { id, name, short }) {
  id = (id || '').toUpperCase().trim();
  if (!id || league.confeds.some(c => c.id === id)) throw new Error('Confederation id must be unique.');
  league.confeds.push({ id, name: name || id, short: short || id });
  league.settings.worldCupSlots[id] = league.settings.worldCupSlots[id] || 0;
  league.settings.olympicSlots[id] = league.settings.olympicSlots[id] || 0;
}

export function removeConfed(league, id) {
  if (nationsInConfed(league, id).length) throw new Error('Move its nations to another confederation first.');
  league.confeds = league.confeds.filter(c => c.id !== id);
  delete league.settings.worldCupSlots[id];
  delete league.settings.olympicSlots[id];
}

export function addNation(league, { code, name, confed, overall: ovr, colors, city }) {
  code = (code || '').toUpperCase().trim();
  if (!/^[A-Z]{3}$/.test(code)) throw new Error('Use a 3-letter code.');
  if (league.nations[code]) throw new Error('That code is taken.');
  if (!name) throw new Error('Give the nation a name.');
  ovr = clamp(+ovr || 40, 10, 99);
  const style = ['h', colors?.[0] || '#555b66', colors?.[1] || '#ffffff', colors?.[2] || null, city || name];
  league.nations[code] = makeNation(league, { code, name, confed, ovr, style });
  league.nations[code].rating = { off: ovr, pit: ovr, def: ovr };
  league.nations[code].ratingStart = { off: ovr, pit: ovr, def: ovr };
}

/**
 * The next World Cup or Olympics and how each confederation's places stand:
 * decided from a finished confed championship, otherwise projected from the ranking.
 */
export function roadTo(league) {
  const y = league.year;
  const target = isWorldCupYear(y) || isOlympicYear(y) ? y : isWorldCupYear(y + 1) || isOlympicYear(y + 1) ? y + 1 : null;
  if (!target) return null;
  const key = isWorldCupYear(target) ? `WC${target}` : `OG${target}`;
  const isWC = key.startsWith('WC');
  const comp = league.competitions.find(c => c.id === `${target}-${key.slice(0, 2)}`);
  const host = league.hosts[key] || null;
  const slots = isWC ? league.settings.worldCupSlots : league.settings.olympicSlots;
  const size = isWC ? league.settings.worldCupSize : league.settings.olympicsSize;
  const taken = new Set(host ? [host] : []);
  const rows = [];
  for (const cf of league.confeds) {
    const n = slots[cf.id] || 0;
    const champ = league.competitions.find(c => c.type === 'confed' && c.confed === cf.id && c.year === target - 1);
    const decided = champ && champ.status === 'done';
    const order = decided ? champ.placements : rankingTable(league, cf.id).map(x => x.code);
    const picks = [];
    for (const code of order) {
      if (picks.length >= n) break;
      if (taken.has(code) || league.nations[code]?.confed !== cf.id) continue;
      picks.push(code);
      taken.add(code);
    }
    rows.push({ confed: cf, slots: n, picks, decided, champ });
  }
  const wild = [];
  for (const n of rankingTable(league)) {
    if (taken.size + wild.length >= size) break;
    if (!taken.has(n.code)) wild.push(n.code);
  }
  return { key, year: target, isWC, name: isWC ? `${target} WFF World Cup` : `${target} Olympic Softball Tournament`, host, city: hostCity(league, key, host), comp, rows, wild, size, final: !!comp };
}
