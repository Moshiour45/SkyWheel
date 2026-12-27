import * as THREE from 'three';
import type {
  DifficultyTierInfo,
  EndlessCourseController,
  EndlessCourseUpdateResult,
  GameTextures,
  Vec3,
} from './types';
import {
  buildCourseChunk,
  chooseNextArchetype,
  CourseAssetPool,
  disposeCourseChunk,
  getTierInfo,
  type ChunkArchetype,
  type ChunkCursor,
  type CourseChunk,
  type EndlessCoursePhysicsAdapter,
} from './courseChunks';

export type { EndlessCoursePhysicsAdapter } from './courseChunks';

const CHUNKS_BEHIND = 2;
const CHUNKS_AHEAD = 6;
const WEDGE_PICKUP_RADIUS = 1.4;
const WEDGE_PICKUP_RADIUS_SQ = WEDGE_PICKUP_RADIUS * WEDGE_PICKUP_RADIUS;
const PIN_TILT_COS_THRESHOLD = Math.cos((35 * Math.PI) / 180); // ~0.81915 (>35 deg tilt)
const PIN_MOVE_DIST_SQ = 0.45 * 0.45; // 0.2025 m^2 (>0.45m displacement)
const PIN_CHECK_RANGE_SQ = 24 * 24;
const FALL_Y_OFFSET = 11.0;
const RECOVERY_WHEEL_CLEARANCE = 0.72;
const RECOVERY_EDGE_MARGIN = 0.65;
const BOOST_PAD_COOLDOWN = 1.5;
const BOUNCE_PAD_COOLDOWN = 0.5;
const EDGE_DANGER_MAX_HALF_WIDTH = 2.105; // width <= 4.2m
const EDGE_DANGER_MARGIN = 0.38;

const scratchEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const scratchQuat = new THREE.Quaternion();

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function createMulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeFreshSeed(): number {
  return ((Date.now() & 0xffffffff) ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
}

/**
 * Projects (px, pz) onto the closest spine segment across active chunks, returning
 * the active chunk, continuous forward distance along the course spine, and tier info.
 */
function locatePlayerOnCourse(
  chunks: readonly CourseChunk[],
  playerPos: Vec3,
): { activeChunk: CourseChunk; spineDist: number } {
  let bestChunk = chunks[0];
  let bestDistSq = Infinity;
  let bestSpineDist = chunks[0].entryCursor.distance;

  for (let c = 0; c < chunks.length; c++) {
    const chunk = chunks[c];
    const samples = chunk.spineSamples;
    if (samples.length === 0) continue;

    if (samples.length === 1) {
      const s = samples[0];
      const dx = playerPos.x - s.x;
      const dz = playerPos.z - s.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestChunk = chunk;
        bestSpineDist = s.dist;
      }
      continue;
    }

    for (let i = 0; i < samples.length - 1; i++) {
      const a = samples[i];
      const b = samples[i + 1];
      const abx = b.x - a.x;
      const abz = b.z - a.z;
      const abLenSq = abx * abx + abz * abz;
      let t = 0;
      if (abLenSq > 1e-6) {
        t = clamp(((playerPos.x - a.x) * abx + (playerPos.z - a.z) * abz) / abLenSq, 0, 1);
      }
      const projX = a.x + abx * t;
      const projZ = a.z + abz * t;
      const projY = lerp(a.y, b.y, t);
      const dx = playerPos.x - projX;
      const dz = playerPos.z - projZ;
      const dy = playerPos.y - projY;
      // Primarily horizontal distance with tiny vertical tie-breaker
      const scoreSq = dx * dx + dz * dz + dy * dy * 0.08;
      if (scoreSq < bestDistSq) {
        bestDistSq = scoreSq;
        bestChunk = chunk;
        bestSpineDist = lerp(a.dist, b.dist, t);
      }
    }
  }

  return { activeChunk: bestChunk, spineDist: bestSpineDist };
}

