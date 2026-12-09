// Page views for the federation. Each returns an HTML string for #app.
import {
  yearCompetitions, findCompetition, ensureStarted, overall, nextDay, dayLabel, dayDate, yearComplete,
  isConfedYear, isWorldCupYear, isOlympicYear, nationsInConfed, roadTo, entrantsReady, confedQualRules, confedQualPlan, lcqPlan, hostDecisions, divLetter, divisionSizes, cupDivSize, cupRules, majorKeys, majorOpen, majorComp, eventWindow, hostCity,
} from './engine/league.js?v=20261208231151';
import { youthView, youthTeam, youthRanking, incomingTalent, youthHostDecisions } from './engine/youth.js?v=20261208231151';
import { rankingTable, BONUS_WEIGHTS, confedCoef, PROVISIONAL_GAMES } from './engine/rankings.js?v=20261208231151';
import { groupStandings, canEdit, drawComplete, hasCeremony, poolWeekOffsets, NL_TRAVEL_DAYS, bracketSources, sourceLabel, defaultBracket, koLabel, playoffPlan, seriesScore, PLAYOFF_TRAVEL_DAYS } from './engine/tournament.js?v=20261208231151';
import { scheduleDay, viewerZoneName } from './engine/time.js?v=20261208231151';
import {
  headToHead, titles, recordBook, playedGames, record, finishText, teamView, FAMILIES, rankAt, rankStats, form, ordinal,
  tournamentRecord, titleHolders, appearances, weeksAtTop,
} from './engine/records.js?v=20261208231151';
import {
  esc, fmt, signed, flag, team, confBadge, eventBadge, statusBadge, moveArrow, matchRow, bracket, ratingBars,
  rankChart, teamColors, worldRank, confedColor, EVENT_COLORS, EVENT_LABEL, trophy, timeline, compLabel, dateBlock,
} from './ui.js?v=20261208231151';

let L, S;
export function bindViews(league, state) {
  L = league;
  S = state;
}
const N = c => L.nations[c];
const pct = (w, l) => (w + l ? (w / (w + l)).toFixed(3).replace(/^0/, '') : '.000');
const familyOf = k => FAMILIES.find(f => f.key === k);
export function shortLabel(label) {
  return label.replace(/^20(\d\d) /, "'$1 ").replace('Confederation Championships', 'Confeds').replace('Confederation Qualifiers', 'Conf. Q').replace('Challenger Cup Qualifiers', 'CC Q').replace('Last-Chance Qualifier', 'LCQ').replace('Nations League', 'NL').replace('Challenger Cup', 'CC').replace('World Cup', 'WC').replace('Olympics', 'OG').replace(' Championship', '');
}
function yearPhase(y) {
  if (isOlympicYear(y)) return 'Olympic year';
  if (isWorldCupYear(y)) return 'World Cup year';
  if (isConfedYear(y)) return 'Confederation Championships year';
  return '';
}
function eventSpan(c) {
  const days = c.matches.map(m => m.day);
  const a = days.length ? Math.min(...days) : c.start;
  let b = days.length ? Math.max(...days) : c.start;
  if (c.status !== 'done') b = Math.max(b, c.type === 'nationsleague' ? c.start + 30 : c.start + (c.format.groups ? 3 + Math.log2(c.format.koSize || 2) : Math.log2(c.format.koSize || 2) - 1));
  return [a, b];
}
function eventDates(c) {
  const [a, b] = eventSpan(c).map(d => dayDate(c.year, d));
  return a.mon === b.mon ? `${a.dom}–${b.dom} ${a.mon} ${c.year}` : `${a.dom} ${a.mon} – ${b.dom} ${b.mon} ${c.year}`;
}
function hostLine(c) {
  if (c.type === 'nationsleague') return `${[...new Set(c.poolHosts.flat())].length} host cities · Finals in ${esc(N(c.finalsHost)?.city || '')}`;
  if (c.type === 'friendly') return 'Various venues';
  if (!c.host && (c.lazy === 'lcq' || c.lazy === 'cc' || c.lazy === 'cf')) return 'Host named once the field is set';
  if (c.format.groupHosts) return c.groupHosts ? `Groups hosted in ${[...new Set(c.groupHosts.map(h => N(h).city))].map(esc).join(' · ')}` : 'Each group hosted by its top-ranked nation';
  return c.host ? `${esc(c.city)}, ${esc(N(c.host).name)}` : '';
}
const PRESTIGE = ['olympics', 'worldcup', 'confed', 'nationsleague', 'challenger'];
function featured(year) {
  const all = yearCompetitions(L, year);
  const cs = all.filter(c => PRESTIGE.includes(c.type)).length ? all.filter(c => PRESTIGE.includes(c.type)) : all;
  const rank = c => PRESTIGE.indexOf(c.type);
  const live = cs.filter(c => c.status === 'active').sort((a, b) => rank(a) - rank(b))[0];
  if (live) return live;
  const next = cs.filter(c => c.status === 'scheduled').sort((a, b) => a.start - b.start || rank(a) - rank(b))[0];
  if (next) return next;
  return cs.slice().sort((a, b) => rank(a) - rank(b))[0];
}
function prevRelease() {
  const h = L.rankHistory;
  if (h.length < 2) return {};
  const prev = h[h.length - 2].points;
  const out = {};
  Object.keys(prev).sort((a, b) => prev[b] - prev[a]).forEach((c, i) => (out[c] = { rank: i + 1, pts: prev[c] }));
  return out;
}
function formPills(code, n = 5) {
  return `<span class="form">${form(L, code, n).map(f => `<i class="${f.won ? 'w' : 'l'}" title="${f.won ? 'W' : 'L'} ${f.f}-${f.a} vs ${esc(N(f.opp).name)}">${f.won ? 'W' : 'L'}</i>`).join('') || '<span class="muted small">—</span>'}</span>`;
}
const nextOf = { u18wc: y => (y % 2 ? y + 2 : y + 1), u15wc: y => (y % 2 ? y + 2 : y + 1), u18conf: y => (y % 2 ? y + 1 : y + 2), u15conf: y => (y % 2 ? y + 1 : y + 2), u18confqual: y => (y % 2 ? y + 1 : y + 2), u15confqual: y => (y % 2 ? y + 1 : y + 2), confedcup: y => y + 1, lcq: y => (y % 2 ? y + 2 : y + 1), confedqual: y => (y % 2 ? y + 1 : y + 2), ccqual: y => y + 1, olympics: y => y + (4 - (y % 4) || 4), worldcup: y => y + ((6 - (y % 4)) % 4 || 4), confed: y => (y % 2 ? y + 2 : y + 1), nationsleague: y => y + 1, challenger: y => y + 1 };

// ======================= OVERVIEW =======================
export function home() {
  const y = L.year;
  const f = featured(y);
  const d = nextDay(L);
  const done = yearComplete(L);
  const prev = prevRelease();
  const top = rankingTable(L).slice(0, 10);
  const lastDay = playedGames(L, c => c.year === y).slice(-1)[0];
  const showDay = d != null ? d : lastDay?.match.day;
  const dayGames = [];
  if (showDay != null) for (const c of yearCompetitions(L, y, { friendlies: true })) for (const m of c.matches) if (m.day === showDay) dayGames.push({ comp: c, match: m });
  const recent = playedGames(L, c => c.year === y).slice(-6).reverse();
  const road = roadTo(L);
  const holders = titleHolders(L);
  const decisions = [...hostDecisions(L), ...youthHostDecisions(L)];
  return `
  ${featureBanner(f)}
  ${decisions.length ? `<section class="card decision"><div class="card-head"><h2>Hosts to choose</h2></div>${decisions.map(x => { if (x.youth) return `<div class="decision-row"><span>${eventBadge(L.competitions.find(c => c.id === x.comp))} <b>${esc(x.name)}</b> <span class="muted small">· starts ${dayLabel(y, x.by, { weekday: false })}. The host plays automatically.</span></span><button class="btn gold sm" data-act="open-yhost" data-comp="${x.comp}">Choose host</button></div>`; const cf = L.confeds.find(c => c.id === x.cf); return `<div class="decision-row"><span>${confBadge(x.cf)} <b>${x.year} ${esc(cf.short)} Championship</b> <span class="muted small">· needed before its qualifying starts ${dayLabel(y, x.by, { weekday: false })}. The host qualifies automatically.</span></span><button class="btn gold sm" data-act="open-host" data-cf="${x.cf}" data-year="${x.year}">Choose host</button></div>`; }).join('')}</section>` : ''}
  <div class="ov-grid">
    <section class="card">
      <div class="card-head"><h2>Match centre</h2><span class="muted">${showDay != null ? dayLabel(y, showDay) : ''}</span><a class="more" href="#matches">All matches →</a></div>
      ${openingDraws(showDay)}
      ${dayGames.length ? timedMatches(dayGames, y) : openingCount(showDay) ? '' : done ? `<div class="empty">The ${y} international calendar is complete.<br><button class="btn gold" data-act="advance" style="margin-top:12px">Begin ${y + 1} ▶</button></div>` : `<div class="empty">${f ? `The ${esc(f.name)} opens ${dayLabel(y, f.start)}.` : ''}<br>The draw for each event is made on its opening day.</div>`}
      ${recent.length && d != null ? `<h3 style="margin-top:18px">Latest results</h3><div class="mc-list">${recent.map(g => matchRow(g.comp, g.match, { showComp: true, showDate: true })).join('')}</div>` : ''}
    </section>
    <section class="card">
      <div class="card-head"><h2>World Ranking</h2><a class="more" href="#ranking">Full ranking →</a></div>
      <table class="wr-mini"><tbody>${top.map((n, i) => `<tr class="clickable" data-href="#nation-${n.code}"><td class="pos">${i + 1}</td><td>${moveArrow(prev[n.code] ? prev[n.code].rank - (i + 1) : 0)}</td><td>${team(n.code)}</td><td class="num b">${fmt(n.points, 2)}</td></tr>`).join('')}</tbody></table>
      <p class="small muted" style="margin:10px 0 0">Latest release: ${esc(L.rankHistory[L.rankHistory.length - 1]?.label || '')}</p>
    </section>
  </div>
  <div class="ov-grid" style="margin-top:16px">
    ${road ? roadCard(road) : '<div></div>'}
    <section class="card">
      <div class="card-head"><h2>Title holders</h2><a class="more" href="#honours">Honours →</a></div>
      <div class="holders">${holders.map(h => `<a class="holder" href="${h.comp ? `#c-${h.comp.id}` : `#family-${h.confed ? `confed-${h.confed.id}` : h.family.key}`}">${trophy(h.family.key, 34)}<span class="h-what">${esc(h.confed ? `${h.confed.short} Championship` : h.family.short)}<small>${h.comp ? h.comp.year : 'Not yet played'}</small></span>${h.comp ? team(h.comp.placements[0], { link: false }) : '<span class="muted">—</span>'}</a>`).join('')}</div>
    </section>
  </div>
  <section class="card" style="margin-top:16px"><div class="card-head"><h2>News</h2></div>
    <ul class="news">${L.log.slice(0, 8).map(e => `<li><span class="when">${e.day && e.day < 366 ? dayLabel(e.year, e.day, { weekday: false }) + ' ' : ''}${e.year}</span><span>${esc(e.text)}</span></li>`).join('') || '<li class="muted">The World Fastpitch Federation era begins in 2021.</li>'}</ul></section>`;
}

function openingCount(day) {
  return day == null ? 0 : yearCompetitions(L).filter(c => c.status === 'scheduled' && c.start === day).length;
}
function openingDraws(day) {
  if (day == null) return '';
  const cs = yearCompetitions(L).filter(c => c.status === 'scheduled' && c.start === day);
  if (!cs.length) return '';
  return `<div class="hint" style="margin-bottom:12px"><b>Opening day${cs.length > 1 ? 's' : ''}:</b> ${cs.map(c => `${eventBadge(c)} <a href="#" data-act="goto-draw" data-comp="${c.id}">${c.draw && c.draw.kind === 'pots' && !drawComplete(c) ? 'run the draw' : 'see the draw'}</a>`).join(' · ')}<br><span class="small muted">Any draw you don't run is completed automatically when you play the day.</span></div>`;
}

function featureBanner(c) {
  if (!c) return '';
  const [a] = eventSpan(c);
  const d = nextDay(L);
  let status;
  if (c.status === 'done') status = `<div class="fb-champ">${trophy(c.type, 44)}<div><small>Champion</small><b>${esc(N(c.placements[0]).name)}</b></div>${flag(c.placements[0], 72)}</div>`;
  else if (c.status === 'active') {
    const played = c.matches.filter(m => m.result).length;
    status = `<div class="fb-count"><span class="badge live">Live</span><b>${played}</b><span>of ${c.matches.length} matches played</span></div>`;
  } else {
    const days = d != null ? a - d : 0;
    status = days > 0 ? `<div class="fb-count"><b>${days}</b><span>day${days === 1 ? '' : 's'} to go</span></div>` : '<div class="fb-count"><b>Today</b><span>Opening day</span></div>';
  }
  return `<section class="feature" style="--ec:${EVENT_COLORS[c.type]}">
    <div class="fb-main">
      <div class="fb-kicker">${esc(yearPhase(c.year))} · ${esc(compLabel(c))}</div>
      <h1>${esc(c.name)}</h1>
      <div class="fb-meta">${c.host ? flag(c.host, 28) : ''}<span>${hostLine(c)}</span><span class="dot">·</span><span>${eventDates(c)}</span><span class="dot">·</span><span>${c.entrants.length} nations</span></div>
      <div class="row" style="margin-top:16px">${c.status === 'scheduled' && c.draw && !drawComplete(c) ? `<button class="btn gold" data-act="goto-draw" data-comp="${c.id}">🎱 Run the draw</button><a class="btn ghost-light" href="#c-${c.id}">Competition hub</a>` : `<a class="btn gold" href="#c-${c.id}">Competition hub</a>`}<a class="btn ghost-light" href="#competitions">${L.year} calendar</a></div>
    </div>
    ${status}
  </section>`;
}

function roadCard(r) {
  return `<section class="card road"><div class="card-head"><h2>Road to ${esc(r.isWC ? 'the World Cup' : 'the Olympics')} ${r.year}</h2>${r.final ? `<a class="more" href="#c-${r.comp.id}">Field confirmed →</a>` : ''}</div>
    <p class="small muted" style="margin-top:0">${r.size} nations${r.host ? ` · host ${esc(N(r.host).name)} (${esc(r.city)}) qualifies automatically` : ''}.${r.final ? '' : ' Places not yet decided are projected from the world ranking.'}</p>
    <div class="road-rows">${r.rows.map(row => `<div class="road-row"><span class="road-cf">${confBadge(row.confed.id)}<small>${row.slots} place${row.slots === 1 ? '' : 's'}</small></span><span class="road-picks">${row.picks.map(c => `<a class="qchip ${row.decided ? 'in' : 'proj'}" href="#nation-${c}">${flag(c, 20)}${esc(c)}</a>`).join('')}</span><span class="small ${row.decided ? 'good' : 'muted'}">${row.decided ? `Decided ${row.champ.year}` : row.champ ? (row.champ.status === 'active' ? 'Championship live' : `Championship from ${dayLabel(row.champ.year, row.champ.start, { weekday: false })}`) : 'Projected'}</span></div>`).join('')}
    ${r.lcq ? `<div class="road-row"><span class="road-cf"><span class="cbadge" style="--cc:#8e3b8e">Last chance</span><small>${r.lcq.places} place${r.lcq.places === 1 ? '' : 's'}</small></span><span class="road-picks">${r.lcq.qualified ? r.lcq.qualified.map(c => `<a class="qchip in" href="#nation-${c}">${flag(c, 20)}${esc(c)}</a>`).join('') : r.lcq.entrants ? r.lcq.entrants.map(c => `<a class="qchip proj" href="#nation-${c}">${flag(c, 20)}${esc(c)}</a>`).join('') : '<span class="muted small">Field set after the confederation championships</span>'}</span><span class="small ${r.lcq.qualified ? 'good' : 'muted'}">${r.lcq.comp ? `<a href="#c-${r.lcq.comp.id}">${r.lcq.qualified ? 'Decided' : r.lcq.entrants ? 'Contenders' : 'Last-Chance Qualifier'}</a>${r.lcq.comp.status === 'scheduled' ? ` · ${dayLabel(r.lcq.comp.year, r.lcq.comp.start, { weekday: false })}` : ''}` : ''}</span></div>` : ''}
    ${r.wild.length ? `<div class="road-row"><span class="road-cf"><span class="cbadge" style="--cc:#5d6078">Wildcard</span><small>by ranking</small></span><span class="road-picks">${r.wild.map(c => `<a class="qchip ${r.final ? 'in' : 'proj'}" href="#nation-${c}">${flag(c, 20)}${esc(c)}</a>`).join('')}</span><span class="small muted">Best-ranked of the rest</span></div>` : ''}</div>
  </section>`;
}

/** A day's games in the order they start (all at local evening times), with your time and local time. */
function timedMatches(games, year) {
  const sch = scheduleDay(L, year, games);
  const sorted = games.slice().sort((a, b) => sch.get(a.match.id).utc - sch.get(b.match.id).utc || a.comp.start - b.comp.start);
  let last = null;
  const rows = sorted.map(g => {
    const t = sch.get(g.match.id);
    const sep = last != null && t.utc !== last ? ' tsep' : '';
    last = t.utc;
    return matchRow(g.comp, g.match, { showComp: true, time: t }).replace('class="mr"', `class="mr${sep}"`);
  });
  return `<p class="small muted" style="margin:0 0 8px">In start order. Big times are your time (${esc(viewerZoneName())}); the small line is the local time at the venue. Each venue's last games start at 6:00 PM local, earlier ones every 2½ hours (busy venues use more than one field).</p><div class="mc-list timed">${rows.join('')}</div>`;
}

function groupedMatches(games, opts = {}) {
  const byComp = [];
  for (const g of games) {
    const last = byComp[byComp.length - 1];
    if (last && last.comp === g.comp) last.games.push(g);
    else byComp.push({ comp: g.comp, games: [g] });
  }
  return byComp.map(b => `<div class="mc-group"><div class="mc-head" style="--ec:${EVENT_COLORS[b.comp.type]}">${eventBadge(b.comp)}<a href="#c-${b.comp.id}">${esc(b.comp.name)}</a><span class="muted">${esc([...new Set(b.games.map(g => (g.match.venue ? g.match.venue.city : 'Neutral venue')))].join(' · '))}</span></div><div class="mc-list">${b.games.map(g => matchRow(g.comp, g.match, opts)).join('')}</div></div>`).join('');
}

// ======================= MATCH CENTRE =======================
export function matches() {
  const y = S.viewYear;
  const comps = yearCompetitions(L, y, { friendlies: true });
  const days = [...new Set(comps.flatMap(c => c.matches.map(m => m.day)))].sort((a, b) => a - b);
  const nd = y === L.year ? nextDay(L) : null;
  if (nd != null && !days.includes(nd)) {
    days.push(nd);
    days.sort((a, b) => a - b);
  }
  const day = S.day != null && days.includes(S.day) ? S.day : nd != null ? nd : days[days.length - 1];
  S.day = day; // stay on this day after its games are played; move with the arrows or the date strip
  const filt = S.filter || 'all';
  const pass = (c, m) => {
    if (filt === 'all') return true;
    if (filt === 'top10') return worldRank(m.away) <= 10 || worldRank(m.home) <= 10;
    if (filt === 'managed') return L.settings.managed.includes(m.away) || L.settings.managed.includes(m.home);
    if (filt === 'senior') return !c.age;
    if (filt === 'youth') return !!c.age;
    if (filt.startsWith('ev:')) return c.type === filt.slice(3);
    if (filt.startsWith('cf:')) return N(m.away).confed === filt.slice(3) || N(m.home).confed === filt.slice(3);
    return true;
  };
  const games = [];
  for (const c of comps) for (const m of c.matches) if (m.day === day && pass(c, m)) games.push({ comp: c, match: m });
  const total = comps.reduce((s, c) => s + c.matches.length, 0);
  const final = comps.reduce((s, c) => s + c.matches.filter(m => m.result).length, 0);
  const i = days.indexOf(day);
  const opening = comps.filter(c => c.status === 'scheduled' && c.start === day);
  const isCur = y === L.year;
  const types = [...new Set(comps.map(c => c.type))];
  const strip = days.map(d => {
    const dd = dayDate(y, d);
    const n = comps.reduce((s, c) => s + c.matches.filter(m => m.day === d).length, 0);
    const allDone = n && comps.every(c => c.matches.filter(m => m.day === d).every(m => m.result));
    return `<button class="day ${d === day ? 'active' : ''} ${allDone ? 'done' : ''} ${d === nd ? 'next' : ''}" data-act="day" data-day="${d}"><small>${dd.wd}</small><b>${dd.dom}</b><small>${dd.mon}</small></button>`;
  }).join('');
  return `
  <div class="page-head"><h1>Match Centre</h1><span class="sub">${y} · ${final} of ${total} matches played</span><span class="spacer"></span>
    <select data-act-change="view-year" aria-label="Year">${[...new Set(L.competitions.map(c => c.year))].sort((a, b) => b - a).map(v => `<option ${v === y ? 'selected' : ''}>${v}</option>`).join('')}</select>
    ${isCur ? '<button class="btn" data-act="friendly-form">+ Arrange a friendly</button>' : ''}</div>
  ${days.length ? `<div class="daystrip-wrap"><button class="btn sm" data-act="day" data-day="${days[Math.max(0, i - 1)]}" aria-label="Previous match day">◀</button><div class="daystrip" id="daystrip">${strip}</div><button class="btn sm" data-act="day" data-day="${days[Math.min(days.length - 1, i + 1)]}" aria-label="Next match day">▶</button></div>` : ''}
  <div class="filters">
    ${[['all', 'All matches'], ...(comps.some(c => c.age) ? [['senior', 'Senior'], ['youth', 'Youth']] : []), ['top10', 'Top-10 nations'], ...(L.settings.managed.length ? [['managed', '★ My nations']] : [])].map(([k, l]) => `<button class="fchip ${filt === k ? 'active' : ''}" data-act="filter" data-f="${k}">${l}</button>`).join('')}
    <span class="fsep"></span>${types.map(t => `<button class="fchip ${filt === 'ev:' + t ? 'active' : ''}" data-act="filter" data-f="ev:${t}"><i class="sw" style="background:${EVENT_COLORS[t]}"></i>${EVENT_LABEL[t]}</button>`).join('')}
    <span class="fsep"></span>${L.confeds.map(c => `<button class="fchip ${filt === 'cf:' + c.id ? 'active' : ''}" data-act="filter" data-f="cf:${c.id}">${esc(c.short)}</button>`).join('')}
  </div>
  <section class="card">
    <div class="card-head"><h2>${day != null ? dayLabel(y, day) : 'No matches'}</h2><span class="muted">${games.length} match${games.length === 1 ? '' : 'es'}</span>
      <div class="seg" style="margin-left:8px"><button class="${(S.mcView || 'time') === 'time' ? 'active' : ''}" data-act="mc-view" data-v="time">By start time</button><button class="${S.mcView === 'comp' ? 'active' : ''}" data-act="mc-view" data-v="comp">By competition</button></div>
      ${isCur && day === nd && !yearComplete(L) ? '<span class="more"><button class="btn primary sm" data-act="sim" data-scope="day">Play this match day</button></span>' : ''}</div>
    ${opening.map(c => `<div class="hint" style="margin-bottom:10px">${eventBadge(c)} <b>${esc(c.name)}</b> opens today: ${hostLine(c)}. ${c.draw ? `<a href="#" data-act="goto-draw" data-comp="${c.id}">Run the draw</a>, or it is completed automatically when you play the day.` : 'The draw is made automatically when you play the day.'}</div>`).join('')}
    ${games.length ? ((S.mcView || 'time') === 'time' ? timedMatches(games, y) : groupedMatches(games)) : `<div class="empty">${opening.length ? 'Matches appear once the draw is made. Play the day to begin.' : 'No matches for this filter.'}</div>`}
  </section>`;
}

