import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import {
  createHazardAsteroidMesh,
  createPlanetAssembly,
  createSpacecraftModel,
  createStarShardMesh,
  type PlanetAssembly,
  type SpacecraftAssembly,
} from './models';
import { createTextureLibrary, type TextureLibrary } from './textures';
import {
  BIOMES,
  PLANET_COLORS,
  SHIP_UNLOCKS,
  TRAIL_UNLOCKS,
  WORLD_CENTER_Y,
  WORLD_SCALE,
  type AimGuideMode,
  type CameraMode,
  type DeathReason,
  type GameMode,
  type GamePhase,
  type HopTelemetry,
  type HudSnapshot,
  type PlanetKind,
  type ProgressionState,
  type RunRecord,
  type RunSummary,
  type ShipId,
  type TrailId,
  type UnlockToast,
} from './types';

const TAU = Math.PI * 2;
const FIXED_DT = 1 / 120;
const BEST_KEY = 'orbitHopBest';
const MUTE_KEY = 'orbitHopMuted';
const PROG_KEY = 'orbitHopProgressionV1';
const RECORDS_KEY = 'orbitHopRecordsV1';

const MAX_TRAIL = 30;
const MAX_PARTICLES = 170;
const MAX_STARS = 260;
const MAX_BG_ASTEROIDS = 40;
const MAX_SHOCKWAVES = 5;
const MAX_WARP_STREAKS = 64;

const _vec3 = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();
const _headColor = new THREE.Color();
const _tailColor = new THREE.Color();
const _biomeFogTarget = new THREE.Color();
const _biomeHemiSkyTarget = new THREE.Color();
const _biomeHemiGroundTarget = new THREE.Color();
const _biomeKeyTarget = new THREE.Color();
const _biomeRimTarget = new THREE.Color();
const _biomeSkyTintTarget = new THREE.Color();
const _biomeStreakTarget = new THREE.Color();
const _zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);

interface PlanetEntity {
  id: number;
  x: number;
  y: number;
  baseY: number;
  R: number;
  amp: number;
  phase: number;
  colorIndex: number;
  kind: PlanetKind;
  gone: boolean;
  collapseAnim: number;
  spinSpeed: number;
  assembly: PlanetAssembly;
}

interface ShardEntity {
  x: number;
  y: number;
  baseY: number;
  phase: number;
  collected: boolean;
  group: THREE.Group;
  dispose: () => void;
}

interface HazardEntity {
  cx: number;
  cy: number;
  orbitR: number;
  angle: number;
  speed: number;
  rockR: number; // simulation units
  x: number;
  y: number;
  nearMissed: boolean;
  group: THREE.Group;
  orbitLoop: THREE.LineLoop;
  dispose: () => void;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: THREE.Color;
}

interface Shockwave {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
}

interface StarMeta {
  x: number;
  y: number;
  z: number;
  r: number;
  speed: number;
  twinklePhase: number;
}

interface BgAsteroidMeta {
  x: number;
  y: number;
  z: number;
  rotX: number;
  rotY: number;
  rotSpeedX: number;
  rotSpeedY: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
}

