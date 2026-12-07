import {
  simulate, advanceYear, findCompetition, findMatch, simMatch, addFriendly, addConfed, removeConfed, addNation,
  dayLabel, nextDay,
} from './engine/league.js';
import { recordResult, clearResult, isLocked } from './engine/tournament.js';
import { manualResult } from './engine/sim.js';
import { refreshAllPoints } from './engine/rankings.js';
import { loadLeague, saveLeague, newLeague, exportLeague, importLeague } from './storage.js';
import { bindLeague, invalidateRanks, esc, flag, team, eventBadge, venueText, statusText, signed, worldRank } from './ui.js';
import * as V from './views.js';

let L = loadLeague() || newLeague();
const S = { viewYear: L.year, week: null, filter: 'all', rankConfed: '', nationConfed: '', nationSort: 'rank', eventId: null };
const app = document.getElementById('app');
const N = c => L.nations[c];

function bind() {
  bindLeague(L);
  V.bindViews(L, S);
}
bind();

// ---------- toast ----------
let toastT;
function toast(msg, kind = '') {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = `toast show ${kind}`;
  clearTimeout(toastT);
  toastT = setTimeout(() => (t.className = 'toast'), 3400);
}

function commit({ keepModal = false } = {}) {
  invalidateRanks();
  if (!saveLeague(L)) toast('Could not autosave (browser storage full?). Download your save from Settings.', 'error');
  render();
  if (!keepModal && modalMatch && modal.open) openBox(modalMatch);
}

// ---------- router ----------
const NAV = [['home', 'Home'], ['schedule', 'Schedule'], ['standings', 'Standings'], ['rankings', 'Rankings'], ['events', 'Tournaments'], ['nations', 'Nations'], ['confeds', 'Confederations'], ['history', 'History'], ['records', 'Records'], ['settings', 'Settings']];

function route() {
  const h = decodeURIComponent(location.hash.slice(1)) || 'home';
  if (h.startsWith('nation-')) {
    const [code, tab] = h.slice(7).split('-');
    return { page: 'nations', html: () => V.nation(code, tab || 'season') };
  }
  if (h.startsWith('event-')) {
    S.eventId = h.slice(6);
    const c = findCompetition(L, S.eventId);
    if (c) S.viewYear = c.year;
    return { page: 'events', html: () => V.events() };
  }
  if (h.startsWith('confed-')) return { page: 'confeds', html: () => V.confed(h.slice(7)) };
  if (h.startsWith('settings')) return { page: 'settings', html: () => V.settings() };
  const views = { home: V.home, schedule: V.schedule, standings: V.standings, rankings: V.rankings, events: V.events, nations: V.nations, confeds: V.confeds, history: V.history, records: V.records };
  const page = views[h] ? h : 'home';
  return { page, html: () => views[page]() };
}

function render() {
  const { page, html } = route();
  let out;
  try {
    out = html();
  } catch (e) {
    console.error(e);
    out = `<section class="card"><h2>Something went wrong</h2><pre style="white-space:pre-wrap">${esc(e.stack || e.message)}</pre></section>`;
  }
  document.getElementById('nav').innerHTML = NAV.map(([k, l]) => `<a href="#${k}" class="${k === page ? 'active' : ''}">${l}</a>`).join('');
  const years = [...new Set(L.competitions.map(c => c.year))].sort((a, b) => b - a);
  document.getElementById('season-picker').innerHTML = `<select id="year-select" aria-label="Season">${years.map(y => `<option value="${y}" ${y === S.viewYear ? 'selected' : ''}>${y}</option>`).join('')}</select>`;
  app.innerHTML = out;
  if (location.hash === '#settings-formula') document.getElementById('settings-formula')?.scrollIntoView();
}

// ---------- box score / score entry ----------
const modal = document.getElementById('modal');
let modalMatch = null;
let extraInnings = 0;

