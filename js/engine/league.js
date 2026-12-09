// Dynasty state: nations, the yearly calendar (dated games at host venues),
// qualification, day-by-day simulation and the year rollover.
import { NATIONS, NATION_STYLE, DEFAULT_CONFEDS, DEFAULT_SETTINGS, DEFAULT_HOSTS, DEFAULT_HOST_CITIES, EVENT_DAYS, EVENT_WINDOWS } from './data.js?v=20261208231151';
import { resolveYouth, ensureYouth, youthEvents, developYouth, youthYearEnd, youthHostDecisions, setYouthHost, leagueFor, isYouth, youthView, AGES } from './youth.js?v=20261208231151';
import { normal, pick, shuffle, hashStr } from './rng.js?v=20261208231151';
import { initialPoints, rankingTable, snapshotRankings, refreshAllPoints, seedNation, START_BASE, computeCoefficients, fitSeed, refreshPoints, PROVISIONAL_GAMES } from './rankings.js?v=20261208231151';
import { makeCompetition, startCompetition, recordResult, makeDraw, RELEASE_GROUPS, poolWeekOffsets, playoffPlan } from './tournament.js?v=20261208231151';
import { simulateGame, estimateHitsErrors } from './sim.js?v=20261208231151';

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
    elo: START_BASE, // match points: the base plus everything won and lost since
    seed: { pts: initialPoints(ovr) - START_BASE, year: league.year ?? DEFAULT_SETTINGS.startYear }, // starting edge, fades over 4 years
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
  computeCoefficients(league);
  for (const n of Object.values(league.nations)) { fitSeed(league, n); refreshPoints(league, n); }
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

/** Groups of about four, then a knockout of about half the field (a power of two). */
export function majorFormat(n) {
  if (n <= 6) return { groups: 1, koSize: n >= 4 ? 4 : 2, thirdPlace: n >= 4 };
  const groups = Math.max(2, Math.min(16, Math.round(n / 4)));
  const half = n / 2;
  let ko = 2;
  while (ko * 2 <= 32 && Math.abs(ko * 2 - half) <= Math.abs(ko - half)) ko *= 2;
  return { groups, koSize: Math.max(4, Math.min(ko, n)), thirdPlace: true };
}

/** Keys (WC2026, OG2028…) of the World Cups and Olympics from `from` for `years` years. */
export function majorKeys(from, years = 16) {
  const out = [];
  for (let y = from; y <= from + years; y++) {
    if (isWorldCupYear(y)) out.push(`WC${y}`);
    if (isOlympicYear(y)) out.push(`OG${y}`);
  }
  return out;
}

/** The competition for a World Cup / Olympics key, once it's on the calendar. */
export function majorComp(league, key) {
  return league.competitions.find(c => c.id === `${key.slice(2)}-${key.slice(0, 2)}`) || null;
}

/** Can a World Cup / Olympics still change host or size? (Not once it has started.) */
export function majorOpen(league, key) {
  const c = majorComp(league, key);
  return !c || (c.status === 'scheduled' && !c.matches.length);
}

/** Apply changed hosts or tournament sizes to a World Cup / Olympics that hasn't started: new field and format. */
export function refreshMajors(league) {
  let n = 0;
  for (const key of majorKeys(league.year, 1)) {
    const c = majorComp(league, key);
    if (!c || !majorOpen(league, key)) continue;
    const host = hostFor(league, key);
    const city = hostCity(league, key, host);
    const entrants = qualifyFor(league, key, host);
    if (host === c.host && city === c.city && entrants.length === c.entrants.length && entrants.every(e => c.entrants.includes(e))) continue;
    c.host = host;
    c.city = city;
    c.entrants = entrants;
    const keep = c.format.custom ? c.format : null;
    c.format = keep || { ...c.format, ...majorFormat(c.entrants.length) };
    delete c.format.bracket;
    c.draw = null; c.groups = []; c.matches = []; c.koRounds = []; c.koStart = null; c.seq = 0;
    n++;
  }
  return n;
}

function confedFormat(n) {
  const groups = Math.max(1, Math.floor(n / 4));
  return { groups, koSize: groups >= 3 ? 8 : 4, thirdPlace: true, classification: true };
}

function majorKey(y) {
  if (isWorldCupYear(y)) return `WC${y}`;
  if (isOlympicYear(y)) return `OG${y}`;
  return null;
}

const QUAL_DAYS = { ccqual: 100, confedqual: 255, lcq: 250, confedqualSameYear: 115 }; // ~Apr 10, Sep 12, Sep 7, Apr 25
const QUAL_LEAD = 12; // a same-year qualifier must start at least this many days before its championship
const WINDOW_LENGTH = { confedcup: 7, ccqual: 5, confedqualSameYear: 6, confed: 9, confedqual: 6 }; // rough days an event lasts

/** The window (first and last day) for a kind of confederation event. */
export function eventWindow(league, kind) {
  const w = league.settings.windows?.[kind] || EVENT_WINDOWS[kind];
  return [Math.min(w[0], w[1]), Math.max(w[0], w[1])];
}

/**
 * Opening days for side-by-side confederation events: each confederation picks
 * its own dates inside the window, in an order that changes from year to year.
 */
export function windowStarts(league, y, kind, ids) {
  const [a, b] = eventWindow(league, kind);
  const order = ids.slice().sort((x, z) => hashStr(`${y}-${kind}-${x}`) - hashStr(`${y}-${kind}-${z}`));
  const span = Math.max(0, b - a - (WINDOW_LENGTH[kind] || 5));
  const out = {};
  order.forEach((id, i) => (out[id] = order.length === 1 ? a : a + Math.round((i * span) / (order.length - 1))));
  return out;
}

function qualFormat(n, places) {
  // Groups of about four; a final when one place is at stake among 8+.
  if (n <= 3) return { groups: 1, koSize: 0, thirdPlace: false };
  if (places === 1 && n >= 8) return { groups: 2, koSize: 2, thirdPlace: false };
  const groups = Math.max(1, Math.round(n / 4));
  return { groups, koSize: 0, thirdPlace: false };
}

