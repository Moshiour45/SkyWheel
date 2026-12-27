const SVG_NS = 'http://www.w3.org/2000/svg';

const JOYSTICK_MAX_RADIUS = 46;
const JOYSTICK_DEADZONE = 0.14;
const HOP_RING_RADIUS = 42;
const HOP_RING_CIRCUMFERENCE = Number((2 * Math.PI * HOP_RING_RADIUS).toFixed(2)); // 263.89

export interface MobileInputSnapshot {
  active: boolean;
  moveAxis: number; // -1 (reverse/down) to +1 (forward/up)
  steerAxis: number; // -1 (left) to +1 (right)
  jumpHeld: boolean;
  jumpJustReleased: boolean;
  trickPressed: boolean;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function lerpChannel(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * t);
}

/**
 * Smoothly shifts charge ring color from amber (#f59e0b)
 * through bright gold (#fde047) to hot orange (#ff5a1f) at full charge.
 */
function chargeColorForRatio(ratio: number): string {
  const t = clamp(ratio, 0, 1);
  if (t <= 0.55) {
    const local = t / 0.55;
    const r = lerpChannel(245, 253, local);
    const g = lerpChannel(158, 224, local);
    const b = lerpChannel(11, 71, local);
    return `rgb(${r}, ${g}, ${b})`;
  }
  const local = (t - 0.55) / 0.45;
  const r = lerpChannel(253, 255, local);
  const g = lerpChannel(224, 90, local);
  const b = lerpChannel(71, 31, local);
  return `rgb(${r}, ${g}, ${b})`;
}

function applyTouchLockdown(el: HTMLElement): void {
  el.style.touchAction = 'none';
  el.style.userSelect = 'none';
  el.style.setProperty('-webkit-user-select', 'none');
  el.style.setProperty('-webkit-touch-callout', 'none');
  el.style.setProperty('-webkit-tap-highlight-color', 'transparent');
}

const MOBILE_UA_REGEX = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i;
const DESKTOP_CONTROL_KEYS = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyQ',
  'KeyE',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
]);

function hasMobileUserAgent(): boolean {
  if (typeof navigator === 'undefined') return false;
  const uaData = (navigator as Navigator & { userAgentData?: { mobile?: boolean } })
    .userAgentData;
  if (uaData?.mobile === true) return true;
  return MOBILE_UA_REGEX.test(navigator.userAgent ?? '');
}

function isDesktopPrimaryDevice(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  const hasFinePointer = window.matchMedia('(pointer: fine)').matches;
  const canHover = window.matchMedia('(hover: hover)').matches;
  return hasFinePointer && canHover && !hasMobileUserAgent();
}

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;

  // Desktop PCs & touchscreen laptops have a fine primary pointer with hover
  // and a non-mobile UA — never treat maxTouchPoints or ontouchstart alone as mobile.
  if (isDesktopPrimaryDevice()) {
    return false;
  }

  const hasCoarsePrimary =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches &&
    window.matchMedia('(hover: none)').matches;

  const hasTouchPoints =
    typeof navigator !== 'undefined' && (navigator.maxTouchPoints ?? 0) > 0;

  return hasCoarsePrimary || (hasMobileUserAgent() && hasTouchPoints);
}

export class MobileControls {
  readonly isTouchDevice: boolean;

  private readonly container: HTMLElement;
  private readonly createdContainer: boolean;

  private readonly joystickEl: HTMLDivElement;
  private readonly knobEl: HTMLDivElement;
  private readonly arrowUpEl: HTMLSpanElement;
  private readonly arrowDownEl: HTMLSpanElement;
  private readonly arrowLeftEl: HTMLSpanElement;
  private readonly arrowRightEl: HTMLSpanElement;

  private readonly hopEl: HTMLButtonElement;
  private readonly hopDiskEl: HTMLSpanElement;
  private readonly hopLabelEl: HTMLSpanElement;
  private readonly hopSublabelEl: HTMLSpanElement;
  private readonly hopRingProgressEl: SVGCircleElement;

  private touchActivated = false;
  private requestedVisible = false;
  private disposed = false;

