// Page views. Each returns an HTML string for #app.
import {
  yearCompetitions, findCompetition, ensureStarted, overall, nextDay, dayLabel, dayDate, yearComplete,
  isConfedYear, isWorldCupYear, isOlympicYear, currentEvents, allGames, confedShort, nationsInConfed,
} from './engine/league.js';
import { rankingTable, BONUS_WEIGHTS } from './engine/rankings.js';
import { groupStandings } from './engine/tournament.js';
import { nationYears, nationYear, headToHead, titles, recordBook, playedGames, record, finishText, teamView, ordinal } from './engine/records.js';
import {
  esc, fmt, signed, flag, team, confBadge, eventBadge, statusBadge, moveArrow, gameCard, miniScore, bracket,
  ratingBars, rankChart, dateBlock, teamColors, worldRank, confedColor, EVENT_COLORS, EVENT_LABEL, venueText, statusText,
} from './ui.js';

let L, S;
export function bindViews(league, state) {
  L = league;
  S = state;
}

const N = c => L.nations[c];
const pct = (w, l) => (w + l ? (w / (w + l)).toFixed(3).replace(/^0/, '') : '.000');
export function shortLabel(label) {
  return label.replace(/^20(\d\d) /, "'$1 ").replace('Nations League', 'NL').replace('Challenger Cup', 'CC').replace('World Cup', 'WC').replace('Olympics', 'OG').replace(' Championship', '');
}

function prevRanks() {
  const h = L.rankHistory;
  if (h.length < 2) return {};
  const prev = h[h.length - 2].points;
  const out = {};
  Object.keys(prev).sort((a, b) => prev[b] - prev[a]).forEach((c, i) => (out[c] = { rank: i + 1, pts: prev[c] }));
  return out;
}

function yearRecord(code, year) {
  let w = 0, l = 0;
  for (const { match: m } of allGames(L, year)) {
    if (!m.result || (m.away !== code && m.home !== code)) continue;
    const t = teamView(m, code);
    t.won ? w++ : l++;
  }
  return { w, l };
}

function phaseText(y = L.year) {
  if (isConfedYear(y)) {
    const nx = isWorldCupYear(y + 1) ? `${y + 1} World Cup` : isOlympicYear(y + 1) ? `${y + 1} Olympics` : null;
    return `Confederation Championship year${nx ? ` · qualifying for the ${nx}` : ''}`;
  }
  if (isWorldCupYear(y)) return 'World Cup year';
  if (isOlympicYear(y)) return 'Olympic year';
  return '';
}

function eventDates(c) {
  const days = c.matches.map(m => m.day);
  const first = days.length ? Math.min(...days) : c.start;
  let last = days.length ? Math.max(...days) : c.start;
  if (c.type === 'nationsleague') last = Math.max(last, c.start + 30);
  else if (c.status !== 'done') last = Math.max(last, c.start + (c.format.groups ? 3 + Math.ceil(Math.log2(c.format.koSize || 2)) + 1 : Math.log2(c.format.koSize || 2) - 1));
  const a = dayDate(c.year, first), b = dayDate(c.year, last);
  return a.mon === b.mon ? `${a.mon} ${a.dom}–${b.dom}` : `${a.mon} ${a.dom} – ${b.mon} ${b.dom}`;
}

function eventVenue(c) {
  if (c.type === 'nationsleague') {
    const hosts = [...new Set(c.poolHosts.flat())].map(h => N(h)?.city).filter(Boolean);
    return `${hosts.join(' · ')} · Finals: ${esc(N(c.finalsHost)?.city || '')}`;
  }
  if (c.type === 'friendly') return 'Various';
  return c.host ? `${esc(c.city)}, ${esc(N(c.host).name)}` : '';
}

// ======================= HOME =======================
export function home() {
  const y = L.year;
  const comps = yearCompetitions(L);
  const all = comps.flatMap(c => c.matches);
  const played = all.filter(m => m.result).length;
  const top = rankingTable(L);
  const prev = prevRanks();
  const d = nextDay(L);
  const nowEvents = currentEvents(L);
  const nextGames = d != null ? yearCompetitions(L, y, { friendlies: true }).flatMap(c => c.matches.filter(m => !m.result && m.day === d)) : [];
  const done = yearComplete(L);
  const latest = playedGames(L, c => c.year === y).slice(-12).reverse();
  const lastChamp = L.competitions.filter(c => c.status === 'done' && c.type !== 'friendly').slice(-1)[0];
  const upcoming = comps.find(c => c.status !== 'done');
  const leaders = L.confeds.map(cf => rankingTable(L, cf.id)[0]).filter(Boolean);
  const nextLabel = d != null ? dayLabel(y, d) : null;
  return `
  <div class="page-head"><h1>${y} Season</h1><span class="sub">${esc(phaseText())}${nextLabel ? ` · next: ${nextLabel}` : ''}</span></div>
  <div class="kpis">
    <div class="kpi"><div class="v">${all.length ? `${played} <span class="muted" style="font-size:18px">/ ${all.length}</span>` : dayLabel(y, nextDay(L) || 140, { weekday: false })}</div><div class="l">${all.length ? 'Games final (drawn so far)' : 'Season opens'}</div></div>
    <div class="kpi"><div class="v">${team(top[0].code, { rank: false, size: 26 })}</div><div class="l">World No. 1 · ${fmt(top[0].points, 2)} pts</div></div>
    <div class="kpi"><div class="v">${lastChamp ? team(lastChamp.placements[0], { rank: false, size: 26 }) : '—'}</div><div class="l">${lastChamp ? `Latest champion · ${esc(lastChamp.name)}` : 'No champions crowned yet'}</div></div>
    <div class="kpi"><div class="v">${upcoming ? esc(upcoming.short) : 'Off-season'}</div><div class="l">${upcoming ? `${upcoming.status === 'active' ? 'In progress' : 'Next event'} · ${eventDates(upcoming)}` : `Advance to ${y + 1}`}</div></div>
  </div>
  <section class="card upnext">
    <div>
      <h2>${done ? `${y} is complete` : `Up next: ${nextLabel}`}</h2>
      <div class="muted">${done ? 'Advance to the next year: Nations League promotion and relegation, and nation development happen in between.' : `${nextGames.length || 'Opening'} game${nextGames.length === 1 ? '' : 's'} that day`}</div>
      ${nowEvents.length ? `<div class="events">${nowEvents.map(c => `<a href="#event-${c.id}" style="text-decoration:none">${eventBadge(c)}</a>`).join('')}</div>` : ''}
    </div>
    <span class="spacer"></span>
    ${done ? `<button class="btn gold" data-act="advance">Advance to ${y + 1} ▶</button>` : `
      <a class="btn" href="#schedule">Open schedule</a>
      <button class="btn" data-act="sim" data-scope="day">Sim next day</button>
      <button class="btn" data-act="sim" data-scope="week">Sim week</button>
      <button class="btn primary" data-act="sim" data-scope="year">Sim to end of ${y}</button>`}
  </section>
  <div class="grid three" style="margin-top:16px">
    <section class="card">
      <div class="card-head"><h2>World Ranking</h2><a class="more" href="#rankings">Full ranking →</a></div>
      <table><tbody>${top.slice(0, 12).map((n, i) => `<tr class="clickable" data-href="#nation-${n.code}"><td class="num b">${i + 1}</td><td>${moveArrow(prev[n.code] ? prev[n.code].rank - (i + 1) : 0)}</td><td>${team(n.code, { rank: false })}</td><td class="num">${fmt(n.points, 0)}</td></tr>`).join('')}</tbody></table>
    </section>
    <section class="card">
      <div class="card-head"><h2>${y} Calendar</h2><a class="more" href="#events">Tournaments →</a></div>
      <ul class="cal-list">${comps.map(c => `<li class="${c === upcoming ? 'now' : ''}"><span class="d">${eventDates(c).split(' –')[0].split('–')[0]}</span><div><a href="#event-${c.id}">${esc(c.name)}</a><div class="small muted">${eventVenue(c)}</div></div>${c.status === 'done' ? team(c.placements[0], { full: false, rank: false, size: 18 }) : statusBadge(c)}</li>`).join('')}</ul>
      <h3 style="margin-top:16px">Confederation leaders</h3>
      <table><tbody>${leaders.map(n => `<tr><td>${confBadge(n.confed)}</td><td>${team(n.code)}</td><td class="num">${fmt(n.points, 0)}</td></tr>`).join('')}</tbody></table>
    </section>
    <section class="card">
      <div class="card-head"><h2>Latest results</h2><a class="more" href="#schedule">Schedule →</a></div>
      ${latest.length ? `<div class="mini-scores">${latest.map(g => miniScore(g.comp, g.match)).join('')}</div>` : '<p class="muted">No games played yet in ' + y + '.</p>'}
      <h3 style="margin-top:16px">Headlines</h3>
      <ul class="news">${L.log.slice(0, 8).map(e => `<li><span class="when">${e.year}${e.day && e.day < 366 ? ' · ' + dayLabel(e.year, e.day, { weekday: false }) : ''}</span><span>${esc(e.text)}</span></li>`).join('') || '<li class="muted">The WFF era begins in 2021.</li>'}</ul>
    </section>
  </div>`;
}

