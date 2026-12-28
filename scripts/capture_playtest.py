#!/usr/bin/env python3
"""Fast deterministic Playwright screenshot capture serving dist/ directly via Python http.server."""

from __future__ import annotations

import functools
import http.server
import json
import socketserver
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
OUT_DIR = ROOT / "docs" / "screenshots"
OUT_DIR.mkdir(parents=True, exist_ok=True)


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def start_server() -> tuple[socketserver.TCPServer, int]:
    handler = functools.partial(QuietHandler, directory=str(DIST))
    httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd, port


def main() -> int:
    httpd, port = start_server()
    url = f"http://127.0.0.1:{port}"
    errors: list[str] = []
    failed_reqs: list[str] = []
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            ctx = browser.new_context(viewport={"width": 1280, "height": 720})
            page = ctx.new_page()
            page.on("pageerror", lambda e: errors.append(f"PAGEERROR: {e}"))
            page.on(
                "console",
                lambda msg: errors.append(f"CONSOLE[{msg.type}]: {msg.text}") if msg.type == "error" else None,
            )
            page.on(
                "response",
                lambda res: failed_reqs.append(f"{res.status} {res.url}") if res.status >= 400 else None,
            )

            # Abort external fonts so capture never stalls offline
            page.route("https://fonts.googleapis.com/**", lambda r: r.abort())
            page.route("https://fonts.gstatic.com/**", lambda r: r.abort())

            print(f"Loading {url} ...")
            page.goto(url, wait_until="domcontentloaded", timeout=15000)
            page.wait_for_timeout(1200)
            page.screenshot(path=str(OUT_DIR / "01_title.png"))
            print("Saved 01_title.png")

            page.locator("#btn-new-game, #btn-continue").first.click()
            page.wait_for_timeout(2400)
            page.screenshot(path=str(OUT_DIR / "02_world_start.png"))
            print("Saved 02_world_start.png")

            # Move right + attack + move up
            page.keyboard.down("d")
            page.wait_for_timeout(900)
            page.keyboard.up("d")
            page.keyboard.press("Space")
            page.wait_for_timeout(180)
            page.keyboard.down("w")
            page.wait_for_timeout(700)
            page.keyboard.up("w")
            page.wait_for_timeout(300)
            page.screenshot(path=str(OUT_DIR / "03_world_action.png"))
            print("Saved 03_world_action.png")

            # Open Quest Journal
            page.keyboard.press("q")
            page.wait_for_timeout(450)
            page.screenshot(path=str(OUT_DIR / "04_quests_modal.png"))
            page.keyboard.press("q")
            page.wait_for_timeout(250)
            print("Saved 04_quests_modal.png")

            # Open Settings -> Preview Finale
            page.keyboard.press("Escape")
            page.wait_for_timeout(350)
            page.locator("#btn-preview-finale").click()
            page.wait_for_timeout(1700)
            page.screenshot(path=str(OUT_DIR / "05_ending.png"))
            print("Saved 05_ending.png")

            # Mobile viewport check (Telegram WebView)
            mctx = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
            mpage = mctx.new_page()
            mpage.route("https://fonts.googleapis.com/**", lambda r: r.abort())
            mpage.route("https://fonts.gstatic.com/**", lambda r: r.abort())
            mpage.on("pageerror", lambda e: errors.append(f"MOBILE_PAGEERROR: {e}"))
            mpage.goto(url, wait_until="domcontentloaded", timeout=15000)
            mpage.wait_for_timeout(900)
            mpage.locator("#btn-new-game, #btn-continue").first.click()
            mpage.wait_for_timeout(2200)
            mpage.screenshot(path=str(OUT_DIR / "06_mobile_world.png"))
            print("Saved 06_mobile_world.png")
            mctx.close()

            # Wide / zoomed-out viewport check (like user's 70% zoom browser window!)
            wctx = browser.new_context(viewport={"width": 1680, "height": 760})
            wpage = wctx.new_page()
            wpage.route("https://fonts.googleapis.com/**", lambda r: r.abort())
            wpage.route("https://fonts.gstatic.com/**", lambda r: r.abort())
            wpage.goto(url, wait_until="domcontentloaded", timeout=15000)
            wpage.wait_for_timeout(700)
            wpage.locator("#btn-new-game, #btn-continue").first.click()
            wpage.wait_for_timeout(2000)
            wpage.screenshot(path=str(OUT_DIR / "07_ultrawide_world.png"))
            print("Saved 07_ultrawide_world.png")
            wctx.close()

            browser.close()
    finally:
        httpd.shutdown()

    (OUT_DIR / "report.json").write_text(json.dumps({"errors": errors, "failed_requests": failed_reqs}, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"DONE. Errors={len(errors)}, Failed={len(failed_reqs)}")
    for e in errors[:10]:
        print(" ", e)
    for f in failed_reqs[:10]:
        print(" ", f)
    return 0


if __name__ == "__main__":
    sys.exit(main())
