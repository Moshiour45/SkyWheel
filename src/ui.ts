import { TUNING_SLIDERS, type HudSnapshot, type PhysicsConfig, type TuningSliderSpec } from './types.ts';

export interface UICallbacks {
  onPlay: () => void;
  onRespawn: () => void;
  onRestartCourse: () => void;
  onToggleMute: () => void;
  onConfigChange: (key: keyof PhysicsConfig, value: number) => void;
  onResetConfig: () => void;
  onTuningToggle?: (isOpen: boolean) => void;
}

type BannerVariant = 'checkpoint' | 'wipeout' | 'info';

interface SliderBinding {
  spec: TuningSliderSpec;
  input: HTMLInputElement;
  readout: HTMLSpanElement;
}

const GAUGE_CIRCUMFERENCE = 150.8;

const BANNER_VARIANT_CLASSES: Record<BannerVariant, readonly string[]> = {
  checkpoint: [
    'border-emerald-300/60',
    'bg-emerald-950/85',
    'text-emerald-200',
    'shadow-[0_14px_38px_rgba(16,185,129,0.28)]',
  ],
  wipeout: [
    'border-rose-400/60',
    'bg-rose-950/85',
    'text-rose-200',
    'shadow-[0_14px_38px_rgba(244,63,94,0.3)]',
  ],
  info: [
    'border-amber-300/50',
    'bg-slate-950/85',
    'text-amber-200',
    'shadow-[0_14px_38px_rgba(245,158,11,0.25)]',
  ],
};

function requireElement<T extends HTMLElement | SVGElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`GameUI: required DOM element #${id} not found.`);
  }
  return el as unknown as T;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function formatTime(elapsedSec: number): string {
  const safe = Math.max(0, elapsedSec);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe * 10) % 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

function formatSliderValue(value: number, spec: TuningSliderSpec): string {
  const decimals = spec.step < 0.1 ? 2 : spec.step < 1 ? 1 : 0;
  const formatted = value.toFixed(decimals);
  return spec.unit ? `${formatted}${spec.unit}` : formatted;
}

/**
 * Smoothly interpolates jump charge ring color:
 * amber (#f59e0b) -> bright gold (#fde047) -> hot orange (#ff5a1f) at full charge.
 */
function getChargeGaugeColor(chargeRatio: number): string {
  const c = clamp(chargeRatio, 0, 1);
  let r: number;
  let g: number;
  let b: number;

  if (c < 0.55) {
    const t = c / 0.55;
    r = Math.round(245 + (253 - 245) * t);
    g = Math.round(158 + (224 - 158) * t);
    b = Math.round(11 + (71 - 11) * t);
  } else {
    const t = (c - 0.55) / 0.45;
    r = Math.round(253 + (255 - 253) * t);
    g = Math.round(224 + (90 - 224) * t);
    b = Math.round(71 + (31 - 71) * t);
  }

  return `rgb(${r}, ${g}, ${b})`;
}

export class GameUI {
  private readonly callbacks: UICallbacks;

  private readonly titleOverlay: HTMLElement;
  private readonly controlsGrid: HTMLElement | null;
  private readonly titleShortcutsHint: HTMLElement | null;
  private readonly playBtn: HTMLButtonElement;
  private readonly hud: HTMLElement;
  private readonly sectionPill: HTMLElement;
  private readonly timerPill: HTMLElement;
  private readonly fallsPill: HTMLElement;
  private readonly wedgesPill: HTMLElement | null;
  private readonly muteBtn: HTMLButtonElement;
  private readonly resetBtn: HTMLButtonElement;
  private readonly tuneBtn: HTMLButtonElement;
  private readonly banner: HTMLElement;
  private readonly jumpGauge: HTMLElement;
  private readonly gaugeFillCircle: SVGCircleElement;
  private readonly hintsBar: HTMLElement;
  private readonly tuningPanel: HTMLElement;
  private readonly closeTuneBtn: HTMLButtonElement;
  private readonly tuningControls: HTMLElement;
  private readonly resetTuningBtn: HTMLButtonElement;
  private readonly restartCourseBtn: HTMLButtonElement;
  private readonly victoryOverlay: HTMLElement;
  private readonly victoryStats: HTMLElement;
  private readonly playAgainBtn: HTMLButtonElement;

