import * as THREE from 'three';
import type {
  CosmeticLoadout,
  GameTextures,
  GhostFrame,
  HatId,
  MouseAnimState,
  ScarfId,
  WheelPhysicsState,
} from './types';
import { createCheeseSkinTextures } from './textures';

interface ScarfPalette {
  primary: number;
  secondary: number;
  fringe: number;
  emissive: number;
  emissiveIntensity: number;
  stripeA: string;
  stripeB: string;
}

const SCARF_PALETTES: Record<ScarfId, ScarfPalette> = {
  classicRed: {
    primary: 0xd62839,
    secondary: 0xfbf7f0,
    fringe: 0xfbf7f0,
    emissive: 0x220407,
    emissiveIntensity: 0.12,
    stripeA: '#e4342e',
    stripeB: '#faf5ea',
  },
  royalBlue: {
    primary: 0x1e56c9,
    secondary: 0xf2f7ff,
    fringe: 0xf2f7ff,
    emissive: 0x07173b,
    emissiveIntensity: 0.15,
    stripeA: '#1e56c9',
    stripeB: '#f2f7ff',
  },
  emeraldGold: {
    primary: 0x168f56,
    secondary: 0xffd24c,
    fringe: 0xffe485,
    emissive: 0x052817,
    emissiveIntensity: 0.15,
    stripeA: '#168f56',
    stripeB: '#ffd24c',
  },
  sunsetStripe: {
    primary: 0xf2543d,
    secondary: 0xffbe42,
    fringe: 0xffe39a,
    emissive: 0x361006,
    emissiveIntensity: 0.18,
    stripeA: '#f2543d',
    stripeB: '#ffbe42',
  },
  aurora: {
    primary: 0x24d6b4,
    secondary: 0x9952ff,
    fringe: 0xa2f9e8,
    emissive: 0x0d2f3e,
    emissiveIntensity: 0.28,
    stripeA: '#24d6b4',
    stripeB: '#9952ff',
  },
};

const scarfCollarTextureCache = new Map<ScarfId, THREE.CanvasTexture>();

function getScarfCollarTexture(
  scarfId: ScarfId,
  defaultRedWhite: THREE.CanvasTexture,
): THREE.CanvasTexture {
  if (scarfId === 'classicRed') {
    return defaultRedWhite;
  }
  const cached = scarfCollarTextureCache.get(scarfId);
  if (cached) {
    return cached;
  }

  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return defaultRedWhite;
  }

  const pal = SCARF_PALETTES[scarfId];
  ctx.fillStyle = pal.stripeB;
  ctx.fillRect(0, 0, S, S);

  // Seamless 4-cycle diagonal knit stripes
  const step = S / 4;
  ctx.fillStyle = pal.stripeA;
  for (let i = -4; i <= 8; i++) {
    ctx.beginPath();
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step + step * 0.52, 0);
    ctx.lineTo(i * step + step * 0.52 - S, S);
    ctx.lineTo(i * step - S, S);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle woven knit texture lines
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  for (let y = 0; y < S; y += 4) {
    ctx.fillRect(0, y, S, 1);
  }
  ctx.fillStyle = 'rgba(0, 0, 0, 0.06)';
  for (let x = 0; x < S; x += 6) {
    ctx.fillRect(x, 0, 1, S);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  scarfCollarTextureCache.set(scarfId, tex);
  return tex;
}

export const WHEEL_RADIUS = 0.62;
export const WHEEL_HALF_WIDTH = 0.24;
export const WHEEL_BEVEL = 0.06;

const WORLD_UP = new THREE.Vector3(0, 1, 0);

interface ScarfSegment {
  pivot: THREE.Group;
  pitch: number;
  yaw: number;
  pitchVel: number;
  yawVel: number;
  restPitch: number;
  restYaw: number;
  length: number;
}

interface ScarfTail {
  root: THREE.Group;
  segments: ScarfSegment[];
  phaseOffset: number;
  spreadSign: number;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

function easeOutQuad(t: number): number {
  const c = clamp(t, 0, 1);
  return 1 - (1 - c) * (1 - c);
}

function easeInOutCubic(t: number): number {
  const c = clamp(t, 0, 1);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

/**
 * Creates a rounded-bevel cylindrical tread using LatheGeometry with arc-length
 * parameterized V coordinates so the brown SKYWHEEL rim band maps cleanly across
 * the tread while golden cheese borders wrap smoothly over both beveled edges.
 * Oriented so the rolling axle is local X and flat faces lie on ±X.
 */
function createCheeseWheelTreadGeometry(): THREE.LatheGeometry {
  const radius = WHEEL_RADIUS;
  const halfW = WHEEL_HALF_WIDTH;
  const bevel = WHEEL_BEVEL;
  const innerR = radius - bevel;
  const flatHalfW = halfW - bevel;
  const bevelSteps = 7;
  const treadSteps = 4;
  const crown = 0.006;

  const pts: THREE.Vector2[] = [];

  // Left bevel: quarter-circle from (-halfW, innerR) curving up to (-flatHalfW, radius)
  for (let i = 0; i <= bevelSteps; i++) {
    const a = (i / bevelSteps) * (Math.PI * 0.5);
    const r = innerR + Math.sin(a) * bevel;
    const y = -flatHalfW - Math.cos(a) * bevel;
    pts.push(new THREE.Vector2(r, y));
  }

  // Center cylindrical tread with subtle smooth crown
  for (let i = 1; i < treadSteps; i++) {
    const t = i / treadSteps;
    const y = lerp(-flatHalfW, flatHalfW, t);
    const r = radius + Math.sin(t * Math.PI) * crown;
    pts.push(new THREE.Vector2(r, y));
  }

  // Right bevel: from (+flatHalfW, radius) curving down to (+halfW, innerR)
  for (let i = 0; i <= bevelSteps; i++) {
    const a = (i / bevelSteps) * (Math.PI * 0.5);
    const r = innerR + Math.cos(a) * bevel;
    const y = flatHalfW + Math.sin(a) * bevel;
    pts.push(new THREE.Vector2(r, y));
  }

  // Compute cumulative arc length along profile for distortion-free V UVs
  const cumLen: number[] = [0];
  let totalLen = 0;
  for (let i = 1; i < pts.length; i++) {
    totalLen += pts[i].distanceTo(pts[i - 1]);
    cumLen.push(totalLen);
  }

  const radialSegments = 56;
  const geo = new THREE.LatheGeometry(pts, radialSegments);

  // Remap V to normalized arc length
  const uvAttr = geo.attributes.uv;
  const profileCount = pts.length;
  for (let i = 0; i <= radialSegments; i++) {
    for (let j = 0; j < profileCount; j++) {
      const idx = i * profileCount + j;
      const v = totalLen > 0 ? cumLen[j] / totalLen : j / (profileCount - 1);
      uvAttr.setY(idx, v);
    }
  }
  uvAttr.needsUpdate = true;

  // Rotate lathe Y-axis onto local X-axis (proper rotation, preserves outward normals & non-mirrored UVs)
  geo.rotateZ(-Math.PI * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a gracefully tapered, curled 3D mouse tail mesh along a CatmullRomCurve3.
 */
function createTaperedTailGeometry(): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 0.0, 0.0),
    new THREE.Vector3(0.0, -0.02, 0.11),
    new THREE.Vector3(0.02, 0.015, 0.22),
    new THREE.Vector3(0.045, 0.09, 0.27),
    new THREE.Vector3(0.025, 0.165, 0.235),
    new THREE.Vector3(-0.01, 0.175, 0.185),
  ]);

  const tubularSegments = 28;
  const radialSegments = 10;
  const baseRadius = 0.031;
  const tipRadius = 0.008;

  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const vtx = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const u = i / tubularSegments;
    curve.getPointAt(u, pt);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const radius = lerp(baseRadius, tipRadius, Math.pow(u, 0.85));

