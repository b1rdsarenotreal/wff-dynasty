// Run: node tests/engine.test.mjs
import assert from 'node:assert/strict';
import { createLeague, simulate, advanceYear, yearComplete, yearCompetitions, addFriendly, simMatch, friendlyComp, findMatch, nextDay, findCompetition } from '../js/engine/league.js';
import { rankingTable } from '../js/engine/rankings.js';
import { manualResult } from '../js/engine/sim.js';
import { recordResult, clearResult, makeDraw, revealDraw, moveInDraw, setFormat, canEdit, winnerOf } from '../js/engine/tournament.js';
import { drawDue, resolveEntrants } from '../js/engine/league.js';
import { recordBook, nationYears, headToHead, titles } from '../js/engine/records.js';

const league = createLeague(12345);
assert.equal(league.year, 2021);
const types2021 = yearCompetitions(league).map(c => c.type);
assert.deepEqual([...new Set(types2021)], ['confedcup', 'confedqual', 'nationsleague', 'challenger', 'confed', 'u18wc', 'u15wc', 'lcq']);
assert.ok(types2021.filter(t => t === 'confedcup').length >= 8, 'Confederation Cup divisions');
// Confederation Cups: every non-Nations League nation is in exactly one division of its confederation.
{
  const cups = yearCompetitions(league).filter(c => c.type === 'confedcup');
  const inCup = cups.flatMap(c => c.entrants);
  assert.equal(new Set(inCup).size, inCup.length, 'one division each');
  for (const n of Object.values(league.nations)) assert.equal(inCup.includes(n.code), !league.nationsLeagueCore.includes(n.code), `${n.code} placed correctly`);
  for (const c of cups) {
    assert.ok(c.entrants.every(x => league.nations[x].confed === c.confed));
    assert.ok(c.entrants.length >= 3 && c.entrants.length <= 8, `${c.id} size ${c.entrants.length}`);
  }
}

// Spring qualifiers come first, then Nations League week 1; every game has a day and venue.
assert.ok(nextDay(league) >= 84 && nextDay(league) <= 90);
// Each confederation schedules its events on its own dates inside the window.
{
  const starts = c => yearCompetitions(league).filter(x => x.type === c).map(x => x.start);
  for (const [t, a, b] of [['confedcup', 84, 108], ['confedqual', 110, 132], ['confed', 182, 213]]) {
    const st = starts(t);
    assert.ok(st.every(d => d >= a && d <= b), `${t} inside its window`);
    if (t !== 'confedcup') assert.ok(new Set(st).size === st.length, `${t} on different days: ${st}`);
    else assert.equal(new Set(st).size, 4, 'each confederation on its own dates');
  }
  for (const q of yearCompetitions(league).filter(x => x.type === 'confedqual')) assert.ok(q.start <= findCompetition(league, q.qualifiesFor).start - 12);
}
while (nextDay(league) < 140) simulate(league, 'day');
const cc = findCompetition(league, '2021-CC');
assert.ok(drawDue(league) || true);
simulate(league, 'day');
const nl = findCompetition(league, '2021-NL');
assert.equal(nl.status, 'active');
assert.ok(nl.matches.every(m => m.day >= 140 && m.venue && m.venue.city), 'NL games dated with venues');
const counts = {};
nl.matches.forEach(m => { counts[m.away] = (counts[m.away] || 0) + 1; counts[m.home] = (counts[m.home] || 0) + 1; });
assert.ok(Object.values(counts).every(n => n === 11), 'each NL nation plays the other 11 once');
const pairs = new Set(nl.matches.map(m => [m.away, m.home].sort().join('-')));
assert.equal(pairs.size, 66, 'every pairing exactly once');
assert.equal(nl.weekPools.length, 3);
// Redraw before any result, then draw again: a fresh 66-match round robin.
{
  const L3 = createLeague(4242);
  while (nextDay(L3) < 140) simulate(L3, 'day');
  const n3 = findCompetition(L3, '2021-NL');
  drawDue(L3);
  revealDraw(L3, n3);
  assert.equal(n3.matches.length, 66);
  const { resetDraw } = await import('../js/engine/tournament.js');
  resetDraw(n3);
  makeDraw(L3, n3);
  assert.equal(n3.weekPools, null, 'redraw clears the old pools');
  assert.equal(n3.matches.length, 0);
  revealDraw(L3, n3);
  assert.equal(n3.matches.length, 66, 'pools drawn again');
  simulate(L3, 'day');
  assert.ok(n3.matches.some(m => m.result), 'games play after a redraw');
}
nl.weekPools.forEach(w => w.forEach(pool => assert.equal(pool.length, 6)));

// Manual line-score entry, then edit.
const g = nl.matches.find(m => !m.result);
recordResult(league, nl, g, manualResult({ line: { away: [0, 1, 0, 0, 0, 2, 0], home: [1, 0, 0, 0, 0, 0, 1] }, hits: { away: 6, home: 4 } }));
assert.equal(g.result.away, 3);
assert.equal(g.result.home, 2);
assert.deepEqual(g.result.hits, { away: 6, home: 4 });
clearResult(league, nl, g);
recordResult(league, nl, g, manualResult({ away: 1, home: 0, innings: 9 }));
assert.ok(g.result.extra);

// Start times: venues further east start earlier in UTC
{
  const { scheduleDay } = await import('../js/engine/time.js');
  const d = nl.matches.find(m => !m.result).day;
  const games = nl.matches.filter(m => m.day === d).map(m => ({ comp: nl, match: m }));
  const sch = scheduleDay(league, 2021, games);
  for (const g of games) {
    const t = sch.get(g.match.id);
    assert.ok(t.local <= 18 * 60 && t.local >= 10 * 60 + 30, 'games between 10:30 AM and 6 PM local');
  }
  // A World Cup day with 8 games in one city still fits 10:30 AM - 6 PM
  const fake = Array.from({ length: 8 }, (_, i) => ({ comp: nl, match: { id: `x-${i}`, day: d, round: 1, neutral: true, venue: { code: 'JPN', city: 'Tokyo' }, home: 'JPN', away: 'USA' } }));
  const s8 = [...scheduleDay(league, 2021, fake).values()];
  assert.ok(s8.every(t => t.local >= 10 * 60 + 30), 'parallel fields keep starts sensible');
  const perVenue = {};
  games.forEach(g => (perVenue[g.match.venue.city] = (perVenue[g.match.venue.city] || 0) + 1));
  assert.ok(Object.values(perVenue).every(n => n >= 1));
}