/**
 * Finds the nearest safe point centered inside a real solid deck/ramp surface
 * so wheel-fall get-up recovery never places the wheel over empty air.
 */
function computeSafeRecovery(
  chunks: readonly CourseChunk[],
  activeSegmentIndex: number,
  playerPos: Vec3,
  fallbackChunk: CourseChunk,
): { pos: Vec3; yaw: number } {
  let bestScore = Infinity;
  let bestPos: Vec3 = { ...fallbackChunk.spawnPos };
  let bestYaw = fallbackChunk.spawnYaw;

  for (let c = 0; c < chunks.length; c++) {
    const chunk = chunks[c];
    if (Math.abs(chunk.segmentIndex - activeSegmentIndex) > 1) continue;

    for (let i = 0; i < chunk.stepZones.length; i++) {
      const zone = chunk.stepZones[i];
      const dx = playerPos.x - zone.centerX;
      const dz = playerPos.z - zone.centerZ;
      const rightX = Math.cos(zone.yaw);
      const rightZ = -Math.sin(zone.yaw);
      const fwdX = -Math.sin(zone.yaw);
      const fwdZ = -Math.cos(zone.yaw);

      const localX = dx * rightX + dz * rightZ;
      const localAlong = dx * fwdX + dz * fwdZ;

      const safeHalfW = Math.max(0, zone.halfWidth - RECOVERY_EDGE_MARGIN);
      const safeHalfL = Math.max(0, zone.halfLength - RECOVERY_EDGE_MARGIN);
      const clampedX = clamp(localX, -safeHalfW, safeHalfW);
      const clampedAlong = clamp(localAlong, -safeHalfL, safeHalfL);

      const worldX = zone.centerX + rightX * clampedX + fwdX * clampedAlong;
      const worldZ = zone.centerZ + rightZ * clampedX + fwdZ * clampedAlong;
      const frac = clamp(
        (clampedAlong + zone.halfLength) / Math.max(0.01, zone.halfLength * 2),
        0,
        1,
      );
      const surfaceY = lerp(zone.startTopY, zone.endTopY, frac);
      const worldY = surfaceY + RECOVERY_WHEEL_CLEARANCE;

      const distHorizSq =
        (playerPos.x - worldX) * (playerPos.x - worldX) +
        (playerPos.z - worldZ) * (playerPos.z - worldZ);
      const dy = playerPos.y - worldY;
      // Slightly prefer wide solid decks over narrow seesaws / bonus beams
      const safetyPenalty = zone.isSafeRecovery ? 0 : 2.25;
      const score = distHorizSq + dy * dy * 0.25 + safetyPenalty;

      if (score < bestScore) {
        bestScore = score;
        bestPos = { x: worldX, y: worldY, z: worldZ };
        bestYaw = zone.yaw;
      }
    }
  }

  return { pos: bestPos, yaw: bestYaw };
}

