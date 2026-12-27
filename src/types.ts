import type * as THREE from 'three';

export type GamePhase = 'title' | 'playing' | 'stumbling' | 'umbrellaSave' | 'gameover';

export type TrickType = 'none' | 'spin360' | 'backflip';

export type PowerUpKind = 'umbrella' | 'magnet' | 'mega';

export type WeatherEventKind = 'none' | 'windLeft' | 'windRight' | 'cheeseRain';

export type LandmarkKind = 'circus' | 'butterHighway' | 'kitchen';

export type MissionKind =
  | 'bouncePads'
  | 'tricks'
  | 'closeCalls'
  | 'wedges'
  | 'strike'
  | 'distance'
  | 'bankedTrack'
  | 'powerUps';

export interface MissionItem {
  id: string;
  kind: MissionKind;
  label: string;
  target: number;
  progress: number;
  completed: boolean;
  xpReward: number;
}

export interface MouseRankInfo {
  rank: number;
  title: string;
  scoreBonusPct: number;
  currentXp: number;
  nextRankXp: number;
}

export interface TrickLandingEvent {
  count: number;
  clean: boolean;
  type: TrickType;
}

export type GameMode = 'classic' | 'daily';

export type SkyBiomeId = 'morning' | 'sunset' | 'twilight' | 'aurora';

export interface SkyBiomeInfo {
  id: SkyBiomeId;
  name: string;
  minDistance: number;
}

export type CheeseSkinId = 'swiss' | 'cheddar' | 'blue' | 'gouda' | 'birthday';

export type HatId = 'none' | 'goggles' | 'chef' | 'crown';

export type ScarfId = 'classicRed' | 'royalBlue' | 'emeraldGold' | 'sunsetStripe' | 'aurora';

export interface CosmeticLoadout {
  cheese: CheeseSkinId;
  hat: HatId;
  scarf: ScarfId;
}

export interface CosmeticItemSpec<T extends string = string> {
  id: T;
  category: 'cheese' | 'hat' | 'scarf';
  name: string;
  previewColor: string;
  accentColor: string;
  unlockLabel: string;
  unlockRule: {
    type: 'free' | 'totalWedges' | 'bestDistance' | 'bestScore' | 'totalStrikes';
    target: number;
  };
}

export interface PlayerProfile {
  totalWedges: number;
  bestScore: number;
  bestDistance: number;
  dailyBestScore: number;
  dailyBestDate: string;
  totalStrikes: number;
  totalRuns: number;
  unlockedCheese: CheeseSkinId[];
  unlockedHats: HatId[];
  unlockedScarves: ScarfId[];
  loadout: CosmeticLoadout;
  nickname: string;
  musicEnabled: boolean;
  rankXp: number;
  activeMissions: MissionItem[];
  completedMissionIds: string[];
  totalTricks: number;
  totalPowerUps: number;
}

export interface GhostFrame {
  t: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  spin: number;
  tilt: number;
}

export interface GhostRun {
  mode: GameMode;
  seedKey: string;
  score: number;
  distanceMeters: number;
  frames: GhostFrame[];
}

export type LeaderboardScope = 'daily' | 'allTime';

export interface LeaderboardEntry {
  id: string;
  tag: string;
  score: number;
  distanceMeters: number;
  mode: GameMode;
  dateKey?: string;
  isPlayer?: boolean;
}

export type MouseAnimState =
  | 'idle'
  | 'runForward'
  | 'turnAround'
  | 'runReverse'
  | 'chargeCrouch'
  | 'airborne'
  | 'stumble'
  | 'recovering'
  | 'wipeout'
  | 'trickSpin'
  | 'trickFlip'
  | 'umbrellaFloat';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface PhysicsConfig {
  rollTorque: number;
  reverseTorque: number;
  maxSpeed: number;
  steerRate: number;             // max yaw angular velocity (rad/s) at low speed
  steerSpeedSensitivity: number; // high-speed yaw-rate stability taper
  turnLeanFactor: number;        // centrifugal bank-into-turn intensity
  carveGrip: number;             // velocity-aligned non-holonomic carving grip
  gyroStability: number;         // speed-scaled roll damping multiplier
  balanceStiffness: number;
  balanceDamping: number;
  tipAngleDeg: number;
  minJumpImpulse: number;
  maxJumpImpulse: number;
  jumpChargeTime: number;
  airControl: number;
  gravity: number;
  povAssist: number;
}