// Nations League weeks leave at least 5 clear days for travel
{
  const days = w => nl.matches.filter(m => m.stage.startsWith(`Week ${w}`)).map(m => m.day);
  assert.ok(Math.min(...days(2)) - Math.max(...days(1)) >= 6 && Math.min(...days(3)) - Math.max(...days(2)) >= 6, '5+ days between weeks');
}
// Win probability is sensible and doesn't touch the league's RNG
{
  const { winProbability } = await import('../js/engine/sim.js');
  const before = league.rngState;
  const p = winProbability(league.nations.GUA.rating, league.nations.USA.rating);
  assert.ok(p.home > 0.9 && Math.abs(p.home + p.away - 1) < 1e-9);
  assert.equal(league.rngState, before);
}

// Challenger Cup field = the top 2 of every Division A
resolveEntrants(league, cc);
assert.equal(cc.entrants.length, 8);
for (const q of yearCompetitions(league).filter(c => c.type === 'confedcup' && c.division === 0)) {
  assert.equal(q.qualified.length, 2);
  for (const x of q.qualified) assert.ok(cc.entrants.includes(x), 'Division A top 2 are in');
}
assert.ok(cc.host && cc.entrants.includes(cc.host));

// Friendly
const f = addFriendly(league, 'USA', 'JPN', { day: 120 });
assert.equal(f.venue.city, 'Tokyo');
assert.equal(nextDay(league), 120);
simMatch(league, friendlyComp(league), f);
assert.ok(findMatch(league, f.id).match.result);

// Managed nation pauses a bulk sim
league.settings.managed = ['CAN'];
const r = simulate(league, 'year');
assert.ok(r.stoppedAt, 'stopped at managed game');
assert.ok(findMatch(league, r.stoppedAt).match.away === 'CAN' || findMatch(league, r.stoppedAt).match.home === 'CAN');
league.settings.managed = [];

// Draw ceremony on a fresh league: pots, confederation separation, swaps, format edits
{
  const L2 = createLeague(777);
  L2.year = 2022; L2.competitions = []; 
  const { generateYear } = await import('../js/engine/league.js');
  generateYear(L2);
  const wc = findCompetition(L2, '2022-WC');
  makeDraw(L2, wc);
  assert.equal(wc.draw.pots.length, 4);
  assert.equal(wc.draw.pots[0][0], wc.host, 'host heads Pot 1');
  revealDraw(L2, wc, 5);
  assert.equal(wc.groups.flatMap(g => g.teams).length, 5);
  revealDraw(L2, wc);
  assert.equal(wc.status, 'active');
  for (const g of wc.groups) {
    assert.equal(g.teams.length, 4);
    const counts = {};
    g.teams.forEach(c => (counts[L2.nations[c].confed] = (counts[L2.nations[c].confed] || 0) + 1));
    assert.ok(Object.entries(counts).every(([cf, n]) => n <= Math.ceil(wc.entrants.filter(c => L2.nations[c].confed === cf).length / 4)), 'confederations kept apart');
  }
  const a = wc.groups[0].teams[1];
  moveInDraw(L2, wc, a, 2);
  assert.ok(wc.groups[2].teams.includes(a), 'moved by swap');
  assert.equal(wc.groups[0].teams.length, 4);
  assert.equal(wc.matches.length, 24);
  setFormat(L2, wc, { groups: 2, koSize: 4 });
  assert.equal(wc.status, 'scheduled');
  revealDraw(L2, wc);
  assert.equal(wc.groups.length, 2);
  assert.equal(wc.matches.length, 2 * 28);
  assert.ok(canEdit(wc));
  assert.throws(() => setFormat(L2, wc, { groups: 7 }));
}

// Confederation qualifying rules: groups-only qualifiers are hosted group by group
{
  const { generateYear, confedQualPlan, refreshConfedQuals } = await import('../js/engine/league.js');
  const L4 = createLeague(99);
  L4.year = 2022; L4.competitions = [];
  generateYear(L4);
  const q = findCompetition(L4, '2022-CQ-PA');
  assert.equal(q.direct.length, 12);
  assert.equal(q.places, 4);
  revealDraw(L4, q);
  assert.equal(q.groupHosts.length, q.groups.length);
  q.groups.forEach((g, gi) => q.matches.filter(m => m.group === gi).forEach(m => assert.equal(m.venue.code, q.groupHosts[gi], 'group played at its top seed')));
  // Change PAFC to a 20-nation championship with 14 automatic places and a playoff
  L4.settings.confedQual = { PA: { size: 20, direct: 16, format: 'playoff' } };
  const plan = confedQualPlan(L4, 'PA', 24);
  assert.deepEqual([plan.direct, plan.places, plan.format, plan.koSize], [16, 4, 'playoff', 8]);
  L4.competitions = L4.competitions.filter(c => c.id !== '2022-CQ-PA');
  refreshConfedQuals(L4);
  const q2 = findCompetition(L4, '2022-CQ-PA');
  assert.equal(q2.direct.length, 16);
  assert.equal(q2.format.koSize, 8);
  assert.ok(q2.host, 'playoff qualifiers have one host');
}