    for (let j = 0; j <= radialSegments; j++) {
      const v = j / radialSegments;
      const theta = v * Math.PI * 2;
      const sin = Math.sin(theta);
      const cos = -Math.cos(theta);

      nrm.set(
        cos * N.x + sin * B.x,
        cos * N.y + sin * B.y,
        cos * N.z + sin * B.z,
      ).normalize();

      vtx.copy(pt).addScaledVector(nrm, radius);
      positions.push(vtx.x, vtx.y, vtx.z);
      normals.push(nrm.x, nrm.y, nrm.z);
      uvs.push(u, v);
    }
  }

  for (let i = 1; i <= tubularSegments; i++) {
    for (let j = 1; j <= radialSegments; j++) {
      const a = (radialSegments + 1) * (i - 1) + (j - 1);
      const b = (radialSegments + 1) * i + (j - 1);
      const c = (radialSegments + 1) * i + j;
      const d = (radialSegments + 1) * (i - 1) + j;
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Articulated white mouse riding a Swiss cheese wheel with squash-and-stretch,
 * balance counter-lean, spring-damper striped scarf, and full animation state machine.
 */
export class MouseWheelCharacter {
  readonly group: THREE.Group;

  // Wheel hierarchy
  private readonly chassisGroup: THREE.Group;
  private readonly trickGroup: THREE.Group;
  private readonly wheelSquashGroup: THREE.Group;
  private readonly wheelSpinGroup: THREE.Group;
  private readonly riderAnchor: THREE.Group;

  // Power-up visuals
  private readonly umbrellaGroup: THREE.Group;
  private readonly umbrellaCanopyGroup: THREE.Group;
  private readonly magnetGroup: THREE.Group;
  private readonly magnetOuterRing: THREE.Mesh;
  private readonly magnetInnerRing: THREE.Mesh;
  private readonly magnetOuterMat: THREE.MeshBasicMaterial;
  private readonly magnetInnerMat: THREE.MeshBasicMaterial;
  private readonly magnetBeadsGroup: THREE.Group;
  private powerUpHasUmbrella = false;
  private powerUpUmbrellaOpen = false;
  private powerUpMagnetActive = false;
  private powerUpMegaActive = false;
  private umbrellaOpenBlend = 0;
  private magnetBlend = 0;
  private megaBlend = 0;
  private prevMegaBlend = 0;
  private windX = 0;
  private windZ = 0;
  private readonly megaGoldColor = new THREE.Color(0xffaa18);
  private readonly tmpGlowColor = new THREE.Color();

  // Mouse skeleton
  private readonly mouseRoot: THREE.Group;
  private readonly hipsGroup: THREE.Group;
  private readonly torsoMeshGroup: THREE.Group;
  private readonly headGroup: THREE.Group;
  private readonly headGaugeAnchor: THREE.Object3D;
  private readonly leftEarPivot: THREE.Group;
  private readonly rightEarPivot: THREE.Group;
  private readonly leftArmPivot: THREE.Group;
  private readonly rightArmPivot: THREE.Group;
  private readonly leftLegPivot: THREE.Group;
  private readonly rightLegPivot: THREE.Group;
  private readonly tailPivot: THREE.Group;
  private readonly scarfCollarGroup: THREE.Group;
  private readonly scarfTails: ScarfTail[] = [];

  // Cosmetics & Fever references
  private wheelTreadMat!: THREE.MeshStandardMaterial;
  private wheelCapMat!: THREE.MeshStandardMaterial;
  private scarfCollarMat!: THREE.MeshStandardMaterial;
  private scarfPrimaryMat!: THREE.MeshStandardMaterial;
  private scarfSecondaryMat!: THREE.MeshStandardMaterial;
  private scarfFringeMat!: THREE.MeshStandardMaterial;
  private readonly defaultScarfCollarMap: THREE.CanvasTexture;
  private readonly hatGroups: Record<Exclude<HatId, 'none'>, THREE.Group>;
  private feverRingMesh!: THREE.Mesh;
  private feverRingMat!: THREE.MeshBasicMaterial;
  private feverActive = false;
  private feverBlend = 0;
  private currentScarfId: ScarfId = 'classicRed';
  private readonly wheelTreadBaseEmissive = new THREE.Color(0x1f1100);
  private readonly wheelCapBaseEmissive = new THREE.Color(0x241500);
  private readonly scarfPrimaryBaseEmissive = new THREE.Color(0x220407);
  private readonly scarfSecondaryBaseEmissive = new THREE.Color(0x000000);
  private readonly scarfCollarBaseEmissive = new THREE.Color(0x000000);
  private readonly feverGoldColor = new THREE.Color(0xffc830);

  // Wipeout detachment container (child of this.group, tracks world-space offset)
  private readonly wipeoutHolder: THREE.Group;

  // Dynamic animation state
  private squashOffset = 0; // positive = vertical stretch, negative = vertical squash
  private squashVel = 0;
  private anchorBottomBlend = 1;
  private landingDip = 0;
  private landingDipVel = 0;
  private runCycle = 0;
  private visualFacingYaw = 0;
  private prevHeadingYaw = 0;
  private yawRateSmoothed = 0;
  private earTwitchTimer = 2.2;
  private earTwitchDuration = 0;
  private earTwitchSide = 1;
  private prevChargeRatio = 0;
  private prevAnimState: MouseAnimState = 'idle';

  // Smoothed pose parameters
  private poseHipsY = 0.22;
  private poseHipsZ = 0;
  private poseTorsoPitch = -0.04;
  private poseTorsoRoll = 0;
  private poseHeadPitch = 0.03;
  private poseHeadYaw = 0;
  private poseHeadRoll = 0;
  private poseLeftArmX = 0.22;
  private poseLeftArmZ = -0.42;
  private poseRightArmX = 0.22;
  private poseRightArmZ = 0.42;
  private poseLeftLegX = 0;
  private poseLeftLegZ = -0.06;
  private poseRightLegX = 0;
  private poseRightLegZ = 0.06;
  private poseTailPitch = 0;
  private poseTailYaw = 0;
  private poseEarBack = 0;
  private poseCounterLean = 0;

  // Wipeout ballistic state (stored in world space so mouse decouples cleanly from wheel)
  private wipeoutActive = false;
  private readonly wipeoutWorldPos = new THREE.Vector3();
  private readonly wipeoutVel = new THREE.Vector3();
  private readonly wipeoutQuat = new THREE.Quaternion();
  private readonly wipeoutAngVel = new THREE.Vector3();

  // 2-stage wheel-fall recovery state (stumble flop beside wheel -> energetic remount hop)
  private stumbleActive = false;
  private stumbleSideSign = 1;
  private stumbleRemountSquashTriggered = false;
  private readonly stumbleStartRelPos = new THREE.Vector3();
  private readonly stumbleStartQuat = new THREE.Quaternion();
  private readonly stumbleSideDir = new THREE.Vector3(1, 0, 0);
  private readonly stumbleForwardDir = new THREE.Vector3(0, 0, -1);
  private readonly stumbleLandRelXZ = new THREE.Vector3();
  private readonly stumbleFlopQuat = new THREE.Quaternion();
  private readonly stumbleScrambleQuat = new THREE.Quaternion();
  private readonly stumblePrevWorldPos = new THREE.Vector3();
  private readonly stumbleVel = new THREE.Vector3();

  // Scratch math objects (zero allocations per frame)
  private readonly lastValidForward = new THREE.Vector3(0, 0, -1);
  private readonly tmpBodyQuat = new THREE.Quaternion();
  private readonly tmpChassisQuat = new THREE.Quaternion();
  private readonly tmpChassisInv = new THREE.Quaternion();
  private readonly tmpSpinQuat = new THREE.Quaternion();
  private readonly tmpAxle = new THREE.Vector3();
  private readonly tmpForward = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3();
  private readonly tmpBack = new THREE.Vector3();
  private readonly tmpMat4 = new THREE.Matrix4();
  private readonly tmpVecA = new THREE.Vector3();
  private readonly tmpVecB = new THREE.Vector3();
  private readonly tmpVecC = new THREE.Vector3();
  private readonly tmpQuatA = new THREE.Quaternion();
  private readonly tmpQuatB = new THREE.Quaternion();
  private readonly tmpQuatC = new THREE.Quaternion();
  private readonly tmpEuler = new THREE.Euler();

  constructor(textures: GameTextures) {
    this.group = new THREE.Group();
    this.group.name = 'MouseWheelCharacter';

    this.chassisGroup = new THREE.Group();
    this.chassisGroup.name = 'WheelChassis';
    this.group.add(this.chassisGroup);

    this.trickGroup = new THREE.Group();
    this.trickGroup.name = 'TrickWrapper';
    this.chassisGroup.add(this.trickGroup);

    this.wheelSquashGroup = new THREE.Group();
    this.wheelSquashGroup.name = 'WheelSquash';
    this.trickGroup.add(this.wheelSquashGroup);

    this.wheelSpinGroup = new THREE.Group();
    this.wheelSpinGroup.name = 'WheelSpin';
    this.wheelSquashGroup.add(this.wheelSpinGroup);

    this.riderAnchor = new THREE.Group();
    this.riderAnchor.name = 'RiderAnchor';
    this.riderAnchor.position.set(0, WHEEL_RADIUS, 0);
    this.trickGroup.add(this.riderAnchor);

    this.wipeoutHolder = new THREE.Group();
    this.wipeoutHolder.name = 'WipeoutHolder';
    this.group.add(this.wipeoutHolder);

    // 1. Build the Swiss Cheese Wheel mesh & Magnet Aura
    this.buildCheeseWheel(textures);

    this.magnetGroup = new THREE.Group();
    this.magnetGroup.name = 'MagnetAura';
    this.magnetGroup.visible = false;
    this.wheelSquashGroup.add(this.magnetGroup);

    this.magnetOuterMat = new THREE.MeshBasicMaterial({
      color: 0x3ceeff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.magnetInnerMat = new THREE.MeshBasicMaterial({
      color: 0xffd54a,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const magnetOuterGeo = new THREE.TorusGeometry(WHEEL_RADIUS + 0.24, 0.022, 10, 48);
    this.magnetOuterRing = new THREE.Mesh(magnetOuterGeo, this.magnetOuterMat);
    this.magnetOuterRing.userData.noShadow = true;
    this.magnetOuterRing.rotation.set(0.58, 0, 0.25);
    this.magnetGroup.add(this.magnetOuterRing);

    const magnetInnerGeo = new THREE.TorusGeometry(WHEEL_RADIUS + 0.17, 0.018, 10, 44);
    this.magnetInnerRing = new THREE.Mesh(magnetInnerGeo, this.magnetInnerMat);
    this.magnetInnerRing.userData.noShadow = true;
    this.magnetInnerRing.rotation.set(-0.68, 0, -0.35);
    this.magnetGroup.add(this.magnetInnerRing);

    this.magnetBeadsGroup = new THREE.Group();
    const beadGeo = new THREE.OctahedronGeometry(0.036, 0);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const r = WHEEL_RADIUS + 0.21;
      const bead = new THREE.Mesh(
        beadGeo,
        i % 2 === 0 ? this.magnetOuterMat : this.magnetInnerMat,
      );
      bead.userData.noShadow = true;
      bead.position.set(Math.cos(a) * r, Math.sin(a) * 0.22, Math.sin(a) * r);
      this.magnetBeadsGroup.add(bead);
    }
    this.magnetGroup.add(this.magnetBeadsGroup);

    // 2. Build the Articulated White Mouse rig + Striped Scarf + Cocktail Umbrella
    this.mouseRoot = new THREE.Group();
    this.mouseRoot.name = 'MouseRoot';
    this.riderAnchor.add(this.mouseRoot);

    this.hipsGroup = new THREE.Group();
    this.hipsGroup.name = 'MouseHips';
    this.hipsGroup.position.set(0, 0.22, 0);
    this.mouseRoot.add(this.hipsGroup);

    this.umbrellaGroup = new THREE.Group();
    this.umbrellaGroup.name = 'CocktailUmbrella';
    this.umbrellaGroup.visible = false;
    this.umbrellaCanopyGroup = new THREE.Group();
    this.umbrellaCanopyGroup.name = 'CocktailUmbrellaCanopy';
    this.hipsGroup.add(this.umbrellaGroup);

    this.torsoMeshGroup = new THREE.Group();
    this.hipsGroup.add(this.torsoMeshGroup);

    this.headGroup = new THREE.Group();
    this.headGroup.name = 'MouseHead';
    this.headGroup.position.set(0, 0.245, -0.025);
    this.hipsGroup.add(this.headGroup);

    this.headGaugeAnchor = new THREE.Object3D();
    this.headGaugeAnchor.name = 'MouseHeadGaugeAnchor';
    this.headGaugeAnchor.position.set(0, 0.08, 0);
    this.headGroup.add(this.headGaugeAnchor);

    this.leftEarPivot = new THREE.Group();
    this.rightEarPivot = new THREE.Group();
    this.leftArmPivot = new THREE.Group();
    this.rightArmPivot = new THREE.Group();
    this.leftLegPivot = new THREE.Group();
    this.rightLegPivot = new THREE.Group();
    this.tailPivot = new THREE.Group();
    this.scarfCollarGroup = new THREE.Group();
    this.defaultScarfCollarMap = textures.stripeRedWhiteMap;
    this.hatGroups = {
      goggles: new THREE.Group(),
      chef: new THREE.Group(),
      crown: new THREE.Group(),
    };

    this.buildMouseRig(textures);
    this.buildHats();
    this.buildUmbrella();

    // Enable shadows across all wheel & mouse meshes (skip additive glow rings)
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh && !obj.userData.noShadow) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });

    this.reset();
  }

  private buildCheeseWheel(textures: GameTextures): void {
    const treadGeo = createCheeseWheelTreadGeometry();
    this.wheelTreadMat = new THREE.MeshStandardMaterial({
      map: textures.cheeseRimMap,
      roughness: 0.56,
      metalness: 0.03,
      emissive: this.wheelTreadBaseEmissive.clone(),
      emissiveIntensity: 0.1,
    });
    const treadMesh = new THREE.Mesh(treadGeo, this.wheelTreadMat);
    treadMesh.name = 'CheeseWheelTread';
    this.wheelSpinGroup.add(treadMesh);

    const capRadius = WHEEL_RADIUS - WHEEL_BEVEL + 0.002;
    const capGeo = new THREE.CircleGeometry(capRadius, 56);
    this.wheelCapMat = new THREE.MeshStandardMaterial({
      map: textures.cheeseSideMap,
      bumpMap: textures.cheeseSideBump,
      bumpScale: 0.038,
      roughness: 0.48,
      metalness: 0.02,
      emissive: this.wheelCapBaseEmissive.clone(),
      emissiveIntensity: 0.12,
    });

    const rightCap = new THREE.Mesh(capGeo, this.wheelCapMat);
    rightCap.name = 'CheeseWheelCapRight';
    rightCap.rotation.y = Math.PI * 0.5;
    rightCap.position.x = WHEEL_HALF_WIDTH;
    this.wheelSpinGroup.add(rightCap);

    const leftCap = new THREE.Mesh(capGeo, this.wheelCapMat);
    leftCap.name = 'CheeseWheelCapLeft';
    leftCap.rotation.y = -Math.PI * 0.5;
    leftCap.position.x = -WHEEL_HALF_WIDTH;
    this.wheelSpinGroup.add(leftCap);

    // Subtle pulsing golden aura ring around wheel for 3.0x Fever
    const feverRingGeo = new THREE.TorusGeometry(WHEEL_RADIUS + 0.095, 0.024, 10, 44);
    feverRingGeo.rotateY(Math.PI * 0.5);
    this.feverRingMat = new THREE.MeshBasicMaterial({
      color: 0xffe054,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.feverRingMesh = new THREE.Mesh(feverRingGeo, this.feverRingMat);
    this.feverRingMesh.name = 'FeverGlowRing';
    this.feverRingMesh.userData.noShadow = true;
    this.feverRingMesh.visible = false;
    this.wheelSquashGroup.add(this.feverRingMesh);
  }

  private buildMouseRig(textures: GameTextures): void {
    // Soft warm matte-white plush fur material
    const furMat = new THREE.MeshStandardMaterial({
      color: 0xfbf8f3,
      roughness: 0.76,
      metalness: 0.0,
      emissive: new THREE.Color(0x1a1510),
      emissiveIntensity: 0.08,
    });

    // Soft pastel-pink for inner ears & nose
    const pastelPinkMat = new THREE.MeshStandardMaterial({
      color: 0xf9b8c8,
      roughness: 0.58,
      metalness: 0.0,
      emissive: new THREE.Color(0x280d14),
      emissiveIntensity: 0.1,
    });

    // Slightly richer glossy pink for nose, paws, feet
    const glossyPinkMat = new THREE.MeshPhysicalMaterial({
      color: 0xf49bb2,
      roughness: 0.28,
      metalness: 0.02,
      clearcoat: 0.6,
      clearcoatRoughness: 0.24,
      emissive: new THREE.Color(0x2b0b15),
      emissiveIntensity: 0.14,
    });

    // Glossy translucent-look pink tail material
    const tailPinkMat = new THREE.MeshPhysicalMaterial({
      color: 0xf59ab4,
      roughness: 0.2,
      metalness: 0.02,
      clearcoat: 0.85,
      clearcoatRoughness: 0.15,
      sheen: 0.45,
      sheenColor: new THREE.Color(0xffd6e2),
      emissive: new THREE.Color(0x3a0f1d),
      emissiveIntensity: 0.2,
    });

    // Glossy dark bead eye material
    const eyeMat = new THREE.MeshPhysicalMaterial({
      color: 0x110c0f,
      roughness: 0.07,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    });

    const catchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    const whiskerMat = new THREE.MeshStandardMaterial({
      color: 0x3b3533,
      roughness: 0.55,
      metalness: 0.05,
    });

    // --- Torso (chubby pear-shaped white body) ---
    const mainBodyGeo = new THREE.SphereGeometry(0.175, 24, 20);
    const mainBody = new THREE.Mesh(mainBodyGeo, furMat);
    mainBody.scale.set(0.95, 1.14, 1.0);
    mainBody.position.set(0, 0.025, 0.005);
    this.torsoMeshGroup.add(mainBody);

    const bellyGeo = new THREE.SphereGeometry(0.158, 22, 18);
    const belly = new THREE.Mesh(bellyGeo, furMat);
    belly.scale.set(1.04, 0.88, 1.06);
    belly.position.set(0, -0.052, 0.018);
    this.torsoMeshGroup.add(belly);

    // Subtle chest puff
    const chestGeo = new THREE.SphereGeometry(0.115, 18, 14);
    const chest = new THREE.Mesh(chestGeo, furMat);
    chest.scale.set(1.02, 0.92, 0.85);
    chest.position.set(0, 0.055, -0.082);
    this.torsoMeshGroup.add(chest);

    // --- Head (pear-shaped cranium + soft cheeks + tapered snout) ---
    const craniumGeo = new THREE.SphereGeometry(0.148, 24, 20);
    const cranium = new THREE.Mesh(craniumGeo, furMat);
    cranium.scale.set(1.05, 0.95, 1.02);
    this.headGroup.add(cranium);

    const cheekGeo = new THREE.SphereGeometry(0.082, 16, 14);
    for (const sign of [-1, 1]) {
      const cheek = new THREE.Mesh(cheekGeo, furMat);
      cheek.position.set(sign * 0.078, -0.032, -0.062);
      cheek.scale.set(1.02, 0.86, 0.95);
      this.headGroup.add(cheek);
    }

    const snoutGeo = new THREE.SphereGeometry(0.092, 18, 16);
    const snout = new THREE.Mesh(snoutGeo, furMat);
    snout.scale.set(0.88, 0.74, 1.24);
    snout.position.set(0, -0.028, -0.105);
    this.headGroup.add(snout);

    // Cute pink button nose
    const noseGeo = new THREE.SphereGeometry(0.031, 14, 12);
    const nose = new THREE.Mesh(noseGeo, glossyPinkMat);
    nose.scale.set(1.18, 0.86, 0.95);
    nose.position.set(0, -0.016, -0.214);
    this.headGroup.add(nose);

    // Glossy dark bead eyes + dual white catchlights
    const eyeGeo = new THREE.SphereGeometry(0.031, 16, 14);
    const catchBigGeo = new THREE.SphereGeometry(0.0105, 10, 8);
    const catchSmallGeo = new THREE.SphereGeometry(0.0052, 8, 6);

    for (const sign of [-1, 1]) {
      const eyeHolder = new THREE.Group();
      eyeHolder.position.set(sign * 0.068, 0.026, -0.122);
      this.headGroup.add(eyeHolder);

      const eyeBall = new THREE.Mesh(eyeGeo, eyeMat);
      eyeBall.scale.set(0.95, 1.06, 0.95);
      eyeHolder.add(eyeBall);

      const catchBig = new THREE.Mesh(catchBigGeo, catchlightMat);
      catchBig.position.set(sign * 0.007, 0.011, -0.024);
      eyeHolder.add(catchBig);

      const catchSmall = new THREE.Mesh(catchSmallGeo, catchlightMat);
      catchSmall.position.set(-sign * 0.007, -0.008, -0.025);
      eyeHolder.add(catchSmall);
    }

    // Thin whiskers on both cheeks (3 per side)
    const whiskerGeo = new THREE.CylinderGeometry(0.0018, 0.0036, 0.135, 6);
    whiskerGeo.rotateZ(Math.PI * 0.5); // align along X
    const whiskerAngles = [
      { yOff: 0.006, zRot: 0.14, yRot: -0.24 },
      { yOff: -0.003, zRot: 0.0, yRot: -0.18 },
      { yOff: -0.012, zRot: -0.16, yRot: -0.12 },
    ];
    for (const sign of [-1, 1]) {
      for (const w of whiskerAngles) {
        const whisker = new THREE.Mesh(whiskerGeo, whiskerMat);
        whisker.position.set(sign * 0.125, -0.03 + w.yOff, -0.145);
        whisker.rotation.set(0, sign * w.yRot, sign * w.zRot);
        this.headGroup.add(whisker);
      }
    }

    // Big round white ears with pastel-pink inner ear cups
    const buildEar = (pivot: THREE.Group, sign: number): void => {
      pivot.position.set(sign * 0.118, 0.112, 0.012);
      pivot.rotation.set(-0.08, -sign * 0.28, -sign * 0.24);
      this.headGroup.add(pivot);

      const outerGeo = new THREE.SphereGeometry(0.112, 20, 16);
      const outer = new THREE.Mesh(outerGeo, furMat);
      outer.scale.set(1.0, 1.05, 0.34);
      outer.position.set(sign * 0.025, 0.045, 0);
      pivot.add(outer);

      const innerGeo = new THREE.SphereGeometry(0.078, 18, 14);
      const inner = new THREE.Mesh(innerGeo, pastelPinkMat);
      inner.scale.set(1.0, 1.04, 0.26);
      inner.position.set(sign * 0.025, 0.045, -0.024);
      pivot.add(inner);
    };
    buildEar(this.leftEarPivot, -1);
    buildEar(this.rightEarPivot, 1);

    // --- Articulated Stubby Arms + Little Pink Paws ---
    const armGeo = new THREE.CapsuleGeometry(0.041, 0.078, 8, 12);
    const pawGeo = new THREE.SphereGeometry(0.04, 12, 10);

    const buildArm = (pivot: THREE.Group, sign: number): void => {
      pivot.position.set(sign * 0.148, 0.068, -0.022);
      this.hipsGroup.add(pivot);

      const upper = new THREE.Mesh(armGeo, furMat);
      upper.position.set(sign * 0.016, -0.052, -0.018);
      upper.rotation.set(0.25, 0, sign * 0.24);
      pivot.add(upper);

      const paw = new THREE.Mesh(pawGeo, glossyPinkMat);
      paw.scale.set(0.96, 0.78, 1.18);
      paw.position.set(sign * 0.032, -0.112, -0.042);
      pivot.add(paw);
    };
    buildArm(this.leftArmPivot, -1);
    buildArm(this.rightArmPivot, 1);

    // --- Articulated Legs + Little Pink Feet ---
    const thighGeo = new THREE.CapsuleGeometry(0.048, 0.056, 8, 12);
    const footGeo = new THREE.SphereGeometry(0.052, 14, 12);

    const buildLeg = (pivot: THREE.Group, sign: number): void => {
      pivot.position.set(sign * 0.088, -0.108, 0.005);
      this.hipsGroup.add(pivot);

      const thigh = new THREE.Mesh(thighGeo, furMat);
      thigh.position.set(0, -0.036, 0.0);
      pivot.add(thigh);

      const foot = new THREE.Mesh(footGeo, glossyPinkMat);
      foot.scale.set(0.92, 0.52, 1.58);
      foot.position.set(sign * 0.008, -0.085, -0.032);
      pivot.add(foot);
    };
    buildLeg(this.leftLegPivot, -1);
    buildLeg(this.rightLegPivot, 1);

    // --- Curled Glossy Translucent-Pink Tail ---
    this.tailPivot.position.set(0, -0.082, 0.148);
    this.hipsGroup.add(this.tailPivot);

    const tailGeo = createTaperedTailGeometry();
    const tailMesh = new THREE.Mesh(tailGeo, tailPinkMat);
    tailMesh.name = 'MouseTail';
    this.tailPivot.add(tailMesh);

    // --- Red-and-White Striped Knitted Scarf ---
    this.buildScarf(textures);
  }

  private buildScarf(textures: GameTextures): void {
    this.scarfCollarGroup.position.set(0, 0.148, -0.012);
    this.hipsGroup.add(this.scarfCollarGroup);

    // Knit collar ring using stripeRedWhiteMap with custom scaled UVs (does NOT mutate shared texture!)
    const collarGeo = new THREE.TorusGeometry(0.136, 0.044, 14, 32);
    collarGeo.rotateX(Math.PI * 0.5);
    const collarUv = collarGeo.attributes.uv;
    for (let i = 0; i < collarUv.count; i++) {
      collarUv.setXY(i, collarUv.getX(i) * 3.0, collarUv.getY(i) * 1.0);
    }
    collarUv.needsUpdate = true;

    this.scarfCollarMat = new THREE.MeshStandardMaterial({
      map: textures.stripeRedWhiteMap,
      roughness: 0.84,
      metalness: 0.0,
      emissive: this.scarfCollarBaseEmissive.clone(),
      emissiveIntensity: 0.0,
    });
    const collarMesh = new THREE.Mesh(collarGeo, this.scarfCollarMat);
    collarMesh.scale.set(1.04, 0.88, 1.06);
    this.scarfCollarGroup.add(collarMesh);

    this.scarfPrimaryMat = new THREE.MeshStandardMaterial({
      color: 0xd62839,
      roughness: 0.84,
      metalness: 0.0,
      emissive: this.scarfPrimaryBaseEmissive.clone(),
      emissiveIntensity: 0.12,
    });

    this.scarfSecondaryMat = new THREE.MeshStandardMaterial({
      color: 0xfbf7f0,
      roughness: 0.86,
      metalness: 0.0,
      emissive: this.scarfSecondaryBaseEmissive.clone(),
      emissiveIntensity: 0.0,
    });

    this.scarfFringeMat = new THREE.MeshStandardMaterial({
      color: 0xfbf7f0,
      roughness: 0.86,
      metalness: 0.0,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0.0,
    });

    // Cozy scarf knot at back-right of neck
    const knotGeo = new THREE.SphereGeometry(0.05, 14, 12);
    const knot = new THREE.Mesh(knotGeo, this.scarfPrimaryMat);
    knot.scale.set(1.15, 0.9, 0.95);
    knot.position.set(0.042, -0.012, 0.132);
    this.scarfCollarGroup.add(knot);

    // Two articulated red-and-white striped trailing scarf tails
    const tailSpecs = [
      {
        origin: new THREE.Vector3(0.056, -0.018, 0.148),
        segCount: 5,
        segLen: 0.088,
        width: 0.082,
        thickness: 0.022,
        restPitch: 0.42,
        restYaw: 0.18,
        phaseOffset: 0.0,
        spreadSign: 1,
      },
      {
        origin: new THREE.Vector3(0.015, -0.024, 0.152),
        segCount: 4,
        segLen: 0.084,
        width: 0.072,
        thickness: 0.02,
        restPitch: 0.56,
        restYaw: -0.22,
        phaseOffset: 1.85,
        spreadSign: -1,
      },
    ];

    const fringeGeo = new THREE.CylinderGeometry(0.005, 0.004, 0.036, 6);
    fringeGeo.rotateX(Math.PI * 0.5);

    for (const spec of tailSpecs) {
      const root = new THREE.Group();
      root.position.copy(spec.origin);
      this.scarfCollarGroup.add(root);

      const segments: ScarfSegment[] = [];
      let parent: THREE.Group = root;

      for (let i = 0; i < spec.segCount; i++) {
        const segPivot = new THREE.Group();
        if (i > 0) {
          segPivot.position.set(0, 0, spec.segLen * 0.92);
        }
        parent.add(segPivot);

        const taper = 1 + i * 0.04;
        const segGeo = new THREE.BoxGeometry(
          spec.width * taper,
          spec.thickness,
          spec.segLen,
        );
        const mat = i % 2 === 0 ? this.scarfPrimaryMat : this.scarfSecondaryMat;
        const mesh = new THREE.Mesh(segGeo, mat);
        mesh.position.set(0, 0, spec.segLen * 0.5);
        segPivot.add(mesh);

        // Rounded knitted side trim capsules on segment for plush silhouette
        const edgeGeo = new THREE.CapsuleGeometry(
          spec.thickness * 0.48,
          spec.segLen * 0.72,
          4,
          6,
        );
        edgeGeo.rotateX(Math.PI * 0.5);
        for (const s of [-1, 1]) {
          const edge = new THREE.Mesh(edgeGeo, mat);
          edge.position.set(s * spec.width * taper * 0.48, 0, spec.segLen * 0.5);
          segPivot.add(edge);
        }

        // Cute knitted fringe tassels on the final segment
        if (i === spec.segCount - 1) {
          for (let f = -1; f <= 1; f++) {
            const fringe = new THREE.Mesh(fringeGeo, this.scarfFringeMat);
            fringe.position.set(
              f * spec.width * 0.32,
              0,
              spec.segLen + 0.016,
            );
            segPivot.add(fringe);
          }
        }

        const segRestPitch = i === 0 ? spec.restPitch : 0.14;
        const segRestYaw = i === 0 ? spec.restYaw : spec.spreadSign * 0.04;
        segPivot.rotation.set(segRestPitch, segRestYaw, 0);

        segments.push({
          pivot: segPivot,
          pitch: segRestPitch,
          yaw: segRestYaw,
          pitchVel: 0,
          yawVel: 0,
          restPitch: segRestPitch,
          restYaw: segRestYaw,
          length: spec.segLen,
        });

        parent = segPivot;
      }

      this.scarfTails.push({
        root,
        segments,
        phaseOffset: spec.phaseOffset,
        spreadSign: spec.spreadSign,
      });
    }
  }

  private buildHats(): void {
    // 1. Aviator Goggles (brass bezels + cyan lenses resting jauntily on forehead)
    const goggles = this.hatGroups.goggles;
    goggles.name = 'HatGoggles';
    goggles.visible = false;
    this.headGroup.add(goggles);

    const strapMat = new THREE.MeshStandardMaterial({
      color: 0x4b2e1a,
      roughness: 0.78,
      metalness: 0.05,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd9a038,
      roughness: 0.26,
      metalness: 0.82,
      emissive: new THREE.Color(0x281800),
      emissiveIntensity: 0.14,
    });
    const cyanLensMat = new THREE.MeshPhysicalMaterial({
      color: 0x3ce8ff,
      roughness: 0.08,
      metalness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      emissive: new THREE.Color(0x0d5268),
      emissiveIntensity: 0.36,
    });
    const glintMat = new THREE.MeshBasicMaterial({ color: 0xe8fdff });

    const strapGeo = new THREE.TorusGeometry(0.152, 0.013, 8, 28);
    strapGeo.rotateX(Math.PI * 0.5);
    const strap = new THREE.Mesh(strapGeo, strapMat);
    strap.position.set(0, 0.066, -0.004);
    strap.rotation.x = 0.24;
    strap.scale.set(1.03, 1.0, 1.0);
    goggles.add(strap);

    const bezelGeo = new THREE.TorusGeometry(0.039, 0.0085, 10, 22);
    const lensGeo = new THREE.SphereGeometry(0.035, 14, 10);
    const glintGeo = new THREE.SphereGeometry(0.008, 8, 6);

    for (const sign of [-1, 1]) {
      const pod = new THREE.Group();
      pod.position.set(sign * 0.054, 0.088, -0.128);
      pod.rotation.set(-0.24, -sign * 0.26, 0);
      goggles.add(pod);

      const bezel = new THREE.Mesh(bezelGeo, brassMat);
      pod.add(bezel);

      const lens = new THREE.Mesh(lensGeo, cyanLensMat);
      lens.scale.set(1.0, 1.0, 0.36);
      lens.position.z = -0.004;
      pod.add(lens);

      const glint = new THREE.Mesh(glintGeo, glintMat);
      glint.position.set(sign * 0.01, 0.012, -0.016);
      pod.add(glint);
    }

    const bridgeGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.036, 8);
    bridgeGeo.rotateZ(Math.PI * 0.5);
    const bridge = new THREE.Mesh(bridgeGeo, brassMat);
    bridge.position.set(0, 0.091, -0.142);
    goggles.add(bridge);

    // 2. Cute Pleated White Chef Toque
    const chef = this.hatGroups.chef;
    chef.name = 'HatChef';
    chef.visible = false;
    chef.position.set(0, 0.132, 0.006);
    chef.rotation.x = 0.08;
    this.headGroup.add(chef);

    const chefWhiteMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.0,
      emissive: new THREE.Color(0x16161c),
      emissiveIntensity: 0.08,
    });
    const chefTrimMat = new THREE.MeshStandardMaterial({
      color: 0xe63946,
      roughness: 0.6,
      metalness: 0.04,
    });

    const bandGeo = new THREE.CylinderGeometry(0.086, 0.092, 0.062, 22);
    const band = new THREE.Mesh(bandGeo, chefWhiteMat);
    band.position.y = 0.03;
    chef.add(band);

    const trimGeo = new THREE.TorusGeometry(0.091, 0.006, 8, 24);
    trimGeo.rotateX(Math.PI * 0.5);
    const trim = new THREE.Mesh(trimGeo, chefTrimMat);
    trim.position.y = 0.008;
    chef.add(trim);

    const corePuffGeo = new THREE.SphereGeometry(0.086, 16, 14);
    const corePuff = new THREE.Mesh(corePuffGeo, chefWhiteMat);
    corePuff.position.y = 0.105;
    corePuff.scale.set(1.06, 0.92, 1.06);
    chef.add(corePuff);

    const pleatPuffGeo = new THREE.SphereGeometry(0.056, 14, 12);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const puff = new THREE.Mesh(pleatPuffGeo, chefWhiteMat);
      puff.position.set(Math.cos(a) * 0.058, 0.095 + (i % 2) * 0.008, Math.sin(a) * 0.058);
      puff.scale.set(1.0, 1.15, 1.0);
      chef.add(puff);
    }

    // 3. Shiny Metallic Golden 5-Point Crown with Ruby Gems
    const crown = this.hatGroups.crown;
    crown.name = 'HatCrown';
    crown.visible = false;
    crown.position.set(0, 0.132, -0.008);
    crown.rotation.x = -0.06;
    this.headGroup.add(crown);

    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffd23f,
      roughness: 0.18,
      metalness: 0.88,
      emissive: new THREE.Color(0x472800),
      emissiveIntensity: 0.2,
    });
    const rubyMat = new THREE.MeshPhysicalMaterial({
      color: 0xe6193c,
      roughness: 0.1,
      metalness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      emissive: new THREE.Color(0x6e0418),
      emissiveIntensity: 0.45,
    });

    const crownBandGeo = new THREE.CylinderGeometry(0.085, 0.075, 0.048, 24);
    const crownBand = new THREE.Mesh(crownBandGeo, goldMat);
    crownBand.position.y = 0.024;
    crown.add(crownBand);

    const crownRimGeo = new THREE.TorusGeometry(0.077, 0.007, 8, 24);
    crownRimGeo.rotateX(Math.PI * 0.5);
    const crownRim = new THREE.Mesh(crownRimGeo, goldMat);
    crownRim.position.y = 0.004;
    crown.add(crownRim);

    const pointGeo = new THREE.ConeGeometry(0.024, 0.068, 4);
    const finialGeo = new THREE.SphereGeometry(0.0105, 8, 8);
    const rubyGeo = new THREE.OctahedronGeometry(0.013, 0);

    for (let i = 0; i < 5; i++) {
      // Place point 0 centered right in front (-Z)
      const a = (i / 5) * Math.PI * 2 - Math.PI * 0.5;
      const px = Math.cos(a) * 0.075;
      const pz = Math.sin(a) * 0.075;

      const spike = new THREE.Mesh(pointGeo, goldMat);
      spike.position.set(px, 0.076, pz);
      spike.rotation.y = -a;
      crown.add(spike);

      const finial = new THREE.Mesh(finialGeo, goldMat);
      finial.position.set(px, 0.112, pz);
      crown.add(finial);

      const ruby = new THREE.Mesh(rubyGeo, rubyMat);
      ruby.position.set(Math.cos(a) * 0.083, 0.025, Math.sin(a) * 0.083);
      ruby.scale.setScalar(i === 0 ? 1.25 : 0.95);
      crown.add(ruby);
    }
  }

  private buildUmbrella(): void {
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0xa4622d,
      roughness: 0.68,
      metalness: 0.05,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xe6b545,
      roughness: 0.24,
      metalness: 0.84,
      emissive: new THREE.Color(0x2e1b00),
      emissiveIntensity: 0.14,
    });
    const redPanelMat = new THREE.MeshStandardMaterial({
      color: 0xe6323e,
      roughness: 0.48,
      metalness: 0.04,
      side: THREE.DoubleSide,
      emissive: new THREE.Color(0x2a060a),
      emissiveIntensity: 0.12,
    });
    const whitePanelMat = new THREE.MeshStandardMaterial({
      color: 0xfffaf0,
      roughness: 0.52,
      metalness: 0.02,
      side: THREE.DoubleSide,
      emissive: new THREE.Color(0x1e1910),
      emissiveIntensity: 0.08,
    });

    // Wooden shaft & rounded grip knob
    const shaftGeo = new THREE.CylinderGeometry(0.011, 0.013, 0.48, 10);
    const shaft = new THREE.Mesh(shaftGeo, woodMat);
    shaft.position.y = 0.24;
    this.umbrellaGroup.add(shaft);

    const handleHookGeo = new THREE.TorusGeometry(0.032, 0.012, 8, 14, Math.PI);
    const handleHook = new THREE.Mesh(handleHookGeo, woodMat);
    handleHook.position.set(0.032, 0.005, 0);
    handleHook.rotation.z = Math.PI;
    this.umbrellaGroup.add(handleHook);

    const gripRingGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.024, 10);
    const gripRing = new THREE.Mesh(gripRingGeo, brassMat);
    gripRing.position.y = 0.045;
    this.umbrellaGroup.add(gripRing);

    // Scalloped red-and-white cocktail canopy mounted at top of shaft
    this.umbrellaCanopyGroup.position.set(0, 0.44, 0);
    this.umbrellaGroup.add(this.umbrellaCanopyGroup);

    const collarGeo = new THREE.CylinderGeometry(0.02, 0.026, 0.03, 12);
    const collar = new THREE.Mesh(collarGeo, brassMat);
    collar.position.y = 0.09;
    this.umbrellaCanopyGroup.add(collar);

    const brassTipGeo = new THREE.ConeGeometry(0.018, 0.072, 10);
    const brassTip = new THREE.Mesh(brassTipGeo, brassMat);
    brassTip.position.y = 0.138;
    this.umbrellaCanopyGroup.add(brassTip);

    const tipBeadGeo = new THREE.SphereGeometry(0.013, 8, 8);
    const tipBead = new THREE.Mesh(tipBeadGeo, brassMat);
    tipBead.position.y = 0.175;
    this.umbrellaCanopyGroup.add(tipBead);

    // 10 alternating domed gores with scalloped rim tabs & inner wooden ribs
    const goreCount = 10;
    const step = (Math.PI * 2) / goreCount;
    const domePts = [
      new THREE.Vector2(0.008, 0.095),
      new THREE.Vector2(0.11, 0.084),
      new THREE.Vector2(0.22, 0.052),
      new THREE.Vector2(0.32, 0.005),
      new THREE.Vector2(0.37, -0.045),
    ];
    const scallopGeo = new THREE.CircleGeometry(0.068, 10, 0, Math.PI);
    const ribGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 0.35, 6);
    ribGeo.rotateZ(Math.PI * 0.5);

    for (let i = 0; i < goreCount; i++) {
      const startAngle = i * step;
      const mat = i % 2 === 0 ? redPanelMat : whitePanelMat;
      const goreGeo = new THREE.LatheGeometry(domePts, 2, startAngle, step);
      const gore = new THREE.Mesh(goreGeo, mat);
      this.umbrellaCanopyGroup.add(gore);

      // Scalloped hanging fringe tab along each panel's outer edge
      const midAngle = startAngle + step * 0.5;
      const scallop = new THREE.Mesh(scallopGeo, mat);
      scallop.position.set(
        Math.sin(midAngle) * 0.365,
        -0.045,
        Math.cos(midAngle) * 0.365,
      );
      scallop.rotation.order = 'YXZ';
      scallop.rotation.set(Math.PI - 0.18, midAngle, 0);
      this.umbrellaCanopyGroup.add(scallop);

      // Thin wooden support rib underneath
      const rib = new THREE.Mesh(ribGeo, woodMat);
      rib.position.set(
        Math.sin(startAngle) * 0.175,
        0.02,
        Math.cos(startAngle) * 0.175,
      );
      rib.rotation.order = 'YXZ';
      rib.rotation.set(0, startAngle - Math.PI * 0.5, -0.34);
      this.umbrellaCanopyGroup.add(rib);
    }
  }

  /**
   * Swaps cheese wheel skin, scarf colors/stripes, and mounted 3D hat cleanly at runtime.
   */
  applyCosmetics(loadout: CosmeticLoadout): void {
    const skin = createCheeseSkinTextures(loadout.cheese);
    this.wheelTreadMat.map = skin.rimMap;
    this.wheelTreadMat.needsUpdate = true;

    this.wheelCapMat.map = skin.sideMap;
    this.wheelCapMat.bumpMap = skin.sideBump;
    this.wheelCapMat.bumpScale = loadout.cheese === 'swiss' ? 0.038 : 0.024;
    this.wheelCapMat.needsUpdate = true;

    this.currentScarfId = loadout.scarf;
    const scarfPal = SCARF_PALETTES[loadout.scarf];
    this.scarfCollarMat.map = getScarfCollarTexture(loadout.scarf, this.defaultScarfCollarMap);
    this.scarfCollarMat.needsUpdate = true;

    this.scarfPrimaryMat.color.setHex(scarfPal.primary);
    this.scarfPrimaryBaseEmissive.setHex(scarfPal.emissive);
    this.scarfPrimaryMat.emissive.copy(this.scarfPrimaryBaseEmissive);
    this.scarfPrimaryMat.emissiveIntensity = scarfPal.emissiveIntensity;

    this.scarfSecondaryMat.color.setHex(scarfPal.secondary);
    this.scarfFringeMat.color.setHex(scarfPal.fringe);

    this.hatGroups.goggles.visible = loadout.hat === 'goggles';
    this.hatGroups.chef.visible = loadout.hat === 'chef';
    this.hatGroups.crown.visible = loadout.hat === 'crown';

    // Re-sync fever glow if active so new scarf base emissive blends smoothly
    if (this.feverBlend > 0.002) {
      this.applyFeverEmissive(this.feverBlend, 0.5);
    }
  }

  /**
   * Enables or disables the pulsing golden 3.0x Fever aura & shimmer on wheel and scarf.
   */
  setFever(active: boolean): void {
    this.feverActive = active;
  }

  /**
   * Updates active power-up visuals: Cocktail Umbrella (tucked vs open), Magnet rings, Mega Gouda scale & glow.
   */
  setPowerUpVisuals(opts: {
    hasUmbrella: boolean;
    umbrellaOpen: boolean;
    magnetActive: boolean;
    megaActive: boolean;
  }): void {
    this.powerUpHasUmbrella = Boolean(opts.hasUmbrella);
    this.powerUpUmbrellaOpen = Boolean(opts.umbrellaOpen);
    this.powerUpMagnetActive = Boolean(opts.magnetActive);
    this.powerUpMegaActive = Boolean(opts.megaActive);
  }

  /**
   * Sets current ambient side-wind vector in world XZ so the mouse's scarf visibly whips in crosswinds.
   */
  setWindVector(wx: number, wz: number): void {
    this.windX = Number.isFinite(wx) ? wx : 0;
    this.windZ = Number.isFinite(wz) ? wz : 0;
  }

  private applyFeverEmissive(blend: number, pulse: number): void {
    const scarfBaseInt = SCARF_PALETTES[this.currentScarfId].emissiveIntensity;
    const megaGlow = this.megaBlend;
    const wheelGlow = Math.max(blend, megaGlow);

    if (blend <= 0.002) {
      this.feverRingMesh.visible = false;
      this.feverRingMat.opacity = 0;

      this.scarfPrimaryMat.emissive.copy(this.scarfPrimaryBaseEmissive);
      this.scarfPrimaryMat.emissiveIntensity = scarfBaseInt;
      this.scarfSecondaryMat.emissive.copy(this.scarfSecondaryBaseEmissive);
      this.scarfSecondaryMat.emissiveIntensity = 0;
      this.scarfCollarMat.emissive.copy(this.scarfCollarBaseEmissive);
      this.scarfCollarMat.emissiveIntensity = 0;
    } else {
      this.feverRingMesh.visible = true;
      this.feverRingMat.opacity = blend * (0.28 + 0.24 * pulse);
      const ringScale = 1 + pulse * 0.045 * blend;
      this.feverRingMesh.scale.set(1, ringScale, ringScale);

      const shimmer = blend * (0.22 + 0.18 * pulse);
      this.scarfPrimaryMat.emissive.lerpColors(
        this.scarfPrimaryBaseEmissive,
        this.feverGoldColor,
        blend * 0.65,
      );
      this.scarfPrimaryMat.emissiveIntensity = scarfBaseInt + shimmer * 0.85;

      this.scarfSecondaryMat.emissive.lerpColors(
        this.scarfSecondaryBaseEmissive,
        this.feverGoldColor,
        blend * 0.65,
      );
      this.scarfSecondaryMat.emissiveIntensity = shimmer * 0.75;

      this.scarfCollarMat.emissive.lerpColors(
        this.scarfCollarBaseEmissive,
        this.feverGoldColor,
        blend * 0.65,
      );
      this.scarfCollarMat.emissiveIntensity = shimmer * 0.75;
    }

    if (wheelGlow <= 0.002) {
      this.wheelTreadMat.emissive.copy(this.wheelTreadBaseEmissive);
      this.wheelTreadMat.emissiveIntensity = 0.1;
      this.wheelCapMat.emissive.copy(this.wheelCapBaseEmissive);
      this.wheelCapMat.emissiveIntensity = 0.12;
      return;
    }

    // Blend Fever gold and Mega Gouda warm amber glow smoothly on the cheese wheel
    const megaWeight = wheelGlow > 0.001 ? megaGlow / (megaGlow + blend + 0.0001) : 0;
    this.tmpGlowColor.lerpColors(this.feverGoldColor, this.megaGoldColor, megaWeight * 0.85);
    const wheelShimmer = wheelGlow * (0.24 + 0.18 * pulse);

    this.wheelTreadMat.emissive.lerpColors(
      this.wheelTreadBaseEmissive,
      this.tmpGlowColor,
      wheelGlow * 0.76,
    );
    this.wheelTreadMat.emissiveIntensity = 0.1 + wheelShimmer;

    this.wheelCapMat.emissive.lerpColors(
      this.wheelCapBaseEmissive,
      this.tmpGlowColor,
      wheelGlow * 0.76,
    );
    this.wheelCapMat.emissiveIntensity = 0.12 + wheelShimmer;
  }

  private updateFeverVisuals(dt: number, elapsed: number): void {
    const target = this.feverActive ? 1 : 0;
    const prevBlend = this.feverBlend;
    this.feverBlend = damp(this.feverBlend, target, 7.5, dt);
    if (this.feverBlend < 0.002 && target === 0) {
      this.feverBlend = 0;
    }
    if (
      this.feverBlend > 0 ||
      prevBlend > 0 ||
      this.megaBlend > 0 ||
      this.prevMegaBlend > 0
    ) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 9.5);
      this.applyFeverEmissive(this.feverBlend, pulse);
    }
    this.prevMegaBlend = this.megaBlend;
  }

  private updatePowerUpVisuals(dt: number, elapsed: number, state: WheelPhysicsState): void {
    // 1. Cocktail Umbrella visual (tucked behind back vs popped open overhead)
    const umbrellaOpen = this.powerUpUmbrellaOpen || state.animState === 'umbrellaFloat';
    const umbrellaTarget = umbrellaOpen ? 1 : 0;
    this.umbrellaOpenBlend = damp(this.umbrellaOpenBlend, umbrellaTarget, umbrellaOpen ? 14 : 11, dt);
    if (this.umbrellaOpenBlend < 0.002 && umbrellaTarget === 0) {
      this.umbrellaOpenBlend = 0;
    }

    const showUmbrella =
      this.powerUpHasUmbrella || umbrellaOpen || this.umbrellaOpenBlend > 0.01;
    this.umbrellaGroup.visible = showUmbrella;
    if (showUmbrella) {
      const b = easeOutQuad(this.umbrellaOpenBlend);
      // Tucked compactly across mouse's back -> pops straight above head with handle in front of paws
      const posX = lerp(0.055, 0.0, b);
      const posY = lerp(-0.04, 0.06, b);
      const posZ = lerp(0.165, -0.095, b);
      const rotX = lerp(-0.22, -0.04 + Math.cos(elapsed * 2.4) * 0.04, b);
      const rotY = lerp(0.15, Math.sin(elapsed * 2.1) * 0.08, b);
      const rotZ = lerp(-0.52, Math.sin(elapsed * 2.6) * 0.07, b);

      this.umbrellaGroup.position.set(posX, posY, posZ);
      this.umbrellaGroup.rotation.set(rotX, rotY, rotZ);

      // Pop scale smoothly up to 1.35 when open!
      const overallScale = lerp(0.66, 1.35, b);
      this.umbrellaGroup.scale.setScalar(overallScale);

      // Canopy unfurls from tightly folded cone to wide scalloped dome
      const canopyXZ = lerp(0.24, 1.0, b);
      const canopyY = lerp(1.38, 1.0, b);
      this.umbrellaCanopyGroup.scale.set(canopyXZ, canopyY, canopyXZ);
    }

    // 2. Magnet pulsing translucent golden/cyan orbital rings
    const magnetTarget = this.powerUpMagnetActive ? 1 : 0;
    this.magnetBlend = damp(this.magnetBlend, magnetTarget, 8.5, dt);
    if (this.magnetBlend < 0.002 && magnetTarget === 0) {
      this.magnetBlend = 0;
    }

    if (this.magnetBlend <= 0.002) {
      this.magnetGroup.visible = false;
    } else {
      this.magnetGroup.visible = true;
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 7.5);
      const ringScale = 0.96 + pulse * 0.08;
      this.magnetGroup.scale.setScalar(ringScale);

      this.magnetOuterMat.opacity = this.magnetBlend * (0.34 + 0.24 * pulse);
      this.magnetInnerMat.opacity = this.magnetBlend * (0.3 + 0.22 * (1 - pulse));

      this.magnetOuterRing.rotation.set(
        0.58 + Math.sin(elapsed * 2.2) * 0.16,
        elapsed * 2.6,
        0.25,
      );
      this.magnetInnerRing.rotation.set(
        -0.68 + Math.cos(elapsed * 2.5) * 0.16,
        -elapsed * 3.1,
        -0.35,
      );
      this.magnetBeadsGroup.rotation.y = elapsed * 4.2;
      this.magnetBeadsGroup.rotation.z = Math.sin(elapsed * 3.0) * 0.35;
    }
  }

  /**
   * Returns the world-space position of the mouse's head (used to project
   * the radial jump charge gauge right beside the mouse).
   */
  getMouseHeadWorldPos(target?: THREE.Vector3): THREE.Vector3 {
    const out = target ?? new THREE.Vector3();
    this.headGaugeAnchor.updateWorldMatrix(true, false);
    this.headGaugeAnchor.getWorldPosition(out);
    return out;
  }

  /**
   * Resets all dynamic springs, scarf motion, wheel squash, and wipeout detachment.
   */
  reset(): void {
    this.resetWipeoutState();

    this.squashOffset = 0;
    this.squashVel = 0;
    this.anchorBottomBlend = 1;
    this.landingDip = 0;
    this.landingDipVel = 0;
    this.runCycle = 0;
    this.visualFacingYaw = 0;
    this.prevHeadingYaw = 0;
    this.yawRateSmoothed = 0;
    this.earTwitchTimer = 2.0;
    this.earTwitchDuration = 0;
    this.prevChargeRatio = 0;
    this.prevAnimState = 'idle';
    this.lastValidForward.set(0, 0, -1);
    this.feverActive = false;
    this.feverBlend = 0;
    this.powerUpHasUmbrella = false;
    this.powerUpUmbrellaOpen = false;
    this.powerUpMagnetActive = false;
    this.powerUpMegaActive = false;
    this.umbrellaOpenBlend = 0;
    this.magnetBlend = 0;
    this.megaBlend = 0;
    this.prevMegaBlend = 0;
    this.windX = 0;
    this.windZ = 0;
    this.umbrellaGroup.visible = false;
    this.magnetGroup.visible = false;
    this.trickGroup.rotation.set(0, 0, 0);
    this.applyFeverEmissive(0, 0);

    this.poseHipsY = 0.22;
    this.poseHipsZ = 0;
    this.poseTorsoPitch = -0.04;
    this.poseTorsoRoll = 0;
    this.poseHeadPitch = 0.03;
    this.poseHeadYaw = 0;
    this.poseHeadRoll = 0;
    this.poseLeftArmX = 0.22;
    this.poseLeftArmZ = -0.42;
    this.poseRightArmX = 0.22;
    this.poseRightArmZ = 0.42;
    this.poseLeftLegX = 0;
    this.poseLeftLegZ = -0.06;
    this.poseRightLegX = 0;
    this.poseRightLegZ = 0.06;
    this.poseTailPitch = 0;
    this.poseTailYaw = 0;
    this.poseEarBack = 0;
    this.poseCounterLean = 0;

    this.wheelSquashGroup.position.set(0, 0, 0);
    this.wheelSquashGroup.scale.set(1, 1, 1);
    this.riderAnchor.position.set(0, WHEEL_RADIUS, 0);
    this.mouseRoot.position.set(0, 0, 0);
    this.mouseRoot.rotation.set(0, 0, 0);
    this.mouseRoot.scale.set(1, 1, 1);

    for (const tail of this.scarfTails) {
      for (const seg of tail.segments) {
        seg.pitch = seg.restPitch;
        seg.yaw = seg.restYaw;
        seg.pitchVel = 0;
        seg.yawVel = 0;
        seg.pivot.rotation.set(seg.pitch, seg.yaw, 0);
      }
    }
  }

  private resetWipeoutState(): void {
    if (this.wipeoutActive || this.stumbleActive) {
      this.wipeoutActive = false;
      this.stumbleActive = false;
      this.stumbleRemountSquashTriggered = false;
      this.stumbleVel.set(0, 0, 0);
      this.riderAnchor.add(this.mouseRoot);
      this.mouseRoot.position.set(0, 0, 0);
      this.mouseRoot.rotation.order = 'ZYX';
      this.mouseRoot.rotation.set(0, this.visualFacingYaw, 0);
      this.mouseRoot.scale.set(1, 1, 1);
    }
    this.wipeoutHolder.position.set(0, 0, 0);
    this.wipeoutHolder.quaternion.identity();
  }

  private finishStumbleState(): void {
    if (!this.stumbleActive) return;

    // Trigger cute elastic wheel squash & landing dip on clean remount if not already triggered
    if (!this.stumbleRemountSquashTriggered) {
      this.squashVel -= 2.8;
      this.landingDipVel -= 1.8;
      this.stumbleRemountSquashTriggered = true;
    }

    this.stumbleActive = false;
    this.stumbleVel.set(0, 0, 0);

    // Re-attach cleanly under riderAnchor with zero visual pop
    this.riderAnchor.add(this.mouseRoot);
    this.mouseRoot.position.set(0, 0, 0);
    this.mouseRoot.rotation.order = 'ZYX';
    this.mouseRoot.rotation.set(0, this.visualFacingYaw, 0);
    this.mouseRoot.scale.set(1, 1, 1);
    this.poseCounterLean = 0;

    this.wipeoutHolder.position.set(0, 0, 0);
    this.wipeoutHolder.quaternion.identity();
  }

  /**
   * Updates wheel orientation, squash-and-stretch, mouse animation state machine,
   * wipeout physics, and dynamic striped scarf simulation.
   */
  update(dt: number, elapsed: number, state: WheelPhysicsState): void {
    const safeDt = clamp(dt, 0.0001, 0.05);

    // 1. Place character root at physics wheel center
    this.group.position.set(state.position.x, state.position.y, state.position.z);

    // 2. Decompose physics rigid-body quaternion into non-spinning chassis + pure local-X spin
    this.tmpBodyQuat.set(
      state.quaternion.x,
      state.quaternion.y,
      state.quaternion.z,
      state.quaternion.w,
    ).normalize();

    this.tmpAxle.set(1, 0, 0).applyQuaternion(this.tmpBodyQuat).normalize();
    this.tmpForward.crossVectors(WORLD_UP, this.tmpAxle);

    if (this.tmpForward.lengthSq() > 1e-4) {
      this.tmpForward.normalize();
      this.lastValidForward.copy(this.tmpForward);
    } else {
      // Wheel lying flat on its side: project cached forward perpendicular to axle
      this.tmpForward
        .copy(this.lastValidForward)
        .addScaledVector(this.tmpAxle, -this.lastValidForward.dot(this.tmpAxle));
      if (this.tmpForward.lengthSq() > 1e-6) {
        this.tmpForward.normalize();
      } else {
        this.tmpForward.set(
          -Math.sin(state.headingYaw),
          0,
          -Math.cos(state.headingYaw),
        );
      }
    }

    // Orthonormal right-handed basis: X = axle, Z = -forward, Y = Z × X (always points upward-ish)
    this.tmpBack.copy(this.tmpForward).negate();
    this.tmpUp.crossVectors(this.tmpBack, this.tmpAxle).normalize();
    this.tmpMat4.makeBasis(this.tmpAxle, this.tmpUp, this.tmpBack);
    this.tmpChassisQuat.setFromRotationMatrix(this.tmpMat4);

    this.chassisGroup.quaternion.copy(this.tmpChassisQuat);

    // Pure spin quaternion relative to chassis: Q_chassis * Q_spin == Q_body
    this.tmpChassisInv.copy(this.tmpChassisQuat).invert();
    this.tmpSpinQuat.copy(this.tmpChassisInv).multiply(this.tmpBodyQuat);
    this.wheelSpinGroup.quaternion.copy(this.tmpSpinQuat);

    // 3. Mid-air trick wrapper rotation (spin360 around Y, backflip around X)
    const isTrickSpin = state.activeTrick === 'spin360' || state.animState === 'trickSpin';
    const isTrickFlip = state.activeTrick === 'backflip' || state.animState === 'trickFlip';
    if (state.activeTrick === 'none' && !isTrickSpin && !isTrickFlip) {
      this.trickGroup.rotation.set(0, 0, 0);
    } else if (isTrickSpin) {
      const p = easeInOutCubic(state.trickProgress);
      this.trickGroup.rotation.set(0, p * Math.PI * 2, 0);
    } else if (isTrickFlip) {
      const p = easeInOutCubic(state.trickProgress);
      this.trickGroup.rotation.set(p * Math.PI * 2, 0, 0);
    } else {
      this.trickGroup.rotation.set(0, 0, 0);
    }

    // 4. Wheel squash-and-stretch + Mega Gouda scaling
    this.updateWheelSquash(safeDt, state);

    // 5. Track angular yaw rate for scarf centrifugal whip
    let dYaw = state.headingYaw - this.prevHeadingYaw;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    const rawYawRate = dYaw / safeDt;
    this.yawRateSmoothed = damp(this.yawRateSmoothed, clamp(rawYawRate, -8, 8), 10, safeDt);
    this.prevHeadingYaw = state.headingYaw;

    // 6. Handle sky-fall wipeout, 2-stage wheel-fall stumble/recovery, or normal/umbrella riding
    const isUmbrellaFloat = state.animState === 'umbrellaFloat' || this.powerUpUmbrellaOpen;
    const isSkyWipeout = !isUmbrellaFloat && (state.fellFromSky || state.animState === 'wipeout');
    const isStumbleRecovery =
      !isUmbrellaFloat &&
      !isSkyWipeout &&
      (state.animState === 'stumble' || state.animState === 'recovering' || state.tippedOver);

    if (isSkyWipeout) {
      if (!this.wipeoutActive) {
        this.beginWipeout(state);
      }
      this.updateWipeout(safeDt, elapsed, state);
    } else if (isStumbleRecovery) {
      if (this.wipeoutActive) {
        this.resetWipeoutState();
      }
      if (!this.stumbleActive) {
        this.beginStumble(state);
      }
      this.updateStumbleRecovery(safeDt, elapsed, state);
    } else {
      if (this.wipeoutActive) {
        this.resetWipeoutState();
      } else if (this.stumbleActive) {
        this.finishStumbleState();
      }
      this.updateMouseRiding(safeDt, elapsed, state);
    }

    // 7. Update power-ups (umbrella, magnet), dynamic spring-damper scarf tails, & Fever/Mega glow
    this.updatePowerUpVisuals(safeDt, elapsed, state);
    this.updateScarf(safeDt, elapsed, state);
    this.updateFeverVisuals(safeDt, elapsed);

    this.prevChargeRatio = state.chargeRatio;
    this.prevAnimState = state.animState;
  }

  private updateWheelSquash(dt: number, state: WheelPhysicsState): void {
    const isUmbrellaFloat = state.animState === 'umbrellaFloat' || this.powerUpUmbrellaOpen;
    const isSkyWipeout = !isUmbrellaFloat && (state.fellFromSky || state.animState === 'wipeout');
    const isStumbling =
      !isUmbrellaFloat &&
      !isSkyWipeout &&
      (state.animState === 'stumble' || state.animState === 'recovering' || state.tippedOver);

    // Smoothly damp Mega Gouda scale (1.0 -> 1.32x)
    const megaTarget = this.powerUpMegaActive || state.megaActive ? 1 : 0;
    this.megaBlend = damp(this.megaBlend, megaTarget, 6.5, dt);
    if (this.megaBlend < 0.002 && megaTarget === 0) {
      this.megaBlend = 0;
    }
    const megaScale = lerp(1.0, 1.32, this.megaBlend);

    // Kick vertical stretch on hop launch
    if (state.justHopped) {
      this.squashVel += 3.2 + this.prevChargeRatio * 2.4;
      this.landingDipVel -= 1.2;
    }

    // Kick vertical squash on landing impact (landingImpact is vertical speed in m/s, ~0.7..12)
    if (state.landingImpact > 0.5) {
      const impact = clamp((state.landingImpact - 0.5) / 8.0, 0.12, 1.35);
      this.squashVel -= 3.0 * impact;
      this.landingDipVel -= 2.2 * impact;
    }

    // Target squash from jump charge (wheel compresses softly under the crouching mouse)
    const chargeTarget =
      !isSkyWipeout && !isStumbling && state.chargeRatio > 0
        ? -0.2 * easeOutQuad(state.chargeRatio)
        : 0;

    // Damped harmonic spring for juicy elastic wheel bounce
    const stiffness = 175;
    const damping = 13.5;
    const accel = (chargeTarget - this.squashOffset) * stiffness - this.squashVel * damping;
    this.squashVel += accel * dt;
    this.squashOffset = clamp(this.squashOffset + this.squashVel * dt, -0.26, 0.24);

    // Mouse knee absorption spring on landing
    const dipAccel = -this.landingDip * 120 - this.landingDipVel * 12;
    this.landingDipVel += dipAccel * dt;
    this.landingDip = clamp(this.landingDip + this.landingDipVel * dt, -0.1, 0.06);

    // Anchor squash at bottom of wheel when grounded, center when airborne
    const targetAnchor = state.grounded && !isSkyWipeout && !isUmbrellaFloat ? 1 : 0;
    this.anchorBottomBlend = damp(this.anchorBottomBlend, targetAnchor, 16, dt);

    const sY = isSkyWipeout ? 1 : 1 + this.squashOffset;
    const sXZ = isSkyWipeout ? 1 : 1 / Math.sqrt(Math.max(0.5, sY));
    const finalSY = sY * megaScale;
    const finalSXZ = sXZ * megaScale;

    this.wheelSquashGroup.scale.set(finalSXZ, finalSY, finalSXZ);
    this.wheelSquashGroup.position.y = -WHEEL_RADIUS * (1 - finalSY) * this.anchorBottomBlend;

    // Keep riderAnchor seated cleanly on top of the squashed/stretched & Mega-scaled cheese rim
    this.riderAnchor.position.y = this.wheelSquashGroup.position.y + WHEEL_RADIUS * finalSY;
  }

  private updateMouseRiding(dt: number, elapsed: number, state: WheelPhysicsState): void {
    const anim = state.animState;
    const speedAbs = Math.abs(state.forwardSpeed);
    const charge = clamp(state.chargeRatio, 0, 1);

    // Smooth facing yaw: mouseFacing = +1 -> 0 rad (-Z), -1 -> PI rad (+Z)
    const targetFacingYaw = ((1 - clamp(state.mouseFacing, -1, 1)) * 0.5) * Math.PI;
    this.visualFacingYaw = damp(this.visualFacingYaw, targetFacingYaw, 22, dt);

    // Counter-lean against wheel lateral tilt so mouse stays upright-ish atop the rim.
    // Convention: banking RIGHT (+rollAngle, +targetLeanRad) dips +X axle down (axle.y < 0),
    // so chassisTiltRad = lateralTiltRad = -rollAngle; positive Z-rotation in chassis frame
    // tilts the mouse LEFT back toward world upright!
    const chassisTiltRad = Math.asin(clamp(this.tmpAxle.y, -1, 1));
    const effectiveTilt = Math.abs(chassisTiltRad) > 0.001 ? chassisTiltRad : state.lateralTiltRad;
    const targetCounterLean = clamp(-effectiveTilt * 0.56, -0.68, 0.68);
    this.poseCounterLean = damp(this.poseCounterLean, targetCounterLean, 16, dt);

    // Hips/head/arms sit below visualFacingYaw (Y rotation), so flip local roll sign when facing reverse
    const facingSign = Math.cos(this.visualFacingYaw);
    const localEffectiveTilt = effectiveTilt * facingSign;
    const carveLookYaw = clamp(-state.targetLeanRad * 0.28 * facingSign, -0.25, 0.25);

    // Advance scurry cycle in sync with wheel rolling speed
    if (anim === 'runForward' || anim === 'runReverse') {
      const cycleRate = 5.5 + speedAbs * 2.45;
      this.runCycle += dt * cycleRate;
    } else if (anim === 'turnAround') {
      this.runCycle += dt * 11.0;
    } else {
      // Gently decay phase cadence
      this.runCycle += dt * 1.4;
    }

    // Ear twitch timer
    this.earTwitchTimer -= dt;
    if (this.earTwitchTimer <= 0) {
      this.earTwitchTimer = 2.6 + ((Math.sin(elapsed * 13.7) + 1) * 0.5) * 2.8;
      this.earTwitchDuration = 0.24;
      this.earTwitchSide = this.earTwitchSide > 0 ? -1 : 1;
    }
    if (this.earTwitchDuration > 0) {
      this.earTwitchDuration = Math.max(0, this.earTwitchDuration - dt);
    }
    const earTwitchPulse =
      this.earTwitchDuration > 0
        ? Math.sin((this.earTwitchDuration / 0.24) * Math.PI * 2) * 0.26
        : 0;

    // Target pose variables (defaults = idle; note right-hand rule:
    // negative X tilts torso forward toward -Z; positive X tilts head up & swings limbs forward;
    // negative Z spreads left limb outward (-X); positive Z spreads right limb outward (+X))
    let tgtHipsY = 0.22 + Math.sin(elapsed * 3.1) * 0.008;
    let tgtHipsZ = 0.0;
    let tgtTorsoPitch = -0.05 - Math.sin(elapsed * 3.1) * 0.015;
    let tgtTorsoRoll = -localEffectiveTilt * 0.2;
    let tgtHeadPitch = 0.03;
    let tgtHeadYaw = Math.sin(elapsed * 1.15) * 0.1;
    let tgtHeadRoll = -localEffectiveTilt * 0.14;

    // Balance arms react subtly to lateral tilt like a tightrope walker
    const tiltArmComp = clamp(localEffectiveTilt * 0.85, -0.55, 0.55);
    let tgtLeftArmX = 0.22;
    let tgtLeftArmZ = -0.42 - Math.max(0, tiltArmComp) * 0.65;
    let tgtRightArmX = 0.22;
    let tgtRightArmZ = 0.42 - Math.min(0, tiltArmComp) * 0.65;

    let tgtLeftLegX = 0.0;
    let tgtLeftLegZ = -0.06;
    let tgtRightLegX = 0.0;
    let tgtRightLegZ = 0.06;

    let tgtTailPitch = 0.05 + Math.sin(elapsed * 2.8) * 0.06;
    let tgtTailYaw = Math.sin(elapsed * 2.1) * 0.16 - this.yawRateSmoothed * 0.08;
    let tgtEarBack = 0.0;

    let bodyQuiverX = 0;
    let bodyQuiverY = 0;
    let breathScaleY = 1 + Math.sin(elapsed * 3.1) * 0.022;
    let breathScaleXZ = 1 / Math.sqrt(breathScaleY);

    switch (anim) {
      case 'idle': {
        // Subtle weight shift when balanced
        tgtHipsY += this.landingDip;
        break;
      }

      case 'runForward':
      case 'runReverse': {
        const strideSin = Math.sin(this.runCycle);
        const strideCos = Math.cos(this.runCycle);
        const runEnergy = clamp(0.35 + speedAbs / 11.0, 0.35, 1.15);

        tgtHipsY = 0.225 + Math.abs(strideSin) * 0.03 * runEnergy + this.landingDip;
        tgtHipsZ = -0.025 * runEnergy;
        tgtTorsoPitch = -(0.16 + 0.14 * runEnergy + Math.abs(strideCos) * 0.04);
        tgtTorsoRoll = strideSin * 0.07 * runEnergy - localEffectiveTilt * 0.18;

        // Crane head up to look ahead despite forward torso lean
        tgtHeadPitch = -tgtTorsoPitch * 0.72;
        tgtHeadYaw = clamp(this.yawRateSmoothed * 0.12 + carveLookYaw, -0.38, 0.38);
        tgtHeadRoll = -tgtTorsoRoll * 0.5 - localEffectiveTilt * 0.12;

        // Fast scurrying legs + energetic counter-swinging arms
        tgtLeftLegX = strideSin * 0.82 * runEnergy;
        tgtRightLegX = -strideSin * 0.82 * runEnergy;
        tgtLeftLegZ = -0.08;
        tgtRightLegZ = 0.08;

        tgtLeftArmX = -strideSin * 0.72 * runEnergy + 0.28;
        tgtRightArmX = strideSin * 0.72 * runEnergy + 0.28;
        tgtLeftArmZ = -0.48 - Math.max(0, tiltArmComp) * 0.7;
        tgtRightArmZ = 0.48 - Math.min(0, tiltArmComp) * 0.7;

        tgtTailPitch = -0.18 - 0.12 * runEnergy + strideCos * 0.08;
        tgtTailYaw = strideSin * 0.16 - this.yawRateSmoothed * 0.12;
        tgtEarBack = 0.12 * runEnergy + Math.abs(strideSin) * 0.06;

        breathScaleY = 1 + Math.abs(strideSin) * 0.035;
        breathScaleXZ = 1 / Math.sqrt(breathScaleY);
        break;
      }

      case 'turnAround': {
        // Quick dramatic spin-around hop on top of the wheel!
        const spinProgress = Math.sin(clamp(this.visualFacingYaw / Math.PI, 0, 1) * Math.PI);
        tgtHipsY = 0.255 + spinProgress * 0.055;
        tgtTorsoPitch = -0.06;
        tgtTorsoRoll = 0.22 * spinProgress;
        tgtHeadPitch = 0.06;
        tgtHeadYaw = 0.35 * spinProgress;

        // Arms flared wide like a figure-skating mouse
        tgtLeftArmX = 0.15;
        tgtRightArmX = 0.15;
        tgtLeftArmZ = -1.25;
        tgtRightArmZ = 1.25;

        // Quick tippy-toe scurry steps
        const step = Math.sin(this.runCycle);
        tgtLeftLegX = step * 0.55;
        tgtRightLegX = -step * 0.55;
        tgtLeftLegZ = -0.08;
        tgtRightLegZ = 0.08;
        tgtTailPitch = -0.22;
        tgtTailYaw = 0.55 * spinProgress;
        tgtEarBack = -0.1;
        break;
      }

      case 'chargeCrouch': {
        // Signature pose: mouse drops onto its belly hugging the curved cheese wheel rim!
        const c = easeOutQuad(charge);
        tgtHipsY = lerp(0.21, 0.115, c);
        tgtHipsZ = lerp(0.0, -0.04, c);
        tgtTorsoPitch = lerp(-0.18, -1.02, c);
        tgtTorsoRoll = -localEffectiveTilt * 0.14;

        // Head cranes upward so cute determined eyes keep looking forward!
        tgtHeadPitch = lerp(0.14, 0.84, c);
        tgtHeadYaw = 0;

        // Arms reach forward & wrap around the sides of the cheese wheel rim
        tgtLeftArmX = lerp(0.42, 1.18, c);
        tgtRightArmX = lerp(0.42, 1.18, c);
        tgtLeftArmZ = lerp(-0.42, -0.64, c);
        tgtRightArmZ = lerp(0.42, 0.64, c);

        // Legs tuck back hugging the rear curve of the rim
        tgtLeftLegX = lerp(0.0, 0.18, c);
        tgtRightLegX = lerp(0.0, 0.18, c);
        tgtLeftLegZ = lerp(-0.1, -0.32, c);
        tgtRightLegZ = lerp(0.1, 0.32, c);

        tgtTailPitch = lerp(0.05, 0.45, c);
        tgtTailYaw = Math.sin(elapsed * 24) * 0.08 * c;
        tgtEarBack = lerp(0.08, 0.32, c);

        // Comedic quiver at high charge!
        if (charge > 0.58) {
          const q = (charge - 0.58) / 0.42;
          bodyQuiverX = Math.sin(elapsed * 58) * 0.011 * q;
          bodyQuiverY = Math.cos(elapsed * 67) * 0.007 * q;
          tgtTailYaw += Math.sin(elapsed * 52) * 0.18 * q;
        }

        breathScaleY = 1 - 0.06 * c;
        breathScaleXZ = 1 + 0.04 * c;
        break;
      }

      case 'airborne': {
        const vy = state.linearVelocity.y;
        const riseFactor = clamp(vy / 9.0, -1, 1);

        // Tucked lively mid-air cling/hop pose
        tgtHipsY = 0.21 + riseFactor * 0.045;
        tgtHipsZ = -0.02;
        tgtTorsoPitch = -(0.32 - riseFactor * 0.16);
        tgtTorsoRoll = -localEffectiveTilt * 0.18;

        tgtHeadPitch = 0.26 - riseFactor * 0.1;
        tgtHeadYaw = clamp(this.yawRateSmoothed * 0.1, -0.3, 0.3);

        // Arms reach out/up excitedly while clinging over the cheese wheel
        tgtLeftArmX = 0.65 - riseFactor * 0.35;
        tgtRightArmX = 0.65 - riseFactor * 0.35;
        tgtLeftArmZ = -0.82 - (riseFactor < 0 ? -riseFactor * 0.38 : 0);
        tgtRightArmZ = 0.82 + (riseFactor < 0 ? -riseFactor * 0.38 : 0);

        // Knees/feet tucked close to the rim
        const airKick = Math.sin(elapsed * 14) * 0.14;
        tgtLeftLegX = 0.48 + airKick;
        tgtRightLegX = 0.48 - airKick;
        tgtLeftLegZ = -0.22;
        tgtRightLegZ = 0.22;

        tgtTailPitch = 0.22 + riseFactor * 0.35;
        tgtTailYaw = Math.sin(elapsed * 10) * 0.14;
        tgtEarBack = 0.22 + riseFactor * 0.2;

        breathScaleY = 1 + riseFactor * 0.05;
        breathScaleXZ = 1 / Math.sqrt(breathScaleY);
        break;
      }

      case 'trickSpin': {
        // Celebratory 360-spin pose: flared arms wide, proud chest, playful tucked feet!
        const spinPulse = Math.sin(clamp(state.trickProgress, 0, 1) * Math.PI);
        tgtHipsY = 0.255 + spinPulse * 0.04;
        tgtHipsZ = -0.01;
        tgtTorsoPitch = -0.06;
        tgtTorsoRoll = 0.16 * spinPulse;
        tgtHeadPitch = 0.14;
        tgtHeadYaw = 0.26 * spinPulse;

        tgtLeftArmX = 0.36;
        tgtRightArmX = 0.36;
        tgtLeftArmZ = -1.42;
        tgtRightArmZ = 1.42;

        tgtLeftLegX = 0.38;
        tgtRightLegX = 0.22;
        tgtLeftLegZ = -0.18;
        tgtRightLegZ = 0.18;

        tgtTailPitch = -0.15;
        tgtTailYaw = 0.65 * spinPulse;
        tgtEarBack = 0.12;

        breathScaleY = 1.04;
        breathScaleXZ = 0.98;
        break;
      }

      case 'trickFlip': {
        // Aerodynamic tucked backflip pose: knees tucked tight, paws gripping rim, ears back!
        const flipPulse = Math.sin(clamp(state.trickProgress, 0, 1) * Math.PI);
        tgtHipsY = 0.175;
        tgtHipsZ = -0.025;
        tgtTorsoPitch = -0.62 - flipPulse * 0.18;
        tgtTorsoRoll = 0;
        tgtHeadPitch = 0.42;
        tgtHeadYaw = 0;

        tgtLeftArmX = 1.05;
        tgtRightArmX = 1.05;
        tgtLeftArmZ = -0.44;
        tgtRightArmZ = 0.44;

        tgtLeftLegX = 1.02;
        tgtRightLegX = 1.02;
        tgtLeftLegZ = -0.24;
        tgtRightLegZ = 0.24;

        tgtTailPitch = -0.35;
        tgtTailYaw = Math.sin(elapsed * 18) * 0.16;
        tgtEarBack = 0.38;

        breathScaleY = 0.94;
        breathScaleXZ = 1.03;
        break;
      }

      case 'umbrellaFloat': {
        // Mary-Poppins sky rescue: both paws grip umbrella handle overhead, legs dangle & kick gently!
        const sway = Math.sin(elapsed * 2.6);
        const kick = Math.sin(elapsed * 7.4);
        tgtHipsY = 0.28 + Math.sin(elapsed * 3.2) * 0.025;
        tgtHipsZ = 0.01;
        tgtTorsoPitch = 0.06 + Math.cos(elapsed * 2.2) * 0.04;
        tgtTorsoRoll = sway * 0.11;

        tgtHeadPitch = 0.12;
        tgtHeadYaw = Math.sin(elapsed * 1.9) * 0.18;
        tgtHeadRoll = -sway * 0.06;

        // Both arms reach forward and up to clasp the wooden cocktail umbrella handle
        tgtLeftArmX = 1.88;
        tgtRightArmX = 1.88;
        tgtLeftArmZ = 0.34;
        tgtRightArmZ = -0.34;

        // Legs dangle and gently kick in mid-air
        tgtLeftLegX = -0.14 + kick * 0.36;
        tgtRightLegX = -0.14 - kick * 0.36;
        tgtLeftLegZ = -0.11;
        tgtRightLegZ = 0.11;

        tgtTailPitch = 0.38 + Math.sin(elapsed * 4.0) * 0.1;
        tgtTailYaw = sway * 0.28;
        tgtEarBack = -0.06;

        breathScaleY = 1.03;
        breathScaleXZ = 0.985;
        break;
      }

      case 'stumble':
      case 'recovering':
      case 'wipeout':
        break;
    }

    // Override pose if powerUpUmbrellaOpen or activeTrick is set even while animState is airborne
    if (this.powerUpUmbrellaOpen && anim !== 'umbrellaFloat') {
      const sway = Math.sin(elapsed * 2.6);
      const kick = Math.sin(elapsed * 7.4);
      tgtHipsY = 0.28 + Math.sin(elapsed * 3.2) * 0.025;
      tgtTorsoPitch = 0.06;
      tgtTorsoRoll = sway * 0.11;
      tgtLeftArmX = 1.88;
      tgtRightArmX = 1.88;
      tgtLeftArmZ = 0.34;
      tgtRightArmZ = -0.34;
      tgtLeftLegX = -0.14 + kick * 0.36;
      tgtRightLegX = -0.14 - kick * 0.36;
      tgtLeftLegZ = -0.11;
      tgtRightLegZ = 0.11;
      tgtTailPitch = 0.38;
      tgtTailYaw = sway * 0.28;
    } else if (state.activeTrick === 'spin360' && anim !== 'trickSpin') {
      const spinPulse = Math.sin(clamp(state.trickProgress, 0, 1) * Math.PI);
      tgtHipsY = 0.255 + spinPulse * 0.04;
      tgtTorsoPitch = -0.06;
      tgtLeftArmX = 0.36;
      tgtRightArmX = 0.36;
      tgtLeftArmZ = -1.42;
      tgtRightArmZ = 1.42;
      tgtTailYaw = 0.65 * spinPulse;
    } else if (state.activeTrick === 'backflip' && anim !== 'trickFlip') {
      tgtHipsY = 0.175;
      tgtTorsoPitch = -0.68;
      tgtLeftArmX = 1.05;
      tgtRightArmX = 1.05;
      tgtLeftArmZ = -0.44;
      tgtRightArmZ = 0.44;
      tgtLeftLegX = 1.02;
      tgtRightLegX = 1.02;
      tgtEarBack = 0.38;
    }

    // Smoothly blend all joint targets
    const blendRate = anim === 'chargeCrouch' || this.prevAnimState === 'chargeCrouch' ? 18 : 15;
    this.poseHipsY = damp(this.poseHipsY, tgtHipsY, blendRate, dt);
    this.poseHipsZ = damp(this.poseHipsZ, tgtHipsZ, blendRate, dt);
    this.poseTorsoPitch = damp(this.poseTorsoPitch, tgtTorsoPitch, blendRate, dt);
    this.poseTorsoRoll = damp(this.poseTorsoRoll, tgtTorsoRoll, blendRate, dt);
    this.poseHeadPitch = damp(this.poseHeadPitch, tgtHeadPitch, blendRate, dt);
    this.poseHeadYaw = damp(this.poseHeadYaw, tgtHeadYaw, blendRate, dt);
    this.poseHeadRoll = damp(this.poseHeadRoll, tgtHeadRoll, blendRate, dt);
    this.poseLeftArmX = damp(this.poseLeftArmX, tgtLeftArmX, blendRate, dt);
    this.poseLeftArmZ = damp(this.poseLeftArmZ, tgtLeftArmZ, blendRate, dt);
    this.poseRightArmX = damp(this.poseRightArmX, tgtRightArmX, blendRate, dt);
    this.poseRightArmZ = damp(this.poseRightArmZ, tgtRightArmZ, blendRate, dt);
    this.poseLeftLegX = damp(this.poseLeftLegX, tgtLeftLegX, 20, dt);
    this.poseLeftLegZ = damp(this.poseLeftLegZ, tgtLeftLegZ, 16, dt);
    this.poseRightLegX = damp(this.poseRightLegX, tgtRightLegX, 20, dt);
    this.poseRightLegZ = damp(this.poseRightLegZ, tgtRightLegZ, 16, dt);
    this.poseTailPitch = damp(this.poseTailPitch, tgtTailPitch, 12, dt);
    this.poseTailYaw = damp(this.poseTailYaw, tgtTailYaw, 12, dt);
    this.poseEarBack = damp(this.poseEarBack, tgtEarBack, 14, dt);

    // Apply transforms to mouse skeleton
    this.mouseRoot.position.set(bodyQuiverX, bodyQuiverY, 0);
    // Counter-lean in chassis frame (Z), then turn to mouseFacing around Y
    this.mouseRoot.rotation.order = 'ZYX';
    this.mouseRoot.rotation.set(0, this.visualFacingYaw, this.poseCounterLean);

    this.hipsGroup.position.set(0, this.poseHipsY, this.poseHipsZ);
    this.hipsGroup.rotation.set(this.poseTorsoPitch, 0, this.poseTorsoRoll);
    this.torsoMeshGroup.scale.set(breathScaleXZ, breathScaleY, breathScaleXZ);

    this.headGroup.rotation.set(this.poseHeadPitch, this.poseHeadYaw, this.poseHeadRoll);

    // Ears with independent twitch
    const leftTwitch = this.earTwitchSide < 0 ? earTwitchPulse : 0;
    const rightTwitch = this.earTwitchSide > 0 ? earTwitchPulse : 0;
    this.leftEarPivot.rotation.set(-0.08 + this.poseEarBack, 0.28 + leftTwitch, 0.24 + leftTwitch * 0.5);
    this.rightEarPivot.rotation.set(-0.08 + this.poseEarBack, -0.28 - rightTwitch, -0.24 - rightTwitch * 0.5);

    this.leftArmPivot.rotation.set(this.poseLeftArmX, 0, this.poseLeftArmZ);
    this.rightArmPivot.rotation.set(this.poseRightArmX, 0, this.poseRightArmZ);

    this.leftLegPivot.rotation.set(this.poseLeftLegX, 0, this.poseLeftLegZ);
    this.rightLegPivot.rotation.set(this.poseRightLegX, 0, this.poseRightLegZ);

    this.tailPivot.rotation.set(this.poseTailPitch, this.poseTailYaw, 0);
  }

  private beginStumble(state: WheelPhysicsState): void {
    this.stumbleActive = true;
    this.stumbleRemountSquashTriggered = false;

    // Capture current mouse world position & orientation before detaching from wheel
    this.group.updateMatrixWorld(true);
    this.mouseRoot.getWorldPosition(this.tmpVecA);
    this.mouseRoot.getWorldQuaternion(this.stumbleStartQuat);

    this.stumbleStartRelPos.set(
      this.tmpVecA.x - state.position.x,
      this.tmpVecA.y - state.position.y,
      this.tmpVecA.z - state.position.z,
    );
    this.stumblePrevWorldPos.copy(this.tmpVecA);
    this.stumbleVel.set(state.linearVelocity.x, state.linearVelocity.y, state.linearVelocity.z);

    // Reparent mouseRoot under wipeoutHolder so wheel tilt/righting doesn't drag the mouse
    this.wipeoutHolder.add(this.mouseRoot);
    this.mouseRoot.position.set(0, 0, 0);
    this.mouseRoot.rotation.set(0, 0, 0);
    this.mouseRoot.scale.set(1, 1, 1);

    // Determine horizontal spill direction along the wheel's tilted side
    this.stumbleForwardDir.set(-Math.sin(state.headingYaw), 0, -Math.cos(state.headingYaw)).normalize();
    this.stumbleSideDir.set(this.tmpUp.x, 0, this.tmpUp.z);
    if (this.stumbleSideDir.lengthSq() > 0.02) {
      this.stumbleSideDir.normalize();
    } else {
      const sideSign = state.lateralTiltRad <= 0 ? 1 : -1;
      this.stumbleSideDir.set(Math.cos(state.headingYaw) * sideSign, 0, -Math.sin(state.headingYaw) * sideSign);
    }
    this.stumbleSideSign = this.stumbleSideDir.dot(this.tmpAxle) >= 0 ? 1 : -1;

    // Land near deck level right beside the cheese wheel (close enough to stay on deck)
    const sideDist = 1.02;
    const fwdNudge = 0.16;
    this.stumbleLandRelXZ.set(
      this.stumbleSideDir.x * sideDist + this.stumbleForwardDir.x * fwdNudge,
      0,
      this.stumbleSideDir.z * sideDist + this.stumbleForwardDir.z * fwdNudge,
    );

    // Target comical sprawled orientation on the deck (facing roughly toward the wheel, flopped on belly/side)
    const faceWheelYaw = Math.atan2(this.stumbleSideDir.x, this.stumbleSideDir.z);
    this.tmpEuler.set(0.32, faceWheelYaw, this.stumbleSideSign * 1.18, 'YXZ');
    this.stumbleFlopQuat.setFromEuler(this.tmpEuler);

    // Upright scramble orientation facing back toward the cheese wheel, ready to spring up
    this.tmpEuler.set(0, faceWheelYaw, 0, 'YXZ');
    this.stumbleScrambleQuat.setFromEuler(this.tmpEuler);
  }

  private updateStumbleRecovery(dt: number, elapsed: number, state: WheelPhysicsState): void {
    // Keep visualFacingYaw synced to mouseFacing so remount lands seamlessly in the exact riding direction
    const targetFacingYaw = ((1 - clamp(state.mouseFacing, -1, 1)) * 0.5) * Math.PI;
    this.visualFacingYaw = damp(this.visualFacingYaw, targetFacingYaw, 18, dt);

    // Drive cleanly off physics recoveryProgress [0..1]
    const p = clamp(state.recoveryProgress, 0, 1);

    // Exact geometric distance from wheel center to the deck plane at the wheel's current tilt
    const absUpY = clamp(Math.abs(this.tmpUp.y), 0, 1);
    const sinTilt = Math.sqrt(Math.max(0, 1 - absUpY * absUpY));
    const wheelToDeck = absUpY * WHEEL_RADIUS + sinTilt * WHEEL_HALF_WIDTH;
    const deckRelY = -wheelToDeck;

    // Current riderAnchor position & riding orientation in this.group-relative space
    this.tmpVecC.copy(this.riderAnchor.position).applyQuaternion(this.chassisGroup.quaternion);
    this.tmpQuatB.setFromAxisAngle(WORLD_UP, this.visualFacingYaw);
    this.tmpQuatB.premultiply(this.chassisGroup.quaternion).normalize();

    const relPos = this.tmpVecA;
    const curQuat = this.tmpQuatA;
    let bodyScaleX = 1;
    let bodyScaleY = 1;

    if (p < 0.55 && state.animState !== 'recovering') {
      // --- STAGE 1: STUMBLE (0.0 -> 0.55) ---
      if (p < 0.36) {
        // 1a. Comical pop off the tilted side in a short arc toward deck level beside the wheel
        const t = clamp(p / 0.36, 0, 1);
        const horizEase = 1 - (1 - t) * (1 - t);
        const arcHeight = Math.sin(t * Math.PI) * 0.52;

        relPos.set(
          lerp(this.stumbleStartRelPos.x, this.stumbleLandRelXZ.x, horizEase),
          lerp(this.stumbleStartRelPos.y, deckRelY + 0.05, t) + arcHeight,
          lerp(this.stumbleStartRelPos.z, this.stumbleLandRelXZ.z, horizEase),
        );

        // Playful tumble roll from riding orientation into deck flop
        curQuat.copy(this.stumbleStartQuat).slerp(this.stumbleFlopQuat, horizEase);
        this.tmpQuatC.setFromAxisAngle(
          this.stumbleForwardDir,
          -this.stumbleSideSign * Math.sin(t * Math.PI) * 1.15,
        );
        curQuat.premultiply(this.tmpQuatC).normalize();

        // Comical mid-air flailing paws, kicking feet, wagging tail
        const flail = elapsed * 26;
        this.poseHipsY = 0.22;
        this.poseHipsZ = 0;
        this.poseTorsoPitch = 0.16 + Math.sin(flail * 0.5) * 0.15;
        this.poseTorsoRoll = Math.cos(flail * 0.6) * 0.22;
        this.poseHeadPitch = 0.24;
        this.poseHeadYaw = Math.sin(flail * 0.7) * 0.35;
        this.poseHeadRoll = Math.cos(flail * 0.5) * 0.25;
        this.poseLeftArmX = Math.sin(flail) * 1.0 + 0.45;
        this.poseRightArmX = -Math.sin(flail) * 1.0 + 0.45;
        this.poseLeftArmZ = -1.25 - Math.cos(flail) * 0.3;
        this.poseRightArmZ = 1.25 + Math.cos(flail) * 0.3;
        this.poseLeftLegX = Math.cos(flail * 1.1) * 0.85;
        this.poseRightLegX = -Math.cos(flail * 1.1) * 0.85;
        this.poseLeftLegZ = -0.32;
        this.poseRightLegZ = 0.32;
        this.poseTailPitch = 0.45 + Math.sin(flail * 0.9) * 0.3;
        this.poseTailYaw = Math.cos(flail) * 0.55;
        this.poseEarBack = 0.32;
      } else {
        // 1b. Deck flop bounce & dazed paw scramble beside the wheel
        const t = clamp((p - 0.36) / 0.19, 0, 1);
        const bounce = Math.sin(t * Math.PI) * 0.13 * (1 - t * 0.6);
        const slide = easeOutQuad(t) * 0.08;

        relPos.set(
          this.stumbleLandRelXZ.x + this.stumbleSideDir.x * slide,
          deckRelY + 0.04 + bounce,
          this.stumbleLandRelXZ.z + this.stumbleSideDir.z * slide,
        );

        // Start rolling back upright toward the end of the flop
        const rightUpBlend = clamp((t - 0.45) / 0.55, 0, 1);
        curQuat.copy(this.stumbleFlopQuat).slerp(this.stumbleScrambleQuat, rightUpBlend * 0.45);

        // Impact squish on deck touchdown
        const squish = Math.exp(-t * 7.5) * 0.22;
        bodyScaleY = 1 - squish;
        bodyScaleX = 1 + squish * 0.65;

        const wiggle = elapsed * 22;
        this.poseHipsY = lerp(0.18, 0.16, t);
        this.poseHipsZ = 0;
        this.poseTorsoPitch = lerp(-0.35, -0.48, t);
        this.poseTorsoRoll = Math.sin(wiggle * 0.6) * 0.18 * (1 - t * 0.5);
        this.poseHeadPitch = lerp(0.32, 0.42, t);
        this.poseHeadYaw = Math.sin(wiggle * 0.8) * 0.38 * (1 - t * 0.4);
        this.poseHeadRoll = Math.cos(wiggle * 0.7) * 0.22;
        this.poseLeftArmX = 0.85 + Math.sin(wiggle) * 0.35;
        this.poseRightArmX = 0.85 - Math.sin(wiggle) * 0.35;
        this.poseLeftArmZ = -0.82;
        this.poseRightArmZ = 0.82;
        this.poseLeftLegX = -0.25 + Math.cos(wiggle) * 0.45;
        this.poseRightLegX = -0.25 - Math.cos(wiggle) * 0.45;
        this.poseLeftLegZ = -0.22;
        this.poseRightLegZ = 0.22;
        this.poseTailPitch = 0.28;
        this.poseTailYaw = Math.sin(wiggle * 1.1) * 0.55;
        this.poseEarBack = 0.24 * (1 - t);
      }
    } else {
      // --- STAGE 2: RECOVERING (0.55 -> 1.0) ---
      const launchX = this.stumbleLandRelXZ.x + this.stumbleSideDir.x * 0.08;
      const launchZ = this.stumbleLandRelXZ.z + this.stumbleSideDir.z * 0.08;

      if (p < 0.68) {
        // 2a. Scramble onto pink feet & springy anticipation crouch facing the wheel
        const t = clamp((p - 0.55) / 0.13, 0, 1);
        const smooth = t * t * (3 - 2 * t);

        relPos.set(launchX, deckRelY + 0.02, launchZ);
        curQuat.copy(this.stumbleFlopQuat).slerp(this.stumbleScrambleQuat, lerp(0.45, 1.0, smooth));

        // Elastic anticipation crouch before the spring leap
        const crouch = Math.sin(t * Math.PI * 0.85);
        bodyScaleY = 1 - crouch * 0.15;
        bodyScaleX = 1 + crouch * 0.09;

        this.poseHipsY = lerp(0.16, 0.13, smooth);
        this.poseHipsZ = -0.02 * smooth;
        this.poseTorsoPitch = lerp(-0.48, -0.62, smooth);
        this.poseTorsoRoll = 0;
        this.poseHeadPitch = lerp(0.42, 0.54, smooth);
        this.poseHeadYaw = 0;
        this.poseHeadRoll = 0;
        this.poseLeftArmX = lerp(0.85, 0.72, smooth);
        this.poseRightArmX = lerp(0.85, 0.72, smooth);
        this.poseLeftArmZ = lerp(-0.82, -0.58, smooth);
        this.poseRightArmZ = lerp(0.82, 0.58, smooth);
        this.poseLeftLegX = 0.22 * smooth;
        this.poseRightLegX = 0.22 * smooth;
        this.poseLeftLegZ = -0.14;
        this.poseRightLegZ = 0.14;
        this.poseTailPitch = 0.32;
        this.poseTailYaw = Math.sin(elapsed * 20) * 0.22;
        this.poseEarBack = 0.16;
      } else {
        // 2b. Lively parabolic arc-leap right back onto riderAnchor atop the righted cheese wheel!
        const t = clamp((p - 0.68) / 0.32, 0, 1);
        const arcY = Math.sin(t * Math.PI) * 0.78;

        relPos.set(
          lerp(launchX, this.tmpVecC.x, t),
          lerp(deckRelY + 0.02, this.tmpVecC.y, t) + arcY,
          lerp(launchZ, this.tmpVecC.z, t),
        );

        // Smoothly rotate from facing wheel into exact riding orientation by t = 1.0
        const rotEase = t * t * (3 - 2 * t);
        curQuat.copy(this.stumbleScrambleQuat).slerp(this.tmpQuatB, rotEase);

        // Stretch upward during rise, compress subtly right on touchdown
        const flightStretch = Math.sin(t * Math.PI) * 0.11;
        bodyScaleY = 1 + flightStretch;
        bodyScaleX = 1 / Math.sqrt(Math.max(0.6, bodyScaleY));

        // Heroic mid-air leap pose blending cleanly into balanced riding stance at t = 1.0
        const midAir = Math.sin(t * Math.PI);
        this.poseHipsY = lerp(0.15, 0.22, rotEase) + midAir * 0.04;
        this.poseHipsZ = -0.02 * midAir;
        this.poseTorsoPitch = lerp(-0.45, -0.05, rotEase) - midAir * 0.18;
        this.poseTorsoRoll = 0;
        this.poseHeadPitch = lerp(0.35, 0.03, rotEase) + midAir * 0.12;
        this.poseHeadYaw = 0;
        this.poseHeadRoll = 0;
        this.poseLeftArmX = lerp(0.72, 0.22, rotEase) + midAir * 0.45;
        this.poseRightArmX = lerp(0.72, 0.22, rotEase) + midAir * 0.45;
        this.poseLeftArmZ = lerp(-0.58, -0.42, rotEase) - midAir * 0.55;
        this.poseRightArmZ = lerp(0.58, 0.42, rotEase) + midAir * 0.55;
        this.poseLeftLegX = midAir * 0.55;
        this.poseRightLegX = midAir * 0.35;
        this.poseLeftLegZ = lerp(-0.14, -0.06, rotEase) - midAir * 0.12;
        this.poseRightLegZ = lerp(0.14, 0.06, rotEase) + midAir * 0.12;
        this.poseTailPitch = lerp(0.32, 0.05, rotEase) + midAir * 0.25;
        this.poseTailYaw = Math.sin(elapsed * 16) * 0.18 * midAir;
        this.poseEarBack = midAir * 0.28;

        // Trigger elastic wheel squash & knee dip right as pink feet touch down on the rim!
        if (t >= 0.92 && !this.stumbleRemountSquashTriggered) {
          this.squashVel -= 2.8;
          this.landingDipVel -= 1.8;
          this.stumbleRemountSquashTriggered = true;
        }
      }
    }

    this.wipeoutHolder.position.copy(relPos);
    this.wipeoutHolder.quaternion.copy(curQuat);

    // Track world-space velocity of the tumbling/leaping mouse for lively scarf physics
    const worldX = state.position.x + relPos.x;
    const worldY = state.position.y + relPos.y;
    const worldZ = state.position.z + relPos.z;
    this.stumbleVel.set(
      clamp((worldX - this.stumblePrevWorldPos.x) / dt, -14, 14),
      clamp((worldY - this.stumblePrevWorldPos.y) / dt, -14, 14),
      clamp((worldZ - this.stumblePrevWorldPos.z) / dt, -14, 14),
    );
    this.stumblePrevWorldPos.set(worldX, worldY, worldZ);

    // Apply pose to mouse skeleton
    this.hipsGroup.position.set(0, this.poseHipsY, this.poseHipsZ);
    this.hipsGroup.rotation.set(this.poseTorsoPitch, 0, this.poseTorsoRoll);
    this.torsoMeshGroup.scale.set(bodyScaleX, bodyScaleY, bodyScaleX);

    this.headGroup.rotation.set(this.poseHeadPitch, this.poseHeadYaw, this.poseHeadRoll);
    this.leftEarPivot.rotation.set(-0.08 + this.poseEarBack, 0.28, 0.24);
    this.rightEarPivot.rotation.set(-0.08 + this.poseEarBack, -0.28, -0.24);
    this.leftArmPivot.rotation.set(this.poseLeftArmX, 0, this.poseLeftArmZ);
    this.rightArmPivot.rotation.set(this.poseRightArmX, 0, this.poseRightArmZ);
    this.leftLegPivot.rotation.set(this.poseLeftLegX, 0, this.poseLeftLegZ);
    this.rightLegPivot.rotation.set(this.poseRightLegX, 0, this.poseRightLegZ);
    this.tailPivot.rotation.set(this.poseTailPitch, this.poseTailYaw, 0);
  }

  private beginWipeout(state: WheelPhysicsState): void {
    const fromStumble = this.stumbleActive;
    this.stumbleActive = false;
    this.wipeoutActive = true;

    // Capture current mouse world position & orientation before detaching from wheel
    this.group.updateMatrixWorld(true);
    this.mouseRoot.getWorldPosition(this.wipeoutWorldPos);
    this.mouseRoot.getWorldQuaternion(this.wipeoutQuat);

    // Reparent mouseRoot under wipeoutHolder so wheel tumble doesn't drag the mouse
    this.wipeoutHolder.add(this.mouseRoot);
    this.mouseRoot.position.set(0, 0, 0);
    this.mouseRoot.rotation.set(0, 0, 0);
    this.mouseRoot.scale.set(1, 1, 1);

    // Launch velocity: inherit wheel velocity (or stumble velocity) + comedic upward pop + lateral fling
    const flingSide = state.lateralTiltRad >= 0 ? -1 : 1;
    if (fromStumble) {
      this.wipeoutVel.set(
        this.stumbleVel.x * 0.55 + state.linearVelocity.x * 0.45 + this.tmpAxle.x * flingSide * 1.4,
        Math.max(state.linearVelocity.y * 0.6, -2.0) + 2.8,
        this.stumbleVel.z * 0.55 + state.linearVelocity.z * 0.45 + this.tmpAxle.z * flingSide * 1.4,
      );
    } else {
      this.wipeoutVel.set(
        state.linearVelocity.x * 0.85 + this.tmpAxle.x * flingSide * 2.4,
        Math.max(state.linearVelocity.y * 0.5, 0) + 4.2,
        state.linearVelocity.z * 0.85 + this.tmpAxle.z * flingSide * 2.4,
      );
    }

    // Comedic tumble spin
    this.wipeoutAngVel.set(6.8, 4.4 * flingSide, 8.2 * flingSide);
  }

  private updateWipeout(dt: number, elapsed: number, state: WheelPhysicsState): void {
    // Integrate ballistic arc with gravity
    this.wipeoutVel.y -= 18.5 * dt;
    this.wipeoutWorldPos.addScaledVector(this.wipeoutVel, dt);

    // Integrate comedic tumble rotation with mild air drag
    const angSpeed = this.wipeoutAngVel.length();
    if (angSpeed > 1e-4) {
      this.tmpVecA.copy(this.wipeoutAngVel).divideScalar(angSpeed);
      this.tmpQuatA.setFromAxisAngle(this.tmpVecA, angSpeed * dt);
      this.wipeoutQuat.premultiply(this.tmpQuatA).normalize();
      this.wipeoutAngVel.multiplyScalar(Math.exp(-0.35 * dt));
    }

    // Place wipeoutHolder relative to wheel position (this.group is at state.position)
    this.wipeoutHolder.position.set(
      this.wipeoutWorldPos.x - state.position.x,
      this.wipeoutWorldPos.y - state.position.y,
      this.wipeoutWorldPos.z - state.position.z,
    );
    this.wipeoutHolder.quaternion.copy(this.wipeoutQuat);

    // Flail limbs, ears, and tail wildly in mid-air!
    const flail = elapsed * 24;
    this.hipsGroup.position.set(0, 0.22, 0);
    this.hipsGroup.rotation.set(0.22 + Math.sin(flail * 0.5) * 0.2, 0, Math.cos(flail * 0.6) * 0.25);
    this.torsoMeshGroup.scale.set(1, 1, 1);

    this.headGroup.rotation.set(0.28, Math.sin(flail * 0.7) * 0.4, Math.cos(flail * 0.5) * 0.3);
    this.leftArmPivot.rotation.set(Math.sin(flail) * 1.1 + 0.4, 0, -1.35 - Math.cos(flail) * 0.4);
    this.rightArmPivot.rotation.set(-Math.sin(flail) * 1.1 + 0.4, 0, 1.35 + Math.cos(flail) * 0.4);
    this.leftLegPivot.rotation.set(Math.cos(flail * 1.15) * 0.95, 0, -0.35);
    this.rightLegPivot.rotation.set(-Math.cos(flail * 1.15) * 0.95, 0, 0.35);
    this.leftEarPivot.rotation.set(0.35 + Math.sin(flail) * 0.2, 0.28, 0.35);
    this.rightEarPivot.rotation.set(0.35 - Math.sin(flail) * 0.2, -0.28, -0.35);
    this.tailPivot.rotation.set(0.5 + Math.sin(flail * 0.9) * 0.35, Math.cos(flail) * 0.55, 0);
  }

  private updateScarf(dt: number, elapsed: number, state: WheelPhysicsState): void {
    // Transform world velocity into the scarf collar's local space to compute realistic airflow!
    this.scarfCollarGroup.updateWorldMatrix(true, false);
    this.scarfCollarGroup.getWorldQuaternion(this.tmpQuatB);
    this.tmpQuatB.invert();

    if (this.wipeoutActive) {
      this.tmpVecA.copy(this.wipeoutVel);
    } else if (this.stumbleActive) {
      this.tmpVecA.copy(this.stumbleVel);
    } else {
      this.tmpVecA.set(
        state.linearVelocity.x,
        state.linearVelocity.y,
        state.linearVelocity.z,
      );
    }

    // Relative world airflow = ambient wind (windX, 0, windZ) - character linear velocity
    this.tmpVecB
      .set(
        this.windX - this.tmpVecA.x,
        -this.tmpVecA.y,
        this.windZ - this.tmpVecA.z,
      );
    const windSpeed = Math.min(this.tmpVecB.length(), 20);
    this.tmpVecB.applyQuaternion(this.tmpQuatB);

    const airBack = clamp(this.tmpVecB.z, -10, 18); // positive when moving forward (-Z)
    const airSide = clamp(this.tmpVecB.x, -14, 14);
    const airUp = clamp(this.tmpVecB.y, -12, 12);

    const isTrickSpin = state.activeTrick === 'spin360' || state.animState === 'trickSpin';
    const isTrickFlip = state.activeTrick === 'backflip' || state.animState === 'trickFlip';
    const trickSpinWhip = isTrickSpin ? 0.85 * Math.sin(clamp(state.trickProgress, 0, 1) * Math.PI) : 0;
    const trickFlipTrail = isTrickFlip ? 0.45 * Math.sin(clamp(state.trickProgress, 0, 1) * Math.PI) : 0;

    const flutterAmp = 0.04 + windSpeed * 0.017 + (isTrickSpin || isTrickFlip ? 0.08 : 0);
    const flutterFreq = 5.5 + windSpeed * 1.45;
    const turnWhip = clamp(-this.yawRateSmoothed * 0.22 - trickSpinWhip, -1.05, 1.05);

    for (const tail of this.scarfTails) {
      let prevPitch = 0;
      let prevYaw = 0;

      for (let i = 0; i < tail.segments.length; i++) {
        const seg = tail.segments[i];
        const segWeight = (i + 1) / tail.segments.length;
        const wave = Math.sin(elapsed * flutterFreq - i * 1.05 + tail.phaseOffset);
        const wave2 = Math.cos(elapsed * (flutterFreq * 0.73) - i * 0.85 + tail.phaseOffset * 1.4);

        let targetPitch: number;
        let targetYaw: number;

        if (i === 0) {
          // Root segment drapes down at rest, lifts horizontal into airflow as speed/wind rises
          const liftFromAir = clamp(airBack * 0.075, -0.25, 0.68);
          const liftFromFall = clamp(airUp * 0.065, -0.55, 0.7);
          const crouchOffset = state.animState === 'chargeCrouch' ? -0.35 * state.chargeRatio : 0;

          targetPitch =
            seg.restPitch -
            liftFromAir -
            liftFromFall -
            trickFlipTrail +
            crouchOffset +
            wave * flutterAmp * 0.7;

          targetYaw =
            seg.restYaw +
            clamp(airSide * 0.095, -0.95, 0.95) +
            turnWhip +
            wave2 * flutterAmp * 0.8;
        } else {
          // Subsequent segments follow parent with phase lag & lively wind flutter
          const dragFlatten = clamp(windSpeed * 0.035, 0, 0.22);
          targetPitch =
            seg.restPitch * (1 - dragFlatten * 2.5) -
            clamp(airUp * 0.032, -0.35, 0.42) -
            trickFlipTrail * 0.35 +
            wave * flutterAmp * (0.9 + segWeight * 0.65) -
            prevPitch * 0.14;

          targetYaw =
            seg.restYaw +
            clamp(airSide * 0.055, -0.55, 0.55) +
            turnWhip * 0.48 +
            wave2 * flutterAmp * (0.85 + segWeight * 0.5) -
            prevYaw * 0.12;
        }

        targetPitch = clamp(targetPitch, -0.95, 1.15);
        targetYaw = clamp(targetYaw, -1.05, 1.05);

        // Second-order spring-damper integration per segment
        const stiffness = 62 - i * 6;
        const damping = 9.5 - i * 0.6;

        const pitchAcc = (targetPitch - seg.pitch) * stiffness - seg.pitchVel * damping;
        seg.pitchVel += pitchAcc * dt;
        seg.pitch = clamp(seg.pitch + seg.pitchVel * dt, -1.2, 1.35);

        const yawAcc = (targetYaw - seg.yaw) * stiffness - seg.yawVel * damping;
        seg.yawVel += yawAcc * dt;
        seg.yaw = clamp(seg.yaw + seg.yawVel * dt, -1.25, 1.25);

        seg.pivot.rotation.set(seg.pitch, seg.yaw, seg.yaw * 0.18);

        prevPitch = seg.pitch;
        prevYaw = seg.yaw;
      }
    }
  }
}

function createGhostPbBadgeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 80;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Glowing golden pill badge reading "PB"
    ctx.clearRect(0, 0, 160, 80);
    const r = 28;
    ctx.beginPath();
    ctx.moveTo(16 + r, 12);
    ctx.lineTo(144 - r, 12);
    ctx.quadraticCurveTo(144, 12, 144, 12 + r);
    ctx.lineTo(144, 68 - r);
    ctx.quadraticCurveTo(144, 68, 144 - r, 68);
    ctx.lineTo(16 + r, 68);
    ctx.quadraticCurveTo(16, 68, 16, 68 - r);
    ctx.lineTo(16, 12 + r);
    ctx.quadraticCurveTo(16, 12, 16 + r, 12);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, 12, 0, 68);
    grad.addColorStop(0, 'rgba(255, 240, 148, 0.92)');
    grad.addColorStop(1, 'rgba(245, 178, 36, 0.88)');
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255, 252, 224, 0.95)';
    ctx.stroke();

    ctx.font = '900 36px "Trebuchet MS", "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#5c3004';
    ctx.fillText('PB', 80, 42);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Lightweight translucent glowing golden cheese-wheel + mouse silhouette
 * with a bobbing PB aura ring so players can race their Personal Best.
 */
export class GhostCharacter {
  readonly group: THREE.Group;