export function generateYear(league) {
  const y = league.year;
  const s = league.settings;
  const comps = [];
  const table = rankingTable(league).map(n => n.code);
  for (const n of Object.values(league.nations)) n.ratingStart = { ...n.rating };
  computeCoefficients(league);
  refreshAllPoints(league);

  // Nations League: three pool weeks hosted around the world, then a Finals week.
  const core = league.nationsLeagueCore.filter(c => league.nations[c]);
  const pools = core.length >= 8 ? 2 : 1;
  const hostOrder = shuffle(league, core);
  const poolHosts = [0, 1, 2].map(w => Array.from({ length: pools }, (_, p) => hostOrder[(w * pools + p) % hostOrder.length]));
  const finalsHost = pick(league, core.slice(0, Math.min(8, core.length)));
  const nl = makeCompetition({
    id: `${y}-NL`, type: 'nationsleague', name: `${y} WFF Nations League`, short: 'Nations League', year: y,
    start: EVENT_DAYS.nationsleague, entrants: core, poolHosts,
    format: { pools: true, groups: 1, koSize: core.length >= 10 ? 8 : 4, thirdPlace: true, hostInKO: true, koStartOffset: poolWeekOffsets(core.length).finals },
  });
  nl.finalsHost = finalsHost;
  comps.push(nl);

  // Confederation Cups: every nation outside the Nations League plays in its
  // confederation's divisions (promotion and relegation between them); the top of
  // each Division A go on to the Challenger Cup.
  comps.push(...buildCups(league, y, core));
  comps.push(makeCompetition({
    id: `${y}-CC`, type: 'challenger', name: `${y} WFF Challenger Cup`, short: 'Challenger Cup', year: y,
    host: null, city: null, start: EVENT_DAYS.challenger, entrants: [], direct: [], lazy: 'cc',
    format: { groups: 0, koSize: s.challengerSize >= 8 ? 8 : 4, thirdPlace: false },
  }));

  if (isConfedYear(y)) {
    const target = majorKey(y + 1);
    if (target) hostFor(league, target);
    const starts = windowStarts(league, y, 'confed', league.confeds.map(cf => cf.id));
    for (const cf of league.confeds) comps.push(...buildConfedChampionship(league, cf, y, table, target, 0, starts[cf.id]));
    // Last-Chance Qualifier for the places not given to a confederation.
    if (target) {
      const lcq = buildLcq(league, y, target);
      if (lcq) comps.push(lcq);
    }
  } else {
    // Qualifiers for next year's confederation championships.
    for (const cf of league.confeds) {
      const q = buildConfedQual(league, cf, y, table);
      if (q) comps.push(q);
    }
    if (isWorldCupYear(y) || isOlympicYear(y)) {
      const isWC = isWorldCupYear(y);
      const key = isWC ? `WC${y}` : `OG${y}`;
      const host = hostFor(league, key);
      const entrants = qualifyFor(league, key, host);
      comps.push(makeCompetition({
        id: `${y}-${isWC ? 'WC' : 'OG'}`, type: isWC ? 'worldcup' : 'olympics', name: isWC ? `${y} WFF World Cup` : `${y} Olympic Softball Tournament`,
        short: isWC ? 'World Cup' : 'Olympics', year: y, host, city: hostCity(league, key, host), start: isWC ? EVENT_DAYS.worldcup : EVENT_DAYS.olympics,
        entrants, format: majorFormat(entrants.length),
      }));
    }
  }
  // Youth: U18 and U15 confederation championships (even years) and World Cups (odd years).
  comps.push(...youthEvents(league, y));
  league.competitions.push(...comps);
  return comps;
}

/** A confederation's qualifying rules (championship size, automatic places, format). */
export function confedQualRules(league, cfId) {
  const s = league.settings;
  const r = s.confedQual?.[cfId] || {};
  const size = Math.max(4, Math.min(32, +r.size || s.confedMaxEntrants));
  return { size, direct: Math.max(0, Math.min(size, r.direct != null ? +r.direct : s.confedDirect)), format: ['playoff', 'playoffs'].includes(r.format) ? r.format : 'groups' };
}

/** How next year's championship field is made for a confederation of n members. */
export function confedQualPlan(league, cfId, members) {
  const { size, direct, format } = confedQualRules(league, cfId);
  if (members <= size) return { size: members, direct: members, places: 0, pool: 0, format, groups: 0 };
  const d = Math.min(direct, size);
  const places = size - d;
  const pool = members - d;
  if (!places) return { size, direct: d, places: 0, pool, format, groups: 0 };
  const groups = Math.max(1, Math.round(pool / 4));
  const ko = 2 * places;
  if (format === 'playoffs') {
    const pp = playoffPlan(places, groups);
    return { size, direct: d, places, pool, groups, format: 'playoffs', koSize: 0, rows: pp.rows, groupPlaces: pp.direct, playoffPlaces: pp.left, playoffSize: pp.size };
  }
  const playoff = format === 'playoff' && [2, 4, 8, 16].includes(ko) && ko <= pool;
  return { size, direct: d, places, pool, groups, format: playoff ? 'playoff' : 'groups', koSize: playoff ? ko : 0 };
}

/**
 * A confederation championship (odd years). Its field comes from last year's
 * qualifiers; when there were none (the first edition, or rules changed since),
 * a same-year qualifying round is played in the spring if the rules need one.
 */
export function buildConfedChampionship(league, cf, y, table = rankingTable(league).map(n => n.code), target = majorKey(y + 1), fromDay = 0, champStart = null) {
  champStart ??= windowStarts(league, y, 'confed', league.confeds.map(c => c.id))[cf.id];
  const members = table.filter(c => league.nations[c].confed === cf.id);
  if (members.length < 4) return [];
  const out = [];
  const prior = league.competitions.find(c => c.id === `${y - 1}-CQ-${cf.id}` && c.status === 'done');
  let entrants;
  let lazy = null;
  let size;
  if (prior) {
    entrants = [...prior.direct, ...prior.qualified].filter(c => league.nations[c]?.confed === cf.id);
    size = entrants.length;
  } else {
    const plan = confedQualPlan(league, cf.id, members.length);
    size = plan.size;
    const start = Math.max(windowStarts(league, y, 'confedqualSameYear', league.confeds.map(c => c.id))[cf.id], fromDay);
    const lead = QUAL_LEAD + (plan.format === 'playoffs' ? 8 : 0); // playoffs add a travel break and up to 2 days
    const q = plan.places && start <= champStart - lead ? buildConfedQual(league, cf, y, table, { sameYear: true, start }) : null;
    if (q) {
      out.push(q);
      entrants = q.direct.slice();
      lazy = 'cf';
    } else entrants = members.slice(0, Math.min(size, members.length));
  }
  // The host you picked; otherwise one of the leading entrants (or, with no automatic
  // places, named once the qualifiers have set the field).
  const chosen = confedHost(league, cf.id, y);
  if (chosen && !prior && !lazy && members.includes(chosen) && !entrants.includes(chosen)) entrants = [chosen, ...entrants].slice(0, Math.max(size, 1));
  const host = chosen && entrants.includes(chosen) ? chosen : entrants.length ? pick(league, entrants.slice(0, Math.min(8, entrants.length))) : null;
  const champ = makeCompetition({
    id: `${y}-CF-${cf.id}`, type: 'confed', name: `${y} ${cf.short} Championship`, short: `${cf.short} Championship`, year: y,
    confed: cf.id, host, city: host ? league.nations[host].city : null, start: champStart, entrants, format: confedFormat(size), qualifiesFor: target,
    lazy, direct: lazy ? entrants.slice() : null,
  });
  champ.fieldSize = size;
  out.push(champ);
  return out;
}

// ---------- confederation championship hosts ----------
/** The host you chose for a confederation's championship in a given year (or null). */
export function confedHost(league, cfId, year) {
  const h = league.confedHosts?.[`${cfId}${year}`];
  return h && h !== 'auto' && league.nations[h]?.confed === cfId ? h : null;
}

/**
 * Championship hosts still to be chosen: one for every confederation whose qualifying
 * for a coming championship hasn't started. Each comes with the day it is needed by.
 */
