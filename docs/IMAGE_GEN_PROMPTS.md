# Промпти для генерації решти спрайтів без фону (`#FF00FF`)

Цей файл містить готові промпти для догенерації решти спрайтів, коли відновиться квота image-моделі (або у будь-якому генераторі, який підтримує сталий стиль).  
Після генерації пропустіть кожен файл через [`scripts/remove_bg.py`](file:///C:/project/mission/scripts/remove_bg.py):

```bash
python scripts/remove_bg.py public/assets/raw/<name>.jpg public/assets/<folder>/<name>.png --key magenta --tolerance 110 --soft-margin 45 --size 128
```

## Загальний стильовий суфікс (додавати до кожного промпту)
```text
Cozy 16-bit/32-bit Stardew Valley / Tinkertown inspired 2D top-down pixel art RPG sprite, crisp dark navy outline, cool blue winter shading with subtle warm rim light.
CRITICAL BACKGROUND REQUIREMENT: Draw ONLY this single centered subject with generous padding around all edges. Background MUST be completely flat, solid, pure uniform chroma magenta #FF00FF everywhere outside the outline. NO magenta or pink colors on the subject. NO ground shadow, NO floor, NO gradient, NO particles floating far into background, NO text, NO border.
```

## Вже згенеровані та очищені від фону (14 AI-спрайтів)
| Файл | Категорія | Призначення |
| --- | --- | --- |
| `characters/hero_maksym.png` | Персонаж | Головний герой Максим на сноуборді |
| `bosses/session.png` | Бос | Фінальний бос **Session** (3 фази) |
| `enemies/merge_conflict.png` | Ворог | Merge Conflict (двоголовий крижаний голем зі стрілками) |
| `enemies/deadline.png` | Бос/Ворог | Deadline (кишеньковий годинник із шарфом) |
| `enemies/procrastination.png` | Ворог | Procrastination (сонний лінивець-хмаринка з кавою) |
| `enemies/broken_backup.png` | Еліта | Broken Backup (серверний куб із кабелями й дискетою) |
| `npcs/npc_guide.png` | NPC | Степан (Лісовий Ментор із ліхтарем) |
| `npcs/npc_hearth.png` | NPC | Бабуся Одарка (Хранителька Тепла з чашкою чаю) |
| `items/gift.png` | Предмет | Подарунок (відкриває унікальне побажання) |
| `items/star.png` | Предмет | Зірка (відкриває секретні проходи) |
| `items/peace_amulet.png` | Благословення | Амулет Миру (mythic захисний оберіг) |
| `items/debug_hammer.png` | Зброя | Debug Hammer (бонус проти Bug) |
| `items/golden_keyboard.png` | Колекційне | Золота клавіатура (рідкісна реліквія) |
| `props/birthday_tree.png` | Проп | Святкова ялинка для Birthday Clearing |

## Промпти для наступної хвилі (після скидання квоти)
1. **`enemies/critical_bug.png`** — stylized crimson-and-obsidian glitch beetle with glowing amber eyes, jagged antennae, metallic carapace plates, zero pink/magenta.
2. **`items/coffee.png`** — cozy dark-blue enameled winter mug with rich espresso and latte-foam heart swirl, minimal steam tucked close.
3. **`items/crystal.png`** — glowing icy-cyan faceted XP crystal cluster with crisp cool highlights and dark outline.
4. **`items/anti_stress.png`** — charming soft teal knitted winter stress-ball / squishy cube charm with gentle smiling face.
5. **`items/ssd.png`** — sleek dark-slate and electric-cyan NVMe SSD speed module with golden contact pins.
6. **`items/stack_overflow_book.png`** — thick leather-bound teal-and-amber programmer spellbook with orange stacked pages bookmark.
7. **`items/health_elixir.png`** — warm ruby-and-gold glass potion bottle wrapped in a tiny wool scarf ribbon.
8. **`items/family_hearth.png`** — miniature brass lantern containing a cozy golden flame wrapped in carved wooden frame.
9. **`items/backup_drive.png`** — sturdy silver-and-blue external backup drive with glowing emerald checkmark LED.
10. **`items/root_key.png`** — ornate steel-and-cyan skeleton key shaped like a terminal hash/prompt symbol.
11. **`items/ice_key.png`** — intricate crystalline frost key glowing pale sapphire blue.
12. **`items/birthday_cake_slice.png`** — cozy frosted winter berry-free chocolate-and-cream birthday cake slice with a single lit golden candle.
13. **`npcs/npc_sysadmin.png`** — friendly young sysadmin Oleg in olive parka, headphones around neck, holding a tiny clipboard & LAN tester.
14. **`npcs/npc_student.png`** — cheerful student leader Alina in burgundy knit sweater, glasses, winter scarf, holding a stack of notebooks.
15. **`npcs/npc_gamer.png`** — upbeat traveler-gamer Taras in dark-navy hoodie jacket, glowing teal headset, tiny retro handheld console.
16. **`npcs/npc_mentor.png`** — confident hackathon coordinator Sofia in cream winter coat, tablet, golden badge lanyard.
17. **`enemies/code_review.png`** — floating stern steel monocle owl/drone holding a glowing red comment quill and scroll.
18. **`enemies/sleep_deprivation.png`** — sleepy misty-indigo crescent-moon spirit wrapped in a blanket with drooping eyelids.
19. **`enemies/lab_assignment.png`** — chunky animated binder-golem of stacked white-blue lab reports tied with twine.
20. **`props/chest_gold.png` / `props/chest_silver.png`** — wooden RPG treasure chests reinforced with frost-dusted brass/silver bands.
21. **`props/pine_tree.png`** — regular snow-laden evergreen pine tree with cool blue snow tufts (for forest layering).
22. **`props/campfire.png`** — cozy stone-ringed winter campfire with glowing amber logs.
23. **`props/lantern_post.png`** — rustic wooden winter lamp post with warm hanging amber iron lantern.

> Наразі квота на генерацію зображень тимчасово вичерпана (`RESOURCE_EXHAUSTED`, ~5 год до скидання), тому всі 14 ключових спрайтів уже збережено без фону, а перелік вище готовий для миттєвої догенерації після відновлення квоти.
