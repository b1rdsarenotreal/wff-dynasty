import {
  simulate, advanceYear, findCompetition, findMatch, simMatch, addFriendly, addConfed, removeConfed, addNation,
  dayLabel, nextDay, yearComplete, currentEvents, drawDue, resolveEntrants, entrantsReady, refreshConfedQuals, isConfedYear, refreshLcq, refreshMajors, spreadIntoWindows, eventWindow, refreshCups, welcomeNation, setConfedHost, confedQualPlan, completeEntry, estimateMissingHE,
} from './engine/league.js?v=20261208230231';
import { recordResult, clearResult, isLocked, makeDraw, revealDraw, moveInDraw, resetDraw, setFormat, setBracket, swapInBracket, defaultBracket } from './engine/tournament.js?v=20261208230231';
import { manualResult, estimateHitsErrors } from './engine/sim.js?v=20261208230231';
import { refreshAllPoints, rankingTable } from './engine/rankings.js?v=20261208230231';
import { playedGames, teamView, ordinal } from './engine/records.js?v=20261208230231';
import { scheduleDay, formatTime, viewerZoneName } from './engine/time.js?v=20261208230231';
import { loadLeague, saveLeague, newLeague, exportLeague, importLeague, onSaveError } from './storage.js?v=20261208230231';
import { bindLeague, invalidateRanks, esc, flag, team, eventBadge, venueText, statusText, signed, worldRank, compLabel, oddsBar } from './ui.js?v=20261208230231';
import { youthRanking, setYouthHost } from './engine/youth.js?v=20261208230231';
import * as P from './pages.js?v=20261208230231';

let L = null; // loaded from IndexedDB at boot (bottom of this file)
const S = { viewYear: 2021, day: null, filter: 'all', rankConfed: '', nationConfed: '', search: '', membersView: 'cards', compTab: 'overview', release: null };
const app = document.getElementById('app');
const N = c => L.nations[c];

function bind() {
  bindLeague(L);
  P.bindViews(L, S);
}

// ---------- toast ----------
let toastT;
function toast(msg, kind = '') {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = `toast show ${kind}`;
  clearTimeout(toastT);
  toastT = setTimeout(() => (t.className = 'toast'), 3600);
}

function commit({ keepModal = false } = {}) {
  invalidateRanks();
  saveLeague(L);
  render();
  if (!keepModal && modalMatch && modal.open) openReport(modalMatch);
}

// ---------- router ----------
const NAV = [['home', 'Overview'], ['matches', 'Match Centre'], ['competitions', 'Competitions'], ['ranking', 'World Ranking'], ['members', 'Members'], ['confeds', 'Confederations'], ['honours', 'Honours'], ['records', 'Records'], ['office', 'Federation Office']];
let lastRoute = '';

function route() {
  const h = decodeURIComponent(location.hash.slice(1)) || 'home';
  if (h !== lastRoute && !h.startsWith('c-')) S.compTab = 'overview';
  if (h.startsWith('c-') && h !== lastRoute && !lastRoute.startsWith('c-')) S.compTab = 'overview';
  if (S.forceTab && h.startsWith('c-')) { S.compTab = S.forceTab; S.forceTab = null; }
  lastRoute = h;
  if (h.startsWith('nation-')) {
    const [code, tab] = h.slice(7).split('-');
    return { page: 'members', html: () => P.nation(code, tab || 'overview') };
  }
  if (h.startsWith('c-')) return { page: 'competitions', html: () => P.comp(h.slice(2)) };
  if (h.startsWith('family-')) return { page: 'competitions', html: () => P.family(h.slice(7)) };
  if (h.startsWith('confed-')) return { page: 'confeds', html: () => P.confed(h.slice(7)) };
  if (h.startsWith('office-')) return { page: 'office', html: () => P.office(h.slice(7)) };
  const views = { home: P.home, matches: P.matches, competitions: P.competitions, ranking: P.ranking, members: P.members, confeds: P.confeds, honours: P.honours, records: P.records, office: P.office };
  const page = views[h] ? h : 'home';
  return { page, html: () => views[page]() };
}

function clock() {
  const d = nextDay(L);
  const done = yearComplete(L);
  const evs = currentEvents(L);
  const when = d != null ? dayLabel(L.year, d) + ', ' + L.year : `${L.year} complete`;
  return `<div class="clock-date"><small>${done ? 'Season' : 'Next match day'}</small><b>${when}</b>${evs.length ? `<span>${evs.map(c => esc(c.short)).join(' · ')}</span>` : ''}</div>
    <div class="clock-btns">${done
      ? `<button class="btn gold" data-act="advance">Begin ${L.year + 1} ▶</button>`
      : `<button class="btn clk" data-act="sim" data-scope="day" title="Play the next match day">Day ▸</button><button class="btn clk" data-act="sim" data-scope="week" title="Play the next 7 days">Week ▸▸</button><button class="btn clk gold" data-act="sim" data-scope="year" title="Play the rest of the year">Season ⏭</button>`}</div>`;
}

function render() {
  if (drawDue(L)) saveLeague(L);
  const { page, html } = route();
  let out;
  try {
    out = html();
  } catch (e) {
    console.error(e);
    out = `<section class="card"><h2>Something went wrong</h2><pre style="white-space:pre-wrap">${esc(e.stack || e.message)}</pre></section>`;
  }
  document.getElementById('nav').innerHTML = NAV.map(([k, l]) => `<a href="#${k}" class="${k === page ? 'active' : ''}">${l}</a>`).join('');
  document.getElementById('clock').innerHTML = clock();
  // Keep the reader's place: refreshing after an action must not move the page.
  const y = window.scrollY;
  app.innerHTML = out;
  if (!navigating) window.scrollTo(0, y);
  navigating = false;
  // Center the selected day in the date strip without scrolling the page.
  const strip = document.getElementById('daystrip');
  const act = strip?.querySelector('.day.active');
  if (strip && act) strip.scrollLeft = act.offsetLeft - strip.offsetLeft - (strip.clientWidth - act.offsetWidth) / 2;
}
let navigating = false;

// ---------- match report / score entry ----------
const modal = document.getElementById('modal');

