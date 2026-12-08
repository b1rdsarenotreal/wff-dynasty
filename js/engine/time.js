import { hashStr } from './rng.js?v=20261207214926';
// Local start times for every match, using each venue's real time zone
// (IANA names, so daylight saving is handled by the browser's Intl API).

export const NATION_TZ = {
  USA: 'America/Chicago', CAN: 'America/Vancouver', MEX: 'America/Monterrey', PUR: 'America/Puerto_Rico', VEN: 'America/Caracas',
  CUB: 'America/Havana', BRA: 'America/Sao_Paulo', DOM: 'America/Santo_Domingo', COL: 'America/Bogota', ARG: 'America/Argentina/Buenos_Aires',
  PER: 'America/Lima', PAN: 'America/Panama', GUA: 'America/Guatemala', NCA: 'America/Managua', CHI: 'America/Santiago',
  BAH: 'America/Nassau', CUW: 'America/Curacao', ARU: 'America/Aruba', ESA: 'America/El_Salvador', ECU: 'America/Guayaquil',
  HON: 'America/Tegucigalpa', CRC: 'America/Costa_Rica', URU: 'America/Montevideo', ISV: 'America/St_Thomas',
  ITA: 'Europe/Rome', NED: 'Europe/Amsterdam', CZE: 'Europe/Prague', GBR: 'Europe/London', ESP: 'Europe/Madrid', GER: 'Europe/Berlin',
  ISR: 'Asia/Jerusalem', FRA: 'Europe/Paris', GRE: 'Europe/Athens', AUT: 'Europe/Vienna', BEL: 'Europe/Brussels', UKR: 'Europe/Kyiv',
  IRL: 'Europe/Dublin', SVK: 'Europe/Bratislava', SWE: 'Europe/Stockholm', DEN: 'Europe/Copenhagen', POL: 'Europe/Warsaw',
  SUI: 'Europe/Zurich', CRO: 'Europe/Zagreb', SLO: 'Europe/Ljubljana', HUN: 'Europe/Budapest', TUR: 'Europe/Istanbul',
  FIN: 'Europe/Helsinki', BUL: 'Europe/Sofia', SRB: 'Europe/Belgrade',
  JPN: 'Asia/Tokyo', AUS: 'Australia/Sydney', TPE: 'Asia/Taipei', CHN: 'Asia/Shanghai', NZL: 'Pacific/Auckland', PHI: 'Asia/Manila',
  KOR: 'Asia/Seoul', INA: 'Asia/Jakarta', HKG: 'Asia/Hong_Kong', SGP: 'Asia/Singapore', IND: 'Asia/Kolkata', FIJ: 'Pacific/Fiji',
  THA: 'Asia/Bangkok', PNG: 'Pacific/Port_Moresby', GUM: 'Pacific/Guam', MAS: 'Asia/Kuala_Lumpur', SAM: 'Pacific/Apia',
  PAK: 'Asia/Karachi', SRI: 'Asia/Colombo',
  RSA: 'Africa/Johannesburg', BOT: 'Africa/Gaborone', ZIM: 'Africa/Harare', ZAM: 'Africa/Lusaka', UGA: 'Africa/Kampala',
  KEN: 'Africa/Nairobi', NGR: 'Africa/Lagos', NAM: 'Africa/Windhoek', TAN: 'Africa/Dar_es_Salaam', GHA: 'Africa/Accra',
  MAW: 'Africa/Blantyre', EGY: 'Africa/Cairo',
};

// Cities whose zone differs from their nation's default.
export const CITY_TZ = {
  'Brisbane': 'Australia/Brisbane', 'Perth': 'Australia/Perth', 'Melbourne': 'Australia/Melbourne',
  'Oklahoma City': 'America/Chicago', 'Los Angeles': 'America/Los_Angeles', 'New York': 'America/New_York', 'Chicago': 'America/Chicago',
  'Surrey': 'America/Vancouver', 'Toronto': 'America/Toronto', 'Montreal': 'America/Toronto',
  'Mexico City': 'America/Mexico_City', 'Monterrey': 'America/Monterrey',
};

const dtfCache = {};
function dtf(tz) {
  return (dtfCache[tz] ||= new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }));
}
/** Minutes that a time zone is ahead of UTC at a given instant. */
function offsetMin(utcMs, tz) {
  try {
    const p = {};
    for (const x of dtf(tz).formatToParts(new Date(utcMs))) p[x.type] = +x.value;
    return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute) - utcMs) / 60000);
  } catch {
    return 0;
  }
}
/** UTC milliseconds for a local wall-clock time (minutes after midnight) on day-of-year `day`. */
export function localToUtc(year, day, minutes, tz) {
  const guess = Date.UTC(year, 0, day, 0, minutes);
  let t = guess - offsetMin(guess, tz) * 60000;
  t = guess - offsetMin(t, tz) * 60000;
  return t;
}

export function venueTz(league, m) {
  const code = m.venue?.code || m.home;
  const confedTz = { PA: 'America/Chicago', EU: 'Europe/Paris', AO: 'Asia/Shanghai', AF: 'Africa/Johannesburg' };
  return (m.venue && CITY_TZ[m.venue.city]) || league.nations[code]?.tz || NATION_TZ[code] || confedTz[league.nations[code]?.confed] || 'UTC';
}
export function venueCity(league, m) {
  return m.venue ? m.venue.city : league.nations[m.home]?.city || '';
}

