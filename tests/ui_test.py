"""UI smoke test: serves the app, walks every page, enters a line score,
plays through a season and into the next, and fails on any page error.
Run: python3 tests/ui_test.py   (Playwright + Chromium)
Screenshots go to $SHOTS (default ./shots)."""
import os, sys, threading, http.server, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.environ.get("SHOTS", os.path.join(ROOT, "shots"))
os.makedirs(OUT, exist_ok=True)
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
handler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{srv.server_address[1]}/"
errors = []

def shot(pg, name, full=True):
    pg.wait_for_timeout(150)
    pg.screenshot(path=f"{OUT}/{name}.png", full_page=full)


HOSTS_SEEN = []
def season(pg, done_sel):
    """Season sim, answering host questions (the first one by picking a host, then letting the federation decide)."""
    for _ in range(20):
        pg.click(".clock >> text=Season ⏭")
        for _w in range(300):
            if pg.locator(done_sel).count() or pg.locator("dialog[open]").count(): break
            pg.wait_for_timeout(100)
        if pg.locator("dialog[open] [data-act=host-pick]").count():
            title = pg.inner_text("dialog[open] .modal-head h2")
            if not HOSTS_SEEN:
                opt = pg.locator("#host-pick option").nth(5)
                pick, name = opt.get_attribute("value"), opt.inner_text().split(" · ")[0]
                pg.select_option("#host-pick", pick); shot(pg, "04b-host-picker", False); pg.click("dialog [data-act=host-pick]")
                HOSTS_SEEN.append((title, name))
            else:
                pg.click("dialog [data-act=host-auto]"); HOSTS_SEEN.append((title, None))
            pg.wait_for_timeout(250)
            continue
        return

