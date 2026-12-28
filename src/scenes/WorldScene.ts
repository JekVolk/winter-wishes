import Phaser from 'phaser';
import { EventBus } from '../game/EventBus';
import type { GameSession } from '../game/GameState';
import type { EnemyDef, NPCDef, ZoneConnection, ZoneDef, ZoneId } from '../game/types';
import type { GeneratedZoneMap } from '../systems/MapSystem';

interface LiveEnemy {
  id: string;
  def: EnemyDef;
  sprite: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  hpBarBg: Phaser.GameObjects.Rectangle;
  hpBar: Phaser.GameObjects.Rectangle;
  telegraph: Phaser.GameObjects.Arc;
  hp: number;
  maxHp: number;
  homeX: number;
  homeY: number;
  vx: number;
  vy: number;
  lastAttackAt: number;
  windupUntil: number;
  hitFlashUntil: number;
  phaseIndex: number;
  alive: boolean;
}

interface LiveNPC {
  def: NPCDef;
  sprite: Phaser.GameObjects.Image;
  marker: Phaser.GameObjects.Text;
  x: number;
  y: number;
}

interface InteractTarget {
  kind: 'npc' | 'gift' | 'chest' | 'landmark' | 'secret' | 'portal' | 'tree';
  x: number;
  y: number;
  label: string;
  action: () => void;
}

interface LiveGift {
  id: string;
  x: number;
  y: number;
  sprite: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  collected: boolean;
}

interface LiveChest {
  id: string;
  itemId: string;
  x: number;
  y: number;
  loot: Array<{ id: string; count: number }>;
  sprite: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Image;
  opened: boolean;
}

interface LiveLandmark {
  id: string;
  name: string;
  x: number;
  y: number;
  sprite: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Image;
  lit: boolean;
  questTarget: string | null;
  pickupItemId: string | null;
}

interface LiveSecret {
  id: string;
  name: string;
  x: number;
  y: number;
  glow: Phaser.GameObjects.Image;
  found: boolean;
}

interface Projectile {
  sprite: Phaser.GameObjects.Arc;
  vx: number;
  vy: number;
  damage: number;
  fromPlayer: boolean;
  expiresAt: number;
}

const NPC_SPRITE_FALLBACK: Record<string, string> = {
  npc_guide: 'npc_guide',
  npc_hearth: 'npc_hearth',
  npc_sysadmin: 'npc_sysadmin_fb',
  npc_student: 'npc_student_fb',
  npc_gamer: 'npc_gamer_fb',
  npc_mentor: 'npc_mentor_fb',
  npc_birthday: 'npc_birthday_fb',
};

const ENEMY_SPRITE_FALLBACK: Record<string, string> = {
  critical_bug: 'enemy_critical_bug',
  merge_conflict: 'enemy_merge_conflict',
  procrastination: 'enemy_procrastination',
  broken_backup: 'enemy_broken_backup',
  deadline: 'boss_deadline',
  session: 'boss_session',
  lab_assignment: 'enemy_lab_assignment_fb',
  code_review: 'enemy_code_review_fb',
  senior_code_review: 'enemy_code_review_fb',
  sleep_deprivation: 'enemy_sleep_deprivation_fb',
  dns_glitch: 'enemy_dns_glitch_fb',
  high_ping: 'enemy_high_ping_fb',
  packet_loss: 'enemy_high_ping_fb',
  syntax_error: 'enemy_syntax_error_fb',
  hackathon_crunch: 'enemy_hackathon_crunch_fb',
  prod_incident: 'enemy_prod_incident_fb',
  alert_storm: 'enemy_prod_incident_fb',
};

export class WorldScene extends Phaser.Scene {
  private session!: GameSession;
  private tileSize = 32;
  private currentMap!: GeneratedZoneMap;
  private zoneDef!: ZoneDef;

  private player!: Phaser.GameObjects.Image;
  private playerShadow!: Phaser.GameObjects.Image;
  private playerGlow!: Phaser.GameObjects.Image;
  private promptBadge!: Phaser.GameObjects.Container;
  private promptText!: Phaser.GameObjects.Text;
  private vx = 0;
  private vy = 0;
  private facing = { x: 1, y: 0 };
  private attackCooldownUntil = 0;
  private dashCooldownUntil = 0;
  private dashUntil = 0;
  private hurtCooldownUntil = 0;
  private lastTrackAt = 0;
  private lastSaveAt = 0;
  private lastHudAt = 0;
  private lastMinimapAt = 0;

  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private mobileInput = { dx: 0, dy: 0 };
  private uiBlocked = false;

  private worldGroup!: Phaser.GameObjects.Group;
  private fogCanvas!: HTMLCanvasElement;
  private fogCtx!: CanvasRenderingContext2D;
  private fogTextureKey = 'fog_live';
  private fogSprite?: Phaser.GameObjects.Image;

  private npcs: LiveNPC[] = [];
  private enemies: LiveEnemy[] = [];
  private gifts: LiveGift[] = [];
  private chests: LiveChest[] = [];
  private landmarks: LiveLandmark[] = [];
  private secrets: LiveSecret[] = [];
  private portals: Array<{ conn: ZoneConnection; x: number; y: number; sprite: Phaser.GameObjects.Image }> = [];
  private projectiles: Projectile[] = [];
  private nearestTarget: InteractTarget | null = null;
  private unsubs: Array<() => void> = [];
  private zoneTimers: Phaser.Time.TimerEvent[] = [];
  private snowEmitter?: Phaser.GameObjects.Particles.ParticleEmitter;
  private atmosphereOverlay?: Phaser.GameObjects.Rectangle;
  private activeBoss: LiveEnemy | null = null;
  private isTransitioning = false;

  constructor() {
    super('WorldScene');
  }

  create(): void {
    this.session = this.registry.get('session') as GameSession;
    this.tileSize = this.session.registry.data.maps.world.tileSize || 32;
    this.worldGroup = this.add.group();

    this.setupInput();
    this.loadZone(this.session.state.currentZone, this.session.state.playerPos);

    // Keep camera dynamically zoomed so ZERO dark empty bars appear at 70%, 100%, or ultrawide zoom!
    const onResize = () => this.applyResponsiveZoom();
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => this.scale.off('resize', onResize));

    this.unsubs.push(
      EventBus.on('mobile:input', (p) => {
        this.mobileInput = p;
      }),
      EventBus.on('mobile:action', ({ action }) => {
        if (this.uiBlocked) return;
        if (action === 'interact') this.tryInteract();
        if (action === 'attack') this.tryAttack();
        if (action === 'dash') this.tryDash();
      }),
      EventBus.on('ui:state', ({ blocked }) => {
        this.uiBlocked = blocked;
      }),
      EventBus.on('game:replay-ending', () => {
        this.scene.start('EndingScene');
      }),
    );

    this.events.once('shutdown', () => {
      this.unsubs.forEach((u) => u());
      this.unsubs = [];
      this.session.persist();
    });