export const LAST_START = 18 * 60; // 6:00 PM local
export const SLOT = 150; // games at one venue are 2½ hours apart

/**
 * Start times for a day's matches: at each venue the games run in slots ending at
 * 6:00 PM local (parallel fields when there are more than four). Group games rotate through the slots (groupOrder); on knockout days the home nation, if it plays, gets the evening slot.
 * Returns a Map of match id -> { utc, local (minutes), tz, city }.
 */
/**
 * The order of an event's group games within each day and venue, balanced over
 * the whole event: day by day, the earliest starts go to the games whose nations have so
 * far had the latest ones, so every nation moves through early, middle and late starts.
 * Cached per event until its fixtures change.
 */
const orderCache = new WeakMap();
function groupOrder(league, m) {
  const compId = m.id.slice(0, m.id.lastIndexOf('-'));
  const comp = league.competitions.find(c => c.id === compId);
  if (!comp) return null;
  const sig = comp.matches.length;
  const hit = orderCache.get(comp);
  if (hit && hit.sig === sig) return hit.map;
  const map = new Map();
  const late = {}; // running total of how late each nation's starts have been (0 = first, 1 = last)
  const games = comp.matches.filter(x => !x.ko).sort((a, b) => a.day - b.day || a.id.localeCompare(b.id, undefined, { numeric: true }));
  const slots = new Map();
  for (const x of games) {
    const k = `${x.day}|${x.venue ? x.venue.city : ''}`;
    if (!slots.has(k)) slots.set(k, []);
    slots.get(k).push(x);
  }
  for (const list of slots.values()) {
    const left = list.slice();
    const n = left.length;
    for (let i = 0; i < n; i++) {
      // Pick the game whose nations have had the latest starts so far.
      let best = 0;
      let bestScore = -Infinity;
      left.forEach((x, j) => {
        const a = late[x.away] || 0, b = late[x.home] || 0;
        // Most-late pair first; between equals, keep a nation that has already had many early starts out of the next one.
        const sc = a + b + 0.5 * Math.min(a, b) + (hashStr(x.id) % 1000) / 1e6;
        if (sc > bestScore) { bestScore = sc; best = j; }
      });
      const [g] = left.splice(best, 1);
      map.set(g.id, i);
      const f = n > 1 ? i / (n - 1) : 0.5;
      // Lateness above the middle counts up; earliness counts down.
      for (const t of [g.away, g.home]) late[t] = (late[t] || 0) + (f - 0.5);
    }
  }
  orderCache.set(comp, { sig, map });
  return map;
}

export function scheduleDay(league, year, games) {
  const byVenue = new Map();
  for (const g of games) {
    const m = g.match;
    const key = m.venue ? `${m.venue.code}|${m.venue.city}` : `n|${m.id}`;
    if (!byVenue.has(key)) byVenue.set(key, []);
    byVenue.get(key).push(m);
  }
  const out = new Map();
  for (const ms of byVenue.values()) {
    // Group games (host's included) in the balanced order worked out for the whole event
    // (see groupOrder); knockout days in bracket order (bronze before gold), with the host,
    // if it's still in, in the evening slot.
    const byId = (a, b) => a.id.localeCompare(b.id, undefined, { numeric: true });
    const rank = m => groupOrder(league, m)?.get(m.id) ?? 0;
    const grp = ms.filter(m => !m.ko).sort((a, b) => rank(a) - rank(b) || byId(a, b));
    const ko = ms.filter(m => m.ko).sort((a, b) => (a.neutral === b.neutral ? 0 : a.neutral ? -1 : 1) || a.round - b.round || byId(a, b));
    const ordered = [...grp, ...ko];
    // Up to four starts a day per field (10:30 AM to 6:00 PM); busier venues use parallel fields.
    const n = ordered.length;
    const fields = Math.ceil(n / 4);
    ordered.forEach((m, i) => {
      const local = LAST_START - Math.floor((n - 1 - i) / fields) * SLOT;
      const tz = venueTz(league, m);
      out.set(m.id, { utc: localToUtc(year, m.day, local, tz), local, tz, city: venueCity(league, m) });
    });
  }
  return out;
}

const fmtCache = {};
export function formatTime(utcMs, tz) {
  const k = tz || 'local';
  const f = (fmtCache[k] ||= new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', ...(tz ? { timeZone: tz } : {}) }));
  return f.format(new Date(utcMs));
}
export function formatDayShort(utcMs, tz) {
  return new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', ...(tz ? { timeZone: tz } : {}) }).format(new Date(utcMs));
}
export function viewerZoneName() {
  try {
    let parts;
    try {
      parts = new Intl.DateTimeFormat('en-US', { timeZoneName: 'shortGeneric' }).formatToParts(new Date());
    } catch {
      parts = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(new Date());
    }
    return parts.find(p => p.type === 'timeZoneName')?.value || 'your time';
  } catch {
    return 'your time';
  }
}