export const DEFAULT_PHYSICS_CONFIG: Readonly<PhysicsConfig> = {
  rollTorque: 22,
  reverseTorque: 20,
  maxSpeed: 13.5,
  steerRate: 2.6,
  steerSpeedSensitivity: 0.55,
  turnLeanFactor: 0.75,
  carveGrip: 8.5,
  gyroStability: 0.85,
  balanceStiffness: 48,
  balanceDamping: 8.5,
  tipAngleDeg: 58,
  minJumpImpulse: 6.4,
  maxJumpImpulse: 13.0,
  jumpChargeTime: 0.6,
  airControl: 5.8,
  gravity: -24,
  povAssist: 0.12,
};

export interface TuningSliderSpec {
  key: keyof PhysicsConfig;
  label: string;
  min: number;
  max: number;
  step: number;
  unit?: string;
}

export const TUNING_SLIDERS: readonly TuningSliderSpec[] = [
  { key: 'rollTorque', label: 'Roll Torque', min: 8, max: 45, step: 0.5 },
  { key: 'reverseTorque', label: 'Reverse Torque', min: 8, max: 40, step: 0.5 },
  { key: 'maxSpeed', label: 'Max Speed', min: 6, max: 24, step: 0.5, unit: 'm/s' },
  { key: 'steerRate', label: 'Steer Rate', min: 0.8, max: 5.0, step: 0.1, unit: 'rad/s' },
  { key: 'steerSpeedSensitivity', label: 'High-Speed Steer Taper', min: 0, max: 2.0, step: 0.05 },
  { key: 'turnLeanFactor', label: 'Turn Lean Intensity', min: 0, max: 1.5, step: 0.05 },
  { key: 'carveGrip', label: 'Carve Grip', min: 1, max: 20, step: 0.5 },
  { key: 'gyroStability', label: 'Gyro Stability', min: 0, max: 2.5, step: 0.05 },
  { key: 'balanceStiffness', label: 'Balance Stiffness', min: 15, max: 90, step: 1 },
  { key: 'balanceDamping', label: 'Balance Damping', min: 1, max: 22, step: 0.5 },
  { key: 'tipAngleDeg', label: 'Tip Tumble Angle', min: 30, max: 80, step: 1, unit: '°' },
  { key: 'minJumpImpulse', label: 'Min Jump Impulse', min: 2, max: 12, step: 0.2 },
  { key: 'maxJumpImpulse', label: 'Max Jump Impulse', min: 6, max: 22, step: 0.2 },
  { key: 'jumpChargeTime', label: 'Jump Charge Time', min: 0.2, max: 1.5, step: 0.02, unit: 's' },
  { key: 'airControl', label: 'Air Control', min: 0, max: 14, step: 0.5 },
  { key: 'gravity', label: 'Gravity', min: -40, max: -10, step: 0.5, unit: 'm/s²' },
  { key: 'povAssist', label: 'Camera POV Assist', min: 0, max: 0.8, step: 0.02 },
];

export interface InputState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  moveAxis?: number;   // optional analog [-1..+1], +1 forward, -1 reverse
  steerAxis?: number;  // optional analog [-1..+1], -1 left, +1 right
  jumpHeld: boolean;
  jumpJustReleased: boolean;
  cameraYaw: number;
  cameraPitch: number;
  trickSpinPressed?: boolean;
  trickFlipPressed?: boolean;
}

export interface WheelPhysicsState {
  position: Vec3;
  quaternion: Quat;
  linearVelocity: Vec3;
  angularVelocity: Vec3;
  speed: number;
  forwardSpeed: number;
  lateralTiltRad: number;
  targetLeanRad: number;
  wheelSpinRad: number;
  headingYaw: number;
  grounded: boolean;
  landingImpact: number;
  chargeRatio: number;
  justHopped: boolean;
  mouseFacing: number;
  animState: MouseAnimState;
  tippedOver: boolean;
  fellFromSky: boolean;
  recoveryProgress: number; // 0..1 during stumble/get-up
  isWipedOut: boolean;      // true when stumbling or fellFromSky
  wipeoutReason: 'tipped' | 'fell' | null;
  butterSlickTimer: number;
  justClosedCallTilt: boolean;
  activeTrick: TrickType;
  trickProgress: number;
  tricksLandedCount: number;
  justLandedTrick: TrickLandingEvent | null;
  megaActive: boolean;
}

export interface GameTextures {
  woodMap: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  woodRoughness: THREE.CanvasTexture;
  trimYellowMap: THREE.CanvasTexture;
  trimBlueMap: THREE.CanvasTexture;
  trimRedMap: THREE.CanvasTexture;
  cheeseSideMap: THREE.CanvasTexture;
  cheeseSideBump: THREE.CanvasTexture;
  cheeseRimMap: THREE.CanvasTexture;
  stripeRedWhiteMap: THREE.CanvasTexture;
  checkerRedWhiteMap: THREE.CanvasTexture;
  toyBlueMap: THREE.CanvasTexture;
  toyYellowMap: THREE.CanvasTexture;
}