// ======================= COMPETITIONS =======================
export function competitions() {
  const y = S.viewYear;
  const comps = yearCompetitions(L, y);
  const years = [...new Set(L.competitions.map(c => c.year))].sort((a, b) => b - a);
  const nd = y === L.year ? nextDay(L) : null;
  return `
  <div class="page-head"><h1>Competitions</h1><span class="sub">The WFF international calendar</span></div>
  <section class="card">
    <div class="card-head"><h2>${y} calendar</h2><span class="muted">${esc(yearPhase(y))}</span><span class="more"><select data-act-change="view-year" aria-label="Year">${years.map(v => `<option ${v === y ? 'selected' : ''}>${v}</option>`).join('')}</select></span></div>
    ${timeline(y, comps, nd)}
    <div class="ed-list">${comps.map(c => `<a class="ed" href="#c-${c.id}" style="--ec:${EVENT_COLORS[c.type]}">${trophy(c.type, 30)}<span class="ed-main"><b>${esc(c.name)}</b><small>${hostLine(c)} · ${eventDates(c)}</small></span>${c.status === 'done' ? `<span class="ed-champ">${team(c.placements[0], { link: false })}</span>` : statusBadge(c)}</a>`).join('')}</div>
  </section>
  <div class="fam-grid">${FAMILIES.filter(f => !f.qual && !f.youth).map(f => familyCard(f)).join('')}</div>
  <h2 style="margin-top:26px">Youth competitions</h2>
  <div class="fam-grid" style="margin-top:0">${FAMILIES.filter(f => f.youth).map(f => familyCard(f)).join('')}</div>
  <h2 style="margin-top:26px">Qualifying competitions</h2>
  <div class="fam-grid" style="margin-top:0">${FAMILIES.filter(f => f.qual && !f.youth).map(f => familyCard(f)).join('')}</div>`;
}

function familyCard(f) {
  const eds = L.competitions.filter(c => c.type === f.key);
  const done = eds.filter(c => c.status === 'done');
  const last = done[done.length - 1];
  const next = eds.find(c => c.status !== 'done');
  const counts = {};
  done.forEach(c => (counts[c.placements[0]] = (counts[c.placements[0]] || 0) + 1));
  const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  const lastQ = done.slice(-L.confeds.length).flatMap(c => c.qualified || []);
  return `<a class="card fam" href="#family-${f.key}" style="--ec:${EVENT_COLORS[f.key]}">
    <div class="fam-top">${trophy(f.key, 52)}<div><h3>${esc(f.name)}</h3><small class="muted">${esc(f.every)}</small></div></div>
    <dl>
      ${f.qual ? `<dt>Latest qualifiers</dt><dd>${lastQ.length ? lastQ.slice(0, 6).map(c => flag(c, 22)).join(' ') : '—'}</dd>` : `<dt>Holder</dt><dd>${last ? ((f.key === 'confed' || f.key.endsWith('conf')) ? 'One per confederation' : team(last.placements[0], { link: false })) : '—'}</dd>
      <dt>Most titles</dt><dd>${best && f.key !== 'confed' ? `${team(best[0], { link: false })} <span class="muted">× ${best[1]}</span>` : '—'}</dd>`}
      <dt>Next</dt><dd>${next ? `${next.year} · ${dayLabel(next.year, next.start, { weekday: false })}` : nextOf[f.key](L.year)}</dd>
      <dt>Editions</dt><dd>${done.length}</dd>
    </dl></a>`;
}

