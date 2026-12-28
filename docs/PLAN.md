# Winter Wishes: Birthday Adventure — Повне ТЗ та Архітектурний План

**Для кого:** Максим (іменна святкова 2D RPG / Adventure гра-пригода)  
**Жанр:** 2D Top-Down RPG / Adventure з елементами Roguelite  
**Платформа:** Браузер (ПК + мобільні пристрої, зручне поширення посиланням у Telegram)  
**Ключові принципи:** TypeScript strict mode, Phaser 3, Vite, JSON-driven content, Supertonic pre-generated TTS, client-only (без backend), збереження прогресу в `localStorage` / `IndexedDB`, деплой на GitHub Pages.

---

## 1. Концепція та ціннісна основа

Гра — не нескінченний раннер, а затишна, жива зимова подорож для Максима з дослідженням 5 взаємопов'язаних зон, поступовим розкриттям туману війни (Fog of War), квестами, NPC, секретними проходами, бойовою системою та 220+ унікальними озвученими побажаннями.

### Головний тематичний баланс (критично важливо!)
1. **Найвища пріоритетна цінність (legendary / mythic побажання, обереги й сюжетний світ):**
   - **Мир, безпека, міцне здоров'я та сімейне благополуччя** — представлені виключно як щирі побажання, захисні благословення (`peace_amulet`, `health_elixir`, `family_hearth`) і теплі сюжетні моменти (запалення ліхтарів тепла).
   - **Суворе правило:** жодних жартівливих ворогів на тему війни, трагедій, втрат чи важких сімейних бід.
2. **Підтримуючі життєві побажання:**
   - Сімейна гармонія, баланс, затишок і взаєморозуміння.
   - Знайти щире кохання та тепло поруч.
   - Успішне навчання, університетські проєкти, курсові, дипломи та спокійна сесія.
   - Перемоги на конкурсах, хакатонах і олімпіадах.
3. **Професійний і дружній гумор (і побажання, і кумедні вороги/квести):**
   - Програмування (`Critical Bug`, `Merge Conflict`, `Code Review`, `Memory Leak`, `Infinite Loop`).
   - Сисадмінство (`Broken Backup`, `DNS Glitch`, `Alert Storm`, `Power Flicker`).
   - Університет та змагання (`Lab Assignment`, `Deadline`, `Hackathon Crunch`, фінальний бос `Session`).
   - Геймінг — Максим «трішки геймер» (`High Ping`, `Packet Loss`, рідкісний лут, co-op вечори).

---

## 2. Адаптація best practices із `skills.md` (Winter Realism Pipeline для 2D Phaser 3)

