import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import type {
  DifficultyTierInfo,
  GameTextures,
  LandmarkKind,
  PowerUpKind,
  Quat,
  Vec3,
} from './types';

export interface EndlessCoursePhysicsAdapter {
  addStaticBox(pos: Vec3, halfExtents: Vec3, rot?: Quat, friction?: number): RAPIER.Collider;
  addKinematicBox(
    pos: Vec3,
    halfExtents: Vec3,
    rot?: Quat,
    friction?: number,
  ): {
    body: RAPIER.RigidBody;
    collider: RAPIER.Collider;
  };
  addKinematicCylinder(
    pos: Vec3,
    halfHeight: number,
    radius: number,
    rot?: Quat,
    friction?: number,
  ): {
    body: RAPIER.RigidBody;
    collider: RAPIER.Collider;
  };
  addStaticCylinder(
    pos: Vec3,
    halfHeight: number,
    radius: number,
    rot?: Quat,
    friction?: number,
  ): RAPIER.Collider;
  addDynamicProp(pos: Vec3, halfHeight: number, radius: number, mass?: number): RAPIER.RigidBody;
  addSeesaw(
    pivotPos: Vec3,
    halfExtents: Vec3,
    axis?: Vec3,
    yaw?: number,
  ): {
    body: RAPIER.RigidBody;
    anchor: RAPIER.RigidBody;
    joint: RAPIER.ImpulseJoint;
  };
  removeCollider(collider: RAPIER.Collider): void;
  removeRigidBody(body: RAPIER.RigidBody): void;
  removeImpulseJoint(joint: RAPIER.ImpulseJoint): void;
}

export type ChunkArchetype =
  | 'StartPlaza'
  | 'WideBoardwalk'
  | 'GentleRampClimb'
  | 'SkySteps'
  | 'PlankBridge'
  | 'SlalomDeck'
  | 'SeesawCrossing'
  | 'BowlingAlley'
  | 'SplitPath'
  | 'CloudFerry'
  | 'EscalatingRamps'
  | 'BankedTrack'
  | 'RollingLogs'
  | 'LandmarkCircus'
  | 'LandmarkButterHighway'
  | 'LandmarkKitchen';

type TrimVariant = 'yellow' | 'blue' | 'red' | 'none';

export interface ChunkCursor {
  x: number;
  y: number;
  z: number;
  yaw: number;
  distance: number;
}

export interface ChunkStepZone {
  id: number;
  segmentIndex: number;
  centerX: number;
  centerZ: number;
  yaw: number;
  halfWidth: number;
  halfLength: number;
  startTopY: number;
  endTopY: number;
  minTopY: number;
  maxTopY: number;
  startDist: number;
  endDist: number;
  isGapLanding: boolean;
  visited: boolean;
  isSafeRecovery: boolean;
  isBankedTrack?: boolean;
}

export interface ChunkMilestone {
  segmentIndex: number;
  name: string;
  triggerPos: Vec3;
  triggerRadius: number;
  spineDist: number;
  triggered: boolean;
  flagPivot: THREE.Group;
  flagMesh: THREE.Mesh;
  lanternCore: THREE.Mesh;
  beaconRing: THREE.Mesh;
  phase: number;
  activatePulse: number;
}

export interface ChunkWedge {
  id: number;
  position: Vec3;
  root: THREE.Group;
  ring: THREE.Mesh;
  baseY: number;
  phase: number;
  collected: boolean;
  popping: boolean;
  popProgress: number;
  falling?: boolean;
  targetY?: number;
  fallSpeed?: number;
}

export interface ChunkBowlingPin {
  id: number;
  mesh: THREE.Group;
  body: RAPIER.RigidBody;
  initialPos: Vec3;
  knocked: boolean;
}

export interface ChunkSeesaw {
  group: THREE.Group;
  body: RAPIER.RigidBody;
}

export interface ChunkBoostPad {
  id: number;
  center: Vec3;
  yaw: number;
  halfWidth: number;
  halfLength: number;
  topY: number;
  cooldown: number;
  chevrons: THREE.Group[];
  phase: number;
}

export interface ChunkBouncePad {
  id: number;
  center: Vec3;
  yaw: number;
  halfWidth: number;
  halfLength: number;
  topY: number;
  impulse: number;
  cooldown: number;
  padVisual: THREE.Group;
  animProgress: number;
  phase: number;
}

export interface ChunkMovingFerry {
  body: RAPIER.RigidBody;
  group: THREE.Group;
  baseCenter: Vec3;
  moveAxis: Vec3;
  amplitude: number;
  speed: number;
  phase: number;
  stepZone: ChunkStepZone;
}

export interface ChunkPendulum {
  body: RAPIER.RigidBody;
  pivotGroup: THREE.Group;
  pivotPos: Vec3;
  yaw: number;
  armLength: number;
  maxAngle: number;
  speed: number;
  phase: number;
}

export interface ChunkAnimatedFlame {
  outer: THREE.Mesh;
  inner: THREE.Mesh;
  halo: THREE.Mesh;
  baseY: number;
  phase: number;
}

export interface ChunkTwinkleBulb {
  halo: THREE.Mesh;
  phase: number;
}

export interface SpineSample {
  x: number;
  y: number;
  z: number;
  yaw: number;
  dist: number;
}

export interface BarrelPathPoint {
  x: number;
  y: number;
  z: number;
  yaw: number;
  roll: number;
}

export interface ChunkRollingBarrel {
  id: number;
  body: RAPIER.RigidBody;
  mesh: THREE.Group;
  path: BarrelPathPoint[];
  radius: number;
  speed: number;
  phase: number;
  totalLength: number;
  currentPos: Vec3;
  currentYaw: number;
  dodged: boolean;
}

export interface ChunkRollingLog {
  body: RAPIER.RigidBody;
  mesh: THREE.Group;
  center: Vec3;
  yaw: number;
  spinSpeed: number;
  phase: number;
}

export interface ChunkCircusHoop {
  id: number;
  center: Vec3;
  root: THREE.Group;
  ringMesh: THREE.Mesh;
  haloMesh: THREE.Mesh;
  cleared: boolean;
  clearAnim: number;
  phase: number;
}

export interface ChunkPowerUp {
  id: number;
  kind: PowerUpKind;
  position: Vec3;
  root: THREE.Group;
  auraRing: THREE.Mesh;
  baseY: number;
  phase: number;
  collected: boolean;
  popping: boolean;
  popProgress: number;
}

export interface ChunkLandmarkInfo {
  kind: LandmarkKind;
  name: string;
  triggerPos: Vec3;
  entered: boolean;
}

export interface CourseChunk {
  segmentIndex: number;
  archetype: ChunkArchetype;
  tierInfo: DifficultyTierInfo;
  group: THREE.Group;
  entryCursor: ChunkCursor;
  exitCursor: ChunkCursor;
  spawnPos: Vec3;
  spawnYaw: number;
  minDeckY: number;
  stepZones: ChunkStepZone[];
  milestone: ChunkMilestone | null;
  wedges: ChunkWedge[];
  pins: ChunkBowlingPin[];
  pinKnockedCount: number;
  strikeEmitted: boolean;
  strikeWorldPos: Vec3 | null;
  seesaws: ChunkSeesaw[];
  boostPads: ChunkBoostPad[];
  bouncePads: ChunkBouncePad[];
  ferries: ChunkMovingFerry[];
  pendulums: ChunkPendulum[];
  barrels: ChunkRollingBarrel[];
  rollingLogs: ChunkRollingLog[];
  hoops: ChunkCircusHoop[];
  powerUps: ChunkPowerUp[];
  landmark: ChunkLandmarkInfo | null;
  flames: ChunkAnimatedFlame[];
  bulbs: ChunkTwinkleBulb[];
  spineSamples: SpineSample[];
  localGeometries: THREE.BufferGeometry[];
  colliders: RAPIER.Collider[];
  rigidBodies: RAPIER.RigidBody[];
  joints: RAPIER.ImpulseJoint[];
}

export interface ChunkIdAllocators {
  nextStepId: () => number;
  nextWedgeId: () => number;
  nextPinId: () => number;
  nextBoostPadId: () => number;
  nextBouncePadId: () => number;
  nextPowerUpId: () => number;
  nextHoopId: () => number;
  nextBarrelId: () => number;
}

export interface BuildChunkParams {
  segmentIndex: number;
  archetype: ChunkArchetype;
  entryCursor: ChunkCursor;
  pool: CourseAssetPool;
  physics: EndlessCoursePhysicsAdapter;
  rng: () => number;
  allocators: ChunkIdAllocators;
  spawnPowerUpKind?: PowerUpKind | null;
}

// Physical fairness & world bounds constants
const DECK_THICKNESS = 0.7;
const WOOD_TILE_U = 2.6;
const WOOD_TILE_V = 2.6;
const TRIM_TILE = 1.6;
const MAX_YAW_RAD = (52 * Math.PI) / 180;
const MIN_ELEV_Y = 0;
const MAX_ELEV_Y = 44;
const MAX_GAP_M = 3.1;
const MIN_PLANK_WIDTH_M = 1.35;
const MAX_SLOPE_TAN = Math.tan((13.6 * Math.PI) / 180); // strictly <= 14 deg

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

function quatFromEulerYXZ(pitch: number, yaw: number, roll = 0): THREE.Quaternion {
  const q = new THREE.Quaternion();
  q.setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'));
  return q;
}

function toQuat(q: THREE.Quaternion): Quat {
  return { x: q.x, y: q.y, z: q.z, w: q.w };
}

function framePoint(
  ox: number,
  oy: number,
  oz: number,
  yaw: number,
  along: number,
  lateral: number,
  dy = 0,
): Vec3 {
  const fwdX = -Math.sin(yaw);
  const fwdZ = -Math.cos(yaw);
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);
  return {
    x: ox + fwdX * along + rightX * lateral,
    y: oy + dy,
    z: oz + fwdZ * along + rightZ * lateral,
  };
}

function createTiledBoxGeometry(
  width: number,
  height: number,
  depth: number,
  tileU = WOOD_TILE_U,
  tileV = WOOD_TILE_V,
): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(width, height, depth);
  const uv = geo.attributes.uv;
  const faceScales: readonly [number, number][] = [
    [depth / tileU, height / tileV],
    [depth / tileU, height / tileV],
    [width / tileU, depth / tileV],
    [width / tileU, depth / tileV],
    [width / tileU, height / tileV],
    [width / tileU, height / tileV],
  ];

  for (let face = 0; face < 6; face++) {
    const [su, sv] = faceScales[face];
    const start = face * 4;
    for (let i = 0; i < 4; i++) {
      const idx = start + i;
      uv.setXY(idx, uv.getX(idx) * su, uv.getY(idx) * sv);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Shared material & reusable geometry pool across all streamed chunks so GPU
 * memory stays flat across arbitrarily long endless runs.
 */
export class CourseAssetPool {
  readonly woodMat: THREE.MeshStandardMaterial;
  readonly darkTimberMat: THREE.MeshStandardMaterial;
  readonly postWoodMat: THREE.MeshStandardMaterial;
  readonly trimYellowMat: THREE.MeshStandardMaterial;
  readonly trimBlueMat: THREE.MeshStandardMaterial;
  readonly trimRedMat: THREE.MeshStandardMaterial;
  readonly stripeRedWhiteMat: THREE.MeshStandardMaterial;
  readonly checkerRedWhiteMat: THREE.MeshStandardMaterial;
  readonly toyBlueMat: THREE.MeshStandardMaterial;
  readonly toyYellowMat: THREE.MeshStandardMaterial;
  readonly brassMat: THREE.MeshStandardMaterial;
  readonly ironMat: THREE.MeshStandardMaterial;
  readonly ropeMat: THREE.MeshStandardMaterial;
  readonly cableMat: THREE.MeshStandardMaterial;
  readonly bulbMat: THREE.MeshStandardMaterial;
  readonly bulbHaloMat: THREE.MeshBasicMaterial;
  readonly flameOuterMat: THREE.MeshBasicMaterial;
  readonly flameInnerMat: THREE.MeshBasicMaterial;
  readonly flameHaloMat: THREE.MeshBasicMaterial;
  readonly cheeseGoldMat: THREE.MeshStandardMaterial;
  readonly cheeseRindMat: THREE.MeshStandardMaterial;
  readonly cheeseHoleMat: THREE.MeshStandardMaterial;
  readonly wedgeRingMat: THREE.MeshBasicMaterial;
  readonly pinWhiteMat: THREE.MeshStandardMaterial;
  readonly pinRedMat: THREE.MeshStandardMaterial;

  readonly milestoneLanternUnlitMat: THREE.MeshStandardMaterial;
  readonly milestoneLanternLitMat: THREE.MeshStandardMaterial;
  readonly milestoneFlagUnlitMat: THREE.MeshStandardMaterial;
  readonly milestoneFlagLitMat: THREE.MeshStandardMaterial;
  readonly milestoneRingUnlitMat: THREE.MeshBasicMaterial;
  readonly milestoneRingLitMat: THREE.MeshBasicMaterial;

  // Interactive obstacle shared materials
  readonly butterSlabMat: THREE.MeshStandardMaterial;
  readonly butterRimMat: THREE.MeshStandardMaterial;
  readonly butterChevronMat: THREE.MeshStandardMaterial;
  readonly crackerTopMat: THREE.MeshStandardMaterial;
  readonly crackerDimpleMat: THREE.MeshStandardMaterial;
  readonly crackerSpringRedMat: THREE.MeshStandardMaterial;
  readonly bellGoldMat: THREE.MeshStandardMaterial;
  readonly ladleWoodMat: THREE.MeshStandardMaterial;

  // 6th-Addition pooled materials (barrels, logs, landmarks, power-ups)
  readonly barrelWoodMat: THREE.MeshStandardMaterial;
  readonly barrelBandMat: THREE.MeshStandardMaterial;
  readonly rollingPinHandleMat: THREE.MeshStandardMaterial;
  readonly toastCrustMat: THREE.MeshStandardMaterial;
  readonly toastCrumbMat: THREE.MeshStandardMaterial;
  readonly hoopGoldMat: THREE.MeshStandardMaterial;
  readonly hoopClearedMat: THREE.MeshStandardMaterial;
  readonly hoopHaloMat: THREE.MeshBasicMaterial;
  readonly powerUpUmbrellaAuraMat: THREE.MeshBasicMaterial;
  readonly powerUpMagnetRedMat: THREE.MeshStandardMaterial;
  readonly powerUpMagnetTipMat: THREE.MeshStandardMaterial;
  readonly powerUpMagnetAuraMat: THREE.MeshBasicMaterial;
  readonly powerUpMegaWaxMat: THREE.MeshStandardMaterial;
  readonly powerUpMegaAuraMat: THREE.MeshBasicMaterial;
  readonly logWoodMat: THREE.MeshStandardMaterial;

  // Pooled common prop geometries
  readonly wedgeBodyGeo: THREE.ExtrudeGeometry;
  readonly wedgeHoleGeo: THREE.SphereGeometry;
  readonly wedgeRingGeo: THREE.RingGeometry;

  readonly pinLatheGeo: THREE.LatheGeometry;
  readonly pinNeckRing1Geo: THREE.CylinderGeometry;
  readonly pinNeckRing2Geo: THREE.CylinderGeometry;
  readonly pinBaseBandGeo: THREE.CylinderGeometry;

  readonly torchBaseGeo: THREE.BoxGeometry;
  readonly torchCollarGeo: THREE.CylinderGeometry;
  readonly torchBrazierGeo: THREE.CylinderGeometry;
  readonly torchStrutGeo: THREE.BoxGeometry;
  readonly torchCapGeo: THREE.ConeGeometry;
  readonly flameOuterGeo: THREE.ConeGeometry;
  readonly flameInnerGeo: THREE.ConeGeometry;
  readonly flameHaloGeo: THREE.SphereGeometry;

  readonly bollardBaseGeo: THREE.CylinderGeometry;
  readonly bollardBodyGeo: THREE.CylinderGeometry;
  readonly bollardCapGeo: THREE.SphereGeometry;

  readonly bulbSocketGeo: THREE.CylinderGeometry;
  readonly bulbSphereGeo: THREE.SphereGeometry;
  readonly bulbHaloGeo: THREE.SphereGeometry;

  readonly railCapGeo: THREE.BoxGeometry;

  readonly milestoneBaseGeo: THREE.BoxGeometry;
  readonly milestoneMastGeo: THREE.CylinderGeometry;
  readonly milestoneFinialGeo: THREE.SphereGeometry;
  readonly milestoneArmGeo: THREE.BoxGeometry;
  readonly milestoneCageGeo: THREE.CylinderGeometry;
  readonly milestoneLanternCapGeo: THREE.ConeGeometry;
  readonly milestoneLanternCoreGeo: THREE.OctahedronGeometry;
  readonly milestoneFlagGeo: THREE.ShapeGeometry;
  readonly milestoneBeaconRingGeo: THREE.RingGeometry;

  // Pooled interactive obstacle geometries
  readonly butterChevronArmGeo: THREE.BoxGeometry;
  readonly crackerPadGeo: THREE.BoxGeometry;
  readonly crackerBorderLongGeo: THREE.BoxGeometry;
  readonly crackerBorderSideGeo: THREE.BoxGeometry;
  readonly crackerDimpleGeo: THREE.CylinderGeometry;
  readonly crackerSpringGeo: THREE.CylinderGeometry;
  readonly ferryPostGeo: THREE.BoxGeometry;
  readonly ferryLanternGeo: THREE.OctahedronGeometry;
  readonly pendulumRodGeo: THREE.CylinderGeometry;
  readonly pendulumBellBodyGeo: THREE.LatheGeometry;
  readonly pendulumBellClapperGeo: THREE.SphereGeometry;
  readonly pendulumLadleBowlGeo: THREE.SphereGeometry;
  readonly pendulumLadleRimGeo: THREE.TorusGeometry;

  // 6th-Addition pooled geometries
  readonly barrelBodyGeo: THREE.CylinderGeometry;
  readonly barrelBandGeo: THREE.CylinderGeometry;
  readonly rollingPinBodyGeo: THREE.CylinderGeometry;
  readonly rollingPinHandleGeo: THREE.CylinderGeometry;
  readonly hoopTorusGeo: THREE.TorusGeometry;
  readonly hoopHaloGeo: THREE.RingGeometry;
  readonly hoopBaseGeo: THREE.BoxGeometry;
  readonly powerUpAuraRingGeo: THREE.RingGeometry;
  readonly umbrellaStemGeo: THREE.CylinderGeometry;
  readonly umbrellaCanopyGeo: THREE.ConeGeometry;
  readonly umbrellaTipGeo: THREE.SphereGeometry;
  readonly magnetArcGeo: THREE.TorusGeometry;
  readonly magnetLegGeo: THREE.CylinderGeometry;
  readonly magnetTipGeo: THREE.CylinderGeometry;
  readonly megaGoudaGeo: THREE.CylinderGeometry;
  readonly megaCrownBandGeo: THREE.CylinderGeometry;
  readonly megaCrownSpikeGeo: THREE.ConeGeometry;
  readonly logCapRingGeo: THREE.TorusGeometry;
  readonly logAxleHubGeo: THREE.CylinderGeometry;

  private readonly allMaterials: THREE.Material[] = [];
  private readonly allGeometries: THREE.BufferGeometry[] = [];

  constructor(textures: GameTextures) {
    const regMat = <T extends THREE.Material>(m: T): T => {
      this.allMaterials.push(m);
      return m;
    };
    const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.allGeometries.push(g);
      return g;
    };

    this.woodMat = regMat(
      new THREE.MeshStandardMaterial({
        map: textures.woodMap,
        bumpMap: textures.woodBump,
        bumpScale: 0.035,
        roughnessMap: textures.woodRoughness,
        roughness: 0.78,
        metalness: 0.04,
      }),
    );

    this.darkTimberMat = regMat(
      new THREE.MeshStandardMaterial({
        map: textures.woodMap,
        bumpMap: textures.woodBump,
        bumpScale: 0.03,
        color: new THREE.Color('#7a5230'),
        roughness: 0.85,
        metalness: 0.05,
      }),
    );

    this.postWoodMat = regMat(
      new THREE.MeshStandardMaterial({
        map: textures.woodMap,
        color: new THREE.Color('#c88a4b'),
        roughness: 0.76,
        metalness: 0.04,
      }),
    );

    this.trimYellowMat = regMat(
      new THREE.MeshStandardMaterial({
        map: textures.trimYellowMap,
        roughness: 0.45,
        metalness: 0.06,
      }),
    );

    this.trimBlueMat = regMat(
      new THREE.MeshStandardMaterial({
        map: textures.trimBlueMap,
        roughness: 0.45,
        metalness: 0.06,
      }),
    );

    this.trimRedMat = regMat(
      new THREE.MeshStandardMaterial({
        map: textures.trimRedMap,
        roughness: 0.45,
        metalness: 0.06,
      }),
    );

    this.stripeRedWhiteMat = regMat(
      new THREE.MeshStandardMaterial({
        map: textures.stripeRedWhiteMap,
        roughness: 0.42,
        metalness: 0.05,
      }),
    );

    this.checkerRedWhiteMat = regMat(
      new THREE.MeshStandardMaterial({
        map: textures.checkerRedWhiteMap,
        roughness: 0.46,
        metalness: 0.05,
      }),
    );

    this.toyBlueMat = regMat(
      new THREE.MeshStandardMaterial({
        map: textures.toyBlueMap,
        roughness: 0.42,
        metalness: 0.06,
      }),
    );

    this.toyYellowMat = regMat(
      new THREE.MeshStandardMaterial({
        map: textures.toyYellowMap,
        roughness: 0.42,
        metalness: 0.06,
      }),
    );

    this.brassMat = regMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#e0a83b'),
        roughness: 0.28,
        metalness: 0.78,
      }),
    );

    this.ironMat = regMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#2c2e33'),
        roughness: 0.5,
        metalness: 0.7,
      }),
    );

    this.ropeMat = regMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#d2b07a'),
        roughness: 0.92,
        metalness: 0.0,
      }),
    );

    this.cableMat = regMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#2a2623'),
        roughness: 0.8,
        metalness: 0.2,
      }),
    );

    this.bulbMat = regMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#fff5cc'),
        emissive: new THREE.Color('#ffbe44'),
        emissiveIntensity: 2.2,
        roughness: 0.2,
      }),
    );

    this.bulbHaloMat = regMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#ffd36b'),
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      }),
    );

    this.flameOuterMat = regMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#ff7b1c'),
        transparent: true,
        opacity: 0.9,
      }),
    );

    this.flameInnerMat = regMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#fff3a8'),
      }),
    );

    this.flameHaloMat = regMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#ffae38'),
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
      }),
    );

    this.cheeseGoldMat = regMat(
      new THREE.MeshStandardMaterial({
        map: textures.cheeseSideMap,
        bumpMap: textures.cheeseSideBump,
        bumpScale: 0.025,
        color: new THREE.Color('#ffcf38'),
        emissive: new THREE.Color('#7a4500'),
        emissiveIntensity: 0.35,
        roughness: 0.34,
        metalness: 0.12,
      }),
    );

    this.cheeseRindMat = regMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#e89e18'),
        emissive: new THREE.Color('#663400'),
        emissiveIntensity: 0.28,
        roughness: 0.38,
        metalness: 0.14,
      }),
    );

    this.cheeseHoleMat = regMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#b56808'),
        roughness: 0.6,
        metalness: 0.05,
      }),
    );

    this.wedgeRingMat = regMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#ffe066'),
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );

    this.pinWhiteMat = regMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#fbf7ee'),
        roughness: 0.28,
        metalness: 0.06,
      }),
    );

    this.pinRedMat = regMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#e0322c'),
        roughness: 0.32,
        metalness: 0.06,
      }),
    );

    this.milestoneLanternUnlitMat = regMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#8d99ae'),
        emissive: new THREE.Color('#222833'),
        emissiveIntensity: 0.15,
        roughness: 0.25,
      }),
    );

    this.milestoneLanternLitMat = regMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#ffe47a'),
        emissive: new THREE.Color('#ffaa00'),
        emissiveIntensity: 2.6,
        roughness: 0.25,
      }),
    );

    this.milestoneFlagUnlitMat = regMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#e6e8ec'),
        emissive: new THREE.Color('#000000'),
        emissiveIntensity: 0.0,
        roughness: 0.45,
        side: THREE.DoubleSide,
      }),
    );

    this.milestoneFlagLitMat = regMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#ffd23f'),
        emissive: new THREE.Color('#ff9900'),
        emissiveIntensity: 0.9,
        roughness: 0.45,
        side: THREE.DoubleSide,
      }),
    );

    this.milestoneRingUnlitMat = regMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#a8c6e8'),
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );

    this.milestoneRingLitMat = regMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#ffd84d'),
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );

    // Interactive obstacle pooled materials
    this.butterSlabMat = regMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#ffdc4d'),
        emissive: new THREE.Color('#d48b00'),
        emissiveIntensity: 0.42,
        roughness: 0.16,
        metalness: 0.14,
      }),
    );

    this.butterRimMat = regMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#fff0a6'),
        emissive: new THREE.Color('#996200'),
        emissiveIntensity: 0.25,
        roughness: 0.24,
        metalness: 0.08,
      }),
    );

    this.butterChevronMat = regMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#fff9d6'),
        emissive: new THREE.Color('#ffae19'),
        emissiveIntensity: 1.5,
        roughness: 0.2,
        metalness: 0.05,
      }),
    );

    this.crackerTopMat = regMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#e6b368'),
        emissive: new THREE.Color('#4a2900'),
        emissiveIntensity: 0.12,
        roughness: 0.58,
        metalness: 0.04,
      }),
    );

    this.crackerDimpleMat = regMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#a46826'),
        roughness: 0.78,
        metalness: 0.02,
      }),
    );

    this.crackerSpringRedMat = regMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#e83b3b'),
        emissive: new THREE.Color('#661010'),
        emissiveIntensity: 0.28,
        roughness: 0.34,
        metalness: 0.16,
      }),
    );

    this.bellGoldMat = regMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#ffd046'),
        emissive: new THREE.Color('#664200'),
        emissiveIntensity: 0.25,
        roughness: 0.22,
        metalness: 0.82,
      }),
    );

    this.ladleWoodMat = regMat(
      new THREE.MeshStandardMaterial({
        map: textures.woodMap,
        color: new THREE.Color('#b66a38'),
        roughness: 0.52,
        metalness: 0.06,
      }),
    );

    // 6th-Addition pooled materials
    this.barrelWoodMat = regMat(
      new THREE.MeshStandardMaterial({
        map: textures.woodMap,
        bumpMap: textures.woodBump,
        bumpScale: 0.03,
        color: new THREE.Color('#a46434'),
        roughness: 0.68,
        metalness: 0.06,
      }),
    );

    this.barrelBandMat = regMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#2d3036'),
        roughness: 0.42,
        metalness: 0.78,
      }),
    );

    this.rollingPinHandleMat = regMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#d9382e'),
        roughness: 0.34,
        metalness: 0.08,
      }),
    );

    this.toastCrustMat = regMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#a85d22'),
        roughness: 0.72,
        metalness: 0.03,
      }),
    );

    this.toastCrumbMat = regMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#f4c873'),
        emissive: new THREE.Color('#6b3f00'),
        emissiveIntensity: 0.16,
        roughness: 0.62,
        metalness: 0.04,
      }),
    );

    this.hoopGoldMat = regMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#ffd43b'),
        emissive: new THREE.Color('#ff9e00'),
        emissiveIntensity: 0.95,
        roughness: 0.22,
        metalness: 0.62,
      }),
    );

    this.hoopClearedMat = regMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#fff9d6'),
        emissive: new THREE.Color('#ffe055'),
        emissiveIntensity: 2.3,
        roughness: 0.16,
        metalness: 0.4,
      }),
    );

    this.hoopHaloMat = regMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#ffe270'),
        transparent: true,
        opacity: 0.26,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );

    this.powerUpUmbrellaAuraMat = regMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#5ce1e6'),
        transparent: true,
        opacity: 0.52,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );

    this.powerUpMagnetRedMat = regMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#e63946'),
        emissive: new THREE.Color('#8c1420'),
        emissiveIntensity: 0.48,
        roughness: 0.28,
        metalness: 0.35,
      }),
    );

    this.powerUpMagnetTipMat = regMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#edf2f7'),
        emissive: new THREE.Color('#7ca3d6'),
        emissiveIntensity: 0.3,
        roughness: 0.2,
        metalness: 0.85,
      }),
    );

    this.powerUpMagnetAuraMat = regMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#ffd166'),
        transparent: true,
        opacity: 0.52,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );

    this.powerUpMegaWaxMat = regMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#e02d2d'),
        emissive: new THREE.Color('#7a1010'),
        emissiveIntensity: 0.38,
        roughness: 0.3,
        metalness: 0.14,
      }),
    );

    this.powerUpMegaAuraMat = regMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#ffbe0b'),
        transparent: true,
        opacity: 0.58,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );

    this.logWoodMat = regMat(
      new THREE.MeshStandardMaterial({
        map: textures.woodMap,
        bumpMap: textures.woodBump,
        bumpScale: 0.04,
        color: new THREE.Color('#ba7d42'),
        roughness: 0.72,
        metalness: 0.05,
      }),
    );

    // Pooled Swiss cheese wedge geometry (scale 1.15)
    const wScale = 1.15;
    const wRadius = 0.44 * wScale;
    const wHeight = 0.24 * wScale;
    const wSpread = 0.72;
    const wShape = new THREE.Shape();
    wShape.moveTo(0, 0);
    wShape.lineTo(wRadius, -wRadius * Math.sin(wSpread * 0.5));
    wShape.quadraticCurveTo(wRadius * 1.12, 0, wRadius, wRadius * Math.sin(wSpread * 0.5));
    wShape.closePath();
    const extrudeGeo = new THREE.ExtrudeGeometry(wShape, {
      depth: wHeight,
      bevelEnabled: true,
      bevelThickness: 0.032 * wScale,
      bevelSize: 0.028 * wScale,
      bevelSegments: 3,
      curveSegments: 10,
    });
    extrudeGeo.rotateX(-Math.PI / 2);
    extrudeGeo.translate(-wRadius * 0.55, -wHeight * 0.5, 0);
    this.wedgeBodyGeo = regGeo(extrudeGeo);
    this.wedgeHoleGeo = regGeo(new THREE.SphereGeometry(1, 8, 6));
    this.wedgeRingGeo = regGeo(new THREE.RingGeometry(0.46, 0.56, 22));

    // Pooled Bowling pin geometries
    const pinPts: THREE.Vector2[] = [
      new THREE.Vector2(0.0, -0.45),
      new THREE.Vector2(0.115, -0.45),
      new THREE.Vector2(0.155, -0.31),
      new THREE.Vector2(0.165, -0.16),
      new THREE.Vector2(0.13, 0.02),
      new THREE.Vector2(0.072, 0.16),
      new THREE.Vector2(0.068, 0.25),
      new THREE.Vector2(0.095, 0.34),
      new THREE.Vector2(0.085, 0.41),
      new THREE.Vector2(0.04, 0.445),
      new THREE.Vector2(0.0, 0.45),
    ];
    this.pinLatheGeo = regGeo(new THREE.LatheGeometry(pinPts, 16));
    this.pinNeckRing1Geo = regGeo(new THREE.CylinderGeometry(0.074, 0.084, 0.055, 14));
    this.pinNeckRing2Geo = regGeo(new THREE.CylinderGeometry(0.073, 0.073, 0.045, 14));
    this.pinBaseBandGeo = regGeo(new THREE.CylinderGeometry(0.164, 0.162, 0.07, 14));

    // Pooled Torch fixture geometries
    this.torchBaseGeo = regGeo(createTiledBoxGeometry(0.32, 0.16, 0.32, 1.2, 1.2));
    this.torchCollarGeo = regGeo(new THREE.CylinderGeometry(0.15, 0.12, 0.14, 8));
    this.torchBrazierGeo = regGeo(new THREE.CylinderGeometry(0.19, 0.13, 0.14, 8));
    this.torchStrutGeo = regGeo(new THREE.BoxGeometry(0.028, 0.36, 0.028));
    this.torchCapGeo = regGeo(new THREE.ConeGeometry(0.24, 0.18, 8));
    this.flameOuterGeo = regGeo(new THREE.ConeGeometry(0.11, 0.32, 7));
    this.flameInnerGeo = regGeo(new THREE.ConeGeometry(0.06, 0.2, 6));
    this.flameHaloGeo = regGeo(new THREE.SphereGeometry(0.32, 8, 6));

    // Pooled standard Bollard geometries (height 0.92, radius 0.24)
    const bR = 0.24;
    const bBodyH = 0.92 - 0.18;
    this.bollardBaseGeo = regGeo(new THREE.CylinderGeometry(bR * 1.18, bR * 1.28, 0.12, 10));
    this.bollardBodyGeo = regGeo(new THREE.CylinderGeometry(bR * 0.68, bR * 0.98, bBodyH, 14));
    this.bollardCapGeo = regGeo(new THREE.SphereGeometry(bR * 0.68, 12, 8));

    // Pooled String Light bulb geometries
    this.bulbSocketGeo = regGeo(new THREE.CylinderGeometry(0.032, 0.038, 0.08, 8));
    this.bulbSphereGeo = regGeo(new THREE.SphereGeometry(0.085, 8, 6));
    this.bulbHaloGeo = regGeo(new THREE.SphereGeometry(0.24, 8, 6));

    // Pooled Rail cap
    this.railCapGeo = regGeo(new THREE.BoxGeometry(0.2, 0.07, 0.2));

    // Pooled Milestone post geometries
    this.milestoneBaseGeo = regGeo(createTiledBoxGeometry(0.46, 0.22, 0.46, 1.2, 1.2));
    this.milestoneMastGeo = regGeo(new THREE.CylinderGeometry(0.085, 0.11, 3.1, 10));
    this.milestoneFinialGeo = regGeo(new THREE.SphereGeometry(0.15, 10, 8));
    this.milestoneArmGeo = regGeo(new THREE.BoxGeometry(0.75, 0.08, 0.08));
    this.milestoneCageGeo = regGeo(new THREE.CylinderGeometry(0.18, 0.14, 0.34, 6, 1, true));
    this.milestoneLanternCapGeo = regGeo(new THREE.ConeGeometry(0.22, 0.16, 6));
    this.milestoneLanternCoreGeo = regGeo(new THREE.OctahedronGeometry(0.14, 1));
    const flagShape = new THREE.Shape();
    flagShape.moveTo(0, 0.26);
    flagShape.lineTo(1.05, 0.06);
    flagShape.lineTo(0.84, -0.02);
    flagShape.lineTo(1.05, -0.14);
    flagShape.lineTo(0, -0.26);
    flagShape.closePath();
    this.milestoneFlagGeo = regGeo(new THREE.ShapeGeometry(flagShape));
    this.milestoneBeaconRingGeo = regGeo(new THREE.RingGeometry(1.45, 1.72, 26));

    // Pooled interactive obstacle geometries
    this.butterChevronArmGeo = regGeo(new THREE.BoxGeometry(0.18, 0.045, 0.78));
    this.crackerPadGeo = regGeo(new THREE.BoxGeometry(2.36, 0.16, 2.36));
    this.crackerBorderLongGeo = regGeo(new THREE.BoxGeometry(2.6, 0.22, 0.16));
    this.crackerBorderSideGeo = regGeo(new THREE.BoxGeometry(0.16, 0.22, 2.32));
    this.crackerDimpleGeo = regGeo(new THREE.CylinderGeometry(0.072, 0.072, 0.03, 10));
    this.crackerSpringGeo = regGeo(new THREE.CylinderGeometry(0.12, 0.15, 0.22, 10));

    this.ferryPostGeo = regGeo(new THREE.BoxGeometry(0.13, 0.85, 0.13));
    this.ferryLanternGeo = regGeo(new THREE.OctahedronGeometry(0.15, 1));

    this.pendulumRodGeo = regGeo(new THREE.CylinderGeometry(0.065, 0.075, 3.35, 10));
    const bellPts: THREE.Vector2[] = [
      new THREE.Vector2(0.0, 0.44),
      new THREE.Vector2(0.15, 0.42),
      new THREE.Vector2(0.24, 0.30),
      new THREE.Vector2(0.30, 0.10),
      new THREE.Vector2(0.38, -0.18),
      new THREE.Vector2(0.48, -0.36),
      new THREE.Vector2(0.44, -0.42),
      new THREE.Vector2(0.34, -0.36),
      new THREE.Vector2(0.26, -0.16),
      new THREE.Vector2(0.0, -0.12),
    ];
    this.pendulumBellBodyGeo = regGeo(new THREE.LatheGeometry(bellPts, 18));
    this.pendulumBellClapperGeo = regGeo(new THREE.SphereGeometry(0.14, 10, 8));
    this.pendulumLadleBowlGeo = regGeo(
      new THREE.SphereGeometry(0.46, 16, 12, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55),
    );
    this.pendulumLadleRimGeo = regGeo(new THREE.TorusGeometry(0.46, 0.055, 8, 20));

    // 6th-Addition pooled geometries
    const barrelBody = new THREE.CylinderGeometry(0.39, 0.39, 1.24, 14);
    barrelBody.rotateZ(Math.PI * 0.5);
    this.barrelBodyGeo = regGeo(barrelBody);

    const barrelBand = new THREE.CylinderGeometry(0.415, 0.415, 0.11, 14);
    barrelBand.rotateZ(Math.PI * 0.5);
    this.barrelBandGeo = regGeo(barrelBand);

    const rollingPinBody = new THREE.CylinderGeometry(0.34, 0.34, 2.1, 14);
    rollingPinBody.rotateZ(Math.PI * 0.5);
    this.rollingPinBodyGeo = regGeo(rollingPinBody);

    const rollingPinHandle = new THREE.CylinderGeometry(0.11, 0.13, 0.46, 10);
    rollingPinHandle.rotateZ(Math.PI * 0.5);
    this.rollingPinHandleGeo = regGeo(rollingPinHandle);

    this.hoopTorusGeo = regGeo(new THREE.TorusGeometry(2.05, 0.13, 12, 32));
    this.hoopHaloGeo = regGeo(new THREE.RingGeometry(1.75, 2.18, 28));
    this.hoopBaseGeo = regGeo(new THREE.BoxGeometry(0.95, 0.24, 0.46));

    this.powerUpAuraRingGeo = regGeo(new THREE.RingGeometry(0.55, 0.74, 24));
    this.umbrellaStemGeo = regGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.92, 8));
    this.umbrellaCanopyGeo = regGeo(new THREE.ConeGeometry(0.54, 0.32, 12));
    this.umbrellaTipGeo = regGeo(new THREE.SphereGeometry(0.055, 8, 6));
    this.magnetArcGeo = regGeo(new THREE.TorusGeometry(0.3, 0.092, 10, 20, Math.PI));
    this.magnetLegGeo = regGeo(new THREE.CylinderGeometry(0.092, 0.092, 0.26, 10));
    this.magnetTipGeo = regGeo(new THREE.CylinderGeometry(0.095, 0.095, 0.12, 10));

    const megaGouda = new THREE.CylinderGeometry(0.4, 0.4, 0.24, 18);
    megaGouda.rotateZ(Math.PI * 0.5);
    this.megaGoudaGeo = regGeo(megaGouda);
    this.megaCrownBandGeo = regGeo(new THREE.CylinderGeometry(0.21, 0.17, 0.11, 8));
    this.megaCrownSpikeGeo = regGeo(new THREE.ConeGeometry(0.06, 0.17, 6));

    const logCapRing = new THREE.TorusGeometry(0.68, 0.06, 8, 20);
    logCapRing.rotateY(Math.PI * 0.5);
    this.logCapRingGeo = regGeo(logCapRing);

    const logAxleHub = new THREE.CylinderGeometry(0.16, 0.16, 0.32, 10);
    logAxleHub.rotateZ(Math.PI * 0.5);
    this.logAxleHubGeo = regGeo(logAxleHub);
  }

  getTrimMat(variant: TrimVariant): THREE.Material | null {
    if (variant === 'yellow') return this.trimYellowMat;
    if (variant === 'blue') return this.trimBlueMat;
    if (variant === 'red') return this.trimRedMat;
    return null;
  }

  dispose(): void {
    for (const geo of this.allGeometries) {
      geo.dispose();
    }
    for (const mat of this.allMaterials) {
      mat.dispose();
    }
    this.allGeometries.length = 0;
    this.allMaterials.length = 0;
  }
}

