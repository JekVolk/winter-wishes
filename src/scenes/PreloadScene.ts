import Phaser from 'phaser';

export const AI_SPRITES: Array<{ key: string; url: string }> = [
  { key: 'hero_maksym', url: './assets/characters/hero_maksym.png' },
  { key: 'npc_guide', url: './assets/npcs/npc_guide.png' },
  { key: 'npc_hearth', url: './assets/npcs/npc_hearth.png' },
  { key: 'enemy_critical_bug', url: './assets/enemies/critical_bug.png' },
  { key: 'enemy_merge_conflict', url: './assets/enemies/merge_conflict.png' },
  { key: 'enemy_procrastination', url: './assets/enemies/procrastination.png' },
  { key: 'enemy_broken_backup', url: './assets/enemies/broken_backup.png' },
  { key: 'boss_deadline', url: './assets/bosses/deadline.png' },
  { key: 'boss_session', url: './assets/bosses/session.png' },
  { key: 'item_gift', url: './assets/items/gift.png' },
  { key: 'item_star', url: './assets/items/star.png' },
  { key: 'item_peace_amulet', url: './assets/items/peace_amulet.png' },
  { key: 'item_debug_hammer', url: './assets/items/debug_hammer.png' },
  { key: 'item_golden_keyboard', url: './assets/items/golden_keyboard.png' },
  { key: 'prop_birthday_tree', url: './assets/props/birthday_tree.png' },
];

export class PreloadScene extends Phaser.Scene {
  constructor() {
    super('PreloadScene');
  }

  preload(): void {
    const w = this.scale.width;
    const h = this.scale.height;

    const barBg = this.add.rectangle(w / 2, h / 2, Math.min(340, w * 0.72), 14, 0x1e2e47).setStrokeStyle(1, 0x5c8ab8);
    const barFill = this.add.rectangle(barBg.x - barBg.width / 2 + 2, h / 2, 4, 10, 0xffbe55).setOrigin(0, 0.5);
    const label = this.add
      .text(w / 2, h / 2 - 30, 'Завантажуємо зимову казку для Максима…', {
        fontFamily: 'Nunito, system-ui, sans-serif',
        fontSize: '15px',
        color: '#dce9f7',
      })
      .setOrigin(0.5);

    this.load.on('progress', (value: number) => {
      barFill.width = Math.max(4, (barBg.width - 4) * value);
    });
    this.load.on('complete', () => {
      label.setText('Готово! ❄️');
    });

    for (const s of AI_SPRITES) {
      this.load.image(s.key, s.url);
    }
  }

  create(): void {
    this.scene.start('WorldScene');
  }
}