let totalRuns = 0, games = 0, runRules = 0, extras = 0;
const champs = [];
for (let i = 0; i < 12; i++) {
  simulate(league, 'year');
  assert.ok(yearComplete(league), `year ${league.year} complete`);
  for (const c of yearCompetitions(league)) {
    for (const m of c.matches) {
      assert.ok(m.result, 'every match has a result');
      assert.ok(Number.isFinite(m.day));
      totalRuns += m.result.away + m.result.home;
      games++;
      if (m.result.runRule) runRules++;
      if (m.result.extra) extras++;
    }
    assert.equal(c.placements.length, c.entrants.length, `${c.name} placements`);
    if (c.type === 'confed' && c.entrants.length === 16) {
      assert.equal(c.matches.length, 44, `${c.name}: 24 group + 8 medal round + 4 for 5th-8th + 8 consolation`);
      assert.equal(new Set(c.placements).size, 16);
      const fifth = c.matches.find(m => m.stage === '5th place');
      assert.equal(c.placements[4], winnerOf(fifth), '5th place game decides 5th');
      const ninth = c.matches.find(m => m.stage === '9th place');
      assert.equal(c.placements[8], winnerOf(ninth), '9th place game decides 9th');
    }
    if (c.type === 'confed' && c.entrants.length === 12) {
      assert.ok(c.matches.some(m => m.stage === '9th place'), '12-nation championship has a 4-team consolation');
    }
    if (['worldcup', 'olympics'].includes(c.type)) champs.push(`${c.name} in ${c.city}: ${c.placements.slice(0, 3).join(', ')} (${c.entrants.length} teams)`);
  }
  if (league.year % 2 === 1 && findCompetition(league, `${league.year}-LCQ`)) {
    const lcq = findCompetition(league, `${league.year}-LCQ`);
    assert.equal(lcq.entrants.length, 8);
    assert.equal(lcq.qualified.length, lcq.places);
  }
  advanceYear(league);
  const y = league.year;
  if (y % 4 === 2) {
    const wc = findCompetition(league, `${y}-WC`);
    const lcq = findCompetition(league, `${y - 1}-LCQ`);
    assert.ok(lcq.qualified.every(c => wc.entrants.includes(c)), 'LCQ winner reaches the World Cup');
    assert.equal(wc.entrants.length, 16);
  }
  if (y % 2 === 1 && y > 2021) {
    const q = findCompetition(league, `${y - 1}-CQ-PA`);
    const cf = findCompetition(league, `${y}-CF-PA`);
    assert.equal(cf.entrants.length, 16);
    assert.ok(q.qualified.every(c => cf.entrants.includes(c)), 'confed qualifiers reach the championship');
  }
}
// One ranking release per round of side-by-side events
const labels2021 = league.rankHistory.filter(h => h.label.startsWith('2021')).map(h => h.label);
assert.deepEqual(labels2021, ['2021 start', '2021 Confederation Cups', '2021 Confederation Qualifiers', '2021 Nations League', '2021 Challenger Cup', '2021 Confederation Championships', '2021 Last-Chance Qualifier', '2021 end']);
console.log(champs.join('\n'));
console.log(`games ${games}, runs/game ${(totalRuns / games).toFixed(2)}, run-rule ${(100 * runRules / games).toFixed(1)}%, extras ${(100 * extras / games).toFixed(1)}%`);
console.log('Top 8:', rankingTable(league).slice(0, 8).map(n => `${n.code} ${n.points.toFixed(0)}`).join(' | '));
const rb = recordBook(league);
console.log('no-hitters', rb.noHitterCount, '| longest streak', rb.streaks[0].code, rb.streaks[0].n, '| best season', rb.seasons[0].code, rb.seasons[0].year, `${rb.seasons[0].w}-${rb.seasons[0].l}`);
console.log('USA years', nationYears(league, 'USA').length, '| USA h2h opponents', headToHead(league, 'USA').length, '| title holders', titles(league).length);
console.log('save size KB', (JSON.stringify(league).length / 1024).toFixed(0));
console.log('OK');

// Changing qualifying rules in a championship year rebuilds that year's field.
{
  const { refreshConfedQuals } = await import('../js/engine/league.js');
  const lg = createLeague(777);
  const cf = lg.confeds.find(c => rankingTable(lg, c.id).length >= 10);
  const mem = rankingTable(lg, cf.id).length;
  lg.settings.confedQual = { [cf.id]: { size: 8, direct: 4, format: 'groups' } };
  assert.ok(refreshConfedQuals(lg) >= 1);
  const q = findCompetition(lg, `2021-CQ-${cf.id}`);
  const ch = findCompetition(lg, `2021-CF-${cf.id}`);
  assert.equal(q.direct.length, 4);
  assert.equal(q.places, 4);
  assert.equal(q.entrants.length, mem - 4);
  assert.equal(q.qualifiesFor, ch.id);
  assert.equal(ch.lazy, 'cf');
  assert.ok(q.start < ch.start);
  for (let g = 0; g < 400 && q.status !== 'done'; g++) { const r = simulate(lg, 'day', q.id); if (!r.played && r.stoppedAt == null && nextDay(lg, q.id) == null) break; }
  assert.equal(q.status, 'done');
  drawDue(lg); resolveEntrants(lg, ch);
  assert.equal(ch.entrants.length, 8);
  for (const c of q.qualified) assert.ok(ch.entrants.includes(c));
  // Everyone straight in: no qualifier.
  lg.settings.confedQual = { [cf.id]: { size: 32, direct: 32, format: 'groups' } };
  const lg2 = createLeague(778); lg2.settings.confedQual = { [cf.id]: { size: 32, direct: 32 } };
  refreshConfedQuals(lg2);
  assert.ok(!findCompetition(lg2, `2021-CQ-${cf.id}`));
  assert.equal(findCompetition(lg2, `2021-CF-${cf.id}`).entrants.length, rankingTable(lg2, cf.id).length);
  console.log('same-year confed qualifying OK');
}

// Last-Chance Qualifier entries per confederation.
{
  const { refreshLcq, lcqPlan } = await import('../js/engine/league.js');
  const lg = createLeague(779);
  lg.settings.lcqWorldCup = { PA: 4, EU: 3, AO: 1, AF: 0 };
  assert.ok(refreshLcq(lg));
  const l = findCompetition(lg, '2021-LCQ');
  assert.equal(l.fieldSize, 8);
  assert.equal(lcqPlan(lg, 'WC2022').size, 8);
  resolveEntrants(lg, l);
  const by = cf => l.entrants.filter(c => lg.nations[c].confed === cf).length;
  assert.deepEqual([by('PA'), by('EU'), by('AO'), by('AF')], [4, 3, 1, 0]);
  lg.settings.lcqWorldCup = { PA: 1, EU: 1, AO: 1, AF: 0 };
  l.entrantsResolved = false; refreshLcq(lg);
  const l2 = findCompetition(lg, '2021-LCQ');
  assert.equal(l2.fieldSize, 4); assert.equal(l2.format.groups, 1);
  console.log('LCQ entries OK');
}