export function getTierInfo(segmentIndex: number): DifficultyTierInfo {
  const difficulty = 1 - Math.exp(-segmentIndex / 14);
  if (segmentIndex <= 0) {
    return { tier: 1, name: 'Start Plaza', difficulty: 0, segmentIndex: 0 };
  }
  if (segmentIndex <= 4) {
    return { tier: 1, name: 'Breeze Boardwalk', difficulty, segmentIndex };
  }
  if (segmentIndex <= 9) {
    return { tier: 2, name: 'Sunny Sky Steps', difficulty, segmentIndex };
  }
  if (segmentIndex <= 15) {
    return { tier: 3, name: 'Cloud Bridges', difficulty, segmentIndex };
  }
  if (segmentIndex <= 24) {
    return { tier: 4, name: 'Skyway Gauntlet', difficulty, segmentIndex };
  }
  const endlessTier = 5 + Math.floor((segmentIndex - 25) / 10);
  return { tier: endlessTier, name: 'Nimbus Mastery', difficulty, segmentIndex };
}

function pickWeighted<T>(entries: readonly [T, number][], rng: () => number): T {
  let total = 0;
  for (let i = 0; i < entries.length; i++) total += entries[i][1];
  let roll = rng() * total;
  for (let i = 0; i < entries.length; i++) {
    roll -= entries[i][1];
    if (roll <= 0) return entries[i][0];
  }
  return entries[entries.length - 1][0];
}

export function chooseNextArchetype(
  segmentIndex: number,
  prevArchetype: ChunkArchetype | null,
  rng: () => number,
): ChunkArchetype {
  if (segmentIndex <= 0) return 'StartPlaza';
  // Curated very easy onboarding sequence for Segments 1-4 (ZERO mandatory gaps on 1-3, first gentle 1.2m hop on 4)
  if (segmentIndex === 1) return 'WideBoardwalk';
  if (segmentIndex === 2) return 'GentleRampClimb';
  if (segmentIndex === 3) return 'WideBoardwalk';
  if (segmentIndex === 4) return 'WideBoardwalk';

  // Milestone introductions in Tier 2 & 3 so players meet every fun mechanic smoothly
  if (segmentIndex === 5) return 'SkySteps';
  if (segmentIndex === 6) return 'BowlingAlley';
  if (segmentIndex === 7) return 'EscalatingRamps';
  if (segmentIndex === 8) return 'BankedTrack';
  if (segmentIndex === 10) return 'PlankBridge';
  if (segmentIndex === 11) return 'CloudFerry';
  if (segmentIndex === 12) return 'RollingLogs';
  if (segmentIndex === 13) return 'SeesawCrossing';
  if (segmentIndex === 14) return 'SlalomDeck';
  if (segmentIndex === 15) return 'SplitPath';

  let pool: [ChunkArchetype, number][];
  if (segmentIndex <= 9) {
    // Tier 2: Sunny Sky Steps (Easy)
    pool = [
      ['SkySteps', 2.6],
      ['EscalatingRamps', 2.4],
      ['BankedTrack', 2.4],
      ['BowlingAlley', 2.0],
      ['SlalomDeck', 1.8],
      ['GentleRampClimb', 1.8],
      ['WideBoardwalk', 1.0],
    ];
  } else if (segmentIndex <= 15) {
    // Tier 3: Cloud Bridges (Medium)
    pool = [
      ['PlankBridge', 2.2],
      ['CloudFerry', 2.2],
      ['RollingLogs', 2.2],
      ['EscalatingRamps', 2.2],
      ['BankedTrack', 2.3],
      ['SeesawCrossing', 1.9],
      ['SplitPath', 1.9],
      ['SkySteps', 1.7],
      ['BowlingAlley', 1.4],
      ['SlalomDeck', 1.8],
      ['GentleRampClimb', 1.2],
    ];
  } else if (segmentIndex <= 24) {
    // Tier 4: Skyway Gauntlet (Med-Hard)
    pool = [
      ['EscalatingRamps', 2.4],
      ['BankedTrack', 2.5],
      ['RollingLogs', 2.3],
      ['PlankBridge', 2.0],
      ['CloudFerry', 2.2],
      ['SkySteps', 2.1],
      ['SlalomDeck', 2.1],
      ['SeesawCrossing', 1.8],
      ['SplitPath', 1.9],
      ['GentleRampClimb', 1.5],
      ['BowlingAlley', 1.4],
      ['WideBoardwalk', 0.7],
    ];
  } else {
    // Tier 5+: Nimbus Mastery (Hard -> Endless)
    pool = [
      ['EscalatingRamps', 2.5],
      ['BankedTrack', 2.6],
      ['RollingLogs', 2.4],
      ['PlankBridge', 2.0],
      ['CloudFerry', 2.3],
      ['SkySteps', 2.2],
      ['SlalomDeck', 2.1],
      ['SeesawCrossing', 1.9],
      ['SplitPath', 2.0],
      ['GentleRampClimb', 1.6],
      ['BowlingAlley', 1.4],
      ['WideBoardwalk', 0.6],
    ];
  }

  const filtered = pool.filter(([arch]) => arch !== prevArchetype);
  return pickWeighted(filtered.length > 0 ? filtered : pool, rng);
}

function pickTurnDelta(currentYaw: number, maxStepRad: number, rng: () => number): number {
  let raw = (rng() * 2 - 1) * maxStepRad;
  // Bias gently back toward -Z whenever straying far laterally
  if (currentYaw > 0.52) {
    raw = -(0.35 + rng() * 0.65) * maxStepRad;
  } else if (currentYaw < -0.52) {
    raw = (0.35 + rng() * 0.65) * maxStepRad;
  }
  const nextYaw = clamp(currentYaw + raw, -MAX_YAW_RAD, MAX_YAW_RAD);
  return nextYaw - currentYaw;
}

function pickElevationTarget(
  currentY: number,
  maxDelta: number,
  rng: () => number,
  preferClimb = false,
): number {
  let dy: number;
  if (currentY >= MAX_ELEV_Y - 5.5) {
    dy = -(0.45 + rng() * 0.55) * maxDelta;
  } else if (currentY <= MIN_ELEV_Y + 3.0) {
    dy = (0.35 + rng() * 0.65) * maxDelta;
  } else if (currentY > 14 && rng() < 0.24) {
    // Occasional gentle valley descent so tall climbs up to 44m feel dramatic and fair
    dy = -(0.35 + rng() * 0.55) * maxDelta;
  } else if (preferClimb) {
    dy = (0.25 + rng() * 0.75) * maxDelta;
  } else {
    dy = (rng() * 2 - 1) * maxDelta;
  }
  return clamp(currentY + dy, MIN_ELEV_Y, MAX_ELEV_Y);
}

/**
 * Modular chunk builder scoped to one CourseChunk so every chunk-local geometry
 * and Rapier entity is automatically recorded for leak-free disposal.
 */
class ChunkBuilder {
  readonly group = new THREE.Group();
  readonly stepZones: ChunkStepZone[] = [];
  readonly wedges: ChunkWedge[] = [];
  readonly pins: ChunkBowlingPin[] = [];
  readonly seesaws: ChunkSeesaw[] = [];
  readonly boostPads: ChunkBoostPad[] = [];
  readonly bouncePads: ChunkBouncePad[] = [];
  readonly ferries: ChunkMovingFerry[] = [];
  readonly pendulums: ChunkPendulum[] = [];
  readonly barrels: ChunkRollingBarrel[] = [];
  readonly rollingLogs: ChunkRollingLog[] = [];
  readonly hoops: ChunkCircusHoop[] = [];
  readonly powerUps: ChunkPowerUp[] = [];
  readonly flames: ChunkAnimatedFlame[] = [];
  readonly bulbs: ChunkTwinkleBulb[] = [];
  readonly spineSamples: SpineSample[] = [];
  readonly localGeometries: THREE.BufferGeometry[] = [];
  readonly colliders: RAPIER.Collider[] = [];
  readonly rigidBodies: RAPIER.RigidBody[] = [];
  readonly joints: RAPIER.ImpulseJoint[] = [];

  milestone: ChunkMilestone | null = null;
  landmark: ChunkLandmarkInfo | null = null;
  strikeWorldPos: Vec3 | null = null;
  minDeckY: number;

  readonly pool: CourseAssetPool;
  private readonly segmentIndex: number;
  private readonly physics: EndlessCoursePhysicsAdapter;
  private readonly allocators: ChunkIdAllocators;

  constructor(
    segmentIndex: number,
    entryY: number,
    pool: CourseAssetPool,
    physics: EndlessCoursePhysicsAdapter,
    allocators: ChunkIdAllocators,
  ) {
    this.segmentIndex = segmentIndex;
    this.minDeckY = entryY;
    this.pool = pool;
    this.physics = physics;
    this.allocators = allocators;
    this.group.name = `CourseChunk_${segmentIndex}`;
  }

  trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.localGeometries.push(geo);
    return geo;
  }

  addSpineLine(start: Vec3, end: Vec3, yaw: number, startDist: number, endDist: number): void {
    const horiz = Math.hypot(end.x - start.x, end.z - start.z);
    const steps = Math.max(1, Math.ceil(horiz / 2.2));
    for (let i = 0; i <= steps; i++) {
      if (i === 0 && this.spineSamples.length > 0) continue;
      const t = i / steps;
      this.spineSamples.push({
        x: lerp(start.x, end.x, t),
        y: lerp(start.y, end.y, t),
        z: lerp(start.z, end.z, t),
        yaw,
        dist: lerp(startDist, endDist, t),
      });
    }
  }

  addDeck(opts: {
    centerX: number;
    topY: number;
    centerZ: number;
    width: number;
    length: number;
    thickness?: number;
    yaw?: number;
    frontTrim?: TrimVariant;
    sideTrim?: TrimVariant;
    backTrim?: TrimVariant;
    addJoists?: boolean;
    friction?: number;
    registerStep?: boolean;
    startDist?: number;
    endDist?: number;
    isGapLanding?: boolean;
    initiallyVisited?: boolean;
    isSafeRecovery?: boolean;
    surfaceMaterial?: THREE.Material;
    isBankedTrack?: boolean;
  }): THREE.Group {
    const thickness = opts.thickness ?? DECK_THICKNESS;
    const yaw = opts.yaw ?? 0;
    const friction = opts.friction ?? 1.05;
    const centerY = opts.topY - thickness * 0.5;
    const q = quatFromEulerYXZ(0, yaw);

    if (opts.topY < this.minDeckY) {
      this.minDeckY = opts.topY;
    }

    const deckGroup = new THREE.Group();
    deckGroup.position.set(opts.centerX, centerY, opts.centerZ);
    deckGroup.quaternion.copy(q);

    const slabGeo = this.trackGeo(createTiledBoxGeometry(opts.width, thickness, opts.length));
    const slabMesh = new THREE.Mesh(slabGeo, opts.surfaceMaterial ?? this.pool.woodMat);
    slabMesh.castShadow = true;
    slabMesh.receiveShadow = true;
    deckGroup.add(slabMesh);

    if (opts.addJoists !== false) {
      const joistDepth = 0.26;
      const joistY = -thickness * 0.5 - joistDepth * 0.5 + 0.02;
      const beamCount = Math.max(2, Math.floor(opts.width / 2.8) + 1);
      const joistGeo = this.trackGeo(
        createTiledBoxGeometry(0.24, joistDepth, Math.max(0.4, opts.length - 0.35), 2.0, 2.0),
      );
      for (let i = 0; i < beamCount; i++) {
        const t = beamCount === 1 ? 0.5 : i / (beamCount - 1);
        const bx = (t - 0.5) * Math.max(0.4, opts.width - 0.7);
        const joist = new THREE.Mesh(joistGeo, this.pool.darkTimberMat);
        joist.position.set(bx, joistY, 0);
        joist.castShadow = true;
        joist.receiveShadow = true;
        deckGroup.add(joist);
      }

      const crossCount = Math.max(2, Math.floor(opts.length / 4.0) + 1);
      const crossGeo = this.trackGeo(
        createTiledBoxGeometry(Math.max(0.4, opts.width - 0.3), 0.22, 0.24, 2.0, 2.0),
      );
      for (let i = 0; i < crossCount; i++) {
        const t = crossCount === 1 ? 0.5 : i / (crossCount - 1);
        const bz = (t - 0.5) * Math.max(0.4, opts.length - 0.7);
        const cross = new THREE.Mesh(crossGeo, this.pool.darkTimberMat);
        cross.position.set(0, joistY - 0.02, bz);
        cross.castShadow = true;
        deckGroup.add(cross);
      }
    }

    const trimH = Math.min(0.28, thickness * 0.55);
    const trimD = 0.14;
    const trimY = thickness * 0.5 - trimH * 0.5 - 0.005;

    const fMat = this.pool.getTrimMat(opts.frontTrim ?? 'none');
    if (fMat) {
      const geo = this.trackGeo(
        createTiledBoxGeometry(opts.width + trimD * 1.4, trimH, trimD, TRIM_TILE, TRIM_TILE),
      );
      const mesh = new THREE.Mesh(geo, fMat);
      mesh.position.set(0, trimY, -opts.length * 0.5 - trimD * 0.45);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      deckGroup.add(mesh);
    }

    const bMat = this.pool.getTrimMat(opts.backTrim ?? 'none');
    if (bMat) {
      const geo = this.trackGeo(
        createTiledBoxGeometry(opts.width + trimD * 1.4, trimH, trimD, TRIM_TILE, TRIM_TILE),
      );
      const mesh = new THREE.Mesh(geo, bMat);
      mesh.position.set(0, trimY, opts.length * 0.5 + trimD * 0.45);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      deckGroup.add(mesh);
    }

    const sMat = this.pool.getTrimMat(opts.sideTrim ?? 'none');
    if (sMat) {
      const sideGeo = this.trackGeo(
        createTiledBoxGeometry(trimD, trimH, opts.length + trimD * 0.8, TRIM_TILE, TRIM_TILE),
      );
      for (const side of [-1, 1]) {
        const mesh = new THREE.Mesh(sideGeo, sMat);
        mesh.position.set(side * (opts.width * 0.5 + trimD * 0.45), trimY, 0);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        deckGroup.add(mesh);
      }
    }

    this.group.add(deckGroup);

    const collider = this.physics.addStaticBox(
      { x: opts.centerX, y: centerY, z: opts.centerZ },
      { x: opts.width * 0.5, y: thickness * 0.5, z: opts.length * 0.5 },
      toQuat(q),
      friction,
    );
    this.colliders.push(collider);

    if (opts.registerStep !== false) {
      this.stepZones.push({
        id: this.allocators.nextStepId(),
        segmentIndex: this.segmentIndex,
        centerX: opts.centerX,
        centerZ: opts.centerZ,
        yaw,
        halfWidth: opts.width * 0.5,
        halfLength: opts.length * 0.5,
        startTopY: opts.topY,
        endTopY: opts.topY,
        minTopY: opts.topY,
        maxTopY: opts.topY,
        startDist: opts.startDist ?? 0,
        endDist: opts.endDist ?? opts.length,
        isGapLanding: opts.isGapLanding ?? false,
        visited: opts.initiallyVisited ?? false,
        isSafeRecovery: opts.isSafeRecovery ?? true,
        isBankedTrack: opts.isBankedTrack ?? false,
      });
    }

    return deckGroup;
  }

  addRamp(opts: {
    startTop: Vec3;
    endTop: Vec3;
    width: number;
    thickness?: number;
    sideTrim?: TrimVariant;
    friction?: number;
    registerStep?: boolean;
    startDist?: number;
    endDist?: number;
    isGapLanding?: boolean;
    isSafeRecovery?: boolean;
  }): THREE.Group {
    const thickness = opts.thickness ?? 0.52;
    const sideTrim = opts.sideTrim ?? 'yellow';
    const friction = opts.friction ?? 1.15;

    const dx = opts.endTop.x - opts.startTop.x;
    const dz = opts.endTop.z - opts.startTop.z;
    const horizDist = Math.max(0.5, Math.hypot(dx, dz));
    const maxDy = horizDist * MAX_SLOPE_TAN;
    const rawDy = opts.endTop.y - opts.startTop.y;
    const dy = clamp(rawDy, -maxDy, maxDy);
    const clampedEndY = opts.startTop.y + dy;

    const slopeLen = Math.hypot(horizDist, dy);
    const yaw = Math.atan2(-dx, -dz);
    const pitch = Math.atan2(dy, horizDist);

    this.minDeckY = Math.min(this.minDeckY, opts.startTop.y, clampedEndY);

    const q = quatFromEulerYXZ(pitch, yaw);
    const upNormal = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    const midTop = new THREE.Vector3(
      (opts.startTop.x + opts.endTop.x) * 0.5,
      (opts.startTop.y + clampedEndY) * 0.5,
      (opts.startTop.z + opts.endTop.z) * 0.5,
    );
    const center = midTop.clone().addScaledVector(upNormal, -thickness * 0.5);

    const rampGroup = new THREE.Group();
    rampGroup.position.copy(center);
    rampGroup.quaternion.copy(q);

    const slabGeo = this.trackGeo(
      createTiledBoxGeometry(opts.width, thickness, slopeLen, WOOD_TILE_U, WOOD_TILE_V),
    );
    const slabMesh = new THREE.Mesh(slabGeo, this.pool.woodMat);
    slabMesh.castShadow = true;
    slabMesh.receiveShadow = true;
    rampGroup.add(slabMesh);

    const railCount = opts.width >= 3 ? 2 : 1;
    const beamGeo = this.trackGeo(
      createTiledBoxGeometry(0.22, 0.24, Math.max(0.6, slopeLen - 0.3), 2.0, 2.0),
    );
    for (let i = 0; i < railCount; i++) {
      const rx = railCount === 1 ? 0 : (i === 0 ? -1 : 1) * (opts.width * 0.34);
      const beam = new THREE.Mesh(beamGeo, this.pool.darkTimberMat);
      beam.position.set(rx, -thickness * 0.5 - 0.1, 0);
      beam.castShadow = true;
      rampGroup.add(beam);
    }

    const sMat = this.pool.getTrimMat(sideTrim);
    if (sMat) {
      const trimH = Math.min(0.24, thickness * 0.55);
      const trimD = 0.12;
      const trimGeo = this.trackGeo(
        createTiledBoxGeometry(trimD, trimH, slopeLen, TRIM_TILE, TRIM_TILE),
      );
      for (const side of [-1, 1]) {
        const trim = new THREE.Mesh(trimGeo, sMat);
        trim.position.set(
          side * (opts.width * 0.5 + trimD * 0.45),
          thickness * 0.5 - trimH * 0.5 - 0.005,
          0,
        );
        trim.castShadow = true;
        trim.receiveShadow = true;
        rampGroup.add(trim);
      }
    }

    this.group.add(rampGroup);

    const collider = this.physics.addStaticBox(
      { x: center.x, y: center.y, z: center.z },
      { x: opts.width * 0.5, y: thickness * 0.5, z: slopeLen * 0.5 },
      toQuat(q),
      friction,
    );
    this.colliders.push(collider);

    if (opts.registerStep !== false) {
      this.stepZones.push({
        id: this.allocators.nextStepId(),
        segmentIndex: this.segmentIndex,
        centerX: midTop.x,
        centerZ: midTop.z,
        yaw,
        halfWidth: opts.width * 0.5,
        halfLength: horizDist * 0.5,
        startTopY: opts.startTop.y,
        endTopY: clampedEndY,
        minTopY: Math.min(opts.startTop.y, clampedEndY),
        maxTopY: Math.max(opts.startTop.y, clampedEndY),
        startDist: opts.startDist ?? 0,
        endDist: opts.endDist ?? horizDist,
        isGapLanding: opts.isGapLanding ?? false,
        visited: false,
        isSafeRecovery: opts.isSafeRecovery ?? true,
      });
    }

    return rampGroup;
  }

  addTorchPost(pos: Vec3, height = 1.6, addCollider = false): THREE.Group {
    const torch = new THREE.Group();
    torch.position.set(pos.x, pos.y, pos.z);

    const base = new THREE.Mesh(this.pool.torchBaseGeo, this.pool.darkTimberMat);
    base.position.y = 0.08;
    base.castShadow = true;
    base.receiveShadow = true;
    torch.add(base);

    const postGeo = this.trackGeo(createTiledBoxGeometry(0.18, height, 0.18, 1.2, 1.8));
    const post = new THREE.Mesh(postGeo, this.pool.postWoodMat);
    post.position.y = 0.12 + height * 0.5;
    post.castShadow = true;
    post.receiveShadow = true;
    torch.add(post);

    const topY = 0.12 + height;

    const collar = new THREE.Mesh(this.pool.torchCollarGeo, this.pool.brassMat);
    collar.position.y = topY + 0.04;
    collar.castShadow = true;
    torch.add(collar);

    const brazier = new THREE.Mesh(this.pool.torchBrazierGeo, this.pool.ironMat);
    brazier.position.y = topY + 0.15;
    brazier.castShadow = true;
    torch.add(brazier);

    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const strut = new THREE.Mesh(this.pool.torchStrutGeo, this.pool.ironMat);
      strut.position.set(Math.cos(ang) * 0.14, topY + 0.38, Math.sin(ang) * 0.14);
      torch.add(strut);
    }

    const cap = new THREE.Mesh(this.pool.torchCapGeo, this.pool.brassMat);
    cap.position.y = topY + 0.62;
    cap.castShadow = true;
    torch.add(cap);

    const flameBaseY = topY + 0.25;
    const outerFlame = new THREE.Mesh(this.pool.flameOuterGeo, this.pool.flameOuterMat);
    outerFlame.position.y = flameBaseY + 0.11;
    torch.add(outerFlame);

    const innerFlame = new THREE.Mesh(this.pool.flameInnerGeo, this.pool.flameInnerMat);
    innerFlame.position.y = flameBaseY + 0.08;
    torch.add(innerFlame);

    const halo = new THREE.Mesh(this.pool.flameHaloGeo, this.pool.flameHaloMat);
    halo.position.y = flameBaseY + 0.14;
    torch.add(halo);

    this.flames.push({
      outer: outerFlame,
      inner: innerFlame,
      halo,
      baseY: flameBaseY,
      phase: this.segmentIndex * 2.13 + this.flames.length * 1.37 + pos.x * 0.3,
    });

    if (addCollider) {
      this.colliders.push(
        this.physics.addStaticCylinder(
          { x: pos.x, y: pos.y + height * 0.5, z: pos.z },
          height * 0.5,
          0.16,
          undefined,
          0.5,
        ),
      );
    }

    this.group.add(torch);
    return torch;
  }

  addBollard(pos: Vec3, withCollider = true): THREE.Group {
    const height = 0.92;
    const radius = 0.24;
    const bodyH = height - 0.18;

    const g = new THREE.Group();
    g.position.set(pos.x, pos.y, pos.z);

    const base = new THREE.Mesh(this.pool.bollardBaseGeo, this.pool.ironMat);
    base.position.y = 0.06;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    const body = new THREE.Mesh(this.pool.bollardBodyGeo, this.pool.stripeRedWhiteMat);
    body.position.y = 0.12 + bodyH * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const cap = new THREE.Mesh(this.pool.bollardCapGeo, this.pool.pinRedMat);
    cap.position.y = 0.12 + bodyH;
    cap.castShadow = true;
    g.add(cap);

    if (withCollider) {
      this.colliders.push(
        this.physics.addStaticCylinder(
          { x: pos.x, y: pos.y + height * 0.5, z: pos.z },
          height * 0.5,
          radius * 0.95,
          undefined,
          0.5,
        ),
      );
    }

    this.group.add(g);
    return g;
  }

  addStripedPillar(pos: Vec3, height = 5.4, radius = 0.36): THREE.Group {
    const g = new THREE.Group();
    g.position.set(pos.x, pos.y, pos.z);

    const plinthGeo = this.trackGeo(
      createTiledBoxGeometry(radius * 2.7, 0.36, radius * 2.7, 1.5, 1.5),
    );
    const plinth = new THREE.Mesh(plinthGeo, this.pool.darkTimberMat);
    plinth.position.y = 0.18;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    g.add(plinth);

    const colH = height - 0.55;
    const colGeo = this.trackGeo(new THREE.CylinderGeometry(radius * 0.92, radius, colH, 16));
    const uv = colGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * 1.5, uv.getY(i) * (colH / 1.6));
    }
    uv.needsUpdate = true;

    const col = new THREE.Mesh(colGeo, this.pool.stripeRedWhiteMat);
    col.position.y = 0.36 + colH * 0.5;
    col.castShadow = true;
    col.receiveShadow = true;
    g.add(col);

    const ringBotGeo = this.trackGeo(new THREE.TorusGeometry(radius * 1.02, 0.055, 8, 16));
    const ringBot = new THREE.Mesh(ringBotGeo, this.pool.brassMat);
    ringBot.rotation.x = Math.PI / 2;
    ringBot.position.y = 0.4;
    g.add(ringBot);

    const ringTopGeo = this.trackGeo(new THREE.TorusGeometry(radius * 0.96, 0.06, 8, 16));
    const ringTop = new THREE.Mesh(ringTopGeo, this.pool.brassMat);
    ringTop.rotation.x = Math.PI / 2;
    ringTop.position.y = height - 0.2;
    g.add(ringTop);

    const finialGeo = this.trackGeo(new THREE.SphereGeometry(radius * 0.72, 12, 10));
    const finial = new THREE.Mesh(finialGeo, this.pool.brassMat);
    finial.position.y = height + 0.08;
    finial.castShadow = true;
    g.add(finial);

    this.colliders.push(
      this.physics.addStaticCylinder(
        { x: pos.x, y: pos.y + height * 0.5, z: pos.z },
        height * 0.5,
        radius * 1.05,
        undefined,
        0.5,
      ),
    );

    this.group.add(g);
    return g;
  }

  addStringLights(pA: Vec3, pB: Vec3, sag = 0.75, bulbCount = 9): void {
    const vA = new THREE.Vector3(pA.x, pA.y, pA.z);
    const vB = new THREE.Vector3(pB.x, pB.y, pB.z);
    const mid = vA.clone().lerp(vB, 0.5);
    mid.y -= sag;

    const curve = new THREE.CatmullRomCurve3([
      vA,
      vA.clone().lerp(vB, 0.25).setY(THREE.MathUtils.lerp(vA.y, vB.y, 0.25) - sag * 0.75),
      mid,
      vA.clone().lerp(vB, 0.75).setY(THREE.MathUtils.lerp(vA.y, vB.y, 0.75) - sag * 0.75),
      vB,
    ]);

    const wireGeo = this.trackGeo(new THREE.TubeGeometry(curve, 20, 0.025, 6, false));
    const wireMesh = new THREE.Mesh(wireGeo, this.pool.cableMat);
    this.group.add(wireMesh);

    for (let i = 1; i <= bulbCount; i++) {
      const t = i / (bulbCount + 1);
      const pt = curve.getPoint(t);

      const socket = new THREE.Mesh(this.pool.bulbSocketGeo, this.pool.ironMat);
      socket.position.set(pt.x, pt.y - 0.04, pt.z);
      this.group.add(socket);

      const bulb = new THREE.Mesh(this.pool.bulbSphereGeo, this.pool.bulbMat);
      bulb.position.set(pt.x, pt.y - 0.13, pt.z);
      this.group.add(bulb);

      const halo = new THREE.Mesh(this.pool.bulbHaloGeo, this.pool.bulbHaloMat);
      halo.position.set(pt.x, pt.y - 0.13, pt.z);
      this.group.add(halo);

      this.bulbs.push({
        halo,
        phase: this.segmentIndex * 1.4 + this.bulbs.length * 0.91,
      });
    }
  }

  addRopeRailing(points: readonly Vec3[], height = 1.05, addCollider = true): void {
    if (points.length < 2) return;

    const postGeo = this.trackGeo(createTiledBoxGeometry(0.16, height, 0.16, 1.2, 1.5));

    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const post = new THREE.Mesh(postGeo, this.pool.postWoodMat);
      post.position.set(p.x, p.y + height * 0.5, p.z);
      post.castShadow = true;
      post.receiveShadow = true;
      this.group.add(post);

      const cap = new THREE.Mesh(this.pool.railCapGeo, this.pool.brassMat);
      cap.position.set(p.x, p.y + height + 0.035, p.z);
      cap.castShadow = true;
      this.group.add(cap);

      if (i < points.length - 1) {
        const next = points[i + 1];
        const vA = new THREE.Vector3(p.x, p.y, p.z);
        const vB = new THREE.Vector3(next.x, next.y, next.z);
        const segLen = vA.distanceTo(vB);

        for (const frac of [0.82, 0.44]) {
          const rA = vA.clone().setY(vA.y + height * frac);
          const rB = vB.clone().setY(vB.y + height * frac);
          const rMid = rA.clone().lerp(rB, 0.5);
          rMid.y -= Math.min(0.16, segLen * 0.045);
          const ropeCurve = new THREE.CatmullRomCurve3([rA, rMid, rB]);
          const ropeGeo = this.trackGeo(new THREE.TubeGeometry(ropeCurve, 10, 0.038, 6, false));
          const ropeMesh = new THREE.Mesh(ropeGeo, this.pool.ropeMat);
          ropeMesh.castShadow = true;
          this.group.add(ropeMesh);
        }

        if (addCollider && segLen > 0.2) {
          const mid = vA.clone().lerp(vB, 0.5);
          const yaw = Math.atan2(-(next.x - p.x), -(next.z - p.z));
          const q = quatFromEulerYXZ(0, yaw);
          this.colliders.push(
            this.physics.addStaticBox(
              { x: mid.x, y: mid.y + height * 0.5, z: mid.z },
              { x: 0.12, y: height * 0.5, z: segLen * 0.5 },
              toQuat(q),
              0.4,
            ),
          );
        }
      }
    }
  }

  addToyBlock(
    pos: Vec3,
    size: number,
    yaw: number,
    variant: 'blue' | 'yellow' | 'checker',
  ): THREE.Group {
    const g = new THREE.Group();
    const q = quatFromEulerYXZ(0, yaw);
    g.position.set(pos.x, pos.y + size * 0.5, pos.z);
    g.quaternion.copy(q);

    const faceMat =
      variant === 'blue'
        ? this.pool.toyBlueMat
        : variant === 'yellow'
          ? this.pool.toyYellowMat
          : this.pool.checkerRedWhiteMat;
    const frameMat =
      variant === 'blue'
        ? this.pool.trimBlueMat
        : variant === 'yellow'
          ? this.pool.trimYellowMat
          : this.pool.trimRedMat;

    const coreGeo = this.trackGeo(new THREE.BoxGeometry(size, size, size));
    const core = new THREE.Mesh(coreGeo, faceMat);
    core.castShadow = true;
    core.receiveShadow = true;
    g.add(core);

    const bar = Math.max(0.08, size * 0.075);
    const inset = size * 0.5 - bar * 0.35;
    const xBarGeo = this.trackGeo(new THREE.BoxGeometry(size + 0.03, bar, bar));
    const yBarGeo = this.trackGeo(new THREE.BoxGeometry(bar, size + 0.03, bar));
    const zBarGeo = this.trackGeo(new THREE.BoxGeometry(bar, bar, size + 0.03));

    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const m = new THREE.Mesh(xBarGeo, frameMat);
        m.position.set(0, sy * inset, sz * inset);
        g.add(m);
      }
    }
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const m = new THREE.Mesh(yBarGeo, frameMat);
        m.position.set(sx * inset, 0, sz * inset);
        g.add(m);
      }
    }
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const m = new THREE.Mesh(zBarGeo, frameMat);
        m.position.set(sx * inset, sy * inset, 0);
        g.add(m);
      }
    }

    this.group.add(g);

    this.colliders.push(
      this.physics.addStaticBox(
        { x: pos.x, y: pos.y + size * 0.5, z: pos.z },
        { x: size * 0.5, y: size * 0.5, z: size * 0.5 },
        toQuat(q),
        0.6,
      ),
    );

    return g;
  }

  addSlalomBarrier(centerPos: Vec3, width: number, yaw: number): void {
    const height = 0.54;
    const depth = 0.24;
    const q = quatFromEulerYXZ(0, yaw);

    const g = new THREE.Group();
    g.position.set(centerPos.x, centerPos.y + height * 0.5, centerPos.z);
    g.quaternion.copy(q);

    const boardGeo = this.trackGeo(createTiledBoxGeometry(width, 0.32, depth, 1.4, 0.7));
    const board = new THREE.Mesh(boardGeo, this.pool.stripeRedWhiteMat);
    board.position.y = 0.08;
    board.castShadow = true;
    board.receiveShadow = true;
    g.add(board);

    const legGeo = this.trackGeo(createTiledBoxGeometry(0.18, height, 0.42, 1.0, 1.0));
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(legGeo, this.pool.darkTimberMat);
      leg.position.set(sx * (width * 0.42), 0, 0);
      leg.castShadow = true;
      leg.receiveShadow = true;
      g.add(leg);
    }

    this.group.add(g);

    this.colliders.push(
      this.physics.addStaticBox(
        { x: centerPos.x, y: centerPos.y + height * 0.5, z: centerPos.z },
        { x: width * 0.5, y: height * 0.5, z: depth * 0.55 },
        toQuat(q),
        0.5,
      ),
    );
  }

  addMilestoneGate(opts: {
    name: string;
    postPos: Vec3;
    triggerPos: Vec3;
    triggerRadius: number;
    spineDist: number;
    yaw: number;
  }): void {
    const cpGroup = new THREE.Group();
    cpGroup.position.set(opts.postPos.x, opts.postPos.y, opts.postPos.z);
    cpGroup.rotation.y = opts.yaw;

    const base = new THREE.Mesh(this.pool.milestoneBaseGeo, this.pool.darkTimberMat);
    base.position.y = 0.11;
    base.castShadow = true;
    base.receiveShadow = true;
    cpGroup.add(base);

    const mast = new THREE.Mesh(this.pool.milestoneMastGeo, this.pool.postWoodMat);
    mast.position.y = 0.2 + 3.1 * 0.5;
    mast.castShadow = true;
    cpGroup.add(mast);

    const finial = new THREE.Mesh(this.pool.milestoneFinialGeo, this.pool.brassMat);
    finial.position.y = 3.32;
    finial.castShadow = true;
    cpGroup.add(finial);

    const arm = new THREE.Mesh(this.pool.milestoneArmGeo, this.pool.darkTimberMat);
    arm.position.set(-0.32, 2.65, 0);
    arm.castShadow = true;
    cpGroup.add(arm);

    const lanternCage = new THREE.Mesh(this.pool.milestoneCageGeo, this.pool.ironMat);
    lanternCage.position.set(-0.62, 2.38, 0);
    cpGroup.add(lanternCage);

    const lanternCap = new THREE.Mesh(this.pool.milestoneLanternCapGeo, this.pool.brassMat);
    lanternCap.position.set(-0.62, 2.61, 0);
    cpGroup.add(lanternCap);

    const lanternCore = new THREE.Mesh(
      this.pool.milestoneLanternCoreGeo,
      this.pool.milestoneLanternUnlitMat,
    );
    lanternCore.position.set(-0.62, 2.38, 0);
    cpGroup.add(lanternCore);

    const flagPivot = new THREE.Group();
    flagPivot.position.set(0.08, 2.88, 0);
    const flagMesh = new THREE.Mesh(this.pool.milestoneFlagGeo, this.pool.milestoneFlagUnlitMat);
    flagMesh.castShadow = true;
    flagPivot.add(flagMesh);
    cpGroup.add(flagPivot);

    this.group.add(cpGroup);

    // Beacon ring directly at trigger center on deck surface
    const beaconRing = new THREE.Mesh(
      this.pool.milestoneBeaconRingGeo,
      this.pool.milestoneRingUnlitMat,
    );
    beaconRing.rotation.x = -Math.PI / 2;
    beaconRing.position.set(opts.triggerPos.x, opts.triggerPos.y + 0.035, opts.triggerPos.z);
    this.group.add(beaconRing);

    this.milestone = {
      segmentIndex: this.segmentIndex,
      name: opts.name,
      triggerPos: { ...opts.triggerPos },
      triggerRadius: opts.triggerRadius,
      spineDist: opts.spineDist,
      triggered: false,
      flagPivot,
      flagMesh,
      lanternCore,
      beaconRing,
      phase: this.segmentIndex * 1.15,
      activatePulse: 0,
    };
  }

  addCheeseWedge(pos: Vec3): void {
    const id = this.allocators.nextWedgeId();
    const root = new THREE.Group();
    root.position.set(pos.x, pos.y, pos.z);

    const wedgeHolder = new THREE.Group();
    wedgeHolder.rotation.z = 0.22;

    const bodyMesh = new THREE.Mesh(this.pool.wedgeBodyGeo, [
      this.pool.cheeseGoldMat,
      this.pool.cheeseRindMat,
    ]);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    wedgeHolder.add(bodyMesh);

    const wScale = 1.15;
    const wHeight = 0.24 * wScale;
    const holeSpecs: readonly [number, number, number, number][] = [
      [0.06, wHeight * 0.52, -0.05, 0.065],
      [-0.08, wHeight * 0.52, 0.03, 0.048],
      [0.14, wHeight * 0.52, 0.06, 0.052],
      [0.02, 0.02, 0.13, 0.055],
      [0.08, -0.02, -0.14, 0.058],
    ];
    for (const [hx, hy, hz, hr] of holeSpecs) {
      const hole = new THREE.Mesh(this.pool.wedgeHoleGeo, this.pool.cheeseHoleMat);
      hole.position.set(hx * wScale, hy, hz * wScale);
      hole.scale.set(hr * wScale, hr * wScale * 0.55, hr * wScale);
      wedgeHolder.add(hole);
    }

    root.add(wedgeHolder);

    const ring = new THREE.Mesh(this.pool.wedgeRingGeo, this.pool.wedgeRingMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.26;
    root.add(ring);

    this.group.add(root);

    this.wedges.push({
      id,
      position: { ...pos },
      root,
      ring,
      baseY: pos.y,
      phase: id * 0.85,
      collected: false,
      popping: false,
      popProgress: 0,
    });
  }

  addBowlingPin(pos: Vec3): void {
    const id = this.allocators.nextPinId();
    const pinRadius = 0.16;
    const pinHalfHeight = 0.45;
    const spawnCenter: Vec3 = {
      x: pos.x,
      y: pos.y + pinHalfHeight + 0.015,
      z: pos.z,
    };

    const body = this.physics.addDynamicProp(spawnCenter, pinHalfHeight, pinRadius, 0.45);
    this.rigidBodies.push(body);

    const pinGroup = new THREE.Group();
    pinGroup.position.set(spawnCenter.x, spawnCenter.y, spawnCenter.z);

    const pinMesh = new THREE.Mesh(this.pool.pinLatheGeo, this.pool.pinWhiteMat);
    pinMesh.castShadow = true;
    pinMesh.receiveShadow = true;
    pinGroup.add(pinMesh);

    const neckRing1 = new THREE.Mesh(this.pool.pinNeckRing1Geo, this.pool.pinRedMat);
    neckRing1.position.y = 0.175;
    neckRing1.castShadow = true;
    pinGroup.add(neckRing1);

    const neckRing2 = new THREE.Mesh(this.pool.pinNeckRing2Geo, this.pool.pinRedMat);
    neckRing2.position.y = 0.245;
    neckRing2.castShadow = true;
    pinGroup.add(neckRing2);

    const baseBand = new THREE.Mesh(this.pool.pinBaseBandGeo, this.pool.pinRedMat);
    baseBand.position.y = -0.22;
    baseBand.castShadow = true;
    pinGroup.add(baseBand);

    this.group.add(pinGroup);

    this.pins.push({
      id,
      mesh: pinGroup,
      body,
      initialPos: spawnCenter,
      knocked: false,
    });
  }

  addSeesawSpan(opts: {
    pivotPos: Vec3;
    width: number;
    length: number;
    yaw: number;
    startDist: number;
    endDist: number;
  }): void {
    const halfExtents: Vec3 = {
      x: opts.width * 0.5,
      y: 0.22,
      z: opts.length * 0.5,
    };
    const qYaw = quatFromEulerYXZ(0, opts.yaw);

    const { body, anchor, joint } = this.physics.addSeesaw(
      opts.pivotPos,
      halfExtents,
      { x: 1, y: 0, z: 0 },
      opts.yaw,
    );
    this.joints.push(joint);
    this.rigidBodies.push(body);
    this.rigidBodies.push(anchor);

    const seesawGroup = new THREE.Group();
    seesawGroup.position.set(opts.pivotPos.x, opts.pivotPos.y, opts.pivotPos.z);
    seesawGroup.quaternion.copy(qYaw);

    const boardGeo = this.trackGeo(
      createTiledBoxGeometry(opts.width, halfExtents.y * 2, opts.length, 2.2, 2.2),
    );
    const board = new THREE.Mesh(boardGeo, this.pool.woodMat);
    board.castShadow = true;
    board.receiveShadow = true;
    seesawGroup.add(board);

    const railGeo = this.trackGeo(
      createTiledBoxGeometry(0.12, 0.2, opts.length, TRIM_TILE, TRIM_TILE),
    );
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(railGeo, this.pool.trimYellowMat);
      rail.position.set(sx * (halfExtents.x + 0.05), halfExtents.y - 0.1, 0);
      rail.castShadow = true;
      seesawGroup.add(rail);
    }

    const pivotBandGeo = this.trackGeo(
      createTiledBoxGeometry(opts.width + 0.14, 0.04, 0.45, 1.0, 1.0),
    );
    const pivotBand = new THREE.Mesh(pivotBandGeo, this.pool.trimBlueMat);
    pivotBand.position.y = halfExtents.y + 0.004;
    seesawGroup.add(pivotBand);

    this.group.add(seesawGroup);
    this.seesaws.push({ group: seesawGroup, body });

    // Fulcrum cradle & brass axle
    const cradleGroup = new THREE.Group();
    cradleGroup.position.set(opts.pivotPos.x, opts.pivotPos.y, opts.pivotPos.z);
    cradleGroup.quaternion.copy(qYaw);

    const bracketGeo = this.trackGeo(createTiledBoxGeometry(0.28, 1.3, 0.9, 1.2, 1.2));
    for (const sx of [-1, 1]) {
      const bracket = new THREE.Mesh(bracketGeo, this.pool.darkTimberMat);
      bracket.position.set(sx * (halfExtents.x + 0.34), -0.35, 0);
      bracket.castShadow = true;
      cradleGroup.add(bracket);
    }

    const axleGeo = this.trackGeo(
      new THREE.CylinderGeometry(0.09, 0.09, opts.width + 0.96, 12),
    );
    const axle = new THREE.Mesh(axleGeo, this.pool.brassMat);
    axle.rotation.z = Math.PI / 2;
    axle.castShadow = true;
    cradleGroup.add(axle);

    // Static tilt-limiter stop beams (~7 deg max tilt)
    const stopBeamW = opts.width + 0.5;
    const stopBeamGeo = this.trackGeo(createTiledBoxGeometry(stopBeamW, 0.36, 0.36, 1.5, 1.5));
    const stopOffset = Math.min(3.1, halfExtents.z * 0.56);
    for (const dz of [-stopOffset, stopOffset]) {
      const stopMesh = new THREE.Mesh(stopBeamGeo, this.pool.darkTimberMat);
      stopMesh.position.set(0, -0.78, dz);
      stopMesh.castShadow = true;
      cradleGroup.add(stopMesh);

      const worldStop = framePoint(
        opts.pivotPos.x,
        opts.pivotPos.y,
        opts.pivotPos.z,
        opts.yaw,
        -dz,
        0,
        -0.78,
      );
      this.colliders.push(
        this.physics.addStaticBox(
          worldStop,
          { x: stopBeamW * 0.5, y: 0.18, z: 0.18 },
          toQuat(qYaw),
          0.8,
        ),
      );
    }

    this.group.add(cradleGroup);

    const topY = opts.pivotPos.y + halfExtents.y;
    this.minDeckY = Math.min(this.minDeckY, topY - 0.5);

    this.stepZones.push({
      id: this.allocators.nextStepId(),
      segmentIndex: this.segmentIndex,
      centerX: opts.pivotPos.x,
      centerZ: opts.pivotPos.z,
      yaw: opts.yaw,
      halfWidth: halfExtents.x,
      halfLength: halfExtents.z,
      startTopY: topY,
      endTopY: topY,
      minTopY: topY - 0.7,
      maxTopY: topY + 0.7,
      startDist: opts.startDist,
      endDist: opts.endDist,
      isGapLanding: false,
      visited: false,
      isSafeRecovery: false,
    });
  }

  addButterBoostPad(opts: {
    center: Vec3;
    yaw: number;
    width?: number;
    length?: number;
  }): void {
    const width = opts.width ?? 2.5;
    const length = opts.length ?? 4.2;
    const id = this.allocators.nextBoostPadId();

    const padGroup = new THREE.Group();
    padGroup.position.set(opts.center.x, opts.center.y, opts.center.z);
    padGroup.rotation.y = opts.yaw;

    // Shimmering golden butter slick flush on the deck
    const slabGeo = this.trackGeo(new THREE.BoxGeometry(width, 0.045, length));
    const slab = new THREE.Mesh(slabGeo, this.pool.butterSlabMat);
    slab.position.y = 0.025;
    slab.receiveShadow = true;
    padGroup.add(slab);

    // Melted golden butter edge trim strips
    const rimGeo = this.trackGeo(new THREE.BoxGeometry(0.14, 0.055, length + 0.08));
    for (const sx of [-1, 1]) {
      const rim = new THREE.Mesh(rimGeo, this.pool.butterRimMat);
      rim.position.set(sx * (width * 0.5 + 0.04), 0.028, 0);
      padGroup.add(rim);
    }

    // 3 animated glowing chevron arrows pointing forward (-Z local)
    const chevrons: THREE.Group[] = [];
    const chevronOffsets = [1.15, 0.0, -1.15];
    for (let i = 0; i < chevronOffsets.length; i++) {
      const chev = new THREE.Group();
      chev.position.set(0, 0.055, chevronOffsets[i]);

      const leftArm = new THREE.Mesh(this.pool.butterChevronArmGeo, this.pool.butterChevronMat);
      leftArm.position.set(-0.27, 0, 0.14);
      leftArm.rotation.y = -0.68;
      chev.add(leftArm);

      const rightArm = new THREE.Mesh(this.pool.butterChevronArmGeo, this.pool.butterChevronMat);
      rightArm.position.set(0.27, 0, 0.14);
      rightArm.rotation.y = 0.68;
      chev.add(rightArm);

      padGroup.add(chev);
      chevrons.push(chev);
    }

    this.group.add(padGroup);

    this.boostPads.push({
      id,
      center: { ...opts.center },
      yaw: opts.yaw,
      halfWidth: width * 0.5,
      halfLength: length * 0.5,
      topY: opts.center.y,
      cooldown: 0,
      chevrons,
      phase: id * 1.17,
    });
  }

  addCrackerBouncePad(opts: {
    center: Vec3;
    yaw: number;
    impulse?: number;
  }): void {
    const id = this.allocators.nextBouncePadId();
    const impulse = opts.impulse ?? 15.8;

    const root = new THREE.Group();
    root.position.set(opts.center.x, opts.center.y, opts.center.z);
    root.rotation.y = opts.yaw;

    // 4 springy red corner coils anchored to the deck
    for (const sx of [-0.95, 0.95]) {
      for (const sz of [-0.95, 0.95]) {
        const coil = new THREE.Mesh(this.pool.crackerSpringGeo, this.pool.crackerSpringRedMat);
        coil.position.set(sx, 0.11, sz);
        coil.castShadow = true;
        root.add(coil);
      }
    }

    // Animated biscuit top + springy red perimeter border + 3x3 toasted cracker dimples
    const padVisual = new THREE.Group();
    padVisual.position.y = 0.16;

    const biscuit = new THREE.Mesh(this.pool.crackerPadGeo, this.pool.crackerTopMat);
    biscuit.position.y = 0.08;
    biscuit.castShadow = true;
    biscuit.receiveShadow = true;
    padVisual.add(biscuit);

    for (const sz of [-1.22, 1.22]) {
      const border = new THREE.Mesh(this.pool.crackerBorderLongGeo, this.pool.crackerSpringRedMat);
      border.position.set(0, 0.09, sz);
      border.castShadow = true;
      padVisual.add(border);
    }
    for (const sx of [-1.22, 1.22]) {
      const border = new THREE.Mesh(this.pool.crackerBorderSideGeo, this.pool.crackerSpringRedMat);
      border.position.set(sx, 0.09, 0);
      border.castShadow = true;
      padVisual.add(border);
    }

    // 3x3 grid of toasted cracker docking dimples
    for (const dx of [-0.62, 0, 0.62]) {
      for (const dz of [-0.62, 0, 0.62]) {
        const dimple = new THREE.Mesh(this.pool.crackerDimpleGeo, this.pool.crackerDimpleMat);
        dimple.position.set(dx, 0.165, dz);
        padVisual.add(dimple);
      }
    }

    root.add(padVisual);
    this.group.add(root);

    this.bouncePads.push({
      id,
      center: { ...opts.center },
      yaw: opts.yaw,
      halfWidth: 1.32,
      halfLength: 1.32,
      topY: opts.center.y,
      impulse,
      cooldown: 0,
      padVisual,
      animProgress: 0,
      phase: id * 1.43,
    });
  }

  addMovingFerry(opts: {
    baseCenter: Vec3;
    width: number;
    length: number;
    yaw: number;
    moveAxis: Vec3;
    amplitude: number;
    speed: number;
    phase: number;
    startDist: number;
    endDist: number;
    isGapLanding?: boolean;
  }): void {
    const thickness = 0.54;
    const halfExtents: Vec3 = {
      x: opts.width * 0.5,
      y: thickness * 0.5,
      z: opts.length * 0.5,
    };
    const bodyCenter: Vec3 = {
      x: opts.baseCenter.x,
      y: opts.baseCenter.y - thickness * 0.5,
      z: opts.baseCenter.z,
    };
    const qYaw = quatFromEulerYXZ(0, opts.yaw);

    const { body, collider } = this.physics.addKinematicBox(
      bodyCenter,
      halfExtents,
      toQuat(qYaw),
      1.35,
    );
    this.rigidBodies.push(body);
    this.colliders.push(collider);

    const ferryGroup = new THREE.Group();
    ferryGroup.position.set(bodyCenter.x, bodyCenter.y, bodyCenter.z);
    ferryGroup.quaternion.copy(qYaw);

    const deckGeo = this.trackGeo(
      createTiledBoxGeometry(opts.width, thickness, opts.length, WOOD_TILE_U, WOOD_TILE_V),
    );
    const deckMesh = new THREE.Mesh(deckGeo, this.pool.woodMat);
    deckMesh.castShadow = true;
    deckMesh.receiveShadow = true;
    ferryGroup.add(deckMesh);

    // Under-hull keel beam
    const keelGeo = this.trackGeo(
      createTiledBoxGeometry(opts.width * 0.72, 0.24, Math.max(0.8, opts.length - 0.5), 2.0, 2.0),
    );
    const keel = new THREE.Mesh(keelGeo, this.pool.darkTimberMat);
    keel.position.y = -thickness * 0.5 - 0.11;
    keel.castShadow = true;
    ferryGroup.add(keel);

    // Colorful side trim bumpers & low wooden guide rails
    const sideTrimGeo = this.trackGeo(
      createTiledBoxGeometry(0.14, 0.26, opts.length + 0.1, TRIM_TILE, TRIM_TILE),
    );
    const frontTrimGeo = this.trackGeo(
      createTiledBoxGeometry(opts.width + 0.2, 0.26, 0.14, TRIM_TILE, TRIM_TILE),
    );
    for (const sx of [-1, 1]) {
      const sTrim = new THREE.Mesh(sideTrimGeo, this.pool.trimBlueMat);
      sTrim.position.set(sx * (halfExtents.x + 0.05), 0.04, 0);
      ferryGroup.add(sTrim);
    }
    for (const sz of [-1, 1]) {
      const fTrim = new THREE.Mesh(frontTrimGeo, this.pool.trimYellowMat);
      fTrim.position.set(0, 0.04, sz * (halfExtents.z + 0.05));
      ferryGroup.add(fTrim);
    }

    // 4 corner ferry lantern posts
    const postLat = halfExtents.x - 0.22;
    const postLong = halfExtents.z - 0.26;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const post = new THREE.Mesh(this.pool.ferryPostGeo, this.pool.postWoodMat);
        post.position.set(sx * postLat, thickness * 0.5 + 0.42, sz * postLong);
        post.castShadow = true;
        ferryGroup.add(post);

        const lantern = new THREE.Mesh(this.pool.ferryLanternGeo, this.pool.bulbMat);
        lantern.position.set(sx * postLat, thickness * 0.5 + 0.94, sz * postLong);
        ferryGroup.add(lantern);

        const halo = new THREE.Mesh(this.pool.bulbHaloGeo, this.pool.bulbHaloMat);
        halo.position.set(sx * postLat, thickness * 0.5 + 0.94, sz * postLong);
        ferryGroup.add(halo);
        this.bulbs.push({
          halo,
          phase: this.segmentIndex * 1.7 + this.bulbs.length * 0.85,
        });
      }
    }

    this.group.add(ferryGroup);

    if (opts.baseCenter.y < this.minDeckY) {
      this.minDeckY = opts.baseCenter.y;
    }

    const stepZone: ChunkStepZone = {
      id: this.allocators.nextStepId(),
      segmentIndex: this.segmentIndex,
      centerX: opts.baseCenter.x,
      centerZ: opts.baseCenter.z,
      yaw: opts.yaw,
      halfWidth: halfExtents.x,
      halfLength: halfExtents.z,
      startTopY: opts.baseCenter.y,
      endTopY: opts.baseCenter.y,
      minTopY: opts.baseCenter.y - 0.35,
      maxTopY: opts.baseCenter.y + 0.35,
      startDist: opts.startDist,
      endDist: opts.endDist,
      isGapLanding: opts.isGapLanding ?? false,
      visited: false,
      isSafeRecovery: false,
    };
    this.stepZones.push(stepZone);

    this.ferries.push({
      body,
      group: ferryGroup,
      baseCenter: bodyCenter,
      moveAxis: { ...opts.moveAxis },
      amplitude: opts.amplitude,
      speed: opts.speed,
      phase: opts.phase,
      stepZone,
    });
  }

  addSwingingPendulum(opts: {
    deckCenter: Vec3;
    deckWidth: number;
    yaw: number;
    variant: 'bell' | 'ladle';
    speed?: number;
    phase?: number;
    maxAngle?: number;
  }): void {
    const archHeight = 5.0;
    const armLength = 3.72;
    const speed = opts.speed ?? 1.85;
    const phase = opts.phase ?? this.segmentIndex * 1.1;
    const maxAngle = opts.maxAngle ?? 0.88; // ~50 deg sweep across wide deck

    const pillarLat = opts.deckWidth * 0.5 - 0.36;
    const leftBase = framePoint(
      opts.deckCenter.x,
      opts.deckCenter.y,
      opts.deckCenter.z,
      opts.yaw,
      0,
      -pillarLat,
    );
    const rightBase = framePoint(
      opts.deckCenter.x,
      opts.deckCenter.y,
      opts.deckCenter.z,
      opts.yaw,
      0,
      pillarLat,
    );

    // Overhead red-and-white striped arch columns
    this.addStripedPillar(leftBase, archHeight, 0.28);
    this.addStripedPillar(rightBase, archHeight, 0.28);

    // Overhead crossbeam connecting the arch
    const beamGroup = new THREE.Group();
    beamGroup.position.set(
      opts.deckCenter.x,
      opts.deckCenter.y + archHeight - 0.05,
      opts.deckCenter.z,
    );
    beamGroup.rotation.y = opts.yaw;

    const beamSpan = pillarLat * 2 + 0.7;
    const beamGeo = this.trackGeo(createTiledBoxGeometry(beamSpan, 0.42, 0.48, 1.5, 1.0));
    const beamMesh = new THREE.Mesh(beamGeo, this.pool.stripeRedWhiteMat);
    beamMesh.castShadow = true;
    beamGroup.add(beamMesh);

    const hubGeo = this.trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.58, 12));
    const hub = new THREE.Mesh(hubGeo, this.pool.brassMat);
    hub.rotation.x = Math.PI / 2;
    hub.position.y = -0.18;
    beamGroup.add(hub);

    this.group.add(beamGroup);

    // Swinging pendulum visual group anchored at pivot
    const pivotPos: Vec3 = {
      x: opts.deckCenter.x,
      y: opts.deckCenter.y + archHeight - 0.22,
      z: opts.deckCenter.z,
    };

    const pivotGroup = new THREE.Group();
    pivotGroup.position.set(pivotPos.x, pivotPos.y, pivotPos.z);
    pivotGroup.rotation.set(0, opts.yaw, 0, 'YXZ');

    const rod = new THREE.Mesh(
      this.pool.pendulumRodGeo,
      opts.variant === 'bell' ? this.pool.brassMat : this.pool.ladleWoodMat,
    );
    rod.position.y = -armLength * 0.48;
    rod.castShadow = true;
    pivotGroup.add(rod);

    if (opts.variant === 'bell') {
      const bell = new THREE.Mesh(this.pool.pendulumBellBodyGeo, this.pool.bellGoldMat);
      bell.position.y = -armLength;
      bell.castShadow = true;
      pivotGroup.add(bell);

      const clapper = new THREE.Mesh(this.pool.pendulumBellClapperGeo, this.pool.brassMat);
      clapper.position.y = -armLength - 0.36;
      pivotGroup.add(clapper);
    } else {
      const bowl = new THREE.Mesh(this.pool.pendulumLadleBowlGeo, this.pool.ladleWoodMat);
      bowl.position.y = -armLength + 0.08;
      bowl.castShadow = true;
      pivotGroup.add(bowl);

      const rim = new THREE.Mesh(this.pool.pendulumLadleRimGeo, this.pool.darkTimberMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = -armLength + 0.14;
      pivotGroup.add(rim);
    }

    this.group.add(pivotGroup);

    // Kinematic physics collider at bob center (synced every frame via setNextKinematicTranslation + Rotation)
    const initialBobPos: Vec3 = {
      x: pivotPos.x,
      y: pivotPos.y - armLength,
      z: pivotPos.z,
    };
    const qYaw = quatFromEulerYXZ(0, opts.yaw);
    const { body, collider } = this.physics.addKinematicBox(
      initialBobPos,
      { x: 0.44, y: 0.44, z: 0.40 },
      toQuat(qYaw),
      0.25,
    );
    this.rigidBodies.push(body);
    this.colliders.push(collider);

    this.pendulums.push({
      body,
      pivotGroup,
      pivotPos,
      yaw: opts.yaw,
      armLength,
      maxAngle,
      speed,
      phase,
    });
  }

  addBankedDeckSegment(opts: {
    centerX: number;
    topY: number;
    centerZ: number;
    width: number;
    length: number;
    yaw: number;
    pitch?: number;
    roll: number;
    thickness?: number;
    outerGuardSide: -1 | 0 | 1;
    guardColor: TrimVariant;
    innerGuardColor?: TrimVariant;
    addTrestle?: boolean;
    startDist: number;
    endDist: number;
  }): void {
    const thickness = opts.thickness ?? 0.62;
    const pitch = opts.pitch ?? 0;
    const q = quatFromEulerYXZ(pitch, opts.yaw, opts.roll);
    const upNormal = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    const center = new THREE.Vector3(opts.centerX, opts.topY, opts.centerZ).addScaledVector(
      upNormal,
      -thickness * 0.5,
    );

    if (opts.topY < this.minDeckY) {
      this.minDeckY = opts.topY;
    }

    const segGroup = new THREE.Group();
    segGroup.position.copy(center);
    segGroup.quaternion.copy(q);

    const slabGeo = this.trackGeo(
      createTiledBoxGeometry(opts.width, thickness, opts.length, WOOD_TILE_U, WOOD_TILE_V),
    );
    const slabMesh = new THREE.Mesh(slabGeo, this.pool.woodMat);
    slabMesh.castShadow = true;
    slabMesh.receiveShadow = true;
    segGroup.add(slabMesh);

    // Under-deck dark timber cross-tie beam
    const tieGeo = this.trackGeo(
      createTiledBoxGeometry(opts.width + 0.35, 0.24, 0.34, 2.0, 2.0),
    );
    const tie = new THREE.Mesh(tieGeo, this.pool.darkTimberMat);
    tie.position.set(0, -thickness * 0.5 - 0.12, 0);
    tie.castShadow = true;
    segGroup.add(tie);

    // Colorful guard rails along outer berm (with forgiving bumper collider) + low inner curb
    const outerMat = this.pool.getTrimMat(opts.guardColor) ?? this.pool.trimYellowMat;
    const innerMat =
      this.pool.getTrimMat(opts.innerGuardColor ?? 'blue') ?? this.pool.trimBlueMat;

    if (opts.outerGuardSide !== 0) {
      const side = opts.outerGuardSide;
      const railX = side * (opts.width * 0.5 - 0.14);
      const railH = 0.62;
      const railGeo = this.trackGeo(
        createTiledBoxGeometry(0.18, railH, opts.length, TRIM_TILE, TRIM_TILE),
      );
      const railMesh = new THREE.Mesh(railGeo, outerMat);
      railMesh.position.set(railX, thickness * 0.5 + railH * 0.5 - 0.04, 0);
      railMesh.castShadow = true;
      railMesh.receiveShadow = true;
      segGroup.add(railMesh);

      // Guard rail vertical support posts
      const postGeo = this.trackGeo(createTiledBoxGeometry(0.16, railH + 0.22, 0.16, 1.0, 1.0));
      for (const pz of [-opts.length * 0.34, opts.length * 0.34]) {
        const post = new THREE.Mesh(postGeo, this.pool.darkTimberMat);
        post.position.set(side * (opts.width * 0.5 + 0.02), thickness * 0.5 + railH * 0.4, pz);
        post.castShadow = true;
        segGroup.add(post);
      }

      // Outer guard rail static collider
      const railWorldPos = new THREE.Vector3(
        railX,
        thickness * 0.5 + railH * 0.5 - 0.04,
        0,
      )
        .applyQuaternion(q)
        .add(center);
      this.colliders.push(
        this.physics.addStaticBox(
          { x: railWorldPos.x, y: railWorldPos.y, z: railWorldPos.z },
          { x: 0.12, y: railH * 0.5, z: opts.length * 0.5 },
          toQuat(q),
          0.3,
        ),
      );

      // Low decorative inner curb rail on the inside of the turn
      const innerX = -side * (opts.width * 0.5 - 0.08);
      const curbGeo = this.trackGeo(
        createTiledBoxGeometry(0.15, 0.24, opts.length, TRIM_TILE, TRIM_TILE),
      );
      const curb = new THREE.Mesh(curbGeo, innerMat);
      curb.position.set(innerX, thickness * 0.5 + 0.06, 0);
      curb.castShadow = true;
      segGroup.add(curb);
    }

    // Timber trestle truss legs descending beneath the roller-coaster track
    if (opts.addTrestle) {
      const trestleH = 4.2;
      const legGeo = this.trackGeo(createTiledBoxGeometry(0.28, trestleH, 0.28, 1.2, 2.2));
      const legLat = opts.width * 0.42;
      for (const sx of [-1, 1]) {
        const leg = new THREE.Mesh(legGeo, this.pool.darkTimberMat);
        leg.position.set(sx * legLat, -thickness * 0.5 - trestleH * 0.5, 0);
        leg.rotation.z = sx * -0.14;
        leg.castShadow = true;
        segGroup.add(leg);
      }

      // Cross-brace timber X-beams
      const braceSpan = Math.hypot(legLat * 2, trestleH * 0.58);
      const braceGeo = this.trackGeo(createTiledBoxGeometry(braceSpan, 0.18, 0.18, 2.0, 1.0));
      const braceAngle = Math.atan2(trestleH * 0.58, legLat * 2);
      for (const sx of [-1, 1]) {
        const brace = new THREE.Mesh(braceGeo, this.pool.darkTimberMat);
        brace.position.set(0, -thickness * 0.5 - trestleH * 0.42, 0);
        brace.rotation.z = sx * braceAngle;
        segGroup.add(brace);
      }
    }

    this.group.add(segGroup);

    // Solid deck collider
    this.colliders.push(
      this.physics.addStaticBox(
        { x: center.x, y: center.y, z: center.z },
        { x: opts.width * 0.5, y: thickness * 0.5, z: opts.length * 0.5 },
        toQuat(q),
        1.14,
      ),
    );

    this.stepZones.push({
      id: this.allocators.nextStepId(),
      segmentIndex: this.segmentIndex,
      centerX: opts.centerX,
      centerZ: opts.centerZ,
      yaw: opts.yaw,
      halfWidth: opts.width * 0.5,
      halfLength: opts.length * 0.5,
      startTopY: opts.topY,
      endTopY: opts.topY,
      minTopY: opts.topY - 1.1,
      maxTopY: opts.topY + 1.1,
      startDist: opts.startDist,
      endDist: opts.endDist,
      isGapLanding: false,
      visited: false,
      isSafeRecovery: true,
      isBankedTrack: true,
    });
  }

  addRollingBarrel(opts: {
    path: BarrelPathPoint[];
    variant: 'barrel' | 'rollingPin';
    speed?: number;
    phase?: number;
  }): void {
    if (opts.path.length < 2) return;
    const id = this.allocators.nextBarrelId();
    const isPin = opts.variant === 'rollingPin';
    const radius = isPin ? 0.36 : 0.42;
    const halfWidth = isPin ? 1.05 : 0.62;
    const speed = opts.speed ?? 0.16;
    const phase = opts.phase ?? 0;

    let totalLength = 0;
    for (let i = 0; i < opts.path.length - 1; i++) {
      const a = opts.path[i];
      const b = opts.path[i + 1];
      totalLength += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    }
    totalLength = Math.max(1, totalLength);

    const p0 = opts.path[0];
    const startPos: Vec3 = { x: p0.x, y: p0.y + radius, z: p0.z };
    // Rapier cylinder axis is local Y -> rotate Z by 90 deg so axle aligns with local X (perpendicular to travel)
    const initQ = quatFromEulerYXZ(0, p0.yaw, Math.PI * 0.5);

    const { body, collider } = this.physics.addKinematicCylinder(
      startPos,
      halfWidth,
      radius,
      toQuat(initQ),
      0.35,
    );
    this.rigidBodies.push(body);
    this.colliders.push(collider);

    const barrelGroup = new THREE.Group();
    barrelGroup.position.set(startPos.x, startPos.y, startPos.z);

    if (isPin) {
      const bodyMesh = new THREE.Mesh(this.pool.rollingPinBodyGeo, this.pool.woodMat);
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      barrelGroup.add(bodyMesh);

      for (const sx of [-1, 1]) {
        const handle = new THREE.Mesh(
          this.pool.rollingPinHandleGeo,
          this.pool.rollingPinHandleMat,
        );
        handle.position.x = sx * 1.24;
        handle.castShadow = true;
        barrelGroup.add(handle);
      }
    } else {
      const bodyMesh = new THREE.Mesh(this.pool.barrelBodyGeo, this.pool.barrelWoodMat);
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      barrelGroup.add(bodyMesh);

      for (const bx of [-0.44, 0, 0.44]) {
        const band = new THREE.Mesh(this.pool.barrelBandGeo, this.pool.barrelBandMat);
        band.position.x = bx;
        band.castShadow = true;
        barrelGroup.add(band);
      }
    }

    this.group.add(barrelGroup);

    this.barrels.push({
      id,
      body,
      mesh: barrelGroup,
      path: opts.path,
      radius,
      speed,
      phase,
      totalLength,
      currentPos: { ...startPos },
      currentYaw: p0.yaw,
      dodged: false,
    });
  }

  addRollingLog(opts: {
    center: Vec3;
    width: number;
    radius: number;
    yaw: number;
    spinSpeed: number;
    phase: number;
    startDist: number;
    endDist: number;
    isGapLanding?: boolean;
  }): void {
    const qYaw = quatFromEulerYXZ(0, opts.yaw);
    const qCyl = new THREE.Quaternion()
      .copy(qYaw)
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI * 0.5));

    const { body, collider } = this.physics.addKinematicCylinder(
      opts.center,
      opts.width * 0.5,
      opts.radius,
      toQuat(qCyl),
      0.78,
    );
    this.rigidBodies.push(body);
    this.colliders.push(collider);

    // Spinning visual log group oriented with track yaw; inner cylinder spins around local X!
    const logGroup = new THREE.Group();
    logGroup.position.set(opts.center.x, opts.center.y, opts.center.z);
    logGroup.quaternion.copy(qYaw);

    const cylGeo = this.trackGeo(
      new THREE.CylinderGeometry(opts.radius, opts.radius, opts.width, 20),
    );
    cylGeo.rotateZ(Math.PI * 0.5);
    const cylMesh = new THREE.Mesh(cylGeo, this.pool.logWoodMat);
    cylMesh.castShadow = true;
    cylMesh.receiveShadow = true;
    logGroup.add(cylMesh);

    // Raised longitudinal wooden slat ribs so rotation is super readable at a glance!
    const ribGeo = this.trackGeo(
      createTiledBoxGeometry(opts.width - 0.14, 0.08, 0.12, 2.0, 1.0),
    );
    for (let i = 0; i < 6; i++) {
      const ang = (i * Math.PI * 2) / 6;
      const rib = new THREE.Mesh(
        ribGeo,
        i % 2 === 0 ? this.pool.darkTimberMat : this.pool.trimYellowMat,
      );
      rib.position.set(0, Math.cos(ang) * (opts.radius - 0.01), Math.sin(ang) * (opts.radius - 0.01));
      rib.rotation.x = ang;
      logGroup.add(rib);
    }

    // Brass end-cap rings and spinning axle hubs
    for (const sx of [-1, 1]) {
      const capRing = new THREE.Mesh(this.pool.logCapRingGeo, this.pool.brassMat);
      capRing.position.x = sx * (opts.width * 0.5 - 0.04);
      logGroup.add(capRing);

      const hub = new THREE.Mesh(this.pool.logAxleHubGeo, this.pool.ironMat);
      hub.position.x = sx * (opts.width * 0.5 + 0.12);
      logGroup.add(hub);
    }

    this.group.add(logGroup);

    // Stationary timber bearing cradles flanking the spinning log
    const cradleGroup = new THREE.Group();
    cradleGroup.position.set(opts.center.x, opts.center.y, opts.center.z);
    cradleGroup.quaternion.copy(qYaw);

    const bracketGeo = this.trackGeo(createTiledBoxGeometry(0.28, 1.35, 0.72, 1.2, 1.2));
    for (const sx of [-1, 1]) {
      const bracket = new THREE.Mesh(bracketGeo, this.pool.darkTimberMat);
      bracket.position.set(sx * (opts.width * 0.5 + 0.28), -0.32, 0);
      bracket.castShadow = true;
      cradleGroup.add(bracket);
    }
    this.group.add(cradleGroup);

    const topY = opts.center.y + opts.radius;
    if (topY - 0.6 < this.minDeckY) {
      this.minDeckY = topY - 0.6;
    }

    this.stepZones.push({
      id: this.allocators.nextStepId(),
      segmentIndex: this.segmentIndex,
      centerX: opts.center.x,
      centerZ: opts.center.z,
      yaw: opts.yaw,
      halfWidth: opts.width * 0.5,
      halfLength: opts.radius + 0.35,
      startTopY: topY,
      endTopY: topY,
      minTopY: topY - 0.55,
      maxTopY: topY + 0.55,
      startDist: opts.startDist,
      endDist: opts.endDist,
      isGapLanding: opts.isGapLanding ?? false,
      visited: false,
      isSafeRecovery: false,
    });

    this.rollingLogs.push({
      body,
      mesh: logGroup,
      center: { ...opts.center },
      yaw: opts.yaw,
      spinSpeed: opts.spinSpeed,
      phase: opts.phase,
    });
  }

  addCircusHoop(opts: { center: Vec3; yaw: number; roll?: number }): void {
    const id = this.allocators.nextHoopId();
    const root = new THREE.Group();
    root.position.set(opts.center.x, opts.center.y, opts.center.z);
    root.rotation.set(0, opts.yaw, opts.roll ?? 0, 'YXZ');

    const ringMesh = new THREE.Mesh(this.pool.hoopTorusGeo, this.pool.hoopGoldMat);
    ringMesh.castShadow = true;
    root.add(ringMesh);

    const haloMesh = new THREE.Mesh(this.pool.hoopHaloGeo, this.pool.hoopHaloMat);
    root.add(haloMesh);

    const base = new THREE.Mesh(this.pool.hoopBaseGeo, this.pool.brassMat);
    base.position.y = -2.02;
    base.castShadow = true;
    root.add(base);

    this.group.add(root);

    this.hoops.push({
      id,
      center: { ...opts.center },
      root,
      ringMesh,
      haloMesh,
      cleared: false,
      clearAnim: 0,
      phase: id * 1.13,
    });
  }

  addPowerUpPickup(pos: Vec3, kind: PowerUpKind): void {
    const id = this.allocators.nextPowerUpId();
    const root = new THREE.Group();
    root.position.set(pos.x, pos.y, pos.z);

    let auraMat: THREE.Material;

    if (kind === 'umbrella') {
      auraMat = this.pool.powerUpUmbrellaAuraMat;
      const holder = new THREE.Group();
      holder.rotation.z = -0.22;

      const stem = new THREE.Mesh(this.pool.umbrellaStemGeo, this.pool.postWoodMat);
      stem.position.y = -0.04;
      stem.castShadow = true;
      holder.add(stem);

      const canopy = new THREE.Mesh(this.pool.umbrellaCanopyGeo, this.pool.stripeRedWhiteMat);
      canopy.position.y = 0.34;
      canopy.castShadow = true;
      holder.add(canopy);

      const tip = new THREE.Mesh(this.pool.umbrellaTipGeo, this.pool.brassMat);
      tip.position.y = 0.52;
      holder.add(tip);

      root.add(holder);
    } else if (kind === 'magnet') {
      auraMat = this.pool.powerUpMagnetAuraMat;
      const holder = new THREE.Group();
      holder.rotation.z = 0.14;

      const arc = new THREE.Mesh(this.pool.magnetArcGeo, this.pool.powerUpMagnetRedMat);
      arc.position.y = 0.08;
      arc.castShadow = true;
      holder.add(arc);

      for (const sx of [-0.3, 0.3]) {
        const leg = new THREE.Mesh(this.pool.magnetLegGeo, this.pool.powerUpMagnetRedMat);
        leg.position.set(sx, -0.05, 0);
        leg.castShadow = true;
        holder.add(leg);

        const tip = new THREE.Mesh(this.pool.magnetTipGeo, this.pool.powerUpMagnetTipMat);
        tip.position.set(sx, -0.23, 0);
        tip.castShadow = true;
        holder.add(tip);
      }

      root.add(holder);
    } else {
      auraMat = this.pool.powerUpMegaAuraMat;
      const holder = new THREE.Group();
      holder.rotation.z = 0.1;

      const gouda = new THREE.Mesh(this.pool.megaGoudaGeo, [
        this.pool.powerUpMegaWaxMat,
        this.pool.cheeseGoldMat,
        this.pool.cheeseGoldMat,
      ]);
      gouda.castShadow = true;
      holder.add(gouda);

      // Tiny golden crown perched atop the mini Gouda!
      const band = new THREE.Mesh(this.pool.megaCrownBandGeo, this.pool.hoopGoldMat);
      band.position.y = 0.44;
      holder.add(band);

      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI) / 2;
        const spike = new THREE.Mesh(this.pool.megaCrownSpikeGeo, this.pool.hoopGoldMat);
        spike.position.set(Math.cos(ang) * 0.14, 0.55, Math.sin(ang) * 0.14);
        holder.add(spike);
      }

      root.add(holder);
    }

    const auraRing = new THREE.Mesh(this.pool.powerUpAuraRingGeo, auraMat);
    auraRing.rotation.x = Math.PI * 0.5;
    auraRing.position.y = -0.34;
    root.add(auraRing);

    this.group.add(root);

    this.powerUps.push({
      id,
      kind,
      position: { ...pos },
      root,
      auraRing,
      baseY: pos.y,
      phase: id * 1.37,
      collected: false,
      popping: false,
      popProgress: 0,
    });
  }

  addStripedBellArch(deckCenter: Vec3, deckWidth: number, yaw: number): void {
    const archHeight = 5.1;
    const pillarLat = deckWidth * 0.5 - 0.38;
    const leftBase = framePoint(deckCenter.x, deckCenter.y, deckCenter.z, yaw, 0, -pillarLat);
    const rightBase = framePoint(deckCenter.x, deckCenter.y, deckCenter.z, yaw, 0, pillarLat);

    this.addStripedPillar(leftBase, archHeight, 0.3);
    this.addStripedPillar(rightBase, archHeight, 0.3);

    // Flaming torches flanking the arch base
    this.addTorchPost(
      framePoint(deckCenter.x, deckCenter.y, deckCenter.z, yaw, -0.75, -pillarLat),
      1.75,
    );
    this.addTorchPost(
      framePoint(deckCenter.x, deckCenter.y, deckCenter.z, yaw, -0.75, pillarLat),
      1.75,
    );

    const beamGroup = new THREE.Group();
    beamGroup.position.set(deckCenter.x, deckCenter.y + archHeight - 0.05, deckCenter.z);
    beamGroup.rotation.y = yaw;

    const beamSpan = pillarLat * 2 + 0.75;
    const beamGeo = this.trackGeo(createTiledBoxGeometry(beamSpan, 0.44, 0.48, 1.5, 1.0));
    const beamMesh = new THREE.Mesh(beamGeo, this.pool.stripeRedWhiteMat);
    beamMesh.castShadow = true;
    beamGroup.add(beamMesh);

    // Decorative golden crest bell high above player clearance
    const bell = new THREE.Mesh(this.pool.pendulumBellBodyGeo, this.pool.bellGoldMat);
    bell.position.y = -0.68;
    bell.scale.setScalar(1.25);
    bell.castShadow = true;
    beamGroup.add(bell);

    const clapper = new THREE.Mesh(this.pool.pendulumBellClapperGeo, this.pool.brassMat);
    clapper.position.y = -1.1;
    beamGroup.add(clapper);

    this.group.add(beamGroup);

    this.addStringLights(
      framePoint(deckCenter.x, deckCenter.y, deckCenter.z, yaw, 0, -pillarLat, archHeight - 0.25),
      framePoint(deckCenter.x, deckCenter.y, deckCenter.z, yaw, 0, pillarLat, archHeight - 0.25),
      0.55,
      9,
    );
  }

  addToastSliceRamp(opts: {
    startTop: Vec3;
    length: number;
    width: number;
    rise: number;
    yaw: number;
    startDist: number;
    endDist: number;
  }): void {
    const endTop = framePoint(
      opts.startTop.x,
      opts.startTop.y,
      opts.startTop.z,
      opts.yaw,
      opts.length,
      0,
      opts.rise,
    );
    const thickness = 0.34;
    const slopeLen = Math.hypot(opts.length, opts.rise);
    const pitch = Math.atan2(opts.rise, opts.length);
    const q = quatFromEulerYXZ(pitch, opts.yaw);
    const upNormal = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    const midTop = new THREE.Vector3(
      (opts.startTop.x + endTop.x) * 0.5,
      (opts.startTop.y + endTop.y) * 0.5,
      (opts.startTop.z + endTop.z) * 0.5,
    );
    const center = midTop.clone().addScaledVector(upNormal, -thickness * 0.5);

    const g = new THREE.Group();
    g.position.copy(center);
    g.quaternion.copy(q);

    // Golden-brown crust outer frame
    const crustGeo = this.trackGeo(new THREE.BoxGeometry(opts.width, thickness, slopeLen));
    const crust = new THREE.Mesh(crustGeo, this.pool.toastCrustMat);
    crust.castShadow = true;
    crust.receiveShadow = true;
    g.add(crust);

    // Warm golden-toasted bread crumb top slab
    const crumbGeo = this.trackGeo(
      new THREE.BoxGeometry(opts.width - 0.32, 0.06, slopeLen - 0.32),
    );
    const crumb = new THREE.Mesh(crumbGeo, this.pool.toastCrumbMat);
    crumb.position.y = thickness * 0.5 + 0.01;
    crumb.receiveShadow = true;
    g.add(crumb);

    // Melted butter pat accent right in the middle of the toast slice
    const patGeo = this.trackGeo(new THREE.BoxGeometry(0.68, 0.05, 0.68));
    const pat = new THREE.Mesh(patGeo, this.pool.butterSlabMat);
    pat.position.y = thickness * 0.5 + 0.035;
    pat.rotation.y = 0.35;
    g.add(pat);

    this.group.add(g);

    this.colliders.push(
      this.physics.addStaticBox(
        { x: center.x, y: center.y, z: center.z },
        { x: opts.width * 0.5, y: thickness * 0.5, z: slopeLen * 0.5 },
        toQuat(q),
        1.15,
      ),
    );

    this.stepZones.push({
      id: this.allocators.nextStepId(),
      segmentIndex: this.segmentIndex,
      centerX: midTop.x,
      centerZ: midTop.z,
      yaw: opts.yaw,
      halfWidth: opts.width * 0.5,
      halfLength: opts.length * 0.5,
      startTopY: opts.startTop.y,
      endTopY: endTop.y,
      minTopY: opts.startTop.y,
      maxTopY: endTop.y,
      startDist: opts.startDist,
      endDist: opts.endDist,
      isGapLanding: false,
      visited: false,
      isSafeRecovery: false,
    });
  }
}