// ======================= SCHEDULE =======================
export function schedule() {
  const y = S.viewYear;
  const comps = yearCompetitions(L, y, { friendlies: true });
  const games = [];
  for (const c of comps) for (const m of c.matches) games.push({ comp: c, match: m });
  // Scheduled-but-unstarted events: show as notices.
  const pendingStarts = comps.filter(c => c.status === 'scheduled');
  const firstDay = Math.min(...comps.filter(c => c.type !== 'friendly').map(c => c.start), ...games.map(g => g.match.day));
  const weekOf = d => Math.floor((d - firstDay) / 7) + 1;
  const weeks = {};
  games.forEach(g => (weeks[weekOf(g.match.day)] = weeks[weekOf(g.match.day)] || []).push(g));
  pendingStarts.forEach(c => (weeks[weekOf(c.start)] = weeks[weekOf(c.start)] || []));
  const wkKeys = Object.keys(weeks).map(Number).sort((a, b) => a - b);
  const nd = y === L.year ? nextDay(L) : null;
  let wk = S.week && weeks[S.week] ? S.week : nd != null ? weekOf(nd) : wkKeys[wkKeys.length - 1];
  if (!weeks[wk]) wk = wkKeys[0];
  const filt = S.filter || 'all';
  const pass = g => {
    const m = g.match;
    if (filt === 'all') return true;
    if (filt === 'top10') return worldRank(m.away) <= 10 || worldRank(m.home) <= 10;
    if (filt === 'managed') return L.settings.managed.includes(m.away) || L.settings.managed.includes(m.home);
    if (filt.startsWith('ev:')) return g.comp.type === filt.slice(3) || g.comp.id === filt.slice(3);
    if (filt.startsWith('cf:')) return N(m.away).confed === filt.slice(3) || N(m.home).confed === filt.slice(3);
    return true;
  };
  const list = (weeks[wk] || []).filter(pass).sort((a, b) => a.match.day - b.match.day || a.comp.start - b.comp.start);
  const byDay = {};
  list.forEach(g => (byDay[g.match.day] = byDay[g.match.day] || []).push(g));
  const total = games.length, final = games.filter(g => g.match.result).length;
  const wkDone = k => weeks[k].length && weeks[k].every(g => g.match.result);
  const startsThisWeek = pendingStarts.filter(c => weekOf(c.start) === wk);
  const types = [...new Set(comps.map(c => c.type))];
  const isCur = y === L.year;
  return `
  <div class="page-head"><h1>${y} Schedule</h1><span class="sub">${final} of ${total} games final${pendingStarts.length ? ` · ${pendingStarts.length} event${pendingStarts.length > 1 ? 's' : ''} still to draw` : ''}</span></div>
  <div class="chips">${wkKeys.map(k => {
    const d0 = dayDate(y, firstDay + (k - 1) * 7);
    return `<button class="chip ${k === wk ? 'active' : ''} ${wkDone(k) ? 'done' : ''}" data-act="week" data-week="${k}" title="Week of ${d0.mon} ${d0.dom}">${d0.mon} ${d0.dom}</button>`;
  }).join('')}</div>
  <div class="row" style="margin-bottom:10px">
    <h2 style="margin:0">Week of ${dayLabel(y, firstDay + (wk - 1) * 7, { weekday: false })}</h2><span class="spacer"></span>
    ${isCur && !yearComplete(L) ? `<button class="btn" data-act="sim" data-scope="day">Sim next day</button><button class="btn" data-act="sim" data-scope="week">Sim week</button><button class="btn primary" data-act="sim" data-scope="year">Sim to end of ${y}</button>` : ''}
    ${isCur ? '<button class="btn" data-act="friendly-form">+ Friendly</button>' : ''}
  </div>
  <div class="filters">
    ${[['all', 'All games'], ['top10', 'Top-10 nations'], ...(L.settings.managed.length ? [['managed', '★ Managed']] : [])].map(([k, l]) => `<button class="fchip ${filt === k ? 'active' : ''}" data-act="filter" data-f="${k}">${l}</button>`).join('')}
    <span class="fsep"></span>
    ${types.map(t => `<button class="fchip ${filt === 'ev:' + t ? 'active' : ''}" data-act="filter" data-f="ev:${t}"><i style="width:8px;height:8px;border-radius:2px;background:${EVENT_COLORS[t]}"></i>${EVENT_LABEL[t]}</button>`).join('')}
    <span class="fsep"></span>
    ${L.confeds.map(c => `<button class="fchip ${filt === 'cf:' + c.id ? 'active' : ''}" data-act="filter" data-f="cf:${c.id}">${esc(c.short)}</button>`).join('')}
  </div>
  ${startsThisWeek.map(c => `<div class="hint" style="margin:8px 0">${eventBadge(c)} <b>${esc(c.name)}</b> opens ${dayLabel(y, c.start)} in ${eventVenue(c)}. The draw is made with the rankings on the opening day.</div>`).join('')}
  ${Object.keys(byDay).length ? Object.entries(byDay).map(([d, gs]) => `
    <div class="day-head"><h3>${dayLabel(y, +d)}</h3><span class="muted">${gs.length} game${gs.length > 1 ? 's' : ''}</span>
      ${isCur && gs.some(g => !g.match.result) && +d === nd ? `<button class="btn sm" data-act="sim" data-scope="day">Sim this day</button>` : ''}</div>
    <div class="games">${gs.map(g => gameCard(g.comp, g.match)).join('')}</div>`).join('') : `<div class="card empty">${startsThisWeek.length ? 'Games appear here once the event opens.' : 'No games match this filter.'}</div>`}`;
}

// ======================= STANDINGS =======================
function standingsTable(c, gi, { cut = 0, compact = false } = {}) {
  const t = groupStandings(L, c, gi);
  return `<div class="table-wrap"><table><thead><tr><th></th><th>Nation</th><th class="num">W-L</th><th class="num">PCT</th><th class="num">GB</th>${compact ? '' : '<th class="num">RF</th><th class="num">RA</th>'}<th class="num">RD</th><th class="num">Strk</th></tr></thead><tbody>
    ${t.map((r, i) => `<tr class="${i + 1 === cut ? 'cutline' : ''}"><td class="num muted">${r.pos}</td><td>${team(r.code)}</td><td class="num b">${r.w}-${r.l}</td><td class="num">${pct(r.w, r.l)}</td><td class="num">${r.gb ? r.gb : '—'}</td>${compact ? '' : `<td class="num">${r.rf}</td><td class="num">${r.ra}</td>`}<td class="num ${r.rd > 0 ? 'good' : r.rd < 0 ? 'bad' : ''}">${r.rd > 0 ? '+' : ''}${r.rd}</td><td class="num">${r.streak || '—'}</td></tr>`).join('')}
  </tbody></table></div>`;
}

function cutFor(c) {
  if (!c.format.koSize) return 0;
  return Math.max(1, Math.floor(c.format.koSize / Math.max(1, c.groups.length)));
}