Файл [`skills.md`](file:///C:/project/mission/skills.md) описує 4-етапний пайплайн протидії ефекту «плоского білого паперу» у зимових сценах. У нашій 2D top-down RPG на Phaser 3 він трансформується у конкретну систему рендерингу (ціль — стабільні **60 FPS** на ноутбуках і телефонах):

| Етап `skills.md` | Адаптація для Phaser 3 (2D Winter RPG) | Де реалізується |
| --- | --- | --- |
| **1.1 Procedural Noise** | Заміна плоского білого фону на процедурні тайли снігу з FBM/Perlin-шумом (мікро-замети, фактура, легкі синюваті варіації). | `MapSystem`, тайлсет-генератор |
| **1.2 Normal / Depth Tracks** | Згасаючі сліди від сноуборда/взуття Максима й ворогів на снігу, щоб рух мав фізичну вагу. | `WorldScene`, pool слідів |
| **1.3 Roughness Contrast** | Чіткий візуальний контраст між **матовим пухким снігом** (`0.85`) і **глянцевим льодом** (`0.12`) на `Frozen Lake` (відблиски й швидше ковзання). | `maps.json` (`visualProfile`) |
| **2.1 Ambient Occlusion (AO)** | М'які контактні тіні під деревами, скелями, NPC, ворогом, подарунками та гравцем — жоден спрайт не «висить» у повітрі. | `EntityShadow` шар |
| **2.2 Dusk/Evening Sky Mood** | Єдина холодна зимова палітра альбедо (**НЕ `#FFFFFF`**, а `#C6D7E6`–`#D9E5F0`), щоб підсвічування й відблиски мали запас яскравості. | `maps.json`, `WorldScene` |
| **2.3 Soft Shadows** | Напівпрозорі розмиті тіні від сосен і скель під єдиним кутом освітлення. | Tile/Object layer |
| **3.1 Reflections** | Спрощене відображення ліхтарів, дерев і неба на гладкому льоду `Frozen Lake` (легкий alpha-blend шар без важких render targets). | `WorldScene` (half-res) |
| **3.2 Subsurface Scattering** | М'яка холодно-блакитна/ціан кромка на краях снігових заметів, де світло проходить крізь сніг. | Tileset + lighting overlay |
| **3.3 Particles** | Багатошаровий падаючий сніг із паралаксом, бризки снігу з-під сноуборда (за швидкістю), іскри в бою, феєрверки на фінальній галявині. | `ParticleSystem` |
| **4.1 Volumetric Warm Beams** | М'які теплі конуси/ореоли (additive blend) навколо ліхтарів, багаття, подарунків і ялинки — контраст теплого бурштинового до холодного синього. | `LightingOverlay` |
| **4.2 Motion Cues** | Легке тремтіння камери (micro-shake), puff-частинки, лінії вітру на високій швидкості (`SSD` / `frost_board`), без важкого fullscreen blur. | `Player`, `Camera` |
| **4.3 Color Grading** | Холодні сині тіні (`#1F3452`) + теплі бурштинові акценти (`#FFB347`) через легкий LUT/tint overlay. | `maps.json` (`colorGrading`) |

> [!TIP]
> **Продуктивність:** не використовуйте важкий WebGL raymarching чи повноекранний blur на кожному кадрі. Усі ефекти базуються на спрайтах, additive-текстурах, pre-baked noise-тайлах та обмежених пулах частинок.

---

## 3. Технологічний стек та архітектура

```text
winter-wishes/
├── docs/                        # ТЗ, план, каталог завдань і побажань
├── public/
│   ├── assets/
│   │   ├── raw/                 # Оригінальні згенеровані зображення (chroma bg)
│   │   ├── characters/          # Прозорі PNG героя (Максим на сноуборді)
│   │   ├── enemies/             # Прозорі PNG звичайних і елітних ворогів
│   │   ├── bosses/              # Прозорі PNG босів (включно з Session)
│   │   ├── npcs/                # Прозорі PNG NPC
│   │   ├── items/               # Прозорі PNG предметів і подарунків
│   │   ├── props/               # Прозорі PNG дерев, скринь, ліхтарів, торта
│   │   ├── tilesets/            # Зимові тайлсети (noise, ice, path)
│   │   └── effects/             # Свічення, сніжинки, іскри, сліди
│   ├── audio/
│   │   ├── music/               # Затишна зимова ембієнт/святкова музика
│   │   ├── effects/             # SFX (кроки/сноуборд, атака, подарунок, рівень)
│   │   └── voice/               # Попередньо згенероване озвучення Supertonic
│   │       ├── wishes/
│   │       ├── enemies/
│   │       ├── npcs/
│   │       └── story/
│   └── data/
│       ├── wishes.json          # 220+ унікальних побажань для Максима
│       ├── items.json           # Предмети, спорядження, благословення
│       ├── enemies.json         # 20 звичайних + 5 елітних + 4 боси
│       ├── npcs.json            # 7 інтерактивних NPC із діалогами
│       ├── quests.json          # 12 основних та побічних квестів
│       ├── events.json          # Події + 4-етапний сценарій фіналу
│       └── maps.json            # 5 зон із visualProfile (skills.md)
├── scripts/
│   ├── remove_bg.py             # Видалення фону (chroma flood-fill + despill)
│   ├── generate-voice.py        # Масова генерація озвучення через Supertonic
│   └── validate_assets.py       # Автоматична валідація JSON, аудіо й альфа-каналів
├── src/
│   ├── main.ts
│   ├── game/                    # GameConfig, SceneManager, EventBus
│   ├── scenes/                  # Boot, Preload, Menu, World, Boss, Ending
│   ├── entities/                # Player, Enemy, NPC, Collectible, Prop
│   ├── systems/                 # Combat, Quest, Inventory, Collection, Audio,
│   │                            # Dialogue, Map/FogOfWar, Save, Particle, Lighting
│   ├── ui/                      # HUD, InventoryUI, WishBookUI, QuestUI, MapUI,
│   │                            # DialogueUI, MobileControls, SettingsUI
│   └── styles/                  # Адаптивний CSS (Desktop + Mobile + Telegram WebView)
├── tests/                       # Unit-тести: Quest, Inventory, Collection, Save
├── index.html
├── package.json
├── tsconfig.json                # strict: true
└── vite.config.ts
```

### Непорушні архітектурні правила
1. **Жодної бізнес-логіки в Phaser Scenes.** Сцени лише оркеструють рендеринг, ввід і життєвий цикл; усе інше живе в `src/systems/`.
2. **TypeScript `strict: true`** без `any` для ігрових даних.
3. **100% контент у JSON** (`public/data/*.json`) із валідацією при старті.
4. **Не дублювати логіку** між HTML/CSS UI та Phaser-системами (єдиний `EventBus` / state store).
5. **Озвучення — тільки pre-generated** через `scripts/generate-voice.py` (Supertonic). У браузері грає лише легкий `.wav` / `.ogg` файл через `AudioSystem` із кнопками replay, volume і mute.
6. **Жодних сторонніх зовнішніх URL** для критичних ресурсів — усе локальне у `public/` для GitHub Pages.
7. **Автозбереження** в `localStorage` (ключ `winter_wishes_maksym_v1`, версійована схема + міграції + резервний експорт JSON).

---

## 4. Світ гри (5 зон)

| # | Зона | Вміст | Умова відкриття | Атмосфера (`skills.md`) |
| --- | --- | --- | --- | --- |
| 1 | `Snowy Forest` | Стартова зона, подарунки, прості вороги, NPC Степан і Бабуся Одарка | Відкрита з початку | М'який синюватий сніг `#D6E3EE`, теплі ліхтарі |
| 2 | `Frozen Lake` | Глянцевий лід, пастки ковзання, секрети, NPC Аліна | Виконати квест `q_frozen_path` | Низька шорсткість льоду (`0.12`), відблиски |
| 3 | `Abandoned Camp` | Серверна стоянка, NPC Олег і Тарас, скрині, сисадмін-вороги | Знайти `root_key` | Багаття, теплий бурштин проти сутінкового синього |
| 4 | `Ice Fortress` | Елітні вороги, хакатон-випробування, NPC Софія | Зібрати `ice_key` і предмети | Крижані промені, високий контраст SSS-кромок |
| 5 | `Birthday Clearing` | Бос `Session` (3 фази) → Святкова галявина, ялинка, феєрверки | Завершити `q_final_preparation` | Святкове золото, феєрверки, тепле привітання |

---

## 5. Пайплайн паралельної роботи субагентів

Робота над асетами й кодом масштабується паралельними потоками (без конфліктів запису):

| Потік / Субагент | Зона відповідальності | Артефакти |
| --- | --- | --- |
| **Wishes Writer Part 1** | 110 унікальних побажань (мир/здоров'я/родина, затишок, кохання, університет) | `public/data/_wishes_part1.json` |
| **Wishes Writer Part 2** | 110 унікальних побажань (конкурси, програмування, сисадмінство, геймінг, фінал) | `public/data/_wishes_part2.json` |
| **Enemies & Items Designer** | 20 ворогів + 5 еліт + 4 боси + 24+ предмети з ефектами й дропом | `enemies.json`, `items.json` |
| **World/Quests/NPCs Designer** | 7 NPC, 12 квестів, події, фінал, 5 карт із `visualProfile` | `npcs.json`, `quests.json`, `events.json`, `maps.json` |
| **Sprite Artists (`image-generator`)** | Генерація спрайтів у єдиному pixel-art стилі на суцільному фоні `#FF00FF` без тіней | `public/assets/raw/*.png` |
| **Background Removal & QA** | Очистка фону (`remove_bg.py`), центрування, despill, контакт-шит, JSON-валідація | `public/assets/**/*.png`, `docs/sprite_preview.png` |
| **TTS Audio Pipeline** | Попередня генерація голосу через Supertonic (`generate-voice.py`) | `public/audio/voice/**` |
| **Core Game Coder** *(наступні етапи)* | Ініціалізація Vite + Phaser 3 + strict TS + системи + UI | `src/**`, `tests/**` |

---

## 6. Пайплайн генерації спрайтів без фону

Щоб уникнути білих ореолів і «вигризених» снігових пікселів:
1. Кожен спрайт генерується на **рівномірному суцільному фоні `#FF00FF` (magenta)** без тіні на землі, градієнта чи тексту.
2. Скрипт [`scripts/remove_bg.py`](file:///C:/project/mission/scripts/remove_bg.py) виконує:
   - Автодетекцію кольору кутів або точний `--key magenta` / `--key green`.
   - Border-connected flood-fill + видалення замкнених яскравих chroma-отворів між руками/гілками.
   - М'яке згладжування краю та **despill** (прибирання рожевого/зеленого відблиску на 1-2px контурі).
   - Tight-crop і центрування на квадратному прозорому PNG полотні.
3. Усі спрайти перевіряються візуально через зведений контакт-шит на шаховому (checkerboard) фоні.

---

## 7. Вимоги до якості та критерії готовності (Definition of Done)

- [x] Повністю сформовані дані контенту: `wishes.json` (220 унікальних побажань для Максима), `enemies.json`, `items.json`, `npcs.json`, `quests.json`, `events.json`, `maps.json`.
- [x] Готовий набір прозорих (RGBA, без фону) pixel-art спрайтів ключового вертикального зрізу.
- [x] Готові скрипти `remove_bg.py`, `generate-voice.py` та `validate_assets.py`.
- [ ] Проєкт `Vite + TypeScript (strict) + Phaser 3` ініціалізується і збирається без помилок.
- [ ] Вертикальний зріз (1 зона, рух, ліхтар, 1 подарунок, 1 NPC, 1 ворог, 1 квест).
- [ ] Усі 5 зон, Fog of War, мінікарта, сліди, інвентар, колекція побажань (без повторів), квести, бій.
- [ ] Озвучені файли Supertonic (або fallback mute без помилок, якщо файл ще не згенерований).
- [ ] Бос `Session` (3 фази) і святкова фінальна сцена `Birthday Celebration` для Максима.
- [ ] Збереження прогресу (`localStorage`), мобільний джойстик і кнопки, перевірка в Telegram in-app browser.
- [ ] Деплой на GitHub Pages + unit-тести (`QuestSystem`, `InventorySystem`, `CollectionSystem`, `SaveSystem`).