def go(pg, h):
    pg.goto(URL + "#" + h)
    pg.wait_for_selector("#app > *")
    assert "Something went wrong" not in pg.inner_text("#app"), h

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 1400, "height": 950})
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and errors.append(m.text))
    pg.goto(URL)
    pg.wait_for_selector(".feature")
    shot(pg, "01-overview", False)
    # Changing qualifying rules in 2021 rebuilds that year's championship field
    go(pg, "office-qualifying"); pg.wait_for_selector("[data-cq]")
    pg.fill('[data-cq="AF"][data-k="size"]', "8"); pg.fill('[data-cq="AF"][data-k="direct"]', "4")
    pg.click("[data-act=save-confedqual]"); pg.wait_for_selector(".toast >> text=championships rebuilt")
    go(pg, "c-2021-CQ-AF"); assert "4 places" in pg.inner_text("#app") or "4 nations qualify" in pg.inner_text("#app"), "same-year AF qualifier"
    go(pg, "c-2021-CF-AF"); pg.click(".tabs >> text=Qualification")
    assert "How the field is made" in pg.inner_text("#app"), "championship shows its field route"
    shot(pg, "01b-confed-field")
    # No automatic places at all: the championship stays, filled entirely by qualifying
    go(pg, "office-qualifying"); pg.fill('[data-cq="AF"][data-k="direct"]', "0")
    pg.click("[data-act=save-confedqual]"); pg.wait_for_selector(".toast >> text=championships rebuilt")
    go(pg, "c-2021-CF-AF"); assert "Host named once the field is set" in pg.inner_text("#app"), "championship survives 0 automatic places"
    # Groups, then playoffs (best-of-three series) for Asia-Oceania qualifying
    go(pg, "office-qualifying"); pg.fill('[data-cq="AO"][data-k="direct"]', "13"); pg.select_option('[data-cq="AO"][data-k="format"]', "playoffs")
    pg.click("[data-act=save-confedqual]"); pg.wait_for_selector(".toast >> text=championships rebuilt")
    assert "best-of-three playoffs" in pg.inner_text("#app"), "plan text describes the playoffs"
    go(pg, "office-tournaments"); pg.fill('[data-slot="lcqWorldCup"][data-cfid="PA"]', "3")
    pg.click("[data-act=save-settings]"); pg.wait_for_selector(".toast >> text=Last-Chance Qualifier was updated")
    assert "9 nations play for" in pg.inner_text("#app"), "LCQ field size shown"
    shot(pg, "01c-office-lcq")
    # Hosts for future editions, and confederation windows
    go(pg, "office-calendar"); pg.select_option('[data-host="WC2026"]', "NED"); pg.fill('[data-hostcity="WC2026"]', "Haarlem")
    pg.click("[data-act=save-hosts]"); pg.wait_for_selector(".toast >> text=Hosts confirmed")
    assert pg.locator('[data-host="WC2026"]').input_value() == "NED"
    pg.fill('[data-win="confed"][data-end="0"]', "2021-07-05"); pg.click("[data-act=save-windows]"); pg.wait_for_selector(".toast >> text=Windows saved")
    shot(pg, "01d-office-hosts")
    # Bracket builder on a confederation championship
    go(pg, "c-2021-CF-EU"); pg.click(".tabs >> text=Format"); pg.wait_for_selector("text=Bracket builder")
    pg.click("[data-act=bb-mode][data-mode=custom]"); pg.wait_for_selector("[data-bb]")
    pg.locator('[data-bb="0"][data-side="1"]').select_option("B1")
    pg.click("[data-act=bb-save]"); pg.wait_for_selector(".toast >> text=Bracket saved")
    assert pg.locator('[data-bb="0"][data-side="1"]').input_value() == "B1", "custom pairing kept"
    vals = [x.input_value() for x in pg.locator("[data-bb]").all()]
    assert len(set(vals)) == len(vals), "picking a used place swaps it"
    pg.wait_for_timeout(2500)
    shot(pg, "01e-bracket-builder")
    # Divisions of 8 or more play two groups and a knockout: make Pan America's that big
    go(pg, "office-cups"); pg.fill('[data-cuprule="size"][data-cupcf="PA"]', "9"); pg.click("[data-act=save-cups]")
    pg.wait_for_selector(".toast >> text=divisions rebuilt")
    # Confederation Cup division: table markers and the confederation's divisions
    go(pg, "confed-PA"); pg.wait_for_selector("text=PAFC Confederation Cup")
    shot(pg, "00a-cup-divisions")
    # Draw ceremony: give a Confederation Cup division two groups, then draw it
    go(pg, "c-2021-CUP-PA-A"); pg.click(".tabs >> text=Format"); pg.wait_for_selector("#fm-groups")
    pg.select_option("#fm-groups", "2"); pg.select_option("#fm-ko", "2")
    pg.click("[data-act=save-format]"); pg.wait_for_timeout(300)
    pg.click(".tabs >> text=Draw")
    pg.click("text=Prepare the draw") if pg.locator("text=Prepare the draw").count() else None
    pg.wait_for_selector(".pots")
    pg.click("text=Draw next nation"); pg.wait_for_selector(".draw-last")
    pg.click("text=Draw next nation")
    shot(pg, "00-draw-live", False)
    pg.click("text=Complete the draw"); pg.wait_for_selector(".dg-slot select")
    moved = pg.locator(".dg").nth(0).locator(".dg-slot").nth(1).locator(".team-link").inner_text()
    pg.locator(".dg").nth(0).locator(".dg-slot").nth(1).locator("select").select_option("1")
    pg.wait_for_timeout(200)
    assert moved in pg.locator(".dg").nth(1).inner_text(), "moved nation is in the other group"
    shot(pg, "00b-draw-done")
    pg.click(".tabs >> text=Format"); pg.wait_for_selector("#fm-ko")
    shot(pg, "00c-format", False)
    # Nations League: draw the pools, redraw, and draw again
    go(pg, "c-2021-NL"); pg.click(".tabs >> text=Draw")
    pg.click("text=Prepare the draw") if pg.locator("text=Prepare the draw").count() else None
    pg.click("text=Draw the pools"); pg.wait_for_selector(".pool-weeks")
    pg.click(".card >> text=Redraw"); pg.wait_for_selector("text=Draw the pools")
    pg.click("text=Draw the pools"); pg.wait_for_selector(".pool-weeks")
    pg.click(".tabs >> text=Matches"); pg.wait_for_selector(".mr")
    assert pg.locator(".mr").count() == 66, "NL fixtures after a redraw"
    # Play the first match day from the masthead clock, then enter a line score
    pg.click(".clock >> text=Day ▸")
    go(pg, "matches"); pg.wait_for_selector(".mr")
    shot(pg, "02-matches", False)
    assert pg.locator(".mr .mr-rec").count() >= 2, "event records shown in the Match Centre"
    pg.locator(".mr button:text-is('Report')").first.click(); pg.wait_for_selector("dialog .h2h-rec")
    assert "all-time" in pg.inner_text("dialog .h2h-rec").lower(), "head-to-head record in the report"
    shot(pg, "02b-report-h2h")
    h1 = pg.evaluate("document.getElementById('modal').getBoundingClientRect().height")
    pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
    pg.locator(".mr button:text-is('Report')").nth(3).click(); pg.wait_for_selector("dialog .h2h-rec")
    h2 = pg.evaluate("document.getElementById('modal').getBoundingClientRect().height")
    assert abs(h1 - h2) < 2, f"report keeps one size ({h1} vs {h2})"
    assert pg.evaluate("getComputedStyle(document.querySelector('#modal .modal-body')).overflowY") == "auto", "report body scrolls"
    pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
    pg.locator(".mr .mr-rec").first.click(); pg.wait_for_selector(".tabs button.active")
    assert pg.inner_text(".tabs button.active").upper() in ("TABLE", "GROUPS"), "record opens the standings"
    go(pg, "matches")
    # The event badge opens that event's table
    pg.locator(".mr .ev-link").first.click(); pg.wait_for_selector(".tabs button.active")
    assert pg.url.split("#")[1].startswith("c-2021-"), "badge opens the event"
    assert pg.inner_text(".tabs button.active").upper() in ("TABLE", "GROUPS"), "lands on the table: " + pg.inner_text(".tabs button.active")
    go(pg, "matches")
    pg.click(".clock >> text=Day ▸")
    go(pg, "matches")
    assert pg.locator(".mr:has(.mr-score.pending)").count() == 0, "shows the day just played"
    pg.click("[aria-label='Next match day']")
    # Simming one game keeps the page where it is
    pg.locator(".mr:has(.mr-score.pending)").nth(3).scroll_into_view_if_needed()
    pg.evaluate("window.scrollTo(0, 400)")
    before = pg.evaluate("window.scrollY")
    pg.locator(".mr:has(.mr-score.pending) >> text=Sim").nth(3).click()
    pg.wait_for_timeout(200)
    after = pg.evaluate("window.scrollY")
    assert abs(after - before) < 5, f"page stayed put after a sim ({before} -> {after})"
    # Finishing every game on the day keeps the Match Centre on that day
    shown = pg.inner_text(".card-head h2")
    while pg.locator(".mr:has(.mr-score.pending) >> text=Sim").count():
        pg.locator(".mr:has(.mr-score.pending) >> text=Sim").first.click(); pg.wait_for_timeout(50)
    assert pg.inner_text(".card-head h2") == shown, "stays on the finished day"
    pg.click("[aria-label='Next match day']")
    assert pg.inner_text(".card-head h2") != shown, "arrow moves to the next day"
    pg.locator(".mr:has(.mr-score.pending)").first.click()
    pg.wait_for_selector("dialog[open] [data-ls]")
    # Tab goes down and up the innings: away 1st, home 1st, away 2nd...
    away, home = [0, 1, 0, 0, 2, 0, 0], [0, 0, 0, 1, 0, 0, 1]
    pg.click('dialog [data-ls="away"][data-i="0"]')
    for i in range(7):
        pg.keyboard.type(str(away[i])); pg.keyboard.press("Tab")
        pg.keyboard.type(str(home[i])); pg.keyboard.press("Tab")
    assert pg.evaluate("document.activeElement.id") == "r-away", "after the 7th inning Tab goes to the runs"
    pg.keyboard.press("Shift+Tab")
    assert pg.evaluate("document.activeElement.dataset.ls + document.activeElement.dataset.i") == "home6", "Shift+Tab goes back up"
    for side, runs in (("away", away), ("home", home)):
        for i, r in enumerate(runs):
            assert pg.input_value(f'dialog [data-ls="{side}"][data-i="{i}"]') == str(r), f"{side} {i}"
    assert pg.input_value("#r-away") == "3" and pg.input_value("#r-home") == "2", "runs add up from the innings"
    assert pg.input_value("#h-home") != "" and pg.input_value("#e-away") != "", "hits and errors fill in from the score"
    pg.fill("#h-away", "7")
    # Adding an inning keeps what's been typed
    pg.click("dialog [data-act=add-inning]")
    assert pg.input_value('dialog [data-ls="away"][data-i="4"]') == "2" and pg.input_value("#h-away") == "7" and pg.input_value("#r-away") == "3", "extra inning keeps the entries"
    assert pg.locator('dialog [data-ls="away"]').count() == 8
    shot(pg, "03-entry", False)
    pg.click("dialog button:text-is(\"Save result\")")
    pg.wait_for_selector("dialog[open] table.ls .tot")
    assert pg.locator("dialog .rp-big").inner_text().replace("\n", "").startswith("3"), "line score total"
    shot(pg, "04-report", False)
    pg.click("dialog button:text-is(\"Done\")")
    # Manage a nation: the season sim stops at its match
    go(pg, "nation-CAN"); pg.click("text=☆ Manage this nation")
    season(pg, "dialog[open] .rp-side")
    assert "Canada" in pg.locator("dialog").inner_text(), "paused at managed match"
    pg.click("dialog button:text-is(\"Simulate it\")"); pg.click("dialog button:text-is(\"Done\")")
    go(pg, "nation-CAN"); pg.click("text=★ You manage this nation")
    season(pg, ".clock >> text=Begin 2022")
    assert HOSTS_SEEN, "asked to choose a championship host before qualifying"
    # Youth: rankings, the nation's youth tab, the U-18 World Cup
    go(pg, "ranking"); pg.click("[data-act=rank-age][data-age=U18]"); pg.wait_for_selector("h1 >> text=U-18")
    assert pg.locator("table.wr tbody tr").count() > 50, "U-18 ranking"
    shot(pg, "20b-ranking-u18")
    pg.click("[data-act=rank-age][data-age='']"); pg.wait_for_selector("h1 >> text=WFF World Ranking")
    go(pg, "nation-JPN-youth"); pg.wait_for_selector("text=Incoming talent")
    assert pg.locator("text=U-18 team").count() and pg.locator("text=U-15 team").count()
    shot(pg, "20c-nation-youth")
    go(pg, "c-2021-U18WC"); pg.wait_for_selector(".champion")
    go(pg, "family-u18wc"); pg.wait_for_selector("text=Roll of honour")
    go(pg, "matches"); assert pg.locator("[data-act=filter][data-f=youth]").count() == 1, "Youth filter in the Match Centre"
    title, pick = HOSTS_SEEN[0]
    yr, cf = title.split()[3], title.split()[4]
    go(pg, f"c-{yr}-CF-{ {'PAFC':'PA','EFU':'EU','AOFC':'AO','AFFC':'AF'}[cf] }")
    assert pick in pg.inner_text(".fb-main"), f"the chosen host ({pick}) hosts the championship"
    for name, h in [("05-overview-done", "home"), ("06-competitions", "competitions"), ("07-hub-nl", "c-2021-NL"),
                    ("08-ranking", "ranking"), ("09-members", "members"), ("10-nation", "nation-USA"),
                    ("11-nation-record", "nation-USA-record"), ("12-nation-h2h", "nation-USA-h2h"), ("13-confeds", "confeds"),
                    ("14-confed", "confed-EU"), ("15-honours", "honours"), ("16-records", "records"), ("17-office", "office"),
                    ("18-family", "family-confed"), ("18b-lcq", "c-2021-LCQ"), ("18c-quals", "competitions"), ("19-nation-edit", "nation-TPE-edit"), ("20-nation-matches", "nation-JPN-matches")]:
        go(pg, h)
        shot(pg, name)
    # Competition hub tabs
    go(pg, "c-2021-CF-PA")
    for t in ["Groups", "Knockout", "Qualification", "Matches"]:
        pg.click(f".tabs >> text={t}")
        assert "Something went wrong" not in pg.inner_text("#app"), t
    shot(pg, "21-hub-pafc-matches", False)
    pg.click(".tabs >> text=Knockout")
    assert pg.locator(".track-title").count() == 2, "5th-8th and consolation brackets shown"
    shot(pg, "22-hub-pafc-ko")
    # Nations League table marks the relegation place; knockout shows group places
    go(pg, "c-2021-NL"); pg.click(".tabs >> text=Table")
    assert pg.locator("tr.releg").count() == 1, "relegation row"
    go(pg, "c-2021-CUP-EU-B"); pg.click(".tabs >> text=Table")
    assert pg.locator("tr.promo").count() == 1 and pg.locator("tr.releg").count() >= 1, "promotion and relegation rows"
    shot(pg, "16b-cup-table")
    go(pg, "c-2021-CC"); pg.click(".tabs >> text=Qualification"); assert "Division A" in pg.inner_text("#app")
    go(pg, "c-2021-CUP-PA-A"); pg.click(".tabs >> text=Table")
    assert pg.locator("section.card h2 >> text=Group B").count() >= 1, "two-group division shows both groups"
    assert pg.locator("tr.releg").count() == 2 and pg.locator(".badge.promo").count() >= 2, "knockout places and one relegation per group"
    shot(pg, "16c-cup-two-groups")
    go(pg, "c-2021-CF-PA"); pg.click(".tabs >> text=Knockout")
    tags = pg.locator(".bracket").first.locator(".seed").all_inner_texts()
    assert tags and all(t[0] in "ABCD" and t[1:].isdigit() for t in tags[:8]), f"group-place tags: {tags[:8]}"
    # Win chances on an unplayed match
    go(pg, "office-qualifying"); pg.wait_for_selector("[data-cq]")
    shot(pg, "17b-office-quals")
    go(pg, "office-cups"); pg.wait_for_selector("[data-cuprule]")
    pg.fill('[data-cuprule="size"][data-cupcf="AF"]', "4"); pg.fill('[data-cuprule="up"][data-cupcf="PA"]', "2")
    pg.click("[data-act=save-cups]"); pg.wait_for_selector(".toast >> text=next season")
    assert pg.locator('[data-cuprule="size"][data-cupcf="AF"]').input_value() == "4" and pg.locator('[data-cuprule="up"][data-cupcf="PA"]').input_value() == "2"
    # Member search and table view
    # Admit a nation from the preset list
    go(pg, "members"); pg.click("[data-act=admit-open]"); pg.wait_for_selector("#ad-pick")
    pg.select_option("#ad-pick", "JAM"); pg.wait_for_selector(".admit-flag img")
    pg.click("[data-act=admit-world]"); pg.wait_for_selector(".toast >> text=Jamaica admitted")
    shot(pg, "17c-admit")
    go(pg, "nation-JAM"); assert "Jamaica" in pg.inner_text("#app")
    assert pg.locator(".flag").first.get_attribute("src").startswith("data:image/webp"), "real flag for an admitted nation"
    go(pg, "ranking"); assert pg.locator("tr.unranked").count() == 1 and "0 of 5 games" in pg.inner_text("tr.unranked"), "new member listed as unranked"
    shot(pg, "17d-ranking-unranked")
    go(pg, "members"); pg.fill("#member-search", "ital"); pg.wait_for_timeout(400)
    assert pg.locator(".member").count() == 1, "search filters members"
    pg.click(".seg >> text=Table")
    # Ranking release picker
    go(pg, "ranking"); pg.select_option("select[data-act-change=release]", index=3)
    # Next season: World Cup
    pg.click(".clock >> text=Begin 2022")
    pg.wait_for_selector(".feature >> text=2022 WFF Nations League")
    assert "World Cup 2022" in pg.inner_text("#app"), "road to the World Cup shown"
    shot(pg, "23-overview-2022", False)
    go(pg, "c-2021-CQ-AO"); pg.click(".tabs >> text=Playoffs"); pg.wait_for_selector(".series")
    assert pg.locator(".series .sg").count() >= 2, "series games listed"
    shot(pg, "19c-playoffs")
    # Confederation Cup histories: an index, then one page per confederation
    go(pg, "family-confedcup"); pg.wait_for_selector(".fam-grid .fam")
    assert pg.locator(".fam-grid .fam").count() == 4
    pg.locator(".fam-grid .fam").first.click(); pg.wait_for_selector("text=Season by season")
    t = pg.inner_text("#app").lower()
    assert "division a champions" in t and "all-time table" in t, "cup history page"
    shot(pg, "19e-cup-history")
    # Confederation championship histories: an index, then one page per confederation
    go(pg, "family-confed"); pg.wait_for_selector(".fam-grid .fam")
    assert pg.locator(".fam-grid .fam").count() == 4
    pg.locator(".fam-grid .fam").first.click(); pg.wait_for_selector("text=All-time table")
    t = pg.inner_text("#app")
    assert "Single-game records" in t and "Most titles" in t.title() or "MOST TITLES" in t, "records on the history page"
    shot(pg, "19d-confed-history")
    go(pg, "c-2022-CQ-EU"); pg.click(".tabs >> text=Qualification")
    assert "2021 EFU Championship" in pg.inner_text("#app"), "automatic places from the last championship"
    shot(pg, "19b-cq-direct")
    # Change the World Cup format before its draw: 2 groups of 8, top 4 to semifinals
    go(pg, "c-2022-WC"); pg.click(".tabs >> text=Format")
    pg.select_option("#fm-groups", "2"); pg.select_option("#fm-ko", "4"); pg.click("text=Save format")
    pg.wait_for_selector(".pots")
    assert pg.locator(".pot").count() == 8, "8 pots of 2 for 2 groups"
    pg.click("text=Complete the draw"); pg.wait_for_selector(".draw-groups")
    go(pg, "home")
    season(pg, ".clock >> text=Begin 2023")
    go(pg, "c-2022-WC"); pg.wait_for_selector(".champion")
    shot(pg, "24-worldcup")
    pg.click(".tabs >> text=Knockout"); shot(pg, "25-worldcup-ko", False)
    # Youth championship: field from its spring qualifiers, places at next year's U-18 World Cup (not the Olympics)
    go(pg, "c-2022-U18CF-PA"); t = pg.inner_text("#app")
    assert "Olympics" not in t and "U18WC" not in t, "youth championship names no Olympics"
    pg.click(".tabs >> text=Qualification"); pg.wait_for_selector("text=How the field is made")
    assert "Qualification for the 2023 U-18 World Cup" in pg.inner_text("#app")
    shot(pg, "25b-youth-confed-qual")
    # One history page per confederation for each youth event
    go(pg, "family-u18conf"); pg.click("a.fam[href='#family-u18conf-PA']"); pg.wait_for_selector("h1 >> text=PAFC U-18 Championship")
    assert "Roll of honour" in pg.inner_text("#app") and "2022" in pg.inner_text("#app")
    assert pg.locator("a.chip[href='#family-u18conf-EU']").count() == 1, "links to the other confederations"
    shot(pg, "25c-youth-confed-history")
    go(pg, "c-2022-U15CF-EU"); assert pg.locator(".fb-kicker a[href='#family-u15conf-EU']").count() == 1, "championship links to its own history"
    go(pg, "family-u18confqual-PA"); pg.wait_for_selector("h1 >> text=PAFC U-18 Qualifiers")
    go(pg, "c-2022-U18CQ-PA"); assert "PAFC U-18 Championship" in pg.inner_text("#app"), "youth qualifier names its championship"
    pg.click(".clock >> text=Begin 2023")
    go(pg, "home"); shot(pg, "26-overview-2023", False)
    go(pg, "matches"); pg.click("text=+ Arrange a friendly"); pg.wait_for_selector("#fr-away"); pg.click("dialog >> text=Arrange friendly")
    # Mobile
    m = b.new_page(viewport={"width": 390, "height": 844})
    m.on("pageerror", lambda e: errors.append(str(e)))
    for h in ["matches", "nation-JPN", "ranking", "home"]:
        m.goto(URL + "#" + h); m.wait_for_selector("#app > *")
        sw = m.evaluate("document.documentElement.scrollWidth")
        assert sw <= 392, f"no sideways scroll on phones ({h}: {sw})"
    m.goto(URL + "#matches"); m.wait_for_selector(".page-head"); m.screenshot(path=f"{OUT}/27-mobile-matches.png")
    m.goto(URL + "#nation-JPN"); m.wait_for_selector(".profile"); m.screenshot(path=f"{OUT}/28-mobile-nation.png")
    b.close()
srv.shutdown()
print("errors:", errors)
if errors:
    sys.exit(1)
print("UI test passed")
