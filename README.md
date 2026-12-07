# 🥎 WFF Dynasty — World Fastpitch Federation

A FIFA-style international softball dynasty sim that starts in **2021**. Play it in your browser: simulate games, or enter real or made-up scores by hand, and follow the world ranking year after year.

## Play

- **Online:** enable GitHub Pages (Settings → Pages → Deploy from branch → `main` / root), then open `https://<you>.github.io/wff-dynasty/`.
- **Locally:** run `python3 -m http.server` in this folder and open http://localhost:8000. (Opening `index.html` straight from disk won't work, because browsers block ES modules on `file://`.)

Your dynasty autosaves in the browser. Use **Settings → Export save** to back it up or move it to another device.

## The world

**Confederations** (editable; add more at any time, for example to split Pan America into North and South):

| ID | Confederation | Short |
|----|---------------|-------|
| PA | Pan American Fastpitch Confederation | PAFC |
| EU | European Fastpitch Union | EFU |
| AO | Asia-Oceania Fastpitch Confederation | AOFC |
| AF | African Fastpitch Confederation | AFFC |

There are 81 nations, each with Offense, Pitching, Defense and Potential ratings. Ratings drift toward Potential every off-season.

## Calendar

| Year | Events |
|------|--------|
| Every year | **Nations League** (12 core nations), played like the VNL: three pool weeks from late May in host cities around the world (2 pools of 6, 15 games each, one combined table), then a Finals week with the top 8 (the Finals host qualifies automatically). The last-place team is relegated. **Challenger Cup** (the next 8 nations by ranking, knockout in one host city, late June); the winner is promoted. |
| Odd years (2021, 2023…) | **Confederation Championships** in July (top 16 per confed, groups of 4 → knockout, in a host nation). These qualify teams for the next year's major event. |
| 2022, 2026, 2030… | **WFF World Cup**: 16 teams (host + PA 5, EU 4, AO 4, AF 1 + 1 ranking wildcard), 4 groups → quarterfinals. |
| 2024, 2028, 2032… | **Olympics**: 8 teams (host + 2/2/2/1), 2 groups → semifinals. Hosts: Paris 2024, Oklahoma City 2028 (the LA28 softball venue), Brisbane 2032. Later hosts are drawn with confederation rotation. |

You can also schedule **friendlies** between any two nations.

## World ranking

An Elo-style "SUM" formula like FIFA's and FIVB's:

```
P_after = P_before + I × (W − We)
We = 1 / (1 + 10^(−(P_team − P_opp) / 600))
```

- **W reflects the score:** a run-rule or 7+ run win = 1.0, 4–6 = 0.9, 2–3 = 0.8, 1 run = 0.7, extra-inning win = 0.65. The loser gets 1 − W.
- **I (importance)** runs from 5 for friendlies to 45 for Olympic knockout games.
- **FIFA rule:** knockout losers at final tournaments don't lose points.
- **Tournament bonus points** are added by final placement (Olympic gold +70, World Cup winner +60, confed champion +30, Nations League winner +25…). A bonus counts 100% in the year it's earned and the next year, then 50% and 25%, and then it expires.

You can edit importance values and bonus tables in Settings.

## What's in the app

- **Home:** a stat band (games final, World No. 1, latest champion, next event), Up next with sim buttons, the ranking, the year's calendar with host cities, confederation leaders, latest results and headlines.
- **Schedule:** week chips and day-by-day scoreboard cards with line scores, venues and the winner's colors. Filter by event, confederation, top-10 nations or managed nations.
- **Standings:** every group table with W-L, PCT, GB, runs, run differential, streak and the knockout cut line.
- **Rankings:** the full table with points, movement, the year's record and rating, a top-8 history chart and the formula.
- **Tournaments:** each event with a champion banner, host venue, qualified nations, final standings with bonus points, the bracket, groups and every game.
- **Nations:** a sortable table, then each nation's page with a colored header, stat band, rating bars, ranking history, its schedule and results, program history year by year, head-to-head records and commissioner edits.
- **Confederations, History and Records:** member tables, champions by year, medal table, hosts, the most titles, biggest wins, most runs, win streaks, best seasons, no-hitters and longest games.

## Simulation & manual entry

- Games are simulated inning by inning: 7 innings, the international tiebreaker (runner on 2nd) from the 8th inning, and the WBSC run-ahead rule (20 after 3, 15 after 4, 7 after 5). Each game produces a line score with R/H/E.
- Sim a day, a week, an event or the whole year. Or click any game and enter its line score inning by inning (or just the final score), with hits and errors if you have them.
- **Managed nations** (★ on a nation's page): bulk sims stop at their games so you can enter those results yourself.
- To fix a mistake, click **Edit** on a result. This works as long as no later stage depends on it.

## Development

The engine (`js/engine/`) is pure JS with no DOM, so it runs in Node. Run the test with:

```
npm test                  # simulates 13 seasons and checks every tournament completes
python3 tests/ui_test.py  # Playwright: walks every page, enters a line score, sims two seasons
```
