import type { Rarity, SaveState, WishCategory, WishEntry, ZoneId } from '../game/types';

export class CollectionSystem {
  private readonly byId = new Map<string, WishEntry>();

  constructor(
    private readonly state: SaveState,
    private readonly wishes: WishEntry[],
    private readonly rng: () => number = Math.random,
  ) {
    for (const w of wishes) {
      this.byId.set(w.id, w);
    }
  }

  getWish(id: string): WishEntry | undefined {
    return this.byId.get(id);
  }

  getTotalCount(): number {
    return this.wishes.length;
  }

  getCollectedCount(): number {
    return this.state.collectedWishIds.length;
  }

  isCollected(wishId: string): boolean {
    return this.state.collectedWishIds.includes(wishId);
  }

  /**
   * Unlocks ONE strictly uncollected wish:
   * - Guarantees zero duplicates across all 220 wishes.
   * - Opens with a heartfelt mythic peace/health/family wish on the very first gift.
   * - Prioritizes wishes that ALREADY have real Supertonic-3 audio when `hasAudio` is provided,
   *   so EVERY gift Maksym opens speaks aloud cleanly!
   */
  unlockNextWish(preferredZone?: ZoneId, hasAudio?: (audioUrl: string) => boolean): WishEntry | null {
    const collected = new Set(this.state.collectedWishIds);
    const remaining = this.wishes.filter((w) => !collected.has(w.id));
    if (remaining.length === 0) return null;

    // On very first gift, pick a heartfelt mythic peace/health/family wish (with audio if ready)
    if (collected.size === 0) {
      const mythic = remaining.filter((w) => w.category === 'peace_health_family' && w.rarity === 'mythic');
      const mythicVoiced = hasAudio ? mythic.filter((w) => hasAudio(w.audio)) : [];
      const firstPool = mythicVoiced.length > 0 ? mythicVoiced : mythic;
      if (firstPool.length > 0) {
        const chosen = firstPool[Math.floor(this.rng() * firstPool.length)]!;
        this.state.collectedWishIds.push(chosen.id);
        return chosen;
      }
    }

    const voicedPool = hasAudio ? remaining.filter((w) => hasAudio(w.audio)) : [];
    const basePool = voicedPool.length > 0 ? voicedPool : remaining;
    const zonePool = preferredZone ? basePool.filter((w) => w.zone === preferredZone) : [];
    const pool = zonePool.length > 0 ? zonePool : basePool;

    const chosen = pool[Math.floor(this.rng() * pool.length)]!;
    this.state.collectedWishIds.push(chosen.id);
    return chosen;
  }

  getCollectedWishes(filter?: { category?: WishCategory | 'all'; rarity?: Rarity | 'all' }): WishEntry[] {
    return this.state.collectedWishIds
      .map((id) => this.byId.get(id))
      .filter((w): w is WishEntry => {
        if (!w) return false;
        if (filter?.category && filter.category !== 'all' && w.category !== filter.category) return false;
        if (filter?.rarity && filter.rarity !== 'all' && w.rarity !== filter.rarity) return false;
        return true;
      });
  }
}