export function family(key) {
  // Confederation championships: an index, and one history page per confederation (family-confed-PA…).
  const [type, cfId] = key.includes('-') && PER_CONFED[key.split('-')[0]] ? key.split('-') : key.startsWith('confedcup-') ? ['confedcup', key.slice(10)] : [key, null];
  const f = familyOf(type);
  if (!f) return '<div class="card empty">Competition not found.</div>';
  if (PER_CONFED[type] && !cfId) return confedChampsIndex(f, type);
  if (type === 'confedcup') return cfId ? cupHistory(f, cfId) : cupIndex(f);
  const cf = cfId ? L.confeds.find(x => x.id === cfId) : null;
  if (cfId && !cf) return '<div class="card empty">Confederation not found.</div>';
  const eds = L.competitions.filter(c => c.type === type && (!cf || c.confed === cf.id)).slice().reverse();
  const title = cf ? (type === 'confed' ? `${cf.name} Championship` : `${cf.short} ${PER_CONFED[type]}`) : f.name;
  const medals = {};
  eds.filter(c => c.status === 'done').forEach(c => c.placements.slice(0, 3).forEach((p, i) => ((medals[p] = medals[p] || [0, 0, 0])[i]++)));
  const mrows = Object.entries(medals).sort((a, b) => b[1][0] - a[1][0] || b[1][1] - a[1][1] || b[1][2] - a[1][2]);
  const others = cf ? L.confeds.filter(x => x.id !== cf.id && L.competitions.some(c => c.type === type && c.confed === x.id)) : [];
  return `
  <section class="feature small" style="--ec:${EVENT_COLORS[type]}"><div class="fb-main"><div class="fb-kicker"><a href="#competitions">Competitions</a>${cf ? ` · <a href="#family-${type}">${esc(f.name)}</a>` : ''}</div><h1>${esc(title)}</h1><div class="fb-meta"><span>${esc(f.every)}</span><span class="dot">·</span><span>${(n => `${n} edition${n === 1 ? '' : 's'} completed`)(eds.filter(c => c.status === 'done').length)}</span>${cf ? `<span class="dot">·</span><a href="#confed-${cf.id}">${esc(cf.short)} →</a>` : ''}</div></div>${cf ? `<div class="fb-badge">${confBadge(cf.id, { link: false })}</div>` : trophy(type, 84)}</section>
  ${others.length ? `<div class="chips" style="margin:-4px 0 14px">${others.map(x => `<a class="chip" href="#family-${type}-${x.id}">${esc(x.short)} ${PER_CONFED[type]}</a>`).join('')}</div>` : ''}
  <div class="ov-grid">
  ${f.qual ? `<section class="card"><h2>Editions</h2><div class="table-wrap"><table><thead><tr><th>Edition</th><th>Host</th><th>Qualified</th><th>For</th></tr></thead><tbody>${eds.map(c => `<tr class="clickable" data-href="#c-${c.id}"><td class="b">${c.year} ${esc(c.confed ? L.confeds.find(x => x.id === c.confed)?.short || '' : '')}</td><td>${c.host ? team(c.host, { link: false, size: 18 }) : ''}</td><td>${c.status === 'done' ? (c.qualified || []).map(q => team(q, { size: 18 })).join(' ') : statusBadge(c)}</td><td class="small muted">${esc(qualTarget(c))}</td></tr>`).join('')}</tbody></table></div></section>` : ''}
  ${f.qual ? '' : `<section class="card"><h2>Roll of honour</h2><div class="table-wrap"><table><thead><tr><th>Edition</th><th>Host</th><th>Champion</th><th>Final</th><th>Runner-up</th><th>Third</th></tr></thead><tbody>
    ${eds.map(c => { const fin = c.matches.find(m => m.stage === 'Final' && m.result); return `<tr class="clickable" data-href="#c-${c.id}"><td class="b">${cf ? c.year : esc(c.type === 'confed' ? c.short.replace(' Championship', '') + ' ' + c.year : c.type.endsWith('conf') ? `${L.confeds.find(x => x.id === c.confed)?.short || ''} ${c.year}` : c.year)}</td><td>${c.host ? team(c.host, { link: false, size: 18 }) : c.type === 'nationsleague' ? `<span class="small">Finals: ${esc(N(c.finalsHost).city)}</span>` : ''}</td>${c.status === 'done' ? `<td>🥇 ${team(c.placements[0])}</td><td class="small">${fin ? `${Math.max(fin.result.away, fin.result.home)}–${Math.min(fin.result.away, fin.result.home)}${fin.result.extra ? ` (${fin.result.innings} inn.)` : ''}` : ''}</td><td>${team(c.placements[1], { size: 18 })}</td><td>${c.placements[2] ? team(c.placements[2], { size: 18 }) : ''}</td>` : `<td colspan="4">${statusBadge(c)}</td>`}</tr>`; }).join('')}
  </tbody></table></div></section>`}
  ${f.qual ? '' : `<section class="card"><h2>Medal table</h2>${mrows.length ? `<table><thead><tr><th>Nation</th><th class="num">🥇</th><th class="num">🥈</th><th class="num">🥉</th></tr></thead><tbody>${mrows.map(([c, m]) => `<tr><td>${team(c)}</td><td class="num b">${m[0]}</td><td class="num">${m[1]}</td><td class="num">${m[2]}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">No completed editions yet.</p>'}</section>`}
  </div>
  ${f.qual ? '' : eventRecords(eds)}`;
}

/** Events held in every confederation: an index, and one history page each (family-u18conf-PA…). */
const PER_CONFED = { confed: 'Championship', u18conf: 'U-18 Championship', u15conf: 'U-15 Championship', u18confqual: 'U-18 Qualifiers', u15confqual: 'U-15 Qualifiers' };

/** Index of the confederation championships: one card per confederation, each opening its history. */
function confedChampsIndex(f, type = 'confed') {
  const cards = L.confeds.map(cf => {
    const eds = L.competitions.filter(c => c.type === type && c.confed === cf.id);
    const done = eds.filter(c => c.status === 'done');
    const last = done[done.length - 1];
    const next = eds.find(c => c.status !== 'done');
    const counts = {};
    done.forEach(c => (counts[c.placements[0]] = (counts[c.placements[0]] || 0) + 1));
    const qual = !!f.qual;
    const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    return `<a class="card fam" href="#family-${type}-${cf.id}" style="--ec:${EVENT_COLORS[type]}">
      <div class="fam-top">${trophy(type, 52)}<div><h3>${esc(cf.short)} ${PER_CONFED[type]}</h3><small class="muted">${esc(cf.name)}</small></div></div>
      ${qual ? `<dl><dt>Last qualified</dt><dd>${last ? `${(last.qualified || []).map(q => flag(q, 18)).join(' ')} <span class="muted">${last.year}</span>` : '—'}</dd>
        <dt>Next</dt><dd>${next ? `${next.year} · ${dayLabel(next.year, next.start, { weekday: false })}` : '—'}</dd>
        <dt>Editions</dt><dd>${done.length}</dd></dl></a>` : `<dl><dt>Holder</dt><dd>${last ? `${team(last.placements[0], { link: false })} <span class="muted">${last.year}</span>` : '—'}</dd>
        <dt>Most titles</dt><dd>${best ? `${team(best[0], { link: false })} <span class="muted">× ${best[1]}</span>` : '—'}</dd>
        <dt>Next</dt><dd>${next ? `${next.year} · ${next.host ? esc(N(next.host).name) : 'host to be named'}` : '—'}</dd>
        <dt>Editions</dt><dd>${done.length}</dd></dl></a>`}`;
  }).join('');
  return `<section class="feature small" style="--ec:${EVENT_COLORS[type]}"><div class="fb-main"><div class="fb-kicker"><a href="#competitions">Competitions</a></div><h1>${esc(f.name)}</h1><div class="fb-meta"><span>${esc(f.every)}</span><span class="dot">·</span><span>One ${type.endsWith('qual') ? 'qualifying event' : 'championship'} per confederation</span></div></div>${trophy(type, 84)}</section>
    <div class="fam-grid">${cards}</div>`;
}

/** Index of the Confederation Cups: one card per confederation. */
function cupIndex(f) {
  const cards = L.confeds.map(cf => {
    const eds = L.competitions.filter(c => c.type === 'confedcup' && c.confed === cf.id);
    const aDone = eds.filter(c => c.division === 0 && c.status === 'done').sort((a, b) => a.year - b.year);
    const last = aDone.at(-1);
    const counts = {};
    aDone.forEach(c => (counts[c.placements[0]] = (counts[c.placements[0]] || 0) + 1));
    const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    const divs = L.cups?.[cf.id]?.divs || [];
    return `<a class="card fam" href="#family-confedcup-${cf.id}" style="--ec:${EVENT_COLORS.confedcup}">
      <div class="fam-top">${trophy('confedcup', 52)}<div><h3>${esc(cf.short)} Confederation Cup</h3><small class="muted">${divs.length} division${divs.length === 1 ? '' : 's'} · ${divs.flat().length} nations</small></div></div>
      <dl><dt>Division A holder</dt><dd>${last ? `${team(last.placements[0], { link: false })} <span class="muted">${last.year}</span>` : '—'}</dd>
        <dt>Most Division A titles</dt><dd>${best ? `${team(best[0], { link: false })} <span class="muted">× ${best[1]}</span>` : '—'}</dd>
        <dt>Seasons</dt><dd>${new Set(eds.filter(c => c.status === 'done').map(c => c.year)).size}</dd></dl></a>`;
  }).join('');
  return `<section class="feature small" style="--ec:${EVENT_COLORS.confedcup}"><div class="fb-main"><div class="fb-kicker"><a href="#competitions">Competitions</a></div><h1>${esc(f.name)}</h1><div class="fb-meta"><span>${esc(f.every)}</span><span class="dot">·</span><span>One per confederation</span></div></div>${trophy('confedcup', 84)}</section>
    <div class="fam-grid">${cards}</div>`;
}

/** One confederation's Confederation Cup: Division A champions, season-by-season movement, records. */
function cupHistory(f, cfId) {
  const cf = L.confeds.find(x => x.id === cfId);
  if (!cf) return '<div class="card empty">Confederation not found.</div>';
  const eds = L.competitions.filter(c => c.type === 'confedcup' && c.confed === cfId);
  const years = [...new Set(eds.map(c => c.year))].sort((a, b) => b - a);
  const A = eds.filter(c => c.division === 0).sort((a, b) => b.year - a.year);
  const others = L.confeds.filter(x => x.id !== cfId && L.competitions.some(c => c.type === 'confedcup' && c.confed === x.id));
  const chips = list => list.map(code => `<a class="qchip" href="#nation-${code}" title="${esc(N(code).name)}">${flag(code, 18)}${esc(code)}</a>`).join('');
  // Best ever finish: highest division, then place in it.
  const bestOf = code => {
    let best = null;
    for (const c of eds) {
      if (c.status !== 'done') continue;
      const i = c.placements.indexOf(code);
      if (i < 0) continue;
      if (!best || c.division < best.d || (c.division === best.d && i < best.i)) best = { d: c.division, i, n: 1 };
      else if (c.division === best.d && i === best.i) best.n++;
    }
    return best ? `Div. ${divLetter(best.d)} ${best.i === 0 ? 'winner' : ordinal(best.i + 1)}${best.n > 1 ? ` ×${best.n}` : ''}` : '—';
  };
  const season = y => {
    const ds = eds.filter(c => c.year === y).sort((a, b) => a.division - b.division);
    return `<tr><td class="b">${y}</td><td>${ds.map(c => `<div class="cup-line"><a href="#c-${c.id}" class="b">${divLetter(c.division)}</a> ${c.status === 'done' ? `${team(c.placements[0], { size: 18 })}${c.qualified?.length ? ` <span class="small good">${c.division === 0 ? 'CC' : '▲'} ${c.qualified.map(x => esc(x)).join(', ')}</span>` : ''}${c.relegated?.length ? ` <span class="small bad">▼ ${c.relegated.map(x => esc(x)).join(', ')}</span>` : ''}` : statusBadge(c)}</div>`).join('')}</td></tr>`;
  };
  return `
  <section class="feature small" style="--ec:${EVENT_COLORS.confedcup}"><div class="fb-main"><div class="fb-kicker"><a href="#competitions">Competitions</a> · <a href="#family-confedcup">Confederation Cups</a></div><h1>${esc(cf.short)} Confederation Cup</h1><div class="fb-meta"><span>${esc(f.every)}</span><span class="dot">·</span><span>${(n => `${n} season${n === 1 ? '' : 's'} completed`)(new Set(eds.filter(c => c.status === 'done' && c.division === 0).map(c => c.year)).size)}</span><span class="dot">·</span><a href="#confed-${cf.id}">${esc(cf.short)} →</a></div></div><div class="fb-badge">${confBadge(cf.id, { link: false })}</div></section>
  ${others.length ? `<div class="chips" style="margin:-4px 0 14px">${others.map(x => `<a class="chip" href="#family-confedcup-${x.id}">${esc(x.short)} Cup</a>`).join('')}</div>` : ''}
  <div class="ov-grid">
    <section class="card"><h2>Division A champions</h2><div class="table-wrap"><table><thead><tr><th>Season</th><th>Host</th><th>Champion</th><th>Runner-up</th><th>To the Challenger Cup</th><th>Relegated</th></tr></thead><tbody>
      ${A.map(c => `<tr class="clickable" data-href="#c-${c.id}"><td class="b">${c.year}</td><td>${team(c.host, { link: false, size: 18 })}</td>${c.status === 'done' ? `<td>🥇 ${team(c.placements[0])}</td><td>${team(c.placements[1], { size: 18 })}</td><td>${chips(c.qualified || [])}</td><td>${chips(c.relegated || [])}</td>` : `<td colspan="4">${statusBadge(c)}</td>`}</tr>`).join('') || '<tr><td colspan="6" class="muted">No seasons yet.</td></tr>'}
    </tbody></table></div></section>
    ${cupDivisionsCard(cfId)}
  </div>
  <section class="card"><h2>Season by season</h2><p class="small muted">Each division's winner, with <span class="good">CC</span> the Division A nations sent to the Challenger Cup, <span class="good">▲</span> promoted and <span class="bad">▼</span> relegated.</p><div class="table-wrap"><table><thead><tr><th>Season</th><th>Divisions</th></tr></thead><tbody>${years.map(season).join('')}</tbody></table></div></section>
  ${eventRecords(eds, { titleEds: A, bestOf, titleWord: 'Division A titles' })}`;
}

/** Records for a run of editions of one event: all-time table, single-game and streak records. */
function eventRecords(eds, { titleEds = null, bestOf = null, titleWord = 'titles' } = {}) {
  // Titles, finals and streaks come from titleEds (e.g. only Division A); games from every edition.
  const done = (titleEds || eds).filter(c => c.status === 'done');
  const ids = new Set(eds.map(c => c.id));
  const games = playedGames(L, c => ids.has(c.id), { youth: true });
  if (!games.length) return '';
  const nations = new Set(eds.flatMap(c => c.entrants));
  // All-time table
  const rows = [...nations].map(code => {
    const g = games.filter(x => x.match.away === code || x.match.home === code);
    const r = record(g, code);
    const apps = eds.filter(c => c.entrants.includes(code) && (c.status !== 'scheduled' || c.matches.some(m => m.result))).length;
    const fins = done.map(c => c.placements.indexOf(code)).filter(i => i >= 0);
    const best = fins.length ? Math.min(...fins) + 1 : null;
    const titles = done.filter(c => c.placements[0] === code).length;
    return { code, apps, ...r, titles, best, bestN: fins.filter(i => i + 1 === best).length, bestText: bestOf ? bestOf(code) : null };
  }).filter(r => r.w + r.l > 0).sort((a, b) => b.titles - a.titles || b.w - a.w || a.l - b.l);
  const pctOf = r => (r.w + r.l ? r.w / (r.w + r.l) : 0);
  // Single-game records
  const margin = x => Math.abs(x.match.result.away - x.match.result.home);
  const total = x => x.match.result.away + x.match.result.home;
  const top = (fn, n = 3) => games.slice().sort((a, b) => fn(b) - fn(a) || b.comp.year - a.comp.year).slice(0, n);
  const line = x => { const r = x.match.result; const aw = r.away > r.home; const w = aw ? x.match.away : x.match.home, l = aw ? x.match.home : x.match.away; return `<a href="#" data-act="box" data-id="${x.match.id}" class="rec-game">${flag(w, 18)} <b>${esc(N(w).name)}</b> ${Math.max(r.away, r.home)}–${Math.min(r.away, r.home)} ${esc(N(l).name)} ${flag(l, 18)}<small class="muted"> · ${x.comp.year} ${esc(x.match.stage)}</small></a>`; };
  // Most runs by one nation
  const mostRuns = games.flatMap(x => [{ x, code: x.match.away, r: x.match.result.away }, { x, code: x.match.home, r: x.match.result.home }]).sort((a, b) => b.r - a.r || b.x.comp.year - a.x.comp.year).slice(0, 3);
  // Streaks (games in order, across editions)
  const streak = won => {
    let best = { n: 0 };
    for (const code of nations) {
      let cur = 0, from = null;
      for (const x of games) {
        if (x.match.away !== code && x.match.home !== code) continue;
        if (teamView(x.match, code).won === won) { if (!cur) from = x; cur++; if (cur > best.n) best = { n: cur, code, from, to: x }; } else cur = 0;
      }
    }
    return best;
  };
  const ws = streak(true);
  // Consecutive titles
  let cons = { n: 0 };
  const chron = done.slice().sort((a, b) => a.year - b.year);
  for (let i = 0; i < chron.length; i++) {
    let n = 1;
    while (i + n < chron.length && chron[i + n].placements[0] === chron[i].placements[0]) n++;
    if (n > cons.n) cons = { n, code: chron[i].placements[0], from: chron[i].year, to: chron[i + n - 1].year };
  }
  const unbeaten = done.filter(c => { const g = games.filter(x => x.comp === c && (x.match.away === c.placements[0] || x.match.home === c.placements[0])); return g.length && record(g, c.placements[0]).l === 0; });
  const hostWins = done.filter(c => c.host && c.placements[0] === c.host);
  const mostApps = rows.slice().sort((a, b) => b.apps - a.apps || b.w - a.w)[0];
  const bestPct = rows.filter(r => r.w + r.l >= 8).sort((a, b) => pctOf(b) - pctOf(a))[0];
  const finals = {};
  done.forEach(c => c.placements.slice(0, 2).forEach(p => (finals[p] = (finals[p] || 0) + 1)));
  const mostFinals = Object.entries(finals).sort((a, b) => b[1] - a[1])[0];
  const totRuns = games.reduce((a, x) => a + total(x), 0);
  const fact = (label, val) => `<div class="rec-fact"><span>${label}</span><div>${val}</div></div>`;
  return `<div class="ov-grid">
    <section class="card"><h2>Records</h2><div class="rec-facts">
      ${rows[0]?.titles ? fact(`Most ${titleWord}`, `${team(rows[0].code)} <b>${rows[0].titles}</b>`) : ''}
      ${mostFinals ? fact('Most finals <small>(champion or runner-up)</small>', `${team(mostFinals[0])} <b>${mostFinals[1]}</b>`) : ''}
      ${cons.n > 1 ? fact(`Most ${titleWord} in a row`, `${team(cons.code)} <b>${cons.n}</b> <small class="muted">${cons.from}–${cons.to}</small>`) : ''}
      ${mostApps ? fact('Most appearances', `${team(mostApps.code)} <b>${mostApps.apps}</b>`) : ''}
      ${bestPct ? fact('Best winning percentage <small>(8+ games)</small>', `${team(bestPct.code)} <b>${pct(bestPct.w, bestPct.l)}</b> <small class="muted">${bestPct.w}–${bestPct.l}</small>`) : ''}
      ${ws.n > 1 ? fact('Longest winning streak', `${team(ws.code)} <b>${ws.n}</b> <small class="muted">${ws.from.comp.year}${ws.to.comp.year !== ws.from.comp.year ? `–${ws.to.comp.year}` : ''}</small>`) : ''}
      ${fact('Unbeaten champions', unbeaten.length ? unbeaten.map(c => `${team(c.placements[0], { size: 18 })} <small class="muted">${c.year}</small>`).join(' · ') : '<span class="muted">None yet</span>')}
      ${fact('Hosts who won', hostWins.length ? hostWins.map(c => `${team(c.host, { size: 18 })} <small class="muted">${c.year}</small>`).join(' · ') : '<span class="muted">None yet</span>')}
      ${fact('Games played', `<b>${games.length}</b> <small class="muted">${totRuns} runs, ${(totRuns / games.length).toFixed(1)} a game</small>`)}
    </div></section>
    <section class="card"><h2>Single-game records</h2>
      <h3>Biggest wins</h3><div class="rec-list">${top(margin).map(line).join('')}</div>
      <h3>Highest-scoring games</h3><div class="rec-list">${top(total).map(x => line(x).replace('</small></a>', ` · ${total(x)} runs</small></a>`)).join('')}</div>
      <h3>Most runs by one nation</h3><div class="rec-list">${mostRuns.map(({ x, code, r }) => `<a href="#" data-act="box" data-id="${x.match.id}" class="rec-game">${flag(code, 18)} <b>${esc(N(code).name)}</b> ${r} runs <small class="muted">v ${esc(N(code === x.match.away ? x.match.home : x.match.away).name)} · ${x.comp.year} ${esc(x.match.stage)}</small></a>`).join('')}</div>
    </section>
  </div>
  <section class="card"><h2>All-time table</h2><div class="table-wrap"><table><thead><tr><th>#</th><th>Nation</th><th class="num">Apps</th><th class="num">W</th><th class="num">L</th><th class="num">PCT</th><th class="num">RF</th><th class="num">RA</th><th class="num">RD</th><th class="num">Titles</th><th>Best finish</th></tr></thead><tbody>
    ${rows.map((r, i) => `<tr class="clickable" data-href="#nation-${r.code}"><td class="pos">${i + 1}</td><td>${team(r.code)}</td><td class="num">${r.apps}</td><td class="num b">${r.w}</td><td class="num">${r.l}</td><td class="num">${pct(r.w, r.l)}</td><td class="num">${r.rf}</td><td class="num">${r.ra}</td><td class="num ${r.rf - r.ra > 0 ? 'good' : r.rf - r.ra < 0 ? 'bad' : ''}">${r.rf - r.ra > 0 ? '+' : ''}${r.rf - r.ra}</td><td class="num b">${r.titles || ''}</td><td class="small">${r.bestText ?? (r.best ? `${r.best === 1 ? 'Champion' : ordinal(r.best)}${r.bestN > 1 ? ` ×${r.bestN}` : ''}` : '—')}</td></tr>`).join('')}
  </tbody></table></div></section>`;
}

function isQual(c) {
  return !!c.places && c.type !== 'confed' && c.type !== 'confedcup';
}

const divName = c => `Division ${divLetter(c.division)}`;

/** Promotion, relegation and Challenger Cup places for a Confederation Cup division. */
function cupText(c) {
  const below = c.division < c.divisions - 1;
  const parts = [];
  if (c.groups?.length > 1 || c.format.groups > 1) {
    const ko = c.format.koSize;
    parts.push(`two groups, then the top ${ko / 2} of each play ${ko === 4 ? 'semifinals and a final' : 'a knockout'}`);
    if (c.division === 0) parts.push(c.places ? `the top ${c.places === 2 ? 'two (the finalists)' : c.places} go to the ${c.year} Challenger Cup` : 'no Challenger Cup places this year');
    else parts.push(`the top ${c.places === 1 ? 'nation (the knockout winner) is' : `${c.places} are`} promoted to Division ${divLetter(c.division - 1)}`);
    if (below && c.down) parts.push(`the last-placed nation in each group drops to Division ${divLetter(c.division + 1)}`);
    return parts.join('; ');
  }
  if (c.division === 0) parts.push(c.places ? `the top ${c.places} go to the ${c.year} Challenger Cup (the winner there is promoted to the Nations League)` : 'no Challenger Cup places this year');
  else parts.push(`the top ${c.places === 1 ? 'nation is' : `${c.places} are`} promoted to Division ${divLetter(c.division - 1)}`);
  if (below && c.down) parts.push(`the bottom ${c.down === 1 ? 'nation drops' : `${c.down} drop`} to Division ${divLetter(c.division + 1)}`);
  return parts.join('; ');
}

function weekStart(c, w) {
  return c.weekStarts?.[w] ?? c.start + poolWeekOffsets(c.entrants.length).offsets[w];
}

function hostCityName(key, code) {
  return hostCity(L, key, code);
}

function windowKind(c) {
  if (c.type === 'ccqual') return 'ccqual';
  if (c.type === 'confedcup') return 'confedcup';
  if (c.type === 'confed') return 'confed';
  if (c.type === 'confedqual') return c.qualifiesFor === `${c.year}-CF-${c.confed}` ? 'confedqualSameYear' : 'confedqual';
  return null;
}

function qualPlanText(plan) {
  if (!plan.places) return `Everyone goes straight in (${plan.direct} nations); no qualifiers.`;
  if (plan.format === 'playoffs') {
    const rowName = ['', 'group winners', 'top 2 in each group', 'top 3 in each group', 'top 4 in each group'][plan.rows] || `top ${plan.rows} in each group`;
    return `${plan.direct} straight in · ${plan.pool} play qualifiers in ${plan.groups} group${plan.groups === 1 ? '' : 's'} for ${plan.places} place${plan.places === 1 ? '' : 's'}: ${plan.rows ? `${rowName} qualify (${plan.groupPlaces})` : 'no one qualifies on group finish alone'}${plan.playoffPlaces ? `${plan.rows ? ', then ' : '; '}${plan.playoffSize} nations play best-of-three playoffs for the last ${plan.playoffPlaces}` : ''}`;
  }
  return `${plan.direct} straight in · ${plan.pool} play qualifiers in ${plan.groups} group${plan.groups === 1 ? '' : 's'}${plan.format === 'playoff' ? ` then a ${plan.koSize}-nation playoff` : ''} for ${plan.places} place${plan.places === 1 ? '' : 's'}`;
}

function qualTarget(c) {
  if (!c.qualifiesFor) return '';
  if (c.type === 'lcq') return `${c.qualifiesFor.startsWith('WC') ? 'World Cup' : 'Olympics'} ${c.qualifiesFor.slice(2)}`;
  if (c.type === 'u18conf' || c.type === 'u15conf') return youthWCName(c);
  const t = findCompetition(L, c.qualifiesFor);
  if (t) return t.name;
  const [yy, kind, cf] = c.qualifiesFor.split('-');
  return kind === 'CF' ? `${yy} ${L.confeds.find(x => x.id === cf)?.short || cf} Championship` : c.qualifiesFor;
}

// ======================= COMPETITION HUB =======================
export function comp(id) {
  const c = findCompetition(L, id);
  if (!c) return '<div class="card empty">Competition not found.</div>';
  const editions = c.type === 'confed' ? L.competitions.filter(x => x.type === 'confed' && x.confed === c.confed)
    : c.type === 'confedcup' ? L.competitions.filter(x => x.type === 'confedcup' && x.confed === c.confed && x.division === c.division)
    : L.competitions.filter(x => x.type === c.type);
  const hasQual = c.type === 'worldcup' || c.type === 'olympics' || c.qualifiesFor;
  const hasQualTab = hasQual || c.places || c.type === 'challenger';
  const tabs = [['overview', 'Overview'], ...(c.type !== 'friendly' ? [['draw', 'Draw']] : []), ['matches', 'Matches'], ...(c.groups.length && c.status !== 'scheduled' ? [['groups', c.format.pools || c.type === 'confedcup' ? 'Table' : 'Groups']] : []), ...(c.format.koSize ? [['bracket', 'Knockout']] : []), ...(c.format.playoffs ? [['playoffs', 'Playoffs']] : []), ...(hasQualTab ? [['qual', 'Qualification']] : []), ...(c.type !== 'friendly' ? [['format', 'Format']] : [])];
  const tab = S.compTab && tabs.some(t => t[0] === S.compTab) ? S.compTab : 'overview';
  let body;
  if (tab === 'matches') body = compMatches(c);
  else if (tab === 'groups') body = compGroups(c);
  else if (tab === 'bracket') body = `<section class="card">${c.koRounds.length ? bracket(c) : `<p class="muted">The top ${c.format.koSize} advance to the knockout stage after the ${c.format.pools ? 'preliminary round' : 'group stage'}.</p>`}</section>`;
  else if (tab === 'qual') body = compQual(c);
  else if (tab === 'playoffs') body = playoffCard(c);
  else if (tab === 'draw') body = compDraw(c);
  else if (tab === 'format') body = compFormat(c) + bracketBuilder(c);
  else body = compOverview(c);
  const isCur = c.year === L.year;
  return `
  <section class="feature small" style="--ec:${EVENT_COLORS[c.type]}">
    <div class="fb-main"><div class="fb-kicker"><a href="#family-${(PER_CONFED[c.type] || c.type === 'confedcup') && c.confed ? `${c.type}-${c.confed}` : c.type}">${esc(compLabel(c))}</a> · ${c.year}</div><h1>${esc(c.name)}</h1>
      <div class="fb-meta">${c.host ? flag(c.host, 26) : ''}<span>${hostLine(c)}</span><span class="dot">·</span><span>${eventDates(c)}</span><span class="dot">·</span>${statusBadge(c)}</div></div>
    <div class="fb-side">
      <label class="ed-pick">Edition <select data-act-change="edition">${editions.slice().reverse().map(x => `<option value="${x.id}" ${x === c ? 'selected' : ''}>${x.year}</option>`).join('')}</select></label>
      ${isCur && c.status !== 'done' && c.type !== 'friendly' ? `<div class="row"><button class="btn ghost-light" data-act="sim" data-scope="day" data-comp="${c.id}">Play next day</button><button class="btn gold" data-act="sim" data-scope="comp" data-comp="${c.id}">Play to the end</button></div>` : ''}
    </div>
  </section>
  <nav class="tabs">${tabs.map(([k, l]) => `<button class="${k === tab ? 'active' : ''}" data-act="comp-tab" data-tab="${k}">${l}</button>`).join('')}</nav>
  ${body}`;
}

function compOverview(c) {
  const champ = c.status === 'done' ? c.placements[0] : null;
  const fin = c.matches.find(m => m.stage === 'Final' && m.result);
  const qkey = (c.type === 'worldcup' ? 'WC' : 'OG') + c.year;
  const notes = L.qualificationNotes?.[qkey] || {};
  const formatText = c.format.pools
    ? `${c.entrants.length} nations play each other once (${c.entrants.length - 1} matches each), spread over ${c.poolHosts.length} pool weeks in host cities around the world, with at least ${NL_TRAVEL_DAYS} days between weeks for travel, and counted in one table. Week 1 splits the field into two pools from ranking pots; in weeks 2 and 3 the halves of those pools cross over, so every pairing happens exactly once. The top ${c.format.koSize} go to the Finals in ${esc(N(c.finalsHost).city)}; the host ${esc(N(c.finalsHost).name)} qualifies automatically. The last-placed nation is relegated to the Challenger Cup.`
    : c.format.groups ? `${c.entrants.length} nations in ${c.format.groups} group${c.format.groups > 1 ? 's' : ''} of ${Math.round(c.entrants.length / c.format.groups)} play a round robin, then the top ${c.format.koSize} play a knockout${c.format.thirdPlace ? ' with gold and bronze medal games' : ''}.${c.format.classification ? ` Every place is played for: quarterfinal losers play a 5th–8th place bracket, and nations knocked out in the groups play a consolation bracket.` : ''}`
      : `${c.entrants.length} nations in a single-elimination knockout.${c.type === 'challenger' ? ' The winner is promoted to the Nations League.' : ''}`;
  const qualText = c.type === 'confedcup' ? ` ${c.format.groups > 1 ? `Played in ${cupText(c)}` : `After the round robin, ${cupText(c)}`}.${c.division === 0 ? ' A nation relegated from the Nations League joins Division A the next season.' : ''}` : c.places && c.type !== 'confed' ? ` ${c.places === 1 ? 'One nation qualifies' : `${c.places} nations qualify`} for the ${esc(qualTarget(c))}.` : '';
  const placings = c.status === 'done' ? `<section class="card"><h2>Final standings</h2><div class="table-wrap"><table><thead><tr><th>Pos.</th><th>Nation</th><th class="num">W-L</th><th class="num">RF-RA</th><th>Reached</th>${isQual(c) ? '' : '<th class="num">Ranking bonus</th>'}${c.qualifiesFor && !isQual(c) ? '<th></th>' : ''}</tr></thead><tbody>
    ${c.placements.map((code, i) => { const r = record(playedGames(L, (cc, m) => cc === c && (m.away === code || m.home === code)), code); return `<tr class="${(isQual(c) || c.type === 'confedcup') && c.qualified?.includes(code) ? 'gold-row' : ''} ${c.type === 'confedcup' && (c.relegated || c.placements.slice(-c.down || c.placements.length)).includes(code) && c.down ? 'releg' : ''}"><td class="pos">${i < 3 && !isQual(c) ? ['🥇', '🥈', '🥉'][i] : i + 1}</td><td>${team(code)}</td><td class="num">${r.w}-${r.l}</td><td class="num">${r.rf}-${r.ra}</td><td>${esc(finishText(c, code))}</td>${isQual(c) ? '' : `<td class="num">${c.bonus[code] ? '+' + c.bonus[code] : ''}</td>`}${c.qualifiesFor && !isQual(c) ? `<td>${qualTag(c, code)}</td>` : ''}</tr>`; }).join('')}
  </tbody></table></div></section>` : '';
  const entrants = !c.entrants.length ? `<section class="card"><h2>Field</h2><p class="muted">${c.lazy === 'lcq' ? 'Set once the confederation championships finish.' : c.lazy === 'cc' ? 'Set once the Confederation Cups finish: the top of each Division A.' : 'Set once the qualifiers finish.'}</p></section>` : `<section class="card"><h2>${c.status === 'scheduled' ? 'Entered nations' : 'Participating nations'}</h2>${c.status === 'scheduled' ? `<p class="small muted">${c.draw ? 'The draw is ready: run it on the Draw tab, or it is completed automatically on opening day.' : `The draw is prepared when this is the next event on the calendar (${dayLabel(c.year, c.start)}).`}</p>` : ''}<div class="flag-grid">${c.entrants.map(code => `<a class="fcell" href="#nation-${code}">${flag(code, 48)}<b>${esc(N(code).name)}</b><small>#${worldRank(code)}${notes[code] ? ` · ${esc(notes[code])}` : ''}</small></a>`).join('')}</div></section>`;
  const venues = c.type === 'nationsleague'
    ? `<section class="card"><h2>Host cities</h2><div class="venues">${c.poolHosts.map((w, i) => `<div class="venue"><small>Week ${i + 1} · from ${dayLabel(c.year, weekStart(c, i), { weekday: false })}</small>${w.map(h => `<span>${flag(h, 24)} ${esc(N(h).city)}</span>`).join('')}</div>`).join('')}<div class="venue gold"><small>Finals · from ${dayLabel(c.year, c.start + c.format.koStartOffset, { weekday: false })}</small><span>${flag(c.finalsHost, 24)} ${esc(N(c.finalsHost).city)}</span></div></div></section>`
    : c.format.groupHosts ? `<section class="card"><h2>Venues</h2>${c.groupHosts ? `<div class="venues">${c.groupHosts.map((h, gi) => `<div class="venue"><small>${esc(c.groups[gi].name)}</small><span>${flag(h, 24)} ${esc(N(h).city)}</span></div>`).join('')}</div>` : '<p class="muted">Each group is played at the home of its top-ranked nation, named in the draw.</p>'}</section>`
    : c.host ? `<section class="card"><h2>Venue</h2><div class="venue-big">${flag(c.host, 72)}<div><b>${esc(c.city)}</b><span>${esc(N(c.host).name)}</span><small class="muted">${eventDates(c)}</small></div></div></section>` : '';
  return `
  ${champ && isQual(c) ? `<section class="champion" style="--tc:${teamColors(champ).main}"><div class="ch-flag">${flag(champ, 132)}</div><div class="ch-text"><small>Qualified for the ${esc(qualTarget(c))}</small><h2>${c.qualified.map(q => esc(N(q).name)).join(' & ')}</h2><p>${fin ? `Won the final ${Math.max(fin.result.away, fin.result.home)}–${Math.min(fin.result.away, fin.result.home)} against ${esc(N(c.placements[1]).name)}` : `${c.places === 1 ? 'Topped the qualifying' : 'Through from the qualifying groups'}`}</p></div>${trophy(c.type, 96)}</section>` : ''}
  ${champ && !isQual(c) ? `<section class="champion" style="--tc:${teamColors(champ).main}"><div class="ch-flag">${flag(champ, 132)}</div><div class="ch-text"><small>${esc(c.name)} champion</small><h2>${esc(N(champ).name)}</h2><p>${fin ? `Won the gold medal game ${Math.max(fin.result.away, fin.result.home)}–${Math.min(fin.result.away, fin.result.home)} against ${esc(N(c.placements[1]).name)}` : `Runner-up: ${esc(N(c.placements[1]).name)}`}${c.placements[2] ? ` · Bronze: ${esc(N(c.placements[2]).name)}` : ''}</p></div>${trophy(c.type, 96)}</section>` : ''}
  <div class="ov-grid">
    <section class="card"><h2>Format</h2><p>${formatText}${qualText}</p>${canEdit(c) && c.type !== 'friendly' ? '<p class="small"><a href="#" data-act="comp-tab" data-tab="format">Change the format →</a></p>' : ''}
      <p class="small muted">World ranking weight: ×${L.settings.importance[c.type].group} in ${c.format.pools ? 'the preliminary round' : 'groups'}, ×${L.settings.importance[c.type].ko} in knockouts. Placement bonus: ${(L.settings.bonus[c.type] || []).slice(0, 4).map((b, i) => `${['1st', '2nd', '3rd', '4th'][i]} +${b}`).join(', ') || 'none'}.</p></section>
    ${venues || '<div></div>'}
  </div>
  ${placings}${entrants}`;
}

/** One day of an event's games in start order, with times (friendlies keep their order). */
function dayRows(c, ms) {
  if (c.type === 'friendly') return ms.map(m => matchRow(c, m)).join('');
  const sch = scheduleDay(L, c.year, ms.map(match => ({ comp: c, match })));
  return ms.slice().sort((a, b) => sch.get(a.id).utc - sch.get(b.id).utc).map(m => matchRow(c, m, { time: sch.get(m.id), records: true })).join('');
}

function compMatches(c) {
  const days = {};
  c.matches.forEach(m => (days[m.day] = days[m.day] || []).push(m));
  const keys = Object.keys(days).map(Number).sort((a, b) => a - b);
  if (!keys.length) return `<section class="card empty">Matches are scheduled once the draw is complete. <a href="#" data-act="comp-tab" data-tab="draw">Go to the draw →</a></section>`;
  return `<section class="card">${keys.map(d => `<div class="day-group"><div class="day-title">${dateBlock(c.year, d)}<div><b>${dayLabel(c.year, d)}</b><small class="muted">${esc([...new Set(days[d].map(m => m.stage))].join(' · '))}</small></div></div><div class="mc-list">${dayRows(c, days[d])}</div></div>`).join('')}</section>`;
}

function standingsTable(c, gi, { cut = 0 } = {}) {
  const t = groupStandings(L, c, gi);
  const cup = c.type === 'confedcup';
  const releg = c.type === 'nationsleague' ? t.length : 0;
  if (cup) {
    const two = c.groups.length > 1;
    const down = c.down ? (two ? 1 : c.down) : 0; // two groups: only each group's last-placed nation goes down
    const adv = two ? c.format.koSize / c.groups.length : c.places; // two groups: top of each into the knockout
    return `<div class="table-wrap"><table class="std"><thead><tr><th>Pos.</th><th>Nation</th><th class="num">P</th><th class="num">W</th><th class="num">L</th><th class="num">PCT</th><th class="num">RF</th><th class="num">RA</th><th class="num">RD</th><th>Last 5</th></tr></thead><tbody>
    ${t.map((r, i) => { const up = i < adv, dn = down && i >= t.length - down; if (two) return `<tr class="${up ? 'q promo' : ''} ${i + 1 === adv ? 'cutline' : ''} ${dn ? 'releg' : ''}"><td class="pos">${r.pos}</td><td>${team(r.code)}${up ? ' <span class="badge promo">Knockout</span>' : dn ? ' <span class="badge releg">Relegation</span>' : ''}</td><td class="num">${r.gp}</td><td class="num b">${r.w}</td><td class="num">${r.l}</td><td class="num">${r.pct.toFixed(3).replace(/^0/, '')}</td><td class="num">${r.rf}</td><td class="num">${r.ra}</td><td class="num">${r.rd > 0 ? '+' : ''}${r.rd}</td><td>${groupForm(c, gi, r.code)}</td></tr>`; return `<tr class="${up ? 'q promo' : ''} ${i + 1 === c.places ? 'cutline' : ''} ${dn ? 'releg' : ''}"><td class="pos">${r.pos}</td><td>${team(r.code)}${up ? ` <span class="badge promo">${c.division === 0 ? 'Challenger Cup' : 'Promotion'}</span>` : dn ? ' <span class="badge releg">Relegation</span>' : ''}</td><td class="num">${r.gp}</td><td class="num b">${r.w}</td><td class="num">${r.l}</td><td class="num">${r.pct.toFixed(3).replace(/^0/, '')}</td><td class="num">${r.rf}</td><td class="num">${r.ra}</td><td class="num">${r.rd > 0 ? '+' : ''}${r.rd}</td><td>${groupForm(c, gi, r.code)}</td></tr>`; }).join('')}
    </tbody></table></div>`;
  }
  return `<div class="table-wrap"><table class="std"><thead><tr><th>Pos.</th><th>Nation</th><th class="num">P</th><th class="num">W</th><th class="num">L</th><th class="num">PCT</th><th class="num">RF</th><th class="num">RA</th><th class="num">RD</th><th>Last 5</th></tr></thead><tbody>
    ${t.map((r, i) => `<tr class="${i + 1 === cut ? 'cutline' : ''} ${i < cut ? 'q' : ''} ${i + 1 === releg ? 'releg' : ''}"><td class="pos">${r.pos}</td><td>${team(r.code)}${i + 1 === releg ? ' <span class="badge releg">Relegation</span>' : ''}</td><td class="num">${r.gp}</td><td class="num b">${r.w}</td><td class="num">${r.l}</td><td class="num">${pct(r.w, r.l)}</td><td class="num">${r.rf}</td><td class="num">${r.ra}</td><td class="num ${r.rd > 0 ? 'good' : r.rd < 0 ? 'bad' : ''}">${r.rd > 0 ? '+' : ''}${r.rd}</td><td>${groupForm(c, gi, r.code)}</td></tr>`).join('')}
  </tbody></table></div>`;
}
function groupForm(c, gi, code) {
  const ms = c.matches.filter(m => m.group === gi && m.result && (m.away === code || m.home === code)).sort((a, b) => a.day - b.day).slice(-5);
  return `<span class="form">${ms.map(m => { const t = teamView(m, code); return `<i class="${t.won ? 'w' : 'l'}">${t.won ? 'W' : 'L'}</i>`; }).join('')}</span>`;
}

function compGroups(c) {
  const cut = c.format.pools ? c.format.koSize : Math.max(1, Math.floor((c.format.koSize || 0) / Math.max(1, c.groups.length)));
  if (c.type === 'confedcup' && c.groups.length > 1) return `<div class="groups">${c.groups.map((g, gi) => `<section class="card"><h2>${esc(divName(c))} · ${esc(g.name)}</h2>${standingsTable(c, gi)}</section>`).join('')}</div>
    <p class="small"><span class="key-gold"></span> Top ${c.format.koSize / 2} of each group into the knockout${c.places ? ` (${c.division === 0 ? `the top ${c.places} go to the Challenger Cup` : `the top ${c.places === 1 ? 'nation is' : `${c.places} are`} promoted`})` : ''}${c.down ? ' <span class="key-red"></span> The last-placed nation in each group is relegated' : ''}. <a href="#" data-act="comp-tab" data-tab="bracket">Knockout →</a></p>
    <p class="small muted">Ranked by wins, then head-to-head between two tied nations, run difference and fewest runs allowed.</p>`;
  if (c.type === 'confedcup') return `<section class="card"><h2>${esc(divName(c))} table</h2>${standingsTable(c, 0)}<p class="small"><span class="key-gold"></span> ${c.division === 0 ? 'To the Challenger Cup' : 'Promoted'}${c.down ? ' <span class="key-red"></span> Relegated' : ''}</p></section><p class="small muted">Ranked by wins, then head-to-head between two tied nations, run difference and fewest runs allowed.</p>`;
  return `<div class="${c.groups.length > 1 ? 'groups' : ''}">${c.groups.map((g, gi) => `<section class="card"><h2>${esc(g.name)}</h2>${standingsTable(c, gi, { cut })}${c.format.pools ? '<p class="small"><span class="key-gold"></span> Above the gold line: through to the Finals. <span class="key-red"></span> Red: the last-placed nation is relegated to the Challenger Cup.</p>' : ''}</section>`).join('')}</div>
    <p class="small muted">Ranked by wins, then head-to-head between two tied nations, run difference and fewest runs allowed.</p>`;
}

function compQual(c) {
  if (c.type === 'confedcup') return cupCard(c);
  if (c.places && c.type !== 'confed') {
    const tgt = qualTarget(c);
    return `<section class="card"><h2>${c.places} place${c.places === 1 ? '' : 's'} in the ${esc(tgt)}</h2>
      <p>${c.type === 'lcq' ? `The best nations not yet qualified from each confederation championship (${Object.entries(lcqPlan(L, c.qualifiesFor).per).filter(([, v]) => v).map(([k, v]) => `${v} from ${esc(L.confeds.find(x => x.id === k)?.short || k)}`).join(', ')}) play for the last ${c.places === 1 ? 'place' : `${c.places} places`}${c.format.koSize ? `: the top of each group go into the knockout${c.places === 1 ? ' and the winner qualifies' : c.places === 2 ? ', and the finalists qualify' : ''}` : ': the top of the group qualifies'}.` : c.format.playoffs ? `${(p => `${p.rows ? `${p.rows === 1 ? 'Group winners' : `The top ${p.rows} in each group`} qualify` : 'Nobody qualifies on group finish alone'}${p.left ? `${p.rows ? ', then ' : '; '}${p.size} nations play best-of-three playoffs for the last ${p.left === 1 ? 'place' : `${p.left} places`}` : ''}`)(playoffPlan(c.places, c.format.groups))}. <a href="#" data-act="comp-tab" data-tab="playoffs">Playoffs →</a>` : c.format.koSize ? `Group winners meet in a final; the winner qualifies.` : `Group winners${c.places > c.format.groups ? ', then the best runners-up,' : ''} qualify.`}</p>
      ${c.status === 'done' ? `<h3>Qualified</h3><div class="flag-grid">${c.qualified.map(code => `<a class="fcell" href="#nation-${code}">${flag(code, 48)}<b>${esc(N(code).name)}</b><small>#${worldRank(code)}</small></a>`).join('')}</div>` : '<p class="muted">Decided when this event ends.</p>'}
      ${c.direct?.length && c.type === 'confedqual' && c.directBy ? `<h3 style="margin-top:16px">Already in (${c.direct.length})</h3><div class="road-rows">${directRows(c, (code, note) => `<a class="qchip in" href="#nation-${code}" title="${esc(N(code).name)}${note ? ' · ' + note : ''}">${flag(code, 20)}${esc(code)}${note ? ` <small class="muted">${esc(note.split(' ')[0])}</small>` : ''}</a>`)}</div>`
        : c.direct?.length && c.type !== 'challenger' ? `<h3 style="margin-top:16px">Already in by ranking (${c.direct.length})</h3><div class="road-picks">${c.direct.map(code => `<a class="qchip in" href="#nation-${code}">${flag(code, 20)}${esc(code)}</a>`).join('')}</div>` : ''}</section>`;
  }
  if (c.type === 'confed') return confedField(c) + (c.qualifiesFor ? majorQual(c) : '');
  if (c.type === 'u18conf' || c.type === 'u15conf') return youthField(c) + youthQual(c);
  if (c.qualifiesFor) return majorQual(c);
  return compQualRest(c);
}

/** Nations that skipped qualifying, split by how they got in: last championship finish or ranking. */
function directRows(q, chip) {
  const direct = q.direct || [];
  const by = q.directBy || {};
  const hosts = direct.filter(code => by[code]?.by === 'host');
  const fin = direct.filter(code => by[code]?.by === 'finish');
  const rank = direct.filter(code => !['finish', 'host'].includes(by[code]?.by));
  const last = q.directFrom ? findCompetition(L, q.directFrom) : null;
  const finChip = code => chip(code, `${ordinalSuffix(by[code].place)} in ${by[code].year}`);
  return `${hosts.length ? `<div class="road-row"><span class="road-cf"><b>Host</b><small>${hosts.length}</small></span><span class="road-picks">${hosts.map(code => chip(code, 'host')).join('')}</span><span></span></div>` : ''}${fin.length ? `<div class="road-row"><span class="road-cf"><b>${last ? `<a href="#c-${last.id}">${last.year} ${esc(L.confeds.find(x => x.id === last.confed)?.short || '')} Championship</a>` : 'Last championship'}</b><small>top ${fin.length}</small></span><span class="road-picks">${fin.map(finChip).join('')}</span><span></span></div>` : ''}
    ${rank.length ? `<div class="road-row"><span class="road-cf"><b>By ranking</b><small>${rank.length}</small></span><span class="road-picks">${rank.map(code => chip(code)).join('')}</span><span></span></div>` : ''}`;
}
const ordinalSuffix = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');

function confedField(c) {
  const q = L.competitions.find(x => x.type === 'confedqual' && x.qualifiesFor === c.id);
  const chip = (code, note) => `<a class="qchip in" href="#nation-${code}" title="${esc(N(code).name)}${note ? ' · ' + note : ''}">${flag(code, 20)}${esc(code)}${note ? ` <small class="muted">${esc(note.split(' ')[0])}</small>` : ''}</a>`;
  if (!q) return `<section class="card"><h2>How the field is made</h2><p>No qualifying for this edition: the top ${c.entrants.length} nations in the ${esc(L.confeds.find(x => x.id === c.confed)?.short || '')} by world ranking go straight in.</p></section>`;
  const direct = q.direct || [];
  const nFin = direct.filter(code => q.directBy?.[code]?.by === 'finish').length;
  const host = direct.find(code => q.directBy?.[code]?.by === 'host');
  const nRank = direct.length - nFin - (host ? 1 : 0);
  const parts = [host ? `the host, ${esc(N(host).name)}` : '', nFin ? `${nFin} from their finish at the last championship` : '', nRank ? `${nRank} by world ranking` : ''].filter(Boolean);
  return `<section class="card"><h2>How the field is made</h2><p>${direct.length} nation${direct.length === 1 ? ' goes' : 's go'} straight in${parts.length ? ` (${parts.join(', ')})` : ''}; ${q.places} more come from the <a href="#c-${q.id}">${esc(q.name)}</a>.</p>
    <div class="road-rows">${directRows(q, chip)}
    <div class="road-row"><span class="road-cf">${eventBadge(q)}<small>${q.places} place${q.places === 1 ? '' : 's'}</small></span><span class="road-picks">${q.status === 'done' ? q.qualified.map(x => chip(x)).join('') : '<span class="muted small">To be decided</span>'}</span><a class="small" href="#c-${q.id}">Qualifier →</a></div></div></section>`;
}

// ---------- youth championships: their field, and the places they give at the next youth World Cup ----------
const youthAge = c => (c.type.startsWith('u18') ? 'U18' : 'U15');
const youthWCName = c => `${c.qualifiesFor.split('-')[0]} ${youthAge(c) === 'U18' ? 'U-18' : 'U-15'} World Cup`;
function youthSlotsFor(c) {
  return L.settings.youthSlots?.[youthAge(c)]?.[c.confed] ?? (c.confed === 'AF' ? 2 : 4);
}
function youthField(c) {
  const q = L.competitions.find(x => x.qualifiesFor === c.id);
  if (!q) return '';
  const direct = c.direct || [];
  return `<section class="card"><h2>How the field is made</h2><p>${direct.length} team${direct.length === 1 ? ' goes' : 's go'} straight in (${c.host && direct.includes(c.host) ? 'the host and ' : ''}the best-ranked youth teams); ${q.places} more come from the <a href="#c-${q.id}">${esc(q.name)}</a>.</p>
    <div class="road-rows"><div class="road-row"><span class="road-cf"><b>Straight in</b><small>${direct.length}</small></span><span class="road-picks">${direct.map(code => `<a class="qchip in" href="#nation-${code}">${flag(code, 20)}${esc(code)}${code === c.host ? ' <small class="muted">host</small>' : ''}</a>`).join('')}</span><span></span></div>
    <div class="road-row"><span class="road-cf">${eventBadge(q)}<small>${q.places} place${q.places === 1 ? '' : 's'}</small></span><span class="road-picks">${q.status === 'done' ? (q.qualified || []).map(code => `<a class="qchip in" href="#nation-${code}">${flag(code, 20)}${esc(code)}</a>`).join('') : '<span class="muted small">To be decided</span>'}</span><a class="small" href="#c-${q.id}">Open →</a></div></div></section>`;
}
function youthQual(c) {
  if (!c.qualifiesFor) return '';
  const slots = youthSlotsFor(c);
  return `<section class="card"><h2>Qualification for the ${esc(youthWCName(c))}</h2><p>The top ${slots} ${esc(L.confeds.find(x => x.id === c.confed)?.short || '')} team${slots === 1 ? '' : 's'} qualify (not counting next year's host, who is already in).</p>
    ${c.status === 'done' ? `<div class="flag-grid">${c.placements.map(code => (qualTag(c, code) ? `<a class="fcell" href="#nation-${code}">${flag(code, 48)}<b>${esc(N(code).name)}</b><small>${qualTag(c, code)}</small></a>` : '')).join('')}</div>` : '<p class="muted">Decided when this championship ends.</p>'}</section>`;
}

function majorQual(c) {
  {
    const host = L.hosts[c.qualifiesFor];
    const slots = (c.qualifiesFor.startsWith('WC') ? L.settings.worldCupSlots : L.settings.olympicSlots)[c.confed] || 0;
    return `<section class="card"><h2>Qualification for the ${c.qualifiesFor.startsWith('WC') ? 'World Cup' : 'Olympics'} ${c.qualifiesFor.slice(2)}</h2><p>The top ${slots} ${esc(L.confeds.find(x => x.id === c.confed)?.short)} nation${slots === 1 ? '' : 's'} qualify${host && N(host)?.confed === c.confed ? `, not counting the host ${esc(N(host).name)}, who is already in` : ''}.</p>
      ${c.status === 'done' ? `<div class="flag-grid">${c.placements.map(code => (qualTag(c, code) ? `<a class="fcell" href="#nation-${code}">${flag(code, 48)}<b>${esc(N(code).name)}</b><small>${qualTag(c, code)}</small></a>` : '')).join('')}</div>` : '<p class="muted">Decided when the championship ends.</p>'}</section>`;
  }
}

function compQualRest(c) {
  if (c.type === 'challenger' && L.competitions.some(x => x.type === 'confedcup' && x.year === c.year && x.division === 0)) {
    const tops = L.competitions.filter(x => x.type === 'confedcup' && x.year === c.year && x.division === 0);
    return `<section class="card"><h2>How the field is made</h2><p>The top of every confederation's Confederation Cup Division A (${L.confeds.map(cf => `${cupRules(L, cf.id).cc} from ${esc(cf.short)}`).join(', ')})${c.entrants.length && tops.reduce((a, q) => a + q.places, 0) !== c.entrants.length ? ` (topped up or trimmed to ${c.entrants.length} by world ranking)` : ''}. The winner is promoted to the Nations League.</p>
      <div class="road-rows">${tops.map(q => `<div class="road-row"><span class="road-cf">${eventBadge(q)}<small>${q.places} places</small></span><span class="road-picks">${q.status === 'done' ? q.qualified.map(code => `<a class="qchip in" href="#nation-${code}">${flag(code, 20)}${esc(code)}</a>`).join('') : '<span class="muted small">To be decided</span>'}</span><a class="small" href="#c-${q.id}">Division A →</a></div>`).join('')}</div></section>`;
  }
  if (c.type === 'challenger') {
    const quals = L.competitions.filter(x => x.type === 'ccqual' && x.year === c.year);
    return `<section class="card"><h2>How the field is made</h2><p>${c.direct?.length || 0} nations go straight in by world ranking; ${quals.length} more come from the spring qualifiers.</p>
      <div class="road-rows"><div class="road-row"><span class="road-cf"><b>By ranking</b><small>${c.direct?.length || 0}</small></span><span class="road-picks">${(c.direct || []).map(code => `<a class="qchip in" href="#nation-${code}">${flag(code, 20)}${esc(code)}</a>`).join('')}</span><span></span></div>
      ${quals.map(q => `<div class="road-row"><span class="road-cf">${eventBadge(q)}<small>1 place</small></span><span class="road-picks">${q.status === 'done' ? q.qualified.map(code => `<a class="qchip in" href="#nation-${code}">${flag(code, 20)}${esc(code)}</a>`).join('') : '<span class="muted small">To be decided</span>'}</span><a class="small" href="#c-${q.id}">Qualifier →</a></div>`).join('')}</div></section>`;
  }
  const key = (c.type === 'worldcup' ? 'WC' : 'OG') + c.year;
  const notes = L.qualificationNotes?.[key] || {};
  const by = {};
  c.entrants.forEach(code => {
    const k = (notes[code] || 'Other').split(' #')[0];
    (by[k] = by[k] || []).push(code);
  });
  return `<section class="card"><h2>How the ${c.entrants.length} nations qualified</h2><div class="road-rows">${Object.entries(by).map(([k, codes]) => `<div class="road-row"><span class="road-cf"><b>${esc(k)}</b><small>${codes.length}</small></span><span class="road-picks">${codes.map(code => `<a class="qchip in" href="#nation-${code}">${flag(code, 20)}${esc(code)}${(notes[code] || '').includes('#') ? ` <small class="muted">${esc(notes[code].split(' ')[1])}</small>` : ''}</a>`).join('')}</span><span></span></div>`).join('')}</div></section>`;
}

function qualTag(c, code) {
  if (!c.qualifiesFor) return '';
  if (c.type === 'u18conf' || c.type === 'u15conf') {
    const wc = L.competitions.find(x => x.id === c.qualifiesFor);
    if (wc) return code === wc.host ? '<span class="badge gold">Host</span>' : wc.entrants.includes(code) ? '<span class="badge done">Qualified</span>' : '';
    return c.placements.indexOf(code) < youthSlotsFor(c) ? '<span class="badge done">Qualifies</span>' : '';
  }
  const target = L.competitions.find(x => (x.type === 'worldcup' || x.type === 'olympics') && `${x.type === 'worldcup' ? 'WC' : 'OG'}${x.year}` === c.qualifiesFor);
  if (target) return target.entrants.includes(code) ? '<span class="badge done">Qualified</span>' : '';
  const slots = (c.qualifiesFor.startsWith('WC') ? L.settings.worldCupSlots : L.settings.olympicSlots)[c.confed] || 0;
  const host = L.hosts[c.qualifiesFor];
  if (code === host) return '<span class="badge gold">Host</span>';
  return c.placements.filter(x => x !== host).indexOf(code) < slots ? '<span class="badge done">Qualifies</span>' : '';
}

// ---------- the draw ----------
function compDraw(c) {
  const edit = canEdit(c);
  const d = c.draw;
  const isCur = c.year === L.year;
  if (!d) {
    const ready = entrantsReady(L, c);
    return `<section class="card"><h2>The draw</h2>
      <p>${ready ? `The draw puts the ${c.entrants.length} nations into pots by world ranking${c.host ? ', with the host at the top of Pot 1' : ''}, then draws them into ${c.format.pools ? 'the weekly pools' : c.format.groups > 1 ? `${c.format.groups} groups, one nation from each pot per group, keeping confederations apart where possible` : c.format.groups === 1 ? 'one group' : 'a seeded bracket'}.` : `The field isn't set yet: it comes from ${c.lazy === 'lcq' ? 'the confederation championships' : 'the spring qualifiers'}.`}</p>
      ${ready && isCur && c.status === 'scheduled' ? `<button class="btn primary" data-act="make-draw" data-comp="${c.id}">Prepare the draw</button>` : ''}
      ${!isCur ? '<p class="muted small">No draw was made for this edition yet.</p>' : ''}</section>`;
  }
  if (d.kind === 'legacy') return `<section class="card"><h2>The draw</h2><p class="muted">This edition was drawn before draw records were kept.</p>${groupsGrid(c, false)}</section>`;
  if (d.kind === 'seeded') {
    return `<section class="card"><h2>Seeding</h2><p>Knockout events are seeded by world ranking: 1 v ${c.entrants.length}, 2 v ${c.entrants.length - 1} and so on${c.format.koSize === 8 ? ', with 1 and 2 kept apart until the final' : ''}.</p>
      <ol class="seed-list">${c.entrants.slice(0, c.format.koSize).map(code => `<li>${team(code, { rank: true })}</li>`).join('')}</ol>
      ${c.status === 'scheduled' && isCur ? `<button class="btn primary" data-act="draw-all" data-comp="${c.id}">Confirm the bracket</button>` : ''}${edit && c.status === 'active' ? `<button class="btn" data-act="redraw" data-comp="${c.id}">Reset</button>` : ''}</section>`;
  }
  if (d.kind === 'single') {
    return `<section class="card"><h2>One group</h2><p>All ${c.entrants.length} nations play each other once.</p><div class="road-picks">${c.entrants.map(code => `<span class="qchip in">${flag(code, 20)}${esc(N(code).name)}</span>`).join('')}</div>
      ${c.status === 'scheduled' && isCur ? `<p><button class="btn primary" data-act="draw-all" data-comp="${c.id}">Publish the fixtures</button></p>` : ''}</section>`;
  }
  if (d.kind === 'pools') {
    const ranked = c.entrants.slice();
    const pools = c.poolHosts[0].length;
    // Drawn = fixtures exist (a stale pool list from before a redraw doesn't count).
    const drawnPools = c.matches.length && c.weekPools ? c.weekPools : null;
    return `<section class="card"><h2>Pool weeks</h2>
      <p>A single round robin spread over three weeks. Week 1's two pools are drawn from pots of two by world ranking (one of each pair to each pool); in weeks 2 and 3 the halves of those pools cross over, so every nation meets every other exactly once. Hosts play in the pool they host where the draw allows.</p>
      ${drawnPools ? `<div class="pool-weeks">${drawnPools.map((w, wi) => `<div class="pool-week"><h3>Week ${wi + 1} <span class="muted small">${dayLabel(c.year, weekStart(c, wi), { weekday: false })}</span></h3><div class="pw-pools">${w.map((pool, pi) => `<div class="pw-pool"><div class="pw-host">Pool ${'AB'[pi] || pi + 1} · ${flag(c.poolHosts[wi][pi], 20)} ${esc(N(c.poolHosts[wi][pi]).city)}</div>${pool.map(code => `<div>${team(code, { size: 20 })}</div>`).join('')}</div>`).join('')}</div></div>`).join('')}</div>`
        : `<div class="pots">${Array.from({ length: Math.ceil(ranked.length / pools) }, (_, i) => `<div class="pot"><h4>Pot ${i + 1}</h4>${ranked.slice(i * pools, i * pools + pools).map(code => `<div>${team(code, { size: 20, rank: true })}</div>`).join('')}</div>`).join('')}</div>`}
      <div class="row" style="margin-top:12px">${!drawnPools && isCur ? `<button class="btn primary" data-act="draw-all" data-comp="${c.id}">Draw the pools</button>` : ''}${drawnPools && edit ? `<button class="btn" data-act="redraw" data-comp="${c.id}">Redraw</button>` : ''}</div></section>`;
  }
  // Pots into groups
  const done = drawComplete(c);
  const drawn = new Set(d.order.slice(0, d.revealed).map(o => o.code));
  const next = d.order[d.revealed];
  const potLeft = next ? d.order.slice(d.revealed).filter(o => o.pot === next.pot).length : 0;
  const pots = `<div class="pots">${d.pots.map((pot, i) => `<div class="pot ${next && next.pot === i ? 'live' : ''}"><h4>Pot ${i + 1}</h4>${pot.map(code => `<div class="${drawn.has(code) ? 'drawn' : ''}">${team(code, { size: 20, rank: true })}${code === c.host ? ' <span class="badge gold">Host</span>' : ''}</div>`).join('')}</div>`).join('')}</div>`;
  const controls = !done
    ? `<div class="draw-controls"><span class="draw-step">${d.revealed} of ${d.order.length} drawn${next ? ` · now drawing Pot ${next.pot + 1}` : ''}</span>
        <button class="btn primary" data-act="draw-next" data-comp="${c.id}">Draw next nation</button>
        ${potLeft > 1 ? `<button class="btn" data-act="draw-pot" data-comp="${c.id}" data-n="${potLeft}">Draw rest of Pot ${next.pot + 1}</button>` : ''}
        <button class="btn" data-act="draw-all" data-comp="${c.id}">Complete the draw</button>
        <button class="btn ghost" data-act="redraw" data-comp="${c.id}">Start over</button></div>`
    : edit ? `<div class="draw-controls"><span class="draw-step">Draw complete. Until the first result, you can move a nation to another group (it swaps with that group's nation from the same pot) or redraw.</span><button class="btn" data-act="redraw" data-comp="${c.id}">Redraw</button></div>` : '<p class="small muted">The draw is final.</p>';
  const last = d.revealed ? d.order[d.revealed - 1] : null;
  return `<section class="card"><div class="card-head"><h2>The draw</h2><span class="muted">Pots by world ranking${d.separated ? ' · confederations kept apart where possible' : ''}</span></div>
      ${last && !done ? `<div class="draw-last">${flag(last.code, 48)}<div><small>Just drawn</small><b>${esc(N(last.code).name)}</b><span>goes to ${esc(c.groups[last.group].name)}</span></div></div>` : ''}
      ${controls}${pots}</section>
    <section class="card"><h2>Groups</h2>${groupsGrid(c, done && edit)}</section>`;
}

function groupsGrid(c, movable) {
  const size = Math.max(...c.groups.map(g => g.teams.length), 1);
  return `<div class="draw-groups">${c.groups.map((g, gi) => `<div class="dg"><h4>${esc(g.name)}</h4>${Array.from({ length: Math.max(size, c.draw?.pots?.length || 0) }, (_, i) => {
    const code = g.teams[i];
    if (!code) return '<div class="dg-slot empty">—</div>';
    return `<div class="dg-slot">${team(code, { size: 22, rank: true })}${movable ? `<select class="sm-select" data-act-change="move-draw" data-comp="${c.id}" data-code="${code}" aria-label="Move ${esc(N(code).name)}"><option value="">Move…</option>${c.groups.map((gg, j) => (j === gi ? '' : `<option value="${j}">${esc(gg.name)}</option>`)).join('')}</select>` : ''}</div>`;
  }).join('')}</div>`).join('')}</div>`;
}

// ---------- format ----------
function compFormat(c) {
  const f = c.format;
  const n = c.entrants.length;
  if (!canEdit(c)) {
    return `<section class="card"><h2>Format</h2><p>The format is fixed now that results are in.</p><dl><dt>Groups</dt><dd>${f.pools ? 'Pool weeks' : f.groups || 'None (knockout only)'}</dd><dt>Knockout</dt><dd>${f.koSize ? `${f.koSize} nations` : 'None'}</dd><dt>Bronze game</dt><dd>${f.thirdPlace ? 'Yes' : 'No'}</dd><dt>Opens</dt><dd>${dayLabel(c.year, c.start)}</dd>${c.host ? `<dt>Host</dt><dd>${team(c.host)} · ${esc(c.city)}</dd>` : ''}</dl></section>`;
  }
  const maxG = n ? Math.floor(n / 3) : 8;
  const date = new Date(Date.UTC(c.year, 0, c.start)).toISOString().slice(0, 10);
  const nationOpts = (sel, pool) => pool.map(code => `<option value="${code}" ${code === sel ? 'selected' : ''}>${esc(N(code).name)}</option>`).join('');
  const all = Object.values(L.nations).sort((a, b) => a.name.localeCompare(b.name)).map(x => x.code);
  return `<section class="card"><h2>Format</h2>
    <p class="muted">Change how this edition runs. Saving clears the draw (and any fixtures), so it is made again with the new format. Locked once the first result is in.</p>
    <div class="form-grid">
      ${f.pools ? '' : `<label class="field">Groups<select id="fm-groups">${Array.from({ length: maxG + 1 }, (_, g) => `<option value="${g}" ${g === f.groups ? 'selected' : ''}>${g === 0 ? 'None (knockout only)' : `${g} group${g > 1 ? 's' : ''}${n ? ` of ~${Math.round(n / g)}` : ''}`}</option>`).join('')}</select></label>`}
      <label class="field">Knockout<select id="fm-ko">${[0, 2, 4, 8, 16, 32].filter(k => !n || k <= n).map(k => `<option value="${k}" ${k === f.koSize ? 'selected' : ''}>${k ? `${k} nations` : 'None (groups decide it)'}</option>`).join('')}</select></label>
      <label class="check"><input type="checkbox" id="fm-third" ${f.thirdPlace ? 'checked' : ''}> Bronze medal game</label>
      ${f.pools ? '' : `<label class="check"><input type="checkbox" id="fm-ghosts" ${f.groupHosts ? 'checked' : ''}> Each group hosted by its top seed</label>`}
      ${f.pools || !f.groups || !f.koSize ? '' : `<label class="check"><input type="checkbox" id="fm-class" ${f.classification ? 'checked' : ''}> Classification games (5th–8th place for quarterfinal losers, consolation bracket for group-stage exits)</label>`}
      <label class="field">Opening day<input type="date" id="fm-start" value="${date}" min="${c.year}-01-01" max="${c.year}-12-31"></label>
      ${f.pools ? `<label class="field">Finals host<select id="fm-finals">${nationOpts(c.finalsHost, c.entrants)}</select></label>` : `<label class="field">Host nation<select id="fm-host"><option value="">No host (neutral)</option>${nationOpts(c.host, all)}</select></label><label class="field">Host city<input id="fm-city" value="${esc(c.city || '')}"></label>`}
    </div>
    <div class="row" style="margin-top:14px"><button class="btn primary" data-act="save-format" data-comp="${c.id}">Save format</button></div></section>`;
}

// ---------- qualifying playoffs ----------
function playoffCard(c) {
  const g = c.format.groups;
  const pp = playoffPlan(c.places, g);
  const rule = `${pp.rows ? `${['', 'Every group winner', 'The top 2 in every group', 'The top 3 in every group'][pp.rows] || `The top ${pp.rows} in every group`} qualif${pp.rows === 1 ? 'ies' : 'y'} (${pp.direct} place${pp.direct === 1 ? '' : 's'}).` : ''} ${pp.left ? `The last ${pp.left === 1 ? 'place goes' : `${pp.left} places go`} to best-of-three playoff series between the next ${pp.size} nations, ranked by their group record${pp.size > 2 ? ` (1 v ${pp.size}, 2 v ${pp.size - 1}…)` : ''}. They start ${PLAYOFF_TRAVEL_DAYS} clear days after the group stage, so teams can travel. Games 1 and 2 are a doubleheader at the higher seed's home; game 3, if needed, is the next day.` : 'No playoffs are needed: the places divide evenly between the groups.'}`;
  if (!c.playoff) return `<section class="card"><h2>Playoffs</h2><p>${rule}</p><p class="muted">The playoff series are set once the group stage ends.</p></section>`;
  const chip = code => `<a class="qchip in" href="#nation-${code}">${flag(code, 20)}${esc(code)}</a>`;
  const ties = c.playoff.ties.map((t, i) => {
    const w = seriesScore(c, t);
    const games = t.games.map(id => c.matches.find(m => m.id === id));
    const row = code => `<div class="bg-row ${t.winner === code ? 'won' : t.winner ? 'lost' : ''}"><span class="team">${flag(code, 24)}<span class="seed">${esc(c.seedTags?.[code] || '')}</span><a class="team-link" href="#nation-${code}">${esc(N(code).name)}</a></span><span class="bg-r">${w[code]}</span></div>`;
    return `<div class="series"><div class="bgame"><div class="bg-head"><span>Playoff ${i + 1}${t.winner ? ' · ' + esc(N(t.winner).name) + ' qualify' : ''}</span><span>${dayLabel(c.year, c.playoff.day, { weekday: false })} · ${esc(N(t.hi).city)}</span></div>${row(t.hi)}${row(t.lo)}</div>
      <div class="series-games">${games.map(m => `<a href="#" data-act="box" data-id="${m.id}" class="sg ${m.result ? '' : 'tbd'}"><small>Game ${m.series.game}</small><b>${m.result ? `${m.result.home}–${m.result.away}` : dayLabel(c.year, m.day, { weekday: false })}</b></a>`).join('')}${games.length === 2 && !t.winner ? '<span class="sg tbd"><small>Game 3</small><b>if needed</b></span>' : ''}</div></div>`;
  }).join('');
  return `<section class="card"><h2>Playoffs</h2><p class="small muted">${rule}</p>
    ${c.playoff.direct.length ? `<h3>Qualified from the groups</h3><div class="road-picks" style="margin-bottom:14px">${c.playoff.direct.map(chip).join('')}</div>` : ''}
    <div class="series-grid">${ties || '<p class="muted">No playoffs this time.</p>'}</div>
    <p class="small muted">Game scores are shown with the host (the higher seed) first.</p></section>`;
}

// ---------- Confederation Cups ----------
function cupCard(c) {
  const sib = L.competitions.filter(x => x.type === 'confedcup' && x.year === c.year && x.confed === c.confed).sort((a, b) => a.division - b.division);
  return `<section class="card"><h2>Promotion &amp; relegation</h2><p>${esc(divName(c))} of ${c.divisions}: ${cupText(c)}.</p>
    ${c.status === 'done' ? `<h3>${c.division === 0 ? 'To the Challenger Cup' : 'Promoted'}</h3><div class="road-picks">${c.qualified.map(code => `<a class="qchip in" href="#nation-${code}">${flag(code, 20)}${esc(code)}</a>`).join('')}</div>${c.down ? `<h3 style="margin-top:12px">Relegated</h3><div class="road-picks">${(c.relegated || c.placements.slice(-c.down)).map(code => `<a class="qchip" href="#nation-${code}">${flag(code, 20)}${esc(code)}</a>`).join('')}</div>` : ''}` : '<p class="muted">Decided when the round robin ends.</p>'}
    <p class="small muted" style="margin-top:12px">If a nation joins or leaves (promoted to or relegated from the Nations League, or newly admitted), extra moves keep every division the same size. <a href="#confed-${c.confed}">All ${esc(L.confeds.find(x => x.id === c.confed)?.short || '')} divisions →</a></p></section>
    <section class="card"><h2>${c.year} divisions</h2><div class="road-rows">${sib.map(x => `<div class="road-row"><span class="road-cf">${eventBadge(x)}<small>${x.entrants.length} nations</small></span><span class="road-picks">${x.entrants.map(code => `<a class="qchip" href="#nation-${code}">${flag(code, 20)}${esc(code)}</a>`).join('')}</span><a class="small" href="#c-${x.id}">${x.status === 'done' ? 'Final table' : 'Open'} →</a></div>`).join('')}</div></section>`;
}

/** A confederation's Confederation Cup divisions: this season's, or next season's once it's over. */
function cupDivisionsCard(cfId) {
  const y = L.year;
  const comps = L.competitions.filter(x => x.type === 'confedcup' && x.year === y && x.confed === cfId).sort((a, b) => a.division - b.division);
  const divs = L.cups?.[cfId]?.divs || [];
  const moves = L.cups?.[cfId]?.moves || {};
  if (!comps.length && !divs.length) return '';
  const tag = code => ({ up: '▲', down: '▼', fromNL: '▼ NL', new: 'new' }[moves[code]] || '');
  const rows = comps.length ? comps.map(c => ({ name: divName(c), codes: c.status === 'done' ? c.placements : c.entrants, c })) : divs.map((d, i) => ({ name: `Division ${divLetter(i)}`, codes: d, c: null }));
  return `<section class="card"><h2>${esc(L.confeds.find(c => c.id === cfId)?.short || '')} Confederation Cup</h2>
    <p class="small muted">Every member outside the Nations League plays one round robin a year in its division, hosted by its top-ranked nation. Top ${cupRules(L, cfId).cc} of Division A → Challenger Cup; ${cupRules(L, cfId).up} up and ${cupRules(L, cfId).down} down between divisions. <a href="#office">Change →</a> · <a href="#family-confedcup-${cfId}">History and records →</a></p>
    <div class="road-rows">${rows.map(r => `<div class="road-row"><span class="road-cf"><b>${esc(r.name)}</b><small>${r.codes.length}</small></span><span class="road-picks">${r.codes.map(code => `<a class="qchip ${r.c?.qualified?.includes(code) ? 'in' : ''}" href="#nation-${code}" title="${esc(N(code).name)}">${flag(code, 20)}${esc(code)}${tag(code) && !comps.some(c => c.status !== 'scheduled') ? ` <small class="${moves[code] === 'up' ? 'good' : moves[code] === 'new' ? 'muted' : 'bad'}">${tag(code)}</small>` : ''}</a>`).join('')}</span>${r.c ? `<a class="small" href="#c-${r.c.id}">${r.c.status === 'done' ? 'Final table' : r.c.status === 'active' ? 'Live' : dayLabel(r.c.year, r.c.start, { weekday: false })} →</a>` : '<span></span>'}</div>`).join('')}</div></section>`;
}

// ---------- bracket builder ----------
function bracketBuilder(c) {
  const f = c.format;
  if (!f.koSize || f.koSize < 2 || c.status === 'done') return '';
  const k = f.koSize;
  const firstName = koLabel(k);
  // Once the knockout is drawn up: swap nations in the first round until it starts.
  if (c.koRounds.length) {
    const first = c.koRounds[0].map(id => c.matches.find(m => m.id === id));
    if (c.koRounds.length > 1 || first.some(m => m.result)) return `<section class="card"><h2>Bracket builder</h2><p class="muted">The knockout is under way, so the bracket is fixed.</p></section>`;
    const pool = first.flatMap(m => [m.home, m.away]);
    const sel = code => `<select data-act-change="ko-swap" data-comp="${c.id}" data-code="${code}">${pool.map(x => `<option value="${x}" ${x === code ? 'selected' : ''}>${esc(N(x).name)}${c.seedTags?.[x] ? ` (${esc(c.seedTags[x])})` : ''}</option>`).join('')}</select>`;
    return `<section class="card"><h2>Bracket builder</h2>
      <p class="muted">The ${firstName.toLowerCase()}s are set. Pick a different nation for any slot and the two nations swap places. Locked once the first ${firstName.toLowerCase()} result is in.</p>
      <div class="bb-grid">${first.map((m, i) => `<div class="bb-game"><b>Game ${i + 1}</b>${sel(m.home)}<span class="muted small">v</span>${sel(m.away)}</div>`).join('')}</div>
      <p class="small muted">Winners of games 1 and 2 meet in the next round, then 3 and 4, and so on.</p></section>`;
  }
  const custom = !!f.bracket;
  const pairs = f.bracket || defaultBracket(c);
  const sources = bracketSources(c);
  const opt = sel => sources.map(x => `<option value="${x}" ${x === sel ? 'selected' : ''}>${esc(sourceLabel(x, c))}</option>`).join('');
  const nl = f.koStartOffset != null;
  const next = n => (n > 2 ? koLabel(n / 2).toLowerCase() : 'final');
  return `<section class="card"><h2>Bracket builder</h2>
    <p class="muted">Set who meets whom in the ${firstName.toLowerCase()}s and how the knockout is scheduled. You can change this until the knockout starts, even during the group stage; it doesn't touch the draw or group fixtures.</p>
    <div class="seg" style="margin:6px 0 12px"><button class="${custom ? '' : 'active'}" data-act="bb-mode" data-comp="${c.id}" data-mode="standard">Standard</button><button class="${custom ? 'active' : ''}" data-act="bb-mode" data-comp="${c.id}" data-mode="custom">Custom</button></div>
    ${custom ? `<div class="bb-grid">${pairs.map((p, i) => `<div class="bb-game"><b>Game ${i + 1}</b><select data-bb="${i}" data-side="0" data-prev="${p[0]}" data-act-change="bb-pick">${opt(p[0])}</select><span class="muted small">v</span><select data-bb="${i}" data-side="1" data-prev="${p[1]}" data-act-change="bb-pick">${opt(p[1])}</select></div>`).join('')}</div>
      <p class="small muted">Picking a place that's already in another game swaps the two. Bracket path: winners of games 1 and 2 meet in the ${next(k)}, then 3 and 4, and so on. “Best 3rd-placed” picks the strongest group-stage records among the nations that finished in that place.</p>`
    : `<p>Nations are seeded by their group results (group winners first), then paired 1 v ${k}, 2 v ${k - 1} and so on, keeping nations from the same group apart in the first round. Switch to Custom to set the pairings yourself, starting from this template:</p>
      <div class="bb-grid">${pairs.map((p, i) => `<div class="bb-game"><b>Game ${i + 1}</b><span>${esc(sourceLabel(p[0], c))}</span><span class="muted small">v</span><span>${esc(sourceLabel(p[1], c))}</span></div>`).join('')}</div>`}
    <div class="form-grid" style="margin-top:12px">
      ${nl ? '' : `<label class="field">Knockout starts<select id="bb-gap">${[1, 2, 3, 4, 5, 7].map(d => `<option value="${d}" ${(f.koGap || 2) === d ? 'selected' : ''}>${d === 1 ? 'the day after the groups' : `${d} days after the groups`}</option>`).join('')}</select></label>`}
      <label class="field">Between rounds<select id="bb-rest">${[0, 1, 2].map(d => `<option value="${d}" ${(f.koRest || 0) === d ? 'selected' : ''}>${d === 0 ? 'Play on consecutive days' : `${d} rest day${d > 1 ? 's' : ''}`}</option>`).join('')}</select></label>
    </div>
    <div class="row" style="margin-top:12px"><button class="btn primary" data-act="bb-save" data-comp="${c.id}">Save bracket</button>${custom ? `<button class="btn" data-act="bb-mode" data-comp="${c.id}" data-mode="standard">Reset to standard</button>` : ''}</div></section>`;
}

// ======================= WORLD RANKING =======================
export function ranking() {
  const age = S.rankAge && L.youth?.[S.rankAge] ? S.rankAge : null; // null = senior
  const V = age ? youthView(L, age) : L;
  const hist = V.rankHistory;
  if (S.rankAgeSeen !== age) { S.rankAgeSeen = age; S.release = null; }
  const ri = S.release != null && S.release < hist.length ? S.release : hist.length - 1;
  const rel = hist[ri];
  const prevRel = hist[ri - 1];
  const cf = S.rankConfed;
  const isLive = ri === hist.length - 1;
  const pts = isLive ? Object.fromEntries(Object.values(V.nations).map(n => [n.code, n.points])) : rel.points;
  const unr = new Set(isLive ? Object.values(V.nations).filter(n => n.provisional).map(n => n.code) : rel.unranked || []);
  const order = Object.keys(pts).filter(c => N(c) && !unr.has(c)).sort((a, b) => pts[b] - pts[a]);
  const unrList = [...unr].filter(c => N(c) && (!cf || N(c).confed === cf)).sort((a, b) => (N(b).provGames || 0) - (N(a).provGames || 0) || N(a).name.localeCompare(N(b).name));
  const prevOrder = prevRel ? Object.keys(prevRel.points).filter(c => !(prevRel.unranked || []).includes(c)).sort((a, b) => prevRel.points[b] - prevRel.points[a]) : [];
  const list = order.filter(c => !cf || N(c).confed === cf);
  const movers = prevRel ? order.filter(c => prevOrder.includes(c)).map(c => ({ c, d: prevOrder.indexOf(c) + 1 - (order.indexOf(c) + 1) })).sort((a, b) => b.d - a.d) : [];
  const top = order.slice(0, 8);
  const palette = ['#16133d', '#c8233a', '#e0a800', '#1e5bd8', '#0f8a7a', '#6a1b9a', '#c4452a', '#5d6078'];
  const series = top.map((c, i) => ({ code: c, color: palette[i], points: hist.slice(0, ri + 1).map(h => rankAt(h, c)) }));
  return `
  <div class="page-head"><h1>WFF ${age ? `${age === 'U18' ? 'U-18' : 'U-15'} ` : ''}World Ranking</h1><span class="sub">${age ? `Youth fastpitch · ${age === 'U18' ? 'under 18' : 'under 15'}` : `Women's fastpitch`} · ${order.length} member associations</span><span class="spacer"></span>
    <label class="field inline">Release <select data-act-change="release">${hist.map((h, i) => `<option value="${i}" ${i === ri ? 'selected' : ''}>${esc(h.label)}</option>`).reverse().join('')}</select></label></div>
  <div class="chips">${[['', 'Senior'], ['U18', 'U-18'], ['U15', 'U-15']].map(([k, l]) => `<button class="chip ${(age || '') === k ? 'active' : ''}" data-act="rank-age" data-age="${k}">${l}</button>`).join('')}</div>
  <div class="chips"><button class="chip ${!cf ? 'active' : ''}" data-act="rank-confed" data-cf="">World</button>${L.confeds.map(c => `<button class="chip ${cf === c.id ? 'active' : ''}" data-act="rank-confed" data-cf="${c.id}">${esc(c.short)}</button>`).join('')}</div>
  <div class="rank-layout">
    <section class="card"><div class="table-wrap"><table class="wr"><thead><tr><th class="c">Rank</th><th></th><th>Team</th><th class="num">Total points</th><th class="num">Previous points</th><th class="num">+/−</th><th>Confederation</th></tr></thead><tbody>
      ${list.map(c => {
        const r = order.indexOf(c) + 1;
        const pr = prevOrder.indexOf(c) + 1;
        const pp = prevRel?.points[c];
        const d = pp != null ? pts[c] - pp : 0;
        return `<tr class="clickable" data-href="#nation-${c}"><td class="pos big">${r}</td><td>${moveArrow(pr ? pr - r : 0)}</td><td>${team(c, { size: 30 })}</td><td class="num b">${fmt(pts[c], 2)}</td><td class="num muted">${pp != null ? fmt(pp, 2) : '—'}</td><td class="num ${d > 0 ? 'good' : d < 0 ? 'bad' : 'muted'}">${d ? signed(d) : '—'}</td><td>${confBadge(N(c).confed)}</td></tr>`;
      }).join('')}
      ${unrList.length ? `<tr class="unranked-head"><td colspan="7">Unranked: new members enter the ranking after ${PROVISIONAL_GAMES} games</td></tr>${unrList.map(c => `<tr class="clickable unranked" data-href="#nation-${c}"><td class="pos">NR</td><td></td><td>${team(c, { size: 30 })}</td><td class="num muted">${fmt(pts[c], 2)}</td><td class="num muted" colspan="2">${isLive ? `${N(c).provGames || 0} of ${PROVISIONAL_GAMES} games` : ''}</td><td>${confBadge(N(c).confed)}</td></tr>`).join('')}` : ''}
    </tbody></table></div></section>
    <aside>
      <section class="card"><h3>This release</h3><p class="rel-name">${esc(rel.label)}</p><p class="small muted" style="margin:0">A new release comes out after every tournament and at year end.${isLive ? ' Points shown are live, including matches since this release.' : ''}</p></section>
      ${movers.some(x => x.d) ? `<section class="card"><h3>Biggest movers</h3><ul class="movers">${movers.slice(0, 3).filter(x => x.d > 0).map(x => `<li>${team(x.c, { size: 20 })}<span class="move up">▲ ${x.d}</span></li>`).join('')}${movers.slice(-3).reverse().filter(x => x.d < 0).map(x => `<li>${team(x.c, { size: 20 })}<span class="move down">▼ ${-x.d}</span></li>`).join('')}</ul></section>` : ''}
      <section class="card"><h3>Top 8 over time</h3>${rankChart(series, hist.slice(0, ri + 1).map(h => shortLabel(h.label)), { maxRank: 12, w: 460, h: 300 })}
        <div class="legend">${series.map(s => `<span style="--c:${s.color}"><i></i>${esc(N(s.code).name)}</span>`).join('')}</div></section>
      <section class="card"><h3>How the ranking is calculated</h3>
        <p class="formula">P = P<sub>before</sub> + I × (W − W<sub>e</sub>)</p>
        <ul class="small explain">
          <li><b>W<sub>e</sub></b>, the expected result = 1 / (10<sup>−dr/${L.settings.rankingDivisor}</sup> + 1), where dr is the points gap.</li>
          <li><b>W</b> rewards the score: a run-rule or 7+ run win is 1.0, 4–6 runs 0.9, 2–3 runs 0.8, 1 run 0.7 and an extra-inning win 0.65. The loser takes the rest.</li>
          <li><b>I</b>, the match importance, runs from ${L.settings.importance.friendly.group} for friendlies to ${L.settings.importance.olympics.ko} for Olympic knockout games.${age ? ' Youth rankings use the same formula with only youth games: confederation championships count like senior ones, youth World Cups like the World Cup.' : ''}</li>
          ${L.settings.confedWeighting !== false ? `<li><b>Confederation strength:</b> a match counts at the average of the two nations' confederation coefficients (${L.confeds.map(c => `${esc(c.short)} ${confedCoef(L, c.id).toFixed(2)}`).join(', ')}), and confederation-event bonuses at their own.</li>` : ''}
          <li>${L.settings.noLossInKnockouts ? 'Knockout losers at final tournaments keep their points.' : 'Knockout losers lose points as in any match.'}</li>
          <li><b>Placement bonuses</b> count in full this year and next, then at ${BONUS_WEIGHTS[2] * 100}% and ${BONUS_WEIGHTS[3] * 100}%.</li>
          <li><b>Starting points:</b> the founding nations started from 1,000 plus a head start (or minus a deficit) from their strength. It doesn't fade: a nation that doesn't live up to it gives points to the nations that beat it. New members start at the bottom of the table and are unranked until they've played ${PROVISIONAL_GAMES} games.</li>
        </ul><a class="small" href="#office">Ranking regulations →</a></section>
    </aside>
  </div>`;
}

// ======================= MEMBERS =======================
export function members() {
  const q = (S.search || '').toLowerCase();
  const cf = S.nationConfed;
  const view = S.membersView || 'cards';
  const all = rankingTable(L).filter(n => (!cf || n.confed === cf) && (!q || n.name.toLowerCase().includes(q) || n.code.toLowerCase().includes(q)));
  const ttl = {};
  titles(L).forEach(t => (ttl[t.code] = t));
  const groups = cf ? [L.confeds.find(c => c.id === cf)] : L.confeds;
  const body = view === 'table'
    ? `<section class="card"><div class="table-wrap"><table><thead><tr><th class="c">Rank</th><th>Nation</th><th>Confed</th><th>Home</th><th class="num">Overall</th><th class="num">Bat</th><th class="num">Pitch</th><th class="num">Field</th><th class="num">Points</th><th>Form</th><th>Honours</th></tr></thead><tbody>
      ${all.map(n => `<tr class="clickable" data-href="#nation-${n.code}"><td class="pos">${worldRank(n.code)}</td><td>${team(n.code)}</td><td>${confBadge(n.confed)}</td><td class="muted">${esc(n.city)}</td><td class="num b">${overall(n)}</td><td class="num">${n.rating.off}</td><td class="num">${n.rating.pit}</td><td class="num">${n.rating.def}</td><td class="num">${fmt(n.points, 0)}</td><td>${formPills(n.code)}</td><td class="small">${ttl[n.code] ? honourText(ttl[n.code]) : ''}</td></tr>`).join('')}
    </tbody></table></div></section>`
    : groups.map(g => {
      const ms = all.filter(n => n.confed === g.id);
      if (!ms.length) return '';
      return `<section class="card"><div class="card-head">${confBadge(g.id)}<h2>${esc(g.name)}</h2><span class="muted">${ms.length} member${ms.length === 1 ? '' : 's'}</span></div><div class="member-grid">${ms.map(n => `<a class="member" href="#nation-${n.code}">${flag(n.code, 72)}<span class="m-name">${esc(n.name)}${L.settings.managed.includes(n.code) ? ' <span class="star">★</span>' : ''}</span><span class="m-meta"><b>#${worldRank(n.code)}</b> · ${fmt(n.points, 0)} pts</span>${ttl[n.code] ? `<span class="m-hon">${honourIcons(ttl[n.code])}</span>` : ''}</a>`).join('')}</div></section>`;
    }).join('');
  return `
  <div class="page-head"><h1>Member Associations</h1><span class="sub">${Object.keys(L.nations).length} national federations in ${L.confeds.length} confederations</span></div>
  <div class="toolbar">
    <div class="chips"><button class="chip ${!cf ? 'active' : ''}" data-act="nation-confed" data-cf="">All</button>${L.confeds.map(c => `<button class="chip ${cf === c.id ? 'active' : ''}" data-act="nation-confed" data-cf="${c.id}">${esc(c.short)}</button>`).join('')}</div>
    <input type="search" id="member-search" placeholder="Find a nation" value="${esc(S.search || '')}" aria-label="Find a nation">
    <div class="seg"><button class="${view === 'cards' ? 'active' : ''}" data-act="members-view" data-v="cards">Flags</button><button class="${view === 'table' ? 'active' : ''}" data-act="members-view" data-v="table">Table</button></div>
    <button class="btn primary" data-act="admit-open">+ Add a nation</button>
  </div>
  ${S.addOpen ? admitPanel() : ''}
  <div id="member-body">${body || '<div class="card empty">No nation matches that search.</div>'}</div>`;
}

function admitPanel() {
  if (!S.addOpen) return '';
  const w = S.world;
  if (!w) return '<section class="card" id="admit"><p class="muted">Loading the list of nations…</p></section>';
  const free = w.WORLD.filter(r => !L.nations[r[0]]);
  const pick = free.find(r => r[0] === S.worldPick) || null;
  const confOf = r => (L.confeds.some(c => c.id === r[3]) ? r[3] : L.confeds[0]?.id);
  const groups = L.confeds.map(cf => ({ cf, rows: free.filter(r => confOf(r) === cf.id) })).filter(g => g.rows.length);
  return `<section class="card" id="admit"><div class="card-head"><h2>Admit a member association</h2><button class="btn sm" data-act="admit-close">Close</button></div>
    <p class="muted">${free.length} Olympic nations aren't members yet. Pick one: its flag, home city and time zone come with it.</p>
    <div class="admit-row">
      <div class="admit-flag">${pick ? `<img class="flag" src="${w.WORLD_FLAGS[pick[0]]}" width="96" height="72" alt="">` : '<div class="flag-empty"></div>'}</div>
      <div class="form-grid" style="flex:1">
        <label class="field">Nation<select id="ad-pick" data-act-change="admit-pick"><option value="">Choose a nation…</option>${groups.map(g => `<optgroup label="${esc(g.cf.short)}">${g.rows.map(r => `<option value="${r[0]}" ${r[0] === S.worldPick ? 'selected' : ''}>${esc(r[1])} (${r[0]})</option>`).join('')}</optgroup>`).join('')}</select></label>
        <label class="field">Confederation<select id="ad-confed">${L.confeds.map(c => `<option value="${c.id}" ${pick && confOf(pick) === c.id ? 'selected' : ''}>${esc(c.short)}</option>`).join('')}</select></label>
        <label class="field">Home city<input id="ad-city" value="${esc(pick ? pick[4] : '')}"></label>
        <label class="field">Strength (10–99)<input id="ad-ovr" type="number" min="10" max="99" value="${S.addOvr || 30}" style="width:6em"></label>
      </div>
    </div>
    <div class="row" style="margin-top:12px"><button class="btn primary" data-act="admit-world" ${pick ? '' : 'disabled'}>Admit ${pick ? esc(pick[1]) : ''}</button></div>
    <details style="margin-top:14px"><summary class="muted">Not on the list? Add a custom nation</summary><div class="form-grid" style="margin-top:12px">
      <label class="field">Code<input id="nn-code" maxlength="3" placeholder="XYZ"></label>
      <label class="field">Name<input id="nn-name" placeholder="Name"></label>
      <label class="field">Home city<input id="nn-city" placeholder="City"></label>
      <label class="field">Confederation<select id="nn-confed">${L.confeds.map(c => `<option value="${c.id}">${esc(c.short)}</option>`).join('')}</select></label>
      <label class="field">Strength (10–99)<input id="nn-ovr" type="number" value="30"></label>
      <label class="field">Flag image<input type="file" id="nn-flag" accept="image/*"></label>
      <button class="btn primary" data-act="add-nation">Admit</button></div>
      <p class="small muted">No flag image? The nation gets a striped flag in colors you can change on its Edit tab.</p></details>
  </section>`;
}

function honourText(t) {
  return [t.olympics && `${t.olympics}× Olympic gold`, t.worldcup && `${t.worldcup}× World Cup`, t.nationsleague && `${t.nationsleague}× Nations League`, t.confed && `${t.confed}× confed`].filter(Boolean).join(' · ');
}
function honourIcons(t) {
  return [['olympics', t.olympics], ['worldcup', t.worldcup], ['nationsleague', t.nationsleague], ['confed', t.confed]].filter(x => x[1]).map(([k, v]) => `<span title="${familyOf(k).short}">${trophy(k, 16)}${v}</span>`).join('');
}

// ======================= NATION PROFILE =======================
export function nation(code, tab = 'overview') {
  const n = N(code);
  if (!n) return '<div class="card empty">Nation not found.</div>';
  const rank = worldRank(code);
  const rs = rankStats(L, code);
  const managed = L.settings.managed.includes(code);
  const tabs = [['overview', 'Overview'], ['matches', 'Matches'], ['record', 'Tournament record'], ['h2h', 'Head-to-head'], ...(L.youth ? [['youth', 'Youth']] : []), ['edit', 'Edit']];
  if (!tabs.some(t => t[0] === tab)) tab = 'overview';
  const body = { overview: nationOverview, matches: nationMatches, record: nationRecord, h2h: nationH2H, youth: nationYouth, edit: nationEdit }[tab](code);
  const cfObj = L.confeds.find(c => c.id === n.confed);
  return `
  <section class="profile" style="--tc:${teamColors(code).main}">
    <div class="pf-flag">${flag(code, 168)}</div>
    <div class="pf-main"><div class="pf-kicker">${confBadge(n.confed)} <span>${esc(cfObj?.name || '')}</span></div><h1>${esc(n.name)}</h1>
      <div class="pf-meta"><span>${esc(n.code)}</span><span class="dot">·</span><span>${esc(n.city)}</span><span class="dot">·</span><span>Team strength ${overall(n)}</span></div>
      <div class="row" style="margin-top:14px"><button class="btn ${managed ? 'gold' : 'ghost-light'}" data-act="toggle-managed" data-code="${code}">${managed ? '★ You manage this nation' : '☆ Manage this nation'}</button></div></div>
    <div class="pf-rank"><small>World Ranking</small><b>${rank}</b><span>${fmt(n.points, 2)} pts</span><div class="pf-hilo"><span>Highest <b>${rs.hi ? Math.min(rs.hi.rank, rank) : rank}</b></span><span>Lowest <b>${rs.lo ? Math.max(rs.lo.rank, rank) : rank}</b></span></div></div>
  </section>
  <nav class="tabs">${tabs.map(([k, l]) => `<a href="#nation-${code}${k === 'overview' ? '' : '-' + k}" class="${tab === k ? 'active' : ''}">${l}</a>`).join('')}</nav>
  ${body}`;
}

function nationOverview(code) {
  const n = N(code);
  const all = record(playedGames(L, (c, m) => m.away === code || m.home === code), code);
  const app = appearances(L).find(a => a.code === code) || { worldcup: 0, olympics: 0 };
  const t = titles(L).find(x => x.code === code);
  const upcoming = [];
  for (const c of yearCompetitions(L, L.year, { friendlies: true })) for (const m of c.matches) if (!m.result && (m.away === code || m.home === code)) upcoming.push({ comp: c, match: m });
  upcoming.sort((a, b) => a.match.day - b.match.day);
  const entered = yearCompetitions(L).filter(c => c.entrants.includes(code) && c.status === 'scheduled');
  const hist = L.rankHistory;
  const series = [{ code, color: teamColors(code).main, titles: hist.map(h => h.label), points: hist.map(h => rankAt(h, code)) }];
  const recent = form(L, code, 8).reverse();
  return `
  <div class="stat-row">
    <div><b>${all.w}-${all.l}</b><small>All-time W-L</small></div>
    <div><b>${pct(all.w, all.l)}</b><small>Win pct.</small></div>
    <div><b>${app.olympics}</b><small>Olympic appearances</small></div>
    <div><b>${app.worldcup}</b><small>World Cup appearances</small></div>
    <div><b>${t ? t.olympics + t.worldcup + t.nationsleague + t.confed + t.challenger : 0}</b><small>Titles</small></div>
    <div>${formPills(code, 5)}<small>Last 5</small></div>
  </div>
  <div class="ov-grid">
    <section class="card"><h2>Fixtures</h2>
      ${upcoming.length ? `<div class="mc-list">${upcoming.slice(0, 6).map(g => matchRow(g.comp, g.match, { showComp: true, showDate: true })).join('')}</div>` : entered.length ? '' : '<p class="muted">No fixtures scheduled.</p>'}
      ${entered.length ? `<ul class="news">${entered.map(c => `<li><span class="when">${dayLabel(c.year, c.start, { weekday: false })}</span><span>${eventBadge(c)} Entered in the <a href="#c-${c.id}">${esc(c.name)}</a> · ${hostLine(c)}</span></li>`).join('')}</ul>` : ''}
      <h2 style="margin-top:18px">Recent results</h2>
      ${recent.length ? `<div class="mc-list">${recent.map(g => matchRow(g.comp, g.match, { showComp: true, showDate: true })).join('')}</div>` : '<p class="muted">No matches played yet.</p>'}
    </section>
    <div class="stack">
      <section class="card"><h2>Team strength</h2>${ratingBars(n)}<p class="small muted">The tick marks the start of ${L.year}. Strength drifts toward the program's potential (${Math.round(n.potential)}) between seasons.</p></section>
      <section class="card"><h2>Ranking history</h2>${rankChart(series, hist.map(h => shortLabel(h.label)), { w: 520, h: 260 })}</section>
      <section class="card"><h2>Honours</h2>${t ? `<div class="hon-list">${[['olympics', t.olympics, 'Olympic gold'], ['worldcup', t.worldcup, 'World Cup'], ['nationsleague', t.nationsleague, 'Nations League'], ['confed', t.confed, 'Confederation title'], ['challenger', t.challenger, 'Challenger Cup']].filter(x => x[1]).map(([k, v, l]) => `<div>${trophy(k, 36)}<b>${v}</b><span>${l}${v > 1 && !l.endsWith('gold') ? 's' : ''}</span></div>`).join('')}</div>` : '<p class="muted">No titles yet.</p>'}</section>
    </div>
  </div>`;
}

function nationMatches(code) {
  const years = [...new Set(L.competitions.map(c => c.year))].sort((a, b) => b - a);
  const y = S.viewYear;
  const games = [];
  for (const c of yearCompetitions(L, y, { friendlies: true })) for (const m of c.matches) if (m.away === code || m.home === code) games.push({ comp: c, match: m });
  games.sort((a, b) => a.match.day - b.match.day);
  const r = record(games.filter(g => g.match.result), code);
  return `<section class="card"><div class="card-head"><h2>${y} matches</h2><span class="muted">${r.w}-${r.l} · ${r.rf}-${r.ra} runs</span><span class="more"><select data-act-change="view-year" aria-label="Year">${years.map(v => `<option ${v === y ? 'selected' : ''}>${v}</option>`).join('')}</select></span></div>
    ${games.length ? groupedMatches(games, { showDate: true }) : '<p class="muted">No matches this year.</p>'}</section>`;
}

// ---------- youth ----------
const programName = p => (p >= 6 ? 'Elite' : p >= 3 ? 'Strong' : p > -3 ? 'Average' : p > -6 ? 'Weak' : 'Poor');
function nationYouth(code) {
  const it = incomingTalent(L, code);
  const ageCard = age => {
    const t = youthTeam(L, age, code);
    if (!t) return '';
    const v = youthView(L, age);
    const yt = v.nations[code];
    const rank = youthRanking(L, age).findIndex(n => n.code === code) + 1;
    const games = playedGames(L, (c, m) => (c.age === age) && (m.away === code || m.home === code), { youth: true });
    const r = record(games, code);
    return `<section class="card"><div class="card-head"><h2>${age === 'U18' ? 'U-18' : 'U-15'} team</h2><span class="muted">${age} World No. ${yt.provisional ? 'NR' : rank} · ${fmt(yt.points, 2)} pts</span></div>
      ${ratingBars(yt)}
      <p class="small" style="margin-top:10px"><b>Programme:</b> ${programName(t.program)} <span class="muted">(${t.program >= 0 ? '+' : ''}${t.program.toFixed(1)} on new groups)</span> · <b>Record:</b> ${r.w}–${r.l}</p>
      ${games.length ? `<h3>Latest games</h3><div class="rec-list">${games.slice(-6).reverse().map(g => { const t = teamView(g.match, code); return `<a href="#" data-act="box" data-id="${g.match.id}" class="rec-game">${eventBadge(g.comp)} <b class="${t.won ? 'good' : 'bad'}">${t.won ? 'W' : 'L'} ${t.f}–${t.a}</b> v ${flag(t.opp, 18)} ${esc(N(t.opp).name)} <small class="muted">· ${esc(g.match.stage)} · ${dayLabel(g.comp.year, g.match.day, { weekday: false })}</small></a>`; }).join('')}</div>` : '<p class="muted small">No youth games yet.</p>'}</section>`;
  };
  const feed = L.settings.youthFeed ?? 'normal';
  return `<div class="ov-grid">${ageCard('U18')}${ageCard('U15')}</div>
    ${it ? `<section class="card"><h2>Incoming talent</h2>
      <p>The U-18 side (${it.u18}) is <b class="${it.gap > 0 ? 'good' : it.gap < 0 ? 'bad' : ''}">${it.gap > 0 ? '+' : ''}${it.gap}</b> against the senior ceiling. Groups reach the senior team about three years after U-18 (and U-15 groups reach U-18 about three years after that), so ${it.gap > 2 ? 'a stronger generation is on its way' : it.gap < -2 ? 'the senior side may get weaker as this group comes through' : 'the next generation looks about as good as this one'}.</p>
      <p class="small muted">${it.lastLift ? `Last off-season the youth pipeline moved the senior ceiling by <b>${it.lastLift > 0 ? '+' : ''}${it.lastLift}</b>. ` : ''}Youth feed: ${feed}${feed === 'off' ? '' : ''}. <a href="#office">Change →</a></p></section>` : ''}
    ${nationRecord(code, { youth: true })}`;
}

function nationRecord(code, { youth = false } = {}) {
  const tr = tournamentRecord(L, code);
  return FAMILIES.filter(f => !!f.youth === youth).map(f => {
    const rows = tr[f.key];
    const best = rows.filter(r => r.place >= 0 && r.comp.status === 'done').sort((a, b) => a.place - b.place)[0];
    return `<section class="card"><div class="card-head">${trophy(f.key, 30)}<h2>${esc(f.name)}</h2><span class="muted">${rows.length} appearance${rows.length === 1 ? '' : 's'}${best ? ` · best: ${esc(finishText(best.comp, code))}` : ''}</span></div>
      ${rows.length ? `<div class="table-wrap"><table><thead><tr><th>Edition</th><th>Host</th><th>Result</th><th class="num">Position</th><th class="num">W-L</th><th class="num">RF-RA</th></tr></thead><tbody>${rows.slice().reverse().map(r => `<tr class="clickable ${(isQual(r.comp) ? r.comp.qualified?.includes(code) : r.place === 0) ? 'gold-row' : ''}" data-href="#c-${r.comp.id}"><td class="b">${r.comp.year}</td><td>${r.comp.host ? team(r.comp.host, { link: false, size: 18 }) : r.comp.type === 'nationsleague' ? '<span class="small muted">Several</span>' : ''}</td><td>${r.place >= 0 && r.place < 3 && r.comp.status === 'done' && !isQual(r.comp) ? ['🥇 ', '🥈 ', '🥉 '][r.place] : ''}${esc(r.finish)}</td><td class="num">${r.place >= 0 ? `${r.place + 1} / ${r.comp.entrants.length}` : '—'}</td><td class="num">${r.w}-${r.l}</td><td class="num">${r.rf}-${r.ra}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Has not taken part yet.</p>'}</section>`;
  }).join('');
}

function nationH2H(code) {
  const rows = headToHead(L, code);
  return `<section class="card"><h2>Head-to-head</h2>${rows.length ? `<div class="table-wrap"><table><thead><tr><th>Opponent</th><th>Confed</th><th class="num">Played</th><th class="num">W</th><th class="num">L</th><th class="num">RF</th><th class="num">RA</th><th>Last meeting</th></tr></thead><tbody>
    ${rows.map(r => { const lm = r.last; const t = teamView(lm.match, code); return `<tr><td>${team(r.opp, { rank: true })}</td><td>${confBadge(N(r.opp).confed)}</td><td class="num">${r.w + r.l}</td><td class="num b ${r.w > r.l ? 'good' : ''}">${r.w}</td><td class="num ${r.l > r.w ? 'bad' : ''}">${r.l}</td><td class="num">${r.rf}</td><td class="num">${r.ra}</td><td><a href="#" data-act="box" data-id="${lm.match.id}">${t.won ? 'Won' : 'Lost'} ${t.f}-${t.a}</a> <span class="muted small">${lm.comp.year} ${esc(lm.comp.type === 'confed' ? lm.comp.short : EVENT_LABEL[lm.comp.type])}</span></td></tr>`; }).join('')}
  </tbody></table></div>` : '<p class="muted">No matches played yet.</p>'}</section>`;
}

function nationEdit(code) {
  const n = N(code);
  const cols = n.flag.colors;
  return `<section class="card"><h2>Federation records</h2>
    <div class="form-grid">
      <label class="field">Name<input id="ed-name" value="${esc(n.name)}"></label>
      <label class="field">Home city<input id="ed-city" value="${esc(n.city)}"></label>
      <label class="field">Confederation<select id="ed-confed">${L.confeds.map(c => `<option value="${c.id}" ${c.id === n.confed ? 'selected' : ''}>${esc(c.short)}</option>`).join('')}</select></label>
      <label class="field">Batting<input id="ed-off" type="number" min="10" max="99" value="${n.rating.off}"></label>
      <label class="field">Pitching<input id="ed-pit" type="number" min="10" max="99" value="${n.rating.pit}"></label>
      <label class="field">Fielding<input id="ed-def" type="number" min="10" max="99" value="${n.rating.def}"></label>
      <label class="field">Potential<input id="ed-pot" type="number" min="10" max="99" value="${Math.round(n.potential)}"></label>
      <label class="field">Match points<input id="ed-elo" type="number" step="0.01" value="${n.elo}"></label>
    </div>
    <h3 style="margin-top:18px">Flag</h3>
    <div class="row">${flag(code, 96)}<label class="field">Upload a flag image<input type="file" id="ed-flagimg" accept="image/*"></label>${n.flagImg ? `<button class="btn sm" data-act="reset-flag" data-code="${code}">Use the standard flag</button>` : ''}</div>
    <details style="margin-top:10px"><summary class="muted small">Team colors (used for accents)</summary><div class="row" style="margin-top:8px">${[0, 1, 2].map(i => `<input type="color" id="ed-c${i}" value="${esc(cols[i] || '#ffffff')}">`).join('')}<select id="ed-orient">${[['h', 'Horizontal stripes'], ['v', 'Vertical stripes'], ['d', 'Disc on a field']].map(([k, l]) => `<option value="${k}" ${n.flag.orient === k ? 'selected' : ''}>${l}</option>`).join('')}</select><label class="check small"><input type="checkbox" id="ed-two" ${cols.length < 3 ? 'checked' : ''}>2 colors</label></div></details>
    <div class="row" style="margin-top:16px"><button class="btn primary" data-act="save-nation" data-code="${code}">Save changes</button><span class="muted small">A confederation change counts from the next year's draws.</span></div>
  </section>`;
}

// ======================= CONFEDERATIONS =======================
export function confeds() {
  const latest = id => L.competitions.filter(c => c.type === 'confed' && c.confed === id && c.status === 'done').pop();
  return `
  <div class="page-head"><h1>Confederations</h1><span class="sub">${L.confeds.length} continental bodies · odd-year championships decide World Cup and Olympic places</span></div>
  <div class="conf-grid">${L.confeds.map(cf => {
    const mem = rankingTable(L, cf.id);
    const ch = latest(cf.id);
    return `<a class="card conf-card" href="#confed-${cf.id}" style="--cc:${confedColor(cf.id)}">
      <div class="cc-top"><span class="cc-mark">${esc(cf.short)}</span><div><b>${esc(cf.name)}</b><small>${mem.length} member associations</small></div></div>
      <div class="cc-flags">${mem.slice(0, 14).map(n => flag(n.code, 30)).join('')}${mem.length > 14 ? `<span class="muted small">+${mem.length - 14}</span>` : ''}</div>
      <dl><dt>Top ranked</dt><dd>${mem[0] ? team(mem[0].code, { link: false, rank: true }) : '—'}</dd><dt>Champion</dt><dd>${ch ? `${team(ch.placements[0], { link: false })} <span class="muted small">${ch.year}</span>` : '—'}</dd><dt>World Cup / Olympic places</dt><dd>${L.settings.worldCupSlots[cf.id] || 0} / ${L.settings.olympicSlots[cf.id] || 0}</dd></dl></a>`;
  }).join('')}</div>`;
}

export function confed(id) {
  const cf = L.confeds.find(c => c.id === id);
  if (!cf) return '<div class="card empty">Confederation not found.</div>';
  const mem = rankingTable(L, id);
  const champs = L.competitions.filter(c => c.type === 'confed' && c.confed === id).reverse();
  const ttl = {};
  titles(L).forEach(t => (ttl[t.code] = t));
  return `
  <section class="feature small" style="--ec:${confedColor(id)}"><div class="fb-main"><div class="fb-kicker"><a href="#confeds">Confederations</a></div><h1>${esc(cf.name)}</h1><div class="fb-meta"><span>${mem.length} member associations</span><span class="dot">·</span><span>World Cup places ${L.settings.worldCupSlots[id] || 0}</span><span class="dot">·</span><span>Olympic places ${L.settings.olympicSlots[id] || 0}</span></div></div><span class="cc-mark big">${esc(cf.short)}</span></section>
  <div class="ov-grid">
    <section class="card"><h2>Members</h2><div class="table-wrap"><table><thead><tr><th class="c">${esc(cf.short)}</th><th class="c">World</th><th>Nation</th><th class="num">Points</th><th class="num">Strength</th><th>Last 5</th><th class="c">Titles</th></tr></thead><tbody>
      ${mem.map((n, i) => `<tr class="clickable" data-href="#nation-${n.code}"><td class="pos">${i + 1}</td><td class="c muted">${worldRank(n.code)}</td><td>${team(n.code)}</td><td class="num">${fmt(n.points, 0)}</td><td class="num">${overall(n)}</td><td>${formPills(n.code)}</td><td class="c">${ttl[n.code]?.confed || ''}</td></tr>`).join('')}
    </tbody></table></div></section>
    <section class="card"><h2>${esc(cf.short)} Championship</h2>
      <p class="small"><b>Next field:</b> ${qualPlanText(confedQualPlan(L, id, mem.length))}. <a href="#office">Change →</a></p>
      ${(() => { const q = L.competitions.find(c => c.type === 'confedqual' && c.confed === id && c.year === L.year); if (!q) return ''; const yr = +q.qualifiesFor.split('-')[0]; const h = L.confedHosts?.[`${id}${yr}`]; const open = q.status === 'scheduled' && !q.matches.some(m => m.result); return `<p class="small"><b>${yr} host:</b> ${h ? team(h, { size: 18 }) : '<span class="muted">not chosen yet</span>'} ${open ? `<button class="btn sm" data-act="open-host" data-cf="${id}" data-year="${yr}">${h ? 'Change' : 'Choose host'}</button>` : ''}</p>`; })()}
      <p class="small"><a href="#family-confed-${id}">Championship history and records →</a> · Youth: <a href="#family-u18conf-${id}">U-18</a> · <a href="#family-u15conf-${id}">U-15</a></p>
      ${champs.length ? `<ul class="news">${champs.map(c => `<li><span class="when">${c.year}</span><span>${c.status === 'done' ? `🏆 ${team(c.placements[0])} <span class="muted small">beat ${esc(N(c.placements[1]).name)} · ${esc(c.city)}</span>` : `<a href="#c-${c.id}">${esc(c.name)}</a> ${statusBadge(c)}`}</span></li>`).join('')}</ul>` : '<p class="muted">No championships yet.</p>'}</section>
  </div>
  ${cupDivisionsCard(id)}`;
}

// ======================= HONOURS =======================
export function honours() {
  const t = titles(L).filter(x => x.medals.some(Boolean)).sort((a, b) => b.medals[0] - a.medals[0] || b.medals[1] - a.medals[1] || b.medals[2] - a.medals[2]);
  const hosts = Object.entries(L.hosts).sort((a, b) => a[0].slice(2) - b[0].slice(2));
  const years = [...new Set(L.competitions.map(c => c.year))].sort((a, b) => b - a);
  const cols = [['olympics', 'Olympics'], ['worldcup', 'World Cup'], ['nationsleague', 'Nations League'], ['challenger', 'Challenger Cup'], ...L.confeds.map(c => ['cf:' + c.id, c.short])];
  const find = (y, k) => L.competitions.find(c => c.year === y && (k.startsWith('cf:') ? c.type === 'confed' && c.confed === k.slice(3) : c.type === k));
  return `
  <div class="page-head"><h1>Honours</h1><span class="sub">Every WFF champion since 2021</span></div>
  <section class="card"><h2>Champions by year</h2><div class="table-wrap"><table class="honours"><thead><tr><th>Year</th>${cols.map(([, l]) => `<th>${esc(l)}</th>`).join('')}</tr></thead><tbody>
    ${years.map(y => `<tr><td class="b">${y}</td>${cols.map(([k]) => { const c = find(y, k); return `<td>${!c ? '<span class="muted">—</span>' : c.status === 'done' ? `<a class="hcell" href="#c-${c.id}">${flag(c.placements[0], 24)}<span>${esc(c.placements[0])}</span></a>` : `<a href="#c-${c.id}" class="small">${c.status === 'active' ? 'Live' : 'To come'}</a>`}</td>`; }).join('')}</tr>`).join('')}
  </tbody></table></div></section>
  <div class="ov-grid">
    <section class="card"><h2>World Cup &amp; Olympic medal table</h2>${t.length ? `<table><thead><tr><th>Nation</th><th class="num">🥇</th><th class="num">🥈</th><th class="num">🥉</th><th class="num">Total</th></tr></thead><tbody>${t.map(x => `<tr><td>${team(x.code)}</td><td class="num b">${x.medals[0]}</td><td class="num">${x.medals[1]}</td><td class="num">${x.medals[2]}</td><td class="num">${x.medals[0] + x.medals[1] + x.medals[2]}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">No World Cup or Olympics completed yet.</p>'}</section>
    <section class="card"><h2>Hosts</h2><table><tbody>${hosts.map(([k, c]) => { const cc = L.competitions.find(x => x.id === `${k.slice(2)}-${k.slice(0, 2)}`); return `<tr><td class="b">${k.slice(2)}</td><td>${k.startsWith('WC') ? 'World Cup' : 'Olympics'}</td><td>${team(c)}</td><td class="muted">${esc(L.hostCities?.[k] || N(c)?.city || '')}</td><td>${cc?.status === 'done' ? `🏆 ${team(cc.placements[0], { full: false, size: 18 })}` : ''}</td></tr>`; }).join('')}</tbody></table></section>
  </div>`;
}

// ======================= RECORDS =======================
export function records() {
  const rb = recordBook(L);
  const t = titles(L).sort((a, b) => b.olympics - a.olympics || b.worldcup - a.worldcup || b.nationsleague - a.nationsleague || b.confed - a.confed);
  const top = Object.entries(weeksAtTop(L)).sort((a, b) => b[1] - a[1]);
  const apps = appearances(L).sort((a, b) => b.worldcup + b.olympics - (a.worldcup + a.olympics)).slice(0, 10);
  const gl = g => `<span class="who"><span class="vs">${team(g.match.away, { full: false, size: 18 })} <b>${g.match.result.away}–${g.match.result.home}</b> ${team(g.match.home, { full: false, size: 18 })}</span><small class="muted">${g.comp.year} ${esc(g.comp.short)} · ${esc(g.match.stage)}</small></span>`;
  return `
  <div class="page-head"><h1>Records &amp; Statistics</h1><span class="sub">${fmt(rb.totalGames)} international matches since 2021 · ${rb.noHitterCount} no-hitters</span></div>
  <section class="card"><h2>Most titles</h2>${t.length ? `<div class="table-wrap"><table><thead><tr><th>Nation</th><th class="num">Olympics</th><th class="num">World Cup</th><th class="num">Nations League</th><th class="num">Confed</th><th class="num">Challenger</th></tr></thead><tbody>${t.map(x => `<tr><td>${team(x.code)}</td><td class="num b">${x.olympics || ''}</td><td class="num b">${x.worldcup || ''}</td><td class="num">${x.nationsleague || ''}</td><td class="num">${x.confed || ''}</td><td class="num">${x.challenger || ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No titles yet.</p>'}</section>
  <div class="rec-grid">
    ${recCard('Ranking releases at No. 1', top.map(([c, n]) => `<li><span class="who">${team(c)}</span><span class="val">${n}</span></li>`))}
    ${recCard('World Cup + Olympic appearances', apps.map(a => `<li><span class="who">${team(a.code)}<small class="muted">${a.worldcup} World Cup · ${a.olympics} Olympics</small></span><span class="val">${a.worldcup + a.olympics}</span></li>`))}
    ${recCard('Biggest wins', rb.biggest.map(g => `<li>${gl(g)}<span class="val">+${g.margin}</span></li>`))}
    ${recCard('Most runs in a match', rb.mostRuns.map(g => `<li><span class="who">${team(g.code)}<small class="muted">vs ${esc(N(g.code === g.match.away ? g.match.home : g.match.away).name)} · ${g.comp.year} ${esc(g.comp.short)}</small></span><span class="val">${g.runs}</span></li>`))}
    ${recCard('Longest winning runs', rb.streaks.map(s => `<li><span class="who">${team(s.code)}<small class="muted">${s.from.comp.year} ${esc(s.from.comp.short)} → ${s.active ? 'still going' : `${s.to.comp.year} ${esc(s.to.comp.short)}`}</small></span><span class="val">${s.n}</span></li>`))}
    ${recCard('No-hitters', rb.noHitters.map(g => `<li><span class="who">${team(g.pitching)}<small class="muted">vs ${esc(N(g.victim).name)} · ${g.comp.year} ${esc(g.comp.short)} · ${g.match.result.away}–${g.match.result.home}</small></span><span class="val"><a href="#" data-act="box" data-id="${g.match.id}" class="small">Report</a></span></li>`))}
    ${recCard('Longest matches', rb.longest.map(g => `<li>${gl(g)}<span class="val">${g.innings} inn.</span></li>`))}
  </div>`;
}
function recCard(title, items) {
  return `<section class="card"><h3>${title}</h3>${items.length ? `<ol class="rec-list">${items.join('')}</ol>` : '<p class="muted">None yet.</p>'}</section>`;
}

// ======================= FEDERATION OFFICE =======================
const OFFICE_TABS = [['tournaments', 'Tournaments'], ['qualifying', 'Qualifying'], ['cups', 'Confederation Cups'], ['rankings', 'World Ranking'], ['youth', 'Youth'], ['calendar', 'Hosts & calendar'], ['simulation', 'Simulation'], ['archive', 'Archive']];
const optToggle = (id, on, title, desc = '') => `<label class="opt"><span class="opt-text"><b>${title}</b>${desc ? `<small>${desc}</small>` : ''}</span><input type="checkbox" class="switch" id="${id}" ${on ? 'checked' : ''}></label>`;
const optField = (title, desc, control) => `<div class="opt"><span class="opt-text"><b>${title}</b>${desc ? `<small>${desc}</small>` : ''}</span><span class="opt-ctl">${control}</span></div>`;
const howItWorks = (body, label = 'How it works') => `<details class="howto"><summary>${label}</summary><div class="small muted">${body}</div></details>`;
const saveBar = (act, label, extra = '') => `<div class="save-bar">${extra}<button class="btn primary" data-act="${act}">${label}</button></div>`;

export function office(tab = 'tournaments') {
  if (!OFFICE_TABS.some(([k]) => k === tab)) tab = 'tournaments';
  const s = L.settings;
  const sel = (id, opts, v) => `<select id="${id}">${opts.map(([k, t]) => `<option value="${k}" ${String(v) === String(k) ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  const num = (id, v, lo, hi, step = 1) => `<input type="number" id="${id}" min="${lo}" max="${hi}" step="${step}" value="${v}" style="width:5em">`;
  const body = {
    tournaments() {
      const slotTotal = o => Object.values(o).reduce((a, b) => a + (+b || 0), 0);
      const lcq = ['WC', 'OG'].map(k => { const pl = lcqPlan(L, k + '2000'); return `<b>${k === 'WC' ? 'World Cup' : 'Olympics'}:</b> ${pl.places ? `${pl.size} nations play for ${pl.places} place${pl.places === 1 ? '' : 's'} (${pl.format.groups === 1 ? 'one group' : `${pl.format.groups} groups then a ${pl.format.koSize}-nation knockout`})` : 'no LCQ (every place is handed out)'}`; });
      return `<section class="card"><div class="card-head"><h2>Confederations &amp; places</h2></div>
        <div class="table-wrap"><table class="office-table"><thead><tr><th>Confederation</th><th>Name</th><th>Short</th><th class="num">Members</th><th class="num">World Cup</th><th class="num">Olympics</th><th class="num" title="Nations sent to the Last-Chance Qualifier">LCQ · WC</th><th class="num" title="Nations sent to the Last-Chance Qualifier">LCQ · OG</th><th></th></tr></thead><tbody>
        ${L.confeds.map(c => `<tr><td>${confBadge(c.id, { link: false })}</td>
          <td><input data-cf="${c.id}" data-field="name" value="${esc(c.name)}" style="width:100%;min-width:220px"></td>
          <td><input data-cf="${c.id}" data-field="short" value="${esc(c.short)}" style="width:6em"></td>
          <td class="num">${nationsInConfed(L, c.id).length}</td>
          <td class="num"><input type="number" min="0" data-slot="worldCupSlots" data-cfid="${c.id}" value="${s.worldCupSlots[c.id] || 0}" style="width:4em"></td>
          <td class="num"><input type="number" min="0" data-slot="olympicSlots" data-cfid="${c.id}" value="${s.olympicSlots[c.id] || 0}" style="width:4em"></td>
          <td class="num"><input type="number" min="0" data-slot="lcqWorldCup" data-cfid="${c.id}" value="${s.lcqWorldCup?.[c.id] ?? 2}" style="width:4em"></td>
          <td class="num"><input type="number" min="0" data-slot="lcqOlympic" data-cfid="${c.id}" value="${s.lcqOlympic?.[c.id] ?? 2}" style="width:4em"></td>
          <td class="c"><button class="btn sm ghost danger" data-act="remove-confed" data-id="${c.id}" title="Dissolve ${esc(c.short)}">Dissolve</button></td></tr>`).join('')}
        </tbody></table></div>
        <div class="opts">
          ${optField('World Cup size', `Host + ${slotTotal(s.worldCupSlots)} confederation places + ${Math.max(0, s.worldCupSize - 1 - slotTotal(s.worldCupSlots))} Last-Chance`, num('st-wcsize', s.worldCupSize, 4, 48))}
          ${optField('Olympics size', `Host + ${slotTotal(s.olympicSlots)} confederation places + ${Math.max(0, s.olympicsSize - 1 - slotTotal(s.olympicSlots))} Last-Chance`, num('st-ogsize', s.olympicsSize, 4, 48))}
          ${optField('Nations League size', 'A multiple of four (pool weeks)', num('st-nl', s.nationsLeagueSize, 8, 16, 4))}
        </div>
        <p class="small lcq-line">${lcq.join(' · ')}.${Object.values(lcqPlan(L, 'WC2000').per).reduce((a, b) => a + b, 0) < 4 ? ' Fields under 4 are topped up from the world ranking.' : ''}</p>
        ${howItWorks(`<p>Bigger or smaller tournaments get groups of about four and a knockout of about half the field (8 → 2 groups + semifinals, 16 → 4 groups + quarterfinals, 24 → 6 groups + round of 16, 32 → 8 groups + round of 16). An edition that hasn't started is rebuilt when you save; its Format tab can still change the shape.</p>
          <p>Places not handed to the host or a confederation go to the <b>Last-Chance Qualifier</b>, held each autumn after the confederation championships. The <b>LCQ</b> columns set how many nations each confederation sends: its best finishers at the championship that haven't already qualified.</p>`)}
        ${saveBar('save-settings', 'Save')}
      </section>
      <section class="card"><div class="card-head"><h2>Found a confederation</h2></div>
        <div class="row"><input id="cf-id" placeholder="ID (e.g. SA)" style="width:8em"><input id="cf-name" placeholder="South American Fastpitch Confederation" style="flex:1;min-width:240px"><input id="cf-short" placeholder="Short (SAFC)" style="width:9em"><button class="btn" data-act="add-confed">Found</button></div>
        <p class="small muted">To split a confederation: found the new one, move nations to it on each nation's Edit tab, then give it places above.</p>
      </section>`;
    },
    qualifying() {
      return `<section class="card"><div class="card-head"><h2>Confederation championship qualifying</h2></div>
        <p class="small muted">The automatic places go to the host and the best finishers at the last championship; everyone else plays the qualifiers the year before. Changes apply to qualifiers that haven't been drawn yet.</p>
        <div class="table-wrap"><table class="office-table"><thead><tr><th>Confederation</th><th class="num">Members</th><th class="num">Field</th><th class="num">Automatic</th><th>Format</th><th>What happens</th></tr></thead><tbody>
        ${L.confeds.map(cf => { const r = confedQualRules(L, cf.id); const n = nationsInConfed(L, cf.id).length; const plan = confedQualPlan(L, cf.id, n); return `<tr><td>${confBadge(cf.id, { link: false })}</td><td class="num">${n}</td>
          <td class="num"><input type="number" min="4" max="32" step="1" data-cq="${cf.id}" data-k="size" value="${r.size}" style="width:4.5em"></td>
          <td class="num"><input type="number" min="0" max="32" step="1" data-cq="${cf.id}" data-k="direct" value="${r.direct}" style="width:4.5em"></td>
          <td><select data-cq="${cf.id}" data-k="format"><option value="groups" ${r.format === 'groups' ? 'selected' : ''}>Groups only</option><option value="playoff" ${r.format === 'playoff' ? 'selected' : ''}>Groups + playoff</option><option value="playoffs" ${r.format === 'playoffs' ? 'selected' : ''}>Groups, then playoffs</option></select></td>
          <td class="small plan-cell">${qualPlanText(plan)}</td></tr>`; }).join('')}
        </tbody></table></div>
        <div class="opts">${optToggle('st-askhosts', s.askHosts !== false, 'Choose championship hosts myself', 'You’re asked before each confederation’s qualifying begins, so the host can take an automatic place. Otherwise the federation picks.')}</div>
        ${howItWorks(`<ul class="explain">
          <li><b>Groups only:</b> groups of about four, each at the home of its top-ranked nation. Group winners qualify, then the best runners-up if more places are left.</li>
          <li><b>Groups, then playoffs:</b> whole rows of group finishers qualify (every winner, then every runner-up…) as far as the places go; the rest are decided by best-of-three series between twice as many of the next-best nations (1 v 8, 2 v 7…, kept apart from their own group). After the groups there are ${PLAYOFF_TRAVEL_DAYS} clear travel days; games 1 and 2 are a doubleheader at the higher seed's home, with game 3 the next day if needed.</li>
          <li><b>Groups + playoff:</b> one host for the whole event. After the groups, the top nations play a knockout and its winners take the places (needs 1, 2, 4 or 8 places; otherwise it falls back to groups only).</li></ul>
          <p>Members that have left, and the first edition, are filled by world ranking.</p>`, 'The formats')}
        ${saveBar('save-confedqual', 'Save qualifying rules')}
      </section>`;
    },
    cups() {
      return `<section class="card"><div class="card-head"><h2>Confederation Cups</h2></div>
        <p class="small muted">Every nation outside the Nations League plays its confederation's cup each spring, in divisions with promotion and relegation. Changes rebuild this season's divisions if none has started; otherwise they start next season.</p>
        <div class="table-wrap"><table class="office-table"><thead><tr><th>Confederation</th><th class="num">Nations</th><th class="num">Per division</th><th class="num">Promoted</th><th class="num">Relegated</th><th class="num">To Challenger Cup</th><th>Divisions</th></tr></thead><tbody>
        ${L.confeds.map(c => { const n = (L.cups?.[c.id]?.divs || []).flat().length; const R = cupRules(L, c.id); const inp = (k, v, lo, hi) => `<input type="number" min="${lo}" max="${hi}" data-cuprule="${k}" data-cupcf="${c.id}" value="${v}" style="width:4.5em">`; return `<tr><td>${confBadge(c.id)}</td><td class="num">${n}</td><td class="num">${inp('size', R.size, 3, 10)}</td><td class="num">${inp('up', R.up, 0, 4)}</td><td class="num">${inp('down', R.down, 0, 4)}</td><td class="num">${inp('cc', R.cc, 0, 6)}</td><td class="small">${divisionSizes(L, n, c.id).map((k, i) => `<span class="div-pill">${divLetter(i)} ${k}</span>`).join('') || '—'}</td></tr>`; }).join('')}
        </tbody></table></div>
        ${howItWorks(`<p>The top of each Division A go to the Challenger Cup; a nation relegated from the Nations League returns to Division A. Promoted and Relegated count per division boundary. The Challenger Cup takes ${L.settings.challengerSize} nations: if the Division A places add up to more, the lowest-ranked miss out; if fewer, the best-ranked nations outside the Nations League fill the gap.</p>
          <p>Divisions are kept even: 19 nations at about 6 per division make 7, 6 and 6. Divisions of 8 or more play two groups and a knockout, and only the last-placed nation in each group goes down.</p>`)}
        ${saveBar('save-cups', 'Save cup rules')}
      </section>`;
    },
    rankings() {
      const types = ['olympics', 'worldcup', 'confed', 'nationsleague', 'challenger', 'friendly'];
      return `<section class="card"><div class="card-head"><h2>Points by competition</h2></div>
        <div class="table-wrap"><table class="office-table"><thead><tr><th>Competition</th><th class="num">Group weight</th><th class="num">Knockout weight</th><th>Placement bonus (1st, 2nd, …)</th></tr></thead><tbody>
        ${types.map(t => `<tr><td class="b">${t === 'confed' ? 'Confederation Championship' : EVENT_LABEL[t]}</td>
          <td class="num"><input type="number" data-imp="${t}" data-k="group" value="${s.importance[t].group}" style="width:4.5em"></td>
          <td class="num"><input type="number" data-imp="${t}" data-k="ko" value="${s.importance[t].ko}" style="width:4.5em"></td>
          <td><input data-bonus="${t}" value="${(s.bonus[t] || []).join(', ')}" style="width:100%;min-width:220px"></td></tr>`).join('')}
        </tbody></table></div>
        <div class="opts">${optToggle('st-noloss', s.noLossInKnockouts, 'Knockout losers keep their points', 'At final tournaments, losing a knockout game costs nothing.')}</div>
      </section>
      <section class="card"><div class="card-head"><h2>Confederation strength</h2></div>
        <div class="opts">${optToggle('st-coef', s.confedWeighting !== false, 'Weight points by confederation strength', 'Leading a weak confederation is worth less than leading a strong one.')}</div>
        <div class="table-wrap"><table class="office-table"><thead><tr><th>Confederation</th><th class="num">Top-8 strength</th><th class="num">Coefficient</th><th class="num">Fixed value</th><th class="num">Base points</th></tr></thead><tbody>
        ${L.confeds.map(c => `<tr><td>${confBadge(c.id, { link: false })}</td><td class="num">${L.coef?.avg?.[c.id] != null ? L.coef.avg[c.id].toFixed(1) : '—'}</td><td class="num b">${(L.coef?.values?.[c.id] ?? 1).toFixed(2)}</td><td class="num"><input type="number" step="0.05" min="0.3" max="1.5" data-coef="${c.id}" value="${s.confedCoefManual?.[c.id] ?? ''}" placeholder="auto" style="width:5.5em"></td><td class="num">${fmt(1000 - (1 - confedCoef(L, c.id)) * (s.confedBaseSpan ?? 100), 0)}</td></tr>`).join('')}
        </tbody></table></div>
        ${howItWorks('Each season the coefficient compares a confederation’s 8 strongest nations with the strongest confederation’s (1.00 at the top, never below 0.50). A match counts at the average of the two nations’ coefficients, bonuses from a confederation’s own events count at its coefficient, and weaker confederations sit on a slightly lower base. Leave “Fixed value” empty to use the automatic coefficient.')}
        ${saveBar('save-formula', 'Save ranking rules')}
      </section>`;
    },
    youth() {
      return `<section class="card"><div class="card-head"><h2>Youth (U-18 &amp; U-15)</h2></div>
        <div class="opts">
          ${optToggle('st-askyouth', s.askYouthHosts, 'Choose youth hosts myself', 'Otherwise they’re drawn at random from every member.')}
          ${optField('Youth feed into senior teams', 'How much a strong U-18 group lifts its senior team’s ceiling three years later.', sel('st-youthfeed', [['off', 'Off'], ['light', 'Light'], ['normal', 'Normal'], ['strong', 'Strong']], s.youthFeed ?? 'normal'))}
        </div>
        <h3 class="opts-head">Confederation championships</h3>
        <div class="opts">
          ${optField('Field', 'Teams at each U-18 and U-15 confederation championship.', num('st-yconf', s.youthConfSize ?? 12, 4, 24))}
          ${optField('Automatic places', 'The host and the best-ranked youth teams go straight in.', num('st-ydirect', s.youthConfDirect ?? 8, 1, 24))}
          ${optField('Qualifying', 'Played about four weeks before, each group at its top seed’s home.', sel('st-yqual', [['groups', 'Groups'], ['playoffs', 'Groups, then playoffs']], s.youthQualFormat === 'playoffs' ? 'playoffs' : 'groups'))}
        </div>
        <p class="small muted">Youth championships are in even years, youth World Cups in odd years. Changes apply from the next even year's events.</p>
        ${saveBar('save-formula', 'Save youth settings')}
      </section>`;
    },
    calendar() {
      const majors = majorKeys(L.year, 16);
      const allNations = Object.values(L.nations).sort((a, b) => a.name.localeCompare(b.name));
      const dateOf = d => new Date(Date.UTC(L.year, 0, d)).toISOString().slice(5, 10);
      const WINDOW_NAMES = { confedcup: 'Confederation Cups', confedqualSameYear: 'Spring championship qualifiers', confed: 'Confederation championships', confedqual: 'Qualifiers for next year' };
      return `<section class="card"><div class="card-head"><h2>World Cup &amp; Olympic hosts</h2></div>
        <p class="small muted">Left on “Award automatically”, a host is chosen a year ahead (not from the last host's confederation). Hosts qualify automatically; a tournament that has started can't change host.</p>
        <div class="table-wrap"><table class="office-table"><thead><tr><th>Edition</th><th>Host nation</th><th>Host city</th><th></th></tr></thead><tbody>
        ${majors.map(k => { const open = majorOpen(L, k); const h = L.hosts[k]; return `<tr><td class="b">${k.startsWith('WC') ? 'World Cup' : 'Olympics'} ${k.slice(2)}</td>
          <td>${open ? `<select data-host="${k}"><option value="">Award automatically</option>${allNations.map(n => `<option value="${n.code}" ${n.code === h ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}</select>` : team(h)}</td>
          <td>${open ? `<input data-hostcity="${k}" value="${esc(L.hostCities?.[k] || '')}" placeholder="${esc(h ? N(h)?.city || '' : 'Capital or main city')}">` : esc(hostCityName(k, h))}</td>
          <td class="small muted">${majorComp(L, k) ? (open ? 'On the calendar' : 'Under way') : ''}</td></tr>`; }).join('')}
        </tbody></table></div>
        ${saveBar('save-hosts', 'Confirm hosts')}
      </section>
      <section class="card"><div class="card-head"><h2>Confederation windows</h2></div>
        <p class="small muted">Each confederation schedules its event inside the window, on dates that change from year to year. Changes move this year's unplayed events and apply to every later year.</p>
        <div class="table-wrap"><table class="office-table"><thead><tr><th>Event</th><th>Opens</th><th>Closes</th><th>This year</th></tr></thead><tbody>
        ${Object.keys(WINDOW_NAMES).map(k => { const [a, b] = eventWindow(L, k); const evs = yearCompetitions(L).filter(c => windowKind(c) === k); return `<tr><td class="b">${WINDOW_NAMES[k]}</td>
          <td><input type="date" data-win="${k}" data-end="0" value="${L.year}-${dateOf(a)}"></td><td><input type="date" data-win="${k}" data-end="1" value="${L.year}-${dateOf(b)}"></td>
          <td class="small">${evs.length ? evs.sort((x, y) => x.start - y.start).map(c => `<span class="div-pill">${esc(L.confeds.find(x => x.id === c.confed)?.short || '')} ${dayLabel(c.year, c.start, { weekday: false })}</span>`).join('') : '<span class="muted">None this year</span>'}</td></tr>`; }).join('')}
        </tbody></table></div>
        ${saveBar('save-windows', 'Save windows')}
      </section>`;
    },
    simulation() {
      const miss = L.competitions.reduce((a, c) => a + c.matches.filter(m => m.result && !m.result.simulated && (!m.result.hits || !m.result.errors)).length, 0);
      return `<section class="card"><div class="card-head"><h2>Simulation</h2></div>
        <div class="opts">
          ${optToggle('st-pause', s.pauseOnManaged, 'Stop at my nations’ games', `Simulations pause at matches of the nations you manage (${s.managed.length ? s.managed.map(c => esc(c)).join(', ') : 'none yet'}).`)}
          ${optToggle('st-dyn', s.dynamicRatings !== false, 'Results move ratings during the season', 'Beating stronger nations or scoring big lifts a nation; upsets and heavy defeats drop it, with a little luck either way.')}
          ${optField('How fast ratings move', '', sel('st-formspeed', [[0.5, 'Slow'], [1, 'Normal'], [1.6, 'Fast']], +(s.formSpeed ?? 1)))}
          ${optToggle('st-dev', s.yearlyDevelopment, 'Nations develop between seasons', 'Each nation’s ceiling follows how it played that year.')}
        </div>
        ${saveBar('save-formula', 'Save simulation settings')}
      </section>
      ${miss ? `<section class="card"><div class="card-head"><h2>Hand-entered games</h2></div><p class="muted">${miss} game${miss > 1 ? 's were' : ' was'} entered before hits and errors were estimated automatically. Fill them in from each score and the two teams' ratings:</p><button class="btn" data-act="estimate-missing-he">Estimate missing hits &amp; errors</button></section>` : ''}`;
    },
    archive() {
      return `<section class="card"><div class="card-head"><h2>Save file</h2></div>
        <p class="small muted">The federation saves automatically in this browser. Keep a copy to back it up or move it to another device.</p>
        <div class="row"><button class="btn" data-act="export">Download save</button><label class="btn">Load save file<input type="file" id="import-file" accept="application/json,.json" hidden></label><button class="btn" data-act="copy-save">Copy save to clipboard</button></div>
        <details class="howto"><summary>Paste a save instead</summary><textarea id="paste-save" rows="4" style="width:100%;margin-top:8px" placeholder="Paste save JSON here"></textarea><button class="btn" data-act="paste-save" style="margin-top:6px">Load pasted save</button></details>
      </section>
      <section class="card danger-zone"><div class="card-head"><h2>Start over</h2></div>
        <p class="small muted">Begins a brand-new federation in 2021. Download a save first if you want to keep this one.</p>
        <button class="btn danger" data-act="new-dynasty">Start a new federation (2021)</button>
      </section>`;
    },
  };
  return `
  <div class="page-head"><h1>Federation Office</h1><span class="sub">Congress decisions apply to events not yet drawn</span></div>
  <nav class="tabs office-tabs">${OFFICE_TABS.map(([k, l]) => `<a href="#office-${k}" class="${k === tab ? 'active' : ''}">${l}</a>`).join('')}</nav>
  ${body[tab]()}`;
}
