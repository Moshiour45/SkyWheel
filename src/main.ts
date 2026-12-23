import * as THREE from 'three';
import { SoundEngine } from './audio';
import { FollowCamera } from './camera';
import { MouseWheelCharacter } from './character';
import { buildCourse } from './course';
import { Environment } from './environment';
import { MobileControls, type MobileInputSnapshot } from './mobile';
import { PhysicsWorld } from './physics';
import { createGameTextures } from './textures';
import {
  DEFAULT_PHYSICS_CONFIG,
  type GamePhase,
  type InputState,
  type PhysicsConfig,
  type Vec3,
  type WheelPhysicsState,
} from './types';
import { GameUI } from './ui';

const FIXED_DT = 1 / 60;
const MAX_FRAME_DT = 0.05;
const WIPEOUT_DURATION_SEC = 1.05;
const COLLECTIBLE_PICKUP_RADIUS = 1.35;

interface SkyWheelDebugHandle {
  getState: () => {
    phase: GamePhase;
    elapsedRunSec: number;
    wipeouts: number;
    wedgesCollected: number;
    totalWedges: number;
    activeCheckpointIdx: number;
    sectionName: string;
    isTouchActive: boolean;
    wheel: WheelPhysicsState;
    config: PhysicsConfig;
  };
  teleportToCheckpoint: (index: number) => {
    index: number;
    name: string;
    spawnPos: Vec3;
  };
  teleportToFinish: () => void;
  triggerTestWipeout: () => void;
  startGame: () => void;
}

declare global {
  interface Window {
    __SKYWHEEL__?: SkyWheelDebugHandle;
  }
}