  private readonly chassisGroup: THREE.Group;
  private readonly wheelSpinGroup: THREE.Group;
  private readonly auraRing: THREE.Mesh;
  private readonly pbBadge: THREE.Sprite;

  private readonly ghostBodyMat: THREE.MeshStandardMaterial;
  private readonly ghostRimMat: THREE.MeshStandardMaterial;
  private readonly auraMat: THREE.MeshBasicMaterial;
  private readonly pbSpriteMat: THREE.SpriteMaterial;
  private readonly pbTexture: THREE.CanvasTexture;

  private readonly disposableGeometries: THREE.BufferGeometry[] = [];
  private readonly disposableMaterials: THREE.Material[] = [];

  private visibleRequested = true;
  private hasFrame = false;

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'GhostCharacter';
    this.group.visible = false;

    this.chassisGroup = new THREE.Group();
    this.group.add(this.chassisGroup);

    this.wheelSpinGroup = new THREE.Group();
    this.chassisGroup.add(this.wheelSpinGroup);

    this.ghostBodyMat = new THREE.MeshStandardMaterial({
      color: 0xffe478,
      emissive: 0xffb824,
      emissiveIntensity: 0.65,
      roughness: 0.3,
      metalness: 0.1,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    this.ghostRimMat = new THREE.MeshStandardMaterial({
      color: 0xfff3b0,
      emissive: 0xffcf40,
      emissiveIntensity: 0.78,
      roughness: 0.25,
      metalness: 0.15,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    this.disposableMaterials.push(this.ghostBodyMat, this.ghostRimMat);

    // 1. Lightweight translucent cheese wheel
    const wheelGeo = new THREE.CylinderGeometry(
      WHEEL_RADIUS,
      WHEEL_RADIUS,
      WHEEL_HALF_WIDTH * 2,
      28,
    );
    wheelGeo.rotateZ(Math.PI * 0.5);
    this.disposableGeometries.push(wheelGeo);
    const wheelMesh = new THREE.Mesh(wheelGeo, this.ghostBodyMat);
    wheelMesh.renderOrder = 2;
    this.wheelSpinGroup.add(wheelMesh);

    // Subtle luminous spoke/hub accent so wheel spin is clearly readable
    const hubGeo = new THREE.CylinderGeometry(0.14, 0.14, WHEEL_HALF_WIDTH * 2.08, 12);
    hubGeo.rotateZ(Math.PI * 0.5);
    this.disposableGeometries.push(hubGeo);
    const hubMesh = new THREE.Mesh(hubGeo, this.ghostRimMat);
    hubMesh.renderOrder = 2;
    this.wheelSpinGroup.add(hubMesh);

    // 2. Cute lightweight mouse silhouette perched atop the wheel
    const mouseGroup = new THREE.Group();
    mouseGroup.position.set(0, WHEEL_RADIUS, 0);
    this.chassisGroup.add(mouseGroup);

    const torsoGeo = new THREE.SphereGeometry(0.17, 14, 12);
    this.disposableGeometries.push(torsoGeo);
    const torso = new THREE.Mesh(torsoGeo, this.ghostBodyMat);
    torso.scale.set(0.96, 1.15, 1.0);
    torso.position.set(0, 0.24, 0);
    torso.renderOrder = 2;
    mouseGroup.add(torso);

    const headGeo = new THREE.SphereGeometry(0.142, 14, 12);
    this.disposableGeometries.push(headGeo);
    const head = new THREE.Mesh(headGeo, this.ghostRimMat);
    head.position.set(0, 0.46, -0.025);
    head.renderOrder = 2;
    mouseGroup.add(head);

    const snoutGeo = new THREE.SphereGeometry(0.075, 10, 8);
    this.disposableGeometries.push(snoutGeo);
    const snout = new THREE.Mesh(snoutGeo, this.ghostRimMat);
    snout.scale.set(0.85, 0.72, 1.25);
    snout.position.set(0, 0.43, -0.14);
    snout.renderOrder = 2;
    mouseGroup.add(snout);

    const earGeo = new THREE.SphereGeometry(0.105, 12, 10);
    this.disposableGeometries.push(earGeo);
    for (const sign of [-1, 1]) {
      const ear = new THREE.Mesh(earGeo, this.ghostRimMat);
      ear.scale.set(1.0, 1.05, 0.34);
      ear.position.set(sign * 0.135, 0.61, 0.01);
      ear.renderOrder = 2;
      mouseGroup.add(ear);
    }

    const tailGeo = new THREE.CapsuleGeometry(0.022, 0.22, 4, 8);
    this.disposableGeometries.push(tailGeo);
    const tail = new THREE.Mesh(tailGeo, this.ghostBodyMat);
    tail.position.set(0, 0.16, 0.24);
    tail.rotation.x = 1.1;
    tail.renderOrder = 2;
    mouseGroup.add(tail);

    const scarfStubGeo = new THREE.BoxGeometry(0.09, 0.024, 0.28);
    this.disposableGeometries.push(scarfStubGeo);
    const scarfStub = new THREE.Mesh(scarfStubGeo, this.ghostRimMat);
    scarfStub.position.set(0.03, 0.37, 0.2);
    scarfStub.rotation.x = -0.25;
    scarfStub.renderOrder = 2;
    mouseGroup.add(scarfStub);

    // 3. Bobbing PB aura ring + floating "PB" badge
    const auraGeo = new THREE.TorusGeometry(0.76, 0.024, 8, 36);
    auraGeo.rotateX(Math.PI * 0.5);
    this.disposableGeometries.push(auraGeo);

    this.auraMat = new THREE.MeshBasicMaterial({
      color: 0xffe46b,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.disposableMaterials.push(this.auraMat);

    this.auraRing = new THREE.Mesh(auraGeo, this.auraMat);
    this.auraRing.position.set(0, -WHEEL_RADIUS + 0.14, 0);
    this.auraRing.renderOrder = 3;
    this.group.add(this.auraRing);

    this.pbTexture = createGhostPbBadgeTexture();
    this.pbSpriteMat = new THREE.SpriteMaterial({
      map: this.pbTexture,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    this.disposableMaterials.push(this.pbSpriteMat);

    this.pbBadge = new THREE.Sprite(this.pbSpriteMat);
    this.pbBadge.scale.set(0.64, 0.32, 1);
    this.pbBadge.position.set(0, WHEEL_RADIUS + 0.92, 0);
    this.pbBadge.renderOrder = 4;
    this.group.add(this.pbBadge);
  }

  setVisible(v: boolean): void {
    this.visibleRequested = v;
    this.group.visible = v && this.hasFrame;
  }

  update(frame: GhostFrame | null, elapsed: number): void {
    if (!frame) {
      this.hasFrame = false;
      this.group.visible = false;
      return;
    }

    this.hasFrame = true;
    this.group.visible = this.visibleRequested;

    this.group.position.set(frame.x, frame.y, frame.z);
    this.chassisGroup.rotation.order = 'YXZ';
    this.chassisGroup.rotation.set(0, frame.yaw, frame.tilt);
    this.wheelSpinGroup.rotation.x = frame.spin;

    // Gentle translucent golden pulse & bobbing PB aura
    const pulse = Math.sin(elapsed * 4.2);
    const opacity = 0.36 + pulse * 0.035;
    this.ghostBodyMat.opacity = opacity;
    this.ghostRimMat.opacity = opacity;

    this.auraRing.position.y = -WHEEL_RADIUS + 0.14 + Math.sin(elapsed * 3.6) * 0.08;
    this.auraRing.rotation.y = elapsed * 1.1;
    const auraScale = 1 + Math.sin(elapsed * 4.6) * 0.05;
    this.auraRing.scale.set(auraScale, 1, auraScale);
    this.auraMat.opacity = 0.42 + (0.5 + 0.5 * pulse) * 0.22;

    this.pbBadge.position.y = WHEEL_RADIUS + 0.92 + Math.sin(elapsed * 3.4 + 0.5) * 0.06;
  }

  dispose(): void {
    for (const geo of this.disposableGeometries) {
      geo.dispose();
    }
    for (const mat of this.disposableMaterials) {
      mat.dispose();
    }
    this.pbTexture.dispose();
    this.disposableGeometries.length = 0;
    this.disposableMaterials.length = 0;
  }
}