// -----------------------------------------------------------------------------
// Tier-Scaled Parameter Helpers
// -----------------------------------------------------------------------------

function getBoardwalkWidth(segmentIndex: number, diff: number): number {
  if (segmentIndex <= 4) {
    // 7.5m -> 6.5m across segments 1..4
    const t = clamp((segmentIndex - 1) / 3, 0, 1);
    return lerp(7.5, 6.5, t);
  }
  return clamp(lerp(6.4, 4.2, diff), 4.0, 7.5);
}

function getStepPadWidth(segmentIndex: number, diff: number): number {
  if (segmentIndex <= 9) {
    // 5.8m -> 5.0m across segments 5..9
    const t = clamp((segmentIndex - 5) / 4, 0, 1);
    return lerp(5.8, 5.0, t);
  }
  return clamp(lerp(4.9, 2.5, (diff - 0.35) / 0.65), 2.4, 5.8);
}

function getStepGap(segmentIndex: number, diff: number, rng: () => number): number {
  if (segmentIndex <= 3) return 0;
  if (segmentIndex === 4) return 1.2;
  if (segmentIndex <= 9) {
    const t = clamp((segmentIndex - 5) / 4, 0, 1);
    return clamp(lerp(1.3, 1.9, t) + (rng() - 0.5) * 0.16, 1.25, 2.0);
  }
  if (segmentIndex <= 15) {
    const t = clamp((segmentIndex - 10) / 5, 0, 1);
    return clamp(lerp(1.8, 2.3, t) + (rng() - 0.5) * 0.2, 1.65, 2.45);
  }
  if (segmentIndex <= 24) {
    const t = clamp((segmentIndex - 16) / 8, 0, 1);
    return clamp(lerp(2.1, 2.7, t) + (rng() - 0.5) * 0.2, 1.95, 2.85);
  }
  return clamp(lerp(2.4, 3.05, diff) + (rng() - 0.5) * 0.16, 2.25, MAX_GAP_M);
}

