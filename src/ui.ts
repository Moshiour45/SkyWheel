import {
  COSMETIC_CATALOG,
  ensureActiveMissions,
  getCosmeticProgressLabel,
  getDailySeedInfo,
  getMouseRankInfo,
  isCosmeticUnlocked,
  MOUSE_RANKS,
  sanitizeNickname,
} from './progression.ts';
import {
  TUNING_SLIDERS,
  type CheeseSkinId,
  type CosmeticItemSpec,
  type CosmeticLoadout,
  type GameMode,
  type GameOverStats,
  type HatId,
  type HudSnapshot,
  type LeaderboardEntry,
  type LeaderboardScope,
  type MissionItem,
  type MouseRankInfo,
  type PhysicsConfig,
  type PlayerProfile,
  type ScarfId,
  type ScorePopupVariant,
  type SkyBiomeId,
  type TuningSliderSpec,
  type WeatherEventKind,
} from './types.ts';

export interface UICallbacks {
  onPlay: () => void;
  onRestartRun: () => void;
  onToggleMute: () => void;
  onToggleMusic: () => void;
  onConfigChange: (key: keyof PhysicsConfig, value: number) => void;
  onResetConfig: () => void;
  onTuningToggle?: (isOpen: boolean) => void;
  onModeChange: (mode: GameMode) => void;
  onSelectCosmetic: (loadout: CosmeticLoadout) => void;
  onNicknameChange: (tag: string) => void;
  onShareScore: (stats: GameOverStats) => Promise<boolean>;
  onRequestLeaderboard: (scope: LeaderboardScope) => Promise<LeaderboardEntry[]>;
}

export type BannerVariant =
  | 'checkpoint'
  | 'wipeout'
  | 'info'
  | 'tier'
  | 'strike'
  | 'biome'
  | 'umbrella'
  | 'trick'
  | 'weather'
  | 'landmark'
  | 'mission';

interface SliderBinding {
  spec: TuningSliderSpec;
  input: HTMLInputElement;
  readout: HTMLSpanElement;
}

const GAUGE_CIRCUMFERENCE = 150.8;
const MAX_CONCURRENT_POPUPS = 10;
const SCORE_POPUP_DURATION_MS = 950;

const BIOME_ICONS: Record<SkyBiomeId, string> = {
  morning: '☀️',
  sunset: '🌅',
  twilight: '🌆',
  aurora: '🌌',
};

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
  tier: [
    'border-yellow-300/75',
    'bg-amber-950/90',
    'text-yellow-200',
    'shadow-[0_14px_42px_rgba(250,204,21,0.42)]',
  ],
  strike: [
    'border-yellow-200/90',
    'bg-gradient-to-r',
    'from-amber-900/95',
    'via-orange-900/95',
    'to-amber-900/95',
    'text-yellow-100',
    'shadow-[0_14px_48px_rgba(250,204,21,0.55)]',
  ],
  biome: [
    'border-cyan-300/75',
    'bg-indigo-950/90',
    'text-cyan-100',
    'shadow-[0_14px_44px_rgba(56,189,248,0.42)]',
  ],
  umbrella: [
    'border-sky-300/85',
    'bg-gradient-to-r',
    'from-sky-900/95',
    'via-cyan-900/95',
    'to-sky-900/95',
    'text-sky-100',
    'shadow-[0_14px_46px_rgba(56,189,248,0.52)]',
  ],
  trick: [
    'border-cyan-200/85',
    'bg-gradient-to-r',
    'from-cyan-900/95',
    'via-amber-900/95',
    'to-cyan-900/95',
    'text-yellow-100',
    'shadow-[0_14px_48px_rgba(34,211,238,0.52)]',
  ],
  weather: [
    'border-amber-200/80',
    'bg-gradient-to-r',
    'from-indigo-950/95',
    'via-sky-900/95',
    'to-amber-900/95',
    'text-amber-100',
    'shadow-[0_14px_44px_rgba(250,204,21,0.42)]',
  ],
  landmark: [
    'border-fuchsia-300/85',
    'bg-gradient-to-r',
    'from-fuchsia-950/95',
    'via-amber-900/95',
    'to-rose-950/95',
    'text-amber-100',
    'shadow-[0_14px_48px_rgba(232,121,249,0.5)]',
  ],
  mission: [
    'border-emerald-300/85',
    'bg-gradient-to-r',
    'from-emerald-950/95',
    'via-teal-900/95',
    'to-amber-950/95',
    'text-emerald-100',
    'shadow-[0_14px_46px_rgba(16,185,129,0.5)]',
  ],
};

const GAMEOVER_BADGE_CLASSES = {
  default: ['border-rose-400/45', 'bg-rose-500/20', 'text-rose-200'],
  newBest: ['border-amber-300/65', 'bg-amber-400/25', 'text-amber-200'],
} as const;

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

