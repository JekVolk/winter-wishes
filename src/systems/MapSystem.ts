import type { SaveState, ZoneDef, ZoneId } from '../game/types';

export type TerrainKind = 'snow' | 'path' | 'ice' | 'camp' | 'clearing';

export interface GeneratedZoneMap {
  zone: ZoneDef;
  width: number;
  height: number;
  tileSize: number;
  terrain: TerrainKind[][];
  obstacles: boolean[][]; // true = solid rock/pine wall
  trees: Array<{ x: number; y: number; scale: number; variant: number }>;
  rocks: Array<{ x: number; y: number; scale: number }>;
  campfires: Array<{ x: number; y: number }>;
  lanterns: Array<{ x: number; y: number }>;
}

/** Deterministic 32-bit PRNG (Bug #6 fix: Math.imul prevents float64 overflow!). */
function hash2(x: number, y: number, seed: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function smoothNoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const aa = hash2(xi, yi, seed);
  const ba = hash2(xi + 1, yi, seed);
  const ab = hash2(xi, yi + 1, seed);
  const bb = hash2(xi + 1, yi + 1, seed);
  return aa * (1 - u) * (1 - v) + ba * u * (1 - v) + ab * (1 - u) * v + bb * u * v;
}

export function fbm2(x: number, y: number, seed: number, octaves = 3): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    value += amp * smoothNoise(x * freq, y * freq, seed + i * 31);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return value / norm;
}

export class FogOfWarSystem {
  private explored = new Uint8Array(0);
  public width = 0;
  public height = 0;
  private zoneId: ZoneId = 'snowy_forest';

  constructor(private readonly state: SaveState) {}

  initZone(zone: ZoneDef): void {
    this.zoneId = zone.id;
    this.width = zone.sizeTiles.width;
    this.height = zone.sizeTiles.height;
    this.explored = new Uint8Array(this.width * this.height);

    const saved = this.state.fogExplored[zone.id];
    if (saved && saved.length === this.width * this.height) {
      for (let i = 0; i < saved.length; i++) {
        this.explored[i] = saved.charCodeAt(i) === 49 ? 1 : 0;
      }
    }
    if (!zone.fogOfWar.enabled) {
      this.explored.fill(1);
    }
  }

  reveal(tileX: number, tileY: number, radiusTiles: number): boolean {
    const r = Math.max(2, Math.ceil(radiusTiles));
    const r2 = radiusTiles * radiusTiles;
    let changed = false;
    for (let dy = -r; dy <= r; dy++) {
      const ny = Math.round(tileY) + dy;
      if (ny < 0 || ny >= this.height) continue;
      for (let dx = -r; dx <= r; dx++) {
        const nx = Math.round(tileX) + dx;
        if (nx < 0 || nx >= this.width) continue;
        if (dx * dx + dy * dy <= r2) {
          const idx = ny * this.width + nx;
          if (this.explored[idx] === 0) {
            this.explored[idx] = 1;
            changed = true;
          }
        }
      }
    }
    return changed;
  }

  isExplored(tileX: number, tileY: number): boolean {
    const tx = Math.floor(tileX);
    const ty = Math.floor(tileY);
    if (tx < 0 || ty < 0 || tx >= this.width || ty >= this.height) return false;
    return this.explored[ty * this.width + tx] === 1;
  }

  getExploredPercent(): number {
    if (this.explored.length === 0) return 0;
    let count = 0;
    for (let i = 0; i < this.explored.length; i++) count += this.explored[i] ?? 0;
    return Math.round((count / this.explored.length) * 100);
  }

  persist(): void {
    let out = '';
    for (let i = 0; i < this.explored.length; i++) {
      out += this.explored[i] === 1 ? '1' : '0';
    }
    this.state.fogExplored[this.zoneId] = out;
  }
}