export interface DifficultyTierInfo {
  tier: number;
  name: string;
  difficulty: number;
  segmentIndex: number;
}

export type ScoreEventKind =
  | 'distance'
  | 'step'
  | 'milestone'
  | 'wedge'
  | 'pin'
  | 'gapHop'
  | 'tumble'
  | 'closeCall'
  | 'strike'
  | 'boost'
  | 'bounce'
  | 'trick'
  | 'hoop'
  | 'barrelDodge'
  | 'powerUp'
  | 'umbrellaSave'
  | 'mission';

export type ScorePopupVariant = 'positive' | 'bonus' | 'penalty';

export interface ScoreEvent {
  kind: ScoreEventKind;
  points: number;
  label: string;
  worldPos?: Vec3;
}

export interface EndlessCourseUpdateResult {
  newSteps: { id: number; worldPos: Vec3; isGapLanding: boolean }[];
  newMilestones: { segmentIndex: number; name: string; worldPos: Vec3 }[];
  newWedges: { id: number; worldPos: Vec3 }[];
  newPins: { id: number; worldPos: Vec3 }[];
  newStrikes: { id: number; worldPos: Vec3 }[];
  boostPadHits: { id: number; worldPos: Vec3; dirYaw: number }[];
  bouncePadHits: { id: number; worldPos: Vec3; impulse: number }[];
  nearEdgeDanger: boolean;
  tierInfo: DifficultyTierInfo;
  fallY: number;
  safeRecoveryPos: Vec3;
  safeRecoveryYaw: number;
  forwardProgressMeters: number;
  newPowerUps: { id: number; kind: PowerUpKind; worldPos: Vec3 }[];
  newHoops: { id: number; worldPos: Vec3 }[];
  barrelDodges: { id: number; worldPos: Vec3 }[];
  enteredLandmark: { kind: LandmarkKind; name: string; worldPos: Vec3 } | null;
  onBankedTrack: boolean;
}

export interface EndlessCourseController {
  group: THREE.Group;
  startSpawnPos: Vec3;
  startSpawnYaw: number;
  startFallY: number;
  update: (
    dt: number,
    elapsed: number,
    playerPos: Vec3,
    playerGrounded: boolean,
  ) => EndlessCourseUpdateResult;
  reset: (seed?: number) => void;
  teleportToSegment: (segmentIndex: number) => {
    segmentIndex: number;
    name: string;
    spawnPos: Vec3;
    spawnYaw: number;
    fallY: number;
  };
  getStats: () => {
    activeChunks: number;
    highestSegment: number;
    totalDisposedChunks: number;
  };
  pullWedgesToward: (target: Vec3, radius: number, dt: number) => void;
  spawnCheeseRainWedges: (playerPos: Vec3, count?: number) => void;
  dispose: () => void;
}

export interface HudSnapshot {
  phase: GamePhase;
  zoneName: string;
  tier: number;
  distanceMeters: number;
  score: number;
  bestScore: number;
  streakMultiplier: number;
  elapsedSec: number;
  tumbles: number;
  wedgesCollected: number;
  stepsCleared: number;
  speed: number;
  chargeRatio: number;
  grounded: boolean;
  jumpGaugeScreenPos: { x: number; y: number; visible: boolean };
  mode: GameMode;
  biomeName: string;
  biomeId: SkyBiomeId;
  dailyLabel: string;
  feverActive: boolean;
  hasUmbrella: boolean;
  magnetRemaining: number;
  megaRemaining: number;
  weatherKind: WeatherEventKind;
  windStrength: number;
  tricksLanded: number;
  rankInfo: MouseRankInfo;
  activeTrick: TrickType;
  airborne: boolean;
}

export interface GameOverStats {
  score: number;
  bestScore: number;
  isNewBest: boolean;
  distanceMeters: number;
  stepsCleared: number;
  wedgesCollected: number;
  pinsKnocked: number;
  tumbles: number;
  elapsedSec: number;
  peakMultiplier: number;
  zoneName: string;
  tier: number;
  mode: GameMode;
  dailyLabel: string;
  strikes: number;
  closeCalls: number;
  newlyUnlocked: string[];
  biomeName: string;
  tricksLanded: number;
  hoopsCleared: number;
  barrelDodges: number;
  umbrellaSaves: number;
  rankInfo: MouseRankInfo;
  rankedUp: boolean;
  completedMissions: string[];
}