export function standings() {
  const y = S.viewYear;
  const comps = yearCompetitions(L, y).filter(c => c.status !== 'scheduled' && c.groups.length);
  const upcoming = yearCompetitions(L, y).filter(c => c.status === 'scheduled' && c.format.groups);
  return `
  <div class="page-head"><h1>${y} Standings</h1><span class="sub">Ordered by wins, then head-to-head (two-way ties), run differential and runs allowed. The gold line marks the knockout cut.</span></div>
  ${comps.length ? comps.map(c => `
    <section class="card" style="border-top:4px solid ${EVENT_COLORS[c.type]}">
      <div class="card-head">${eventBadge(c)}<h2><a href="#event-${c.id}" class="team-link">${esc(c.name)}</a></h2>${statusBadge(c)}<span class="more muted">${eventVenue(c)}</span></div>
      ${c.format.pools ? `<p class="small muted" style="margin-top:0">Preliminary round: one table across three pool weeks. Top ${c.format.koSize} reach the Finals in ${esc(N(c.finalsHost).city)} (the host ${esc(N(c.finalsHost).name)} qualifies automatically). Last place is relegated.</p>` : ''}
      <div class="grid ${c.groups.length > 1 ? '' : 'wide'}">${c.groups.map((g, gi) => `<div>${c.groups.length > 1 ? `<h3>${esc(g.name)}</h3>` : ''}${standingsTable(c, gi, { cut: c.format.pools ? c.format.koSize : cutFor(c), compact: c.groups.length > 2 })}</div>`).join('')}</div>
    </section>`).join('') : `<div class="card empty">No group play yet in ${y}.</div>`}
  ${upcoming.length ? `<section class="card"><h3>Still to come</h3><ul class="news">${upcoming.map(c => `<li><span class="when">${eventDates(c)}</span>${eventBadge(c)} <a href="#event-${c.id}">${esc(c.name)}</a></li>`).join('')}</ul></section>` : ''}`;
}

// ======================= RANKINGS =======================
export function rankings() {
  const cf = S.rankConfed;
  const list = rankingTable(L, cf || null);
  const prev = prevRanks();
  const hist = L.rankHistory;
  const top = rankingTable(L).slice(0, 8);
  const palette = ['#16133d', '#c8233a', '#f2b705', '#1e5bd8', '#0f8a7a', '#7b1fa2', '#d4462b', '#5d6078'];
  const labels = hist.map(h => shortLabel(h.label));
  const series = top.map((n, i) => ({
    code: n.code, color: palette[i],
    points: hist.map(h => Object.keys(h.points).sort((a, b) => h.points[b] - h.points[a]).indexOf(n.code) + 1),
  }));
  return `
  <div class="page-head"><h1>WFF World Ranking</h1><span class="sub">Updated after every game · last update: ${esc(hist[hist.length - 1]?.label || '')}</span></div>
  <div class="chips"><button class="chip ${!cf ? 'active' : ''}" data-act="rank-confed" data-cf="">World</button>${L.confeds.map(c => `<button class="chip ${cf === c.id ? 'active' : ''}" data-act="rank-confed" data-cf="${c.id}">${esc(c.short)}</button>`).join('')}</div>
  <div class="grid wide" style="grid-template-columns:minmax(0,1.6fr) minmax(0,1fr)">
  <section class="card"><div class="table-wrap"><table class="rk-table"><thead><tr><th class="c">${cf ? 'Rk' : '#'}</th>${cf ? '<th class="num">World</th>' : ''}<th>Nation</th><th>Confed</th><th class="num">Points</th><th class="num" title="Since the last update">+/−</th><th class="c">Move</th><th class="num">${L.year} W-L</th><th class="num">OVR</th></tr></thead><tbody>
    ${list.map((n, i) => {
      const wr = worldRank(n.code);
      const p = prev[n.code];
      const dpts = p ? n.points - p.pts : 0;
      const yr = yearRecord(n.code, L.year);
      return `<tr class="clickable" data-href="#nation-${n.code}"><td class="rk" style="--tc:${teamColors(n.code).main}">${i + 1}</td>${cf ? `<td class="num muted">${wr}</td>` : ''}<td><span class="rk-name">${flag(n.code, 26)}<a class="team-link" href="#nation-${n.code}">${esc(n.name)}</a>${L.settings.managed.includes(n.code) ? '<span class="star">★</span>' : ''}</span></td><td>${confBadge(n.confed)}</td><td class="num"><span class="rk-pts">${fmt(n.points, 2)}</span></td><td class="num ${dpts > 0 ? 'good' : dpts < 0 ? 'bad' : 'muted'}">${dpts ? signed(dpts) : '–'}</td><td class="c">${moveArrow(p ? p.rank - wr : 0)}</td><td class="num"><span class="wl ${yr.w > yr.l ? 'up' : yr.l > yr.w ? 'down' : ''}">${yr.w}-${yr.l}</span></td><td class="num">${overall(n)}</td></tr>`;
    }).join('')}
  </tbody></table></div></section>
  <div>
    <section class="card"><h2>Top 8 over time</h2>${rankChart(series, labels, { maxRank: 12, w: 520, h: 340 })}
      <div class="legend">${series.map(s => `<span style="--c:${s.color}"><i></i>${esc(N(s.code).name)}</span>`).join('')}</div></section>
    <section class="card"><h2>How the ranking works</h2>
      <p>Every game moves points between the two nations, like FIFA's SUM formula and FIVB:</p>
      <p style="font:600 17px var(--display);text-align:center;background:var(--panel-2);padding:10px;border-radius:10px">P = P<sub>before</sub> + I × (W − W<sub>e</sub>)</p>
      <ul class="small" style="padding-left:18px;line-height:1.6">
        <li><b>W<sub>e</sub></b> = 1 / (1 + 10<sup>−(P − P<sub>opp</sub>)/${L.settings.rankingDivisor}</sup>): the expected result.</li>
        <li><b>W</b> reflects the score: run rule or 7+ = 1.0, 4–6 runs = 0.9, 2–3 = 0.8, 1 run = 0.7, extra innings = 0.65. The loser gets 1 − W.</li>
        <li><b>I</b> is importance: friendly ${L.settings.importance.friendly.group}, Nations League ${L.settings.importance.nationsleague.group}/${L.settings.importance.nationsleague.ko}, confed ${L.settings.importance.confed.group}/${L.settings.importance.confed.ko}, World Cup ${L.settings.importance.worldcup.group}/${L.settings.importance.worldcup.ko}, Olympics ${L.settings.importance.olympics.group}/${L.settings.importance.olympics.ko} (group/knockout).</li>
        <li>${L.settings.noLossInKnockouts ? 'Knockout losers at final tournaments keep their points.' : 'Knockout losers lose points as normal.'}</li>
        <li><b>Bonus points</b> for final placings (Olympic gold +${L.settings.bonus.olympics[0]}, World Cup +${L.settings.bonus.worldcup[0]}, confed champion +${L.settings.bonus.confed[0]}, Nations League +${L.settings.bonus.nationsleague[0]}) count 100% this year and next, then ${BONUS_WEIGHTS[2] * 100}% and ${BONUS_WEIGHTS[3] * 100}%.</li>
      </ul><a href="#settings-formula" class="small">Change the formula in Settings →</a></section>
  </div></div>`;
}

// ======================= TOURNAMENTS =======================
export function events() {
  const y = S.viewYear;
  const comps = yearCompetitions(L, y, { friendlies: true }).filter(c => c.type !== 'friendly' || c.matches.length);
  let c = S.eventId && findCompetition(L, S.eventId);
  if (!c || c.year !== y) c = comps.find(x => x.status === 'active') || comps.find(x => x.status === 'scheduled') || comps[comps.length - 1];
  if (!c) return `<div class="card empty">No events in ${y}.</div>`;
  if (c.status === 'scheduled' && y === L.year && nextDay(L) >= c.start) ensureStarted(L, c);
  return `
  <div class="page-head"><h1>${y} Tournaments</h1><span class="sub">${esc(phaseText(y))}</span></div>
  <div class="steps">${comps.map(x => `<a href="#event-${x.id}" class="${x === c ? 'active' : ''}">${esc(x.type === 'confed' ? confedShort(L, x.confed) : x.short)}</a>`).join('')}</div>
  ${eventBody(c)}`;
}

