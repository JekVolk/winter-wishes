import { describe, expect, it } from 'vitest';
import wishesJson from '../public/data/wishes.json';
import itemsJson from '../public/data/items.json';
import questsJson from '../public/data/quests.json';
import mapsJson from '../public/data/maps.json';
import type { ItemDef, QuestDef, WishEntry } from '../src/game/types';
import { CollectionSystem } from '../src/systems/CollectionSystem';
import { InventorySystem } from '../src/systems/InventorySystem';
import { QuestSystem } from '../src/systems/QuestSystem';
import { createInitialSave, SaveSystem, type StorageLike } from '../src/systems/SaveSystem';

const wishes = wishesJson.wishes as unknown as WishEntry[];
const items = itemsJson.items as unknown as ItemDef[];
const quests = questsJson.quests as unknown as QuestDef[];
const itemMap = new Map(items.map((i) => [i.id, i]));

class MemoryStorage implements StorageLike {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

describe('CollectionSystem', () => {
  it('unlocks all 220 wishes with zero duplicates and opens with peace/health/family mythic wish', () => {
    const state = createInitialSave();
    const col = new CollectionSystem(state, wishes);
    expect(col.getTotalCount()).toBe(220);

    const first = col.unlockNextWish('snowy_forest');
    expect(first).not.toBeNull();
    expect(first?.category).toBe('peace_health_family');
    expect(first?.rarity).toBe('mythic');

    const seen = new Set<string>([first!.id]);
    for (let i = 1; i < 220; i++) {
      const next = col.unlockNextWish('frozen_lake');
      expect(next).not.toBeNull();
      expect(seen.has(next!.id)).toBe(false);
      seen.add(next!.id);
    }

    expect(seen.size).toBe(220);
    expect(col.unlockNextWish('snowy_forest')).toBeNull();
  });
});

describe('InventorySystem', () => {
  it('stacks consumables, auto-equips debug_hammer and peace_amulet, and heals with coffee', () => {
    const state = createInitialSave();
    const inv = new InventorySystem(state, (id) => itemMap.get(id));
    expect(inv.getCount('coffee')).toBe(2);

    inv.add('debug_hammer', 1);
    expect(state.equipped.weapon).toBe('debug_hammer');

    inv.add('peace_amulet', 1);
    expect(state.equipped.charm).toBe('peace_amulet');

    state.hp = 50;
    const res = inv.useItem('coffee');
    expect(res.used).toBe(true);
    expect(state.hp).toBe(85);
    expect(inv.getCount('coffee')).toBe(1);
  });
});

describe('QuestSystem', () => {
  it('completes q_lost_gifts after 10 gifts and unlocks frozen_lake', () => {
    const state = createInitialSave();
    const inv = new InventorySystem(state, (id) => itemMap.get(id));
    let gainedXp = 0;
    const qs = new QuestSystem(state, quests, inv, (xp) => {
      gainedXp += xp;
    });

    expect(qs.getStatus('q_lost_gifts')).toBe('active');
    expect(qs.isZoneUnlocked('frozen_lake')).toBe(false);

    state.stats.giftsOpened = 10;
    const done = qs.recordEvent({ type: 'collect', target: 'gift', amount: 1 });
    expect(done.some((d) => d.id === 'q_lost_gifts')).toBe(true);
    expect(qs.isZoneUnlocked('frozen_lake')).toBe(true);
    expect(inv.getCount('star')).toBeGreaterThanOrEqual(1);
    expect(gainedXp).toBeGreaterThanOrEqual(150);
  });
});

describe('SaveSystem', () => {
  it('persists and restores player state, collected wishes, and settings cleanly', () => {
    const mem = new MemoryStorage();
    const ss = new SaveSystem(mem);
    expect(ss.hasSave()).toBe(false);

    const state = createInitialSave();
    state.level = 4;
    state.collectedWishIds = ['wish_001', 'wish_002'];
    state.settings.muted = true;
    ss.save(state);

    expect(ss.hasSave()).toBe(true);
    const loaded = ss.load();
    expect(loaded).not.toBeNull();
    expect(loaded?.level).toBe(4);
    expect(loaded?.collectedWishIds).toEqual(['wish_001', 'wish_002']);
    expect(loaded?.settings.muted).toBe(true);
  });
});

describe('World Progression Integrity', () => {
  it('provides guaranteed pickups/spawns for core quest objectives with no soft-locks', () => {
    const zones = mapsJson.world.zones;
    const allGifts = zones.reduce((acc, z) => acc + z.spawns.gifts.length, 0);
    const allChests = zones.reduce((acc, z) => acc + z.spawns.chests.length, 0);
    const allLandmarks = zones.flatMap((z) => z.spawns.landmarks as Array<{ id: string; type?: string; itemId?: string }>);

    expect(allGifts).toBeGreaterThanOrEqual(20);
    expect(allChests).toBeGreaterThanOrEqual(5);

    const byItem = (id: string) => allLandmarks.filter((l) => l.itemId === id).length;
    const byType = (t: string) => allLandmarks.filter((l) => l.type === t).length;

    expect(byType('peace_lantern')).toBeGreaterThanOrEqual(4);
    expect(byType('ice_beacon')).toBeGreaterThanOrEqual(3);
    expect(byType('research_beacon')).toBeGreaterThanOrEqual(3);
    expect(byItem('backup_drive')).toBeGreaterThanOrEqual(3);
    expect(byItem('hackathon_badge')).toBeGreaterThanOrEqual(3);
    expect(byItem('stack_overflow_book')).toBeGreaterThanOrEqual(4);
  });
});
