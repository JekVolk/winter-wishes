export type ZoneId =
  | 'snowy_forest'
  | 'frozen_lake'
  | 'abandoned_camp'
  | 'ice_fortress'
  | 'birthday_clearing';

export type Rarity =
  | 'common'
  | 'uncommon'
  | 'rare'
  | 'epic'
  | 'legendary'
  | 'mythic';

export type WishCategory =
  | 'peace_health_family'
  | 'family_harmony'
  | 'love'
  | 'university'
  | 'competitions'
  | 'programming'
  | 'sysadmin'
  | 'gaming'
  | 'personal_birthday';

export interface WishEntry {
  id: string;
  recipient: string;
  category: WishCategory;
  rarity: Rarity;
  text: string;
  shortTitle: string;
  audio: string;
  zone: ZoneId;
  tone: 'heartfelt' | 'warm' | 'motivating' | 'humorous' | 'friendly';
}

export interface WishesData {
  version: string;
  game: string;
  recipient: string;
  total: number;
  priorityNote: string;
  categoryCounts: Record<string, number>;
  rarityCounts: Record<string, number>;
  wishes: WishEntry[];
}

export interface ItemDef {
  id: string;
  name: string;
  nameEn: string;
  category: string;
  rarity: Rarity;
  icon: string;
  stackable: boolean;
  maxStack: number;
  description: string;
  effect: Record<string, unknown>;
  dropZones: ZoneId[];
}

export interface ItemsData {
  version: string;
  items: ItemDef[];
}

export interface VoiceLine {
  text: string;
  audio: string;
}

export interface EnemyDrop {
  itemId: string;
  chance: number;
}

export interface BossPhase {
  name: string;
  hpThreshold: number;
  mechanics: string[];
}

export interface EnemyDef {
  id: string;
  name: string;
  nameEn: string;
  tier: 'normal' | 'elite' | 'boss';
  zone: ZoneId;
  sprite: string;
  hp: number;
  attack: number;
  defense: number;
  speed: number;
  xp: number;
  aggroRadius: number;
  attackRange: number;
  cooldownMs: number;
  abilities: string[];
  drops: EnemyDrop[];
  phases?: BossPhase[];
  voice: {
    spawn: VoiceLine;
    defeat: VoiceLine;
  };
}

export interface EnemiesData {
  version: string;
  enemies: EnemyDef[];
  elites: EnemyDef[];
  bosses: EnemyDef[];
}

export interface NPCDialogue {
  id: string;
  trigger: string;
  text: string;
  audio: string;
}

export interface NPCDef {
  id: string;
  name: string;
  role: string;
  zone: ZoneId;
  position: { x: number; y: number };
  sprite: string;
  voicePreset: string;
  questIds: string[];
  dialogues: NPCDialogue[];
}

export interface NPCsData {
  version: string;
  npcs: NPCDef[];
}

export interface QuestObjective {
  id: string;
  type: string;
  target: string;
  count: number;
  label: string;
}

export interface QuestRewardItem {
  id: string;
  count: number;
}

export interface QuestDef {
  id: string;
  title: string;
  type: 'main' | 'side';
  zone: ZoneId;
  giverNpcId: string;
  description: string;
  objectives: QuestObjective[];
  rewards: {
    items: QuestRewardItem[];
    xp: number;
    unlocksZone?: ZoneId | null;
  };
  prerequisites: string[];
  startText: string;
  startAudio: string;
  completeText: string;
  completeAudio: string;
}

export interface QuestsData {
  version: string;
  quests: QuestDef[];
}

export interface GameEventDef {
  id: string;
  title: string;
  type: string;
  zone: ZoneId;
  trigger: string;
  probability: number;
  text: string;
  audio: string;
  effects?: Record<string, unknown>;
}

export interface EndingStage {
  stage?: number;
  id?: string;
  title: string;
  description?: string;
  text?: string;
  audio?: string;
  [key: string]: unknown;
}

export interface EndingSequence {
  id: string;
  title: string;
  zone: ZoneId;
  celebrant: string;
  audio: string;
  stages: EndingStage[];
}

export interface EventsData {
  version: string;
  events: GameEventDef[];
  endingSequence: EndingSequence;
}

export interface VisualProfile {
  snowAlbedo: string;
  shadowTint: string;
  warmLightColor: string;
  surfaceRoughness: {
    powderSnow: number;
    packedPath: number;
    glossyIce: number;
  };
  ambientParticles: {
    snowfallDensity: number;
    windVector: { x: number; y: number };
    glints: number;
    sparks: number;
  };
  aoIntensity: number;
  sssEdgeTint: string;
  colorGrading: {
    toneMapping: string;
    exposure: number;
    coolShadows: string;
    warmHighlights: string;
  };
  renderingNotes: {
    terrainNoise: string;
    footprintNormals: boolean;
    softShadows: string;
    volumetricCones: string;
    planarReflection: boolean;
  };
}