// Score entry: Tab moves down and up the line score (away 1st, home 1st, away 2nd…),
// then through runs, hits and errors the same way, like the MCS dynasty.
function scoreTabOrder() {
  const order = [];
  const n = modal.querySelectorAll('[data-ls="away"]').length;
  for (let i = 0; i < n; i++) order.push(`[data-ls="away"][data-i="${i}"]`, `[data-ls="home"][data-i="${i}"]`);
  order.push('#r-away', '#r-home', '#h-away', '#h-home', '#e-away', '#e-home');
  return order.map(sel => modal.querySelector(sel)).filter(Boolean);
}
/** Runs column follows the innings: the sum of each side's line (X counts as 0). */
function autoRuns() {
  for (const side of ['away', 'home']) {
    const cells = [...modal.querySelectorAll(`[data-ls="${side}"]`)].map(i => i.value.trim()).filter(v => v !== '');
    const box = document.getElementById(`r-${side}`);
    if (!box) continue;
    if (cells.length) {
      box.value = cells.reduce((a, v) => a + (/^\d+$/.test(v) ? +v : 0), 0);
      box.classList.add('auto');
    } else if (box.classList.contains('auto')) { box.value = ''; box.classList.remove('auto'); }
  }
}

/** Hits and errors fill themselves in from the score (shown in italics) until you type your own. */
function autoHitsErrors(match, { force = false } = {}) {
  let r;
  try { r = readEntry({ ignoreEstimated: true }); } catch {
    modal.querySelectorAll('.ls input.estimated').forEach(b => { b.value = ''; b.classList.remove('estimated'); });
    return false;
  }
  const age = findMatch(L, match.id)?.comp.age;
  const rt = code => (age ? L.youth[age].nations[code] : N(code)).rating;
  const est = estimateHitsErrors(rt(match.away), rt(match.home), r, { neutral: match.neutral, key: match.id });
  for (const [k, id] of [['hits', 'h'], ['errors', 'e']]) for (const side of ['away', 'home']) {
    const box = document.getElementById(`${id}-${side}`);
    if (box && (box.value === '' || box.classList.contains('estimated') || (force && box.value === ''))) {
      box.value = est[k][side];
      box.classList.add('estimated');
    }
  }
  return true;
}

modal.addEventListener('input', e => {
  const t = e.target;
  if (!modalMatch || !t.matches?.('.ls input, #r-inn')) return;
  const { match } = findMatch(L, modalMatch);
  if (/^[he]-/.test(t.id)) { t.classList.remove('estimated'); return; } // typed by hand: keep it
  if (/^r-/.test(t.id)) t.classList.remove('auto');
  if (t.dataset.ls) autoRuns();
  autoHitsErrors(match);
});

modal.addEventListener('keydown', e => {
  if (e.key !== 'Tab' || e.altKey || e.ctrlKey || e.metaKey) return;
  const order = scoreTabOrder();
  const i = order.indexOf(e.target);
  if (i < 0) return;
  const next = order[i + (e.shiftKey ? -1 : 1)];
  if (!next) return; // past the last box: normal Tab moves on to the buttons
  e.preventDefault();
  next.focus();
  next.select?.();
});
let modalMatch = null;
let extraInnings = 0;

