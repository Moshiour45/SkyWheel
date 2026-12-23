import type * as THREE from 'three';

export type GamePhase = 'title' | 'playing' | 'wipeout' | 'victory';

export type MouseAnimState =
  | 'idle'
  | 'runForward'
  | 'turnAround'
  | 'runReverse'
  | 'chargeCrouch'
  | 'airborne'
  | 'wipeout';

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
  steerTorque: number;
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
  steerTorque: 14,
  balanceStiffness: 42,
  balanceDamping: 7.5,
  tipAngleDeg: 56,
  minJumpImpulse: 6.2,
  maxJumpImpulse: 12.8,
  jumpChargeTime: 0.62,
  airControl: 5.5,
  gravity: -24,
  povAssist: 0.35,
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
  { key: 'steerTorque', label: 'Steer Torque', min: 4, max: 30, step: 0.5 },
  { key: 'balanceStiffness', label: 'Balance Stiffness', min: 15, max: 85, step: 1 },
  { key: 'balanceDamping', label: 'Balance Damping', min: 1, max: 20, step: 0.5 },
  { key: 'tipAngleDeg', label: 'Tip Wipeout Angle', min: 30, max: 80, step: 1, unit: '°' },
  { key: 'minJumpImpulse', label: 'Min Jump Impulse', min: 2, max: 12, step: 0.2 },
  { key: 'maxJumpImpulse', label: 'Max Jump Impulse', min: 6, max: 22, step: 0.2 },
  { key: 'jumpChargeTime', label: 'Jump Charge Time', min: 0.2, max: 1.5, step: 0.02, unit: 's' },
  { key: 'airControl', label: 'Air Control', min: 0, max: 14, step: 0.5 },
  { key: 'gravity', label: 'Gravity', min: -40, max: -10, step: 0.5, unit: 'm/s²' },
  { key: 'povAssist', label: 'Camera POV Assist', min: 0, max: 1, step: 0.05 },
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
}

export interface WheelPhysicsState {
  position: Vec3;
  quaternion: Quat;
  linearVelocity: Vec3;
  angularVelocity: Vec3;
  speed: number;
  forwardSpeed: number;
  lateralTiltRad: number;
  wheelSpinRad: number;
  headingYaw: number;
  grounded: boolean;
  landingImpact: number;
  chargeRatio: number;
  justHopped: boolean;
  mouseFacing: number;
  animState: MouseAnimState;
  isWipedOut: boolean;
  wipeoutReason: 'tipped' | 'fell' | null;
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

export interface CourseCheckpoint {
  id: number;
  name: string;
  spawnPos: Vec3;
  spawnYaw: number;
  triggerPos: Vec3;
  triggerRadius: number;
  fallY: number;
  activated: boolean;
  activateVisual: () => void;
}

export interface CollectibleWedge {
  id: number;
  position: Vec3;
  collected: boolean;
  collectVisual: () => void;
}

export interface CourseFinishZone {
  position: Vec3;
  radius: number;
}

export interface CourseBuildResult {
  group: THREE.Group;
  checkpoints: CourseCheckpoint[];
  collectibles: CollectibleWedge[];
  finishZone: CourseFinishZone;
  totalCollectibles: number;
  update: (dt: number, elapsed: number) => void;
  resetDynamicProps: () => void;
}

export interface HudSnapshot {
  phase: GamePhase;
  sectionName: string;
  elapsedSec: number;
  wipeouts: number;
  wedgesCollected: number;
  totalWedges: number;
  speed: number;
  chargeRatio: number;
  grounded: boolean;
  jumpGaugeScreenPos: { x: number; y: number; visible: boolean };
}