function dist3(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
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

  // 2. Course, Character, Follow Camera, Procedural Audio
  const course = buildCourse(textures, physics);
  scene.add(course.group);

  const character = new MouseWheelCharacter(textures);
  scene.add(character.group);

  const camera = new FollowCamera(canvas, initialSize.w / initialSize.h);
  const audio = new SoundEngine();

  // 3. Mutable Run State
  let phase: GamePhase = 'title';
  let elapsedRunSec = 0;
  let totalElapsed = 0;
  let wipeouts = 0;
  let wedgesCollected = 0;
  let activeCheckpointIdx = 0;
  let wipeoutTimer = 0;
  let physicsAccumulator = 0;
  let lastCharge = 0;
  let forcedWipeout = false;
  let victoryConfettiTimer = 0;
  let pendingTouchJumpRelease = false;
  let lastTouchActive = mobile.isTouchActive();

  const keys = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    jumpHeld: false,
    jumpJustReleased: false,
  };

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

  function respawnAtCheckpoint(index: number): void {
    const clampedIdx = Math.max(0, Math.min(course.checkpoints.length - 1, index));
    const cp = course.checkpoints[clampedIdx];
    activeCheckpointIdx = clampedIdx;
    forcedWipeout = false;
    wipeoutTimer = 0;
    lastCharge = 0;
    physicsAccumulator = 0;
    clearInputKeys();
    mobile.reset();

    physics.setFallY(cp.fallY);
    physics.respawn(cp.spawnPos, cp.spawnYaw);
    character.reset();
    camera.resetBehind(cp.spawnYaw, cp.spawnPos);
  }

  function triggerWipeout(reason: 'tipped' | 'fell', pos: Vec3, isForced = false): void {
    if (phase === 'wipeout') return;
    phase = 'wipeout';
    forcedWipeout = isForced;
    wipeouts += 1;
    wipeoutTimer = WIPEOUT_DURATION_SEC;
    lastCharge = 0;
    keys.jumpHeld = false;
    keys.jumpJustReleased = false;
    pendingTouchJumpRelease = false;
    mobile.reset();
    syncMobileVisibility();

    audio.playWipeout();
    environment.spawnCheeseCrumbs(pos, 28, 1.3);
    camera.triggerShake(0.55);
    ui.showBanner(reason === 'tipped' ? 'Tipped Over!' : 'Wiped Out!', 'wipeout', 1000);
  }

  function startRun(): void {
    audio.unlock();
    const cp0 = course.checkpoints[0];
    phase = 'playing';
    elapsedRunSec = 0;
    wipeouts = 0;
    wedgesCollected = 0;
    activeCheckpointIdx = 0;
    victoryConfettiTimer = 0;

    for (let i = 0; i < course.checkpoints.length; i++) {
      const cp = course.checkpoints[i];
      cp.activated = i === 0;
      if (i === 0) cp.activateVisual();
    }
    for (const wedge of course.collectibles) {
      wedge.collected = false;
    }
    course.resetDynamicProps();

    respawnAtCheckpoint(0);
    ui.showPlaying();
    syncMobileVisibility();
    camera.resetBehind(cp0.spawnYaw, cp0.spawnPos);
    if (!mobile.isTouchActive()) {
      camera.requestPointerLock();
    }
  }

  function manualRespawn(): void {
    if (phase !== 'playing' && phase !== 'wipeout') return;
    audio.unlock();
    respawnAtCheckpoint(activeCheckpointIdx);
    phase = 'playing';
    syncMobileVisibility();
    ui.showBanner('Respawned', 'info', 1200);
  }

  function restartCourse(): void {
    audio.unlock();
    if (ui.isTuningOpen()) {
      ui.toggleTuningPanel(false);
    }
    startRun();
    ui.showBanner('Run Restarted', 'info', 1400);
  }

  function toggleMute(): void {
    audio.unlock();
    const muted = audio.toggleMute();
    ui.setMuted(muted);
  }

  // 4. Initialize UI with Live Tuning & Action Callbacks
  ui = new GameUI(physics.getConfig(), {
    onPlay: () => {
      startRun();
    },
    onRespawn: () => {
      manualRespawn();
    },
    onRestartCourse: () => {
      restartCourse();
    },
    onToggleMute: () => {
      toggleMute();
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
  });

  // 5. Initial Placement at Checkpoint 0 & Title State
  const cp0 = course.checkpoints[0];
  cp0.activated = true;
  cp0.activateVisual();
  respawnAtCheckpoint(0);
  lastTouchActive = mobile.isTouchActive();
  ui.setTouchMode(lastTouchActive);
  ui.setMuted(audio.isMuted());
  ui.showTitle();
  syncMobileVisibility();

  // Settle initial wheel state cleanly onto Start Plaza deck before frame 1
  let wheelState: WheelPhysicsState = physics.getState();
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
      if (e.code === 'KeyR' && (phase === 'playing' || phase === 'wipeout')) {
        e.preventDefault();
        manualRespawn();
        return;
      }
    }

    if (editable) return;

    if (phase === 'playing' || phase === 'wipeout') {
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
        if (phase === 'playing' || phase === 'wipeout') {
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
        elapsedRunSec,
        wipeouts,
        wedgesCollected,
        totalWedges: course.totalCollectibles,
        activeCheckpointIdx,
        sectionName: course.checkpoints[activeCheckpointIdx]?.name ?? 'Start Plaza',
        isTouchActive: mobile.isTouchActive(),
        wheel: physics.getState(),
        config: physics.getConfig(),
      }),
      teleportToCheckpoint: (index: number) => {
        const clampedIdx = Math.max(0, Math.min(course.checkpoints.length - 1, Math.floor(index)));
        for (let i = 0; i <= clampedIdx; i++) {
          course.checkpoints[i].activated = true;
          course.checkpoints[i].activateVisual();
        }
        respawnAtCheckpoint(clampedIdx);
        if (phase !== 'playing') {
          phase = 'playing';
          ui.showPlaying();
        }
        syncMobileVisibility();
        wheelState = physics.getState();
        const cp = course.checkpoints[clampedIdx];
        return {
          index: clampedIdx,
          name: cp.name,
          spawnPos: { ...cp.spawnPos },
        };
      },
      teleportToFinish: () => {
        const lastCpIdx = course.checkpoints.length - 1;
        for (let i = 0; i <= lastCpIdx; i++) {
          course.checkpoints[i].activated = true;
          course.checkpoints[i].activateVisual();
        }
        activeCheckpointIdx = lastCpIdx;
        const lastCp = course.checkpoints[lastCpIdx];
        const fz = course.finishZone.position;
        const targetPos: Vec3 = { x: fz.x, y: fz.y + 0.05, z: fz.z };
        forcedWipeout = false;
        wipeoutTimer = 0;
        clearInputKeys();
        mobile.reset();
        physics.setFallY(lastCp.fallY);
        physics.respawn(targetPos, 0);
        character.reset();
        camera.resetBehind(0, targetPos);
        phase = 'playing';
        ui.showPlaying();
        syncMobileVisibility();
        wheelState = physics.getState();
      },
      triggerTestWipeout: () => {
        if (phase === 'title' || phase === 'victory') {
          phase = 'playing';
          ui.showPlaying();
        }
        const st = physics.getState();
        triggerWipeout('tipped', st.position, true);
      },
      startGame: () => {
        startRun();
      },
    };
  }

  // Scratch vectors to avoid per-frame allocations
  const headWorldPos = new THREE.Vector3();
  const titleLookTarget = new THREE.Vector3();

  // 8. Main Fixed-Timestep Animation Loop
  let prevTimeMs = performance.now();

  function tick(nowMs: number): void {
    requestAnimationFrame(tick);

    const rawDt = (nowMs - prevTimeMs) / 1000;
    prevTimeMs = nowMs;
    const frameDt = Math.max(0.0001, Math.min(rawDt, MAX_FRAME_DT));
    totalElapsed += frameDt;

    // Dynamically sync UI touch layout when a hybrid device or DevTools triggers first touch
    syncTouchMode();

    if (phase === 'title') {
      // Keep physics alive at rest on Start Plaza so wheel & props stay grounded
      physicsAccumulator = Math.min(physicsAccumulator + frameDt, FIXED_DT * 3);
      while (physicsAccumulator >= FIXED_DT) {
        wheelState = physics.step(FIXED_DT, makeInputSnapshot(false));
        physicsAccumulator -= FIXED_DT;
      }

      // Scenic sunlit camera orbit framing mouse + Start Plaza + sky course ahead
      const orbitAngle = 0.42 + Math.sin(totalElapsed * 0.24) * 0.52;
      const orbitRadius = 6.4;
      const anchor = cp0.spawnPos;
      camera.camera.position.set(
        anchor.x + Math.sin(orbitAngle) * orbitRadius,
        anchor.y + 2.15 + Math.sin(totalElapsed * 0.42) * 0.22,
        anchor.z + Math.cos(orbitAngle) * orbitRadius,
      );
      titleLookTarget.set(anchor.x, anchor.y + 0.82, anchor.z - 1.35);
      camera.camera.lookAt(titleLookTarget);
    } else if (phase === 'playing') {
      elapsedRunSec += frameDt;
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

        if (wheelState.isWipedOut) {
          triggerWipeout(wheelState.wipeoutReason ?? 'fell', wheelState.position, false);
          break;
        }
      }

      // Checkpoints, Collectibles & Finish Zone (only while still playing)
      if (phase === 'playing') {
        const pos = wheelState.position;

        // Checkpoints
        for (let i = 0; i < course.checkpoints.length; i++) {
          const cp = course.checkpoints[i];
          if (!cp.activated && dist3(pos, cp.triggerPos) <= cp.triggerRadius) {
            cp.activated = true;
            cp.activateVisual();
            activeCheckpointIdx = i;
            physics.setFallY(cp.fallY);
            audio.playCheckpoint();
            environment.spawnCheckpointSparkles(cp.triggerPos);
            ui.showBanner(`Checkpoint: ${cp.name}`, 'checkpoint', 2200);
          }
        }

        // Collectible Golden Swiss Cheese Wedges
        for (let i = 0; i < course.collectibles.length; i++) {
          const wedge = course.collectibles[i];
          if (!wedge.collected && dist3(pos, wedge.position) <= COLLECTIBLE_PICKUP_RADIUS) {
            wedge.collected = true;
            wedge.collectVisual();
            wedgesCollected += 1;
            audio.playCollectWedge();
            environment.spawnCheeseCrumbs(wedge.position, 10, 0.8);
          }
        }

        // Summit Finish Zone
        if (dist3(pos, course.finishZone.position) <= course.finishZone.radius) {
          phase = 'victory';
          victoryConfettiTimer = 1.8;
          clearInputKeys();
          mobile.reset();
          syncMobileVisibility();
          camera.exitPointerLock();
          audio.playVictory();
          environment.spawnVictoryConfetti(course.finishZone.position);
          ui.showVictory(
            elapsedRunSec,
            wipeouts,
            wedgesCollected,
            course.totalCollectibles,
          );
        }
      }
    } else if (phase === 'wipeout') {
      // Keep tumbling cheese wheel & dynamic props alive during wipeout pause
      physicsAccumulator = Math.min(physicsAccumulator + frameDt, FIXED_DT * 3);
      while (physicsAccumulator >= FIXED_DT) {
        wheelState = physics.step(FIXED_DT, makeInputSnapshot(false));
        physicsAccumulator -= FIXED_DT;
      }

      wipeoutTimer -= frameDt;
      if (wipeoutTimer <= 0) {
        respawnAtCheckpoint(activeCheckpointIdx);
        wheelState = physics.getState();
        phase = 'playing';
        syncMobileVisibility();
      }
    } else if (phase === 'victory') {
      // Gentle celebratory orbit around Summit Arch + periodic confetti bursts
      physicsAccumulator = Math.min(physicsAccumulator + frameDt, FIXED_DT * 3);
      while (physicsAccumulator >= FIXED_DT) {
        wheelState = physics.step(FIXED_DT, makeInputSnapshot(false));
        physicsAccumulator -= FIXED_DT;
      }

      victoryConfettiTimer -= frameDt;
      if (victoryConfettiTimer <= 0) {
        victoryConfettiTimer = 2.4;
        environment.spawnVictoryConfetti(course.finishZone.position);
      }

      const fz = course.finishZone.position;
      const vAngle = totalElapsed * 0.36;
      camera.camera.position.set(
        fz.x + Math.sin(vAngle) * 7.8,
        fz.y + 3.1 + Math.sin(totalElapsed * 0.5) * 0.25,
        fz.z + Math.cos(vAngle) * 7.8,
      );
      titleLookTarget.set(fz.x, fz.y + 0.9, fz.z);
      camera.camera.lookAt(titleLookTarget);
    }

    // Update character visual state (inject wipeout animation flag for forced QA wipeout)
    const characterState: WheelPhysicsState =
      phase === 'wipeout' && forcedWipeout
        ? { ...wheelState, isWipedOut: true, animState: 'wipeout', wipeoutReason: 'tipped' }
        : wheelState;

    character.update(frameDt, totalElapsed, characterState);
    course.update(frameDt, totalElapsed);
    environment.update(frameDt, totalElapsed, wheelState.position);

    if (phase === 'playing' || phase === 'wipeout') {
      camera.update(frameDt, wheelState, phase === 'playing');
    }

    const isActivelyPlaying = phase === 'playing';
    mobile.setChargeRatio(isActivelyPlaying ? wheelState.chargeRatio : 0);
    audio.updateRolling(
      frameDt,
      isActivelyPlaying ? wheelState.speed : 0,
      isActivelyPlaying && wheelState.grounded,
      isActivelyPlaying ? wheelState.chargeRatio : 0,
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
      sectionName: course.checkpoints[activeCheckpointIdx]?.name ?? 'Start Plaza',
      elapsedSec: elapsedRunSec,
      wipeouts,
      wedgesCollected,
      totalWedges: course.totalCollectibles,
      speed: wheelState.speed,
      chargeRatio: isActivelyPlaying ? wheelState.chargeRatio : 0,
      grounded: wheelState.grounded,
      jumpGaugeScreenPos,
    });

    renderer.render(scene, camera.camera);
  }

  requestAnimationFrame(tick);
}

bootstrap().catch((err: unknown) => {
  console.error('Failed to bootstrap SkyWheel:', err);
});