export function createEndlessCourse(
  textures: GameTextures,
  physics: EndlessCoursePhysicsAdapter,
  initialSeed?: number,
): EndlessCourseController {
  const group = new THREE.Group();
  group.name = 'SkyWheelEndlessCourse';

  const pool = new CourseAssetPool(textures);
  const chunks: CourseChunk[] = [];

  let currentSeed: number | undefined = initialSeed;
  let rng = createMulberry32(initialSeed !== undefined ? initialSeed : makeFreshSeed());
  let highestSegment = -1;
  let totalDisposedChunks = 0;
  let prevArchetype: ChunkArchetype | null = null;
  let nextCursor: ChunkCursor = { x: 0, y: 0, z: 3.5, yaw: 0, distance: 0 };

  let stepIdCounter = 0;
  let wedgeIdCounter = 0;
  let pinIdCounter = 0;
  let boostPadIdCounter = 0;
  let bouncePadIdCounter = 0;
  let forwardProgressMeters = 0;
  let disposed = false;

  const allocators = {
    nextStepId: () => ++stepIdCounter,
    nextWedgeId: () => ++wedgeIdCounter,
    nextPinId: () => ++pinIdCounter,
    nextBoostPadId: () => ++boostPadIdCounter,
    nextBouncePadId: () => ++bouncePadIdCounter,
  };

  function spawnNextChunk(): CourseChunk {
    const segIdx = highestSegment + 1;
    const archetype = chooseNextArchetype(segIdx, prevArchetype, rng);
    const chunk = buildCourseChunk({
      segmentIndex: segIdx,
      archetype,
      entryCursor: nextCursor,
      pool,
      physics,
      rng,
      allocators,
    });

    chunks.push(chunk);
    group.add(chunk.group);

    highestSegment = segIdx;
    prevArchetype = archetype;
    nextCursor = { ...chunk.exitCursor };
    return chunk;
  }

  function despawnBefore(minKeepSegment: number): void {
    while (chunks.length > 0 && chunks[0].segmentIndex < minKeepSegment) {
      const old = chunks.shift()!;
      group.remove(old.group);
      disposeCourseChunk(old, physics);
      totalDisposedChunks += 1;
    }
  }

  function clearAllChunks(): void {
    while (chunks.length > 0) {
      const old = chunks.pop()!;
      group.remove(old.group);
      disposeCourseChunk(old, physics);
      totalDisposedChunks += 1;
    }
  }

  function initializeFreshRun(seed?: number): void {
    clearAllChunks();
    const effectiveSeed = seed !== undefined ? seed : makeFreshSeed();
    rng = createMulberry32(effectiveSeed);
    highestSegment = -1;
    prevArchetype = null;
    nextCursor = { x: 0, y: 0, z: 3.5, yaw: 0, distance: 0 };
    stepIdCounter = 0;
    wedgeIdCounter = 0;
    pinIdCounter = 0;
    boostPadIdCounter = 0;
    bouncePadIdCounter = 0;
    forwardProgressMeters = 0;

    // Build Start Plaza (Segment 0) + 6 chunks ahead
    while (highestSegment < CHUNKS_AHEAD) {
      spawnNextChunk();
    }
  }

  // Initial stream at creation
  initializeFreshRun(initialSeed);

  const startSpawnPos: Vec3 = { x: 0, y: 0.72, z: 3.5 };
  const startSpawnYaw = 0;
  const startFallY = -FALL_Y_OFFSET;

  function animateChunk(chunk: CourseChunk, safeDt: number, elapsed: number): void {
    // 1. Flickering torches
    const flames = chunk.flames;
    for (let i = 0; i < flames.length; i++) {
      const f = flames[i];
      const t = elapsed * 9.5 + f.phase;
      const flickerY = 1.0 + Math.sin(t) * 0.14 + Math.sin(t * 2.3) * 0.08;
      const flickerXZ = 1.0 + Math.cos(t * 1.7) * 0.09;
      f.outer.scale.set(flickerXZ, flickerY, flickerXZ);
      f.outer.position.y = f.baseY + 0.11 * flickerY;
      f.outer.rotation.z = Math.sin(t * 0.85) * 0.09;

      const innerScale = 0.92 + Math.sin(t * 1.9 + 1.0) * 0.12;
      f.inner.scale.set(innerScale, innerScale * flickerY, innerScale);
      f.inner.position.y = f.baseY + 0.08 * flickerY;

      const haloScale = 0.95 + Math.sin(t * 1.3) * 0.12;
      f.halo.scale.setScalar(haloScale);
    }

    // 2. Twinkling string lights
    const bulbs = chunk.bulbs;
    for (let i = 0; i < bulbs.length; i++) {
      const b = bulbs[i];
      b.halo.scale.setScalar(0.92 + Math.sin(elapsed * 3.1 + b.phase) * 0.12);
    }

    // 3. Golden Swiss cheese wedges (bob, spin, snappy pop-out)
    const wedges = chunk.wedges;
    for (let i = 0; i < wedges.length; i++) {
      const w = wedges[i];
      if (w.popping) {
        w.popProgress += safeDt * 4.6;
        if (w.popProgress >= 1) {
          w.popping = false;
          w.root.visible = false;
        } else {
          const p = w.popProgress;
          const popScale =
            p < 0.35 ? 1 + (p / 0.35) * 0.55 : Math.max(0.001, 1.55 * (1 - (p - 0.35) / 0.65));
          w.root.scale.setScalar(popScale);
          w.root.position.y = w.baseY + p * 0.92;
          w.root.rotation.y += safeDt * 12.0;
        }
        continue;
      }

      if (!w.root.visible) continue;

      w.root.position.y = w.baseY + Math.sin(elapsed * 2.6 + w.phase) * 0.18;
      w.root.rotation.y = elapsed * 1.85 + w.phase;
      w.ring.scale.setScalar(0.92 + Math.sin(elapsed * 3.8 + w.phase) * 0.1);
    }

    // 4. Milestone pennant flag & lantern glow pulse
    const ms = chunk.milestone;
    if (ms) {
      const flutterSpeed = ms.triggered ? 5.2 : 2.6;
      const flutterAmp = ms.triggered ? 0.22 : 0.09;
      ms.flagPivot.rotation.y = Math.sin(elapsed * flutterSpeed + ms.phase) * flutterAmp;
      ms.lanternCore.rotation.y = elapsed * (ms.triggered ? 2.4 : 0.8) + ms.phase;

      if (ms.activatePulse > 0) {
        ms.activatePulse = Math.max(0, ms.activatePulse - safeDt * 1.4);
        ms.beaconRing.scale.setScalar(1 + (1 - ms.activatePulse) * 0.65);
      } else {
        ms.beaconRing.scale.setScalar(1 + Math.sin(elapsed * 2.8 + ms.phase) * 0.05);
      }
    }

    // 5. Sync dynamic seesaw planks from Rapier bodies
    const seesaws = chunk.seesaws;
    for (let i = 0; i < seesaws.length; i++) {
      const s = seesaws[i];
      const pos = s.body.translation();
      const rot = s.body.rotation();
      s.group.position.set(pos.x, pos.y, pos.z);
      s.group.quaternion.set(rot.x, rot.y, rot.z, rot.w);
    }

    // 6. Sync dynamic bowling pins from Rapier bodies
    const pins = chunk.pins;
    for (let i = 0; i < pins.length; i++) {
      const pin = pins[i];
      const pos = pin.body.translation();
      const rot = pin.body.rotation();
      pin.mesh.position.set(pos.x, pos.y, pos.z);
      pin.mesh.quaternion.set(rot.x, rot.y, rot.z, rot.w);
    }

    // 7. Animate Butter Boost Pad chevrons & cooldowns
    const boostPads = chunk.boostPads;
    for (let i = 0; i < boostPads.length; i++) {
      const pad = boostPads[i];
      if (pad.cooldown > 0) {
        pad.cooldown = Math.max(0, pad.cooldown - safeDt);
      }
      const chevrons = pad.chevrons;
      for (let j = 0; j < chevrons.length; j++) {
        const wave = ((elapsed * 2.2 + pad.phase + j * 0.333) % 1 + 1) % 1;
        // Flow forward from +halfLength*0.65 to -halfLength*0.65
        const zSpan = pad.halfLength * 1.3;
        chevrons[j].position.z = zSpan * 0.5 - wave * zSpan;
        const pulse = 0.85 + Math.sin(wave * Math.PI) * 0.35;
        chevrons[j].scale.set(pulse, 1, pulse);
      }
    }

    // 8. Animate Trampoline Cracker Bounce Pads (compression/rebound spring & cooldown)
    const bouncePads = chunk.bouncePads;
    for (let i = 0; i < bouncePads.length; i++) {
      const pad = bouncePads[i];
      if (pad.cooldown > 0) {
        pad.cooldown = Math.max(0, pad.cooldown - safeDt);
      }
      if (pad.animProgress > 0) {
        pad.animProgress += safeDt * 2.5;
        if (pad.animProgress >= 1) {
          pad.animProgress = 0;
          pad.padVisual.scale.set(1, 1, 1);
          pad.padVisual.position.y = 0.16;
        } else {
          const p = pad.animProgress;
          const damped = Math.exp(-p * 3.2) * Math.sin(p * Math.PI * 3.2);
          const scaleY = clamp(1 - damped * 0.52, 0.45, 1.48);
          const scaleXZ = clamp(1 + damped * 0.16, 0.88, 1.18);
          pad.padVisual.scale.set(scaleXZ, scaleY, scaleXZ);
          pad.padVisual.position.y = Math.max(0.05, 0.16 - damped * 0.14);
        }
      } else {
        const idleBob = Math.sin(elapsed * 3.2 + pad.phase) * 0.012;
        pad.padVisual.position.y = 0.16 + idleBob;
      }
    }

    // 9. Update Moving Cloud-Ferry kinematic platforms
    const ferries = chunk.ferries;
    for (let i = 0; i < ferries.length; i++) {
      const f = ferries[i];
      const offset = Math.sin(elapsed * f.speed + f.phase) * f.amplitude;
      const nx = f.baseCenter.x + f.moveAxis.x * offset;
      const ny = f.baseCenter.y;
      const nz = f.baseCenter.z + f.moveAxis.z * offset;
      f.body.setNextKinematicTranslation({ x: nx, y: ny, z: nz });
      f.group.position.set(nx, ny, nz);
      f.stepZone.centerX = nx;
      f.stepZone.centerZ = nz;
    }

    // 10. Update Swinging Pendulum kinematic hazards
    const pendulums = chunk.pendulums;
    for (let i = 0; i < pendulums.length; i++) {
      const p = pendulums[i];
      const angle = Math.sin(elapsed * p.speed + p.phase) * p.maxAngle;
      p.pivotGroup.rotation.set(0, p.yaw, angle, 'YXZ');

      const localX = Math.sin(angle) * p.armLength;
      const localY = -Math.cos(angle) * p.armLength;
      const rightX = Math.cos(p.yaw);
      const rightZ = -Math.sin(p.yaw);

      p.body.setNextKinematicTranslation({
        x: p.pivotPos.x + rightX * localX,
        y: p.pivotPos.y + localY,
        z: p.pivotPos.z + rightZ * localX,
      });
      scratchEuler.set(0, p.yaw, angle, 'YXZ');
      scratchQuat.setFromEuler(scratchEuler);
      p.body.setNextKinematicRotation({
        x: scratchQuat.x,
        y: scratchQuat.y,
        z: scratchQuat.z,
        w: scratchQuat.w,
      });
    }
  }

  function update(
    dt: number,
    elapsed: number,
    playerPos: Vec3,
    playerGrounded: boolean,
  ): EndlessCourseUpdateResult {
    const safeDt = Math.min(Math.max(dt, 0), 0.1);

    const newSteps: { id: number; worldPos: Vec3; isGapLanding: boolean }[] = [];
    const newMilestones: { segmentIndex: number; name: string; worldPos: Vec3 }[] = [];
    const newWedges: { id: number; worldPos: Vec3 }[] = [];
    const newPins: { id: number; worldPos: Vec3 }[] = [];
    const newStrikes: { id: number; worldPos: Vec3 }[] = [];
    const boostPadHits: { id: number; worldPos: Vec3; dirYaw: number }[] = [];
    const bouncePadHits: { id: number; worldPos: Vec3; impulse: number }[] = [];
    let nearEdgeDanger = false;

    if (disposed || chunks.length === 0) {
      const fallbackTier: DifficultyTierInfo = getTierInfo(0);
      return {
        newSteps,
        newMilestones,
        newWedges,
        newPins,
        newStrikes,
        boostPadHits,
        bouncePadHits,
        nearEdgeDanger,
        tierInfo: fallbackTier,
        fallY: startFallY,
        safeRecoveryPos: { ...startSpawnPos },
        safeRecoveryYaw: startSpawnYaw,
        forwardProgressMeters,
      };
    }

    // 1. Locate player along active course spine & update monotonic forward progress
    const { activeChunk, spineDist } = locatePlayerOnCourse(chunks, playerPos);
    if (spineDist > forwardProgressMeters) {
      forwardProgressMeters = spineDist;
    }

    // 2. Stream ahead (6 chunks) & cleanly despawn behind (keep 2 chunks)
    const targetHighest = activeChunk.segmentIndex + CHUNKS_AHEAD;
    while (highestSegment < targetHighest) {
      spawnNextChunk();
    }
    const minKeepSegment = Math.max(0, activeChunk.segmentIndex - CHUNKS_BEHIND);
    despawnBefore(minKeepSegment);

    // 3. Animate chunks & detect step zones, milestones, cheese wedges, and knocked pins
    for (let c = 0; c < chunks.length; c++) {
      const chunk = chunks[c];
      animateChunk(chunk, safeDt, elapsed);

      const segDelta = Math.abs(chunk.segmentIndex - activeChunk.segmentIndex);
      if (segDelta > 1) continue;

      // 3a. Per-step / platform / ramp / seesaw detection + Edge-Rider danger signal (only when grounded!)
      if (playerGrounded) {
        const zones = chunk.stepZones;
        for (let i = 0; i < zones.length; i++) {
          const z = zones[i];
          if (playerPos.y < z.minTopY - 0.35 || playerPos.y > z.maxTopY + 1.85) continue;

          const dx = playerPos.x - z.centerX;
          const dz = playerPos.z - z.centerZ;
          const rightX = Math.cos(z.yaw);
          const rightZ = -Math.sin(z.yaw);
          const fwdX = -Math.sin(z.yaw);
          const fwdZ = -Math.cos(z.yaw);
          const localX = dx * rightX + dz * rightZ;
          const localAlong = dx * fwdX + dz * fwdZ;

          if (
            !z.visited &&
            Math.abs(localX) <= z.halfWidth + 0.35 &&
            Math.abs(localAlong) <= z.halfLength + 0.35
          ) {
            z.visited = true;
            newSteps.push({
              id: z.id,
              worldPos: { x: playerPos.x, y: playerPos.y + 0.55, z: playerPos.z },
              isGapLanding: z.isGapLanding,
            });
          }

          // Edge-Rider Close-Call signal: narrow deck/bridge (width <= 4.2m) & within 0.38m of edge
          if (
            !nearEdgeDanger &&
            z.halfWidth <= EDGE_DANGER_MAX_HALF_WIDTH &&
            Math.abs(localAlong) <= z.halfLength + 0.25 &&
            Math.abs(localX) <= z.halfWidth + 0.25 &&
            Math.abs(localX) >= Math.max(0, z.halfWidth - EDGE_DANGER_MARGIN)
          ) {
            nearEdgeDanger = true;
          }
        }
      }

      // 3b. Milestone gate detection (lantern + pennant lights up gold)
      const ms = chunk.milestone;
      if (ms && !ms.triggered) {
        const mdx = playerPos.x - ms.triggerPos.x;
        const mdz = playerPos.z - ms.triggerPos.z;
        const mdy = Math.abs(playerPos.y - ms.triggerPos.y);
        const withinGate =
          mdx * mdx + mdz * mdz <= ms.triggerRadius * ms.triggerRadius && mdy < 4.5;
        const passedGateAlongSpine =
          chunk.segmentIndex <= activeChunk.segmentIndex && spineDist >= ms.spineDist;

        if (withinGate || passedGateAlongSpine) {
          ms.triggered = true;
          ms.activatePulse = 1.0;
          ms.lanternCore.material = pool.milestoneLanternLitMat;
          ms.flagMesh.material = pool.milestoneFlagLitMat;
          ms.beaconRing.material = pool.milestoneRingLitMat;
          newMilestones.push({
            segmentIndex: ms.segmentIndex,
            name: ms.name,
            worldPos: {
              x: ms.triggerPos.x,
              y: ms.triggerPos.y + 1.25,
              z: ms.triggerPos.z,
            },
          });
        }
      }

      // 3c. Golden Swiss cheese wedge collection (pickup radius 1.4m)
      const wedges = chunk.wedges;
      for (let i = 0; i < wedges.length; i++) {
        const w = wedges[i];
        if (w.collected) continue;
        const wdx = playerPos.x - w.position.x;
        const wdy = playerPos.y - w.position.y;
        const wdz = playerPos.z - w.position.z;
        if (wdx * wdx + wdy * wdy + wdz * wdz <= WEDGE_PICKUP_RADIUS_SQ) {
          w.collected = true;
          w.popping = true;
          w.popProgress = 0;
          newWedges.push({
            id: w.id,
            worldPos: { ...w.position },
          });
        }
      }

      // 3d. Knockable bowling pin detection (>35 deg tilt OR >0.45m displacement, scored once!)
      const pins = chunk.pins;
      for (let i = 0; i < pins.length; i++) {
        const pin = pins[i];
        if (pin.knocked) continue;

        const rangeDx = playerPos.x - pin.initialPos.x;
        const rangeDz = playerPos.z - pin.initialPos.z;
        if (rangeDx * rangeDx + rangeDz * rangeDz > PIN_CHECK_RANGE_SQ) continue;

        const pPos = pin.body.translation();
        const pRot = pin.body.rotation();
        // Local +Y vector rotated by quaternion pRot has Y component = 1 - 2*(qx^2 + qz^2) = cos(tiltAngle)
        const upY = 1 - 2 * (pRot.x * pRot.x + pRot.z * pRot.z);
        const ddx = pPos.x - pin.initialPos.x;
        const ddy = pPos.y - pin.initialPos.y;
        const ddz = pPos.z - pin.initialPos.z;
        const movedSq = ddx * ddx + ddy * ddy + ddz * ddz;

        if (upY < PIN_TILT_COS_THRESHOLD || movedSq > PIN_MOVE_DIST_SQ) {
          pin.knocked = true;
          chunk.pinKnockedCount += 1;
          newPins.push({
            id: pin.id,
            worldPos: { x: pPos.x, y: pPos.y + 0.35, z: pPos.z },
          });

          if (
            !chunk.strikeEmitted &&
            chunk.pins.length >= 6 &&
            chunk.pinKnockedCount >= chunk.pins.length
          ) {
            chunk.strikeEmitted = true;
            newStrikes.push({
              id: chunk.segmentIndex,
              worldPos: chunk.strikeWorldPos
                ? { ...chunk.strikeWorldPos }
                : { x: pPos.x, y: pPos.y + 0.9, z: pPos.z },
            });
          }
        }
      }

      // 3e. Butter Boost Pad detection (1.5s re-trigger cooldown)
      if (playerGrounded) {
        const boostPads = chunk.boostPads;
        for (let i = 0; i < boostPads.length; i++) {
          const pad = boostPads[i];
          if (pad.cooldown > 0) continue;
          if (playerPos.y < pad.topY - 0.35 || playerPos.y > pad.topY + 1.5) continue;

          const dx = playerPos.x - pad.center.x;
          const dz = playerPos.z - pad.center.z;
          const rightX = Math.cos(pad.yaw);
          const rightZ = -Math.sin(pad.yaw);
          const fwdX = -Math.sin(pad.yaw);
          const fwdZ = -Math.cos(pad.yaw);
          const localX = dx * rightX + dz * rightZ;
          const localAlong = dx * fwdX + dz * fwdZ;

          if (
            Math.abs(localX) <= pad.halfWidth + 0.3 &&
            Math.abs(localAlong) <= pad.halfLength + 0.25
          ) {
            pad.cooldown = BOOST_PAD_COOLDOWN;
            boostPadHits.push({
              id: pad.id,
              worldPos: { x: playerPos.x, y: pad.topY + 0.45, z: playerPos.z },
              dirYaw: pad.yaw,
            });
          }
        }
      }

      // 3f. Trampoline Cracker Bounce Pad detection (0.5s cooldown + visual compress/rebound)
      const bouncePads = chunk.bouncePads;
      for (let i = 0; i < bouncePads.length; i++) {
        const pad = bouncePads[i];
        if (pad.cooldown > 0) continue;
        const maxTriggerY = pad.topY + (playerGrounded ? 1.45 : 1.05);
        if (playerPos.y < pad.topY - 0.3 || playerPos.y > maxTriggerY) continue;

        const dx = playerPos.x - pad.center.x;
        const dz = playerPos.z - pad.center.z;
        const rightX = Math.cos(pad.yaw);
        const rightZ = -Math.sin(pad.yaw);
        const fwdX = -Math.sin(pad.yaw);
        const fwdZ = -Math.cos(pad.yaw);
        const localX = dx * rightX + dz * rightZ;
        const localAlong = dx * fwdX + dz * fwdZ;

        if (
          Math.abs(localX) <= pad.halfWidth + 0.35 &&
          Math.abs(localAlong) <= pad.halfLength + 0.35
        ) {
          pad.cooldown = BOUNCE_PAD_COOLDOWN;
          pad.animProgress = 0.001;
          bouncePadHits.push({
            id: pad.id,
            worldPos: { x: pad.center.x, y: pad.topY + 0.35, z: pad.center.z },
            impulse: pad.impulse,
          });
        }
      }
    }

    const fallY = activeChunk.minDeckY - FALL_Y_OFFSET;
    const recovery = computeSafeRecovery(chunks, activeChunk.segmentIndex, playerPos, activeChunk);

    return {
      newSteps,
      newMilestones,
      newWedges,
      newPins,
      newStrikes,
      boostPadHits,
      bouncePadHits,
      nearEdgeDanger,
      tierInfo: activeChunk.tierInfo,
      fallY,
      safeRecoveryPos: recovery.pos,
      safeRecoveryYaw: recovery.yaw,
      forwardProgressMeters,
    };
  }

  function reset(seed?: number): void {
    if (disposed) return;
    currentSeed = seed;
    initializeFreshRun(seed);
  }

  function teleportToSegment(segmentIndex: number): {
    segmentIndex: number;
    name: string;
    spawnPos: Vec3;
    spawnYaw: number;
    fallY: number;
  } {
    const target = Math.max(0, Math.floor(segmentIndex));
    if (chunks.length === 0 || target < chunks[0].segmentIndex) {
      initializeFreshRun(currentSeed);
    }

    while (highestSegment < target + CHUNKS_AHEAD) {
      spawnNextChunk();
    }
    despawnBefore(Math.max(0, target - CHUNKS_BEHIND));

    const targetChunk =
      chunks.find((c) => c.segmentIndex === target) ?? chunks[chunks.length - 1];

    forwardProgressMeters = targetChunk.entryCursor.distance;

    // Mark the entry deck of the teleport destination as visited so spawning on it doesn't pop a free step
    if (targetChunk.stepZones.length > 0) {
      targetChunk.stepZones[0].visited = true;
    }

    return {
      segmentIndex: targetChunk.segmentIndex,
      name: targetChunk.tierInfo.name,
      spawnPos: { ...targetChunk.spawnPos },
      spawnYaw: targetChunk.spawnYaw,
      fallY: targetChunk.minDeckY - FALL_Y_OFFSET,
    };
  }

  function getStats(): {
    activeChunks: number;
    highestSegment: number;
    totalDisposedChunks: number;
  } {
    return {
      activeChunks: chunks.length,
      highestSegment,
      totalDisposedChunks,
    };
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    clearAllChunks();
    pool.dispose();
  }

  return {
    group,
    startSpawnPos,
    startSpawnYaw,
    startFallY,
    update,
    reset,
    teleportToSegment,
    getStats,
    dispose,
  };
}
