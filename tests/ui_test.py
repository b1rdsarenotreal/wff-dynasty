"""UI smoke test: serves the app, walks every page, enters a line score,
sims through a season and into the next, and fails on any page error.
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

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 1400, "height": 950})
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("console", lambda m: m.type == "error" and "fonts.g" not in m.text and "Failed to load resource" not in m.text and errors.append(m.text))
    pg.goto(URL)
    pg.wait_for_selector(".kpis")
    shot(pg, "01-home", False)
    # Sim the first day, then enter a line score in the box score dialog
    pg.click("text=Sim next day")
    pg.goto(URL + "#schedule"); pg.wait_for_selector(".gc")
    shot(pg, "02-schedule", False)
    pg.locator("article.gc:not(.won-away):not(.won-home)").first.click()
    pg.wait_for_selector("dialog[open] [data-ls]")
    for side, runs in (("away", [0, 1, 0, 0, 2, 0, 0]), ("home", [0, 0, 0, 1, 0, 0, 1])):
        for i, r in enumerate(runs):
            pg.fill(f'dialog [data-ls="{side}"][data-i="{i}"]', str(r))
    pg.fill("#h-away", "7"); pg.fill("#h-home", "5")
    shot(pg, "03-entry", False)
    pg.click("dialog >> text=Save result")
    pg.wait_for_selector("dialog[open] table.ls .tot")
    assert pg.locator("dialog .box-big").inner_text().replace("\n", "").startswith("3"), "line score total"
    shot(pg, "04-boxscore", False)
    pg.click("dialog >> text=Done")
    # Manage a nation, sim the year (stops at its game), then finish
    pg.goto(URL + "#nation-CAN"); pg.wait_for_selector(".hero")
    pg.click("text=☆ Manage")
    pg.goto(URL + "#home"); pg.click("text=Sim to end of 2021")
    pg.wait_for_selector("dialog[open]")
    assert "Canada" in pg.locator("dialog").inner_text(), "paused at managed game"
    pg.click("dialog >> text=Simulate it"); pg.click("dialog >> text=Done")
    pg.goto(URL + "#nation-CAN"); pg.click("text=★ Managed")
    pg.goto(URL + "#home"); pg.click("text=Sim to end of 2021")
    pg.wait_for_selector("button:has-text(\"Advance to 2022\")")
    for name, h in [("05-standings", "standings"), ("06-rankings", "rankings"), ("07-event-nl", "event-2021-NL"),
                    ("08-event-pafc", "event-2021-CF-PA"), ("09-nations", "nations"), ("10-nation", "nation-USA"),
                    ("11-nation-history", "nation-USA-history"), ("12-nation-h2h", "nation-USA-h2h"), ("13-confeds", "confeds"),
                    ("14-confed", "confed-EU"), ("15-history", "history"), ("16-records", "records"), ("17-settings", "settings"),
                    ("18-nation-edit", "nation-JPN-edit")]:
        pg.goto(URL + "#" + h); pg.wait_for_selector("#app > *")
        assert "Something went wrong" not in pg.inner_text("#app"), h
        shot(pg, name)
    pg.goto(URL + "#home"); pg.click("button:has-text(\"Advance to 2022\")")
    pg.wait_for_selector("text=2022 Season")
    pg.click("text=Sim to end of 2022")
    pg.goto(URL + "#event-2022-WC"); pg.wait_for_selector(".champ-banner")
    shot(pg, "19-worldcup")
    pg.goto(URL + "#home"); shot(pg, "20-home-2022")
    # Friendly form
    pg.click("button:has-text(\"Advance to 2023\")"); pg.goto(URL + "#schedule"); pg.click("text=+ Friendly")
    pg.wait_for_selector("#fr-away"); pg.click("text=Add friendly")
    # Mobile
    m = b.new_page(viewport={"width": 390, "height": 844})
    m.on("pageerror", lambda e: errors.append(str(e)))
    m.goto(URL + "#schedule"); m.wait_for_selector(".page-head")
    sw = m.evaluate("document.documentElement.scrollWidth")
    m.screenshot(path=f"{OUT}/21-mobile.png")
    m.goto(URL + "#nation-JPN"); m.wait_for_selector(".hero"); m.screenshot(path=f"{OUT}/22-mobile-nation.png", full_page=False)
    print("mobile scrollWidth", sw)
    assert sw <= 392, "no sideways scroll on phones"
    b.close()
srv.shutdown()
print("errors:", errors)
if errors:
    sys.exit(1)
print("UI test passed")