interface WarpStreakMeta {
  x: number;
  y: number;
  z: number;
  len: number;
  speed: number;
  thick: number;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const toWX = (x: number) => x * WORLD_SCALE;
const toWY = (y: number) => (WORLD_CENTER_Y - y) * WORLD_SCALE;

function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function hashSeed(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function loadProgression(): ProgressionState {
  const today = getTodayKey();
  let legacyBest = 0;
  try {
    legacyBest = Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    legacyBest = 0;
  }
  const fallback: ProgressionState = {
    best: legacyBest,
    dailyBest: 0,
    dailyDate: today,
    totalShards: 0,
    selectedShip: 'hopper',
    selectedTrail: 'solar',
    unlockedShips: ['hopper'],
    unlockedTrails: ['solar'],
  };
  try {
    const raw = localStorage.getItem(PROG_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ProgressionState>;
    const best = Math.max(legacyBest, Number(parsed.best) || 0);
    const dailyBest = parsed.dailyDate === today ? Math.max(0, Number(parsed.dailyBest) || 0) : 0;
    const totalShards = Math.max(0, Number(parsed.totalShards) || 0);
    const unlockedShips = new Set<ShipId>(['hopper', ...(parsed.unlockedShips ?? [])]);
    for (const s of SHIP_UNLOCKS) if (best >= s.requiredBest) unlockedShips.add(s.id);
    const unlockedTrails = new Set<TrailId>(['solar', ...(parsed.unlockedTrails ?? [])]);
    for (const t of TRAIL_UNLOCKS) if (totalShards >= t.requiredShards) unlockedTrails.add(t.id);
    const selectedShip = parsed.selectedShip && unlockedShips.has(parsed.selectedShip) ? parsed.selectedShip : 'hopper';
    const selectedTrail = parsed.selectedTrail && unlockedTrails.has(parsed.selectedTrail) ? parsed.selectedTrail : 'solar';
    return {
      best,
      dailyBest,
      dailyDate: today,
      totalShards,
      selectedShip,
      selectedTrail,
      unlockedShips: Array.from(unlockedShips),
      unlockedTrails: Array.from(unlockedTrails),
    };
  } catch {
    return fallback;
  }
}

function loadRecords(): RunRecord[] {
  try {
    const raw = localStorage.getItem(RECORDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((r): r is RunRecord => r && typeof r.score === 'number' && typeof r.id === 'string')
      .slice(0, 10);
  } catch {
    return [];
  }
}

export class OrbitHopEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private isSoftwareGl: boolean;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: TextureLibrary;
  private sound: SoundEngine;
  private spacecraft!: SpacecraftAssembly;

  private starMesh!: THREE.InstancedMesh;
  private stars: StarMeta[] = [];
  private asteroidMesh!: THREE.InstancedMesh;
  private bgAsteroids: BgAsteroidMeta[] = [];
  private warpMesh!: THREE.InstancedMesh;
  private warpMat!: THREE.MeshBasicMaterial;
  private warpStreaks: WarpStreakMeta[] = [];
  private skyDome!: THREE.Mesh;
  private skyDomeMat!: THREE.MeshBasicMaterial;
  private trailMesh!: THREE.InstancedMesh;
  private trailPoints: Array<[number, number]> = [];
  private particleMesh!: THREE.InstancedMesh;
  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];
  private aimLine!: THREE.Line;
  private aimLineMat!: THREE.LineDashedMaterial;
  private landingMarker!: THREE.Mesh;
  private landingMarkerMat!: THREE.MeshBasicMaterial;
  private landingArc!: THREE.Line;
  private landingArcMat!: THREE.LineDashedMaterial;
  private fog!: THREE.FogExp2;
  private hemiLight!: THREE.HemisphereLight;
  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;

  private planets: PlanetEntity[] = [];
  private shards: ShardEntity[] = [];
  private hazards: HazardEntity[] = [];
  private nextPlanetId = 0;

  // Progression & Records
  private progression: ProgressionState;
  private topRuns: RunRecord[] = [];
  private unlockToast: UnlockToast | null = null;
  private unlockToastTimer = 0;
  private toastId = 0;

  // Game simulation state
  private phase: GamePhase = 'title';
  private mode: GameMode = 'classic';
  private rng: () => number = Math.random;
  private biomeIndex = 0;
  private warpIntensity = 0;
  private cameraMode: CameraMode = 'tilted';
  private aimGuide: AimGuideMode = 'auto';
  private score = 0;
  private hops = 0;
  private perfectCount = 0;
  private streak = 0;
  private longestStreak = 0;
  private shardsRun = 0;
  private boostsUsed = 0;
  private closeCalls = 0;
  private maxSpeed = 520;
  private fuseRescues = 0;
  private newBest = false;
  private deathReason: DeathReason = null;
  private deadAt = 0;
  private simTime = 0;
  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private squashTimer = 0;
  private squashType: 'launch' | 'capture' = 'launch';
  private lastTickSecond = -1;
  private lastTargetAmp = 0;
  private lastTargetRadius = 70;
  private hopHistory: HopTelemetry[] = [];
  private lastAutoLaunched = false;
  private lastLaunchSpeed = 520;
  private usedBoostThisHop = false;
  private boostReady = true;
  private brakeHeld = false;
  private brakeSoundPlayed = false;

  private ship = {
    on: null as PlanetEntity | null,
    from: null as PlanetEntity | null,
    a: -Math.PI / 2,
    r: 70,
    dir: 1,
    x: 0,
    y: 230,
    vx: 0,
    vy: 0,
    flight: 0,
    fuse: 4.5,
    fuseMax: 4.5,
  };

  private camX = -200;
  private camWorldPos = new THREE.Vector3(0, -5, 32);
  private camLookPos = new THREE.Vector3(0, 0, 0);
  private currentFov = 42;
  private vw = 800;
  private vh = 600;
  private width = 1280;
  private height = 720;

  private frameId = 0;
  private disposed = false;
  private lastNow = 0;
  private acc = 0;
  private lastHudEmit = 0;
  private calloutId = 0;
  private pendingCallout: HudSnapshot['callout'] = null;
  private calloutTimer = 0;
  private flashId = 0;
  private dangerFlash: HudSnapshot['dangerFlash'] = null;
  private dangerFlashTimer = 0;
  private webglError: string | null = null;
  private pmremGenerator: THREE.PMREMGenerator | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareGl();
    this.progression = loadProgression();
    this.topRuns = loadRecords();

    let initialMuted = false;
    try {
      initialMuted = localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      initialMuted = false;
    }
    this.sound = new SoundEngine(initialMuted);

    const ok = this.initThree();
    if (!ok) {
      this.emitHud(true);
      return;
    }

    this.resetWorld('title');
    this.handleResize();
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('blur', this.handleBlur);

    this.lastNow = performance.now();
    this.emitHud(true);
    this.scheduleNextTick();
  }

  private wRand(a: number, b: number): number {
    return a + this.rng() * (b - a);
  }

  private saveProgression(): void {
    try {
      localStorage.setItem(BEST_KEY, String(this.progression.best));
      localStorage.setItem(PROG_KEY, JSON.stringify(this.progression));
    } catch {
      // ignore storage errors
    }
  }

  private saveRecords(): void {
    try {
      localStorage.setItem(RECORDS_KEY, JSON.stringify(this.topRuns));
    } catch {
      // ignore storage errors
    }
  }

  private recordRun(): void {
    if (this.score <= 0) return;
    const record: RunRecord = {
      id: `${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      date: getTodayKey(),
      mode: this.mode,
      score: this.score,
      hops: this.hops,
      perfectCount: this.perfectCount,
      longestStreak: this.longestStreak,
      shards: this.shardsRun,
      biomeName: BIOMES[this.biomeIndex].name,
    };
    this.topRuns = [...this.topRuns, record]
      .sort((a, b) => b.score - a.score || b.hops - a.hops || b.perfectCount - a.perfectCount)
      .slice(0, 10);
    this.saveRecords();
  }

  private applyBiomeInstant(index: number): void {
    const biome = BIOMES[index] ?? BIOMES[0];
    this.fog.color.set(biome.fogHex);
    (this.scene.background as THREE.Color).set(biome.fogHex);
    this.hemiLight.color.set(biome.hemiSkyHex);
    this.hemiLight.groundColor.set(biome.hemiGroundHex);
    this.keyLight.color.set(biome.keyHex);
    this.rimLight.color.set(biome.rimHex);
    this.skyDomeMat.color.set(biome.skyTintHex);
    this.warpMat.color.set(biome.streakHex);
  }

  private checkUnlocks(): void {
    let unlockedAny = false;
    for (const ship of SHIP_UNLOCKS) {
      if (this.progression.best >= ship.requiredBest && !this.progression.unlockedShips.includes(ship.id)) {
        this.progression.unlockedShips.push(ship.id);
        this.unlockToast = { id: ++this.toastId, label: 'New Ship Unlocked', name: ship.name };
        this.unlockToastTimer = 3.2;
        unlockedAny = true;
      }
    }
    for (const trail of TRAIL_UNLOCKS) {
      if (this.progression.totalShards >= trail.requiredShards && !this.progression.unlockedTrails.includes(trail.id)) {
        this.progression.unlockedTrails.push(trail.id);
        if (!unlockedAny) {
          this.unlockToast = { id: ++this.toastId, label: 'New Trail Unlocked', name: trail.name };
          this.unlockToastTimer = 3.2;
        }
        unlockedAny = true;
      }
    }
    if (unlockedAny) {
      this.sound.playUnlock();
      this.saveProgression();
      this.emitHud(true);
    }
  }

  private initThree(): boolean {
    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      this.webglError = 'WebGL is unavailable in this browser. Enable hardware acceleration to play Orbit Hop 3D.';
      return false;
    }

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    canvas.setAttribute('aria-label', 'Orbit Hop 3D playfield. Click, tap, or press Space to launch and boost.');
    canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    this.container.appendChild(canvas);

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    const initialBiome = BIOMES[0];
    this.scene.background = new THREE.Color(initialBiome.fogHex);
    this.fog = new THREE.FogExp2(initialBiome.fogHex, 0.0085);
    this.scene.fog = this.fog;

    this.textures = createTextureLibrary(this.renderer);

    // Tinted sky dome allows smooth biome nebula transitions without regenerating textures
    const skyGeo = new THREE.SphereGeometry(145, 24, 16);
    this.skyDomeMat = new THREE.MeshBasicMaterial({
      map: this.textures.skyMap,
      color: new THREE.Color(initialBiome.skyTintHex),
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.skyDome = new THREE.Mesh(skyGeo, this.skyDomeMat);
    this.skyDome.frustumCulled = false;
    this.skyDome.renderOrder = -10;
    this.scene.add(this.skyDome);

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.pmremGenerator.dispose();
    this.pmremGenerator = null;

    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.5, 220);

    this.hemiLight = new THREE.HemisphereLight(initialBiome.hemiSkyHex, initialBiome.hemiGroundHex, 1.05);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(initialBiome.keyHex, 2.2);
    this.keyLight.position.set(16, 24, 22);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 85;
    this.keyLight.shadow.camera.left = -22;
    this.keyLight.shadow.camera.right = 22;
    this.keyLight.shadow.camera.top = 18;
    this.keyLight.shadow.camera.bottom = -18;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight(initialBiome.rimHex, 1.15);
    this.rimLight.position.set(-18, -10, -14);
    this.scene.add(this.rimLight);

    this.spacecraft = createSpacecraftModel(this.progression.selectedShip, this.isSoftwareGl);
    this.scene.add(this.spacecraft.root);

    const aimGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(1, 0, 0),
    ]);
    this.aimLineMat = new THREE.LineDashedMaterial({
      color: 0xffe066,
      dashSize: 0.34,
      gapSize: 0.38,
      transparent: true,
      opacity: 0.78,
    });
    this.aimLine = new THREE.Line(aimGeo, this.aimLineMat);
    this.aimLine.visible = false;
    this.scene.add(this.aimLine);

    // Projected landing preview ring on next planet catch perimeter
    const markerGeo = new THREE.RingGeometry(0.24, 0.36, 24);
    this.landingMarkerMat = new THREE.MeshBasicMaterial({
      color: 0xffe066,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.landingMarker = new THREE.Mesh(markerGeo, this.landingMarkerMat);
    this.landingMarker.visible = false;
    this.scene.add(this.landingMarker);

    // Curved entry arc preview along the target planet orbit
    const arcPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 16; i++) arcPts.push(new THREE.Vector3(0, 0, 0));
    const arcGeo = new THREE.BufferGeometry().setFromPoints(arcPts);
    this.landingArcMat = new THREE.LineDashedMaterial({
      color: 0xffe066,
      dashSize: 0.2,
      gapSize: 0.18,
      transparent: true,
      opacity: 0.85,
    });
    this.landingArc = new THREE.Line(arcGeo, this.landingArcMat);
    this.landingArc.visible = false;
    this.scene.add(this.landingArc);

    this.initInstancedEnvironment();
    this.initEffectsPools();
    this.applyTrailPalette(this.progression.selectedTrail);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    return true;
  }

  private applyTrailPalette(trailId: TrailId): void {
    if (!this.trailMesh) return;
    const def = TRAIL_UNLOCKS.find((t) => t.id === trailId) ?? TRAIL_UNLOCKS[0];
    _headColor.set(def.headHex);
    _tailColor.set(def.tailHex);
    for (let i = 0; i < MAX_TRAIL; i++) {
      const t = i / Math.max(1, MAX_TRAIL - 1);
      _color.copy(_tailColor).lerp(_headColor, t);
      this.trailMesh.setColorAt(i, _color);
    }
    if (this.trailMesh.instanceColor) this.trailMesh.instanceColor.needsUpdate = true;
  }

  private initInstancedEnvironment(): void {
    const starGeo = new THREE.OctahedronGeometry(0.11, 0);
    const starMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.starMesh = new THREE.InstancedMesh(starGeo, starMat, MAX_STARS);
    this.starMesh.frustumCulled = false;

    const starPalette = [0xffffff, 0xc7bcff, 0x9df0e8, 0xffe599, 0xf8b4d0];
    this.stars = [];
    for (let i = 0; i < MAX_STARS; i++) {
      this.stars.push({
        x: rand(-48, 48),
        y: rand(-26, 26),
        z: rand(-48, -6),
        r: rand(0.42, 1.45),
        speed: rand(0.08, 0.38),
        twinklePhase: rand(0, TAU),
      });
      _color.setHex(starPalette[i % starPalette.length]);
      this.starMesh.setColorAt(i, _color);
    }
    if (this.starMesh.instanceColor) this.starMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.starMesh);

    const astGeo = new THREE.DodecahedronGeometry(0.55, 0);
    const astMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.28,
      flatShading: true,
    });
    this.asteroidMesh = new THREE.InstancedMesh(astGeo, astMat, MAX_BG_ASTEROIDS);
    this.asteroidMesh.frustumCulled = false;

    const astPalette = [0x4c3f8a, 0x624e9c, 0x3b4d7a, 0x6e4a7e, 0x3a6a7d];
    this.bgAsteroids = [];
    for (let i = 0; i < MAX_BG_ASTEROIDS; i++) {
      this.bgAsteroids.push({
        x: rand(-44, 44),
        y: rand(-22, 22),
        z: rand(-38, -15),
        rotX: rand(0, TAU),
        rotY: rand(0, TAU),
        rotSpeedX: rand(-0.22, 0.22),
        rotSpeedY: rand(-0.25, 0.25),
        scaleX: rand(0.55, 1.75),
        scaleY: rand(0.45, 1.35),
        scaleZ: rand(0.55, 1.55),
      });
      _color.setHex(astPalette[i % astPalette.length]);
      this.asteroidMesh.setColorAt(i, _color);
    }
    if (this.asteroidMesh.instanceColor) this.asteroidMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.asteroidMesh);

    const warpGeo = new THREE.BoxGeometry(2.6, 0.06, 0.06);
    this.warpMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(BIOMES[0].streakHex),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.warpMesh = new THREE.InstancedMesh(warpGeo, this.warpMat, MAX_WARP_STREAKS);
    this.warpMesh.frustumCulled = false;
    this.warpMesh.visible = false;
    this.warpStreaks = [];
    for (let i = 0; i < MAX_WARP_STREAKS; i++) {
      this.warpStreaks.push({
        x: rand(-36, 36),
        y: rand(-18, 18),
        z: rand(-22, -2.5),
        len: rand(0.75, 2.2),
        speed: rand(34, 68),
        thick: rand(0.55, 1.35),
      });
      this.warpMesh.setMatrixAt(i, _zeroMat);
    }
    this.warpMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.warpMesh);
  }

  private initEffectsPools(): void {
    const trailGeo = new THREE.SphereGeometry(0.24, 10, 8);
    const trailMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.trailMesh = new THREE.InstancedMesh(trailGeo, trailMat, MAX_TRAIL);
    this.trailMesh.frustumCulled = false;
    for (let i = 0; i < MAX_TRAIL; i++) {
      this.trailMesh.setMatrixAt(i, _zeroMat);
    }
    this.trailMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.trailMesh);

    const partGeo = new THREE.OctahedronGeometry(0.18, 0);
    const partMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.particleMesh = new THREE.InstancedMesh(partGeo, partMat, MAX_PARTICLES);
    this.particleMesh.frustumCulled = false;
    this.particles = [];
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 1,
        color: new THREE.Color(0xffffff),
      });
      this.particleMesh.setMatrixAt(i, _zeroMat);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.particleMesh);

    const ringGeo = new THREE.TorusGeometry(1, 0.052, 8, 48);
    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffe066,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.shockwaves.push({
        mesh,
        mat,
        active: false,
        life: 0,
        maxLife: 0.5,
        startScale: 1,
        endScale: 3.5,
      });
    }
  }

  private clearEntities(): void {
    for (const p of this.planets) {
      this.scene.remove(p.assembly.root);
      p.assembly.dispose();
    }
    this.planets = [];

    for (const s of this.shards) {
      this.scene.remove(s.group);
      s.dispose();
    }
    this.shards = [];

    for (const h of this.hazards) {
      this.scene.remove(h.group);
      this.scene.remove(h.orbitLoop);
      h.dispose();
    }
    this.hazards = [];
  }

  private pickPlanetKind(n: number): PlanetKind {
    if (n < 3) return 'standard';
    const roll = this.rng();
    if (n >= 8 && roll < 0.18) return 'phase';
    if (n >= 4 && roll < 0.36) return 'bonus';
    if (roll < 0.56) return 'turbo';
    return 'standard';
  }

  private createPlanetEntity(
    x: number,
    y: number,
    R: number,
    amp: number,
    phase: number,
    colorIndex: number,
    kind: PlanetKind
  ): PlanetEntity {
    const id = this.nextPlanetId++;
    const assembly = createPlanetAssembly(R * WORLD_SCALE, colorIndex, id, kind, this.textures, this.isSoftwareGl);
    assembly.root.position.set(toWX(x), toWY(y), 0);
    this.scene.add(assembly.root);
    return {
      id,
      x,
      y,
      baseY: y,
      R,
      amp,
      phase,
      colorIndex,
      kind,
      gone: false,
      collapseAnim: 0,
      spinSpeed: this.wRand(0.14, 0.34) * (id % 2 === 0 ? 1 : -1) * (kind === 'turbo' ? 1.8 : 1),
      assembly,
    };
  }

  private spawnGapFeatures(prev: PlanetEntity, next: PlanetEntity, n: number): void {
    // 1. Collectible Star Shards along gentle risk-reward arc between planets
    if (n >= 1) {
      const shardCount = n >= 4 && this.rng() < 0.45 ? 2 : 1;
      const midY = (prev.y + next.y) * 0.5;
      const offsetDir = n % 2 === 0 ? 1 : -1;
      for (let i = 0; i < shardCount; i++) {
        const t = shardCount === 1 ? 0.5 : i === 0 ? 0.38 : 0.62;
        const sx = prev.x + (next.x - prev.x) * t;
        const arch = (shardCount === 1 ? this.wRand(26, 56) : this.wRand(38, 66)) * offsetDir;
        const sy = Math.max(150, Math.min(450, midY + (i === 0 ? arch : -arch * 0.65) + (this.rng() - 0.5) * 14));
        const built = createStarShardMesh();
        built.group.position.set(toWX(sx), toWY(sy), 0.05);
        this.scene.add(built.group);
        this.shards.push({
          x: sx,
          y: sy,
          baseY: sy,
          phase: this.wRand(0, TAU),
          collected: false,
          group: built.group,
          dispose: built.dispose,
        });
      }
    }

    // 2. Orbiting Hazard Asteroid introduced gradually starting at hop 7+
    if (n >= 7 && this.rng() < Math.min(0.28 + (n - 7) * 0.028, 0.64)) {
      const cx = (prev.x + next.x) * 0.5;
      const cy = (prev.y + next.y) * 0.5;
      const orbitR = this.wRand(50, 74);
      const rockR = this.wRand(13, 17.5);
      const built = createHazardAsteroidMesh(rockR * WORLD_SCALE);
      this.scene.add(built.group);

      const segs = 40;
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * TAU;
        pts.push(new THREE.Vector3(toWX(cx + Math.cos(a) * orbitR), toWY(cy + Math.sin(a) * orbitR), -0.02));
      }
      const loopGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const loopMat = new THREE.LineDashedMaterial({
        color: 0xff6b6b,
        dashSize: 0.2,
        gapSize: 0.34,
        transparent: true,
        opacity: 0.35,
      });
      const orbitLoop = new THREE.LineLoop(loopGeo, loopMat);
      orbitLoop.computeLineDistances();
      this.scene.add(orbitLoop);

      const angle = this.wRand(0, TAU);
      const pace = Math.min((n - 7) / 28, 1);
      const speed = this.wRand(0.85, 1.35 + pace * 0.45) * (this.rng() < 0.5 ? 1 : -1);
      const x = cx + Math.cos(angle) * orbitR;
      const y = cy + Math.sin(angle) * orbitR;
      built.group.position.set(toWX(x), toWY(y), 0.05);

      this.hazards.push({
        cx,
        cy,
        orbitR,
        angle,
        speed,
        rockR,
        x,
        y,
        nearMissed: false,
        group: built.group,
        orbitLoop,
        dispose: () => {
          built.dispose();
          loopGeo.dispose();
          loopMat.dispose();
        },
      });
    }
  }

  private makeNextPlanet(prev: PlanetEntity, n: number): PlanetEntity {
    const hard = Math.min(n / 45, 1);
    const kind = this.pickPlanetKind(n);
    const R = (kind === 'bonus' ? 74 : 70) - 24 * hard + this.wRand(-3, 3);
    const y = this.wRand(180, 420);
    const x = prev.x + this.wRand(235, 280) + 72 * hard;
    const amp =
      kind === 'phase' && n >= 8
        ? Math.min((n - 7) * 5.5 + 18, 62)
        : n > 10
          ? Math.min((n - 10) * 4, 62)
          : 0;
    const phase = this.wRand(0, TAU);
    const colorIndex = kind === 'bonus' ? 3 : kind === 'turbo' ? 1 : kind === 'phase' ? 4 : n % PLANET_COLORS.length;
    const next = this.createPlanetEntity(x, y, R, amp, phase, colorIndex, kind);
    this.spawnGapFeatures(prev, next, n);
    return next;
  }

  private resetWorld(targetPhase: GamePhase, mode?: GameMode): void {
    if (mode) this.mode = mode;
    this.rng =
      this.mode === 'daily'
        ? mulberry32(hashSeed(`orbit-hop-daily-${getTodayKey()}`))
        : Math.random;
    this.biomeIndex = 0;
    this.warpIntensity = 0;
    if (this.fog && this.hemiLight && this.rimLight && this.skyDomeMat && this.warpMat) {
      this.applyBiomeInstant(0);
    }

    this.clearEntities();
    this.nextPlanetId = 0;

    const first = this.createPlanetEntity(0, 300, 70, 0, 0, 0, 'standard');
    this.planets = [first];
    for (let i = 1; i < 5; i++) {
      this.planets.push(this.makeNextPlanet(this.planets[i - 1], i));
    }

    this.ship = {
      on: first,
      from: null,
      a: -Math.PI / 2,
      r: 70,
      dir: 1,
      x: 0,
      y: 230,
      vx: 0,
      vy: 0,
      flight: 0,
      fuse: 4.5,
      fuseMax: 4.5,
    };

    this.score = 0;
    this.hops = 0;
    this.perfectCount = 0;
    this.streak = 0;
    this.longestStreak = 0;
    this.shardsRun = 0;
    this.boostsUsed = 0;
    this.closeCalls = 0;
    this.maxSpeed = 520;
    this.fuseRescues = 0;
    this.newBest = false;
    this.deathReason = null;
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;
    this.squashTimer = 0;
    this.lastTickSecond = -1;
    this.lastAutoLaunched = false;
    this.lastLaunchSpeed = 520;
    this.usedBoostThisHop = false;
    this.boostReady = true;
    this.brakeHeld = false;
    this.brakeSoundPlayed = false;
    this.hopHistory = [];
    this.trailPoints = [];
    this.pendingCallout = null;
    this.calloutTimer = 0;
    this.dangerFlash = null;
    this.dangerFlashTimer = 0;

    this.spacecraft.setBoostReady(true);

    for (const pt of this.particles) pt.active = false;
    for (const sw of this.shockwaves) {
      sw.active = false;
      sw.mesh.visible = false;
    }

    this.camX = -this.vw * 0.25;
    this.phase = targetPhase;
    this.syncPlanetHighlightStates();
    this.syncShipTransform(0);
    this.sound.updateAmbience(targetPhase, 0, 0);
    this.emitHud(true);
  }

  private syncPlanetHighlightStates(): void {
    const activePlanet = this.ship.on || this.ship.from;
    const activeIdx = activePlanet ? this.planets.indexOf(activePlanet) : -1;
    const nextPlanet = activeIdx >= 0 ? this.planets[activeIdx + 1] : null;
    for (const p of this.planets) {
      if (p === nextPlanet) p.assembly.setIsNext(true);
      else if (p === activePlanet) p.assembly.setIsCurrent(true);
      else p.assembly.setIsNext(false);
    }
  }

  // ---- Public API ----

  public setMode(mode: GameMode): void {
    if (this.mode === mode) return;
    this.mode = mode;
    if (this.phase === 'title') {
      this.resetWorld('title', mode);
    } else {
      this.emitHud(true);
    }
  }

  public startGame(mode?: GameMode): void {
    this.sound.unlock();
    this.resetWorld('play', mode ?? this.mode);
  }

  public togglePause(): void {
    if (this.phase === 'play') {
      this.phase = 'pause';
      this.brakeHeld = false;
      this.sound.updateAmbience('pause', 0, 0);
      this.emitHud(true);
    } else if (this.phase === 'pause') {
      this.phase = 'play';
      this.lastNow = performance.now();
      this.emitHud(true);
    }
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    this.emitHud(true);
  }

  public setAimGuide(mode: AimGuideMode): void {
    this.aimGuide = mode;
    this.emitHud(true);
  }

  public setBrakeHeld(held: boolean): void {
    if (this.phase !== 'play' || this.ship.on !== null) {
      if (this.brakeHeld) {
        this.brakeHeld = false;
        this.emitHud(true);
      }
      return;
    }
    if (held && !this.brakeHeld && !this.brakeSoundPlayed) {
      this.sound.playBrake();
      this.brakeSoundPlayed = true;
    }
    if (this.brakeHeld !== held) {
      this.brakeHeld = held;
      this.emitHud(true);
    }
  }

  public selectShip(shipId: ShipId): void {
    if (!this.progression.unlockedShips.includes(shipId)) return;
    if (this.progression.selectedShip === shipId) return;
    this.progression.selectedShip = shipId;
    this.saveProgression();

    // Hot-swap live 3D spacecraft model immediately
    this.scene.remove(this.spacecraft.root);
    this.spacecraft.dispose();
    this.spacecraft = createSpacecraftModel(shipId, this.isSoftwareGl);
    this.spacecraft.setBoostReady(this.boostReady);
    this.scene.add(this.spacecraft.root);
    this.syncShipTransform(0);
    this.spawnBurst(toWX(this.ship.x), toWY(this.ship.y), 0.1, 14, 0xffe066, 5.2);
    this.emitHud(true);
  }

  public selectTrail(trailId: TrailId): void {
    if (!this.progression.unlockedTrails.includes(trailId)) return;
    this.progression.selectedTrail = trailId;
    this.saveProgression();
    this.applyTrailPalette(trailId);
    this.emitHud(true);
  }

  public toggleMute(): void {
    this.sound.unlock();
    const next = !this.sound.isMuted();
    this.sound.setMuted(next);
    try {
      localStorage.setItem(MUTE_KEY, next ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    this.emitHud(true);
  }

  public pressAction(): void {
    this.sound.unlock();
    if (this.phase === 'title') {
      this.resetWorld('play');
    } else if (this.phase === 'play') {
      if (this.ship.on) {
        this.launch(false);
      } else if (this.boostReady && this.ship.flight > 0.08) {
        this.triggerMicroBoost();
      }
    } else if (this.phase === 'dead' && performance.now() - this.deadAt > 320) {
      this.resetWorld('play');
    }
  }

  // ---- Gameplay ----

  private launch(autoTriggered: boolean): void {
    const p = this.ship.on;
    if (!p) return;
    const isTurbo = p.kind === 'turbo';
    const v = 520 + Math.min(this.hops, 30) * 6 + (isTurbo ? 125 : 0);
    this.ship.vx = -Math.sin(this.ship.a) * this.ship.dir * v;
    this.ship.vy = Math.cos(this.ship.a) * this.ship.dir * v;
    this.ship.on = null;
    this.ship.from = p;
    this.ship.flight = 0;
    this.lastLaunchSpeed = v;
    this.lastAutoLaunched = autoTriggered;
    this.usedBoostThisHop = false;
    this.boostReady = true;
    this.brakeHeld = false;
    this.brakeSoundPlayed = false;
    this.spacecraft.setBoostReady(true);

    if (v > this.maxSpeed) this.maxSpeed = v;
    if (autoTriggered) this.fuseRescues++;

    p.assembly.setFuseArc(null);
    this.squashTimer = 0.22;
    this.squashType = 'launch';
    this.shakeIntensity = Math.max(this.shakeIntensity, autoTriggered ? 0.55 : isTurbo ? 0.34 : 0.2);
    if (isTurbo) this.warpIntensity = Math.max(this.warpIntensity, 0.85);

    this.spawnBurst(
      toWX(this.ship.x),
      toWY(this.ship.y),
      0,
      autoTriggered ? 18 : isTurbo ? 20 : 12,
      autoTriggered ? 0xff8a65 : isTurbo ? 0x4fd1c5 : 0xffe066,
      isTurbo ? 7.8 : 6.2
    );
    this.sound.playLaunch(Math.min(this.hops / 30, 1), isTurbo);
    this.syncPlanetHighlightStates();
    this.emitHud(true);
  }

  private triggerMicroBoost(): void {
    this.boostReady = false;
    this.usedBoostThisHop = true;
    this.boostsUsed++;
    this.spacecraft.setBoostReady(false);

    const curSpeed = Math.hypot(this.ship.vx, this.ship.vy) || 520;
    let dx = this.ship.vx / curSpeed;
    let dy = this.ship.vy / curSpeed;

    // Gentle 26% aim assist toward the next planet center for responsive saves
    const fromIdx = this.ship.from ? this.planets.indexOf(this.ship.from) : -1;
    const t = fromIdx >= 0 ? this.planets[fromIdx + 1] : null;
    if (t) {
      const tx = t.x - this.ship.x;
      const ty = t.y - this.ship.y;
      const td = Math.hypot(tx, ty) || 1;
      dx = dx * 0.72 + (tx / td) * 0.28;
      dy = dy * 0.72 + (ty / td) * 0.28;
      const norm = Math.hypot(dx, dy) || 1;
      dx /= norm;
      dy /= norm;
    }

    const newSpeed = Math.min(curSpeed + 220, 860);
    this.ship.vx = dx * newSpeed;
    this.ship.vy = dy * newSpeed;
    this.ship.flight = Math.max(0, this.ship.flight - 0.18);
    if (newSpeed > this.maxSpeed) this.maxSpeed = newSpeed;

    this.squashTimer = 0.2;
    this.squashType = 'launch';
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.24);
    this.warpIntensity = 1.0;
    this.spawnBurst(toWX(this.ship.x), toWY(this.ship.y), 0.06, 16, 0x4fd1c5, 7.2);
    this.spawnShockwave(toWX(this.ship.x), toWY(this.ship.y), 0x4fd1c5, 0.4, 2.2, 0.34);
    this.sound.playBoost();
    this.triggerCallout('Boost', undefined, 'special', toWX(this.ship.x), toWY(this.ship.y - 28));
    this.emitHud(true);
  }

  private die(reason: DeathReason): void {
    this.phase = 'dead';
    this.deathReason = reason;
    this.brakeHeld = false;
    this.deadAt = performance.now();
    this.shakeIntensity = reason === 'asteroid' ? 0.95 : 0.72;

    const fromIdx = this.ship.from ? this.planets.indexOf(this.ship.from) : -1;
    const target = fromIdx >= 0 ? this.planets[fromIdx + 1] : null;
    if (target) {
      this.lastTargetAmp = target.amp;
      this.lastTargetRadius = target.R;
    }

    const today = getTodayKey();
    if (this.progression.dailyDate !== today) {
      this.progression.dailyDate = today;
      this.progression.dailyBest = 0;
    }

    let changedProg = false;
    if (this.mode === 'daily') {
      if (this.score > this.progression.dailyBest) {
        this.progression.dailyBest = this.score;
        this.newBest = true;
        changedProg = true;
      }
      if (this.score > this.progression.best) {
        this.progression.best = this.score;
        changedProg = true;
      }
    } else if (this.score > this.progression.best) {
      this.progression.best = this.score;
      this.newBest = true;
      changedProg = true;
    }

    if (changedProg) {
      this.saveProgression();
      this.checkUnlocks();
    }

    this.recordRun();

    this.triggerFlash('danger', 0.45);
    this.spawnBurst(toWX(this.ship.x), toWY(this.ship.y), 0, reason === 'asteroid' ? 34 : 26, reason === 'asteroid' ? 0xff6b6b : 0xff8a65, 9.2);
    this.sound.playGameOver(reason === 'asteroid');
    this.sound.updateAmbience('dead', 0, 0);
    this.emitHud(true);
  }

  private triggerFlash(tone: 'gold' | 'danger' | 'warn', duration = 0.36): void {
    this.dangerFlash = { id: ++this.flashId, tone };
    this.dangerFlashTimer = duration;
    this.emitHud(true);
  }

  private spawnBurst(x: number, y: number, z: number, count: number, hexColor: number, speed: number): void {
    let spawned = 0;
    for (let i = 0; i < MAX_PARTICLES && spawned < count; i++) {
      const p = this.particles[i];
      if (p.active) continue;
      const theta = rand(0, TAU);
      const phi = rand(-0.65, 0.65);
      const spd = speed * rand(0.45, 1.35);
      p.active = true;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = Math.cos(theta) * Math.cos(phi) * spd;
      p.vy = Math.sin(theta) * Math.cos(phi) * spd;
      p.vz = Math.sin(phi) * spd * 0.7;
      p.life = 0;
      p.maxLife = rand(0.28, 0.62);
      p.size = rand(0.55, 1.45);
      p.color.setHex(hexColor);
      spawned++;
    }
  }

  private spawnShockwave(x: number, y: number, hexColor: number, startScale: number, endScale: number, maxLife = 0.48): void {
    for (const sw of this.shockwaves) {
      if (!sw.active) {
        sw.active = true;
        sw.life = 0;
        sw.maxLife = maxLife;
        sw.startScale = startScale;
        sw.endScale = endScale;
        sw.mesh.position.set(x, y, 0.05);
        sw.mesh.visible = true;
        sw.mat.color.setHex(hexColor);
        sw.mat.opacity = 0.9;
        return;
      }
    }
  }

  private triggerCallout(
    text: string,
    subtext: string | undefined,
    tone: 'standard' | 'perfect' | 'shard' | 'special' | 'danger',
    wx: number,
    wy: number
  ): void {
    _vec3.set(wx, wy, 0);
    _vec3.project(this.camera);
    const screenX = Math.max(12, Math.min(88, (_vec3.x * 0.5 + 0.5) * 100));
    const screenY = Math.max(16, Math.min(82, (-_vec3.y * 0.5 + 0.5) * 100));
    this.pendingCallout = {
      id: ++this.calloutId,
      text,
      subtext,
      tone,
      screenX,
      screenY,
    };
    this.calloutTimer = 0.85;
    this.emitHud(true);
  }

  private updateSimulation(dt: number): void {
    this.simTime += dt;

    if (this.calloutTimer > 0) {
      this.calloutTimer = Math.max(0, this.calloutTimer - dt);
      if (this.calloutTimer === 0) this.pendingCallout = null;
    }
    if (this.unlockToastTimer > 0) {
      this.unlockToastTimer = Math.max(0, this.unlockToastTimer - dt);
      if (this.unlockToastTimer === 0) {
        this.unlockToast = null;
        this.emitHud(true);
      }
    }
    if (this.dangerFlashTimer > 0) {
      this.dangerFlashTimer = Math.max(0, this.dangerFlashTimer - dt);
      if (this.dangerFlashTimer === 0) {
        this.dangerFlash = null;
        this.emitHud(true);
      }
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.updateEffects(dt * 0.25);
      return;
    }

    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.1);
    this.squashTimer = Math.max(0, this.squashTimer - dt);

    // Animate planets, shards, and orbiting hazard asteroids
    for (const p of this.planets) {
      p.assembly.bodyMesh.rotation.y += p.spinSpeed * dt;
      if (p.assembly.moonPivot) {
        p.assembly.moonPivot.rotation.y += (p.kind === 'bonus' ? 1.55 : 0.95) * dt;
      }
      if (p.assembly.specialRing) {
        p.assembly.specialRing.rotation.z += (p.kind === 'turbo' ? 1.9 : 0.7) * dt;
        if (p.kind === 'phase') {
          const pulse = 0.95 + Math.sin(this.simTime * 5.2 + p.phase) * 0.08;
          p.assembly.specialRing.scale.setScalar(pulse);
        }
      }
      if (p.gone && p.collapseAnim < 1) {
        p.collapseAnim = Math.min(1, p.collapseAnim + dt * 3.8);
        const s = Math.max(0.001, 1 - p.collapseAnim);
        p.assembly.root.scale.setScalar(s);
        if (p.collapseAnim >= 1) p.assembly.root.visible = false;
      }
    }

    for (const s of this.shards) {
      if (s.collected) continue;
      s.y = s.baseY + Math.sin(this.simTime * 2.8 + s.phase) * 8;
      s.group.position.set(toWX(s.x), toWY(s.y), 0.06);
      s.group.rotation.y += 2.2 * dt;
    }

    for (const h of this.hazards) {
      h.angle += h.speed * dt;
      h.x = h.cx + Math.cos(h.angle) * h.orbitR;
      h.y = h.cy + Math.sin(h.angle) * h.orbitR;
      h.group.position.set(toWX(h.x), toWY(h.y), 0.06);
      h.group.rotation.z += 1.4 * dt;
      h.group.rotation.x += 0.9 * dt;
    }

    if (this.phase === 'title') {
      const p = this.ship.on;
      if (p) {
        this.ship.a += this.ship.dir * 1.45 * dt;
        this.ship.x = p.x + Math.cos(this.ship.a) * this.ship.r;
        this.ship.y = p.y + Math.sin(this.ship.a) * this.ship.r;
        this.trailPoints.push([this.ship.x, this.ship.y]);
        if (this.trailPoints.length > MAX_TRAIL) this.trailPoints.shift();
      }
      this.updateEffects(dt);
      this.syncShipTransform(dt);
      return;
    }

    if (this.phase !== 'play') {
      this.updateEffects(dt);
      return;
    }

    for (const p of this.planets) {
      if (p.amp && !p.gone) {
        p.y = p.baseY + Math.sin(this.simTime * 1.4 + p.phase) * p.amp;
      }
      if (!p.gone) {
        let shakeX = 0;
        let shakeY = 0;
        if (p === this.ship.on && this.hops >= 7) {
          const ratio = Math.max(0, this.ship.fuse / this.ship.fuseMax);
          if (ratio < 0.45) {
            const mag = (1 - ratio / 0.45) * 0.16;
            shakeX = (Math.random() - 0.5) * mag;
            shakeY = (Math.random() - 0.5) * mag;
          }
        }
        p.assembly.root.position.set(toWX(p.x) + shakeX, toWY(p.y) + shakeY, 0);
      }
    }

    let fuseUrgency = 0;
    if (this.ship.on) {
      const p = this.ship.on;
      const turboSpinMult = p.kind === 'turbo' ? 1.42 : 1;
      this.ship.a += this.ship.dir * (2.5 + Math.min(this.hops, 30) * 0.045) * turboSpinMult * dt;
      this.ship.x = p.x + Math.cos(this.ship.a) * this.ship.r;
      this.ship.y = p.y + Math.sin(this.ship.a) * this.ship.r;

      if (this.hops >= 7) {
        this.ship.fuse -= dt;
        const ratio = Math.max(0, this.ship.fuse / this.ship.fuseMax);
        fuseUrgency = ratio < 0.45 ? 1 - ratio / 0.45 : 0;
        p.assembly.setFuseArc(ratio);

        if (ratio < 0.36 && this.ship.fuse > 0) {
          const secStep = Math.ceil(this.ship.fuse * 3);
          if (secStep !== this.lastTickSecond) {
            this.lastTickSecond = secStep;
            this.sound.playFuseTick(1 - ratio / 0.36);
            this.triggerFlash('warn', 0.24);
          }
        }

        if (this.ship.fuse <= 0) {
          p.gone = true;
          this.sound.playCollapse();
          this.triggerFlash('danger', 0.32);
          const colHex = parseInt(PLANET_COLORS[p.colorIndex].slice(1), 16);
          this.spawnBurst(toWX(p.x), toWY(p.y), 0, 24, colHex, 7.8);
          this.spawnShockwave(toWX(p.x), toWY(p.y), 0xff8a65, 0.8, 3.8, 0.45);
          this.launch(true);
        }
      } else {
        p.assembly.setFuseArc(null);
      }
    } else if (this.ship.from) {
      const speedMult = this.brakeHeld ? 0.56 : 1;
      this.ship.x += this.ship.vx * speedMult * dt;
      this.ship.y += this.ship.vy * speedMult * dt;
      this.ship.flight += dt * (this.brakeHeld ? 0.68 : 1);

      // Check collectible star shards
      for (const s of this.shards) {
        if (s.collected) continue;
        const sd = Math.hypot(this.ship.x - s.x, this.ship.y - s.y);
        if (sd <= 26) {
          s.collected = true;
          s.group.visible = false;
          this.shardsRun++;
          this.score += 1;
          this.progression.totalShards += 1;
          this.saveProgression();
          this.checkUnlocks();
          this.spawnBurst(toWX(s.x), toWY(s.y), 0.08, 14, 0xffe066, 6.0);
          this.sound.playShard();
          this.triggerCallout('Shard +1', undefined, 'shard', toWX(s.x), toWY(s.y - 22));
        }
      }

      // Check orbiting hazard asteroids
      for (const h of this.hazards) {
        const hd = Math.hypot(this.ship.x - h.x, this.ship.y - h.y);
        if (hd <= h.rockR * 0.85 + 8) {
          this.die('asteroid');
          return;
        }
        if (!h.nearMissed && hd <= h.rockR * 2.15 + 14 && this.ship.flight > 0.12) {
          h.nearMissed = true;
          this.closeCalls++;
          this.sound.playCloseCall();
          this.triggerFlash('danger', 0.28);
          this.spawnBurst(toWX(this.ship.x), toWY(this.ship.y), 0.08, 8, 0xff8a65, 4.4);
          this.triggerCallout('Close Call!', undefined, 'danger', toWX(this.ship.x), toWY(this.ship.y - 26));
        }
      }

      const fromIdx = this.planets.indexOf(this.ship.from);
      const t = this.planets[fromIdx + 1];
      if (t) {
        const dx = this.ship.x - t.x;
        const dy = this.ship.y - t.y;
        const d = Math.hypot(dx, dy);
        if (d <= t.R) {
          const speed = Math.hypot(this.ship.vx, this.ship.vy) || 520;
          const cross = dx * this.ship.vy - dy * this.ship.vx;
          const offsetRatio = Math.abs(cross) / speed / t.R;
          const perfect = offsetRatio < 0.3;

          this.ship.on = t;
          this.ship.r = Math.max(t.R * 0.56, d);
          this.ship.a = Math.atan2(dy, dx);
          this.ship.dir = cross >= 0 ? 1 : -1;
          this.boostReady = true;
          this.brakeHeld = false;
          this.brakeSoundPlayed = false;
          this.spacecraft.setBoostReady(true);

          const capturedAmp = t.amp;
          t.amp = 0;
          t.baseY = t.y;

          this.hops++;
          const isBonus = t.kind === 'bonus';
          const basePts = isBonus ? 2 : 1;
          const ptsEarned = perfect ? basePts * 2 : basePts;
          if (perfect) {
            this.perfectCount++;
            this.streak++;
            if (this.streak > this.longestStreak) this.longestStreak = this.streak;
            this.hitstopTimer = 0.036;
            this.shakeIntensity = Math.max(this.shakeIntensity, 0.34);
          } else {
            this.streak = 0;
            this.shakeIntensity = Math.max(this.shakeIntensity, isBonus ? 0.24 : 0.14);
          }
          this.score += ptsEarned;

          this.hopHistory.push({
            hop: this.hops,
            perfect,
            planetKind: t.kind,
            offsetRatio,
            targetRadius: t.R,
            targetAmplitude: capturedAmp,
            launchSpeed: this.lastLaunchSpeed,
            flightDuration: this.ship.flight,
            autoLaunched: this.lastAutoLaunched,
            usedBoost: this.usedBoostThisHop,
            colorIndex: t.colorIndex,
          });
          if (this.hopHistory.length > 40) this.hopHistory.shift();

          this.squashTimer = 0.24;
          this.squashType = 'capture';
          this.lastTickSecond = -1;
          const baseFuse = Math.max(2.0, 5.0 - Math.max(0, this.hops - 6) * 0.085);
          this.ship.fuse = this.ship.fuseMax = t.kind === 'phase' ? Math.max(1.7, baseFuse * 0.85) : baseFuse;
          if (perfect) this.triggerFlash('gold', 0.28);

          const colHex =
            perfect || isBonus
              ? 0xffe066
              : t.kind === 'turbo'
                ? 0x4fd1c5
                : t.kind === 'phase'
                  ? 0xf47ca8
                  : parseInt(PLANET_COLORS[t.colorIndex].slice(1), 16);

          this.spawnBurst(toWX(this.ship.x), toWY(this.ship.y), 0, perfect || isBonus ? 22 : 10, colHex, perfect ? 7.2 : 4.6);
          this.spawnShockwave(
            toWX(t.x),
            toWY(t.y),
            colHex,
            t.R * WORLD_SCALE * 0.45,
            t.R * WORLD_SCALE * (perfect ? 1.55 : 1.18),
            perfect ? 0.52 : 0.36
          );
          this.sound.playCapture(perfect, this.streak, isBonus);

          const nextBiomeIdx = Math.floor(this.hops / 10) % BIOMES.length;
          let biomeShiftName: string | null = null;
          if (nextBiomeIdx !== this.biomeIndex) {
            this.biomeIndex = nextBiomeIdx;
            biomeShiftName = BIOMES[nextBiomeIdx].name;
            this.warpIntensity = Math.max(this.warpIntensity, 0.85);
          }

          if (perfect && this.streak >= 2) {
            this.warpIntensity = Math.max(this.warpIntensity, Math.min(0.95, 0.48 + this.streak * 0.14));
          }

          const label = biomeShiftName
            ? `Sector ${Math.floor(this.hops / 10) + 1}`
            : perfect
              ? `Perfect! +${ptsEarned}`
              : isBonus
                ? `Bonus +${ptsEarned}`
                : `+${ptsEarned}`;
          const sub = biomeShiftName
            ? `${biomeShiftName} · +${ptsEarned}`
            : t.kind === 'turbo'
              ? 'Turbo orbit'
              : t.kind === 'phase'
                ? 'Fast fuse'
                : perfect && this.streak >= 2
                  ? `${this.streak}x streak`
                  : undefined;

          this.triggerCallout(
            label,
            sub,
            biomeShiftName ? 'special' : perfect ? 'perfect' : t.kind !== 'standard' ? 'special' : 'standard',
            toWX(t.x),
            toWY(t.y - t.R - 26)
          );

          const tail = this.planets[this.planets.length - 1];
          this.planets.push(this.makeNextPlanet(tail, this.nextPlanetId));
          if (this.planets.indexOf(t) > 2) {
            const old = this.planets.shift();
            if (old) {
              this.scene.remove(old.assembly.root);
              old.assembly.dispose();
            }
          }
          // Cull passed shards & hazards
          this.pruneBehindCamera(this.camX - 180);
          this.syncPlanetHighlightStates();
          this.emitHud(true);
        } else if (
          this.ship.flight > 1.55 ||
          this.ship.x < this.camX - 75 ||
          this.ship.x > this.camX + this.vw + 75 ||
          this.ship.y < WORLD_CENTER_Y - this.vh / 2 - 65 ||
          this.ship.y > WORLD_CENTER_Y + this.vh / 2 + 65
        ) {
          this.die(this.ship.flight > 1.55 ? 'timeout' : 'out-of-bounds');
        }
      }
    }

    this.sound.updateAmbience('play', Math.min(1, this.hops / 20 + this.streak * 0.08), fuseUrgency);

    this.trailPoints.push([this.ship.x, this.ship.y]);
    if (this.trailPoints.length > MAX_TRAIL) this.trailPoints.shift();

    const focus = this.ship.on || this.ship.from;
    if (focus) {
      this.camX += (focus.x - this.vw * 0.25 - this.camX) * Math.min(1, dt * 6);
    }

    this.updateEffects(dt);
    this.syncShipTransform(dt);
  }

  private pruneBehindCamera(minX: number): void {
    this.shards = this.shards.filter((s) => {
      if (s.x < minX || s.collected) {
        this.scene.remove(s.group);
        s.dispose();
        return false;
      }
      return true;
    });
    this.hazards = this.hazards.filter((h) => {
      if (h.cx < minX) {
        this.scene.remove(h.group);
        this.scene.remove(h.orbitLoop);
        h.dispose();
        return false;
      }
      return true;
    });
  }

  private updateEffects(dt: number): void {
    let anyDirty = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) {
        this.particleMesh.setMatrixAt(i, _zeroMat);
        continue;
      }
      anyDirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.particleMesh.setMatrixAt(i, _zeroMat);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.vz *= 0.96;
      const t = 1 - p.life / p.maxLife;
      const s = p.size * t;
      _vec3.set(p.x, p.y, p.z);
      _euler.set(p.life * 6, p.life * 5, 0);
      _quat.setFromEuler(_euler);
      _scale.set(s, s, s);
      _mat4.compose(_vec3, _quat, _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, p.color);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (anyDirty && this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }

    for (let i = 0; i < MAX_TRAIL; i++) {
      if (i >= this.trailPoints.length) {
        this.trailMesh.setMatrixAt(i, _zeroMat);
        continue;
      }
      const pt = this.trailPoints[i];
      const f = i / Math.max(1, this.trailPoints.length);
      const s = 0.2 + f * 0.78;
      _vec3.set(toWX(pt[0]), toWY(pt[1]), -0.05);
      _quat.identity();
      _scale.set(s, s, s);
      _mat4.compose(_vec3, _quat, _scale);
      this.trailMesh.setMatrixAt(i, _mat4);
    }
    this.trailMesh.instanceMatrix.needsUpdate = true;

    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.life += dt;
      if (sw.life >= sw.maxLife) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      const p = sw.life / sw.maxLife;
      const ease = 1 - Math.pow(1 - p, 3);
      const sc = sw.startScale + (sw.endScale - sw.startScale) * ease;
      sw.mesh.scale.setScalar(sc);
      sw.mat.opacity = (1 - p) * 0.85;
    }
  }

  private syncShipTransform(dt: number): void {
    const wx = toWX(this.ship.x);
    const wy = toWY(this.ship.y);
    this.spacecraft.root.position.set(wx, wy, 0.08);

    let dirX = 1;
    let dirY = 0;
    if (this.ship.on) {
      dirX = -Math.sin(this.ship.a) * this.ship.dir;
      dirY = Math.cos(this.ship.a) * this.ship.dir;
    } else {
      dirX = this.ship.vx;
      dirY = this.ship.vy;
    }
    const worldAngle = Math.atan2(-dirY, dirX);
    this.spacecraft.body.rotation.z = worldAngle;
    const targetBank = this.ship.on ? this.ship.dir * 0.28 : Math.sin(this.simTime * 10) * 0.14;
    this.spacecraft.body.rotation.x += (targetBank - this.spacecraft.body.rotation.x) * Math.min(1, dt * 10);

    let sx = 1;
    let sy = 1;
    if (this.squashTimer > 0) {
      const k = this.squashTimer / 0.24;
      if (this.squashType === 'launch') {
        sx = 1 + k * 0.34;
        sy = 1 - k * 0.22;
      } else {
        sx = 1 - k * 0.25;
        sy = 1 + k * 0.28;
      }
    }
    this.spacecraft.body.scale.set(sx, sy, sy);

    const thrustBoost = this.ship.on ? 0.92 : this.brakeHeld ? 0.52 : 1.5;
    const flicker = 0.85 + Math.sin(this.simTime * 55) * 0.2;
    this.spacecraft.thrusterGlow.scale.set(thrustBoost * flicker, 0.9 + flicker * 0.15, 0.9 + flicker * 0.15);
    this.spacecraft.thrusterLight.intensity = this.ship.on ? 2.0 : this.brakeHeld ? 1.2 : 3.2;

    const showAim =
      this.phase === 'play' &&
      this.ship.on !== null &&
      (this.aimGuide === 'always' || (this.aimGuide === 'auto' && this.hops < 4));

    if (showAim) {
      const rayX = -Math.sin(this.ship.a) * this.ship.dir;
      const rayY = Math.cos(this.ship.a) * this.ship.dir;
      const activeIdx = this.ship.on ? this.planets.indexOf(this.ship.on) : -1;
      const target = activeIdx >= 0 ? this.planets[activeIdx + 1] : null;

      let lineLen = 225 * WORLD_SCALE;
      let hitTarget = false;

      if (target) {
        const ocX = this.ship.x - target.x;
        const ocY = this.ship.y - target.y;
        const b = ocX * rayX + ocY * rayY;
        const c = ocX * ocX + ocY * ocY - target.R * target.R;
        const disc = b * b - c;
        if (disc >= 0) {
          const tHit = -b - Math.sqrt(disc);
          if (tHit > 0) {
            hitTarget = true;
            lineLen = tHit * WORLD_SCALE;
            const hx = this.ship.x + rayX * tHit;
            const hy = this.ship.y + rayY * tHit;
            const dx = hx - target.x;
            const dy = hy - target.y;
            const cross = dx * rayY - dy * rayX;
            const offsetRatio = Math.abs(cross) / target.R;
            const willPerfect = offsetRatio < 0.3;
            const previewColor = willPerfect ? 0xffe066 : 0x4fd1c5;

            this.landingMarker.position.set(toWX(hx), toWY(hy), 0.09);
            const pulse = 0.92 + Math.sin(this.simTime * 10) * 0.14;
            this.landingMarker.scale.setScalar(willPerfect ? pulse * 1.18 : pulse * 0.92);
            this.landingMarkerMat.color.setHex(previewColor);
            this.landingMarker.visible = true;

            // Update curved orbital entry arc along target catch ring
            const hitAngle = Math.atan2(dy, dx);
            const dir = cross >= 0 ? 1 : -1;
            const captureR = Math.max(target.R * 0.62, Math.hypot(dx, dy));
            const arcAttr = this.landingArc.geometry.getAttribute('position') as THREE.BufferAttribute;
            for (let i = 0; i <= 16; i++) {
              const ang = hitAngle + dir * (i / 16) * 1.15;
              arcAttr.setXYZ(i, toWX(target.x + Math.cos(ang) * captureR), toWY(target.y + Math.sin(ang) * captureR), 0.06);
            }
            arcAttr.needsUpdate = true;
            this.landingArcMat.color.setHex(previewColor);
            this.landingArc.computeLineDistances();
            this.landingArc.visible = true;

            this.aimLineMat.color.setHex(previewColor);
          }
        }
      }

      if (!hitTarget) {
        this.landingMarker.visible = false;
        this.landingArc.visible = false;
        this.aimLineMat.color.setHex(0xffe066);
      }

      const nx = Math.cos(worldAngle);
      const ny = Math.sin(worldAngle);
      const posAttr = this.aimLine.geometry.getAttribute('position') as THREE.BufferAttribute;
      posAttr.setXYZ(0, wx + nx * 0.75, wy + ny * 0.75, 0.04);
      posAttr.setXYZ(1, wx + nx * lineLen, wy + ny * lineLen, 0.04);
      posAttr.needsUpdate = true;
      this.aimLine.computeLineDistances();
      this.aimLine.visible = true;
    } else {
      this.aimLine.visible = false;
      this.landingMarker.visible = false;
      this.landingArc.visible = false;
    }
  }

  private updateCameraAndBackground(dt: number): void {
    const camCenterWX = toWX(this.camX + this.vw * 0.5);
    const aspect = this.width / Math.max(1, this.height);
    const isPortrait = aspect < 0.92;
    const baseDist = isPortrait
      ? Math.min(54, 34 / Math.max(aspect, 0.45))
      : aspect < 1.3
        ? Math.min(44, 30.5 * (1.3 / Math.max(aspect, 0.65)))
        : 30.5;

    let targetFov = 42;
    if (this.phase === 'title') {
      const sway = Math.sin(this.simTime * 0.45);
      _camGoal.set(toWX(120) + sway * 3.8, -2.6 + Math.cos(this.simTime * 0.35) * 1.6, baseDist * 0.86);
      _lookTarget.set(toWX(140), 0.2, 0);
      targetFov = 41;
    } else if (this.cameraMode === 'classic') {
      _camGoal.set(camCenterWX, 0, baseDist);
      _lookTarget.set(camCenterWX, 0, 0);
      targetFov = 42;
    } else if (this.cameraMode === 'chase') {
      const focusWX = toWX(this.ship.x);
      const focusWY = toWY(this.ship.y);
      _camGoal.set(
        camCenterWX * 0.68 + focusWX * 0.32 - 3.6,
        focusWY * 0.28 - 5.2,
        baseDist * (this.ship.on ? 0.88 : 0.96)
      );
      _lookTarget.set(camCenterWX * 0.6 + focusWX * 0.4 + 2.2, focusWY * 0.18, 0);
      targetFov = this.ship.on ? 43 : 47;
    } else {
      _camGoal.set(camCenterWX - 1.4, -5.8, baseDist * 0.94);
      _lookTarget.set(camCenterWX + 0.6, 0.15, 0);
      targetFov = this.ship.on ? 42 : 44.5;
    }

    const damp = 1 - Math.exp(-5.5 * dt);
    this.camWorldPos.lerp(_camGoal, damp);
    this.camLookPos.lerp(_lookTarget, damp);

    let sx = 0;
    let sy = 0;
    if (this.shakeIntensity > 0.005) {
      sx = (Math.random() - 0.5) * this.shakeIntensity * 0.9;
      sy = (Math.random() - 0.5) * this.shakeIntensity * 0.9;
    }

    this.camera.position.set(this.camWorldPos.x + sx, this.camWorldPos.y + sy, this.camWorldPos.z);
    this.camera.lookAt(this.camLookPos);

    this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 4.5, dt);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.04) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    this.keyLight.position.set(camCenterWX + 14, 22, 22);
    this.keyLight.target.position.set(camCenterWX, 0, 0);

    for (let i = 0; i < MAX_STARS; i++) {
      const s = this.stars[i];
      const wrappedX = camCenterWX + (((s.x - camCenterWX * s.speed) % 96) + 144) % 96 - 48;
      const pulse = 0.72 + Math.sin(this.simTime * 2.2 + s.twinklePhase) * 0.28;
      const sc = s.r * pulse;
      _vec3.set(wrappedX, s.y, s.z);
      _quat.identity();
      _scale.set(sc, sc, sc);
      _mat4.compose(_vec3, _quat, _scale);
      this.starMesh.setMatrixAt(i, _mat4);
    }
    this.starMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < MAX_BG_ASTEROIDS; i++) {
      const a = this.bgAsteroids[i];
      a.rotX += a.rotSpeedX * dt;
      a.rotY += a.rotSpeedY * dt;
      const wrappedX = camCenterWX + (((a.x - camCenterWX * 0.22) % 88) + 132) % 88 - 44;
      _vec3.set(wrappedX, a.y, a.z);
      _euler.set(a.rotX, a.rotY, 0);
      _quat.setFromEuler(_euler);
      _scale.set(a.scaleX, a.scaleY, a.scaleZ);
      _mat4.compose(_vec3, _quat, _scale);
      this.asteroidMesh.setMatrixAt(i, _mat4);
    }
    this.asteroidMesh.instanceMatrix.needsUpdate = true;

    // Keep sky dome centered on camera and blend cosmic biome palette smoothly
    this.skyDome.position.copy(this.camera.position);
    const biome = BIOMES[this.biomeIndex] ?? BIOMES[0];
    const bDamp = 1 - Math.exp(-1.8 * dt);
    _biomeFogTarget.set(biome.fogHex);
    _biomeHemiSkyTarget.set(biome.hemiSkyHex);
    _biomeHemiGroundTarget.set(biome.hemiGroundHex);
    _biomeKeyTarget.set(biome.keyHex);
    _biomeRimTarget.set(biome.rimHex);
    _biomeSkyTintTarget.set(biome.skyTintHex);
    _biomeStreakTarget.set(biome.streakHex);

    this.fog.color.lerp(_biomeFogTarget, bDamp);
    (this.scene.background as THREE.Color).lerp(_biomeFogTarget, bDamp);
    this.hemiLight.color.lerp(_biomeHemiSkyTarget, bDamp);
    this.hemiLight.groundColor.lerp(_biomeHemiGroundTarget, bDamp);
    this.keyLight.color.lerp(_biomeKeyTarget, bDamp);
    this.rimLight.color.lerp(_biomeRimTarget, bDamp);
    this.skyDomeMat.color.lerp(_biomeSkyTintTarget, bDamp);
    this.warpMat.color.lerp(_biomeStreakTarget, bDamp);

    // Update warp-speed star streaks (boosting, turbo launches, biome shifts, 2x+ streaks)
    const streakFloor = this.phase === 'play' && this.streak >= 2 ? Math.min(0.45, this.streak * 0.09) : 0;
    this.warpIntensity = Math.max(streakFloor, this.warpIntensity - dt * (this.phase === 'play' ? 0.52 : 1.6));
    if (this.warpIntensity > 0.025) {
      this.warpMesh.visible = true;
      this.warpMat.opacity = Math.min(0.85, this.warpIntensity * 0.9);
      const speedMult = 0.55 + this.warpIntensity * 1.15;
      const lenMult = 0.45 + this.warpIntensity * 1.6;
      for (let i = 0; i < MAX_WARP_STREAKS; i++) {
        const ws = this.warpStreaks[i];
        ws.x -= ws.speed * speedMult * dt;
        if (ws.x < -38) {
          ws.x = 38 + Math.random() * 14;
        }
        _vec3.set(camCenterWX + ws.x, ws.y, ws.z);
        _quat.identity();
        _scale.set(ws.len * lenMult, ws.thick, ws.thick);
        _mat4.compose(_vec3, _quat, _scale);
        this.warpMesh.setMatrixAt(i, _mat4);
      }
      this.warpMesh.instanceMatrix.needsUpdate = true;
    } else {
      this.warpMesh.visible = false;
    }
  }

  private buildRunSummary(): RunSummary {
    const perfectRate = this.hops > 0 ? Math.round((this.perfectCount / this.hops) * 100) : 0;
    const avgOffsetRatio =
      this.hopHistory.length > 0
        ? this.hopHistory.reduce((sum, h) => sum + h.offsetRatio, 0) / this.hopHistory.length
        : 0;
    return {
      score: this.score,
      best: this.progression.best,
      hops: this.hops,
      perfectCount: this.perfectCount,
      perfectRate,
      longestStreak: this.longestStreak,
      maxSpeed: Math.round(this.maxSpeed),
      fuseRescues: this.fuseRescues,
      shardsCollected: this.shardsRun,
      boostsUsed: this.boostsUsed,
      closeCalls: this.closeCalls,
      avgOffsetRatio,
      deathReason: this.deathReason,
      lastTargetAmp: this.lastTargetAmp,
      lastTargetRadius: Math.round(this.lastTargetRadius),
      recentHops: [...this.hopHistory].reverse().slice(0, 12),
    };
  }

  private emitHud(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastHudEmit < 90) return;
    this.lastHudEmit = now;

    const focus = this.ship.on || this.ship.from;
    const activeIdx = focus ? this.planets.indexOf(focus) : -1;
    const nextPlanet = activeIdx >= 0 ? this.planets[activeIdx + 1] : null;

    this.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      dailySeedLabel: getTodayKey(),
      biomeIndex: this.biomeIndex,
      biomeName: (BIOMES[this.biomeIndex] ?? BIOMES[0]).name,
      score: this.score,
      best: this.progression.best,
      dailyBest: this.progression.dailyBest,
      hops: this.hops,
      perfectCount: this.perfectCount,
      streak: this.streak,
      shardsRun: this.shardsRun,
      totalShards: this.progression.totalShards,
      boostReady: this.boostReady,
      brakeHeld: this.brakeHeld,
      inFlight: this.ship.on === null && this.phase === 'play',
      dangerFlash: this.dangerFlash,
      currentPlanetKind: focus?.kind ?? 'standard',
      nextPlanetKind: nextPlanet?.kind ?? 'standard',
      newBest: this.newBest,
      fuseRatio:
        this.phase === 'play' && this.ship.on && this.hops >= 7
          ? Math.max(0, this.ship.fuse / this.ship.fuseMax)
          : null,
      nextIsMoving: Boolean(nextPlanet && nextPlanet.amp > 0),
      speedReadout: Math.round(520 + Math.min(this.hops, 30) * 6),
      deathReason: this.deathReason,
      muted: this.sound.isMuted(),
      cameraMode: this.cameraMode,
      aimGuide: this.aimGuide,
      progression: { ...this.progression },
      topRuns: this.topRuns,
      webglError: this.webglError,
      callout: this.pendingCallout,
      unlockToast: this.unlockToast,
      runSummary: this.buildRunSummary(),
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) this.afterDraw(this.tick);
    else this.frameId = requestAnimationFrame(this.tick);
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastNow) / 1000));
    this.lastNow = now;

    if (this.phase !== 'pause') {
      this.acc += rawDt;
      while (this.acc >= FIXED_DT) {
        this.updateSimulation(FIXED_DT);
        this.acc -= FIXED_DT;
      }
    }

    this.updateCameraAndBackground(rawDt);
    this.renderer.render(this.scene, this.camera);

    if (this.phase === 'play') this.emitHud(false);
    this.scheduleNextTick();
  };

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.width = Math.max(1, w);
    this.height = Math.max(1, h);
    const viewScale = Math.min(this.width / 800, this.height / 600);
    this.vw = this.width / viewScale;
    this.vh = this.height / viewScale;

    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.width, this.height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  };

  private handleBlur = (): void => {
    this.brakeHeld = false;
    if (this.phase === 'play') {
      this.phase = 'pause';
      this.sound.updateAmbience('pause', 0, 0);
      this.emitHud(true);
    }
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
  };

  private handleContextRestored = (): void => {
    this.lastNow = performance.now();
    this.scheduleNextTick();
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('blur', this.handleBlur);

    this.clearEntities();
    this.spacecraft?.dispose();
    this.textures?.dispose();
    this.sound.dispose();

    if (this.starMesh) {
      this.starMesh.geometry.dispose();
      (this.starMesh.material as THREE.Material).dispose();
    }
    if (this.asteroidMesh) {
      this.asteroidMesh.geometry.dispose();
      (this.asteroidMesh.material as THREE.Material).dispose();
    }
    if (this.warpMesh) {
      this.warpMesh.geometry.dispose();
      this.warpMat.dispose();
    }
    if (this.skyDome) {
      this.skyDome.geometry.dispose();
      this.skyDomeMat.dispose();
    }
    if (this.trailMesh) {
      this.trailMesh.geometry.dispose();
      (this.trailMesh.material as THREE.Material).dispose();
    }
    if (this.particleMesh) {
      this.particleMesh.geometry.dispose();
      (this.particleMesh.material as THREE.Material).dispose();
    }
    if (this.aimLine) {
      this.aimLine.geometry.dispose();
      this.aimLineMat.dispose();
    }
    if (this.landingMarker) {
      this.landingMarker.geometry.dispose();
      this.landingMarkerMat.dispose();
    }
    if (this.landingArc) {
      this.landingArc.geometry.dispose();
      this.landingArcMat.dispose();
    }
    if (this.shockwaves.length > 0) {
      this.shockwaves[0].mesh.geometry.dispose();
      for (const sw of this.shockwaves) sw.mat.dispose();
    }
    this.envRT?.dispose();
    this.pmremGenerator?.dispose();

    if (this.renderer) {
      const canvas = this.renderer.domElement;
      canvas.removeEventListener('webglcontextlost', this.handleContextLost);
      canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
      this.renderer.dispose();
      if (canvas.parentNode === this.container) {
        this.container.removeChild(canvas);
      }
    }
  }
}
