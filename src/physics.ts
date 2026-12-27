import RAPIER from '@dimforge/rapier3d-compat';
import type {
  InputState,
  MouseAnimState,
  PhysicsConfig,
  Quat,
  TrickLandingEvent,
  TrickType,
  Vec3,
  WheelPhysicsState,
} from './types';

export const WHEEL_RADIUS = 0.62;
export const WHEEL_HALF_WIDTH = 0.24;
export const WHEEL_BEVEL = 0.06;

const DEG2RAD = Math.PI / 180;
const COYOTE_TIME = 0.14;
const JUMP_BUFFER_TIME = 0.12;
const TIP_WIPEOUT_HOLD = 0.26;
const TURN_AROUND_DURATION = 0.18;
const WHEEL_MASS = 2.4;
// Crowned tire bevel for Rapier contact physics (preserves exact outer radius 0.62 & half-width 0.24)
const PHYSICS_TREAD_BEVEL = 0.21;
// Solid cheese-wheel cylinder inertias: spin around local X (axle), diameter around local Y/Z (yaw/roll)
const WHEEL_SPIN_INERTIA = 0.5 * WHEEL_MASS * WHEEL_RADIUS * WHEEL_RADIUS;
const WHEEL_DIAMETER_INERTIA =
  (WHEEL_MASS * (3 * WHEEL_RADIUS * WHEEL_RADIUS + 4 * WHEEL_HALF_WIDTH * WHEEL_HALF_WIDTH)) / 12;
const JUMP_VELOCITY_SCALE = 0.88;
const MAX_STEP_DT = 0.05;
const MAX_SUBSTEP_DT = 1 / 120;
const STEER_RAMP_IN_RATE = 16.0;
const STEER_RETURN_RATE = 20.0;
const RECOVERY_GRACE_DURATION = 0.75;
const CLOSE_CALL_ARM_RAD = 38 * DEG2RAD;
const CLOSE_CALL_RECOVER_RAD = 15 * DEG2RAD;
const CLOSE_CALL_COOLDOWN = 3.5;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeOutQuad(t: number): number {
  const c = clamp(t, 0, 1);
  return 1 - (1 - c) * (1 - c);
}