function getPlankBridgeWidth(segmentIndex: number, diff: number): number {
  if (segmentIndex <= 15) {
    const t = clamp((segmentIndex - 10) / 5, 0, 1);
    return lerp(3.2, 2.4, t);
  }
  if (segmentIndex <= 24) {
    const t = clamp((segmentIndex - 16) / 8, 0, 1);
    return lerp(2.2, 1.7, t);
  }
  const endlessT = clamp((diff - 0.8) / 0.2, 0, 1);
  return Math.max(MIN_PLANK_WIDTH_M, lerp(1.75, 1.38, endlessT));
}

function getSeesawWidth(segmentIndex: number, diff: number): number {
  if (segmentIndex <= 15) return 3.0;
  if (segmentIndex <= 24) {
    const t = clamp((segmentIndex - 16) / 8, 0, 1);
    return lerp(2.6, 2.2, t);
  }
  return Math.max(1.8, lerp(2.15, 1.8, clamp((diff - 0.8) / 0.2, 0, 1)));
}

// -----------------------------------------------------------------------------
// Entry Deck Helper (Shared by all segments >= 1 for clean seams + milestones)
// -----------------------------------------------------------------------------

function buildEntryDeckWithMilestone(
  b: ChunkBuilder,
  cursor: ChunkCursor,
  tierInfo: DifficultyTierInfo,
  width: number,
  length: number,
  frontTrim: TrimVariant,
  sideTrim: TrimVariant,
  withStringLights = false,
): ChunkCursor {
  const halfL = length * 0.5;
  const center = framePoint(cursor.x, cursor.y, cursor.z, cursor.yaw, halfL, 0);
  const endPos = framePoint(cursor.x, cursor.y, cursor.z, cursor.yaw, length, 0);
  const endDist = cursor.distance + length;

  b.addDeck({
    centerX: center.x,
    topY: cursor.y,
    centerZ: center.z,
    width,
    length,
    yaw: cursor.yaw,
    frontTrim,
    sideTrim,
    startDist: cursor.distance,
    endDist,
  });
  b.addSpineLine(cursor, endPos, cursor.yaw, cursor.distance, endDist);

  // Corner torches
  const torchLat = width * 0.5 - 0.38;
  b.addTorchPost(framePoint(cursor.x, cursor.y, cursor.z, cursor.yaw, 0.45, -torchLat), 1.55);
  b.addTorchPost(framePoint(cursor.x, cursor.y, cursor.z, cursor.yaw, 0.45, torchLat), 1.55);

  if (withStringLights) {
    const leftPost = framePoint(cursor.x, cursor.y, cursor.z, cursor.yaw, 0.45, -torchLat, 2.0);
    const rightPost = framePoint(cursor.x, cursor.y, cursor.z, cursor.yaw, 0.45, torchLat, 2.0);
    b.addStringLights(leftPost, rightPost, 0.45, 7);
  }

  // Milestone lantern + pennant post on right edge of entry deck
  const gateAlong = Math.min(2.4, length * 0.5);
  const postPos = framePoint(cursor.x, cursor.y, cursor.z, cursor.yaw, gateAlong, width * 0.5 - 0.55);
  const triggerPos = framePoint(cursor.x, cursor.y, cursor.z, cursor.yaw, gateAlong, 0);
  b.addMilestoneGate({
    name: tierInfo.name,
    postPos,
    triggerPos,
    triggerRadius: Math.max(3.6, width * 0.58),
    spineDist: cursor.distance + gateAlong,
    yaw: cursor.yaw,
  });

  return {
    x: endPos.x,
    y: cursor.y,
    z: endPos.z,
    yaw: cursor.yaw,
    distance: endDist,
  };
}

// -----------------------------------------------------------------------------
// Chunk Archetype Builders
// -----------------------------------------------------------------------------

function buildStartPlaza(b: ChunkBuilder, cursor: ChunkCursor): ChunkCursor {
  // Wide open 10m x 18m launch straightaway from z = +6.0 to z = -12.0 (spawn at z = 3.5)
  const deckLength = 18.0;
  const deckWidth = 10.0;
  // Spawn is at z = +3.5; startDist = 0 at spawn, exit at z = -12.0 is distance 15.5m
  b.addDeck({
    centerX: 0,
    topY: 0,
    centerZ: -3.0,
    width: deckWidth,
    length: deckLength,
    yaw: 0,
    frontTrim: 'yellow',
    sideTrim: 'blue',
    backTrim: 'none',
    startDist: 0,
    endDist: 15.5,
    initiallyVisited: true,
    isSafeRecovery: true,
  });

  b.addSpineLine({ x: 0, y: 0, z: 3.5 }, { x: 0, y: 0, z: -12.0 }, 0, 0, 15.5);

  // Twin red-and-white striped launch gate pillars + festive catenary string lights
  b.addStripedPillar({ x: -4.35, y: 0, z: -10.5 }, 5.4, 0.36);
  b.addStripedPillar({ x: 4.35, y: 0, z: -10.5 }, 5.4, 0.36);
  b.addStringLights({ x: -4.35, y: 5.1, z: -10.5 }, { x: 4.35, y: 5.1, z: -10.5 }, 0.85, 11);
  b.addStringLights({ x: -4.35, y: 4.9, z: -10.5 }, { x: -4.55, y: 2.35, z: 5.3 }, 0.55, 7);
  b.addStringLights({ x: 4.35, y: 4.9, z: -10.5 }, { x: 4.55, y: 2.35, z: 5.3 }, 0.55, 7);

  // Perimeter rope railings along back & sides (wide open front straightaway, ZERO blocking bollards!)
  b.addRopeRailing(
    [
      { x: -4.65, y: 0, z: -8.2 },
      { x: -4.65, y: 0, z: -4.0 },
      { x: -4.65, y: 0, z: 0.5 },
      { x: -4.65, y: 0, z: 5.55 },
      { x: -2.3, y: 0, z: 5.55 },
      { x: 0.0, y: 0, z: 5.55 },
      { x: 2.3, y: 0, z: 5.55 },
      { x: 4.65, y: 0, z: 5.55 },
      { x: 4.65, y: 0, z: 0.5 },
      { x: 4.65, y: 0, z: -4.0 },
      { x: 4.65, y: 0, z: -8.2 },
    ],
    1.05,
    true,
  );

  // Corner torches
  b.addTorchPost({ x: -4.55, y: 0, z: 5.3 }, 1.75);
  b.addTorchPost({ x: 4.55, y: 0, z: 5.3 }, 1.75);
  b.addTorchPost({ x: -4.55, y: 0, z: -11.5 }, 1.6);
  b.addTorchPost({ x: 4.55, y: 0, z: -11.5 }, 1.6);

  // Welcoming line of golden Swiss cheese wedges straight ahead!
  b.addCheeseWedge({ x: 0, y: 1.15, z: -1.5 });
  b.addCheeseWedge({ x: 0, y: 1.15, z: -5.2 });
  b.addCheeseWedge({ x: 0, y: 1.15, z: -9.0 });

  return {
    x: 0,
    y: cursor.y,
    z: -12.0,
    yaw: 0,
    distance: 15.5,
  };
}

function buildWideBoardwalk(
  b: ChunkBuilder,
  entryCursor: ChunkCursor,
  tierInfo: DifficultyTierInfo,
  rng: () => number,
): ChunkCursor {
  const seg = tierInfo.segmentIndex;
  const width = getBoardwalkWidth(seg, tierInfo.difficulty);
  const isFirstHopSegment = seg === 4;

  // Entry deck with milestone
  let cur = buildEntryDeckWithMilestone(
    b,
    entryCursor,
    tierInfo,
    width,
    5.4,
    'yellow',
    'blue',
    seg === 1 || seg === 4,
  );

  // Sub-deck 1: gentle curved connected boardwalk with outer rope railing
  const maxTurnRad = seg <= 4 ? 0.21 : 0.28; // ~12 deg in Tier 1, ~16 deg later
  const dYaw1 = pickTurnDelta(cur.yaw, maxTurnRad, rng);
  const yaw1 = cur.yaw + dYaw1;
  const len1 = 10.5 + rng() * 2.5;
  const overlap1 = Math.abs(Math.sin(dYaw1)) * width * 0.56 + 0.18;
  const totalLen1 = len1 + overlap1;
  const yMicro1 = cur.y - 0.005;

  const deck1Center = framePoint(cur.x, yMicro1, cur.z, yaw1, (len1 - overlap1) * 0.5, 0);
  const deck1End = framePoint(cur.x, cur.y, cur.z, yaw1, len1, 0);
  const dist1End = cur.distance + len1;

  b.addDeck({
    centerX: deck1Center.x,
    topY: yMicro1,
    centerZ: deck1Center.z,
    width,
    length: totalLen1,
    yaw: yaw1,
    frontTrim: 'blue',
    sideTrim: 'yellow',
    startDist: cur.distance,
    endDist: dist1End,
  });
  b.addSpineLine(cur, deck1End, yaw1, cur.distance, dist1End);

  // Outer-curve rope railing on turn (catches gentle oversteer & guides sightline!)
  if (Math.abs(dYaw1) > 0.04) {
    // Turning left (dYaw1 > 0) puts outer edge on right (+1); turning right (dYaw1 < 0) puts outer on left (-1)
    const outerSign = dYaw1 > 0 ? 1 : -1;
    const edgeLat = outerSign * (width * 0.5 - 0.35);
    const railPts: Vec3[] = [];
    for (let i = 0; i <= 3; i++) {
      const along = lerp(0.5, len1 - 0.4, i / 3);
      railPts.push(framePoint(cur.x, yMicro1, cur.z, yaw1, along, edgeLat));
    }
    b.addRopeRailing(railPts, 1.0, true);
  }

  // Sparse wide-lane edge bollards on Segment 3+ (keeps >= 4.2m wide open center lane!)
  if (seg >= 3 && width >= 6.0) {
    const sideOffset = width * 0.5 - 1.15;
    b.addBollard(framePoint(cur.x, yMicro1, cur.z, yaw1, len1 * 0.32, -sideOffset));
    b.addBollard(framePoint(cur.x, yMicro1, cur.z, yaw1, len1 * 0.68, sideOffset));
  }

  // Butter Boost Pad on Segment 3 (Tier 1 debut!) and higher-tier boardwalks
  if (seg === 3 || (seg >= 5 && rng() < 0.6)) {
    const padW = Math.min(2.6, width * 0.45);
    b.addButterBoostPad({
      center: framePoint(cur.x, yMicro1, cur.z, yaw1, len1 * 0.46, 0),
      yaw: yaw1,
      width: padW,
      length: 4.2,
    });
  }

  // Flowing golden cheese wedges along the racing line
  const curveBias = dYaw1 > 0 ? -0.45 : dYaw1 < 0 ? 0.45 : 0;
  b.addCheeseWedge(framePoint(cur.x, cur.y, cur.z, yaw1, len1 * 0.35, curveBias, 1.15));
  b.addCheeseWedge(framePoint(cur.x, cur.y, cur.z, yaw1, len1 * 0.72, curveBias * 0.6, 1.15));

  b.addTorchPost(framePoint(cur.x, cur.y, cur.z, yaw1, len1 - 0.4, -(width * 0.5 - 0.38)), 1.55);
  b.addTorchPost(framePoint(cur.x, cur.y, cur.z, yaw1, len1 - 0.4, width * 0.5 - 0.38), 1.55);

  cur = {
    x: deck1End.x,
    y: cur.y,
    z: deck1End.z,
    yaw: yaw1,
    distance: dist1End,
  };

  if (isFirstHopSegment) {
    // Segment 4: First gentle 1.2m hop onto a wide 6.5m deck with arc-guide golden cheese wedges!
    const gap = 1.2;
    const hopDy = 0.25;
    const nextY = clamp(cur.y + hopDy, MIN_ELEV_Y, MAX_ELEV_Y);
    const landLen = 9.0;

    // Arc-guide wedges right over the gentle 1.2m gap
    b.addCheeseWedge(framePoint(cur.x, cur.y, cur.z, cur.yaw, gap * 0.5, 0, 1.55));

    const landStart = framePoint(cur.x, nextY, cur.z, cur.yaw, gap, 0);
    const landCenter = framePoint(cur.x, nextY, cur.z, cur.yaw, gap + landLen * 0.5, 0);
    const landEnd = framePoint(cur.x, nextY, cur.z, cur.yaw, gap + landLen, 0);
    const distEnd = cur.distance + gap + landLen;

    b.addDeck({
      centerX: landCenter.x,
      topY: nextY,
      centerZ: landCenter.z,
      width: 6.5,
      length: landLen,
      yaw: cur.yaw,
      frontTrim: 'yellow',
      sideTrim: 'blue',
      backTrim: 'yellow',
      startDist: cur.distance + gap,
      endDist: distEnd,
      isGapLanding: true,
    });
    b.addSpineLine(cur, landEnd, cur.yaw, cur.distance, distEnd);

    // Rewarding wedge on the landing deck
    b.addCheeseWedge(framePoint(landStart.x, nextY, landStart.z, cur.yaw, 4.2, 0, 1.15));
    b.addTorchPost(framePoint(landStart.x, nextY, landStart.z, cur.yaw, 0.5, -2.85), 1.55);
    b.addTorchPost(framePoint(landStart.x, nextY, landStart.z, cur.yaw, 0.5, 2.85), 1.55);

    return {
      x: landEnd.x,
      y: nextY,
      z: landEnd.z,
      yaw: cur.yaw,
      distance: distEnd,
    };
  }

  // Otherwise add a gentle connected shallow ramp/straightaway finishing the boardwalk
  const len2 = 8.5 + rng() * 2.0;
  const targetY = pickElevationTarget(cur.y, seg <= 3 ? 0.9 : 1.5, rng, seg <= 2);
  const end2 = framePoint(cur.x, targetY, cur.z, cur.yaw, len2, 0);
  const dist2End = cur.distance + len2;

  if (Math.abs(targetY - cur.y) > 0.12) {
    b.addRamp({
      startTop: { x: cur.x, y: cur.y, z: cur.z },
      endTop: end2,
      width,
      thickness: 0.56,
      sideTrim: 'yellow',
      startDist: cur.distance,
      endDist: dist2End,
    });
  } else {
    const mid2 = framePoint(cur.x, cur.y, cur.z, cur.yaw, len2 * 0.5, 0);
    b.addDeck({
      centerX: mid2.x,
      topY: cur.y,
      centerZ: mid2.z,
      width,
      length: len2,
      yaw: cur.yaw,
      frontTrim: 'yellow',
      sideTrim: 'blue',
      startDist: cur.distance,
      endDist: dist2End,
    });

    // Tier 3+ wide flat boardwalk finish can feature a swinging pendulum arch!
    if (seg >= 10 && width >= 4.4 && rng() < 0.55) {
      b.addSwingingPendulum({
        deckCenter: mid2,
        deckWidth: width,
        yaw: cur.yaw,
        variant: rng() < 0.5 ? 'bell' : 'ladle',
        speed: clamp(lerp(1.75, 2.25, tierInfo.difficulty), 1.65, 2.35),
        phase: rng() * Math.PI * 2,
      });
    }
  }
  b.addSpineLine(cur, end2, cur.yaw, cur.distance, dist2End);

  return {
    x: end2.x,
    y: targetY,
    z: end2.z,
    yaw: cur.yaw,
    distance: dist2End,
  };
}

function buildGentleRampClimb(
  b: ChunkBuilder,
  entryCursor: ChunkCursor,
  tierInfo: DifficultyTierInfo,
  rng: () => number,
): ChunkCursor {
  const seg = tierInfo.segmentIndex;
  const diff = tierInfo.difficulty;
  const deckW = seg <= 4 ? lerp(7.2, 6.4, (seg - 1) / 3) : clamp(lerp(6.2, 3.2, diff), 3.0, 6.4);
  const rampW = Math.max(MIN_PLANK_WIDTH_M, deckW - (seg <= 4 ? 0.4 : 0.9));

  let cur = buildEntryDeckWithMilestone(b, entryCursor, tierInfo, deckW, 4.8, 'blue', 'yellow');

  // Ramp 1: smooth climb (or descent if near elevation ceiling)
  const rampLen = 11.5 + rng() * 3.0;
  const maxRise = seg <= 4 ? 1.45 : lerp(1.9, 2.9, diff); // ~7 deg in Tier 1, up to ~12.5 deg in Tier 5
  const crestY = pickElevationTarget(cur.y, maxRise, rng, cur.y < 28);
  const rampEnd = framePoint(cur.x, crestY, cur.z, cur.yaw, rampLen, 0);
  const distRampEnd = cur.distance + rampLen;

  b.addRamp({
    startTop: { x: cur.x, y: cur.y, z: cur.z },
    endTop: rampEnd,
    width: rampW,
    thickness: 0.56,
    sideTrim: 'yellow',
    friction: 1.2,
    startDist: cur.distance,
    endDist: distRampEnd,
  });
  b.addSpineLine(cur, rampEnd, cur.yaw, cur.distance, distRampEnd);

  // Crest cheese wedge hovering above top of ramp
  const midRampY = lerp(cur.y, crestY, 0.72);
  b.addCheeseWedge(framePoint(cur.x, midRampY, cur.z, cur.yaw, rampLen * 0.72, 0, 1.15));

  cur = {
    x: rampEnd.x,
    y: crestY,
    z: rampEnd.z,
    yaw: cur.yaw,
    distance: distRampEnd,
  };

  // Crest plateau with festive torches & subtle curve
  const platLen = 7.2 + rng() * 2.0;
  const platCenter = framePoint(cur.x, cur.y, cur.z, cur.yaw, platLen * 0.5, 0);
  const platEnd = framePoint(cur.x, cur.y, cur.z, cur.yaw, platLen, 0);
  const distPlatEnd = cur.distance + platLen;

  b.addDeck({
    centerX: platCenter.x,
    topY: cur.y,
    centerZ: platCenter.z,
    width: deckW,
    length: platLen,
    yaw: cur.yaw,
    frontTrim: 'red',
    sideTrim: 'blue',
    startDist: cur.distance,
    endDist: distPlatEnd,
  });
  b.addSpineLine(cur, platEnd, cur.yaw, cur.distance, distPlatEnd);

  const tLat = deckW * 0.5 - 0.38;
  b.addTorchPost(framePoint(cur.x, cur.y, cur.z, cur.yaw, 0.5, -tLat), 1.6);
  b.addTorchPost(framePoint(cur.x, cur.y, cur.z, cur.yaw, 0.5, tLat), 1.6);
  b.addTorchPost(framePoint(cur.x, cur.y, cur.z, cur.yaw, platLen - 0.5, -tLat), 1.6);
  b.addTorchPost(framePoint(cur.x, cur.y, cur.z, cur.yaw, platLen - 0.5, tLat), 1.6);

  b.addCheeseWedge(framePoint(cur.x, cur.y, cur.z, cur.yaw, platLen * 0.5, 0, 1.15));

  // Optional Butter Boost Pad on Tier 2+ crest plateau
  if (seg >= 5 && deckW >= 4.2 && rng() < 0.45) {
    b.addButterBoostPad({
      center: framePoint(cur.x, cur.y, cur.z, cur.yaw, platLen * 0.52, 0),
      yaw: cur.yaw,
      width: Math.min(2.4, deckW * 0.48),
      length: 3.8,
    });
  }

  cur = {
    x: platEnd.x,
    y: cur.y,
    z: platEnd.z,
    yaw: cur.yaw,
    distance: distPlatEnd,
  };

  // Optional decline ramp in Tier 3+ (teaches smooth braking / downhill flow)
  if (seg >= 10 && cur.y > 4.0 && rng() < 0.65) {
    const decLen = 9.5;
    const decDrop = Math.min(cur.y - 0.5, lerp(1.4, 2.1, diff));
    const exitY = clamp(cur.y - decDrop, MIN_ELEV_Y, MAX_ELEV_Y);
    const decEnd = framePoint(cur.x, exitY, cur.z, cur.yaw, decLen, 0);
    const distDecEnd = cur.distance + decLen;

    b.addRamp({
      startTop: { x: cur.x, y: cur.y, z: cur.z },
      endTop: decEnd,
      width: rampW,
      thickness: 0.54,
      sideTrim: 'red',
      friction: 1.18,
      startDist: cur.distance,
      endDist: distDecEnd,
    });
    b.addSpineLine(cur, decEnd, cur.yaw, cur.distance, distDecEnd);

    cur = {
      x: decEnd.x,
      y: exitY,
      z: decEnd.z,
      yaw: cur.yaw,
      distance: distDecEnd,
    };
  }

  return cur;
}