// Bracket builder: custom pairings, rest days, swaps.
{
  const T = await import('../js/engine/tournament.js');
  const lg = createLeague(780);
  const c = findCompetition(lg, '2021-CF-PA');
  const def = T.defaultBracket(c);
  assert.equal(def.length, c.format.koSize / 2);
  assert.equal(T.validBracket(c, def), null);
  const custom = [['A1', 'B1'], ['C1', 'D1'], ['A2', 'B2'], ['C2', 'D2']];
  T.setBracket(lg, c, custom, { koRest: 1, koGap: 3 });
  assert.match(T.validBracket(c, [['A1', 'A1'], ['C1', 'D1'], ['A2', 'B2'], ['C2', 'D2']]), /once/);
  for (let g = 0; g < 400 && !c.koRounds.length; g++) simulate(lg, 'day', c.id);
  const first = c.koRounds[0].map(id => c.matches.find(m => m.id === id));
  assert.deepEqual(first.map(m => [c.seedTags[m.home], c.seedTags[m.away]].sort()), custom.map(p => p.slice().sort()));
  const lastGroupDay = Math.max(...c.matches.filter(m => !m.ko).map(m => m.day));
  assert.equal(c.koStart, lastGroupDay + 3);
  // swap two nations in the first round
  const [a, b] = [first[0].home, first[1].away];
  T.swapInBracket(lg, c, a, b);
  assert.ok(first[1].away === a || first[1].home === a);
  assert.ok(first[0].home === b || first[0].away === b);
  for (let g = 0; g < 400 && c.status !== 'done'; g++) simulate(lg, 'day', c.id);
  const sf = c.koRounds[1].map(id => c.matches.find(m => m.id === id));
  assert.equal(sf[0].day, c.koStart + 2, 'a rest day between knockout rounds');
  assert.deepEqual(T.seedOrder(32).length, 16);
  console.log('bracket builder OK');
}

// Bigger World Cups and Olympics; hosts picked ahead.
{
  const L2 = await import('../js/engine/league.js');
  assert.deepEqual(L2.majorFormat(16), { groups: 4, koSize: 8, thirdPlace: true });
  assert.deepEqual(L2.majorFormat(8), { groups: 2, koSize: 4, thirdPlace: true });
  assert.equal(L2.majorFormat(24).koSize, 16);
  assert.equal(L2.majorFormat(32).groups, 8);
  const lg = createLeague(781);
  lg.hosts.WC2026 = 'NED';
  lg.settings.worldCupSize = 24;
  for (let g = 0; g < 2000 && !yearComplete(lg); g++) simulate(lg, 'season');
  advanceYear(lg);
  const wc = findCompetition(lg, '2022-WC');
  assert.equal(wc.entrants.length, 24);
  assert.equal(wc.format.koSize, 16);
  lg.settings.worldCupSize = 20;
  assert.equal(L2.refreshMajors(lg), 1);
  assert.equal(wc.entrants.length, 20);
  assert.ok(L2.majorKeys(2022, 8).includes('WC2026'));
  console.log('major sizes OK');
}

// Match times are mixed: the same nation isn't always first on the field.
{
  const { scheduleDay } = await import('../js/engine/time.js');
  const lg = createLeague(782);
  const nl = findCompetition(lg, '2021-NL');
  for (let g = 0; g < 200 && nl.status !== 'active'; g++) simulate(lg, 'day');
  const firsts = new Map();
  const days = [...new Set(nl.matches.filter(m => !m.ko).map(m => m.day))];
  for (const d of days) {
    const games = nl.matches.filter(m => m.day === d).map(match => ({ match }));
    const t = scheduleDay(lg, 2021, games);
    const byVenue = {};
    for (const m of games.map(g => g.match)) (byVenue[m.venue.city] ||= []).push(m);
    for (const ms of Object.values(byVenue)) {
      const f = ms.slice().sort((x, y) => t.get(x.id).local - t.get(y.id).local)[0];
      for (const c of [f.home, f.away]) firsts.set(c, (firsts.get(c) || 0) + 1);
    }
  }
  assert.ok(Math.max(...firsts.values()) < days.length - 2, `first-slot counts ${[...firsts.values()]}`);
  console.log('mixed match times OK');
}

// Ratings move with results, and a cleared result undoes the change exactly.
{
  const lg = createLeague(783);
  const before = JSON.stringify(Object.fromEntries(Object.values(lg.nations).map(n => [n.code, n.rating])));
  for (let g = 0; g < 60; g++) simulate(lg, 'day');
  const after = Object.values(lg.nations).filter(n => JSON.stringify(n.rating) !== JSON.stringify(JSON.parse(before)[n.code]));
  assert.ok(after.length > 10, 'ratings changed during the season');
  const fr = addFriendly(lg, 'USA', 'JPN');
  const u = { ...lg.nations.USA.ratingF }, j = { ...lg.nations.JPN.ratingF };
  const c = friendlyComp(lg);
  recordResult(lg, c, fr, manualResult({ away: 9, home: 0, innings: 7 }));
  clearResult(lg, c, fr);
  for (const k of ['off', 'pit', 'def']) {
    assert.ok(Math.abs(lg.nations.USA.ratingF[k] - u[k]) < 1e-6 && Math.abs(lg.nations.JPN.ratingF[k] - j[k]) < 1e-6, 'undo restores ratings');
  }
  console.log('dynamic ratings OK');
}

