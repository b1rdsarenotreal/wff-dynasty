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

There are 80 nations, each with Batting, Pitching, Fielding and Potential ratings. Ratings drift toward Potential every off-season.

## Calendar

| Year | Events |
|------|--------|
| Every year | **Nations League** (12 core nations), played like the VNL: three pool weeks from late May in host cities around the world (2 pools of 6, 15 games each, one combined table), then a Finals week with the top 8 (the Finals host qualifies automatically). The last-place team is relegated. **Challenger Cup** (the next 8 nations by ranking, knockout in one host city, late June); the winner is promoted. |
| Odd years (2021, 2023…) | **Confederation Championships** in July (top 16 per confed, groups of 4 → knockout, in a host nation). These qualify teams for the next year's major event. |
| 2022, 2026, 2030… | **WFF World Cup**: 16 teams (host + PA 5, EU 4, AO 4, AF 1 + 1 ranking wildcard), 4 groups → quarterfinals. |
| 2024, 2028, 2032… | **Olympics**: 8 teams (host + 2/2/2/1), 2 groups → semifinals. Hosts: Paris 2024, Oklahoma City 2028 (the LA28 softball venue), Brisbane 2032. Later hosts are drawn with confederation rotation. |

You can also schedule **friendlies** between any two nations.

## Qualifying

| When | Event | What's at stake |
|------|-------|-----------------|
| Every spring (~Apr 10) | **Challenger Cup Qualifiers**, one per confederation | 1 Challenger Cup place each; the best-ranked nations outside the Nations League go straight in |
| Even years (~Sep 12) | **Confederation Championship Qualifiers** | The top 12 in each confederation go straight into next year's championship; the rest play groups for the last 4 places (confederations with 16 or fewer members don't need qualifiers) |
| Odd years (~Sep 7) | **Last-Chance Qualifier** | The best nations not yet qualified from each confederation championship (2 each, 8 in all) play for the World Cup or Olympic places not given to a confederation. With default settings that is 1 World Cup place and 1 Olympic place (Europe's direct Olympic places drop from 2 to 1) |

## Draws and formats

- Group draws use **pots by world ranking** (the host heads Pot 1). One nation from each pot goes into each group, and nations from the same confederation are kept apart where possible. The Nations League's weekly pools are drawn from ranking pots too.
- Each competition's **Draw** tab lets you draw one nation at a time (or a pot, or everything), start over, or, once the draw is complete, move a nation to another group, which swaps it with that group's nation from the same pot. A draw you don't run yourself is made automatically on opening day.
- The **Format** tab changes the number of groups, knockout size, bronze game, opening day and host. Saving clears the draw so it is made again. Draw and format lock once the first result is in.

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

- **Masthead clock:** the next match day and the events under way, with Day / Week / Season buttons always at hand (and "Begin next year" when the season is over).
- **Overview:** the featured event (live, or a countdown), today's match centre, the World Ranking top 10, the *Road to* the next World Cup or Olympics (confirmed and projected qualifiers by confederation), the current holder of every title and the news.
- **Match Centre:** a day strip for the whole year and every match grouped by competition, with filters for competitions, confederations, the top 10 or your own nations. Click a match for its report (line score, R/H/E, venue, ranking points and previous meetings) or to enter its score.
- **Competitions:** the year's calendar as a timeline and a hub for every competition and edition, with an overview (champion, format, venue, final standings), matches, groups or the table, the knockout bracket and qualification. Each competition also has a roll of honour and medal table across all its editions.
- **World Ranking:** FIFA-style releases after every tournament, with total and previous points, movement, a release picker to look back at any past ranking, biggest movers, a top-8 chart and the formula.
- **Members:** all 80 national federations with their real flags, grouped by confederation (or as a sortable table), with search. Each nation's profile has its ranking card (current, highest, lowest), fixtures and results, team strength, ranking history, honours, tournament record by competition, head-to-head and an Edit tab.
- **Confederations, Honours, Records:** confederation pages; champions by year, medal table and hosts; most titles, releases at No. 1, World Cup and Olympic appearances, biggest wins, most runs, winning runs, no-hitters and longest matches.
- **Federation Office:** confederations and qualification places, ranking regulations, host selection and the save archive.

Flags come from the MIT-licensed [flag-icons](https://github.com/lipis/flag-icons) set, bundled as small WebP images in `js/flags.js`. Chinese Taipei uses a simplified plum-blossom flag drawn for the game. Nations you add can upload their own flag image.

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