function openReport(id) {
  const f = findMatch(L, id);
  if (!f) return;
  modalMatch = id;
  modal.classList.add('report'); // reports keep one size; other dialogs fit their content
  const { comp: c, match: m } = f;
  const r = m.result;
  const aw = r && r.away > r.home;
  const side = (code, win) => `<div class="rp-side ${r ? (win ? 'win' : 'loss') : ''}">${flag(code, 96)}<a class="team-link" href="#nation-${code}">${esc(N(code).name)}</a><small>${c.age ? `${c.age} No. ${(youthRanking(L, c.age).findIndex(n => n.code === code) + 1) || 'NR'}` : `World No. ${worldRank(code)}`}</small></div>`;
  // Senior games count for senior meetings; a youth game shows that age group's meetings.
  const meetings = playedGames(L, (cc, mm) => (cc.age || null) === (c.age || null) && ((mm.away === m.away && mm.home === m.home) || (mm.away === m.home && mm.home === m.away)), { youth: !!c.age });
  const prev = meetings.filter(g => g.match !== m).slice(-5).reverse();
  let body;
  if (r) {
    const q = Math.max(7, r.innings);
    const cell = (s, i) => (r.line ? r.line[s][i] ?? '' : '');
    const row = (code, s) => `<tr><td>${team(code, { full: false })}</td>${Array.from({ length: q }, (_, i) => `<td>${cell(s, i)}</td>`).join('')}<td class="tot">${r[s]}</td><td>${r.hits?.[s] ?? '–'}</td><td>${r.errors?.[s] ?? '–'}</td></tr>`;
    body = `
      <div class="rp-score">${side(m.away, aw)}<div class="rp-mid"><div class="rp-big"><span class="${aw ? 'w' : ''}">${r.away}</span><i>–</i><span class="${aw ? '' : 'w'}">${r.home}</span></div><small>${statusText(r, { long: true })}</small></div>${side(m.home, !aw)}</div>
      <div class="ls-wrap"><table class="ls"><thead><tr><th></th>${Array.from({ length: q }, (_, i) => `<th>${i + 1}</th>`).join('')}<th>R</th><th>H</th><th>E</th></tr></thead><tbody>${row(m.away, 'away')}${row(m.home, 'home')}</tbody></table></div>
      ${!r.line ? '<p class="small muted">Entered as a final score, without a line score.</p>' : ''}
      <div class="facts">
        <div><small>Competition</small><b>${esc(c.name)}</b></div><div><small>Stage</small><b>${esc(m.stage)}</b></div>
        <div><small>Date</small><b>${dayLabel(c.year, m.day)}, ${c.year}</b></div><div><small>Venue</small><b>${venueText(m)}</b></div>
        ${startFact(c, m)}
        ${m.points ? `<div><small>Ranking points</small><b>${esc(m.away)} ${signed(m.points.away)} · ${esc(m.home)} ${signed(m.points.home)}</b></div>` : ''}
        <div><small>Result</small><b>${r.simulated ? 'Simulated' : 'Entered by you'}</b></div>
      </div>`;
  } else {
    const q = 7 + extraInnings;
    const inputs = s => Array.from({ length: q }, (_, i) => `<td><input inputmode="numeric" data-ls="${s}" data-i="${i}" aria-label="${s} inning ${i + 1}"></td>`).join('');
    body = `
      <div class="rp-score">${side(m.away)}<div class="rp-mid"><div class="rp-big muted">${m.neutral ? 'v' : 'at'}</div><small>${dayLabel(c.year, m.day)}</small></div>${side(m.home)}</div>
      <div class="rp-odds"><small>Chance to win</small>${oddsBar(m, { big: true })}</div>
      <p class="small muted" style="margin-top:0">Enter the line score inning by inning (X for a bottom half not played), or just the runs. The runs add up as you go, and hits and errors fill themselves in (in italics) from the score and both teams' ratings; type over any of them to use your own.</p>
      <div class="ls-wrap"><table class="ls"><thead><tr><th></th>${Array.from({ length: q }, (_, i) => `<th>${i + 1}</th>`).join('')}<th>R</th><th>H</th><th>E</th></tr></thead><tbody>
        <tr><td>${team(m.away, { full: false })}</td>${inputs('away')}<td><input class="wide" id="r-away" inputmode="numeric"></td><td><input id="h-away" inputmode="numeric"></td><td><input id="e-away" inputmode="numeric"></td></tr>
        <tr><td>${team(m.home, { full: false })}</td>${inputs('home')}<td><input class="wide" id="r-home" inputmode="numeric"></td><td><input id="h-home" inputmode="numeric"></td><td><input id="e-home" inputmode="numeric"></td></tr>
      </tbody></table></div>
      <div class="row" style="margin-top:8px"><button class="btn sm" data-act="add-inning">+ Extra inning</button><button class="btn sm" data-act="estimate-he" data-id="${m.id}">Estimate H &amp; E</button><label class="field inline">Innings, if no line score <input id="r-inn" type="number" min="1" placeholder="7" style="width:4em"></label></div>`;
  }
  // All-time record between the two (every meeting, this one included once it's played).
  const tally = meetings.reduce((t, g) => { const v = teamView(g.match, m.away); v.won ? t.a++ : t.h++; t.rfA += v.f; t.rfH += v.a; return t; }, { a: 0, h: 0, rfA: 0, rfH: 0 });
  const last5 = meetings.slice(-5).reduce((t, g) => (teamView(g.match, m.away).won ? t.a++ : t.h++, t), { a: 0, h: 0 });
  const recLine = meetings.length ? `<div class="h2h-rec"><span class="h2h-side ${tally.a > tally.h ? 'lead' : ''}">${flag(m.away, 22)}<b>${esc(N(m.away).name)}</b><em>${tally.a}</em></span><span class="h2h-mid"><small>All-time</small>${meetings.length} meeting${meetings.length === 1 ? '' : 's'}${meetings.length > 5 ? ` · last 5: ${last5.a}–${last5.h}` : ''}<small>Runs ${tally.rfA}–${tally.rfH}</small></span><span class="h2h-side right ${tally.h > tally.a ? 'lead' : ''}"><em>${tally.h}</em><b>${esc(N(m.home).name)}</b>${flag(m.home, 22)}</span></div>` : '';
  const h2h = meetings.length ? `<h3 style="margin-top:16px">Head-to-head</h3>${recLine}${prev.length ? `<h4 class="muted" style="margin:10px 0 4px">Previous meetings</h4>` : ''}`
    + (prev.length ? `<div class="prev-list">${prev.map(g => { const t = teamView(g.match, m.away); return `<a href="#" data-act="box" data-id="${g.match.id}"><span class="muted">${g.comp.year} ${esc(g.comp.short)}</span><span>${esc(m.away)} ${t.f}–${t.a} ${esc(m.home)}</span></a>`; }).join('')}</div>` : '') : '';
  const locked = isLocked(c, m);
  modal.innerHTML = `
    <div class="modal-head" style="--ec:var(--board)">${eventBadge(c)}<h2>${esc(compLabel(c))} · ${esc(m.stage)}</h2><button class="btn sm" data-act="close-modal">Close ✕</button></div>
    <div class="modal-body">${body}${h2h}</div>
    <div class="modal-foot">${r
      ? `${!locked ? `<button class="btn" data-act="clear" data-id="${m.id}">Clear &amp; re-enter</button>` : '<span class="small muted">Locked: later matches depend on this result.</span>'}<span class="spacer"></span><button class="btn primary" data-act="close-modal">Done</button>`
      : `<button class="btn primary" data-act="save-score" data-id="${m.id}">Save result</button><button class="btn" data-act="sim-match" data-id="${m.id}">Simulate it</button><span class="spacer"></span><button class="btn" data-act="close-modal">Cancel</button>`}</div>`;
  if (!modal.open) modal.showModal();
}
modal.addEventListener('close', () => {
  modalMatch = null;
  extraInnings = 0;
});

function startFact(c, m) {
  const games = c.matches.filter(x => x.day === m.day).map(x => ({ comp: c, match: x }));
  for (const cc of L.competitions) if (cc !== c && cc.year === c.year) for (const x of cc.matches) if (x.day === m.day) games.push({ comp: cc, match: x });
  const t = scheduleDay(L, c.year, games).get(m.id);
  return t ? `<div><small>First pitch</small><b>${formatTime(t.utc, t.tz)} local · ${formatTime(t.utc)} ${esc(viewerZoneName())}</b></div>` : '';
}

function readEntry({ ignoreEstimated = false } = {}) {
  const g = sel => { const el = modal.querySelector(sel); return !el || (ignoreEstimated && el.classList.contains('estimated')) ? '' : el.value; };
  const line = { away: [], home: [] };
  modal.querySelectorAll('[data-ls]').forEach(i => (line[i.dataset.ls][+i.dataset.i] = i.value.trim()));
  const hasLine = [...line.away, ...line.home].some(v => v !== '');
  return manualResult({
    away: g('#r-away'), home: g('#r-home'), innings: g('#r-inn'), line: hasLine ? line : null,
    hits: { away: g('#h-away'), home: g('#h-home') }, errors: { away: g('#e-away'), home: g('#e-home') },
  });
}

