// Youth softball: U18 and U15 teams for every member nation, with their own
// confederation championships (even years), World Cups (odd years) and world
// rankings. Youth groups age up: U15 strength reaches the U18 team about three
// years later, and U18 strength feeds the senior team's ceiling three years after that.
//
// The engine runs youth events through a "view" of the league whose nations are
// the youth teams (falling back to the senior nation for name, flag, city…) and
// whose ranking history is the age group's own, so the same draw, simulation,
// ranking and rating code serves seniors and juniors alike.
import { makeCompetition, playoffPlan } from './tournament.js?v=20261208225626';
import { rankingTable, initialPoints, START_BASE, fitSeed, refreshPoints, refreshAllPoints, snapshotRankings } from './rankings.js?v=20261208225626';
import { normal, pick } from './rng.js?v=20261208225626';
import { majorFormat } from './league.js?v=20261208225626';

export const AGES = ['U18', 'U15'];
export const YOUTH_TYPES = { u18wc: 'U18', u15wc: 'U15', u18conf: 'U18', u15conf: 'U15', u18confqual: 'U18', u15confqual: 'U15' };
export const ageOf = comp => comp && (comp.age || YOUTH_TYPES[comp.type]) || null;
export const isYouth = comp => !!ageOf(comp);

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const ovr = r => 0.35 * r.off + 0.45 * r.pit + 0.2 * r.def;

// ---------- the youth view ----------
const views = new WeakMap();
/** The league as seen by one age group: its nations are the youth teams. */
export function youthView(league, age) {
  if (!league.youth?.[age]) return league;
  let byAge = views.get(league);
  if (!byAge) views.set(league, (byAge = {}));
  const store = league.youth[age];
  if (byAge[age]?.store === store) return byAge[age].view;
  const wrapped = {};
  const wrap = code => {
    const rec = store.nations[code];
    if (wrapped[code]?.rec !== rec) {
      wrapped[code] = {
        rec,
        p: new Proxy(rec, {
          get: (t, k) => (k in t ? t[k] : league.nations[code]?.[k]),
          has: (t, k) => k in t || k in (league.nations[code] || {}),
        }),
      };
    }
    return wrapped[code].p;
  };
  const nations = new Proxy(store.nations, {
    get: (t, k) => (typeof k === 'string' && t[k] && league.nations[k] ? wrap(k) : t[k]),
  });
  const view = new Proxy(league, {
    get: (t, k) => (k === 'nations' ? nations : k === 'rankHistory' ? store.rankHistory : k === 'youthAge' ? age : t[k]),
    set: (t, k, v) => {
      if (k === 'rankHistory') store.rankHistory = v;
      else t[k] = v;
      return true;
    },
  });
  byAge[age] = { store, view };
  return view;
}

/** The league to run a competition through (its age group's view for youth events). */
export function leagueFor(league, comp) {
  const age = ageOf(comp);
  return age && !league.youthAge ? youthView(league, age) : league;
}

// ---------- youth teams ----------
function makeYouthTeam(league, n, age, program) {
  const r = {};
  for (const k of ['off', 'pit', 'def']) r[k] = clamp(Math.round(n.rating[k] + program + normal(league) * 3), 10, 99);
  const o = Math.round(ovr(r));
  return { code: n.code, rating: r, ratingStart: { ...r }, potential: o, program, elo: START_BASE, seed: { pts: initialPoints(o) - START_BASE, year: league.year }, bonuses: [], points: initialPoints(o), hist: {} };
}

/** Give every member nation U18 and U15 teams (new members included). */
export function ensureYouth(league) {
  league.youth ||= {};
  for (const age of AGES) league.youth[age] ||= { nations: {}, rankHistory: [] };
  let added = 0;
  for (const n of Object.values(league.nations)) {
    if (league.youth.U18.nations[n.code]) continue;
    // A nation's youth programme: some develop players far better than their senior side suggests.
    const p18 = normal(league) * 6;
    const p15 = 0.6 * p18 + normal(league) * 4;
    league.youth.U18.nations[n.code] = makeYouthTeam(league, n, 'U18', p18);
    league.youth.U15.nations[n.code] = makeYouthTeam(league, n, 'U15', p15);
    added++;
  }
  if (added) for (const age of AGES) {
    const v = youthView(league, age);
    for (const code of Object.keys(league.youth[age].nations)) {
      const t = v.nations[code];
      if (!t.seed.fit) fitSeed(v, t);
      refreshPoints(v, t);
    }
    if (!league.youth[age].rankHistory.length) snapshotRankings(v, `${league.year} start`);
  }
  return added;
}