    EventBus.emit('hud:update');
  }

  private setupInput(): void {
    const kb = this.input.keyboard;
    if (!kb) return;
    this.cursors = kb.createCursorKeys();
    this.keys = {
      w: kb.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      a: kb.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      s: kb.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      d: kb.addKey(Phaser.Input.Keyboard.KeyCodes.D),
      e: kb.addKey(Phaser.Input.Keyboard.KeyCodes.E),
      space: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
      shift: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT),
      i: kb.addKey(Phaser.Input.Keyboard.KeyCodes.I),
      m: kb.addKey(Phaser.Input.Keyboard.KeyCodes.M),
      q: kb.addKey(Phaser.Input.Keyboard.KeyCodes.Q),
      esc: kb.addKey(Phaser.Input.Keyboard.KeyCodes.ESC),
    };

    this.keys.e?.on('down', () => {
      if (!this.uiBlocked) this.tryInteract();
    });
    this.keys.space?.on('down', () => {
      if (!this.uiBlocked) this.tryAttack();
    });
    this.keys.shift?.on('down', () => {
      if (!this.uiBlocked) this.tryDash();
    });
    this.keys.i?.on('down', () => EventBus.emit('ui:toggle', { panel: 'inventory' }));
    this.keys.m?.on('down', () => EventBus.emit('ui:toggle', { panel: 'map' }));
    this.keys.q?.on('down', () => EventBus.emit('ui:toggle', { panel: 'quests' }));
    this.keys.esc?.on('down', () => EventBus.emit('ui:toggle', { panel: 'settings' }));
    const hKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.H);
    hKey.on('down', () => {
      if (this.uiBlocked) return;
      const res = this.session.inventory.useItem('coffee');
      if (res.used) {
        this.session.audio.playSfx('heal');
        EventBus.emit('toast', { text: res.message, tone: 'warm', icon: '☕' });
        EventBus.emit('hud:update');
      }
    });
  }

  private clearZone(): void {
    // Bug #12 fix: cleanly destroy all looping campfire timers on zone change!
    this.zoneTimers.forEach((t) => t.remove(false));
    this.zoneTimers = [];
    this.worldGroup.clear(true, true);
    this.npcs = [];
    this.enemies = [];
    this.gifts = [];
    this.chests = [];
    this.landmarks = [];
    this.secrets = [];
    this.portals = [];
    this.projectiles.forEach((p) => p.sprite.destroy());
    this.projectiles = [];
    this.activeBoss = null;
    this.snowEmitter?.destroy();
    this.atmosphereOverlay?.destroy();
    this.fogSprite?.destroy();
    EventBus.emit('boss:hud', { active: false });
  }

  private loadZone(zoneId: ZoneId, spawnTile?: { x: number; y: number }): void {
    this.clearZone();
    const zone = this.session.registry.getZone(zoneId);
    if (!zone) return;

    this.zoneDef = zone;
    this.session.state.currentZone = zone.id;
    const npcDefs = this.session.registry.getNPCsInZone(zone.id);
    this.currentMap = this.session.mapSystem.generate(
      zone,
      this.tileSize,
      npcDefs.map((n) => n.position),
    );
    this.session.fog.initZone(zone);

    const worldW = this.currentMap.width * this.tileSize;
    const worldH = this.currentMap.height * this.tileSize;
    this.cameras.main.setBounds(0, 0, worldW, worldH);

    // 1. Render seamless snow base + ORGANIC soft snow path splats (NO ugly grey square boxes!)
    for (let y = 0; y < this.currentMap.height; y++) {
      for (let x = 0; x < this.currentMap.width; x++) {
        const kind = this.currentMap.terrain[y]?.[x] ?? 'snow';
        const px = x * this.tileSize + 16;
        const py = y * this.tileSize + 16;
        const baseTex =
          kind === 'ice'
            ? 'tile_ice'
            : kind === 'camp'
              ? 'tile_camp'
              : kind === 'clearing'
                ? 'tile_clearing'
                : `tile_snow_${(x * 7 + y * 13) % 4}`;
        const tile = this.add.image(px, py, baseTex).setDepth(0);
        this.worldGroup.add(tile);
        if (kind === 'path') {
          const jx = (((x * 19 + y * 7) % 11) - 5) * 1.1;
          const jy = (((x * 13 + y * 23) % 11) - 5) * 1.1;
          const splat = this.add.image(px + jx, py + jy, 'fx_path_splat').setScale(0.92 + ((x + y) % 3) * 0.08).setAlpha(0.72).setDepth(0.4);
          this.worldGroup.add(splat);
        }
      }
    }

    // Subtle scattered snowdrifts & frosted shrubs for living depth
    for (let y = 2; y < this.currentMap.height - 2; y++) {
      for (let x = 2; x < this.currentMap.width - 2; x++) {
        if (this.currentMap.obstacles[y]?.[x]) continue;
        const kind = this.currentMap.terrain[y]?.[x];
        if (kind !== 'snow' && kind !== 'clearing') continue;
        const h = (x * 73856093 ^ y * 19349663) >>> 0;
        const r = h % 100;
        if (r < 5) {
          const drift = this.add.image(x * this.tileSize + 16, y * this.tileSize + 18, 'prop_drift').setScale(0.7 + (r % 3) * 0.16).setAlpha(0.78).setDepth(0.8);
          this.worldGroup.add(drift);
        } else if (r === 50 && Math.hypot(x - zone.spawnPoint.x, y - zone.spawnPoint.y) > 4) {
          const sh = this.add.image(x * this.tileSize + 16, y * this.tileSize + 24, 'fx_shadow').setScale(0.55, 0.32).setDepth(1.2);
          const bush = this.add.image(x * this.tileSize + 16, y * this.tileSize + 14, 'prop_bush').setScale(0.85 + (h % 4) * 0.07).setDepth(y * this.tileSize + 10);
          this.worldGroup.addMultiple([sh, bush]);
        }
      }
    }

    // 2. Decorative campfires & ornate lanterns with BOTH ground warm pools (depth 1.5)
    //    AND high-depth additive volumetric bloom (depth 9120) so light visibly bathes the snow!
    for (const cf of this.currentMap.campfires) {
      const px = cf.x * this.tileSize + 16;
      const py = cf.y * this.tileSize + 16;
      const groundPool = this.add.image(px, py + 4, 'fx_glow_warm').setScale(2.3).setAlpha(0.55).setDepth(1.5);
      const sh = this.add.image(px, py + 8, 'fx_shadow').setScale(0.95, 0.52).setDepth(2);
      const fire = this.add.image(px, py, 'prop_campfire_0').setDepth(py);
      const bloom = this.add
        .image(px, py - 6, 'fx_glow_warm')
        .setScale(2.1)
        .setAlpha(0.28)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(9120);
      this.tweens.add({ targets: [groundPool, bloom], scale: '+=0.18', alpha: '+=0.08', duration: 540, yoyo: true, repeat: -1 });
      const ft = this.time.addEvent({
        delay: 240,
        loop: true,
        callback: () => {
          if (fire.active) fire.setTexture(fire.texture.key === 'prop_campfire_0' ? 'prop_campfire_1' : 'prop_campfire_0');
        },
      });
      this.zoneTimers.push(ft);
      // Rising cozy golden ember sparks!
      const embers = this.add.particles(px, py - 8, 'fx_ember', {
        x: { min: -10, max: 10 },
        y: 0,
        speedY: { min: -38, max: -16 },
        speedX: { min: -10, max: 10 },
        scale: { start: 0.72, end: 0 },
        alpha: { start: 0.9, end: 0 },
        lifespan: 1400,
        frequency: 190,
      });
      embers.setDepth(9130);
      this.worldGroup.addMultiple([groundPool, sh, fire, bloom, embers]);
    }

    for (const ln of this.currentMap.lanterns) {
      const px = ln.x * this.tileSize + 16;
      const py = ln.y * this.tileSize + 16;
      const groundPool = this.add.image(px + 6, py + 12, 'fx_glow_warm').setScale(1.85).setAlpha(0.48).setDepth(1.5);
      const sh = this.add.image(px, py + 14, 'fx_shadow').setScale(0.48, 0.3).setDepth(2);
      const post = this.add.image(px, py - 14, 'prop_lantern').setScale(0.95).setDepth(py);
      const bloom = this.add
        .image(px + 10, py - 18, 'fx_glow_warm')
        .setScale(1.55)
        .setAlpha(0.32)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(9120);
      this.tweens.add({ targets: [groundPool, bloom], alpha: '+=0.07', duration: 1500 + Math.random() * 600, yoyo: true, repeat: -1 });
      this.worldGroup.addMultiple([groundPool, sh, post, bloom]);
    }

    // 3. Organic jittered multi-variant winter pine trees & boulders (tight ±2px jitter matches collision hitbox!)
    for (const t of this.currentMap.trees) {
      const h = (Math.imul(t.x, 19349663) ^ Math.imul(t.y, 83492791)) >>> 0;
      const jx = (h % 5) - 2;
      const jy = ((h >> 4) % 5) - 2;
      const px = t.x * this.tileSize + 16 + jx;
      const py = t.y * this.tileSize + 16 + jy;
      const sc = t.scale * (0.9 + ((h >> 8) % 24) / 100);
      const sh = this.add.image(px + 3, py + 12, 'fx_shadow').setScale(1.0 * sc, 0.54 * sc).setDepth(2);
      const tree = this.add
        .image(px, py - 24 * sc, `prop_pine_${t.variant % 4}`)
        .setScale(sc)
        .setFlipX((h & 1) === 1)
        .setDepth(py + 12);
      this.worldGroup.addMultiple([sh, tree]);
    }
    for (const r of this.currentMap.rocks) {
      const px = r.x * this.tileSize + 16;
      const py = r.y * this.tileSize + 16;
      const sh = this.add.image(px + 2, py + 7, 'fx_shadow').setScale(0.84 * r.scale, 0.5 * r.scale).setDepth(2);
      const rock = this.add.image(px, py - 2, 'prop_rock').setScale(r.scale).setDepth(py);
      this.worldGroup.addMultiple([sh, rock]);
    }

    // Special festive giant tree in Birthday Clearing
    if (zone.id === 'birthday_clearing') {
      const tx = (this.currentMap.width * 0.5) * this.tileSize;
      const ty = (this.currentMap.height * 0.46) * this.tileSize;
      const sh = this.add.image(tx, ty + 48, 'fx_shadow').setScale(2.8, 1.3).setDepth(2);
      const glow = this.add
        .image(tx, ty - 20, 'fx_glow_warm')
        .setScale(3.6)
        .setAlpha(0.32)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(9120);
      const btree = this.add.image(tx, ty - 22, 'prop_birthday_tree').setScale(0.95).setDepth(ty + 30);
      this.worldGroup.addMultiple([sh, glow, btree]);
    }

    // 4. Portals connecting zones
    for (const conn of zone.connections) {
      const px = conn.from.x * this.tileSize + 16;
      const py = conn.from.y * this.tileSize + 16;
      const unlocked = this.session.canEnterZone(conn.targetZone, conn.requiredQuest).ok;
      const sp = this.add
        .image(px, py, 'prop_portal')
        .setScale(1.1)
        .setAlpha(unlocked ? 0.95 : 0.48)
        .setTint(unlocked ? 0x93e6ff : 0x94a3b8)
        .setDepth(py - 2);
      this.tweens.add({ targets: sp, angle: 360, duration: 9000, repeat: -1 });
      const glow = this.add
        .image(px, py, unlocked ? 'fx_glow_cool' : 'fx_glow_warm')
        .setScale(1.3)
        .setAlpha(unlocked ? 0.42 : 0.2)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(26);
      this.portals.push({ conn, x: px, y: py, sprite: sp });
      this.worldGroup.addMultiple([sp, glow]);
    }

    // 5. Gifts (opening unique wishes for Maksym!)
    for (const g of zone.spawns.gifts) {
      const collected = this.session.state.openedGiftIds.includes(g.id);
      if (collected) continue;
      const px = g.position.x * this.tileSize + 16;
      const py = g.position.y * this.tileSize + 16;
      const sh = this.add.image(px, py + 11, 'fx_shadow').setScale(0.65, 0.38).setDepth(2);
      const glow = this.add
        .image(px, py, 'fx_glow_warm')
        .setScale(1.15)
        .setAlpha(0.45)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(1.6);
      const sp = this.add.image(px, py, 'item_gift').setScale(0.36).setDepth(py);
      this.tweens.add({ targets: sp, y: py - 5, duration: 1200 + Math.random() * 400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.gifts.push({ id: g.id, x: px, y: py, sprite: sp, glow, shadow: sh, collected: false });
      this.worldGroup.addMultiple([sh, glow, sp]);
    }

    // 6. Treasure chests
    for (const ch of zone.spawns.chests) {
      const opened = this.session.state.openedChestIds.includes(ch.id);
      const px = ch.position.x * this.tileSize + 16;
      const py = ch.position.y * this.tileSize + 16;
      const tex = opened
        ? 'prop_chest_open'
        : ch.itemId === 'chest_gold' || ch.itemId === 'chest_festive'
          ? 'prop_chest_gold'
          : ch.itemId === 'chest_silver'
            ? 'prop_chest_silver'
            : 'prop_chest_bronze';
      const sh = this.add.image(px, py + 11, 'fx_shadow').setScale(0.68, 0.38).setDepth(2);
      const glow = this.add
        .image(px, py, 'fx_glow_warm')
        .setScale(0.95)
        .setAlpha(opened ? 0 : 0.34)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(py - 1);
      const sp = this.add.image(px, py, tex).setScale(0.95).setDepth(py);
      this.chests.push({ id: ch.id, itemId: ch.itemId, x: px, y: py, loot: ch.loot, sprite: sp, glow, opened });
      this.worldGroup.addMultiple([sh, glow, sp]);
    }

    // 7. Quest landmarks (peace lanterns, ice beacons, research beacons, server shrine, hackathon stage)
    //    AND guaranteed world quest item pickups (study_notes, backup_drive, pitch_deck -> ZERO soft-locks!)
    for (const lm of zone.spawns.landmarks) {
      const idLow = lm.id.toLowerCase();
      const pickupItemId = lm.itemId ?? null;
      const questTarget = pickupItemId
        ? null
        : lm.type === 'peace_lantern' || idLow.startsWith('peace_lantern')
          ? 'peace_lantern'
          : lm.type === 'ice_beacon' || idLow.startsWith('ice_beacon')
            ? 'ice_beacon'
            : lm.type === 'research_beacon' || idLow.startsWith('research_beacon')
              ? 'research_beacon'
              : idLow === 'server_shrine'
                ? 'server_shrine'
                : idLow === 'hackathon_stage'
                  ? 'hackathon_stage'
                  : idLow === 'lake_north_gate'
                    ? 'lake_north_gate'
                    : null;

      const lit = this.session.state.litLandmarkIds.includes(lm.id);
      if (pickupItemId && lit) continue;
      // Skip non-quest decorative landmarks so they don't render as gray boxes behind NPC markers!
      if (!pickupItemId && !questTarget) continue;

      const itemDef = pickupItemId ? this.session.registry.getItem(pickupItemId) : undefined;
      const defaultLabel = pickupItemId
        ? `Підібрати: ${itemDef?.name ?? pickupItemId}`
        : questTarget === 'peace_lantern'
          ? 'Запалити ліхтарик миру й тепла'
          : questTarget === 'ice_beacon'
            ? 'Запалити крижаний маяк'
            : questTarget === 'research_beacon'
              ? 'Зняти показники маяка'
              : questTarget === 'server_shrine'
                ? 'Відновити аптайм сервера'
                : questTarget === 'hackathon_stage'
                  ? 'Виступити на сцені хакатону'
                  : questTarget === 'lake_north_gate'
                    ? 'Відкрити північний берег'
                    : lm.name ?? 'Оглянути';

      const px = lm.position.x * this.tileSize + 16;
      const py = lm.position.y * this.tileSize + 16;
      const sh = this.add.image(px, py + 12, 'fx_shadow').setScale(0.5, 0.3).setDepth(2);
      const tex = pickupItemId
        ? 'item_star'
        : lit
          ? questTarget === 'peace_lantern'
            ? 'prop_beacon_peace'
            : 'prop_beacon_on'
          : 'prop_beacon_off';
      const sp = this.add
        .image(px, py - (pickupItemId ? 2 : 8), tex)
        .setScale(pickupItemId ? 0.28 : 0.92)
        .setDepth(py);
      if (pickupItemId) {
        this.tweens.add({ targets: sp, y: py - 7, duration: 1050 + Math.random() * 350, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
      const glow = this.add
        .image(px, py - (pickupItemId ? 2 : 14), questTarget === 'peace_lantern' || pickupItemId ? 'fx_glow_cool' : 'fx_glow_warm')
        .setScale(pickupItemId ? 0.9 : 1.35)
        .setAlpha(pickupItemId ? 0.38 : lit ? 0.48 : 0.08)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(27);
      this.landmarks.push({
        id: lm.id,
        name: lm.name ?? defaultLabel,
        x: px,
        y: py,
        sprite: sp,
        glow,
        lit,
        questTarget,
        pickupItemId,
      });
      this.worldGroup.addMultiple([sh, sp, glow]);
    }

    // 8. Secret passages
    for (const sec of zone.spawns.secretPassages) {
      const found = this.session.state.foundSecretIds.includes(sec.id);
      const px = sec.position.x * this.tileSize + 16;
      const py = sec.position.y * this.tileSize + 16;
      const glow = this.add
        .image(px, py, 'fx_glow_cool')
        .setScale(found ? 0.55 : 0.95)
        .setAlpha(found ? 0.14 : 0.34)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(py);
      this.tweens.add({ targets: glow, alpha: 0.45, duration: 950, yoyo: true, repeat: -1 });
      this.secrets.push({ id: sec.id, name: sec.name ?? 'Таємна схованка', x: px, y: py, glow, found });
      this.worldGroup.add(glow);
    }

    // 9. NPCs with soft contact shadows and animated quest indicators
    for (const nd of npcDefs) {
      const px = nd.position.x * this.tileSize + 16;
      const py = nd.position.y * this.tileSize + 16;
      const sh = this.add.image(px, py + 18, 'fx_shadow').setScale(0.75, 0.42).setDepth(2);
      const preferredKey = NPC_SPRITE_FALLBACK[nd.id] ?? 'npc_guide';
      const texKey = this.textures.exists(preferredKey) ? preferredKey : 'npc_guide';
      const isAi = texKey === 'npc_guide' || texKey === 'npc_hearth';
      const sp = this.add.image(px, py - 6, texKey).setScale(isAi ? 0.54 : 0.82).setDepth(py);
      this.tweens.add({ targets: sp, y: py - 9, duration: 1500 + Math.random() * 400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      const marker = this.add
        .text(px, py - 48, '!', {
          fontFamily: 'Nunito, system-ui, sans-serif',
          fontSize: '18px',
          fontStyle: 'bold',
          color: '#fde047',
          stroke: '#0f172a',
          strokeThickness: 5,
        })
        .setOrigin(0.5)
        .setDepth(py + 60);
      this.tweens.add({ targets: marker, y: py - 54, duration: 680, yoyo: true, repeat: -1 });
      this.npcs.push({ def: nd, sprite: sp, marker, x: px, y: py });
      this.worldGroup.addMultiple([sh, sp, marker]);
    }

    // 10. Enemies & Bosses (including 3-phase Session in Ice Fortress!)
    for (const es of zone.spawns.enemies) {
      const def = this.session.registry.getEnemy(es.id);
      if (!def) continue;
      if (def.tier === 'boss' && this.session.state.stats.bossesDefeated.includes(def.id)) continue;
      const count = es.count ?? 1;
      for (let i = 0; i < count; i++) {
        const ox = count > 1 ? Math.cos((i / count) * Math.PI * 2) * 34 : 0;
        const oy = count > 1 ? Math.sin((i / count) * Math.PI * 2) * 28 : 0;
        const px = es.position.x * this.tileSize + 16 + ox;
        const py = es.position.y * this.tileSize + 16 + oy;
        this.spawnEnemy(def, px, py);
      }
    }

    // 11. Player Maksym on snowboard + grounded AO + warm personal lantern aura
    const spTile = spawnTile ?? zone.spawnPoint;
    const ppx = spTile.x * this.tileSize + 16;
    const ppy = spTile.y * this.tileSize + 16;
    this.playerShadow = this.add.image(ppx, ppy + 17, 'fx_shadow').setScale(0.84, 0.44).setDepth(3);
    this.playerGlow = this.add
      .image(ppx, ppy, 'fx_glow_warm')
      .setScale(this.session.inventory.has('lantern') ? 1.8 : 1.15)
      .setAlpha(0.32)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(1.6);
    this.player = this.add.image(ppx, ppy - 6, 'hero_maksym').setScale(0.54).setDepth(ppy);
    this.worldGroup.addMultiple([this.playerShadow, this.playerGlow, this.player]);

    // Interact prompt floating badge (matches bright Nordic daylight theme — uses clean Graphics pill!)
    this.promptText = this.add
      .text(0, 0, '', {
        fontFamily: 'Manrope, system-ui, sans-serif',
        fontSize: '12.5px',
        fontStyle: 'bold',
        color: '#162e45',
        resolution: 2,
      })
      .setOrigin(0.5);
    const bgGfx = this.add.graphics();
    this.promptBadge = this.add.container(ppx, ppy - 46, [bgGfx, this.promptText]).setDepth(10000).setVisible(false);
    this.worldGroup.add(this.promptBadge);

    // 12. Subtle luminous Alpine daylight tint (bright, warm, inviting — NOT dark gloomy navy!)
    const tintColor = zone.id === 'ice_fortress' ? 0xc6e2f5 : zone.id === 'frozen_lake' ? 0xd2ebfa : 0xeaf2f8;
    this.atmosphereOverlay = this.add
      .rectangle(worldW / 2, worldH / 2, worldW, worldH, tintColor, zone.id === 'birthday_clearing' ? 0.03 : 0.05)
      .setDepth(9000);

    // 13. Full-viewport camera-locked falling winter snow particles!
    const vw = this.scale.width;
    const vh = this.scale.height;
    this.snowEmitter = this.add.particles(0, 0, 'fx_snow', {
      x: { min: -40, max: vw + 80 },
      y: { min: -20, max: vh },
      lifespan: 5800,
      speedX: { min: -42, max: -12 },
      speedY: { min: 34, max: 78 },
      scale: { start: 0.38, end: 0.88 },
      alpha: { start: 0.78, end: 0.12 },
      quantity: Math.max(2, Math.round(zone.visualProfile.ambientParticles.snowfallDensity * 4)),
      frequency: 110,
    });
    this.snowEmitter.setScrollFactor(0).setDepth(9500);

    // 14. Soft atmospheric Nordic mist Fog of War (light & dreamy, never muddy grey!)
    this.initFogLayer(worldW, worldH);
    const revealTiles = this.session.inventory.has('lantern')
      ? zone.fogOfWar.revealRadius + 4.5
      : zone.fogOfWar.revealRadius + 2.5;
    this.revealFogAt(ppx, ppy, revealTiles);

    // Keep camera zoom covering the entire viewport (ZERO black/dark sidebars on ultrawide or 70% zoom!)
    this.applyResponsiveZoom();
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
    this.cameras.main.fadeIn(320, 12, 22, 38);

    // Music mode (REAL CC0 cozy winter music tracks!)
    if (zone.id === 'birthday_clearing') {
      this.session.audio.setMusicMode('celebration');
    } else if (zone.id === 'frozen_lake') {
      this.session.audio.setMusicMode('lake');
    } else if (this.enemies.some((e) => e.def.tier === 'boss')) {
      this.session.audio.setMusicMode('boss');
    } else {
      this.session.audio.setMusicMode('winter');
    }

    this.refreshNpcMarkers();
    EventBus.emit('zone:change', { zoneId: zone.id, name: zone.name });
    this.triggerZoneEvents(zone.id);
    this.paintMinimap();
  }

  private applyResponsiveZoom(): void {
    if (!this.currentMap) return;
    const worldW = this.currentMap.width * this.tileSize;
    const worldH = this.currentMap.height * this.tileSize;
    const vw = this.scale.width || window.innerWidth;
    const vh = this.scale.height || window.innerHeight;
    const minFillZoom = Math.max(vw / Math.max(1, worldW), vh / Math.max(1, worldH)) * 1.04;
    const preferred = vw < 520 ? 0.88 : 1.08;
    this.cameras.main.setZoom(Math.max(preferred, minFillZoom));
  }

  private spawnEnemy(def: EnemyDef, x: number, y: number): void {
    const key = ENEMY_SPRITE_FALLBACK[def.id] ?? `enemy_${def.id}`;
    const tex = this.textures.exists(key) ? key : 'enemy_critical_bug';
    const isBoss = def.tier === 'boss';
    const isElite = def.tier === 'elite';
    const scale = isBoss ? (def.id === 'session' ? 0.56 : 0.72) : isElite ? 0.52 : tex.endsWith('_fb') ? 0.66 : 0.44;

    const shadow = this.add.image(x, y + (isBoss ? 28 : 14), 'fx_shadow').setScale(isBoss ? 1.55 : 0.62, isBoss ? 0.8 : 0.36).setDepth(2);
    const sprite = this.add.image(x, y - 4, tex).setScale(scale).setDepth(y);
    const telegraph = this.add.circle(x, y, def.attackRange * 0.72, 0xef4444, 0.0).setStrokeStyle(2, 0xfbbf24, 0).setDepth(3);
    const bw = isBoss ? 76 : 42;
    const hpBarBg = this.add.rectangle(x, y - (isBoss ? 68 : 34), bw, 6, 0x0f172a, 0.85).setDepth(9001);
    const hpBar = this.add.rectangle(x - bw / 2 + 1, y - (isBoss ? 68 : 34), bw - 2, 4, isBoss ? 0xf59e0b : 0xf43f5e, 1).setOrigin(0, 0.5).setDepth(9002);

    const enemy: LiveEnemy = {
      id: `${def.id}_${Math.random().toString(36).slice(2, 7)}`,
      def,
      sprite,
      shadow,
      hpBarBg,
      hpBar,
      telegraph,
      hp: def.hp,
      maxHp: def.hp,
      homeX: x,
      homeY: y,
      vx: 0,
      vy: 0,
      lastAttackAt: 0,
      windupUntil: 0,
      hitFlashUntil: 0,
      phaseIndex: 0,
      alive: true,
    };
    this.enemies.push(enemy);
    this.worldGroup.addMultiple([shadow, telegraph, sprite, hpBarBg, hpBar]);
  }

  private initFogLayer(worldW: number, worldH: number): void {
    const scale = 0.25; // crisp, silky soft feather & super fast on mobile!
    const fw = Math.max(64, Math.round(worldW * scale));
    const fh = Math.max(64, Math.round(worldH * scale));
    if (!this.fogCanvas) {
      this.fogCanvas = document.createElement('canvas');
    }
    this.fogCanvas.width = fw;
    this.fogCanvas.height = fh;
    const ctx = this.fogCanvas.getContext('2d');
    if (!ctx) return;
    this.fogCtx = ctx;

    // Fill with dreamy bright mountain-cloud mist (soft frosted clouds, NOT depressing black!)
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = this.zoneDef.fogOfWar.enabled ? 'rgba(222, 236, 248, 0.54)' : 'rgba(222, 236, 248, 0)';
    ctx.fillRect(0, 0, fw, fh);

    // Re-carve previously explored tiles from save state
    ctx.globalCompositeOperation = 'destination-out';
    const tileW = fw / this.currentMap.width;
    const tileH = fh / this.currentMap.height;
    for (let ty = 0; ty < this.currentMap.height; ty++) {
      for (let tx = 0; tx < this.currentMap.width; tx++) {
        if (this.session.fog.isExplored(tx, ty)) {
          ctx.beginPath();
          ctx.arc((tx + 0.5) * tileW, (ty + 0.5) * tileH, tileW * 1.15, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    if (this.textures.exists(this.fogTextureKey)) {
      this.textures.remove(this.fogTextureKey);
    }
    this.textures.addCanvas(this.fogTextureKey, this.fogCanvas);
    this.fogSprite = this.add.image(worldW / 2, worldH / 2, this.fogTextureKey).setDisplaySize(worldW, worldH).setDepth(9200);
  }

  private revealFogAt(worldX: number, worldY: number, radiusTiles: number): void {
    const tx = worldX / this.tileSize;
    const ty = worldY / this.tileSize;
    const changed = this.session.fog.reveal(tx, ty, radiusTiles);
    if (!changed || !this.zoneDef.fogOfWar.enabled) return;

    const fw = this.fogCanvas.width;
    const fh = this.fogCanvas.height;
    const cx = (tx / this.currentMap.width) * fw;
    const cy = (ty / this.currentMap.height) * fh;
    const r = (radiusTiles / this.currentMap.width) * fw * 1.35;
    const g = this.fogCtx.createRadialGradient(cx, cy, r * 0.35, cx, cy, r);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    this.fogCtx.globalCompositeOperation = 'destination-out';
    this.fogCtx.fillStyle = g;
    this.fogCtx.beginPath();
    this.fogCtx.arc(cx, cy, r, 0, Math.PI * 2);
    this.fogCtx.fill();

    const tex = this.textures.get(this.fogTextureKey) as Phaser.Textures.CanvasTexture;
    tex?.refresh();
  }

  private isSolid(worldX: number, worldY: number): boolean {
    const tx = Math.floor(worldX / this.tileSize);
    const ty = Math.floor(worldY / this.tileSize);
    if (tx < 0 || ty < 0 || tx >= this.currentMap.width || ty >= this.currentMap.height) return true;
    return this.currentMap.obstacles[ty]?.[tx] ?? false;
  }

  private isSolidBox(cx: number, cy: number, halfSize = 9): boolean {
    return (
      this.isSolid(cx - halfSize, cy - halfSize * 0.5) ||
      this.isSolid(cx + halfSize, cy - halfSize * 0.5) ||
      this.isSolid(cx - halfSize, cy + halfSize * 0.5) ||
      this.isSolid(cx + halfSize, cy + halfSize * 0.5)
    );
  }

  private terrainAt(worldX: number, worldY: number): string {
    const tx = Math.floor(worldX / this.tileSize);
    const ty = Math.floor(worldY / this.tileSize);
    return this.currentMap.terrain[ty]?.[tx] ?? 'snow';
  }

  private spawnFloatingText(x: number, y: number, text: string, color = '#fde68a', size = 14): void {
    const t = this.add
      .text(x, y, text, {
        fontFamily: 'Nunito, system-ui, sans-serif',
        fontSize: `${size}px`,
        fontStyle: 'bold',
        color,
        stroke: '#0f172a',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(10005);
    this.tweens.add({
      targets: t,
      y: y - 34,
      alpha: 0,
      duration: 920,
      ease: 'Cubic.easeOut',
      onComplete: () => t.destroy(),
    });
  }

  private tryDash(): void {
    const now = performance.now();
    if (now < this.dashCooldownUntil || this.session.state.stamina < 18) return;
    this.session.state.stamina -= 18;
    this.dashUntil = now + 200;
    this.dashCooldownUntil = now + 900;
    this.session.audio.playSfx('dash');
    const burst = this.add.particles(this.player.x, this.player.y + 10, 'fx_snow', {
      speed: { min: 40, max: 130 },
      angle: { min: 0, max: 360 },
      scale: { start: 0.9, end: 0 },
      lifespan: 420,
      emitting: false,
    });
    burst.setDepth(9400);
    burst.explode(14);
    this.time.delayedCall(500, () => burst.destroy());
    EventBus.emit('hud:update');
  }

  private tryAttack(): void {
    const now = performance.now();
    if (now < this.attackCooldownUntil) return;
    this.attackCooldownUntil = now + 330;
    this.session.audio.playSfx('attack');

    const atkAngle = Math.atan2(this.facing.y, this.facing.x);
    const arcX = this.player.x + Math.cos(atkAngle) * 34;
    const arcY = this.player.y + Math.sin(atkAngle) * 30;
    const slash = this.add.circle(arcX, arcY, 28, this.session.state.equipped.weapon === 'debug_hammer' ? 0xffbe55 : 0x7dd3fc, 0.45).setDepth(9100);
    slash.setStrokeStyle(3, 0xffffff, 0.85);
    this.tweens.add({ targets: slash, scale: 1.45, alpha: 0, duration: 200, onComplete: () => slash.destroy() });

    let hitAny = false;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dist = Math.hypot(e.sprite.x - arcX, e.sprite.y - arcY);
      if (dist <= (e.def.tier === 'boss' ? 76 : 52)) {
        hitAny = true;
        let dmg = this.session.getPlayerAttack();
        const isBug = e.def.id.includes('bug') || e.def.id.includes('syntax') || e.def.id.includes('typo');
        if (isBug && this.session.state.equipped.weapon === 'debug_hammer') {
          dmg = Math.round(dmg * 1.65);
        }
        const crit = Math.random() < 0.18;
        if (crit) dmg = Math.round(dmg * 1.45);
        dmg = Math.max(6, dmg - Math.floor(e.def.defense * 0.45));

        e.hp -= dmg;
        e.hitFlashUntil = now + 130;
        e.sprite.setTint(0xffffff);
        const ka = Math.atan2(e.sprite.y - this.player.y, e.sprite.x - this.player.x);
        const kDist = e.def.tier === 'boss' ? 5 : 14;
        const knx = e.sprite.x + Math.cos(ka) * kDist;
        const kny = e.sprite.y + Math.sin(ka) * kDist;
        if (!this.isSolidBox(knx, e.sprite.y, 10)) e.sprite.x = knx;
        if (!this.isSolidBox(e.sprite.x, kny, 10)) e.sprite.y = kny;

        this.spawnFloatingText(
          e.sprite.x,
          e.sprite.y - 24,
          crit ? `КРИТ! -${dmg}` : isBug && this.session.state.equipped.weapon === 'debug_hammer' ? `FIX! -${dmg}` : `-${dmg}`,
          crit ? '#fde047' : '#ffffff',
          crit ? 17 : 14,
        );

        if (e.def.tier === 'boss' && e.def.phases && e.def.phases.length > 0) {
          const ratio = Math.max(0, e.hp / e.maxHp);
          for (let pi = e.def.phases.length - 1; pi >= 0; pi--) {
            if (ratio <= (e.def.phases[pi]?.hpThreshold ?? 1) && pi > e.phaseIndex) {
              e.phaseIndex = pi;
              EventBus.emit('toast', {
                text: `${e.def.name} → Фаза ${pi + 1}: «${e.def.phases[pi]?.name}»!`,
                tone: 'danger',
                icon: '⚡',
              });
              this.cameras.main.shake(180, 0.008);
            }
          }
        }

        if (e.hp <= 0) {
          this.handleEnemyDefeated(e);
        }
      }
    }

    if (hitAny) {
      this.session.audio.playSfx('hit');
      this.cameras.main.shake(75, 0.004);
    }
  }

  private handleEnemyDefeated(e: LiveEnemy): void {
    e.alive = false;
    const ex = e.sprite.x;
    const ey = e.sprite.y;
    const burst = this.add.particles(ex, ey, 'fx_spark', {
      speed: { min: 45, max: 165 },
      angle: { min: 0, max: 360 },
      scale: { start: 1, end: 0 },
      lifespan: 620,
      tint: e.def.tier === 'boss' ? 0xffd166 : 0x7dd3fc,
      emitting: false,
    });
    burst.setDepth(9600);
    burst.explode(e.def.tier === 'boss' ? 42 : 16);
    this.time.delayedCall(750, () => burst.destroy());

    e.sprite.destroy();
    e.shadow.destroy();
    e.hpBarBg.destroy();
    e.hpBar.destroy();
    e.telegraph.destroy();

    this.session.state.stats.enemiesDefeated += 1;
    this.session.grantXp(e.def.xp);
    this.session.audio.playVoice(e.def.voice.defeat.audio, e.def.voice.defeat.text);

    for (const drop of e.def.drops) {
      if (Math.random() <= drop.chance) {
        if (drop.itemId === 'gift') {
          this.openGiftReward(ex, ey);
        } else if (drop.itemId === 'crystal') {
          this.session.inventory.add('crystal', 1);
          this.session.grantXp(35);
          this.spawnFloatingText(ex, ey - 42, '+1 Кристал (+35 XP)', '#67e8f9', 13);
        } else {
          this.session.inventory.add(drop.itemId, 1);
          const itemDef = this.session.registry.getItem(drop.itemId);
          if (itemDef) {
            this.spawnFloatingText(ex, ey - 42, `+1 ${itemDef.name}`, '#86efac', 13);
          }
        }
      }
    }

    if (e.def.tier === 'boss') {
      if (!this.session.state.stats.bossesDefeated.includes(e.def.id)) {
        this.session.state.stats.bossesDefeated.push(e.def.id);
      }
      EventBus.emit('boss:hud', { active: false });
      EventBus.emit('toast', {
        text: `Браво, Максиме! «${e.def.name}» переможено! 🏆`,
        tone: 'warm',
        icon: '🎉',
      });
      if (e.def.id === 'session') {
        this.session.quests.unlockZone('birthday_clearing');
        this.session.audio.setMusicMode('celebration');
        this.time.delayedCall(1200, () => {
          EventBus.emit('dialogue:open', {
            speaker: 'Максим — Перемога!',
            role: 'Сесію закрито на відмінно!',
            portrait: './assets/bosses/session.png',
            text: e.def.voice.defeat.text,
            audio: e.def.voice.defeat.audio,
            actions: [
              {
                label: '🎄 Вирушити на Святкову Галявину!',
                primary: true,
                onClick: () => {
                  EventBus.emit('dialogue:close');
                  this.scene.start('EndingScene');
                },
              },
            ],
          });
        });
      }
    }

    const doneQuests = this.session.quests.recordEvent({ type: 'defeat', target: e.def.id });
    this.handleCompletedQuests(doneQuests);
    this.session.persist();
    EventBus.emit('hud:update');
  }

  private openGiftReward(x: number, y: number): void {
    const wish = this.session.collection.unlockNextWish(this.zoneDef.id, (url) => this.session.audio.hasVoice(url));
    this.session.state.stats.giftsOpened += 1;
    this.session.inventory.add('gift', 1);
    this.session.grantXp(50);
    this.session.audio.playSfx('gift');

    const burst = this.add.particles(x, y, 'fx_spark', {
      speed: { min: 45, max: 150 },
      scale: { start: 1.05, end: 0 },
      tint: [0xfde047, 0x7dd3fc, 0xfb7185],
      lifespan: 700,
      emitting: false,
    });
    burst.setDepth(9600);
    burst.explode(20);
    this.time.delayedCall(800, () => burst.destroy());

    if (wish) {
      this.session.audio.playVoice(wish.audio, wish.text);
      EventBus.emit('wish:opened', { wishId: wish.id, isNew: true });
    }
    const done = this.session.quests.recordEvent({ type: 'collect', target: 'gift' });
    this.handleCompletedQuests(done);
    this.session.persist();
    EventBus.emit('hud:update');
  }

  private handleCompletedQuests(
    completed: Array<{ id: string; title: string; completeText: string; completeAudio: string; rewards: { unlocksZone?: ZoneId | null } }>,
    depth = 0,
  ): void {
    for (const q of completed) {
      this.session.audio.playSfx('quest');
      this.session.audio.playVoice(q.completeAudio, q.completeText);
      EventBus.emit('quest:updated', { questId: q.id, status: 'completed' });
      EventBus.emit('toast', {
        text: `Квест виконано: «${q.title}»!`,
        tone: 'success',
      });
      if (q.rewards.unlocksZone) {
        const z = this.session.registry.getZone(q.rewards.unlocksZone);
        if (z) {
          EventBus.emit('toast', {
            text: `Відкрито нову локацію: «${z.name}»!`,
            tone: 'warm',
          });
        }
      }
      for (const p of this.portals) {
        const ok = this.session.canEnterZone(p.conn.targetZone, p.conn.requiredQuest).ok;
        p.sprite.setAlpha(ok ? 0.95 : 0.48).setTint(ok ? 0x93e6ff : 0x94a3b8);
      }
      this.refreshNpcMarkers();
    }
    if (depth < 2) {
      const chained = this.session.quests.refreshAllCollects();
      if (chained.length > 0) this.handleCompletedQuests(chained, depth + 1);
    }
  }

  private refreshNpcMarkers(): void {
    for (const n of this.npcs) {
      let hasAvailable = false;
      let hasActive = false;
      for (const qid of n.def.questIds) {
        const st = this.session.quests.getStatus(qid);
        if (st === 'available') hasAvailable = true;
        if (st === 'active') hasActive = true;
      }
      if (hasAvailable) {
        n.marker.setText('!').setColor('#fde047').setVisible(true);
      } else if (hasActive) {
        n.marker.setText('?').setColor('#7dd3fc').setVisible(true);
      } else {
        n.marker.setText('♥').setColor('#fda4af').setVisible(true);
      }
    }
  }

  private talkToNpc(npc: NPCDef): void {
    this.session.audio.playSfx('ui');
    const availableQ = npc.questIds.find((id) => this.session.quests.getStatus(id) === 'available');
    const activeQ = npc.questIds.find((id) => this.session.quests.getStatus(id) === 'active');
    const portraitKey = NPC_SPRITE_FALLBACK[npc.id];
    const portrait = portraitKey === 'npc_guide' || portraitKey === 'npc_hearth' ? `./assets/npcs/${npc.id}.png` : undefined;

    if (availableQ) {
      const q = this.session.quests.getQuest(availableQ);
      if (q) {
        const line = npc.dialogues.find((d) => d.trigger === `quest_offer:${q.id}`) ?? npc.dialogues[0];
        this.session.audio.playVoice(line?.audio ?? q.startAudio);
        EventBus.emit('dialogue:open', {
          speaker: npc.name,
          role: npc.role,
          portrait,
          text: line?.text ?? q.startText,
          audio: line?.audio ?? q.startAudio,
          actions: [
            {
              label: `Прийняти: «${q.title}»`,
              primary: true,
              onClick: () => {
                this.session.quests.startQuest(q.id);
                this.refreshNpcMarkers();
                EventBus.emit('dialogue:close');
                EventBus.emit('toast', { text: `Новий квест: «${q.title}»`, tone: 'warm', icon: '📜' });
                EventBus.emit('hud:update');
              },
            },
            { label: 'Пізніше', onClick: () => EventBus.emit('dialogue:close') },
          ],
        });
        return;
      }
    }

    if (activeQ) {
      const q = this.session.quests.getQuest(activeQ);
      const line = npc.dialogues.find((d) => d.trigger === `quest_progress:${activeQ}`) ?? npc.dialogues[0];
      this.session.audio.playVoice(line?.audio);
      EventBus.emit('dialogue:open', {
        speaker: npc.name,
        role: npc.role,
        portrait,
        text: `${line?.text ?? q?.description ?? ''}`,
        audio: line?.audio,
        actions: [{ label: 'Зрозуміло, рушаймо!', primary: true, onClick: () => EventBus.emit('dialogue:close') }],
      });
      return;
    }

    const line = npc.dialogues[Math.floor(Math.random() * npc.dialogues.length)];
    this.session.audio.playVoice(line?.audio);
    EventBus.emit('dialogue:open', {
      speaker: npc.name,
      role: npc.role,
      portrait,
      text: line?.text ?? 'З Днем народження, Максиме! Нехай у серці завжди буде тепло.',
      audio: line?.audio,
      actions: [
        ...(npc.id === 'npc_birthday'
          ? [
              {
                label: '🎉 Розпочати Святкування!',
                primary: true,
                onClick: () => {
                  EventBus.emit('dialogue:close');
                  this.scene.start('EndingScene');
                },
              },
            ]
          : [{ label: 'Дякую! ❤️', primary: true, onClick: () => EventBus.emit('dialogue:close') }]),
      ],
    });
  }

  private tryInteract(): void {
    if (!this.nearestTarget) return;
    this.nearestTarget.action();
  }

  private triggerZoneEvents(zoneId: ZoneId): void {
    for (const ev of this.session.registry.data.events.events) {
      if (ev.zone !== zoneId || ev.trigger !== 'on_zone_first_enter') continue;
      if (this.session.state.triggeredEventIds.includes(ev.id)) continue;
      this.session.state.triggeredEventIds.push(ev.id);
      this.session.audio.playVoice(ev.audio);
      EventBus.emit('event:banner', { title: ev.title, text: ev.text, audio: ev.audio });
      const grant = ev.effects?.grantItem as { id?: string; count?: number } | undefined;
      if (grant?.id) {
        this.session.inventory.add(grant.id, grant.count ?? 1);
      }
      this.session.persist();
      break;
    }
  }

  private transitionTo(conn: ZoneConnection): void {
    if (this.isTransitioning) return;
    const check = this.session.canEnterZone(conn.targetZone, conn.requiredQuest);
    if (!check.ok) {
      EventBus.emit('toast', { text: check.reason ?? 'Шлях ще зачинено.', tone: 'info', icon: '🔒' });
      return;
    }
    this.isTransitioning = true;
    this.session.audio.playSfx('portal');
    this.session.persist();

    if (conn.targetZone === 'birthday_clearing') {
      this.cameras.main.fadeOut(420, 12, 22, 38);
      this.cameras.main.once('camerafadeoutcomplete', () => {
        this.isTransitioning = false;
        this.scene.start('EndingScene');
      });
      return;
    }

    this.cameras.main.fadeOut(280, 12, 22, 38);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.session.state.playerPos = { x: conn.to.x, y: conn.to.y };
      this.loadZone(conn.targetZone, conn.to);
      this.isTransitioning = false;
    });
  }

  private findNearestInteract(): InteractTarget | null {
    const px = this.player.x;
    const py = this.player.y;
    let best: { d: number; target: InteractTarget } | null = null;
    const consider = (d: number, maxD: number, target: InteractTarget) => {
      if (d <= maxD && (!best || d < best.d)) best = { d, target };
    };

    for (const g of this.gifts) {
      if (g.collected) continue;
      consider(Math.hypot(g.x - px, g.y - py), 54, {
        kind: 'gift',
        x: g.x,
        y: g.y,
        label: '[E] Відкрити подарунок',
        action: () => {
          g.collected = true;
          this.session.state.openedGiftIds.push(g.id);
          g.sprite.destroy();
          g.glow.destroy();
          g.shadow.destroy();
          this.openGiftReward(g.x, g.y);
        },
      });
    }

    for (const ch of this.chests) {
      if (ch.opened) continue;
      consider(Math.hypot(ch.x - px, ch.y - py), 56, {
        kind: 'chest',
        x: ch.x,
        y: ch.y,
        label: '[E] Відкрити скриню',
        action: () => {
          ch.opened = true;
          this.session.state.openedChestIds.push(ch.id);
          this.session.state.stats.chestsOpened += 1;
          ch.sprite.setTexture('prop_chest_open');
          ch.glow.setAlpha(0);
          this.session.audio.playSfx('chest');
          const summary: string[] = [];
          for (const l of ch.loot) {
            if (l.id === 'gift') {
              for (let gi = 0; gi < l.count; gi++) this.openGiftReward(ch.x, ch.y);
              summary.push(`+${l.count} Подарунок`);
            } else if (l.id === 'crystal') {
              this.session.inventory.add('crystal', l.count);
              this.session.grantXp(35 * l.count);
              summary.push(`+${l.count} Кристал`);
            } else {
              this.session.inventory.add(l.id, l.count);
              const def = this.session.registry.getItem(l.id);
              summary.push(`+${l.count} ${def?.name ?? l.id}`);
            }
          }
          this.spawnFloatingText(ch.x, ch.y - 28, summary.join(', '), '#fde047', 14);
          EventBus.emit('toast', { text: `Скриня відкрита: ${summary.join(', ')}`, tone: 'warm', icon: '📦' });
          const done = [
            ...this.session.quests.recordEvent({ type: 'open_chest', target: ch.id }),
            ...this.session.quests.recordEvent({ type: 'open_chest', target: 'chest' }),
          ];
          this.handleCompletedQuests(done);
          this.session.persist();
          EventBus.emit('hud:update');
        },
      });
    }

    for (const lm of this.landmarks) {
      if (lm.lit || (!lm.questTarget && !lm.pickupItemId)) continue;
      consider(Math.hypot(lm.x - px, lm.y - py), 60, {
        kind: 'landmark',
        x: lm.x,
        y: lm.y,
        label: `[E] ${lm.name}`,
        action: () => {
          lm.lit = true;
          this.session.state.litLandmarkIds.push(lm.id);

          if (lm.pickupItemId) {
            this.session.inventory.add(lm.pickupItemId, 1);
            const idef = this.session.registry.getItem(lm.pickupItemId);
            lm.sprite.destroy();
            lm.glow.destroy();
            this.session.audio.playSfx('gift');
            this.spawnFloatingText(lm.x, lm.y - 26, `+1 ${idef?.name ?? lm.pickupItemId}`, '#fde047', 14);
            EventBus.emit('toast', {
              text: `Знайдено: «${idef?.name ?? lm.pickupItemId}»! ✨`,
              tone: 'warm',
              icon: '⭐',
            });
            const done = this.session.quests.recordEvent({ type: 'collect', target: lm.pickupItemId });
            this.handleCompletedQuests(done);
            this.session.persist();
            EventBus.emit('hud:update');
            return;
          }

          lm.sprite.setTexture(lm.questTarget === 'peace_lantern' ? 'prop_beacon_peace' : 'prop_beacon_on');
          lm.glow.setAlpha(0.55);
          this.session.audio.playSfx('lantern');
          if (lm.questTarget === 'peace_lantern') this.session.state.stats.lanternsLit += 1;
          else this.session.state.stats.beaconsActivated += 1;
          this.spawnFloatingText(lm.x, lm.y - 34, 'Запалено теплом ✨', '#bae6fd', 14);
          const target = lm.questTarget ?? '';
          const done =
            target === 'lake_north_gate'
              ? this.session.quests.recordEvent({ type: 'reach', target })
              : this.session.quests.recordEvent({ type: 'interact', target });
          this.handleCompletedQuests(done);
          this.session.persist();
          EventBus.emit('hud:update');
        },
      });
    }

    for (const sec of this.secrets) {
      if (sec.found) continue;
      consider(Math.hypot(sec.x - px, sec.y - py), 54, {
        kind: 'secret',
        x: sec.x,
        y: sec.y,
        label: `[E] Дослідити таємницю`,
        action: () => {
          sec.found = true;
          this.session.state.foundSecretIds.push(sec.id);
          this.session.state.stats.secretsFound += 1;
          sec.glow.setAlpha(0.12);
          this.session.inventory.add('star', 1);
          this.session.inventory.add('crystal', 2);
          this.session.grantXp(85);
          this.session.audio.playSfx('chest');
          EventBus.emit('toast', {
            text: `Секрет знайдено: «${sec.name}»! +1 Зірка, +2 Кристали 🌟`,
            tone: 'warm',
            icon: '🧭',
          });
          this.session.quests.refreshAllCollects();
          this.session.persist();
          EventBus.emit('hud:update');
        },
      });
    }

    for (const n of this.npcs) {
      consider(Math.hypot(n.x - px, n.y - py), 66, {
        kind: 'npc',
        x: n.x,
        y: n.y,
        label: `[E] ${n.def.name}`,
        action: () => this.talkToNpc(n.def),
      });
    }

    for (const p of this.portals) {
      const targetZone = this.session.registry.getZone(p.conn.targetZone);
      const ok = this.session.canEnterZone(p.conn.targetZone, p.conn.requiredQuest).ok;
      consider(Math.hypot(p.x - px, p.y - py), 60, {
        kind: 'portal',
        x: p.x,
        y: p.y,
        label: ok ? `[E] → ${targetZone?.name ?? p.conn.targetZone}` : `🔒 ${targetZone?.name ?? p.conn.targetZone}`,
        action: () => this.transitionTo(p.conn),
      });
    }

    return best ? (best as { d: number; target: InteractTarget }).target : null;
  }

  private damagePlayer(rawDmg: number, sourceEnemy?: EnemyDef): void {
    if (this.isTransitioning) return;
    const now = performance.now();
    if (now < this.hurtCooldownUntil || now < this.dashUntil) return;
    this.hurtCooldownUntil = now + 580;

    const dmg = Math.max(3, rawDmg - this.session.getPlayerDefense());
    this.session.state.hp = Math.max(0, this.session.state.hp - dmg);
    this.session.audio.playSfx('hurt');
    this.player.setTint(0xfda4af);
    this.time.delayedCall(160, () => this.player.clearTint());
    this.cameras.main.shake(110, 0.006);
    this.spawnFloatingText(this.player.x, this.player.y - 26, `-${dmg}`, '#fda4af', 15);

    if (sourceEnemy && performance.now() >= this.session.antiStressUntil) {
      if (sourceEnemy.id === 'procrastination' || sourceEnemy.id === 'sleep_deprivation') {
        this.session.slowUntil = now + 2600;
      }
    }

    if (this.session.state.hp <= 0) {
      // Bug #13 fix: never sacrifice quest-required backup drives while q_backup_protocol is incomplete!
      const canConsumeBackup =
        this.session.inventory.has('backup_drive') &&
        this.session.quests.getStatus('q_backup_protocol') === 'completed';
      if (canConsumeBackup) {
        this.session.inventory.remove('backup_drive', 1);
        this.session.state.hp = Math.round(this.session.state.maxHp * 0.75);
        EventBus.emit('toast', {
          text: 'Диск бекапу врятував ситуацію! Стан успішно відновлено 💾',
          tone: 'success',
          icon: '🛡️',
        });
      } else {
        this.session.state.stats.deathCount += 1;
        this.session.state.hp = this.session.state.maxHp;
        this.session.state.stamina = this.session.state.maxStamina;
        const sx = this.zoneDef.spawnPoint.x * this.tileSize + 16;
        const sy = this.zoneDef.spawnPoint.y * this.tileSize + 16;
        this.player.setPosition(sx, sy);
        EventBus.emit('toast', {
          text: 'Теплий привал біля старту відновив сили! Спробуй ще раз, Максиме ☕',
          tone: 'warm',
          icon: '💛',
        });
      }
    }
    EventBus.emit('hud:update');
  }

  override update(_time: number, deltaMs: number): void {
    if (this.isTransitioning) return;
    const dt = Math.min(0.05, deltaMs / 1000);
    const now = performance.now();

    if (!this.uiBlocked) {
      this.session.state.stats.playTimeSec += dt;
    }

    // Gentle stamina regen
    this.session.state.stamina = Math.min(this.session.state.maxStamina, this.session.state.stamina + dt * 16);

    // 1. Player movement (snowboard inertia on ice vs crisp grip on snow!)
    let ix = this.mobileInput.dx;
    let iy = this.mobileInput.dy;
    if (!this.uiBlocked && this.cursors) {
      if (this.cursors.left.isDown || this.keys.a?.isDown) ix -= 1;
      if (this.cursors.right.isDown || this.keys.d?.isDown) ix += 1;
      if (this.cursors.up.isDown || this.keys.w?.isDown) iy -= 1;
      if (this.cursors.down.isDown || this.keys.s?.isDown) iy += 1;
    } else {
      ix = 0;
      iy = 0;
    }

    const mag = Math.hypot(ix, iy);
    if (mag > 0.01) {
      ix /= Math.max(1, mag);
      iy /= Math.max(1, mag);
      this.facing = { x: ix, y: iy };
      if (Math.abs(ix) > 0.08) this.player.setFlipX(ix < 0);
    }

    const onIce = this.terrainAt(this.player.x, this.player.y) === 'ice';
    const maxSpeed = this.session.getPlayerMoveSpeed(onIce) * (now < this.dashUntil ? 2.15 : 1);
    const accel = onIce ? 4.2 : 12.5;
    this.vx = Phaser.Math.Linear(this.vx, ix * maxSpeed, Math.min(1, accel * dt));
    this.vy = Phaser.Math.Linear(this.vy, iy * maxSpeed, Math.min(1, accel * dt));

    // Bug #10 fix: substepped 4-corner foot-hitbox movement prevents clipping & dash tunneling!
    const totalDx = this.vx * dt;
    const totalDy = this.vy * dt;
    const steps = Math.max(1, Math.ceil(Math.hypot(totalDx, totalDy) / 8));
    const stepX = totalDx / steps;
    const stepY = totalDy / steps;
    for (let s = 0; s < steps; s++) {
      if (!this.isSolidBox(this.player.x + stepX, this.player.y + 10, 9)) this.player.x += stepX;
      if (!this.isSolidBox(this.player.x, this.player.y + stepY + 10, 9)) this.player.y += stepY;
    }

    // Bug #9 fix: sort player by FEET Y (not torso) so trees only occlude behind Maksym!
    this.player.setDepth(this.player.y + 16);
    this.playerShadow.setPosition(this.player.x, this.player.y + 15);
    this.playerGlow.setPosition(this.player.x, this.player.y - 4);
    this.session.state.playerPos = {
      x: Math.round(this.player.x / this.tileSize),
      y: Math.round(this.player.y / this.tileSize),
    };

    // Snowboard tracks carved into snow (skills.md §1.2)
    const speed = Math.hypot(this.vx, this.vy);
    if (speed > 26 && now - this.lastTrackAt > 110) {
      this.lastTrackAt = now;
      const track = this.add
        .image(this.player.x, this.player.y + 14, 'fx_track')
        .setRotation(Math.atan2(this.vy, this.vx))
        .setAlpha(onIce ? 0.22 : 0.42)
        .setDepth(1);
      this.tweens.add({ targets: track, alpha: 0, duration: 2400, onComplete: () => track.destroy() });
    }

    // Fog of War reveal
    const revealRadius = this.session.inventory.has('lantern')
      ? this.zoneDef.fogOfWar.revealRadius + 2.5
      : this.zoneDef.fogOfWar.revealRadius;
    this.revealFogAt(this.player.x, this.player.y, revealRadius);

    // 2. Nearest interactive prompt (clean Graphics rounded pill — border ALWAYS matches width!)
    this.nearestTarget = this.findNearestInteract();
    if (this.nearestTarget && !this.uiBlocked) {
      const cleanLabel = this.nearestTarget.label;
      if (this.promptText.text !== cleanLabel) {
        this.promptText.setText(cleanLabel);
        const bgGfx = this.promptBadge.list[0] as Phaser.GameObjects.Graphics;
        const pw = Math.max(124, Math.ceil(this.promptText.width + 34));
        const ph = 30;
        bgGfx.clear();
        bgGfx.fillStyle(0xf7fbfe, 0.97);
        bgGfx.fillRoundedRect(-pw / 2, -ph / 2, pw, ph, 10);
        bgGfx.lineStyle(1.6, 0xd4822a, 0.95);
        bgGfx.strokeRoundedRect(-pw / 2, -ph / 2, pw, ph, 10);
      }
      this.promptBadge.setPosition(this.nearestTarget.x, this.nearestTarget.y - 44).setVisible(true);
    } else {
      this.promptBadge.setVisible(false);
    }

    // 3. Enemies AI & Boss phase attacks
    let closestBoss: LiveEnemy | null = null;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.hitFlashUntil > 0 && now >= e.hitFlashUntil) {
        e.hitFlashUntil = 0;
        e.sprite.clearTint();
      }
      const dx = this.player.x - e.sprite.x;
      const dy = this.player.y - e.sprite.y;
      const dist = Math.hypot(dx, dy);

      if (e.def.tier === 'boss' && dist < e.def.aggroRadius + 140) {
        closestBoss = e;
      }

      if (!this.uiBlocked && dist < e.def.aggroRadius) {
        if (dist > e.def.attackRange * 0.65) {
          const spd = e.def.speed * (e.phaseIndex > 0 ? 1.16 : 1);
          const nx = e.sprite.x + (dx / Math.max(1, dist)) * spd * dt;
          const ny = e.sprite.y + (dy / Math.max(1, dist)) * spd * dt;
          if (!this.isSolidBox(nx, e.sprite.y, 10)) e.sprite.x = nx;
          if (!this.isSolidBox(e.sprite.x, ny, 10)) e.sprite.y = ny;
          e.sprite.setFlipX(dx < 0);
        }

        // Telegraphed attack!
        if (e.windupUntil > 0) {
          e.telegraph.setPosition(e.sprite.x, e.sprite.y).setFillStyle(0xef4444, 0.22).setStrokeStyle(2, 0xfbbf24, 0.85);
          if (now >= e.windupUntil) {
            e.windupUntil = 0;
            e.telegraph.setFillStyle(0xef4444, 0).setStrokeStyle(2, 0xfbbf24, 0);
            if (dist <= e.def.attackRange + 14) {
              this.damagePlayer(e.def.attack, e.def);
            }
            // Boss ranged snow/ticket volley!
            if (e.def.tier === 'boss') {
              const count = e.phaseIndex >= 2 ? 7 : e.phaseIndex === 1 ? 5 : 3;
              const baseAngle = Math.atan2(dy, dx);
              for (let i = 0; i < count; i++) {
                const spread = (i - (count - 1) / 2) * 0.28;
                const a = baseAngle + spread;
                const orb = this.add.circle(e.sprite.x, e.sprite.y, 7, e.phaseIndex >= 2 ? 0xfbbf24 : 0x7dd3fc, 0.95).setStrokeStyle(2, 0xffffff, 0.9).setDepth(9150);
                this.projectiles.push({
                  sprite: orb,
                  vx: Math.cos(a) * (e.phaseIndex >= 2 ? 195 : 155),
                  vy: Math.sin(a) * (e.phaseIndex >= 2 ? 195 : 155),
                  damage: Math.round(e.def.attack * 0.72),
                  fromPlayer: false,
                  expiresAt: now + 2600,
                });
              }
            }
          }
        } else if (dist <= e.def.attackRange + (e.def.tier === 'boss' ? 140 : 0) && now - e.lastAttackAt >= e.def.cooldownMs) {
          e.lastAttackAt = now;
          e.windupUntil = now + (e.def.tier === 'boss' ? 680 : 480);
        }
      } else {
        // Gentle idle bob / return near home
        const hx = e.homeX - e.sprite.x;
        const hy = e.homeY - e.sprite.y;
        const hd = Math.hypot(hx, hy);
        if (hd > 18) {
          const rnx = e.sprite.x + (hx / hd) * e.def.speed * 0.45 * dt;
          const rny = e.sprite.y + (hy / hd) * e.def.speed * 0.45 * dt;
          if (!this.isSolidBox(rnx, e.sprite.y, 10)) e.sprite.x = rnx;
          if (!this.isSolidBox(e.sprite.x, rny, 10)) e.sprite.y = rny;
        }
      }

      e.sprite.setDepth(e.sprite.y);
      e.shadow.setPosition(e.sprite.x, e.sprite.y + (e.def.tier === 'boss' ? 28 : 14));
      const bw = e.def.tier === 'boss' ? 76 : 42;
      const hpRatio = Math.max(0, e.hp / e.maxHp);
      const visibleInFog = this.session.fog.isExplored(e.sprite.x / this.tileSize, e.sprite.y / this.tileSize);
      e.hpBarBg.setVisible(visibleInFog).setPosition(e.sprite.x, e.sprite.y - (e.def.tier === 'boss' ? 68 : 34));
      e.hpBar.setVisible(visibleInFog).setPosition(e.sprite.x - bw / 2 + 1, e.hpBarBg.y);
      e.hpBar.width = Math.max(0, (bw - 2) * hpRatio);
    }

    if (closestBoss !== this.activeBoss) {
      this.activeBoss = closestBoss;
      if (closestBoss) {
        this.session.audio.playVoice(closestBoss.def.voice.spawn.audio, closestBoss.def.voice.spawn.text);
        this.session.audio.setMusicMode('boss');
      } else {
        // Bug #4 fix: restore base zone music when leaving boss aggro!
        this.session.audio.setMusicMode(
          this.zoneDef.id === 'birthday_clearing'
            ? 'celebration'
            : this.zoneDef.id === 'frozen_lake'
              ? 'lake'
              : 'winter',
        );
      }
    }
    if (this.activeBoss) {
      const phaseName = this.activeBoss.def.phases?.[this.activeBoss.phaseIndex]?.name ?? '';
      EventBus.emit('boss:hud', {
        active: true,
        name: this.activeBoss.def.name,
        phase: phaseName,
        hp: Math.max(0, this.activeBoss.hp),
        maxHp: this.activeBoss.maxHp,
      });
    } else if (now - this.lastHudAt > 260) {
      EventBus.emit('boss:hud', { active: false });
    }

    // 4. Projectiles update
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i]!;
      pr.sprite.x += pr.vx * dt;
      pr.sprite.y += pr.vy * dt;
      const expired = now >= pr.expiresAt || this.isSolid(pr.sprite.x, pr.sprite.y);
      const hitPlayer = !pr.fromPlayer && Math.hypot(pr.sprite.x - this.player.x, pr.sprite.y - this.player.y) < 20;
      if (hitPlayer) {
        this.damagePlayer(pr.damage);
      }
      if (expired || hitPlayer) {
        pr.sprite.destroy();
        this.projectiles.splice(i, 1);
      }
    }

    // Periodic HUD, minimap, and autosave
    if (now - this.lastHudAt > 250) {
      this.lastHudAt = now;
      EventBus.emit('hud:update');
    }
    if (now - this.lastMinimapAt > 220) {
      this.lastMinimapAt = now;
      this.paintMinimap();
    }
    if (now - this.lastSaveAt > 12000) {
      this.lastSaveAt = now;
      this.session.persist();
    }
  }

  private paintMinimap(): void {
    const canvas = document.getElementById('minimap-canvas') as HTMLCanvasElement | null;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#c9dceb';
    ctx.fillRect(0, 0, w, h);

    const sx = w / this.currentMap.width;
    const sy = h / this.currentMap.height;
    for (let y = 0; y < this.currentMap.height; y++) {
      for (let x = 0; x < this.currentMap.width; x++) {
        if (!this.session.fog.isExplored(x, y)) continue;
        const t = this.currentMap.terrain[y]?.[x];
        ctx.fillStyle =
          t === 'ice'
            ? '#64b0dc'
            : t === 'path'
              ? '#dce7f1'
              : t === 'camp'
                ? '#a7b8c9'
                : t === 'clearing'
                  ? '#f5f0e2'
                  : '#eef4fa';
        ctx.fillRect(x * sx, y * sy, sx + 0.6, sy + 0.6);
      }
    }

    // Gifts in explored fog
    ctx.fillStyle = '#d4822a';
    for (const g of this.gifts) {
      if (g.collected) continue;
      if (!this.session.fog.isExplored(g.x / this.tileSize, g.y / this.tileSize)) continue;
      ctx.fillRect((g.x / this.tileSize) * sx - 2, (g.y / this.tileSize) * sy - 2, 4, 4);
    }

    // Portals
    ctx.fillStyle = '#257eb8';
    for (const p of this.portals) {
      ctx.beginPath();
      ctx.arc((p.x / this.tileSize) * sx, (p.y / this.tileSize) * sy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // NPCs (only reveal inside explored fog!)
    ctx.fillStyle = '#2e8b67';
    for (const n of this.npcs) {
      if (!this.session.fog.isExplored(n.x / this.tileSize, n.y / this.tileSize)) continue;
      ctx.beginPath();
      ctx.arc((n.x / this.tileSize) * sx, (n.y / this.tileSize) * sy, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player Maksym dot
    ctx.fillStyle = '#15304a';
    ctx.beginPath();
    ctx.arc((this.player.x / this.tileSize) * sx, (this.player.y / this.tileSize) * sy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
}