/** Ask for a confederation championship's host before its qualifying begins. */
function openHostPicker(cfId, year) {
  modalMatch = null;
  modal.classList.remove('report');
  const cf = L.confeds.find(c => c.id === cfId);
  const q = L.competitions.find(c => c.type === 'confedqual' && c.confed === cfId && c.qualifiesFor === `${year}-CF-${cfId}`);
  const last = L.competitions.filter(c => c.type === 'confed' && c.confed === cfId && c.status === 'done').sort((a, b) => b.year - a.year)[0];
  const members = rankingTable(L, cfId).filter(n => !n.provisional);
  const plan = confedQualPlan(L, cfId, rankingTable(L, cfId).length);
  const cur = L.confedHosts?.[`${cfId}${year}`];
  const finish = code => { const i = last ? last.placements.indexOf(code) : -1; return i >= 0 ? ` · ${ordinal(i + 1)} in ${last.year}` : ''; };
  modal.innerHTML = `<div class="modal-head"><h2>Host of the ${year} ${esc(cf.short)} Championship</h2><button class="btn sm" data-act="close-modal">Later</button></div>
    <div class="modal-body">
      <p>Choose who hosts the ${year} ${esc(cf.name)} Championship. <b>The host qualifies automatically</b> and takes one of the ${plan.direct || 1} automatic place${(plan.direct || 1) === 1 ? '' : 's'}${plan.direct > 1 ? `; the other ${plan.direct - 1} go to the best finishers${last ? ` at the ${last.year} championship` : ' by world ranking'}` : ''}, and everyone else plays the ${q ? esc(q.name) : 'qualifiers'}.</p>
      <label class="field">Host nation<select id="host-pick">${members.map(n => `<option value="${n.code}" ${n.code === cur ? 'selected' : ''}>${esc(n.name)} · World No. ${worldRank(n.code)}${finish(n.code)}</option>`).join('')}</select></label>
      <p class="small muted" style="margin-top:10px">Qualifying ${q ? `starts ${dayLabel(q.year, q.start, { weekday: false })}` : 'is coming up'}; simulation waits until a host is chosen. You can change it until then from the confederation's page.</p>
    </div>
    <div class="modal-foot"><button class="btn primary" data-act="host-pick" data-cf="${cfId}" data-year="${year}">Confirm host</button><button class="btn" data-act="host-auto" data-cf="${cfId}" data-year="${year}">Let the federation decide</button></div>`;
  if (!modal.open) modal.showModal();
}

/** Pick a youth event's host (only asked when that's switched on in the Office). */
function openYouthHostPicker(compId) {
  modalMatch = null;
  modal.classList.remove('report');
  const c = findCompetition(L, compId);
  const age = c.age;
  const pool = youthRanking(L, age, c.confed || null).filter(n => !n.provisional);
  modal.innerHTML = `<div class="modal-head"><h2>Host of the ${esc(c.name)}</h2><button class="btn sm" data-act="close-modal">Later</button></div>
    <div class="modal-body"><p>Choose who hosts the ${esc(c.name)}. The host plays automatically${c.type.endsWith('wc') ? ', and the rest of the field comes from last year\u2019s youth confederation championships and the youth ranking' : ''}.</p>
      <label class="field">Host nation<select id="yhost-pick">${pool.map((n, i) => `<option value="${n.code}">${esc(L.nations[n.code].name)} · ${age} No. ${i + 1}</option>`).join('')}</select></label></div>
    <div class="modal-foot"><button class="btn primary" data-act="yhost-pick" data-comp="${compId}">Confirm host</button><button class="btn" data-act="yhost-auto" data-comp="${compId}">Draw at random</button></div>`;
  if (!modal.open) modal.showModal();
}

function openFriendly() {
  modalMatch = null;
  modal.classList.remove('report');
  const opts = sel => Object.values(L.nations).sort((a, b) => a.name.localeCompare(b.name)).map(n => `<option value="${n.code}" ${n.code === sel ? 'selected' : ''}>${esc(n.name)}</option>`).join('');
  const d = nextDay(L) || 120;
  const date = new Date(Date.UTC(L.year, 0, d)).toISOString().slice(0, 10);
  modal.innerHTML = `<div class="modal-head"><h2>Arrange an international friendly</h2><button class="btn sm" data-act="close-modal">Close ✕</button></div>
    <div class="modal-body"><div class="form-grid">
      <label class="field">Visitors<select id="fr-away">${opts(L.settings.managed[0] || 'JPN')}</select></label>
      <label class="field">Hosts<select id="fr-home">${opts('USA')}</select></label>
      <label class="field">Date<input type="date" id="fr-date" value="${date}" min="${L.year}-01-01" max="${L.year}-12-31"></label>
      <label class="check"><input type="checkbox" id="fr-neutral"> Neutral venue</label></div>
      <p class="small muted">Friendlies count toward the world ranking at importance ${L.settings.importance.friendly.group}.</p></div>
    <div class="modal-foot"><button class="btn primary" data-act="add-friendly">Arrange friendly</button><button class="btn" data-act="close-modal">Cancel</button></div>`;
  if (!modal.open) modal.showModal();
}

/** Read an image file as a 160x120 flag (WebP or PNG data URL). */
function readFlag(file) {
  return new Promise((resolve, reject) => {
    if (!file) return resolve(null);
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const cv = document.createElement('canvas');
      cv.width = 160;
      cv.height = 120;
      const ctx = cv.getContext('2d');
      const s = Math.max(160 / img.width, 120 / img.height);
      ctx.drawImage(img, (160 - img.width * s) / 2, (120 - img.height * s) / 2, img.width * s, img.height * s);
      URL.revokeObjectURL(url);
      let out = cv.toDataURL('image/webp', 0.85);
      if (!out.startsWith('data:image/webp')) out = cv.toDataURL('image/png');
      resolve(out);
    };
    img.onerror = () => reject(new Error('That file is not an image the browser can read.'));
    img.src = url;
  });
}

// ---------- actions ----------
const val = id => document.getElementById(id)?.value;