function formatInt(value: number): string {
  return Math.max(0, Math.round(value)).toLocaleString('en-US');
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
  private readonly modeClassicBtn: HTMLButtonElement;
  private readonly modeDailyBtn: HTMLButtonElement;
  private readonly modeDailyLabel: HTMLElement;
  private readonly titleBestScore: HTMLElement | null;
  private readonly titleRankBadge: HTMLElement | null;
  private readonly titleMissions: HTMLElement | null;
  private readonly controlsGrid: HTMLElement | null;
  private readonly titleShortcutsHint: HTMLElement | null;
  private readonly playBtn: HTMLButtonElement;
  private readonly titleWardrobeBtn: HTMLButtonElement;
  private readonly titleLeaderboardBtn: HTMLButtonElement;

  private readonly hud: HTMLElement;
  private readonly scorePill: HTMLElement;
  private readonly streakPill: HTMLElement;
  private readonly bestPill: HTMLElement;
  private readonly zonePill: HTMLElement;
  private readonly wedgesPill: HTMLElement;
  private readonly tumblesPill: HTMLElement;
  private readonly timerPill: HTMLElement;
  private readonly powerupUmbrellaPill: HTMLElement;
  private readonly powerupMagnetPill: HTMLElement;
  private readonly powerupMegaPill: HTMLElement;
  private readonly weatherPill: HTMLElement;
  private readonly musicBtn: HTMLButtonElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly resetBtn: HTMLButtonElement;
  private readonly tuneBtn: HTMLButtonElement;
  private readonly scorePopups: HTMLElement;
  private readonly banner: HTMLElement;
  private readonly jumpGauge: HTMLElement;
  private readonly gaugeFillCircle: SVGCircleElement;
  private readonly hintsBar: HTMLElement;

  private readonly tuningPanel: HTMLElement;
  private readonly closeTuneBtn: HTMLButtonElement;
  private readonly tuningControls: HTMLElement;
  private readonly resetTuningBtn: HTMLButtonElement;
  private readonly restartCourseBtn: HTMLButtonElement;

  private readonly gameoverOverlay: HTMLElement;
  private readonly gameoverBadge: HTMLElement;
  private readonly gameoverTitle: HTMLElement;
  private readonly goModeTag: HTMLElement;
  private readonly goRankupBanner: HTMLElement | null;
  private readonly goRankBadge: HTMLElement | null;
  private readonly goMissions: HTMLElement | null;
  private readonly goUnlocks: HTMLElement;
  private readonly goUnlocksList: HTMLElement;
  private readonly goScore: HTMLElement;
  private readonly goBest: HTMLElement;
  private readonly goDistance: HTMLElement;
  private readonly goSteps: HTMLElement;
  private readonly goWedges: HTMLElement;
  private readonly goStrikes: HTMLElement;
  private readonly goCloseCalls: HTMLElement;
  private readonly goTricks: HTMLElement | null;
  private readonly goHoopsSaves: HTMLElement | null;
  private readonly goTumbles: HTMLElement;
  private readonly goTime: HTMLElement;
  private readonly goZone: HTMLElement;
  private readonly playAgainBtn: HTMLButtonElement;
  private readonly shareScoreBtn: HTMLButtonElement;
  private readonly goWardrobeBtn: HTMLButtonElement;
  private readonly goLeaderboardBtn: HTMLButtonElement;

  private readonly wardrobeOverlay: HTMLElement;
  private readonly closeWardrobeBtn: HTMLButtonElement;
  private readonly wardrobeStatsSummary: HTMLElement;
  private readonly wardrobeCheeseGrid: HTMLElement;
  private readonly wardrobeHatGrid: HTMLElement;
  private readonly wardrobeScarfGrid: HTMLElement;

  private readonly leaderboardOverlay: HTMLElement;
  private readonly closeLeaderboardBtn: HTMLButtonElement;
  private readonly lbTabDaily: HTMLButtonElement;
  private readonly lbTabAllTime: HTMLButtonElement;
  private readonly lbDailySubtitle: HTMLElement;
  private readonly lbNicknameInput: HTMLInputElement;
  private readonly lbNicknameSaveBtn: HTMLButtonElement;
  private readonly lbList: HTMLElement;

  private readonly sliders = new Map<keyof PhysicsConfig, SliderBinding>();
  private readonly popupTimers = new Map<HTMLElement, number>();

  private touchMode = false;
  private tuningOpen = false;
  private bannerTimeoutId: number | null = null;
  private shareResetTimerId: number | null = null;
  private currentBannerVariant: BannerVariant = 'info';
  private popupSequence = 0;

  private profile: PlayerProfile | null = null;
  private currentMode: GameMode = 'classic';
  private dailyLabel = 'Daily #1';
  private activeLbScope: LeaderboardScope = 'daily';
  private lbRequestNonce = 0;
  private lastGameOverStats: GameOverStats | null = null;

  // Cached HUD strings to avoid redundant DOM writes at 60+ fps
  private lastScoreText = '';
  private lastStreakText = '';
  private lastStreakVisible: boolean | null = null;
  private lastFeverActive: boolean | null = null;
  private lastBestText = '';
  private lastZoneText = '';
  private lastWedgesText = '';
  private lastTumblesText = '';
  private lastTimerText = '';
  private lastUmbrellaVisible: boolean | null = null;
  private lastMagnetText = '';
  private lastMagnetVisible: boolean | null = null;
  private lastMegaText = '';
  private lastMegaVisible: boolean | null = null;
  private lastWeatherKind: WeatherEventKind | null = null;
  private lastHintsFaded: boolean | null = null;
  private lastGaugeVisible: boolean | null = null;

  constructor(initialConfig: PhysicsConfig, callbacks: UICallbacks) {
    this.callbacks = callbacks;

    this.titleOverlay = requireElement<HTMLElement>('title-overlay');
    this.modeClassicBtn = requireElement<HTMLButtonElement>('mode-classic-btn');
    this.modeDailyBtn = requireElement<HTMLButtonElement>('mode-daily-btn');
    this.modeDailyLabel = requireElement<HTMLElement>('mode-daily-label');
    this.titleBestScore = document.getElementById('title-best-score');
    this.titleRankBadge = document.getElementById('title-rank-badge');
    this.titleMissions = document.getElementById('title-missions');
    this.controlsGrid =
      document.getElementById('controls-grid') ??
      this.titleOverlay.querySelector<HTMLElement>('.controls-grid');
    this.titleShortcutsHint = document.getElementById('title-shortcuts-hint');
    this.playBtn = requireElement<HTMLButtonElement>('play-btn');
    this.titleWardrobeBtn = requireElement<HTMLButtonElement>('title-wardrobe-btn');
    this.titleLeaderboardBtn = requireElement<HTMLButtonElement>('title-leaderboard-btn');

    this.hud = requireElement<HTMLElement>('hud');
    this.scorePill = requireElement<HTMLElement>('score-pill');
    this.streakPill = requireElement<HTMLElement>('streak-pill');
    this.bestPill = requireElement<HTMLElement>('best-pill');
    this.zonePill = requireElement<HTMLElement>('zone-pill');
    this.wedgesPill = requireElement<HTMLElement>('wedges-pill');
    this.tumblesPill = requireElement<HTMLElement>('tumbles-pill');
    this.timerPill = requireElement<HTMLElement>('timer-pill');
    this.powerupUmbrellaPill = requireElement<HTMLElement>('powerup-umbrella');
    this.powerupMagnetPill = requireElement<HTMLElement>('powerup-magnet');
    this.powerupMegaPill = requireElement<HTMLElement>('powerup-mega');
    this.weatherPill = requireElement<HTMLElement>('weather-pill');
    this.musicBtn = requireElement<HTMLButtonElement>('music-btn');
    this.muteBtn = requireElement<HTMLButtonElement>('mute-btn');
    this.resetBtn = requireElement<HTMLButtonElement>('reset-btn');
    this.tuneBtn = requireElement<HTMLButtonElement>('tune-btn');
    this.scorePopups = requireElement<HTMLElement>('score-popups');
    this.banner = requireElement<HTMLElement>('banner');
    this.jumpGauge = requireElement<HTMLElement>('jump-gauge');
    this.gaugeFillCircle = requireElement<SVGCircleElement>('gauge-fill-circle');
    this.hintsBar = requireElement<HTMLElement>('hints-bar');

    this.tuningPanel = requireElement<HTMLElement>('tuning-panel');
    this.closeTuneBtn = requireElement<HTMLButtonElement>('close-tune-btn');
    this.tuningControls = requireElement<HTMLElement>('tuning-controls');
    this.resetTuningBtn = requireElement<HTMLButtonElement>('reset-tuning-btn');
    this.restartCourseBtn = requireElement<HTMLButtonElement>('restart-course-btn');

    this.gameoverOverlay = requireElement<HTMLElement>('gameover-overlay');
    this.gameoverBadge = requireElement<HTMLElement>('gameover-badge');
    this.gameoverTitle = requireElement<HTMLElement>('gameover-title');
    this.goModeTag = requireElement<HTMLElement>('go-mode-tag');
    this.goRankupBanner = document.getElementById('go-rankup-banner');
    this.goRankBadge = document.getElementById('go-rank-badge');
    this.goMissions = document.getElementById('go-missions');
    this.goUnlocks = requireElement<HTMLElement>('go-unlocks');
    this.goUnlocksList = requireElement<HTMLElement>('go-unlocks-list');
    this.goScore = requireElement<HTMLElement>('go-score');
    this.goBest = requireElement<HTMLElement>('go-best');
    this.goDistance = requireElement<HTMLElement>('go-distance');
    this.goSteps = requireElement<HTMLElement>('go-steps');
    this.goWedges = requireElement<HTMLElement>('go-wedges');
    this.goStrikes = requireElement<HTMLElement>('go-strikes');
    this.goCloseCalls = requireElement<HTMLElement>('go-closecalls');
    this.goTricks = document.getElementById('go-tricks');
    this.goHoopsSaves = document.getElementById('go-hoops-saves');
    this.goTumbles = requireElement<HTMLElement>('go-tumbles');
    this.goTime = requireElement<HTMLElement>('go-time');
    this.goZone = requireElement<HTMLElement>('go-zone');
    this.playAgainBtn = requireElement<HTMLButtonElement>('play-again-btn');
    this.shareScoreBtn = requireElement<HTMLButtonElement>('share-score-btn');
    this.goWardrobeBtn = requireElement<HTMLButtonElement>('go-wardrobe-btn');
    this.goLeaderboardBtn = requireElement<HTMLButtonElement>('go-leaderboard-btn');

    this.wardrobeOverlay = requireElement<HTMLElement>('wardrobe-overlay');
    this.closeWardrobeBtn = requireElement<HTMLButtonElement>('close-wardrobe-btn');
    this.wardrobeStatsSummary = requireElement<HTMLElement>('wardrobe-stats-summary');
    this.wardrobeCheeseGrid = requireElement<HTMLElement>('wardrobe-cheese-grid');
    this.wardrobeHatGrid = requireElement<HTMLElement>('wardrobe-hat-grid');
    this.wardrobeScarfGrid = requireElement<HTMLElement>('wardrobe-scarf-grid');

    this.leaderboardOverlay = requireElement<HTMLElement>('leaderboard-overlay');
    this.closeLeaderboardBtn = requireElement<HTMLButtonElement>('close-leaderboard-btn');
    this.lbTabDaily = requireElement<HTMLButtonElement>('lb-tab-daily');
    this.lbTabAllTime = requireElement<HTMLButtonElement>('lb-tab-alltime');
    this.lbDailySubtitle = requireElement<HTMLElement>('lb-daily-subtitle');
    this.lbNicknameInput = requireElement<HTMLInputElement>('lb-nickname-input');
    this.lbNicknameSaveBtn = requireElement<HTMLButtonElement>('lb-nickname-save-btn');
    this.lbList = requireElement<HTMLElement>('lb-list');

    this.buildTuningSliders(initialConfig);
    this.bindEvents();
  }

  public showTitle(profile: PlayerProfile, mode: GameMode, dailyLabel: string): void {
    this.profile = profile;
    this.currentMode = mode;
    this.dailyLabel = dailyLabel;

    this.closeModals();
    this.titleOverlay.classList.remove('hidden');
    this.hud.classList.add('hidden');
    this.gameoverOverlay.classList.add('hidden');
    this.jumpGauge.classList.add('hidden');
    this.lastGaugeVisible = false;
    this.hideBannerImmediate();
    this.clearScorePopups();
    if (this.tuningOpen) {
      this.toggleTuningPanel(false);
    }

    this.setMode(mode, dailyLabel);
    this.syncProfile(profile);
  }

  public showPlaying(): void {
    this.closeModals();
    this.titleOverlay.classList.add('hidden');
    this.gameoverOverlay.classList.add('hidden');
    this.hud.classList.remove('hidden');
    this.hintsBar.classList.toggle('hidden', this.touchMode);
  }

  public showGameOver(stats: GameOverStats): void {
    this.lastGameOverStats = stats;
    this.closeModals();
    this.titleOverlay.classList.add('hidden');
    this.hud.classList.add('hidden');
    this.jumpGauge.classList.add('hidden');
    this.lastGaugeVisible = false;
    this.hideBannerImmediate();
    this.clearScorePopups();
    if (this.tuningOpen) {
      this.toggleTuningPanel(false);
    }

    this.gameoverBadge.classList.remove(
      ...GAMEOVER_BADGE_CLASSES.default,
      ...GAMEOVER_BADGE_CLASSES.newBest,
    );
    if (stats.isNewBest) {
      this.gameoverBadge.classList.add(...GAMEOVER_BADGE_CLASSES.newBest);
      this.gameoverBadge.textContent = 'NEW HIGH SCORE!';
      this.gameoverTitle.textContent = 'New Best Run!';
    } else {
      this.gameoverBadge.classList.add(...GAMEOVER_BADGE_CLASSES.default);
      this.gameoverBadge.textContent = 'FELL FROM THE SKY';
      this.gameoverTitle.textContent = 'Game Over!';
    }

    this.goModeTag.textContent =
      stats.mode === 'daily'
        ? `📅 ${stats.dailyLabel || this.dailyLabel}`
        : '☀️ Classic Skyway';

    // Mouse Rank badge & Rank-Up celebration banner
    if (this.goRankBadge && stats.rankInfo) {
      this.renderRankBadge(this.goRankBadge, stats.rankInfo);
    }
    if (this.goRankupBanner) {
      if (stats.rankedUp && stats.rankInfo) {
        this.goRankupBanner.textContent = `🎖️ RANK UP! Rank ${stats.rankInfo.rank} • ${stats.rankInfo.title} (+${stats.rankInfo.scoreBonusPct}% Score Bonus!)`;
        this.goRankupBanner.classList.remove('hidden');
      } else {
        this.goRankupBanner.classList.add('hidden');
      }
    }

    // Newly Unlocked golden callout
    this.goUnlocksList.textContent = '';
    if (stats.newlyUnlocked && stats.newlyUnlocked.length > 0) {
      for (const label of stats.newlyUnlocked) {
        const chip = document.createElement('span');
        chip.className =
          'rounded-full border border-yellow-300/65 bg-yellow-400/20 px-2.5 py-0.5 text-[11px] font-extrabold text-yellow-100';
        chip.textContent = label;
        this.goUnlocksList.append(chip);
      }
      this.goUnlocks.classList.remove('hidden');
    } else {
      this.goUnlocks.classList.add('hidden');
    }

    this.goScore.textContent = formatInt(stats.score);
    this.goBest.textContent = formatInt(stats.bestScore);
    this.goDistance.textContent = `${formatInt(stats.distanceMeters)}m`;
    this.goSteps.textContent = formatInt(stats.stepsCleared);
    this.goWedges.textContent = formatInt(stats.wedgesCollected);
    this.goStrikes.textContent = formatInt(stats.strikes);
    this.goCloseCalls.textContent = formatInt(stats.closeCalls);
    if (this.goTricks) {
      this.goTricks.textContent = formatInt(stats.tricksLanded);
    }
    if (this.goHoopsSaves) {
      this.goHoopsSaves.textContent = `🎪 ${formatInt(stats.hoopsCleared)} • ☂️ ${formatInt(stats.umbrellaSaves)}`;
    }
    this.goTumbles.textContent = formatInt(stats.tumbles);
    this.goTime.textContent = formatTime(stats.elapsedSec);

    const tierTag = stats.tier > 0 ? ` (T${stats.tier})` : '';
    const biomeSegment = stats.biomeName ? ` • ${stats.biomeName}` : '';
    this.goZone.textContent = `${stats.zoneName}${tierTag}${biomeSegment}`;

    if (this.goMissions && this.profile) {
      this.renderMissionsList(this.goMissions, ensureActiveMissions(this.profile));
    }

    this.resetShareButtonLabel();
    this.gameoverOverlay.classList.remove('hidden');
  }

  public updateHud(snapshot: HudSnapshot): void {
    const scoreText = `⭐ ${formatInt(snapshot.score)}`;
    if (scoreText !== this.lastScoreText) {
      this.lastScoreText = scoreText;
      this.scorePill.textContent = scoreText;
    }

    const showStreak = snapshot.streakMultiplier > 1.001 || snapshot.feverActive;
    if (showStreak !== this.lastStreakVisible) {
      this.lastStreakVisible = showStreak;
      this.streakPill.classList.toggle('hidden', !showStreak);
    }
    if (snapshot.feverActive !== this.lastFeverActive) {
      this.lastFeverActive = snapshot.feverActive;
      this.streakPill.classList.toggle('fever-active', snapshot.feverActive);
    }
    if (showStreak) {
      const streakText = snapshot.feverActive
        ? `⚡ FEVER ${snapshot.streakMultiplier.toFixed(1)}x`
        : `🔥 ${snapshot.streakMultiplier.toFixed(1)}x`;
      if (streakText !== this.lastStreakText) {
        this.lastStreakText = streakText;
        this.streakPill.textContent = streakText;
      }
    }

    const bestText = `🏆 ${formatInt(snapshot.bestScore)}`;
    if (bestText !== this.lastBestText) {
      this.lastBestText = bestText;
      this.bestPill.textContent = bestText;
    }

    const distMeters = Math.max(0, Math.floor(snapshot.distanceMeters));
    const biomeIcon = BIOME_ICONS[snapshot.biomeId] ?? '☀️';
    const modePrefix = snapshot.mode === 'daily' ? `${snapshot.dailyLabel} • ` : '';
    const zoneText = `${modePrefix}${biomeIcon} ${snapshot.biomeName} • ${snapshot.zoneName} • ${formatInt(distMeters)}m`;
    if (zoneText !== this.lastZoneText) {
      this.lastZoneText = zoneText;
      this.zonePill.textContent = zoneText;
    }

    const wedgesText = `🧀 ${formatInt(snapshot.wedgesCollected)}`;
    if (wedgesText !== this.lastWedgesText) {
      this.lastWedgesText = wedgesText;
      this.wedgesPill.textContent = wedgesText;
    }

    const tumblesText = `💫 ${formatInt(snapshot.tumbles)}`;
    if (tumblesText !== this.lastTumblesText) {
      this.lastTumblesText = tumblesText;
      this.tumblesPill.textContent = tumblesText;
    }

    const timerText = formatTime(snapshot.elapsedSec);
    if (timerText !== this.lastTimerText) {
      this.lastTimerText = timerText;
      this.timerPill.textContent = timerText;
    }

    // Power-Up Status Pills (each hidden unless active)
    const showUmbrella = Boolean(snapshot.hasUmbrella);
    if (showUmbrella !== this.lastUmbrellaVisible) {
      this.lastUmbrellaVisible = showUmbrella;
      this.powerupUmbrellaPill.classList.toggle('hidden', !showUmbrella);
    }

    const showMagnet = snapshot.magnetRemaining > 0.05;
    if (showMagnet !== this.lastMagnetVisible) {
      this.lastMagnetVisible = showMagnet;
      this.powerupMagnetPill.classList.toggle('hidden', !showMagnet);
    }
    if (showMagnet) {
      const magnetText = `🧲 ${snapshot.magnetRemaining.toFixed(1)}s`;
      if (magnetText !== this.lastMagnetText) {
        this.lastMagnetText = magnetText;
        this.powerupMagnetPill.textContent = magnetText;
      }
    }

    const showMega = snapshot.megaRemaining > 0.05;
    if (showMega !== this.lastMegaVisible) {
      this.lastMegaVisible = showMega;
      this.powerupMegaPill.classList.toggle('hidden', !showMega);
    }
    if (showMega) {
      const megaText = `🧀 MEGA ${snapshot.megaRemaining.toFixed(1)}s`;
      if (megaText !== this.lastMegaText) {
        this.lastMegaText = megaText;
        this.powerupMegaPill.textContent = megaText;
      }
    }

    // Dynamic Weather Pill (hidden when 'none')
    const weatherKind = snapshot.weatherKind ?? 'none';
    if (weatherKind !== this.lastWeatherKind) {
      this.lastWeatherKind = weatherKind;
      if (weatherKind === 'none') {
        this.weatherPill.classList.add('hidden');
        this.weatherPill.classList.remove('weather-cheese-rain');
      } else {
        this.weatherPill.classList.remove('hidden');
        this.weatherPill.classList.toggle('weather-cheese-rain', weatherKind === 'cheeseRain');
        if (weatherKind === 'windLeft') {
          this.weatherPill.textContent = '💨 Crosswind ←';
        } else if (weatherKind === 'windRight') {
          this.weatherPill.textContent = '💨 Crosswind →';
        } else {
          this.weatherPill.textContent = '🧀 Cheese Rain!';
        }
      }
    }

    // Radial jump charge gauge
    const charge = clamp(snapshot.chargeRatio, 0, 1);
    const shouldShowGauge = charge > 0.02 && snapshot.jumpGaugeScreenPos.visible;
    if (shouldShowGauge) {
      if (this.lastGaugeVisible !== true) {
        this.lastGaugeVisible = true;
        this.jumpGauge.classList.remove('hidden');
      }
      const pad = 38;
      const clampedX = clamp(
        snapshot.jumpGaugeScreenPos.x,
        pad,
        Math.max(pad, window.innerWidth - pad),
      );
      const clampedY = clamp(
        snapshot.jumpGaugeScreenPos.y,
        pad,
        Math.max(pad, window.innerHeight - pad),
      );
      this.jumpGauge.style.left = `${clampedX.toFixed(1)}px`;
      this.jumpGauge.style.top = `${clampedY.toFixed(1)}px`;

      const dashOffset = GAUGE_CIRCUMFERENCE * (1 - charge);
      this.gaugeFillCircle.style.strokeDashoffset = dashOffset.toFixed(2);
      this.gaugeFillCircle.style.stroke = getChargeGaugeColor(charge);
    } else if (this.lastGaugeVisible !== false) {
      this.lastGaugeVisible = false;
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

  public showScorePopup(
    text: string,
    variant: ScorePopupVariant,
    screenPos?: { x: number; y: number },
  ): void {
    while (this.scorePopups.childElementCount >= MAX_CONCURRENT_POPUPS) {
      const oldest = this.scorePopups.firstElementChild as HTMLElement | null;
      if (!oldest) break;
      this.removeScorePopup(oldest);
    }

    const el = document.createElement('div');
    el.className = `score-popup score-popup-${variant}`;
    el.textContent = text;

    const vw = window.innerWidth || 1024;
    const vh = window.innerHeight || 768;
    const padX = Math.min(72, vw * 0.16);
    const padTop = 76;
    const padBottom = 84;

    const slot = this.popupSequence++ % 5;
    const jitterX = (slot - 2) * 14;
    const jitterY = -(slot % 3) * 10;

    const rawX = screenPos ? screenPos.x + jitterX * 0.5 : vw * 0.5 + jitterX;
    const rawY = screenPos
      ? screenPos.y + jitterY * 0.5
      : Math.min(148, vh * 0.24) + jitterY;

    const x = clamp(rawX, padX, Math.max(padX, vw - padX));
    const y = clamp(rawY, padTop, Math.max(padTop, vh - padBottom));

    el.style.left = `${x.toFixed(1)}px`;
    el.style.top = `${y.toFixed(1)}px`;

    this.scorePopups.append(el);

    const timerId = window.setTimeout(() => {
      this.removeScorePopup(el);
    }, SCORE_POPUP_DURATION_MS + 40);
    this.popupTimers.set(el, timerId);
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

  public setMuted(muted: boolean): void {
    this.muteBtn.textContent = muted ? '🔇' : '🔊';
    this.muteBtn.setAttribute('aria-pressed', String(muted));
    this.muteBtn.title = muted ? 'Unmute Audio (M)' : 'Mute Audio (M)';
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicBtn.textContent = enabled ? '🎵' : '🔕';
    this.musicBtn.setAttribute('aria-pressed', String(enabled));
    this.musicBtn.classList.toggle('opacity-55', !enabled);
    this.musicBtn.classList.toggle('border-amber-300/40', enabled);
    this.musicBtn.classList.toggle('border-white/15', !enabled);
    this.musicBtn.title = enabled ? 'Mute Music' : 'Enable Music';
  }

  public setMode(mode: GameMode, dailyLabel: string): void {
    this.currentMode = mode;
    this.dailyLabel = dailyLabel;
    this.modeDailyLabel.textContent = dailyLabel;

    this.modeClassicBtn.classList.toggle('mode-active', mode === 'classic');
    this.modeDailyBtn.classList.toggle('mode-active', mode === 'daily');
    this.modeClassicBtn.setAttribute('aria-pressed', String(mode === 'classic'));
    this.modeDailyBtn.setAttribute('aria-pressed', String(mode === 'daily'));

    this.updateTitleBestDisplay();
  }

  public syncProfile(profile: PlayerProfile): void {
    this.profile = profile;
    const missions = ensureActiveMissions(profile);
    const rankInfo = getMouseRankInfo(profile.rankXp);

    if (document.activeElement !== this.lbNicknameInput) {
      this.lbNicknameInput.value = profile.nickname;
    }
    this.updateTitleBestDisplay();

    if (this.titleRankBadge) {
      this.renderRankBadge(this.titleRankBadge, rankInfo);
    }
    if (this.titleMissions) {
      this.renderMissionsList(this.titleMissions, missions);
    }
    if (this.goRankBadge) {
      this.renderRankBadge(this.goRankBadge, rankInfo);
    }
    if (this.goMissions) {
      this.renderMissionsList(this.goMissions, missions);
    }

    if (!this.wardrobeOverlay.classList.contains('hidden')) {
      this.renderWardrobe();
    }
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

  private updateTitleBestDisplay(): void {
    if (!this.titleBestScore || !this.profile) return;

    const p = this.profile;
    if (this.currentMode === 'daily') {
      const todayKey = getDailySeedInfo().dateKey;
      const dailyScore =
        p.dailyBestDate === todayKey ? Math.max(0, Math.round(p.dailyBestScore)) : 0;
      if (dailyScore > 0) {
        this.titleBestScore.textContent = `📅 ${this.dailyLabel} Best: ${formatInt(dailyScore)} • 🏆 All-Time: ${formatInt(p.bestScore)}`;
        this.titleBestScore.classList.remove('hidden');
      } else if (p.bestScore > 0) {
        this.titleBestScore.textContent = `📅 ${this.dailyLabel} Ready • 🏆 All-Time: ${formatInt(p.bestScore)}`;
        this.titleBestScore.classList.remove('hidden');
      } else {
        this.titleBestScore.classList.add('hidden');
      }
      return;
    }

    const safeBest = Math.max(0, Math.round(p.bestScore));
    const safeDist = Math.max(0, Math.floor(p.bestDistance));
    if (safeBest > 0) {
      const distSegment = safeDist > 0 ? ` • ${formatInt(safeDist)}m` : '';
      this.titleBestScore.textContent = `🏆 Best: ${formatInt(safeBest)}${distSegment}`;
      this.titleBestScore.classList.remove('hidden');
    } else {
      this.titleBestScore.classList.add('hidden');
    }
  }

  private renderRankBadge(container: HTMLElement, rankInfo: MouseRankInfo): void {
    container.textContent = '';

    const isMaxRank = rankInfo.rank >= MOUSE_RANKS.length;
    const currentTierSpec = MOUSE_RANKS[Math.max(0, Math.min(rankInfo.rank - 1, MOUSE_RANKS.length - 1))];
    const tierFloor = currentTierSpec.minXp;
    const tierSpan = Math.max(1, rankInfo.nextRankXp - tierFloor);
    const pct = isMaxRank
      ? 100
      : clamp(((rankInfo.currentXp - tierFloor) / tierSpan) * 100, 0, 100);

    const card = document.createElement('div');
    card.className =
      'rounded-2xl border border-amber-300/35 bg-gradient-to-r from-amber-950/60 via-slate-900/75 to-amber-950/55 px-3 py-2 text-left shadow-inner';

    const topRow = document.createElement('div');
    topRow.className = 'flex items-center justify-between gap-2';

    const left = document.createElement('div');
    left.className = 'flex min-w-0 items-center gap-1.5';

    const rankChip = document.createElement('span');
    rankChip.className =
      'shrink-0 rounded-full bg-amber-300 px-2 py-0.5 font-mono text-[10px] font-black text-slate-950';
    rankChip.textContent = `R${rankInfo.rank}`;

    const titleEl = document.createElement('span');
    titleEl.className = 'truncate text-xs font-extrabold text-amber-100';
    titleEl.textContent = rankInfo.title;

    left.append(rankChip, titleEl);

    const bonusChip = document.createElement('span');
    bonusChip.className =
      'shrink-0 rounded-full border border-emerald-300/40 bg-emerald-500/18 px-2 py-0.5 font-mono text-[10px] font-extrabold text-emerald-200';
    bonusChip.textContent =
      rankInfo.scoreBonusPct > 0 ? `+${rankInfo.scoreBonusPct}% pts` : '+0% pts';

    topRow.append(left, bonusChip);

    const barRow = document.createElement('div');
    barRow.className = 'mt-1.5 flex items-center gap-2';

    const track = document.createElement('div');
    track.className = 'h-1.5 flex-1 overflow-hidden rounded-full bg-white/12';

    const fill = document.createElement('div');
    fill.className =
      'h-full rounded-full bg-gradient-to-r from-amber-300 via-yellow-300 to-emerald-300 transition-all duration-300';
    fill.style.width = `${pct.toFixed(1)}%`;
    track.append(fill);

    const xpLabel = document.createElement('span');
    xpLabel.className = 'shrink-0 font-mono text-[10px] font-bold text-amber-200/80 tabular-nums';
    xpLabel.textContent = isMaxRank
      ? `${formatInt(rankInfo.currentXp)} XP • MAX`
      : `${formatInt(rankInfo.currentXp)}/${formatInt(rankInfo.nextRankXp)} XP`;

    barRow.append(track, xpLabel);
    card.append(topRow, barRow);
    container.append(card);
  }

  private renderMissionsList(container: HTMLElement, missions: readonly MissionItem[]): void {
    container.textContent = '';

    const wrap = document.createElement('div');
    wrap.className = 'rounded-2xl border border-white/10 bg-white/5 px-3 py-2';

    const header = document.createElement('div');
    header.className = 'mb-1.5 flex items-center justify-between';

    const title = document.createElement('span');
    title.className = 'text-[10px] font-extrabold tracking-wider text-amber-300/90 uppercase';
    title.textContent = '🎯 Active Missions';

    const completedCount = missions.filter((m) => m.completed).length;
    const countBadge = document.createElement('span');
    countBadge.className = 'font-mono text-[10px] font-bold text-amber-100/70 tabular-nums';
    countBadge.textContent = `${completedCount}/${missions.length} Done`;

    header.append(title, countBadge);
    wrap.append(header);

    const list = document.createElement('div');
    list.className = 'space-y-1.5';

    for (const mission of missions) {
      const pct = clamp((mission.progress / Math.max(1, mission.target)) * 100, 0, 100);

      const row = document.createElement('div');
      row.className = [
        'rounded-xl border px-2.5 py-1.5',
        mission.completed
          ? 'border-emerald-300/45 bg-emerald-950/45'
          : 'border-white/8 bg-slate-900/55',
      ].join(' ');

      const line = document.createElement('div');
      line.className = 'flex items-center justify-between gap-2';

      const labelWrap = document.createElement('div');
      labelWrap.className = 'flex min-w-0 items-center gap-1.5';

      const icon = document.createElement('span');
      icon.className = mission.completed
        ? 'shrink-0 text-[11px] font-black text-emerald-300'
        : 'shrink-0 text-[10px] text-amber-300/80';
      icon.textContent = mission.completed ? '✓' : '▸';

      const label = document.createElement('span');
      label.className = [
        'truncate text-[11px] font-bold',
        mission.completed ? 'text-emerald-200 line-through decoration-emerald-300/60' : 'text-amber-50/90',
      ].join(' ');
      label.textContent = mission.label;

      labelWrap.append(icon, label);

      const meta = document.createElement('div');
      meta.className = 'flex shrink-0 items-center gap-1.5 font-mono text-[10px] tabular-nums';

      const prog = document.createElement('span');
      prog.className = mission.completed ? 'font-bold text-emerald-300' : 'font-semibold text-amber-200/80';
      prog.textContent = `${formatInt(mission.progress)}/${formatInt(mission.target)}`;

      const xpChip = document.createElement('span');
      xpChip.className = mission.completed
        ? 'rounded-full bg-emerald-400/25 px-1.5 py-0.2 text-[9px] font-black text-emerald-200'
        : 'rounded-full bg-amber-400/18 px-1.5 py-0.2 text-[9px] font-extrabold text-amber-200';
      xpChip.textContent = `+${mission.xpReward}XP`;

      meta.append(prog, xpChip);
      line.append(labelWrap, meta);

      const track = document.createElement('div');
      track.className = 'mt-1 h-1 overflow-hidden rounded-full bg-white/10';

      const fill = document.createElement('div');
      fill.className = mission.completed
        ? 'h-full rounded-full bg-emerald-400'
        : 'h-full rounded-full bg-gradient-to-r from-amber-400 to-yellow-300';
      fill.style.width = `${pct.toFixed(1)}%`;

      track.append(fill);
      row.append(line, track);
      list.append(row);
    }

    wrap.append(list);
    container.append(wrap);
  }

  private closeModals(): void {
    this.wardrobeOverlay.classList.add('hidden');
    this.leaderboardOverlay.classList.add('hidden');
  }

  private openWardrobe(): void {
    this.leaderboardOverlay.classList.add('hidden');
    this.renderWardrobe();
    this.wardrobeOverlay.classList.remove('hidden');
  }

  private renderWardrobe(): void {
    const p = this.profile;
    if (!p) return;

    this.wardrobeStatsSummary.textContent =
      `🧀 ${formatInt(p.totalWedges)} Wedges • 🏆 ${formatInt(p.bestScore)} Best • 📏 ${formatInt(p.bestDistance)}m • 🎳 ${formatInt(p.totalStrikes)} Strike${p.totalStrikes === 1 ? '' : 's'}`;

    this.renderCosmeticCategory(
      this.wardrobeCheeseGrid,
      COSMETIC_CATALOG.cheese,
      p,
      p.loadout.cheese,
      (id) => this.selectCosmetic('cheese', id),
    );
    this.renderCosmeticCategory(
      this.wardrobeHatGrid,
      COSMETIC_CATALOG.hats,
      p,
      p.loadout.hat,
      (id) => this.selectCosmetic('hat', id),
    );
    this.renderCosmeticCategory(
      this.wardrobeScarfGrid,
      COSMETIC_CATALOG.scarves,
      p,
      p.loadout.scarf,
      (id) => this.selectCosmetic('scarf', id),
    );
  }

  private renderCosmeticCategory<T extends string>(
    container: HTMLElement,
    items: readonly CosmeticItemSpec<T>[],
    profile: PlayerProfile,
    equippedId: T,
    onEquip: (id: T) => void,
  ): void {
    container.textContent = '';

    for (const item of items) {
      const unlocked = isCosmeticUnlocked(profile, item);
      const equipped = equippedId === item.id;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.disabled = !unlocked;
      btn.className = [
        'cosmetic-swatch flex flex-col items-center gap-1.5 rounded-2xl border p-2.5 text-center',
        equipped
          ? 'equipped cursor-pointer'
          : unlocked
            ? 'cursor-pointer border-white/15 bg-white/6 hover:border-amber-300/55 hover:bg-white/10'
            : 'locked border-white/8 bg-slate-900/60',
      ].join(' ');

      // Dual-tone visual swatch circle
      const swatch = document.createElement('div');
      swatch.className =
        'relative flex h-10 w-10 items-center justify-center rounded-full border-2 border-white/25 shadow-inner';
      swatch.style.background = `linear-gradient(135deg, ${item.previewColor} 0%, ${item.previewColor} 56%, ${item.accentColor} 56%, ${item.accentColor} 100%)`;

      if (!unlocked) {
        const lockBadge = document.createElement('span');
        lockBadge.className =
          'flex h-5 w-5 items-center justify-center rounded-full bg-slate-950/85 text-[10px]';
        lockBadge.textContent = '🔒';
        swatch.append(lockBadge);
      } else if (equipped) {
        const checkBadge = document.createElement('span');
        checkBadge.className =
          'flex h-5 w-5 items-center justify-center rounded-full bg-amber-300 text-[11px] font-black text-slate-950 shadow';
        checkBadge.textContent = '✓';
        swatch.append(checkBadge);
      }

      const nameEl = document.createElement('div');
      nameEl.className = 'text-xs font-extrabold leading-tight text-amber-50';
      nameEl.textContent = item.name;

      const statusEl = document.createElement('div');
      statusEl.className = equipped
        ? 'rounded-full bg-amber-400/25 px-2 py-0.5 text-[10px] font-black text-amber-200'
        : unlocked
          ? 'text-[10px] font-semibold text-emerald-300/90'
          : 'text-[10px] font-semibold text-amber-100/65';
      statusEl.textContent = equipped
        ? 'Equipped'
        : unlocked
          ? 'Unlocked'
          : getCosmeticProgressLabel(profile, item);

      btn.append(swatch, nameEl, statusEl);

      if (unlocked) {
        btn.addEventListener('click', () => {
          btn.blur();
          onEquip(item.id);
        });
      }

      container.append(btn);
    }
  }

  private selectCosmetic(
    category: 'cheese' | 'hat' | 'scarf',
    id: CheeseSkinId | HatId | ScarfId,
  ): void {
    if (!this.profile) return;
    const nextLoadout: CosmeticLoadout = {
      ...this.profile.loadout,
      [category]: id,
    };
    this.profile = {
      ...this.profile,
      loadout: nextLoadout,
    };
    this.callbacks.onSelectCosmetic(nextLoadout);
    this.renderWardrobe();
  }

  private openLeaderboard(defaultScope?: LeaderboardScope): void {
    this.wardrobeOverlay.classList.add('hidden');
    if (this.profile) {
      this.lbNicknameInput.value = this.profile.nickname;
    }
    this.activeLbScope =
      defaultScope ?? (this.currentMode === 'daily' ? 'daily' : 'allTime');
    this.leaderboardOverlay.classList.remove('hidden');
    void this.refreshLeaderboard(this.activeLbScope);
  }

  private async refreshLeaderboard(scope: LeaderboardScope): Promise<void> {
    this.activeLbScope = scope;
    this.lbTabDaily.classList.toggle('mode-active', scope === 'daily');
    this.lbTabAllTime.classList.toggle('mode-active', scope === 'allTime');
    this.lbDailySubtitle.textContent =
      scope === 'daily'
        ? `${this.dailyLabel} • Shared Seed Challenge`
        : 'All-Time Top SkyWheel Rollers';

    const nonce = ++this.lbRequestNonce;
    this.lbList.textContent = '';
    const loading = document.createElement('div');
    loading.className = 'py-8 text-center text-xs font-semibold text-amber-100/65';
    loading.textContent = 'Loading rankings...';
    this.lbList.append(loading);

    try {
      const entries = await this.callbacks.onRequestLeaderboard(scope);
      if (nonce !== this.lbRequestNonce) return;
      this.renderLeaderboardRows(entries);
    } catch {
      if (nonce !== this.lbRequestNonce) return;
      this.lbList.textContent = '';
      const err = document.createElement('div');
      err.className = 'py-8 text-center text-xs font-semibold text-rose-200/85';
      err.textContent = 'Could not load rankings right now.';
      this.lbList.append(err);
    }
  }

  private renderLeaderboardRows(entries: LeaderboardEntry[]): void {
    this.lbList.textContent = '';
    if (entries.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'py-8 text-center text-xs font-semibold text-amber-100/65';
      empty.textContent = 'No runs recorded yet. Roll out to claim #1!';
      this.lbList.append(empty);
      return;
    }

    entries.forEach((entry, idx) => {
      const rank = idx + 1;
      const row = document.createElement('div');
      row.className = [
        'flex items-center justify-between gap-2 rounded-xl border px-3 py-2',
        entry.isPlayer
          ? 'border-amber-300/65 bg-amber-400/18 text-amber-100 shadow-[0_4px_14px_rgba(245,158,11,0.2)]'
          : 'border-white/8 bg-white/4 text-amber-50/90',
      ].join(' ');

      const left = document.createElement('div');
      left.className = 'flex min-w-0 items-center gap-2.5';

      const rankBadge = document.createElement('span');
      rankBadge.className = 'w-7 shrink-0 text-center font-mono text-xs font-black';
      rankBadge.textContent =
        rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `#${rank}`;

      const tagEl = document.createElement('span');
      tagEl.className = 'truncate font-mono text-xs font-black tracking-wider';
      tagEl.textContent = entry.tag;

      left.append(rankBadge, tagEl);

      if (entry.isPlayer) {
        const youBadge = document.createElement('span');
        youBadge.className =
          'rounded-full bg-amber-300 px-1.5 py-0.5 text-[9px] font-black text-slate-950 uppercase';
        youBadge.textContent = 'YOU';
        left.append(youBadge);
      }

      const right = document.createElement('div');
      right.className = 'flex shrink-0 items-center gap-3 font-mono tabular-nums';

      const distEl = document.createElement('span');
      distEl.className = 'text-[11px] font-semibold text-sky-200/80';
      distEl.textContent = `${formatInt(entry.distanceMeters)}m`;

      const scoreEl = document.createElement('span');
      scoreEl.className = 'min-w-14 text-right text-xs font-black text-amber-300';
      scoreEl.textContent = formatInt(entry.score);

      right.append(distEl, scoreEl);
      row.append(left, right);
      this.lbList.append(row);
    });
  }

  private commitNickname(): void {
    const clean = sanitizeNickname(this.lbNicknameInput.value);
    this.lbNicknameInput.value = clean;
    if (this.profile) {
      this.profile = { ...this.profile, nickname: clean };
    }
    this.callbacks.onNicknameChange(clean);
  }

  private resetShareButtonLabel(): void {
    if (this.shareResetTimerId !== null) {
      window.clearTimeout(this.shareResetTimerId);
      this.shareResetTimerId = null;
    }
    this.shareScoreBtn.textContent = '📋 Share Score';
  }

  private removeScorePopup(el: HTMLElement): void {
    const timerId = this.popupTimers.get(el);
    if (timerId !== undefined) {
      window.clearTimeout(timerId);
      this.popupTimers.delete(el);
    }
    if (el.parentElement === this.scorePopups) {
      el.remove();
    }
  }

  private clearScorePopups(): void {
    for (const timerId of this.popupTimers.values()) {
      window.clearTimeout(timerId);
    }
    this.popupTimers.clear();
    this.scorePopups.textContent = '';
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
          { keys: ['Left Stick'], desc: 'Roll / Reverse / Carve' },
          { keys: ['HOP / TRICK'], desc: 'Hold Hop • Tap Air Trick' },
          { keys: ['Drag Screen'], desc: 'Aim Camera' },
          { keys: ['Pinch'], desc: 'Zoom' },
        ]
      : [
          { keys: ['Mouse'], desc: 'Aim Camera & Direction' },
          { keys: ['W', 'S'], desc: 'Roll Forward / Reverse' },
          { keys: ['A', 'D'], desc: 'Carve & Steer' },
          { keys: ['Space', 'Q', 'E'], desc: 'Hop & Mid-Air Tricks' },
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
        'Tap ⚙ Tune for live physics tuning • ↺ restart • 🔊 mute';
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
      document.createTextNode(' restart • '),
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

    this.modeClassicBtn.addEventListener('click', () => {
      this.modeClassicBtn.blur();
      if (this.currentMode !== 'classic') {
        this.setMode('classic', this.dailyLabel);
        this.callbacks.onModeChange('classic');
      }
    });

    this.modeDailyBtn.addEventListener('click', () => {
      this.modeDailyBtn.blur();
      if (this.currentMode !== 'daily') {
        this.setMode('daily', this.dailyLabel);
        this.callbacks.onModeChange('daily');
      }
    });

    this.titleWardrobeBtn.addEventListener('click', () => {
      this.titleWardrobeBtn.blur();
      this.openWardrobe();
    });

    this.titleLeaderboardBtn.addEventListener('click', () => {
      this.titleLeaderboardBtn.blur();
      this.openLeaderboard();
    });

    this.playAgainBtn.addEventListener('click', () => {
      this.playAgainBtn.blur();
      this.callbacks.onRestartRun();
    });

    this.shareScoreBtn.addEventListener('click', async () => {
      this.shareScoreBtn.blur();
      if (!this.lastGameOverStats) return;
      const copied = await this.callbacks.onShareScore(this.lastGameOverStats);
      if (this.shareResetTimerId !== null) {
        window.clearTimeout(this.shareResetTimerId);
      }
      this.shareScoreBtn.textContent = copied ? '✓ Copied!' : 'Copy Failed';
      this.shareResetTimerId = window.setTimeout(() => {
        this.shareScoreBtn.textContent = '📋 Share Score';
        this.shareResetTimerId = null;
      }, 2200);
    });

    this.goWardrobeBtn.addEventListener('click', () => {
      this.goWardrobeBtn.blur();
      this.openWardrobe();
    });

    this.goLeaderboardBtn.addEventListener('click', () => {
      this.goLeaderboardBtn.blur();
      this.openLeaderboard(
        this.lastGameOverStats?.mode === 'daily' ? 'daily' : 'allTime',
      );
    });

    this.closeWardrobeBtn.addEventListener('click', () => {
      this.closeWardrobeBtn.blur();
      this.wardrobeOverlay.classList.add('hidden');
    });

    this.wardrobeOverlay.addEventListener('click', (e) => {
      if (e.target === this.wardrobeOverlay) {
        this.wardrobeOverlay.classList.add('hidden');
      }
    });

    this.closeLeaderboardBtn.addEventListener('click', () => {
      this.closeLeaderboardBtn.blur();
      this.leaderboardOverlay.classList.add('hidden');
    });

    this.leaderboardOverlay.addEventListener('click', (e) => {
      if (e.target === this.leaderboardOverlay) {
        this.leaderboardOverlay.classList.add('hidden');
      }
    });

    this.lbTabDaily.addEventListener('click', () => {
      this.lbTabDaily.blur();
      void this.refreshLeaderboard('daily');
    });

    this.lbTabAllTime.addEventListener('click', () => {
      this.lbTabAllTime.blur();
      void this.refreshLeaderboard('allTime');
    });

    this.lbNicknameSaveBtn.addEventListener('click', () => {
      this.lbNicknameSaveBtn.blur();
      this.commitNickname();
      void this.refreshLeaderboard(this.activeLbScope);
    });

    this.lbNicknameInput.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        this.commitNickname();
        this.lbNicknameInput.blur();
        void this.refreshLeaderboard(this.activeLbScope);
      } else if (e.key === 'Escape') {
        this.lbNicknameInput.blur();
      }
    });

    this.lbNicknameInput.addEventListener('keyup', (e) => {
      e.stopPropagation();
    });

    this.lbNicknameInput.addEventListener('blur', () => {
      this.commitNickname();
    });

    this.musicBtn.addEventListener('click', () => {
      this.musicBtn.blur();
      this.callbacks.onToggleMusic();
    });

    this.muteBtn.addEventListener('click', () => {
      this.muteBtn.blur();
      this.callbacks.onToggleMute();
    });

    this.resetBtn.addEventListener('click', () => {
      this.resetBtn.blur();
      this.callbacks.onRestartRun();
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
      this.callbacks.onRestartRun();
    });

    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (!this.wardrobeOverlay.classList.contains('hidden')) {
        this.wardrobeOverlay.classList.add('hidden');
      } else if (!this.leaderboardOverlay.classList.contains('hidden')) {
        this.leaderboardOverlay.classList.add('hidden');
      }
    });
  }
}