export interface ZoneConnection {
  targetZone: ZoneId;
  from: { x: number; y: number };
  to: { x: number; y: number };
  requiredQuest?: string;
}

export interface ZoneEnemySpawn {
  id: string;
  position: { x: number; y: number };
  count?: number;
}

export interface ZoneGiftSpawn {
  id: string;
  itemId: string;
  position: { x: number; y: number };
}

export interface ZoneChestSpawn {
  id: string;
  itemId: string;
  position: { x: number; y: number };
  loot: QuestRewardItem[];
}

export interface ZoneSecretSpawn {
  id: string;
  name?: string;
  position: { x: number; y: number };
  hint?: string;
  [key: string]: unknown;
}

export interface ZoneLandmarkSpawn {
  id: string;
  name?: string;
  position: { x: number; y: number };
  type?: string;
  itemId?: string;
  [key: string]: unknown;
}

export interface ZoneDef {
  id: ZoneId;
  name: string;
  nameEn: string;
  sizeTiles: { width: number; height: number };
  unlockCondition: Record<string, unknown> | string | null;
  connections: ZoneConnection[];
  spawnPoint: { x: number; y: number };
  fogOfWar: {
    enabled: boolean;
    revealRadius: number;
    softFeatherPx: number;
  };
  spawns: {
    enemies: ZoneEnemySpawn[];
    gifts: ZoneGiftSpawn[];
    chests: ZoneChestSpawn[];
    secretPassages: ZoneSecretSpawn[];
    landmarks: ZoneLandmarkSpawn[];
  };
  audio: {
    music: string;
    ambience: string;
  };
  visualProfile: VisualProfile;
}

export interface MapsData {
  version: string;
  world: {
    tileSize: number;
    zones: ZoneDef[];
  };
}

export interface GameDataBundle {
  wishes: WishesData;
  items: ItemsData;
  enemies: EnemiesData;
  npcs: NPCsData;
  quests: QuestsData;
  events: EventsData;
  maps: MapsData;
}

export interface QuestProgressState {
  status: 'locked' | 'available' | 'active' | 'completed';
  progress: Record<string, number>;
}

export interface SaveStats {
  playTimeSec: number;
  enemiesDefeated: number;
  giftsOpened: number;
  chestsOpened: number;
  secretsFound: number;
  bossesDefeated: string[];
  lanternsLit: number;
  beaconsActivated: number;
  deathCount: number;
  endingReached: boolean;
}

export interface SaveState {
  version: number;
  updatedAt: number;
  playerName: string;
  currentZone: ZoneId;
  playerPos: { x: number; y: number };
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  xp: number;
  level: number;
  inventory: Record<string, number>;
  equipped: {
    weapon: string | null;
    board: string | null;
    charm: string | null;
  };
  collectedWishIds: string[];
  openedGiftIds: string[];
  openedChestIds: string[];
  litLandmarkIds: string[];
  foundSecretIds: string[];
  triggeredEventIds: string[];
  unlockedZones: ZoneId[];
  fogExplored: Record<string, string>; // base64/RLE compact explored grid per zone
  quests: Record<string, QuestProgressState>;
  stats: SaveStats;
  settings: {
    musicVolume: number;
    sfxVolume: number;
    voiceVolume: number;
    muted: boolean;
    reducedMotion: boolean;
  };
}

export const RARITY_META: Record<Rarity, { label: string; color: string; glow: string; bg: string }> = {
  common: { label: 'Звичайне', color: '#475569', glow: '#64748b', bg: 'rgba(100,116,139,0.10)' },
  uncommon: { label: 'Незвичне', color: '#15803d', glow: '#16a34a', bg: 'rgba(22,163,74,0.10)' },
  rare: { label: 'Рідкісне', color: '#0369a1', glow: '#0284c7', bg: 'rgba(2,132,199,0.10)' },
  epic: { label: 'Епічне', color: '#6d28d9', glow: '#7c3aed', bg: 'rgba(124,58,237,0.10)' },
  legendary: { label: 'Легендарне', color: '#b45309', glow: '#d97706', bg: 'rgba(217,119,6,0.12)' },
  mythic: { label: 'Міфічне', color: '#0f4c81', glow: '#d4822a', bg: 'rgba(212,130,42,0.12)' },
};

export const WISH_CATEGORY_LABELS: Record<WishCategory, string> = {
  peace_health_family: '🕊️ Мир, здоров’я і родина',
  family_harmony: '🏡 Сімейний затишок',
  love: '💛 Кохання й тепло',
  university: '🎓 Університет і навчання',
  competitions: '🏆 Конкурси й хакатони',
  programming: '💻 Програмування',
  sysadmin: '🖥️ Сисадмінство',
  gaming: '🎮 Геймінг',
  personal_birthday: '🎂 Святкові для Максима',
};