function buildSkySteps(
  b: ChunkBuilder,
  entryCursor: ChunkCursor,
  tierInfo: DifficultyTierInfo,
  rng: () => number,
): ChunkCursor {
  const seg = tierInfo.segmentIndex;
  const diff = tierInfo.difficulty;
  const padW = getStepPadWidth(seg, diff);
  const useBounceLaunch = seg === 5 || (seg >= 7 && rng() < 0.65);
  const entryW = Math.max(padW + 0.8, useBounceLaunch ? 5.8 : 5.2);
  const entryLen = useBounceLaunch ? 6.0 : 4.6;

  let cur = buildEntryDeckWithMilestone(b, entryCursor, tierInfo, entryW, entryLen, 'yellow', 'blue');

  if (useBounceLaunch) {
    // Trampoline Cracker Bounce Pad positioned cleanly before an exciting wide sky gap!
    const bounceCenter = framePoint(cur.x, cur.y, cur.z, cur.yaw, -1.45, 0);
    b.addCrackerBouncePad({
      center: bounceCenter,
      yaw: cur.yaw,
      impulse: 15.8,
    });

    const bounceGap = clamp(lerp(5.3, 6.2, diff), 5.2, 6.4);
    const bounceDy = cur.y > MAX_ELEV_Y - 4 ? -0.35 : 0.6;
    const landY = clamp(cur.y + bounceDy, MIN_ELEV_Y, MAX_ELEV_Y);
    const landW = Math.max(padW + 0.9, 5.8);
    const landLen = 13.0;

    // Soaring 3-wedge golden cheese arc across the wide sky gap
    b.addCheeseWedge(
      framePoint(cur.x, Math.max(cur.y, landY), cur.z, cur.yaw, bounceGap * 0.28, 0, 2.75),
    );
    b.addCheeseWedge(
      framePoint(cur.x, Math.max(cur.y, landY), cur.z, cur.yaw, bounceGap * 0.55, 0, 3.85),
    );
    b.addCheeseWedge(
      framePoint(cur.x, Math.max(cur.y, landY), cur.z, cur.yaw, bounceGap * 0.82, 0, 2.75),
    );

    const landCenter = framePoint(cur.x, landY, cur.z, cur.yaw, bounceGap + landLen * 0.5, 0);
    const landEnd = framePoint(cur.x, landY, cur.z, cur.yaw, bounceGap + landLen, 0);
    const landStartDist = cur.distance + bounceGap;
    const landEndDist = landStartDist + landLen;

    b.addDeck({
      centerX: landCenter.x,
      topY: landY,
      centerZ: landCenter.z,
      width: landW,
      length: landLen,
      yaw: cur.yaw,
      frontTrim: 'red',
      sideTrim: 'yellow',
      backTrim: 'red',
      startDist: landStartDist,
      endDist: landEndDist,
      isGapLanding: true,
    });
    b.addSpineLine(cur, landEnd, cur.yaw, cur.distance, landEndDist);

    const lLat = landW * 0.5 - 0.36;
    b.addTorchPost(framePoint(cur.x, landY, cur.z, cur.yaw, bounceGap + 0.5, -lLat), 1.55);
    b.addTorchPost(framePoint(cur.x, landY, cur.z, cur.yaw, bounceGap + 0.5, lLat), 1.55);

    cur = {
      x: landEnd.x,
      y: landY,
      z: landEnd.z,
      yaw: cur.yaw,
      distance: landEndDist,
    };
  }

  const padCount = useBounceLaunch ? 2 : seg <= 9 ? 3 : 4;
  const trims: readonly TrimVariant[] = ['blue', 'yellow', 'red'];
  // Keep lateral shift within pad overlap corridor so edge-to-edge jump distance stays <= safeGap
  const maxLatShift = Math.min(padW * 0.42, seg <= 9 ? 0.95 : lerp(1.05, 1.3, diff));

  // Subtle overall heading shift for the stepping stones (capped so inner corner gap never shrinks below wheel diameter!)
  const rawDYaw = pickTurnDelta(cur.yaw, 0.14, rng);
  let stepYaw = cur.yaw + rawDYaw;

  for (let i = 0; i < padCount; i++) {
    const rawGap = getStepGap(seg, diff, rng);
    const stepDy =
      cur.y > MAX_ELEV_Y - 4
        ? -(0.25 + rng() * 0.25)
        : cur.y < 3
          ? 0.25 + rng() * 0.25
          : 0.18 + rng() * 0.34;
    const clampedDy = clamp(stepDy, -0.55, 0.55);
    const nextY = clamp(cur.y + clampedDy, MIN_ELEV_Y, MAX_ELEV_Y);
    const actualDy = nextY - cur.y;

    // On pad 0 (transitioning from cur.yaw -> stepYaw), enforce corner-sweep clearance so inner deck corners
    // NEVER pinch closer than 1.50m (wheel diameter = 1.24m), preventing wheel-wedging V-cracks!
    const prevSpanW = i === 0 ? Math.max(padW, entryW) : padW;
    let safeGap = clamp(
      Math.min(rawGap, MAX_GAP_M - Math.max(0, actualDy) * 0.65),
      1.55,
      MAX_GAP_M,
    );
    if (i === 0) {
      const maxCornerAngle = Math.asin(clamp((safeGap - 1.48) / Math.max(1, prevSpanW), 0, 0.2));
      const clampedDYaw = clamp(rawDYaw, -maxCornerAngle, maxCornerAngle);
      stepYaw = cur.yaw + clampedDYaw;
      const cornerSweep = prevSpanW * Math.abs(Math.sin(clampedDYaw));
      safeGap = clamp(Math.max(safeGap, 1.50 + cornerSweep), 1.55, MAX_GAP_M);
    }

    const padLen = seg <= 9 ? 4.8 : clamp(lerp(4.6, 3.5, diff), 3.3, 4.8);
    const latOffset = (i % 2 === 0 ? -1 : 1) * (0.45 + rng() * 0.55) * maxLatShift;

    // Guide wedge floating over gap (on alternating gaps + first gap)
    if (i === 0 || i === 2) {
      const arcPos = framePoint(
        cur.x,
        Math.max(cur.y, nextY),
        cur.z,
        stepYaw,
        safeGap * 0.5,
        latOffset * 0.5,
        1.35,
      );
      b.addCheeseWedge(arcPos);
    }

    const padCenter = framePoint(
      cur.x,
      nextY,
      cur.z,
      stepYaw,
      safeGap + padLen * 0.5,
      latOffset,
    );
    const padEnd = framePoint(cur.x, nextY, cur.z, stepYaw, safeGap + padLen, latOffset);
    const padStartDist = cur.distance + safeGap;
    const padEndDist = padStartDist + padLen;
    const trim = trims[(seg + i) % trims.length];

    b.addDeck({
      centerX: padCenter.x,
      topY: nextY,
      centerZ: padCenter.z,
      width: padW,
      length: padLen,
      yaw: stepYaw,
      frontTrim: trim,
      sideTrim: trim,
      startDist: padStartDist,
      endDist: padEndDist,
      isGapLanding: true,
    });
    b.addSpineLine(cur, padEnd, stepYaw, cur.distance, padEndDist);

    // Corner torch on alternating side
    const torchSign = i % 2 === 0 ? -1 : 1;
    b.addTorchPost(
      framePoint(
        padCenter.x,
        nextY,
        padCenter.z,
        stepYaw,
        padLen * 0.5 - 0.38,
        torchSign * (padW * 0.5 - 0.32),
      ),
      1.5,
    );

    // Bonus wedge centered on pad 1
    if (i === 1) {
      b.addCheeseWedge({ x: padCenter.x, y: nextY + 1.15, z: padCenter.z });
    }

    cur = {
      x: padEnd.x,
      y: nextY,
      z: padEnd.z,
      yaw: stepYaw,
      distance: padEndDist,
    };
  }

  return cur;
}

function buildPlankBridge(
  b: ChunkBuilder,
  entryCursor: ChunkCursor,
  tierInfo: DifficultyTierInfo,
  rng: () => number,
): ChunkCursor {
  const seg = tierInfo.segmentIndex;
  const diff = tierInfo.difficulty;
  const bridgeW = getPlankBridgeWidth(seg, diff);
  const restW = Math.max(4.6, bridgeW + 2.4);

  let cur = buildEntryDeckWithMilestone(b, entryCursor, tierInfo, restW, 5.0, 'yellow', 'blue');

  // Bridge Span 1 (connected cleanly to entry rest pad)
  const span1Len = 9.5 + rng() * 2.5;
  const midY = pickElevationTarget(cur.y, 0.9, rng, true);
  const span1End = framePoint(cur.x, midY, cur.z, cur.yaw, span1Len, 0);
  const dist1End = cur.distance + span1Len;

  b.addRamp({
    startTop: { x: cur.x, y: cur.y, z: cur.z },
    endTop: span1End,
    width: bridgeW,
    thickness: 0.42,
    sideTrim: 'yellow',
    friction: 1.14,
    startDist: cur.distance,
    endDist: dist1End,
  });
  b.addSpineLine(cur, span1End, cur.yaw, cur.distance, dist1End);

  // Center-line golden cheese wedge guiding balance on Bridge 1
  b.addCheeseWedge(
    framePoint(cur.x, lerp(cur.y, midY, 0.5), cur.z, cur.yaw, span1Len * 0.5, 0, 1.1),
  );

  cur = { x: span1End.x, y: midY, z: span1End.z, yaw: cur.yaw, distance: dist1End };

  // Mid-Rest Torch Pad
  const midLen = 4.4;
  const midCenter = framePoint(cur.x, cur.y, cur.z, cur.yaw, midLen * 0.5, 0);
  const midEnd = framePoint(cur.x, cur.y, cur.z, cur.yaw, midLen, 0);
  const distMidEnd = cur.distance + midLen;

  b.addDeck({
    centerX: midCenter.x,
    topY: cur.y,
    centerZ: midCenter.z,
    width: restW,
    length: midLen,
    yaw: cur.yaw,
    frontTrim: 'blue',
    sideTrim: 'yellow',
    startDist: cur.distance,
    endDist: distMidEnd,
  });
  b.addSpineLine(cur, midEnd, cur.yaw, cur.distance, distMidEnd);

  const mLat = restW * 0.5 - 0.36;
  b.addTorchPost(framePoint(cur.x, cur.y, cur.z, cur.yaw, 0.45, -mLat), 1.5);
  b.addTorchPost(framePoint(cur.x, cur.y, cur.z, cur.yaw, 0.45, mLat), 1.5);
  b.addTorchPost(framePoint(cur.x, cur.y, cur.z, cur.yaw, midLen - 0.45, -mLat), 1.5);
  b.addTorchPost(framePoint(cur.x, cur.y, cur.z, cur.yaw, midLen - 0.45, mLat), 1.5);

  cur = { x: midEnd.x, y: cur.y, z: midEnd.z, yaw: cur.yaw, distance: distMidEnd };

  // Bridge Span 2 (slightly angled off mid-rest pad for carving variety)
  const dYaw2 = pickTurnDelta(cur.yaw, 0.22, rng);
  const yaw2 = cur.yaw + dYaw2;
  const bridge2W = Math.max(MIN_PLANK_WIDTH_M, bridgeW - 0.12);
  const span2Len = 9.5 + rng() * 2.5;
  const exitY = pickElevationTarget(cur.y, 0.9, rng, false);
  const span2Start = framePoint(cur.x, cur.y, cur.z, cur.yaw, -0.15, 0);
  const span2End = framePoint(span2Start.x, exitY, span2Start.z, yaw2, span2Len, 0);
  const dist2End = cur.distance + span2Len;

  b.addRamp({
    startTop: span2Start,
    endTop: span2End,
    width: bridge2W,
    thickness: 0.42,
    sideTrim: 'red',
    friction: 1.14,
    startDist: cur.distance,
    endDist: dist2End,
  });
  b.addSpineLine(cur, span2End, yaw2, cur.distance, dist2End);

  b.addCheeseWedge(
    framePoint(span2Start.x, lerp(cur.y, exitY, 0.5), span2Start.z, yaw2, span2Len * 0.5, 0, 1.1),
  );

  return {
    x: span2End.x,
    y: exitY,
    z: span2End.z,
    yaw: yaw2,
    distance: dist2End,
  };
}

function buildSlalomDeck(
  b: ChunkBuilder,
  entryCursor: ChunkCursor,
  tierInfo: DifficultyTierInfo,
  rng: () => number,
): ChunkCursor {
  const seg = tierInfo.segmentIndex;
  const diff = tierInfo.difficulty;
  const deckW = clamp(lerp(7.6, 6.4, diff), 6.4, 7.8);

  let cur = buildEntryDeckWithMilestone(b, entryCursor, tierInfo, deckW, 4.6, 'blue', 'yellow', true);

  // Two consecutive wide slalom deck sections (so players earn 2 crisp step bonuses across the gauntlet!)
  const subLen = 8.2;
  const totalLen = subLen * 2;
  const startOrigin: Vec3 = { x: cur.x, y: cur.y, z: cur.z };

  for (let s = 0; s < 2; s++) {
    const center = framePoint(cur.x, cur.y, cur.z, cur.yaw, subLen * 0.5, 0);
    const end = framePoint(cur.x, cur.y, cur.z, cur.yaw, subLen, 0);
    const distEnd = cur.distance + subLen;

    b.addDeck({
      centerX: center.x,
      topY: cur.y,
      centerZ: center.z,
      width: deckW,
      length: subLen,
      yaw: cur.yaw,
      frontTrim: s === 1 ? 'red' : 'none',
      sideTrim: 'blue',
      startDist: cur.distance,
      endDist: distEnd,
    });
    b.addSpineLine(cur, end, cur.yaw, cur.distance, distEnd);

    cur = { x: end.x, y: cur.y, z: end.z, yaw: cur.yaw, distance: distEnd };
  }

  // Side safety rope railings along the slalom deck
  const railLat = deckW * 0.5 - 0.34;
  for (const side of [-1, 1]) {
    const pts: Vec3[] = [];
    for (let i = 0; i <= 4; i++) {
      pts.push(
        framePoint(
          startOrigin.x,
          startOrigin.y,
          startOrigin.z,
          cur.yaw,
          lerp(0.4, totalLen - 0.4, i / 4),
          side * railLat,
        ),
      );
    }
    b.addRopeRailing(pts, 1.0, true);
  }

  // Corner torches at exit
  b.addTorchPost(framePoint(startOrigin.x, startOrigin.y, startOrigin.z, cur.yaw, totalLen - 0.5, -railLat), 1.6);
  b.addTorchPost(framePoint(startOrigin.x, startOrigin.y, startOrigin.z, cur.yaw, totalLen - 0.5, railLat), 1.6);

  const flip = rng() < 0.5 ? 1 : -1;

  if (seg <= 9) {
    // Tier 2: playful wide toyblock lanes (generous >= 3.2m weaving space!)
    b.addToyBlock(framePoint(startOrigin.x, startOrigin.y, startOrigin.z, cur.yaw, 3.6, flip * 1.45), 1.45, cur.yaw + 0.18, 'blue');
    b.addToyBlock(framePoint(startOrigin.x, startOrigin.y, startOrigin.z, cur.yaw, 8.2, -flip * 1.55), 1.5, cur.yaw - 0.22, 'yellow');
    b.addToyBlock(framePoint(startOrigin.x, startOrigin.y, startOrigin.z, cur.yaw, 12.6, flip * 1.45), 1.45, cur.yaw + 0.12, 'checker');
    // Cheese wedges along the clean S-curve
    b.addCheeseWedge(framePoint(startOrigin.x, startOrigin.y, startOrigin.z, cur.yaw, 3.6, -flip * 1.5, 1.15));
    b.addCheeseWedge(framePoint(startOrigin.x, startOrigin.y, startOrigin.z, cur.yaw, 8.2, flip * 1.5, 1.15));
    b.addCheeseWedge(framePoint(startOrigin.x, startOrigin.y, startOrigin.z, cur.yaw, 12.6, -flip * 1.5, 1.15));
  } else {
    // Tier 3+: Swinging Pendulum Hazard + alternating bollards & low slalom barriers!
    const hasPendulum = seg === 13 || rng() < 0.78;
    const barW = clamp(deckW * 0.38, 2.4, 2.85);
    const barLat = deckW * 0.5 - barW * 0.5 - 0.6;
    b.addBollard(framePoint(startOrigin.x, startOrigin.y, startOrigin.z, cur.yaw, 2.0, -flip * 2.1));
    b.addSlalomBarrier(framePoint(startOrigin.x, startOrigin.y, startOrigin.z, cur.yaw, 4.1, flip * barLat), barW, cur.yaw);

    if (hasPendulum) {
      // Overhead red-and-white arch with swinging golden bell or giant wooden ladle at deck midpoint!
      const pendulumCenter = framePoint(startOrigin.x, startOrigin.y, startOrigin.z, cur.yaw, 8.2, 0);
      b.addSwingingPendulum({
        deckCenter: pendulumCenter,
        deckWidth: deckW,
        yaw: cur.yaw,
        variant: seg === 13 ? 'bell' : rng() < 0.55 ? 'bell' : 'ladle',
        speed: clamp(lerp(1.75, 2.3, diff), 1.65, 2.35),
        phase: rng() * Math.PI * 2,
      });
      b.addCheeseWedge(framePoint(startOrigin.x, startOrigin.y, startOrigin.z, cur.yaw, 8.2, 0, 1.15));
    } else {
      b.addBollard(framePoint(startOrigin.x, startOrigin.y, startOrigin.z, cur.yaw, 6.4, -flip * 2.2));
      b.addSlalomBarrier(framePoint(startOrigin.x, startOrigin.y, startOrigin.z, cur.yaw, 8.6, -flip * barLat), barW, cur.yaw);
      b.addCheeseWedge(framePoint(startOrigin.x, startOrigin.y, startOrigin.z, cur.yaw, 8.6, flip * 1.65, 1.15));
    }

    b.addToyBlock(framePoint(startOrigin.x, startOrigin.y, startOrigin.z, cur.yaw, 11.8, -flip * 2.0), 1.35, cur.yaw + 0.2, 'yellow');
    b.addSlalomBarrier(framePoint(startOrigin.x, startOrigin.y, startOrigin.z, cur.yaw, 13.8, flip * barLat), barW, cur.yaw);

    // Cheese wedges tucked along the S-curve apexes
    b.addCheeseWedge(framePoint(startOrigin.x, startOrigin.y, startOrigin.z, cur.yaw, 4.1, -flip * 1.65, 1.15));
    b.addCheeseWedge(framePoint(startOrigin.x, startOrigin.y, startOrigin.z, cur.yaw, 13.8, -flip * 1.65, 1.15));
  }

  return cur;
}

function buildSeesawCrossing(
  b: ChunkBuilder,
  entryCursor: ChunkCursor,
  tierInfo: DifficultyTierInfo,
): ChunkCursor {
  const seg = tierInfo.segmentIndex;
  const diff = tierInfo.difficulty;
  const seesawW = getSeesawWidth(seg, diff);
  const deckW = Math.max(5.8, seesawW + 2.8);

  let cur = buildEntryDeckWithMilestone(b, entryCursor, tierInfo, deckW, 5.0, 'yellow', 'blue');

  const seamGap = 0.28;
  const seesawLen = 10.6;
  const pivotAlong = seamGap + seesawLen * 0.5;
  const pivotPos = framePoint(cur.x, cur.y, cur.z, cur.yaw, pivotAlong, 0, -0.18);
  const seesawEndPos = framePoint(cur.x, cur.y, cur.z, cur.yaw, seamGap * 2 + seesawLen, 0);
  const distSeesawEnd = cur.distance + seamGap * 2 + seesawLen;

  b.addSeesawSpan({
    pivotPos,
    width: seesawW,
    length: seesawLen,
    yaw: cur.yaw,
    startDist: cur.distance + seamGap,
    endDist: cur.distance + seamGap + seesawLen,
  });
  b.addSpineLine(cur, seesawEndPos, cur.yaw, cur.distance, distSeesawEnd);

  // Golden cheese wedge hovering over the seesaw balance point!
  b.addCheeseWedge({ x: pivotPos.x, y: pivotPos.y + 1.55, z: pivotPos.z });

  cur = {
    x: seesawEndPos.x,
    y: cur.y,
    z: seesawEndPos.z,
    yaw: cur.yaw,
    distance: distSeesawEnd,
  };

  // Exit landing deck cleanly catching the far end of the seesaw
  const exitLen = 5.4;
  const exitCenter = framePoint(cur.x, cur.y, cur.z, cur.yaw, exitLen * 0.5, 0);
  const exitEnd = framePoint(cur.x, cur.y, cur.z, cur.yaw, exitLen, 0);
  const distExitEnd = cur.distance + exitLen;

  b.addDeck({
    centerX: exitCenter.x,
    topY: cur.y,
    centerZ: exitCenter.z,
    width: deckW,
    length: exitLen,
    yaw: cur.yaw,
    frontTrim: 'blue',
    sideTrim: 'yellow',
    backTrim: 'yellow',
    startDist: cur.distance,
    endDist: distExitEnd,
  });
  b.addSpineLine(cur, exitEnd, cur.yaw, cur.distance, distExitEnd);

  const eLat = deckW * 0.5 - 0.38;
  b.addTorchPost(framePoint(cur.x, cur.y, cur.z, cur.yaw, 0.5, -eLat), 1.55);
  b.addTorchPost(framePoint(cur.x, cur.y, cur.z, cur.yaw, 0.5, eLat), 1.55);
  b.addCheeseWedge(framePoint(cur.x, cur.y, cur.z, cur.yaw, exitLen * 0.55, 0, 1.15));

  return {
    x: exitEnd.x,
    y: cur.y,
    z: exitEnd.z,
    yaw: cur.yaw,
    distance: distExitEnd,
  };
}

function buildBowlingAlley(
  b: ChunkBuilder,
  entryCursor: ChunkCursor,
  tierInfo: DifficultyTierInfo,
): ChunkCursor {
  const diff = tierInfo.difficulty;
  const alleyW = clamp(lerp(8.2, 6.6, diff), 6.6, 8.4);

  let cur = buildEntryDeckWithMilestone(b, entryCursor, tierInfo, alleyW, 4.6, 'none', 'red', true);

  const alleyLen = 11.6;
  const alleyCenter = framePoint(cur.x, cur.y, cur.z, cur.yaw, alleyLen * 0.5, 0);
  const alleyEnd = framePoint(cur.x, cur.y, cur.z, cur.yaw, alleyLen, 0);
  const distEnd = cur.distance + alleyLen;

  b.addDeck({
    centerX: alleyCenter.x,
    topY: cur.y,
    centerZ: alleyCenter.z,
    width: alleyW,
    length: alleyLen,
    yaw: cur.yaw,
    frontTrim: 'yellow',
    sideTrim: 'red',
    startDist: cur.distance,
    endDist: distEnd,
  });
  b.addSpineLine(cur, alleyEnd, cur.yaw, cur.distance, distEnd);

  // Decorative framing toyblocks & torches on the far sides
  const sideBlockLat = alleyW * 0.5 - 1.05;
  b.addToyBlock(framePoint(cur.x, cur.y, cur.z, cur.yaw, 5.2, -sideBlockLat), 1.3, cur.yaw + 0.12, 'checker');
  b.addToyBlock(framePoint(cur.x, cur.y, cur.z, cur.yaw, 5.2, sideBlockLat), 1.3, cur.yaw - 0.14, 'blue');

  const tLat = alleyW * 0.5 - 0.36;
  b.addTorchPost(framePoint(cur.x, cur.y, cur.z, cur.yaw, alleyLen - 0.45, -tLat), 1.6);
  b.addTorchPost(framePoint(cur.x, cur.y, cur.z, cur.yaw, alleyLen - 0.45, tLat), 1.6);

  // Classic 1-2-3 triangle of 6 knockable bowling pins!
  const pinLayout: readonly [number, number][] = [
    [4.6, 0.0],
    [5.55, -0.58],
    [5.55, 0.58],
    [6.5, -1.16],
    [6.5, 0.0],
    [6.5, 1.16],
  ];
  for (const [along, lat] of pinLayout) {
    b.addBowlingPin(framePoint(cur.x, cur.y, cur.z, cur.yaw, along, lat));
  }
  b.strikeWorldPos = framePoint(cur.x, cur.y, cur.z, cur.yaw, 5.6, 0, 1.1);

  // Butter Boost Pad right on the alley lane approach for explosive bowling strikes!
  b.addButterBoostPad({
    center: framePoint(cur.x, cur.y, cur.z, cur.yaw, 1.6, 0),
    yaw: cur.yaw,
    width: 2.3,
    length: 3.1,
  });

  // Golden cheese wedges right behind the strike pocket!
  b.addCheeseWedge(framePoint(cur.x, cur.y, cur.z, cur.yaw, 8.4, 0, 1.15));
  b.addCheeseWedge(framePoint(cur.x, cur.y, cur.z, cur.yaw, 10.2, 0, 1.15));

  return {
    x: alleyEnd.x,
    y: cur.y,
    z: alleyEnd.z,
    yaw: cur.yaw,
    distance: distEnd,
  };
}

function buildSplitPath(
  b: ChunkBuilder,
  entryCursor: ChunkCursor,
  tierInfo: DifficultyTierInfo,
  rng: () => number,
): ChunkCursor {
  const diff = tierInfo.difficulty;
  const hubW = 8.4;

  let cur = buildEntryDeckWithMilestone(b, entryCursor, tierInfo, hubW, 5.0, 'yellow', 'blue');

  const spanLen = 15.6;
  const targetY = pickElevationTarget(cur.y, 1.2, rng, true);
  const bonusSide = rng() < 0.5 ? 1 : -1; // +1 right, -1 left
  const safeSide = -bonusSide;

  // --- Route A: Wider Safe Route (connected ramp / wide stepped deck) ---
  const safeW = clamp(lerp(3.6, 2.8, diff), 2.7, 3.8);
  const safeLat = safeSide * 2.15;
  const midY = lerp(cur.y, targetY, 0.5);

  const safe1Start = framePoint(cur.x, cur.y, cur.z, cur.yaw, 0, safeLat);
  const safe1End = framePoint(cur.x, midY, cur.z, cur.yaw, spanLen * 0.48, safeLat);
  b.addRamp({
    startTop: safe1Start,
    endTop: safe1End,
    width: safeW,
    thickness: 0.52,
    sideTrim: 'blue',
    startDist: cur.distance,
    endDist: cur.distance + spanLen * 0.48,
  });

  // Small forgiving gap or flush bridge onto second half of safe route
  const safeGap = clamp(lerp(1.4, 2.0, diff), 1.3, 2.1);
  const safe2Start = framePoint(cur.x, midY, cur.z, cur.yaw, spanLen * 0.48 + safeGap, safeLat);
  const safe2End = framePoint(cur.x, targetY, cur.z, cur.yaw, spanLen, safeLat);
  b.addRamp({
    startTop: safe2Start,
    endTop: safe2End,
    width: safeW,
    thickness: 0.52,
    sideTrim: 'yellow',
    startDist: cur.distance + spanLen * 0.48 + safeGap,
    endDist: cur.distance + spanLen,
    isGapLanding: true,
  });
  b.addCheeseWedge(
    framePoint(cur.x, lerp(cur.y, targetY, 0.5), cur.z, cur.yaw, spanLen * 0.48 + safeGap * 0.5, safeLat, 1.3),
  );

  // --- Route B: Narrow High-Reward Bonus Cheese Beam! ---
  const bonusW = Math.max(MIN_PLANK_WIDTH_M, lerp(1.5, 1.35, diff));
  const bonusLat = bonusSide * 2.85;
  const bonusStart = framePoint(cur.x, cur.y, cur.z, cur.yaw, 0, bonusLat);
  const bonusEnd = framePoint(cur.x, targetY, cur.z, cur.yaw, spanLen, bonusLat);
  b.addRamp({
    startTop: bonusStart,
    endTop: bonusEnd,
    width: bonusW,
    thickness: 0.38,
    sideTrim: 'red',
    friction: 1.16,
    startDist: cur.distance,
    endDist: cur.distance + spanLen,
    isSafeRecovery: false,
  });

  // Decorative dark timber support struts beneath the narrow bonus beam
  const strutGeo = b.trackGeo(createTiledBoxGeometry(0.3, 2.2, 0.3, 1.2, 1.5));
  for (const frac of [0.25, 0.5, 0.75]) {
    const sy = lerp(cur.y, targetY, frac);
    const sp = framePoint(cur.x, sy - 1.48, cur.z, cur.yaw, spanLen * frac, bonusLat);
    const strut = new THREE.Mesh(strutGeo, b.pool.darkTimberMat);
    strut.position.set(sp.x, sp.y, sp.z);
    strut.rotation.y = cur.yaw;
    strut.castShadow = true;
    b.group.add(strut);
  }

  // 3 tempting golden cheese wedges lining the narrow bonus beam!
  for (const frac of [0.26, 0.52, 0.78]) {
    const wy = lerp(cur.y, targetY, frac);
    b.addCheeseWedge(framePoint(cur.x, wy, cur.z, cur.yaw, spanLen * frac, bonusLat, 1.12));
  }

  const spanEndCenter = framePoint(cur.x, targetY, cur.z, cur.yaw, spanLen, 0);
  const distSpanEnd = cur.distance + spanLen;
  b.addSpineLine(cur, spanEndCenter, cur.yaw, cur.distance, distSpanEnd);

  cur = {
    x: spanEndCenter.x,
    y: targetY,
    z: spanEndCenter.z,
    yaw: cur.yaw,
    distance: distSpanEnd,
  };

  // Rejoin Exit Deck
  const exitLen = 5.2;
  const exitCenter = framePoint(cur.x, cur.y, cur.z, cur.yaw, exitLen * 0.5, 0);
  const exitEnd = framePoint(cur.x, cur.y, cur.z, cur.yaw, exitLen, 0);
  const distExitEnd = cur.distance + exitLen;

  b.addDeck({
    centerX: exitCenter.x,
    topY: cur.y,
    centerZ: exitCenter.z,
    width: hubW,
    length: exitLen,
    yaw: cur.yaw,
    frontTrim: 'blue',
    sideTrim: 'yellow',
    startDist: cur.distance,
    endDist: distExitEnd,
  });
  b.addSpineLine(cur, exitEnd, cur.yaw, cur.distance, distExitEnd);

  const eLat = hubW * 0.5 - 0.38;
  b.addTorchPost(framePoint(cur.x, cur.y, cur.z, cur.yaw, exitLen - 0.45, -eLat), 1.55);
  b.addTorchPost(framePoint(cur.x, cur.y, cur.z, cur.yaw, exitLen - 0.45, eLat), 1.55);

  return {
    x: exitEnd.x,
    y: cur.y,
    z: exitEnd.z,
    yaw: cur.yaw,
    distance: distExitEnd,
  };
}

