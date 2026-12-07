import {
  simulate, advanceYear, yearComplete, yearCompetitions, currentCompetition, findCompetition, findMatch,
  ensureStarted, simMatch, overall, addFriendly, friendlyComp, addConfed, removeConfed, addNation,
  isConfedYear, isWorldCupYear, isOlympicYear,
} from './engine/league.js';
import { recordResult, clearResult, isLocked, groupStandings, nextRound, getMatch } from './engine/tournament.js';
import { manualResult } from './engine/sim.js';
import { rankingTable, refreshAllPoints, BONUS_WEIGHTS } from './engine/rankings.js';
import { loadLeague, saveLeague, newLeague, exportLeague, importLeague } from './storage.js';

let L = loadLeague() || newLeague();
const app = document.getElementById('app');

// ---------- helpers ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const N = code => L.nations[code];
const fmt = (x, d = 0) => (x ?? 0).toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });
const signed = x => (x > 0 ? '+' : '') + fmt(x, 2);
const confed = id => L.confeds.find(c => c.id === id);
const confedShort = id => confed(id)?.short || id;

function nat(code, { link = true, full = false } = {}) {
  const n = N(code);
  if (!n) return esc(code);
  const label = `<span class="flag">${n.flag}</span> ${full ? esc(n.name) : `<span title="${esc(n.name)}">${esc(n.code)}</span>`}`;
  const managed = L.settings.managed.includes(code) ? '<span class="managed" title="Managed nation">★</span>' : '';
  return link ? `<a class="nat" href="#nation-${code}">${label}</a>${managed}` : label + managed;
}

function toast(msg, kind = 'ok') {
  const t = document.createElement('div');
  t.className = `toast ${kind}`;
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3200);
}

function commit() {
  if (!saveLeague(L)) toast('Could not autosave (browser storage full?). Export your save.', 'err');
  render();
}

function compTypeLabel(t) {
  return { nationsleague: 'Nations League', challenger: 'Challenger Cup', confed: 'Confederation Championship', worldcup: 'World Cup', olympics: 'Olympics', friendly: 'Friendly' }[t] || t;
}

function statusBadge(c) {
  return `<span class="badge ${c.status}">${{ scheduled: 'Upcoming', active: 'In progress', done: 'Complete' }[c.status]}</span>`;
}

function rankChangeMap() {
  // Compare current ranks to the previous snapshot.
  const hist = L.rankHistory;
  if (hist.length < 2) return {};
  const prev = hist[hist.length - 2].points;
  const prevRank = {};
  Object.keys(prev).sort((a, b) => prev[b] - prev[a]).forEach((c, i) => (prevRank[c] = i + 1));
  const out = {};
  rankingTable(L).forEach((n, i) => (out[n.code] = prevRank[n.code] ? prevRank[n.code] - (i + 1) : 0));
  return out;
}

// ---------- match rows ----------
function scoreCell(m) {
  const r = m.result;
  const aw = r.away > r.home;
  const tag = r.extra ? ` <span class="tag">F/${r.innings}</span>` : r.runRule ? ` <span class="tag">F/${r.innings} RR</span>` : '';
  return `<a href="#match-${m.id}" class="score"><b class="${aw ? 'win' : ''}">${r.away}</b>–<b class="${aw ? '' : 'win'}">${r.home}</b></a>${tag}${r.simulated ? '' : ' <span class="tag manual" title="Entered manually">M</span>'}`;
}

function matchRow(comp, m) {
  const locked = isLocked(comp, m);
  let mid;
  if (m.result) {
    mid = `<td class="c">${scoreCell(m)}</td>`;
  } else {
    mid = `<td class="c entry">
      <input type="number" min="0" inputmode="numeric" id="a-${m.id}" aria-label="${esc(N(m.away)?.name)} runs">
      <span>–</span>
      <input type="number" min="0" inputmode="numeric" id="h-${m.id}" aria-label="${esc(N(m.home)?.name)} runs">
      <input type="number" min="1" class="inn" placeholder="7" id="i-${m.id}" title="Innings (blank = 7)" aria-label="Innings">
    </td>`;
  }
  const pts = m.points ? `<span class="pts ${m.points.away >= 0 ? 'up' : 'down'}">${signed(m.points.away)}</span> / <span class="pts ${m.points.home >= 0 ? 'up' : 'down'}">${signed(m.points.home)}</span>` : '';
  const actions = m.result
    ? (locked ? '' : `<button class="ghost sm" data-act="clear" data-id="${m.id}" title="Clear result to re-enter it">Edit</button>`)
    : `<button class="sm" data-act="save-score" data-id="${m.id}">Save</button><button class="ghost sm" data-act="sim-match" data-id="${m.id}">Sim</button>`;
  return `<tr class="${m.result ? 'played' : ''}">
    <td class="stage">${esc(m.stage)}${m.neutral ? '' : ' <span class="tag" title="Host nation at home">H</span>'}</td>
    <td class="r">${nat(m.away)}</td>${mid}<td>${nat(m.home)}</td>
    <td class="ptscol">${pts}</td><td class="act">${actions}</td></tr>`;
}

