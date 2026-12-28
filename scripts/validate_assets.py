#!/usr/bin/env python3
"""Validate all generated game JSON data, wish uniqueness, audio path conventions,
and sprite PNG transparency (RGBA with clean alpha channels).
"""

from __future__ import annotations

import json
import sys
from collections import Counter
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "public" / "data"
ASSETS_DIR = ROOT / "public" / "assets"

ERRORS: list[str] = []
WARNINGS: list[str] = []


def check(cond: bool, msg: str) -> None:
    if not cond:
        ERRORS.append(msg)


def load_json(name: str):
    path = DATA_DIR / name
    if not path.exists():
        ERRORS.append(f"Missing required data file: {path}")
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:
        ERRORS.append(f"Invalid JSON in {name}: {exc}")
        return None


def validate_wishes() -> None:
    data = load_json("wishes.json")
    if data is None:
        return
    wishes = data.get("wishes", data) if isinstance(data, dict) else data
    check(isinstance(wishes, list), "wishes.json must contain a list of wishes")
    if not isinstance(wishes, list):
        return

    check(len(wishes) >= 200, f"Expected >= 200 wishes, found {len(wishes)}")
    ids = [w.get("id") for w in wishes]
    texts = [str(w.get("text", "")).strip() for w in wishes]
    check(len(ids) == len(set(ids)), f"Duplicate wish IDs detected: {len(ids) - len(set(ids))}")
    check(len(texts) == len(set(texts)), f"Duplicate wish texts detected: {len(texts) - len(set(texts))}")

    cats = Counter(w.get("category") for w in wishes)
    rarities = Counter(w.get("rarity") for w in wishes)
    for w in wishes:
        audio = str(w.get("audio", ""))
        check(audio.startswith("/audio/voice/wishes/"), f"Bad wish audio path for {w.get('id')}: {audio}")
        check(bool(w.get("text")), f"Empty wish text for {w.get('id')}")

    print(f"[wishes.json] total={len(wishes)}")
    print(f"  categories={dict(cats)}")
    print(f"  rarities={dict(rarities)}")


def validate_enemies_and_items() -> tuple[set[str], set[str]]:
    enemies_data = load_json("enemies.json")
    items_data = load_json("items.json")
    enemy_ids: set[str] = set()
    item_ids: set[str] = set()

    if isinstance(items_data, dict):
        items = items_data.get("items", [])
        item_ids = {i["id"] for i in items if "id" in i}
        check(len(item_ids) == len(items), "Duplicate item IDs in items.json")
        for core in ("gift", "star", "crystal", "coffee", "debug_hammer", "anti_stress", "ssd", "stack_overflow_book", "golden_keyboard"):
            check(core in item_ids, f"Missing core item '{core}' in items.json")
        print(f"[items.json] total={len(items)}")

    if isinstance(enemies_data, dict):
        normals = enemies_data.get("enemies", [])
        elites = enemies_data.get("elites", [])
        bosses = enemies_data.get("bosses", [])
        all_e = normals + elites + bosses
        enemy_ids = {e["id"] for e in all_e if "id" in e}
        check(len(normals) >= 20, f"Expected >= 20 normal enemies, found {len(normals)}")
        check(len(elites) >= 5, f"Expected >= 5 elites, found {len(elites)}")
        check(len(bosses) >= 3, f"Expected >= 3 bosses, found {len(bosses)}")
        check(len(enemy_ids) == len(all_e), "Duplicate enemy IDs in enemies.json")
        check(any(b.get("id") == "session" for b in bosses), "Missing final boss 'session'")
        for e in all_e:
            for d in e.get("drops", []):
                iid = d.get("itemId")
                if item_ids and iid not in item_ids:
                    WARNINGS.append(f"Enemy '{e.get('id')}' references unknown drop itemId '{iid}'")
        print(f"[enemies.json] normal={len(normals)}, elites={len(elites)}, bosses={len(bosses)}")

    return enemy_ids, item_ids


def validate_world(enemy_ids: set[str], item_ids: set[str]) -> None:
    npcs = load_json("npcs.json")
    quests = load_json("quests.json")
    events = load_json("events.json")
    maps = load_json("maps.json")

    npc_ids: set[str] = set()
    if isinstance(npcs, dict):
        nlist = npcs.get("npcs", [])
        npc_ids = {n["id"] for n in nlist if "id" in n}
        check(len(nlist) >= 5, f"Expected >= 5 NPCs, found {len(nlist)}")
        print(f"[npcs.json] total={len(nlist)}")

    if isinstance(quests, dict):
        qlist = quests.get("quests", [])
        check(len(qlist) >= 5, f"Expected >= 5 quests, found {len(qlist)}")
        for q in qlist:
            giver = q.get("giverNpcId")
            if npc_ids and giver and giver not in npc_ids:
                WARNINGS.append(f"Quest '{q.get('id')}' references unknown giverNpcId '{giver}'")
        print(f"[quests.json] total={len(qlist)}")

    if isinstance(events, dict):
        elist = events.get("events", [])
        check("endingSequence" in events, "events.json missing 'endingSequence'")
        print(f"[events.json] total={len(elist)}, hasEnding={'endingSequence' in events}")

    if isinstance(maps, dict):
        zones = maps.get("world", {}).get("zones", [])
        check(len(zones) == 5, f"Expected 5 zones in maps.json, found {len(zones)}")
        for z in zones:
            vp = z.get("visualProfile", {})
            alb = str(vp.get("snowAlbedo", "")).upper()
            check(alb != "#FFFFFF" and alb != "", f"Zone '{z.get('id')}' snowAlbedo must not be pure #FFFFFF (got '{alb}')")
        print(f"[maps.json] zones={len(zones)}")


def validate_sprites() -> None:
    folders = ["characters", "enemies", "bosses", "npcs", "items", "props"]
    total = 0
    bad = 0
    for folder in folders:
        p = ASSETS_DIR / folder
        if not p.exists():
            continue
        for img_path in sorted(p.glob("*.png")):
            total += 1
            im = Image.open(img_path)
            if im.mode != "RGBA":
                ERRORS.append(f"Sprite not RGBA: {img_path} ({im.mode})")
                bad += 1
                continue
            arr = np.array(im)
            transparent_ratio = float(np.mean(arr[..., 3] == 0))
            if transparent_ratio < 0.15:
                ERRORS.append(f"Sprite lacks transparent background ({transparent_ratio*100:.1f}%): {img_path}")
                bad += 1
            if transparent_ratio > 0.995:
                ERRORS.append(f"Sprite appears almost empty ({transparent_ratio*100:.1f}% transparent): {img_path}")
                bad += 1
    print(f"[sprites] checked={total}, invalid={bad}")


def main() -> int:
    validate_wishes()
    enemy_ids, item_ids = validate_enemies_and_items()
    validate_world(enemy_ids, item_ids)
    validate_sprites()

    if WARNINGS:
        print("\nWARNINGS:")
        for w in WARNINGS:
            print(f"  - {w}")

    if ERRORS:
        print("\nERRORS:")
        for e in ERRORS:
            print(f"  - {e}")
        return 1

    print("\nALL VALIDATIONS PASSED.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