function eventBody(c) {
  const isCur = c.year === L.year;
  const key = c.type === 'worldcup' ? `WC${c.year}` : c.type === 'olympics' ? `OG${c.year}` : null;
  const notes = key ? L.qualificationNotes?.[key] || {} : {};
  const champ = c.status === 'done' ? c.placements[0] : null;
  const final = c.matches.find(m => m.stage === 'Final');
  let top = '';
  if (champ) {
    const tc = teamColors(champ);
    top = `<div class="champ-banner" style="--tc:${tc.main}"><div class="trophy">🏆</div><div><div class="k">${esc(c.name)} champion</div><div class="big">${esc(N(champ).name)}</div><div class="k">${final ? `Beat ${esc(N(c.placements[1]).name)} ${Math.max(final.result.away, final.result.home)}–${Math.min(final.result.away, final.result.home)} in the final` : `Runner-up: ${esc(N(c.placements[1]).name)}`}${c.placements[2] ? ` · Bronze: ${esc(N(c.placements[2]).name)}` : ''}</div></div>${flag(champ, 64)}</div>`;
  }
  const venue = c.type === 'nationsleague'
    ? `<div class="venue-bar"><span class="k">Nations League host cities</span>${c.poolHosts.map((ws, w) => `<span class="c"><b>Week ${w + 1}:</b> ${ws.map(h => `${esc(N(h).city)} (${esc(h)})`).join(' · ')}</span>`).join('')}<span class="n" style="flex-basis:100%">Finals · ${esc(N(c.finalsHost).city)}</span><span class="c">${esc(N(c.finalsHost).name)} · ${dayLabel(c.year, c.start + c.format.koStartOffset)}</span></div>`
    : c.host ? `<div class="venue-bar"><span class="k">Host of the ${esc(c.name)}</span><span class="n">${esc(c.city)}</span><span class="c">${esc(N(c.host).name)} · ${eventDates(c)}</span></div>` : '';
  const simBar = isCur && c.status !== 'done' && c.type !== 'friendly'
    ? `<div class="row" style="margin-bottom:14px"><button class="btn" data-act="sim" data-scope="day" data-comp="${c.id}">Sim next day</button><button class="btn primary" data-act="sim" data-scope="comp" data-comp="${c.id}">Sim rest of event</button><span class="muted small">Or click any game to enter its score.</span></div>` : '';
  const quals = Object.keys(notes).length ? `<section class="card"><h3>Qualified nations</h3><div class="row" style="gap:6px">${c.entrants.map(code => `<span class="finish-chip">${flag(code, 18)}<b>${esc(code)}</b><span class="muted">${esc(notes[code] || '')}</span></span>`).join('')}</div></section>` : '';
  const field = c.status === 'scheduled' ? `<section class="card"><h3>Entrants (${c.entrants.length})</h3><p class="small muted">The draw is made on opening day (${dayLabel(c.year, c.start)}) using the world ranking then.</p><div class="row" style="gap:6px">${c.entrants.map(code => `<span class="finish-chip">${flag(code, 18)}${esc(N(code).name)} <span class="muted">#${worldRank(code)}</span></span>`).join('')}</div></section>` : '';
  const groups = c.groups.length && c.status !== 'scheduled' ? `<section class="card"><h2>${c.format.pools ? 'Preliminary round' : 'Group stage'}</h2><div class="grid ${c.groups.length > 1 ? '' : 'wide'}">${c.groups.map((g, gi) => `<div>${c.groups.length > 1 ? `<h3>${esc(g.name)}</h3>` : ''}${standingsTable(c, gi, { cut: c.format.pools ? c.format.koSize : cutFor(c), compact: c.groups.length > 2 })}</div>`).join('')}</div></section>` : '';
  const br = c.koRounds.length || (c.status === 'active' && c.format.koSize) ? `<section class="card"><h2>Knockout stage</h2>${c.koRounds.length ? bracket(c) : `<p class="muted">The top ${c.format.koSize} advance to a knockout bracket after the ${c.format.pools ? 'preliminary round' : 'group stage'}.</p>`}</section>` : '';
  const placings = c.status === 'done' && c.type !== 'friendly' ? `<section class="card"><h2>Final standings</h2><div class="table-wrap"><table><thead><tr><th>#</th><th>Nation</th><th class="num">W-L</th><th>Finish</th><th class="num">Bonus pts</th>${c.qualifiesFor ? '<th>Qualified</th>' : ''}</tr></thead><tbody>
    ${c.placements.map((code, i) => { const r = record(playedGames(L, (cc, m) => cc === c && (m.away === code || m.home === code)), code); return `<tr><td class="num b">${i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1}</td><td>${team(code)}</td><td class="num">${r.w}-${r.l}</td><td>${esc(finishText(c, code))}</td><td class="num">${c.bonus[code] ? '+' + c.bonus[code] : ''}</td>${c.qualifiesFor ? `<td>${qualifiedTag(c, code)}</td>` : ''}</tr>`; }).join('')}
  </tbody></table></div></section>` : '';
  const days = {};
  c.matches.forEach(m => (days[m.day] = days[m.day] || []).push(m));
  const sched = Object.keys(days).length ? `<section class="card"><h2>Schedule &amp; results</h2>${Object.entries(days).sort((a, b) => a[0] - b[0]).map(([d, ms]) => `<div class="day-head"><h3>${dayLabel(c.year, +d)}</h3><span class="muted">${esc([...new Set(ms.map(m => m.stage))].join(' · '))}</span></div><div class="games">${ms.map(m => gameCard(c, m, { showEvent: false })).join('')}</div>`).join('')}</section>` : '';
  return `${top}${venue}${simBar}${quals}${field}${placings}${br}${groups}${sched}`;
}

function qualifiedTag(c, code) {
  const target = L.competitions.find(x => (x.type === 'worldcup' || x.type === 'olympics') && `${x.type === 'worldcup' ? 'WC' : 'OG'}${x.year}` === c.qualifiesFor);
  if (target) return target.entrants.includes(code) ? '<span class="badge done">Qualified</span>' : '';
  const slots = (c.qualifiesFor.startsWith('WC') ? L.settings.worldCupSlots : L.settings.olympicSlots)[c.confed] || 0;
  const host = L.hosts[c.qualifiesFor];
  if (code === host) return '<span class="badge gold">Host</span>';
  return c.placements.filter(x => x !== host).indexOf(code) < slots ? '<span class="badge done">Qualifies</span>' : '';
}