function openBox(id) {
  const f = findMatch(L, id);
  if (!f) return;
  modalMatch = id;
  const { comp: c, match: m } = f;
  const r = m.result;
  const aw = r && r.away > r.home;
  const side = code => `<div class="box-side">${flag(code, 60)}<a class="nm team-link" href="#nation-${code}">${esc(N(code).name)}</a><span class="muted small">#${worldRank(code)} in the world</span></div>`;
  let body;
  if (r) {
    const q = Math.max(7, r.innings);
    const cell = (s, i) => (r.line ? r.line[s][i] ?? '' : '');
    const row = (code, s) => `<tr><td>${team(code, { full: false, rank: false })}</td>${Array.from({ length: q }, (_, i) => `<td>${cell(s, i)}</td>`).join('')}<td class="tot">${r[s]}</td><td>${r.hits?.[s] ?? '–'}</td><td>${r.errors?.[s] ?? '–'}</td></tr>`;
    body = `
      <div class="box-score">${side(m.away)}<div style="text-align:center"><div class="box-big"><span class="${aw ? 'is-win' : ''}">${r.away}</span><span style="font-size:28px">–</span><span class="${aw ? '' : 'is-win'}">${r.home}</span></div><div class="gc-status">${statusText(r)}</div></div>${side(m.home)}</div>
      <div class="ls-wrap"><table class="ls"><thead><tr><th></th>${Array.from({ length: q }, (_, i) => `<th>${i + 1}</th>`).join('')}<th>R</th><th>H</th><th>E</th></tr></thead><tbody>${row(m.away, 'away')}${row(m.home, 'home')}</tbody></table></div>
      ${!r.line ? '<p class="small muted">Entered as a final score only, with no line score.</p>' : ''}
      ${m.points ? `<p style="margin-top:12px">World ranking points: <b>${esc(m.away)} ${signed(m.points.away)}</b> · <b>${esc(m.home)} ${signed(m.points.home)}</b></p>` : ''}`;
  } else {
    const q = 7 + extraInnings;
    const inputs = s => Array.from({ length: q }, (_, i) => `<td><input inputmode="numeric" data-ls="${s}" data-i="${i}" aria-label="${s} inning ${i + 1}"></td>`).join('');
    body = `
      <div class="box-score">${side(m.away)}<div class="box-big" style="font-size:30px">${m.neutral ? 'VS' : 'AT'}</div>${side(m.home)}</div>
      <p class="small muted" style="margin-top:0">Type a line score inning by inning (X for an unplayed bottom half), or skip it and just fill in R. H and E are optional.</p>
      <div class="ls-wrap"><table class="ls"><thead><tr><th></th>${Array.from({ length: q }, (_, i) => `<th>${i + 1}</th>`).join('')}<th>R</th><th>H</th><th>E</th></tr></thead><tbody>
        <tr><td>${team(m.away, { full: false, rank: false })}</td>${inputs('away')}<td><input class="wide" id="r-away" inputmode="numeric"></td><td><input id="h-away" inputmode="numeric"></td><td><input id="e-away" inputmode="numeric"></td></tr>
        <tr><td>${team(m.home, { full: false, rank: false })}</td>${inputs('home')}<td><input class="wide" id="r-home" inputmode="numeric"></td><td><input id="h-home" inputmode="numeric"></td><td><input id="e-home" inputmode="numeric"></td></tr>
      </tbody></table></div>
      <div class="row" style="margin-top:8px"><button class="btn sm" data-act="add-inning">+ Extra inning</button><label class="field" style="flex-direction:row;align-items:center;gap:6px">Innings (if no line score)<input id="r-inn" type="number" min="1" placeholder="7" style="width:4em"></label></div>`;
  }
  const locked = isLocked(c, m);
  modal.innerHTML = `
    <div class="modal-head">${eventBadge(c)}<h2>${esc(c.name)}</h2><button class="btn sm" data-act="close-modal">Close ✕</button></div>
    <div class="modal-body"><p class="muted" style="margin-top:0">${esc(m.stage)} · ${dayLabel(c.year, m.day)} · ${venueText(m)}${m.neutral ? '' : ` <span class="badge gold">${esc(N(m.home).name)} at home</span>`}</p>${body}</div>
    <div class="modal-foot">${r
      ? `${!locked ? `<button class="btn" data-act="clear" data-id="${m.id}">Clear &amp; re-enter</button>` : '<span class="small muted">Locked: later games depend on this result.</span>'}<span class="spacer"></span><button class="btn" data-act="close-modal">Done</button>`
      : `<button class="btn primary" data-act="save-score" data-id="${m.id}">Save result</button><button class="btn" data-act="sim-match" data-id="${m.id}">Simulate it</button><span class="spacer"></span><button class="btn" data-act="close-modal">Cancel</button>`}</div>`;
  if (!modal.open) modal.showModal();
}