  private readonly sliders = new Map<keyof PhysicsConfig, SliderBinding>();

  private touchMode = false;
  private tuningOpen = false;
  private bannerTimeoutId: number | null = null;
  private currentBannerVariant: BannerVariant = 'info';

  // Cached HUD text to avoid redundant DOM writes at 60+ fps
  private lastSection = '';
  private lastTimer = '';
  private lastFalls = -1;
  private lastWedgesKey = '';
  private lastHintsFaded: boolean | null = null;

  constructor(initialConfig: PhysicsConfig, callbacks: UICallbacks) {
    this.callbacks = callbacks;

    this.titleOverlay = requireElement<HTMLElement>('title-overlay');
    this.controlsGrid =
      document.getElementById('controls-grid') ??
      this.titleOverlay.querySelector<HTMLElement>('.controls-grid');
    this.titleShortcutsHint = document.getElementById('title-shortcuts-hint');
    this.playBtn = requireElement<HTMLButtonElement>('play-btn');
    this.hud = requireElement<HTMLElement>('hud');
    this.sectionPill = requireElement<HTMLElement>('section-pill');
    this.timerPill = requireElement<HTMLElement>('timer-pill');
    this.fallsPill = requireElement<HTMLElement>('falls-pill');
    this.wedgesPill = document.getElementById('wedges-pill');
    this.muteBtn = requireElement<HTMLButtonElement>('mute-btn');
    this.resetBtn = requireElement<HTMLButtonElement>('reset-btn');
    this.tuneBtn = requireElement<HTMLButtonElement>('tune-btn');
    this.banner = requireElement<HTMLElement>('banner');
    this.jumpGauge = requireElement<HTMLElement>('jump-gauge');
    this.gaugeFillCircle = requireElement<SVGCircleElement>('gauge-fill-circle');
    this.hintsBar = requireElement<HTMLElement>('hints-bar');
    this.tuningPanel = requireElement<HTMLElement>('tuning-panel');
    this.closeTuneBtn = requireElement<HTMLButtonElement>('close-tune-btn');
    this.tuningControls = requireElement<HTMLElement>('tuning-controls');
    this.resetTuningBtn = requireElement<HTMLButtonElement>('reset-tuning-btn');
    this.restartCourseBtn = requireElement<HTMLButtonElement>('restart-course-btn');
    this.victoryOverlay = requireElement<HTMLElement>('victory-overlay');
    this.victoryStats = requireElement<HTMLElement>('victory-stats');
    this.playAgainBtn = requireElement<HTMLButtonElement>('play-again-btn');

    this.buildTuningSliders(initialConfig);
    this.bindEvents();
  }

  public showTitle(): void {
    this.titleOverlay.classList.remove('hidden');
    this.hud.classList.add('hidden');
    this.victoryOverlay.classList.add('hidden');
    this.jumpGauge.classList.add('hidden');
    this.hideBannerImmediate();
    if (this.tuningOpen) {
      this.toggleTuningPanel(false);
    }
  }

  public showPlaying(): void {
    this.titleOverlay.classList.add('hidden');
    this.victoryOverlay.classList.add('hidden');
    this.hud.classList.remove('hidden');
    this.hintsBar.classList.toggle('hidden', this.touchMode);
  }

  public setTouchMode(enabled: boolean): void {
    this.touchMode = enabled;
    this.hintsBar.classList.toggle('hidden', enabled);
    if (enabled) {
      this.lastHintsFaded = null;
    }
    this.renderControlsGuide(enabled);
    this.renderTitleShortcutsHint(enabled);
  }

