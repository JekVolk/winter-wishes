# CHANGELOG

## 1.0.0 — 2026-12-28
- Повне ТЗ (`docs/PLAN.md`), покроковий план (`docs/TASKS.md`), каталог 220 побажань (`docs/WISHES_CATALOG.md`) і промпти (`docs/IMAGE_GEN_PROMPTS.md`).
- Згенеровано й перевірено 7 JSON-файлів (`wishes.json`, `items.json`, `enemies.json`, `npcs.json`, `quests.json`, `events.json`, `maps.json`).
- Згенеровано й очищено від фону 15 унікальних прозорих pixel-art спрайтів (`docs/sprite_preview.png`).
- Створено скрипти `remove_bg.py`, `generate-voice.py` (345 реплік) та `validate_assets.py`.
- Реалізовано повністю іграбельну версію гри на **Phaser 3 + TypeScript (strict) + Vite** з візуальним пайплайном `skills.md`, Fog of War, живою мінікартою, боями, 3-фазним босом `Session`, святковим фіналом для Максима, збереженням `localStorage`, адаптивним українським UI, Web Audio SFX/музикою та мобільним керуванням.
- Додано unit-тести (`tests/systems.test.ts`) і GitHub Pages workflow (`.github/workflows/deploy.yml`).
