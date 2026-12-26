import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GameAudio } from './audio';
import { Barn } from './barn';
import { createCreatureLibrary, CreatureLibrary } from './creatures';
import { Pest, PestState } from './pest';
import {
  AttackTool,
  CardState,
  COLORS,
  COOLDOWNS,
  KNOWLEDGE_BOOK,
  LEVELS,
  MarkFloat,
  MarksFrame,
  PestKind,
  PlayPhase,
  SaveProgress,
  ScreenMode,
  SILO_PROFILE,
  UISnapshot,
  UnlocksSnapshot,
} from './types';
import { World } from './world';

const SAVE_KEY = 'barn_protector_save_v1';
const BATTERY_KEY = 'vee_bissa_battery_saver';
const TAU = Math.PI * 2;

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _vRight = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();

function angleDifference(a: number, b: number): number {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

function siloRadius(y: number): number {
  for (let i = 0; i < SILO_PROFILE.length - 1; i++) {
    const [y0, r0] = SILO_PROFILE[i];
    const [y1, r1] = SILO_PROFILE[i + 1];
    if (y >= y0 && y <= y1) {
      return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
    }
  }
  return 0;
}

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function defaultProgress(): SaveProgress {
  return {
    bestStars: Array(LEVELS.length).fill(0),
    bestScore: 0,
    maxUnlockedLevel: 1,
    clapperUnlocked: false,
  };
}

function sumStars(p: SaveProgress): number {
  return p.bestStars.reduce((a, b) => a + b, 0);
}

interface SpawnEntry {
  at: number;
  kind: PestKind;
  angle: number;
}

interface Projectile {
  mesh: THREE.Mesh;
  from: THREE.Vector3;
  goal: THREE.Vector3;
  target: Pest | null;
  age: number;
  duration: number;
  isFire: boolean;
}

interface ImpactPuff {
  points: THREE.Points;
  vel: Float32Array;
  age: number;
  life: number;
}

interface ShockRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
  maxScale: number;
}

interface AllyState {
  target: Pest | null;
  cooldown: number;
  patrolAngle: number;
  animTime: number;
}

export class VeeBissaEngine {
  private container: HTMLElement;
  private onUI: (snap: UISnapshot) => void;
  private onMarks: (marks: MarksFrame) => void;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private barn: Barn;
  private creatures: CreatureLibrary;
  private world: World;
  private audio = new GameAudio();
  private raidersGroup = new THREE.Group();
  private fxGroup = new THREE.Group();

  private pmremTex: THREE.Texture | null = null;
  private stoneGeo: THREE.SphereGeometry;
  private stoneMat: THREE.MeshStandardMaterial;
  private fireGeo: THREE.SphereGeometry;
  private fireMat: THREE.MeshBasicMaterial;
  private ringGeo: THREE.TorusGeometry;

  private screen: ScreenMode = 'title';
  private playPhase: PlayPhase = 'prep';
  private paused = false;
  private showOptions = false;
  private showQuitConfirm = false;

  private yaw = 0.55;
  private pitch = 0.16;
  private yawSpeed = 0;
  private zoom = 1.0;
  private distance = 14.0;
  private turntable = true;

  private progress: SaveProgress = defaultProgress();
  private levelId = 1;
  private grain = 100;
  private score = 0;
  private repelled = 0;
  private streak = 0;
  private streakTime = 0;
  private watchTime = 0;
  private parrotCounter = 0;
  private dogThiefBitesLeft = 0;

  private stonesLeft = 10;
  private maxStones = 10;
  private activeTool: AttackTool = 'stone';

  private clapWait = 0;
  private fireWait = 0;
  private hoiWait = 0;
  private mantraWait = 0;
  private mantraChargesLeft = 0;
  private mantraActiveTime = 0;
  private mantraTick = 0;

  private scarecrowHp = 100;
  private fenceHp = 100;
  private barnRepairTimer = 0;
  private scarecrowRepairTimer = 0;
  private fenceRepairTimer = 0;

  private reload = 0;
  private gameOver = false;
  private queue: SpawnEntry[] = [];
  private bannerText = '';
  private bannerTimer = 0;
  private hintText = '';
  private feedingCount = 0;

  private card: CardState = {
    visible: false,
    title: '',
    body: '',
    primary: '',
    secondary: '',
    tertiary: '',
    primaryAction: '',
    secondaryAction: '',
    tertiaryAction: '',
  };

  private pests: Pest[] = [];
  private projectiles: Projectile[] = [];
  private puffs: ImpactPuff[] = [];
  private shockRings: ShockRing[] = [];
  private floats: MarkFloat[] = [];
  private pulse = 0;

  private dog: AllyState = { target: null, cooldown: 0, patrolAngle: 2.3, animTime: 0 };
  private cat: AllyState = { target: null, cooldown: 0, patrolAngle: 0.7, animTime: 0 };

  // Input state
  private keys = new Set<string>();
  private pointers = new Map<number, { x: number; y: number }>();
  private pressing = false;
  private dragged = false;
  private pressX = 0;
  private pressY = 0;
  private lastX = 0;
  private lastY = 0;
  private lastVelX = 0;
  private lastMoveTime = 0;
  private pinchSpan = 0;
  private titlePanelHeight = 320;

  // Mobile / Android features
  private isTouch = false;
  private gyroSupported = false;
  private gyroEnabled = false;
  private gyroBaseAlpha: number | null = null;
  private gyroBaseBeta: number | null = null;
  private gyroOffsetYaw = 0;
  private gyroOffsetPitch = 0;
  private gyroLastAlpha = 0;
  private gyroLastBeta = 0;
  private gyroHasReading = false;
  private batterySaver = false;
  private isFullscreen = false;
  private wakeLock: WakeLockSentinel | null = null;

