import RAPIER from '@dimforge/rapier3d-compat';
import type {
  InputState,
  MouseAnimState,
  PhysicsConfig,
  Quat,
  Vec3,
  WheelPhysicsState,
} from './types';

export const WHEEL_RADIUS = 0.62;
export const WHEEL_HALF_WIDTH = 0.24;
export const WHEEL_BEVEL = 0.06;

const DEG2RAD = Math.PI / 180;
const COYOTE_TIME = 0.14;
const JUMP_BUFFER_TIME = 0.12;
const TIP_WIPEOUT_HOLD = 0.28;
const TURN_AROUND_DURATION = 0.18;
const WHEEL_MASS = 2.4;
const JUMP_VELOCITY_SCALE = 0.88;
const MAX_STEP_DT = 0.05;
const MAX_SUBSTEP_DT = 1 / 60;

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
  private isWipedOut = false;
  private wipeoutReason: 'tipped' | 'fell' | null = null;

  private lastState: WheelPhysicsState;

  private constructor(world: RAPIER.World, config: PhysicsConfig) {
    this.world = world;
    this.config = { ...config };
    this.world.timestep = MAX_SUBSTEP_DT;
    this.world.numSolverIterations = 6;
    this.world.numAdditionalFrictionIterations = 6;

    // Create player cheese wheel dynamic rigid body
    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(0, WHEEL_RADIUS + 0.1, 3.5)
      .setLinearDamping(0.15)
      .setAngularDamping(0.35)
      .setCcdEnabled(true)
      .setCanSleep(false)
      .setAdditionalSolverIterations(4);

    this.wheelBody = this.world.createRigidBody(bodyDesc);

    // Rapier roundCylinder axis is local Y; rotate 90 deg around Z so axle aligns with local X
    // and rounded tread rolls smoothly along local -Z/+Z with zero plank-seam snagging.
    const colliderRot = quatFromAxisAngle(0, 0, 1, Math.PI * 0.5);
    const colliderDesc = RAPIER.ColliderDesc.roundCylinder(
      WHEEL_HALF_WIDTH - WHEEL_BEVEL,
      WHEEL_RADIUS - WHEEL_BEVEL,
      WHEEL_BEVEL,
    )
      .setRotation(colliderRot)
      .setFriction(1.15)
      .setRestitution(0.06)
      .setMass(WHEEL_MASS)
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
  ): RAPIER.RigidBody {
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
    const plank = this.world.createRigidBody(plankDesc);

    const colliderDesc = RAPIER.ColliderDesc.cuboid(
      halfExtents.x,
      halfExtents.y,
      halfExtents.z,
    )
      .setMass(5.5)
      .setFriction(1.05)
      .setRestitution(0.02);
    this.world.createCollider(colliderDesc, plank);

    const jointData = RAPIER.JointData.revolute(
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: 0 },
      normAxis,
    );
    const joint = this.world.createImpulseJoint(jointData, anchor, plank, true);

    if (joint instanceof RAPIER.RevoluteImpulseJoint) {
      joint.setLimits(-0.36, 0.36);
      joint.configureMotorPosition(0, 5.5, 2.4);
    }

    return plank;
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
    this.grounded = false;
    this.prevGrounded = false;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.postHopGrace = 0;
    this.chargeTime = 0;
    this.chargeRatio = 0;
    this.pendingJumpCharge = 0;
    this.justHopped = false;
    this.landingImpact = 0;
    this.mouseFacing = 1;
    this.targetFacing = 1;
    this.reverseReleaseTimer = 0;
    this.tipTimer = 0;
    this.isWipedOut = false;
    this.wipeoutReason = null;

    this.world.propagateModifiedBodyPositionsToColliders();
    this.world.updateSceneQueries();
    this.lastState = this.buildState('idle');
  }

  step(dt: number, input: InputState): WheelPhysicsState {
    const clampedDt = clamp(dt, 0, MAX_STEP_DT);
    if (clampedDt <= 0) {
      return this.getState();
    }

    const substeps = Math.max(1, Math.min(4, Math.ceil(clampedDt / MAX_SUBSTEP_DT)));
    const subDt = clampedDt / substeps;
    this.world.timestep = subDt;

    this.justHopped = false;
    this.landingImpact = 0;

    // Handle jump release edge once per frame before substeps
    if (input.jumpJustReleased && !this.isWipedOut) {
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
    };
  }

  private stepSubstep(
    dt: number,
    input: InputState,
    moveInput: number,
    steerInput: number,
  ): void {
    const pos = this.wheelBody.translation();
    const rot = this.wheelBody.rotation();
    const linVel = this.wheelBody.linvel();
    const angVel = this.wheelBody.angvel();

    const preStepVy = linVel.y;

    // Derive wheel frame from rigid-body orientation
    const axleWorld = rotateVecByQuat(rot, { x: 1, y: 0, z: 0 });
    const lateralTiltRad = Math.asin(clamp(axleWorld.y, -1, 1));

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

    // Ground detection via downward raycasts excluding player wheel
    if (this.postHopGrace > 0) {
      this.postHopGrace = Math.max(0, this.postHopGrace - dt);
    }
    const groundHit = this.postHopGrace <= 0 && this.checkGround(pos, axleHoriz);
    this.prevGrounded = this.grounded;
    this.grounded = groundHit;

    if (!this.prevGrounded && this.grounded) {
      const impact = Math.max(0, -preStepVy);
      if (impact > 0.65 && impact > this.landingImpact) {
        this.landingImpact = impact;
      }
    }

    if (this.grounded) {
      this.coyoteTimer = COYOTE_TIME;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    // Mouse turn-around facing state (reverse input flips mouse facing +1 -> -1 over 0.18s)
    const forwardSpeed = dot3(linVel, forwardHoriz);
    if (!this.isWipedOut) {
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
    if (!this.isWipedOut && input.jumpHeld && canJumpGround) {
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

    if (!this.isWipedOut) {
      let fx = 0;
      let fy = 0;
      let fz = 0;
      let tx = 0;
      let ty = 0;
      let tz = 0;

      const mass = this.wheelBody.mass();
      const rollRate = dot3(angVel, forwardHoriz);
      // steerInput is -1 left, +1 right; yaw torque uses +yaw for left, -yaw for right
      const yawSteer = -steerInput;
      const steerMag = Math.abs(steerInput);

      // 1. Upright balance PD controller around wheel's forward horizontal axis
      const stiffnessScale = this.grounded ? 1.0 : 0.45;
      const dampingScale = this.grounded ? 1.0 : 0.65;
      const chargeStiffBonus = this.chargeRatio > 0.02 && this.grounded ? 1.2 : 1.0;

      const uprightTorqueMag = -(
        this.config.balanceStiffness * stiffnessScale * chargeStiffBonus * lateralTiltRad +
        this.config.balanceDamping * dampingScale * rollRate
      );
      tx += forwardHoriz.x * uprightTorqueMag;
      tz += forwardHoriz.z * uprightTorqueMag;

      // 2. Steering torque (yaw + playful lean-into-turn roll torque)
      if (this.grounded) {
        const speedNorm = clamp(Math.abs(forwardSpeed) / Math.max(1, this.config.maxSpeed), 0, 1);
        const yawStrength = this.config.steerTorque * (0.58 + 0.22 * speedNorm);
        ty += yawSteer * yawStrength;

        // Subtle lean torque into turns for authentic cheese-wheel wobble feel
        const leanTorque = yawSteer * this.config.steerTorque * (0.14 + 0.16 * speedNorm);
        tx += forwardHoriz.x * leanTorque;
        tz += forwardHoriz.z * leanTorque;

        // Crisp yaw damping so wheel stops spinning cleanly on release
        const yawDamp = lerp(3.2, 1.45, steerMag);
        ty -= angVel.y * yawDamp;

        // Optional gentle camera POV steering assist when rolling forward
        if (this.config.povAssist > 0 && moveInput > 0.05) {
          const yawDiff = wrapAngle(input.cameraYaw - this.headingYaw);
          const assistWeight = lerp(1.0, 0.22, steerMag);
          const povTorque =
            clamp(yawDiff, -0.85, 0.85) *
            this.config.steerTorque *
            this.config.povAssist *
            assistWeight *
            moveInput *
            0.72;
          ty += povTorque;
        }
      } else {
        // Air yaw alignment + subtle air horizontal nudging
        ty += yawSteer * this.config.steerTorque * 0.42 - angVel.y * 1.4;

        const airAccel = this.config.airControl * mass;
        if (airAccel > 0) {
          if (Math.abs(moveInput) > 0.01) {
            const allowForward =
              moveInput > 0
                ? forwardSpeed < this.config.maxSpeed
                : forwardSpeed > -this.config.maxSpeed * 0.65;
            if (allowForward) {
              fx += forwardHoriz.x * moveInput * airAccel;
              fz += forwardHoriz.z * moveInput * airAccel;
            }
          }
          if (steerMag > 0.01) {
            // Slight lateral air nudge in turn direction (left = -axleHoriz, right = +axleHoriz)
            fx += axleHoriz.x * steerInput * airAccel * 0.45;
            fz += axleHoriz.z * steerInput * airAccel * 0.45;
          }
        }
      }

      // 3. Forward drive & reverse/brake torque + subtle ramp assist when grounded
      if (canJumpGround) {
        const maxSpd = Math.max(2, this.config.maxSpeed);
        const reverseMaxSpd = maxSpd * 0.62;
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

        // Clean horizontal speed clamp drag above maxSpeed
        const horizSpeed = Math.hypot(linVel.x, linVel.z);
        if (horizSpeed > maxSpd) {
          const excess = horizSpeed - maxSpd;
          const drag = excess * mass * 5.0;
          fx -= (linVel.x / horizSpeed) * drag;
          fz -= (linVel.z / horizSpeed) * drag;
        }

        // Lateral anti-skid tire grip along wheel axle when grounded
        if (this.grounded) {
          const lateralVel = dot3(linVel, axleHoriz);
          const gripForce = lateralVel * mass * 4.8;
          fx -= axleHoriz.x * gripForce;
          fz -= axleHoriz.z * gripForce;
        }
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
    }

    // Step Rapier world
    this.world.step();

    // Integrate physical wheel spin angle around local axle
    const postRot = this.wheelBody.rotation();
    const postAngVel = this.wheelBody.angvel();
    const postAxle = rotateVecByQuat(postRot, { x: 1, y: 0, z: 0 });
    const postTilt = Math.asin(clamp(postAxle.y, -1, 1));
    this.wheelSpinRad += dot3(postAngVel, postAxle) * dt;

    // Wipeout detection: sustained tip angle while grounded, or falling below fallY
    if (!this.isWipedOut) {
      const tipThreshold = this.config.tipAngleDeg * DEG2RAD;
      if (this.grounded && Math.abs(postTilt) > tipThreshold) {
        this.tipTimer += dt;
        if (this.tipTimer >= TIP_WIPEOUT_HOLD) {
          this.isWipedOut = true;
          this.wipeoutReason = 'tipped';
          this.chargeTime = 0;
          this.chargeRatio = 0;
        }
      } else {
        this.tipTimer = Math.max(0, this.tipTimer - dt * 2.5);
      }

      const postPos = this.wheelBody.translation();
      if (postPos.y < this.fallY) {
        this.isWipedOut = true;
        this.wipeoutReason = 'fell';
        this.chargeTime = 0;
        this.chargeRatio = 0;
      }
    }
  }

  private checkGround(pos: Vec3, axleHoriz: Vec3): boolean {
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

    // Secondary edge-of-tread rays so narrow plank edges feel forgiving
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

    return false;
  }

  private computeAnimState(moveInput: number, steerInput: number): MouseAnimState {
    if (this.isWipedOut) return 'wipeout';
    if (!this.grounded) return 'airborne';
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
      wheelSpinRad: this.wheelSpinRad,
      headingYaw: this.headingYaw,
      grounded: this.grounded,
      landingImpact: this.landingImpact,
      chargeRatio: this.chargeRatio,
      justHopped: this.justHopped,
      mouseFacing: this.mouseFacing,
      animState,
      isWipedOut: this.isWipedOut,
      wipeoutReason: this.wipeoutReason,
    };
  }
}