// ======================= NATIONS =======================
export function nations() {
  const cf = S.nationConfed;
  const sort = S.nationSort || 'rank';
  const ttl = {};
  titles(L).forEach(t => (ttl[t.code] = t));
  let list = Object.values(L.nations).filter(n => !cf || n.confed === cf);
  const keys = {
    rank: n => worldRank(n.code), name: n => n.name, ovr: n => -overall(n), off: n => -n.rating.off, pit: n => -n.rating.pit, def: n => -n.rating.def,
    titles: n => -(ttl[n.code] ? ttl[n.code].olympics * 100 + ttl[n.code].worldcup * 10 + ttl[n.code].nationsleague : 0),
  };
  list.sort((a, b) => { const x = keys[sort](a), y = keys[sort](b); return x < y ? -1 : x > y ? 1 : 0; });
  const th = (k, l, cls = 'num') => `<th class="${cls} sortable ${sort === k ? 'sorted' : ''}" data-act="nsort" data-k="${k}">${l}</th>`;
  return `
  <div class="page-head"><h1>Nations</h1><span class="sub">${Object.keys(L.nations).length} member federations · ★ managed nations pause bulk sims so you can enter their results</span></div>
  <div class="chips"><button class="chip ${!cf ? 'active' : ''}" data-act="nation-confed" data-cf="">All</button>${L.confeds.map(c => `<button class="chip ${cf === c.id ? 'active' : ''}" data-act="nation-confed" data-cf="${c.id}">${esc(c.short)}</button>`).join('')}</div>
  <section class="card"><div class="table-wrap"><table><thead><tr>${th('rank', 'Rank')}${th('name', 'Nation', '')}<th>Confed</th><th>Home city</th>${th('ovr', 'OVR')}${th('off', 'OFF')}${th('pit', 'PIT')}${th('def', 'DEF')}<th class="num">Points</th><th class="num">${L.year} W-L</th>${th('titles', 'Titles', 'c')}</tr></thead><tbody>
  ${list.map(n => { const yr = yearRecord(n.code, L.year); const t = ttl[n.code]; return `<tr class="clickable" data-href="#nation-${n.code}"><td class="num b">${worldRank(n.code)}</td><td>${team(n.code, { rank: false })}</td><td>${confBadge(n.confed)}</td><td class="muted">${esc(n.city)}</td><td class="num b">${overall(n)}</td><td class="num">${n.rating.off}</td><td class="num">${n.rating.pit}</td><td class="num">${n.rating.def}</td><td class="num">${fmt(n.points, 0)}</td><td class="num">${yr.w}-${yr.l}</td><td class="c small">${t ? [t.olympics && `${t.olympics}× OG`, t.worldcup && `${t.worldcup}× WC`, t.nationsleague && `${t.nationsleague}× NL`, t.confed && `${t.confed}× Conf`].filter(Boolean).join(' · ') : ''}</td></tr>`; }).join('')}
  </tbody></table></div></section>
  <details class="card"><summary><b>Add a nation</b></summary><div class="form-grid" style="margin-top:12px">
    <label class="field">Code<input id="nn-code" maxlength="3" placeholder="JAM"></label>
    <label class="field">Name<input id="nn-name" placeholder="Jamaica"></label>
    <label class="field">Home city<input id="nn-city" placeholder="Kingston"></label>
    <label class="field">Confederation<select id="nn-confed">${L.confeds.map(c => `<option value="${c.id}">${esc(c.short)}</option>`).join('')}</select></label>
    <label class="field">Rating<input id="nn-ovr" type="number" value="40"></label>
    <label class="field">Flag colors<span class="row" style="gap:4px"><input type="color" id="nn-c1" value="#009b3a"><input type="color" id="nn-c2" value="#fed100"><input type="color" id="nn-c3" value="#000000"></span></label>
    <button class="btn primary" data-act="add-nation">Add nation</button></div></details>`;
}

// ======================= NATION PAGE =======================
export function nation(code, tab = 'season') {
  const n = N(code);
  if (!n) return '<div class="card empty">Nation not found.</div>';
  const tc = teamColors(code);
  const rank = worldRank(code);
  const ttl = titles(L).find(t => t.code === code);
  const managed = L.settings.managed.includes(code);
  const allG = playedGames(L, (c, m) => m.away === code || m.home === code);
  const all = record(allG, code);
  const tabs = [['season', `${S.viewYear} season`], ['history', 'Program history'], ['h2h', 'Head-to-head'], ['edit', 'Edit']];
  let body = '';
  if (tab === 'history') body = nationHistory(code);
  else if (tab === 'h2h') body = nationH2H(code);
  else if (tab === 'edit') body = nationEdit(code);
  else body = nationSeason(code);
  return `
  <div class="hero" style="--tc:${tc.main};--ta:${tc.accent}">
    <div class="hero-badge">${flag(code, 66)}</div>
    <div><div class="hero-name"><span class="r">#${rank}</span>${esc(n.name)}</div>
      <div class="hero-sub">${esc(L.confeds.find(c => c.id === n.confed)?.name || n.confed)} · ${fmt(n.points, 2)} pts · OVR ${overall(n)} · All-time ${all.w}-${all.l}<br>
      Home: ${esc(n.city)}${ttl ? ` · ${[ttl.olympics && `${ttl.olympics} Olympic gold`, ttl.worldcup && `${ttl.worldcup} World Cup${ttl.worldcup > 1 ? 's' : ''}`, ttl.nationsleague && `${ttl.nationsleague} Nations League`, ttl.confed && `${ttl.confed} confed title${ttl.confed > 1 ? 's' : ''}`].filter(Boolean).join(' · ')}` : ''}</div></div>
    <div class="acts"><button class="btn ${managed ? 'gold' : ''}" data-act="toggle-managed" data-code="${code}">${managed ? '★ Managed' : '☆ Manage'}</button><a class="btn" href="#nations">All nations</a></div>
  </div>
  <div class="steps">${tabs.map(([k, l]) => `<a href="#nation-${code}${k === 'season' ? '' : '-' + k}" class="${tab === k ? 'active' : ''}">${l}</a>`).join('')}</div>
  ${body}`;
}

function nationSeason(code) {
  const y = S.viewYear;
  const n = N(code);
  const tc = teamColors(code);
  const yr = nationYear(L, code, y);
  const games = [];
  for (const c of yearCompetitions(L, y, { friendlies: true })) for (const m of c.matches) if (m.away === code || m.home === code) games.push({ comp: c, match: m });
  games.sort((a, b) => a.match.day - b.match.day);
  let home = [0, 0], away = [0, 0], streak = '';
  for (const g of games) {
    if (!g.match.result) continue;
    const t = teamView(g.match, code);
    const bucket = g.match.neutral ? null : t.isAway ? away : home;
    if (bucket) bucket[t.won ? 0 : 1]++;
    const k = t.won ? 'W' : 'L';
    streak = streak[0] === k ? k + (+streak.slice(1) + 1) : k + 1;
  }
  const upcoming = yearCompetitions(L, y).filter(c => c.entrants.includes(code) && c.status === 'scheduled');
  // Group game rows by event
  const groups = [];
  for (const g of games) {
    const last = groups[groups.length - 1];
    if (last && last.comp === g.comp) last.games.push(g);
    else groups.push({ comp: g.comp, games: [g] });
  }
  const hist = L.rankHistory;
  const series = [{ code, color: tc.main, titles: hist.map(h => h.label), points: hist.map(h => Object.keys(h.points).sort((a, b) => h.points[b] - h.points[a]).indexOf(code) + 1) }];
  return `
  <div class="kpis sm">
    <div class="kpi"><div class="v">${yr.w}-${yr.l}</div><div class="l">${y} record</div></div>
    <div class="kpi"><div class="v">#${worldRank(code)}</div><div class="l">World ranking</div></div>
    <div class="kpi"><div class="v">${fmt(n.points, 0)}</div><div class="l">Points (${fmt(n.elo, 0)} match + ${fmt(n.points - n.elo, 0)} bonus)</div></div>
    <div class="kpi"><div class="v">${yr.rf}<span class="muted">–</span>${yr.ra}</div><div class="l">Runs for–against</div></div>
    <div class="kpi"><div class="v">${home[0]}-${home[1]}</div><div class="l">At home</div></div>
    <div class="kpi"><div class="v">${away[0]}-${away[1]}</div><div class="l">Away</div></div>
    <div class="kpi"><div class="v">${streak || '—'}</div><div class="l">Streak</div></div>
  </div>
  ${yr.events.length ? `<div class="row" style="gap:4px;margin-bottom:14px">${yr.events.map(e => finishChip(e.comp, code)).join('')}</div>` : ''}
  <div class="grid wide" style="grid-template-columns:minmax(0,1fr) minmax(0,1fr)">
    <section class="card"><h2>Ratings</h2>${ratingBars(n)}<p class="small muted">The mark on each bar is where the rating started the year. Ratings drift toward the nation's potential (${Math.round(n.potential)}) each off-season.</p></section>
    <section class="card"><h2>Ranking history</h2>${rankChart(series, hist.map(h => shortLabel(h.label)), { w: 640, h: 300 })}</section>
  </div>
  <section class="card"><h2>Schedule &amp; results</h2>
    ${groups.length ? `<div class="ts-list">${groups.map(gr => `<div class="ts-head" style="--ec:${EVENT_COLORS[gr.comp.type]}">${esc(gr.comp.name)}<span class="muted">${esc(gr.comp.status === 'done' && gr.comp.type !== 'friendly' ? finishText(gr.comp, code) : '')}</span></div>${gr.games.map(g => tsRow(g.comp, g.match, code)).join('')}`).join('')}</div>` : '<p class="muted">No games yet this year.</p>'}
    ${upcoming.length ? `<h3 style="margin-top:14px">Entered, not yet drawn</h3><ul class="news">${upcoming.map(c => `<li><span class="when">${eventDates(c)}</span>${eventBadge(c)} <a href="#event-${c.id}">${esc(c.name)}</a> <span class="muted">${eventVenue(c)}</span></li>`).join('')}</ul>` : ''}
  </section>`;
}