export function hostDecisions(league) {
  const out = [];
  for (const q of league.competitions) {
    if (q.type !== 'confedqual' || q.year !== league.year || q.status !== 'scheduled' || q.matches.some(m => m.result)) continue;
    const year = +q.qualifiesFor.split('-')[0];
    if (league.confedHosts?.[`${q.confed}${year}`]) continue;
    out.push({ cf: q.confed, year, qual: q.id, champ: q.qualifiesFor, by: q.start });
  }
  return out.sort((a, b) => a.by - b.by);
}

/**
 * Name a confederation championship's host ('auto' lets the federation pick). The host
 * takes one of the automatic places, so this year's qualifying for it is rebuilt if it
 * hasn't started; a championship already on the calendar takes the new host if it hasn't started.
 */
export function setConfedHost(league, cfId, year, code) {
  league.confedHosts ||= {};
  if (code === 'auto') {
    const last = league.competitions.filter(c => c.type === 'confed' && c.confed === cfId && c.status === 'done').sort((a, b) => b.year - a.year)[0];
    const members = rankingTable(league, cfId).map(n => n.code).filter(c => !league.nations[c].provisional);
    const top = (last ? last.placements.filter(c => members.includes(c)) : members).slice(0, 4);
    code = pick(league, top.length ? top : members);
  }
  league.confedHosts[`${cfId}${year}`] = code;
  const q = league.competitions.find(c => c.type === 'confedqual' && c.confed === cfId && c.qualifiesFor === `${year}-CF-${cfId}`);
  if (q && q.status === 'scheduled' && !q.matches.some(m => m.result)) {
    const cf = league.confeds.find(c => c.id === cfId);
    const fresh = buildConfedQual(league, cf, q.year, undefined, { sameYear: q.year === year, start: q.start });
    // Rebuilt in place, so anything holding the event keeps the same object.
    if (fresh) { for (const k of Object.keys(q)) delete q[k]; Object.assign(q, fresh); }
    else league.competitions.splice(league.competitions.indexOf(q), 1);
    const ch = findCompetition(league, `${year}-CF-${cfId}`);
    if (ch && ch.lazy === 'cf' && ch.status === 'scheduled') { ch.direct = fresh ? fresh.direct.slice() : ch.direct; ch.entrants = ch.direct.slice(); ch.entrantsResolved = false; }
  }
  const ch = findCompetition(league, `${year}-CF-${cfId}`);
  if (ch && ch.status === 'scheduled' && !ch.matches.length) {
    ch.host = code;
    ch.city = league.nations[code].city;
    if (!ch.lazy && !ch.entrants.includes(code)) ch.entrants = [code, ...ch.entrants].slice(0, ch.entrants.length);
  }
  return code;
}

/** Build one confederation's championship qualifiers (or null if everyone goes straight in). */
export function buildConfedQual(league, cf, y, table = rankingTable(league).map(n => n.code), { sameYear = false, start = null } = {}) {
  start ??= windowStarts(league, y, 'confedqual', league.confeds.map(c => c.id))[cf.id];
  const members = table.filter(c => league.nations[c].confed === cf.id);
  const plan = confedQualPlan(league, cf.id, members.length);
  if (!plan.places) return null;
  // Automatic places go to the best finishers at the last championship; ranking fills any gap
  // (the first edition, or nations that have since left the confederation).
  const target = sameYear ? y : y + 1;
  const last = league.competitions.filter(c => c.type === 'confed' && c.confed === cf.id && c.status === 'done' && c.year < target).sort((a, b) => b.year - a.year)[0];
  const direct = [];
  const directBy = {};
  // The host you picked takes the first automatic place.
  const chosen = confedHost(league, cf.id, target);
  if (chosen && members.includes(chosen)) { direct.push(chosen); directBy[chosen] = { by: 'host' }; }
  const autoPlaces = Math.max(plan.direct, direct.length);
  if (last) for (const code of last.placements) {
    if (direct.length >= autoPlaces) break;
    if (members.includes(code) && !direct.includes(code)) { direct.push(code); directBy[code] = { by: 'finish', place: last.placements.indexOf(code) + 1, year: last.year }; }
  }
  for (const code of members) {
    if (direct.length >= autoPlaces) break;
    if (!direct.includes(code)) { direct.push(code); directBy[code] = { by: 'rank' }; }
  }
  const pool = members.filter(c => !direct.includes(c));
  const places = Math.max(0, plan.size - direct.length);
  if (!places) return null;
  const groupsOnly = plan.format === 'groups' || plan.format === 'playoffs'; // each group at its top-ranked nation's home
  const host = groupsOnly ? null : pick(league, pool.slice(0, Math.min(4, pool.length)));
  return makeCompetition({
    id: `${y}-CQ-${cf.id}`, type: 'confedqual', name: `${y} ${cf.short} Championship Qualifiers`, short: `${cf.short} Qualifiers`,
    year: y, confed: cf.id, host, city: host ? league.nations[host].city : null, start, entrants: pool, direct,
    format: { groups: plan.groups, koSize: plan.koSize, thirdPlace: false, groupHosts: groupsOnly, ...(plan.format === 'playoffs' ? { playoffs: true } : {}) },
    places, qualifiesFor: `${sameYear ? y : y + 1}-CF-${cf.id}`,
    directBy, directFrom: last?.id || null,
  });
}

/**
 * Apply changed qualifying rules to everything not yet under way: next year's
 * qualifiers in even years; in odd years, championships (and their same-year
 * qualifiers) whose field wasn't settled by last year's qualifying.
 * Returns the number of confederations rebuilt.
 */
export function refreshConfedQuals(league, only = null) {
  const y = league.year;
  const table = rankingTable(league).map(n => n.code);
  const untouched = c => !c || (c.status === 'scheduled' && !c.matches.some(m => m.result));
  const remove = c => { if (c) league.competitions.splice(league.competitions.indexOf(c), 1); };
  let n = 0;
  for (const cf of league.confeds) {
    if (only && !only.includes(cf.id)) continue;
    const qid = `${y}-CQ-${cf.id}`;
    const q = league.competitions.find(c => c.id === qid);
    if (!isConfedYear(y)) {
      if (!untouched(q)) continue;
      remove(q);
      const nq = buildConfedQual(league, cf, y, table);
      if (nq) league.competitions.push(nq);
      n++;
      continue;
    }
    const champ = league.competitions.find(c => c.id === `${y}-CF-${cf.id}`);
    // A missing championship (lost to an earlier bug) is rebuilt too.
    if (champ && (!untouched(champ) || !untouched(q))) continue;
    if (champ && league.competitions.some(c => c.id === `${y - 1}-CQ-${cf.id}` && c.status === 'done')) continue; // field already earned
    const target = champ ? champ.qualifiesFor : majorKey(y + 1);
    // Build first, then swap in, so a failure can never leave the confederation without its championship.
    const built = buildConfedChampionship(league, cf, y, table, target, nextDay(league) ?? 0, champ?.start ?? null);
    if (!built.length) continue;
    remove(q);
    remove(champ);
    league.competitions.push(...built);
    n++;
  }
  return n;
}