  // Independent pointer tracking for multi-touch safety
  private joystickPointerId: number | null = null;
  private joystickCenterX = 0;
  private joystickCenterY = 0;
  private hopPointerId: number | null = null;
  private hopWasTrickTap = false;

  // Normalized input state
  private moveAxis = 0;
  private steerAxis = 0;
  private jumpHeld = false;
  private jumpJustReleased = false;
  private trickPressed = false;
  private airborne = false;
  private lastChargeRatio = -1;

  constructor(container?: HTMLElement | null) {
    this.isTouchDevice = detectTouchDevice();
    this.touchActivated = this.isTouchDevice;

    // Resolve or create the #mobile-controls mount container
    const existing = container ?? document.getElementById('mobile-controls');
    if (existing) {
      this.container = existing;
      this.createdContainer = false;
    } else {
      const mount = document.createElement('div');
      mount.id = 'mobile-controls';
      const parent = document.getElementById('app') ?? document.body;
      parent.appendChild(mount);
      this.container = mount;
      this.createdContainer = true;
    }

    this.container.classList.add(
      'pointer-events-none',
      'fixed',
      'inset-0',
      'z-20',
      'select-none',
    );
    this.container.classList.add('hidden');

    // Build Left-Thumb Virtual Joystick
    const joystickBuild = this.buildJoystick();
    this.joystickEl = joystickBuild.pad;
    this.knobEl = joystickBuild.knob;
    this.arrowUpEl = joystickBuild.arrowUp;
    this.arrowDownEl = joystickBuild.arrowDown;
    this.arrowLeftEl = joystickBuild.arrowLeft;
    this.arrowRightEl = joystickBuild.arrowRight;

    // Build Right-Thumb Hold-and-Release HOP / Air TRICK Button
    const hopBuild = this.buildHopButton();
    this.hopEl = hopBuild.button;
    this.hopDiskEl = hopBuild.disk;
    this.hopLabelEl = hopBuild.label;
    this.hopSublabelEl = hopBuild.sublabel;
    this.hopRingProgressEl = hopBuild.progressRing;

    this.container.appendChild(this.joystickEl);
    this.container.appendChild(this.hopEl);

    this.setChargeRatio(0);
    this.bindEvents();
  }

  isTouchActive(): boolean {
    return this.touchActivated;
  }

  setVisible(visible: boolean): void {
    if (this.disposed) return;
    this.requestedVisible = visible;
    if (!visible) {
      this.reset();
    }
    this.syncVisibility();
  }

  setChargeRatio(ratio: number): void {
    if (this.disposed) return;
    const clamped = Number.isFinite(ratio) ? clamp(ratio, 0, 1) : 0;
    if (Math.abs(clamped - this.lastChargeRatio) < 0.001) {
      return;
    }
    this.lastChargeRatio = clamped;

    const dashOffset = HOP_RING_CIRCUMFERENCE * (1 - clamped);
    this.hopRingProgressEl.setAttribute('stroke-dashoffset', dashOffset.toFixed(2));

    const color = chargeColorForRatio(clamped);
    this.hopRingProgressEl.setAttribute('stroke', color);

    if (clamped > 0.02) {
      const glowAlpha = (0.28 + clamped * 0.45).toFixed(2);
      const glowRadius = Math.round(14 + clamped * 16);
      const glowColor =
        clamped >= 0.85
          ? `rgba(255, 90, 31, ${glowAlpha})`
          : `rgba(250, 204, 21, ${glowAlpha})`;
      this.hopEl.style.boxShadow = `0 10px 28px rgba(15, 23, 42, 0.5), 0 0 ${glowRadius}px ${glowColor}`;
    } else if (this.airborne) {
      this.hopEl.style.boxShadow =
        '0 10px 28px rgba(15, 23, 42, 0.52), 0 0 22px rgba(56, 189, 248, 0.62), 0 0 10px rgba(250, 204, 21, 0.5)';
    } else {
      this.hopEl.style.boxShadow = '0 12px 30px rgba(15, 23, 42, 0.48)';
    }
  }