  public showVictory(
    elapsedSec: number,
    wipeouts: number,
    wedgesCollected: number,
    totalWedges: number,
  ): void {
    this.titleOverlay.classList.add('hidden');
    this.hud.classList.add('hidden');
    this.jumpGauge.classList.add('hidden');
    this.hideBannerImmediate();
    if (this.tuningOpen) {
      this.toggleTuningPanel(false);
    }

    const formattedTime = formatTime(elapsedSec);
    const wipeoutLabel = wipeouts === 1 ? '1 wipeout' : `${wipeouts} wipeouts`;
    const wedgeSegment =
      totalWedges > 0 ? ` • 🧀 ${wedgesCollected}/${totalWedges} cheese wedges` : '';
    this.victoryStats.textContent = `Finished in ${formattedTime} with ${wipeoutLabel}${wedgeSegment}.`;

    this.victoryOverlay.classList.remove('hidden');
  }

  public updateHud(snapshot: HudSnapshot): void {
    if (snapshot.sectionName !== this.lastSection) {
      this.lastSection = snapshot.sectionName;
      this.sectionPill.textContent = snapshot.sectionName;
    }

    const formattedTime = formatTime(snapshot.elapsedSec);
    if (formattedTime !== this.lastTimer) {
      this.lastTimer = formattedTime;
      this.timerPill.textContent = formattedTime;
    }

    if (snapshot.wipeouts !== this.lastFalls) {
      this.lastFalls = snapshot.wipeouts;
      this.fallsPill.textContent = `Wipeouts: ${snapshot.wipeouts}`;
    }

    if (this.wedgesPill) {
      const wedgesKey = `${snapshot.wedgesCollected}/${snapshot.totalWedges}`;
      if (wedgesKey !== this.lastWedgesKey) {
        this.lastWedgesKey = wedgesKey;
        this.wedgesPill.textContent = `🧀 ${wedgesKey}`;
      }
    }

    // Radial jump charge gauge
    const charge = clamp(snapshot.chargeRatio, 0, 1);
    if (charge > 0.02 && snapshot.jumpGaugeScreenPos.visible) {
      this.jumpGauge.classList.remove('hidden');
      const pad = 38;
      const clampedX = clamp(snapshot.jumpGaugeScreenPos.x, pad, Math.max(pad, window.innerWidth - pad));
      const clampedY = clamp(snapshot.jumpGaugeScreenPos.y, pad, Math.max(pad, window.innerHeight - pad));
      this.jumpGauge.style.left = `${clampedX.toFixed(1)}px`;
      this.jumpGauge.style.top = `${clampedY.toFixed(1)}px`;

      const dashOffset = GAUGE_CIRCUMFERENCE * (1 - charge);
      this.gaugeFillCircle.style.strokeDashoffset = dashOffset.toFixed(2);
      this.gaugeFillCircle.style.stroke = getChargeGaugeColor(charge);
    } else {
      this.jumpGauge.classList.add('hidden');
    }

    // Gently fade bottom hints bar while rolling fast, restore when slow/stopped
    if (this.touchMode) {
      if (!this.hintsBar.classList.contains('hidden')) {
        this.hintsBar.classList.add('hidden');
      }
    } else {
      const shouldFade = snapshot.speed > 2.5;
      if (shouldFade !== this.lastHintsFaded) {
        this.lastHintsFaded = shouldFade;
        this.hintsBar.classList.toggle('opacity-25', shouldFade);
        this.hintsBar.classList.toggle('opacity-95', !shouldFade);
      }
    }
  }