const actions = {
  sim(el) {
    const res = simulate(L, el.dataset.scope, el.dataset.comp || null, { askHosts: L.settings.askHosts !== false });
    S.viewYear = L.year;
    // After playing one day, keep showing that day's results; after longer sims, show what's next.
    S.day = el.dataset.scope === 'day' && res.day != null ? res.day : null;
    if (res.decision?.youth) {
      toast(`${res.played ? `${res.played} matches played. ` : ''}Choose the host of the ${res.decision.name}.`);
      commit({ keepModal: true });
      openYouthHostPicker(res.decision.comp);
      return;
    }
    if (res.decision) {
      const cf = L.confeds.find(c => c.id === res.decision.cf);
      toast(`${res.played ? `${res.played} matches played. ` : ''}Choose the host of the ${res.decision.year} ${cf.short} Championship before its qualifying begins.`);
      commit({ keepModal: true });
      openHostPicker(res.decision.cf, res.decision.year);
      return;
    }
    if (res.stoppedAt) {
      const { match: m } = findMatch(L, res.stoppedAt);
      toast(`Paused for your nation: ${N(m.away).name} v ${N(m.home).name}. Enter the score or simulate it.`);
      commit({ keepModal: true });
      openReport(res.stoppedAt);
      return;
    }
    toast(res.played ? `${res.played} match${res.played === 1 ? '' : 'es'} played${res.day ? ` from ${dayLabel(L.year, res.day, { weekday: false })}` : ''}.` : 'Nothing left to play.');
    commit();
  },
  'sim-match'(el) {
    const { comp, match } = findMatch(L, el.dataset.id);
    if (match.result) return openReport(match.id);
    simMatch(L, comp, match);
    commit();
  },
  box(el) {
    extraInnings = 0;
    openReport(el.dataset.id);
  },
  'open-yhost'(el) {
    openYouthHostPicker(el.dataset.comp);
  },
  'yhost-pick'(el) {
    const code = setYouthHost(L, el.dataset.comp, val('yhost-pick'));
    modal.close();
    toast(`${N(code).name} will host the ${findCompetition(L, el.dataset.comp).name}.`);
    commit();
  },
  'yhost-auto'(el) {
    const code = setYouthHost(L, el.dataset.comp, 'auto');
    modal.close();
    toast(`${N(code).name} drawn to host the ${findCompetition(L, el.dataset.comp).name}.`);
    commit();
  },
  'open-host'(el) {
    openHostPicker(el.dataset.cf, +el.dataset.year);
  },
  'host-pick'(el) {
    const code = setConfedHost(L, el.dataset.cf, +el.dataset.year, val('host-pick'));
    modal.close();
    toast(`${N(code).name} will host the ${el.dataset.year} ${L.confeds.find(c => c.id === el.dataset.cf).short} Championship and qualify automatically.`);
    commit();
  },
  'host-auto'(el) {
    const code = setConfedHost(L, el.dataset.cf, +el.dataset.year, 'auto');
    modal.close();
    toast(`The federation chose ${N(code).name} to host the ${el.dataset.year} ${L.confeds.find(c => c.id === el.dataset.cf).short} Championship.`);
    commit();
  },
  'close-modal'() {
    modal.close();
  },
  'add-inning'() {
    // Keep everything typed so far when the table grows.
    const kept = [...modal.querySelectorAll('.ls input, #r-inn')].map(i => [i.id || `${i.dataset.ls}|${i.dataset.i}`, i.value, i.classList.contains('estimated')]);
    extraInnings++;
    openReport(modalMatch);
    for (const [k, v, est] of kept) {
      const box = k.includes('|') ? modal.querySelector(`[data-ls="${k.split('|')[0]}"][data-i="${k.split('|')[1]}"]`) : document.getElementById(k);
      if (box) { box.value = v; box.classList.toggle('estimated', est); }
    }
    modal.querySelector(`[data-ls="away"][data-i="${6 + extraInnings}"]`)?.focus();
  },
  'estimate-he'(el) {
    const { match } = findMatch(L, el.dataset.id);
    if (!autoHitsErrors(match, { force: true })) toast('Enter the score first.', 'error');
  },
  'estimate-missing-he'() {
    const n = estimateMissingHE(L);
    toast(n ? `Hits and errors estimated for ${n} game${n > 1 ? 's' : ''}.` : 'No games are missing hits and errors.');
    commit();
  },
  'save-score'(el) {
    const { comp, match } = findMatch(L, el.dataset.id);
    try {
      recordResult(L, comp, match, completeEntry(L, match, readEntry()));
      toast('Result saved.');
      commit();
    } catch (e) {
      toast(e.message, 'error');
    }
  },
  clear(el) {
    const { comp, match } = findMatch(L, el.dataset.id);
    try {
      clearResult(L, comp, match);
      commit();
    } catch (e) {
      toast(e.message, 'error');
    }
  },
  advance() {
    try {
      advanceYear(L);
      S.viewYear = L.year;
      S.day = null;
      S.release = null;
      toast(`The ${L.year} season begins.`);
      location.hash = '#home';
      commit();
    } catch (e) {
      toast(e.message, 'error');
    }
  },
  day(el) {
    S.day = +el.dataset.day;
    render();
  },
  filter(el) {
    S.filter = el.dataset.f;
    render();
  },
  'rank-age'(el) {
    S.rankAge = el.dataset.age || null;
    render();
  },
  'rank-confed'(el) {
    S.rankConfed = el.dataset.cf;
    render();
  },
  'nation-confed'(el) {
    S.nationConfed = el.dataset.cf;
    render();
  },
  'mc-view'(el) {
    S.mcView = el.dataset.v;
    render();
  },
  'members-view'(el) {
    S.membersView = el.dataset.v;
    render();
  },
  'open-comp'(el) {
    S.forceTab = el.dataset.tab;
    if (location.hash === `#c-${el.dataset.comp}`) { S.compTab = S.forceTab; S.forceTab = null; render(); }
    else location.hash = `#c-${el.dataset.comp}`;
  },
  'comp-tab'(el) {
    S.compTab = el.dataset.tab;
    render();
  },
  'goto-draw'(el) {
    S.compTab = 'draw';
    const h = '#c-' + el.dataset.comp;
    lastRoute = h.slice(1);
    if (location.hash === h) render();
    else location.hash = h;
  },
  'make-draw'(el) {
    const c = findCompetition(L, el.dataset.comp);
    resolveEntrants(L, c);
    makeDraw(L, c);
    commit();
  },
  'draw-next'(el) {
    revealDraw(L, findCompetition(L, el.dataset.comp), 1);
    commit();
  },
  'draw-pot'(el) {
    revealDraw(L, findCompetition(L, el.dataset.comp), +el.dataset.n);
    commit();
  },
  'draw-all'(el) {
    const c = findCompetition(L, el.dataset.comp);
    revealDraw(L, c);
    toast(`Draw complete: ${c.matches.length} fixtures published.`);
    commit();
  },
  redraw(el) {
    const c = findCompetition(L, el.dataset.comp);
    try {
      resetDraw(c);
      makeDraw(L, c);
      toast('The draw starts again.');
      commit();
    } catch (e) {
      toast(e.message, 'error');
    }
  },
  'save-format'(el) {
    const c = findCompetition(L, el.dataset.comp);
    const v = id => document.getElementById(id);
    const dt = v('fm-start')?.value;
    const patch = {
      koSize: v('fm-ko')?.value,
      thirdPlace: v('fm-third')?.checked,
      groupHosts: v('fm-ghosts') ? v('fm-ghosts').checked : undefined,
      classification: v('fm-class') ? v('fm-class').checked : undefined,
      start: dt ? Math.round((Date.parse(dt) - Date.UTC(c.year, 0, 0)) / 86400000) : null,
    };
    if (v('fm-groups')) patch.groups = v('fm-groups').value;
    if (v('fm-host')) {
      patch.host = v('fm-host').value || null;
      patch.city = v('fm-city').value.trim() || (patch.host ? N(patch.host).city : null);
      if (patch.host && patch.host !== c.host && v('fm-city').value.trim() === (c.city || '')) patch.city = N(patch.host).city;
    }
    if (v('fm-finals')) patch.finalsHost = v('fm-finals').value;
    try {
      setFormat(L, c, patch);
      if (entrantsReady(L, c)) {
        resolveEntrants(L, c);
        if (c.entrants.length >= 2) makeDraw(L, c);
      }
      toast('Format saved. The draw is ready to be made again.');
      S.compTab = 'draw';
      commit();
    } catch (e) {
      toast(e.message, 'error');
    }
  },
  'friendly-form'() {
    openFriendly();
  },
  'add-friendly'() {
    try {
      const dt = val('fr-date');
      const day = dt ? Math.round((Date.parse(dt) - Date.UTC(L.year, 0, 0)) / 86400000) : null;
      const m = addFriendly(L, val('fr-away'), val('fr-home'), { neutral: document.getElementById('fr-neutral').checked, day });
      modal.close();
      S.day = m.day;
      toast(`Friendly arranged for ${dayLabel(L.year, m.day)}.`);
      commit();
    } catch (e) {
      toast(e.message, 'error');
    }
  },
  'toggle-managed'(el) {
    const c = el.dataset.code;
    const m = L.settings.managed;
    L.settings.managed = m.includes(c) ? m.filter(x => x !== c) : [...m, c];
    toast(L.settings.managed.includes(c) ? `You now manage ${N(c).name}: simulations stop at its matches.` : `You no longer manage ${N(c).name}.`);
    commit();
  },
  async 'save-nation'(el) {
    const n = N(el.dataset.code);
    const num = (id, lo, hi) => Math.max(lo, Math.min(hi, Math.round(+val(id) || lo)));
    try {
      const img = await readFlag(document.getElementById('ed-flagimg')?.files[0]);
      if (img) n.flagImg = img;
    } catch (e) {
      return toast(e.message, 'error');
    }
    n.name = val('ed-name').trim() || n.name;
    n.city = val('ed-city').trim() || n.city;
    n.confed = val('ed-confed');
    n.rating = { off: num('ed-off', 10, 99), pit: num('ed-pit', 10, 99), def: num('ed-def', 10, 99) };
    n.ratingF = { ...n.rating };
    n.potential = num('ed-pot', 10, 99);
    const elo = +val('ed-elo');
    if (Number.isFinite(elo)) n.elo = elo;
    const cols = [val('ed-c0'), val('ed-c1'), val('ed-c2')];
    n.flag = { orient: val('ed-orient'), colors: document.getElementById('ed-two').checked || val('ed-orient') === 'd' ? cols.slice(0, 2) : cols };
    refreshAllPoints(L);
    toast('Saved.');
    commit();
  },
  'reset-flag'(el) {
    delete N(el.dataset.code).flagImg;
    commit();
  },
  async 'admit-open'() {
    S.addOpen = true;
    render();
    if (!S.world) {
      try {
        S.world = await import('./world.js?v=20261208230231');
      } catch {
        toast('Could not load the list of nations.', 'error');
      }
      render();
    }
    document.getElementById('admit')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  },
  'admit-close'() {
    S.addOpen = false;
    render();
  },
  'admit-world'() {
    const row = S.world?.WORLD.find(r => r[0] === S.worldPick);
    if (!row) return toast('Pick a nation first.', 'error');
    try {
      const [code, name, , , , tz, colors] = row;
      const ovr = Math.max(10, Math.min(99, +val('ad-ovr') || 30));
      S.addOvr = ovr;
      const n = addNation(L, { code, name, confed: val('ad-confed'), city: val('ad-city')?.trim() || row[4], overall: ovr, tz, flagStd: S.world.WORLD_FLAGS[code], colors });
      n.flag = { orient: 'h', colors: colors.slice(0, 3) };
      S.worldPick = null;
      const joined = welcomeNation(L, code);
      toast(`${name} admitted to the ${L.confeds.find(c => c.id === n.confed)?.short}.${joined.length ? ` Joins the ${joined.join(' and the ')}.` : ' This season\u2019s events have started, so it joins from next season.'}`);
      commit();
    } catch (e) {
      toast(e.message, 'error');
    }
  },
  async 'add-nation'() {
    try {
      const img = await readFlag(document.getElementById('nn-flag')?.files[0]);
      addNation(L, { code: val('nn-code'), name: val('nn-name')?.trim(), city: val('nn-city')?.trim(), confed: val('nn-confed'), overall: val('nn-ovr') });
      const code = val('nn-code').toUpperCase().trim();
      if (img) N(code).flagImg = img;
      const joined = welcomeNation(L, code);
      toast(`Member association admitted.${joined.length ? ` Joins the ${joined.join(' and the ')}.` : ' It joins events from next season.'}`);
      commit();
    } catch (e) {
      toast(e.message, 'error');
    }
  },
  'add-confed'() {
    try {
      addConfed(L, { id: val('cf-id'), name: val('cf-name'), short: val('cf-short') });
      commit();
    } catch (e) {
      toast(e.message, 'error');
    }
  },
  'remove-confed'(el) {
    try {
      removeConfed(L, el.dataset.id);
      commit();
    } catch (e) {
      toast(e.message, 'error');
    }
  },
  'save-settings'() {
    document.querySelectorAll('[data-cf]').forEach(i => {
      const c = L.confeds.find(x => x.id === i.dataset.cf);
      if (c && i.value.trim()) c[i.dataset.field] = i.value.trim();
    });
    document.querySelectorAll('[data-slot]').forEach(i => ((L.settings[i.dataset.slot] ||= {})[i.dataset.cfid] = Math.max(0, +i.value || 0)));
    const wc = +document.getElementById('st-wcsize')?.value, og = +document.getElementById('st-ogsize')?.value;
    if (wc) L.settings.worldCupSize = Math.max(4, Math.min(48, Math.round(wc)));
    if (og) L.settings.olympicsSize = Math.max(4, Math.min(48, Math.round(og)));
    const nlEl = document.getElementById('st-nl');
    if (nlEl) L.settings.nationsLeagueSize = Math.round(Math.max(8, Math.min(16, +nlEl.value || 12)) / 4) * 4; // pool weeks need a multiple of four
    const lcq = refreshLcq(L);
    const maj = refreshMajors(L);
    toast(`Saved.${lcq ? ` The ${L.year} Last-Chance Qualifier was updated.` : ''}${maj ? ` The ${L.year} field and format were rebuilt.` : ''}`);
    commit();
  },
  'save-formula'() {
    document.querySelectorAll('[data-imp]').forEach(i => (L.settings.importance[i.dataset.imp][i.dataset.k] = Math.max(0, +i.value || 0)));
    document.querySelectorAll('[data-bonus]').forEach(i => (L.settings.bonus[i.dataset.bonus] = i.value.split(',').map(x => +x.trim()).filter(x => Number.isFinite(x) && x >= 0)));
    // Each Office tab shows only its own settings: save the ones on screen.
    const el = id => document.getElementById(id);
    const chk = (id, key) => { if (el(id)) L.settings[key] = el(id).checked; };
    chk('st-noloss', 'noLossInKnockouts');
    chk('st-coef', 'confedWeighting');
    if (document.querySelector('[data-coef]')) {
      L.settings.confedCoefManual = {};
      document.querySelectorAll('[data-coef]').forEach(i => { if (i.value !== '') L.settings.confedCoefManual[i.dataset.coef] = Math.max(0.3, Math.min(1.5, +i.value)); });
      refreshAllPoints(L);
    }
    chk('st-pause', 'pauseOnManaged');
    chk('st-dev', 'yearlyDevelopment');
    chk('st-dyn', 'dynamicRatings');
    chk('st-askhosts', 'askHosts');
    chk('st-askyouth', 'askYouthHosts');
    if (el('st-youthfeed')) L.settings.youthFeed = el('st-youthfeed').value;
    if (el('st-yconf')) L.settings.youthConfSize = Math.max(4, Math.min(24, +val('st-yconf') || 12));
    if (el('st-ydirect')) L.settings.youthConfDirect = Math.max(1, Math.min(L.settings.youthConfSize ?? 12, +val('st-ydirect') || 8));
    if (el('st-yqual')) L.settings.youthQualFormat = el('st-yqual').value === 'playoffs' ? 'playoffs' : 'groups';
    if (el('st-formspeed')) L.settings.formSpeed = +el('st-formspeed').value || 1;
    toast('Saved. Changes apply from the next match played.');
    commit();
  },
  'save-confedqual'() {
    const ah = document.getElementById('st-askhosts');
    if (ah) L.settings.askHosts = ah.checked;
    L.settings.confedQual = L.settings.confedQual || {};
    for (const cf of L.confeds) {
      const get = k => document.querySelector(`[data-cq="${cf.id}"][data-k="${k}"]`)?.value;
      const size = Math.max(4, Math.min(32, Math.round(+get('size') || 16)));
      const direct = Math.max(0, Math.min(size, Math.round(+get('direct') || 0)));
      L.settings.confedQual[cf.id] = { size, direct, format: ['playoff', 'playoffs'].includes(get('format')) ? get('format') : 'groups' };
    }
    const n = refreshConfedQuals(L);
    const y = L.year;
    const sameYear = L.competitions.filter(c => c.type === 'confedqual' && c.year === y && c.qualifiesFor?.startsWith(`${y}-`)).length;
    toast(!n ? 'Qualifying rules saved. They apply to the next qualifiers (this year’s fields are already set).'
      : isConfedYear(y) ? `Qualifying rules saved. ${y} championships rebuilt${sameYear ? `, with ${sameYear} qualifying tournament${sameYear > 1 ? 's' : ''} this spring` : ''}.`
      : `Qualifying rules saved; this year's qualifiers were rebuilt.`);
    commit();
  },
  'save-hosts'() {
    L.hostCities = L.hostCities || {};
    document.querySelectorAll('[data-host]').forEach(s => {
      const k = s.dataset.host;
      if (s.value) {
        if (L.hosts[k] !== s.value) delete L.hostCities[k]; // a new host brings its own city unless one is typed
        L.hosts[k] = s.value;
      } else delete L.hosts[k];
    });
    document.querySelectorAll('[data-hostcity]').forEach(i => {
      if (i.value.trim()) L.hostCities[i.dataset.hostcity] = i.value.trim();
      else delete L.hostCities[i.dataset.hostcity];
    });
    const maj = refreshMajors(L);
    refreshLcq(L);
    toast(maj ? `Hosts confirmed. The ${L.year} field was rebuilt around the host.` : 'Hosts confirmed.');
    commit();
  },
  'bb-mode'(el) {
    const c = findCompetition(L, el.dataset.comp);
    try {
      setBracket(L, c, el.dataset.mode === 'custom' ? defaultBracket(c) : null);
      toast(el.dataset.mode === 'custom' ? 'Custom bracket: change the pairings, then save.' : 'Back to the standard bracket.');
      commit();
    } catch (e) { toast(e.message, 'error'); }
  },
  'bb-save'(el) {
    const c = findCompetition(L, el.dataset.comp);
    const pairs = c.format.bracket ? c.format.bracket.map(p => p.slice()) : null;
    if (pairs) document.querySelectorAll('[data-bb]').forEach(s => (pairs[+s.dataset.bb][+s.dataset.side] = s.value));
    try {
      setBracket(L, c, pairs, { koGap: document.getElementById('bb-gap')?.value, koRest: document.getElementById('bb-rest')?.value });
      toast('Bracket saved.');
      commit();
    } catch (e) { toast(e.message, 'error'); }
  },
  'save-cups'() {
    const st = L.settings;
    const maps = { size: 'cupDivSizes', up: 'cupUps', down: 'cupDowns', cc: 'cupToCCs' };
    const lim = { size: [3, 10], up: [0, 4], down: [0, 4], cc: [0, 6] };
    for (const m of Object.values(maps)) st[m] = { ...(st[m] || {}) };
    document.querySelectorAll('[data-cuprule]').forEach(i => {
      if (i.value === '') return;
      const k = i.dataset.cuprule;
      st[maps[k]][i.dataset.cupcf] = Math.max(lim[k][0], Math.min(lim[k][1], Math.round(+i.value)));
    });
    const now = refreshCups(L);
    const short = id => L.confeds.find(c => c.id === id)?.short || id;
    toast(now.length ? `Saved. ${L.year} divisions rebuilt for ${now.map(short).join(', ')}${now.length < L.confeds.length ? '; the rest start next season' : ''}.` : 'Saved. The new rules start next season.');
    commit();
  },
  'save-windows'() {
    const w = { ...(L.settings.windows || {}) };
    const doy = v => { const d = new Date(v + 'T00:00:00Z'); return Math.round((d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5) + 1; };
    document.querySelectorAll('[data-win]').forEach(i => {
      if (!i.value) return;
      const k = i.dataset.win;
      w[k] = w[k] ? w[k].slice() : eventWindow(L, k);
      w[k][+i.dataset.end] = doy(i.value);
    });
    L.settings.windows = w;
    const moved = spreadIntoWindows(L);
    toast(moved ? `Windows saved; ${moved} event${moved > 1 ? 's' : ''} moved to new dates.` : 'Windows saved.');
    commit();
  },
  export() {
    exportLeague(L);
  },
  async 'copy-save'() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(L));
      toast('Save copied to the clipboard.');
    } catch {
      toast('Clipboard blocked. Use Download save instead.', 'error');
    }
  },
  'paste-save'() {
    try {
      loadInto(JSON.parse(val('paste-save')));
    } catch (e) {
      toast(e.message, 'error');
    }
  },
  'new-dynasty'(el) {
    if (!el.dataset.armed) {
      el.dataset.armed = '1';
      el.textContent = 'Click again to replace this federation';
      toast('This replaces your current save. Download or copy it first to keep it.');
      return;
    }
    L = newLeague();
    S.viewYear = L.year;
    S.day = null;
    bind();
    location.hash = '#home';
    commit();
  },
};

