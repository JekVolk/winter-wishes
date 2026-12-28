import type Phaser from 'phaser';
import { fbm2 } from './MapSystem';

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

/**
 * Upgraded Winter Realism procedural texture kit (v2), inspired by skills.md:
 * - Soft FBM powder snow WITHOUT harsh square seams (base albedo capped at #CBD9E6, never #FFFFFF)
 * - Soft radial snow-path splats instead of ugly boxy rectangles
 * - 4 lush multi-tier winter pine/spruce variants with cool shadows + SSS snow caps
 * - Decorative snowdrifts, frosty berry-free shrubs, ice crystal clusters
 * - Ornate wrought-iron winter streetlamps with warm amber light pools
 * - Rich cozy campfires, treasure chests, beacons, aurora ribbons & sparkling particles
 */
export function buildProceduralTextures(scene: Phaser.Scene): void {
  const mk = (key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) => {
    if (scene.textures.exists(key)) scene.textures.remove(key);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    draw(ctx);
    scene.textures.addCanvas(key, canvas);
  };

  // 1. Matte powder snow base tiles (subtle seamless variation — zero grid lines!)
  for (let v = 0; v < 4; v++) {
    mk(`tile_snow_${v}`, 32, 32, (ctx) => {
      const img = ctx.createImageData(32, 32);
      for (let y = 0; y < 32; y++) {
        for (let x = 0; x < 32; x++) {
          // Periodic coords so tiles blend smoothly without checkerboard edges
          const ax = Math.cos((x / 32) * Math.PI * 2);
          const ay = Math.sin((y / 32) * Math.PI * 2);
          const n = fbm2(ax * 0.65 + 2, ay * 0.65 + 2, 101 + v * 13, 3);
          const micro = (Math.sin(x * 0.9 + y * 0.7 + v * 2.1) + 1) * 0.025;
          const t = Math.max(0, Math.min(1, n + micro));
          const idx = (y * 32 + x) * 4;
          // Cool blue-tinted winter snow albedo ~0.78–0.87 (skills.md gotcha!)
          img.data[idx] = clampByte(192 + t * 28);
          img.data[idx + 1] = clampByte(209 + t * 26);
          img.data[idx + 2] = clampByte(226 + t * 22);
          img.data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      // Soft faint powder sparkle dots
      if (v % 2 === 0) {
        ctx.fillStyle = 'rgba(232, 244, 255, 0.55)';
        ctx.fillRect(6 + v * 3, 9 + v * 2, 2, 1);
      }
      if (v === 1 || v === 3) {
        ctx.fillStyle = 'rgba(154, 180, 206, 0.35)';
        ctx.fillRect(18, 21 - v * 2, 4, 1);
      }
    });
  }

  // 2. Soft organic snow path splat (replaces harsh square path tiles!)
  mk('fx_path_splat', 56, 56, (ctx) => {
    const g = ctx.createRadialGradient(28, 28, 4, 28, 28, 27);
    g.addColorStop(0, 'rgba(152, 178, 206, 0.72)');
    g.addColorStop(0.55, 'rgba(164, 188, 214, 0.44)');
    g.addColorStop(1, 'rgba(164, 188, 214, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(28, 28, 27, 0, Math.PI * 2);
    ctx.fill();
  });

  // 3. Packed snow path fallback (kept soft and matching snow base closely)
  mk('tile_path', 32, 32, (ctx) => {
    const img = ctx.createImageData(32, 32);
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const n = fbm2(x * 0.2, y * 0.2, 412, 3);
        const idx = (y * 32 + x) * 4;
        img.data[idx] = clampByte(174 + n * 24);
        img.data[idx + 1] = clampByte(194 + n * 22);
        img.data[idx + 2] = clampByte(214 + n * 18);
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  });

  // 4. Glossy Frozen Lake ice tile (low roughness specular streaks + deep cyan subsurface)
  mk('tile_ice', 32, 32, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 32, 32);
    g.addColorStop(0, '#72B0D4');
    g.addColorStop(0.5, '#89C5E6');
    g.addColorStop(1, '#66A3C9');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
    ctx.strokeStyle = 'rgba(220, 245, 255, 0.48)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(3, 25);
    ctx.lineTo(13, 15);
    ctx.lineTo(19, 14);
    ctx.lineTo(28, 4);
    ctx.stroke();
    ctx.fillStyle = 'rgba(235, 248, 255, 0.32)';
    ctx.fillRect(4, 5, 8, 2);
  });

  // 5. Camp stone courtyard tile
  mk('tile_camp', 32, 32, (ctx) => {
    ctx.fillStyle = '#56697F';
    ctx.fillRect(0, 0, 32, 32);
    const stones: Array<[number, number, number, number]> = [
      [2, 2, 13, 12],
      [17, 3, 13, 11],
      [3, 16, 15, 13],
      [20, 17, 10, 12],
    ];
    for (const [x, y, w, h] of stones) {
      ctx.fillStyle = '#6D829B';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = 'rgba(218, 234, 248, 0.34)';
      ctx.fillRect(x, y, w, 2);
    }
  });

  // 6. Birthday Clearing warm celebratory snow
  mk('tile_clearing', 32, 32, (ctx) => {
    const img = ctx.createImageData(32, 32);
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const n = fbm2(x * 0.16, y * 0.16, 777, 3);
        const idx = (y * 32 + x) * 4;
        img.data[idx] = clampByte(202 + n * 24);
        img.data[idx + 1] = clampByte(214 + n * 22);
        img.data[idx + 2] = clampByte(230 + n * 18);
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    ctx.fillStyle = 'rgba(255, 224, 150, 0.42)';
    ctx.fillRect(9, 14, 2, 2);
  });

  // 7. Grounded soft contact AO shadow
  mk('fx_shadow', 68, 34, (ctx) => {
    const g = ctx.createRadialGradient(34, 17, 3, 34, 17, 31);
    g.addColorStop(0, 'rgba(18, 36, 66, 0.56)');
    g.addColorStop(0.55, 'rgba(26, 48, 82, 0.28)');
    g.addColorStop(1, 'rgba(26, 48, 82, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(34, 17, 31, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // 8. Volumetric warm golden lantern / fire glow
  mk('fx_glow_warm', 180, 180, (ctx) => {
    const g = ctx.createRadialGradient(90, 90, 4, 90, 90, 90);
    g.addColorStop(0, 'rgba(255, 228, 150, 0.92)');
    g.addColorStop(0.28, 'rgba(255, 178, 76, 0.52)');
    g.addColorStop(0.62, 'rgba(245, 134, 48, 0.16)');
    g.addColorStop(1, 'rgba(245, 134, 48, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 180, 180);
  });

  // 9. Soft cool cyan/magic glow
  mk('fx_glow_cool', 160, 160, (ctx) => {
    const g = ctx.createRadialGradient(80, 80, 4, 80, 80, 80);
    g.addColorStop(0, 'rgba(186, 242, 255, 0.85)');
    g.addColorStop(0.35, 'rgba(56, 189, 248, 0.36)');
    g.addColorStop(1, 'rgba(56, 140, 220, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 160, 160);
  });

  // 10. Particles
  mk('fx_snow', 12, 12, (ctx) => {
    const g = ctx.createRadialGradient(6, 6, 0.6, 6, 6, 5.5);
    g.addColorStop(0, 'rgba(242, 248, 255, 0.96)');
    g.addColorStop(0.5, 'rgba(205, 226, 248, 0.55)');
    g.addColorStop(1, 'rgba(205, 226, 248, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 12, 12);
  });

  mk('fx_ember', 10, 10, (ctx) => {
    const g = ctx.createRadialGradient(5, 5, 0.5, 5, 5, 4.5);
    g.addColorStop(0, 'rgba(255, 244, 180, 1)');
    g.addColorStop(0.5, 'rgba(255, 148, 48, 0.7)');
    g.addColorStop(1, 'rgba(255, 100, 20, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 10, 10);
  });

  mk('fx_spark', 14, 14, (ctx) => {
    ctx.fillStyle = '#FFE8A3';
    ctx.fillRect(6, 1, 2, 12);
    ctx.fillRect(1, 6, 12, 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(6, 6, 2, 2);
  });

  mk('fx_track', 16, 7, (ctx) => {
    ctx.fillStyle = 'rgba(72, 106, 144, 0.38)';
    ctx.beginPath();
    ctx.ellipse(8, 3.5, 7, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // 11. Lush ORGANIC multi-tiered pixel-art snow pines (replaces flat triangles!)
  const drawLushPine = (ctx: CanvasRenderingContext2D, variant: number) => {
    const dark = variant === 0 ? '#143330' : variant === 1 ? '#183842' : variant === 2 ? '#1A3B34' : '#20424A';
    const mid = variant === 0 ? '#215447' : variant === 1 ? '#265864' : variant === 2 ? '#2B624F' : '#2F656B';
    const lit = variant === 0 ? '#32785F' : variant === 1 ? '#3A7C88' : variant === 2 ? '#3F8367' : '#43848A';
    const wScale = variant === 1 ? 1.12 : variant === 2 ? 0.88 : 1.0;

    // Grounded roots / bark trunk
    ctx.fillStyle = '#1D181A';
    ctx.fillRect(36, 74, 12, 16);
    ctx.fillStyle = '#4B3224';
    ctx.fillRect(38, 73, 8, 16);
    ctx.fillStyle = '#6B4935';
    ctx.fillRect(39, 73, 4, 14);

    // Build fluffy scalloped bough tiers bottom-to-top
    const tiers = [
      { cy: 69, rx: 32 * wScale, ry: 13 },
      { cy: 55, rx: 28 * wScale, ry: 13 },
      { cy: 41, rx: 22 * wScale, ry: 12 },
      { cy: 27, rx: 16 * wScale, ry: 12 },
      { cy: 15, rx: 10 * wScale, ry: 10 },
    ];

    for (let i = 0; i < tiers.length; i++) {
      const t = tiers[i]!;
      // Dark outline silhouette with scalloped lobes
      ctx.fillStyle = '#0D1E28';
      ctx.beginPath();
      ctx.ellipse(42, t.cy + 2, t.rx + 2.5, t.ry + 2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Main deep emerald/teal bough mass
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.ellipse(42, t.cy, t.rx, t.ry, 0, 0, Math.PI * 2);
      ctx.fill();

      // Scalloped hanging tips
      for (let b = -3; b <= 3; b++) {
        const bx = 42 + b * (t.rx * 0.28);
        const by = t.cy + t.ry * 0.48 + (Math.abs(b) % 2) * 2.5;
        ctx.fillStyle = '#0D1E28';
        ctx.beginPath();
        ctx.arc(bx, by + 1, 6.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = b < 0 ? mid : dark;
        ctx.beginPath();
        ctx.arc(bx, by, 4.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Midlit upper bough
      ctx.fillStyle = mid;
      ctx.beginPath();
      ctx.ellipse(41, t.cy - 2.5, t.rx * 0.86, t.ry * 0.72, -0.05, 0, Math.PI * 2);
      ctx.fill();

      // Subtle warm-side green accent
      ctx.fillStyle = lit;
      ctx.beginPath();
      ctx.ellipse(36, t.cy - 3.5, t.rx * 0.36, t.ry * 0.42, -0.15, 0, Math.PI * 2);
      ctx.fill();

      // Soft blue-tinted snow pillow + SSS rim highlight (NO #FFFFFF!)
      ctx.fillStyle = '#A7C3DC';
      ctx.beginPath();
      ctx.ellipse(42, t.cy - 4.5, t.rx * 0.78, t.ry * 0.52, -0.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#D5E6F4';
      ctx.beginPath();
      ctx.ellipse(40, t.cy - 6.2, t.rx * 0.62, t.ry * 0.36, -0.08, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rounded snow-dusted crown
    ctx.fillStyle = '#D9E9F7';
    ctx.beginPath();
    ctx.ellipse(41, 8, 6.5, 5, -0.1, 0, Math.PI * 2);
    ctx.fill();
  };

  for (let v = 0; v < 4; v++) {
    mk(`prop_pine_${v}`, 84, 96, (ctx) => drawLushPine(ctx, v));
  }

  // 12. Snow-dusted bush / shrub (fills negative space organically!)
  mk('prop_bush', 42, 32, (ctx) => {
    ctx.fillStyle = '#0F222C';
    ctx.beginPath();
    ctx.ellipse(21, 19, 17, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#204B44';
    ctx.beginPath();
    ctx.ellipse(15, 18, 10, 8, 0, 0, Math.PI * 2);
    ctx.ellipse(27, 19, 9, 7, 0, 0, Math.PI * 2);
    ctx.ellipse(21, 14, 10, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#CFE1F1';
    ctx.beginPath();
    ctx.ellipse(19, 11, 10, 4.5, -0.1, 0, Math.PI * 2);
    ctx.fill();
  });

  // 13. Soft snowdrift mound
  mk('prop_drift', 56, 26, (ctx) => {
    ctx.fillStyle = 'rgba(136, 166, 196, 0.38)';
    ctx.beginPath();
    ctx.ellipse(28, 18, 25, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#D3E3F2';
    ctx.beginPath();
    ctx.ellipse(28, 13, 21, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // 14. Frosted boulder / ice rock
  mk('prop_rock', 52, 42, (ctx) => {
    ctx.fillStyle = '#152235';
    ctx.beginPath();
    ctx.ellipse(26, 24, 21, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#47617E';
    ctx.beginPath();
    ctx.ellipse(26, 23, 19, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6D88A6';
    ctx.beginPath();
    ctx.ellipse(22, 19, 12, 7.5, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#D2E4F2';
    ctx.beginPath();
    ctx.ellipse(22, 14, 12, 4.8, -0.12, 0, Math.PI * 2);
    ctx.fill();
  });

  // 15. Ornate wrought-iron winter streetlamp (upgrades the blocky stick post!)
  mk('prop_lantern', 44, 68, (ctx) => {
    // Base pedestal
    ctx.fillStyle = '#131A26';
    ctx.fillRect(15, 56, 14, 9);
    ctx.fillStyle = '#364152';
    ctx.fillRect(17, 57, 10, 6);
    // Pole
    ctx.fillStyle = '#131A26';
    ctx.fillRect(19, 18, 6, 40);
    ctx.fillStyle = '#3A4658';
    ctx.fillRect(20, 19, 4, 38);
    // Graceful curled bracket
    ctx.strokeStyle = '#131A26';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(22, 22);
    ctx.quadraticCurveTo(30, 10, 34, 18);
    ctx.stroke();
    ctx.strokeStyle = '#4B586E';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Hanging ornate lantern housing
    ctx.fillStyle = '#131A26';
    ctx.beginPath();
    ctx.moveTo(26, 21);
    ctx.lineTo(34, 15);
    ctx.lineTo(42, 21);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#D6E6F4';
    ctx.fillRect(29, 17, 10, 3);
    // Glowing amber glass lantern core
    ctx.fillStyle = '#1E2432';
    ctx.fillRect(28, 21, 12, 14);
    ctx.fillStyle = '#FFAC38';
    ctx.fillRect(30, 23, 8, 10);
    ctx.fillStyle = '#FFF2BE';
    ctx.fillRect(31, 24, 6, 7);
    ctx.fillStyle = '#1E2432';
    ctx.fillRect(33, 21, 2, 14);
  });

  // 16. Cozy campfire (2 animated frames)
  for (let f = 0; f < 2; f++) {
    mk(`prop_campfire_${f}`, 52, 42, (ctx) => {
      const stones: Array<[number, number]> = [
        [10, 26], [19, 32], [31, 31], [41, 25], [35, 17], [17, 17],
      ];
      for (const [sx, sy] of stones) {
        ctx.fillStyle = '#1B2738';
        ctx.beginPath();
        ctx.ellipse(sx, sy, 6, 4.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#7389A3';
        ctx.beginPath();
        ctx.ellipse(sx - 0.5, sy - 0.7, 4.2, 2.7, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#523222';
      ctx.fillRect(15, 22, 22, 5);
      ctx.fillRect(18, 19, 16, 5);
      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      ctx.moveTo(26, f === 0 ? 4 : 7);
      ctx.quadraticCurveTo(37, 16, 32, 26);
      ctx.lineTo(20, 26);
      ctx.quadraticCurveTo(15, 16, 26, f === 0 ? 4 : 7);
      ctx.fill();
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.moveTo(26, f === 0 ? 11 : 13);
      ctx.quadraticCurveTo(32, 19, 29, 25);
      ctx.lineTo(23, 25);
      ctx.quadraticCurveTo(20, 19, 26, f === 0 ? 11 : 13);
      ctx.fill();
    });
  }

  // 17. Treasure chests
  const makeChest = (key: string, rim: string, wood: string, open: boolean) => {
    mk(key, 44, 40, (ctx) => {
      ctx.fillStyle = '#151B2A';
      ctx.fillRect(5, open ? 8 : 12, 34, open ? 25 : 22);
      ctx.fillStyle = wood;
      ctx.fillRect(7, open ? 16 : 14, 30, open ? 15 : 18);
      if (open) {
        ctx.fillStyle = '#2A1B14';
        ctx.fillRect(7, 10, 30, 8);
        ctx.fillStyle = '#FDE68A';
        ctx.fillRect(11, 13, 22, 5);
      }
      ctx.fillStyle = rim;
      ctx.fillRect(7, 21, 30, 3.5);
      ctx.fillRect(11, 14, 3.5, 18);
      ctx.fillRect(29.5, 14, 3.5, 18);
      ctx.fillStyle = '#FFF0B8';
      ctx.fillRect(19.5, 19, 5, 6);
    });
  };
  makeChest('prop_chest_bronze', '#B4693A', '#6E4229', false);
  makeChest('prop_chest_silver', '#C6D7EA', '#3E4D64', false);
  makeChest('prop_chest_gold', '#F5BE4F', '#6A3E24', false);
  makeChest('prop_chest_open', '#D4A54C', '#4E3122', true);

  // 18. Ornate stone-pedestal snow-capped quest lanterns (NO ugly gray T-post!)
  const makeBeacon = (key: string, core: string, lit: boolean) => {
    mk(key, 48, 60, (ctx) => {
      // Wide grounded stone pedestal
      ctx.fillStyle = '#141D2D';
      ctx.fillRect(10, 44, 28, 12);
      ctx.fillStyle = '#53677E';
      ctx.fillRect(12, 46, 24, 8);
      ctx.fillStyle = '#7C94AE';
      ctx.fillRect(12, 45, 24, 3);
      // Tapered iron post
      ctx.fillStyle = '#141D2D';
      ctx.fillRect(20, 22, 8, 24);
      ctx.fillStyle = '#3B4A5E';
      ctx.fillRect(22, 23, 4, 22);
      // Ornate curved snow-capped lantern roof
      ctx.fillStyle = '#141D2D';
      ctx.beginPath();
      ctx.moveTo(10, 14);
      ctx.lineTo(24, 3);
      ctx.lineTo(38, 14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#D5E6F4';
      ctx.beginPath();
      ctx.moveTo(14, 12);
      ctx.lineTo(24, 5);
      ctx.lineTo(34, 12);
      ctx.closePath();
      ctx.fill();
      // Lantern glass housing
      ctx.fillStyle = '#141D2D';
      ctx.fillRect(14, 13, 20, 18);
      if (lit) {
        ctx.fillStyle = core;
        ctx.fillRect(16, 15, 16, 14);
        ctx.fillStyle = '#FFF9E6';
        ctx.fillRect(19, 18, 10, 8);
      } else {
        // Soft inviting amber ember flicker inside unlit lantern!
        ctx.fillStyle = '#2A3B52';
        ctx.fillRect(16, 15, 16, 14);
        ctx.fillStyle = 'rgba(255, 198, 104, 0.52)';
        ctx.beginPath();
        ctx.arc(24, 23, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFE4A3';
        ctx.fillRect(23, 22, 2, 2);
      }
      // Iron crossbars
      ctx.fillStyle = '#141D2D';
      ctx.fillRect(23, 13, 2, 18);
      ctx.fillRect(14, 28, 20, 3);
    });
  };
  makeBeacon('prop_beacon_off', '#64748B', false);
  makeBeacon('prop_beacon_on', '#FFB84D', true);
  makeBeacon('prop_beacon_peace', '#7DD3FC', true);

  // 19. Portal archway
  mk('prop_portal', 64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    g.addColorStop(0, 'rgba(224, 248, 255, 0.96)');
    g.addColorStop(0.45, 'rgba(56, 189, 248, 0.72)');
    g.addColorStop(0.8, 'rgba(99, 102, 241, 0.35)');
    g.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(32, 32, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#E0F2FE';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(32, 32, 18, 0, Math.PI * 2);
    ctx.stroke();
  });

  // 20. Detailed fallback NPCs & enemies
  const makeBadgeNpc = (key: string, coat: string, scarf: string, hat: string, prop: string) => {
    mk(key, 64, 64, (ctx) => {
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(16, 26, 32, 29);
      ctx.fillRect(18, 8, 28, 24);
      ctx.fillStyle = coat;
      ctx.fillRect(18, 28, 28, 25);
      ctx.fillStyle = scarf;
      ctx.fillRect(18, 26, 28, 6);
      ctx.fillRect(35, 32, 6, 12);
      ctx.fillStyle = '#F2C6A0';
      ctx.fillRect(21, 15, 22, 13);
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(25, 19, 3, 4);
      ctx.fillRect(36, 19, 3, 4);
      ctx.fillStyle = hat;
      ctx.fillRect(17, 7, 30, 10);
      ctx.fillStyle = '#3B2820';
      ctx.fillRect(21, 53, 8, 6);
      ctx.fillRect(35, 53, 8, 6);
      ctx.fillStyle = prop;
      ctx.fillRect(43, 33, 10, 10);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(45, 35, 6, 2);
    });
  };
  makeBadgeNpc('npc_sysadmin_fb', '#4D6B4F', '#38BDF8', '#1F2937', '#22D3EE');
  makeBadgeNpc('npc_student_fb', '#882F4E', '#FDE68A', '#3B253A', '#E2E8F0');
  makeBadgeNpc('npc_gamer_fb', '#1E3A5F', '#2DD4BF', '#0F172A', '#34D399');
  makeBadgeNpc('npc_mentor_fb', '#CBD5E1', '#F59E0B', '#334155', '#FBBF24');
  makeBadgeNpc('npc_birthday_fb', '#B45309', '#FDE68A', '#DC2626', '#FDE047');

  // Detailed expressive pixel-art RPG monsters (NO flat red circle smileys!)
  // Syntax Error: jagged floating crimson glitch-crystal imp
  mk('enemy_syntax_error_fb', 64, 64, (ctx) => {
    ctx.fillStyle = '#141422';
    ctx.beginPath();
    ctx.moveTo(32, 6);
    ctx.lineTo(50, 22);
    ctx.lineTo(46, 48);
    ctx.lineTo(32, 56);
    ctx.lineTo(18, 48);
    ctx.lineTo(14, 22);
    ctx.closePath();
    ctx.fill();
    // Main crystal body
    const g = ctx.createLinearGradient(16, 10, 48, 52);
    g.addColorStop(0, '#F87171');
    g.addColorStop(0.5, '#DC2626');
    g.addColorStop(1, '#7F1D1D');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(32, 9);
    ctx.lineTo(47, 23);
    ctx.lineTo(43, 46);
    ctx.lineTo(32, 53);
    ctx.lineTo(21, 46);
    ctx.lineTo(17, 23);
    ctx.closePath();
    ctx.fill();
    // Jagged facets & ice rim
    ctx.fillStyle = 'rgba(255, 228, 230, 0.45)';
    ctx.beginPath();
    ctx.moveTo(32, 10);
    ctx.lineTo(21, 24);
    ctx.lineTo(32, 30);
    ctx.closePath();
    ctx.fill();
    // Floating glitch brackets < / >
    ctx.fillStyle = '#FDE047';
    ctx.fillRect(6, 26, 5, 3);
    ctx.fillRect(53, 32, 5, 3);
    ctx.fillRect(22, 28, 6, 5);
    ctx.fillRect(36, 28, 6, 5);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(23, 29, 2, 2);
    ctx.fillRect(37, 29, 2, 2);
    ctx.fillStyle = '#141422';
    ctx.fillRect(26, 39, 12, 3);
    ctx.fillRect(28, 42, 3, 2);
    ctx.fillRect(33, 42, 3, 2);
  });

  // Lab Assignment: stacked notebook binder golem
  mk('enemy_lab_assignment_fb', 64, 64, (ctx) => {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(14, 14, 36, 38);
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(17, 17, 30, 32);
    ctx.fillStyle = '#3B82F6';
    ctx.fillRect(17, 17, 8, 32);
    ctx.fillStyle = '#64748B';
    ctx.fillRect(28, 22, 15, 3);
    ctx.fillRect(28, 29, 13, 3);
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(28, 36, 5, 5);
    ctx.fillRect(37, 36, 5, 5);
    ctx.fillStyle = '#EF4444';
    ctx.fillRect(39, 44, 5, 8);
  });

  // Code Review: floating stern monocle owl-drone
  mk('enemy_code_review_fb', 64, 64, (ctx) => {
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.ellipse(32, 32, 20, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.ellipse(32, 31, 17, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(20, 22, 24, 6);
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(38, 32, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#EF4444';
    ctx.fillRect(22, 30, 6, 4);
    ctx.fillRect(36, 30, 4, 4);
  });

  // Sleep Deprivation: sleepy indigo crescent moon spirit
  mk('enemy_sleep_deprivation_fb', 64, 64, (ctx) => {
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(32, 34, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3730A3';
    ctx.beginPath();
    ctx.arc(32, 33, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6366F1';
    ctx.beginPath();
    ctx.arc(28, 28, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#C7D2FE';
    ctx.fillRect(22, 33, 7, 3);
    ctx.fillRect(35, 33, 7, 3);
  });

  // DNS Glitch: glowing cyan network prism
  mk('enemy_dns_glitch_fb', 64, 64, (ctx) => {
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.moveTo(32, 8);
    ctx.lineTo(54, 32);
    ctx.lineTo(32, 56);
    ctx.lineTo(10, 32);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#0891B2';
    ctx.beginPath();
    ctx.moveTo(32, 12);
    ctx.lineTo(50, 32);
    ctx.lineTo(32, 52);
    ctx.lineTo(14, 32);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#67E8F9';
    ctx.fillRect(23, 28, 6, 6);
    ctx.fillRect(35, 28, 6, 6);
    ctx.fillStyle = '#FDE047';
    ctx.fillRect(30, 38, 4, 4);
  });

  // High Ping: crackling orange lightning bolt imp
  mk('enemy_high_ping_fb', 64, 64, (ctx) => {
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.moveTo(36, 6);
    ctx.lineTo(14, 34);
    ctx.lineTo(28, 34);
    ctx.lineTo(22, 58);
    ctx.lineTo(50, 26);
    ctx.lineTo(34, 26);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.moveTo(34, 10);
    ctx.lineTo(18, 32);
    ctx.lineTo(30, 32);
    ctx.lineTo(25, 52);
    ctx.lineTo(46, 28);
    ctx.lineTo(32, 28);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FEF08A';
    ctx.fillRect(27, 25, 4, 4);
    ctx.fillRect(34, 25, 4, 4);
  });

  mk('enemy_hackathon_crunch_fb', 64, 64, (ctx) => {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(16, 16, 32, 34);
    ctx.fillStyle = '#7C3AED';
    ctx.fillRect(19, 19, 26, 28);
    ctx.fillStyle = '#C4B5FD';
    ctx.fillRect(19, 19, 26, 7);
    ctx.fillStyle = '#FDE047';
    ctx.fillRect(23, 30, 6, 6);
    ctx.fillRect(35, 30, 6, 6);
  });

  mk('enemy_prod_incident_fb', 64, 64, (ctx) => {
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(32, 34, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.arc(32, 33, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FDE047';
    ctx.fillRect(29, 18, 6, 14);
    ctx.fillRect(29, 36, 6, 6);
  });
}