  public showBanner(
    text: string,
    variant: BannerVariant = 'info',
    durationMs = 2200,
  ): void {
    if (this.bannerTimeoutId !== null) {
      window.clearTimeout(this.bannerTimeoutId);
      this.bannerTimeoutId = null;
    }

    // Swap Tailwind variant accent classes cleanly
    this.banner.classList.remove(...BANNER_VARIANT_CLASSES[this.currentBannerVariant]);
    this.banner.classList.remove('border-amber-300/45', 'bg-slate-950/82', 'text-amber-200');
    this.banner.classList.add(...BANNER_VARIANT_CLASSES[variant]);
    this.currentBannerVariant = variant;

    this.banner.textContent = text;
    this.banner.classList.remove('hidden');

    // Retrigger banner-pop keyframe cleanly if called back-to-back
    this.banner.style.animation = 'none';
    void this.banner.offsetWidth;
    this.banner.style.animation = '';

    if (durationMs > 0) {
      this.bannerTimeoutId = window.setTimeout(() => {
        this.banner.classList.add('hidden');
        this.bannerTimeoutId = null;
      }, durationMs);
    }
  }

  public setMuted(muted: boolean): void {
    this.muteBtn.textContent = muted ? '🔇' : '🔊';
    this.muteBtn.setAttribute('aria-pressed', String(muted));
    this.muteBtn.title = muted ? 'Unmute Audio (M)' : 'Mute Audio (M)';
  }

  public toggleTuningPanel(forceOpen?: boolean): boolean {
    const nextOpen = forceOpen !== undefined ? forceOpen : !this.tuningOpen;
    const changed = nextOpen !== this.tuningOpen;
    this.tuningOpen = nextOpen;

    this.tuningPanel.classList.toggle('hidden', !this.tuningOpen);
    this.tuneBtn.classList.toggle('border-amber-300/80', this.tuningOpen);
    this.tuneBtn.classList.toggle('bg-amber-400/25', this.tuningOpen);
    this.tuneBtn.setAttribute('aria-expanded', String(this.tuningOpen));

    if (changed) {
      this.callbacks.onTuningToggle?.(this.tuningOpen);
    }

    return this.tuningOpen;
  }

  public isTuningOpen(): boolean {
    return this.tuningOpen;
  }

  public syncSliders(config: PhysicsConfig): void {
    for (const [key, binding] of this.sliders.entries()) {
      const value = config[key];
      binding.input.value = String(value);
      binding.readout.textContent = formatSliderValue(value, binding.spec);
    }
  }

  private hideBannerImmediate(): void {
    if (this.bannerTimeoutId !== null) {
      window.clearTimeout(this.bannerTimeoutId);
      this.bannerTimeoutId = null;
    }
    this.banner.classList.add('hidden');
  }

  private renderControlsGuide(touchMode: boolean): void {
    if (!this.controlsGrid) return;
    this.controlsGrid.textContent = '';

    const items: Array<{ keys: readonly string[]; desc: string }> = touchMode
      ? [
          { keys: ['Left Stick'], desc: 'Roll / Reverse / Steer' },
          { keys: ['Hold HOP'], desc: 'Charge & Jump' },
          { keys: ['Drag Screen'], desc: 'Aim Camera' },
          { keys: ['Pinch'], desc: 'Zoom' },
        ]
      : [
          { keys: ['Mouse'], desc: 'Aim Camera & Direction' },
          { keys: ['W', 'S'], desc: 'Roll Forward / Reverse' },
          { keys: ['A', 'D'], desc: "Steer (Don't Tip!)" },
          { keys: ['Space'], desc: 'Hold & Release to Hop' },
        ];

    for (const item of items) {
      const row = document.createElement('div');
      row.className = 'flex items-center gap-2';

      if (item.keys.length === 1) {
        const kbd = document.createElement('kbd');
        kbd.className = 'kbd-badge shrink-0';
        kbd.textContent = item.keys[0];
        row.append(kbd);
      } else {
        const keyGroup = document.createElement('span');
        keyGroup.className = 'flex shrink-0 items-center gap-1';
        for (const label of item.keys) {
          const kbd = document.createElement('kbd');
          kbd.className = 'kbd-badge';
          kbd.textContent = label;
          keyGroup.append(kbd);
        }
        row.append(keyGroup);
      }

      const desc = document.createElement('span');
      desc.textContent = item.desc;
      row.append(desc);

      this.controlsGrid.append(row);
    }
  }

