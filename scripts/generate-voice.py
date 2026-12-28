#!/usr/bin/env python3
"""Supertonic-3 ONNX TTS batch generator with Ukrainian pronunciation polish,
gentle ear-friendly loudness normalization, and available.json manifest generation.
"""

from __future__ import annotations

import argparse
import gc
import json
import re
import time
import unicodedata
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable, List

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "public" / "data"
PUBLIC_DIR = ROOT / "public"
VOICE_DIR = PUBLIC_DIR / "audio" / "voice"

NPC_VOICES: dict[str, tuple[str, float]] = {
    "npc_guide": ("M2", 0.96),     # Степан — calm warm mentor
    "npc_hearth": ("F1", 0.93),    # Бабуся Одарка — gentle warm elder
    "npc_sysadmin": ("M3", 1.0),   # Олег — friendly conversational
    "npc_student": ("F2", 0.99),   # Аліна — clear warm student leader
    "npc_gamer": ("M4", 1.02),     # Тарас — cheerful friendly gamer
    "npc_mentor": ("F5", 1.0),     # Софія — upbeat hackathon lead
    "npc_birthday": ("F3", 0.97),  # Гість Свята — celebratory warm
}

WISH_CATEGORY_VOICES: dict[str, list[tuple[str, float]]] = {
    "peace_health_family": [("F1", 0.94), ("M2", 0.95), ("F4", 0.95), ("M3", 0.96)],
    "family_harmony": [("F1", 0.95), ("M3", 0.97), ("F2", 0.97)],
    "love": [("F2", 0.95), ("F1", 0.94), ("M3", 0.96)],
    "university": [("F3", 0.99), ("M1", 0.99), ("F2", 0.98)],
    "competitions": [("F5", 1.01), ("M4", 1.02), ("M5", 1.0)],
    "programming": [("M1", 1.0), ("M5", 0.99), ("F3", 0.99)],
    "sysadmin": [("M5", 0.99), ("M3", 0.99), ("M2", 0.97)],
    "gaming": [("M4", 1.03), ("F5", 1.01), ("M1", 1.0)],
    "personal_birthday": [("F1", 0.94), ("M2", 0.95), ("F3", 0.97), ("M3", 0.97)],
}

# Phonetic replacements for crystal-clear Ukrainian TTS pronunciation (avoids awkward English reads)
UK_PHONETIC_MAP: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\bFPS\b", re.I), "еф-пе-ес"),
    (re.compile(r"\bSSD\b", re.I), "ес-ес-ді"),
    (re.compile(r"\bNVMe\b", re.I), "ен-ве-ем-є"),
    (re.compile(r"\bDNS\b", re.I), "ді-ен-ес"),
    (re.compile(r"\bSSH\b", re.I), "ес-ес-аш"),
    (re.compile(r"\bLAN\b", re.I), "лан"),
    (re.compile(r"\bWi-?Fi\b", re.I), "вай-фай"),
    (re.compile(r"\bGit\b", re.I), "Гіт"),
    (re.compile(r"\bLinux\b", re.I), "Лінукс"),
    (re.compile(r"\bDocker\b", re.I), "Докер"),
    (re.compile(r"\bStack Overflow\b", re.I), "Стек Оверфлоу"),
    (re.compile(r"\bDebug Hammer\b", re.I), "Дебаг-Молот"),
    (re.compile(r"\bCode Review\b", re.I), "код-рев'ю"),
    (re.compile(r"\bMerge Conflict\b", re.I), "мердж-конфлікт"),
    (re.compile(r"\bCritical Bug\b", re.I), "критичний баг"),
    (re.compile(r"\bRoot-ключ\b", re.I), "рут-ключ"),
    (re.compile(r"\bSession\b", re.I), "Сесія"),
    (re.compile(r"\bDeadline\b", re.I), "дедлайн"),
    (re.compile(r"\bProcrastination\b", re.I), "прокрастинація"),
    (re.compile(r"\bBug\b", re.I), "баг"),
    (re.compile(r"\bPR\b"), "пі-ар"),
    (re.compile(r"\bCI/CD\b", re.I), "сі-ай сі-ді"),
    (re.compile(r"\bAPI\b", re.I), "ей-пі-ай"),
    (re.compile(r"\b99[.,]99%\b"), "дев'яносто дев'ять і дев'яносто дев'ять сотих відсотка"),
    (re.compile(r"\bXP\b"), "досвіду"),
    (re.compile(r"\bNPC\b"), "персонаж"),
    (re.compile(r"['’]"), "’"),
]

DECORATIVE_RE = re.compile(
    r"[\u25a0-\u25ff\u2600-\u26ff\u2700-\u27bf\u200b-\u200d\ufeff\u2022\u2023\u2043\u25e6\U0001f300-\U0001faff]+"
)