const changeActions = {
  'admit-pick'(el) {
    S.worldPick = el.value || null;
    const ovr = document.getElementById('ad-ovr')?.value;
    if (ovr) S.addOvr = +ovr;
    render();
  },
  // Bracket builder: picking a place used in another slot swaps the two (no save until "Save bracket").
  'bb-pick'(el) {
    const other = [...document.querySelectorAll('[data-bb]')].find(x => x !== el && x.value === el.value);
    if (other) {
      other.value = el.dataset.prev;
      other.dataset.prev = other.value;
    }
    el.dataset.prev = el.value;
  },
  'ko-swap'(el) {
    const c = findCompetition(L, el.dataset.comp);
    try {
      swapInBracket(L, c, el.dataset.code, el.value);
      toast(`${N(el.dataset.code).name} and ${N(el.value).name} swapped places.`);
      commit();
    } catch (e) {
      toast(e.message, 'error');
      render();
    }
  },
  'move-draw'(el) {
    if (el.value === '') return;
    const c = findCompetition(L, el.dataset.comp);
    try {
      moveInDraw(L, c, el.dataset.code, +el.value);
      toast(`${N(el.dataset.code).name} moved to ${c.groups[+el.value].name}.`);
      commit();
    } catch (e) {
      toast(e.message, 'error');
      render();
    }
  },
  'view-year'(el) {
    S.viewYear = +el.value;
    S.day = null;
    render();
  },
  edition(el) {
    location.hash = '#c-' + el.value;
  },
  release(el) {
    S.release = +el.value;
    render();
  },
};