/** A nation's youth team (read-only use: ratings, points, programme). */
export function youthTeam(league, age, code) {
  return league.youth?.[age]?.nations[code] || null;
}

export function youthRanking(league, age, confed = null) {
  return rankingTable(youthView(league, age), confed);
}

// ---------- calendar ----------
const YOUTH_WINDOWS = { U18conf: [150, 172], U15conf: [154, 178] }; // June
const YOUTH_WC_DAY = { U18: 216, U15: 224 }; // early and mid August
const NAMES = { U18: 'U-18', U15: 'U-15' };

/** Random hosts, more open than senior ones: any ranked member can be picked. */
function randomHost(league, pool, avoid = null) {
  const ok = pool.filter(c => !league.nations[c]?.provisional && c !== avoid);
  return pick(league, ok.length ? ok : pool);
}

function lastHost(league, type, confed = null) {
  const prev = league.competitions.filter(c => c.type === type && (!confed || c.confed === confed)).sort((a, b) => b.year - a.year)[0];
  return prev?.host || null;
}

/** This season's youth events: confederation championships in even years, World Cups in odd years. */
export function youthEvents(league, y) {
  ensureYouth(league);
  const s = league.settings;
  const ask = s.askYouthHosts === true;
  const out = [];
  if (y % 2 === 0) {
    for (const age of AGES) {
      const type = age === 'U18' ? 'u18conf' : 'u15conf';
      const [a, b] = YOUTH_WINDOWS[`${age}conf`];
      const ids = league.confeds.map(c => c.id);
      ids.forEach((id, i) => {
        const cf = league.confeds[i];
        const table = youthRanking(league, age, id).map(n => n.code).filter(c => !league.nations[c].provisional);
        if (table.length < 4) return;
        const size = Math.min(table.length, s.youthConfSize ?? 12);
        const host = ask ? null : randomHost(league, table, lastHost(league, type, id));
        const start = a + Math.round((i * Math.max(0, b - a - 8)) / Math.max(1, ids.length - 1));
        // Automatic places: the host and the best-ranked youth teams; everyone else qualifies the same spring.
        const nDirect = Math.min(size, Math.max(1, s.youthConfDirect ?? 8));
        const direct = host ? [host] : [];
        for (const c of table) { if (direct.length >= nDirect) break; if (!direct.includes(c)) direct.push(c); }
        const pool = table.filter(c => !direct.includes(c));
        const places = Math.min(pool.length, size - direct.length);
        const qual = places > 0 && pool.length > places && pool.length >= 3;
        const c = makeCompetition({
          id: `${y}-${age}CF-${id}`, type, name: `${y} ${cf.short} ${NAMES[age]} Championship`, short: `${cf.short} ${NAMES[age]}`, year: y,
          confed: id, host, city: host ? league.nations[host].city : null, start, entrants: qual ? direct.slice() : table.slice(0, size),
          format: { ...majorFormat(size), classification: false },
          qualifiesFor: `${y + 1}-${age}WC`, lazy: qual ? 'ycf' : null, direct: qual ? direct.slice() : null,
        });
        c.age = age;
        c.fieldSize = size;
        if (!host) c.hostPending = true;
        if (qual) out.push(youthQualifier(league, { age, cf, y, pool, places, direct, start: start - 28 }));
        out.push(c);
      });
    }
  } else {
    for (const age of AGES) {
      const type = age === 'U18' ? 'u18wc' : 'u15wc';
      const size = age === 'U18' ? s.youthWCSize?.U18 ?? 16 : s.youthWCSize?.U15 ?? 12;
      const pool = youthRanking(league, age).map(n => n.code).filter(c => !league.nations[c].provisional);
      const host = ask ? null : randomHost(league, pool, lastHost(league, type));
      const c = makeCompetition({
        id: `${y}-${age}WC`, type, name: `${y} WFF ${NAMES[age]} World Cup`, short: `${NAMES[age]} World Cup`, year: y,
        host, city: host ? league.nations[host].city : null, start: YOUTH_WC_DAY[age], entrants: [], format: { ...majorFormat(size), classification: false },
      });
      c.age = age;
      c.fieldSize = size;
      c.entrants = youthWCField(league, c);
      if (!host) c.hostPending = true;
      out.push(c);
    }
  }
  return out;
}