export class MapSystem {
  generate(zone: ZoneDef, tileSize: number, npcPositions: Array<{ x: number; y: number }>): GeneratedZoneMap {
    const width = zone.sizeTiles.width;
    const height = zone.sizeTiles.height;
    // Bug #6 fix: 32-bit wrapping seed hash via Math.imul so noise varies richly across ALL 5 zones!
    const seed = zone.id.split('').reduce((acc, ch) => (Math.imul(acc, 31) + ch.charCodeAt(0)) | 0, 17);

    const terrain: TerrainKind[][] = [];
    const obstacles: boolean[][] = [];
    const keepClear: Array<{ x: number; y: number; r: number }> = [
      { x: zone.spawnPoint.x, y: zone.spawnPoint.y, r: 4.5 },
    ];

    for (const c of zone.connections) keepClear.push({ x: c.from.x, y: c.from.y, r: 4.5 });
    for (const g of zone.spawns.gifts) keepClear.push({ x: g.position.x, y: g.position.y, r: 3.1 });
    for (const ch of zone.spawns.chests) keepClear.push({ x: ch.position.x, y: ch.position.y, r: 3.0 });
    for (const l of zone.spawns.landmarks) keepClear.push({ x: l.position.x, y: l.position.y, r: 3.2 });
    for (const s of zone.spawns.secretPassages) keepClear.push({ x: s.position.x, y: s.position.y, r: 3.0 });
    for (const e of zone.spawns.enemies) keepClear.push({ x: e.position.x, y: e.position.y, r: 3.5 });
    for (const n of npcPositions) keepClear.push({ x: n.x, y: n.y, r: 4.0 });

    // Carve main roads connecting spawnPoint <-> connections <-> NPCs
    const roadNodes: Array<{ x: number; y: number }> = [
      zone.spawnPoint,
      ...zone.connections.map((c) => c.from),
      ...npcPositions.slice(0, 3),
    ];

    const isNearRoad = (tx: number, ty: number): boolean => {
      for (let i = 0; i < roadNodes.length; i++) {
        const a = roadNodes[i]!;
        const b = roadNodes[(i + 1) % roadNodes.length]!;
        const vx = b.x - a.x;
        const vy = b.y - a.y;
        const len2 = vx * vx + vy * vy;
        if (len2 < 1) continue;
        const t = Math.max(0, Math.min(1, ((tx - a.x) * vx + (ty - a.y) * vy) / len2));
        const px = a.x + t * vx;
        const py = a.y + t * vy;
        const d = Math.hypot(tx - px, ty - py);
        if (d < 1.9 + fbm2(tx * 0.25, ty * 0.25, seed + 99, 2) * 0.8) {
          return true;
        }
      }
      return false;
    };

    const isProtected = (tx: number, ty: number): boolean => {
      if (isNearRoad(tx, ty)) return true;
      for (const k of keepClear) {
        if (Math.hypot(tx - k.x, ty - k.y) <= k.r) return true;
      }
      return false;
    };

    for (let y = 0; y < height; y++) {
      const trow: TerrainKind[] = [];
      const orow: boolean[] = [];
      for (let x = 0; x < width; x++) {
        let kind: TerrainKind = 'snow';
        const n = fbm2(x * 0.14, y * 0.14, seed, 3);
        const cx = width * 0.5;
        const cy = height * 0.5;
        const distCenter = Math.hypot((x - cx) / (width * 0.42), (y - cy) / (height * 0.42));

        if (zone.id === 'frozen_lake') {
          if (distCenter < 0.78 + n * 0.15) kind = 'ice';
        } else if (zone.id === 'abandoned_camp') {
          if (distCenter < 0.56 + n * 0.14) kind = 'camp';
        } else if (zone.id === 'ice_fortress') {
          if (distCenter < 0.68 + n * 0.12) kind = 'ice';
        } else if (zone.id === 'birthday_clearing') {
          if (distCenter < 0.66) kind = 'clearing';
        }

        if (isNearRoad(x, y) && kind !== 'ice') {
          kind = 'path';
        }

        const isBorder = x <= 1 || y <= 1 || x >= width - 2 || y >= height - 2;
        const isPortalOpening = zone.connections.some((c) => Math.hypot(x - c.from.x, y - c.from.y) <= 2.4);
        trow.push(kind);
        orow.push(isBorder && !isPortalOpening);
      }
      terrain.push(trow);
      obstacles.push(orow);
    }

    const trees: GeneratedZoneMap['trees'] = [];
    const rocks: GeneratedZoneMap['rocks'] = [];
    const campfires: GeneratedZoneMap['campfires'] = [];
    const lanterns: GeneratedZoneMap['lanterns'] = [];
    const clampTile = (v: number, max: number) => Math.max(2, Math.min(max - 3, v));

    // Bug #7 fix: compute & protect ALL campfires and lanterns BEFORE generating trees/rocks!
    for (const c of zone.connections) {
      const lx = clampTile(c.from.x + (c.from.x > width / 2 ? -1.5 : 1.5), width);
      const ly = clampTile(c.from.y < 3 ? c.from.y + 1.8 : c.from.y - 1.3, height);
      lanterns.push({ x: lx, y: ly });
    }
    for (const n of npcPositions) {
      lanterns.push({ x: clampTile(n.x + 1.6, width), y: clampTile(n.y + 0.4, height) });
    }
    if (zone.id === 'snowy_forest') {
      campfires.push({ x: 11, y: 19 });
      lanterns.push({ x: 19, y: 16 }, { x: 28, y: 19 }, { x: 37, y: 17 });
    } else if (zone.id === 'abandoned_camp') {
      campfires.push({ x: Math.floor(width * 0.5), y: Math.floor(height * 0.5) });
      lanterns.push({ x: 18, y: 20 }, { x: 32, y: 20 }, { x: 24, y: 28 });
    } else if (zone.id === 'frozen_lake') {
      lanterns.push({ x: 15, y: 19 }, { x: 26, y: 14 }, { x: 36, y: 19 });
    } else if (zone.id === 'ice_fortress') {
      lanterns.push({ x: 14, y: 22 }, { x: 28, y: 16 }, { x: 40, y: 22 });
    } else if (zone.id === 'birthday_clearing') {
      campfires.push({ x: Math.floor(width * 0.5) - 5, y: Math.floor(height * 0.5) + 4 });
      campfires.push({ x: Math.floor(width * 0.5) + 5, y: Math.floor(height * 0.5) + 4 });
      lanterns.push(
        { x: Math.floor(width * 0.5) - 6, y: Math.floor(height * 0.5) - 2 },
        { x: Math.floor(width * 0.5) + 6, y: Math.floor(height * 0.5) - 2 },
        { x: Math.floor(width * 0.5) - 8, y: Math.floor(height * 0.5) + 2 },
        { x: Math.floor(width * 0.5) + 8, y: Math.floor(height * 0.5) + 2 },
      );
    }
    for (const cf of campfires) keepClear.push({ x: cf.x, y: cf.y, r: 2.8 });
    for (const ln of lanterns) keepClear.push({ x: ln.x, y: ln.y, r: 2.6 });

    // Border & interior pine trees / boulders
    const density =
      zone.id === 'snowy_forest'
        ? 0.2
        : zone.id === 'frozen_lake'
          ? 0.1
          : zone.id === 'abandoned_camp'
            ? 0.14
            : zone.id === 'ice_fortress'
              ? 0.12
              : 0.08;

    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const border = x === 1 || y === 1 || x === width - 2 || y === height - 2;
        const portalGap = zone.connections.some((c) => Math.hypot(x - c.from.x, y - c.from.y) <= 2.6);
        if (portalGap) continue;

        if (border) {
          if ((x + y) % 2 === 0 || hash2(x, y, seed + 5) > 0.32) {
            trees.push({ x, y, scale: 0.9 + hash2(x, y, seed + 12) * 0.28, variant: (x + y) % 4 });
          }
          obstacles[y]![x] = true;
          continue;
        }

        if (isProtected(x, y)) continue;
        if (zone.id === 'frozen_lake' && terrain[y]?.[x] === 'ice') continue;
        if (zone.id === 'birthday_clearing' && terrain[y]?.[x] === 'clearing') continue;

        const r = hash2(x, y, seed + 77);
        const cluster = fbm2(x * 0.28, y * 0.28, seed + 19, 2);
        if (r < density * (0.65 + cluster * 0.9)) {
          if (zone.id === 'ice_fortress' && r < density * 0.45) {
            rocks.push({ x, y, scale: 0.85 + hash2(x, y, seed + 33) * 0.35 });
          } else {
            trees.push({ x, y, scale: 0.78 + hash2(x, y, seed + 41) * 0.36, variant: Math.floor(r * 10) % 4 });
          }
          obstacles[y]![x] = true;
        } else if (r > 0.968) {
          rocks.push({ x, y, scale: 0.75 + hash2(x, y, seed + 51) * 0.3 });
          obstacles[y]![x] = true;
        }
      }
    }

    // Guaranteed BFS reachability: carve a gentle corridor from spawnPoint to any walled-off target!
    const targets: Array<{ x: number; y: number }> = [
      ...zone.connections.map((c) => c.from),
      ...zone.spawns.gifts.map((g) => g.position),
      ...zone.spawns.chests.map((ch) => ch.position),
      ...zone.spawns.landmarks.map((l) => l.position),
      ...zone.spawns.secretPassages.map((s) => s.position),
      ...npcPositions,
    ];

    const isReachable = (tx: number, ty: number): boolean => {
      const gx = Math.max(0, Math.min(width - 1, Math.round(tx)));
      const gy = Math.max(0, Math.min(height - 1, Math.round(ty)));
      const sx = Math.max(0, Math.min(width - 1, Math.round(zone.spawnPoint.x)));
      const sy = Math.max(0, Math.min(height - 1, Math.round(zone.spawnPoint.y)));
      const visited = new Uint8Array(width * height);
      const qx: number[] = [sx];
      const qy: number[] = [sy];
      visited[sy * width + sx] = 1;
      for (let head = 0; head < qx.length; head++) {
        const cx = qx[head]!;
        const cy = qy[head]!;
        if (cx === gx && cy === gy) return true;
        const dirs: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (const [dx, dy] of dirs) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 1 || ny < 1 || nx >= width - 1 || ny >= height - 1) continue;
          const idx = ny * width + nx;
          if (visited[idx] || obstacles[ny]?.[nx]) continue;
          visited[idx] = 1;
          qx.push(nx);
          qy.push(ny);
        }
      }
      return false;
    };

    const carvedTiles = new Set<string>();
    const clearCell = (x: number, y: number) => {
      if (x <= 1 || y <= 1 || x >= width - 2 || y >= height - 2) return;
      if (obstacles[y]?.[x]) {
        obstacles[y]![x] = false;
        carvedTiles.add(`${x},${y}`);
      }
      if (terrain[y]?.[x] === 'snow') terrain[y]![x] = 'path';
    };

    for (const tg of targets) {
      if (isReachable(tg.x, tg.y)) continue;
      let cx = Math.max(2, Math.min(width - 3, Math.round(tg.x)));
      let cy = Math.max(2, Math.min(height - 3, Math.round(tg.y)));
      const tx = Math.round(zone.spawnPoint.x);
      const ty = Math.round(zone.spawnPoint.y);
      let guard = width + height + 16;
      while ((cx !== tx || cy !== ty) && guard-- > 0) {
        clearCell(cx, cy);
        // Widen perpendicularly so corridor is >= 3 tiles wide and never pinches/traps Maksym!
        if (Math.abs(cx - tx) >= Math.abs(cy - ty)) {
          clearCell(cx, cy + 1);
          clearCell(cx, cy - 1);
          cx += cx < tx ? 1 : -1;
        } else {
          clearCell(cx + 1, cy);
          clearCell(cx - 1, cy);
          cy += cy < ty ? 1 : -1;
        }
      }
    }

    // Extra safety: ensure every gift/chest/NPC has at least one open 3-tile exit toward zone center/spawn
    for (const tg of targets) {
      const gx = Math.round(tg.x);
      const gy = Math.round(tg.y);
      const dx = Math.sign(Math.round(zone.spawnPoint.x) - gx) || 0;
      const dy = Math.sign(Math.round(zone.spawnPoint.y) - gy) || 1;
      clearCell(gx + dx, gy + dy);
      clearCell(gx + dx * 2, gy + dy * 2);
      clearCell(gx + dy, gy + dx);
    }

    const finalTrees = carvedTiles.size > 0
      ? trees.filter((t) => !carvedTiles.has(`${t.x},${t.y}`))
      : trees;
    const finalRocks = carvedTiles.size > 0
      ? rocks.filter((r) => !carvedTiles.has(`${r.x},${r.y}`))
      : rocks;

    return { zone, width, height, tileSize, terrain, obstacles, trees: finalTrees, rocks: finalRocks, campfires, lanterns };
  }
}