/** Move this year's unplayed confederation events onto their own dates inside each window. */
export function spreadIntoWindows(league) {
  const y = league.year;
  const today = nextDay(league) ?? 0;
  const ids = league.confeds.map(c => c.id);
  const free = c => c && c.status === 'scheduled' && !c.matches.length;
  const kinds = [['ccqual', c => c.type === 'ccqual'], ['confed', c => c.type === 'confed'],
    ['confedqualSameYear', c => c.type === 'confedqual' && c.qualifiesFor === `${y}-CF-${c.confed}`],
    ['confedqual', c => c.type === 'confedqual' && c.qualifiesFor === `${y + 1}-CF-${c.confed}`]];
  let moved = 0;
  for (const [kind, test] of kinds) {
    const starts = windowStarts(league, y, kind, ids);
    for (const c of league.competitions.filter(x => x.year === y && test(x) && free(x))) {
      const d = starts[c.confed];
      if (d == null || d <= today) continue;
      if (kind === 'confedqualSameYear') {
        const ch = league.competitions.find(x => x.id === c.qualifiesFor);
        if (ch && d > ch.start - QUAL_LEAD) continue;
      }
      if (kind === 'confed') {
        const q = league.competitions.find(x => x.qualifiesFor === c.id && x.type === 'confedqual' && x.year === y);
        if (q && q.status !== 'done' && q.start > d - QUAL_LEAD) continue;
      }
      if (c.start !== d) { c.start = d; moved++; }
    }
  }
  return moved;
}

/** How many nations each confederation sends to the Last-Chance Qualifier for a World Cup / Olympics. */
export function lcqEntries(league, key) {
  const src = (key.startsWith('WC') ? league.settings.lcqWorldCup : league.settings.lcqOlympic) || {};
  const out = {};
  for (const cf of league.confeds) out[cf.id] = Math.max(0, +(src[cf.id] ?? 2) || 0);
  return out;
}

/** Field size and format of a Last-Chance Qualifier. */
export function lcqPlan(league, key) {
  const places = lcqPlaces(league, key);
  const per = lcqEntries(league, key);
  const size = Math.max(places + 1, 4, Object.values(per).reduce((a, b) => a + b, 0));
  const format = size <= 5 ? { groups: 1, koSize: 0, thirdPlace: false }
    : size <= 12 ? { groups: 2, koSize: 4, thirdPlace: places >= 3 }
    : { groups: 4, koSize: 8, thirdPlace: places >= 3 };
  return { places, per, size, format };
}

function buildLcq(league, y, target) {
  const plan = lcqPlan(league, target);
  if (!plan.places) return null;
  const lcq = makeCompetition({
    id: `${y}-LCQ`, type: 'lcq', name: `${y} Last-Chance Qualifier · ${target.startsWith('WC') ? 'World Cup' : 'Olympics'} ${y + 1}`,
    short: 'Last-Chance Qualifier', year: y, start: QUAL_DAYS.lcq, entrants: [], lazy: 'lcq', places: plan.places, qualifiesFor: target,
    format: plan.format,
  });
  lcq.fieldSize = plan.size;
  return lcq;
}

/** Apply changed qualification places / LCQ entries to this year's Last-Chance Qualifier if it hasn't been drawn. */
export function refreshLcq(league) {
  const y = league.year;
  if (!isConfedYear(y)) return false;
  const target = majorKey(y + 1);
  const old = league.competitions.find(c => c.id === `${y}-LCQ`);
  if (old && (old.status !== 'scheduled' || old.matches.length || old.draw?.revealed)) return false;
  if (old) league.competitions.splice(league.competitions.indexOf(old), 1);
  const lcq = buildLcq(league, y, target);
  if (lcq) league.competitions.push(lcq);
  return true;
}

/** World Cup / Olympic places not handed to a confederation or the host. */
export function lcqPlaces(league, key) {
  const isWC = key.startsWith('WC');
  const size = isWC ? league.settings.worldCupSize : league.settings.olympicsSize;
  const slots = isWC ? league.settings.worldCupSlots : league.settings.olympicSlots;
  const total = league.confeds.reduce((a, cf) => a + (+slots[cf.id] || 0), 0);
  return Math.max(0, size - 1 - total);
}

/** Host plus each confederation's places for a World Cup / Olympics (champs of the year before, else ranking). */
export function confedQualifiers(league, key, host) {
  const isWC = key.startsWith('WC');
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
      if (taken >= n) break;
      if (qualified.includes(code) || league.nations[code]?.confed !== cf.id) continue;
      qualified.push(code);
      notes[code] = champ ? `${confedShort(league, cf.id)} #${champ.placements.indexOf(code) + 1}` : `${confedShort(league, cf.id)} ranking`;
      taken++;
    }
  }
  return { qualified, notes };
}

/** Build the field for a World Cup / Olympics. */
export function qualifyFor(league, key, host) {
  const isWC = key.startsWith('WC');
  const size = isWC ? league.settings.worldCupSize : league.settings.olympicsSize;
  const year = +key.slice(2);
  const { qualified, notes } = confedQualifiers(league, key, host);
  const lcq = league.competitions.find(c => c.type === 'lcq' && c.qualifiesFor === key && c.status === 'done');
  if (lcq) for (const code of lcq.qualified) {
    if (qualified.length >= size || qualified.includes(code)) continue;
    qualified.push(code);
    notes[code] = 'Last-Chance Qualifier';
  }
  for (const n of rankingTable(league)) {
    if (qualified.length >= size) break;
    if (!qualified.includes(n.code)) {
      qualified.push(n.code);
      notes[n.code] = 'Ranking wildcard';
    }
  }
  league.qualificationNotes[key] = notes;
  return qualified.slice(0, size);
}

