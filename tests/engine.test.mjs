// Run: node tests/engine.test.mjs
import assert from 'node:assert/strict';
import { createLeague, simulate, advanceYear, yearComplete, yearCompetitions, addFriendly, simMatch, friendlyComp, findMatch, nextDay, findCompetition } from '../js/engine/league.js';
import { rankingTable } from '../js/engine/rankings.js';
import { manualResult } from '../js/engine/sim.js';
import { recordResult, clearResult } from '../js/engine/tournament.js';
import { recordBook, nationYears, headToHead, titles } from '../js/engine/records.js';

const league = createLeague(12345);
assert.equal(league.year, 2021);
assert.deepEqual(yearCompetitions(league).map(c => c.type), ['nationsleague', 'challenger', 'confed', 'confed', 'confed', 'confed']);

// First day is Nations League week 1; every game has a day and venue.
const d1 = nextDay(league);
assert.equal(d1, 140);
simulate(league, 'day');
const nl = findCompetition(league, '2021-NL');
assert.equal(nl.status, 'active');
assert.ok(nl.matches.every(m => m.day >= 140 && m.venue && m.venue.city), 'NL games dated with venues');
const counts = {};
nl.matches.forEach(m => { counts[m.away] = (counts[m.away] || 0) + 1; counts[m.home] = (counts[m.home] || 0) + 1; });
assert.ok(Object.values(counts).every(n => n === 15), 'each NL nation plays 15 prelim games');

// Manual line-score entry, then edit.
const g = nl.matches.find(m => !m.result);
recordResult(league, nl, g, manualResult({ line: { away: [0, 1, 0, 0, 0, 2, 0], home: [1, 0, 0, 0, 0, 0, 1] }, hits: { away: 6, home: 4 } }));
assert.equal(g.result.away, 3);
assert.equal(g.result.home, 2);
assert.deepEqual(g.result.hits, { away: 6, home: 4 });
clearResult(league, nl, g);
recordResult(league, nl, g, manualResult({ away: 1, home: 0, innings: 9 }));
assert.ok(g.result.extra);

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
    if (['worldcup', 'olympics'].includes(c.type)) champs.push(`${c.name} in ${c.city}: ${c.placements.slice(0, 3).join(', ')} (${c.entrants.length} teams)`);
  }
  advanceYear(league);
}
console.log(champs.join('\n'));
console.log(`games ${games}, runs/game ${(totalRuns / games).toFixed(2)}, run-rule ${(100 * runRules / games).toFixed(1)}%, extras ${(100 * extras / games).toFixed(1)}%`);
console.log('Top 8:', rankingTable(league).slice(0, 8).map(n => `${n.code} ${n.points.toFixed(0)}`).join(' | '));
const rb = recordBook(league);
console.log('no-hitters', rb.noHitterCount, '| longest streak', rb.streaks[0].code, rb.streaks[0].n, '| best season', rb.seasons[0].code, rb.seasons[0].year, `${rb.seasons[0].w}-${rb.seasons[0].l}`);
console.log('USA years', nationYears(league, 'USA').length, '| USA h2h opponents', headToHead(league, 'USA').length, '| title holders', titles(league).length);
console.log('save size KB', (JSON.stringify(league).length / 1024).toFixed(0));
console.log('OK');
