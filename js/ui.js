// Shared UI pieces: flags, team links, match rows, brackets, charts, timeline.
import { dayDate, dayLabel, overall } from './engine/league.js?v=20261208231151';
import { rankingTable } from './engine/rankings.js?v=20261208231151';
import { winnerOf, koRoundDay } from './engine/tournament.js?v=20261208231151';
import { winProbability } from './engine/sim.js?v=20261208231151';
import { formatTime } from './engine/time.js?v=20261208231151';
import { FLAGS } from './flags.js?v=20261208231151';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const fmt = (x, d = 0) => (x ?? 0).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
export const signed = (x, d = 2) => (x > 0 ? '+' : x < 0 ? '−' : '±') + fmt(Math.abs(x), d);

export const EVENT_COLORS = {
  olympics: '#b8860b', worldcup: '#6a1b9a', nationsleague: '#1e5bd8', challenger: '#0f8a7a', confed: '#c4452a', friendly: '#6b6f86',
  lcq: '#8e3b8e', confedqual: '#a3553a', ccqual: '#3d7f75', confedcup: '#2f7d5b',
  u18wc: '#d6336c', u15wc: '#e8590c', u18conf: '#c2255c', u15conf: '#d9480f', u18confqual: '#a61e4d', u15confqual: '#c2410c',
};
export const EVENT_LABEL = {
  olympics: 'Olympics', worldcup: 'World Cup', nationsleague: 'Nations League', challenger: 'Challenger Cup', confed: 'Confed', friendly: 'Friendly',
  lcq: 'Last-Chance Q', confedqual: 'Confed Qualifier', ccqual: 'CC Qualifier', confedcup: 'Confed Cup',
  u18wc: 'U-18 World Cup', u15wc: 'U-15 World Cup', u18conf: 'U-18 Confed', u15conf: 'U-15 Confed', u18confqual: 'U-18 Qualifiers', u15confqual: 'U-15 Qualifiers',
};
const CONFED_COLORS = { PA: '#c4452a', EU: '#2a5bd7', AO: '#c98a00', AF: '#1f8f4e' };
export function confedColor(id) {
  if (CONFED_COLORS[id]) return CONFED_COLORS[id];
  let h = 0;
  for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `hsl(${h} 55% 42%)`;
}

let L = null;
export function bindLeague(league) {
  L = league;
  rankCache = null;
}
let rankCache = null;
export function worldRank(code) {
  if (!rankCache) {
    rankCache = {};
    rankingTable(L).forEach((n, i) => (rankCache[n.code] = n.provisional ? 'NR' : i + 1));
  }
  return rankCache[code];
}
export function invalidateRanks() {
  rankCache = null;
}

