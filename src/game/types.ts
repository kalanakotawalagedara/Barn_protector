export type ScreenMode = 'title' | 'levels' | 'play';

export type PlayPhase = 'prep' | 'active' | 'ended';

export type PestKind = 'bird' | 'rat' | 'huge_rat' | 'monkey' | 'boar' | 'elephant' | 'thief';

export type AttackTool = 'stone' | 'firebrand' | 'lamp';

export type BookEntryId =
  | 'stones'
  | 'clapper'
  | 'scarecrow'
  | 'dog'
  | 'cat'
  | 'firebrand'
  | 'hoi'
  | 'lamp'
  | 'fence'
  | 'mantra';

export interface KnowledgeItem {
  id: BookEntryId;
  name: string;
  icon: string;
  starsRequired: number;
  unlockAfterLevel: number;
  role: string;
  description: string;
}

export const KNOWLEDGE_BOOK: KnowledgeItem[] = [
  {
    id: 'stones',
    name: 'Sling Stones',
    icon: '🪨',
    starsRequired: 0,
    unlockAfterLevel: 0,
    role: 'Primary Ammo',
    description: 'Limited each watch. Tap a raider to sling a stone.',
  },
  {
    id: 'clapper',
    name: 'Bamboo Clapper',
    icon: '👏',
    starsRequired: 0,
    unlockAfterLevel: 1,
    role: 'Active Skill',
    description: 'Scares away nearby parrots and rats only. Slow reload.',
  },
  {
    id: 'scarecrow',
    name: 'Scarecrow',
    icon: '🌾',
    starsRequired: 5,
    unlockAfterLevel: 2,
    role: 'Barn Upgrade',
    description: 'Repair before the watch to scare away 50% of parrots.',
  },
  {
    id: 'dog',
    name: 'Guard Dog',
    icon: '🐕',
    starsRequired: 7,
    unlockAfterLevel: 3,
    role: 'Ally',
    description: 'Chases monkeys 1 by 1, and bites some night thieves.',
  },
  {
    id: 'cat',
    name: 'Barn Cat',
    icon: '🐈',
    starsRequired: 10,
    unlockAfterLevel: 4,
    role: 'Ally',
    description: 'Hunts and catches invading rats 1 by 1.',
  },
  {
    id: 'firebrand',
    name: 'Firebrand Stick',
    icon: '🔥',
    starsRequired: 12,
    unlockAfterLevel: 5,
    role: 'Power Throw',
    description: 'Very slow load. Burns target & 5–6 nearby beasts (2 hits an elephant).',
  },
  {
    id: 'hoi',
    name: '"Hoi!" Shout',
    icon: '📣',
    starsRequired: 17,
    unlockAfterLevel: 6,
    role: 'Active Skill',
    description: 'Powerful shout that drives back ANY animal or thief. Slow reload.',
  },
  {
    id: 'lamp',
    name: 'Night Oil Lamp',
    icon: '🔦',
    starsRequired: 0,
    unlockAfterLevel: 6,
    role: 'Level 7 Only',
    description: 'Torch a thief’s face in the dark to dazzle and drive them back.',
  },
  {
    id: 'fence',
    name: 'Timber Fence',
    icon: '🪵',
    starsRequired: 20,
    unlockAfterLevel: 7,
    role: 'Defense',
    description: 'Slows & blocks boars (8 hits) and elephants (3 hits). 2s repair.',
  },
  {
    id: 'mantra',
    name: 'Spirit Mantra',
    icon: '✨',
    starsRequired: 25,
    unlockAfterLevel: 8,
    role: 'Ultimate Ward',
    description: 'Very slow load. Summons ghosts that scare away every raider.',
  },
];

export interface LevelConfig {
  id: number;
  name: string;
  timeOfDay: number; // index into DAYS
  isNightThieves?: boolean;
  tip: string;
  span: number;
  stones: number;
  bird?: number;
  rat?: number;
  huge_rat?: number;
  monkey?: number;
  boar?: number;
  elephant?: number;
  thief?: number;
  mantraCharges?: number; // Level 7 gets 2 limited charges
  barnStartIntegrity?: number; // < 100 so player has reason to repair in prep
  scarecrowStartDamaged?: boolean;
  fenceStartDamaged?: boolean;
  unlockHint: string;
}

