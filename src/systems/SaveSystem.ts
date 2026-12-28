import type { SaveState, ZoneId } from '../game/types';

export const SAVE_STORAGE_KEY = 'winter_wishes_maksym_v1';
export const SAVE_VERSION = 1;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function createInitialSave(startZone: ZoneId = 'snowy_forest', spawn = { x: 8, y: 18 }): SaveState {
  return {
    version: SAVE_VERSION,
    updatedAt: Date.now(),
    playerName: 'Максим',
    currentZone: startZone,
    playerPos: { x: spawn.x, y: spawn.y },
    hp: 120,
    maxHp: 120,
    stamina: 100,
    maxStamina: 100,
    xp: 0,
    level: 1,
    inventory: {
      coffee: 2,
      energy_tea: 1,
      lantern: 1,
    },
    equipped: {
      weapon: null,
      board: null,
      charm: null,
    },
    collectedWishIds: [],
    openedGiftIds: [],
    openedChestIds: [],
    litLandmarkIds: [],
    foundSecretIds: [],
    triggeredEventIds: [],
    unlockedZones: ['snowy_forest'],
    fogExplored: {},
    quests: {},
    stats: {
      playTimeSec: 0,
      enemiesDefeated: 0,
      giftsOpened: 0,
      chestsOpened: 0,
      secretsFound: 0,
      bossesDefeated: [],
      lanternsLit: 0,
      beaconsActivated: 0,
      deathCount: 0,
      endingReached: false,
    },
    settings: {
      musicVolume: 0.22,
      sfxVolume: 0.28,
      voiceVolume: 0.78,
      muted: false,
      reducedMotion: false,
    },
  };
}

export class SaveSystem {
  constructor(private readonly storage: StorageLike = window.localStorage) {}

  hasSave(): boolean {
    try {
      return this.storage.getItem(SAVE_STORAGE_KEY) !== null;
    } catch {
      return false;
    }
  }

  load(): SaveState | null {
    try {
      const raw = this.storage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<SaveState>;
      if (!parsed || typeof parsed !== 'object' || parsed.version !== SAVE_VERSION) {
        return null;
      }
      const base = createInitialSave(parsed.currentZone ?? 'snowy_forest', parsed.playerPos ?? { x: 8, y: 18 });
      const hasSavedInv = parsed.inventory && typeof parsed.inventory === 'object' && !Array.isArray(parsed.inventory);
      return {
        ...base,
        ...parsed,
        // Bug #14 fix: never resurrect consumed coffee/tea/lantern when reloading a save!
        inventory: hasSavedInv ? { ...parsed.inventory } : { ...base.inventory },
        equipped: { ...base.equipped, ...(parsed.equipped ?? {}) },
        stats: { ...base.stats, ...(parsed.stats ?? {}) },
        settings: { ...base.settings, ...(parsed.settings ?? {}) },
        quests: { ...(parsed.quests ?? {}) },
        fogExplored: { ...(parsed.fogExplored ?? {}) },
      };
    } catch {
      return null;
    }
  }

  save(state: SaveState): void {
    try {
      state.updatedAt = Date.now();
      this.storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors in restricted webviews.
    }
  }

  clear(): void {
    try {
      this.storage.removeItem(SAVE_STORAGE_KEY);
    } catch {
      // ignore
    }
  }

  exportJson(state: SaveState): string {
    return JSON.stringify(state, null, 2);
  }
}