function finishChip(comp, code) {
  const f = comp.status === 'done' ? finishText(comp, code) : 'In progress';
  return `<a class="finish-chip ${f === 'Champion' ? 'gold' : ''}" href="#event-${comp.id}">${eventBadge(comp)}${esc(f)}</a>`;
}

function tsRow(comp, m, code) {
  const t = m.result ? teamView(m, code) : { opp: m.away === code ? m.home : m.away, isAway: m.away === code };
  const tc = teamColors(code);
  const vs = m.neutral ? 'vs' : t.isAway ? 'at' : 'vs';
  const res = m.result ? `<span class="${t.won ? 'w' : 'l'}">${t.won ? 'W' : 'L'} ${t.f}-${t.a}</span><span class="x">${m.result.extra || m.result.runRule ? `(${m.result.innings} inn.)` : ''}</span>` : '<span class="muted small">—</span>';
  return `<div class="ts-row" data-act="box" data-id="${m.id}">${dateBlock(comp.year, m.day, tc.main)}
    <div class="ts-match"><span class="ts-vs">${vs}</span>${flag(t.opp, 30)}<span style="font-weight:700"><span class="trank">${worldRank(t.opp) <= 25 ? '#' + worldRank(t.opp) + ' ' : ''}</span><a class="team-link" href="#nation-${t.opp}" data-stop>${esc(N(t.opp).name)}</a></span><span class="ts-stage">${esc(m.stage)}</span></div>
    <div class="ts-where"><b>${m.venue ? esc(m.venue.city) : 'Neutral site'}</b>${m.venue ? esc(N(m.venue.code)?.name || '') : ''}</div>
    <div class="ts-res">${res}</div></div>`;
}

function nationHistory(code) {
  const years = nationYears(L, code);
  const ttl = L.competitions.filter(c => c.status === 'done' && c.type !== 'friendly' && c.placements.slice(0, 3).includes(code));
  return `
  <section class="card"><h2>Year by year</h2><div class="table-wrap"><table><thead><tr><th>Year</th><th class="num">W-L</th><th class="num">PCT</th><th class="num">RF-RA</th><th class="num">Year-end rank</th><th>Events</th></tr></thead><tbody>
    ${years.map(yr => `<tr><td class="b"><a href="#" data-act="view-year" data-year="${yr.year}" data-to="#nation-${code}">${yr.year}</a></td><td class="num b">${yr.w}-${yr.l}</td><td class="num">${pct(yr.w, yr.l)}</td><td class="num">${yr.rf}-${yr.ra}</td><td class="num">${yr.rankEnd ? '#' + yr.rankEnd : yr.year === L.year ? `#${worldRank(code)} <span class="muted small">now</span>` : '—'}</td><td>${yr.events.map(e => finishChip(e.comp, code)).join('')}</td></tr>`).join('')}
  </tbody></table></div></section>
  <section class="card"><h2>Podiums</h2>${ttl.length ? `<ul class="news">${ttl.map(c => `<li><span class="when">${c.year}</span>${['🥇', '🥈', '🥉'][c.placements.indexOf(code)]} ${eventBadge(c)} <a href="#event-${c.id}">${esc(c.name)}</a></li>`).join('')}</ul>` : '<p class="muted">No podium finishes yet.</p>'}</section>
  <section class="card"><h2>Bonus points</h2>${N(code).bonuses.length ? `<ul class="news">${N(code).bonuses.map(b => `<li><span class="when">${b.year}</span><span>${esc(findCompetition(L, b.comp)?.name || b.comp)}: <b>+${b.pts}</b> <span class="muted">(counts ${Math.round((BONUS_WEIGHTS[L.year - b.year] || 0) * 100)}% now)</span></span></li>`).join('')}</ul>` : '<p class="muted">No bonus points active.</p>'}</section>`;
}

function nationH2H(code) {
  const rows = headToHead(L, code);
  return `<section class="card"><h2>Head-to-head</h2>${rows.length ? `<div class="table-wrap"><table><thead><tr><th>Opponent</th><th>Confed</th><th class="num">W-L</th><th class="num">PCT</th><th class="num">RF</th><th class="num">RA</th><th>Last meeting</th></tr></thead><tbody>
    ${rows.map(r => { const lm = r.last; const t = teamView(lm.match, code); return `<tr><td>${team(r.opp)}</td><td>${confBadge(N(r.opp).confed)}</td><td class="num"><span class="wl ${r.w > r.l ? 'up' : r.l > r.w ? 'down' : ''}">${r.w}-${r.l}</span></td><td class="num">${pct(r.w, r.l)}</td><td class="num">${r.rf}</td><td class="num">${r.ra}</td><td><a href="#" data-act="box" data-id="${lm.match.id}">${t.won ? 'W' : 'L'} ${t.f}-${t.a}</a> <span class="muted small">${lm.comp.year} ${esc(lm.comp.short)}</span></td></tr>`; }).join('')}
  </tbody></table></div>` : '<p class="muted">No games played yet.</p>'}</section>`;
}

