import type { QuestDef, SaveState, ZoneId } from '../game/types';
import type { InventorySystem } from './InventorySystem';

export interface QuestEventPayload {
  type: 'collect' | 'defeat' | 'interact' | 'reach' | 'open_chest';
  target: string;
  amount?: number;
}

export class QuestSystem {
  private readonly byId = new Map<string, QuestDef>();

  constructor(
    private readonly state: SaveState,
    private readonly quests: QuestDef[],
    private readonly inventory: InventorySystem,
    private readonly onGrantXp: (xp: number) => void,
  ) {
    for (const q of quests) {
      this.byId.set(q.id, q);
      if (!this.state.quests[q.id]) {
        const unlocked = q.prerequisites.length === 0;
        const progress: Record<string, number> = {};
        for (const o of q.objectives) progress[o.id] = 0;
        this.state.quests[q.id] = {
          status: unlocked ? 'available' : 'locked',
          progress,
        };
      }
    }
    // Auto-start opening quests so Maksym immediately sees clear direction on the HUD!
    this.startQuest('q_lost_gifts');
    this.startQuest('q_hearth_lanterns');
  }

  getQuest(id: string): QuestDef | undefined {
    return this.byId.get(id);
  }

  getStatus(id: string) {
    return this.state.quests[id]?.status ?? 'locked';
  }

  getAllQuests(): Array<{ def: QuestDef; status: string; progress: Record<string, number> }> {
    return this.quests.map((def) => {
      const qs = this.state.quests[def.id] ?? { status: 'locked', progress: {} };
      return { def, status: qs.status, progress: qs.progress };
    });
  }

  getActiveQuests() {
    return this.getAllQuests().filter((q) => q.status === 'active');
  }

  startQuest(questId: string): boolean {
    const def = this.byId.get(questId);
    const qs = this.state.quests[questId];
    if (!def || !qs || qs.status === 'active' || qs.status === 'completed') return false;
    if (!def.prerequisites.every((pid) => this.state.quests[pid]?.status === 'completed')) {
      return false;
    }
    qs.status = 'active';
    this.syncInventoryObjectives(def);
    return true;
  }

  private syncInventoryObjectives(def: QuestDef): void {
    const qs = this.state.quests[def.id];
    if (!qs || qs.status !== 'active') return;
    for (const obj of def.objectives) {
      if (obj.type === 'collect') {
        if (obj.target === 'gift') {
          qs.progress[obj.id] = Math.min(obj.count, Math.max(qs.progress[obj.id] ?? 0, this.state.stats.giftsOpened));
        } else {
          qs.progress[obj.id] = Math.min(obj.count, Math.max(qs.progress[obj.id] ?? 0, this.inventory.getCount(obj.target)));
        }
      }
    }
  }

  /** Updates matching active quests and returns any newly completed QuestDefs. */
  recordEvent(ev: QuestEventPayload): QuestDef[] {
    const completed: QuestDef[] = [];
    const amount = ev.amount ?? 1;

    for (const def of this.quests) {
      const qs = this.state.quests[def.id];
      if (!qs || qs.status !== 'active') continue;

      let changed = false;
      for (const obj of def.objectives) {
        if (obj.type !== ev.type) continue;
        const matches =
          obj.target === ev.target ||
          (ev.type === 'open_chest' && obj.target === 'chest');
        if (!matches) continue;

        const prev = qs.progress[obj.id] ?? 0;
        const next = Math.min(obj.count, prev + amount);
        if (next !== prev) {
          qs.progress[obj.id] = next;
          changed = true;
        }
      }

      this.syncInventoryObjectives(def);
      if (changed || def.objectives.some((o) => o.type === 'collect')) {
        const done = def.objectives.every((o) => (qs.progress[o.id] ?? 0) >= o.count);
        if (done) {
          this.completeQuest(def.id);
          completed.push(def);
        }
      }
    }

    return completed;
  }

  /** Re-evaluates collect objectives (e.g., after receiving reward items). */
  refreshAllCollects(): QuestDef[] {
    const completed: QuestDef[] = [];
    for (const def of this.quests) {
      const qs = this.state.quests[def.id];
      if (!qs || qs.status !== 'active') continue;
      this.syncInventoryObjectives(def);
      if (def.objectives.every((o) => (qs.progress[o.id] ?? 0) >= o.count)) {
        this.completeQuest(def.id);
        completed.push(def);
      }
    }
    return completed;
  }

  completeQuest(questId: string): boolean {
    const def = this.byId.get(questId);
    const qs = this.state.quests[questId];
    if (!def || !qs || qs.status === 'completed') return false;

    qs.status = 'completed';
    for (const obj of def.objectives) {
      qs.progress[obj.id] = obj.count;
    }

    for (const r of def.rewards.items) {
      this.inventory.add(r.id, r.count);
    }
    this.onGrantXp(def.rewards.xp);

    if (def.rewards.unlocksZone) {
      this.unlockZone(def.rewards.unlocksZone);
    }

    // Unlock downstream quests whose prerequisites are now satisfied
    for (const other of this.quests) {
      const oqs = this.state.quests[other.id];
      if (!oqs || oqs.status !== 'locked') continue;
      if (other.prerequisites.every((pid) => this.state.quests[pid]?.status === 'completed')) {
        oqs.status = 'available';
      }
    }

    return true;
  }

  unlockZone(zoneId: ZoneId): void {
    if (!this.state.unlockedZones.includes(zoneId)) {
      this.state.unlockedZones.push(zoneId);
    }
  }

  isZoneUnlocked(zoneId: ZoneId): boolean {
    return this.state.unlockedZones.includes(zoneId);
  }
}
