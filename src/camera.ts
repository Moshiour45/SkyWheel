import * as THREE from 'three';
import type { Vec3, WheelPhysicsState } from './types';

const DEFAULT_PITCH = 0.34;
const MIN_PITCH = 0.08;
const MAX_PITCH = 1.18;

const DEFAULT_DISTANCE = 7.6;
const MIN_DISTANCE = 5.5;
const MAX_DISTANCE = 12.5;

const BASE_FOV = 58;
const MAX_FOV = 68;

const PORTRAIT_ASPECT_THRESHOLD = 0.85;
const PORTRAIT_FOV_BONUS = 8;
const PORTRAIT_DISTANCE_BONUS = 1.6;

const LOCK_SENSITIVITY = 0.0024;
const DRAG_SENSITIVITY = 0.0052;
const TOUCH_ORBIT_SENSITIVITY = 0.0068;
const PINCH_ZOOM_SENSITIVITY = 0.024;
const WHEEL_ZOOM_SENSITIVITY = 0.004;

const IGNORED_TOUCH_SELECTOR = '[data-mobile-control], button, input, #tuning-panel';
const MOBILE_UA_REGEX = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i;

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
  private isPortrait = false;
  private portraitBlend = 0;
  private stumbleBlend = 0;
  private umbrellaBlend = 0;

  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private manualLookTimer = 0;

  private activeTouches = new Map<number, { x: number; y: number }>();
  private lastPinchDistance: number | null = null;

  private shakeIntensity = 0;
  private shakePhase = 0;
  private strikePunchTimer = 0;
  private trickPopTimer = 0;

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
    this.isPortrait = aspect < PORTRAIT_ASPECT_THRESHOLD;
    this.portraitBlend = this.isPortrait ? 1 : 0;
    this.distance = this.targetDistance + PORTRAIT_DISTANCE_BONUS * this.portraitBlend;

    this.camera = new THREE.PerspectiveCamera(
      BASE_FOV + PORTRAIT_FOV_BONUS * this.portraitBlend,
      aspect,
      0.1,
      900,
    );
    this.camera.position.copy(this.currentCamPos);
    this.camera.lookAt(this.currentLookTarget);

    this.bindEvents();
  }

  requestPointerLock(): void {
    if (this.isCoarsePointerDevice()) return;
    if (typeof this.canvas.requestPointerLock !== 'function') return;
    try {
      const result = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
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

  triggerStrikePunch(): void {
    this.strikePunchTimer = 0.35;
    this.triggerShake(0.28);
  }

  triggerTrickPop(): void {
    this.trickPopTimer = 0.25;
    this.triggerShake(0.14);
  }

  setResize(width: number, height: number): void {
    this.viewportWidth = Math.max(1, width);
    this.viewportHeight = Math.max(1, height);
    const aspect = this.viewportWidth / this.viewportHeight;
    this.isPortrait = aspect < PORTRAIT_ASPECT_THRESHOLD;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  resetBehind(yaw: number, targetPos: Vec3): void {
    this.yaw = wrapAngle(yaw);
    this.pitch = DEFAULT_PITCH;
    this.shakeIntensity = 0;
    this.strikePunchTimer = 0;
    this.trickPopTimer = 0;
    this.manualLookTimer = 0;
    this.stumbleBlend = 0;
    this.umbrellaBlend = 0;
    this.portraitBlend = this.isPortrait ? 1 : 0;
    this.distance = this.targetDistance + PORTRAIT_DISTANCE_BONUS * this.portraitBlend;

    this.currentLookTarget.set(targetPos.x, targetPos.y + 0.95, targetPos.z);
    this.computeOrbitPosition(this.currentLookTarget, this.currentCamPos);

    this.camera.position.copy(this.currentCamPos);
    this.camera.lookAt(this.currentLookTarget);
    this.camera.fov = BASE_FOV + PORTRAIT_FOV_BONUS * this.portraitBlend;
    this.camera.updateProjectionMatrix();
    this.initialized = true;
  }

  update(dt: number, state: WheelPhysicsState, autoFollow: boolean, feverActive = false): void {
    const safeDt = clamp(dt, 0.0001, 0.1);

    if (!this.initialized) {
      this.resetBehind(state.headingYaw, state.position);
      return;
    }

    if (this.manualLookTimer > 0) {
      this.manualLookTimer = Math.max(0, this.manualLookTimer - safeDt);
    }

    if (this.strikePunchTimer > 0) {
      this.strikePunchTimer = Math.max(0, this.strikePunchTimer - safeDt);
    }
    const strikePulse =
      this.strikePunchTimer > 0 ? Math.sin((this.strikePunchTimer / 0.35) * Math.PI) : 0;

    if (this.trickPopTimer > 0) {
      this.trickPopTimer = Math.max(0, this.trickPopTimer - safeDt);
    }
    const trickPulse =
      this.trickPopTimer > 0 ? Math.sin((this.trickPopTimer / 0.25) * Math.PI) : 0;

    const isUmbrellaFloat = state.animState === 'umbrellaFloat';
    const isStumbling =
      !isUmbrellaFloat &&
      !state.fellFromSky &&
      (state.tippedOver || state.animState === 'stumble' || state.animState === 'recovering');

    // Smooth auto-follow behind carved turns when user isn't actively orbiting the camera
    if (
      autoFollow &&
      !this.isDragging &&
      this.activeTouches.size === 0 &&
      this.manualLookTimer <= 0 &&
      (!state.fellFromSky || isUmbrellaFloat)
    ) {
      if (isUmbrellaFloat) {
        // Gentle non-snapping drift behind heading during cocktail umbrella rescue
        const yawDelta = wrapAngle(state.headingYaw - this.yaw);
        const alpha = 1 - Math.exp(-0.9 * safeDt);
        this.yaw = wrapAngle(this.yaw + yawDelta * alpha);
      } else if (isStumbling) {
        // Gently settle behind the righted wheel heading during get-up without snapping
        if (state.animState === 'recovering' || state.recoveryProgress > 0.45) {
          const yawDelta = wrapAngle(state.headingYaw - this.yaw);
          const settleRate = 1.15;
          const alpha = 1 - Math.exp(-settleRate * safeDt);
          this.yaw = wrapAngle(this.yaw + yawDelta * alpha);
        }
      } else if (state.speed > 0.5) {
        const yawDelta = wrapAngle(state.headingYaw - this.yaw);
        const speedFactor = clamp((state.speed - 0.5) / 8.5, 0, 1);
        const reverseDamp = state.forwardSpeed < -0.5 ? 0.6 : 1.0;
        const followRate = (1.2 + 1.8 * speedFactor) * reverseDamp;
        const alpha = 1 - Math.exp(-followRate * safeDt);
        this.yaw = wrapAngle(this.yaw + yawDelta * alpha);
      }
    }

    // Smoothly adapt framing for narrow portrait viewports
    const portraitTarget = this.isPortrait ? 1 : 0;
    const portraitAlpha = 1 - Math.exp(-6.0 * safeDt);
    this.portraitBlend += (portraitTarget - this.portraitBlend) * portraitAlpha;

    // Subtle pullback during wheel stumble so mouse tumble & deck stay comfortably framed
    const stumbleTarget = isStumbling
      ? state.animState === 'recovering'
        ? clamp(1 - (state.recoveryProgress - 0.55) / 0.45, 0, 1) * 0.6
        : 1.0
      : 0;
    const stumbleAlpha = 1 - Math.exp(-7.0 * safeDt);
    this.stumbleBlend += (stumbleTarget - this.stumbleBlend) * stumbleAlpha;

    // Smooth cinematic pullback (+1.6m) & softer damping during umbrella sky-rescue
    const umbrellaTarget = isUmbrellaFloat ? 1 : 0;
    const umbrellaAlpha = 1 - Math.exp(-4.5 * safeDt);
    this.umbrellaBlend += (umbrellaTarget - this.umbrellaBlend) * umbrellaAlpha;

    // Smooth zoom damping (portrait bonus, stumble margin, umbrella pullback, strike/trick punch)
    const strikeZoomPull = strikePulse * 1.15;
    const trickZoomPull = trickPulse * 0.55;
    const desiredDistance = Math.max(
      4.2,
      this.targetDistance +
        PORTRAIT_DISTANCE_BONUS * this.portraitBlend +
        0.55 * this.stumbleBlend +
        1.6 * this.umbrellaBlend -
        strikeZoomPull -
        trickZoomPull,
    );
    const zoomRate =
      strikePulse > 0 || trickPulse > 0 ? 18.0 : this.umbrellaBlend > 0.05 ? 6.5 : 10.0;
    const zoomAlpha = 1 - Math.exp(-zoomRate * safeDt);
    this.distance += (desiredDistance - this.distance) * zoomAlpha;

    // Look target slightly above wheel center with subtle forward velocity lead
    const forwardX = -Math.sin(state.headingYaw);
    const forwardZ = -Math.cos(state.headingYaw);
    const rawLead =
      state.fellFromSky || isStumbling
        ? 0
        : clamp(state.forwardSpeed * 0.065, -0.35, 0.85);
    const lead = rawLead * (1 - this.umbrellaBlend);
    const crouchDrop =
      isStumbling || state.fellFromSky || isUmbrellaFloat ? 0 : state.chargeRatio * 0.14;
    const lookHeight = 0.95 - 0.22 * this.stumbleBlend + 0.35 * this.umbrellaBlend - crouchDrop;

    this.desiredLookTarget.set(
      state.position.x + forwardX * lead,
      state.position.y + lookHeight,
      state.position.z + forwardZ * lead,
    );

    const baseTargetRate = isStumbling ? 8.5 : 12.5;
    const targetRate = baseTargetRate + (5.2 - baseTargetRate) * this.umbrellaBlend;
    const targetAlpha = 1 - Math.exp(-targetRate * safeDt);
    this.currentLookTarget.lerp(this.desiredLookTarget, targetAlpha);

    // Compute desired chase position behind camera yaw & pitch
    this.computeOrbitPosition(this.currentLookTarget, this.desiredCamPos);

    const basePosRate = isStumbling ? 7.5 : 9.5;
    const posRate = basePosRate + (4.8 - basePosRate) * this.umbrellaBlend;
    const posAlpha = 1 - Math.exp(-posRate * safeDt);
    this.currentCamPos.lerp(this.desiredCamPos, posAlpha);

    // Dynamic speed FOV boost (58 -> 68 deg, +8 deg portrait, +3.5 deg fever, +strike/trick pop)
    const effectiveSpeed = isStumbling || state.fellFromSky || isUmbrellaFloat ? 0 : state.speed;
    const speedRatio = clamp((effectiveSpeed - 2.0) / 11.5, 0, 1);
    const baseFov = BASE_FOV + PORTRAIT_FOV_BONUS * this.portraitBlend;
    const maxFov = MAX_FOV + PORTRAIT_FOV_BONUS * this.portraitBlend;
    const feverFovBonus = feverActive && !isStumbling && !state.fellFromSky ? 3.5 : 0;
    const strikeFovPunch = strikePulse * 4.5;
    const trickFovPop = trickPulse * 3.8;
    const desiredFov =
      baseFov + (maxFov - baseFov) * speedRatio + feverFovBonus + strikeFovPunch + trickFovPop;
    const fovRate = strikePulse > 0 || trickPulse > 0 ? 20.0 : 5.5;
    const fovAlpha = 1 - Math.exp(-fovRate * safeDt);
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
    window.removeEventListener('blur', this.onWindowBlur);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
    this.canvas.removeEventListener('wheel', this.onWheel);
    this.canvas.removeEventListener('touchstart', this.onTouchStart);
    this.canvas.removeEventListener('touchmove', this.onTouchMove);
    this.canvas.removeEventListener('touchend', this.onTouchEnd);
    this.canvas.removeEventListener('touchcancel', this.onTouchEnd);
    this.activeTouches.clear();
    this.lastPinchDistance = null;
  }

  private isCoarsePointerDevice(): boolean {
    if (typeof window === 'undefined') return false;
    const uaData = (navigator as Navigator & { userAgentData?: { mobile?: boolean } })
      .userAgentData;
    const hasMobileUA =
      uaData?.mobile === true || MOBILE_UA_REGEX.test(navigator.userAgent ?? '');
    const fine = window.matchMedia?.('(pointer: fine)')?.matches ?? false;
    const canHover = window.matchMedia?.('(hover: hover)')?.matches ?? false;
    if (fine && canHover && !hasMobileUA) return false;

    const coarse = window.matchMedia?.('(pointer: coarse)')?.matches ?? false;
    const noHover = window.matchMedia?.('(hover: none)')?.matches ?? false;
    const hasTouch = (navigator.maxTouchPoints ?? 0) > 0;
    return (coarse && noHover) || (hasMobileUA && hasTouch);
  }

  private isIgnoredTouchTarget(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) return false;
    return target.closest(IGNORED_TOUCH_SELECTOR) !== null;
  }

  private getPinchDistance(): number | null {
    if (this.activeTouches.size < 2) return null;
    const iter = this.activeTouches.values();
    const first = iter.next().value;
    const second = iter.next().value;
    if (!first || !second) return null;
    return Math.hypot(second.x - first.x, second.y - first.y);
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
    window.addEventListener('blur', this.onWindowBlur);
    this.canvas.addEventListener('mousedown', this.onMouseDown);
    this.canvas.addEventListener('wheel', this.onWheel, { passive: true });
    this.canvas.addEventListener('touchstart', this.onTouchStart, { passive: false });
    this.canvas.addEventListener('touchmove', this.onTouchMove, { passive: false });
    this.canvas.addEventListener('touchend', this.onTouchEnd, { passive: false });
    this.canvas.addEventListener('touchcancel', this.onTouchEnd, { passive: false });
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

  private readonly onWindowBlur = (): void => {
    this.isDragging = false;
    this.activeTouches.clear();
    this.lastPinchDistance = null;
  };

  private readonly onWheel = (e: WheelEvent): void => {
    this.targetDistance = clamp(
      this.targetDistance + e.deltaY * WHEEL_ZOOM_SENSITIVITY,
      MIN_DISTANCE,
      MAX_DISTANCE,
    );
  };

  private readonly onTouchStart = (e: TouchEvent): void => {
    let added = false;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const touch = e.changedTouches[i];
      if (!touch || this.isIgnoredTouchTarget(touch.target)) continue;
      this.activeTouches.set(touch.identifier, {
        x: touch.clientX,
        y: touch.clientY,
      });
      added = true;
    }

    if (!added) return;

    e.preventDefault();
    if (this.activeTouches.size >= 2) {
      this.lastPinchDistance = this.getPinchDistance();
    } else {
      this.lastPinchDistance = null;
    }
  };

  private readonly onTouchMove = (e: TouchEvent): void => {
    if (this.activeTouches.size === 0) return;

    let handled = false;
    if (this.activeTouches.size === 1) {
      for (let i = 0; i < e.changedTouches.length; i++) {
        const touch = e.changedTouches[i];
        if (!touch) continue;
        const prev = this.activeTouches.get(touch.identifier);
        if (!prev) continue;

        const dx = clamp(touch.clientX - prev.x, -120, 120);
        const dy = clamp(touch.clientY - prev.y, -120, 120);
        prev.x = touch.clientX;
        prev.y = touch.clientY;

        this.yaw = wrapAngle(this.yaw - dx * TOUCH_ORBIT_SENSITIVITY);
        this.pitch = clamp(this.pitch + dy * TOUCH_ORBIT_SENSITIVITY, MIN_PITCH, MAX_PITCH);
        this.manualLookTimer = 1.15;
        handled = true;
      }
    } else {
      for (let i = 0; i < e.changedTouches.length; i++) {
        const touch = e.changedTouches[i];
        if (!touch) continue;
        const prev = this.activeTouches.get(touch.identifier);
        if (!prev) continue;
        prev.x = touch.clientX;
        prev.y = touch.clientY;
        handled = true;
      }

      if (handled) {
        const pinchDist = this.getPinchDistance();
        if (pinchDist !== null && this.lastPinchDistance !== null) {
          const delta = this.lastPinchDistance - pinchDist;
          this.targetDistance = clamp(
            this.targetDistance + delta * PINCH_ZOOM_SENSITIVITY,
            MIN_DISTANCE,
            MAX_DISTANCE,
          );
          this.manualLookTimer = 0.6;
        }
        this.lastPinchDistance = pinchDist;
      }
    }

    if (handled) {
      e.preventDefault();
    }
  };

  private readonly onTouchEnd = (e: TouchEvent): void => {
    let removed = false;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const touch = e.changedTouches[i];
      if (!touch) continue;
      if (this.activeTouches.delete(touch.identifier)) {
        removed = true;
      }
    }

    if (!removed) return;

    if (this.activeTouches.size < 2) {
      this.lastPinchDistance = null;
    } else {
      this.lastPinchDistance = this.getPinchDistance();
    }

    // Re-sync remaining touch position so lifting one finger from a pinch never jumps orbit
    for (let i = 0; i < e.touches.length; i++) {
      const touch = e.touches[i];
      if (!touch) continue;
      const existing = this.activeTouches.get(touch.identifier);
      if (existing) {
        existing.x = touch.clientX;
        existing.y = touch.clientY;
      }
    }
  };
}