function matchTable(comp, matches) {
  if (!matches.length) return '<p class="muted">No games.</p>';
  return `<table class="matches"><thead><tr><th>Stage</th><th class="r">Away</th><th class="c">Score</th><th>Home</th><th>Rank pts</th><th></th></tr></thead>
  <tbody>${matches.map(m => matchRow(comp, m)).join('')}</tbody></table>`;
}

// ---------- views ----------
function viewDashboard() {
  const comps = yearCompetitions(L);
  const cur = currentCompetition(L);
  if (cur) ensureStarted(L, cur);
  const round = cur ? nextRound(cur) : [];
  const done = yearComplete(L);
  const top = rankingTable(L).slice(0, 10);
  const chg = rankChangeMap();
  const majorNext = isConfedYear(L.year)
    ? (isWorldCupYear(L.year + 1) ? `${L.year + 1} World Cup` : isOlympicYear(L.year + 1) ? `${L.year + 1} Olympics` : null)
    : null;
  return `
  <section class="hero">
    <div><h1>${L.year} Season</h1>
    <p class="muted">${isConfedYear(L.year) ? `Confederation Championship year${majorNext ? ` — qualifying for the <b>${majorNext}</b>` : ''}` : isWorldCupYear(L.year) ? 'World Cup year' : isOlympicYear(L.year) ? 'Olympic year' : ''}</p></div>
    <div class="simbar">
      ${done
        ? `<button class="primary" data-act="advance">Advance to ${L.year + 1} ▶</button>`
        : `<button data-act="sim" data-scope="game">Sim game</button>
           <button data-act="sim" data-scope="round">Sim round</button>
           <button data-act="sim" data-scope="comp">Sim competition</button>
           <button class="primary" data-act="sim" data-scope="year">Sim to end of ${L.year}</button>`}
    </div>
  </section>
  <div class="grid2">
    <section class="card">
      <h2>${L.year} Calendar</h2>
      <ol class="calendar">${comps.map(c => `<li class="${c === cur ? 'current' : ''}">
        <a href="#comp-${c.id}">${esc(c.name)}</a> ${statusBadge(c)}
        ${c.host ? `<span class="muted">Host: ${nat(c.host, { link: false })}</span>` : ''}
        ${c.status === 'done' ? `<span class="champ">🏆 ${nat(c.placements[0])}</span>` : ''}
      </li>`).join('')}</ol>
      ${cur ? `<h3>Up next — <a href="#comp-${cur.id}">${esc(cur.name)}</a>, ${esc(round[0]?.stage.startsWith('Group') ? `round ${round[0].round}` : round[0]?.stage || '')}</h3>
        ${matchTable(cur, round)}` : `<p class="done-msg">All ${L.year} competitions are complete. Advance when you're ready — Nations League promotion/relegation and team development happen at year end.</p>`}
      ${friendliesBlock()}
    </section>
    <section class="card">
      <h2>World Ranking <a class="small" href="#rankings">full table →</a></h2>
      <table class="rank"><tbody>${top.map((n, i) => `<tr><td class="num">${i + 1}</td><td>${moveArrow(chg[n.code])}</td><td>${nat(n.code, { full: true })}</td><td class="num">${fmt(n.points, 2)}</td></tr>`).join('')}</tbody></table>
      <h2>News</h2>
      <ul class="news">${L.log.slice(0, 12).map(e => `<li><span class="muted">${e.year}</span> ${esc(e.text)}</li>`).join('') || '<li class="muted">The WFF era begins in 2021.</li>'}</ul>
    </section>
  </div>`;
}

function nationOptions(selected) {
  return rankingTable(L).slice().sort((a, b) => a.name.localeCompare(b.name))
    .map(n => `<option value="${n.code}" ${n.code === selected ? 'selected' : ''}>${n.flag} ${esc(n.name)}</option>`).join('');
}

function friendliesBlock() {
  const fc = L.competitions.find(c => c.id === `${L.year}-FR`);
  return `<details class="friendlies" ${fc?.matches.some(m => !m.result) ? 'open' : ''}><summary>Friendlies (${fc ? fc.matches.length : 0})</summary>
    <div class="row">
      <select id="fr-away">${nationOptions('JPN')}</select> at
      <select id="fr-home">${nationOptions('USA')}</select>
      <label><input type="checkbox" id="fr-neutral"> neutral site</label>
      <button class="sm" data-act="add-friendly">Schedule friendly</button>
    </div>
    ${fc ? matchTable(fc, fc.matches.slice().reverse()) : ''}
  </details>`;
}

function moveArrow(d) {
  if (!d) return '<span class="mv">–</span>';
  return d > 0 ? `<span class="mv up">▲${d}</span>` : `<span class="mv down">▼${-d}</span>`;
}

function viewCompetition(id) {
  const c = findCompetition(L, id);
  if (!c) return '<p>Competition not found.</p>';
  ensureStarted(L, c);
  const key = c.type === 'worldcup' ? `WC${c.year}` : c.type === 'olympics' ? `OG${c.year}` : null;
  const notes = key ? L.qualificationNotes?.[key] || {} : {};
  const groups = c.groups.map((g, gi) => {
    const t = groupStandings(L, c, gi);
    return `<div class="group card"><h3>${esc(g.name)}</h3><table class="standings"><thead><tr><th></th><th>Nation</th><th>W</th><th>L</th><th>PCT</th><th>RF</th><th>RA</th><th>RD</th></tr></thead><tbody>
      ${t.map(r => `<tr><td class="num">${r.pos}</td><td>${nat(r.code, { full: true })}</td><td>${r.w}</td><td>${r.l}</td><td>${r.pct.toFixed(3).replace(/^0/, '')}</td><td>${r.rf}</td><td>${r.ra}</td><td>${r.rd > 0 ? '+' : ''}${r.rd}</td></tr>`).join('')}
    </tbody></table></div>`;
  }).join('');
  const bracket = c.koRounds.length ? `<section class="card"><h2>Knockout stage</h2><div class="bracket">${c.koRounds.map(ids => `<div class="kocol">${ids.map(mid => {
    const m = getMatch(c, mid);
    const aw = m.result && m.result.away > m.result.home;
    const hw = m.result && !aw;
    return `<div class="kobox"><div class="ks">${esc(m.stage)}</div>
      <div class="${aw ? 'win' : ''}">${nat(m.away)} <b>${m.result ? m.result.away : ''}</b></div>
      <div class="${hw ? 'win' : ''}">${nat(m.home)} <b>${m.result ? m.result.home : ''}</b></div></div>`;
  }).join('')}</div>`).join('')}</div></section>` : '';
  const rounds = {};
  c.matches.forEach(m => (rounds[m.round] = rounds[m.round] || []).push(m));
  const pending = c.status !== 'done';
  const place = c.status === 'done' ? `<section class="card"><h2>Final standings</h2><table class="rank"><thead><tr><th>#</th><th>Nation</th><th>Bonus pts</th>${c.qualifiesFor ? '<th></th>' : ''}</tr></thead><tbody>
    ${c.placements.map((code, i) => `<tr><td class="num">${i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1}</td><td>${nat(code, { full: true })}</td><td class="num">${c.bonus[code] ? '+' + c.bonus[code] : ''}</td>${c.qualifiesFor ? `<td>${qualifiedTag(c, code)}</td>` : ''}</tr>`).join('')}
  </tbody></table></section>` : '';
  return `
  <section class="hero"><div><p class="muted">${compTypeLabel(c.type)}${c.confed ? ' · ' + esc(confed(c.confed)?.name || c.confed) : ''}</p>
    <h1>${esc(c.name)}</h1>
    <p class="muted">${c.entrants.length} teams · ${c.format.groups ? `${c.format.groups} group${c.format.groups > 1 ? 's' : ''} → ` : ''}${c.format.koSize ? `${c.format.koSize}-team knockout` : 'round robin'}${c.host ? ` · Host ${nat(c.host, { full: true })}` : ''}${c.qualifiesFor ? ` · Qualifies for ${esc(c.qualifiesFor.startsWith('WC') ? 'World Cup ' : 'Olympics ')}${c.qualifiesFor.slice(2)}` : ''}</p></div>
    ${pending && c.type !== 'friendly' ? `<div class="simbar">
      <button data-act="sim" data-scope="game" data-comp="${c.id}">Sim game</button>
      <button data-act="sim" data-scope="round" data-comp="${c.id}">Sim round</button>
      <button class="primary" data-act="sim" data-scope="comp" data-comp="${c.id}">Sim rest of event</button></div>` : statusBadge(c)}
  </section>
  ${Object.keys(notes).length ? `<section class="card"><h2>Qualified teams</h2><div class="chips">${c.entrants.map(code => `<span class="chip">${nat(code)} <span class="muted">${esc(notes[code] || '')}</span></span>`).join('')}</div></section>` : ''}
  ${place}
  ${groups ? `<div class="groups">${groups}</div>` : ''}
  ${bracket}
  <section class="card"><h2>Schedule & results</h2>
    ${Object.entries(rounds).map(([r, ms]) => `<h3>${ms[0].ko ? esc(ms.map(m => m.stage).filter((v, i, a) => a.indexOf(v) === i).join(' / ')) : `Round ${r}`}</h3>${matchTable(c, ms)}`).join('')}
  </section>`;
}

function qualifiedTag(c, code) {
  const target = L.competitions.find(x => (x.type === 'worldcup' || x.type === 'olympics') && `${x.type === 'worldcup' ? 'WC' : 'OG'}${x.year}` === c.qualifiesFor);
  if (target) return target.entrants.includes(code) ? '<span class="badge done">Qualified</span>' : '';
  const slots = (c.qualifiesFor.startsWith('WC') ? L.settings.worldCupSlots : L.settings.olympicSlots)[c.confed] || 0;
  const host = L.hosts[c.qualifiesFor];
  if (code === host) return '<span class="badge done">Host</span>';
  const order = c.placements.filter(x => x !== host);
  return order.indexOf(code) < slots ? '<span class="badge done">Qualifies</span>' : '';
}

function viewRankings(q) {
  const cf = q.get('confed');
  const list = rankingTable(L, cf || null);
  const world = {};
  rankingTable(L).forEach((n, i) => (world[n.code] = i + 1));
  const chg = rankChangeMap();
  return `<section class="hero"><div><h1>WFF World Ranking</h1>
    <p class="muted">Points = match points (Elo: <code>P + I×(W−We)</code>, score-weighted) + tournament bonus points (100% for this year and last, then 50%, 25%).</p></div></section>
  <div class="tabs"><a href="#rankings" class="${!cf ? 'on' : ''}">World</a>${L.confeds.map(c => `<a href="#rankings-${c.id}" class="${cf === c.id ? 'on' : ''}">${esc(c.short)}</a>`).join('')}</div>
  <section class="card"><table class="rank full"><thead><tr><th>#</th>${cf ? '<th>World</th>' : ''}<th></th><th>Nation</th><th>Confed</th><th class="num">Match pts</th><th class="num">Bonus</th><th class="num">Total</th><th class="num">OVR</th></tr></thead><tbody>
  ${list.map((n, i) => `<tr><td class="num">${i + 1}</td>${cf ? `<td class="num muted">${world[n.code]}</td>` : ''}<td>${moveArrow(chg[n.code])}</td><td>${nat(n.code, { full: true })}</td><td>${esc(confedShort(n.confed))}</td><td class="num">${fmt(n.elo, 2)}</td><td class="num">${fmt(n.points - n.elo, 2)}</td><td class="num"><b>${fmt(n.points, 2)}</b></td><td class="num">${overall(n)}</td></tr>`).join('')}
  </tbody></table></section>`;
}

function viewNations() {
  const list = Object.values(L.nations).sort((a, b) => a.confed.localeCompare(b.confed) || b.points - a.points);
  return `<section class="hero"><div><h1>Nations</h1><p class="muted">Click a nation to edit ratings, switch confederation or mark it as managed (bulk sims pause at its games so you can enter results).</p></div></section>
  ${L.confeds.map(cf => `<section class="card"><h2>${esc(cf.name)} <span class="muted">(${esc(cf.short)})</span></h2>
    <table class="rank full"><thead><tr><th>Nation</th><th class="num">OFF</th><th class="num">PIT</th><th class="num">DEF</th><th class="num">OVR</th><th class="num">Points</th></tr></thead><tbody>
    ${list.filter(n => n.confed === cf.id).map(n => `<tr><td>${nat(n.code, { full: true })}</td><td class="num">${n.rating.off}</td><td class="num">${n.rating.pit}</td><td class="num">${n.rating.def}</td><td class="num"><b>${overall(n)}</b></td><td class="num">${fmt(n.points, 0)}</td></tr>`).join('')}
    </tbody></table></section>`).join('')}
  <section class="card"><h2>Add a nation</h2><div class="row">
    <input id="nn-code" placeholder="Code (e.g. JAM)" maxlength="3" size="6">
    <input id="nn-name" placeholder="Name">
    <input id="nn-iso" placeholder="ISO2 for flag (JM)" maxlength="2" size="8">
    <select id="nn-confed">${L.confeds.map(c => `<option value="${c.id}">${esc(c.short)}</option>`).join('')}</select>
    <input id="nn-ovr" type="number" placeholder="Rating 40" size="6">
    <button data-act="add-nation">Add</button></div></section>`;
}

function rankingSeries(code) {
  return L.rankHistory.map(h => {
    const sorted = Object.keys(h.points).sort((a, b) => h.points[b] - h.points[a]);
    return { label: h.label, pts: h.points[code], rank: sorted.indexOf(code) + 1 };
  }).filter(p => p.pts !== undefined);
}

function lineChart(series) {
  if (series.length < 2) return '<p class="muted">Ranking history builds up as tournaments finish.</p>';
  const W = 640, H = 180, P = 32;
  const ranks = series.map(s => s.rank);
  const maxR = Math.max(...ranks, 10);
  const x = i => P + (i * (W - 2 * P)) / (series.length - 1);
  const y = r => P / 2 + ((r - 1) * (H - P)) / (maxR - 1);
  const pts = series.map((s, i) => `${x(i).toFixed(1)},${y(s.rank).toFixed(1)}`).join(' ');
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="World ranking over time">
    <line x1="${P}" y1="${y(1)}" x2="${W - P}" y2="${y(1)}" class="gridl"/>
    <text x="4" y="${y(1) + 4}" class="axis">#1</text><text x="4" y="${y(maxR) + 4}" class="axis">#${maxR}</text>
    <polyline points="${pts}" class="line"/>
    ${series.map((s, i) => `<circle cx="${x(i)}" cy="${y(s.rank)}" r="3" class="dot"><title>${esc(s.label)}: #${s.rank} (${fmt(s.pts, 0)} pts)</title></circle>`).join('')}
  </svg>`;
}

function viewNation(code) {
  const n = N(code);
  if (!n) return '<p>Nation not found.</p>';
  const rank = rankingTable(L).findIndex(x => x.code === code) + 1;
  const honours = L.competitions.filter(c => c.status === 'done' && c.type !== 'friendly' && c.placements.slice(0, 3).includes(code))
    .map(c => ({ c, p: c.placements.indexOf(code) }));
  const games = [];
  for (const c of L.competitions) for (const m of c.matches) if (m.result && (m.away === code || m.home === code)) games.push({ c, m });
  const recent = games.slice(-15).reverse();
  let w = 0;
  games.forEach(({ m }) => { const mine = m.away === code ? m.result.away : m.result.home; const opp = m.away === code ? m.result.home : m.result.away; if (mine > opp) w++; });
  const managed = L.settings.managed.includes(code);
  return `<section class="hero"><div><p class="muted">${esc(confed(n.confed)?.name || n.confed)}</p><h1><span class="flag big">${n.flag}</span> ${esc(n.name)}</h1>
    <p class="muted">World #${rank} · ${fmt(n.points, 2)} pts · OVR ${overall(n)} · All-time ${w}-${games.length - w}</p></div>
    <button class="${managed ? 'primary' : ''}" data-act="toggle-managed" data-code="${code}">${managed ? '★ Managed' : '☆ Manage this nation'}</button></section>
  <div class="grid2">
    <section class="card"><h2>Ranking history</h2>${lineChart(rankingSeries(code))}
      <h2>Bonus points</h2>${n.bonuses.length ? `<ul class="news">${n.bonuses.map(b => `<li>${esc(findCompetition(L, b.comp)?.name || b.comp)}: +${b.pts} <span class="muted">(counts ${Math.round((BONUS_WEIGHTS[L.year - b.year] || 0) * 100)}%)</span></li>`).join('')}</ul>` : '<p class="muted">None active.</p>'}
      <h2>Honours</h2>${honours.length ? `<ul class="news">${honours.map(({ c, p }) => `<li>${['🥇', '🥈', '🥉'][p]} <a href="#comp-${c.id}">${esc(c.name)}</a></li>`).join('')}</ul>` : '<p class="muted">No podiums yet.</p>'}
    </section>
    <section class="card"><h2>Edit nation</h2>
      <div class="form">
        <label>Name <input id="ed-name" value="${esc(n.name)}"></label>
        <label>Flag <input id="ed-flag" value="${esc(n.flag)}" size="4"></label>
        <label>Confederation <select id="ed-confed">${L.confeds.map(c => `<option value="${c.id}" ${c.id === n.confed ? 'selected' : ''}>${esc(c.short)}</option>`).join('')}</select></label>
        <label>Offense <input id="ed-off" type="number" min="10" max="99" value="${n.rating.off}"></label>
        <label>Pitching <input id="ed-pit" type="number" min="10" max="99" value="${n.rating.pit}"></label>
        <label>Defense <input id="ed-def" type="number" min="10" max="99" value="${n.rating.def}"></label>
        <label>Potential <input id="ed-pot" type="number" min="10" max="99" value="${Math.round(n.potential)}"></label>
        <label>Match points <input id="ed-elo" type="number" step="0.01" value="${n.elo}"></label>
        <button class="primary" data-act="save-nation" data-code="${code}">Save changes</button>
      </div>
      <p class="muted small">Ratings drift each off-season toward Potential. Changing confederation takes effect from the next calendar year.</p>
    </section>
  </div>
  <section class="card"><h2>Recent games</h2><table class="matches"><tbody>
    ${recent.map(({ c, m }) => `<tr><td class="muted">${c.year}</td><td><a href="#comp-${c.id}">${esc(c.short)}</a> · ${esc(m.stage)}</td><td class="r">${nat(m.away)}</td><td class="c">${scoreCell(m)}</td><td>${nat(m.home)}</td><td class="ptscol">${m.points ? signed(m.away === code ? m.points.away : m.points.home) : ''}</td></tr>`).join('') || '<tr><td class="muted">No games yet.</td></tr>'}
  </tbody></table></section>`;
}

function viewMatch(id) {
  const f = findMatch(L, id);
  if (!f) return '<p>Match not found.</p>';
  const { comp: c, match: m } = f;
  const r = m.result;
  if (!r) return `<section class="card"><h1>${nat(m.away, { full: true })} at ${nat(m.home, { full: true })}</h1><p class="muted">Not played yet.</p><table class="matches">${matchRow(c, m)}</table></section>`;
  const inns = Math.max(r.innings, 7);
  const cells = side => Array.from({ length: inns }, (_, i) => `<td>${r.line ? (r.line[side][i] ?? '') : ''}</td>`).join('');
  return `<section class="hero"><div><p class="muted"><a href="#comp-${c.id}">${esc(c.name)}</a> · ${esc(m.stage)}${m.neutral ? '' : ` · at ${esc(N(m.home).name)}`}</p>
    <h1>${nat(m.away, { full: true })} ${r.away} – ${r.home} ${nat(m.home, { full: true })}</h1>
    <p class="muted">${r.extra ? `Final/${r.innings} (international tiebreaker)` : r.runRule ? `Final/${r.innings} (run-ahead rule)` : 'Final'} · ${r.simulated ? 'Simulated' : 'Entered manually'}</p></div></section>
  <section class="card"><table class="linescore"><thead><tr><th></th>${Array.from({ length: inns }, (_, i) => `<th>${i + 1}</th>`).join('')}<th>R</th><th>H</th><th>E</th></tr></thead><tbody>
    <tr><td>${nat(m.away)}</td>${cells('away')}<td><b>${r.away}</b></td><td>${r.hits?.away ?? '–'}</td><td>${r.errors?.away ?? '–'}</td></tr>
    <tr><td>${nat(m.home)}</td>${cells('home')}<td><b>${r.home}</b></td><td>${r.hits?.home ?? '–'}</td><td>${r.errors?.home ?? '–'}</td></tr>
  </tbody></table>
  ${m.points ? `<p>Ranking points: ${esc(m.away)} <b>${signed(m.points.away)}</b>, ${esc(m.home)} <b>${signed(m.points.home)}</b></p>` : ''}
  ${!isLocked(c, m) ? `<button class="ghost" data-act="clear" data-id="${m.id}">Clear & re-enter result</button>` : ''}</section>`;
}

function viewHistory(q) {
  const years = [...new Set(L.competitions.map(c => c.year))].sort((a, b) => b - a);
  const medals = {};
  const bump = (code, i) => { medals[code] = medals[code] || [0, 0, 0]; medals[code][i]++; };
  L.competitions.filter(c => c.status === 'done' && (c.type === 'worldcup' || c.type === 'olympics')).forEach(c => c.placements.slice(0, 3).forEach(bump));
  const medalRows = Object.entries(medals).sort((a, b) => b[1][0] - a[1][0] || b[1][1] - a[1][1] || b[1][2] - a[1][2]);
  return `<section class="hero"><div><h1>History</h1><p class="muted">Every competition since 2021.</p></div></section>
  <div class="grid2"><section class="card"><h2>Results by year</h2>
    ${years.map(y => `<h3>${y}</h3><table class="rank"><tbody>${L.competitions.filter(c => c.year === y && c.type !== 'friendly').map(c => `<tr><td><a href="#comp-${c.id}">${esc(c.name)}</a></td><td>${c.status === 'done' ? `🏆 ${nat(c.placements[0], { full: true })}` : statusBadge(c)}</td><td class="muted">${c.status === 'done' ? `runner-up ${nat(c.placements[1])}` : ''}</td></tr>`).join('')}</tbody></table>`).join('')}
  </section>
  <section class="card"><h2>World Cup + Olympic medal table</h2>
    ${medalRows.length ? `<table class="rank"><thead><tr><th>Nation</th><th>🥇</th><th>🥈</th><th>🥉</th></tr></thead><tbody>${medalRows.map(([c, m]) => `<tr><td>${nat(c, { full: true })}</td><td class="num">${m[0]}</td><td class="num">${m[1]}</td><td class="num">${m[2]}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">No World Cup or Olympics completed yet.</p>'}
    <h2>Upcoming hosts</h2><ul class="news">${Object.entries(L.hosts).sort().map(([k, c]) => `<li>${k.startsWith('WC') ? 'World Cup' : 'Olympics'} ${k.slice(2)}: ${nat(c, { full: true })}</li>`).join('')}</ul>
  </section></div>`;
}

function viewSettings() {
  const s = L.settings;
  const types = ['olympics', 'worldcup', 'confed', 'nationsleague', 'challenger', 'friendly'];
  const slotTotal = o => Object.values(o).reduce((a, b) => a + (+b || 0), 0);
  return `<section class="hero"><div><h1>Settings</h1><p class="muted">Changes apply to competitions that haven't started yet.</p></div></section>
  <div class="grid2">
  <section class="card"><h2>Confederations</h2>
    <table class="rank"><thead><tr><th>ID</th><th>Name</th><th>Short</th><th>Nations</th><th>WC slots</th><th>Olympic slots</th><th></th></tr></thead><tbody>
    ${L.confeds.map(c => `<tr><td><b>${esc(c.id)}</b></td>
      <td><input data-cf="${c.id}" data-field="name" value="${esc(c.name)}" size="22"></td>
      <td><input data-cf="${c.id}" data-field="short" value="${esc(c.short)}" size="5" style="width:5em"></td>
      <td class="num">${Object.values(L.nations).filter(n => n.confed === c.id).length}</td>
      <td><input type="number" min="0" data-slot="worldCupSlots" data-cfid="${c.id}" value="${s.worldCupSlots[c.id] || 0}" size="3"></td>
      <td><input type="number" min="0" data-slot="olympicSlots" data-cfid="${c.id}" value="${s.olympicSlots[c.id] || 0}" size="3"></td>
      <td><button class="ghost sm" data-act="remove-confed" data-id="${c.id}">Remove</button></td></tr>`).join('')}
    </tbody></table>
    <p class="muted small">World Cup: ${s.worldCupSize} teams = host + ${slotTotal(s.worldCupSlots)} confed slots + ${Math.max(0, s.worldCupSize - 1 - slotTotal(s.worldCupSlots))} ranking wildcard(s). Olympics: ${s.olympicsSize} teams = host + ${slotTotal(s.olympicSlots)} + ${Math.max(0, s.olympicsSize - 1 - slotTotal(s.olympicSlots))} wildcard(s).</p>
    <h3>Add a confederation</h3>
    <div class="row"><input id="cf-id" placeholder="ID (e.g. SA)" size="5"><input id="cf-name" placeholder="Name (e.g. South American Fastpitch Confederation)"><input id="cf-short" placeholder="Short (e.g. SAFC)" size="7"><button data-act="add-confed">Add</button></div>
    <p class="muted small">To split Pan America: add the new confederation, then move nations to it from each nation's page, then set its qualification slots.</p>
    <button class="primary" data-act="save-settings">Save confederation & slot changes</button>
  </section>
  <section class="card"><h2>Ranking formula</h2>
    <table class="rank"><thead><tr><th>Competition</th><th>Importance (group)</th><th>Importance (KO)</th><th>Bonus by place (1st, 2nd, …)</th></tr></thead><tbody>
    ${types.map(t => `<tr><td>${compTypeLabel(t)}</td>
      <td><input type="number" data-imp="${t}" data-k="group" value="${s.importance[t].group}" size="3"></td>
      <td><input type="number" data-imp="${t}" data-k="ko" value="${s.importance[t].ko}" size="3"></td>
      <td><input data-bonus="${t}" value="${(s.bonus[t] || []).join(', ')}"></td></tr>`).join('')}
    </tbody></table>
    <label class="check"><input type="checkbox" id="st-noloss" ${s.noLossInKnockouts ? 'checked' : ''}> Knockout losers at final tournaments don't lose points (FIFA rule)</label>
    <label class="check"><input type="checkbox" id="st-pause" ${s.pauseOnManaged ? 'checked' : ''}> Bulk sims stop at managed nations' games (${s.managed.length ? s.managed.map(c => esc(c)).join(', ') : 'none yet'})</label>
    <label class="check"><input type="checkbox" id="st-dev" ${s.yearlyDevelopment ? 'checked' : ''}> Nations develop/decline between seasons</label>
    <label>Nations League size <input type="number" id="st-nl" min="4" max="16" value="${s.nationsLeagueSize}"></label>
    <button class="primary" data-act="save-formula">Save formula settings</button>
  </section></div>
  <section class="card"><h2>Save file</h2><p class="muted">Your dynasty autosaves in this browser. Export a copy to back it up or move it to another device.</p>
    <div class="row"><button data-act="export">Export save</button>
    <label class="filebtn">Import save <input type="file" id="import-file" accept="application/json,.json"></label>
    <button data-act="copy-save">Copy save to clipboard</button>
    <button class="danger" data-act="new-dynasty">Start new dynasty (2021)</button></div>
    <details><summary class="muted">Paste a save instead</summary><textarea id="paste-save" rows="4" style="width:100%" placeholder="Paste save JSON here"></textarea><button data-act="paste-save">Load pasted save</button></details></section>`;
}

// ---------- router ----------
function render() {
  const h = decodeURIComponent(location.hash.slice(1));
  const route = (prefix) => (h.startsWith(prefix + '-') ? h.slice(prefix.length + 1) : null);
  const top = h.split('-')[0] || 'season';
  let html;
  try {
    if (route('comp')) html = viewCompetition(route('comp'));
    else if (route('nation')) html = viewNation(route('nation'));
    else if (route('match')) html = viewMatch(route('match'));
    else if (top === 'rankings') html = viewRankings(new URLSearchParams(route('rankings') ? `confed=${route('rankings')}` : ''));
    else if (top === 'nations') html = viewNations();
    else if (top === 'history') html = viewHistory();
    else if (top === 'options') html = viewSettings();
    else html = viewDashboard();
  } catch (e) {
    console.error(e);
    html = `<section class="card"><h2>Something went wrong</h2><pre>${esc(e.stack || e.message)}</pre></section>`;
  }
  const section = { comp: 'season', match: 'season', nation: 'nations' }[top] || top;
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + section));
  document.getElementById('yearpill').textContent = L.year;
  app.innerHTML = html;
}

// ---------- actions ----------
const val = id => document.getElementById(id)?.value;

const actions = {
  sim(el) {
    const res = simulate(L, el.dataset.scope, el.dataset.comp || null);
    if (res.stoppedAt) {
      const { match: m } = findMatch(L, res.stoppedAt);
      toast(`Paused: ${N(m.away).name} vs ${N(m.home).name} involves a managed nation. Enter the result or click Sim.`, 'warn');
      location.hash = `#comp-${res.stoppedAt.split('-').slice(0, -1).join('-')}`;
    } else if (!res.played) toast('Nothing left to simulate.');
    commit();
  },
  'sim-match'(el) {
    const { comp, match } = findMatch(L, el.dataset.id);
    simMatch(L, comp, match);
    commit();
  },
  'save-score'(el) {
    const id = el.dataset.id;
    const { comp, match } = findMatch(L, id);
    const a = val(`a-${id}`), h = val(`h-${id}`);
    if (a === '' || h === '') return toast('Enter both scores.', 'err');
    try {
      recordResult(L, comp, match, manualResult(a, h, val(`i-${id}`) || 7));
      commit();
    } catch (e) { toast(e.message, 'err'); }
  },
  clear(el) {
    const { comp, match } = findMatch(L, el.dataset.id);
    try { clearResult(L, comp, match); commit(); } catch (e) { toast(e.message, 'err'); }
  },
  advance() {
    try { advanceYear(L); toast(`Welcome to ${L.year}!`); location.hash = '#season'; commit(); } catch (e) { toast(e.message, 'err'); }
  },
  'add-friendly'() {
    try {
      addFriendly(L, val('fr-away'), val('fr-home'), document.getElementById('fr-neutral').checked);
      commit();
    } catch (e) { toast(e.message, 'err'); }
  },
  'toggle-managed'(el) {
    const c = el.dataset.code;
    const m = L.settings.managed;
    L.settings.managed = m.includes(c) ? m.filter(x => x !== c) : [...m, c];
    commit();
  },
  'save-nation'(el) {
    const n = N(el.dataset.code);
    const num = (id, lo, hi) => Math.max(lo, Math.min(hi, Math.round(+val(id))));
    n.name = val('ed-name').trim() || n.name;
    n.flag = val('ed-flag').trim() || n.flag;
    n.confed = val('ed-confed');
    n.rating = { off: num('ed-off', 10, 99), pit: num('ed-pit', 10, 99), def: num('ed-def', 10, 99) };
    n.potential = num('ed-pot', 10, 99);
    const elo = +val('ed-elo');
    if (Number.isFinite(elo)) n.elo = elo;
    refreshAllPoints(L);
    toast('Saved.');
    commit();
  },
  'add-nation'() {
    try {
      addNation(L, { code: val('nn-code'), name: val('nn-name'), iso2: val('nn-iso'), confed: val('nn-confed'), overall: val('nn-ovr') });
      toast('Nation added.');
      commit();
    } catch (e) { toast(e.message, 'err'); }
  },
  'add-confed'() {
    try { addConfed(L, { id: val('cf-id'), name: val('cf-name') || val('cf-id'), short: val('cf-short') }); commit(); } catch (e) { toast(e.message, 'err'); }
  },
  'remove-confed'(el) {
    try { removeConfed(L, el.dataset.id); commit(); } catch (e) { toast(e.message, 'err'); }
  },
  'save-settings'() {
    document.querySelectorAll('[data-cf]').forEach(i => {
      const c = confed(i.dataset.cf);
      if (c && i.value.trim()) c[i.dataset.field] = i.value.trim();
    });
    document.querySelectorAll('[data-slot]').forEach(i => (L.settings[i.dataset.slot][i.dataset.cfid] = Math.max(0, +i.value || 0)));
    toast('Saved.');
    commit();
  },
  'save-formula'() {
    document.querySelectorAll('[data-imp]').forEach(i => (L.settings.importance[i.dataset.imp][i.dataset.k] = Math.max(0, +i.value || 0)));
    document.querySelectorAll('[data-bonus]').forEach(i => (L.settings.bonus[i.dataset.bonus] = i.value.split(',').map(x => +x.trim()).filter(x => Number.isFinite(x) && x >= 0)));
    L.settings.noLossInKnockouts = document.getElementById('st-noloss').checked;
    L.settings.pauseOnManaged = document.getElementById('st-pause').checked;
    L.settings.yearlyDevelopment = document.getElementById('st-dev').checked;
    L.settings.nationsLeagueSize = Math.max(4, Math.min(16, +val('st-nl') || 12));
    toast('Saved. New values apply from the next game played.');
    commit();
  },
  export() { exportLeague(L); },
  async 'copy-save'() {
    try { await navigator.clipboard.writeText(JSON.stringify(L)); toast('Save copied to clipboard.'); }
    catch { toast('Clipboard blocked — use Export save instead.', 'err'); }
  },
  'paste-save'() {
    try {
      const l = JSON.parse(val('paste-save'));
      if (!l || !l.nations || !l.competitions) throw new Error('Not a WFF Dynasty save.');
      L = l; saveLeague(L); toast('Save loaded.'); location.hash = '#season'; render();
    } catch (e) { toast(e.message, 'err'); }
  },
  'new-dynasty'(el) {
    if (!el.dataset.armed) {
      el.dataset.armed = '1';
      el.textContent = 'Click again to replace your current dynasty';
      toast('This replaces your current save. Export or copy it first if you want to keep it.', 'warn');
      return;
    }
    L = newLeague();
    location.hash = '#season';
    commit();
  },
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const fn = actions[el.dataset.act];
  if (fn) {
    e.preventDefault();
    fn(el);
  }
});

// Enter in a score box saves it.
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !e.target.matches('.entry input')) return;
  const id = e.target.id.slice(2);
  actions['save-score']({ dataset: { id } });
});

document.addEventListener('change', e => {
  if (e.target.id !== 'import-file' || !e.target.files[0]) return;
  importLeague(e.target.files[0]).then(l => { L = l; toast('Save loaded.'); location.hash = '#season'; render(); }).catch(err => toast(err.message, 'err'));
});

window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });
render();