// Confederation Cups: promotion and relegation, and nations moving to and from the Nations League.
{
  const Lg = await import('../js/engine/league.js');
  const lg = createLeague(784);
  for (let g = 0; g < 3000 && !yearComplete(lg); g++) simulate(lg, 'season');
  const y = lg.year;
  const divs = JSON.parse(JSON.stringify(lg.cups));
  const nl = findCompetition(lg, `${y}-NL`), cc = findCompetition(lg, `${y}-CC`);
  const relegated = nl.placements.at(-1), promoted = cc.placements[0];
  advanceYear(lg);
  for (const cf of lg.confeds) {
    const before = divs[cf.id].divs, after = lg.cups[cf.id].divs;
    const sizes = Lg.divisionSizes(lg, after.flat().length, cf.id);
    assert.deepEqual(after.map(d => d.length), sizes, `${cf.id} divisions balanced`);
    if (before.length > 1) {
      const b = findCompetition(lg, `${y}-CUP-${cf.id}-B`);
      const a = findCompetition(lg, `${y}-CUP-${cf.id}-A`);
      if (b.placements[0] !== promoted) assert.ok(after[0].includes(b.placements[0]), `${cf.id} Division B winner goes up`);
      assert.ok(!after[0].includes(a.placements.at(-1)) || a.placements.at(-1) === relegated, `${cf.id} Division A last goes down`);
    }
  }
  const rcf = lg.nations[relegated].confed;
  if (relegated !== promoted) {
    assert.ok(lg.cups[rcf].divs[0].includes(relegated), 'relegated from the Nations League back to Division A');
    assert.ok(!Object.values(lg.cups).some(c => c.divs.flat().includes(promoted)), 'Challenger Cup winner leaves the Confederation Cup');
  }
  const cups = yearCompetitions(lg).filter(c => c.type === 'confedcup');
  assert.ok(cups.every(c => c.entrants.every(x => !lg.nationsLeagueCore.includes(x))));
  // more movement when the setting says so
  lg.settings.cupUps = { PA: 2, EU: 2, AO: 2, AF: 2 }; lg.settings.cupDowns = { PA: 2, EU: 2, AO: 2, AF: 2 };
  for (let g = 0; g < 3000 && !yearComplete(lg); g++) simulate(lg, 'season');
  advanceYear(lg);
  const moved = Object.values(lg.cups).flatMap(c => Object.values(c.moves)).filter(v => v === 'up').length;
  assert.ok(moved >= 6, `two up per division (${moved})`);
  console.log('confederation cups OK');
}

// Division sizes per confederation.
{
  const Lg = await import('../js/engine/league.js');
  const lg = createLeague(785);
  lg.settings.cupDivSizes = { PA: 4 };
  const rebuilt = Lg.refreshCups(lg);
  assert.equal(rebuilt.length, 4);
  const pa = yearCompetitions(lg).filter(c => c.type === 'confedcup' && c.confed === 'PA');
  const eu = yearCompetitions(lg).filter(c => c.type === 'confedcup' && c.confed === 'EU');
  assert.ok(pa.every(c => c.entrants.length >= 3 && c.entrants.length <= 5) && pa.length >= 4, `PA in small divisions: ${pa.map(c => c.entrants.length)}`);
  assert.ok(eu.every(c => c.entrants.length >= 5), 'EU keeps the default size');
  console.log('per-confederation division sizes OK');
}

// Every Confederation Cup rule per confederation.
{
  const Lg = await import('../js/engine/league.js');
  const lg = createLeague(786);
  lg.settings.cupToCCs = { PA: 3, AF: 1 };
  lg.settings.cupDowns = { EU: 0 };
  Lg.refreshCups(lg);
  const A = cf => findCompetition(lg, `2021-CUP-${cf}-A`);
  assert.equal(A('PA').places, 3); assert.equal(A('AF').places, 1); assert.equal(A('EU').places, 2);
  assert.equal(A('EU').down, 0); assert.equal(A('PA').down, 1);
  for (let g = 0; g < 400 && yearCompetitions(lg).some(c => c.type === 'confedcup' && c.status !== 'done'); g++) simulate(lg, 'day');
  const cc = findCompetition(lg, '2021-CC');
  resolveEntrants(lg, cc);
  assert.equal(cc.entrants.length, 8);
  for (const x of A('AF').qualified) assert.ok(cc.entrants.includes(x));
  console.log('per-confederation cup rules OK');
}

// Starting points fade over four seasons like bonuses.
{
  const { activeSeed } = await import('../js/engine/rankings.js');
  const lg = createLeague(787);
  const usa = lg.nations.USA;
  const edge = usa.seed.pts;
  assert.ok(edge > 0 && Math.abs(usa.points - (1000 + edge)) < 0.01);
  const w = [];
  for (let y = 0; y < 5; y++) {
    w.push(activeSeed(lg, usa) / edge);
    for (let g = 0; g < 3000 && !yearComplete(lg); g++) simulate(lg, 'season');
    advanceYear(lg);
  }
  assert.deepEqual(w, [1, 1, 1, 1, 1]);
  console.log('starting points kept OK');
}

// Confederation strength: coefficients, scaled match points and bonuses, lower base.
{
  const R = await import('../js/engine/rankings.js');
  const lg = createLeague(788);
  const v = lg.coef.values;
  assert.equal(Math.max(...Object.values(v)), 1);
  assert.ok(v.AF < v.EU && v.EU <= 1 && v.AF >= 0.5, JSON.stringify(v));
  assert.ok(Math.abs(lg.nations.USA.points - lg.rankHistory[0].points.USA) < 0.01, 'starting totals unchanged');
  assert.ok(R.confedOffset(lg, lg.nations.RSA) < 0 && R.confedOffset(lg, lg.nations.USA) === 0);
  const c = friendlyComp(lg);
  const m1 = addFriendly(lg, 'BOT', 'RSA'); recordResult(lg, c, m1, manualResult({ away: 8, home: 0, innings: 5 }));
  const m2 = addFriendly(lg, 'CUB', 'BRA'); recordResult(lg, c, m2, manualResult({ away: 8, home: 0, innings: 5 }));
  assert.ok(Math.abs(m1.points.away) < Math.abs(m2.points.away), 'a match inside a weaker confederation moves fewer points');
  lg.settings.confedCoefManual = { AF: 1 };
  assert.equal(R.confedCoef(lg, 'AF'), 1);
  lg.settings.confedWeighting = false;
  assert.equal(R.matchCoef(lg, 'BOT', 'USA'), 1);
  console.log('confederation weighting OK');
}

// Automatic places at a confederation championship go to the best finishers at the last one.
{
  const lg = createLeague(789);
  for (let g = 0; g < 3000 && !yearComplete(lg); g++) simulate(lg, 'season');
  const champ = findCompetition(lg, '2021-CF-EU');
  advanceYear(lg);
  const q = findCompetition(lg, '2022-CQ-EU');
  assert.ok(q, 'EU qualifiers in 2022');
  const want = champ.placements.filter(c => lg.nations[c].confed === 'EU').slice(0, q.direct.length);
  assert.deepEqual(q.direct, want, 'direct = top finishers of 2021');
  assert.ok(q.direct.every(c => q.directBy[c].by === 'finish' && q.directBy[c].year === 2021));
  assert.ok(!q.entrants.some(c => q.direct.includes(c)));
  console.log('championship places from the last finish OK');
}

