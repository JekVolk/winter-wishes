import { EventBus } from '../game/EventBus';
import type { GameSession } from '../game/GameState';
import { RARITY_META, WISH_CATEGORY_LABELS, type WishCategory } from '../game/types';

type PanelId = 'menu' | 'inventory' | 'wishes' | 'quests' | 'map' | 'settings' | 'none';

export class AppUI {
  private readonly root: HTMLElement;
  private started = false;
  private panel: PanelId = 'none';
  private wishFilter: WishCategory | 'all' = 'all';
  private activeDialogue: {
    speaker: string;
    role?: string;
    portrait?: string;
    text: string;
    audio?: string;
    actions?: Array<{ label: string; primary?: boolean; onClick: () => void }>;
  } | null = null;
  private activeWishId: string | null = null;
  private endingVisible = false;
  private currentZoneName = 'Засніжений Ліс';
  private bossState: { active: boolean; name?: string; phase?: string; hp?: number; maxHp?: number } = { active: false };
  private toasts: Array<{ id: number; text: string; tone: string }> = [];
  private toastSeq = 0;

  private hudMounted = false;
  private hudEl!: HTMLElement;
  private modalEl!: HTMLElement;
  private dialogueEl!: HTMLElement;
  private toastEl!: HTMLElement;
  private bossEl!: HTMLElement;
  private titleEl!: HTMLElement;
  private endingEl!: HTMLElement;
  private mobileEl!: HTMLElement;

  constructor(private readonly session: GameSession, private readonly onStartGame: (continueSave: boolean) => void) {
    const root = document.getElementById('ui-root');
    if (!root) throw new Error('#ui-root не знайдено');
    this.root = root;
    this.buildContainers();
    this.bindEvents();
    this.renderTitle();
  }

  private buildContainers(): void {
    this.root.innerHTML = '';
    const mk = (cls: string) => {
      const el = document.createElement('div');
      el.className = cls;
      this.root.appendChild(el);
      return el;
    };
    this.hudEl = mk('');
    this.bossEl = mk('');
    this.toastEl = mk('toast-stack');
    this.mobileEl = mk('');
    this.dialogueEl = mk('');
    this.modalEl = mk('');
    this.endingEl = mk('');
    this.titleEl = mk('');
  }

  private bindEvents(): void {
    EventBus.on('hud:update', () => {
      if (this.started && !this.endingVisible) this.renderHud();
    });
    EventBus.on('zone:change', ({ name }) => {
      this.currentZoneName = name;
      if (this.started) this.renderHud();
    });
    EventBus.on('boss:hud', (s) => {
      this.bossState = s;
      this.renderBoss();
    });
    EventBus.on('toast', (t) => this.pushToast(t.text, t.tone ?? 'info'));
    EventBus.on('event:banner', (ev) => this.pushToast(`${ev.title}: ${ev.text}`, 'warm'));
    EventBus.on('dialogue:open', (d) => {
      this.activeDialogue = d;
      this.renderDialogue();
      this.emitUiState();
    });
    EventBus.on('dialogue:close', () => {
      this.activeDialogue = null;
      this.renderDialogue();
      this.emitUiState();
    });
    EventBus.on('wish:opened', ({ wishId }) => {
      this.activeWishId = wishId;
      this.panel = 'none';
      this.renderWishReveal();
      this.emitUiState();
    });
    EventBus.on('ui:toggle', ({ panel }) => {
      // Bug #16 fix: always allow closing a modal even when opened from the Title Screen!
      if (panel === 'none') {
        this.panel = 'none';
        this.activeWishId = null;
      } else if (!this.started) {
        return;
      } else {
        this.panel = this.panel === panel ? 'none' : panel;
      }
      this.renderModal();
      this.emitUiState();
    });
    EventBus.on('game:ending', () => {
      this.endingVisible = true;
      this.hudMounted = false;
      this.panel = 'none';
      this.activeDialogue = null;
      this.activeWishId = null;
      this.hudEl.innerHTML = '';
      this.mobileEl.innerHTML = '';
      this.bossEl.innerHTML = '';
      this.modalEl.innerHTML = '';
      this.dialogueEl.innerHTML = '';
      this.renderEnding();
      this.emitUiState();
    });
  }

  private emitUiState(): void {
    const blocked = this.panel !== 'none' || this.activeDialogue !== null || this.activeWishId !== null;
    EventBus.emit('ui:state', { blocked });
  }

  private pushToast(text: string, tone: string): void {
    const id = ++this.toastSeq;
    this.toasts.push({ id, text, tone });
    if (this.toasts.length > 3) this.toasts.shift();
    this.renderToasts();
    window.setTimeout(() => {
      this.toasts = this.toasts.filter((t) => t.id !== id);
      this.renderToasts();
    }, 3600);
  }

