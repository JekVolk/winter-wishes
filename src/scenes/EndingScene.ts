import Phaser from 'phaser';
import { EventBus } from '../game/EventBus';
import type { GameSession } from '../game/GameState';

export class EndingScene extends Phaser.Scene {
  private fireworkTimer?: Phaser.Time.TimerEvent;
  private snowEmitter?: Phaser.GameObjects.Particles.ParticleEmitter;

  constructor() {
    super('EndingScene');
  }

  create(): void {
    const session = this.registry.get('session') as GameSession;
    session.state.stats.endingReached = true;
    session.persist();
    session.audio.setMusicMode('celebration');

    const w = this.scale.width;
    const h = this.scale.height;

    // Joyful golden-hour winter sky (blue zenith melting into warm peach/gold horizon!)
    const bg = this.add.graphics();
    bg.fillGradientStyle(0x284e78, 0x35648f, 0x89aac4, 0xf2cfa0, 1);
    bg.fillRect(0, 0, w, h);

    // Subtle glowing aurora ribbons in the upper sky!
    const aurora1 = this.add.ellipse(w * 0.35, h * 0.14, w * 0.72, h * 0.16, 0x38bdf8, 0.12).setBlendMode(Phaser.BlendModes.ADD);
    const aurora2 = this.add.ellipse(w * 0.68, h * 0.18, w * 0.65, h * 0.14, 0x34d399, 0.1).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: aurora1, x: w * 0.42, alpha: 0.18, duration: 4200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.tweens.add({ targets: aurora2, x: w * 0.6, alpha: 0.16, duration: 5100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // Twinkling stars
    for (let i = 0; i < 70; i++) {
      const st = this.add
        .image(Math.random() * w, Math.random() * h * 0.48, 'fx_spark')
        .setScale(0.3 + Math.random() * 0.55)
        .setAlpha(0.3 + Math.random() * 0.6);
      this.tweens.add({
        targets: st,
        alpha: 0.12,
        duration: 1100 + Math.random() * 1400,
        yoyo: true,
        repeat: -1,
      });
    }

    // Distant pine silhouettes on the horizon line for cinematic depth
    const horizonY = h * 0.53;
    const silCount = Math.max(10, Math.ceil(w / 90));
    for (let i = 0; i <= silCount; i++) {
      const sx = (i / silCount) * w;
      this.add
        .image(sx, horizonY - 12, `prop_pine_${i % 4}`)
        .setScale(0.65 + (i % 3) * 0.14)
        .setTint(0x162b47)
        .setAlpha(0.85)
        .setDepth(1);
    }

    // Snowy festive ground placed in the MIDDLE so tree & friends sit CLEARLY ABOVE the bottom card!
    const groundY = h * 0.56;
    this.add.ellipse(w / 2, groundY + h * 0.12, w * 1.35, h * 0.48, 0xc9daea).setDepth(2);
    this.add.ellipse(w / 2, groundY + h * 0.08, w * 0.9, h * 0.24, 0xd8e8f5, 0.55).setDepth(2);

    // Warm radiant glow behind the Birthday Tree (upper-center stage — 100% unobstructed!)
    const treeY = Math.max(150, h * 0.34);
    const treeGlow = this.add
      .image(w / 2, treeY + 8, 'fx_glow_warm')
      .setScale(Math.min(3.4, Math.max(2.0, w / 340)))
      .setAlpha(0.75)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(3);
    this.tweens.add({
      targets: treeGlow,
      alpha: 0.92,
      scale: treeGlow.scale * 1.09,
      duration: 1800,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // Tree AO shadow + festive AI-generated Birthday Tree
    const treeScale = Math.min(0.95, Math.max(0.56, h / 780));
    this.add.image(w / 2, treeY + 115 * treeScale, 'fx_shadow').setScale(2.8 * treeScale, 1.2 * treeScale).setDepth(3);
    const tree = this.add
      .image(w / 2, treeY, 'prop_birthday_tree')
      .setScale(treeScale)
      .setDepth(5);

    // Gifts clustered lovingly around the tree base
    const giftSpread = Math.min(140, w * 0.24);
    [-1, -0.52, 0.52, 1].forEach((m, idx) => {
      const gx = w / 2 + m * giftSpread;
      const gy = tree.y + tree.displayHeight * 0.38 + (idx % 2) * 12;
      this.add.image(gx, gy + 12, 'fx_shadow').setScale(0.68, 0.4).setDepth(4);
      const gift = this.add.image(gx, gy, 'item_gift').setScale(0.32 + (idx % 2) * 0.04).setDepth(6);
      this.tweens.add({
        targets: gift,
        y: gy - 4,
        duration: 1100 + idx * 140,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    });

    // Hero Maksym + NPC friends gathered joyfully IN PLAIN SIGHT!
    const spreadX = Math.min(1, w / 860);
    const baseY = tree.y + tree.displayHeight * 0.46;
    const guests: Array<{ key: string; ox: number; oy: number; scale: number }> = [
      { key: 'hero_maksym', ox: 0, oy: 24, scale: 0.62 },
      { key: 'npc_guide', ox: -175, oy: 12, scale: 0.58 },
      { key: 'npc_hearth', ox: 175, oy: 14, scale: 0.56 },
      { key: 'npc_sysadmin_fb', ox: -255, oy: 34, scale: 0.78 },
      { key: 'npc_student_fb', ox: 255, oy: 34, scale: 0.78 },
      { key: 'npc_gamer_fb', ox: -102, oy: 42, scale: 0.74 },
      { key: 'npc_mentor_fb', ox: 102, oy: 42, scale: 0.74 },
    ];
    for (const g of guests) {
      const gx = w / 2 + g.ox * spreadX;
      const gy = baseY + g.oy;
      const spriteKey = this.textures.exists(g.key) ? g.key : 'npc_guide';
      this.add.image(gx, gy + 24, 'fx_shadow').setScale(0.76, 0.4).setDepth(4);
      const sp = this.add.image(gx, gy, spriteKey).setScale(g.scale).setDepth(7 + g.oy * 0.01);
      this.tweens.add({
        targets: sp,
        y: gy - 6,
        duration: 820 + Math.random() * 440,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    // Soft celebratory snowfall
    this.snowEmitter = this.add.particles(0, -10, 'fx_snow', {
      x: { min: 0, max: w },
      y: -10,
      lifespan: 7000,
      speedY: { min: 28, max: 66 },
      speedX: { min: -22, max: 16 },
      scale: { start: 0.35, end: 0.85 },
      alpha: { start: 0.8, end: 0.1 },
      quantity: 2,
      frequency: 140,
    });
    this.snowEmitter.setDepth(12);

    // Vivid fireworks in the clear left/right upper sky!
    const launchFirework = () => {
      session.audio.playSfx('firework');
      const side = Math.random() < 0.5 ? 0.12 + Math.random() * 0.24 : 0.64 + Math.random() * 0.24;
      const fx = w * side;
      const fy = h * (0.1 + Math.random() * 0.26);
      const colors = [0xffd166, 0x7dd3fc, 0xfda4af, 0x86efac, 0xc4b5fd, 0xffbe55];
      const tint = colors[Math.floor(Math.random() * colors.length)] ?? 0xffd166;
      const emitter = this.add.particles(fx, fy, 'fx_spark', {
        speed: { min: 55, max: 210 },
        angle: { min: 0, max: 360 },
        scale: { start: 1.2, end: 0 },
        alpha: { start: 1, end: 0 },
        gravityY: 95,
        lifespan: 1100,
        tint,
        emitting: false,
      });
      emitter.setDepth(11);
      emitter.explode(30);
      this.time.delayedCall(1300, () => emitter.destroy());
    };
    launchFirework();
    this.time.delayedCall(450, launchFirework);
    this.fireworkTimer = this.time.addEvent({
      delay: 1400,
      loop: true,
      callback: launchFirework,
    });

    const ending = session.registry.data.events.endingSequence;
    const lastStage = ending.stages[ending.stages.length - 1];
    session.audio.playVoice(ending.audio, String(lastStage?.text ?? ''));
    EventBus.emit('game:ending');

    // Bug #20 fix: "Ще салют" button & responsive resize work inside EndingScene!
    const unsubReplay = EventBus.on('game:replay-ending', () => {
      this.scene.restart();
    });
    const onResize = () => {
      this.scene.restart();
    };
    this.scale.on('resize', onResize);

    this.events.once('shutdown', () => {
      unsubReplay();
      this.scale.off('resize', onResize);
      this.fireworkTimer?.destroy();
      this.snowEmitter?.destroy();
    });
  }
}