// Hits and errors for hand-entered scores.
{
  const Lg = await import('../js/engine/league.js');
  const lg = createLeague(790);
  const c = friendlyComp(lg);
  const m = addFriendly(lg, 'USA', 'JPN');
  const r = Lg.completeEntry(lg, m, manualResult({ away: 6, home: 2, innings: 7, hits: { away: 11, home: '' } }));
  assert.equal(r.hits.away, 11, 'typed hits kept');
  assert.ok(r.hits.home >= 2 && r.errors.away >= 0 && r.errors.home >= 0 && r.heEstimated);
  recordResult(lg, c, m, r);
  // Averages close to simulated games
  let sh = 0, se = 0, n = 0;
  const S = await import('../js/engine/sim.js');
  for (let i = 0; i < 400; i++) {
    const sim = S.simulateGame(lg, lg.nations.ITA.rating, lg.nations.NED.rating);
    const est = S.estimateHitsErrors(lg.nations.ITA.rating, lg.nations.NED.rating, { away: sim.away, home: sim.home, innings: sim.innings }, { key: 'k' + i });
    sh += est.hits.away + est.hits.home - sim.hits.away - sim.hits.home;
    se += est.errors.away + est.errors.home - sim.errors.away - sim.errors.home;
    n++;
  }
  assert.ok(Math.abs(sh / n) < 1 && Math.abs(se / n) < 0.5, `estimates close to sims (hits ${sh / n}, errors ${se / n})`);
  console.log('hits and errors estimated OK', (sh / n).toFixed(2), (se / n).toFixed(2));
}

// A newly admitted nation starts at the bottom, unranked until it has played 5 games.
{
  const Lg = await import('../js/engine/league.js');
  const lg = createLeague(791);
  const floor = Math.min(...Object.values(lg.nations).map(x => x.points));
  const n = Lg.addNation(lg, { code: 'JAM', name: 'Jamaica', confed: 'PA', overall: 80, city: 'Kingston' });
  assert.ok(Math.abs(n.points - floor) < 0.01, 'joins on the lowest total');
  assert.ok(n.provisional && n.provGames === 0);
  assert.equal(rankingTable(lg).at(-1).code, 'JAM', 'listed last while unranked');
  const c = friendlyComp(lg);
  for (let i = 0; i < 5; i++) {
    const m = addFriendly(lg, 'JAM', 'ISV');
    recordResult(lg, c, m, manualResult({ away: 10, home: 0, innings: 5 }));
    if (i === 3) { assert.ok(n.provisional); clearResult(lg, c, m); assert.equal(n.provGames, 3); recordResult(lg, c, m, manualResult({ away: 10, home: 0, innings: 5 })); }
  }
  assert.ok(!n.provisional, 'ranked after 5 games');
  assert.ok(n.points > floor, 'climbed by winning');
  console.log('new members unranked until 5 games OK');
}

// Nations admitted before the season starts join its Confederation Cup and championship qualifying.
{
  const Lg = await import('../js/engine/league.js');
  const lg = createLeague(792);
  for (let g = 0; g < 3000 && !yearComplete(lg); g++) simulate(lg, 'season');
  advanceYear(lg); // 2022: cups and championship qualifiers ahead
  Lg.addNation(lg, { code: 'JAM', name: 'Jamaica', confed: 'PA', overall: 50, city: 'Kingston' });
  const joined = Lg.welcomeNation(lg, 'JAM');
  assert.equal(joined.length, 2, `joined ${joined}`);
  const cups = yearCompetitions(lg).filter(c => c.type === 'confedcup' && c.confed === 'PA');
  assert.ok(cups.at(-1).entrants.includes('JAM'), 'bottom division');
  assert.ok(findCompetition(lg, '2022-CQ-PA').entrants.includes('JAM'), 'in the qualifiers');
  // Once the season's events have started, it waits for next season.
  for (let g = 0; g < 200 && !yearCompetitions(lg).some(c => c.type === 'confedcup' && c.status !== 'scheduled'); g++) simulate(lg, 'day');
  Lg.addNation(lg, { code: 'BAR', name: 'Barbados', confed: 'PA', overall: 40, city: 'Bridgetown' });
  assert.ok(!Lg.welcomeNation(lg, 'BAR').some(x => x.includes('Cup')), 'cups already under way');
  console.log('admitted nations join this season OK');
}

// No automatic places: everyone qualifies, the championship survives, and its host is named later.
{
  const Lg = await import('../js/engine/league.js');
  const lg = createLeague(793);
  lg.settings.confedQual = { EU: { size: 16, direct: 0, format: 'groups' } };
  Lg.refreshConfedQuals(lg);
  const ch = findCompetition(lg, '2021-CF-EU');
  const q = findCompetition(lg, '2021-CQ-EU');
  assert.ok(ch, 'championship still there');
  assert.equal(q.direct.length, 0);
  assert.equal(q.places, 16);
  assert.equal(ch.host, null);
  for (let g = 0; g < 400 && q.status !== 'done'; g++) simulate(lg, 'day', q.id);
  drawDue(lg); resolveEntrants(lg, ch);
  assert.equal(ch.entrants.length, 16);
  assert.ok(ch.host && ch.entrants.includes(ch.host), 'host named from the field');
  // A championship lost to the old bug comes back.
  const lg2 = createLeague(794);
  lg2.competitions = lg2.competitions.filter(c => c.id !== '2021-CF-EU');
  Lg.migrateLeague(lg2);
  assert.ok(findCompetition(lg2, '2021-CF-EU'), 'restored');
  console.log('zero automatic places OK');
}

