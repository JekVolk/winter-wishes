# Winter Wishes: Birthday Adventure ❄️🎂

Іменна затишна 2D RPG / Adventure гра для **Максима** на **Phaser 3 + TypeScript (strict) + Vite**.  
Працює повністю на клієнті (без backend) у браузері на ПК і мобільних пристроях, готова до публікації на GitHub Pages і поширення посиланням у Telegram.

## Що всередині
- **5 інтерактивних зон**: Засніжений Ліс, Крижане Озеро (слизький глянцевий лід!), Покинутий Табір, Крижана Фортеця та Святкова Галявина.
- **220 унікальних щирих побажань для Максима** (`public/data/wishes.json`) — без повторів, з найвищим пріоритетом **миру, здоров'я та сімейного благополуччя**, плюс родинний затишок, кохання, університет, хакатони, програмування, сисадмінство й геймінг.
- **15 унікальних прозорих AI pixel-art спрайтів** (`public/assets/`): Максим на сноуборді, Степан, Бабуся Одарка, боси `Session` і `Deadline`, `Critical Bug`, `Merge Conflict`, `Broken Backup`, `Procrastination`, Подарунок, Зірка, Амулет Миру, Debug Hammer, Золота клавіатура, Святкова ялинка.
- **Winter Realism Pipeline (`skills.md`)**: FBM процедурний сніг без `#FFFFFF`, глянцевий лід, м'які AO-тіні, сліди від сноуборда, теплі ліхтарі й багаття, двошаровий сніг, плавний Fog of War, жива мінікарта та феєрверки.
- **Бойова система та 3-фазний бос `Session`** (*Лабораторні роботи → Контрольні та екзамени → Дедлайни й фінальний проєкт*).
- **12 квестів (6 основних + 6 побічних)**, **7 NPC**, **28 предметів**, **29 ворогів/босів**, автозбереження (`localStorage`) і мобільні сенсорні кнопки.
- **Supertonic TTS пайплайн**: `scripts/generate-voice.py` (345 підготовлених реплік у маніфесті) + м'які Web Audio музика/SFX.

## Команди
```bash
npm install
npm run dev          # локальна розробка
npm run typecheck    # перевірка TypeScript strict mode
npm test             # unit-тести (Collection, Inventory, Quest, Save)
npm run build        # production-збірка у dist/
```

## Озвучення через Supertonic
```bash
python scripts/generate-voice.py --dry-run
python scripts/generate-voice.py --category wishes
```

## Валідація контенту та спрайтів
```bash
python scripts/validate_assets.py
```

## Очищення фону для нових спрайтів (`#FF00FF`)
Див. промпти у [`docs/IMAGE_GEN_PROMPTS.md`](docs/IMAGE_GEN_PROMPTS.md):
```bash
python scripts/remove_bg.py public/assets/raw/<name>.jpg public/assets/<folder>/<name>.png --key magenta --tolerance 110 --soft-margin 45 --size 128
```
