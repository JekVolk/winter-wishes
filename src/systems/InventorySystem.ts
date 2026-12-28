import type { ItemDef, SaveState } from '../game/types';

export interface UseItemResult {
  used: boolean;
  message: string;
  healHp?: number;
  healStamina?: number;
  speedBoostMs?: number;
  antiStressMs?: number;
  equippedSlot?: 'weapon' | 'board' | 'charm';
}

export class InventorySystem {
  constructor(
    private readonly state: SaveState,
    private readonly itemLookup: (id: string) => ItemDef | undefined,
  ) {}

  getCount(itemId: string): number {
    return this.state.inventory[itemId] ?? 0;
  }

  has(itemId: string, count = 1): boolean {
    return this.getCount(itemId) >= count;
  }

  add(itemId: string, count = 1): number {
    if (count <= 0) return 0;
    const def = this.itemLookup(itemId);
    const max = def?.stackable ? def.maxStack : 99;
    const current = this.getCount(itemId);
    const next = Math.min(max, current + count);
    this.state.inventory[itemId] = next;

    // Auto-equip signature upgrades if slot is empty or item is clearly stronger
    if (itemId === 'debug_hammer' && !this.state.equipped.weapon) {
      this.state.equipped.weapon = itemId;
    } else if (itemId === 'frost_board' && !this.state.equipped.board) {
      this.state.equipped.board = itemId;
    } else if (itemId === 'peace_amulet' && !this.state.equipped.charm) {
      this.state.equipped.charm = itemId;
    }

    return next - current;
  }

  remove(itemId: string, count = 1): boolean {
    if (!this.has(itemId, count)) return false;
    const next = this.getCount(itemId) - count;
    if (next <= 0) {
      delete this.state.inventory[itemId];
    } else {
      this.state.inventory[itemId] = next;
    }
    return true;
  }

  useItem(itemId: string): UseItemResult {
    const def = this.itemLookup(itemId);
    if (!def || !this.has(itemId)) {
      return { used: false, message: 'Цього предмета зараз немає в рюкзаку.' };
    }

    if (itemId === 'coffee') {
      this.remove(itemId, 1);
      const healHp = 35;
      const healStamina = 50;
      this.state.hp = Math.min(this.state.maxHp, this.state.hp + healHp);
      this.state.stamina = Math.min(this.state.maxStamina, this.state.stamina + healStamina);
      return { used: true, healHp, healStamina, message: 'Гаряча кава зігріла! +35 здоров’я, +50 енергії ☕' };
    }

    if (itemId === 'energy_tea') {
      this.remove(itemId, 1);
      const healHp = 28;
      const healStamina = 65;
      this.state.hp = Math.min(this.state.maxHp, this.state.hp + healHp);
      this.state.stamina = Math.min(this.state.maxStamina, this.state.stamina + healStamina);
      return { used: true, healHp, healStamina, message: 'Запашний зимовий чай! Стало тепло й спокійно 🍵' };
    }

    if (itemId === 'health_elixir') {
      this.remove(itemId, 1);
      this.state.hp = this.state.maxHp;
      this.state.stamina = this.state.maxStamina;
      return { used: true, healHp: this.state.maxHp, healStamina: this.state.maxStamina, message: 'Повне відновлення сил і здоров’я! ✨' };
    }

    if (itemId === 'birthday_cake_slice') {
      this.remove(itemId, 1);
      this.state.hp = this.state.maxHp;
      this.state.stamina = this.state.maxStamina;
      return { used: true, healHp: this.state.maxHp, speedBoostMs: 12000, message: 'Святковий тортик — настрій на максимум і повне HP! 🎂' };
    }

    if (itemId === 'ssd') {
      this.remove(itemId, 1);
      return { used: true, speedBoostMs: 12000, message: 'NVMe-прискорення увімкнено! Сноуборд летить! ⚡' };
    }

    if (itemId === 'anti_stress') {
      this.remove(itemId, 1);
      return { used: true, antiStressMs: 15000, message: 'Антистрес активовано — жоден дебаф не проб’є! 🧘' };
    }

    if (itemId === 'debug_hammer') {
      this.state.equipped.weapon = itemId;
      return { used: true, equippedSlot: 'weapon', message: 'Екіпіровано Debug Hammer — критичні баги тремтять! 🔨' };
    }

    if (itemId === 'frost_board') {
      this.state.equipped.board = itemId;
      return { used: true, equippedSlot: 'board', message: 'Снігоборд «Комета» екіпіровано — ковзаєш як вітер! 🏂' };
    }

    if (itemId === 'peace_amulet' || itemId === 'family_hearth' || itemId === 'warm_scarf' || itemId === 'hackathon_badge') {
      this.state.equipped.charm = itemId;
      return { used: true, equippedSlot: 'charm', message: `Екіпіровано оберіг «${def.name}» ✨` };
    }

    return { used: false, message: `${def.name}: ${def.description}` };
  }

  getAllEntries(): Array<{ def: ItemDef; count: number }> {
    const out: Array<{ def: ItemDef; count: number }> = [];
    for (const [id, count] of Object.entries(this.state.inventory)) {
      if (count <= 0) continue;
      const def = this.itemLookup(id);
      if (def) out.push({ def, count });
    }
    const order: Record<string, number> = { mythic: 0, legendary: 1, epic: 2, rare: 3, uncommon: 4, common: 5 };
    return out.sort((a, b) => (order[a.def.rarity] ?? 9) - (order[b.def.rarity] ?? 9));
  }
}
