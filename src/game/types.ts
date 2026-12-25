export type GamePhase = 'title' | 'play' | 'pause' | 'dead';

export type GameMode = 'classic' | 'daily';

export type CameraMode = 'classic' | 'tilted' | 'chase';

export type AimGuideMode = 'auto' | 'always' | 'off';

export type DeathReason = 'timeout' | 'out-of-bounds' | 'asteroid' | null;

export type PlanetKind = 'standard' | 'turbo' | 'bonus' | 'phase';

export type ShipId = 'hopper' | 'comet' | 'prism' | 'apex';

export type TrailId = 'solar' | 'aurora' | 'nebula' | 'plasma';

export interface BiomeDef {
  id: string;
  name: string;
  fogHex: string;
  hemiSkyHex: string;
  hemiGroundHex: string;
  keyHex: string;
  rimHex: string;
  skyTintHex: string;
  streakHex: string;
}

export const BIOMES: BiomeDef[] = [
  {
    id: 'indigo',
    name: 'Indigo Drift',
    fogHex: '#181036',
    hemiSkyHex: '#9cb2ff',
    hemiGroundHex: '#2b1d52',
    keyHex: '#fff1d6',
    rimHex: '#4fd1c5',
    skyTintHex: '#ffffff',
    streakHex: '#ffe066',
  },
  {
    id: 'emerald',
    name: 'Emerald Veil',
    fogHex: '#0b282d',
    hemiSkyHex: '#86e5d8',
    hemiGroundHex: '#0c262b',
    keyHex: '#ffe9ba',
    rimHex: '#6bffd4',
    skyTintHex: '#8df0df',
    streakHex: '#4fd1c5',
  },
  {
    id: 'ember',
    name: 'Solar Ember',
    fogHex: '#2b122c',
    hemiSkyHex: '#f5a7c7',
    hemiGroundHex: '#331523',
    keyHex: '#ffd194',
    rimHex: '#ff8a65',
    skyTintHex: '#ffc0b8',
    streakHex: '#ff9f6e',
  },
  {
    id: 'amethyst',
    name: 'Amethyst Horizon',
    fogHex: '#1d0d3d',
    hemiSkyHex: '#c7a9ff',
    hemiGroundHex: '#29124d',
    keyHex: '#fff4d9',
    rimHex: '#d094ff',
    skyTintHex: '#dfc8ff',
    streakHex: '#d4b5ff',
  },
];

export const PLANET_COLORS = [
  '#ff8a65', // coral terracotta
  '#4fd1c5', // crystalline teal
  '#b794f6', // amethyst
  '#f6c453', // solar ochre
  '#f47ca8', // rose nebula
] as const;

export const WORLD_SCALE = 0.04;
export const WORLD_CENTER_Y = 300;

export interface ShipUnlock {
  id: ShipId;
  name: string;
  tagline: string;
  accentHex: string;
  requiredBest: number;
}

export interface TrailUnlock {
  id: TrailId;
  name: string;
  headHex: string;
  tailHex: string;
  requiredShards: number;
}

export const SHIP_UNLOCKS: ShipUnlock[] = [
  {
    id: 'hopper',
    name: 'Orbital Hopper',
    tagline: 'Balanced ceramic hull and coral fins',
    accentHex: '#ff8a65',
    requiredBest: 0,
  },
  {
    id: 'comet',
    name: 'Solar Comet',
    tagline: 'Brass swept-wing twin-nacelle racer',
    accentHex: '#f6c453',
    requiredBest: 10,
  },
  {
    id: 'prism',
    name: 'Aegis Prism',
    tagline: 'Teal crystalline interceptor with canards',
    accentHex: '#4fd1c5',
    requiredBest: 25,
  },
  {
    id: 'apex',
    name: 'Nova Apex',
    tagline: 'Obsidian corvette with triple thrusters',
    accentHex: '#f47ca8',
    requiredBest: 50,
  },
];

export const TRAIL_UNLOCKS: TrailUnlock[] = [
  {
    id: 'solar',
    name: 'Solar Gold',
    headHex: '#ffe066',
    tailHex: '#ffaa66',
    requiredShards: 0,
  },
  {
    id: 'aurora',
    name: 'Aurora Teal',
    headHex: '#b5f5ec',
    tailHex: '#4fd1c5',
    requiredShards: 15,
  },
  {
    id: 'nebula',
    name: 'Nebula Violet',
    headHex: '#e2d4ff',
    tailHex: '#f47ca8',
    requiredShards: 35,
  },
  {
    id: 'plasma',
    name: 'Plasma White',
    headHex: '#ffffff',
    tailHex: '#4fd1c5',
    requiredShards: 60,
  },
];

export interface ProgressionState {
  best: number;
  dailyBest: number;
  dailyDate: string;
  totalShards: number;
  selectedShip: ShipId;
  selectedTrail: TrailId;
  unlockedShips: ShipId[];
  unlockedTrails: TrailId[];
}

export interface RunRecord {
  id: string;
  date: string;
  mode: GameMode;
  score: number;
  hops: number;
  perfectCount: number;
  longestStreak: number;
  shards: number;
  biomeName: string;
}

export interface HopTelemetry {
  hop: number;
  perfect: boolean;
  planetKind: PlanetKind;
  offsetRatio: number;
  targetRadius: number;
  targetAmplitude: number;
  launchSpeed: number;
  flightDuration: number;
  autoLaunched: boolean;
  usedBoost: boolean;
  colorIndex: number;
}

export interface RunSummary {
  score: number;
  best: number;
  hops: number;
  perfectCount: number;
  perfectRate: number;
  longestStreak: number;
  maxSpeed: number;
  fuseRescues: number;
  shardsCollected: number;
  boostsUsed: number;
  closeCalls: number;
  avgOffsetRatio: number;
  deathReason: DeathReason;
  lastTargetAmp: number;
  lastTargetRadius: number;
  recentHops: HopTelemetry[];
}

export interface CalloutEvent {
  id: number;
  text: string;
  subtext?: string;
  tone: 'standard' | 'perfect' | 'shard' | 'special' | 'danger';
  screenX: number;
  screenY: number;
}

export interface UnlockToast {
  id: number;
  label: string;
  name: string;
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  dailySeedLabel: string;
  biomeIndex: number;
  biomeName: string;
  score: number;
  best: number;
  dailyBest: number;
  hops: number;
  perfectCount: number;
  streak: number;
  shardsRun: number;
  totalShards: number;
  boostReady: boolean;
  brakeHeld: boolean;
  inFlight: boolean;
  dangerFlash: { id: number; tone: 'gold' | 'danger' | 'warn' } | null;
  currentPlanetKind: PlanetKind;
  nextPlanetKind: PlanetKind;
  newBest: boolean;
  fuseRatio: number | null;
  nextIsMoving: boolean;
  speedReadout: number;
  deathReason: DeathReason;
  muted: boolean;
  cameraMode: CameraMode;
  aimGuide: AimGuideMode;
  progression: ProgressionState;
  topRuns: RunRecord[];
  webglError: string | null;
  callout: CalloutEvent | null;
  unlockToast: UnlockToast | null;
  runSummary: RunSummary;
}