modal.addEventListener('close', () => {
  modalMatch = null;
  extraInnings = 0;
});

function readEntry() {
  const g = sel => modal.querySelector(sel)?.value ?? '';
  const line = { away: [], home: [] };
  modal.querySelectorAll('[data-ls]').forEach(i => (line[i.dataset.ls][+i.dataset.i] = i.value.trim()));
  const hasLine = [...line.away, ...line.home].some(v => v !== '');
  return manualResult({
    away: g('#r-away'),
    home: g('#r-home'),
    innings: g('#r-inn'),
    line: hasLine ? line : null,
    hits: { away: g('#h-away'), home: g('#h-home') },
    errors: { away: g('#e-away'), home: g('#e-home') },
  });
}

// ---------- friendly form ----------
function openFriendly() {
  modalMatch = null;
  const opts = sel => Object.values(L.nations).sort((a, b) => a.name.localeCompare(b.name)).map(n => `<option value="${n.code}" ${n.code === sel ? 'selected' : ''}>${esc(n.name)}</option>`).join('');
  const d = nextDay(L) || 120;
  const date = new Date(Date.UTC(L.year, 0, d)).toISOString().slice(0, 10);
  modal.innerHTML = `<div class="modal-head"><h2>Schedule a friendly</h2><button class="btn sm" data-act="close-modal">Close ✕</button></div>
    <div class="modal-body"><div class="form-grid">
      <label class="field">Visitors<select id="fr-away">${opts(L.settings.managed[0] || 'JPN')}</select></label>
      <label class="field">Hosts<select id="fr-home">${opts('USA')}</select></label>
      <label class="field">Date<input type="date" id="fr-date" value="${date}" min="${L.year}-01-01" max="${L.year}-12-31"></label>
      <label class="check"><input type="checkbox" id="fr-neutral"> Neutral site</label></div>
      <p class="small muted">Friendlies count for the world ranking at importance ${L.settings.importance.friendly.group}.</p></div>
    <div class="modal-foot"><button class="btn primary" data-act="add-friendly">Add friendly</button><button class="btn" data-act="close-modal">Cancel</button></div>`;
  if (!modal.open) modal.showModal();
}

// ---------- actions ----------
const val = id => document.getElementById(id)?.value;