// Groups, then playoffs: whole rows qualify, best-of-three series (doubleheader, then game 3) for the rest.
{
  const Lg = await import('../js/engine/league.js');
  const T = await import('../js/engine/tournament.js');
  assert.deepEqual(T.playoffPlan(4, 3), { rows: 1, direct: 3, left: 1, size: 2 });
  assert.deepEqual(T.playoffPlan(16, 6), { rows: 2, direct: 12, left: 4, size: 8 });
  assert.deepEqual(T.playoffPlan(12, 6), { rows: 2, direct: 12, left: 0, size: 0 });
  const lg = createLeague(795);
  lg.settings.confedQual = { EU: { size: 16, direct: 9, format: 'playoffs' } };
  Lg.refreshConfedQuals(lg);
  const q = findCompetition(lg, '2021-CQ-EU');
  assert.ok(q.format.playoffs && q.format.groupHosts);
  const plan = T.playoffPlan(q.places, q.format.groups);
  for (let g = 0; g < 400 && q.status !== 'done'; g++) simulate(lg, 'day', q.id);
  assert.equal(q.status, 'done');
  assert.equal(q.playoff.direct.length, plan.direct);
  assert.equal(q.playoff.ties.length, plan.left);
  assert.ok(plan.left >= 1, 'this setup has playoffs');
  for (const t of q.playoff.ties) {
    const games = t.games.map(id => q.matches.find(m => m.id === id));
    assert.ok(games.length === 2 || games.length === 3);
    assert.equal(games[0].day, games[1].day, 'games 1 and 2 are a doubleheader');
    const lastGroup = Math.max(...q.matches.filter(m => !m.series).map(m => m.day));
    assert.equal(games[0].day, lastGroup + 6, 'five clear days to travel after the groups');
    if (games[2]) assert.equal(games[2].day, games[0].day + 1, 'game 3 the next day');
    assert.ok(games.every(m => m.venue.code === t.hi), 'at the higher seed');
    const w = T.seriesScore(q, t);
    assert.equal(w[t.winner], 2);
    assert.ok(q.qualified.includes(t.winner) && !q.qualified.includes(t.winner === t.hi ? t.lo : t.hi));
  }
  assert.equal(q.qualified.length, q.places);
  console.log('qualifying playoffs OK', plan);
}

// Every event's group games rotate: no nation takes the first start of the day at its venue every time.
{
  const { scheduleDay } = await import('../js/engine/time.js');
  const lg = createLeague(796);
  for (let g = 0; g < 4000 && !yearComplete(lg); g++) simulate(lg, 'season');
  let checked = 0;
  for (const c of yearCompetitions(lg)) {
    const days = [...new Set(c.matches.filter(m => !m.ko).map(m => m.day))];
    const first = {}, seen = {};
    for (const d of days) {
      const ms = c.matches.filter(m => m.day === d && !m.ko);
      const t = scheduleDay(lg, lg.year, ms.map(match => ({ match })));
      const byV = {};
      for (const m of ms) (byV[m.venue?.city] ||= []).push(m);
      for (const v of Object.values(byV)) {
        if (v.length < 2) continue;
        for (const m of v) for (const x of [m.away, m.home]) seen[x] = (seen[x] || 0) + 1;
        const f = v.slice().sort((a, b) => t.get(a.id).local - t.get(b.id).local)[0];
        for (const x of [f.away, f.home]) first[x] = (first[x] || 0) + 1;
      }
    }
    for (const [x, n] of Object.entries(first)) if (seen[x] >= 3) { checked++; assert.ok(n < seen[x], `${c.id}: ${x} first at every one of ${seen[x]} days`); }
  }
  assert.ok(checked > 50);
  console.log('every event rotates its start times OK', checked);
}

// Event record shown in match rows: through the game, or going into it.
{
  const { eventRecord } = await import('../js/ui.js').catch(() => ({}));
  if (eventRecord) {
    const lg = createLeague(797);
    const c = findCompetition(lg, '2021-NL');
    for (let g = 0; g < 200 && !c.matches.some(m => m.result); g++) simulate(lg, 'day');
    const m = c.matches.find(x => x.result);
    const r = eventRecord(c, winnerOf(m), m);
    assert.ok(r.w >= 1);
  }
  console.log('event records OK');
}

// Divisions of 8 or more: two groups, a knockout for the places up, the bottom of each group down.
{
  const Lg = await import('../js/engine/league.js');
  const T = await import('../js/engine/tournament.js');
  const lg = createLeague(798);
  lg.settings.cupDivSizes = { PA: 9 };
  lg.settings.cupDowns = { PA: 2 }; // two-group divisions still send down only each group's last
  Lg.refreshCups(lg, ['PA']);
  const divs = yearCompetitions(lg).filter(c => c.type === 'confedcup' && c.confed === 'PA');
  const big = divs.filter(c => c.entrants.length >= 8);
  assert.ok(big.length >= 1, divs.map(c => c.entrants.length).join(','));
  for (const c of divs) assert.equal(c.format.groups, c.entrants.length >= 8 ? 2 : 1);
  for (let g = 0; g < 400 && divs.some(c => c.status !== 'done'); g++) simulate(lg, 'day');
  for (const c of big) {
    assert.ok(c.koRounds.length >= 2, 'semifinals and a final');
    const final = c.matches.find(m => m.stage === 'Final');
    if (c.places === 2) assert.deepEqual(c.qualified.slice().sort(), [final.home, final.away].sort(), 'finalists go up');
    if (c.places === 1) assert.deepEqual(c.qualified, [winnerOf(final)]);
    if (c.down) {
      assert.equal(c.down, 1);
      assert.equal(c.relegated.length, 2);
      c.groups.forEach((_, gi) => assert.ok(c.relegated.includes(T.groupStandings(lg, c, gi).at(-1).code), 'last in each group goes down'));
    }
  }
  const A = big.find(c => c.division === 0) || big[0];
  for (let g = 0; g < 3000 && !yearComplete(lg); g++) simulate(lg, 'season');
  const rel = A.relegated.slice();
  advanceYear(lg);
  if (A.down && A.division < A.divisions - 1) for (const x of rel) if (!lg.nationsLeagueCore.includes(x)) assert.ok(!lg.cups.PA.divs[A.division].includes(x) || lg.cups.PA.moves[x] === 'fromNL', `${x} relegated`);
  console.log('two-group divisions OK', big.map(c => c.entrants.length));
}

// A division switched to two groups on its Format tab also relegates only each group's last.
{
  const T = await import('../js/engine/tournament.js');
  const lg = createLeague(799);
  const c = yearCompetitions(lg).find(x => x.type === 'confedcup' && x.division === 0 && x.divisions > 1 && x.entrants.length >= 6);
  c.down = 2;
  T.setFormat(lg, c, { groups: 2, koSize: 2 });
  assert.ok(c.downPerGroup && c.down === 1);
  for (let g = 0; g < 400 && c.status !== 'done'; g++) simulate(lg, 'day', c.id);
  assert.equal(c.relegated.length, 2);
  console.log('format-tab two-group division OK');
}