export const LEVELS: LevelConfig[] = [
  {
    id: 1,
    name: 'First Dawn',
    timeOfDay: 0,
    tip: 'Only parrots! Tap them to sling stones. Watch your ammo.',
    span: 22,
    stones: 10,
    bird: 7,
    barnStartIntegrity: 90,
    unlockHint: 'Pass to unlock the Bamboo Clapper!',
  },
  {
    id: 2,
    name: 'Morning Raid',
    timeOfDay: 1,
    tip: 'Rats & parrots! Clap scares both rats and parrots nearby.',
    span: 26,
    stones: 13,
    bird: 6,
    rat: 5,
    barnStartIntegrity: 88,
    unlockHint: 'Earn 5★ total to unlock the Scarecrow.',
  },
  {
    id: 3,
    name: 'Monkey Business',
    timeOfDay: 2,
    tip: 'Monkeys take 3 stones. Repair the Scarecrow to scare half the parrots!',
    span: 30,
    stones: 18,
    bird: 10,
    monkey: 4,
    barnStartIntegrity: 85,
    scarecrowStartDamaged: true,
    unlockHint: 'Earn 7★ total to unlock the Guard Dog.',
  },
  {
    id: 4,
    name: 'Huge Rats & Monkeys',
    timeOfDay: 1,
    tip: 'Your Dog chases monkeys 1 by 1 — focus stones on huge rats (2 hits)!',
    span: 34,
    stones: 28,
    huge_rat: 8,
    monkey: 5,
    barnStartIntegrity: 82,
    unlockHint: 'Earn 10★ total to unlock the Barn Cat.',
  },
  {
    id: 5,
    name: 'Boars in the Paddy',
    timeOfDay: 3,
    tip: 'Your Cat hunts rats 1 by 1. Wild boars need 4 stone hits!',
    span: 36,
    stones: 28,
    rat: 6,
    bird: 4,
    monkey: 3,
    boar: 3,
    barnStartIntegrity: 80,
    scarecrowStartDamaged: true,
    unlockHint: 'Earn 12★ total to unlock the Firebrand Stick.',
  },
  {
    id: 6,
    name: 'The Wild Rush',
    timeOfDay: 3,
    tip: 'Use the Firebrand stick to burn clusters of 5–6 beasts at once!',
    span: 40,
    stones: 34,
    bird: 8,
    rat: 8,
    monkey: 5,
    boar: 4,
    barnStartIntegrity: 80,
    scarecrowStartDamaged: true,
    unlockHint: 'Earn 17★ total to unlock the "Hoi!" Shout.',
  },
  {
    id: 7,
    name: 'Thieves in the Night',
    timeOfDay: 4,
    isNightThieves: true,
    tip: 'Thieves! Torch their faces with the Lamp, shout "Hoi!", and cast 2 Mantras!',
    span: 38,
    stones: 0,
    thief: 6,
    mantraCharges: 2,
    barnStartIntegrity: 82,
    unlockHint: 'Earn 20★ total to unlock the Timber Fence.',
  },
  {
    id: 8,
    name: 'Tusker at the Gate',
    timeOfDay: 4,
    tip: 'Elephants take 7 stones or 2 Firebrands. Repair the Fence when broken (2s)!',
    span: 42,
    stones: 28,
    boar: 4,
    elephant: 2,
    barnStartIntegrity: 80,
    fenceStartDamaged: true,
    unlockHint: 'Keep earning stars to unlock Mantra (25★).',
  },
  {
    id: 9,
    name: 'Thunder Stampede',
    timeOfDay: 4,
    tip: 'A storm surge of beasts! Guard the fence and push for 25★ total.',
    span: 46,
    stones: 38,
    bird: 6,
    rat: 6,
    monkey: 4,
    boar: 4,
    elephant: 3,
    barnStartIntegrity: 76,
    scarecrowStartDamaged: true,
    fenceStartDamaged: true,
    unlockHint: 'Earn 25★ total to unlock the Spirit Mantra!',
  },
  {
    id: 10,
    name: 'Grand Harvest Siege',
    timeOfDay: 4,
    tip: 'Final Stage! Use every ally, fence, firebrand, Hoi! shout, and Mantra!',
    span: 52,
    stones: 44,
    bird: 10,
    rat: 9,
    monkey: 6,
    boar: 5,
    elephant: 3,
    barnStartIntegrity: 75,
    scarecrowStartDamaged: true,
    fenceStartDamaged: true,
    unlockHint: 'Save the harvest to become Master Barn Protector!',
  },
];