function buildCloudFerry(
  b: ChunkBuilder,
  entryCursor: ChunkCursor,
  tierInfo: DifficultyTierInfo,
  rng: () => number,
): ChunkCursor {
  const seg = tierInfo.segmentIndex;
  const diff = tierInfo.difficulty;
  const dockW = 6.2;

  let cur = buildEntryDeckWithMilestone(b, entryCursor, tierInfo, dockW, 5.2, 'yellow', 'blue', true);

  // Debut on Seg 11 is longitudinal (carry smoothly across chasm); Tier 4+ mixes longitudinal & lateral!
  const isLateral = seg >= 14 && rng() < 0.5;
  const fwdAxis: Vec3 = { x: -Math.sin(cur.yaw), y: 0, z: -Math.cos(cur.yaw) };
  const rightAxis: Vec3 = { x: Math.cos(cur.yaw), y: 0, z: -Math.sin(cur.yaw) };

  const chasmLen = isLateral ? 6.4 : 11.4;
  const ferryW = isLateral
    ? clamp(lerp(4.0, 3.3, diff), 3.2, 4.0)
    : clamp(lerp(4.4, 3.6, diff), 3.5, 4.4);
  const ferryLen = isLateral ? 6.1 : 5.4;
  const amplitude = isLateral
    ? clamp(lerp(2.4, 3.1, diff), 2.3, 3.2)
    : (chasmLen - ferryLen) * 0.5 - 0.08;
  const speed = isLateral
    ? clamp(lerp(0.92, 1.2, diff), 0.9, 1.25)
    : clamp(lerp(0.84, 1.08, diff), 0.82, 1.12);

  const chasmMid = framePoint(cur.x, cur.y, cur.z, cur.yaw, chasmLen * 0.5, 0);
  const chasmEnd = framePoint(cur.x, cur.y, cur.z, cur.yaw, chasmLen, 0);
  const distChasmEnd = cur.distance + chasmLen;

  // Visual guide track rails underneath the chasm so players clearly read the ferry path
  const trackGroup = new THREE.Group();
  trackGroup.position.set(chasmMid.x, cur.y - 0.72, chasmMid.z);
  trackGroup.rotation.y = cur.yaw;

  if (isLateral) {
    const railSpan = amplitude * 2 + ferryW;
    const railGeo = b.trackGeo(createTiledBoxGeometry(railSpan, 0.16, 0.2, 2.0, 1.0));
    for (const sz of [-ferryLen * 0.34, ferryLen * 0.34]) {
      const rail = new THREE.Mesh(railGeo, b.pool.darkTimberMat);
      rail.position.set(0, 0, sz);
      trackGroup.add(rail);
    }
  } else {
    const railGeo = b.trackGeo(createTiledBoxGeometry(0.2, 0.16, chasmLen + 0.6, 1.0, 2.0));
    for (const sx of [-ferryW * 0.34, ferryW * 0.34]) {
      const rail = new THREE.Mesh(railGeo, b.pool.darkTimberMat);
      rail.position.set(sx, 0, 0);
      trackGroup.add(rail);
    }
  }
  b.group.add(trackGroup);

  b.addMovingFerry({
    baseCenter: chasmMid,
    width: ferryW,
    length: ferryLen,
    yaw: cur.yaw,
    moveAxis: isLateral ? rightAxis : fwdAxis,
    amplitude,
    speed,
    phase: rng() * Math.PI * 2,
    startDist: cur.distance + 0.2,
    endDist: distChasmEnd - 0.2,
    isGapLanding: false,
  });
  b.addSpineLine(cur, chasmEnd, cur.yaw, cur.distance, distChasmEnd);

  // Hovering golden cheese wedge above the middle of the cloud chasm
  b.addCheeseWedge({ x: chasmMid.x, y: cur.y + 1.2, z: chasmMid.z });

  cur = {
    x: chasmEnd.x,
    y: cur.y,
    z: chasmEnd.z,
    yaw: cur.yaw,
    distance: distChasmEnd,
  };

  // Exit landing dock catching the ferry cleanly
  const exitLen = 5.6;
  const exitCenter = framePoint(cur.x, cur.y, cur.z, cur.yaw, exitLen * 0.5, 0);
  const exitEnd = framePoint(cur.x, cur.y, cur.z, cur.yaw, exitLen, 0);
  const distExitEnd = cur.distance + exitLen;

  b.addDeck({
    centerX: exitCenter.x,
    topY: cur.y,
    centerZ: exitCenter.z,
    width: dockW,
    length: exitLen,
    yaw: cur.yaw,
    frontTrim: 'blue',
    sideTrim: 'yellow',
    backTrim: 'yellow',
    startDist: cur.distance,
    endDist: distExitEnd,
  });
  b.addSpineLine(cur, exitEnd, cur.yaw, cur.distance, distExitEnd);

  const eLat = dockW * 0.5 - 0.38;
  b.addTorchPost(framePoint(cur.x, cur.y, cur.z, cur.yaw, 0.5, -eLat), 1.55);
  b.addTorchPost(framePoint(cur.x, cur.y, cur.z, cur.yaw, 0.5, eLat), 1.55);
  b.addCheeseWedge(framePoint(cur.x, cur.y, cur.z, cur.yaw, exitLen * 0.55, 0, 1.15));

  return {
    x: exitEnd.x,
    y: cur.y,
    z: exitEnd.z,
    yaw: cur.yaw,
    distance: distExitEnd,
  };
}

// -----------------------------------------------------------------------------
// 6th-Addition Procedural Archetypes: EscalatingRamps, BankedTrack, RollingLogs
// -----------------------------------------------------------------------------

function buildEscalatingRamps(
  b: ChunkBuilder,
  entryCursor: ChunkCursor,
  tierInfo: DifficultyTierInfo,
): ChunkCursor {
  const diff = tierInfo.difficulty;
  const deckW = clamp(lerp(6.4, 5.4, diff), 5.2, 6.6);

  let cur = buildEntryDeckWithMilestone(b, entryCursor, tierInfo, deckW, 5.0, 'yellow', 'blue', true);

  // If very close to the 44m elevation ceiling, glide gently downward first so all 3 ramps strictly climb!
  if (cur.y > MAX_ELEV_Y - 6.6) {
    const dipLen = 15.0;
    const dipY = Math.max(MIN_ELEV_Y, cur.y - 3.4);
    const dipEnd = framePoint(cur.x, dipY, cur.z, cur.yaw, dipLen, 0);
    const distDip = cur.distance + dipLen;
    b.addRamp({
      startTop: { x: cur.x, y: cur.y, z: cur.z },
      endTop: dipEnd,
      width: deckW,
      thickness: 0.54,
      sideTrim: 'blue',
      startDist: cur.distance,
      endDist: distDip,
    });
    b.addSpineLine(cur, dipEnd, cur.yaw, cur.distance, distDip);
    cur = { x: dipEnd.x, y: dipY, z: dipEnd.z, yaw: cur.yaw, distance: distDip };
  }

  // --- Stage 1: +1.2m landing deck ---
  const r1Len = 4.6;
  const r1Rise = 0.95;
  const r1End = framePoint(cur.x, cur.y + r1Rise, cur.z, cur.yaw, r1Len, 0);
  const d1RampEnd = cur.distance + r1Len;
  b.addRamp({
    startTop: { x: cur.x, y: cur.y, z: cur.z },
    endTop: r1End,
    width: deckW - 0.3,
    thickness: 0.52,
    sideTrim: 'yellow',
    startDist: cur.distance,
    endDist: d1RampEnd,
  });

  const gap1 = 1.75;
  const land1Y = clamp(cur.y + 1.2, MIN_ELEV_Y, MAX_ELEV_Y);
  const land1Len = 6.6;
  const land1Center = framePoint(r1End.x, land1Y, r1End.z, cur.yaw, gap1 + land1Len * 0.5, 0);
  const land1End = framePoint(r1End.x, land1Y, r1End.z, cur.yaw, gap1 + land1Len, 0);
  const d1End = d1RampEnd + gap1 + land1Len;

  b.addCheeseWedge(framePoint(r1End.x, land1Y, r1End.z, cur.yaw, gap1 * 0.35, 0, 1.45));
  b.addCheeseWedge(framePoint(r1End.x, land1Y, r1End.z, cur.yaw, gap1 * 0.78, 0, 1.65));

  b.addDeck({
    centerX: land1Center.x,
    topY: land1Y,
    centerZ: land1Center.z,
    width: deckW,
    length: land1Len,
    yaw: cur.yaw,
    frontTrim: 'blue',
    sideTrim: 'yellow',
    backTrim: 'yellow',
    startDist: d1RampEnd + gap1,
    endDist: d1End,
    isGapLanding: true,
  });
  b.addSpineLine(cur, land1End, cur.yaw, cur.distance, d1End);

  const lat1 = deckW * 0.5 - 0.36;
  b.addTorchPost(framePoint(r1End.x, land1Y, r1End.z, cur.yaw, gap1 + 0.5, -lat1), 1.55);
  b.addTorchPost(framePoint(r1End.x, land1Y, r1End.z, cur.yaw, gap1 + 0.5, lat1), 1.55);

  cur = { x: land1End.x, y: land1Y, z: land1End.z, yaw: cur.yaw, distance: d1End };

  // --- Stage 2: +2.0m higher landing deck ---
  const r2Len = 6.2;
  const r2Rise = 1.38;
  const r2End = framePoint(cur.x, cur.y + r2Rise, cur.z, cur.yaw, r2Len, 0);
  const d2RampEnd = cur.distance + r2Len;
  b.addRamp({
    startTop: { x: cur.x, y: cur.y, z: cur.z },
    endTop: r2End,
    width: deckW - 0.35,
    thickness: 0.52,
    sideTrim: 'blue',
    startDist: cur.distance,
    endDist: d2RampEnd,
  });

  const gap2 = 2.05;
  const land2Y = clamp(cur.y + 2.0, MIN_ELEV_Y, MAX_ELEV_Y);
  const land2Len = 8.8;
  const land2Start = framePoint(r2End.x, land2Y, r2End.z, cur.yaw, gap2, 0);
  const land2Center = framePoint(r2End.x, land2Y, r2End.z, cur.yaw, gap2 + land2Len * 0.5, 0);
  const land2End = framePoint(r2End.x, land2Y, r2End.z, cur.yaw, gap2 + land2Len, 0);
  const d2End = d2RampEnd + gap2 + land2Len;

  b.addCheeseWedge(framePoint(r2End.x, land2Y, r2End.z, cur.yaw, gap2 * 0.35, 0, 1.55));
  b.addCheeseWedge(framePoint(r2End.x, land2Y, r2End.z, cur.yaw, gap2 * 0.8, 0, 1.75));

  b.addDeck({
    centerX: land2Center.x,
    topY: land2Y,
    centerZ: land2Center.z,
    width: deckW,
    length: land2Len,
    yaw: cur.yaw,
    frontTrim: 'red',
    sideTrim: 'blue',
    backTrim: 'blue',
    startDist: d2RampEnd + gap2,
    endDist: d2End,
    isGapLanding: true,
  });
  b.addSpineLine(cur, land2End, cur.yaw, cur.distance, d2End);

  // Built-in Butter Boost + Cracker Launch Pad at the base of the tallest jump!
  b.addButterBoostPad({
    center: framePoint(land2Start.x, land2Y, land2Start.z, cur.yaw, 2.7, 0),
    yaw: cur.yaw,
    width: 2.5,
    length: 3.6,
  });
  b.addCrackerBouncePad({
    center: framePoint(land2Start.x, land2Y, land2Start.z, cur.yaw, 7.1, 0),
    yaw: cur.yaw,
    impulse: 16.8,
  });

  cur = { x: land2End.x, y: land2Y, z: land2End.z, yaw: cur.yaw, distance: d2End };

  // --- Stage 3: Tallest +2.8m Hero Launch Ramp + Sky Gap + Striped Torch/Bell Arch at Crest! ---
  const r3Len = 3.2;
  const r3Rise = 0.72;
  const r3End = framePoint(cur.x, cur.y + r3Rise, cur.z, cur.yaw, r3Len, 0);
  const d3RampEnd = cur.distance + r3Len;
  b.addRamp({
    startTop: { x: cur.x, y: cur.y, z: cur.z },
    endTop: r3End,
    width: deckW - 0.35,
    thickness: 0.52,
    sideTrim: 'red',
    startDist: cur.distance,
    endDist: d3RampEnd,
  });

  const gap3 = 3.9;
  const crestY = clamp(cur.y + 2.8, MIN_ELEV_Y, MAX_ELEV_Y);
  const crestW = Math.max(deckW + 0.4, 6.2);
  const crestLen = 9.4;
  const crestStart = framePoint(r3End.x, crestY, r3End.z, cur.yaw, gap3, 0);
  const crestCenter = framePoint(r3End.x, crestY, r3End.z, cur.yaw, gap3 + crestLen * 0.5, 0);
  const crestEnd = framePoint(r3End.x, crestY, r3End.z, cur.yaw, gap3 + crestLen, 0);
  const d3End = d3RampEnd + gap3 + crestLen;

  // Soaring 3-wedge golden cheese jump arc leading straight through the crest arch
  b.addCheeseWedge(framePoint(cur.x, cur.y, cur.z, cur.yaw, r3Len * 0.65, 0, 2.9));
  b.addCheeseWedge(framePoint(r3End.x, crestY, r3End.z, cur.yaw, gap3 * 0.42, 0, 2.3));
  b.addCheeseWedge(framePoint(r3End.x, crestY, r3End.z, cur.yaw, gap3 * 0.88, 0, 1.55));

  b.addDeck({
    centerX: crestCenter.x,
    topY: crestY,
    centerZ: crestCenter.z,
    width: crestW,
    length: crestLen,
    yaw: cur.yaw,
    frontTrim: 'yellow',
    sideTrim: 'red',
    backTrim: 'red',
    startDist: d3RampEnd + gap3,
    endDist: d3End,
    isGapLanding: true,
  });
  b.addSpineLine(cur, crestEnd, cur.yaw, cur.distance, d3End);

  // Striped torch/bell arch celebrating the crest!
  const archPos = framePoint(crestStart.x, crestY, crestStart.z, cur.yaw, 4.6, 0);
  b.addStripedBellArch(archPos, crestW, cur.yaw);
  b.addCheeseWedge(framePoint(crestStart.x, crestY, crestStart.z, cur.yaw, 6.2, 0, 1.15));

  return {
    x: crestEnd.x,
    y: crestY,
    z: crestEnd.z,
    yaw: cur.yaw,
    distance: d3End,
  };
}

function buildBankedTrack(
  b: ChunkBuilder,
  entryCursor: ChunkCursor,
  tierInfo: DifficultyTierInfo,
  rng: () => number,
): ChunkCursor {
  const diff = tierInfo.difficulty;
  const trackW = clamp(lerp(6.8, 6.0, diff), 5.8, 7.0);

  let cur = buildEntryDeckWithMilestone(b, entryCursor, tierInfo, trackW, 5.0, 'yellow', 'blue', true);

  // Choose sweep direction staying comfortably inside global +-52 deg yaw clamp
  const desiredSweep = (28 + rng() * 10) * (Math.PI / 180); // 28..38 deg
  let turnSign: -1 | 1;
  if (cur.yaw > 0.14) {
    turnSign = -1;
  } else if (cur.yaw < -0.14) {
    turnSign = 1;
  } else {
    turnSign = rng() < 0.5 ? 1 : -1;
  }
  const targetYaw = clamp(cur.yaw + turnSign * desiredSweep, -MAX_YAW_RAD, MAX_YAW_RAD);
  const actualSweep = targetYaw - cur.yaw;
  const effectiveSign: -1 | 1 = actualSweep >= 0 ? 1 : -1;

  const segCount = 10;
  const stepLen = 3.1;
  const slabLen = 3.85; // generous overlap on sweeping curve so corners never gap
  const peakBankRad = (9.5 + rng() * 4.0) * (Math.PI / 180); // 9.5..13.5 deg inward
  const guardPalette: readonly TrimVariant[] = ['yellow', 'blue', 'red'];

  // Slight inclined downhill drop so rolling barrels visibly accelerate down the wooden track!
  const totalDrop = cur.y >= 2.6 ? -1.8 : 0.0;
  const barrelPathLeft: BarrelPathPoint[] = [];
  const barrelPathRight: BarrelPathPoint[] = [];

  for (let i = 0; i < segCount; i++) {
    const t0 = i / segCount;
    const tMid = (i + 0.5) / segCount;
    const t1 = (i + 1) / segCount;
    const segYaw = cur.yaw + actualSweep * tMid;
    const bankRoll = effectiveSign * peakBankRad * Math.sin(tMid * Math.PI);
    const y0 = cur.y + totalDrop * t0;
    const y1 = cur.y + totalDrop * t1;
    const yMid = (y0 + y1) * 0.5 - 0.004 * (i % 2);
    const pitch = Math.atan2(y1 - y0, stepLen);

    const segStart = { x: cur.x, y: y0, z: cur.z };
    const segCenter = framePoint(cur.x, yMid, cur.z, segYaw, stepLen * 0.5, 0);
    const segEnd = framePoint(cur.x, y1, cur.z, segYaw, stepLen, 0);
    const segEndDist = cur.distance + stepLen;

    b.addBankedDeckSegment({
      centerX: segCenter.x,
      topY: yMid,
      centerZ: segCenter.z,
      width: trackW,
      length: slabLen,
      yaw: segYaw,
      pitch,
      roll: bankRoll,
      outerGuardSide: effectiveSign,
      guardColor: guardPalette[i % guardPalette.length],
      innerGuardColor: guardPalette[(i + 1) % guardPalette.length],
      addTrestle: i % 2 === 0,
      startDist: cur.distance,
      endDist: segEndDist,
    });
    b.addSpineLine(segStart, segEnd, segYaw, cur.distance, segEndDist);

    // Record tilted lane waypoints for rolling barrels (respecting bank elevation!)
    const laneLat = 1.45;
    const leftLift = -laneLat * Math.sin(bankRoll);
    const rightLift = laneLat * Math.sin(bankRoll);
    const ptL = framePoint(segCenter.x, yMid + leftLift, segCenter.z, segYaw, 0, -laneLat);
    const ptR = framePoint(segCenter.x, yMid + rightLift, segCenter.z, segYaw, 0, laneLat);
    barrelPathLeft.push({ x: ptL.x, y: ptL.y, z: ptL.z, yaw: segYaw, roll: bankRoll });
    barrelPathRight.push({ x: ptR.x, y: ptR.y, z: ptR.z, yaw: segYaw, roll: bankRoll });

    // Flowing racing-line cheese wedges along the sweeping banked curve
    if (i === 2 || i === 5 || i === 8) {
      const wedgeLat = effectiveSign * 0.65;
      const wedgeLift = wedgeLat * Math.sin(bankRoll);
      b.addCheeseWedge(
        framePoint(segCenter.x, yMid + wedgeLift, segCenter.z, segYaw, 0, wedgeLat, 1.15),
      );
    }

    cur = {
      x: segEnd.x,
      y: y1,
      z: segEnd.z,
      yaw: segYaw,
      distance: segEndDist,
    };
  }

  // Reverse paths so barrels roll rhythmically DOWN the track toward the player!
  barrelPathLeft.reverse();
  barrelPathRight.reverse();
  const barrelSpeed = clamp(lerp(0.14, 0.19, diff), 0.13, 0.2);
  b.addRollingBarrel({
    path: barrelPathLeft,
    variant: 'barrel',
    speed: barrelSpeed,
    phase: 0.08,
  });
  b.addRollingBarrel({
    path: barrelPathRight,
    variant: 'barrel',
    speed: barrelSpeed,
    phase: 0.58,
  });

  // Flat exit deck catching the banked curve seamlessly
  const exitLen = 5.4;
  const exitCenter = framePoint(cur.x, cur.y, cur.z, targetYaw, exitLen * 0.5, 0);
  const exitEnd = framePoint(cur.x, cur.y, cur.z, targetYaw, exitLen, 0);
  const distExitEnd = cur.distance + exitLen;

  b.addDeck({
    centerX: exitCenter.x,
    topY: cur.y,
    centerZ: exitCenter.z,
    width: trackW,
    length: exitLen,
    yaw: targetYaw,
    frontTrim: 'blue',
    sideTrim: 'yellow',
    startDist: cur.distance,
    endDist: distExitEnd,
  });
  b.addSpineLine(cur, exitEnd, targetYaw, cur.distance, distExitEnd);

  const eLat = trackW * 0.5 - 0.36;
  b.addTorchPost(framePoint(cur.x, cur.y, cur.z, targetYaw, exitLen - 0.45, -eLat), 1.55);
  b.addTorchPost(framePoint(cur.x, cur.y, cur.z, targetYaw, exitLen - 0.45, eLat), 1.55);

  return {
    x: exitEnd.x,
    y: cur.y,
    z: exitEnd.z,
    yaw: targetYaw,
    distance: distExitEnd,
  };
}

function buildRollingLogs(
  b: ChunkBuilder,
  entryCursor: ChunkCursor,
  tierInfo: DifficultyTierInfo,
): ChunkCursor {
  const diff = tierInfo.difficulty;
  const deckW = clamp(lerp(5.8, 5.0, diff), 4.8, 6.0);

  let cur = buildEntryDeckWithMilestone(b, entryCursor, tierInfo, deckW, 5.0, 'yellow', 'blue', true);

  const logRadius = 0.72;
  const logWidth = deckW;
  const logCentersAlong = [1.05, 3.55, 6.05];
  const spinMag = clamp(lerp(1.55, 2.25, diff), 1.5, 2.35);
  const spinDirs = [1, -1, 1];
  const gapSpan = 7.1;

  // Decorative dark timber side stringers spanning under the 3 spinning rollers
  const stringerMid = framePoint(cur.x, cur.y - 0.95, cur.z, cur.yaw, gapSpan * 0.5, 0);
  const stringerGroup = new THREE.Group();
  stringerGroup.position.set(stringerMid.x, stringerMid.y, stringerMid.z);
  stringerGroup.rotation.y = cur.yaw;
  const stringerGeo = b.trackGeo(createTiledBoxGeometry(0.28, 0.32, gapSpan + 0.8, 1.0, 2.2));
  for (const sx of [-1, 1]) {
    const beam = new THREE.Mesh(stringerGeo, b.pool.darkTimberMat);
    beam.position.set(sx * (logWidth * 0.5 + 0.28), 0, 0);
    beam.castShadow = true;
    stringerGroup.add(beam);
  }
  b.group.add(stringerGroup);

  for (let i = 0; i < logCentersAlong.length; i++) {
    const along = logCentersAlong[i];
    const center = framePoint(cur.x, cur.y - logRadius, cur.z, cur.yaw, along, 0);
    b.addRollingLog({
      center,
      width: logWidth,
      radius: logRadius,
      yaw: cur.yaw,
      spinSpeed: spinDirs[i] * spinMag,
      phase: i * 1.05,
      startDist: cur.distance + along - logRadius,
      endDist: cur.distance + along + logRadius,
      isGapLanding: i === 0,
    });

    // Hovering golden cheese wedge above each spinning log!
    b.addCheeseWedge(framePoint(cur.x, cur.y, cur.z, cur.yaw, along, 0, 1.2));
  }

  const gapEnd = framePoint(cur.x, cur.y, cur.z, cur.yaw, gapSpan, 0);
  const distGapEnd = cur.distance + gapSpan;
  b.addSpineLine(cur, gapEnd, cur.yaw, cur.distance, distGapEnd);
  cur = { x: gapEnd.x, y: cur.y, z: gapEnd.z, yaw: cur.yaw, distance: distGapEnd };

  // Exit deck catching the far side of the 3rd rolling log
  const exitLen = 5.6;
  const exitCenter = framePoint(cur.x, cur.y, cur.z, cur.yaw, exitLen * 0.5, 0);
  const exitEnd = framePoint(cur.x, cur.y, cur.z, cur.yaw, exitLen, 0);
  const distExitEnd = cur.distance + exitLen;

  b.addDeck({
    centerX: exitCenter.x,
    topY: cur.y,
    centerZ: exitCenter.z,
    width: deckW,
    length: exitLen,
    yaw: cur.yaw,
    frontTrim: 'blue',
    sideTrim: 'yellow',
    backTrim: 'yellow',
    startDist: cur.distance,
    endDist: distExitEnd,
  });
  b.addSpineLine(cur, exitEnd, cur.yaw, cur.distance, distExitEnd);

  const eLat = deckW * 0.5 - 0.36;
  b.addTorchPost(framePoint(cur.x, cur.y, cur.z, cur.yaw, 0.5, -eLat), 1.55);
  b.addTorchPost(framePoint(cur.x, cur.y, cur.z, cur.yaw, 0.5, eLat), 1.55);

  return {
    x: exitEnd.x,
    y: cur.y,
    z: exitEnd.z,
    yaw: cur.yaw,
    distance: distExitEnd,
  };
}

// -----------------------------------------------------------------------------
// 500m Signature Landmark Set-Pieces: Circus, ButterHighway, Kitchen
// -----------------------------------------------------------------------------

