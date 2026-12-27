import * as THREE from 'three';
import { SoundEngine } from './audio';
import { FollowCamera } from './camera';
import { GhostCharacter, MouseWheelCharacter } from './character';
import { createEndlessCourse } from './course';
import { Environment } from './environment';
import { getLeaderboard, submitLeaderboardScore } from './leaderboard';
import { MobileControls, type MobileInputSnapshot } from './mobile';
import { PhysicsWorld } from './physics';
import {
  copyShareText,
  getDailySeedInfo,
  loadGhostRun,
  loadProfile,
  recordRunProgress,
  sampleGhostFrame,
  saveGhostRun,
  saveProfile,
} from './progression';
import { createGameTextures } from './textures';
import {
  DEFAULT_PHYSICS_CONFIG,
  type CosmeticLoadout,
  type EndlessCourseUpdateResult,
  type GameMode,
  type GameOverStats,
  type GamePhase,
  type GhostFrame,
  type GhostRun,
  type InputState,
  type LeaderboardScope,
  type PhysicsConfig,
  type PlayerProfile,
  type ScorePopupVariant,
  type SkyBiomeId,
  type SkyBiomeInfo,
  type Vec3,
  type WheelPhysicsState,
} from './types';
import { GameUI } from './ui';

const FIXED_DT = 1 / 60;
const MAX_FRAME_DT = 0.05;
const STUMBLE_DURATION_SEC = 0.85;
const GAMEOVER_FALL_SIM_SEC = 1.8;

const DISTANCE_PTS_PER_METER = 10;
const STEP_BASE_PTS = 50;
const GAP_HOP_BONUS_PTS = 35;
const MILESTONE_BASE_PTS = 150;
const WEDGE_BASE_PTS = 100;
const PIN_BASE_PTS = 40;
const STRIKE_BASE_PTS = 300;
const BOOST_PAD_BASE_PTS = 25;
const BOUNCE_PAD_BASE_PTS = 40;
const CLOSE_CALL_BASE_PTS = 75;
const TUMBLE_PENALTY_PTS = 150;

const GHOST_SAMPLE_INTERVAL_SEC = 0.2;
const MAX_GHOST_FRAMES = 600;
const EDGE_DANGER_HOLD_SEC = 0.55;
const EDGE_DANGER_MIN_SPEED = 5.0;
const CLOSE_CALL_COOLDOWN_SEC = 4.0;
const FEVER_TRAIL_INTERVAL_SEC = 0.08;

interface SkyWheelDebugHandle {
  getState: () => {
    phase: GamePhase;
    mode: GameMode;
    biomeId: SkyBiomeId;
    elapsedRunSec: number;
    score: number;
    bestScore: number;
    bestDistance: number;
    streakCount: number;
    streakMultiplier: number;
    peakMultiplier: number;
    feverActive: boolean;
    distanceMeters: number;
    stepsCleared: number;
    wedgesCollected: number;
    pinsKnocked: number;
    strikes: number;
    closeCalls: number;
    tumbles: number;
    zoneName: string;
    tier: number;
    segmentIndex: number;
    courseStats: {
      activeChunks: number;
      highestSegment: number;
      totalDisposedChunks: number;
    };
    isTouchActive: boolean;
    profile: PlayerProfile;
    wheel: WheelPhysicsState;
    config: PhysicsConfig;
  };
  startGame: () => void;
  teleportToSegment: (segmentIndex: number) => {
    segmentIndex: number;
    name: string;
    spawnPos: Vec3;
    spawnYaw: number;
    fallY: number;
  };
  triggerTestTumble: () => void;
  triggerTestSkyFall: () => void;
}

declare global {
  interface Window {
    __SKYWHEEL__?: SkyWheelDebugHandle;
  }
}

function isEditableTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  );
}

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('game-canvas');
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error('SkyWheel: required canvas element #game-canvas not found.');
  }

  // 1. Mobile Controls, Adaptive GPU Renderer, Scene, Environment, Procedural Textures, Physics
  const mobile = new MobileControls(document.getElementById('mobile-controls'));
  const isMobile = mobile.isTouchDevice;
  const maxPixelRatio = isMobile ? 1.5 : 2;

  const getViewportSize = (): { w: number; h: number } => ({
    w: Math.max(1, Math.round(window.visualViewport?.width ?? window.innerWidth)),
    h: Math.max(1, Math.round(window.visualViewport?.height ?? window.innerHeight)),
  });
  const initialSize = getViewportSize();

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPixelRatio));
  renderer.setSize(initialSize.w, initialSize.h);

  const scene = new THREE.Scene();
  const environment = new Environment(scene, renderer, { isMobile });
  const textures = createGameTextures();
  const physics = await PhysicsWorld.create({ ...DEFAULT_PHYSICS_CONFIG });

  // 2. Profile, Endless Procedural Course, Character, PB Ghost, Follow Camera, Procedural Audio
  let profile: PlayerProfile = loadProfile();
  let gameMode: GameMode = 'classic';
  let dailyInfo = getDailySeedInfo();

  const course = createEndlessCourse(textures, physics);
  scene.add(course.group);

  const character = new MouseWheelCharacter(textures);
  character.applyCosmetics(profile.loadout);
  scene.add(character.group);

  const ghost = new GhostCharacter();
  ghost.setVisible(false);
  scene.add(ghost.group);

  const camera = new FollowCamera(canvas, initialSize.w / initialSize.h);
  const audio = new SoundEngine();
  audio.setMusicEnabled(profile.musicEnabled);

  // 3. Mutable Run & Scoring State
  let phase: GamePhase = 'title';
  let hasStartedOnce = false;
  let totalElapsed = 0;
  let elapsedRunSec = 0;

  let score = 0;
  let bestScore = profile.bestScore;
  let bestDistance = profile.bestDistance;

  let streakCount = 0;
  let streakMultiplier = 1.0;
  let peakMultiplier = 1.0;

  let furthestMeters = 0;
  let stepsCleared = 0;
  let wedgesCollected = 0;
  let pinsKnocked = 0;
  let strikes = 0;
  let closeCalls = 0;
  let tumbles = 0;

  let currentZoneName = 'Start Plaza';
  let currentTier = 0;
  let highestTierReached = 0;
  let currentSegmentIndex = 0;
  let currentBiome: SkyBiomeInfo = environment.setBiomeProgress(0);

  let lastSafePos: Vec3 = { ...course.startSpawnPos };
  let lastSafeYaw = course.startSpawnYaw;

  let stumbleTimer = 0;
  let forcedTumble = false;
  let forcedGameOver = false;
  let gameOverFallTimer = 0;
  let physicsAccumulator = 0;
  let lastCharge = 0;
  let edgeDangerTimer = 0;
  let closeCallCooldown = 0;
  let feverTrailTimer = 0;
  let pendingTouchJumpRelease = false;
  let lastTouchActive = mobile.isTouchActive();
  let wheelState: WheelPhysicsState = physics.getState();

  let activeGhostRun: GhostRun | null = null;
  let recordedFrames: GhostFrame[] = [];
  let ghostRecordTimer = 0;

  const keys = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    jumpHeld: false,
    jumpJustReleased: false,
  };

  // Scratch vectors to avoid per-frame allocations
  const headWorldPos = new THREE.Vector3();
  const popupWorldVec = new THREE.Vector3();
  const titleLookTarget = new THREE.Vector3();

  function clearInputKeys(): void {
    keys.forward = false;
    keys.backward = false;
    keys.left = false;
    keys.right = false;
    keys.jumpHeld = false;
    keys.jumpJustReleased = false;
    pendingTouchJumpRelease = false;
  }

  function makeInputSnapshot(
    allowControls: boolean,
    touch?: MobileInputSnapshot,
    touchJumpJustReleased = false,
  ): InputState {
    if (!allowControls) {
      return {
        forward: false,
        backward: false,
        left: false,
        right: false,
        jumpHeld: false,
        jumpJustReleased: false,
        cameraYaw: camera.yaw,
        cameraPitch: camera.pitch,
      };
    }
    const moveAxis =
      touch && Math.abs(touch.moveAxis) > 0.01 ? touch.moveAxis : undefined;
    const steerAxis =
      touch && Math.abs(touch.steerAxis) > 0.01 ? touch.steerAxis : undefined;
    return {
      forward: keys.forward,
      backward: keys.backward,
      left: keys.left,
      right: keys.right,
      moveAxis,
      steerAxis,
      jumpHeld: keys.jumpHeld || Boolean(touch?.jumpHeld),
      jumpJustReleased: keys.jumpJustReleased || touchJumpJustReleased,
      cameraYaw: camera.yaw,
      cameraPitch: camera.pitch,
    };
  }

  // Forward-declared UI reference so callbacks & helpers can interact cleanly
  let ui!: GameUI;

  function getCurrentSeed(): number | undefined {
    return gameMode === 'daily' ? dailyInfo.seed : undefined;
  }

  function getCurrentGhostSeedKey(): string {
    return gameMode === 'daily' ? dailyInfo.dateKey : 'classic';
  }

  function getActiveBestScore(): number {
    if (gameMode === 'daily') {
      return profile.dailyBestDate === dailyInfo.dateKey
        ? profile.dailyBestScore
        : 0;
    }
    return profile.bestScore;
  }

  function recordGhostFrame(): void {
    if (recordedFrames.length >= MAX_GHOST_FRAMES) return;
    recordedFrames.push({
      t: Number(elapsedRunSec.toFixed(2)),
      x: Number(wheelState.position.x.toFixed(3)),
      y: Number(wheelState.position.y.toFixed(3)),
      z: Number(wheelState.position.z.toFixed(3)),
      yaw: Number(wheelState.headingYaw.toFixed(3)),
      spin: Number(wheelState.wheelSpinRad.toFixed(3)),
      tilt: Number(wheelState.lateralTiltRad.toFixed(3)),
    });
  }

  function syncTouchMode(): void {
    const active = mobile.isTouchActive();
    if (active !== lastTouchActive) {
      lastTouchActive = active;
      ui.setTouchMode(active);
    }
  }

  function syncMobileVisibility(): void {
    mobile.setVisible(phase === 'playing' && !ui.isTuningOpen());
  }

  function addScore(points: number): void {
    if (points <= 0) return;
    score += points;
    if (score > bestScore) {
      bestScore = score;
    }
  }

  function incrementStreak(): void {
    streakCount += 1;
    streakMultiplier = Math.min(3.0, 1.0 + Math.floor(streakCount / 3) * 0.5);
    if (streakMultiplier > peakMultiplier) {
      peakMultiplier = streakMultiplier;
    }
  }

  function projectWorldPopupPos(worldPos?: Vec3): { x: number; y: number } | undefined {
    if (worldPos) {
      popupWorldVec.set(worldPos.x, worldPos.y + 0.9, worldPos.z);
    } else {
      character.getMouseHeadWorldPos(popupWorldVec);
      popupWorldVec.y += 0.35;
    }
    const projected = camera.projectToScreen(popupWorldVec);
    return projected.visible ? { x: projected.x, y: projected.y } : undefined;
  }

  function awardCloseCall(pos: Vec3): void {
    if (closeCallCooldown > 0 || phase !== 'playing') return;
    closeCallCooldown = CLOSE_CALL_COOLDOWN_SEC;
    edgeDangerTimer = 0;
    closeCalls += 1;
    incrementStreak();
    const pts = Math.round(CLOSE_CALL_BASE_PTS * streakMultiplier);
    addScore(pts);
    audio.playCloseCall();
    audio.playSqueak(0.7);
    ui.showScorePopup(`CLOSE CALL! +${pts}`, 'bonus', projectWorldPopupPos(pos));
  }

  function resetRunMetrics(): void {
    elapsedRunSec = 0;
    score = 0;
    bestScore = getActiveBestScore();
    bestDistance = profile.bestDistance;
    streakCount = 0;
    streakMultiplier = 1.0;
    peakMultiplier = 1.0;
    furthestMeters = 0;
    stepsCleared = 0;
    wedgesCollected = 0;
    pinsKnocked = 0;
    strikes = 0;
    closeCalls = 0;
    tumbles = 0;
    currentZoneName = 'Start Plaza';
    currentTier = 0;
    highestTierReached = 0;
    currentSegmentIndex = 0;
    currentBiome = environment.setBiomeProgress(0);
    stumbleTimer = 0;
    forcedTumble = false;
    forcedGameOver = false;
    gameOverFallTimer = 0;
    lastCharge = 0;
    edgeDangerTimer = 0;
    closeCallCooldown = 0;
    feverTrailTimer = 0;
    physicsAccumulator = 0;
    recordedFrames = [];
    ghostRecordTimer = 0;
  }

  function placeAtStartPlaza(): void {
    lastSafePos = { ...course.startSpawnPos };
    lastSafeYaw = course.startSpawnYaw;
    clearInputKeys();
    mobile.reset();
    physics.setFallY(course.startFallY);
    physics.respawn(course.startSpawnPos, course.startSpawnYaw);
    wheelState = physics.getState();
    character.reset();
    character.setFever(false);
    camera.resetBehind(course.startSpawnYaw, course.startSpawnPos);
  }

  function triggerTumble(pos: Vec3, isForced = false): void {
    if (phase !== 'playing') return;
    phase = 'stumbling';
    stumbleTimer = STUMBLE_DURATION_SEC;
    forcedTumble = isForced;

    score = Math.max(0, score - TUMBLE_PENALTY_PTS);
    streakCount = 0;
    streakMultiplier = 1.0;
    tumbles += 1;
    lastCharge = 0;
    edgeDangerTimer = 0;
    feverTrailTimer = 0;
    character.setFever(false);

    keys.jumpHeld = false;
    keys.jumpJustReleased = false;
    pendingTouchJumpRelease = false;
    mobile.reset();
    syncMobileVisibility();

    physics.beginStumbleRecovery(STUMBLE_DURATION_SEC);
    audio.playTumble();
    environment.spawnCheeseCrumbs(pos, 22, 1.15);
    camera.triggerShake(0.35);
    ui.showBanner(`Tumbled Off! -${TUMBLE_PENALTY_PTS} pts`, 'wipeout', 1200);
    ui.showScorePopup(
      `-${TUMBLE_PENALTY_PTS}`,
      'penalty',
      projectWorldPopupPos(pos),
    );
  }

  function triggerGameOver(pos: Vec3, isForced = false): void {
    if (phase === 'gameover') return;
    phase = 'gameover';
    forcedGameOver = isForced;
    stumbleTimer = 0;
    forcedTumble = false;
    gameOverFallTimer = 0;
    lastCharge = 0;
    edgeDangerTimer = 0;
    feverTrailTimer = 0;
    character.setFever(false);

    recordGhostFrame();
    const seedKey = getCurrentGhostSeedKey();
    if (score > (activeGhostRun?.score ?? 0) && recordedFrames.length >= 5) {
      const nextGhost: GhostRun = {
        mode: gameMode,
        seedKey,
        score,
        distanceMeters: furthestMeters,
        frames: recordedFrames,
      };
      saveGhostRun(nextGhost);
      activeGhostRun = nextGhost;
    }
    ghost.setVisible(false);

    clearInputKeys();
    mobile.reset();
    syncMobileVisibility();
    camera.exitPointerLock();

    const progressResult = recordRunProgress(profile, {
      score,
      distanceMeters: furthestMeters,
      wedges: wedgesCollected,
      strikes,
      mode: gameMode,
      dateKey: dailyInfo.dateKey,
    });
    profile = progressResult.profile;
    saveProfile(profile);
    bestScore = Math.max(score, getActiveBestScore());
    bestDistance = profile.bestDistance;
    ui.syncProfile(profile);

    void submitLeaderboardScore({
      tag: profile.nickname,
      score,
      distanceMeters: furthestMeters,
      mode: gameMode,
      dateKey: dailyInfo.dateKey,
    }).catch(() => {});

    audio.playGameOver();
    environment.spawnCheeseCrumbs(pos, 26, 1.25);
    camera.triggerShake(0.6);

    const stats: GameOverStats = {
      score,
      bestScore,
      isNewBest: progressResult.isNewBest,
      distanceMeters: furthestMeters,
      stepsCleared,
      wedgesCollected,
      pinsKnocked,
      tumbles,
      elapsedSec: elapsedRunSec,
      peakMultiplier,
      zoneName: currentZoneName,
      tier: currentTier,
      mode: gameMode,
      dailyLabel: dailyInfo.label,
      strikes,
      closeCalls,
      newlyUnlocked: progressResult.newlyUnlocked,
      biomeName: currentBiome.name,
    };
    ui.showGameOver(stats);
  }

  function processCourseUpdate(
    result: EndlessCourseUpdateResult,
    awardPoints: boolean,
    dt: number,
  ): void {
    currentZoneName = result.tierInfo.name;
    currentTier = result.tierInfo.tier;
    currentSegmentIndex = result.tierInfo.segmentIndex;
    lastSafePos = { ...result.safeRecoveryPos };
    lastSafeYaw = result.safeRecoveryYaw;
    physics.setFallY(result.fallY);

    if (!awardPoints) return;

    let tierJustIncreased = false;
    if (result.tierInfo.tier > highestTierReached) {
      highestTierReached = result.tierInfo.tier;
      tierJustIncreased = true;
    }

    // 1. Continuous forward distance progress (+10 pts per new whole meter)
    const wholeMeters = Math.max(0, Math.floor(result.forwardProgressMeters));
    if (wholeMeters > furthestMeters) {
      const deltaMeters = wholeMeters - furthestMeters;
      furthestMeters = wholeMeters;
      if (furthestMeters > bestDistance) {
        bestDistance = furthestMeters;
      }
      addScore(deltaMeters * DISTANCE_PTS_PER_METER);
    }

    // 2. Steps / platforms / ramps cleared (+50 or +85 on gap landing, scaled by multiplier)
    for (let i = 0; i < result.newSteps.length; i++) {
      const step = result.newSteps[i];
      stepsCleared += 1;
      incrementStreak();
      const basePts = step.isGapLanding
        ? STEP_BASE_PTS + GAP_HOP_BONUS_PTS
        : STEP_BASE_PTS;
      const pts = Math.round(basePts * streakMultiplier);
      addScore(pts);
      audio.playStepScore(streakMultiplier);
      const label = step.isGapLanding ? `+${pts} Gap Hop!` : `+${pts} Step!`;
      const variant: ScorePopupVariant = step.isGapLanding ? 'bonus' : 'positive';
      ui.showScorePopup(label, variant, projectWorldPopupPos(step.worldPos));
    }

    // 3. Segment milestone gates (+150 * multiplier)
    for (let i = 0; i < result.newMilestones.length; i++) {
      const ms = result.newMilestones[i];
      incrementStreak();
      const pts = Math.round(MILESTONE_BASE_PTS * streakMultiplier);
      addScore(pts);
      audio.playCheckpoint();
      environment.spawnCheckpointSparkles(ms.worldPos);
      ui.showScorePopup(`+${pts} Milestone!`, 'bonus', projectWorldPopupPos(ms.worldPos));

      if (tierJustIncreased) {
        tierJustIncreased = false;
        ui.showBanner(
          `Tier ${result.tierInfo.tier}: ${ms.name} • +${pts} pts`,
          'tier',
          2400,
        );
      } else {
        ui.showBanner(`${ms.name} • +${pts} pts`, 'checkpoint', 2000);
      }
    }

    if (tierJustIncreased) {
      ui.showBanner(
        `Tier ${result.tierInfo.tier}: ${result.tierInfo.name}!`,
        'tier',
        2400,
      );
    }

    // 4. Golden Swiss cheese wedges (+100 * multiplier)
    for (let i = 0; i < result.newWedges.length; i++) {
      const wedge = result.newWedges[i];
      wedgesCollected += 1;
      incrementStreak();
      const pts = Math.round(WEDGE_BASE_PTS * streakMultiplier);
      addScore(pts);
      audio.playCollectWedge();
      environment.spawnCheeseCrumbs(wedge.worldPos, 10, 0.8);
      ui.showScorePopup(`+${pts} 🧀`, 'bonus', projectWorldPopupPos(wedge.worldPos));
    }

    // 5. Knockable bowling pins (+40 * multiplier)
    for (let i = 0; i < result.newPins.length; i++) {
      const pin = result.newPins[i];
      pinsKnocked += 1;
      const pts = Math.round(PIN_BASE_PTS * streakMultiplier);
      addScore(pts);
      audio.playPinStrike();
      ui.showScorePopup(`+${pts} 🎳`, 'positive', projectWorldPopupPos(pin.worldPos));
    }

    // 6. Bowling strikes (all 6 pins on an alley knocked! +300 * multiplier)
    for (let i = 0; i < result.newStrikes.length; i++) {
      const strike = result.newStrikes[i];
      strikes += 1;
      incrementStreak();
      const pts = Math.round(STRIKE_BASE_PTS * streakMultiplier);
      addScore(pts);
      audio.playStrike();
      environment.spawnVictoryConfetti(strike.worldPos);
      camera.triggerStrikePunch();
      ui.showBanner(`STRIKE! All 6 Pins! • +${pts} pts`, 'strike', 2200);
      ui.showScorePopup(
        `STRIKE! +${pts}`,
        'bonus',
        projectWorldPopupPos(strike.worldPos),
      );
    }

    // 7. Butter Boost Pads (+25 * multiplier + speed slick!)
    for (let i = 0; i < result.boostPadHits.length; i++) {
      const hit = result.boostPadHits[i];
      physics.applyBoostPad(hit.dirYaw);
      audio.playBoostPad();
      const pts = Math.round(BOOST_PAD_BASE_PTS * streakMultiplier);
      addScore(pts);
      environment.spawnCheeseCrumbs(hit.worldPos, 10, 0.9);
      environment.spawnCheckpointSparkles(hit.worldPos);
      ui.showScorePopup(
        `BUTTER BOOST! +${pts}`,
        'bonus',
        projectWorldPopupPos(hit.worldPos),
      );
    }

    // 8. Trampoline Cracker Bounce Pads (+40 * multiplier + launch!)
    for (let i = 0; i < result.bouncePadHits.length; i++) {
      const hit = result.bouncePadHits[i];
      physics.applyBouncePad(hit.impulse);
      audio.playBouncePad();
      audio.playSqueak(0.9);
      const pts = Math.round(BOUNCE_PAD_BASE_PTS * streakMultiplier);
      addScore(pts);
      environment.spawnDustPuff(hit.worldPos, 14);
      ui.showScorePopup(
        `CRACKER BOUNCE! +${pts}`,
        'bonus',
        projectWorldPopupPos(hit.worldPos),
      );
    }

    // 9. Edge-Rider Close-Call Bonus (grounded near narrow edge at speed >= 5.0 for 0.55s)
    if (
      result.nearEdgeDanger &&
      wheelState.grounded &&
      wheelState.speed > EDGE_DANGER_MIN_SPEED &&
      closeCallCooldown <= 0
    ) {
      edgeDangerTimer += dt;
      if (edgeDangerTimer >= EDGE_DANGER_HOLD_SEC) {
        awardCloseCall(wheelState.position);
      }
    } else {
      edgeDangerTimer = Math.max(0, edgeDangerTimer - dt * 2);
    }
  }

  function startRun(resetCourseChunks: boolean): void {
    audio.unlock();
    dailyInfo = getDailySeedInfo();
    if (ui.isTuningOpen()) {
      ui.toggleTuningPanel(false);
    }
    if (resetCourseChunks) {
      course.reset(getCurrentSeed());
    }
    resetRunMetrics();
    placeAtStartPlaza();

    activeGhostRun = loadGhostRun(gameMode, getCurrentGhostSeedKey());
    recordGhostFrame();
    ghost.setVisible(Boolean(activeGhostRun && activeGhostRun.frames.length > 0));

    phase = 'playing';
    hasStartedOnce = true;

    ui.setMode(gameMode, dailyInfo.label);
    ui.showPlaying();
    syncMobileVisibility();
    if (!mobile.isTouchActive()) {
      camera.requestPointerLock();
    }
  }

  function restartRun(): void {
    if (phase === 'title') return;
    startRun(true);
    ui.showBanner(
      gameMode === 'daily' ? `${dailyInfo.label} Restart!` : 'New Endless Run!',
      'info',
      1400,
    );
  }

  function toggleMute(): void {
    audio.unlock();
    const muted = audio.toggleMute();
    ui.setMuted(muted);
  }

  function toggleMusic(): void {
    audio.unlock();
    const nextEnabled = !audio.isMusicEnabled();
    audio.setMusicEnabled(nextEnabled);
    profile = { ...profile, musicEnabled: nextEnabled };
    saveProfile(profile);
    ui.setMusicEnabled(nextEnabled);
    ui.syncProfile(profile);
  }

  // 4. Initialize UI with Live Tuning, Modes, Wardrobe, Leaderboard & Share Callbacks
  ui = new GameUI(physics.getConfig(), {
    onPlay: () => {
      startRun(hasStartedOnce);
    },
    onRestartRun: () => {
      restartRun();
    },
    onToggleMute: () => {
      toggleMute();
    },
    onToggleMusic: () => {
      toggleMusic();
    },
    onConfigChange: (key: keyof PhysicsConfig, value: number) => {
      physics.updateConfig({ [key]: value });
    },
    onResetConfig: () => {
      physics.updateConfig({ ...DEFAULT_PHYSICS_CONFIG });
      ui.syncSliders(physics.getConfig());
      ui.showBanner('Physics Reset to Defaults', 'info', 1400);
    },
    onTuningToggle: (isOpen: boolean) => {
      if (isOpen) {
        camera.exitPointerLock();
        mobile.reset();
      }
      syncMobileVisibility();
    },
    onModeChange: (nextMode: GameMode) => {
      dailyInfo = getDailySeedInfo();
      const changed = nextMode !== gameMode;
      gameMode = nextMode;
      ui.setMode(gameMode, dailyInfo.label);
      if (changed && phase === 'title') {
        course.reset(getCurrentSeed());
        resetRunMetrics();
        placeAtStartPlaza();
        for (let i = 0; i < 6; i++) {
          wheelState = physics.step(FIXED_DT, makeInputSnapshot(false));
        }
        character.update(FIXED_DT, 0, wheelState);
        currentBiome = environment.setBiomeProgress(0);
        ghost.setVisible(false);
      }
    },
    onSelectCosmetic: (loadout: CosmeticLoadout) => {
      profile = {
        ...profile,
        loadout: { ...loadout },
      };
      saveProfile(profile);
      character.applyCosmetics(profile.loadout);
      ui.syncProfile(profile);
    },
    onNicknameChange: (tag: string) => {
      const cleaned = tag.trim().toUpperCase().slice(0, 8) || 'YOU';
      profile = { ...profile, nickname: cleaned };
      saveProfile(profile);
      ui.syncProfile(profile);
    },
    onShareScore: (stats: GameOverStats) => copyShareText(stats),
    onRequestLeaderboard: (scope: LeaderboardScope) => {
      dailyInfo = getDailySeedInfo();
      return getLeaderboard(scope, dailyInfo.dateKey);
    },
  });

  // 5. Initial Placement at Start Plaza & Title Screen
  placeAtStartPlaza();
  lastTouchActive = mobile.isTouchActive();
  ui.setTouchMode(lastTouchActive);
  ui.setMuted(audio.isMuted());
  ui.setMusicEnabled(profile.musicEnabled);
  ui.setMode(gameMode, dailyInfo.label);
  ui.showTitle(profile, gameMode, dailyInfo.label);
  syncMobileVisibility();

  // Settle initial wheel state cleanly onto Start Plaza deck before frame 1
  for (let i = 0; i < 6; i++) {
    wheelState = physics.step(FIXED_DT, makeInputSnapshot(false));
  }
  character.update(FIXED_DT, 0, wheelState);

  // 6. Viewport Resize, Orientation, Audio Unlock & Input Listeners
  let orientationResizeTimer: number | null = null;
  function handleViewportResize(): void {
    const { w, h } = getViewportSize();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPixelRatio));
    renderer.setSize(w, h);
    camera.setResize(w, h);
  }

  window.addEventListener('resize', handleViewportResize);
  window.addEventListener('orientationchange', () => {
    handleViewportResize();
    if (orientationResizeTimer !== null) {
      window.clearTimeout(orientationResizeTimer);
    }
    orientationResizeTimer = window.setTimeout(() => {
      orientationResizeTimer = null;
      handleViewportResize();
    }, 120);
  });
  window.visualViewport?.addEventListener('resize', handleViewportResize);

  const onFirstUserGesture = (): void => {
    audio.unlock();
    syncTouchMode();
  };
  window.addEventListener('touchstart', onFirstUserGesture, { passive: true, once: true });
  window.addEventListener('pointerdown', onFirstUserGesture, { passive: true, once: true });

  canvas.addEventListener('click', () => {
    if (phase === 'playing' && !ui.isTuningOpen()) {
      audio.unlock();
      if (!mobile.isTouchActive()) {
        camera.requestPointerLock();
      }
    }
  });

  window.addEventListener('blur', () => {
    clearInputKeys();
    mobile.reset();
  });

  window.addEventListener('keydown', (e: KeyboardEvent) => {
    const editable = isEditableTarget(e.target);

    if (!editable && !e.repeat) {
      if (e.code === 'KeyT') {
        e.preventDefault();
        ui.toggleTuningPanel();
        return;
      }
      if (e.code === 'KeyM') {
        e.preventDefault();
        toggleMute();
        return;
      }
      if (
        e.code === 'KeyR' &&
        (phase === 'playing' || phase === 'stumbling' || phase === 'gameover')
      ) {
        e.preventDefault();
        restartRun();
        return;
      }
    }

    if (editable) return;

    if (phase === 'playing' || phase === 'stumbling') {
      audio.unlock();
    }

    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        if (phase === 'playing') e.preventDefault();
        keys.forward = true;
        break;
      case 'KeyS':
      case 'ArrowDown':
        if (phase === 'playing') e.preventDefault();
        keys.backward = true;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        if (phase === 'playing') e.preventDefault();
        keys.left = true;
        break;
      case 'KeyD':
      case 'ArrowRight':
        if (phase === 'playing') e.preventDefault();
        keys.right = true;
        break;
      case 'Space':
        if (phase === 'playing' || phase === 'stumbling') {
          e.preventDefault();
        }
        if (phase === 'playing' && !e.repeat) {
          keys.jumpHeld = true;
        }
        break;
      default:
        break;
    }
  });

  window.addEventListener('keyup', (e: KeyboardEvent) => {
    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        keys.forward = false;
        break;
      case 'KeyS':
      case 'ArrowDown':
        keys.backward = false;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        keys.left = false;
        break;
      case 'KeyD':
      case 'ArrowRight':
        keys.right = false;
        break;
      case 'Space':
        if (keys.jumpHeld && phase === 'playing') {
          keys.jumpJustReleased = true;
        }
        keys.jumpHeld = false;
        break;
      default:
        break;
    }
  });

  // 7. Expose Lightweight QA / Debug Handle (dev builds only)
  if (import.meta.env.DEV) {
    window.__SKYWHEEL__ = {
      getState: () => ({
        phase,
        mode: gameMode,
        biomeId: currentBiome.id,
        elapsedRunSec,
        score,
        bestScore,
        bestDistance,
        streakCount,
        streakMultiplier,
        peakMultiplier,
        feverActive: phase === 'playing' && streakMultiplier >= 3.0,
        distanceMeters: furthestMeters,
        stepsCleared,
        wedgesCollected,
        pinsKnocked,
        strikes,
        closeCalls,
        tumbles,
        zoneName: currentZoneName,
        tier: currentTier,
        segmentIndex: currentSegmentIndex,
        courseStats: course.getStats(),
        isTouchActive: mobile.isTouchActive(),
        profile,
        wheel: physics.getState(),
        config: physics.getConfig(),
      }),
      startGame: () => {
        startRun(hasStartedOnce);
      },
      teleportToSegment: (segmentIndex: number) => {
        const dest = course.teleportToSegment(Math.max(0, Math.floor(segmentIndex)));
        currentZoneName = dest.name;
        currentSegmentIndex = dest.segmentIndex;
        lastSafePos = { ...dest.spawnPos };
        lastSafeYaw = dest.spawnYaw;
        stumbleTimer = 0;
        forcedTumble = false;
        forcedGameOver = false;
        gameOverFallTimer = 0;
        physicsAccumulator = 0;
        clearInputKeys();
        mobile.reset();

        physics.setFallY(dest.fallY);
        physics.respawn(dest.spawnPos, dest.spawnYaw);
        character.reset();
        camera.resetBehind(dest.spawnYaw, dest.spawnPos);

        if (phase !== 'playing') {
          phase = 'playing';
          hasStartedOnce = true;
          ui.showPlaying();
        }
        syncMobileVisibility();
        wheelState = physics.getState();
        return dest;
      },
      triggerTestTumble: () => {
        if (phase === 'title' || phase === 'gameover') {
          phase = 'playing';
          hasStartedOnce = true;
          ui.showPlaying();
        }
        triggerTumble(physics.getState().position, true);
      },
      triggerTestSkyFall: () => {
        if (phase === 'title') {
          phase = 'playing';
          hasStartedOnce = true;
          ui.showPlaying();
        }
        triggerGameOver(physics.getState().position, true);
      },
    };
  }

  // 8. Main Fixed-Timestep Animation Loop
  let prevTimeMs = performance.now();

  function tick(nowMs: number): void {
    requestAnimationFrame(tick);

    const rawDt = (nowMs - prevTimeMs) / 1000;
    prevTimeMs = nowMs;
    const frameDt = Math.max(0.0001, Math.min(rawDt, MAX_FRAME_DT));
    totalElapsed += frameDt;

    syncTouchMode();

    if (phase === 'title') {
      physicsAccumulator = Math.min(physicsAccumulator + frameDt, FIXED_DT * 3);
      while (physicsAccumulator >= FIXED_DT) {
        wheelState = physics.step(FIXED_DT, makeInputSnapshot(false));
        physicsAccumulator -= FIXED_DT;
      }

      // Scenic sunlit camera orbit framing mouse + Start Plaza + endless sky course ahead
      const orbitAngle = 0.42 + Math.sin(totalElapsed * 0.24) * 0.52;
      const orbitRadius = 6.4;
      const anchor = course.startSpawnPos;
      camera.camera.position.set(
        anchor.x + Math.sin(orbitAngle) * orbitRadius,
        anchor.y + 2.15 + Math.sin(totalElapsed * 0.42) * 0.22,
        anchor.z + Math.cos(orbitAngle) * orbitRadius,
      );
      titleLookTarget.set(anchor.x, anchor.y + 0.82, anchor.z - 1.35);
      camera.camera.lookAt(titleLookTarget);
    } else if (phase === 'playing') {
      elapsedRunSec += frameDt;
      if (closeCallCooldown > 0) {
        closeCallCooldown = Math.max(0, closeCallCooldown - frameDt);
      }

      const touch = mobile.consumeInput();
      if (touch.jumpJustReleased) {
        pendingTouchJumpRelease = true;
      }
      physicsAccumulator = Math.min(physicsAccumulator + frameDt, FIXED_DT * 4);

      while (physicsAccumulator >= FIXED_DT && phase === 'playing') {
        const stepInput = makeInputSnapshot(true, touch, pendingTouchJumpRelease);
        wheelState = physics.step(FIXED_DT, stepInput);
        // Clear release edges immediately after first physics substep
        keys.jumpJustReleased = false;
        pendingTouchJumpRelease = false;
        physicsAccumulator -= FIXED_DT;

        if (wheelState.chargeRatio > 0.01) {
          lastCharge = wheelState.chargeRatio;
        }

        if (wheelState.justHopped) {
          audio.playHop(lastCharge);
          environment.spawnDustPuff(wheelState.position, 8);
          lastCharge = 0;
        }

        if (wheelState.justClosedCallTilt) {
          awardCloseCall(wheelState.position);
        }

        if (wheelState.landingImpact > 2.0) {
          audio.playLand(wheelState.landingImpact);
          environment.spawnDustPuff(
            wheelState.position,
            Math.min(16, Math.round(wheelState.landingImpact * 2)),
          );
          camera.triggerShake(Math.min(0.45, wheelState.landingImpact * 0.03));
          if (wheelState.landingImpact > 6.0) {
            environment.spawnCheeseCrumbs(wheelState.position, 6, 0.7);
          }
        }

        // Sky-fall ALWAYS takes priority over wheel tip-over
        if (wheelState.fellFromSky) {
          triggerGameOver(wheelState.position, false);
          break;
        }
        if (wheelState.tippedOver) {
          triggerTumble(wheelState.position, false);
          break;
        }
      }
    } else if (phase === 'stumbling') {
      elapsedRunSec += frameDt;
      physicsAccumulator = Math.min(physicsAccumulator + frameDt, FIXED_DT * 3);

      while (physicsAccumulator >= FIXED_DT && phase === 'stumbling') {
        wheelState = physics.step(FIXED_DT, makeInputSnapshot(false));
        physicsAccumulator -= FIXED_DT;

        // If the tumbling wheel rolls off an edge into the sky, end the run!
        if (wheelState.fellFromSky) {
          triggerGameOver(wheelState.position, false);
          break;
        }
      }

      if (phase === 'stumbling') {
        stumbleTimer -= frameDt;
        if (stumbleTimer <= 0) {
          forcedTumble = false;
          physics.recoverOnWheel(lastSafePos, lastSafeYaw);
          wheelState = physics.getState();
          audio.playGetUp();
          phase = 'playing';
          syncMobileVisibility();
        }
      }
    } else if (phase === 'gameover') {
      gameOverFallTimer += frameDt;
      if (gameOverFallTimer < GAMEOVER_FALL_SIM_SEC) {
        physicsAccumulator = Math.min(physicsAccumulator + frameDt, FIXED_DT * 3);
        while (physicsAccumulator >= FIXED_DT) {
          wheelState = physics.step(FIXED_DT, makeInputSnapshot(false));
          physicsAccumulator -= FIXED_DT;
        }
      }
    }

    // Stream & evaluate endless course chunks, steps, milestones, wedges, pins & obstacles
    const courseResult = course.update(
      frameDt,
      totalElapsed,
      wheelState.position,
      phase === 'playing' && wheelState.grounded,
    );
    if (phase === 'playing' || phase === 'stumbling') {
      processCourseUpdate(courseResult, phase === 'playing', frameDt);
    }

    // Dynamic Sky Biomes (smooth shader/light transition + celebratory shift banner)
    const nextBiome = environment.setBiomeProgress(phase === 'title' ? 0 : furthestMeters);
    if (nextBiome.id !== currentBiome.id) {
      currentBiome = nextBiome;
      if (phase === 'playing') {
        audio.playBiomeShift();
        ui.showBanner(`Entering ${nextBiome.name}!`, 'biome', 2400);
        environment.spawnCheckpointSparkles(wheelState.position);
      }
    }

    // Personal Best Ghost recording (5Hz) & playback
    if (phase === 'playing' || phase === 'stumbling') {
      ghostRecordTimer += frameDt;
      if (ghostRecordTimer >= GHOST_SAMPLE_INTERVAL_SEC) {
        ghostRecordTimer -= GHOST_SAMPLE_INTERVAL_SEC;
        recordGhostFrame();
      }
      if (activeGhostRun && activeGhostRun.frames.length > 0) {
        const ghostFrame = sampleGhostFrame(activeGhostRun, elapsedRunSec);
        ghost.setVisible(ghostFrame !== null);
        ghost.update(ghostFrame, totalElapsed);
      } else {
        ghost.setVisible(false);
      }
    } else {
      ghost.setVisible(false);
    }

    // Build character visual state (preserve forced QA animation flags if needed)
    let characterState: WheelPhysicsState = wheelState;
    if (phase === 'gameover' && forcedGameOver) {
      characterState = {
        ...wheelState,
        fellFromSky: true,
        isWipedOut: true,
        wipeoutReason: 'fell',
        animState: 'wipeout',
      };
    } else if (
      phase === 'stumbling' &&
      forcedTumble &&
      wheelState.animState !== 'stumble' &&
      wheelState.animState !== 'recovering'
    ) {
      const progress = Math.min(
        1,
        Math.max(0, 1 - stumbleTimer / STUMBLE_DURATION_SEC),
      );
      characterState = {
        ...wheelState,
        tippedOver: true,
        isWipedOut: true,
        wipeoutReason: 'tipped',
        recoveryProgress: progress,
        animState: progress < 0.55 ? 'stumble' : 'recovering',
      };
    }

    const feverActive = phase === 'playing' && streakMultiplier >= 3.0;
    character.setFever(feverActive);
    if (feverActive) {
      feverTrailTimer += frameDt;
      if (feverTrailTimer >= FEVER_TRAIL_INTERVAL_SEC) {
        feverTrailTimer -= FEVER_TRAIL_INTERVAL_SEC;
        environment.spawnFeverTrail(wheelState.position);
      }
    } else {
      feverTrailTimer = 0;
    }

    character.update(frameDt, totalElapsed, characterState);
    environment.update(frameDt, totalElapsed, wheelState.position);

    if (
      phase === 'playing' ||
      phase === 'stumbling' ||
      (phase === 'gameover' && gameOverFallTimer < GAMEOVER_FALL_SIM_SEC)
    ) {
      camera.update(frameDt, characterState, phase === 'playing', feverActive);
    }

    const isActivelyPlaying = phase === 'playing';
    mobile.setChargeRatio(isActivelyPlaying ? wheelState.chargeRatio : 0);
    audio.updateRolling(
      frameDt,
      isActivelyPlaying ? wheelState.speed : 0,
      isActivelyPlaying && wheelState.grounded,
      isActivelyPlaying ? wheelState.chargeRatio : 0,
    );
    audio.updateMusic(
      frameDt,
      phase === 'playing' || phase === 'stumbling',
      streakMultiplier,
      phase === 'stumbling',
    );

    // Project mouse head position to screen for the floating radial jump gauge
    character.getMouseHeadWorldPos(headWorldPos);
    const projectedHead = camera.projectToScreen(headWorldPos);
    const jumpGaugeScreenPos = {
      x: projectedHead.x + 42,
      y: projectedHead.y - 14,
      visible: projectedHead.visible && isActivelyPlaying,
    };

    ui.updateHud({
      phase,
      zoneName: currentZoneName,
      tier: currentTier,
      distanceMeters: furthestMeters,
      score,
      bestScore,
      streakMultiplier,
      elapsedSec: elapsedRunSec,
      tumbles,
      wedgesCollected,
      stepsCleared,
      speed: wheelState.speed,
      chargeRatio: isActivelyPlaying ? wheelState.chargeRatio : 0,
      grounded: wheelState.grounded,
      jumpGaugeScreenPos,
      mode: gameMode,
      biomeName: currentBiome.name,
      biomeId: currentBiome.id,
      dailyLabel: dailyInfo.label,
      feverActive,
    });

    renderer.render(scene, camera.camera);
  }

  requestAnimationFrame(tick);
}

bootstrap().catch((err: unknown) => {
  console.error('Failed to bootstrap SkyWheel:', err);
});
