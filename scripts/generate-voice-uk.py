#!/usr/bin/env python3
"""Generate REAL Ukrainian neural voice audio using edge-tts (uk-UA-OstapNeural / uk-UA-PolinaNeural)
as an immediate high-quality voiceover alongside scripts/generate-voice.py (Supertonic).

Saves .mp3 files mirroring the exact paths in public/data/*.json (replacing .wav -> .mp3).
AudioSystem.ts automatically prefers .wav (Supertonic) if present, else falls back to .mp3!

Usage:
  python scripts/generate-voice-uk.py --category story
  python scripts/generate-voice-uk.py --category npcs
  python scripts/generate-voice-uk.py --category wishes --limit 25
  python scripts/generate-voice-uk.py --all
"""

from __future__ import annotations

import argparse
import asyncio
import json
from pathlib import Path

import edge_tts

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "public" / "data"
PUBLIC_DIR = ROOT / "public"

VOICE_MALE = "uk-UA-OstapNeural"
VOICE_FEMALE = "uk-UA-PolinaNeural"

FEMALE_SPEAKERS = {
    "npc_hearth",
    "npc_student",
    "npc_mentor",
    "friend_warm",
    "warm_elder",
}


def mp3_path(audio_rel: str) -> Path:
    rel = audio_rel.lstrip("/")
    p = PUBLIC_DIR / rel
    return p.with_suffix(".mp3")


def collect_jobs(categories: set[str], limit: int) -> list[tuple[str, str, Path]]:
    jobs: list[tuple[str, str, Path]] = []

    if "all" in categories or "story" in categories:
        events = json.loads((DATA_DIR / "events.json").read_text(encoding="utf-8"))
        ending = events.get("endingSequence", {})
        if ending.get("audio"):
            stage_texts = [s.get("text", "") for s in ending.get("stages", []) if s.get("text")]
            full_greeting = stage_texts[-1] if stage_texts else "З Днем народження, Максиме!"
            jobs.append((full_greeting, VOICE_FEMALE, mp3_path(ending["audio"])))
        for s in ending.get("stages", []):
            if s.get("audio") and s.get("text"):
                jobs.append((s["text"], VOICE_MALE, mp3_path(s["audio"])))
        for ev in events.get("events", []):
            if ev.get("audio") and ev.get("text"):
                jobs.append((ev["text"], VOICE_MALE, mp3_path(ev["audio"])))
        quests = json.loads((DATA_DIR / "quests.json").read_text(encoding="utf-8")).get("quests", [])
        for q in quests:
            if q.get("startAudio") and q.get("startText"):
                jobs.append((q["startText"], VOICE_MALE, mp3_path(q["startAudio"])))
            if q.get("completeAudio") and q.get("completeText"):
                jobs.append((q["completeText"], VOICE_FEMALE, mp3_path(q["completeAudio"])))

    if "all" in categories or "npcs" in categories:
        npcs = json.loads((DATA_DIR / "npcs.json").read_text(encoding="utf-8")).get("npcs", [])
        for n in npcs:
            voice = VOICE_FEMALE if n.get("id") in FEMALE_SPEAKERS else VOICE_MALE
            for d in n.get("dialogues", []):
                if d.get("audio") and d.get("text"):
                    jobs.append((d["text"], voice, mp3_path(d["audio"])))

    if "all" in categories or "wishes" in categories:
        wishes = json.loads((DATA_DIR / "wishes.json").read_text(encoding="utf-8")).get("wishes", [])
        for idx, w in enumerate(wishes):
            if w.get("audio") and w.get("text"):
                # Alternate warm female/male voices, prioritizing heartfelt female for peace/health/family
                if w.get("category") in ("peace_health_family", "family_harmony", "love"):
                    voice = VOICE_FEMALE
                else:
                    voice = VOICE_MALE if idx % 2 == 0 else VOICE_FEMALE
                jobs.append((w["text"], voice, mp3_path(w["audio"])))

    if limit > 0:
        jobs = jobs[:limit]
    return jobs


async def synth_batch(jobs: list[tuple[str, str, Path]], concurrency: int = 4, skip_existing: bool = True) -> int:
    sem = asyncio.Semaphore(concurrency)
    done = 0

    async def worker(text: str, voice: str, out: Path) -> None:
        nonlocal done
        if skip_existing and out.exists() and out.stat().st_size > 200:
            return
        out.parent.mkdir(parents=True, exist_ok=True)
        async with sem:
            rate = "-4%" if voice == VOICE_FEMALE else "+0%"
            comm = edge_tts.Communicate(text=text, voice=voice, rate=rate)
            await comm.save(str(out))
            done += 1

    await asyncio.gather(*(worker(t, v, o) for t, v, o in jobs))
    return done


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--category", choices=["story", "npcs", "wishes", "all"], default="story")
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--concurrency", type=int, default=4)
    args = parser.parse_args()

    cats = {"all"} if args.category == "all" else {args.category}
    jobs = collect_jobs(cats, args.limit)
    print(f"Synthesizing {len(jobs)} Ukrainian voice lines via edge-tts...")
    generated = asyncio.run(synth_batch(jobs, concurrency=args.concurrency))
    print(f"Generated {generated} new MP3 voice files.")


if __name__ == "__main__":
    main()