  private renderToasts(): void {
    this.toastEl.innerHTML = this.toasts
      .map((t) => `<div class="toast toast-${t.tone}">${this.escape(t.text)}</div>`)
      .join('');
  }

  private renderTitle(): void {
    const hasSave = this.session.saveSystem.hasSave();
    this.titleEl.innerHTML = `
      <div class="title-screen pointer-auto">
        <div class="title-snow-layer"></div>
        <div class="title-horizon"></div>
        <img class="title-tree title-tree-left" src="./assets/props/birthday_tree.png" alt="" />
        <img class="title-tree title-tree-right" src="./assets/props/birthday_tree.png" alt="" />
        <div class="title-content">
          <img class="title-hero" src="./assets/characters/hero_maksym.png" alt="Максим" />
          <h1 class="title-main">Winter Wishes</h1>
          <p class="title-sub">
            Зимова пригода на сноуборді для Максима. Збери 220 озвучених побажань, пройди квести й дістанься святкової галявини.
          </p>
          <div class="title-actions">
            ${
              hasSave
                ? `<button class="btn btn-primary" id="btn-continue">Продовжити пригоду</button>
                   <button class="btn-link" id="btn-new-game">Почати заново</button>`
                : `<button class="btn btn-primary" id="btn-new-game">Почати пригоду</button>`
            }
            <button class="btn-link" id="btn-title-settings">Налаштування</button>
          </div>
          <div class="title-controls-note">
            WASD або стрілки для руху · E дія · Space удар · Shift ривок · H кава
          </div>
        </div>
      </div>
    `;
    this.titleEl.querySelector('#btn-continue')?.addEventListener('click', () => this.launch(true));
    this.titleEl.querySelector('#btn-new-game')?.addEventListener('click', () => this.launch(false));
    this.titleEl.querySelector('#btn-title-settings')?.addEventListener('click', () => {
      this.started = true;
      this.panel = 'settings';
      this.renderModal();
      this.started = false;
    });
  }

  private launch(continueSave: boolean): void {
    this.session.audio.unlock();
    this.session.audio.playSfx('ui');
    this.started = true;
    this.endingVisible = false;
    this.hudMounted = false;
    this.titleEl.innerHTML = '';
    this.endingEl.innerHTML = '';
    this.onStartGame(continueSave);
    this.renderHud();
    this.renderMobileControls();
  }

  /**
   * Builds HUD DOM ONCE (never destroys #minimap-canvas or drops button clicks!).
   * On every hud:update tick, only mutates textContent and bar widths -> ZERO flicker!
   */
  private mountHudOnce(): void {
    if (this.hudMounted) return;
    this.hudMounted = true;
    this.hudEl.innerHTML = `
      <div class="world-vignette"></div>
      <div class="hud-top-left">
        <div class="hud-strip pointer-auto">
          <div class="hud-name-row">
            <span id="hud-name">Максим, рів. 1</span>
            <span class="hud-hp-num" id="hud-hp-num">120/120</span>
          </div>
          <div class="bar"><div class="bar-fill bar-hp" id="hud-hp-bar" style="width:100%"></div></div>
          <div class="bar" style="margin-bottom:0"><div class="bar-fill bar-stamina" id="hud-st-bar" style="width:100%"></div></div>
          <div class="hud-meta-row">
            <button class="hud-meta-btn" id="chip-wishes">Побажання 0/220</button>
            <button class="hud-meta-btn" id="btn-quick-coffee">Кава 2</button>
          </div>
        </div>
        <div class="quest-tracker pointer-auto" id="mini-quest-card">
          <div class="quest-tracker-title" id="hud-q-title"></div>
          <div id="hud-q-objs"></div>
        </div>
      </div>
      <div class="hud-top-right">
        <div class="minimap-wrap pointer-auto" id="minimap-click">
          <canvas id="minimap-canvas" width="144" height="108"></canvas>
          <div class="zone-label" id="hud-zone-label">Засніжений Ліс</div>
        </div>
        <nav class="hud-nav pointer-auto" aria-label="Меню гри">
          <button class="hud-nav-btn" id="btn-inv">Рюкзак</button>
          <button class="hud-nav-btn" id="btn-wishbook">Побажання</button>
          <button class="hud-nav-btn" id="btn-quests">Квести</button>
          <button class="hud-nav-btn" id="btn-map">Мапа</button>
          <button class="hud-nav-btn" id="btn-mute-quick">Звук</button>
          <button class="hud-nav-btn" id="btn-settings">Опції</button>
        </nav>
        <button class="mobile-menu-btn pointer-auto" id="btn-mobile-menu">Меню</button>
      </div>
    `;

    this.hudEl.querySelector('#btn-quick-coffee')?.addEventListener('click', () => {
      const res = this.session.inventory.useItem('coffee');
      if (res.used) {
        this.session.audio.playSfx('heal');
        this.pushToast(res.message, 'warm');
        this.renderHud();
      }
    });
    this.hudEl.querySelector('#chip-wishes')?.addEventListener('click', () => EventBus.emit('ui:toggle', { panel: 'wishes' }));
    this.hudEl.querySelector('#btn-wishbook')?.addEventListener('click', () => EventBus.emit('ui:toggle', { panel: 'wishes' }));
    this.hudEl.querySelector('#btn-inv')?.addEventListener('click', () => EventBus.emit('ui:toggle', { panel: 'inventory' }));
    this.hudEl.querySelector('#btn-quests')?.addEventListener('click', () => EventBus.emit('ui:toggle', { panel: 'quests' }));
    this.hudEl.querySelector('#mini-quest-card')?.addEventListener('click', () => EventBus.emit('ui:toggle', { panel: 'quests' }));
    this.hudEl.querySelector('#btn-map')?.addEventListener('click', () => EventBus.emit('ui:toggle', { panel: 'map' }));
    this.hudEl.querySelector('#minimap-click')?.addEventListener('click', () => EventBus.emit('ui:toggle', { panel: 'map' }));
    this.hudEl.querySelector('#btn-settings')?.addEventListener('click', () => EventBus.emit('ui:toggle', { panel: 'settings' }));
    this.hudEl.querySelector('#btn-mobile-menu')?.addEventListener('click', () => EventBus.emit('ui:toggle', { panel: 'menu' }));
    this.hudEl.querySelector('#btn-mute-quick')?.addEventListener('click', () => {
      this.session.audio.unlock();
      this.session.state.settings.muted = !this.session.state.settings.muted;
      this.session.audio.setSettings(this.session.state.settings);
      this.session.persist();
      this.renderHud();
    });
  }