  setAirborne(airborne: boolean): void {
    if (this.disposed) return;
    if (this.airborne === airborne) return;
    this.airborne = airborne;

    if (airborne) {
      this.hopLabelEl.textContent = 'TRICK';
      this.hopSublabelEl.textContent = 'TAP!';
      this.hopEl.setAttribute('aria-label', 'Tap to perform mid-air trick');
      this.hopEl.style.borderColor = 'rgba(103, 232, 249, 0.92)';
      this.hopEl.style.boxShadow =
        '0 10px 28px rgba(15, 23, 42, 0.52), 0 0 22px rgba(56, 189, 248, 0.62), 0 0 10px rgba(250, 204, 21, 0.5)';
      this.hopDiskEl.style.background =
        'linear-gradient(135deg, #67e8f9 0%, #fde047 55%, #f59e0b 100%)';
      this.hopDiskEl.style.borderColor = 'rgba(224, 242, 254, 0.95)';
    } else {
      this.hopLabelEl.textContent = 'HOP';
      this.hopSublabelEl.textContent = 'HOLD';
      this.hopEl.setAttribute('aria-label', 'Hold and release to hop');
      this.hopEl.style.borderColor = '';
      this.hopDiskEl.style.background = '';
      this.hopDiskEl.style.borderColor = '';
      if (this.lastChargeRatio <= 0.02) {
        this.hopEl.style.boxShadow = '0 12px 30px rgba(15, 23, 42, 0.48)';
      }
    }
  }

  consumeInput(): MobileInputSnapshot {
    const active =
      this.joystickPointerId !== null ||
      this.hopPointerId !== null ||
      this.jumpHeld ||
      this.jumpJustReleased ||
      this.trickPressed ||
      Math.abs(this.moveAxis) > 0 ||
      Math.abs(this.steerAxis) > 0;

    const snapshot: MobileInputSnapshot = {
      active,
      moveAxis: this.moveAxis,
      steerAxis: this.steerAxis,
      jumpHeld: this.jumpHeld,
      jumpJustReleased: this.jumpJustReleased,
      trickPressed: this.trickPressed,
    };

    this.jumpJustReleased = false;
    this.trickPressed = false;
    return snapshot;
  }

  reset(): void {
    if (this.joystickPointerId !== null) {
      this.safeReleasePointerCapture(this.joystickEl, this.joystickPointerId);
      this.joystickPointerId = null;
    }
    if (this.hopPointerId !== null) {
      this.safeReleasePointerCapture(this.hopEl, this.hopPointerId);
      this.hopPointerId = null;
    }

    this.moveAxis = 0;
    this.steerAxis = 0;
    this.jumpHeld = false;
    this.jumpJustReleased = false;
    this.trickPressed = false;
    this.hopWasTrickTap = false;

    this.resetJoystickVisuals();
    this.setHopPressedVisual(false);
    this.setAirborne(false);
    this.setChargeRatio(0);
  }

  dispose(): void {
    if (this.disposed) return;
    this.reset();
    this.disposed = true;

    this.removeTouchActivationListeners();

    window.removeEventListener('blur', this.onWindowReset);
    window.removeEventListener('orientationchange', this.onWindowReset);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);

    this.joystickEl.removeEventListener('pointerdown', this.onJoystickPointerDown);
    this.joystickEl.removeEventListener('pointermove', this.onJoystickPointerMove);
    this.joystickEl.removeEventListener('pointerup', this.onJoystickPointerUp);
    this.joystickEl.removeEventListener('pointercancel', this.onJoystickPointerUp);
    this.joystickEl.removeEventListener('lostpointercapture', this.onJoystickLostCapture);
    this.joystickEl.removeEventListener('contextmenu', this.preventContextMenu);

    this.hopEl.removeEventListener('pointerdown', this.onHopPointerDown);
    this.hopEl.removeEventListener('pointerup', this.onHopPointerUp);
    this.hopEl.removeEventListener('pointercancel', this.onHopPointerUp);
    this.hopEl.removeEventListener('lostpointercapture', this.onHopLostCapture);
    this.hopEl.removeEventListener('contextmenu', this.preventContextMenu);

    this.joystickEl.remove();
    this.hopEl.remove();

