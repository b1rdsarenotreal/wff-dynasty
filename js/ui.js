// Shared UI pieces: flag badges, team links, game cards, brackets, charts, box score.
import { dayDate, dayLabel, overall } from './engine/league.js';
import { rankingTable } from './engine/rankings.js';
import { winnerOf } from './engine/tournament.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const fmt = (x, d = 0) => (x ?? 0).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
export const signed = (x, d = 2) => (x > 0 ? '+' : x < 0 ? '−' : '±') + fmt(Math.abs(x), d);

export const EVENT_COLORS = {
  olympics: '#c9a227', worldcup: '#7b1fa2', nationsleague: '#1e5bd8', challenger: '#0f8a7a', confed: '#d4462b', friendly: '#6b6f86',
};
export const EVENT_LABEL = {
  olympics: 'Olympics', worldcup: 'World Cup', nationsleague: 'Nations League', challenger: 'Challenger Cup', confed: 'Confed', friendly: 'Friendly',
};
const CONFED_COLORS = { PA: '#d4462b', EU: '#2a5bd7', AO: '#c98a00', AF: '#1f8f4e' };
export function confedColor(id) {
  if (CONFED_COLORS[id]) return CONFED_COLORS[id];
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 360;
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
    rankingTable(L).forEach((n, i) => (rankCache[n.code] = i + 1));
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
/** The nation's main (darkest usable) color and an accent. */
export function teamColors(code) {
  const n = L.nations[code];
  const cols = (n?.flag?.colors || ['#555b66']).filter(Boolean);
  const sorted = cols.slice().sort((a, b) => lum(a) - lum(b));
  let main = sorted.find(c => lum(c) < 0.45) || '#3a3d52';
  const accent = cols.find(c => c !== main && lum(c) > 0.05) || '#f2b705';
  return { main, accent, fg: lum(main) > 0.4 ? '#111' : '#fff' };
}

// ---------- flag badge ----------
export function flag(code, size = 22, ratio = 1) {
  const n = L.nations[code];
  if (!n) return '';
  const w = size, h = Math.round(size * ratio);
  const { orient, colors } = n.flag || { orient: 'h', colors: ['#888'] };
  let inner = '';
  if (orient === 'd') {
    inner = `<rect width="30" height="30" fill="${esc(colors[0])}"/><circle cx="15" cy="15" r="8.2" fill="${esc(colors[1] || '#fff')}"/>`;
  } else {
    const k = colors.length;
    inner = colors.map((c, i) => orient === 'v'
      ? `<rect x="${(30 / k) * i}" y="0" width="${30 / k + 0.3}" height="30" fill="${esc(c)}"/>`
      : `<rect x="0" y="${(30 / k) * i}" width="30" height="${30 / k + 0.3}" fill="${esc(c)}"/>`).join('');
  }
  return `<span class="fb" style="width:${w}px;height:${h}px" title="${esc(n.name)}"><svg viewBox="0 0 30 30" preserveAspectRatio="none" aria-hidden="true">${inner}</svg></span>`;
}

/** Nation name with flag badge, link, rank and managed star. */
export function team(code, { full = true, rank = true, link = true, size = 20, short = false } = {}) {
  const n = L.nations[code];
  if (!n) return esc(code);
  const r = rank ? worldRank(code) : null;
  const rk = r && r <= 25 ? `<span class="trank">${r}</span>` : '';
  const label = short ? esc(n.code) : full ? esc(n.name) : esc(n.code);
  const star = L.settings.managed.includes(code) ? '<span class="star" title="Managed nation">★</span>' : '';
  const name = link ? `<a class="team-link" href="#nation-${code}">${label}</a>` : label;
  return `<span class="team">${flag(code, size)}${rk}${name}${star}</span>`;
}

export function confBadge(id, { link = true } = {}) {
  const c = L.confeds.find(x => x.id === id);
  const label = esc(c?.short || id);
  const style = `style="--cc:${confedColor(id)}"`;
  return link ? `<a class="cbadge" ${style} href="#confed-${esc(id)}">${label}</a>` : `<span class="cbadge" ${style}>${label}</span>`;
}

export function eventBadge(comp, { short = true } = {}) {
  const label = comp.type === 'confed' ? (L.confeds.find(c => c.id === comp.confed)?.short || 'Confed') : EVENT_LABEL[comp.type];
  return `<span class="ev-badge" style="--ec:${EVENT_COLORS[comp.type]}">${esc(short ? label : comp.name)}</span>`;
}

export function statusBadge(c) {
  return `<span class="badge ${c.status === 'active' ? 'live' : c.status === 'done' ? 'done' : ''}">${{ scheduled: 'Upcoming', active: 'In progress', done: 'Complete' }[c.status]}</span>`;
}

export function moveArrow(d) {
  if (!d) return '<span class="move muted">–</span>';
  return d > 0 ? `<span class="move up">▲${d}</span>` : `<span class="move down">▼${-d}</span>`;
}

export function venueText(m) {
  if (m.venue) {
    const host = L.nations[m.venue.code];
    return `${esc(m.venue.city)}${host ? ', ' + esc(host.name) : ''}`;
  }
  return 'Neutral site';
}

export function statusText(r) {
  if (!r) return '';
  if (r.extra) return `Final/${r.innings}`;
  if (r.runRule) return `Final/${r.innings} · Run rule`;
  return 'Final';
}

// ---------- game card ----------
export function gameCard(comp, m, { showEvent = true } = {}) {
  const r = m.result;
  const aw = r && r.away > r.home;
  const wcode = r ? (aw ? m.away : m.home) : null;
  const cls = r ? (aw ? 'won-away' : 'won-home') : '';
  const wc = wcode ? teamColors(wcode).main : 'transparent';
  const side = (code, isWin, isLoss) => {
    const n = L.nations[code];
    const rk = worldRank(code);
    return `<div class="gc-side ${isLoss ? 'is-loss' : ''}">
      ${flag(code, 46)}
      <a class="gc-name" href="#nation-${code}" data-stop>${rk <= 25 ? `<span class="gc-rk">${rk}</span>` : ''}<span class="gc-abbr">${esc(n.code)}</span>${L.settings.managed.includes(code) ? '<span class="star">★</span>' : ''}</a>
      <span class="gc-full">${esc(n.name)}</span>
    </div>`;
  };
  const mid = r
    ? `<div class="gc-score"><span class="${aw ? 'is-win' : ''}">${r.away}</span><span class="gc-dash">–</span><span class="${aw ? '' : 'is-win'}">${r.home}</span></div><div class="gc-status">${statusText(r)}</div>`
    : `<div class="gc-at">${m.neutral ? 'VS' : 'AT'}</div><div class="gc-status">${dayLabel(comp.year, m.day, { weekday: false })}</div>`;
  let lines = '';
  if (r && r.line) {
    const q = Math.max(7, r.line.away.length);
    const cell = (arr, i) => (arr[i] ?? '');
    const lrow = (code, side, won) => `<div class="gc-lrow ${won ? 'is-win' : ''}"><span class="lt">${esc(code)}</span>${Array.from({ length: q }, (_, i) => `<span>${cell(r.line[side], i)}</span>`).join('')}<b>${r[side]}</b><span>${r.hits?.[side] ?? ''}</span><span>${r.errors?.[side] ?? ''}</span></div>`;
    lines = `<div class="gc-lines" style="--q:${q}">
      <div class="gc-lrow gc-lhead"><span></span>${Array.from({ length: q }, (_, i) => `<span>${i + 1}</span>`).join('')}<b>R</b><span>H</span><span>E</span></div>
      ${lrow(m.away, 'away', aw)}${lrow(m.home, 'home', !aw)}</div>`;
  }
  const acts = r ? '<button class="btn sm" data-act="box" data-id="' + m.id + '">Box score ›</button>'
    : `<button class="btn sm" data-act="box" data-id="${m.id}">Enter score</button><button class="btn sm" data-act="sim-match" data-id="${m.id}">Sim</button>`;
  return `<article class="gc ${cls}" style="--wc:${wc};--ec:${EVENT_COLORS[comp.type]}" data-act="box" data-id="${m.id}" tabindex="0">
    <div class="gc-top">${showEvent ? eventBadge(comp) : ''}<span class="gc-stage">${esc(m.stage)}</span>${r ? `<span class="badge ${r.simulated ? 'sim' : 'manual'}">${r.simulated ? 'SIM' : 'ENTERED'}</span>` : ''}</div>
    <div class="gc-match">${side(m.away, aw, r && !aw)}<div class="gc-mid">${mid}</div>${side(m.home, r && !aw, r && aw)}</div>
    ${lines}
    <div class="gc-meta"><span class="venue">${venueText(m)}</span><span class="acts">${acts}</span></div>
  </article>`;
}

export function miniScore(comp, m) {
  const r = m.result;
  const aw = r.away > r.home;
  const row = (code, runs, win) => `<div class="ms-row ${win ? 'is-win' : ''}">${flag(code, 20)}<span class="ms-abbr">${esc(code)}</span><span class="ms-r">${runs}</span></div>`;
  return `<button class="mini" data-act="box" data-id="${m.id}">${row(m.away, r.away, aw)}${row(m.home, r.home, !aw)}<span class="ms-when">${dayLabel(comp.year, m.day, { weekday: false })} · ${esc(EVENT_LABEL[comp.type] === 'Confed' ? comp.short : EVENT_LABEL[comp.type])}</span></button>`;
}

// ---------- bracket ----------
export function bracket(comp) {
  if (!comp.koRounds.length) return '';
  const size = comp.koRounds[0].length * 2;
  const rounds = comp.koRounds.map(ids => ids.map(id => comp.matches.find(x => x.id === id)));
  // Rounds not yet created show as placeholders.
  const planned = [];
  for (let n = size; n >= 2; n /= 2) planned.push(n);
  const col = (ms, n, i) => {
    const day = comp.koStart + i;
    const name = n === 2 ? 'Final' : n === 4 ? 'Semifinals' : n === 8 ? 'Quarterfinals' : `Round of ${n}`;
    const games = ms
      ? ms.map(m => bgame(comp, m)).join('')
      : Array.from({ length: n / 2 }, () => `<div class="bgame" style="cursor:default;border-style:dashed"><div class="bg-head"><span>TBD</span></div><div class="bg-row"><span class="muted">—</span></div><div class="bg-row"><span class="muted">—</span></div></div>`).join('');
    return `<div class="round"><h3>${name} <span class="muted">· ${dayLabel(comp.year, day)}</span></h3><div class="round-games">${games}</div></div>`;
  };
  return `<div class="bracket">${planned.map((n, i) => col(rounds[i], n, i)).join('')}</div>`;
}

function bgame(comp, m) {
  const r = m.result;
  const w = r ? winnerOf(m) : null;
  const row = code => {
    const isW = w === code;
    const tc = isW ? teamColors(code) : null;
    const runs = r ? (code === m.away ? r.away : r.home) : '';
    const seed = comp.seeds ? comp.seeds.indexOf(code) + 1 : 0;
    return `<div class="bg-row ${isW ? 'win-tint' : r ? 'loser' : ''}" ${tc ? `style="--tint:${tc.main};--tint-fg:${tc.fg}"` : ''}>
      <span class="team">${flag(code, 18)}${seed ? `<span class="trank">(${seed})</span>` : ''}<a class="team-link" href="#nation-${code}" data-stop>${esc(L.nations[code].name)}</a></span><span class="bg-r">${runs}</span></div>`;
  };
  return `<div class="bgame" data-act="box" data-id="${m.id}"><div class="bg-head"><span>${esc(m.stage)}</span><span>${r ? `<span class="badge final">${statusText(r).split(' ·')[0]}</span>` : dayLabel(comp.year, m.day, { weekday: false })}</span></div>${row(m.away)}${row(m.home)}</div>`;
}

// ---------- rating bars ----------
export function ratingBars(n) {
  const { main } = teamColors(n.code);
  const start = n.ratingStart || n.rating;
  const bar = (label, v, s) => {
    const d = v - s;
    return `<div class="rbar"><span class="rl">${label}</span><div class="rtrack"><div style="width:${v}%;background:${main}"></div><span class="rpre" style="left:${s}%"></span></div><span class="rv">${v}</span><span class="rd ${d > 0 ? 'good' : d < 0 ? 'bad' : 'muted'}">${d ? (d > 0 ? '+' : '') + d : ''}</span></div>`;
  };
  const ovrS = Math.round(0.35 * start.off + 0.45 * start.pit + 0.2 * start.def);
  return bar('OFF', n.rating.off, start.off) + bar('PIT', n.rating.pit, start.pit) + bar('DEF', n.rating.def, start.def) + bar('OVR', overall(n), ovrS);
}

// ---------- rank chart ----------
/** series: [{code, color, points:[rank|null per x]}], labels: x labels */
export function rankChart(series, labels, { maxRank = null, w = 900, h = 240 } = {}) {
  if (labels.length < 2) return '<p class="muted">The ranking history builds up as tournaments finish.</p>';
  const W = w, H = h, PL = 34, PR = 14, PT = 12, PB = 28;
  const all = series.flatMap(s => s.points).filter(v => v != null);
  const mx = maxRank || Math.max(10, ...all);
  const x = i => PL + (i * (W - PL - PR)) / (labels.length - 1);
  const y = r => PT + ((r - 1) * (H - PT - PB)) / Math.max(1, mx - 1);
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

// ---------- dates ----------
export function dateBlock(year, day, color) {
  const d = dayDate(year, day);
  return `<div class="ts-date" style="--tc:${color}"><span>${d.wd}</span><b>${d.mon} ${d.dom}</b></div>`;
}