  private renderHud(): void {
    this.mountHudOnce();
    const s = this.session.state;
    const hpPct = Math.round((s.hp / s.maxHp) * 100);
    const stPct = Math.round((s.stamina / s.maxStamina) * 100);
    const active = this.session.quests.getActiveQuests()[0];
    const coffees = this.session.inventory.getCount('coffee');
    const wishCount = this.session.collection.getCollectedCount();
    const wishTotal = this.session.collection.getTotalCount();

    const setText = (sel: string, txt: string) => {
      const el = this.hudEl.querySelector(sel);
      if (el && el.textContent !== txt) el.textContent = txt;
    };
    setText('#hud-name', `Максим, рів. ${s.level}`);
    setText('#hud-hp-num', `${Math.round(s.hp)}/${s.maxHp}`);
    const hpBar = this.hudEl.querySelector('#hud-hp-bar') as HTMLElement | null;
    if (hpBar) hpBar.style.width = `${hpPct}%`;
    const stBar = this.hudEl.querySelector('#hud-st-bar') as HTMLElement | null;
    if (stBar) stBar.style.width = `${stPct}%`;

    setText('#chip-wishes', `Побажання ${wishCount}/${wishTotal}`);
    const coffeeBtn = this.hudEl.querySelector('#btn-quick-coffee') as HTMLElement | null;
    if (coffeeBtn) {
      coffeeBtn.style.display = coffees > 0 ? '' : 'none';
      if (coffeeBtn.textContent !== `Кава ${coffees}`) coffeeBtn.textContent = `Кава ${coffees}`;
    }

    setText('#hud-zone-label', this.currentZoneName);
    setText('#btn-mute-quick', s.settings.muted ? 'Без звуку' : 'Звук');

    const qCard = this.hudEl.querySelector('#mini-quest-card') as HTMLElement | null;
    if (qCard) {
      if (active) {
        qCard.style.display = '';
        setText('#hud-q-title', active.def.title);
        const objWrap = this.hudEl.querySelector('#hud-q-objs');
        if (objWrap) {
          const nextHtml = active.def.objectives
            .map((o) => `<div class="quest-tracker-line">${this.escape(o.label)} (${active.progress[o.id] ?? 0}/${o.count})</div>`)
            .join('');
          if (objWrap.innerHTML !== nextHtml) objWrap.innerHTML = nextHtml;
        }
      } else {
        qCard.style.display = 'none';
      }
    }
  }

  private renderBoss(): void {
    if (!this.bossState.active || !this.bossState.maxHp) {
      this.bossEl.innerHTML = '';
      return;
    }
    const pct = Math.max(0, Math.min(100, Math.round(((this.bossState.hp ?? 0) / this.bossState.maxHp) * 100)));
    this.bossEl.innerHTML = `
      <div class="boss-hud">
        <div class="boss-title">
          <span>${this.escape(this.bossState.name ?? 'Бос')}</span>
          <span class="boss-phase">${this.escape(this.bossState.phase ?? '')}</span>
        </div>
        <div class="boss-bar"><div class="boss-bar-fill" style="width:${pct}%"></div></div>
      </div>
    `;
  }