const actions = {
  sim(el) {
    if (L.year !== S.viewYear) S.viewYear = L.year;
    const res = simulate(L, el.dataset.scope, el.dataset.comp || null);
    if (res.stoppedAt) {
      const { match: m } = findMatch(L, res.stoppedAt);
      toast(`Paused for a managed nation: ${N(m.away).name} vs ${N(m.home).name}. Enter the score or simulate it.`);
      commit({ keepModal: true });
      openBox(res.stoppedAt);
      return;
    }
    toast(res.played ? `${res.played} game${res.played === 1 ? '' : 's'} simulated${res.day ? ` from ${dayLabel(L.year, res.day, { weekday: false })}` : ''}.` : 'Nothing left to simulate.');
    commit();
  },
  'sim-match'(el) {
    const { comp, match } = findMatch(L, el.dataset.id);
    if (match.result) return openBox(match.id);
    simMatch(L, comp, match);
    commit();
  },
  box(el) {
    extraInnings = 0;
    openBox(el.dataset.id);
  },
  'close-modal'() {
    modal.close();
  },
  'add-inning'() {
    extraInnings++;
    openBox(modalMatch);
  },
  'save-score'(el) {
    const { comp, match } = findMatch(L, el.dataset.id);
    try {
      recordResult(L, comp, match, readEntry());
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
      S.week = null;
      toast(`Welcome to ${L.year}.`);
      location.hash = '#home';
      commit();
    } catch (e) {
      toast(e.message, 'error');
    }
  },
  week(el) {
    S.week = +el.dataset.week;
    render();
  },
  filter(el) {
    S.filter = el.dataset.f;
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
  nsort(el) {
    S.nationSort = el.dataset.k;
    render();
  },
  'view-year'(el) {
    S.viewYear = +el.dataset.year;
    S.week = null;
    S.eventId = null;
    if (location.hash === el.dataset.to) render();
    else location.hash = el.dataset.to;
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
      toast(`Friendly added for ${dayLabel(L.year, m.day)}.`);
      commit();
    } catch (e) {
      toast(e.message, 'error');
    }
  },
  'toggle-managed'(el) {
    const c = el.dataset.code;
    const m = L.settings.managed;
    L.settings.managed = m.includes(c) ? m.filter(x => x !== c) : [...m, c];
    toast(L.settings.managed.includes(c) ? `${N(c).name} is managed: bulk sims stop at its games.` : `${N(c).name} is no longer managed.`);
    commit();
  },
  'save-nation'(el) {
    const n = N(el.dataset.code);
    const num = (id, lo, hi) => Math.max(lo, Math.min(hi, Math.round(+val(id) || lo)));
    n.name = val('ed-name').trim() || n.name;
    n.city = val('ed-city').trim() || n.city;
    n.confed = val('ed-confed');
    n.rating = { off: num('ed-off', 10, 99), pit: num('ed-pit', 10, 99), def: num('ed-def', 10, 99) };
    n.potential = num('ed-pot', 10, 99);
    const elo = +val('ed-elo');
    if (Number.isFinite(elo)) n.elo = elo;
    const cols = [val('ed-c0'), val('ed-c1'), val('ed-c2')];
    n.flag = { orient: val('ed-orient'), colors: document.getElementById('ed-two').checked || val('ed-orient') === 'd' ? cols.slice(0, 2) : cols };
    refreshAllPoints(L);
    toast('Saved.');
    commit();
  },
  'add-nation'() {
    try {
      addNation(L, { code: val('nn-code'), name: val('nn-name')?.trim(), city: val('nn-city')?.trim(), confed: val('nn-confed'), overall: val('nn-ovr'), colors: [val('nn-c1'), val('nn-c2'), val('nn-c3')] });
      toast('Nation added.');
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
    let nl = Math.max(4, Math.min(16, +val('st-nl') || 12));
    if (nl % 2) nl++;
    L.settings.nationsLeagueSize = nl;
    toast('Saved. New values apply from the next game played.');
    commit();
  },
  'save-hosts'() {
    document.querySelectorAll('[data-host]').forEach(s => (L.hosts[s.dataset.host] = s.value));
    L.hostCities = L.hostCities || {};
    document.querySelectorAll('[data-hostcity]').forEach(i => {
      if (i.value.trim()) L.hostCities[i.dataset.hostcity] = i.value.trim();
    });
    toast('Hosts saved.');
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
      el.textContent = 'Click again to replace this dynasty';
      toast('This replaces your current save. Download or copy it first if you want to keep it.');
      return;
    }
    L = newLeague();
    S.viewYear = L.year;
    bind();
    location.hash = '#home';
    commit();
  },
};

function loadInto(l) {
  if (!l || !l.nations || !l.competitions) throw new Error('Not a WFF Dynasty save.');
  if (l.version !== 2) throw new Error('This save is from an older version of WFF Dynasty and can’t be loaded.');
  L = l;
  saveLeague(L);
  S.viewYear = L.year;
  bind();
  toast('Save loaded.');
  location.hash = '#home';
  render();
}

document.addEventListener('click', e => {
  // A team link inside a clickable card navigates instead of opening the box score.
  const link = e.target.closest('a[href^="#"]');
  if (link && link.closest('[data-act="box"]') && !link.matches('[data-act]')) {
    if (modal.open) modal.close();
    return;
  }
  const el = e.target.closest('[data-act]');
  if (el) {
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
  if (e.key === 'Enter' && e.target.matches('article.gc, .ts-row, .bgame')) actions.box(e.target);
  if (e.key === 'Enter' && modal.open && e.target.matches('.ls input, #r-inn')) {
    const btn = modal.querySelector('[data-act="save-score"]');
    if (btn) actions['save-score'](btn);
  }
});

document.addEventListener('change', e => {
  if (e.target.id === 'year-select') {
    S.viewYear = +e.target.value;
    S.week = null;
    S.eventId = null;
    if (location.hash.startsWith('#event-')) location.hash = '#events';
    else render();
  }
  if (e.target.id === 'import-file' && e.target.files[0]) {
    importLeague(e.target.files[0]).then(loadInto).catch(err => toast(err.message, 'error'));
  }
});

window.addEventListener('hashchange', () => {
  render();
  if (location.hash !== '#settings-formula') window.scrollTo(0, 0);
});
render();