/** Same-spring youth qualifying: groups (each at its top-ranked team's home), optionally then playoffs. */
function youthQualifier(league, { age, cf, y, pool, places, direct, start }) {
  const playoffs = league.settings.youthQualFormat === 'playoffs';
  const groups = Math.max(1, Math.min(Math.round(pool.length / 4), Math.floor(pool.length / 3)));
  const q = makeCompetition({
    id: `${y}-${age}CQ-${cf.id}`, type: age === 'U18' ? 'u18confqual' : 'u15confqual', name: `${y} ${cf.short} ${NAMES[age]} Championship Qualifiers`,
    short: `${cf.short} ${NAMES[age]} Qualifiers`, year: y, confed: cf.id, start, entrants: pool, direct: direct.slice(),
    format: { groups, koSize: 0, thirdPlace: false, groupHosts: true, ...(playoffs && playoffPlan(places, groups).left ? { playoffs: true } : {}) },
    places, qualifiesFor: `${y}-${age}CF-${cf.id}`, directBy: Object.fromEntries(direct.map(c => [c, { by: 'rank' }])),
  });
  q.age = age;
  return q;
}

/** A youth championship's field once its qualifiers are done: automatic places, then the qualifiers. */
export function resolveYouth(league, comp) {
  if (comp.lazy !== 'ycf' || comp.entrantsResolved) return;
  const q = league.competitions.find(c => c.qualifiesFor === comp.id && c.status === 'done');
  if (!q) return;
  const size = comp.fieldSize || comp.direct.length + q.places;
  const ent = [...comp.direct, ...(q.qualified || []).filter(c => !comp.direct.includes(c))];
  for (const n of youthRanking(league, ageOf(comp), comp.confed)) {
    if (ent.length >= size) break;
    if (!ent.includes(n.code) && !league.nations[n.code].provisional) ent.push(n.code);
  }
  comp.entrants = ent.slice(0, size);
  comp.entrantsResolved = true;
}

/** Youth World Cup field: the host, then each confederation's places from last year's
 *  youth championship, then the best-ranked youth teams. */
export function youthWCField(league, c) {
  const age = ageOf(c);
  const slots = league.settings.youthSlots?.[age] || {};
  const size = c.fieldSize || 16;
  const ent = c.host ? [c.host] : [];
  for (const cf of league.confeds) {
    const champ = league.competitions.find(x => x.type === (age === 'U18' ? 'u18conf' : 'u15conf') && x.confed === cf.id && x.year === c.year - 1 && x.status === 'done');
    const n = slots[cf.id] ?? (cf.id === 'AF' ? 2 : 4);
    const order = champ ? champ.placements : youthRanking(league, age, cf.id).map(x => x.code);
    order.filter(x => !ent.includes(x) && !league.nations[x]?.provisional).slice(0, n).forEach(x => ent.push(x));
  }
  for (const n of youthRanking(league, age)) {
    if (ent.length >= size) break;
    if (!ent.includes(n.code) && !league.nations[n.code].provisional) ent.push(n.code);
  }
  return ent.slice(0, size);
}

/** Youth events still waiting for a host (only when you've asked to pick them). */
export function youthHostDecisions(league) {
  return league.competitions.filter(c => isYouth(c) && c.year === league.year && c.hostPending && c.status === 'scheduled')
    .map(c => {
      // A championship's host is named before its qualifiers start (the host plays in the championship).
      const q = league.competitions.find(x => x.qualifiesFor === c.id && x.status === 'scheduled');
      return { youth: true, comp: c.id, by: q ? q.start : c.start, cf: c.confed || null, year: c.year, name: c.name };
    });
}

