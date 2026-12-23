import * as THREE from 'three';
import type { Vec3, WheelPhysicsState } from './types';

const DEFAULT_PITCH = 0.34;
const MIN_PITCH = 0.08;
const MAX_PITCH = 1.18;

const DEFAULT_DISTANCE = 7.6;
const MIN_DISTANCE = 5.5;
const MAX_DISTANCE = 11.0;

const BASE_FOV = 58;
const MAX_FOV = 68;

const LOCK_SENSITIVITY = 0.0024;
const DRAG_SENSITIVITY = 0.0052;
const WHEEL_ZOOM_SENSITIVITY = 0.004;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function wrapAngle(rad: number): number {
  let a = (rad + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
}

export class FollowCamera {
  readonly camera: THREE.PerspectiveCamera;

  yaw = 0;
  pitch = DEFAULT_PITCH;
  isPointerLocked = false;

  private canvas: HTMLCanvasElement;
  private viewportWidth: number;
  private viewportHeight: number;

  private distance = DEFAULT_DISTANCE;
  private targetDistance = DEFAULT_DISTANCE;

  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private manualLookTimer = 0;

  private shakeIntensity = 0;
  private shakePhase = 0;

  private currentLookTarget = new THREE.Vector3(0, 1.5, 3.5);
  private currentCamPos = new THREE.Vector3(0, 4.2, 11.1);
  private desiredLookTarget = new THREE.Vector3();
  private desiredCamPos = new THREE.Vector3();
  private projVec = new THREE.Vector3();
  private initialized = false;

  constructor(canvas: HTMLCanvasElement, aspect: number) {
    this.canvas = canvas;
    this.viewportWidth = Math.max(1, canvas.clientWidth || window.innerWidth);
    this.viewportHeight = Math.max(1, canvas.clientHeight || window.innerHeight);

    this.camera = new THREE.PerspectiveCamera(BASE_FOV, aspect, 0.1, 900);
    this.camera.position.copy(this.currentCamPos);
    this.camera.lookAt(this.currentLookTarget);

    this.bindEvents();
  }

  requestPointerLock(): void {
    try {
      const result = this.canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (result && typeof result.catch === 'function') {
        result.catch(() => {
          // Ignore browser pointer-lock gesture rejections; drag-orbit fallback works seamlessly
        });
      }
    } catch {
      // Ignore if pointer lock is unsupported or blocked
    }
  }

  exitPointerLock(): void {
    try {
      if (document.pointerLockElement === this.canvas) {
        document.exitPointerLock?.();
      }
    } catch {
      // Ignore
    }
  }

  triggerShake(intensity: number): void {
    this.shakeIntensity = Math.min(1.0, Math.max(this.shakeIntensity, intensity));
  }

  setResize(width: number, height: number): void {
    this.viewportWidth = Math.max(1, width);
    this.viewportHeight = Math.max(1, height);
    this.camera.aspect = this.viewportWidth / this.viewportHeight;
    this.camera.updateProjectionMatrix();
  }

  resetBehind(yaw: number, targetPos: Vec3): void {
    this.yaw = wrapAngle(yaw);
    this.pitch = DEFAULT_PITCH;
    this.shakeIntensity = 0;
    this.manualLookTimer = 0;
    this.distance = this.targetDistance;

    this.currentLookTarget.set(targetPos.x, targetPos.y + 0.95, targetPos.z);
    this.computeOrbitPosition(this.currentLookTarget, this.currentCamPos);

    this.camera.position.copy(this.currentCamPos);
    this.camera.lookAt(this.currentLookTarget);
    this.camera.fov = BASE_FOV;
    this.camera.updateProjectionMatrix();
    this.initialized = true;
  }

  update(dt: number, state: WheelPhysicsState, autoFollow: boolean): void {
    const safeDt = clamp(dt, 0.0001, 0.1);

    if (!this.initialized) {
      this.resetBehind(state.headingYaw, state.position);
      return;
    }

    if (this.manualLookTimer > 0) {
      this.manualLookTimer = Math.max(0, this.manualLookTimer - safeDt);
    }

    // Subtle auto-follow when rolling and user isn't actively orbiting the camera
    if (
      autoFollow &&
      !this.isDragging &&
      this.manualLookTimer <= 0 &&
      !state.isWipedOut &&
      state.speed > 0.75
    ) {
      const yawDelta = wrapAngle(state.headingYaw - this.yaw);
      const speedFactor = clamp((state.speed - 0.75) / 8.0, 0, 1);
      const followRate = 0.7 + 1.15 * speedFactor;
      const alpha = 1 - Math.exp(-followRate * safeDt);
      this.yaw = wrapAngle(this.yaw + yawDelta * alpha);
    }

    // Smooth zoom damping
    const zoomAlpha = 1 - Math.exp(-10.0 * safeDt);
    this.distance += (this.targetDistance - this.distance) * zoomAlpha;

    // Look target slightly above wheel center with subtle forward velocity lead
    const forwardX = -Math.sin(state.headingYaw);
    const forwardZ = -Math.cos(state.headingYaw);
    const lead = clamp(state.forwardSpeed * 0.065, -0.35, 0.85);
    const crouchDrop = state.chargeRatio * 0.14;

    this.desiredLookTarget.set(
      state.position.x + forwardX * lead,
      state.position.y + 0.95 - crouchDrop,
      state.position.z + forwardZ * lead,
    );

    const targetAlpha = 1 - Math.exp(-12.5 * safeDt);
    this.currentLookTarget.lerp(this.desiredLookTarget, targetAlpha);

    // Compute desired chase position behind camera yaw & pitch
    this.computeOrbitPosition(this.currentLookTarget, this.desiredCamPos);

    const posAlpha = 1 - Math.exp(-9.5 * safeDt);
    this.currentCamPos.lerp(this.desiredCamPos, posAlpha);

    // Dynamic speed FOV boost (58 -> 68 deg)
    const speedRatio = clamp((state.speed - 2.0) / 11.5, 0, 1);
    const desiredFov = BASE_FOV + (MAX_FOV - BASE_FOV) * speedRatio;
    const fovAlpha = 1 - Math.exp(-5.5 * safeDt);
    const nextFov = this.camera.fov + (desiredFov - this.camera.fov) * fovAlpha;
    if (Math.abs(nextFov - this.camera.fov) > 0.01) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }

    // Damped camera shake for landings & wipeouts
    this.camera.position.copy(this.currentCamPos);
    if (this.shakeIntensity > 0.002) {
      this.shakePhase += safeDt * 48.0;
      const amp = this.shakeIntensity * 0.28;
      const shakeX = Math.sin(this.shakePhase * 1.17) * amp;
      const shakeY = Math.cos(this.shakePhase * 1.63) * amp * 0.85;
      const shakeZ = Math.sin(this.shakePhase * 0.91 + 1.2) * amp * 0.5;
      this.camera.position.x += shakeX;
      this.camera.position.y += shakeY;
      this.camera.position.z += shakeZ;
      this.shakeIntensity *= Math.exp(-9.5 * safeDt);
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.lookAt(this.currentLookTarget);
  }

  projectToScreen(worldPos: THREE.Vector3): { x: number; y: number; visible: boolean } {
    this.projVec.copy(worldPos).project(this.camera);
    const visible =
      this.projVec.z >= -1 &&
      this.projVec.z <= 1 &&
      Math.abs(this.projVec.x) <= 1.15 &&
      Math.abs(this.projVec.y) <= 1.15;

    const width = this.canvas.clientWidth || this.viewportWidth;
    const height = this.canvas.clientHeight || this.viewportHeight;

    return {
      x: (this.projVec.x * 0.5 + 0.5) * width,
      y: (-this.projVec.y * 0.5 + 0.5) * height,
      visible,
    };
  }

  dispose(): void {
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('pointerlockerror', this.onPointerLockError);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('blur', this.onMouseUp);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
    this.canvas.removeEventListener('wheel', this.onWheel);
  }

  private computeOrbitPosition(target: THREE.Vector3, out: THREE.Vector3): void {
    // Camera sits behind heading: forward = (-sin(yaw), 0, -cos(yaw)),
    // so behind direction = (+sin(yaw), 0, +cos(yaw)).
    const horizDist = Math.cos(this.pitch) * this.distance;
    const vertOffset = Math.sin(this.pitch) * this.distance;

    out.set(
      target.x + Math.sin(this.yaw) * horizDist,
      target.y + vertOffset,
      target.z + Math.cos(this.yaw) * horizDist,
    );
  }

  private bindEvents(): void {
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('pointerlockerror', this.onPointerLockError);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('blur', this.onMouseUp);
    this.canvas.addEventListener('mousedown', this.onMouseDown);
    this.canvas.addEventListener('wheel', this.onWheel, { passive: true });
  }

  private readonly onPointerLockChange = (): void => {
    this.isPointerLocked = document.pointerLockElement === this.canvas;
    if (this.isPointerLocked) {
      this.isDragging = false;
    }
  };

  private readonly onPointerLockError = (): void => {
    this.isPointerLocked = false;
  };

  private readonly onMouseDown = (e: MouseEvent): void => {
    if (this.isPointerLocked) return;
    if (e.button === 0 || e.button === 2) {
      this.isDragging = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  };

  private readonly onMouseMove = (e: MouseEvent): void => {
    if (this.isPointerLocked) {
      const dx = clamp(e.movementX, -140, 140);
      const dy = clamp(e.movementY, -140, 140);
      this.yaw = wrapAngle(this.yaw - dx * LOCK_SENSITIVITY);
      this.pitch = clamp(this.pitch + dy * LOCK_SENSITIVITY, MIN_PITCH, MAX_PITCH);
      this.manualLookTimer = 1.15;
      return;
    }

    if (this.isDragging) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;

      this.yaw = wrapAngle(this.yaw - dx * DRAG_SENSITIVITY);
      this.pitch = clamp(this.pitch + dy * DRAG_SENSITIVITY, MIN_PITCH, MAX_PITCH);
      this.manualLookTimer = 1.15;
    }
  };

  private readonly onMouseUp = (): void => {
    this.isDragging = false;
  };

  private readonly onWheel = (e: WheelEvent): void => {
    this.targetDistance = clamp(
      this.targetDistance + e.deltaY * WHEEL_ZOOM_SENSITIVITY,
      MIN_DISTANCE,
      MAX_DISTANCE,
    );
  };
}