def polish_ukrainian_text(text: str) -> str:
    """Clean symbols, normalize IT jargon phonetics, and ensure natural gentle pauses."""
    text = text.replace("…", "...").replace("\u00a0", " ")
    text = DECORATIVE_RE.sub("", text)
    text = "".join(c for c in text if unicodedata.category(c) not in ("So", "Sk", "Cc", "Cf"))
    for pat, repl in UK_PHONETIC_MAP:
        text = pat.sub(repl, text)
    # Add natural micro-pause after addressing Максим when missing comma
    text = re.sub(r"\s+", " ", text).strip()
    return text


def normalize_gentle_audio(wav: np.ndarray, target_rms: float = 0.068, max_peak: float = 0.56) -> np.ndarray:
    """Soft, ear-friendly loudness normalization (prevents sudden loud spikes!)."""
    arr = wav.squeeze().astype(np.float32)
    if arr.size == 0:
        return arr
    # Remove DC offset
    arr = arr - float(np.mean(arr))
    rms = float(np.sqrt(np.mean(arr ** 2)))
    if rms > 1e-5:
        gain = min(target_rms / rms, max_peak / max(1e-5, float(np.max(np.abs(arr)))))
        arr = arr * gain
    # Tiny smooth 25ms fade-in / 40ms fade-out to avoid click/pop
    fi = min(arr.size // 4, 1100)
    fo = min(arr.size // 4, 1760)
    if fi > 1:
        arr[:fi] *= np.linspace(0.0, 1.0, fi, dtype=np.float32)
    if fo > 1:
        arr[-fo:] *= np.linspace(1.0, 0.0, fo, dtype=np.float32)
    return np.clip(arr, -max_peak, max_peak)


def write_available_index() -> int:
    """Write public/audio/voice/available.json listing every actually generated audio file.
    AudioSystem loads this once and NEVER requests missing files (zero Firefox text/html errors!).
    """
    available: list[str] = []
    for ext in ("*.mp3", "*.wav"):
        for p in sorted(VOICE_DIR.rglob(ext)):
            if p.stat().st_size > 1000:
                rel = "/" + p.relative_to(PUBLIC_DIR).as_posix()
                available.append(rel)
    available = sorted(set(available))
    out = VOICE_DIR / "available.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(available, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Updated {out} with {len(available)} existing voice files.")
    return len(available)


@dataclass
class VoiceJob:
    category: str
    item_id: str
    text: str
    output_path: Path
    voice: str
    speed: float


def collect_wish_jobs() -> List[VoiceJob]:
    path = DATA_DIR / "wishes.json"
    if not path.exists():
        return []
    items = json.loads(path.read_text(encoding="utf-8")).get("wishes", [])
    jobs: List[VoiceJob] = []
    for idx, w in enumerate(items):
        rel = str(w.get("audio", "")).lstrip("/")
        if not rel or not w.get("text"):
            continue
        pool = WISH_CATEGORY_VOICES.get(w.get("category", ""), [("F1", 0.95), ("M3", 0.97)])
        voice, speed = pool[idx % len(pool)]
        jobs.append(VoiceJob("wishes", w["id"], polish_ukrainian_text(w["text"]), PUBLIC_DIR / rel, voice, speed))
    return jobs


def collect_npc_jobs() -> List[VoiceJob]:
    path = DATA_DIR / "npcs.json"
    if not path.exists():
        return []
    items = json.loads(path.read_text(encoding="utf-8")).get("npcs", [])
    jobs: List[VoiceJob] = []
    for npc in items:
        npc_id = npc.get("id", "npc")
        voice, speed = NPC_VOICES.get(npc_id, ("M3", 0.98))
        for line in npc.get("dialogues", []):
            if isinstance(line, dict) and line.get("audio") and line.get("text"):
                rel = str(line["audio"]).lstrip("/")
                jobs.append(VoiceJob("npcs", line.get("id", npc_id), polish_ukrainian_text(line["text"]), PUBLIC_DIR / rel, voice, speed))
    return jobs


def collect_enemy_jobs() -> List[VoiceJob]:
    path = DATA_DIR / "enemies.json"
    if not path.exists():
        return []
    data = json.loads(path.read_text(encoding="utf-8"))
    items = list(data.get("enemies", [])) + list(data.get("elites", [])) + list(data.get("bosses", []))
    jobs: List[VoiceJob] = []
    normal_pool = [("M1", 1.0), ("M4", 1.02), ("M5", 0.99), ("F4", 0.98)]
    for idx, enemy in enumerate(items):
        eid = enemy.get("id", "")
        if eid == "session":
            voice, speed = "M2", 0.93
        elif eid == "deadline":
            voice, speed = "M5", 1.04
        elif enemy.get("tier") == "boss":
            voice, speed = "M2", 0.95
        else:
            voice, speed = normal_pool[idx % len(normal_pool)]
        voice_map = enemy.get("voice", {})
        if isinstance(voice_map, dict):
            for key, line in voice_map.items():
                if isinstance(line, dict) and line.get("audio") and line.get("text"):
                    rel = str(line["audio"]).lstrip("/")
                    jobs.append(VoiceJob("enemies", f"{eid}_{key}", polish_ukrainian_text(line["text"]), PUBLIC_DIR / rel, voice, speed))
    return jobs


def collect_story_jobs() -> List[VoiceJob]:
    jobs: List[VoiceJob] = []
    seen_paths: set[str] = set()
    ev_path = DATA_DIR / "events.json"
    if ev_path.exists():
        ev_data = json.loads(ev_path.read_text(encoding="utf-8"))
        ending = ev_data.get("endingSequence", {})
        if ending.get("audio"):
            stages = ending.get("stages", [])
            final_text = stages[-1].get("text", "") if stages else "З Днем народження, Максиме!"
            out = PUBLIC_DIR / str(ending["audio"]).lstrip("/")
            seen_paths.add(out.as_posix())
            jobs.append(VoiceJob("story", "ending_greeting", polish_ukrainian_text(final_text), out, "F1", 0.93))
        for st in ending.get("stages", []):
            if st.get("audio") and st.get("text"):
                out = PUBLIC_DIR / str(st["audio"]).lstrip("/")
                if out.as_posix() in seen_paths:
                    continue
                seen_paths.add(out.as_posix())
                jobs.append(VoiceJob("story", st.get("id", "ending_stage"), polish_ukrainian_text(st["text"]), out, "M2", 0.95))
        for ev in ev_data.get("events", []):
            if ev.get("audio") and ev.get("text"):
                out = PUBLIC_DIR / str(ev["audio"]).lstrip("/")
                jobs.append(VoiceJob("story", ev.get("id", "event"), polish_ukrainian_text(ev["text"]), out, "F3", 0.97))

    q_path = DATA_DIR / "quests.json"
    if q_path.exists():
        for q in json.loads(q_path.read_text(encoding="utf-8")).get("quests", []):
            if q.get("startAudio") and q.get("startText"):
                jobs.append(VoiceJob("story", f"{q['id']}_start", polish_ukrainian_text(q["startText"]), PUBLIC_DIR / str(q["startAudio"]).lstrip("/"), "M3", 0.97))
            if q.get("completeAudio") and q.get("completeText"):
                jobs.append(VoiceJob("story", f"{q['id']}_complete", polish_ukrainian_text(q["completeText"]), PUBLIC_DIR / str(q["completeAudio"]).lstrip("/"), "F1", 0.95))
    return jobs


def filter_jobs(categories: Iterable[str], ids: set[str]) -> List[VoiceJob]:
    cats = set(categories)
    jobs: List[VoiceJob] = []
    if "all" in cats or "story" in cats:
        jobs.extend(collect_story_jobs())
    if "all" in cats or "npcs" in cats:
        jobs.extend(collect_npc_jobs())
    if "all" in cats or "enemies" in cats:
        jobs.extend(collect_enemy_jobs())
    if "all" in cats or "wishes" in cats:
        jobs.extend(collect_wish_jobs())
    if ids:
        jobs = [j for j in jobs if j.item_id in ids]
    return jobs


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--category", choices=["all", "wishes", "npcs", "enemies", "story"], default="all")
    parser.add_argument("--ids", default="", help="Comma-separated item IDs to synthesize")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--index-only", action="store_true")
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--steps", type=int, default=8, help="Higher steps = cleaner Ukrainian prosody")
    parser.add_argument("--no-index", action="store_true", help="Skip writing available.json (safe for parallel workers)")
    args = parser.parse_args()

    if args.index_only:
        write_available_index()
        return

    ids = {x.strip() for x in args.ids.split(",") if x.strip()}
    jobs = filter_jobs([args.category], ids)
    if args.limit > 0:
        jobs = jobs[: args.limit]

    if args.dry_run:
        write_available_index()
        print(f"Prepared {len(jobs)} jobs.")
        return

    import soundfile as sf
    from supertonic import TTS

    print(f"Loading Supertonic-3 (steps={args.steps})...")
    t0 = time.time()
    tts = TTS(auto_download=True)
    sr = tts.sample_rate
    styles: dict[str, object] = {}
    print(f"Ready in {time.time() - t0:.1f}s (sr={sr})")

    pending = [j for j in jobs if args.force or not j.output_path.exists() or j.output_path.stat().st_size < 1000]
    print(f"Synthesizing {len(pending)} pending WAVs with gentle loudness normalization...")

    for i, j in enumerate(pending, start=1):
        if j.voice not in styles:
            styles[j.voice] = tts.get_voice_style(voice_name=j.voice)
        j.output_path.parent.mkdir(parents=True, exist_ok=True)
        wav_data, dur = tts.synthesize(
            text=j.text,
            lang="uk",
            voice_style=styles[j.voice],
            total_steps=args.steps,
            speed=j.speed,
        )
        soft = normalize_gentle_audio(wav_data)
        sf.write(str(j.output_path), soft, sr, subtype="PCM_16", format="WAV")
        print(f"[{i}/{len(pending)}] ({j.voice}, {float(dur[0]):.1f}s) -> {j.output_path.name}", flush=True)
        if not args.no_index and i % 20 == 0:
            write_available_index()
            gc.collect()
        elif i % 20 == 0:
            gc.collect()

    if not args.no_index:
        write_available_index()
    print("DONE.")


if __name__ == "__main__":
    main()