export const COOLDOWNS = {
  clapper: 12.0,
  firebrand: 18.0,
  hoi: 13.0,
  mantra: 32.0,
  repair: 2.0,
};

export const SILO_PROFILE: [number, number][] = [
  [0.77, 0.66],
  [0.95, 0.73],
  [1.27, 0.84],
  [1.85, 0.90],
  [2.17, 0.88],
  [2.75, 0.72],
  [3.05, 0.59],
  [3.18, 0.60],
];

export interface BarnPartSpec {
  id: string;
  label: string;
  materialDesc: string;
  explodeY: number;
}

export const BARN_PARTS: BarnPartSpec[] = [
  { id: 'StonePillars', label: 'Stone pillars', materialDesc: 'weathered granite', explodeY: 0.0 },
  { id: 'TimberSleepersDeck', label: 'Sleepers & deck', materialDesc: 'umber jak wood, coir', explodeY: 0.55 },
  { id: 'ClaySiloBody', label: 'Clay silo', materialDesc: 'anthill clay plaster', explodeY: 1.15 },
  { id: 'BambooLid', label: 'Bamboo lid', materialDesc: 'aged woven bamboo', explodeY: 2.05 },
  { id: 'RoofStruts', label: 'Roof struts', materialDesc: 'jak timber, coir', explodeY: 2.65 },
  { id: 'ThatchRoofCap', label: 'Thatch roof', materialDesc: 'straw, cadjan, coir', explodeY: 3.7 },
];

export interface MeshStats {
  faces: number;
  quads: number;
  tris: number;
}

export interface PestSpec {
  model: 'Parakeet' | 'Rat' | 'Macaque' | 'Boar' | 'Elephant' | 'Thief';
  hp: number;
  drain: number;
  points: number;
  radius: number;
  scale: number;
  sound: 'bird' | 'rat' | 'monkey' | 'boar' | 'elephant' | 'thief';
  canBypassFence: boolean;
  fenceHitsToBreak: number;
}

export const PEST_KINDS: Record<PestKind, PestSpec> = {
  bird: {
    model: 'Parakeet',
    hp: 1,
    drain: 1.2,
    points: 10,
    radius: 0.45,
    scale: 1.15,
    sound: 'bird',
    canBypassFence: true,
    fenceHitsToBreak: 0,
  },
  rat: {
    model: 'Rat',
    hp: 1,
    drain: 1.4,
    points: 15,
    radius: 0.4,
    scale: 1.3,
    sound: 'rat',
    canBypassFence: true,
    fenceHitsToBreak: 0,
  },
  huge_rat: {
    model: 'Rat',
    hp: 2,
    drain: 2.0,
    points: 30,
    radius: 0.55,
    scale: 1.85,
    sound: 'rat',
    canBypassFence: true,
    fenceHitsToBreak: 0,
  },
  monkey: {
    model: 'Macaque',
    hp: 3,
    drain: 2.4,
    points: 40,
    radius: 0.58,
    scale: 1.0,
    sound: 'monkey',
    canBypassFence: true,
    fenceHitsToBreak: 0,
  },
  boar: {
    model: 'Boar',
    hp: 4,
    drain: 3.1,
    points: 65,
    radius: 0.72,
    scale: 1.05,
    sound: 'boar',
    canBypassFence: false,
    fenceHitsToBreak: 8,
  },
  elephant: {
    model: 'Elephant',
    hp: 7,
    drain: 4.8,
    points: 180,
    radius: 1.3,
    scale: 1.0,
    sound: 'elephant',
    canBypassFence: false,
    fenceHitsToBreak: 3,
  },
  thief: {
    model: 'Thief',
    hp: 5,
    drain: 3.8,
    points: 120,
    radius: 0.65,
    scale: 1.05,
    sound: 'thief',
    canBypassFence: true,
    fenceHitsToBreak: 0,
  },
};

