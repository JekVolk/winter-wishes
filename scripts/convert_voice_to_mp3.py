#!/usr/bin/env python3
"""Convert all generated voice WAV files to compact high-quality mono MP3s (~10x smaller),
update JSON/source audio references from .wav -> .mp3, and rebuild available.json.
"""

from __future__ import annotations

import json
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUBLIC_DIR = ROOT / "public"
VOICE_DIR = PUBLIC_DIR / "audio" / "voice"
DATA_DIR = PUBLIC_DIR / "data"


def convert_one(wav_path: Path) -> tuple[Path, bool, str]:
    mp3_path = wav_path.with_suffix(".mp3")
    cmd = [
        "ffmpeg",
        "-y",
        "-loglevel", "error",
        "-i", str(wav_path),
        "-vn",
        "-ac", "1",
        "-ar", "44100",
        "-c:a", "libmp3lame",
        "-b:a", "80k",
        str(mp3_path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0 or not mp3_path.exists() or mp3_path.stat().st_size < 1500:
        return wav_path, False, res.stderr.strip() or "output too small"
    wav_path.unlink()
    return mp3_path, True, ""


def update_references() -> None:
    targets = list(DATA_DIR.glob("*.json")) + [ROOT / "src" / "ui" / "AppUI.ts"]
    for path in targets:
        if not path.exists():
            continue
        raw = path.read_text(encoding="utf-8")
        if "/audio/voice/" in raw and ".wav" in raw:
            updated = raw.replace(".wav", ".mp3")
            path.write_text(updated, encoding="utf-8")
            print(f"Updated references in {path.relative_to(ROOT)}")


def rebuild_available() -> int:
    files: list[str] = []
    for ext in ("*.mp3", "*.wav"):
        for p in sorted(VOICE_DIR.rglob(ext)):
            if p.stat().st_size > 1000:
                files.append("/" + p.relative_to(PUBLIC_DIR).as_posix())
    files = sorted(set(files))
    out = VOICE_DIR / "available.json"
    out.write_text(json.dumps(files, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Rebuilt {out} with {len(files)} voice files.")
    return len(files)


def main() -> None:
    wavs = sorted(VOICE_DIR.rglob("*.wav"))
    print(f"Found {len(wavs)} WAV files to convert to 80k mono MP3...")
    old_bytes = sum(p.stat().st_size for p in wavs)
    failed = 0
    if wavs:
        with ThreadPoolExecutor(max_workers=6) as ex:
            futs = [ex.submit(convert_one, w) for w in wavs]
            for i, f in enumerate(as_completed(futs), start=1):
                path, ok, err = f.result()
                if not ok:
                    failed += 1
                    print(f"FAIL {path.name}: {err}")
                if i % 50 == 0 or i == len(wavs):
                    print(f"  converted {i}/{len(wavs)}", flush=True)
    if failed:
        print(f"Aborting reference update due to {failed} failed conversions.")
        sys.exit(1)

    new_bytes = sum(p.stat().st_size for p in VOICE_DIR.rglob("*.mp3"))
    print(f"Size: {old_bytes / 1e6:.1f} MB WAV -> {new_bytes / 1e6:.1f} MB MP3")
    update_references()
    rebuild_available()


if __name__ == "__main__":
    main()
