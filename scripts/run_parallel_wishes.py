#!/usr/bin/env python3
"""Launch parallel Supertonic-3 workers safely sized to available RAM/CPU."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WISHES_JSON = ROOT / "public" / "data" / "wishes.json"
WISHES_DIR = ROOT / "public" / "audio" / "voice" / "wishes"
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
        return 2500.0


def main() -> None:
    requested = int(sys.argv[1]) if len(sys.argv) > 1 else 7
    steps = int(sys.argv[2]) if len(sys.argv) > 2 else 6

    wishes = json.loads(WISHES_JSON.read_text(encoding="utf-8"))["wishes"]
    pending = [
        w["id"]
        for w in wishes
        if not (WISHES_DIR / f"{w['id']}.wav").exists() and not (WISHES_DIR / f"{w['id']}.mp3").exists()
    ]
    if not pending:
        print("All 220 wish voice files already exist!")
        return

    free_mb = get_free_ram_mb()
    # Measured ~461 MB RSS per Supertonic-3 ONNX worker; keep ~500 MB headroom to prevent swap thrashing.
    max_safe = max(2, min(requested, int((free_mb - 500.0) / 460.0)))
    workers = min(max_safe, len(pending))
    print(f"Pending wishes: {len(pending)} | Free RAM: {free_mb:.0f} MB | Requested: {requested} | Launching {workers} workers (steps={steps})", flush=True)

    shards = [pending[k::workers] for k in range(workers)]
    env = os.environ.copy()
    env["OMP_NUM_THREADS"] = "1"
    env["OPENBLAS_NUM_THREADS"] = "1"
    env["MKL_NUM_THREADS"] = "1"
    env["NUMEXPR_NUM_THREADS"] = "1"

    t0 = time.time()
    procs: list[tuple[int, subprocess.Popen[str]]] = []
    for idx, ids in enumerate(shards, start=1):
        log_path = ROOT / "docs" / f".voice_worker_{idx}.log"
        log_f = open(log_path, "w", encoding="utf-8")
        cmd = [
            str(VENV_PY),
            str(GEN_SCRIPT),
            "--category", "wishes",
            "--steps", str(steps),
            "--no-index",
            "--ids", ",".join(ids),
        ]
        p = subprocess.Popen(cmd, stdout=log_f, stderr=subprocess.STDOUT, text=True, env=env)
        procs.append((idx, p))
        print(f"  Worker {idx} started (pid={p.pid}, {len(ids)} wishes: {ids[0]}..{ids[-1]})", flush=True)
        # Small stagger so ONNX model loads don't spike RAM/disk simultaneously
        time.sleep(1.5)

    failed = 0
    while True:
        alive = [(i, p) for i, p in procs if p.poll() is None]
        done_count = sum(1 for w in pending if (WISHES_DIR / f"{w}.wav").exists() and (WISHES_DIR / f"{w}.wav").stat().st_size > 1000)
        elapsed = time.time() - t0
        print(f"[{elapsed:5.0f}s] progress: {done_count}/{len(pending)} generated | active workers: {len(alive)}", flush=True)
        if not alive:
            break
        time.sleep(12)

    for i, p in procs:
        if p.returncode != 0:
            failed += 1
            print(f"ERROR: Worker {i} exited with code {p.returncode}", flush=True)

    # Rebuild manifest once cleanly with no race condition
    subprocess.check_call([str(VENV_PY), str(GEN_SCRIPT), "--index-only"])
    # Clean temporary worker logs
    for idx in range(1, workers + 1):
        lp = ROOT / "docs" / f".voice_worker_{idx}.log"
        if lp.exists() and failed == 0:
            lp.unlink()
    print(f"ALL DONE in {time.time() - t0:.1f}s (failed workers: {failed})", flush=True)
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
