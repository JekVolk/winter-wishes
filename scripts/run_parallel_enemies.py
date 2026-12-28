#!/usr/bin/env python3
"""Launch up to 7 parallel Supertonic-3 workers for all pending enemy/boss voice lines."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "public" / "data"
PUBLIC_DIR = ROOT / "public"
GEN_SCRIPT = ROOT / "scripts" / "generate-voice.py"
VENV_PY = Path(r"C:\project\a-book-make-stduio\voice-supertonic-3-tts\.venv\Scripts\python.exe")


def get_free_ram_mb() -> float:
    try:
        out = subprocess.check_output(
            ["powershell", "-NoProfile", "-Command", "(Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory"],
            text=True,
        ).strip()
        return float(out) / 1024.0
    except Exception:
        return 3000.0


def main() -> None:
    requested = int(sys.argv[1]) if len(sys.argv) > 1 else 7
    steps = int(sys.argv[2]) if len(sys.argv) > 2 else 6

    data = json.loads((DATA_DIR / "enemies.json").read_text(encoding="utf-8"))
    items = list(data.get("enemies", [])) + list(data.get("elites", [])) + list(data.get("bosses", []))
    pending: list[tuple[str, Path]] = []
    for e in items:
        eid = e.get("id", "")
        vmap = e.get("voice", {})
        if isinstance(vmap, dict):
            for key, line in vmap.items():
                if isinstance(line, dict) and line.get("audio") and line.get("text"):
                    out_mp3 = PUBLIC_DIR / str(line["audio"]).lstrip("/")
                    out_wav = out_mp3.with_suffix(".wav")
                    if not (out_mp3.exists() and out_mp3.stat().st_size > 1000) and not (out_wav.exists() and out_wav.stat().st_size > 1000):
                        pending.append((f"{eid}_{key}", out_wav))

    if not pending:
        print("All enemy voice lines already exist!")
        return

    free_mb = get_free_ram_mb()
    max_safe = max(2, min(requested, int((free_mb - 450.0) / 450.0)))
    workers = min(max_safe, len(pending))
    print(f"Pending enemy lines: {len(pending)} | Free RAM: {free_mb:.0f} MB | Launching {workers} workers (steps={steps})", flush=True)

    # IMPORTANT: generate-voice.py writes to the exact path in enemies.json (now .mp3),
    # so we pass --force=False and let convert_voice_to_mp3.py compress any .wav written.
    # To avoid sf.write writing WAV bytes into a .mp3 filename, temporarily generate into WAV
    # via a small inline wrapper per worker!
    shards = [pending[k::workers] for k in range(workers)]
    env = os.environ.copy()
    env["OMP_NUM_THREADS"] = "1"
    env["OPENBLAS_NUM_THREADS"] = "1"
    env["MKL_NUM_THREADS"] = "1"
    env["NUMEXPR_NUM_THREADS"] = "1"

    worker_code = r"""
import sys, gc, json
from pathlib import Path
import soundfile as sf
from supertonic import TTS
sys.path.insert(0, str(Path(sys.argv[1]).parent))
import importlib.util
spec = importlib.util.spec_from_file_location("gv", sys.argv[1])
gv = importlib.util.module_from_spec(spec)
sys.modules["gv"] = gv
spec.loader.exec_module(gv)

ids = set(x.strip() for x in sys.argv[2].split(",") if x.strip())
steps = int(sys.argv[3])
jobs = [j for j in gv.collect_enemy_jobs() if j.item_id in ids]
tts = TTS(auto_download=True)
sr = tts.sample_rate
styles = {}
for i, j in enumerate(jobs, 1):
    wav_out = j.output_path.with_suffix(".wav")
    if wav_out.exists() and wav_out.stat().st_size > 1000:
        continue
    if j.voice not in styles:
        styles[j.voice] = tts.get_voice_style(voice_name=j.voice)
    wav_out.parent.mkdir(parents=True, exist_ok=True)
    wav_data, dur = tts.synthesize(text=j.text, lang="uk", voice_style=styles[j.voice], total_steps=steps, speed=j.speed)
    soft = gv.normalize_gentle_audio(wav_data)
    sf.write(str(wav_out), soft, sr, subtype="PCM_16", format="WAV")
    print(f"[{i}/{len(jobs)}] ({j.voice}, {float(dur[0]):.1f}s) -> {wav_out.name}", flush=True)
    if i % 8 == 0:
        gc.collect()
print("WORKER DONE", flush=True)
"""

    t0 = time.time()
    procs: list[tuple[int, subprocess.Popen[str], object]] = []
    for idx, chunk in enumerate(shards, start=1):
        ids_str = ",".join(item_id for item_id, _ in chunk)
        log_path = ROOT / "docs" / f".enemy_worker_{idx}.log"
        log_f = open(log_path, "w", encoding="utf-8")
        p = subprocess.Popen(
            [str(VENV_PY), "-c", worker_code, str(GEN_SCRIPT), ids_str, str(steps)],
            stdout=log_f, stderr=subprocess.STDOUT, text=True, env=env,
        )
        procs.append((idx, p, log_f))
        print(f"  Worker {idx} started (pid={p.pid}, {len(chunk)} lines)", flush=True)
        time.sleep(1.2)

    failed = 0
    while True:
        alive = [p for _, p, _ in procs if p.poll() is None]
        done = sum(1 for _, wpath in pending if wpath.exists() and wpath.stat().st_size > 1000)
        print(f"[{time.time() - t0:4.0f}s] enemy lines: {done}/{len(pending)} | active workers: {len(alive)}", flush=True)
        if not alive:
            break
        time.sleep(8)

    for idx, p, log_f in procs:
        log_f.close()
        lp = ROOT / "docs" / f".enemy_worker_{idx}.log"
        if p.returncode != 0:
            failed += 1
            print(f"ERROR worker {idx} exit {p.returncode}:\n{lp.read_text(encoding='utf-8')[-800:]}", flush=True)
        elif lp.exists():
            lp.unlink()

    print(f"DONE in {time.time() - t0:.1f}s (failed={failed})", flush=True)
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
