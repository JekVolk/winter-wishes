type Listener<T = unknown> = (payload: T) => void;

export interface GameEvents {
  'hud:update': undefined;
  'toast': { text: string; tone?: 'info' | 'warm' | 'success' | 'danger' | 'wish'; icon?: string };
  'wish:opened': { wishId: string; isNew: boolean };
  'dialogue:open': {
    speaker: string;
    role?: string;
    portrait?: string;
    text: string;
    audio?: string;
    actions?: Array<{ label: string; primary?: boolean; onClick: () => void }>;
  };
  'dialogue:close': undefined;
  'event:banner': { title: string; text: string; audio?: string };
  'zone:change': { zoneId: string; name: string };
  'boss:hud': { active: boolean; name?: string; phase?: string; hp?: number; maxHp?: number };
  'ui:toggle': { panel: 'inventory' | 'wishes' | 'quests' | 'map' | 'settings' | 'menu' | 'none' };
  'ui:state': { blocked: boolean };
  'game:start': { continueSave: boolean };
  'game:ending': undefined;
  'game:replay-ending': undefined;
  'game:restart': undefined;
  'mobile:input': { dx: number; dy: number };
  'mobile:action': { action: 'interact' | 'attack' | 'dash' };
  'quest:updated': { questId: string; status: string };
}

class TypedEventBus {
  private listeners = new Map<keyof GameEvents, Set<Listener<never>>>();

  on<K extends keyof GameEvents>(event: K, fn: Listener<GameEvents[K]>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(fn as Listener<never>);
    return () => this.off(event, fn);
  }

  off<K extends keyof GameEvents>(event: K, fn: Listener<GameEvents[K]>): void {
    this.listeners.get(event)?.delete(fn as Listener<never>);
  }

  emit<K extends keyof GameEvents>(
    event: K,
    ...args: GameEvents[K] extends undefined ? [] : [GameEvents[K]]
  ): void {
    const set = this.listeners.get(event);
    if (!set) return;
    const payload = args[0] as never;
    set.forEach((fn) => fn(payload));
  }
}

export const EventBus = new TypedEventBus();