  private renderDialogue(): void {
    const d = this.activeDialogue;
    if (!d) {
      this.dialogueEl.innerHTML = '';
      return;
    }
    this.dialogueEl.innerHTML = `
      <div class="dialogue-box pointer-auto">
        ${d.portrait ? `<img class="dialogue-portrait" src="${d.portrait}" alt="${this.escape(d.speaker)}" />` : ''}
        <div class="dialogue-body">
          <div>
            <span class="dialogue-name">${this.escape(d.speaker)}</span>
            ${d.role ? `<span class="dialogue-role">${this.escape(d.role)}</span>` : ''}
          </div>
          <div class="dialogue-text">${this.escape(d.text)}</div>
          <div class="btn-row" style="justify-content:flex-start">
            ${(d.actions ?? [{ label: 'Закрити', primary: true, onClick: () => EventBus.emit('dialogue:close') }])
              .map((a, i) => `<button class="btn btn-sm ${a.primary ? 'btn-primary' : ''}" data-act="${i}">${this.escape(a.label)}</button>`)
              .join('')}
            ${d.audio ? `<button class="btn-link" id="btn-replay-dlg">Повторити голос</button>` : ''}
          </div>
        </div>
      </div>
    `;
    (d.actions ?? [{ label: 'Закрити', primary: true, onClick: () => EventBus.emit('dialogue:close') }]).forEach((a, i) => {
      this.dialogueEl.querySelector(`[data-act="${i}"]`)?.addEventListener('click', a.onClick);
    });
    this.dialogueEl.querySelector('#btn-replay-dlg')?.addEventListener('click', () => {
      this.session.audio.playVoice(d.audio, d.text);
    });
  }

  private renderWishReveal(): void {
    const wish = this.activeWishId ? this.session.collection.getWish(this.activeWishId) : undefined;
    if (!wish) {
      this.modalEl.innerHTML = '';
      return;
    }
    const meta = RARITY_META[wish.rarity];
    this.modalEl.innerHTML = `
      <div class="modal-backdrop pointer-auto">
        <div class="modal-card wish-letter">
          <div class="list-row-meta" style="color:${meta.color};margin-bottom:6px">${meta.label} · ${WISH_CATEGORY_LABELS[wish.category].replace(/^\S+\s/, '')}</div>
          <h2 class="wish-letter-title">${this.escape(wish.shortTitle)}</h2>
          <p class="wish-letter-text">«${this.escape(wish.text)}»</p>
          <div class="wish-letter-meta">
            Відкрито ${this.session.collection.getCollectedCount()} із ${this.session.collection.getTotalCount()} побажань для Максима
          </div>
          <div class="btn-row">
            <button class="btn btn-primary" id="btn-wish-close">Зберегти</button>
            <button class="btn btn-sm" id="btn-wish-replay">Прослухати</button>
            <button class="btn-link" id="btn-wish-openbook">Книга побажань</button>
          </div>
        </div>
      </div>
    `;
    this.modalEl.querySelector('#btn-wish-replay')?.addEventListener('click', () => this.session.audio.playVoice(wish.audio, wish.text));
    this.modalEl.querySelector('#btn-wish-openbook')?.addEventListener('click', () => {
      this.activeWishId = null;
      this.panel = 'wishes';
      this.renderModal();
      this.emitUiState();
    });
    this.modalEl.querySelector('#btn-wish-close')?.addEventListener('click', () => {
      this.activeWishId = null;
      this.modalEl.innerHTML = '';
      this.emitUiState();
    });
  }

