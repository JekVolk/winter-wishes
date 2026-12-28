import type {
  EnemiesData,
  EnemyDef,
  EventsData,
  GameDataBundle,
  ItemDef,
  ItemsData,
  MapsData,
  NPCsData,
  QuestsData,
  WishesData,
} from './types';

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Не вдалося завантажити ${url} (HTTP ${res.status})`);
  }
  return (await res.json()) as T;
}

export async function loadGameData(basePath = './data'): Promise<GameDataBundle> {
  const [wishes, items, enemies, npcs, quests, events, maps] = await Promise.all([
    fetchJson<WishesData>(`${basePath}/wishes.json`),
    fetchJson<ItemsData>(`${basePath}/items.json`),
    fetchJson<EnemiesData>(`${basePath}/enemies.json`),
    fetchJson<NPCsData>(`${basePath}/npcs.json`),
    fetchJson<QuestsData>(`${basePath}/quests.json`),
    fetchJson<EventsData>(`${basePath}/events.json`),
    fetchJson<MapsData>(`${basePath}/maps.json`),
  ]);

  if (!Array.isArray(wishes.wishes) || wishes.wishes.length === 0) {
    throw new Error('Порожній список побажань у wishes.json');
  }
  if (!Array.isArray(items.items) || items.items.length === 0) {
    throw new Error('Порожній список предметів у items.json');
  }
  if (!Array.isArray(maps.world?.zones) || maps.world.zones.length === 0) {
    throw new Error('Порожній список зон у maps.json');
  }

  return { wishes, items, enemies, npcs, quests, events, maps };
}

export class GameRegistry {
  readonly items = new Map<string, ItemDef>();
  readonly enemies = new Map<string, EnemyDef>();

  constructor(readonly data: GameDataBundle) {
    for (const it of data.items.items) {
      this.items.set(it.id, it);
    }
    for (const e of [...data.enemies.enemies, ...data.enemies.elites, ...data.enemies.bosses]) {
      this.enemies.set(e.id, e);
    }
  }

  getItem(id: string): ItemDef | undefined {
    return this.items.get(id);
  }

  getEnemy(id: string): EnemyDef | undefined {
    return this.enemies.get(id);
  }

  getZone(id: string) {
    return this.data.maps.world.zones.find((z) => z.id === id);
  }

  getNPCsInZone(zoneId: string) {
    return this.data.npcs.npcs.filter((n) => n.zone === zoneId);
  }
}