  private frameId = 0;
  private lastTime = 0;
  private uiEmitAccum = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    onUI: (snap: UISnapshot) => void,
    onMarks: (marks: MarksFrame) => void
  ) {
    this.container = container;
    this.onUI = onUI;
    this.onMarks = onMarks;

    this.isSoftwareGl = detectSoftwareGl();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmremTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.pmremTex;
    pmrem.dispose();

    const w = Math.max(container.clientWidth, 1);
    const h = Math.max(container.clientHeight, 1);
    this.camera = new THREE.PerspectiveCamera(36, w / h, 0.1, 320);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.barn = new Barn(maxAniso);
    this.creatures = createCreatureLibrary();
    this.world = new World(this.scene, this.creatures, this.isSoftwareGl);

    this.scene.add(this.world.group);
    this.scene.add(this.barn.group);
    this.scene.add(this.raidersGroup);
    this.scene.add(this.fxGroup);

    this.stoneGeo = new THREE.SphereGeometry(0.08, 8, 5);
    this.stoneMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0.86, 0.82, 0.74),
      emissive: new THREE.Color(0.32, 0.28, 0.22),
      roughness: 0.7,
    });
    this.fireGeo = new THREE.SphereGeometry(0.16, 8, 6);
    this.fireMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.52, 0.14) });
    this.ringGeo = new THREE.TorusGeometry(0.965, 0.04, 8, 48);
    this.ringGeo.rotateX(Math.PI / 2);

    this.isTouch =
      window.matchMedia?.('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0;
    this.gyroSupported = typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;
    try {
      this.batterySaver = localStorage.getItem(BATTERY_KEY) === '1';
      if (this.batterySaver) this.applyGraphicsQuality();
    } catch {
      // ignore
    }

    this.loadProgress();
    this.resize();
    this.bindEvents();
    this.goTitle();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTime = performance.now();
    this.scheduleNext();
  }

  setTitlePanelHeight(px: number): void {
    this.titlePanelHeight = px;
  }

  private getUnlocks(forLevelId = this.levelId): UnlocksSnapshot {
    const stars = sumStars(this.progress);
    const lvl = LEVELS.find((l) => l.id === forLevelId);
    return {
      clapper: this.progress.clapperUnlocked || this.progress.maxUnlockedLevel >= 2,
      scarecrow: stars >= 5,
      dog: stars >= 7,
      cat: stars >= 10,
      firebrand: stars >= 12,
      hoi: stars >= 17,
      lamp: !!lvl?.isNightThieves,
      fence: stars >= 20,
      mantra: stars >= 25,
    };
  }

  private scheduleNext(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => {
        if (!this.disposed) this.tick();
      });
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.ALREADY_SIGNALED;
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  // ------------------------------------------------------------------ screens

  private clearEntities(): void {
    for (const p of this.pests) {
      this.raidersGroup.remove(p.group);
      p.dispose();
    }
    this.pests = [];
    for (const s of this.projectiles) {
      this.fxGroup.remove(s.mesh);
    }
    this.projectiles = [];
    this.floats = [];
    this.dog.target = null;
    this.cat.target = null;
  }

  goTitle(): void {
    this.paused = false;
    this.showOptions = false;
    this.showQuitConfirm = false;
    this.card = { ...this.card, visible: false };
    this.screen = 'title';
    this.clearEntities();
    this.barn.reset();
    this.world.setStudio(false);
    this.world.setTime(0, true);
    this.syncWorldDefenses();
    this.turntable = true;
    this.yaw = 0.55;
    this.pitch = 0.16;
    this.zoom = 1.0;
    this.audio.setAmbience('day');
    this.releaseWakeLock();
    this.emitUI();
  }

  goLevels(): void {
    this.paused = false;
    this.showOptions = false;
    this.showQuitConfirm = false;
    this.card = { ...this.card, visible: false };
    this.screen = 'levels';
    this.clearEntities();
    this.world.setStudio(false);
    this.world.setTime(1, false);
    this.turntable = true;
    this.releaseWakeLock();
    this.emitUI();
  }

  startLevel(id: number): void {
    const safeId = Math.max(1, Math.min(LEVELS.length, id));
    if (safeId > this.progress.maxUnlockedLevel) return;
    const cfg = LEVELS[safeId - 1];
    this.audio.unlock();
    this.paused = false;
    this.showOptions = false;
    this.showQuitConfirm = false;
    this.card = { ...this.card, visible: false };
    this.screen = 'play';
    this.playPhase = 'prep';
    this.levelId = safeId;
    this.clearEntities();
    this.barn.reset();
    this.world.setStudio(false);
    this.world.setTime(cfg.timeOfDay, true);
    this.audio.setAmbience(cfg.timeOfDay === 4 ? 'rain' : 'day');
    this.turntable = false;
    this.yaw = 0.25;
    this.pitch = 0.24;
    this.zoom = 1.0;

    this.grain = cfg.barnStartIntegrity ?? 90;
    this.scarecrowHp = cfg.scarecrowStartDamaged ? 30 : 100;
    this.fenceHp = cfg.fenceStartDamaged ? 35 : 100;
    this.barnRepairTimer = 0;
    this.scarecrowRepairTimer = 0;
    this.fenceRepairTimer = 0;

    this.score = 0;
    this.repelled = 0;
    this.streak = 0;
    this.streakTime = 0;
    this.watchTime = 0;
    this.parrotCounter = 0;
    this.dogThiefBitesLeft = Math.ceil((cfg.thief ?? 6) * 0.5);
    this.stonesLeft = cfg.stones;
    this.maxStones = cfg.stones;
    this.activeTool = cfg.isNightThieves ? 'lamp' : 'stone';

    this.clapWait = 0;
    this.fireWait = 0;
    this.hoiWait = 0;
    this.mantraWait = 0;
    this.mantraChargesLeft = cfg.mantraCharges ?? 0;
    this.mantraActiveTime = 0;
    this.mantraTick = 0;
    this.reload = 0;
    this.gameOver = false;
    this.queue = [];
    this.feedingCount = 0;
    this.hintText = cfg.tip;

    this.syncWorldDefenses();
    this.audio.play('drum', -4);
    this.say(`Level ${cfg.id}: ${cfg.name}\nPrepare defenses!`, 2.8);
    this.requestWakeLock();
    this.recenterGyro();
    this.emitUI();
  }

  beginWatch(): void {
    if (this.screen !== 'play' || this.playPhase !== 'prep') return;
    this.audio.unlock();
    const cfg = LEVELS[this.levelId - 1];
    this.playPhase = 'active';
    this.watchTime = 0;
    this.barnRepairTimer = 0;
    this.scarecrowRepairTimer = 0;
    this.fenceRepairTimer = 0;
    this.buildWaveQueue(cfg);
    this.audio.play('drum', -2, 1.08);
    this.say(cfg.isNightThieves ? 'Thieves approach!' : 'Raiders incoming!', 2.0);
    this.emitUI();
  }

  private buildWaveQueue(cfg: (typeof LEVELS)[number]): void {
    this.queue = [];
    const kinds: PestKind[] = [];
    const add = (k: PestKind, n?: number) => {
      for (let i = 0; i < (n ?? 0); i++) kinds.push(k);
    };
    add('bird', cfg.bird);
    add('rat', cfg.rat);
    add('huge_rat', cfg.huge_rat);
    add('monkey', cfg.monkey);
    add('boar', cfg.boar);
    add('thief', cfg.thief);

    for (let i = kinds.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
    }

    kinds.forEach((k, i) => {
      const at = 1.1 + (cfg.span * i) / Math.max(kinds.length, 1) + (Math.random() * 0.6 - 0.3);
      const a = i < 2 ? this.yaw + (Math.random() * 1.6 - 0.8) : Math.random() * TAU;
      this.queue.push({ at: Math.max(at, 0.8), kind: k, angle: a });
    });

    if (cfg.elephant) {
      for (let e = 0; e < cfg.elephant; e++) {
        const at = cfg.span * (0.35 + (0.42 * e) / Math.max(cfg.elephant, 1));
        this.queue.push({ at, kind: 'elephant', angle: this.yaw + (Math.random() * 1.4 - 0.7) });
      }
    }
    this.queue.sort((a, b) => a.at - b.at);
  }

  private spawn(kind: PestKind, angle: number): void {
    let a = angle;
    for (let attempt = 0; attempt < 6; attempt++) {
      let crowded = false;
      for (const other of this.pests) {
        if (other.active() && other.kind === kind && Math.abs(angleDifference(other.angle, a)) < 0.48) {
          crowded = true;
          break;
        }
      }
      if (!crowded) break;
      a += 0.55;
    }

    const pace = 0.92 + this.levelId * 0.04;
    const pest = new Pest(kind, a, this.creatures, pace);
    this.raidersGroup.add(pest.group);
    this.pests.push(pest);

    const unlocks = this.getUnlocks();
    if (kind === 'bird' && unlocks.scarecrow && this.scarecrowHp >= 60) {
      const scare = this.parrotCounter % 2 === 1;
      this.parrotCounter += 1;
      if (scare) {
        pest.scaredByScarecrow = true;
        // Let it fly briefly into view then flee with "Scared!" text
        window.setTimeout(() => {
          if (!this.disposed && pest.active()) {
            pest.flee();
            this.repelled += 1;
            this.score += 5;
            pest.centre(_vA);
            const proj = this.projectToScreen(_vA);
            this.floats.push({ x: proj.x, y: proj.y, text: 'Scared!', age: 0, colour: '#b8f09c' });
          }
        }, 650);
      }
    }

    if (kind === 'elephant') {
      this.audio.play('elephant');
      this.haptic([70, 40, 70]);
      this.say('Wild tusker!', 2.2);
    } else if (kind === 'boar') {
      this.audio.play('boar', -4);
    } else if (kind === 'thief') {
      this.audio.play('thief', -5);
    }
  }

  private finish(failedByEmpty: boolean): void {
    if (this.gameOver) return;
    this.gameOver = true;
    this.playPhase = 'ended';
    this.releaseWakeLock();

    const pct = Math.max(0, Math.round(this.grain));
    const stars = failedByEmpty || pct < 25 ? 0 : pct >= 80 ? 3 : pct >= 50 ? 2 : 1;

    const prevStarsTotal = sumStars(this.progress);
    const prevClapper = this.progress.clapperUnlocked;

    if (stars > this.progress.bestStars[this.levelId - 1]) {
      this.progress.bestStars[this.levelId - 1] = stars;
    }
    if (stars >= 1) {
      if (this.levelId === 1) this.progress.clapperUnlocked = true;
      if (this.levelId < LEVELS.length) {
        this.progress.maxUnlockedLevel = Math.max(this.progress.maxUnlockedLevel, this.levelId + 1);
      }
    }
    const bonus = stars > 0 ? pct * 20 : 0;
    this.score += bonus;
    if (this.score > this.progress.bestScore) this.progress.bestScore = this.score;
    this.saveProgress();

    const newStarsTotal = sumStars(this.progress);
    const newlyUnlocked: string[] = [];
    if (!prevClapper && this.progress.clapperUnlocked) newlyUnlocked.push('👏 Bamboo Clapper');
    for (const item of KNOWLEDGE_BOOK) {
      if (item.starsRequired > 0 && prevStarsTotal < item.starsRequired && newStarsTotal >= item.starsRequired) {
        newlyUnlocked.push(`${item.icon} ${item.name}`);
      }
    }
    if (stars >= 1 && this.levelId === 6) {
      newlyUnlocked.push('🔦 Night Oil Lamp (for Level 7)');
    }

    if (stars >= 1) {
      this.audio.play('star', -1);
      this.haptic([40, 40, 90]);
    } else {
      this.audio.play('elephant', -2, 0.7);
      this.haptic([120, 60, 120]);
    }

    const unlockMsg =
      newlyUnlocked.length > 0 ? `\n\nUnlocked: ${newlyUnlocked.join(', ')}` : '';
    const summary = `Yield saved: ${pct}%\nTotal stars: ${newStarsTotal} / ${LEVELS.length * 3} ★\nScore: ${this.score}${unlockMsg}`;

    if (stars === 0) {
      this.card = {
        visible: true,
        title: 'Harvest Lost',
        body: `Less than 25% of the paddy remained.\n\n${summary}`,
        starsEarned: 0,
        primary: 'Retry Level',
        secondary: 'Levels & Book',
        tertiary: 'Title',
        primaryAction: 'retry',
        secondaryAction: 'levels',
        tertiaryAction: 'title',
      };
    } else if (this.levelId === LEVELS.length) {
      this.card = {
        visible: true,
        title: 'Master Barn Protector!',
        body: `You held the grand harvest siege through all ten levels!\n\n${summary}`,
        starsEarned: stars,
        primary: 'Replay Final',
        secondary: 'Levels & Book',
        tertiary: 'Title',
        primaryAction: 'retry',
        secondaryAction: 'levels',
        tertiaryAction: 'title',
      };
    } else {
      this.card = {
        visible: true,
        title: stars === 3 ? 'Golden Harvest!' : stars === 2 ? 'Granary Defended!' : 'Watch Survived!',
        body: `Level ${this.levelId + 1} is now unlocked.\n\n${summary}`,
        starsEarned: stars,
        primary: 'Next Level',
        secondary: 'Retry Level',
        tertiary: 'Levels & Book',
        primaryAction: 'next',
        secondaryAction: 'retry',
        tertiaryAction: 'levels',
      };
    }
    this.emitUI();
  }

  pause(): void {
    if (this.screen !== 'play' || this.gameOver) return;
    this.paused = true;
    this.releaseWakeLock();
    this.card = {
      visible: true,
      title: 'Resting on the Step',
      body: `Level ${this.levelId}: ${LEVELS[this.levelId - 1].name}\nTap a raider to attack. Drag or tilt to look around.`,
      primary: 'Resume',
      secondary: 'Restart Level',
      tertiary: 'Levels & Book',
      primaryAction: 'resume',
      secondaryAction: 'retry',
      tertiaryAction: 'levels',
    };
    this.emitUI();
  }

  resume(): void {
    this.paused = false;
    this.card = { ...this.card, visible: false };
    this.requestWakeLock();
    this.emitUI();
  }

  say(text: string, seconds = 2.4): void {
    this.bannerText = text;
    this.bannerTimer = seconds + 0.5;
  }

  // ------------------------------------------------------------------ actions

  choose(what: string): void {
    this.audio.unlock();
    if (what.startsWith('level:')) {
      const id = parseInt(what.slice(6), 10);
      if (!isNaN(id)) this.startLevel(id);
      return;
    }
    switch (what) {
      case 'play':
        this.startLevel(this.progress.maxUnlockedLevel);
        break;
      case 'next':
        this.startLevel(Math.min(this.levelId + 1, LEVELS.length));
        break;
      case 'retry':
        this.startLevel(this.levelId);
        break;
      case 'resume':
        this.resume();
        break;
      case 'levels':
        this.goLevels();
        break;
      case 'title':
        this.goTitle();
        break;
      case 'options':
        this.showOptions = !this.showOptions;
        this.emitUI();
        break;
      case 'close_options':
        this.showOptions = false;
        this.emitUI();
        break;
      case 'quit':
        this.showQuitConfirm = true;
        this.emitUI();
        break;
      case 'quit_cancel':
        this.showQuitConfirm = false;
        this.emitUI();
        break;
      case 'quit_confirm':
        this.showQuitConfirm = false;
        this.releaseWakeLock();
        this.say('Thanks for guarding the barn!', 3.0);
        this.card = {
          visible: true,
          title: 'Farewell, Keeper',
          body: 'Your stars and Knowledge Book unlocks are saved safely in this browser.',
          primary: 'Back to Title',
          secondary: 'Levels & Book',
          tertiary: 'Keep Guarding',
          primaryAction: 'title',
          secondaryAction: 'levels',
          tertiaryAction: 'play',
        };
        this.emitUI();
        break;
      case 'reset_progress':
        this.progress = defaultProgress();
        this.saveProgress();
        this.say('Progress reset', 1.5);
        this.emitUI();
        break;
      case 'start_watch':
        this.beginWatch();
        break;
      case 'repair_barn':
        if (this.playPhase === 'prep' && this.grain < 100 && this.barnRepairTimer <= 0) {
          this.barnRepairTimer = COOLDOWNS.repair;
          this.audio.play('repair', -2);
          this.emitUI();
        }
        break;
      case 'repair_scarecrow':
        if (this.playPhase === 'prep' && this.getUnlocks().scarecrow && this.scarecrowHp < 100 && this.scarecrowRepairTimer <= 0) {
          this.scarecrowRepairTimer = COOLDOWNS.repair;
          this.audio.play('repair', -2, 1.15);
          this.emitUI();
        }
        break;
      case 'repair_fence':
        if (
          this.screen === 'play' &&
          !this.gameOver &&
          this.getUnlocks().fence &&
          this.fenceHp < 100 &&
          this.fenceRepairTimer <= 0
        ) {
          this.fenceRepairTimer = COOLDOWNS.repair;
          this.audio.play('repair', -2, 0.9);
          this.emitUI();
        }
        break;
      case 'tool:stone':
        if (!LEVELS[this.levelId - 1].isNightThieves) {
          this.activeTool = 'stone';
          this.emitUI();
        }
        break;
      case 'tool:firebrand':
        if (this.getUnlocks().firebrand && !LEVELS[this.levelId - 1].isNightThieves && this.fireWait <= 0) {
          this.activeTool = 'firebrand';
          this.say('Tap a raider to hurl the Firebrand!', 1.5);
          this.emitUI();
        }
        break;
      case 'tool:lamp':
        if (LEVELS[this.levelId - 1].isNightThieves) {
          this.activeTool = 'lamp';
          this.emitUI();
        }
        break;
      case 'clap':
        this.clap();
        break;
      case 'hoi':
        this.shoutHoi();
        break;
      case 'mantra':
        this.castMantra();
        break;
      case 'pause':
        this.pause();
        break;
      case 'mute':
        this.audio.toggleMute();
        this.emitUI();
        break;
      case 'gyro':
        this.toggleGyro();
        break;
      case 'recenter':
        this.recenterGyro();
        this.say('View recentered', 1.0);
        this.emitUI();
        break;
      case 'battery':
        this.batterySaver = !this.batterySaver;
        this.applyGraphicsQuality();
        try {
          localStorage.setItem(BATTERY_KEY, this.batterySaver ? '1' : '0');
        } catch {
          // ignore
        }
        this.emitUI();
        break;
      case 'fullscreen':
        this.toggleFullscreen();
        break;
      case 'card_a':
        this.choose(this.card.primaryAction || 'resume');
        break;
      case 'card_b':
        this.choose(this.card.secondaryAction || 'levels');
        break;
      case 'card_c':
        this.choose(this.card.tertiaryAction || 'title');
        break;
    }
  }

  private spawnShockRing(colorHex: number, maxScale: number, duration = 0.6): void {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex),
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.ringGeo, mat);
    ring.position.y = 0.35;
    this.fxGroup.add(ring);
    this.shockRings.push({ mesh: ring, mat, age: 0, duration, maxScale });
  }

  clap(): void {
    if (this.screen !== 'play' || this.playPhase !== 'active' || this.gameOver || this.paused) return;
    if (!this.getUnlocks().clapper || LEVELS[this.levelId - 1].isNightThieves || this.clapWait > 0) return;

    this.clapWait = COOLDOWNS.clapper;
    this.audio.play('clapper', 2);
    this.haptic([35, 30, 55]);
    this.barn.shake = Math.max(this.barn.shake, 0.25);
    this.spawnShockRing(0xf0b843, 7.5);

    let scared = 0;
    let ignoredTough = 0;
    for (const p of this.pests) {
      if (!p.active()) continue;
      const d = Math.hypot(p.group.position.x, p.group.position.z);
      if (d > 6.8) continue;
      if (p.kind === 'bird' || p.kind === 'rat' || p.kind === 'huge_rat') {
        p.flee();
        this.reward(p);
        scared++;
      } else {
        ignoredTough++;
      }
    }
    if (scared === 0 && ignoredTough > 0) {
      this.say('Clapper only scares parrots & rats!', 1.5);
    }
    this.emitUI();
  }

  shoutHoi(): void {
    if (this.screen !== 'play' || this.playPhase !== 'active' || this.gameOver || this.paused) return;
    if (!this.getUnlocks().hoi || this.hoiWait > 0) return;

    this.hoiWait = COOLDOWNS.hoi;
    this.audio.play('hoi', 2);
    this.haptic([60, 30, 60]);
    this.barn.shake = Math.max(this.barn.shake, 0.35);
    this.spawnShockRing(0xff6b35, 9.5);
    this.say('HOI!!', 1.1);

    for (const p of this.pests) {
      if (!p.active()) continue;
      const d = Math.hypot(p.group.position.x, p.group.position.z);
      if (d > 10.0) continue;
      if (p.kind === 'bird' || p.kind === 'rat' || p.kind === 'huge_rat' || p.kind === 'monkey') {
        p.flee();
        this.reward(p);
      } else if (p.kind === 'thief') {
        p.pushBack(2.6);
        if (p.hit(2)) this.reward(p);
      } else if (p.kind === 'boar') {
        p.pushBack(3.2);
        if (p.hit(2)) this.reward(p);
      } else if (p.kind === 'elephant') {
        p.pushBack(3.8);
        if (p.hit(1.5)) this.reward(p);
      }
    }
    this.emitUI();
  }

  castMantra(): void {
    if (this.screen !== 'play' || this.playPhase !== 'active' || this.gameOver || this.paused) return;
    const isL7 = !!LEVELS[this.levelId - 1].isNightThieves;
    if (isL7) {
      if (this.mantraChargesLeft <= 0 || this.mantraActiveTime > 0) return;
      this.mantraChargesLeft -= 1;
    } else {
      if (!this.getUnlocks().mantra || this.mantraWait > 0) return;
      this.mantraWait = COOLDOWNS.mantra;
    }

    this.mantraActiveTime = 8.0;
    this.mantraTick = 0;
    this.audio.play('mantra', 1);
    this.haptic([50, 50, 90]);
    this.spawnShockRing(0x7beeff, 9.0, 1.0);
    this.say('Spirit Mantra Active!', 2.0);
    this.emitUI();
  }

  private reward(p: Pest, label?: string): void {
    this.streak = this.streakTime > 0 ? this.streak + 1 : 1;
    this.streakTime = 2.2;
    const mult = Math.min(1 + Math.floor((this.streak - 1) / 3), 4);
    const gain = p.points * mult;
    this.score += gain;
    this.repelled += 1;
    p.centre(_vA);
    const proj = this.projectToScreen(_vA);
    this.floats.push({
      x: proj.x,
      y: proj.y,
      text: label ?? `+${gain}${mult > 1 ? ` x${mult}` : ''}`,
      age: 0,
      colour: COLORS.gold,
    });
  }

  private hiddenByBarn(target: THREE.Vector3): boolean {
    const eye = this.camera.position;
    const len = eye.distanceTo(target);
    const near = Math.max(len - 7.0, 0);
    for (let d = near; d < len - 0.28; d += 0.1) {
      _vB.lerpVectors(eye, target, d / len);
      const r = Math.hypot(_vB.x, _vB.z);
      if (_vB.y > 0.5 && _vB.y < 0.78 && Math.abs(_vB.x) < 1.05 && Math.abs(_vB.z) < 0.9) return true;
      if (r < siloRadius(_vB.y) - 0.04) return true;
      if (_vB.y > 3.55 && _vB.y < 5.3 && r < (1.5 * (5.3 - _vB.y)) / 1.75) return true;
    }
    return false;
  }

  private projectToScreen(worldPos: THREE.Vector3): { x: number; y: number; behind: boolean } {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    _vC.copy(worldPos).project(this.camera);
    const behind = _vC.z > 1 || _vC.z < -1;
    return {
      x: (_vC.x * 0.5 + 0.5) * w,
      y: (-_vC.y * 0.5 + 0.5) * h,
      behind,
    };
  }

  private screenRadius(p: Pest): number {
    p.centre(_vA);
    const cProj = this.projectToScreen(_vA);
    _vRight.set(1, 0, 0).applyQuaternion(this.camera.quaternion).multiplyScalar(p.radius);
    _vB.copy(_vA).add(_vRight);
    const eProj = this.projectToScreen(_vB);
    return Math.max(Math.hypot(eProj.x - cProj.x, eProj.y - cProj.y), this.isTouch ? 50 : 42);
  }

  private attackAt(screenX: number, screenY: number): void {
    this.audio.unlock();
    if (this.screen !== 'play' || this.playPhase !== 'active' || this.gameOver || this.paused || this.reload > 0) return;

    const cfg = LEVELS[this.levelId - 1];
    let target: Pest | null = null;
    let closest = 1e9;
    const hitTolerance = this.isTouch ? 1.4 : 1.18;
    for (const p of this.pests) {
      if (!p.active()) continue;
      p.centre(_vA);
      const proj = this.projectToScreen(_vA);
      if (proj.behind) continue;
      const d = Math.hypot(proj.x - screenX, proj.y - screenY) / this.screenRadius(p);
      if (d < hitTolerance && d < closest && !this.hiddenByBarn(_vA)) {
        closest = d;
        target = p;
      }
    }

    const from = new THREE.Vector3(0.7, -1.5, -3.0)
      .applyQuaternion(this.camera.quaternion)
      .add(this.camera.position);

    // Night Oil Lamp (Level 7 exclusive)
    if (cfg.isNightThieves) {
      this.reload = 0.28;
      let goal: THREE.Vector3;
      if (target) {
        goal = target.centre(new THREE.Vector3());
      } else {
        const w = this.container.clientWidth;
        const h = this.container.clientHeight;
        _rayOrigin.set((screenX / w) * 2 - 1, -(screenY / h) * 2 + 1, -1).unproject(this.camera);
        _rayDir.copy(_rayOrigin).sub(this.camera.position).normalize();
        goal = this.camera.position.clone().addScaledVector(_rayDir, this.distance);
      }
      this.world.flashLampBeam(from, goal);
      this.audio.play('lamp', -2);
      if (target && target.kind === 'thief' && target.active()) {
        this.haptic(24);
        if (target.dazzle()) {
          this.reward(target, 'Dazzled!');
        } else {
          const proj = this.projectToScreen(goal);
          this.floats.push({ x: proj.x, y: proj.y, text: 'Blinded!', age: 0, colour: '#ffe37a' });
        }
      }
      return;
    }

    // Firebrand Stick throw
    if (this.activeTool === 'firebrand') {
      if (this.fireWait > 0) return;
      this.fireWait = COOLDOWNS.firebrand;
      this.activeTool = 'stone';
      this.reload = 0.35;
      const goal = target ? target.centre(new THREE.Vector3()) : this.rayGroundGoal(screenX, screenY);
      const fireMesh = new THREE.Mesh(this.fireGeo, this.fireMat);
      fireMesh.position.copy(from);
      this.fxGroup.add(fireMesh);
      this.audio.play('firebrand', 1);
      this.haptic([30, 20, 40]);
      this.projectiles.push({ mesh: fireMesh, from, goal, target, age: 0, duration: 0.22, isFire: true });
      this.emitUI();
      return;
    }

    // Sling Stone (limited ammo)
    if (this.stonesLeft <= 0) {
      this.say('Out of stones! Use skills or allies!', 1.5);
      return;
    }
    this.stonesLeft -= 1;
    this.reload = 0.18;
    const goal = target ? target.centre(new THREE.Vector3()) : this.rayGroundGoal(screenX, screenY);
    const stone = new THREE.Mesh(this.stoneGeo, this.stoneMat);
    stone.position.copy(from);
    this.fxGroup.add(stone);
    this.audio.play('sling', -6, 0.9 + Math.random() * 0.25);
    this.haptic(10);
    this.projectiles.push({ mesh: stone, from, goal, target, age: 0, duration: 0.16, isFire: false });
    this.emitUI();
  }

  private rayGroundGoal(screenX: number, screenY: number): THREE.Vector3 {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    _rayOrigin.set((screenX / w) * 2 - 1, -(screenY / h) * 2 + 1, -1).unproject(this.camera);
    _rayDir.copy(_rayOrigin).sub(this.camera.position).normalize();
    _rayOrigin.copy(this.camera.position);

    const goal = _rayOrigin.clone().addScaledVector(_rayDir, this.distance);
    for (let d = this.distance - 3; d < this.distance + 6; d += 0.15) {
      _vB.copy(_rayOrigin).addScaledVector(_rayDir, d);
      if (_vB.y < 0 || Math.hypot(_vB.x, _vB.z) < siloRadius(_vB.y)) {
        goal.copy(_vB);
        break;
      }
    }
    return goal;
  }

  private impact(where: THREE.Vector3, target: Pest | null, isFire: boolean): void {
    const count = isFire ? 26 : 14;
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = where.x;
      pos[i * 3 + 1] = where.y;
      pos[i * 3 + 2] = where.z;
      const spd = (isFire ? 2.4 : 1.0) + Math.random() * (isFire ? 2.8 : 2.0);
      const th = Math.random() * TAU;
      const ph = Math.acos(2 * Math.random() - 1);
      vel[i * 3] = Math.sin(ph) * Math.cos(th) * spd;
      vel[i * 3 + 1] = Math.cos(ph) * spd;
      vel[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * spd;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: isFire ? new THREE.Color(1.0, 0.44, 0.1) : target ? new THREE.Color(1.0, 0.86, 0.45) : new THREE.Color(0.72, 0.42, 0.26),
      size: isFire ? 0.24 : 0.14,
      sizeAttenuation: true,
    });
    const points = new THREE.Points(geo, mat);
    this.fxGroup.add(points);
    this.puffs.push({ points, vel, age: 0, life: isFire ? 0.65 : 0.45 });

    if (isFire) {
      this.audio.play('thud', -1, 0.7);
      // Hit primary target + splash burn 5–6 nearby animals within 3.8m
      const hitList: { pest: Pest; dist: number }[] = [];
      for (const p of this.pests) {
        if (!p.active()) continue;
        p.centre(_vA);
        const dist = _vA.distanceTo(where);
        if (dist <= 3.8 || p === target) hitList.push({ pest: p, dist });
      }
      hitList.sort((a, b) => a.dist - b.dist);
      const victims = hitList.slice(0, 6);
      for (const v of victims) {
        if (v.pest.ignite()) {
          this.reward(v.pest, 'BURNED!');
        } else {
          const proj = this.projectToScreen(v.pest.centre(_vA));
          this.floats.push({ x: proj.x, y: proj.y, text: 'BURN!', age: 0, colour: '#ff8a3d' });
        }
      }
      return;
    }

    if (target && target.active()) {
      this.audio.play('thud', -3, 1.5);
      this.audio.play(target.sound, -5, 0.92 + Math.random() * 0.18);
      if (target.hit(1)) {
        this.haptic(28);
        this.reward(target);
      } else {
        this.haptic(16);
        const proj = this.projectToScreen(where);
        this.floats.push({ x: proj.x, y: proj.y, text: `${Math.ceil(target.hp)} HP`, age: 0, colour: COLORS.ink });
      }
    } else {
      this.audio.play('thud', -8);
    }
  }

  // ------------------------------------------------------------------ loop

  private syncWorldDefenses(): void {
    const unlocks = this.getUnlocks();
    const onField = this.screen === 'play' || this.screen === 'title' || this.screen === 'levels';
    this.world.setDefenses({
      scarecrowVisible: onField && unlocks.scarecrow,
      scarecrowHp: this.scarecrowHp,
      fenceVisible: onField && unlocks.fence,
      fenceHp: this.fenceHp,
      dogVisible: onField && unlocks.dog,
      catVisible: onField && unlocks.cat,
      mantraActive: this.screen === 'play' && this.mantraActiveTime > 0,
    });
  }

  private tick(): void {
    const now = performance.now();
    const delta = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    if (!this.paused) {
      let turn = 0;
      let lift = 0;
      if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) turn -= 1;
      if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) turn += 1;
      if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) lift += 1;
      if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) lift -= 1;
      if (turn !== 0 || lift !== 0) {
        this.turntable = false;
        this.yaw += turn * 2.2 * delta;
        this.pitch = THREE.MathUtils.clamp(this.pitch + lift * 1.0 * delta, -0.12, 0.62);
      }
      if (this.turntable) this.yaw += delta * 0.24;
      if (!this.pressing) {
        this.yaw += this.yawSpeed * delta;
        this.yawSpeed *= Math.exp(-6 * delta);
      }
    }

    this.barn.update(delta);
    this.world.update(delta);
    this.placeCamera(delta);
    this.updateFX(delta);

    if (this.screen === 'play' && !this.paused && !this.showOptions && !this.showQuitConfirm) {
      this.updateRepairs(delta);
      if (this.playPhase === 'active') {
        this.gameStep(delta);
      } else {
        this.onMarks({ rings: [], arrows: [], floats: [], dots: [], radar: false, pulse: 0 });
      }
    } else {
      this.onMarks({ rings: [], arrows: [], floats: [], dots: [], radar: false, pulse: 0 });
    }

    this.syncWorldDefenses();
    this.renderer.render(this.scene, this.camera);

    this.uiEmitAccum += delta;
    if (this.uiEmitAccum >= 0.06) {
      this.uiEmitAccum = 0;
      this.emitUI();
    }

    this.scheduleNext();
  }

  private updateRepairs(delta: number): void {
    if (this.barnRepairTimer > 0) {
      this.barnRepairTimer = Math.max(0, this.barnRepairTimer - delta);
      if (this.barnRepairTimer === 0) {
        this.grain = 100;
        this.say('Barn repaired!', 1.4);
      }
    }
    if (this.scarecrowRepairTimer > 0) {
      this.scarecrowRepairTimer = Math.max(0, this.scarecrowRepairTimer - delta);
      if (this.scarecrowRepairTimer === 0) {
        this.scarecrowHp = 100;
        this.say('Scarecrow ready! (50% parrot repel)', 1.7);
      }
    }
    if (this.fenceRepairTimer > 0) {
      this.fenceRepairTimer = Math.max(0, this.fenceRepairTimer - delta);
      if (this.fenceRepairTimer === 0) {
        this.fenceHp = 100;
        this.say('Timber Fence repaired!', 1.5);
      }
    }
  }

  private placeCamera(delta: number): void {
    const w = Math.max(this.container.clientWidth, 1);
    const h = Math.max(this.container.clientHeight, 1);
    const aspect = w / h;
    const tall = aspect < 1.0;
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) * 0.5);

    let needX = 4.2;
    let needY = 6.9;
    let freeX = 1.0;
    let freeY = 1.0;
    let shiftX = 0;
    let shiftY = 0;
    const targetY = 2.4;

    if (this.screen === 'title') {
      if (tall) {
        const panelFrac = this.titlePanelHeight / h;
        freeY = Math.max(1.0 - panelFrac - 0.04, 0.3);
        shiftY = (1.0 - freeY) * 0.5;
      } else {
        freeX = 0.56;
        shiftX = 0.2;
      }
    } else if (this.screen === 'levels') {
      needX = 6.5;
      needY = 7.4;
    } else {
      needX = tall ? 4.8 : 7.4;
      needY = tall ? 7.6 : 7.0;
    }

    const wanted = Math.max(needY / (freeY * 2 * tanHalf), needX / (freeX * 2 * tanHalf * aspect)) * this.zoom;
    this.distance = THREE.MathUtils.lerp(this.distance, wanted, 1 - Math.exp(-8 * delta));

    const totalYaw = this.yaw + (this.gyroEnabled ? this.gyroOffsetYaw : 0);
    const totalPitch = THREE.MathUtils.clamp(
      this.pitch + (this.gyroEnabled ? this.gyroOffsetPitch : 0),
      -0.12,
      0.62
    );
    const ox = Math.sin(totalYaw) * Math.cos(totalPitch) * this.distance;
    const oy = Math.sin(totalPitch) * this.distance;
    const oz = Math.cos(totalYaw) * Math.cos(totalPitch) * this.distance;

    this.camera.position.set(ox, Math.max(targetY + oy, 0.4), oz);
    this.camera.lookAt(0, targetY, 0);

    if (shiftX !== 0 || shiftY !== 0) {
      this.camera.setViewOffset(w, h, -shiftX * w, shiftY * h, w, h);
    } else {
      this.camera.clearViewOffset();
    }
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  private updateFX(delta: number): void {
    if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - delta);

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const s = this.projectiles[i];
      s.age += delta;
      const k = Math.min(s.age / s.duration, 1);
      if (s.target && !s.target.removed) s.target.centre(_vA);
      else _vA.copy(s.goal);
      s.mesh.position.lerpVectors(s.from, _vA, k);
      s.mesh.position.y += Math.sin(k * Math.PI) * (s.isFire ? 1.1 : 0.6);
      if (k >= 1) {
        this.impact(s.mesh.position.clone(), s.target, s.isFire);
        this.fxGroup.remove(s.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const pf = this.puffs[i];
      pf.age += delta;
      const posAttr = pf.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      for (let j = 0; j < pf.vel.length; j += 3) {
        pf.vel[j + 1] -= 7.0 * delta;
        arr[j] += pf.vel[j] * delta;
        arr[j + 1] += pf.vel[j + 1] * delta;
        arr[j + 2] += pf.vel[j + 2] * delta;
      }
      posAttr.needsUpdate = true;
      (pf.points.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - pf.age / pf.life);
      if (pf.age >= pf.life) {
        this.fxGroup.remove(pf.points);
        pf.points.geometry.dispose();
        (pf.points.material as THREE.Material).dispose();
        this.puffs.splice(i, 1);
      }
    }

    for (let i = this.shockRings.length - 1; i >= 0; i--) {
      const cr = this.shockRings[i];
      cr.age += delta;
      const k = Math.min(cr.age / cr.duration, 1);
      const ease = 1 - (1 - k) * (1 - k);
      cr.mesh.scale.set(1 + ease * cr.maxScale, 1 + ease, 1 + ease * cr.maxScale);
      cr.mat.opacity = (1 - k) * 0.9;
      if (k >= 1) {
        this.fxGroup.remove(cr.mesh);
        cr.mat.dispose();
        this.shockRings.splice(i, 1);
      }
    }
  }

  private updateAllies(delta: number): void {
    const unlocks = this.getUnlocks();
    const isL7 = !!LEVELS[this.levelId - 1].isNightThieves;

    // Guard Dog: kills monkeys 1-by-1, and bites some night thieves in Level 7
    if (unlocks.dog) {
      this.dog.animTime += delta;
      this.dog.cooldown = Math.max(0, this.dog.cooldown - delta);
      if (this.dog.target && (!this.dog.target.active() || this.dog.target.removed)) {
        this.dog.target = null;
      }
      if (!this.dog.target && this.dog.cooldown <= 0) {
        const candidate = this.pests.find(
          (p) =>
            p.active() &&
            !p.targetedByAlly &&
            (p.kind === 'monkey' || (isL7 && p.kind === 'thief' && this.dogThiefBitesLeft > 0))
        );
        if (candidate) {
          this.dog.target = candidate;
          candidate.targetedByAlly = true;
        }
      }
      const dg = this.world.dogGroup;
      if (this.dog.target) {
        const tPos = this.dog.target.group.position;
        _vA.set(tPos.x - dg.position.x, 0, tPos.z - dg.position.z);
        const dist = _vA.length();
        if (dist > 0.65) {
          _vA.normalize();
          dg.position.addScaledVector(_vA, 3.6 * delta);
          dg.rotation.y = Math.atan2(_vA.x, _vA.z);
        } else {
          this.audio.play('dog', -2);
          if (this.dog.target.kind === 'thief') {
            this.dogThiefBitesLeft = Math.max(0, this.dogThiefBitesLeft - 1);
            this.dog.target.pushBack(2.0);
            if (this.dog.target.hit(3)) this.reward(this.dog.target, 'Dog Bite!');
          } else {
            this.dog.target.flee();
            this.reward(this.dog.target, 'Dog!');
          }
          this.dog.target = null;
          this.dog.cooldown = 3.2;
        }
      } else {
        this.dog.patrolAngle += delta * 0.55;
        const px = Math.sin(this.dog.patrolAngle) * 2.9;
        const pz = Math.cos(this.dog.patrolAngle) * 2.9;
        _vA.set(px - dg.position.x, 0, pz - dg.position.z);
        if (_vA.length() > 0.1) {
          _vA.normalize();
          dg.position.addScaledVector(_vA, 1.5 * delta);
          dg.rotation.y = Math.atan2(_vA.x, _vA.z);
        }
      }
      this.animateAlly(dg, this.dog.animTime, this.dog.target ? 12 : 6);
    }

    // Barn Cat: catches rats & huge rats 1-by-1
    if (unlocks.cat && !isL7) {
      this.cat.animTime += delta;
      this.cat.cooldown = Math.max(0, this.cat.cooldown - delta);
      if (this.cat.target && (!this.cat.target.active() || this.cat.target.removed)) {
        this.cat.target = null;
      }
      if (!this.cat.target && this.cat.cooldown <= 0) {
        const candidate = this.pests.find(
          (p) => p.active() && !p.targetedByAlly && (p.kind === 'rat' || p.kind === 'huge_rat')
        );
        if (candidate) {
          this.cat.target = candidate;
          candidate.targetedByAlly = true;
        }
      }
      const cg = this.world.catGroup;
      if (this.cat.target) {
        const tPos = this.cat.target.group.position;
        _vA.set(tPos.x - cg.position.x, 0, tPos.z - cg.position.z);
        const dist = _vA.length();
        if (dist > 0.5) {
          _vA.normalize();
          cg.position.addScaledVector(_vA, 4.0 * delta);
          cg.rotation.y = Math.atan2(_vA.x, _vA.z);
        } else {
          this.audio.play('cat', -3);
          this.cat.target.flee();
          this.reward(this.cat.target, 'Cat!');
          this.cat.target = null;
          this.cat.cooldown = 3.0;
        }
      } else {
        this.cat.patrolAngle -= delta * 0.65;
        const px = Math.sin(this.cat.patrolAngle) * 2.15;
        const pz = Math.cos(this.cat.patrolAngle) * 2.15;
        _vA.set(px - cg.position.x, 0, pz - cg.position.z);
        if (_vA.length() > 0.1) {
          _vA.normalize();
          cg.position.addScaledVector(_vA, 1.4 * delta);
          cg.rotation.y = Math.atan2(_vA.x, _vA.z);
        }
      }
      this.animateAlly(cg, this.cat.animTime, this.cat.target ? 14 : 7);
    }
  }

  private animateAlly(g: THREE.Group, t: number, rate: number): void {
    const swing = Math.sin(t * rate) * 0.55;
    for (const c of g.children) {
      if (c.name === 'LegFL' || c.name === 'LegBR') c.rotation.x = swing;
      else if (c.name === 'LegFR' || c.name === 'LegBL') c.rotation.x = -swing;
      else if (c.name === 'Tail') c.rotation.y = Math.sin(t * 7) * 0.35;
    }
  }

  private gameStep(delta: number): void {
    this.pulse += delta;
    this.reload = Math.max(this.reload - delta, 0);
    this.clapWait = Math.max(this.clapWait - delta, 0);
    this.fireWait = Math.max(this.fireWait - delta, 0);
    this.hoiWait = Math.max(this.hoiWait - delta, 0);
    this.mantraWait = Math.max(this.mantraWait - delta, 0);
    this.streakTime = Math.max(this.streakTime - delta, 0);

    if (this.mantraActiveTime > 0) {
      this.mantraActiveTime = Math.max(0, this.mantraActiveTime - delta);
      this.mantraTick += delta;
      if (this.mantraTick >= 0.45) {
        this.mantraTick = 0;
        for (const p of this.pests) {
          if (!p.active()) continue;
          const d = Math.hypot(p.group.position.x, p.group.position.z);
          if (d < 7.2) {
            p.flee();
            this.reward(p, 'Spooked!');
          }
        }
      }
    }

    if (!this.gameOver) {
      this.watchTime += delta;
      while (this.queue.length > 0 && this.queue[0].at <= this.watchTime) {
        const next = this.queue.shift()!;
        this.spawn(next.kind, next.angle);
      }
      this.updateAllies(delta);
    }

    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    let live = 0;
    let feeding = 0;
    let leftMarks = 0;
    let rightMarks = 0;
    const rings: MarksFrame['rings'] = [];
    const arrows: MarksFrame['arrows'] = [];
    const dots: MarksFrame['dots'] = [];

    const totalYaw = this.yaw + (this.gyroEnabled ? this.gyroOffsetYaw : 0);
    const cosY = Math.cos(totalYaw);
    const sinY = Math.sin(totalYaw);
    const fenceIntact = this.getUnlocks().fence && this.fenceHp > 0;

    for (let i = this.pests.length - 1; i >= 0; i--) {
      const p = this.pests[i];
      const fDmg = p.update(delta, fenceIntact);
      if (fDmg > 0 && this.fenceHp > 0) {
        this.fenceHp = Math.max(0, this.fenceHp - fDmg);
        this.audio.play('thud', -2, 0.75);
        this.barn.shake = Math.max(this.barn.shake, 0.2);
        if (this.fenceHp === 0) {
          this.audio.play('fenceBreak', 1);
          this.say('Fence broken! Repair it (2s)!', 2.0);
        }
      }

      if (p.removed) {
        this.raidersGroup.remove(p.group);
        p.dispose();
        this.pests.splice(i, 1);
        continue;
      }
      if (!p.active() || this.gameOver) continue;
      live++;
      const eating = p.state === PestState.FEED;
      if (eating) {
        feeding++;
        this.grain -= p.drain * delta;
        if (p.kind === 'elephant' || p.kind === 'boar') this.barn.shake = 0.35;
      }

      p.centre(_vA);
      const rx = _vA.x * cosY - _vA.z * sinY;
      const rz = _vA.x * sinY + _vA.z * cosY;
      const flatLen = Math.hypot(rx, rz) || 1;
      const reach = Math.min(flatLen * 9.0 + 12.0, 66.0);
      const colour =
        p.burnTimer > 0
          ? '#ff7a22'
          : p.dazzleTimer > 0
            ? '#fff18a'
            : eating
              ? '#ff5a36'
              : p.state === PestState.ATTACK_FENCE
                ? '#ffae42'
                : '#ffe08a';

      dots.push({
        x: (rx / flatLen) * reach,
        y: (rz / flatLen) * reach,
        size: p.kind === 'elephant' ? 9 : p.kind === 'boar' || p.kind === 'thief' ? 6.5 : 5,
        colour,
      });

      const proj = this.projectToScreen(_vA);
      const inside = !proj.behind && proj.x >= 24 && proj.x <= w - 24 && proj.y >= 24 && proj.y <= h - 24;
      if (this.hiddenByBarn(_vA) || !inside) {
        if (eating || p.kind === 'elephant' || p.kind === 'thief' || !inside) {
          const side = rx > 0 ? 1 : -1;
          const n = side > 0 ? rightMarks++ : leftMarks++;
          if (n < 4) arrows.push({ x: side > 0 ? w - 44 : 44, y: h * 0.42 + n * 54, side });
        }
      } else {
        const label =
          p.burnTimer > 0
            ? 'BURN'
            : p.dazzleTimer > 0
              ? 'DAZZLED'
              : p.state === PestState.ATTACK_FENCE
                ? 'RAMMING!'
                : undefined;
        rings.push({
          x: proj.x,
          y: proj.y,
          size: this.screenRadius(p) * 0.82,
          colour,
          hp: Math.ceil(p.hp),
          label,
        });
      }
    }

    for (const f of this.floats) f.age += delta;
    this.floats = this.floats.filter((f) => f.age < 0.95);

    this.onMarks({
      rings,
      arrows,
      floats: this.floats,
      dots,
      radar: !this.gameOver,
      pulse: this.pulse,
    });

    if (!this.gameOver) {
      if (this.grain <= 0) {
        this.grain = 0;
        this.finish(true);
      } else if (this.queue.length === 0 && live === 0) {
        this.finish(false);
      }
    }
    this.feedingCount = feeding;
  }

  private emitUI(): void {
    const cfg = LEVELS[this.levelId - 1];
    const bannerAlpha = this.bannerTimer <= 0 ? 0 : this.bannerTimer > 0.5 ? 1 : this.bannerTimer / 0.5;
    const livePests = this.pests.filter((p) => p.active()).length;
    this.onUI({
      screen: this.screen,
      playPhase: this.playPhase,
      levelId: this.levelId,
      levelName: cfg.name,
      isNightThieves: !!cfg.isNightThieves,
      grain: this.grain,
      grainLabel: `Yield ${Math.ceil(this.grain)}%${this.feedingCount > 0 ? ` · ${this.feedingCount} raiding!` : ''}`,
      score: this.score,
      scoreLabel: `Score ${this.score}`,
      stonesLeft: this.stonesLeft,
      maxStones: this.maxStones,
      activeTool: this.activeTool,
      clapWait: this.clapWait,
      fireWait: this.fireWait,
      hoiWait: this.hoiWait,
      mantraWait: this.mantraWait,
      mantraChargesLeft: this.mantraChargesLeft,
      mantraActiveTime: this.mantraActiveTime,
      scarecrowActive: this.getUnlocks().scarecrow && this.scarecrowHp >= 60,
      scarecrowHp: this.scarecrowHp,
      fenceHp: this.fenceHp,
      fenceRepairing: this.fenceRepairTimer > 0,
      fenceRepairProgress: this.fenceRepairTimer > 0 ? 1 - this.fenceRepairTimer / COOLDOWNS.repair : 0,
      barnRepairing: this.barnRepairTimer > 0,
      barnRepairProgress: this.barnRepairTimer > 0 ? 1 - this.barnRepairTimer / COOLDOWNS.repair : 0,
      scarecrowRepairing: this.scarecrowRepairTimer > 0,
      scarecrowRepairProgress: this.scarecrowRepairTimer > 0 ? 1 - this.scarecrowRepairTimer / COOLDOWNS.repair : 0,
      unlocks: this.getUnlocks(),
      progress: {
        bestStars: [...this.progress.bestStars],
        bestScore: this.progress.bestScore,
        maxUnlockedLevel: this.progress.maxUnlockedLevel,
        clapperUnlocked: this.progress.clapperUnlocked,
      },
      totalStars: sumStars(this.progress),
      enemiesRemaining: this.queue.length + livePests,
      bannerText: this.bannerText,
      bannerAlpha,
      hintText: this.hintText,
      card: this.card,
      muted: this.audio.muted,
      isTouch: this.isTouch,
      gyroSupported: this.gyroSupported,
      gyroEnabled: this.gyroEnabled,
      batterySaver: this.batterySaver,
      isFullscreen: this.isFullscreen,
      showOptions: this.showOptions,
      showQuitConfirm: this.showQuitConfirm,
    });
  }

  // ------------------------------------------------------------------ input

  private onKeyDown = (e: KeyboardEvent) => {
    this.keys.add(e.code);
    if (e.repeat) return;
    if (e.code === 'Space' && this.screen === 'play' && this.playPhase === 'active' && !this.gameOver && !this.paused) {
      e.preventDefault();
      if (this.getUnlocks().hoi && this.hoiWait <= 0) this.shoutHoi();
      else this.clap();
    } else if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.showOptions) {
        this.showOptions = false;
        this.emitUI();
      } else if (this.showQuitConfirm) {
        this.showQuitConfirm = false;
        this.emitUI();
      } else if (this.screen === 'play' && !this.gameOver) {
        if (this.paused) this.resume();
        else this.pause();
      } else if (this.screen === 'levels') {
        this.goTitle();
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent) => {
    this.audio.unlock();
    const el = this.renderer.domElement;
    if (e.target !== el) return;
    el.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size >= 2) {
      this.dragged = true;
      this.pinchSpan = 0;
      return;
    }
    if (this.paused || this.showOptions || this.showQuitConfirm || (this.gameOver && this.screen === 'play')) return;
    this.pressing = true;
    this.dragged = false;
    this.pressX = e.clientX;
    this.pressY = e.clientY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.lastVelX = 0;
    this.lastMoveTime = performance.now();
    this.yawSpeed = 0;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size >= 2) {
      const pts = Array.from(this.pointers.values());
      const span = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (this.pinchSpan > 0 && span > 0) {
        this.zoom = THREE.MathUtils.clamp((this.zoom * this.pinchSpan) / span, 0.48, 1.5);
      }
      this.pinchSpan = span;
      this.dragged = true;
      return;
    }
    if (!this.pressing) return;
    const dx = e.clientX - this.lastX;
    const dy = e.clientY - this.lastY;
    const now = performance.now();
    const dt = Math.max((now - this.lastMoveTime) / 1000, 0.008);
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.lastMoveTime = now;

    const dragThreshold = this.isTouch ? 12 : 16;
    if (!this.dragged && Math.hypot(e.clientX - this.pressX, e.clientY - this.pressY) > dragThreshold) {
      this.dragged = true;
      this.turntable = false;
    }
    if (this.dragged) {
      this.yaw -= dx * 0.0085;
      this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.005, -0.12, 0.62);
      this.lastVelX = dx / dt;
      this.yawSpeed = THREE.MathUtils.clamp(-this.lastVelX * 0.004, -3.0, 3.0);
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinchSpan = 0;
    if (!this.pressing) return;
    this.pressing = false;
    if (!this.dragged && !this.paused && !this.showOptions && !this.showQuitConfirm && !(this.gameOver && this.screen === 'play')) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      if (this.screen === 'play' && this.playPhase === 'active') {
        this.attackAt(e.clientX - rect.left, e.clientY - rect.top);
      }
    }
  };

  private onWheel = (e: WheelEvent) => {
    if (this.paused) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 0.9 : 1.1;
    this.zoom = THREE.MathUtils.clamp(this.zoom * factor, 0.48, 1.5);
  };

  private resize = () => {
    const w = Math.max(this.container.clientWidth, 1);
    const h = Math.max(this.container.clientHeight, 1);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  private haptic(pattern: number | number[]): void {
    try {
      if (this.isTouch && typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
    } catch {
      // ignore
    }
  }

  private applyGraphicsQuality(): void {
    const low = this.isSoftwareGl || this.batterySaver;
    this.renderer.setPixelRatio(low ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !low;
    this.world.sun.castShadow = !low;
    this.resize();
  }

  private async toggleFullscreen(): Promise<void> {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
      else await document.exitFullscreen();
    } catch {
      // ignore
    }
  }

  private onFullscreenChange = () => {
    this.isFullscreen = !!document.fullscreenElement;
    this.emitUI();
  };

  private async requestWakeLock(): Promise<void> {
    try {
      if ('wakeLock' in navigator && !this.wakeLock) {
        this.wakeLock = await (navigator as unknown as {
          wakeLock: { request: (type: 'screen') => Promise<WakeLockSentinel> };
        }).wakeLock.request('screen');
        this.wakeLock.addEventListener('release', () => {
          this.wakeLock = null;
        });
      }
    } catch {
      // ignore
    }
  }

  private releaseWakeLock(): void {
    try {
      this.wakeLock?.release().catch(() => {});
    } catch {
      // ignore
    }
    this.wakeLock = null;
  }

  private onVisibilityChange = () => {
    if (document.visibilityState === 'visible' && this.screen === 'play' && !this.paused && !this.gameOver) {
      this.requestWakeLock();
    }
  };

  private async toggleGyro(): Promise<void> {
    if (this.gyroEnabled) {
      this.gyroEnabled = false;
      this.gyroOffsetYaw = 0;
      this.gyroOffsetPitch = 0;
      this.emitUI();
      return;
    }
    const devOri = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof devOri?.requestPermission === 'function') {
      try {
        const res = await devOri.requestPermission();
        if (res !== 'granted') {
          this.say('Motion permission denied', 1.8);
          this.emitUI();
          return;
        }
      } catch {
        this.say('Motion sensor unavailable', 1.8);
        this.emitUI();
        return;
      }
    }
    this.gyroEnabled = true;
    this.turntable = false;
    this.recenterGyro();
    this.say('Tilt or turn phone to look around', 1.6);
    this.emitUI();
  }

  private recenterGyro(): void {
    if (this.gyroHasReading) {
      this.gyroBaseAlpha = this.gyroLastAlpha;
      this.gyroBaseBeta = this.gyroLastBeta;
    } else {
      this.gyroBaseAlpha = null;
      this.gyroBaseBeta = null;
    }
    this.gyroOffsetYaw = 0;
    this.gyroOffsetPitch = 0;
  }

  private onDeviceOrientation = (e: DeviceOrientationEvent) => {
    if (e.alpha == null || e.beta == null) return;
    this.gyroLastAlpha = e.alpha;
    this.gyroLastBeta = e.beta;
    this.gyroHasReading = true;
    if (!this.gyroEnabled || this.paused) return;

    if (this.gyroBaseAlpha === null || this.gyroBaseBeta === null) {
      this.gyroBaseAlpha = e.alpha;
      this.gyroBaseBeta = e.beta;
    }

    let dAlpha = e.alpha - this.gyroBaseAlpha;
    if (dAlpha > 180) dAlpha -= 360;
    if (dAlpha < -180) dAlpha += 360;
    const dBeta = e.beta - this.gyroBaseBeta;

    const orient =
      (window.screen?.orientation?.angle as number | undefined) ??
      (window as unknown as { orientation?: number }).orientation ??
      0;
    const landscape = Math.abs(orient) === 90;
    const targetYaw = THREE.MathUtils.degToRad(-dAlpha * (landscape ? 1.25 : 1.4));
    const targetPitch = THREE.MathUtils.degToRad(dBeta * 0.45);

    this.gyroOffsetYaw = THREE.MathUtils.lerp(this.gyroOffsetYaw, targetYaw, 0.25);
    this.gyroOffsetPitch = THREE.MathUtils.lerp(this.gyroOffsetPitch, targetPitch, 0.2);
  };

  private bindEvents(): void {
    const el = this.renderer.domElement;
    window.addEventListener('resize', this.resize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    el.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    el.addEventListener('wheel', this.onWheel, { passive: false });
    document.addEventListener('fullscreenchange', this.onFullscreenChange);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    if (this.gyroSupported) window.addEventListener('deviceorientation', this.onDeviceOrientation);
  }

  private loadProgress(): void {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<SaveProgress>;
      if (Array.isArray(parsed.bestStars)) {
        const arr = defaultProgress().bestStars;
        for (let i = 0; i < Math.min(arr.length, parsed.bestStars.length); i++) {
          arr[i] = Math.max(0, Math.min(3, Number(parsed.bestStars[i]) || 0));
        }
        this.progress = {
          bestStars: arr,
          bestScore: Number(parsed.bestScore) || 0,
          maxUnlockedLevel: Math.max(1, Math.min(LEVELS.length, Number(parsed.maxUnlockedLevel) || 1)),
          clapperUnlocked: !!parsed.clapperUnlocked,
        };
      }
    } catch {
      this.progress = defaultProgress();
    }
  }

  private saveProgress(): void {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.progress));
    } catch {
      // ignore
    }
  }

  dispose(): void {
    this.disposed = true;
    this.releaseWakeLock();
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    const el = this.renderer.domElement;
    window.removeEventListener('resize', this.resize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    el.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    el.removeEventListener('wheel', this.onWheel);
    document.removeEventListener('fullscreenchange', this.onFullscreenChange);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    if (this.gyroSupported) window.removeEventListener('deviceorientation', this.onDeviceOrientation);
    this.clearEntities();
    this.barn.dispose();
    this.creatures.dispose();
    this.world.dispose();
    this.stoneGeo.dispose();
    this.stoneMat.dispose();
    this.fireGeo.dispose();
    this.fireMat.dispose();
    this.ringGeo.dispose();
    this.pmremTex?.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    el.remove();
  }
}