/** Name a youth event's host ('auto' picks at random). The host always plays. */
export function setYouthHost(league, compId, code) {
  const c = league.competitions.find(x => x.id === compId);
  if (!c) return null;
  const pool = c.confed ? youthRanking(league, ageOf(c), c.confed).map(n => n.code) : youthRanking(league, ageOf(c)).map(n => n.code);
  if (code === 'auto') code = randomHost(league, pool, lastHost(league, c.type, c.confed));
  c.host = code;
  c.city = league.nations[code].city;
  c.hostPending = false;
  if (c.status === 'scheduled' && !c.matches.length) {
    if (c.type.endsWith('wc')) c.entrants = youthWCField(league, c);
    else if (c.lazy === 'ycf' && !c.entrantsResolved) {
      // The host takes an automatic place: out of the qualifiers (if they haven't started), into the field.
      const q = league.competitions.find(x => x.qualifiesFor === c.id);
      if (!c.direct.includes(code) && q && q.status === 'scheduled' && !q.matches.some(m => m.result)) {
        const dropped = c.direct[c.direct.length - 1];
        c.direct = [code, ...c.direct.slice(0, c.direct.length - 1)];
        q.entrants = [...q.entrants.filter(x => x !== code), dropped];
        q.entrants.sort((a, b) => ranksIn(league, c, a) - ranksIn(league, c, b));
        q.direct = c.direct.slice();
        q.directBy = Object.fromEntries(c.direct.map(x => [x, { by: x === code ? 'host' : 'rank' }]));
        q.draw = null;
      } else if (q?.directBy && c.direct.includes(code)) q.directBy[code] = { by: 'host' };
      c.entrants = c.direct.slice();
    } else if (!c.entrants.includes(code)) c.entrants = [code, ...c.entrants.slice(0, c.entrants.length - 1)];
    c.draw = null;
  }
  return code;
}

function ranksIn(league, c, code) {
  const i = youthRanking(league, ageOf(c), c.confed).findIndex(n => n.code === code);
  return i < 0 ? 999 : i;
}

// ---------- ageing ----------
const FEED = { off: 0, light: 0.5, normal: 1, strong: 2 };

/**
 * End of season. Each youth team's strength is recorded; the U15 side takes on a new
 * group (shaped by the nation's programme); the U18 side moves toward what the U15
 * side was three years ago; and the senior ceiling moves toward what the U18 side was
 * three years ago (how much is the youth feed setting).
 */
export function developYouth(league) {
  if (!league.youth) return;
  const y = league.year;
  const feed = FEED[league.settings.youthFeed ?? 'normal'] ?? 1;
  for (const n of Object.values(league.nations)) {
    const t15 = league.youth.U15.nations[n.code];
    const t18 = league.youth.U18.nations[n.code];
    if (!t15 || !t18) continue;
    t15.hist[y] = Math.round(ovr(t15.rating) * 10) / 10;
    t18.hist[y] = Math.round(ovr(t18.rating) * 10) / 10;
    // U15: a new group each year, around the senior ceiling plus the programme.
    const target15 = (n.potential ?? ovr(n.rating)) + t15.program;
    shift(league, t15, (target15 - ovr(t15.rating)) * 0.35, 3);
    // U18: the U15 group of three years ago arrives.
    const in18 = t15.hist[y - 3] ?? t15.hist[y - 2] ?? null;
    if (in18 != null) shift(league, t18, (in18 + t18.program * 0.3 - ovr(t18.rating)) * 0.3, 2);
    else shift(league, t18, ((n.potential ?? ovr(n.rating)) + t18.program - ovr(t18.rating)) * 0.2, 2);
    // Senior ceiling: the U18 group of three years ago comes through.
    const inSenior = t18.hist[y - 3];
    if (feed && inSenior != null && n.potential != null) {
      const lift = clamp((inSenior - n.potential) * 0.1 * feed, -3, 3);
      n.potential = clamp(n.potential + lift, 20, 98);
      n.youthLift = Math.round(lift * 10) / 10;
    } else n.youthLift = 0;
  }
}

function shift(league, t, d, noise) {
  for (const k of ['off', 'pit', 'def']) {
    t.rating[k] = clamp(Math.round(t.rating[k] + d + normal(league) * noise), 10, 99);
  }
  t.ratingF = { ...t.rating };
  t.ratingStart = { ...t.rating };
}

/** How the youth pipeline is set to move a nation's senior ceiling (for display). */
export function incomingTalent(league, code) {
  const n = league.nations[code];
  const t18 = league.youth?.U18?.nations[code];
  if (!n || !t18) return null;
  const now = ovr(t18.rating);
  return { u18: Math.round(now), u15: Math.round(ovr(league.youth.U15.nations[code].rating)), senior: Math.round(ovr(n.rating)), gap: Math.round(now - (n.potential ?? ovr(n.rating))), lastLift: n.youthLift || 0 };
}

/** Year-end ranking snapshots for each age group. */
export function youthYearEnd(league, label) {
  if (!league.youth) return;
  for (const age of AGES) {
    const v = youthView(league, age);
    refreshAllPoints(v);
    snapshotRankings(v, label);
  }
}
