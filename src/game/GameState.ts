import { GameRegistry } from './DataLoader';
import { EventBus } from './EventBus';
import type { GameDataBundle, SaveState, ZoneId } from './types';
import { AudioSystem } from '../systems/AudioSystem';
import { CollectionSystem } from '../systems/CollectionSystem';
import { InventorySystem } from '../systems/InventorySystem';
import { FogOfWarSystem, MapSystem } from '../systems/MapSystem';
import { QuestSystem } from '../systems/QuestSystem';
import { createInitialSave, SaveSystem } from '../systems/SaveSystem';

/**
 * Central game runtime holding all headless domain systems (separate from Phaser Scenes!).
 */
export class GameSession {
  readonly registry: GameRegistry;
  readonly saveSystem = new SaveSystem();
  readonly audio = new AudioSystem();
  readonly mapSystem = new MapSystem();

  state: SaveState;
  inventory: InventorySystem;
  collection: CollectionSystem;
  quests: QuestSystem;
  fog: FogOfWarSystem;

  // Temporary combat buffs (not persisted across reload)
  speedBoostUntil = 0;
  antiStressUntil = 0;
  skillBlockUntil = 0;
  slowUntil = 0;

  constructor(data: GameDataBundle, continueSave: boolean) {
    this.registry = new GameRegistry(data);
    const loaded = continueSave ? this.saveSystem.load() : null;
    const startZone = this.registry.getZone('snowy_forest');
    this.state =
      loaded ?? createInitialSave('snowy_forest', startZone?.spawnPoint ?? { x: 8, y: 18 });

    this.audio.setSettings(this.state.settings);
    this.inventory = new InventorySystem(this.state, (id) => this.registry.getItem(id));
    this.collection = new CollectionSystem(this.state, data.wishes.wishes);
    this.fog = new FogOfWarSystem(this.state);
    this.quests = new QuestSystem(
      this.state,
      data.quests.quests,
      this.inventory,
      (xp) => this.grantXp(xp),
    );
  }

  grantXp(amount: number): boolean {
    if (amount <= 0) return false;
    this.state.xp += amount;
    let leveledUp = false;
    while (this.state.xp >= this.getXpForNextLevel()) {
      this.state.xp -= this.getXpForNextLevel();
      this.state.level += 1;
      this.state.maxHp += 18;
      this.state.hp = this.state.maxHp;
      this.state.maxStamina += 8;
      this.state.stamina = this.state.maxStamina;
      leveledUp = true;
    }
    if (leveledUp) {
      this.audio.playSfx('levelup');
      EventBus.emit('toast', {
        text: `Новий рівень ${this.state.level}! Максиме, ти стаєш ще сильнішим ✨`,
        tone: 'warm',
        icon: '⭐',
      });
    }
    EventBus.emit('hud:update');
    return leveledUp;
  }

  getXpForNextLevel(): number {
    return 100 + (this.state.level - 1) * 75;
  }

  getPlayerAttack(): number {
    let atk = 18 + (this.state.level - 1) * 4;
    if (this.state.equipped.weapon === 'debug_hammer') atk += 14;
    if (this.inventory.has('mechanical_switch')) atk += 4;
    if (this.inventory.has('golden_keyboard')) atk += 8;
    return atk;
  }

  getPlayerDefense(): number {
    let def = 3 + Math.floor((this.state.level - 1) * 1.2);
    if (this.state.equipped.charm === 'peace_amulet') def += 6;
    if (this.state.equipped.charm === 'warm_scarf') def += 3;
    if (this.state.equipped.charm === 'family_hearth') def += 4;
    if (this.state.equipped.charm === 'hackathon_badge') def += 4;
    if (this.inventory.has('golden_keyboard')) def += 2;
    return def;
  }

  getPlayerMoveSpeed(onIce: boolean): number {
    let spd = 178 + (this.state.equipped.board === 'frost_board' ? 42 : 0);
    if (onIce) spd *= 1.24;
    if (performance.now() < this.speedBoostUntil) spd *= 1.38;
    if (performance.now() < this.slowUntil && performance.now() >= this.antiStressUntil) spd *= 0.62;
    return spd;
  }

  persist(): void {
    this.fog.persist();
    this.saveSystem.save(this.state);
  }

  resetProgress(): void {
    const settings = { ...this.state.settings };
    this.saveSystem.clear();
    const startZone = this.registry.getZone('snowy_forest');
    this.state = createInitialSave('snowy_forest', startZone?.spawnPoint ?? { x: 8, y: 18 });
    this.state.settings = settings;
    this.inventory = new InventorySystem(this.state, (id) => this.registry.getItem(id));
    this.collection = new CollectionSystem(this.state, this.registry.data.wishes.wishes);
    this.fog = new FogOfWarSystem(this.state);
    this.quests = new QuestSystem(
      this.state,
      this.registry.data.quests.quests,
      this.inventory,
      (xp) => this.grantXp(xp),
    );
    this.persist();
  }

  canEnterZone(zoneId: ZoneId, requiredQuest?: string): { ok: boolean; reason?: string } {
    if (this.quests.isZoneUnlocked(zoneId)) return { ok: true };
    if (zoneId === 'birthday_clearing' && this.state.stats.bossesDefeated.includes('session')) {
      this.quests.unlockZone('birthday_clearing');
      return { ok: true };
    }
    if (requiredQuest && this.quests.getStatus(requiredQuest) === 'completed') {
      this.quests.unlockZone(zoneId);
      return { ok: true };
    }
    const reqDef = requiredQuest ? this.quests.getQuest(requiredQuest) : undefined;
    return {
      ok: false,
      reason: reqDef
        ? `Спершу завершіть квест «${reqDef.title}», щоб відкрити цю дорогу ✨`
        : 'Ця стежка ще зачинена сніговою печаткою.',
    };
  }
}