/** Entrants decided just before the draw: Challenger Cup and Last-Chance Qualifier. */
export function resolveEntrants(league, comp) {
  if (isYouth(comp)) return resolveYouth(league, comp); // youth fields: set when made, or after the youth qualifiers
  if (!comp.lazy || comp.entrantsResolved) return;
  const y = comp.year;
  if (comp.lazy === 'cc') {
    const core = league.nationsLeagueCore;
    const size = league.settings.challengerSize;
    const old = league.competitions.filter(c => c.type === 'ccqual' && c.year === y && c.status === 'done').flatMap(c => c.qualified);
    const cupQ = league.competitions.filter(c => c.type === 'confedcup' && c.year === y && c.division === 0 && c.status === 'done').flatMap(c => c.qualified);
    const pts = c => league.nations[c].points;
    const ent = [...(comp.direct || []), ...[...old, ...cupQ.sort((a, b) => pts(b) - pts(a))].filter(c => !(comp.direct || []).includes(c))].slice(0, size);
    for (const n of rankingTable(league)) {
      if (ent.length >= league.settings.challengerSize) break;
      if (!ent.includes(n.code) && !core.includes(n.code)) ent.push(n.code);
    }
    comp.entrants = ent.slice(0, size);
    if (!comp.host) {
      comp.host = pick(league, comp.entrants.slice().sort((a, b) => pts(b) - pts(a)).slice(0, 4));
      comp.city = league.nations[comp.host].city;
    }
  } else if (comp.lazy === 'cf') {
    const q = league.competitions.find(c => c.id === `${y}-CQ-${comp.confed}` && c.status === 'done');
    const ent = [...comp.direct, ...(q ? q.qualified : []).filter(c => !comp.direct.includes(c))];
    const size = comp.fieldSize || ent.length;
    for (const n of rankingTable(league, comp.confed)) {
      if (ent.length >= size) break;
      if (!ent.includes(n.code)) ent.push(n.code);
    }
    comp.entrants = ent.slice(0, size);
    if (!comp.host && comp.entrants.length) {
      comp.host = pick(league, comp.entrants.slice(0, Math.min(8, comp.entrants.length)));
      comp.city = league.nations[comp.host].city;
    }
  } else if (comp.lazy === 'lcq') {
    const key = comp.qualifiesFor;
    const host = league.hosts[key];
    const { qualified } = confedQualifiers(league, key, host);
    const per = lcqEntries(league, key);
    const size = comp.fieldSize || Math.max(4, Object.values(per).reduce((a, b) => a + b, 0));
    const ent = [];
    for (const cf of league.confeds) {
      const champ = league.competitions.find(c => c.type === 'confed' && c.confed === cf.id && c.year === y && c.status === 'done');
      const order = champ ? champ.placements : rankingTable(league, cf.id).map(x => x.code);
      order.filter(c => !qualified.includes(c)).slice(0, per[cf.id]).forEach(c => ent.push(c));
    }
    for (const n of rankingTable(league)) {
      if (ent.length >= size) break;
      if (!ent.includes(n.code) && !qualified.includes(n.code)) ent.push(n.code);
    }
    comp.entrants = ent.slice(0, size);
    const top = comp.entrants.slice().sort((a, b) => league.nations[b].points - league.nations[a].points);
    comp.host = top[0];
    comp.city = league.nations[top[0]].city;
  }
  comp.entrantsResolved = true;
}

// ---------- lookups ----------
export function yearCompetitions(league, year = league.year, { friendlies = false } = {}) {
  return league.competitions.filter(c => c.year === year && (friendlies || c.type !== 'friendly')).sort((a, b) => a.start - b.start);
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
  if (comp.status === 'scheduled') {
    resolveEntrants(league, comp);
    startCompetition(league, comp);
  }
}