export interface DayConfig {
  top: string;
  horizon: string;
  sun: string;
  energy: number;
  angleDeg: [number, number, number];
  ambient: number;
  ground: [number, number, number];
}

export const DAYS: DayConfig[] = [
  { top: '#5a7fae', horizon: '#e9c2a6', sun: '#ffdcb8', energy: 0.85, angleDeg: [-30, -40, 0], ambient: 0.74, ground: [0.95, 0.92, 0.9] },
  { top: '#4f8fd0', horizon: '#cfe4ee', sun: '#fff2da', energy: 1.0, angleDeg: [-50, -30, 0], ambient: 0.6, ground: [1, 1, 1] },
  { top: '#3f7fc4', horizon: '#e9e3c4', sun: '#fff8ea', energy: 1.05, angleDeg: [-64, 20, 0], ambient: 0.65, ground: [1.0, 1.0, 0.95] },
  { top: '#3b3f7a', horizon: '#ef8a4c', sun: '#ffb078', energy: 0.9, angleDeg: [-22, 42, 0], ambient: 0.55, ground: [0.95, 0.8, 0.72] },
  { top: '#111b3b', horizon: '#324a6f', sun: '#b6cdff', energy: 1.05, angleDeg: [-45, 25, 0], ambient: 1.5, ground: [0.68, 0.78, 0.98] },
];

export const COLORS = {
  ink: '#fbf1dc',
  paper: '#2a1b12',
  gold: '#f0b843',
  clay: '#b4532c',
};

export interface SaveProgress {
  bestStars: number[]; // length 10, each 0..3
  bestScore: number;
  maxUnlockedLevel: number; // 1..10
  clapperUnlocked: boolean;
}

export interface MarkRing {
  x: number;
  y: number;
  size: number;
  colour: string;
  hp: number;
  label?: string;
}

export interface MarkArrow {
  x: number;
  y: number;
  side: number;
}

export interface MarkFloat {
  x: number;
  y: number;
  text: string;
  age: number;
  colour: string;
}

export interface MarkDot {
  x: number;
  y: number;
  size: number;
  colour: string;
}

export interface MarksFrame {
  rings: MarkRing[];
  arrows: MarkArrow[];
  floats: MarkFloat[];
  dots: MarkDot[];
  radar: boolean;
  pulse: number;
}

export interface CardState {
  visible: boolean;
  title: string;
  body: string;
  starsEarned?: number; // undefined for pause/quit cards, 0..3 for level result
  primary: string;
  secondary: string;
  tertiary: string;
  primaryAction: string;
  secondaryAction: string;
  tertiaryAction: string;
}

export interface UnlocksSnapshot {
  clapper: boolean;
  scarecrow: boolean;
  dog: boolean;
  cat: boolean;
  firebrand: boolean;
  hoi: boolean;
  lamp: boolean;
  fence: boolean;
  mantra: boolean;
}

export interface UISnapshot {
  screen: ScreenMode;
  playPhase: PlayPhase;
  levelId: number;
  levelName: string;
  isNightThieves: boolean;
  grain: number;
  grainLabel: string;
  score: number;
  scoreLabel: string;
  stonesLeft: number;
  maxStones: number;
  activeTool: AttackTool;
  clapWait: number;
  fireWait: number;
  hoiWait: number;
  mantraWait: number;
  mantraChargesLeft: number; // used in Level 7
  mantraActiveTime: number;
  scarecrowActive: boolean;
  scarecrowHp: number;
  fenceHp: number; // 0..100
  fenceRepairing: boolean;
  fenceRepairProgress: number; // 0..1
  barnRepairing: boolean;
  barnRepairProgress: number; // 0..1
  scarecrowRepairing: boolean;
  scarecrowRepairProgress: number; // 0..1
  unlocks: UnlocksSnapshot;
  progress: SaveProgress;
  totalStars: number;
  enemiesRemaining: number;
  bannerText: string;
  bannerAlpha: number;
  hintText: string;
  card: CardState;
  muted: boolean;
  isTouch: boolean;
  gyroSupported: boolean;
  gyroEnabled: boolean;
  batterySaver: boolean;
  isFullscreen: boolean;
  showOptions: boolean;
  showQuitConfirm: boolean;
}