function wrapAngle(rad: number): number {
  let a = (rad + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
}

function quatFromAxisAngle(ax: number, ay: number, az: number, angleRad: number): Quat {
  const len = Math.hypot(ax, ay, az);
  if (len < 1e-8) return { x: 0, y: 0, z: 0, w: 1 };
  const half = angleRad * 0.5;
  const s = Math.sin(half) / len;
  return {
    x: ax * s,
    y: ay * s,
    z: az * s,
    w: Math.cos(half),
  };
}

function rotateVecByQuat(q: Quat, v: Vec3): Vec3 {
  const tx = 2 * (q.y * v.z - q.z * v.y);
  const ty = 2 * (q.z * v.x - q.x * v.z);
  const tz = 2 * (q.x * v.y - q.y * v.x);
  return {
    x: v.x + q.w * tx + (q.y * tz - q.z * ty),
    y: v.y + q.w * ty + (q.z * tx - q.x * tz),
    z: v.z + q.w * tz + (q.x * ty - q.y * tx),
  };
}

function dot3(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function normalizeVec3(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z);
  if (len < 1e-8) return { x: 1, y: 0, z: 0 };
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

export class PhysicsWorld {
  readonly world: RAPIER.World;

  private config: PhysicsConfig;
  private wheelBody: RAPIER.RigidBody;
  private wheelCollider: RAPIER.Collider;

  private fallY = -12;
  private headingYaw = 0;
  private wheelSpinRad = 0;
  private targetLeanRad = 0;

  private steerSmoothed = 0;
  private prevYawVel = 0;
  private yawAccelEst = 0;

  private grounded = false;
  private prevGrounded = false;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private postHopGrace = 0;

  private chargeTime = 0;
  private chargeRatio = 0;
  private pendingJumpCharge = 0;
  private justHopped = false;
  private landingImpact = 0;

  private mouseFacing = 1;
  private targetFacing = 1;
  private reverseReleaseTimer = 0;

  private tipTimer = 0;
  private tippedOver = false;
  private fellFromSky = false;
  private isWipedOut = false;
  private wipeoutReason: 'tipped' | 'fell' | null = null;

  private inStumbleRecovery = false;
  private stumbleDuration = 0.85;
  private stumbleElapsed = 0;
  private recoveryProgress = 0;
  private recoveryGraceTimer = 0;

  private butterSlickTimer = 0;
  private closeCallTiltArmed = false;
  private closeCallTiltCooldown = 0;
  private justClosedCallTilt = false;

  private megaActive = false;
  private externalWindX = 0;
  private externalWindZ = 0;

  private umbrellaRescuing = false;
  private umbrellaStartPos: Vec3 = { x: 0, y: 0, z: 0 };
  private umbrellaTargetPos: Vec3 = { x: 0, y: 0, z: 0 };
  private umbrellaStartYaw = 0;
  private umbrellaTargetYaw = 0;
  private umbrellaElapsed = 0;
  private umbrellaDuration = 1.35;

  private airborneTime = 0;
  private activeTrick: TrickType = 'none';
  private trickProgress = 0;
  private tricksInCurrentJump = 0;
  private lastCompletedTrickType: TrickType = 'none';
  private tricksLandedCount = 0;
  private justLandedTrick: TrickLandingEvent | null = null;
  private trickSpinBuffered = false;
  private trickFlipBuffered = false;

  private lastState: WheelPhysicsState;

  private constructor(world: RAPIER.World, config: PhysicsConfig) {
    this.world = world;
    this.config = { ...config };
    this.world.timestep = MAX_SUBSTEP_DT;
    this.world.numSolverIterations = 6;
    this.world.numAdditionalFrictionIterations = 6;

    // Create player cheese wheel dynamic rigid body with exact cheese-wheel cylinder mass properties.
    // 120Hz substeps keep per-step displacement <= 0.11m (<< WHEEL_RADIUS), avoiding Rapier
    // rotational-CCD false-positive angular clamps on fast-spinning banked roundCylinder contacts.
    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(0, WHEEL_RADIUS + 0.1, 3.5)
      .setAdditionalMassProperties(
        WHEEL_MASS,
        { x: 0, y: 0, z: 0 },
        { x: WHEEL_SPIN_INERTIA, y: WHEEL_DIAMETER_INERTIA, z: WHEEL_DIAMETER_INERTIA },
        { x: 0, y: 0, z: 0, w: 1 },
      )
      .setLinearDamping(0.12)
      .setAngularDamping(0.28)
      .setCcdEnabled(false)
      .setCanSleep(false)
      .setAdditionalSolverIterations(4);

    this.wheelBody = this.world.createRigidBody(bodyDesc);

    // Rapier roundCylinder axis is local Y; rotate 90 deg around Z so axle aligns with local X.
    // Use a crowned tire bevel (outer radius = WHEEL_RADIUS, outer half-width = WHEEL_HALF_WIDTH)
    // so banking rolls smoothly across the tread without wide flat-drum yaw scrubbing or edge pinning.
    const colliderRot = quatFromAxisAngle(0, 0, 1, Math.PI * 0.5);
    const colliderDesc = RAPIER.ColliderDesc.roundCylinder(
      WHEEL_HALF_WIDTH - PHYSICS_TREAD_BEVEL,
      WHEEL_RADIUS - PHYSICS_TREAD_BEVEL,
      PHYSICS_TREAD_BEVEL,
    )
      .setRotation(colliderRot)
      .setFriction(0.85)
      .setRestitution(0.05)
      .setDensity(0)
      .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Average);

    this.wheelCollider = this.world.createCollider(colliderDesc, this.wheelBody);

    this.lastState = this.buildState('idle');
  }

  static async create(config: PhysicsConfig): Promise<PhysicsWorld> {
    await RAPIER.init();
    const world = new RAPIER.World({ x: 0, y: config.gravity, z: 0 });
    return new PhysicsWorld(world, config);
  }

  addStaticBox(
    pos: Vec3,
    halfExtents: Vec3,
    rot?: Quat,
    friction = 0.95,
  ): RAPIER.Collider {
    const desc = RAPIER.ColliderDesc.cuboid(halfExtents.x, halfExtents.y, halfExtents.z)
      .setTranslation(pos.x, pos.y, pos.z)
      .setFriction(friction)
      .setRestitution(0.04);
    if (rot) {
      desc.setRotation(rot);
    }
    return this.world.createCollider(desc);
  }

  addKinematicBox(
    pos: Vec3,
    halfExtents: Vec3,
    rot?: Quat,
    friction = 0.95,
  ): { body: RAPIER.RigidBody; collider: RAPIER.Collider } {
    const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
      pos.x,
      pos.y,
      pos.z,
    );
    if (rot) {
      bodyDesc.setRotation(rot);
    }
    const body = this.world.createRigidBody(bodyDesc);
    const colliderDesc = RAPIER.ColliderDesc.cuboid(halfExtents.x, halfExtents.y, halfExtents.z)
      .setFriction(friction)
      .setRestitution(0.04);
    const collider = this.world.createCollider(colliderDesc, body);
    return { body, collider };
  }

  addKinematicCylinder(
    pos: Vec3,
    halfHeight: number,
    radius: number,
    rot?: Quat,
    friction = 0.72,
  ): { body: RAPIER.RigidBody; collider: RAPIER.Collider } {
    const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
      pos.x,
      pos.y,
      pos.z,
    );
    if (rot) {
      bodyDesc.setRotation(rot);
    }
    const body = this.world.createRigidBody(bodyDesc);
    const colliderDesc = RAPIER.ColliderDesc.cylinder(halfHeight, radius)
      .setFriction(friction)
      .setRestitution(0.06);
    const collider = this.world.createCollider(colliderDesc, body);
    return { body, collider };
  }

  addStaticCylinder(
    pos: Vec3,
    halfHeight: number,
    radius: number,
    rot?: Quat,
    friction = 0.85,
  ): RAPIER.Collider {
    const desc = RAPIER.ColliderDesc.cylinder(halfHeight, radius)
      .setTranslation(pos.x, pos.y, pos.z)
      .setFriction(friction)
      .setRestitution(0.08);
    if (rot) {
      desc.setRotation(rot);
    }
    return this.world.createCollider(desc);
  }

  addDynamicProp(
    pos: Vec3,
    halfHeight: number,
    radius: number,
    mass = 0.75,
  ): RAPIER.RigidBody {
    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(pos.x, pos.y, pos.z)
      .setLinearDamping(0.2)
      .setAngularDamping(0.32);
    const body = this.world.createRigidBody(bodyDesc);

    const colliderDesc = RAPIER.ColliderDesc.cylinder(halfHeight, radius)
      .setMass(mass)
      .setFriction(0.62)
      .setRestitution(0.22);
    this.world.createCollider(colliderDesc, body);

    return body;
  }

  addSeesaw(
    pivotPos: Vec3,
    halfExtents: Vec3,
    axis: Vec3 = { x: 1, y: 0, z: 0 },
    yaw = 0,
  ): { body: RAPIER.RigidBody; anchor: RAPIER.RigidBody; joint: RAPIER.ImpulseJoint } {
    const qYaw = quatFromAxisAngle(0, 1, 0, yaw);
    const normAxis = normalizeVec3(axis);

    const anchorDesc = RAPIER.RigidBodyDesc.fixed()
      .setTranslation(pivotPos.x, pivotPos.y, pivotPos.z)
      .setRotation(qYaw);
    const anchor = this.world.createRigidBody(anchorDesc);

    const plankDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(pivotPos.x, pivotPos.y, pivotPos.z)
      .setRotation(qYaw)
      .setAngularDamping(2.6)
      .setLinearDamping(0.4)
      .setCanSleep(false);
    const body = this.world.createRigidBody(plankDesc);

    const colliderDesc = RAPIER.ColliderDesc.cuboid(
      halfExtents.x,
      halfExtents.y,
      halfExtents.z,
    )
      .setMass(5.5)
      .setFriction(1.05)
      .setRestitution(0.02);
    this.world.createCollider(colliderDesc, body);

    const jointData = RAPIER.JointData.revolute(
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: 0 },
      normAxis,
    );
    const joint = this.world.createImpulseJoint(jointData, anchor, body, true);

    if (joint instanceof RAPIER.RevoluteImpulseJoint) {
      joint.setLimits(-0.36, 0.36);
      joint.configureMotorPosition(0, 5.5, 2.4);
    }

    return { body, anchor, joint };
  }

  removeCollider(collider: RAPIER.Collider): void {
    if (collider && this.world.colliders.contains(collider.handle)) {
      this.world.removeCollider(collider, true);
    }
  }

  removeRigidBody(body: RAPIER.RigidBody): void {
    if (body && this.world.bodies.contains(body.handle)) {
      this.world.removeRigidBody(body);
    }
  }

  removeImpulseJoint(joint: RAPIER.ImpulseJoint): void {
    if (joint && this.world.impulseJoints.contains(joint.handle)) {
      this.world.removeImpulseJoint(joint, true);
    }
  }

  updateConfig(partial: Partial<PhysicsConfig>): void {
    this.config = { ...this.config, ...partial };
    this.world.gravity.y = this.config.gravity;
  }

  getConfig(): PhysicsConfig {
    return { ...this.config };
  }

  setFallY(fallY: number): void {
    this.fallY = fallY;
  }

  setMegaMode(active: boolean): void {
    this.megaActive = active;
    this.lastState.megaActive = active;
  }

  setExternalWind(wx: number, wz: number): void {
    this.externalWindX = wx;
    this.externalWindZ = wz;
  }

  isUmbrellaRescuing(): boolean {
    return this.umbrellaRescuing;
  }

  beginUmbrellaRescue(safePos: Vec3, safeYaw: number, durationSec = 1.35): void {
    const curPos = this.wheelBody.translation();
    this.umbrellaStartPos = { x: curPos.x, y: curPos.y, z: curPos.z };
    this.umbrellaTargetPos = { x: safePos.x, y: safePos.y, z: safePos.z };
    this.umbrellaStartYaw = this.headingYaw;
    this.umbrellaTargetYaw = safeYaw;
    this.umbrellaDuration = Math.max(0.25, durationSec);
    this.umbrellaElapsed = 0;
    this.umbrellaRescuing = true;

    this.fellFromSky = false;
    this.tippedOver = false;
    this.isWipedOut = false;
    this.wipeoutReason = null;
    this.inStumbleRecovery = false;
    this.stumbleElapsed = 0;
    this.recoveryProgress = 0;
    this.tipTimer = 0;

    this.chargeTime = 0;
    this.chargeRatio = 0;
    this.jumpBufferTimer = 0;
    this.targetLeanRad = 0;
    this.steerSmoothed = 0;
    this.prevYawVel = 0;
    this.yawAccelEst = 0;
    this.airborneTime = 0;
    this.activeTrick = 'none';
    this.trickProgress = 0;
    this.tricksInCurrentJump = 0;
    this.lastCompletedTrickType = 'none';
    this.justLandedTrick = null;
    this.closeCallTiltArmed = false;

    this.wheelBody.resetForces(true);
    this.wheelBody.resetTorques(true);
    this.wheelBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.wheelBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.wheelBody.wakeUp();

    this.lastState = this.buildState('umbrellaFloat');
  }

  applyBoostPad(dirYaw: number, speedBoost = 5.5, slickDuration = 1.6): void {
    if (this.isWipedOut || this.inStumbleRecovery || this.fellFromSky || this.umbrellaRescuing) return;
    const linVel = this.wheelBody.linvel();
    const fwdX = -Math.sin(dirYaw);
    const fwdZ = -Math.cos(dirYaw);
    let vx = linVel.x + fwdX * speedBoost;
    let vz = linVel.z + fwdZ * speedBoost;
    const maxBoostSpeed = Math.max(
      2,
      this.config.maxSpeed * 1.42 * (this.megaActive ? 1.22 : 1.0),
    );
    const horizSpeed = Math.hypot(vx, vz);
    if (horizSpeed > maxBoostSpeed) {
      const scale = maxBoostSpeed / horizSpeed;
      vx *= scale;
      vz *= scale;
    }
    this.wheelBody.setLinvel({ x: vx, y: linVel.y, z: vz }, true);
    this.wheelBody.wakeUp();
    this.butterSlickTimer = Math.max(this.butterSlickTimer, slickDuration);
    this.lastState.butterSlickTimer = this.butterSlickTimer;
  }

  applyBouncePad(impulse = 15.8): void {
    if (this.isWipedOut || this.inStumbleRecovery || this.fellFromSky || this.umbrellaRescuing) return;
    const linVel = this.wheelBody.linvel();
    const mass = this.wheelBody.mass();

    if (linVel.y < 0) {
      this.wheelBody.setLinvel({ x: linVel.x, y: 0, z: linVel.z }, true);
    }

    const fwdX = -Math.sin(this.headingYaw);
    const fwdZ = -Math.cos(this.headingYaw);
    const fwdSpeed = linVel.x * fwdX + linVel.z * fwdZ;
    const forwardCarrySpeed =
      fwdSpeed >= -1.0
        ? clamp((this.config.maxSpeed - fwdSpeed) * 0.24 + 0.9, 0.7, 2.4)
        : 0.6;

    this.wheelBody.applyImpulse(
      {
        x: fwdX * forwardCarrySpeed * mass,
        y: impulse * mass,
        z: fwdZ * forwardCarrySpeed * mass,
      },
      true,
    );
    this.wheelBody.wakeUp();

    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.chargeTime = 0;
    this.chargeRatio = 0;
    this.grounded = false;
    this.postHopGrace = 0.12;
    this.justHopped = true;
    this.lastState.grounded = false;
    this.lastState.justHopped = true;
  }

  beginStumbleRecovery(durationSec: number): void {
    if (this.fellFromSky || this.umbrellaRescuing) return;
    this.inStumbleRecovery = true;
    this.tippedOver = true;
    this.isWipedOut = true;
    this.wipeoutReason = 'tipped';
    this.stumbleDuration = Math.max(0.1, durationSec);
    this.stumbleElapsed = 0;
    this.recoveryProgress = 0;
    this.chargeTime = 0;
    this.chargeRatio = 0;
    this.jumpBufferTimer = 0;
    this.targetLeanRad = 0;
    this.activeTrick = 'none';
    this.trickProgress = 0;
    this.tricksInCurrentJump = 0;
    this.lastCompletedTrickType = 'none';
    this.lastState = this.buildState('stumble');
  }

  recoverOnWheel(safePos?: Vec3, safeYaw?: number): void {
    const curPos = this.wheelBody.translation();
    const curRot = this.wheelBody.rotation();
    const curAxle = rotateVecByQuat(curRot, { x: 1, y: 0, z: 0 });
    const curRollAbs = Math.abs(Math.asin(clamp(curAxle.y, -1, 1)));
    // Standing a flat-lying wheel upright lifts its center by up to (R - halfWidth)
    const uprightLift = Math.max(0, (WHEEL_RADIUS - WHEEL_HALF_WIDTH) * Math.sin(curRollAbs));

    let targetX = curPos.x;
    let targetY = curPos.y + uprightLift;
    let targetZ = curPos.z;
    let targetYaw = this.headingYaw;

    if (safePos) {
      const dx = safePos.x - curPos.x;
      const dz = safePos.z - curPos.z;
      const horizDist = Math.hypot(dx, dz);
      const yDrop = safePos.y - curPos.y;

      if (yDrop > 0.4 || !this.grounded) {
        // Precariously low or hanging off an edge: pull clearly back onto safe deck
        targetX = lerp(curPos.x, safePos.x, 0.78);
        targetZ = lerp(curPos.z, safePos.z, 0.78);
        targetY = Math.max(targetY, safePos.y);
      } else if (horizDist > 0.4) {
        // Gently nudge inward while mostly preserving current XZ spot
        const nudge = clamp((horizDist - 0.4) / Math.max(horizDist, 0.4), 0, 0.45);
        targetX = curPos.x + dx * nudge;
        targetZ = curPos.z + dz * nudge;
        targetY = Math.max(targetY, safePos.y);
      } else {
        targetY = Math.max(targetY, safePos.y);
      }
    }

    if (safeYaw !== undefined) {
      if (!this.grounded) {
        targetYaw = safeYaw;
      } else {
        const yawDiff = wrapAngle(safeYaw - this.headingYaw);
        if (Math.abs(yawDiff) > (120 * Math.PI) / 180) {
          targetYaw = safeYaw;
        }
      }
    }

    const q = quatFromAxisAngle(0, 1, 0, targetYaw);
    this.wheelBody.resetForces(true);
    this.wheelBody.resetTorques(true);
    this.wheelBody.setTranslation({ x: targetX, y: targetY, z: targetZ }, true);
    this.wheelBody.setRotation(q, true);
    this.wheelBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.wheelBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.wheelBody.wakeUp();

    this.headingYaw = targetYaw;
    this.targetLeanRad = 0;
    this.steerSmoothed = 0;
    this.prevYawVel = 0;
    this.yawAccelEst = 0;

    this.chargeTime = 0;
    this.chargeRatio = 0;
    this.jumpBufferTimer = 0;
    this.postHopGrace = 0;
    this.justHopped = false;
    this.justClosedCallTilt = false;
    this.landingImpact = 0;

    this.mouseFacing = 1;
    this.targetFacing = 1;
    this.reverseReleaseTimer = 0;

    this.tipTimer = 0;
    this.tippedOver = false;
    this.fellFromSky = false;
    this.isWipedOut = false;
    this.wipeoutReason = null;

    this.inStumbleRecovery = false;
    this.stumbleElapsed = 0;
    this.recoveryProgress = 0;
    this.recoveryGraceTimer = RECOVERY_GRACE_DURATION;
    this.butterSlickTimer = 0;
    this.closeCallTiltArmed = false;
    this.justClosedCallTilt = false;
    this.umbrellaRescuing = false;
    this.umbrellaElapsed = 0;
    this.airborneTime = 0;
    this.activeTrick = 'none';
    this.trickProgress = 0;
    this.tricksInCurrentJump = 0;
    this.lastCompletedTrickType = 'none';
    this.justLandedTrick = null;

    this.world.propagateModifiedBodyPositionsToColliders();
    this.world.updateSceneQueries();
    this.lastState = this.buildState('idle');
  }

  respawn(pos: Vec3, yaw: number): void {
    const q = quatFromAxisAngle(0, 1, 0, yaw);
    this.wheelBody.resetForces(true);
    this.wheelBody.resetTorques(true);
    this.wheelBody.setTranslation(pos, true);
    this.wheelBody.setRotation(q, true);
    this.wheelBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.wheelBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.wheelBody.wakeUp();

    this.headingYaw = yaw;
    this.wheelSpinRad = 0;
    this.targetLeanRad = 0;
    this.steerSmoothed = 0;
    this.prevYawVel = 0;
    this.yawAccelEst = 0;

    this.grounded = false;
    this.prevGrounded = false;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.postHopGrace = 0;
    this.chargeTime = 0;
    this.chargeRatio = 0;
    this.pendingJumpCharge = 0;
    this.justHopped = false;
    this.justClosedCallTilt = false;
    this.landingImpact = 0;

    this.mouseFacing = 1;
    this.targetFacing = 1;
    this.reverseReleaseTimer = 0;

    this.tipTimer = 0;
    this.tippedOver = false;
    this.fellFromSky = false;
    this.isWipedOut = false;
    this.wipeoutReason = null;

    this.inStumbleRecovery = false;
    this.stumbleElapsed = 0;
    this.recoveryProgress = 0;
    this.recoveryGraceTimer = 0;
    this.butterSlickTimer = 0;
    this.closeCallTiltArmed = false;
    this.closeCallTiltCooldown = 0;
    this.justClosedCallTilt = false;

    this.megaActive = false;
    this.externalWindX = 0;
    this.externalWindZ = 0;
    this.umbrellaRescuing = false;
    this.umbrellaElapsed = 0;
    this.airborneTime = 0;
    this.activeTrick = 'none';
    this.trickProgress = 0;
    this.tricksInCurrentJump = 0;
    this.lastCompletedTrickType = 'none';
    this.tricksLandedCount = 0;
    this.justLandedTrick = null;
    this.trickSpinBuffered = false;
    this.trickFlipBuffered = false;

    this.world.propagateModifiedBodyPositionsToColliders();
    this.world.updateSceneQueries();
    this.lastState = this.buildState('idle');
  }

  step(dt: number, input: InputState): WheelPhysicsState {
    const clampedDt = clamp(dt, 0, MAX_STEP_DT);
    if (clampedDt <= 0) {
      return this.getState();
    }

    const substeps = Math.max(1, Math.min(6, Math.ceil(clampedDt / MAX_SUBSTEP_DT)));
    const subDt = clampedDt / substeps;
    this.world.timestep = subDt;

    this.justHopped = false;
    this.justClosedCallTilt = false;
    this.justLandedTrick = null;
    this.landingImpact = 0;

    this.trickSpinBuffered = Boolean(input.trickSpinPressed);
    this.trickFlipBuffered = Boolean(input.trickFlipPressed);

    const canControl =
      !this.isWipedOut && !this.inStumbleRecovery && !this.fellFromSky && !this.umbrellaRescuing;

    // Handle jump release edge once per frame before substeps
    if (input.jumpJustReleased && canControl) {
      this.pendingJumpCharge = this.chargeRatio;
      this.jumpBufferTimer = JUMP_BUFFER_TIME;
      this.chargeTime = 0;
      this.chargeRatio = 0;
    }

    const moveInput =
      input.moveAxis !== undefined && Math.abs(input.moveAxis) > 0.01
        ? clamp(input.moveAxis, -1, 1)
        : (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
    const steerInput =
      input.steerAxis !== undefined && Math.abs(input.steerAxis) > 0.01
        ? clamp(input.steerAxis, -1, 1)
        : (input.right ? 1 : 0) - (input.left ? 1 : 0);

    for (let i = 0; i < substeps; i++) {
      this.stepSubstep(subDt, input, moveInput, steerInput);
    }

    const animState = this.computeAnimState(moveInput, steerInput);
    this.lastState = this.buildState(animState);
    return this.getState();
  }

  getState(): WheelPhysicsState {
    return {
      ...this.lastState,
      position: { ...this.lastState.position },
      quaternion: { ...this.lastState.quaternion },
      linearVelocity: { ...this.lastState.linearVelocity },
      angularVelocity: { ...this.lastState.angularVelocity },
      justLandedTrick: this.lastState.justLandedTrick
        ? { ...this.lastState.justLandedTrick }
        : null,
    };
  }

  private stepSubstep(
    dt: number,
    input: InputState,
    moveInput: number,
    steerInput: number,
  ): void {
    // Cocktail Umbrella Rescue: smooth buoyant arc lift back to safe deck
    if (this.umbrellaRescuing) {
      this.umbrellaElapsed = Math.min(this.umbrellaDuration, this.umbrellaElapsed + dt);
      const t = clamp(this.umbrellaElapsed / this.umbrellaDuration, 0, 1);
      const s = t * t * (3 - 2 * t);
      const arcLift = Math.sin(Math.PI * t) * 2.6;
      const nx = lerp(this.umbrellaStartPos.x, this.umbrellaTargetPos.x, s);
      const ny = lerp(this.umbrellaStartPos.y, this.umbrellaTargetPos.y, s) + arcLift;
      const nz = lerp(this.umbrellaStartPos.z, this.umbrellaTargetPos.z, s);
      const yawDelta = wrapAngle(this.umbrellaTargetYaw - this.umbrellaStartYaw);
      const nyaw = this.umbrellaStartYaw + yawDelta * s;
      const q = quatFromAxisAngle(0, 1, 0, nyaw);

      this.wheelBody.resetForces(false);
      this.wheelBody.resetTorques(false);
      this.wheelBody.setTranslation({ x: nx, y: ny, z: nz }, true);
      this.wheelBody.setRotation(q, true);
      this.wheelBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
      this.wheelBody.setAngvel({ x: 0, y: 0, z: 0 }, true);

      this.world.step();

      // Re-pin after world step so gravity never drags the wheel off the buoyant arc
      this.wheelBody.resetForces(false);
      this.wheelBody.resetTorques(false);
      this.wheelBody.setTranslation({ x: nx, y: ny, z: nz }, true);
      this.wheelBody.setRotation(q, true);
      this.wheelBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
      this.wheelBody.setAngvel({ x: 0, y: 0, z: 0 }, true);

      this.headingYaw = nyaw;
      this.targetLeanRad = 0;
      this.steerSmoothed = 0;
      this.prevYawVel = 0;
      this.yawAccelEst = 0;
      this.prevGrounded = this.grounded;
      this.grounded = false;
      this.airborneTime = 0;

      if (t >= 1) {
        this.umbrellaRescuing = false;
        this.headingYaw = this.umbrellaTargetYaw;
        const qFinal = quatFromAxisAngle(0, 1, 0, this.umbrellaTargetYaw);
        this.wheelBody.setTranslation(this.umbrellaTargetPos, true);
        this.wheelBody.setRotation(qFinal, true);
        this.wheelBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
        this.wheelBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
        this.wheelBody.wakeUp();
        this.recoveryGraceTimer = 0.85;
        this.tipTimer = 0;
        this.tippedOver = false;
        this.fellFromSky = false;
        this.isWipedOut = false;
        this.wipeoutReason = null;
        this.world.propagateModifiedBodyPositionsToColliders();
        this.world.updateSceneQueries();
      }
      return;
    }
    const pos = this.wheelBody.translation();
    const rot = this.wheelBody.rotation();
    const linVel = this.wheelBody.linvel();
    const angVel = this.wheelBody.angvel();

    const preStepVy = linVel.y;

    // Derive wheel frame from rigid-body orientation:
    // Local +X = axleWorld (right), local -Z = forwardHoriz, local +Y = up.
    // Positive roll angle +theta around forwardHoriz leans top RIGHT (+X) and drops +X axle down:
    // axleWorld.y = -sin(theta) => lateralTiltRad = -theta => rollAngleRad = -lateralTiltRad = +theta.
    const axleWorld = rotateVecByQuat(rot, { x: 1, y: 0, z: 0 });
    const lateralTiltRad = Math.asin(clamp(axleWorld.y, -1, 1));
    const rollAngleRad = -lateralTiltRad;

    const axleHorizLen = Math.hypot(axleWorld.x, axleWorld.z);
    let axleHoriz: Vec3;
    let forwardHoriz: Vec3;
    if (axleHorizLen > 1e-4) {
      axleHoriz = { x: axleWorld.x / axleHorizLen, y: 0, z: axleWorld.z / axleHorizLen };
      // up (0,1,0) x axleHoriz = (axleHoriz.z, 0, -axleHoriz.x) -> matches (-sin(yaw), 0, -cos(yaw))
      forwardHoriz = { x: axleHoriz.z, y: 0, z: -axleHoriz.x };
      this.headingYaw = Math.atan2(-forwardHoriz.x, -forwardHoriz.z);
    } else {
      forwardHoriz = { x: -Math.sin(this.headingYaw), y: 0, z: -Math.cos(this.headingYaw) };
      axleHoriz = { x: Math.cos(this.headingYaw), y: 0, z: -Math.sin(this.headingYaw) };
    }

    // Orthonormal wheel-plane up axis: wheelUp = axleWorld x forwardHoriz.
    // Orthogonal to BOTH axleWorld (spin) and forwardHoriz (roll), so steering torques around
    // wheelUp never fight wheel spin even at steep bank angles!
    const wheelUp: Vec3 = {
      x: axleWorld.y * forwardHoriz.z - axleWorld.z * forwardHoriz.y,
      y: axleWorld.z * forwardHoriz.x - axleWorld.x * forwardHoriz.z,
      z: axleWorld.x * forwardHoriz.y - axleWorld.y * forwardHoriz.x,
    };
    const cosRoll = Math.max(0.25, Math.cos(rollAngleRad));

    // Ground detection via downward raycasts excluding player wheel
    if (this.postHopGrace > 0) {
      this.postHopGrace = Math.max(0, this.postHopGrace - dt);
    }
    if (this.recoveryGraceTimer > 0) {
      this.recoveryGraceTimer = Math.max(0, this.recoveryGraceTimer - dt);
    }
    if (this.butterSlickTimer > 0) {
      this.butterSlickTimer = Math.max(0, this.butterSlickTimer - dt);
    }
    if (this.closeCallTiltCooldown > 0) {
      this.closeCallTiltCooldown = Math.max(0, this.closeCallTiltCooldown - dt);
    }

    const groundHit = this.postHopGrace <= 0 && this.checkGround(pos, axleHoriz, forwardHoriz);
    this.prevGrounded = this.grounded;
    this.grounded = groundHit;

    if (!this.prevGrounded && this.grounded) {
      const impact = Math.max(0, -preStepVy);
      if (impact > 0.65 && impact > this.landingImpact) {
        this.landingImpact = impact;
      }

      // Mid-air trick landing resolution
      if (this.tricksInCurrentJump > 0 || (this.activeTrick !== 'none' && this.trickProgress >= 0.80)) {
        const partialDone = this.activeTrick !== 'none' && this.trickProgress >= 0.80;
        const count = this.tricksInCurrentJump + (partialDone ? 1 : 0);
        const type: TrickType = partialDone
          ? this.activeTrick
          : this.lastCompletedTrickType !== 'none'
            ? this.lastCompletedTrickType
            : 'spin360';
        this.tricksLandedCount += count;
        this.justLandedTrick = { count, clean: true, type };
      } else if (this.activeTrick !== 'none' && this.trickProgress > 0.15) {
        this.justLandedTrick = { count: 0, clean: false, type: this.activeTrick };
        const wobbleSign =
          rollAngleRad !== 0
            ? rollAngleRad > 0
              ? 1
              : -1
            : this.tricksLandedCount % 2 === 0
              ? 1
              : -1;
        const wobbleImpulse = wobbleSign * 4.8;
        this.wheelBody.applyTorqueImpulse(
          {
            x: forwardHoriz.x * wobbleImpulse,
            y: 0,
            z: forwardHoriz.z * wobbleImpulse,
          },
          true,
        );
      }

      this.activeTrick = 'none';
      this.trickProgress = 0;
      this.tricksInCurrentJump = 0;
      this.lastCompletedTrickType = 'none';
    }

    if (this.grounded) {
      this.coyoteTimer = COYOTE_TIME;
      this.airborneTime = 0;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
      this.airborneTime += dt;
    }

    // Mid-air trick initiation & chaining progression
    if (!this.grounded && !this.isWipedOut && !this.inStumbleRecovery && !this.fellFromSky && !this.umbrellaRescuing) {
      if (this.airborneTime >= 0.14 && this.activeTrick === 'none') {
        if (this.trickSpinBuffered) {
          this.activeTrick = 'spin360';
          this.trickProgress = 0;
          this.trickSpinBuffered = false;
        } else if (this.trickFlipBuffered) {
          this.activeTrick = 'backflip';
          this.trickProgress = 0;
          this.trickFlipBuffered = false;
        }
      }

      if (this.activeTrick !== 'none') {
        this.trickProgress += dt / 0.5;
        if (this.trickProgress >= 1.0) {
          this.tricksInCurrentJump += 1;
          this.lastCompletedTrickType = this.activeTrick;
          this.activeTrick = 'none';
          this.trickProgress = 0;
        }
      }
    } else if (this.isWipedOut || this.inStumbleRecovery || this.fellFromSky) {
      this.activeTrick = 'none';
      this.trickProgress = 0;
      this.tricksInCurrentJump = 0;
      this.lastCompletedTrickType = 'none';
    }

    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    const forwardSpeed = dot3(linVel, forwardHoriz);
    const rollRate = dot3(angVel, forwardHoriz);
    const canControl = !this.isWipedOut && !this.inStumbleRecovery && !this.fellFromSky;

    // Mouse turn-around facing state (reverse input flips mouse facing +1 -> -1 over 0.18s)
    if (canControl) {
      if (moveInput < -0.15) {
        this.targetFacing = -1;
        this.reverseReleaseTimer = 0.35;
      } else if (moveInput > 0.15 || forwardSpeed > 1.2) {
        this.targetFacing = 1;
        this.reverseReleaseTimer = 0;
      } else if (this.targetFacing < 0) {
        this.reverseReleaseTimer -= dt;
        if (this.reverseReleaseTimer <= 0 && forwardSpeed > -0.35) {
          this.targetFacing = 1;
        }
      }

      const turnSpeed = 2 / TURN_AROUND_DURATION;
      if (this.mouseFacing < this.targetFacing) {
        this.mouseFacing = Math.min(this.targetFacing, this.mouseFacing + turnSpeed * dt);
      } else if (this.mouseFacing > this.targetFacing) {
        this.mouseFacing = Math.max(this.targetFacing, this.mouseFacing - turnSpeed * dt);
      }
    }

    // Jump charge accumulation while Space is held on ground / coyote time
    const canJumpGround = this.grounded || this.coyoteTimer > 0;
    if (canControl && input.jumpHeld && canJumpGround) {
      this.chargeTime = Math.min(this.config.jumpChargeTime, this.chargeTime + dt);
      this.chargeRatio = clamp(
        this.chargeTime / Math.max(0.05, this.config.jumpChargeTime),
        0,
        1,
      );
    } else if (!input.jumpHeld) {
      this.chargeTime = 0;
      this.chargeRatio = 0;
    }

    // Reset persistent user forces/torques before computing this substep's controller outputs
    this.wheelBody.resetForces(false);
    this.wheelBody.resetTorques(false);

    // Filtered wheel-plane yaw acceleration estimate for critically damped yaw-rate PD tracking
    const wheelUpYawVel = dot3(angVel, wheelUp);
    const headingYawRate = wheelUpYawVel / cosRoll;
    const rawYawAccel = (wheelUpYawVel - this.prevYawVel) / dt;
    this.yawAccelEst = lerp(this.yawAccelEst, clamp(rawYawAccel, -60, 60), 0.35);
    this.prevYawVel = wheelUpYawVel;

    if (canControl) {
      let fx = 0;
      const fy = 0;
      let fz = 0;
      let tx = 0;
      let ty = 0;
      let tz = 0;

      const mass = this.wheelBody.mass();
      const speedNorm = clamp(
        Math.abs(forwardSpeed) / Math.max(1, this.config.maxSpeed),
        0,
        1.25,
      );

      // Smooth steering input with crisp ramp-in (~16/s) and fast center/reversal return (~20/s)
      const returningOrReversing =
        Math.abs(steerInput) < Math.abs(this.steerSmoothed) ||
        steerInput * this.steerSmoothed < 0;
      const steerSlew = returningOrReversing ? STEER_RETURN_RATE : STEER_RAMP_IN_RATE;
      const maxSteerDelta = steerSlew * dt;
      this.steerSmoothed += clamp(steerInput - this.steerSmoothed, -maxSteerDelta, maxSteerDelta);

      // Subtle nonlinear shaping: surgical micro-corrections on narrow planks, full authority at lock
      const shapedSteer =
        Math.sign(this.steerSmoothed) * Math.pow(Math.abs(this.steerSmoothed), 1.3);

      // Speed-sensitive max yaw rate (rad/s): agile low-speed pivot, steady high-speed carving
      const maxYawRate =
        this.config.steerRate / (1 + this.config.steerSpeedSensitivity * speedNorm);

      // +yaw = CCW (left), -yaw = CW (right); steerInput is -1 left, +1 right
      let desiredYawRate = -shapedSteer * maxYawRate;

      // Smooth reverse steering damping so backing up never spins out
      if (forwardSpeed < -0.5 && moveInput < -0.15) {
        desiredYawRate *= 0.8;
      }

      // Smart camera POV assist: ONLY when grounded, rolling forward, and player is NOT steering
      if (
        this.grounded &&
        this.config.povAssist > 0 &&
        moveInput > 0.05 &&
        Math.abs(steerInput) < 0.05 &&
        Math.abs(this.steerSmoothed) < 0.08
      ) {
        const yawDiff = wrapAngle(input.cameraYaw - this.headingYaw);
        const povYawRate =
          clamp(yawDiff * 2.2, -maxYawRate * 0.55, maxYawRate * 0.55) *
          this.config.povAssist;
        desiredYawRate += povYawRate;
      }

      // 1. Natural Centrifugal Bank & Upright Balance PD Controller around forwardHoriz
      if (this.grounded) {
        // Turning RIGHT (desiredYawRate < 0) => -desiredYawRate > 0 => targetLeanRad > 0 (leans RIGHT into turn)
        const rawBank = Math.atan2(
          Math.abs(forwardSpeed) * -desiredYawRate,
          Math.max(1, Math.abs(this.config.gravity)),
        );
        const maxBankRad = Math.min(26 * DEG2RAD, this.config.tipAngleDeg * DEG2RAD * 0.48);
        this.targetLeanRad = clamp(rawBank * this.config.turnLeanFactor, -maxBankRad, maxBankRad);
      } else {
        this.targetLeanRad = lerp(this.targetLeanRad, 0, clamp(dt * 8, 0, 1));
      }

      const stiffnessScale = this.grounded ? 1.0 : 0.48;
      const dampingScale = this.grounded ? 1.0 : 0.65;
      const chargeStiffBonus = this.chargeRatio > 0.02 && this.grounded ? 1.2 : 1.0;
      const graceBoost = this.recoveryGraceTimer > 0 ? 1.65 : 1.0;
      const megaStiffBoost = this.megaActive ? 1.45 : 1.0;
      const gyroDampBoost = 1 + this.config.gyroStability * speedNorm;

      // Preserve genuine tipping on harsh sideways hits or extreme unbalanced edges past ~78% of tipAngleDeg
      const tipLimitRad = this.config.tipAngleDeg * DEG2RAD;
      const absRoll = Math.abs(rollAngleRad);
      let extremeTiltFalloff = 1.0;
      if (this.grounded && this.recoveryGraceTimer <= 0 && absRoll > tipLimitRad * 0.82) {
        const over = clamp(
          (absRoll - tipLimitRad * 0.82) / Math.max(0.15, tipLimitRad * 0.45),
          0,
          1,
        );
        extremeTiltFalloff = lerp(1.0, 0.35, over);
      }

      // Within the normal controllable riding envelope, counteract the static gravity roll moment
      // around the crowned contact patch so the PD controller tracks targetLeanRad cleanly without
      // creeping past maxBankRad or sagging slowly when straightening out of a carved turn.
      // Fades to 0 approaching tipAngleDeg so harsh impacts / steep edges still tip genuinely.
      const gravArm = WHEEL_RADIUS - PHYSICS_TREAD_BEVEL;
      const gravCompFade =
        this.recoveryGraceTimer > 0
          ? 1.0
          : 1.0 - clamp((absRoll - tipLimitRad * 0.58) / Math.max(0.12, tipLimitRad * 0.24), 0, 1);
      const gravityCounterTorque = this.grounded
        ? -mass * Math.abs(this.config.gravity) * gravArm * Math.sin(rollAngleRad) * 0.85 * gravCompFade
        : 0;

      const leanError = rollAngleRad - this.targetLeanRad;
      // When player releases steering and straightens out within normal bank angles, provide a crisp
      // self-righting response against the contact-patch inertia so the wheel levels cleanly within ~0.5s.
      const straighteningOut =
        this.grounded && Math.abs(this.targetLeanRad) < 0.04 && absRoll < tipLimitRad * 0.55;
      const returningUpright = straighteningOut && leanError * rollRate < 0;
      const effectiveGyroBoost = returningUpright
        ? 1 + this.config.gyroStability * speedNorm * 0.15
        : gyroDampBoost;
      const straightenStiffBoost = straighteningOut ? 1.45 : 1.0;
      const rawRollDamp = this.config.balanceDamping * dampingScale * effectiveGyroBoost;
      // Keep explicit damping unconditionally stable across the full slider range
      const safeRollDamp = Math.min(rawRollDamp, (0.78 * WHEEL_DIAMETER_INERTIA) / dt);

      const uprightTorqueMag =
        -(
          this.config.balanceStiffness *
            stiffnessScale *
            chargeStiffBonus *
            graceBoost *
            megaStiffBoost *
            extremeTiltFalloff *
            straightenStiffBoost *
            leanError +
          safeRollDamp * rollRate
        ) + gravityCounterTorque;

      // Cancel gyroscopic precession reaction (-omega_u x L_spin) when turning at speed
      // so the wheel tracks targetLeanRad smoothly into turns instead of being pinned upright
      const spinVel = dot3(angVel, axleWorld);
      const desiredWheelUpYaw = desiredYawRate * cosRoll;
      const effectiveYawForPrecession = this.grounded
        ? 0.65 * wheelUpYawVel + 0.35 * desiredWheelUpYaw
        : wheelUpYawVel;
      const precessionFeedforward = clamp(
        WHEEL_SPIN_INERTIA * spinVel * effectiveYawForPrecession,
        -22,
        22,
      );
      const totalRollTorque = uprightTorqueMag + precessionFeedforward;
      tx += forwardHoriz.x * totalRollTorque;
      tz += forwardHoriz.z * totalRollTorque;

      // 2. Yaw-Rate PD Controller around wheelUp (decoupled from spin at any bank angle)
      if (this.grounded) {
        const yawKp = 12.5;
        const yawKd = 0.14;
        const yawTorqueMag = clamp(
          yawKp * (desiredWheelUpYaw - wheelUpYawVel) - yawKd * this.yawAccelEst,
          -32,
          32,
        );
        tx += wheelUp.x * yawTorqueMag;
        ty += wheelUp.y * yawTorqueMag;
        tz += wheelUp.z * yawTorqueMag;
      } else {
        const airDesiredYawRate = -shapedSteer * (this.config.steerRate * 0.65) * cosRoll;
        const airYawTorqueMag = clamp(
          3.8 * (airDesiredYawRate - wheelUpYawVel) - 0.06 * this.yawAccelEst,
          -14,
          14,
        );
        tx += wheelUp.x * airYawTorqueMag;
        ty += wheelUp.y * airYawTorqueMag;
        tz += wheelUp.z * airYawTorqueMag;

        const airAccel = this.config.airControl * mass;
        const airMaxSpeed = this.config.maxSpeed * (this.megaActive ? 1.22 : 1.0);
        if (airAccel > 0) {
          if (Math.abs(moveInput) > 0.01) {
            const allowForward =
              moveInput > 0
                ? forwardSpeed < airMaxSpeed
                : forwardSpeed > -airMaxSpeed * 0.65;
            if (allowForward) {
              fx += forwardHoriz.x * moveInput * airAccel;
              fz += forwardHoriz.z * moveInput * airAccel;
            }
          }
          if (Math.abs(steerInput) > 0.01) {
            fx += axleHoriz.x * steerInput * airAccel * 0.45;
            fz += axleHoriz.z * steerInput * airAccel * 0.45;
          }
        }
      }

      // 3. Forward drive, reverse/brake, speed limit & non-holonomic momentum-preserving carving
      if (canJumpGround) {
        const slickActive = this.butterSlickTimer > 0;
        const maxSpd = Math.max(
          2,
          this.config.maxSpeed * (slickActive ? 1.38 : 1.0) * (this.megaActive ? 1.22 : 1.0),
        );
        const effectiveCarveGrip = slickActive
          ? this.config.carveGrip * 0.55
          : this.config.carveGrip;
        const reverseMaxSpd = Math.max(2, this.config.maxSpeed) * 0.62;
        const chargeDriveScale = this.chargeRatio > 0.02 ? 0.78 : 1.0;

        if (moveInput > 0.01) {
          const rampBand = Math.max(2.5, maxSpd * 0.35);
          const headroom = clamp((maxSpd - forwardSpeed) / rampBand, 0, 1);
          const driveTorque = this.config.rollTorque * headroom * chargeDriveScale * moveInput;

          // Negative torque around +axleWorld rolls wheel forward along -Z
          tx -= axleWorld.x * driveTorque;
          ty -= axleWorld.y * driveTorque;
          tz -= axleWorld.z * driveTorque;

          // Subtle forward force assist so climbing ramps feels lively & responsive
          const assistForce = this.config.rollTorque * 0.42 * headroom * chargeDriveScale * moveInput;
          fx += forwardHoriz.x * assistForce;
          fz += forwardHoriz.z * assistForce;
        } else if (moveInput < -0.15) {
          const revStrength = -moveInput;
          if (forwardSpeed > 0.45) {
            // Responsive braking while rolling forward
            const brakeScale = clamp(forwardSpeed / 3.0, 0.35, 1.35);
            const brakeTorque = this.config.reverseTorque * 1.15 * brakeScale * revStrength;
            tx += axleWorld.x * brakeTorque;
            ty += axleWorld.y * brakeTorque;
            tz += axleWorld.z * brakeTorque;

            const brakeForce = this.config.reverseTorque * 0.55 * brakeScale * revStrength;
            fx -= forwardHoriz.x * brakeForce;
            fz -= forwardHoriz.z * brakeForce;
          } else {
            // Smooth reverse rolling
            const revBand = Math.max(2.0, reverseMaxSpd * 0.4);
            const revHeadroom = clamp((reverseMaxSpd + forwardSpeed) / revBand, 0, 1);
            const revTorque =
              this.config.reverseTorque * revHeadroom * chargeDriveScale * revStrength;
            tx += axleWorld.x * revTorque;
            ty += axleWorld.y * revTorque;
            tz += axleWorld.z * revTorque;

            const revForce =
              this.config.reverseTorque * 0.36 * revHeadroom * chargeDriveScale * revStrength;
            fx -= forwardHoriz.x * revForce;
            fz -= forwardHoriz.z * revForce;
          }
        } else if (this.grounded) {
          // Gentle coasting resistance when drive input is neutral
          const spinVel = dot3(angVel, axleWorld);
          tx -= axleWorld.x * spinVel * 0.45;
          ty -= axleWorld.y * spinVel * 0.45;
          tz -= axleWorld.z * spinVel * 0.45;
        }

        const horizSpeed = Math.hypot(linVel.x, linVel.z);

        // Clean horizontal speed clamp drag above maxSpeed
        if (horizSpeed > maxSpd) {
          const excess = horizSpeed - maxSpd;
          const drag = excess * mass * 5.0;
          fx -= (linVel.x / horizSpeed) * drag;
          fz -= (linVel.z / horizSpeed) * drag;
        }

        // Non-holonomic momentum-preserving velocity carving at center of mass
        if (this.grounded) {
          const lateralVel = dot3(linVel, axleHoriz);
          if (horizSpeed > 0.35) {
            const dirSign =
              Math.abs(forwardSpeed) > 0.15
                ? forwardSpeed >= 0
                  ? 1
                  : -1
                : moveInput < -0.1
                  ? -1
                  : 1;
            const targetDirX = forwardHoriz.x * dirSign;
            const targetDirZ = forwardHoriz.z * dirSign;
            const curDirX = linVel.x / horizSpeed;
            const curDirZ = linVel.z / horizSpeed;
            const vDot = curDirX * targetDirX + curDirZ * targetDirZ;

            if (vDot > 0.45) {
              // Proactive COM centripetal carving force matching actual heading yaw rate (a_c = -v_fwd * dPsi/dt)
              // supplies ~64% of cornering acceleration at COM while natural tire cornering balances bank angle.
              const centripetalForce = clamp(
                mass * (-forwardSpeed * headingYawRate) * 0.64,
                -mass * 28,
                mass * 28,
              );
              fx += axleHoriz.x * centripetalForce;
              fz += axleHoriz.z * centripetalForce;

              // Smoothly rotate any residual horizontal velocity slip toward heading while preserving cornering speed
              const carveAlpha = 1 - Math.exp(-Math.max(0.5, effectiveCarveGrip) * dt);
              const blendX = lerp(curDirX, targetDirX, carveAlpha);
              const blendZ = lerp(curDirZ, targetDirZ, carveAlpha);
              const blendLen = Math.hypot(blendX, blendZ);
              if (blendLen > 1e-4) {
                const slipRatio = clamp(Math.abs(lateralVel) / Math.max(1, horizSpeed), 0, 1);
                const speedKeep = 1 - slipRatio * slipRatio * Math.min(0.14, dt * 1.2);
                const targetSpeed = horizSpeed * speedKeep;
                const desiredVx = (blendX / blendLen) * targetSpeed;
                const desiredVz = (blendZ / blendLen) * targetSpeed;
                fx += ((desiredVx - linVel.x) * mass) / dt;
                fz += ((desiredVz - linVel.z) * mass) / dt;
              }
            } else {
              // Harsh sideways impact/skid: controlled COM lateral slip damping
              const latDamp = Math.min(effectiveCarveGrip * 0.55, 6.0);
              fx -= axleHoriz.x * lateralVel * mass * latDamp;
              fz -= axleHoriz.z * lateralVel * mass * latDamp;
            }
          } else {
            // Near-stationary lateral anti-creep damping
            const latDamp = Math.min(effectiveCarveGrip * 0.5, 4.5);
            fx -= axleHoriz.x * lateralVel * mass * latDamp;
            fz -= axleHoriz.z * lateralVel * mass * latDamp;
          }
        }
      }

      // External weather crosswind force (grounded & airborne during active play)
      if (this.externalWindX !== 0 || this.externalWindZ !== 0) {
        fx += this.externalWindX;
        fz += this.externalWindZ;
      }

      this.wheelBody.addForce({ x: fx, y: fy, z: fz }, true);
      this.wheelBody.addTorque({ x: tx, y: ty, z: tz }, true);

      // 4. Execute buffered hop impulse when grounded or within coyote window
      if (this.jumpBufferTimer > 0 && canJumpGround) {
        const eased = easeOutQuad(this.pendingJumpCharge);
        const jumpSpeed =
          lerp(this.config.minJumpImpulse, this.config.maxJumpImpulse, eased) *
          JUMP_VELOCITY_SCALE;

        // Cancel downward velocity before applying hop so coyote jumps feel consistent
        if (linVel.y < 0) {
          this.wheelBody.setLinvel({ x: linVel.x, y: 0, z: linVel.z }, true);
        }

        // Small directional hop boost so charged jumps clear gaps smoothly
        let boostDir = 0;
        if (moveInput < -0.15 && forwardSpeed < -0.5) {
          boostDir = -0.65 * Math.abs(moveInput);
        } else if (moveInput > 0.1 || forwardSpeed >= -0.4) {
          const speedRoom = clamp(
            (this.config.maxSpeed - forwardSpeed) / Math.max(3, this.config.maxSpeed * 0.5),
            0.25,
            1,
          );
          boostDir = speedRoom;
        }
        const forwardBoostSpeed = lerp(1.3, 2.35, eased) * boostDir;

        this.wheelBody.applyImpulse(
          {
            x: forwardHoriz.x * forwardBoostSpeed * mass,
            y: jumpSpeed * mass,
            z: forwardHoriz.z * forwardBoostSpeed * mass,
          },
          true,
        );

        // Gently level out roll wobble on takeoff so hops feel crisp
        const rollDampImpulse = -rollRate * 0.12;
        this.wheelBody.applyTorqueImpulse(
          {
            x: forwardHoriz.x * rollDampImpulse,
            y: 0,
            z: forwardHoriz.z * rollDampImpulse,
          },
          true,
        );

        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.grounded = false;
        this.postHopGrace = 0.08;
        this.justHopped = true;
      }
    } else if (this.inStumbleRecovery && !this.fellFromSky) {
      // Stumble recovery mode: advance progress, gently damp runaway horizontal & angular spin
      // while keeping gravity active (falling off a ledge during stumble still triggers fellFromSky!)
      this.stumbleElapsed = Math.min(this.stumbleDuration, this.stumbleElapsed + dt);
      this.recoveryProgress = clamp(this.stumbleElapsed / this.stumbleDuration, 0, 1);
      this.targetLeanRad = 0;
      this.steerSmoothed = lerp(this.steerSmoothed, 0, clamp(dt * 10, 0, 1));

      const mass = this.wheelBody.mass();
      const horizDamp = mass * 3.8;
      this.wheelBody.addForce(
        { x: -linVel.x * horizDamp, y: 0, z: -linVel.z * horizDamp },
        true,
      );

      let tx = -angVel.x * 1.6;
      const ty = -angVel.y * 1.8;
      let tz = -angVel.z * 1.6;

      // During the second half of recovery, gently begin righting the wheel for a seamless remount
      if (this.recoveryProgress >= 0.45) {
        const rightingT = clamp((this.recoveryProgress - 0.45) / 0.55, 0, 1);
        const safeRightDamp = Math.min(
          this.config.balanceDamping * 0.75,
          (0.65 * WHEEL_DIAMETER_INERTIA) / dt,
        );
        const rightingTorque = -(
          this.config.balanceStiffness * 0.85 * rightingT * rollAngleRad +
          safeRightDamp * rollRate
        );
        tx += forwardHoriz.x * rightingTorque;
        tz += forwardHoriz.z * rightingTorque;
      }

      this.wheelBody.addTorque({ x: tx, y: ty, z: tz }, true);
    }

    // Step Rapier world
    this.world.step();

    // Integrate physical wheel spin angle around local axle
    const postRot = this.wheelBody.rotation();
    const postAngVel = this.wheelBody.angvel();
    const postAxle = rotateVecByQuat(postRot, { x: 1, y: 0, z: 0 });
    const postTilt = Math.asin(clamp(postAxle.y, -1, 1));
    const postRollAngle = -postTilt;
    this.wheelSpinRad += dot3(postAngVel, postAxle) * dt;

    // Sky-fall detection ALWAYS runs (including during stumble recovery!)
    const postPos = this.wheelBody.translation();
    if (!this.fellFromSky && postPos.y < this.fallY) {
      this.fellFromSky = true;
      this.isWipedOut = true;
      this.wipeoutReason = 'fell';
      this.inStumbleRecovery = false;
      this.chargeTime = 0;
      this.chargeRatio = 0;
    }

    // Wheel-tip detection (only while above fallY and not already stumbled/wiped out)
    if (!this.fellFromSky && !this.tippedOver && !this.inStumbleRecovery) {
      const tipThreshold = this.config.tipAngleDeg * DEG2RAD;
      if (this.grounded && Math.abs(postRollAngle) > tipThreshold && this.recoveryGraceTimer <= 0.35) {
        this.tipTimer += dt;
        if (this.tipTimer >= TIP_WIPEOUT_HOLD) {
          this.tippedOver = true;
          this.isWipedOut = true;
          this.wipeoutReason = 'tipped';
          this.chargeTime = 0;
          this.chargeRatio = 0;
        }
      } else {
        this.tipTimer = Math.max(0, this.tipTimer - dt * 2.5);
      }
    }

    // Close-call tilt save tracking: arm when grounded & |rollAngleRad| > 38 deg without tipping,
    // emit 1-frame edge flag once |rollAngleRad| recovers < 15 deg while still grounded & upright.
    if (this.fellFromSky || this.tippedOver || this.inStumbleRecovery || !this.grounded) {
      this.closeCallTiltArmed = false;
    } else {
      const absPostRoll = Math.abs(postRollAngle);
      if (
        !this.closeCallTiltArmed &&
        this.closeCallTiltCooldown <= 0 &&
        this.recoveryGraceTimer <= 0 &&
        absPostRoll > CLOSE_CALL_ARM_RAD
      ) {
        this.closeCallTiltArmed = true;
      } else if (this.closeCallTiltArmed && absPostRoll < CLOSE_CALL_RECOVER_RAD) {
        this.closeCallTiltArmed = false;
        if (this.closeCallTiltCooldown <= 0) {
          this.justClosedCallTilt = true;
          this.closeCallTiltCooldown = CLOSE_CALL_COOLDOWN;
        }
      }
    }
  }

  private checkGround(pos: Vec3, axleHoriz: Vec3, forwardHoriz: Vec3): boolean {
    const maxToi = WHEEL_RADIUS + 0.18;
    const dir = { x: 0, y: -1, z: 0 };

    // Primary downward ray from wheel center
    const centerRay = new RAPIER.Ray({ x: pos.x, y: pos.y, z: pos.z }, dir);
    const centerHit = this.world.castRay(
      centerRay,
      maxToi,
      true,
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      undefined,
      this.wheelCollider,
      this.wheelBody,
    );
    if (centerHit !== null) {
      return true;
    }

    // Secondary lateral edge-of-tread rays so narrow plank edges feel forgiving
    const edgeOffset = WHEEL_HALF_WIDTH * 0.65;
    for (const sign of [-1, 1]) {
      const sideRay = new RAPIER.Ray(
        {
          x: pos.x + axleHoriz.x * edgeOffset * sign,
          y: pos.y,
          z: pos.z + axleHoriz.z * edgeOffset * sign,
        },
        dir,
      );
      const sideHit = this.world.castRay(
        sideRay,
        maxToi,
        true,
        RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
        undefined,
        this.wheelCollider,
        this.wheelBody,
      );
      if (sideHit !== null) {
        return true;
      }
    }

    // Fore/aft rim rays so wheels bridging a narrow seam or lip stay grounded and can always hop/roll out
    const rimOffset = WHEEL_RADIUS * 0.68;
    for (const sign of [-1, 1]) {
      const rimRay = new RAPIER.Ray(
        {
          x: pos.x + forwardHoriz.x * rimOffset * sign,
          y: pos.y,
          z: pos.z + forwardHoriz.z * rimOffset * sign,
        },
        dir,
      );
      const rimHit = this.world.castRay(
        rimRay,
        maxToi,
        true,
        RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
        undefined,
        this.wheelCollider,
        this.wheelBody,
      );
      if (rimHit !== null) {
        return true;
      }
    }

    // Final Rapier contact-manifold fallback: if any solid collider is physically supporting the wheel
    // upward (e.g., wheel pinched between two angled deck edges or resting on a rolling drum),
    // treat it as grounded so the player can never get soft-locked without Jump/Drive!
    let contactSupported = false;
    this.world.contactPairsWith(this.wheelCollider, (otherCollider) => {
      if (contactSupported || otherCollider.isSensor()) return;
      this.world.contactPair(this.wheelCollider, otherCollider, (manifold, flipped) => {
        if (contactSupported || manifold.numContacts() <= 0) return;
        const n = manifold.normal();
        // Normal points from collider1 -> collider2; upward support on wheelCollider is flipped ? +n.y : -n.y
        const supportUp = flipped ? n.y : -n.y;
        if (supportUp > 0.22) {
          for (let i = 0; i < manifold.numContacts(); i++) {
            if (manifold.contactDist(i) <= 0.08) {
              contactSupported = true;
              break;
            }
          }
        }
      });
    });

    return contactSupported;
  }

  private computeAnimState(moveInput: number, steerInput: number): MouseAnimState {
    if (this.umbrellaRescuing) return 'umbrellaFloat';
    if (this.fellFromSky) return 'wipeout';
    if (this.inStumbleRecovery || this.tippedOver) {
      return this.recoveryProgress >= 0.55 ? 'recovering' : 'stumble';
    }
    if (!this.grounded) {
      if (this.activeTrick === 'spin360') return 'trickSpin';
      if (this.activeTrick === 'backflip') return 'trickFlip';
      return 'airborne';
    }
    if (this.chargeRatio > 0.02) return 'chargeCrouch';
    if (Math.abs(this.mouseFacing - this.targetFacing) > 0.08) return 'turnAround';

    const linVel = this.wheelBody.linvel();
    const forwardHoriz = {
      x: -Math.sin(this.headingYaw),
      y: 0,
      z: -Math.cos(this.headingYaw),
    };
    const forwardSpeed = dot3(linVel, forwardHoriz);

    if (this.mouseFacing < -0.5 && (moveInput < -0.15 || forwardSpeed < -0.35)) {
      return 'runReverse';
    }
    if (moveInput > 0.1 || Math.abs(steerInput) > 0.1 || Math.abs(forwardSpeed) > 0.4) {
      return 'runForward';
    }
    return 'idle';
  }

  private buildState(animState: MouseAnimState): WheelPhysicsState {
    const pos = this.wheelBody.translation();
    const rot = this.wheelBody.rotation();
    const linVel = this.wheelBody.linvel();
    const angVel = this.wheelBody.angvel();

    const axleWorld = rotateVecByQuat(rot, { x: 1, y: 0, z: 0 });
    const lateralTiltRad = Math.asin(clamp(axleWorld.y, -1, 1));
    const forwardHoriz = {
      x: -Math.sin(this.headingYaw),
      y: 0,
      z: -Math.cos(this.headingYaw),
    };
    const forwardSpeed = dot3(linVel, forwardHoriz);
    const speed = Math.hypot(linVel.x, linVel.z);

    return {
      position: { x: pos.x, y: pos.y, z: pos.z },
      quaternion: { x: rot.x, y: rot.y, z: rot.z, w: rot.w },
      linearVelocity: { x: linVel.x, y: linVel.y, z: linVel.z },
      angularVelocity: { x: angVel.x, y: angVel.y, z: angVel.z },
      speed,
      forwardSpeed,
      lateralTiltRad,
      targetLeanRad: this.targetLeanRad,
      wheelSpinRad: this.wheelSpinRad,
      headingYaw: this.headingYaw,
      grounded: this.grounded,
      landingImpact: this.landingImpact,
      chargeRatio: this.chargeRatio,
      justHopped: this.justHopped,
      mouseFacing: this.mouseFacing,
      animState,
      tippedOver: this.tippedOver,
      fellFromSky: this.fellFromSky,
      recoveryProgress: this.recoveryProgress,
      isWipedOut: this.isWipedOut,
      wipeoutReason: this.wipeoutReason,
      butterSlickTimer: this.butterSlickTimer,
      justClosedCallTilt: this.justClosedCallTilt,
      activeTrick: this.activeTrick,
      trickProgress: this.trickProgress,
      tricksLandedCount: this.tricksLandedCount,
      justLandedTrick: this.justLandedTrick ? { ...this.justLandedTrick } : null,
      megaActive: this.megaActive,
    };
  }
}