    if (this.createdContainer) {
      this.container.remove();
    } else {
      this.container.classList.add('hidden');
    }
  }

  private buildJoystick(): {
    pad: HTMLDivElement;
    knob: HTMLDivElement;
    arrowUp: HTMLSpanElement;
    arrowDown: HTMLSpanElement;
    arrowLeft: HTMLSpanElement;
    arrowRight: HTMLSpanElement;
  } {
    const pad = document.createElement('div');
    pad.dataset.mobileControl = 'joystick';
    pad.setAttribute('role', 'application');
    pad.setAttribute('aria-label', 'Virtual movement joystick');
    pad.className =
      'pointer-events-auto fixed flex h-[140px] w-[140px] items-center justify-center rounded-full border border-amber-200/30 bg-stone-950/45 shadow-[0_12px_32px_rgba(15,23,42,0.48)] ring-1 ring-amber-300/15 backdrop-blur-md transition-colors duration-150 select-none';
    pad.style.left = 'max(1rem, env(safe-area-inset-left))';
    pad.style.bottom = 'max(1.25rem, env(safe-area-inset-bottom))';
    applyTouchLockdown(pad);

    // Subtle inner deadzone/travel guide ring
    const guideRing = document.createElement('div');
    guideRing.className =
      'pointer-events-none absolute h-[92px] w-[92px] rounded-full border border-amber-200/15 bg-amber-300/[0.04]';
    pad.appendChild(guideRing);

    // Subtle cardinal directional arrows (▲ ▼ ◄ ►)
    const makeArrow = (symbol: string, posClass: string): HTMLSpanElement => {
      const arrow = document.createElement('span');
      arrow.textContent = symbol;
      arrow.setAttribute('aria-hidden', 'true');
      arrow.className = `pointer-events-none absolute text-[10px] font-bold leading-none text-amber-200 transition-opacity duration-100 select-none ${posClass}`;
      arrow.style.opacity = '0.45';
      pad.appendChild(arrow);
      return arrow;
    };

    const arrowUp = makeArrow('▲', 'top-2.5 left-1/2 -translate-x-1/2');
    const arrowDown = makeArrow('▼', 'bottom-2.5 left-1/2 -translate-x-1/2');
    const arrowLeft = makeArrow('◄', 'left-2.5 top-1/2 -translate-y-1/2');
    const arrowRight = makeArrow('►', 'right-2.5 top-1/2 -translate-y-1/2');

    // Tactile 56x56 golden-cheese thumb knob
    const knob = document.createElement('div');
    knob.className =
      'pointer-events-none relative flex h-[56px] w-[56px] items-center justify-center rounded-full border-2 border-amber-100/80 bg-gradient-to-br from-amber-300 to-amber-500 shadow-lg will-change-transform';
    knob.style.transform = 'translate3d(0px, 0px, 0)';
    knob.style.transition = 'transform 120ms cubic-bezier(0.22, 1, 0.36, 1)';

    // Subtle Swiss-cheese dimples for tactile visual flair
    const dimpleSpecs: ReadonlyArray<string> = [
      'top-2.5 left-3 h-2.5 w-2.5',
      'bottom-3 right-2.5 h-3 w-3',
      'bottom-2.5 left-4 h-1.5 w-1.5',
    ];
    for (const spec of dimpleSpecs) {
      const dimple = document.createElement('span');
      dimple.setAttribute('aria-hidden', 'true');
      dimple.className = `pointer-events-none absolute rounded-full bg-amber-700/25 ${spec}`;
      knob.appendChild(dimple);
    }

    pad.appendChild(knob);

    return { pad, knob, arrowUp, arrowDown, arrowLeft, arrowRight };
  }

  private buildHopButton(): {
    button: HTMLButtonElement;
    disk: HTMLSpanElement;
    label: HTMLSpanElement;
    sublabel: HTMLSpanElement;
    progressRing: SVGCircleElement;
  } {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.mobileControl = 'hop';
    button.setAttribute('aria-label', 'Hold and release to hop');
    button.className =
      'pointer-events-auto fixed flex h-[96px] w-[96px] cursor-pointer items-center justify-center rounded-full border border-amber-200/35 bg-stone-950/55 p-0 backdrop-blur-md transition-transform duration-100 outline-none select-none';
    button.style.right = 'max(1rem, env(safe-area-inset-right))';
    button.style.bottom = 'max(1.5rem, env(safe-area-inset-bottom))';
    button.style.boxShadow = '0 12px 30px rgba(15, 23, 42, 0.48)';
    applyTouchLockdown(button);

    // Inner golden tactile button disk
    const disk = document.createElement('span');
    disk.className =
      'pointer-events-none flex h-[74px] w-[74px] flex-col items-center justify-center rounded-full border border-amber-100/70 bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 shadow-[inset_0_2px_4px_rgba(255,255,255,0.45),0_4px_14px_rgba(245,158,11,0.4)] transition duration-100';

    const hopLabel = document.createElement('span');
    hopLabel.textContent = 'HOP';
    hopLabel.className =
      'pointer-events-none text-base font-black leading-none tracking-wider text-slate-950';

    const holdSublabel = document.createElement('span');
    holdSublabel.textContent = 'HOLD';
    holdSublabel.className =
      'pointer-events-none mt-1 text-[9px] font-extrabold leading-none tracking-[0.18em] text-amber-950/80 uppercase';

    disk.appendChild(hopLabel);
    disk.appendChild(holdSublabel);
    button.appendChild(disk);

    // Outer SVG radial charge ring (r="42", circumference ≈ 263.89)
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 96 96');
    svg.setAttribute('width', '96');
    svg.setAttribute('height', '96');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.position = 'absolute';
    svg.style.inset = '0';
    svg.style.width = '100%';
    svg.style.height = '100%';
    svg.style.pointerEvents = 'none';
    svg.style.transform = 'rotate(-90deg)';

    const trackRing = document.createElementNS(SVG_NS, 'circle');
    trackRing.setAttribute('cx', '48');
    trackRing.setAttribute('cy', '48');
    trackRing.setAttribute('r', String(HOP_RING_RADIUS));
    trackRing.setAttribute('fill', 'none');
    trackRing.setAttribute('stroke', 'rgba(253, 224, 71, 0.2)');
    trackRing.setAttribute('stroke-width', '5');

    const progressRing = document.createElementNS(SVG_NS, 'circle');
    progressRing.setAttribute('cx', '48');
    progressRing.setAttribute('cy', '48');
    progressRing.setAttribute('r', String(HOP_RING_RADIUS));
    progressRing.setAttribute('fill', 'none');
    progressRing.setAttribute('stroke', '#f59e0b');
    progressRing.setAttribute('stroke-width', '5');
    progressRing.setAttribute('stroke-linecap', 'round');
    progressRing.setAttribute('stroke-dasharray', String(HOP_RING_CIRCUMFERENCE));
    progressRing.setAttribute('stroke-dashoffset', String(HOP_RING_CIRCUMFERENCE));

    svg.appendChild(trackRing);
    svg.appendChild(progressRing);
    button.appendChild(svg);

    return { button, disk, label: hopLabel, sublabel: holdSublabel, progressRing };
  }

  private bindEvents(): void {
    window.addEventListener('touchstart', this.onWindowTouchStart, { passive: true });
    window.addEventListener('pointerdown', this.onWindowPointerDown, { passive: true });
    window.addEventListener('keydown', this.onWindowKeyDown);

    window.addEventListener('blur', this.onWindowReset);
    window.addEventListener('orientationchange', this.onWindowReset);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    this.joystickEl.addEventListener('pointerdown', this.onJoystickPointerDown);
    this.joystickEl.addEventListener('pointermove', this.onJoystickPointerMove);
    this.joystickEl.addEventListener('pointerup', this.onJoystickPointerUp);
    this.joystickEl.addEventListener('pointercancel', this.onJoystickPointerUp);
    this.joystickEl.addEventListener('lostpointercapture', this.onJoystickLostCapture);
    this.joystickEl.addEventListener('contextmenu', this.preventContextMenu);

    this.hopEl.addEventListener('pointerdown', this.onHopPointerDown);
    this.hopEl.addEventListener('pointerup', this.onHopPointerUp);
    this.hopEl.addEventListener('pointercancel', this.onHopPointerUp);
    this.hopEl.addEventListener('lostpointercapture', this.onHopLostCapture);
    this.hopEl.addEventListener('contextmenu', this.preventContextMenu);
  }

  private removeTouchActivationListeners(): void {
    window.removeEventListener('touchstart', this.onWindowTouchStart);
    window.removeEventListener('pointerdown', this.onWindowPointerDown);
    window.removeEventListener('keydown', this.onWindowKeyDown);
  }

  private activateTouchMode(): void {
    if (this.touchActivated) return;
    // Never flip into touch mode on desktop PCs / touchscreen laptops
    if (!detectTouchDevice()) return;
    this.touchActivated = true;
    this.syncVisibility();
  }

  private deactivateTouchMode(): void {
    if (!this.touchActivated) return;
    this.touchActivated = false;
    this.reset();
    this.syncVisibility();
  }

  private syncVisibility(): void {
    const shouldShow = this.requestedVisible && this.isTouchActive();
    this.container.classList.toggle('hidden', !shouldShow);
  }

  private readonly onWindowTouchStart = (): void => {
    this.activateTouchMode();
  };

  private readonly onWindowPointerDown = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') {
      this.activateTouchMode();
    } else if (e.pointerType === 'mouse') {
      this.deactivateTouchMode();
    }
  };

  private readonly onWindowKeyDown = (e: KeyboardEvent): void => {
    if (!DESKTOP_CONTROL_KEYS.has(e.code)) return;
    const target = e.target;
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement ||
      (target instanceof HTMLElement && target.isContentEditable)
    ) {
      return;
    }
    this.deactivateTouchMode();
  };

  private readonly onWindowReset = (): void => {
    this.reset();
  };

  private readonly onVisibilityChange = (): void => {
    if (document.hidden) {
      this.reset();
    }
  };

  private readonly preventContextMenu = (e: Event): void => {
    e.preventDefault();
  };

  private readonly onJoystickPointerDown = (e: PointerEvent): void => {
    if (this.joystickPointerId !== null) return;
    e.preventDefault();
    e.stopPropagation();

    if (e.pointerType === 'touch') {
      this.activateTouchMode();
    }

    this.joystickPointerId = e.pointerId;
    this.safeSetPointerCapture(this.joystickEl, e.pointerId);

    const rect = this.joystickEl.getBoundingClientRect();
    this.joystickCenterX = rect.left + rect.width * 0.5;
    this.joystickCenterY = rect.top + rect.height * 0.5;

    this.knobEl.style.transition = 'none';
    this.joystickEl.classList.add('border-amber-300/65');
    this.updateJoystickFromClientPoint(e.clientX, e.clientY);
  };

  private readonly onJoystickPointerMove = (e: PointerEvent): void => {
    if (e.pointerId !== this.joystickPointerId) return;
    e.preventDefault();
    this.updateJoystickFromClientPoint(e.clientX, e.clientY);
  };

  private readonly onJoystickPointerUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.joystickPointerId) return;
    e.preventDefault();
    this.releaseJoystick(e.pointerId);
  };

  private readonly onJoystickLostCapture = (e: PointerEvent): void => {
    if (e.pointerId !== this.joystickPointerId) return;
    this.releaseJoystick(e.pointerId);
  };

  private releaseJoystick(pointerId: number): void {
    this.safeReleasePointerCapture(this.joystickEl, pointerId);
    this.joystickPointerId = null;
    this.moveAxis = 0;
    this.steerAxis = 0;
    this.resetJoystickVisuals();
  }

  private updateJoystickFromClientPoint(clientX: number, clientY: number): void {
    const dx = clientX - this.joystickCenterX;
    const dy = clientY - this.joystickCenterY;
    const dist = Math.hypot(dx, dy);

    let clampedX = dx;
    let clampedY = dy;
    if (dist > JOYSTICK_MAX_RADIUS && dist > 0) {
      const scale = JOYSTICK_MAX_RADIUS / dist;
      clampedX = dx * scale;
      clampedY = dy * scale;
    }

    this.knobEl.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0)`;

    const normDist = Math.min(dist, JOYSTICK_MAX_RADIUS) / JOYSTICK_MAX_RADIUS;
    if (normDist <= JOYSTICK_DEADZONE || dist === 0) {
      this.moveAxis = 0;
      this.steerAxis = 0;
    } else {
      const rescaled = (normDist - JOYSTICK_DEADZONE) / (1 - JOYSTICK_DEADZONE);
      // Subtle quadratic response curve for precise balance control on narrow bridges
      const curvedMag = 0.45 * rescaled + 0.55 * rescaled * rescaled;
      const ux = dx / dist;
      const uy = dy / dist;

      this.steerAxis = clamp(ux * curvedMag, -1, 1);
      this.moveAxis = clamp(-uy * curvedMag, -1, 1);
    }

    this.updateCardinalArrowHighlights();
  }

  private updateCardinalArrowHighlights(): void {
    this.arrowUpEl.style.opacity = this.moveAxis > 0.12 ? '1' : '0.45';
    this.arrowDownEl.style.opacity = this.moveAxis < -0.12 ? '1' : '0.45';
    this.arrowLeftEl.style.opacity = this.steerAxis < -0.12 ? '1' : '0.45';
    this.arrowRightEl.style.opacity = this.steerAxis > 0.12 ? '1' : '0.45';
  }

  private resetJoystickVisuals(): void {
    this.knobEl.style.transition = 'transform 120ms cubic-bezier(0.22, 1, 0.36, 1)';
    this.knobEl.style.transform = 'translate3d(0px, 0px, 0)';
    this.joystickEl.classList.remove('border-amber-300/65');
    this.arrowUpEl.style.opacity = '0.45';
    this.arrowDownEl.style.opacity = '0.45';
    this.arrowLeftEl.style.opacity = '0.45';
    this.arrowRightEl.style.opacity = '0.45';
  }

  private readonly onHopPointerDown = (e: PointerEvent): void => {
    if (this.hopPointerId !== null) return;
    e.preventDefault();
    e.stopPropagation();

    if (e.pointerType === 'touch') {
      this.activateTouchMode();
    }

    this.hopPointerId = e.pointerId;
    this.safeSetPointerCapture(this.hopEl, e.pointerId);

    if (this.airborne) {
      this.hopWasTrickTap = true;
      this.trickPressed = true;
      this.jumpHeld = false;
    } else {
      this.hopWasTrickTap = false;
      this.jumpHeld = true;
    }
    this.setHopPressedVisual(true);

    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(this.airborne ? 14 : 10);
      }
    } catch {
      // Ignore blocked or unsupported haptic feedback
    }
  };

  private readonly onHopPointerUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.hopPointerId) return;
    e.preventDefault();
    this.releaseHop(e.pointerId);
  };

  private readonly onHopLostCapture = (e: PointerEvent): void => {
    if (e.pointerId !== this.hopPointerId) return;
    this.releaseHop(e.pointerId);
  };

  private releaseHop(pointerId: number): void {
    this.safeReleasePointerCapture(this.hopEl, pointerId);
    this.hopPointerId = null;
    this.setHopPressedVisual(false);

    if (!this.hopWasTrickTap && this.jumpHeld) {
      this.jumpHeld = false;
      this.jumpJustReleased = true;
    } else {
      this.jumpHeld = false;
    }
    this.hopWasTrickTap = false;
  }

  private setHopPressedVisual(pressed: boolean): void {
    this.hopEl.classList.toggle('scale-95', pressed);
    this.hopEl.classList.toggle('border-amber-300/80', pressed);
    this.hopDiskEl.classList.toggle('brightness-110', pressed);
  }

  private safeSetPointerCapture(el: Element, pointerId: number): void {
    try {
      el.setPointerCapture(pointerId);
    } catch {
      // Ignore synthetic or unsupported pointer capture errors
    }
  }

  private safeReleasePointerCapture(el: Element, pointerId: number): void {
    try {
      if (el.hasPointerCapture(pointerId)) {
        el.releasePointerCapture(pointerId);
      }
    } catch {
      // Ignore synthetic or unsupported pointer release errors
    }
  }
}