  private renderModal(): void {
    if (this.panel === 'none') {
      this.modalEl.innerHTML = '';
      return;
    }

    let body = '';
    let title = '';

    if (this.panel === 'menu') {
      title = 'Меню';
      const wishCount = this.session.collection.getCollectedCount();
      const wishTotal = this.session.collection.getTotalCount();
      body = `
        <div class="list-row" style="cursor:pointer" data-open="quests">
          <div class="list-row-head"><span>Квести</span><span class="list-row-meta">${this.session.quests.getActiveQuests().length} активних</span></div>
        </div>
        <div class="list-row" style="cursor:pointer" data-open="wishes">
          <div class="list-row-head"><span>Книга побажань</span><span class="list-row-meta">${wishCount}/${wishTotal}</span></div>
        </div>
        <div class="list-row" style="cursor:pointer" data-open="inventory">
          <div class="list-row-head"><span>Рюкзак</span><span class="list-row-meta">Предмети й обереги</span></div>
        </div>
        <div class="list-row" style="cursor:pointer" data-open="map">
          <div class="list-row-head"><span>Мапа світу</span><span class="list-row-meta">${this.escape(this.currentZoneName)}</span></div>
        </div>
        <div class="list-row" style="cursor:pointer" data-open="settings">
          <div class="list-row-head"><span>Налаштування звуку</span><span class="list-row-meta">${this.session.state.settings.muted ? 'Вимкнено' : 'Увімкнено'}</span></div>
        </div>
      `;
    } else if (this.panel === 'inventory') {
      title = 'Рюкзак';
      const entries = this.session.inventory.getAllEntries();
      const eq = this.session.state.equipped;
      body = `
        <div class="list-row-desc" style="margin-bottom:10px">
          Зброя: <b style="color:var(--text)">${this.escape(this.session.registry.getItem(eq.weapon ?? '')?.name ?? 'базова атака')}</b> ·
          Сноуборд: <b style="color:var(--text)">${this.escape(this.session.registry.getItem(eq.board ?? '')?.name ?? 'класичний')}</b> ·
          Оберіг: <b style="color:var(--text)">${this.escape(this.session.registry.getItem(eq.charm ?? '')?.name ?? 'немає')}</b>
        </div>
        ${
          entries.length === 0
            ? '<div class="list-row-desc">Поки що порожньо. Досліджуй зимовий ліс.</div>'
            : entries
                .map(({ def, count }) => {
                  const rm = RARITY_META[def.rarity];
                  const usable = ['coffee', 'energy_tea', 'health_elixir', 'birthday_cake_slice', 'ssd', 'anti_stress', 'debug_hammer', 'frost_board', 'peace_amulet', 'family_hearth', 'warm_scarf', 'hackathon_badge'].includes(def.id);
                  return `<div class="list-row">
                    <div class="list-row-head">
                      <span style="color:${rm.color}">${this.escape(def.name)}</span>
                      <span class="list-row-meta">×${count}</span>
                    </div>
                    <div class="list-row-desc">${this.escape(def.description)}</div>
                    ${usable ? `<button class="btn btn-sm" data-use="${def.id}">Використати</button>` : ''}
                  </div>`;
                })
                .join('')
        }
      `;
    } else if (this.panel === 'wishes') {
      const wishCount = this.session.collection.getCollectedCount();
      const wishTotal = this.session.collection.getTotalCount();
      const remaining = Math.max(0, wishTotal - wishCount);
      const giftPack = this.session.inventory.getCount('gift');
      title = `Книга побажань (${wishCount}/${wishTotal})`;
      const filtered = this.session.collection.getCollectedWishes({ category: this.wishFilter });
      const cats: Array<[WishCategory | 'all', string]> = [
        ['all', 'Усі категорії'],
        ...(Object.entries(WISH_CATEGORY_LABELS).map(([k, v]) => [k, v.replace(/^\S+\s/, '')]) as Array<[WishCategory, string]>),
      ];
      body = `
        ${
          remaining > 0
            ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px;padding-bottom:10px;border-bottom:1px solid var(--line)">
                <span class="list-row-meta">${giftPack > 0 ? `У рюкзаку подарунків: <b style="color:var(--text)">${giftPack}</b>` : `Залишилось відкрити: <b style="color:var(--text)">${remaining}</b>`}</span>
                <button class="btn btn-primary btn-sm" id="btn-open-next-wish">${giftPack > 0 ? 'Відкрити подарунок' : 'Святкова скринька'}</button>
              </div>`
            : ''
        }
        <select class="filter-select" id="wish-filter-select" aria-label="Категорія побажань">
          ${cats.map(([k, lbl]) => `<option value="${k}" ${this.wishFilter === k ? 'selected' : ''}>${lbl}</option>`).join('')}
        </select>
        ${
          filtered.length === 0
            ? `<div class="list-row-desc">Відкривай подарунки на мапі, щоб зібрати побажання для Максима.</div>`
            : filtered
                .map((w) => {
                  const rm = RARITY_META[w.rarity];
                  return `<div class="list-row">
                    <div class="list-row-head">
                      <span style="color:${rm.color}">${this.escape(w.shortTitle)}</span>
                      <button class="btn-link" data-play="${this.escape(w.audio)}" data-text="${this.escape(w.text)}">Слухати</button>
                    </div>
                    <div class="list-row-desc" style="color:var(--text)">${this.escape(w.text)}</div>
                  </div>`;
                })
                .join('')
        }
      `;
    } else if (this.panel === 'quests') {
      title = 'Журнал квестів';
      const all = this.session.quests.getAllQuests();
      body = all
        .map(({ def, status, progress }) => {
          const stLabel =
            status === 'completed'
              ? 'Виконано'
              : status === 'active'
                ? 'Активний'
                : status === 'available'
                  ? 'Доступний'
                  : 'Зачинено';
          return `<div class="list-row" style="opacity:${status === 'locked' ? 0.55 : 1}">
            <div class="list-row-head">
              <span>${this.escape(def.title)}</span>
              <span class="list-row-meta" style="color:${status === 'completed' ? 'var(--ok)' : status === 'active' ? 'var(--accent)' : 'var(--muted)'}">${stLabel}</span>
            </div>
            <div class="list-row-desc">${this.escape(def.description)}</div>
            ${def.objectives
              .map((o) => {
                const cur = progress[o.id] ?? 0;
                const pct = Math.min(100, Math.round((cur / Math.max(1, o.count)) * 100));
                return `<div style="margin-top:6px">
                  <div class="list-row-meta" style="display:flex;justify-content:space-between"><span>${this.escape(o.label)}</span><span>${cur}/${o.count}</span></div>
                  <div class="quest-obj-bar"><div class="quest-obj-fill" style="width:${pct}%"></div></div>
                </div>`;
              })
              .join('')}
          </div>`;
        })
        .join('');
    } else if (this.panel === 'map') {
      title = 'Мапа світу';
      body = `
        <div class="list-row-desc" style="margin-bottom:10px">
          Досліджено в поточній зоні: <b style="color:var(--text)">${this.session.fog.getExploredPercent()}%</b> ·
          Знайдено секретів: <b style="color:var(--text)">${this.session.state.stats.secretsFound}</b>
        </div>
        ${this.session.registry.data.maps.world.zones
          .map((z) => {
            const unlocked = this.session.quests.isZoneUnlocked(z.id);
            const isHere = this.session.state.currentZone === z.id;
            return `<div class="list-row">
              <div class="list-row-head">
                <span style="color:${isHere ? 'var(--accent)' : unlocked ? 'var(--text)' : 'var(--muted)'}">${this.escape(z.name)}</span>
                <span class="list-row-meta">${isHere ? 'Ви тут' : unlocked ? 'Відкрито' : 'Зачинено'}</span>
              </div>
              <div class="list-row-meta" style="margin-top:3px">Подарунків: ${z.spawns.gifts.length} · Скринь: ${z.spawns.chests.length} · Випробувань: ${z.spawns.enemies.length}</div>
            </div>`;
          })
          .join('')}
      `;
    } else if (this.panel === 'settings') {
      title = 'Налаштування';
      const st = this.session.state.settings;
      body = `
        <div class="settings-row">
          <span>Музика (${Math.round(st.musicVolume * 100)}%)</span>
          <input type="range" id="vol-music" min="0" max="1" step="0.05" value="${st.musicVolume}" />
        </div>
        <div class="settings-row">
          <span>Ефекти (${Math.round(st.sfxVolume * 100)}%)</span>
          <input type="range" id="vol-sfx" min="0" max="1" step="0.05" value="${st.sfxVolume}" />
        </div>
        <div class="settings-row">
          <span>Голос Supertonic (${Math.round(st.voiceVolume * 100)}%)</span>
          <input type="range" id="vol-voice" min="0" max="1" step="0.05" value="${st.voiceVolume}" />
        </div>
        <div class="settings-row">
          <span>Вимкнути весь звук</span>
          <input type="checkbox" id="chk-mute" ${st.muted ? 'checked' : ''} />
        </div>
        <div class="btn-row" style="justify-content:flex-start;margin-top:16px">
          <button class="btn btn-primary btn-sm" id="btn-test-audio">Тест звуку</button>
          <button class="btn btn-sm" id="btn-next-track">Наступний трек</button>
          ${this.started ? `<button class="btn btn-sm" id="btn-preview-finale">Переглянути фінал</button>` : ''}
          <button class="btn btn-sm" id="btn-export-save">Експорт збереження</button>
          <button class="btn-link" id="btn-reset-save" style="color:var(--danger)">Скинути прогрес</button>
        </div>
      `;
    }

    this.modalEl.innerHTML = `
      <div class="modal-backdrop pointer-auto" id="modal-bg">
        <div class="modal-card">
          <div class="modal-header">
            <h2 class="modal-title">${title}</h2>
            <button class="btn btn-sm" id="btn-modal-close">Закрити</button>
          </div>
          ${body}
        </div>
      </div>
    `;

    this.modalEl.querySelector('#btn-modal-close')?.addEventListener('click', () => EventBus.emit('ui:toggle', { panel: 'none' }));
    this.modalEl.querySelector('#modal-bg')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) EventBus.emit('ui:toggle', { panel: 'none' });
    });
    this.modalEl.querySelectorAll('[data-open]').forEach((row) => {
      row.addEventListener('click', () => {
        this.panel = (row.getAttribute('data-open') as PanelId) ?? 'none';
        this.renderModal();
      });
    });
    this.modalEl.querySelectorAll('[data-use]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-use') ?? '';
        const res = this.session.inventory.useItem(id);
        this.session.audio.playSfx(res.healHp ? 'heal' : 'ui');
        this.pushToast(res.message, res.used ? 'warm' : 'info');
        this.renderModal();
        this.renderHud();
      });
    });
    this.modalEl.querySelector('#wish-filter-select')?.addEventListener('change', (e) => {
      this.wishFilter = ((e.target as HTMLSelectElement).value as WishCategory | 'all') ?? 'all';
      this.renderModal();
    });
    this.modalEl.querySelector('#btn-open-next-wish')?.addEventListener('click', () => {
      if (this.session.inventory.has('gift')) {
        this.session.inventory.remove('gift', 1);
      }
      const wish = this.session.collection.unlockNextWish(
        this.session.state.currentZone,
        (url) => this.session.audio.hasVoice(url),
      );
      if (!wish) {
        this.pushToast('Усі 220 побажань уже відкрито! ✨', 'success');
        this.renderModal();
        return;
      }
      this.session.state.stats.giftsOpened += 1;
      const doneQuests = this.session.quests.recordEvent({ type: 'collect', target: 'gift', amount: 1 });
      if (doneQuests.length > 0) {
        doneQuests.forEach((dq) => this.pushToast(`Квест виконано: ${dq.title}!`, 'success'));
      }
      this.session.audio.unlock();
      this.session.audio.playSfx('gift');
      this.session.audio.playVoice(wish.audio, wish.text);
      this.session.persist();
      EventBus.emit('wish:opened', { wishId: wish.id, isNew: true });
      EventBus.emit('hud:update');
    });
    this.modalEl.querySelectorAll('[data-play]').forEach((btn) => {
      btn.addEventListener('click', () =>
        this.session.audio.playVoice(btn.getAttribute('data-play') ?? '', btn.getAttribute('data-text') ?? ''),
      );
    });

    const applySettings = () => {
      this.session.audio.setSettings(this.session.state.settings);
      this.session.persist();
    };
    this.modalEl.querySelector('#vol-music')?.addEventListener('input', (e) => {
      this.session.state.settings.musicVolume = Number((e.target as HTMLInputElement).value);
      applySettings();
    });
    this.modalEl.querySelector('#vol-sfx')?.addEventListener('input', (e) => {
      this.session.state.settings.sfxVolume = Number((e.target as HTMLInputElement).value);
      applySettings();
    });
    this.modalEl.querySelector('#vol-voice')?.addEventListener('input', (e) => {
      this.session.state.settings.voiceVolume = Number((e.target as HTMLInputElement).value);
      applySettings();
    });
    this.modalEl.querySelector('#chk-mute')?.addEventListener('change', (e) => {
      this.session.state.settings.muted = (e.target as HTMLInputElement).checked;
      applySettings();
    });
    this.modalEl.querySelector('#btn-export-save')?.addEventListener('click', () => {
      const blob = new Blob([this.session.saveSystem.exportJson(this.session.state)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'winter-wishes-maksym-save.json';
      a.click();
      URL.revokeObjectURL(url);
    });
    this.modalEl.querySelector('#btn-test-audio')?.addEventListener('click', () => {
      this.session.state.settings.muted = false;
      this.session.audio.setSettings(this.session.state.settings);
      this.session.audio.unlock();
      this.session.audio.playSfx('quest');
      this.session.audio.playVoice('/audio/voice/story/ending_greeting.mp3', 'З Днем народження, Максиме!');
      this.session.persist();
      this.pushToast('М’який тест звуку й голосу Supertonic-3 запущено!', 'warm');
      this.renderHud();
    });
    this.modalEl.querySelector('#btn-next-track')?.addEventListener('click', () => {
      this.session.audio.unlock();
      const name = this.session.audio.nextTrack();
      this.pushToast(`Зараз грає: ${name}`, 'info');
    });
    this.modalEl.querySelector('#btn-preview-finale')?.addEventListener('click', () => {
      EventBus.emit('ui:toggle', { panel: 'none' });
      EventBus.emit('game:replay-ending');
    });
    this.modalEl.querySelector('#btn-reset-save')?.addEventListener('click', () => {
      if (window.confirm('Скинути весь прогрес і почати пригоду знову?')) {
        this.session.resetProgress();
        window.location.reload();
      }
    });
  }

  private renderEnding(): void {
    const ending = this.session.registry.data.events.endingSequence;
    const stage4 = ending.stages[ending.stages.length - 1];
    const stats = this.session.state.stats;
    const mins = Math.max(1, Math.round(stats.playTimeSec / 60));

    this.endingEl.innerHTML = `
      <div class="ending-overlay">
        <div class="ending-card pointer-auto" id="ending-card-box">
          <div class="ending-head">
            <h2 class="ending-title">З Днем народження, Максиме</h2>
            <button class="btn-link" id="btn-end-toggle">Сховати</button>
          </div>
          <div class="ending-body">
            <p class="dialogue-text" style="margin:8px auto 4px;max-width:64ch;font-family:var(--font-display)">
              ${this.escape(String(stage4?.text ?? 'Мирного неба, міцного здоров’я, щирого кохання й родинного тепла. Нехай проєкти збираються без помилок, сесії здаються легко, а поруч завжди будуть добрі люди.'))}
            </p>
            <div class="ending-stats">
              <span><b>${this.session.collection.getCollectedCount()}/${this.session.collection.getTotalCount()}</b>побажань</span>
              <span><b>${stats.giftsOpened}</b>подарунків</span>
              <span><b>${stats.enemiesDefeated}</b>перемог</span>
              <span><b>${stats.secretsFound}</b>секретів</span>
              <span><b>${mins} хв</b>час</span>
            </div>
            <div class="btn-row">
              <button class="btn btn-primary btn-sm" id="btn-end-wishes">Усі побажання</button>
              <button class="btn btn-sm" id="btn-end-voice">Повторити голос</button>
              <button class="btn-link" id="btn-end-replay">Ще салют</button>
            </div>
          </div>
        </div>
      </div>
    `;
    const box = this.endingEl.querySelector('#ending-card-box');
    const toggleBtn = this.endingEl.querySelector('#btn-end-toggle');
    toggleBtn?.addEventListener('click', () => {
      box?.classList.toggle('minimized');
      if (toggleBtn) toggleBtn.textContent = box?.classList.contains('minimized') ? 'Показати' : 'Сховати';
    });
    this.endingEl.querySelector('#btn-end-voice')?.addEventListener('click', () =>
      this.session.audio.playVoice(ending.audio, String(stage4?.text ?? '')),
    );
    this.endingEl.querySelector('#btn-end-wishes')?.addEventListener('click', () => {
      this.panel = 'wishes';
      this.renderModal();
    });
    this.endingEl.querySelector('#btn-end-replay')?.addEventListener('click', () => {
      this.session.audio.playSfx('firework');
      EventBus.emit('game:replay-ending');
    });
  }

  private renderMobileControls(): void {
    this.mobileEl.innerHTML = `
      <div class="mobile-controls">
        <div class="joystick pointer-auto" id="joy-pad">
          <div class="joystick-knob" id="joy-knob"></div>
        </div>
        <div class="mobile-btns pointer-auto">
          <button class="touch-btn" id="tb-dash" aria-label="Ривок">Рив</button>
          <button class="touch-btn" id="tb-interact" aria-label="Дія">Дія</button>
          <button class="touch-btn touch-btn-main" id="tb-attack" aria-label="Удар">Удар</button>
        </div>
      </div>
    `;

    const pad = this.mobileEl.querySelector('#joy-pad') as HTMLElement | null;
    const knob = this.mobileEl.querySelector('#joy-knob') as HTMLElement | null;
    if (pad && knob) {
      let activeId: number | null = null;
      const update = (clientX: number, clientY: number) => {
        const rect = pad.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        let dx = (clientX - cx) / 38;
        let dy = (clientY - cy) / 38;
        const len = Math.hypot(dx, dy);
        if (len > 1) {
          dx /= len;
          dy /= len;
        }
        knob.style.transform = `translate(${dx * 30}px, ${dy * 30}px)`;
        EventBus.emit('mobile:input', { dx, dy });
      };
      const reset = () => {
        activeId = null;
        knob.style.transform = '';
        EventBus.emit('mobile:input', { dx: 0, dy: 0 });
      };
      pad.addEventListener('pointerdown', (e) => {
        activeId = e.pointerId;
        pad.setPointerCapture(e.pointerId);
        update(e.clientX, e.clientY);
      });
      pad.addEventListener('pointermove', (e) => {
        if (activeId === e.pointerId) update(e.clientX, e.clientY);
      });
      pad.addEventListener('pointerup', reset);
      pad.addEventListener('pointercancel', reset);
    }

    this.mobileEl.querySelector('#tb-interact')?.addEventListener('pointerdown', () => EventBus.emit('mobile:action', { action: 'interact' }));
    this.mobileEl.querySelector('#tb-attack')?.addEventListener('pointerdown', () => EventBus.emit('mobile:action', { action: 'attack' }));
    this.mobileEl.querySelector('#tb-dash')?.addEventListener('pointerdown', () => EventBus.emit('mobile:action', { action: 'dash' }));
  }

  private escape(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