function buildLandmarkCircus(
  b: ChunkBuilder,
  entryCursor: ChunkCursor,
  tierInfo: DifficultyTierInfo,
): ChunkCursor {
  const trackW = 7.4;
  const triggerPos = framePoint(
    entryCursor.x,
    entryCursor.y,
    entryCursor.z,
    entryCursor.yaw,
    2.5,
    0,
  );
  b.landmark = {
    kind: 'circus',
    name: 'Sky Circus Ring',
    triggerPos,
    entered: false,
  };

  let cur = buildEntryDeckWithMilestone(b, entryCursor, tierInfo, trackW, 5.6, 'red', 'yellow', true);

  // Twin circus striped entrance pillars + festive string lights
  const pLat = trackW * 0.5 - 0.42;
  const pLeft = framePoint(entryCursor.x, entryCursor.y, entryCursor.z, cur.yaw, 4.4, -pLat);
  const pRight = framePoint(entryCursor.x, entryCursor.y, entryCursor.z, cur.yaw, 4.4, pLat);
  b.addStripedPillar(pLeft, 5.2, 0.34);
  b.addStripedPillar(pRight, 5.2, 0.34);
  b.addStringLights(
    { x: pLeft.x, y: pLeft.y + 4.9, z: pLeft.z },
    { x: pRight.x, y: pRight.y + 4.9, z: pRight.z },
    0.75,
    11,
  );

  // Sweeping wide banked circus curve with 5 glowing golden hoops + zigzag string lights
  const turnSign: -1 | 1 = cur.yaw >= 0 ? -1 : 1;
  const desiredSweep = (32 * Math.PI) / 180;
  const targetYaw = clamp(cur.yaw + turnSign * desiredSweep, -MAX_YAW_RAD, MAX_YAW_RAD);
  const actualSweep = targetYaw - cur.yaw;
  const effectiveSign: -1 | 1 = actualSweep >= 0 ? 1 : -1;

  const segCount = 10;
  const stepLen = 3.5;
  const slabLen = 4.25;
  const peakBankRad = (10.5 * Math.PI) / 180;
  const guardPalette: readonly TrimVariant[] = ['red', 'yellow', 'blue'];

  let prevOuterTop: Vec3 | null = null;
  let prevInnerTop: Vec3 | null = null;

  for (let i = 0; i < segCount; i++) {
    const tMid = (i + 0.5) / segCount;
    const segYaw = cur.yaw + actualSweep * tMid;
    const bankRoll = effectiveSign * peakBankRad * Math.sin(tMid * Math.PI);
    const yMid = cur.y - 0.004 * (i % 2);

    const segStart = { x: cur.x, y: cur.y, z: cur.z };
    const segCenter = framePoint(cur.x, yMid, cur.z, segYaw, stepLen * 0.5, 0);
    const segEnd = framePoint(cur.x, cur.y, cur.z, segYaw, stepLen, 0);
    const segEndDist = cur.distance + stepLen;

    b.addBankedDeckSegment({
      centerX: segCenter.x,
      topY: yMid,
      centerZ: segCenter.z,
      width: trackW,
      length: slabLen,
      yaw: segYaw,
      roll: bankRoll,
      outerGuardSide: effectiveSign,
      guardColor: guardPalette[i % guardPalette.length],
      innerGuardColor: guardPalette[(i + 2) % guardPalette.length],
      addTrestle: i % 2 === 0,
      startDist: cur.distance,
      endDist: segEndDist,
    });
    b.addSpineLine(segStart, segEnd, segYaw, cur.distance, segEndDist);

    // 5 glowing golden circus hoops placed at odd segments 1, 3, 5, 7, 9
    if (i % 2 === 1) {
      const hoopCenter: Vec3 = { x: segCenter.x, y: yMid + 1.55, z: segCenter.z };
      b.addCircusHoop({ center: hoopCenter, yaw: segYaw, roll: bankRoll });
      b.addCheeseWedge({ x: segCenter.x, y: yMid + 1.25, z: segCenter.z });
    }

    // Festive overhead string light poles zigzagging along the circus ring
    if (i % 2 === 0) {
      const outerLat = effectiveSign * (trackW * 0.5 - 0.35);
      const innerLat = -outerLat;
      const outerBase = framePoint(
        segCenter.x,
        yMid + outerLat * Math.sin(bankRoll),
        segCenter.z,
        segYaw,
        0,
        outerLat,
      );
      const innerBase = framePoint(
        segCenter.x,
        yMid + innerLat * Math.sin(bankRoll),
        segCenter.z,
        segYaw,
        0,
        innerLat,
      );
      b.addTorchPost(outerBase, 2.2);
      const outerTop = { x: outerBase.x, y: outerBase.y + 3.2, z: outerBase.z };
      const innerTop = { x: innerBase.x, y: innerBase.y + 3.2, z: innerBase.z };
      b.addStringLights(outerTop, innerTop, 0.45, 7);
      if (prevOuterTop && prevInnerTop) {
        b.addStringLights(prevOuterTop, outerTop, 0.35, 5);
        b.addStringLights(prevInnerTop, innerTop, 0.35, 5);
      }
      prevOuterTop = outerTop;
      prevInnerTop = innerTop;
    }

    cur = {
      x: segEnd.x,
      y: cur.y,
      z: segEnd.z,
      yaw: segYaw,
      distance: segEndDist,
    };
  }

  // Exit circus plaza
  const exitLen = 5.8;
  const exitCenter = framePoint(cur.x, cur.y, cur.z, targetYaw, exitLen * 0.5, 0);
  const exitEnd = framePoint(cur.x, cur.y, cur.z, targetYaw, exitLen, 0);
  const distExitEnd = cur.distance + exitLen;

  b.addDeck({
    centerX: exitCenter.x,
    topY: cur.y,
    centerZ: exitCenter.z,
    width: trackW,
    length: exitLen,
    yaw: targetYaw,
    frontTrim: 'yellow',
    sideTrim: 'red',
    startDist: cur.distance,
    endDist: distExitEnd,
  });
  b.addSpineLine(cur, exitEnd, targetYaw, cur.distance, distExitEnd);

  const eLeft = framePoint(cur.x, cur.y, cur.z, targetYaw, exitLen - 0.8, -pLat);
  const eRight = framePoint(cur.x, cur.y, cur.z, targetYaw, exitLen - 0.8, pLat);
  b.addStripedPillar(eLeft, 4.8, 0.32);
  b.addStripedPillar(eRight, 4.8, 0.32);
  b.addStringLights(
    { x: eLeft.x, y: eLeft.y + 4.5, z: eLeft.z },
    { x: eRight.x, y: eRight.y + 4.5, z: eRight.z },
    0.65,
    9,
  );

  return {
    x: exitEnd.x,
    y: cur.y,
    z: exitEnd.z,
    yaw: targetYaw,
    distance: distExitEnd,
  };
}

function buildLandmarkButterHighway(
  b: ChunkBuilder,
  entryCursor: ChunkCursor,
  tierInfo: DifficultyTierInfo,
): ChunkCursor {
  const highwayW = 7.6;
  const triggerPos = framePoint(
    entryCursor.x,
    entryCursor.y,
    entryCursor.z,
    entryCursor.yaw,
    2.5,
    0,
  );
  b.landmark = {
    kind: 'butterHighway',
    name: 'Butter Highway',
    triggerPos,
    entered: false,
  };

  let cur = buildEntryDeckWithMilestone(
    b,
    entryCursor,
    tierInfo,
    highwayW,
    5.4,
    'yellow',
    'yellow',
    true,
  );

  // Section 1: High-speed downhill butter expressway with twin golden butter boost strips & wedge ribbons!
  const dropLen = 15.6;
  const dropDelta = cur.y > 4.2 ? -3.0 : cur.y > 1.2 ? -(cur.y - 0.5) : 0;
  const dropEndY = clamp(cur.y + dropDelta, MIN_ELEV_Y, MAX_ELEV_Y);
  const dropEnd = framePoint(cur.x, dropEndY, cur.z, cur.yaw, dropLen, 0);
  const distDropEnd = cur.distance + dropLen;

  if (Math.abs(dropEndY - cur.y) > 0.15) {
    b.addRamp({
      startTop: { x: cur.x, y: cur.y, z: cur.z },
      endTop: dropEnd,
      width: highwayW,
      thickness: 0.58,
      sideTrim: 'yellow',
      startDist: cur.distance,
      endDist: distDropEnd,
    });
  } else {
    const mid = framePoint(cur.x, cur.y, cur.z, cur.yaw, dropLen * 0.5, 0);
    b.addDeck({
      centerX: mid.x,
      topY: cur.y,
      centerZ: mid.z,
      width: highwayW,
      length: dropLen,
      yaw: cur.yaw,
      frontTrim: 'yellow',
      sideTrim: 'yellow',
      startDist: cur.distance,
      endDist: distDropEnd,
    });
  }
  b.addSpineLine(cur, dropEnd, cur.yaw, cur.distance, distDropEnd);

  // Twin side-by-side golden butter boost strips + twin wedge ribbons!
  for (const frac of [0.24, 0.68]) {
    const padY = lerp(cur.y, dropEndY, frac);
    for (const lat of [-1.85, 1.85]) {
      b.addButterBoostPad({
        center: framePoint(cur.x, padY, cur.z, cur.yaw, dropLen * frac, lat),
        yaw: cur.yaw,
        width: 2.3,
        length: 4.8,
      });
    }
  }
  for (let i = 0; i < 4; i++) {
    const frac = 0.16 + i * 0.22;
    const wy = lerp(cur.y, dropEndY, frac);
    b.addCheeseWedge(framePoint(cur.x, wy, cur.z, cur.yaw, dropLen * frac, -1.85, 1.15));
    b.addCheeseWedge(framePoint(cur.x, wy, cur.z, cur.yaw, dropLen * frac, 1.85, 1.15));
  }

  cur = { x: dropEnd.x, y: dropEndY, z: dropEnd.z, yaw: cur.yaw, distance: distDropEnd };

  // Section 2: Chained Cracker Jump 1 -> Mid Express Deck -> Chained Cracker Jump 2 -> Exit Deck
  const launch1Len = 5.6;
  const launch1Center = framePoint(cur.x, cur.y, cur.z, cur.yaw, launch1Len * 0.5, 0);
  const launch1End = framePoint(cur.x, cur.y, cur.z, cur.yaw, launch1Len, 0);
  const distLaunch1End = cur.distance + launch1Len;

  b.addDeck({
    centerX: launch1Center.x,
    topY: cur.y,
    centerZ: launch1Center.z,
    width: highwayW,
    length: launch1Len,
    yaw: cur.yaw,
    frontTrim: 'red',
    sideTrim: 'yellow',
    startDist: cur.distance,
    endDist: distLaunch1End,
  });
  b.addSpineLine(cur, launch1End, cur.yaw, cur.distance, distLaunch1End);
  b.addCrackerBouncePad({
    center: framePoint(cur.x, cur.y, cur.z, cur.yaw, launch1Len - 1.55, 0),
    yaw: cur.yaw,
    impulse: 16.0,
  });
  cur = { x: launch1End.x, y: cur.y, z: launch1End.z, yaw: cur.yaw, distance: distLaunch1End };

  // Gap 1 (5.6m) with soaring golden wedge ribbon
  const gap1 = 5.6;
  const midDeckLen = 9.4;
  for (let i = 0; i < 3; i++) {
    const f = 0.24 + i * 0.26;
    const lift = i === 1 ? 3.8 : 2.75;
    b.addCheeseWedge(framePoint(cur.x, cur.y, cur.z, cur.yaw, gap1 * f, 0, lift));
  }

  const midDeckStart = framePoint(cur.x, cur.y, cur.z, cur.yaw, gap1, 0);
  const midDeckCenter = framePoint(cur.x, cur.y, cur.z, cur.yaw, gap1 + midDeckLen * 0.5, 0);
  const midDeckEnd = framePoint(cur.x, cur.y, cur.z, cur.yaw, gap1 + midDeckLen, 0);
  const distMidEnd = cur.distance + gap1 + midDeckLen;

  b.addDeck({
    centerX: midDeckCenter.x,
    topY: cur.y,
    centerZ: midDeckCenter.z,
    width: 7.2,
    length: midDeckLen,
    yaw: cur.yaw,
    frontTrim: 'red',
    sideTrim: 'yellow',
    backTrim: 'yellow',
    startDist: cur.distance + gap1,
    endDist: distMidEnd,
    isGapLanding: true,
  });
  b.addSpineLine(cur, midDeckEnd, cur.yaw, cur.distance, distMidEnd);

  b.addButterBoostPad({
    center: framePoint(midDeckStart.x, cur.y, midDeckStart.z, cur.yaw, 3.2, 0),
    yaw: cur.yaw,
    width: 2.8,
    length: 4.0,
  });
  b.addCrackerBouncePad({
    center: framePoint(midDeckStart.x, cur.y, midDeckStart.z, cur.yaw, midDeckLen - 1.55, 0),
    yaw: cur.yaw,
    impulse: 16.0,
  });
  cur = { x: midDeckEnd.x, y: cur.y, z: midDeckEnd.z, yaw: cur.yaw, distance: distMidEnd };

  // Gap 2 (5.6m) onto Grand Butter Exit Deck
  const gap2 = 5.6;
  const exitLen = 9.0;
  for (let i = 0; i < 3; i++) {
    const f = 0.24 + i * 0.26;
    const lift = i === 1 ? 3.8 : 2.75;
    b.addCheeseWedge(framePoint(cur.x, cur.y, cur.z, cur.yaw, gap2 * f, 0, lift));
  }

  const exitCenter = framePoint(cur.x, cur.y, cur.z, cur.yaw, gap2 + exitLen * 0.5, 0);
  const exitEnd = framePoint(cur.x, cur.y, cur.z, cur.yaw, gap2 + exitLen, 0);
  const distExitEnd = cur.distance + gap2 + exitLen;

  b.addDeck({
    centerX: exitCenter.x,
    topY: cur.y,
    centerZ: exitCenter.z,
    width: highwayW,
    length: exitLen,
    yaw: cur.yaw,
    frontTrim: 'yellow',
    sideTrim: 'blue',
    backTrim: 'yellow',
    startDist: cur.distance + gap2,
    endDist: distExitEnd,
    isGapLanding: true,
  });
  b.addSpineLine(cur, exitEnd, cur.yaw, cur.distance, distExitEnd);

  const eLat = highwayW * 0.5 - 0.38;
  b.addTorchPost(framePoint(cur.x, cur.y, cur.z, cur.yaw, gap2 + 0.6, -eLat), 1.7);
  b.addTorchPost(framePoint(cur.x, cur.y, cur.z, cur.yaw, gap2 + 0.6, eLat), 1.7);
  b.addTorchPost(framePoint(cur.x, cur.y, cur.z, cur.yaw, gap2 + exitLen - 0.6, -eLat), 1.7);
  b.addTorchPost(framePoint(cur.x, cur.y, cur.z, cur.yaw, gap2 + exitLen - 0.6, eLat), 1.7);

  return {
    x: exitEnd.x,
    y: cur.y,
    z: exitEnd.z,
    yaw: cur.yaw,
    distance: distExitEnd,
  };
}

function buildLandmarkKitchen(
  b: ChunkBuilder,
  entryCursor: ChunkCursor,
  tierInfo: DifficultyTierInfo,
): ChunkCursor {
  const counterW = 7.6;
  const triggerPos = framePoint(
    entryCursor.x,
    entryCursor.y,
    entryCursor.z,
    entryCursor.yaw,
    2.5,
    0,
  );
  b.landmark = {
    kind: 'kitchen',
    name: 'Sky Kitchen Counter',
    triggerPos,
    entered: false,
  };

  let cur = buildEntryDeckWithMilestone(b, entryCursor, tierInfo, counterW, 5.2, 'red', 'red', true);

  const startOrigin: Vec3 = { x: cur.x, y: cur.y, z: cur.z };
  const sectionLen = 9.0;
  const totalCounterLen = sectionLen * 3;

  // 3 Checkered Kitchen-Counter Sky Deck Sections
  for (let s = 0; s < 3; s++) {
    const center = framePoint(cur.x, cur.y, cur.z, cur.yaw, sectionLen * 0.5, 0);
    const end = framePoint(cur.x, cur.y, cur.z, cur.yaw, sectionLen, 0);
    const distEnd = cur.distance + sectionLen;

    b.addDeck({
      centerX: center.x,
      topY: cur.y,
      centerZ: center.z,
      width: counterW,
      length: sectionLen,
      yaw: cur.yaw,
      frontTrim: s === 2 ? 'yellow' : 'none',
      sideTrim: 'red',
      surfaceMaterial: b.pool.checkerRedWhiteMat,
      startDist: cur.distance,
      endDist: distEnd,
    });
    b.addSpineLine(cur, end, cur.yaw, cur.distance, distEnd);
    cur = { x: end.x, y: cur.y, z: end.z, yaw: cur.yaw, distance: distEnd };
  }

  // Side counter railings & warm overhead kitchen string lights
  const railLat = counterW * 0.5 - 0.34;
  for (const side of [-1, 1]) {
    const pts: Vec3[] = [];
    for (let i = 0; i <= 6; i++) {
      pts.push(
        framePoint(
          startOrigin.x,
          startOrigin.y,
          startOrigin.z,
          cur.yaw,
          lerp(0.4, totalCounterLen - 0.4, i / 6),
          side * railLat,
        ),
      );
    }
    b.addRopeRailing(pts, 0.98, true);
  }
  for (const along of [4.5, 13.5, 22.5]) {
    const lPost = framePoint(startOrigin.x, startOrigin.y, startOrigin.z, cur.yaw, along, -railLat);
    const rPost = framePoint(startOrigin.x, startOrigin.y, startOrigin.z, cur.yaw, along, railLat);
    b.addTorchPost(lPost, 2.1);
    b.addTorchPost(rPost, 2.1);
    b.addStringLights(
      { x: lPost.x, y: lPost.y + 3.0, z: lPost.z },
      { x: rPost.x, y: rPost.y + 3.0, z: rPost.z },
      0.45,
      9,
    );
  }

  // 3 Animated Rolling-Pin Barrel Hurdles rolling rhythmically down staggered lanes!
  const pinLanes: readonly [number, number][] = [
    [-1.65, 0.05],
    [0.0, 0.38],
    [1.65, 0.72],
  ];
  for (const [lat, phase] of pinLanes) {
    const pTop = framePoint(
      startOrigin.x,
      startOrigin.y,
      startOrigin.z,
      cur.yaw,
      totalCounterLen - 1.4,
      lat,
    );
    const pBot = framePoint(startOrigin.x, startOrigin.y, startOrigin.z, cur.yaw, 1.4, lat);
    b.addRollingBarrel({
      path: [
        { x: pTop.x, y: pTop.y, z: pTop.z, yaw: cur.yaw, roll: 0 },
        { x: pBot.x, y: pBot.y, z: pBot.z, yaw: cur.yaw, roll: 0 },
      ],
      variant: 'rollingPin',
      speed: 0.155,
      phase,
    });
  }

  // 2 Giant Golden Toast-Slice Launch Ramps with airborne cheese wedges above their lips!
  const toast1Start = framePoint(startOrigin.x, startOrigin.y, startOrigin.z, cur.yaw, 6.2, -1.85);
  b.addToastSliceRamp({
    startTop: toast1Start,
    length: 4.0,
    width: 2.5,
    rise: 0.85,
    yaw: cur.yaw,
    startDist: entryCursor.distance + 5.2 + 6.2,
    endDist: entryCursor.distance + 5.2 + 10.2,
  });
  b.addCheeseWedge(
    framePoint(startOrigin.x, startOrigin.y, startOrigin.z, cur.yaw, 11.4, -1.85, 2.25),
  );
  b.addCheeseWedge(
    framePoint(startOrigin.x, startOrigin.y, startOrigin.z, cur.yaw, 13.0, -1.85, 2.45),
  );

  const toast2Start = framePoint(startOrigin.x, startOrigin.y, startOrigin.z, cur.yaw, 16.4, 1.85);
  b.addToastSliceRamp({
    startTop: toast2Start,
    length: 4.0,
    width: 2.5,
    rise: 0.85,
    yaw: cur.yaw,
    startDist: entryCursor.distance + 5.2 + 16.4,
    endDist: entryCursor.distance + 5.2 + 20.4,
  });
  b.addCheeseWedge(
    framePoint(startOrigin.x, startOrigin.y, startOrigin.z, cur.yaw, 21.6, 1.85, 2.25),
  );
  b.addCheeseWedge(
    framePoint(startOrigin.x, startOrigin.y, startOrigin.z, cur.yaw, 23.2, 1.85, 2.45),
  );

  // Exit deck
  const exitLen = 5.0;
  const exitCenter = framePoint(cur.x, cur.y, cur.z, cur.yaw, exitLen * 0.5, 0);
  const exitEnd = framePoint(cur.x, cur.y, cur.z, cur.yaw, exitLen, 0);
  const distExitEnd = cur.distance + exitLen;

  b.addDeck({
    centerX: exitCenter.x,
    topY: cur.y,
    centerZ: exitCenter.z,
    width: 7.0,
    length: exitLen,
    yaw: cur.yaw,
    frontTrim: 'yellow',
    sideTrim: 'blue',
    startDist: cur.distance,
    endDist: distExitEnd,
  });
  b.addSpineLine(cur, exitEnd, cur.yaw, cur.distance, distExitEnd);

  return {
    x: exitEnd.x,
    y: cur.y,
    z: exitEnd.z,
    yaw: cur.yaw,
    distance: distExitEnd,
  };
}

// -----------------------------------------------------------------------------
// Cheese Rain Bonus Wedge Spawner (owned by target chunk for leak-free disposal)
// -----------------------------------------------------------------------------

export function attachRainWedgeToChunk(
  chunk: CourseChunk,
  pool: CourseAssetPool,
  id: number,
  landingPos: Vec3,
  dropHeight: number,
): void {
  const startY = landingPos.y + dropHeight;
  const root = new THREE.Group();
  root.position.set(landingPos.x, startY, landingPos.z);

  const wedgeHolder = new THREE.Group();
  wedgeHolder.rotation.z = 0.22;

  const bodyMesh = new THREE.Mesh(pool.wedgeBodyGeo, [
    pool.cheeseGoldMat,
    pool.cheeseRindMat,
  ]);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  wedgeHolder.add(bodyMesh);

  const wScale = 1.15;
  const wHeight = 0.24 * wScale;
  const holeSpecs: readonly [number, number, number, number][] = [
    [0.06, wHeight * 0.52, -0.05, 0.065],
    [-0.08, wHeight * 0.52, 0.03, 0.048],
    [0.14, wHeight * 0.52, 0.06, 0.052],
  ];
  for (const [hx, hy, hz, hr] of holeSpecs) {
    const hole = new THREE.Mesh(pool.wedgeHoleGeo, pool.cheeseHoleMat);
    hole.position.set(hx * wScale, hy, hz * wScale);
    hole.scale.set(hr * wScale, hr * wScale * 0.55, hr * wScale);
    wedgeHolder.add(hole);
  }
  root.add(wedgeHolder);

  const ring = new THREE.Mesh(pool.wedgeRingGeo, pool.wedgeRingMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -0.26;
  root.add(ring);

  chunk.group.add(root);

  chunk.wedges.push({
    id,
    position: { x: landingPos.x, y: startY, z: landingPos.z },
    root,
    ring,
    baseY: landingPos.y,
    phase: id * 0.85,
    collected: false,
    popping: false,
    popProgress: 0,
    falling: true,
    targetY: landingPos.y,
    fallSpeed: 7.2,
  });
}

// -----------------------------------------------------------------------------
// Main Chunk Factory & Clean Disposal
// -----------------------------------------------------------------------------

export function buildCourseChunk(params: BuildChunkParams): CourseChunk {
  const { segmentIndex, archetype, entryCursor, pool, physics, rng, allocators, spawnPowerUpKind } =
    params;
  const tierInfo = getTierInfo(segmentIndex);
  const builder = new ChunkBuilder(segmentIndex, entryCursor.y, pool, physics, allocators);

  let exitCursor: ChunkCursor;
  switch (archetype) {
    case 'StartPlaza':
      exitCursor = buildStartPlaza(builder, entryCursor);
      break;
    case 'WideBoardwalk':
      exitCursor = buildWideBoardwalk(builder, entryCursor, tierInfo, rng);
      break;
    case 'GentleRampClimb':
      exitCursor = buildGentleRampClimb(builder, entryCursor, tierInfo, rng);
      break;
    case 'SkySteps':
      exitCursor = buildSkySteps(builder, entryCursor, tierInfo, rng);
      break;
    case 'PlankBridge':
      exitCursor = buildPlankBridge(builder, entryCursor, tierInfo, rng);
      break;
    case 'SlalomDeck':
      exitCursor = buildSlalomDeck(builder, entryCursor, tierInfo, rng);
      break;
    case 'SeesawCrossing':
      exitCursor = buildSeesawCrossing(builder, entryCursor, tierInfo);
      break;
    case 'BowlingAlley':
      exitCursor = buildBowlingAlley(builder, entryCursor, tierInfo);
      break;
    case 'SplitPath':
      exitCursor = buildSplitPath(builder, entryCursor, tierInfo, rng);
      break;
    case 'CloudFerry':
      exitCursor = buildCloudFerry(builder, entryCursor, tierInfo, rng);
      break;
    case 'EscalatingRamps':
      exitCursor = buildEscalatingRamps(builder, entryCursor, tierInfo);
      break;
    case 'BankedTrack':
      exitCursor = buildBankedTrack(builder, entryCursor, tierInfo, rng);
      break;
    case 'RollingLogs':
      exitCursor = buildRollingLogs(builder, entryCursor, tierInfo);
      break;
    case 'LandmarkCircus':
      exitCursor = buildLandmarkCircus(builder, entryCursor, tierInfo);
      break;
    case 'LandmarkButterHighway':
      exitCursor = buildLandmarkButterHighway(builder, entryCursor, tierInfo);
      break;
    case 'LandmarkKitchen':
      exitCursor = buildLandmarkKitchen(builder, entryCursor, tierInfo);
      break;
  }

  // Optional rare Power-Up Pickup placed deterministically on a daring side line or high deck!
  if (spawnPowerUpKind && builder.stepZones.length > 0) {
    // Prefer a higher non-entry deck/ramp so power-ups reward risky lines & high ramps
    let chosenZone = builder.stepZones[Math.min(builder.stepZones.length - 1, 1)];
    for (let i = 1; i < builder.stepZones.length; i++) {
      const z = builder.stepZones[i];
      if (z.maxTopY >= chosenZone.maxTopY && z.halfWidth >= 1.35) {
        chosenZone = z;
      }
    }
    const sideSign = rng() < 0.5 ? -1 : 1;
    const maxSafeLat = Math.max(0, chosenZone.halfWidth - 0.72);
    const latOffset =
      chosenZone.halfWidth > 2.2 ? sideSign * Math.min(maxSafeLat, chosenZone.halfWidth * 0.58) : 0;
    const midTopY = (chosenZone.startTopY + chosenZone.endTopY) * 0.5;
    const puPos = framePoint(
      chosenZone.centerX,
      midTopY + 1.25,
      chosenZone.centerZ,
      chosenZone.yaw,
      0,
      latOffset,
    );
    builder.addPowerUpPickup(puPos, spawnPowerUpKind);
  }

  // Safe spawn point for this segment (at Start Plaza spawn or cleanly centered on segment entry deck)
  const spawnPos: Vec3 =
    segmentIndex === 0
      ? { x: 0, y: 0.72, z: 3.5 }
      : framePoint(entryCursor.x, entryCursor.y, entryCursor.z, entryCursor.yaw, 2.2, 0, 0.72);

  return {
    segmentIndex,
    archetype,
    tierInfo,
    group: builder.group,
    entryCursor: { ...entryCursor },
    exitCursor: { ...exitCursor },
    spawnPos,
    spawnYaw: segmentIndex === 0 ? 0 : entryCursor.yaw,
    minDeckY: builder.minDeckY,
    stepZones: builder.stepZones,
    milestone: builder.milestone,
    wedges: builder.wedges,
    pins: builder.pins,
    pinKnockedCount: 0,
    strikeEmitted: false,
    strikeWorldPos: builder.strikeWorldPos,
    seesaws: builder.seesaws,
    boostPads: builder.boostPads,
    bouncePads: builder.bouncePads,
    ferries: builder.ferries,
    pendulums: builder.pendulums,
    barrels: builder.barrels,
    rollingLogs: builder.rollingLogs,
    hoops: builder.hoops,
    powerUps: builder.powerUps,
    landmark: builder.landmark,
    flames: builder.flames,
    bulbs: builder.bulbs,
    spineSamples: builder.spineSamples,
    localGeometries: builder.localGeometries,
    colliders: builder.colliders,
    rigidBodies: builder.rigidBodies,
    joints: builder.joints,
  };
}

/**
 * Releases every GPU geometry and Rapier entity owned by a despawned chunk.
 * Order: impulse joints -> rigid bodies -> static colliders -> geometries.
 */
export function disposeCourseChunk(
  chunk: CourseChunk,
  physics: EndlessCoursePhysicsAdapter,
): void {
  for (let i = 0; i < chunk.joints.length; i++) {
    physics.removeImpulseJoint(chunk.joints[i]);
  }
  for (let i = 0; i < chunk.rigidBodies.length; i++) {
    physics.removeRigidBody(chunk.rigidBodies[i]);
  }
  for (let i = 0; i < chunk.colliders.length; i++) {
    physics.removeCollider(chunk.colliders[i]);
  }
  for (let i = 0; i < chunk.localGeometries.length; i++) {
    chunk.localGeometries[i].dispose();
  }

  chunk.joints.length = 0;
  chunk.rigidBodies.length = 0;
  chunk.colliders.length = 0;
  chunk.localGeometries.length = 0;
}