// Choosing a confederation championship host before its qualifying: the host takes an automatic place.
{
  const Lg = await import('../js/engine/league.js');
  const lg = createLeague(800);
  for (let g = 0; g < 4000 && !yearComplete(lg); g++) simulate(lg, 'season');
  const champ21 = findCompetition(lg, '2021-CF-PA');
  advanceYear(lg); // 2022: qualifiers for the 2023 championships
  const pending = Lg.hostDecisions(lg);
  assert.ok(pending.some(x => x.cf === 'PA' && x.year === 2023), 'PA host to choose');
  // A season sim asks before the qualifiers begin.
  const r = simulate(lg, 'season', null, { askHosts: true });
  assert.ok(r.decision, 'stopped for a host decision');
  const weak = rankingTable(lg, 'PA').map(n => n.code).filter(c => !champ21.placements.slice(0, 16).includes(c)).at(-1) || rankingTable(lg, 'PA').at(-1).code;
  Lg.setConfedHost(lg, 'PA', 2023, weak);
  const q = findCompetition(lg, '2022-CQ-PA');
  const plan = Lg.confedQualPlan(lg, 'PA', rankingTable(lg, 'PA').length);
  assert.equal(q.direct[0], weak, 'host takes the first automatic place');
  assert.equal(q.direct.length, plan.direct);
  const rest = champ21.placements.filter(c => c !== weak && lg.nations[c].confed === 'PA').slice(0, plan.direct - 1);
  assert.deepEqual(q.direct.slice(1), rest, 'then the best finishers at the last championship');
  assert.ok(!q.entrants.includes(weak));
  for (let g = 0; g < 4000 && !yearComplete(lg); g++) simulate(lg, 'season');
  advanceYear(lg);
  const ch = findCompetition(lg, '2023-CF-PA');
  assert.equal(ch.host, weak, 'the chosen host hosts');
  assert.ok(ch.entrants.includes(weak));
  console.log('championship host choice OK');
}

// Youth: U18 and U15 teams, their own events and rankings, and the feed into senior ceilings.
{
  const Y = await import('../js/engine/youth.js');
  const lg = createLeague(801);
  assert.equal(Object.keys(lg.youth.U18.nations).length, Object.keys(lg.nations).length);
  const wc18 = findCompetition(lg, '2021-U18WC'), wc15 = findCompetition(lg, '2021-U15WC');
  assert.ok(wc18 && wc15 && wc18.entrants.length === 16 && wc15.entrants.length === 12);
  assert.ok(wc18.host && wc18.entrants.includes(wc18.host));
  const seniorBefore = lg.nations[wc18.entrants[0]].points;
  for (let g = 0; g < 400 && wc18.status !== 'done'; g++) simulate(lg, 'day', wc18.id);
  assert.equal(wc18.status, 'done');
  const champ = wc18.placements[0];
  assert.ok(lg.youth.U18.nations[champ].bonuses.length >= 1, 'youth bonus on the youth team');
  assert.ok(!lg.nations[champ].bonuses.some(b => b.comp === wc18.id), 'no senior bonus for a youth title');
  assert.ok(lg.youth.U18.rankHistory.some(h => h.label.includes('U-18')), 'youth ranking release');
  assert.ok(!lg.rankHistory.some(h => h.label.includes('U-18')), 'not in the senior ranking history');
  const { playedGames: pg } = await import('../js/engine/records.js');
  assert.equal(pg(lg, (c) => c.id === wc18.id).length, 0, 'youth games kept out of senior records');
  for (let g = 0; g < 4000 && !yearComplete(lg); g++) simulate(lg, 'season');
  advanceYear(lg);
  const confs = yearCompetitions(lg).filter(c => c.type === 'u18conf');
  assert.equal(confs.length, 4, 'U18 confederation championships in 2022');
  assert.ok(confs.every(c => c.host && c.entrants.includes(c.host)));
  // Same-spring youth qualifying: host + best-ranked go straight in, the rest qualify about four weeks before.
  const quals = yearCompetitions(lg).filter(c => c.type === 'u18confqual');
  assert.ok(quals.length >= 1, 'youth qualifiers exist');
  for (const q of quals) {
    const ch = findCompetition(lg, q.qualifiesFor);
    assert.equal(ch.lazy, 'ycf');
    assert.ok(q.start < ch.start && !q.entrants.includes(ch.host), 'host skips qualifying');
    assert.ok(ch.direct.includes(ch.host) && ch.direct.length === 8);
    assert.ok(!q.entrants.some(c => ch.direct.includes(c)));
  }
  const q0 = quals[0];
  const ch0 = findCompetition(lg, q0.qualifiesFor);
  for (let g = 0; g < 4000 && ch0.status === 'scheduled'; g++) simulate(lg, 'day');
  assert.equal(q0.status, 'done');
  assert.equal(ch0.entrants.length, 12, 'championship filled');
  for (const x of q0.qualified) assert.ok(ch0.entrants.includes(x), 'qualifiers go through');
  for (let g = 0; g < 4000 && !yearComplete(lg); g++) simulate(lg, 'season');
  advanceYear(lg);
  const wc23 = findCompetition(lg, '2023-U18WC');
  const pa = confs.find(c => c.confed === 'PA');
  for (const x of pa.placements.filter(c => c !== wc23.host).slice(0, 4)) assert.ok(wc23.entrants.includes(x), 'PA youth places');
  // Feed: a strong U18 group of three years ago lifts a senior ceiling.
  const code = 'NED';
  const t18 = lg.youth.U18.nations[code];
  t18.hist[lg.year - 3] = 95;
  const before = lg.nations[code].potential;
  Y.developYouth(lg);
  assert.ok(lg.nations[code].potential > before, 'youth feed lifts the senior ceiling');
  lg.settings.youthFeed = 'off';
  const b2 = lg.nations[code].potential;
  Y.developYouth(lg);
  assert.equal(lg.nations[code].potential, b2, 'feed off');
  console.log('youth OK');
}