/** Bring older saves up to date with new settings. */
export function migrateLeague(league) {
  const fill = (dst, src) => {
    for (const [k, v] of Object.entries(src)) {
      if (dst[k] === undefined) dst[k] = deepCopy(v);
      else if (v && typeof v === 'object' && !Array.isArray(v) && dst[k] && typeof dst[k] === 'object') fill(dst[k], v);
    }
  };
  const defaults = deepCopy(DEFAULT_SETTINGS);
  // Keep a save's own qualification places; only fill missing keys.
  delete defaults.olympicSlots;
  delete defaults.worldCupSlots;
  fill(league.settings, defaults);
  // One ranking release per round of side-by-side events (older saves had one per event).
  const groupOf = {};
  for (const c of league.competitions) if (RELEASE_GROUPS[c.type]) groupOf[`${c.year} ${c.short}`] = `${c.year} ${RELEASE_GROUPS[c.type]}`;
  const merged = [];
  for (const h of league.rankHistory) {
    const g = groupOf[h.label];
    if (!g) {
      merged.push(h);
      continue;
    }
    const prev = merged[merged.length - 1];
    if (prev && prev.label === g) merged[merged.length - 1] = { ...h, label: g };
    else merged.push({ ...h, label: g });
  }
  league.rankHistory = merged;
  for (const c of league.competitions) {
    if (c.type === 'confed' && c.status === 'scheduled' && c.format.classification === undefined) c.format.classification = true;
    if (c.draw === undefined) c.draw = c.status === 'scheduled' ? null : { kind: 'legacy' };
    if (c.places === undefined) c.places = 0;
  }
  // Confederation events used to share one date; spread this year's unplayed ones over their windows.
  if (!league.windowsApplied) {
    league.windowsApplied = true;
    spreadIntoWindows(league);
  }
  // Confederation Cups replace the Challenger Cup qualifiers.
  if (!league.cupsAdopted) {
    league.cupsAdopted = true;
    adoptCups(league);
  }
  // Starting points fade over 4 years (older saves kept them for good).
  if (!league.seedsSplit) {
    league.seedsSplit = true;
    for (const n of Object.values(league.nations)) {
      if (n.seed) continue;
      const first = league.rankHistory.find(h => h.points?.[n.code] != null);
      const start = first ? first.points[n.code] : n.elo;
      seedNation(n, first ? parseInt(first.label, 10) || league.year : league.year, start);
    }
    refreshAllPoints(league);
  }
  // Confederation weighting: fit starting edges to each confederation's base.
  if (!league.seedsFit) {
    league.seedsFit = true;
    for (const n of Object.values(league.nations)) fitSeed(league, n);
    refreshAllPoints(league);
  }
  // Automatic championship places now come from the last championship: redo this
  // year's undrawn qualifiers that were set by ranking.
  if (!league.cqByFinish) {
    league.cqByFinish = true;
    if (!isConfedYear(league.year) && league.competitions.some(c => c.type === 'confedqual' && c.year === league.year && !c.directBy)) refreshConfedQuals(league);
  }
  // Starting points no longer fade (restored in full), and new members are unranked until
  // they've played 5 games, entering at the bottom of the table.
  if (!league.provisionalMembers) {
    league.provisionalMembers = true;
    league.admitJoinBase = true;
    refreshAllPoints(league);
    const founders = new Set(NATIONS.map(r => r[0]));
    const games = {};
    for (const c of league.competitions) for (const m of c.matches) if (m.result) for (const x of [m.away, m.home]) games[x] = (games[x] || 0) + 1;
    for (const n of Object.values(league.nations)) {
      if (founders.has(n.code)) continue;
      n.admitted ??= n.seed?.year ?? league.year;
      n.provisional = true; // keep it out of the floor while it is placed
    }
    for (const n of Object.values(league.nations)) if (!founders.has(n.code)) joinAtBase(league, n, games[n.code] || 0);
  }
  // Admitted nations left out of this season's unstarted Confederation Cups and qualifying.
  if (!league.welcomedAdmitted) {
    league.welcomedAdmitted = true;
    const y = league.year;
    for (const n of Object.values(league.nations)) {
      if (!n.admitted || league.nationsLeagueCore.includes(n.code)) continue;
      const inCup = league.competitions.some(c => c.type === 'confedcup' && c.year === y && c.entrants.includes(n.code));
      if (!inCup) welcomeNation(league, n.code);
    }
  }
  // Bring back a confederation championship lost when its automatic places were set to 0.
  if (isConfedYear(league.year) && league.confeds.some(cf => nationsInConfed(league, cf.id).length >= 4 && !league.competitions.some(c => c.id === `${league.year}-CF-${cf.id}`))) {
    refreshConfedQuals(league, league.confeds.filter(cf => !league.competitions.some(c => c.id === `${league.year}-CF-${cf.id}`)).map(cf => cf.id));
  }
  // Two-group divisions relegate only the last-placed nation in each group.
  // (Also divisions switched to two groups on their Format tab.)
  for (const c of league.competitions) {
    if (c.type !== 'confedcup' || c.status === 'done' || !(c.downPerGroup || c.format.groups > 1)) continue;
    c.downPerGroup = true;
    if (c.down > 1) c.down = 1;
  }
  // Divisions of 8 or more now play two groups and a knockout: rebuild this season's if unstarted.
  if (!league.cupTwoGroups) {
    league.cupTwoGroups = true;
    const big = league.confeds.map(c => c.id).filter(id => league.competitions.some(c => c.type === 'confedcup' && c.year === league.year && c.confed === id && c.entrants.length >= CUP_GROUPS_FROM && c.format.groups === 1));
    if (big.length) refreshCups(league, big);
  }
  // Youth teams (U18, U15) and this season's youth events that haven't come round yet.
  if (!league.youth) {
    ensureYouth(league);
    const today = nextDay(league) ?? 0;
    league.competitions.push(...youthEvents(league, league.year).filter(c => c.start > today + 7));
  } else ensureYouth(league);
  return league;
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

/** Whether an event's field can be settled now (earlier events it depends on are finished). */
export function entrantsReady(league, comp) {
  if (!comp.lazy || comp.entrantsResolved) return true;
  return !yearCompetitions(league, comp.year).some(c => c !== comp && c.start < comp.start && c.status !== 'done' && (comp.lazy === 'lcq' ? c.type === 'confed' : comp.lazy === 'cf' ? c.type === 'confedqual' && c.confed === comp.confed : comp.lazy === 'ycf' ? c.qualifiesFor === comp.id : c.type === 'ccqual' || c.type === 'confedcup'));
}

/**
 * Prepare the draw for the next event(s) on the calendar so it can be run
 * (or edited) before the opening day. Returns true if anything changed.
 */
export function drawDue(league) {
  const sched = yearCompetitions(league).filter(c => c.status === 'scheduled');
  if (!sched.length) return false;
  const first = Math.min(...sched.map(c => c.start));
  const pending = yearCompetitions(league).filter(c => c.status === 'active' && c.matches.some(m => !m.result && m.day < first));
  let changed = false;
  for (const c of sched) {
    if (c.start !== first || c.draw) continue;
    if (c.lazy && pending.length) continue; // still waiting on earlier results
    resolveEntrants(league, c);
    if (c.entrants.length < 2) continue;
    makeDraw(league, c);
    changed = true;
  }
  return changed;
}

/** Hand-entered score: estimate any hits and errors left blank (from the ratings). */
export function completeEntry(league, match, result) {
  league = leagueFor(league, findMatch(league, match.id)?.comp);
  if (!result.hits || !result.errors) {
    const est = estimateHitsErrors(league.nations[match.away].rating, league.nations[match.home].rating, result, { neutral: match.neutral, key: match.id });
    if (!result.hits) result.hits = est.hits;
    if (!result.errors) result.errors = est.errors;
    result.heEstimated = true;
  }
  delete result.typed;
  return result;
}

/** Older hand-entered games saved without hits and errors: estimate them. Returns how many. */
export function estimateMissingHE(league) {
  let n = 0;
  for (const c of league.competitions) for (const m of c.matches) {
    const r = m.result;
    if (r && !r.simulated && (!r.hits || !r.errors)) { completeEntry(league, m, r); n++; }
  }
  return n;
}

export function simMatch(league, comp, match) {
  league = leagueFor(league, comp);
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
    if (c.status === 'scheduled' && c.start <= day) {
      resolveEntrants(league, c);
      startCompetition(league, c);
    }
    if (c.status !== 'active') continue;
    for (const m of c.matches.slice()) {
      if (m.result || m.day !== day) continue;
      if (pause && !isYouth(c) && isManagedMatch(league, m)) {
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
export function simulate(league, scope, compId = null, { askHosts = false } = {}) {
  let played = 0;
  const first = nextDay(league, compId);
  if (first == null) return { played: 0 };
  for (let guard = 0; guard < 2000; guard++) {
    const d = nextDay(league, compId);
    if (d == null) break;
    if (scope === 'week' && d > first + 6) break;
    // Stop for a championship host to be chosen before its qualifying begins.
    // (Without asking, e.g. in tests, the federation picks.)
    for (const x of hostDecisions(league).filter(x => x.by <= d)) {
      if (askHosts && (!compId || compId === x.qual)) return { played, decision: x, day: d };
      setConfedHost(league, x.cf, x.year, 'auto');
    }
    for (const x of youthHostDecisions(league).filter(x => x.by <= d)) {
      if (askHosts && (!compId || compId === x.comp)) return { played, decision: x, day: d };
      setYouthHost(league, x.comp, 'auto');
    }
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
// ---------- Confederation Cups ----------
const DIV_LETTERS = 'ABCDEFGHIJ';
export const CUP_GROUPS_FROM = 8; // divisions this big play two groups and a knockout
export const divLetter = i => DIV_LETTERS[i] || String(i + 1);

/** A confederation's Confederation Cup rules: its own settings, else the defaults. */
export function cupRules(league, cfId) {
  const s = league.settings;
  const get = (map, def, lo, hi, fallback) => {
    const v = +(s[map]?.[cfId] ?? s[def]);
    return Math.max(lo, Math.min(hi, Number.isFinite(v) ? Math.round(v) : fallback));
  };
  return { size: get('cupDivSizes', 'cupDivSize', 3, 10, 6), up: get('cupUps', 'cupUp', 0, 4, 1), down: get('cupDowns', 'cupDown', 0, 4, 1), cc: get('cupToCCs', 'cupToCC', 0, 6, 2) };
}

/** About how many nations a confederation puts in each division. */
export function cupDivSize(league, cfId) {
  return cupRules(league, cfId).size;
}

/** Division sizes for n nations: about cupDivSize each, bigger divisions on top. */
export function divisionSizes(league, n, cfId = null) {
  const s = cupDivSize(league, cfId);
  if (n < 2) return n ? [n] : [];
  const k = Math.max(1, Math.round(n / s));
  const base = Math.floor(n / k);
  return Array.from({ length: k }, (_, i) => base + (i < n % k ? 1 : 0));
}

/** Each confederation's divisions for the coming season: { [cf]: [[codes of A], [codes of B], ...] }. */
export function ensureCups(league, core = league.nationsLeagueCore, only = null) {
  league.cups ||= {};
  for (const cf of league.confeds) {
    if (only && !only.includes(cf.id)) continue;
    const members = rankingTable(league, cf.id).map(n => n.code).filter(c => !core.includes(c));
    let divs = league.cups[cf.id]?.divs;
    if (!divs) {
      const sizes = divisionSizes(league, members.length, cf.id);
      divs = [];
      let at = 0;
      for (const n of sizes) { divs.push(members.slice(at, at + n)); at += n; }
      league.cups[cf.id] = { divs, moves: {} };
      continue;
    }
    // Keep membership in step: drop Nations League nations and departed members, add new ones at the bottom.
    divs = divs.map(d => d.filter(c => members.includes(c)));
    for (const c of members) if (!divs.some(d => d.includes(c))) (divs[divs.length - 1] ||= []).push(c);
    league.cups[cf.id].divs = rebalance(league, cf.id, divs.filter(d => d.length || divs.length === 1).map(d => d.map(c => ({ c, how: 'stay' }))));
  }
  return league.cups;
}

/** Move nations between neighbouring divisions until each has its target size.
 *  Overflow goes down from the bottom of a division (never a nation that just went up);
 *  shortfall is filled from the top of the division below (never one that just came down). */
function rebalance(league, cfId, divs) {
  const n = divs.reduce((a, d) => a + d.length, 0);
  const sizes = divisionSizes(league, n, cfId);
  while (divs.length < sizes.length) divs.push([]);
  while (divs.length > sizes.length) { const last = divs.pop(); divs[divs.length - 1].push(...last); }
  for (let d = 0; d < divs.length; d++) {
    while (divs[d].length > sizes[d] && d + 1 < divs.length) {
      let i = divs[d].map(e => e.how).lastIndexOf('stay');
      if (i < 0) i = divs[d].findLastIndex(e => e.how !== 'up');
      if (i < 0) i = divs[d].length - 1;
      const [e] = divs[d].splice(i, 1);
      divs[d + 1].unshift({ ...e, how: 'down' });
    }
    while (divs[d].length < sizes[d] && d + 1 < divs.length && divs[d + 1].length) {
      let i = divs[d + 1].findIndex(e => e.how === 'stay');
      if (i < 0) i = divs[d + 1].findIndex(e => e.how !== 'down');
      if (i < 0) i = 0;
      const [e] = divs[d + 1].splice(i, 1);
      divs[d].push({ ...e, how: 'up' });
    }
  }
  return divs.filter(d => d.length).map(d => d.map(e => e.c));
}

/** End of season: promotion and relegation inside each confederation, plus nations
 *  leaving for or returning from the Nations League. */
function cupTransition(league, y, core, before) {
  if (!league.cups) return;
  for (const cf of league.confeds) {
    const { up, down } = cupRules(league, cf.id);
    const cup = league.cups[cf.id];
    if (!cup) continue;
    const comps = cup.divs.map((d, i) => findCompetition(league, `${y}-CUP-${cf.id}-${divLetter(i)}`));
    const P = cup.divs.map((d, i) => {
      const comp = comps[i];
      const order = comp?.status === 'done' ? comp.placements.filter(c => d.includes(c)) : d.slice();
      return [...order, ...d.filter(c => !order.includes(c))];
    });
    const next = P.map(() => []);
    const moves = {};
    P.forEach((p, i) => {
      const goUp = i > 0 ? p.slice(0, Math.min(up, p.length)) : [];
      // A two-group division sends down the bottom of each group (worked out when it finished).
      const rel = comps[i]?.status === 'done' && comps[i].relegated ? comps[i].relegated.filter(c => p.includes(c)) : null;
      const goDown = i < P.length - 1 ? (rel || p.slice(Math.max(goUp.length, p.length - down))) : [];
      for (const c of p) {
        if (goUp.includes(c)) { next[i - 1].push({ c, how: 'up' }); moves[c] = 'up'; }
        else if (goDown.includes(c)) { next[i + 1].unshift({ c, how: 'down' }); moves[c] = 'down'; }
        else next[i].push({ c, how: 'stay' });
      }
    });
    // To the Nations League, and back from it into Division A.
    for (const d of next) for (let k = d.length - 1; k >= 0; k--) if (core.includes(d[k].c)) { moves[d[k].c] = 'nl'; d.splice(k, 1); }
    for (const c of before) {
      if (!core.includes(c) && league.nations[c]?.confed === cf.id) { (next[0] ||= []).unshift({ c, how: 'down' }); moves[c] = 'fromNL'; }
    }
    const members = rankingTable(league, cf.id).map(n => n.code).filter(c => !core.includes(c));
    for (const c of members) if (!next.some(d => d.some(e => e.c === c))) { (next[next.length - 1] ||= []).push({ c, how: 'new' }); moves[c] = 'new'; }
    for (const d of next) for (let k = d.length - 1; k >= 0; k--) if (!members.includes(d[k].c)) d.splice(k, 1);
    const sizedBefore = next.map(d => d.map(e => e.c));
    cup.divs = rebalance(league, cf.id, next);
    // Extra moves made to keep divisions the same size.
    cup.divs.forEach((d, i) => d.forEach(c => {
      const was = sizedBefore.findIndex(x => x.includes(c));
      if (was > i && !moves[c]) moves[c] = 'up';
      if (was < i && !moves[c]) moves[c] = 'down';
    }));
    cup.moves = moves;
    const names = (k) => Object.entries(moves).filter(([, v]) => v === k).map(([c]) => league.nations[c].name);
    if (names('up').length || names('down').length) {
      league.log.unshift({ year: y, day: 366, kind: 'move', text: `${cf.short} Confederation Cup: ${names('up').length ? `promoted ${names('up').join(', ')}` : ''}${names('up').length && names('down').length ? '; ' : ''}${names('down').length ? `relegated ${names('down').join(', ')}` : ''}` });
    }
  }
}

/** This season's Confederation Cup divisions: one round robin per division at its top-ranked nation's home. */
function buildCups(league, y, core, only = null) {
  ensureCups(league, core, only);
  const ids = league.confeds.map(c => c.id);
  const starts = windowStarts(league, y, 'confedcup', ids);
  const out = [];
  const s = league.settings;
  for (const cf of league.confeds) {
    if (only && !only.includes(cf.id)) continue;
    const divs = league.cups[cf.id]?.divs || [];
    const R = cupRules(league, cf.id);
    divs.forEach((d, i) => {
      if (d.length < 2) return;
      const host = d.slice().sort((a, b) => league.nations[b].points - league.nations[a].points)[0];
      const last = i === divs.length - 1;
      // 8 or more nations: two groups, then a knockout decides the places up (or to the
      // Challenger Cup), and the bottom of each group goes down.
      const big = d.length >= CUP_GROUPS_FROM;
      const places = i === 0 ? Math.min(R.cc, d.length) : Math.min(R.up, d.length);
      const c = makeCompetition({
        id: `${y}-CUP-${cf.id}-${divLetter(i)}`, type: 'confedcup', name: `${y} ${cf.short} Confederation Cup · Division ${divLetter(i)}`,
        short: `${cf.short} Cup ${divLetter(i)}`, year: y, confed: cf.id, host, city: league.nations[host].city, start: starts[cf.id],
        entrants: d, format: big ? { groups: 2, koSize: places > 2 ? 8 : 4, thirdPlace: false } : { groups: 1, koSize: 0, thirdPlace: false },
        places, qualifiesFor: i === 0 && R.cc ? `${y}-CC` : null,
      });
      c.division = i;
      c.divisions = divs.length;
      if (big) {
        c.downPerGroup = true;
        c.down = last ? 0 : 1; // only the last-placed nation in each group goes down
      } else c.down = last ? 0 : Math.min(R.down, d.length - c.places);
      out.push(c);
    });
  }
  return out;
}

/** Apply changed Confederation Cup settings to this season's divisions, for each
 *  confederation whose divisions haven't started. Returns the confederations rebuilt. */
export function refreshCups(league, only = null) {
  const y = league.year;
  const open = league.confeds.map(c => c.id).filter(id => (!only || only.includes(id)) && (() => {
    const cups = league.competitions.filter(c => c.type === 'confedcup' && c.year === y && c.confed === id);
    return cups.length && cups.every(c => c.status === 'scheduled' && !c.matches.length);
  })());
  if (!open.length) return [];
  for (const c of league.competitions.filter(x => x.type === 'confedcup' && x.year === y && open.includes(x.confed))) league.competitions.splice(league.competitions.indexOf(c), 1);
  league.competitions.push(...buildCups(league, y, league.nationsLeagueCore, open));
  const cc = findCompetition(league, `${y}-CC`);
  if (cc && cc.status === 'scheduled' && !cc.matches.length) Object.assign(cc, { entrants: [], host: null, city: null, draw: null, entrantsResolved: false });
  return open;
}

/** Old saves: swap this season's unplayed Challenger Cup qualifiers for Confederation Cups. */
export function adoptCups(league) {
  const y = league.year;
  const ccq = league.competitions.filter(c => c.type === 'ccqual' && c.year === y);
  const cc = findCompetition(league, `${y}-CC`);
  if (league.competitions.some(c => c.type === 'confedcup' && c.year === y)) return false;
  if (!ccq.length || ccq.some(c => c.status !== 'scheduled' || c.matches.length) || !cc || cc.status !== 'scheduled') return false;
  for (const c of ccq) league.competitions.splice(league.competitions.indexOf(c), 1);
  league.competitions.push(...buildCups(league, y, league.nationsLeagueCore));
  Object.assign(cc, { lazy: 'cc', direct: [], entrants: [], host: null, city: null, draw: null, entrantsResolved: false });
  return true;
}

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
  const before = league.nationsLeagueCore.slice();
  league.nationsLeagueCore = core.slice(0, size);
  cupTransition(league, y, league.nationsLeagueCore, before);
  // Unplayed friendlies are dropped.
  const fr = findCompetition(league, `${y}-FR`);
  if (fr) fr.matches = fr.matches.filter(m => m.result);
  developYouth(league); // youth groups age up and feed the senior ceiling before seniors develop
  if (league.settings.yearlyDevelopment) developNations(league);
  snapshotRankings(league, `${y} end`);
  youthYearEnd(league, `${y} end`);
  league.year = y + 1;
  refreshAllPoints(league);
  generateYear(league);
}

/**
 * Between seasons: a nation's ceiling follows how it actually played this year
 * (results already moved its ratings match by match), then ratings drift toward
 * that ceiling with some year-to-year randomness.
 */
export function developNations(league) {
  for (const n of Object.values(league.nations)) {
    const season = overall(n) - overallStart(n);
    n.potential = clamp(n.potential + season * 0.5 + (overall(n) - n.potential) * 0.1 + normal(league) * 1.2, 20, 98);
    for (const k of ['off', 'pit', 'def']) {
      const drift = normal(league) * 1.5 + (n.potential - n.rating[k]) * 0.12;
      n.rating[k] = clamp(Math.round(n.rating[k] + drift), 10, 99);
    }
    n.ratingF = { ...n.rating };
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

export function addNation(league, { code, name, confed, overall: ovr, colors, city, tz, flagStd }) {
  code = (code || '').toUpperCase().trim();
  if (!/^[A-Z]{3}$/.test(code)) throw new Error('Use a 3-letter code.');
  if (league.nations[code]) throw new Error('That code is taken.');
  if (!name) throw new Error('Give the nation a name.');
  if (!league.confeds.some(c => c.id === confed)) throw new Error('Pick a confederation.');
  ovr = clamp(+ovr || 40, 10, 99);
  const style = ['h', colors?.[0] || '#555b66', colors?.[1] || '#ffffff', colors?.[2] || null, city || name];
  const n = (league.nations[code] = makeNation(league, { code, name, confed, ovr, style }));
  joinAtBase(league, n);
  if (league.youth) ensureYouth(league); // and its U18 / U15 teams
  league.nations[code].rating = { off: ovr, pit: ovr, def: ovr };
  league.nations[code].ratingStart = { off: ovr, pit: ovr, def: ovr };
  if (tz) league.nations[code].tz = tz;
  if (flagStd) league.nations[code].flagStd = flagStd;
  return league.nations[code];
}

/**
 * Put a newly admitted nation into this season's events that haven't started: its
 * confederation's Confederation Cup divisions (bottom division) and its championship
 * qualifying (or the championship itself, when everyone goes straight in).
 * Returns the names of the events it joined.
 */
export function welcomeNation(league, code) {
  const n = league.nations[code];
  const y = league.year;
  const joined = [];
  if (refreshCups(league, [n.confed]).length) {
    const div = league.competitions.find(c => c.type === 'confedcup' && c.year === y && c.entrants.includes(code));
    if (div) joined.push(div.name);
  }
  if (refreshConfedQuals(league, [n.confed])) {
    const ev = league.competitions.find(c => c.year === y && (c.type === 'confedqual' || c.type === 'confed') && c.confed === n.confed && (c.entrants.includes(code) || c.direct?.includes(code)));
    if (ev) joined.push(ev.name);
  }
  return joined;
}

/** A newly admitted nation starts on the lowest total among ranked nations, whatever its
 *  strength (strength only matters on the field), and is unranked until it has played
 *  PROVISIONAL_GAMES games. Then it climbs by winning. */
function joinAtBase(league, n, played = 0) {
  n.admitted ??= league.year;
  n.provGames = played;
  n.provisional = played < PROVISIONAL_GAMES;
  const ranked = Object.values(league.nations).filter(x => x !== n && !x.provisional);
  const floor = ranked.length ? Math.min(...ranked.map(x => x.points)) : START_BASE;
  n.seed = { pts: 0, year: league.year, fit: true };
  refreshPoints(league, n);
  n.seed.pts = Math.round((floor - (n.points - (n.elo - START_BASE))) * 100) / 100; // bottom of the table, plus anything already won or lost
  refreshPoints(league, n);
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
  const places = lcqPlaces(league, key);
  const lcqComp = league.competitions.find(c => c.type === 'lcq' && c.qualifiesFor === key) || null;
  const wild = [];
  if (!lcqComp) for (const n of rankingTable(league)) {
    if (taken.size + wild.length >= size) break;
    if (!taken.has(n.code)) wild.push(n.code);
  }
  const lcq = places ? { places, comp: lcqComp, qualified: lcqComp?.status === 'done' ? lcqComp.qualified : null, entrants: lcqComp?.entrantsResolved ? lcqComp.entrants : null } : null;
  return { key, year: target, isWC, name: isWC ? `${target} WFF World Cup` : `${target} Olympic Softball Tournament`, host, city: hostCity(league, key, host), comp, rows, wild, lcq, size, final: !!comp };
}