function loadInto(l) {
  if (!l || !l.nations || !l.competitions) throw new Error('Not a WFF Dynasty save.');
  if (l.version !== 2) throw new Error('This save is from an older version of WFF Dynasty and can’t be loaded.');
  L = l;
  saveLeague(L);
  S.viewYear = L.year;
  S.day = null;
  bind();
  toast('Save loaded.');
  location.hash = '#home';
  render();
}

document.addEventListener('click', e => {
  const link = e.target.closest('a[href^="#"]');
  if (link && !link.matches('[data-act]') && link.closest('[data-act="box"]')) {
    if (modal.open) modal.close();
    return;
  }
  const el = e.target.closest('[data-act]');
  if (el && !el.matches('select')) {
    const fn = actions[el.dataset.act];
    if (fn) {
      e.preventDefault();
      fn(el);
      return;
    }
  }
  const row = e.target.closest('tr[data-href]');
  if (row && !e.target.closest('a,button,input,select')) location.hash = row.dataset.href;
  if (e.target.closest('dialog a[href^="#"]')) modal.close();
});

document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.matches('.mr, .bgame')) actions.box(e.target);
  if (e.key === 'Enter' && modal.open && e.target.matches('.ls input, #r-inn')) {
    const btn = modal.querySelector('[data-act="save-score"]');
    if (btn) actions['save-score'](btn);
  }
});

document.addEventListener('change', e => {
  const a = e.target.dataset?.actChange;
  if (a && changeActions[a]) return changeActions[a](e.target);
  if (e.target.id === 'import-file' && e.target.files[0]) importLeague(e.target.files[0]).then(loadInto).catch(err => toast(err.message, 'error'));
});

let searchT;
document.addEventListener('input', e => {
  if (e.target.id !== 'member-search') return;
  S.search = e.target.value;
  clearTimeout(searchT);
  searchT = setTimeout(() => {
    const pos = e.target.selectionStart;
    render();
    const box = document.getElementById('member-search');
    if (box) {
      box.focus();
      box.setSelectionRange(pos, pos);
    }
  }, 150);
});

window.addEventListener('hashchange', () => {
  navigating = true;
  render();
  window.scrollTo(0, 0);
});
// ---------- boot ----------
onSaveError(() => toast('Could not save in this browser. Download or copy your save from the Federation Office so nothing is lost.', 'error'));
(async () => {
  L = (await loadLeague()) || newLeague();
  S.viewYear = L.year;
  bind();
  render();
})();
