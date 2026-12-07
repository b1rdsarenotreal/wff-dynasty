// Run: node tests/engine.test.mjs
import assert from 'node:assert/strict';
import { createLeague, simulate, advanceYear, yearComplete, yearCompetitions, addFriendly, simMatch, friendlyComp, findMatch } from '../js/engine/league.js';
import { rankingTable } from '../js/engine/rankings.js';
import { manualResult } from '../js/engine/sim.js';
import { recordResult, clearResult, startCompetition } from '../js/engine/tournament.js';

const league = createLeague(12345);
assert.equal(league.year, 2021);
const comps2021 = yearCompetitions(league).map(c => c.type);
assert.deepEqual(comps2021, ['nationsleague', 'challenger', 'confed', 'confed', 'confed', 'confed']);

// Manual entry on the first NL game, then edit it.
const nl = yearCompetitions(league)[0];
startCompetition(league, nl);
const g1 = nl.matches[0];
recordResult(league, nl, g1, manualResult(3, 2, 8));
assert.ok(g1.points);
clearResult(league, nl, g1);
assert.equal(g1.result, null);
recordResult(league, nl, g1, manualResult(1, 0));

// Friendly
const f = addFriendly(league, 'USA', 'JPN');
simMatch(league, friendlyComp(league), f);
assert.ok(findMatch(league, f.id).match.result);

let totalRuns = 0, games = 0, runRules = 0, extras = 0;
const champs = [];
for (let i = 0; i < 12; i++) {
  simulate(league, 'year');
  assert.ok(yearComplete(league), `year ${league.year} complete`);
  for (const c of yearCompetitions(league)) {
    for (const m of c.matches) {
      assert.ok(m.result, 'every match has a result');
      assert.notEqual(m.result.away, m.result.home);
      totalRuns += m.result.away + m.result.home;
      games++;
      if (m.result.runRule) runRules++;
      if (m.result.extra) extras++;
    }
    assert.equal(c.placements.length, c.entrants.length, `${c.name} placements`);
    if (['worldcup', 'olympics'].includes(c.type)) champs.push(`${c.name}: ${c.placements.slice(0, 3).join(', ')} (${c.entrants.length} teams, host ${c.host})`);
  }
  advanceYear(league);
}
console.log(champs.join('\n'));
console.log(`games ${games}, runs/game ${(totalRuns / games).toFixed(2)}, run-rule ${(100 * runRules / games).toFixed(1)}%, extras ${(100 * extras / games).toFixed(1)}%`);
console.log('Top 10:', rankingTable(league).slice(0, 10).map(n => `${n.code} ${n.points.toFixed(0)}`).join(' | '));
console.log('Bottom 3:', rankingTable(league).slice(-3).map(n => `${n.code} ${n.points.toFixed(0)}`).join(' | '));
console.log('NL core', league.year, league.nationsLeagueCore.join(','));
console.log('save size KB', (JSON.stringify(league).length / 1024).toFixed(0));
console.log('OK');