function nationEdit(code) {
  const n = N(code);
  const cols = n.flag.colors;
  return `<section class="card"><h2>Commissioner edits</h2>
    <div class="form-grid">
      <label class="field">Name<input id="ed-name" value="${esc(n.name)}"></label>
      <label class="field">Home city<input id="ed-city" value="${esc(n.city)}"></label>
      <label class="field">Confederation<select id="ed-confed">${L.confeds.map(c => `<option value="${c.id}" ${c.id === n.confed ? 'selected' : ''}>${esc(c.short)}</option>`).join('')}</select></label>
      <label class="field">Offense<input id="ed-off" type="number" min="10" max="99" value="${n.rating.off}"></label>
      <label class="field">Pitching<input id="ed-pit" type="number" min="10" max="99" value="${n.rating.pit}"></label>
      <label class="field">Defense<input id="ed-def" type="number" min="10" max="99" value="${n.rating.def}"></label>
      <label class="field">Potential<input id="ed-pot" type="number" min="10" max="99" value="${Math.round(n.potential)}"></label>
      <label class="field">Match points<input id="ed-elo" type="number" step="0.01" value="${n.elo}"></label>
      <label class="field">Flag stripes<select id="ed-orient">${[['h', 'Horizontal'], ['v', 'Vertical'], ['d', 'Disc on a field']].map(([k, l]) => `<option value="${k}" ${n.flag.orient === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="field">Flag colors<span class="row" style="gap:4px">${[0, 1, 2].map(i => `<input type="color" id="ed-c${i}" value="${esc(cols[i] || '#ffffff')}">`).join('')}<label class="check small"><input type="checkbox" id="ed-two" ${cols.length < 3 ? 'checked' : ''}>2 only</label></span></label>
    </div>
    <div class="row" style="margin-top:14px"><button class="btn primary" data-act="save-nation" data-code="${code}">Save changes</button><span class="muted small">A confederation change counts from the next calendar year's draws.</span></div>
  </section>`;
}

// ======================= CONFEDERATIONS =======================
export function confeds() {
  const latestChamp = id => L.competitions.filter(c => c.type === 'confed' && c.confed === id && c.status === 'done').slice(-1)[0];
  return `
  <div class="page-head"><h1>Confederations</h1><span class="sub">${L.confeds.length} confederations · championships every odd year qualify nations for the next World Cup or Olympics</span></div>
  <div class="grid">${L.confeds.map(cf => {
    const mem = rankingTable(L, cf.id);
    const ch = latestChamp(cf.id);
    return `<a class="card conf-card" href="#confed-${cf.id}" style="--cc:${confedColor(cf.id)}">
      <div class="row">${confBadge(cf.id, { link: false })}<span class="muted small">${mem.length} nations</span></div>
      <div class="cname" style="margin:8px 0 10px">${esc(cf.name)}</div>
      <table><tbody>
        <tr><td class="muted">Top nation</td><td>${mem[0] ? team(mem[0].code, { link: false }) : '—'}</td></tr>
        <tr><td class="muted">Latest champion</td><td>${ch ? `${team(ch.placements[0], { link: false })} <span class="muted small">${ch.year}</span>` : '—'}</td></tr>
        <tr><td class="muted">World Cup / Olympic slots</td><td>${L.settings.worldCupSlots[cf.id] || 0} / ${L.settings.olympicSlots[cf.id] || 0}</td></tr>
        <tr><td class="muted">Nations in world top 20</td><td>${mem.filter(n => worldRank(n.code) <= 20).length}</td></tr>
      </tbody></table></a>`;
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
  <div class="hero" style="--tc:${confedColor(id)};--ta:var(--gold)">
    <div class="hero-badge" style="font:800 30px var(--display)">${esc(cf.short)}</div>
    <div><div class="hero-name">${esc(cf.name)}</div><div class="hero-sub">${mem.length} member nations · World Cup slots ${L.settings.worldCupSlots[id] || 0} · Olympic slots ${L.settings.olympicSlots[id] || 0}</div></div>
    <div class="acts"><a class="btn" href="#confeds">All confederations</a></div>
  </div>
  <div class="grid wide" style="grid-template-columns:minmax(0,1.5fr) minmax(0,1fr)">
    <section class="card"><h2>Members</h2><div class="table-wrap"><table><thead><tr><th class="num">#</th><th class="num">World</th><th>Nation</th><th class="num">Points</th><th class="num">OVR</th><th class="num">${L.year} W-L</th><th class="c">Confed titles</th></tr></thead><tbody>
      ${mem.map((n, i) => { const yr = yearRecord(n.code, L.year); return `<tr class="clickable" data-href="#nation-${n.code}"><td class="num b">${i + 1}</td><td class="num muted">${worldRank(n.code)}</td><td>${team(n.code, { rank: false })}</td><td class="num">${fmt(n.points, 0)}</td><td class="num">${overall(n)}</td><td class="num">${yr.w}-${yr.l}</td><td class="c">${ttl[n.code]?.confed || ''}</td></tr>`; }).join('')}
    </tbody></table></div></section>
    <section class="card"><h2>Championship history</h2>${champs.length ? `<ul class="news">${champs.map(c => `<li><span class="when">${c.year}</span><span>${c.status === 'done' ? `🏆 ${team(c.placements[0])} <span class="muted small">over ${esc(N(c.placements[1]).name)} · in ${esc(c.city)}</span>` : `<a href="#event-${c.id}">${esc(c.name)}</a> ${statusBadge(c)}`}</span></li>`).join('')}</ul>` : '<p class="muted">No championships yet.</p>'}</section>
  </div>`;
}

// ======================= HISTORY =======================
export function history() {
  const years = [...new Set(L.competitions.map(c => c.year))].sort((a, b) => b - a);
  const cols = [['olympics', 'Olympics'], ['worldcup', 'World Cup'], ['nationsleague', 'Nations League'], ['challenger', 'Challenger Cup'], ...L.confeds.map(c => ['cf:' + c.id, c.short])];
  const find = (y, k) => L.competitions.find(c => c.year === y && (k.startsWith('cf:') ? c.type === 'confed' && c.confed === k.slice(3) : c.type === k));
  const t = titles(L).filter(x => x.medals.some(Boolean)).sort((a, b) => b.medals[0] - a.medals[0] || b.medals[1] - a.medals[1] || b.medals[2] - a.medals[2]);
  const hosts = Object.entries(L.hosts).sort((a, b) => a[0].slice(2) - b[0].slice(2));
  return `
  <div class="page-head"><h1>History</h1><span class="sub">Every champion since the WFF's founding season in 2021</span></div>
  <section class="card"><h2>Champions by year</h2><div class="table-wrap"><table><thead><tr><th>Year</th>${cols.map(([, l]) => `<th>${esc(l)}</th>`).join('')}</tr></thead><tbody>
    ${years.map(y => `<tr><td class="b"><a href="#" data-act="view-year" data-year="${y}" data-to="#events">${y}</a></td>${cols.map(([k]) => { const c = find(y, k); return `<td>${!c ? '<span class="muted">—</span>' : c.status === 'done' ? `<a href="#event-${c.id}" style="text-decoration:none">${team(c.placements[0], { full: false, rank: false, link: false, size: 18 })}</a>` : `<a href="#event-${c.id}" class="small">${c.status === 'active' ? 'Live' : 'TBD'}</a>`}</td>`; }).join('')}</tr>`).join('')}
  </tbody></table></div></section>
  <div class="grid">
    <section class="card"><h2>World Cup &amp; Olympic medals</h2>${t.length ? `<table><thead><tr><th>Nation</th><th class="num">🥇</th><th class="num">🥈</th><th class="num">🥉</th><th class="num">Total</th></tr></thead><tbody>${t.map(x => `<tr><td>${team(x.code)}</td><td class="num b">${x.medals[0]}</td><td class="num">${x.medals[1]}</td><td class="num">${x.medals[2]}</td><td class="num">${x.medals[0] + x.medals[1] + x.medals[2]}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">No World Cup or Olympics completed yet.</p>'}</section>
    <section class="card"><h2>Hosts</h2><table><tbody>${hosts.map(([k, c]) => { const comp = L.competitions.find(x => x.id === `${k.slice(2)}-${k.slice(0, 2)}`); return `<tr><td class="b">${k.slice(2)}</td><td>${k.startsWith('WC') ? 'World Cup' : 'Olympics'}</td><td>${team(c, { rank: false })}</td><td class="muted">${esc(L.hostCities?.[k] || N(c)?.city || '')}</td><td>${comp?.status === 'done' ? team(comp.placements[0], { full: false, rank: false, size: 16 }) : ''}</td></tr>`; }).join('')}</tbody></table></section>
    <section class="card"><h2>Headlines archive</h2><ul class="news">${L.log.slice(0, 40).map(e => `<li><span class="when">${e.year}</span><span>${esc(e.text)}</span></li>`).join('') || '<li class="muted">Nothing yet.</li>'}</ul></section>
  </div>`;
}

// ======================= RECORDS =======================
export function records() {
  const rb = recordBook(L);
  const t = titles(L).sort((a, b) => b.olympics - a.olympics || b.worldcup - a.worldcup || b.nationsleague - a.nationsleague || b.confed - a.confed);
  const gameLine = (g, extra = '') => `<span class="who"><span>${team(g.match.away, { full: false, rank: false, size: 16 })} ${g.match.result.away}–${g.match.result.home} ${team(g.match.home, { full: false, rank: false, size: 16 })}</span><span class="small muted">${g.comp.year} ${esc(g.comp.short)} · ${esc(g.match.stage)}${extra}</span></span>`;
  return `
  <div class="page-head"><h1>Record Book</h1><span class="sub">${fmt(rb.totalGames)} games played since 2021 · ${rb.noHitterCount} no-hitters</span></div>
  <section class="card"><h2>Most titles</h2>${t.length ? `<div class="table-wrap"><table><thead><tr><th>Nation</th><th class="num">Olympics</th><th class="num">World Cup</th><th class="num">Nations League</th><th class="num">Confed</th><th class="num">Challenger</th></tr></thead><tbody>${t.map(x => `<tr><td>${team(x.code)}</td><td class="num b">${x.olympics || ''}</td><td class="num b">${x.worldcup || ''}</td><td class="num">${x.nationsleague || ''}</td><td class="num">${x.confed || ''}</td><td class="num">${x.challenger || ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No titles yet.</p>'}</section>
  <div class="rec-grid" style="margin-top:16px">
    ${recCard('Biggest wins', rb.biggest.map(g => `<li>${gameLine(g)}<span class="val">+${g.margin}</span></li>`))}
    ${recCard('Most runs in a game', rb.mostRuns.map(g => `<li><span class="who">${team(g.code, { rank: false })}<span class="small muted">vs ${esc(N(g.code === g.match.away ? g.match.home : g.match.away).name)} · ${g.comp.year} ${esc(g.comp.short)}</span></span><span class="val">${g.runs}</span></li>`))}
    ${recCard('Longest winning streaks', rb.streaks.map(s => `<li><span class="who">${team(s.code, { rank: false })}<span class="small muted">${s.from.comp.year} ${esc(s.from.comp.short)} → ${s.active ? 'active' : `${s.to.comp.year} ${esc(s.to.comp.short)}`}</span></span><span class="val">${s.n}</span></li>`))}
    ${recCard('Best seasons (10+ games)', rb.seasons.map(s => `<li><span class="who">${team(s.code, { rank: false })}<span class="small muted">${s.year} · ${s.rf}-${s.ra} runs</span></span><span class="val">${s.w}-${s.l}</span></li>`))}
    ${recCard('No-hitters', rb.noHitters.map(g => `<li><span class="who">${team(g.pitching, { rank: false })}<span class="small muted">vs ${esc(N(g.victim).name)} · ${g.comp.year} ${esc(g.comp.short)} · ${g.match.result.away}–${g.match.result.home}${g.match.result.innings < 7 ? ` (${g.match.result.innings} inn.)` : ''}</span></span><span class="val"><a href="#" data-act="box" data-id="${g.match.id}" class="small">Box</a></span></li>`))}
    ${recCard('Longest games', rb.longest.map(g => `<li>${gameLine(g)}<span class="val">${g.innings} inn.</span></li>`))}
  </div>`;
}
function recCard(title, items) {
  return `<section class="card"><h3>${title}</h3>${items.length ? `<ol class="rec-list">${items.join('')}</ol>` : '<p class="muted">None yet.</p>'}</section>`;
}

// ======================= SETTINGS =======================
export function settings() {
  const s = L.settings;
  const types = ['olympics', 'worldcup', 'confed', 'nationsleague', 'challenger', 'friendly'];
  const slotTotal = o => Object.values(o).reduce((a, b) => a + (+b || 0), 0);
  const futureHosts = Object.entries(L.hosts).filter(([k]) => +k.slice(2) >= L.year && !L.competitions.some(c => c.id === `${k.slice(2)}-${k.slice(0, 2)}` && c.status !== 'scheduled')).sort();
  return `
  <div class="page-head"><h1>Settings</h1><span class="sub">Changes apply to events that haven't been drawn yet</span></div>
  <section class="card"><h2>Confederations &amp; qualification slots</h2>
    <div class="table-wrap"><table><thead><tr><th>ID</th><th>Name</th><th>Short</th><th class="num">Nations</th><th class="num">World Cup slots</th><th class="num">Olympic slots</th><th></th></tr></thead><tbody>
    ${L.confeds.map(c => `<tr><td>${confBadge(c.id, { link: false })}</td>
      <td><input data-cf="${c.id}" data-field="name" value="${esc(c.name)}" style="width:100%;min-width:220px"></td>
      <td><input data-cf="${c.id}" data-field="short" value="${esc(c.short)}" style="width:6em"></td>
      <td class="num">${nationsInConfed(L, c.id).length}</td>
      <td class="num"><input type="number" min="0" data-slot="worldCupSlots" data-cfid="${c.id}" value="${s.worldCupSlots[c.id] || 0}" style="width:4em"></td>
      <td class="num"><input type="number" min="0" data-slot="olympicSlots" data-cfid="${c.id}" value="${s.olympicSlots[c.id] || 0}" style="width:4em"></td>
      <td><button class="btn sm danger" data-act="remove-confed" data-id="${c.id}">Remove</button></td></tr>`).join('')}
    </tbody></table></div>
    <p class="small muted">World Cup: ${s.worldCupSize} nations = host + ${slotTotal(s.worldCupSlots)} confederation slots + ${Math.max(0, s.worldCupSize - 1 - slotTotal(s.worldCupSlots))} ranking wildcard(s). Olympics: ${s.olympicsSize} = host + ${slotTotal(s.olympicSlots)} + ${Math.max(0, s.olympicsSize - 1 - slotTotal(s.olympicSlots))} wildcard(s).</p>
    <div class="row"><button class="btn primary" data-act="save-settings">Save confederations &amp; slots</button></div>
    <h3 style="margin-top:18px">Add a confederation</h3>
    <div class="row"><input id="cf-id" placeholder="ID (e.g. SA)" style="width:8em"><input id="cf-name" placeholder="South American Fastpitch Confederation" style="min-width:280px"><input id="cf-short" placeholder="Short (SAFC)" style="width:9em"><button class="btn" data-act="add-confed">Add</button></div>
    <p class="small muted">To split Pan America: add the new confederation, move nations to it on each nation's Edit tab, then give it qualification slots.</p>
  </section>
  <section class="card" id="settings-formula"><h2>Ranking formula</h2>
    <div class="table-wrap"><table><thead><tr><th>Competition</th><th class="num">Importance (group)</th><th class="num">Importance (knockout)</th><th>Bonus points by place (1st, 2nd, …)</th></tr></thead><tbody>
    ${types.map(t => `<tr><td>${EVENT_LABEL[t] === 'Confed' ? 'Confederation Championship' : EVENT_LABEL[t]}</td>
      <td class="num"><input type="number" data-imp="${t}" data-k="group" value="${s.importance[t].group}" style="width:4em"></td>
      <td class="num"><input type="number" data-imp="${t}" data-k="ko" value="${s.importance[t].ko}" style="width:4em"></td>
      <td><input data-bonus="${t}" value="${(s.bonus[t] || []).join(', ')}" style="width:100%;min-width:220px"></td></tr>`).join('')}
    </tbody></table></div>
    <label class="check"><input type="checkbox" id="st-noloss" ${s.noLossInKnockouts ? 'checked' : ''}> Knockout losers at final tournaments don't lose points (FIFA rule)</label>
    <label class="check"><input type="checkbox" id="st-pause" ${s.pauseOnManaged ? 'checked' : ''}> Bulk sims stop at managed nations' games (${s.managed.length ? s.managed.map(c => esc(c)).join(', ') : 'none yet'})</label>
    <label class="check"><input type="checkbox" id="st-dev" ${s.yearlyDevelopment ? 'checked' : ''}> Nations develop or decline between seasons</label>
    <div class="row"><label class="field">Nations League size<input type="number" id="st-nl" min="4" max="16" step="2" value="${s.nationsLeagueSize}" style="width:5em"></label><button class="btn primary" data-act="save-formula">Save formula settings</button></div>
  </section>
  <section class="card"><h2>Future hosts</h2>
    ${futureHosts.length ? `<table><tbody>${futureHosts.map(([k, c]) => `<tr><td class="b">${k.startsWith('WC') ? 'World Cup' : 'Olympics'} ${k.slice(2)}</td><td><select data-host="${k}">${rankingTable(L).slice().sort((a, b) => a.name.localeCompare(b.name)).map(n => `<option value="${n.code}" ${n.code === c ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}</select></td><td><input data-hostcity="${k}" value="${esc(L.hostCities?.[k] || N(c)?.city || '')}" placeholder="Host city"></td></tr>`).join('')}</tbody></table><div class="row" style="margin-top:10px"><button class="btn primary" data-act="save-hosts">Save hosts</button></div>` : '<p class="muted">Hosts are drawn a year ahead; none are open to change right now.</p>'}
  </section>
  <section class="card"><h2>Save file</h2><p class="muted">Your dynasty saves automatically in this browser. Keep a copy to back it up or move it to another device.</p>
    <div class="row"><button class="btn" data-act="export">Download save</button><label class="btn">Load save file<input type="file" id="import-file" accept="application/json,.json" hidden></label><button class="btn" data-act="copy-save">Copy save to clipboard</button><button class="btn danger" data-act="new-dynasty">Start a new dynasty (2021)</button></div>
    <details style="margin-top:12px"><summary class="muted">Paste a save instead</summary><textarea id="paste-save" rows="4" style="width:100%;margin-top:8px" placeholder="Paste save JSON here"></textarea><button class="btn" data-act="paste-save" style="margin-top:6px">Load pasted save</button></details>
  </section>`;
}

export { venueText, statusText };