// ---------- colors ----------
function lum(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return 0.5;
  const n = parseInt(m[1], 16);
  const ch = [n >> 16, (n >> 8) & 255, n & 255].map(v => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}
/** The nation's main (darkest usable) flag color and an accent. */
export function teamColors(code) {
  const n = L.nations[code];
  const cols = (n?.flag?.colors || ['#555b66']).filter(Boolean);
  const sorted = cols.slice().sort((a, b) => lum(a) - lum(b));
  const main = sorted.find(c => lum(c) < 0.45) || '#3a3d52';
  const accent = cols.find(c => c !== main && lum(c) > 0.05) || '#f2b705';
  return { main, accent, fg: lum(main) > 0.4 ? '#111' : '#fff' };
}

// ---------- flags ----------
function stripes(n) {
  const { orient, colors } = n.flag || { orient: 'h', colors: ['#888'] };
  if (orient === 'd') return `<rect width="40" height="30" fill="${esc(colors[0])}"/><circle cx="20" cy="15" r="8" fill="${esc(colors[1] || '#fff')}"/>`;
  const k = colors.length;
  return colors.map((c, i) => orient === 'v'
    ? `<rect x="${(40 / k) * i}" width="${40 / k + 0.3}" height="30" fill="${esc(c)}"/>`
    : `<rect y="${(30 / k) * i}" width="40" height="${30 / k + 0.3}" fill="${esc(c)}"/>`).join('');
}
const stripeCache = {};
export function flagSrc(code) {
  const n = L.nations[code];
  if (!n) return '';
  if (n.flagImg) return n.flagImg;
  if (FLAGS[code]) return FLAGS[code];
  if (n.flagStd) return n.flagStd;
  const key = code + JSON.stringify(n.flag);
  return (stripeCache[key] ||= 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 30">${stripes(n)}</svg>`));
}
/** A national flag, width w (4:3). */
export function flag(code, w = 24, cls = '') {
  const n = L.nations[code];
  if (!n) return '';
  const h = Math.round(w * 0.75);
  return `<img class="flag ${cls}" src="${flagSrc(code)}" width="${w}" height="${h}" alt="" title="${esc(n.name)}" decoding="async">`;
}

/** Nation name with flag, link, rank and managed star. */
export function team(code, { full = true, rank = false, link = true, size = 22 } = {}) {
  const n = L.nations[code];
  if (!n) return esc(code);
  const r = rank ? worldRank(code) : null;
  const label = full ? esc(n.name) : esc(n.code);
  const star = L.settings.managed.includes(code) ? '<span class="star" title="Managed nation">★</span>' : '';
  const name = link ? `<a class="team-link" href="#nation-${code}">${label}</a>` : `<span>${label}</span>`;
  return `<span class="team">${flag(code, size)}${name}${r ? `<span class="trank">#${r}</span>` : ''}${star}</span>`;
}

export function confBadge(id, { link = true } = {}) {
  const c = L.confeds.find(x => x.id === id);
  const label = esc(c?.short || id);
  const style = `style="--cc:${confedColor(id)}"`;
  return link ? `<a class="cbadge" ${style} href="#confed-${esc(id)}">${label}</a>` : `<span class="cbadge" ${style}>${label}</span>`;
}

const cfShort = comp => L.confeds.find(c => c.id === comp.confed)?.short || comp.confed || '';
export function compLabel(comp) {
  if (comp.type === 'confed') return `${cfShort(comp)} Championship`;
  if (comp.type === 'confedqual') return `${cfShort(comp)} Championship qualifying`;
  if (comp.type === 'ccqual') return `Challenger Cup qualifying · ${cfShort(comp)}`;
  if (comp.type === 'confedcup') return `${cfShort(comp)} Confederation Cup · Division ${'ABCDEFGHIJ'[comp.division] || comp.division + 1}`;
  if (comp.type === 'lcq') return 'Last-Chance Qualifier';
  if (comp.type === 'u18confqual' || comp.type === 'u15confqual') return `${cfShort(comp)} ${comp.type === 'u18confqual' ? 'U-18' : 'U-15'} Qualifiers`;
  if (comp.type === 'u18conf' || comp.type === 'u15conf') return `${cfShort(comp)} ${comp.type === 'u18conf' ? 'U-18' : 'U-15'} Championship`;
  return EVENT_LABEL[comp.type];
}
export function eventBadge(comp) {
  const youth = { u18wc: 'U18 WC', u15wc: 'U15 WC', u18conf: `${cfShort(comp)} U18`, u15conf: `${cfShort(comp)} U15`, u18confqual: `${cfShort(comp)} U18 Q`, u15confqual: `${cfShort(comp)} U15 Q` }[comp.type];
  const label = youth ? youth : comp.type === 'confed' ? cfShort(comp) : comp.type === 'confedqual' ? `${cfShort(comp)} Qual.` : comp.type === 'ccqual' ? `CC Qual. ${cfShort(comp)}` : comp.type === 'confedcup' ? `${cfShort(comp)} Cup ${'ABCDEFGHIJ'[comp.division] || ''}` : EVENT_LABEL[comp.type];
  return `<span class="ev-badge" style="--ec:${EVENT_COLORS[comp.type]}">${esc(label)}</span>`;
}
export function statusBadge(c) {
  return `<span class="badge ${c.status === 'active' ? 'live' : c.status === 'done' ? 'done' : ''}">${{ scheduled: 'Upcoming', active: 'Live', done: 'Complete' }[c.status]}</span>`;
}
export function moveArrow(d) {
  if (!d) return '<span class="move same">=</span>';
  return d > 0 ? `<span class="move up">▲ ${d}</span>` : `<span class="move down">▼ ${-d}</span>`;
}

export function venueText(m) {
  if (m.venue) {
    const host = L.nations[m.venue.code];
    return `${esc(m.venue.city)}${host ? ', ' + esc(host.name) : ''}`;
  }
  return 'Neutral venue';
}
export function statusText(r, { long = false } = {}) {
  if (!r) return '';
  if (r.extra) return long ? `Final, ${r.innings} innings` : `F/${r.innings}`;
  if (r.runRule) return long ? `Final, run-ahead rule (${r.innings} inn.)` : `F/${r.innings} RR`;
  return long ? 'Final' : 'FT';
}

// ---------- win probability ----------
/** A nation's ratings for a match: its youth team's for youth events. */
function teamRating(m, code) {
  const age = /-U1[58]/.test(m.id) ? m.id.match(/-(U1[58])/)[1] : null;
  return age ? L.youth?.[age]?.nations[code] : L.nations[code];
}
export function odds(m) {
  const A = teamRating(m, m.away), H = teamRating(m, m.home);
  if (!A || !H) return null;
  return winProbability(A.rating, H.rating, { neutral: m.neutral });
}
export function pctText(p) {
  const v = Math.round(p * 100);
  return v <= 0 ? '<1%' : v >= 100 ? '>99%' : `${v}%`;
}
/** A two-sided bar: away chance on the left, home on the right. */
export function oddsBar(m, { big = false } = {}) {
  const o = odds(m);
  if (!o) return '';
  const fav = o.away >= o.home ? 'away' : 'home';
  return `<span class="odds ${big ? 'big' : ''}" title="Chance to win, from ${big ? 'simulating this matchup' : 'simulating the matchup'}"><b class="${fav === 'away' ? 'fav' : ''}">${pctText(o.away)}</b><span class="odds-bar"><i style="width:${(o.away * 100).toFixed(1)}%;background:${teamColors(m.away).main}"></i><i style="width:${(o.home * 100).toFixed(1)}%;background:${teamColors(m.home).main}"></i></span><b class="${fav === 'home' ? 'fav' : ''}">${pctText(o.home)}</b></span>`;
}

// ---------- match centre row ----------
/** The event badge as a link to that event's table (or bracket for knockout games). */
function compLink(comp, m) {
  const tab = comp.type === 'friendly' ? 'matches' : m.ko ? 'bracket' : comp.groups.length ? 'groups' : 'overview';
  const what = tab === 'bracket' ? 'knockout bracket' : tab === 'groups' ? (comp.format.pools || comp.type === 'confedcup' ? 'table' : 'group tables') : 'page';
  return `<a class="ev-link" href="#c-${comp.id}" data-act="open-comp" data-comp="${comp.id}" data-tab="${tab}" title="Open the ${esc(comp.name)} ${what}">${eventBadge(comp)}</a>`;
}

const seqOf = m => +m.id.slice(m.id.lastIndexOf('-') + 1);
/** A nation's win-loss record in this event, through this game (or going into it, if unplayed). */
export function eventRecord(comp, code, m) {
  let w = 0, l = 0;
  const upTo = seqOf(m);
  for (const x of comp.matches) {
    if (!x.result || (x.away !== code && x.home !== code)) continue;
    if (x.day > m.day || (x.day === m.day && seqOf(x) > upTo)) continue;
    (x.result.away > x.result.home) === (x.away === code) ? w++ : l++;
  }
  return { w, l };
}

export function matchRow(comp, m, { showComp = false, showDate = false, time = null, records = showComp } = {}) {
  const r = m.result;
  const aw = r && r.away > r.home;
  const sideCls = isAway => (r ? ((isAway ? aw : !aw) ? 'win' : 'loss') : '');
  const score = r
    ? `<span class="mr-score"><b class="${aw ? 'w' : ''}">${r.away}</b><i>–</i><b class="${aw ? '' : 'w'}">${r.home}</b></span>`
    : `<span class="mr-pend"><span class="mr-score pending">${showDate ? dayLabel(comp.year, m.day, { weekday: false }) : 'vs'}</span>${oddsBar(m)}</span>`;
  const status = r ? `<span class="mr-status">${statusText(r)}${r.simulated ? '' : ' <span class="badge manual" title="Entered by you">E</span>'}</span>` : '<span class="mr-status"></span>';
  const actions = r ? `<button class="btn sm ghost" data-act="box" data-id="${m.id}">Report</button>`
    : `<button class="btn sm" data-act="box" data-id="${m.id}">Enter</button><button class="btn sm ghost" data-act="sim-match" data-id="${m.id}">Sim</button>`;
  const rec = code => {
    if (!records || comp.type === 'friendly') return '';
    const { w, l } = eventRecord(comp, code, m);
    const tab = comp.groups.length && comp.status !== 'scheduled' ? 'groups' : comp.koRounds.length ? 'bracket' : 'overview';
    return `<a class="mr-rec" href="#c-${comp.id}" data-act="open-comp" data-comp="${comp.id}" data-tab="${tab}" style="--ec:${EVENT_COLORS[comp.type] || '#444'}" title="${esc(L.nations[code].name)}: ${w}–${l} in the ${esc(comp.name)}${r ? ' after this game' : ' going into this game'}. Open the ${tab === 'bracket' ? 'bracket' : 'standings'}">${w}–${l}</a>`;
  };
  const name = code => `<a class="team-link" href="#nation-${code}">${esc(L.nations[code].name)}</a>${L.settings.managed.includes(code) ? '<span class="star">★</span>' : ''}`;
  return `<div class="mr" data-act="box" data-id="${m.id}" tabindex="0">
    ${time ? `<span class="mr-time"><b>${formatTime(time.utc)}</b><small>${formatTime(time.utc, time.tz)} in ${esc(time.city)}</small><span class="mr-stage">${showComp ? compLink(comp, m) + ' ' : ''}${esc(m.stage)}</span></span>` : `<span class="mr-stage">${showComp ? compLink(comp, m) + ' ' : ''}${esc(m.stage)}${showDate && r ? ` <em>${dayLabel(comp.year, m.day, { weekday: false })}</em>` : ''}</span>`}
    <span class="mr-team away ${sideCls(true)}">${rec(m.away)}${name(m.away)}${flag(m.away, 30)}</span>
    ${score}
    <span class="mr-team home ${sideCls(false)}">${flag(m.home, 30)}${name(m.home)}${m.neutral ? '' : '<span class="host-tag" title="Playing at home">H</span>'}${rec(m.home)}</span>
    ${status}
    <span class="mr-act">${actions}</span>
  </div>`;
}

// ---------- bracket ----------
export function bracket(comp) {
  if (!comp.koRounds.length) return '';
  const size = comp.koRounds[0].length * 2;
  const rounds = comp.koRounds.map(ids => ids.map(id => comp.matches.find(x => x.id === id)));
  const planned = [];
  for (let n = size; n >= 2; n /= 2) planned.push(n);
  const col = (ms, n, i) => {
    const day = koRoundDay(comp, i);
    const name = n === 2 ? (comp.places && comp.type !== 'confed' ? 'Final' : 'Medal games') : n === 4 ? 'Semifinals' : n === 8 ? 'Quarterfinals' : `Round of ${n}`;
    const games = ms
      ? ms.map(m => bgame(comp, m)).join('')
      : Array.from({ length: n / 2 }, () => '<div class="bgame tbd"><div class="bg-head"><span>To be decided</span></div><div class="bg-row"><span class="muted">—</span></div><div class="bg-row"><span class="muted">—</span></div></div>').join('');
    return `<div class="round"><h4>${name} <span class="muted">${dayLabel(comp.year, day)}</span></h4><div class="round-games">${games}</div></div>`;
  };
  const main = `<div class="bracket">${planned.map((n, i) => col(rounds[i], n, i)).join('')}</div>`;
  const tracks = Object.values(comp.classTracks || {}).sort((a, b) => a.base - b.base);
  if (!tracks.length) return main + (comp.format.classification ? '<p class="small muted" style="margin-top:12px">Classification brackets (5th–8th place and the consolation bracket) start alongside the knockout.</p>' : '');
  return main + tracks.map(t => {
    const roundsHtml = t.rounds.map(ids => {
      const ms = ids.map(id => comp.matches.find(x => x.id === id));
      const title = ms.every(m => m.place) ? 'Place games' : ms[0].stage.replace(/ \d$/, '');
      return `<div class="round"><h4>${esc(title)} <span class="muted">${dayLabel(comp.year, ms[0].day)}</span></h4><div class="round-games">${ms.map(m => bgame(comp, m)).join('')}</div></div>`;
    }).join('');
    return `<h3 class="track-title">${esc(t.label)}</h3><div class="bracket track">${roundsHtml}</div>`;
  }).join('');
}

function bgame(comp, m) {
  const r = m.result;
  const w = r ? winnerOf(m) : null;
  const qual = comp.places && comp.type !== 'confed';
  const medal = qual ? null : m.stage === 'Final' ? ['🥇', '🥈'] : m.stage === 'Third place' ? ['🥉', ''] : null;
  const row = code => {
    const isW = w === code;
    const runs = r ? (code === m.away ? r.away : r.home) : '';
    const seed = comp.seedTags?.[code] || (comp.seeds && comp.seeds.indexOf(code) >= 0 ? comp.seeds.indexOf(code) + 1 : '');
    const md = medal && r ? (isW ? medal[0] : medal[1]) : '';
    return `<div class="bg-row ${isW ? 'won' : r ? 'lost' : ''}">
      <span class="team">${flag(code, 24)}${seed ? `<span class="seed" title="${/^[A-Z]\d/.test(seed) ? `Group ${seed[0]}, ${seed.slice(1)}${['', 'st', 'nd', 'rd'][+seed.slice(1)] || 'th'} place` : /\D/.test(seed) ? `${seed} in the table` : `Seed ${seed}`}">${seed}</span>` : ''}<a class="team-link" href="#nation-${code}">${esc(L.nations[code].name)}</a>${md ? ` <span>${md}</span>` : ''}</span><span class="bg-r">${runs}</span></div>`;
  };
  return `<div class="bgame ${m.stage === 'Final' ? 'final' : ''}" data-act="box" data-id="${m.id}"><div class="bg-head"><span>${esc(qual ? m.stage : m.stage === 'Final' ? 'Gold medal game' : m.stage === 'Third place' ? 'Bronze medal game' : m.stage)}</span><span>${r ? statusText(r) : dayLabel(comp.year, m.day, { weekday: false })}</span></div>${row(m.away)}${row(m.home)}</div>`;
}

// ---------- strength bars ----------
export function ratingBars(n) {
  const start = n.ratingStart || n.rating;
  const bar = (label, v, s) => {
    const d = v - s;
    return `<div class="rbar"><span class="rl">${label}</span><div class="rtrack"><div style="width:${v}%"></div><span class="rpre" style="left:${s}%" title="Start of year: ${s}"></span></div><span class="rv">${v}</span><span class="rd ${d > 0 ? 'good' : d < 0 ? 'bad' : 'muted'}">${d ? (d > 0 ? '+' : '') + d : ''}</span></div>`;
  };
  const ovrS = Math.round(0.35 * start.off + 0.45 * start.pit + 0.2 * start.def);
  return bar('Batting', n.rating.off, start.off) + bar('Pitching', n.rating.pit, start.pit) + bar('Fielding', n.rating.def, start.def) + bar('Overall', overall(n), ovrS);
}

// ---------- rank chart ----------
export function rankChart(series, labels, { maxRank = null, w = 900, h = 240 } = {}) {
  if (labels.length < 2) return '<p class="muted">The ranking history builds up as tournaments finish.</p>';
  const W = w, H = h, PL = 34, PR = 14, PT = 12, PB = 28;
  const all = series.flatMap(s => s.points).filter(v => v != null);
  const mx = maxRank || Math.max(10, ...all);
  const x = i => PL + (i * (W - PL - PR)) / (labels.length - 1);
  const y = r => PT + ((Math.min(r, mx) - 1) * (H - PT - PB)) / Math.max(1, mx - 1);
  const ticks = [1, ...[5, 10, 15, 20, 25, 30, 40, 50, 60, 70, 80].filter(t => t <= mx)];
  const every = Math.ceil(labels.length / Math.max(4, Math.floor(W / 75)));
  let svg = ticks.map(t => `<line class="ch-grid" x1="${PL}" x2="${W - PR}" y1="${y(t)}" y2="${y(t)}"/><text class="ch-yl" x="${PL - 6}" y="${y(t) + 4}">${t}</text>`).join('');
  svg += labels.map((l, i) => (i % every === 0 || i === labels.length - 1 ? `<text class="ch-xl" x="${x(i)}" y="${H - 8}">${esc(l)}</text>` : '')).join('');
  for (const s of series) {
    let d = '';
    s.points.forEach((v, i) => {
      if (v == null) return;
      d += `${d && s.points[i - 1] != null ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
    });
    svg += `<path class="ch-line" d="${d}" stroke="${s.color}"/>`;
    if (series.length === 1) svg += s.points.map((v, i) => (v == null ? '' : `<circle class="ch-dot" cx="${x(i)}" cy="${y(v)}" r="3.5" fill="${s.color}"><title>${esc(s.titles?.[i] || labels[i])}: #${v}</title></circle>`)).join('');
  }
  return `<div class="chart-wrap"><svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="World ranking over time">${svg}</svg></div>`;
}

// ---------- trophy ----------
export function trophy(type, size = 44) {
  if (['lcq', 'confedqual', 'ccqual'].includes(type)) {
    const q = EVENT_COLORS[type];
    return `<svg class="trophy" width="${size}" height="${size}" viewBox="0 0 48 48" aria-hidden="true"><path d="M12 6v38" stroke="${q}" stroke-width="3.5" stroke-linecap="round"/><path d="M13 8h24l-6 8 6 8H13z" fill="${q}"/><path d="M17 12l3 3 6-6" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }
  const c = { olympics: '#d4a017', worldcup: '#c9a227', nationsleague: '#8fa6c0', challenger: '#b87333', confed: '#b9c2cc', u18wc: '#e0a7bf', u15wc: '#f0b48a', u18conf: '#cfa4b6', u15conf: '#e4b394' }[type] || '#c9a227';
  return `<svg class="trophy" width="${size}" height="${size}" viewBox="0 0 48 48" aria-hidden="true"><path d="M14 6h20v10c0 7-4.5 12-10 12S14 23 14 16z" fill="${c}"/><path d="M14 9H7c0 7 3 11 8 11M34 9h7c0 7-3 11-8 11" fill="none" stroke="${c}" stroke-width="3"/><rect x="21" y="27" width="6" height="8" fill="${c}"/><rect x="14" y="35" width="20" height="6" rx="1.5" fill="${c}"/><path d="M18 9h3v9c0 2 1 4 3 5-4-1-6-4-6-8z" fill="#fff" opacity=".35"/></svg>`;
}

// ---------- calendar timeline ----------
export function timeline(year, comps, today) {
  const from = 60, to = 304; // Mar 1 – Oct 31
  const span = to - from;
  const pos = d => Math.max(0, Math.min(100, ((d - from) / span) * 100));
  const months = [['Mar', 60], ['Apr', 91], ['May', 121], ['Jun', 152], ['Jul', 182], ['Aug', 213], ['Sep', 244], ['Oct', 274]];
  const rows = comps.map(c => {
    const days = c.matches.map(m => m.day);
    const a = days.length ? Math.min(...days) : c.start;
    let b = days.length ? Math.max(...days) : c.start;
    if (c.status !== 'done') b = Math.max(b, c.type === 'nationsleague' ? c.start + 30 : c.start + (c.format.groups ? 3 + Math.log2(c.format.koSize || 2) : Math.log2(c.format.koSize || 2) - 1));
    return `<div class="tl-row"><a class="tl-name" href="#c-${c.id}">${esc(c.type === 'ccqual' ? 'CC Qual. ' + cfShort(c) : c.short)}</a><div class="tl-track"><a class="tl-bar ${c.status}" href="#c-${c.id}" style="left:${pos(a)}%;width:${Math.max(2, pos(b + 1) - pos(a))}%;--ec:${EVENT_COLORS[c.type]}" title="${esc(c.name)}">${c.host ? flag(c.host, 16) : ''}<span>${esc(c.host ? c.city : c.type === 'nationsleague' ? 'Pool weeks + Finals' : '')}</span></a></div></div>`;
  }).join('');
  const now = today != null && today >= from && today <= to ? `<span class="tl-now" style="left:${pos(today)}%"><b>${dayLabel(year, today, { weekday: false })}</b></span>` : '';
  return `<div class="timeline"><div class="tl-row tl-head"><span></span><div class="tl-track">${months.map(([m, d]) => `<span class="tl-month" style="left:${pos(d)}%">${m}</span>`).join('')}${now}</div></div>${rows}</div>`;
}

export function dateBlock(year, day) {
  const d = dayDate(year, day);
  return `<span class="dblock"><small>${d.wd}</small><b>${d.dom}</b><small>${d.mon}</small></span>`;
}