  private renderTitleShortcutsHint(touchMode: boolean): void {
    if (!this.titleShortcutsHint) return;
    this.titleShortcutsHint.textContent = '';

    if (touchMode) {
      this.titleShortcutsHint.textContent =
        'Tap ⚙ Tune for live physics tuning • ↺ respawn • 🔊 mute';
      return;
    }

    const makeKbd = (key: string): HTMLElement => {
      const kbd = document.createElement('kbd');
      kbd.className = 'kbd-badge kbd-sm';
      kbd.textContent = key;
      return kbd;
    };

    this.titleShortcutsHint.append(
      document.createTextNode('Press '),
      makeKbd('T'),
      document.createTextNode(' anytime for live physics tuning • '),
      makeKbd('R'),
      document.createTextNode(' respawn • '),
      makeKbd('M'),
      document.createTextNode(' mute'),
    );
  }

  private buildTuningSliders(initialConfig: PhysicsConfig): void {
    this.tuningControls.textContent = '';

    for (const spec of TUNING_SLIDERS) {
      const row = document.createElement('div');
      row.className =
        'rounded-xl border border-white/8 bg-white/4 px-3 py-2 transition hover:border-amber-300/25 hover:bg-white/6';

      const header = document.createElement('div');
      header.className = 'mb-1.5 flex items-center justify-between gap-2';

      const label = document.createElement('label');
      const inputId = `slider-${spec.key}`;
      label.htmlFor = inputId;
      label.className = 'text-[11px] font-semibold tracking-wide text-amber-100/90';
      label.textContent = spec.label;

      const readout = document.createElement('span');
      readout.className =
        'rounded-md bg-slate-900/80 px-1.5 py-0.5 font-mono text-[11px] font-bold text-amber-300 tabular-nums';
      readout.textContent = formatSliderValue(initialConfig[spec.key], spec);

      header.append(label, readout);

      const input = document.createElement('input');
      input.id = inputId;
      input.type = 'range';
      input.min = String(spec.min);
      input.max = String(spec.max);
      input.step = String(spec.step);
      input.value = String(initialConfig[spec.key]);
      input.className = 'block w-full accent-amber-400';

      input.addEventListener('input', () => {
        const numericValue = Number(input.value);
        readout.textContent = formatSliderValue(numericValue, spec);
        this.callbacks.onConfigChange(spec.key, numericValue);
      });

      row.append(header, input);
      this.tuningControls.append(row);

      this.sliders.set(spec.key, { spec, input, readout });
    }
  }

  private bindEvents(): void {
    this.playBtn.addEventListener('click', () => {
      this.playBtn.blur();
      this.callbacks.onPlay();
    });

    this.playAgainBtn.addEventListener('click', () => {
      this.playAgainBtn.blur();
      this.callbacks.onRestartCourse();
    });

    this.muteBtn.addEventListener('click', () => {
      this.muteBtn.blur();
      this.callbacks.onToggleMute();
    });

    this.resetBtn.addEventListener('click', () => {
      this.resetBtn.blur();
      this.callbacks.onRespawn();
    });

    this.tuneBtn.addEventListener('click', () => {
      this.tuneBtn.blur();
      this.toggleTuningPanel();
    });

    this.closeTuneBtn.addEventListener('click', () => {
      this.closeTuneBtn.blur();
      this.toggleTuningPanel(false);
    });

    this.resetTuningBtn.addEventListener('click', () => {
      this.resetTuningBtn.blur();
      this.callbacks.onResetConfig();
    });

    this.restartCourseBtn.addEventListener('click', () => {
      this.restartCourseBtn.blur();
      this.callbacks.onRestartCourse();
    });
  }
}
