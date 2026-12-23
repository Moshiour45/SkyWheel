import * as THREE from 'three';
import type {
  CollectibleWedge,
  CourseBuildResult,
  CourseCheckpoint,
  CourseFinishZone,
  GameTextures,
  Quat,
  Vec3,
} from './types';

export interface CoursePhysicsAdapter {
  addStaticBox(pos: Vec3, halfExtents: Vec3, rot?: Quat, friction?: number): unknown;
  addStaticCylinder(pos: Vec3, halfHeight: number, radius: number, rot?: Quat, friction?: number): unknown;
  addDynamicProp(pos: Vec3, halfHeight: number, radius: number, mass?: number): {
    translation(): Vec3;
    rotation(): Quat;
    setTranslation(t: Vec3, wake: boolean): void;
    setRotation(r: Quat, wake: boolean): void;
    setLinvel(v: Vec3, wake: boolean): void;
    setAngvel(v: Vec3, wake: boolean): void;
  };
  addSeesaw(pivotPos: Vec3, halfExtents: Vec3, axis?: Vec3, yaw?: number): {
    translation(): Vec3;
    rotation(): Quat;
    setAngvel(v: Vec3, wake: boolean): void;
    setRotation(r: Quat, wake: boolean): void;
  };
}

type TrimVariant = 'yellow' | 'blue' | 'red' | 'none';

interface AnimatedFlame {
  outer: THREE.Mesh;
  inner: THREE.Mesh;
  halo: THREE.Mesh;
  baseY: number;
  phase: number;
}

interface AnimatedWedge {
  wedge: CollectibleWedge;
  root: THREE.Group;
  ring: THREE.Mesh;
  baseY: number;
  phase: number;
  popping: boolean;
  popProgress: number;
}

interface AnimatedCheckpoint {
  checkpoint: CourseCheckpoint;
  flagPivot: THREE.Group;
  flagMesh: THREE.Mesh;
  lanternCore: THREE.Mesh;
  beaconRing: THREE.Mesh;
  phase: number;
  visualActive: boolean;
  activatePulse: number;
  setLit: (lit: boolean) => void;
}

interface DynamicPinEntry {
  mesh: THREE.Group;
  body: ReturnType<CoursePhysicsAdapter['addDynamicProp']>;
  initialPos: Vec3;
}

interface TwinkleBulb {
  halo: THREE.Mesh;
  phase: number;
}

const DECK_THICKNESS = 0.7;
const WOOD_TILE_U = 2.6;
const WOOD_TILE_V = 2.6;
const TRIM_TILE = 1.6;

/**
 * Creates a BoxGeometry whose UVs are scaled per-face by actual world dimensions,
 * so repeated wood planks, painted trims, and stripes never stretch.
 */
function createTiledBoxGeometry(
  width: number,
  height: number,
  depth: number,
  tileU = WOOD_TILE_U,
  tileV = WOOD_TILE_V,
): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(width, height, depth);
  const uv = geo.attributes.uv;
  // Three.js BoxGeometry face order: +X, -X, +Y, -Y, +Z, -Z (4 vertices each)
  const faceScales: readonly [number, number][] = [
    [depth / tileU, height / tileV], // +X
    [depth / tileU, height / tileV], // -X
    [width / tileU, depth / tileV], // +Y
    [width / tileU, depth / tileV], // -Y
    [width / tileU, height / tileV], // +Z
    [width / tileU, height / tileV], // -Z
  ];

  for (let face = 0; face < 6; face++) {
    const [su, sv] = faceScales[face];
    const start = face * 4;
    for (let i = 0; i < 4; i++) {
      const idx = start + i;
      uv.setXY(idx, uv.getX(idx) * su, uv.getY(idx) * sv);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Builds a sculpted 3D Swiss cheese wedge with beveled corners and recessed dark-amber holes.
 */
function createCheeseWedgeGroup(
  scale: number,
  cheeseMat: THREE.Material,
  rindMat: THREE.Material,
  holeMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();

  const radius = 0.44 * scale;
  const height = 0.24 * scale;
  const spread = 0.72; // ~41 deg triangular slice

  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(radius, -radius * Math.sin(spread * 0.5));
  shape.quadraticCurveTo(
    radius * 1.12,
    0,
    radius,
    radius * Math.sin(spread * 0.5),
  );
  shape.closePath();

  const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.032 * scale,
    bevelSize: 0.028 * scale,
    bevelSegments: 3,
    curveSegments: 10,
  });
  // Center the wedge visually around origin and lay it horizontally
  extrudeGeo.rotateX(-Math.PI / 2);
  extrudeGeo.translate(-radius * 0.55, -height * 0.5, 0);

  const bodyMesh = new THREE.Mesh(extrudeGeo, [cheeseMat, rindMat]);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  g.add(bodyMesh);

  // Recessed Swiss-cheese holes (dark golden pockets on top and sides)
  const holeSpecs: readonly [number, number, number, number][] = [
    [0.06, height * 0.52, -0.05, 0.065],
    [-0.08, height * 0.52, 0.03, 0.048],
    [0.14, height * 0.52, 0.06, 0.052],
    [0.02, 0.02, 0.13, 0.055],
    [0.08, -0.02, -0.14, 0.058],
    [-0.04, 0.01, -0.08, 0.042],
  ];

  const holeGeo = new THREE.SphereGeometry(1, 10, 8);
  for (const [hx, hy, hz, hr] of holeSpecs) {
    const hole = new THREE.Mesh(holeGeo, holeMat);
    hole.position.set(hx * scale, hy, hz * scale);
    hole.scale.set(hr * scale, hr * scale * 0.55, hr * scale);
    g.add(hole);
  }

  return g;
}

/**
 * Builds a classic sculpted wooden bowling pin with red-and-white racing stripes.
 */
function createBowlingPinGroup(
  bodyMat: THREE.Material,
  stripeMat: THREE.Material,
): THREE.Group {
  const group = new THREE.Group();

  // Total height = 0.90m (y from -0.45 to +0.45 so it aligns with collider halfHeight = 0.45)
  const points: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.45),
    new THREE.Vector2(0.115, -0.45),
    new THREE.Vector2(0.155, -0.31),
    new THREE.Vector2(0.165, -0.16),
    new THREE.Vector2(0.13, 0.02),
    new THREE.Vector2(0.072, 0.16),
    new THREE.Vector2(0.068, 0.25),
    new THREE.Vector2(0.095, 0.34),
    new THREE.Vector2(0.085, 0.41),
    new THREE.Vector2(0.04, 0.445),
    new THREE.Vector2(0.0, 0.45),
  ];

  const latheGeo = new THREE.LatheGeometry(points, 18);
  const pinMesh = new THREE.Mesh(latheGeo, bodyMat);
  pinMesh.castShadow = true;
  pinMesh.receiveShadow = true;
  group.add(pinMesh);

  // Two crisp red stripes around the neck
  const neckRing1 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.074, 0.084, 0.055, 16),
    stripeMat,
  );
  neckRing1.position.y = 0.175;
  neckRing1.castShadow = true;
  group.add(neckRing1);

  const neckRing2 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.073, 0.073, 0.045, 16),
    stripeMat,
  );
  neckRing2.position.y = 0.245;
  neckRing2.castShadow = true;
  group.add(neckRing2);

  // Base red band
  const baseBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.164, 0.162, 0.07, 16),
    stripeMat,
  );
  baseBand.position.y = -0.22;
  baseBand.castShadow = true;
  group.add(baseBand);

  return group;
}

function quatFromEulerYXZ(pitch: number, yaw: number, roll = 0): THREE.Quaternion {
  const q = new THREE.Quaternion();
  q.setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'));
  return q;
}

function toQuat(q: THREE.Quaternion): Quat {
  return { x: q.x, y: q.y, z: q.z, w: q.w };
}

export function buildCourse(
  textures: GameTextures,
  physics: CoursePhysicsAdapter,
): CourseBuildResult {
  const group = new THREE.Group();
  group.name = 'SkyWheelCourse';

  const checkpoints: CourseCheckpoint[] = [];
  const collectibles: CollectibleWedge[] = [];
  const animatedFlames: AnimatedFlame[] = [];
  const animatedWedges: AnimatedWedge[] = [];
  const animatedCheckpoints: AnimatedCheckpoint[] = [];
  const dynamicPins: DynamicPinEntry[] = [];
  const twinkleBulbs: TwinkleBulb[] = [];

  // ---------------------------------------------------------------------------
  // Shared PBR Materials
  // ---------------------------------------------------------------------------
  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.woodMap,
    bumpMap: textures.woodBump,
    bumpScale: 0.035,
    roughnessMap: textures.woodRoughness,
    roughness: 0.78,
    metalness: 0.04,
  });

  const darkTimberMat = new THREE.MeshStandardMaterial({
    map: textures.woodMap,
    bumpMap: textures.woodBump,
    bumpScale: 0.03,
    color: new THREE.Color('#7a5230'),
    roughness: 0.85,
    metalness: 0.05,
  });

  const postWoodMat = new THREE.MeshStandardMaterial({
    map: textures.woodMap,
    color: new THREE.Color('#c88a4b'),
    roughness: 0.76,
    metalness: 0.04,
  });

  const trimYellowMat = new THREE.MeshStandardMaterial({
    map: textures.trimYellowMap,
    roughness: 0.45,
    metalness: 0.06,
  });

  const trimBlueMat = new THREE.MeshStandardMaterial({
    map: textures.trimBlueMap,
    roughness: 0.45,
    metalness: 0.06,
  });

  const trimRedMat = new THREE.MeshStandardMaterial({
    map: textures.trimRedMap,
    roughness: 0.45,
    metalness: 0.06,
  });

  const stripeRedWhiteMat = new THREE.MeshStandardMaterial({
    map: textures.stripeRedWhiteMap,
    roughness: 0.42,
    metalness: 0.05,
  });

  const checkerRedWhiteMat = new THREE.MeshStandardMaterial({
    map: textures.checkerRedWhiteMap,
    roughness: 0.46,
    metalness: 0.05,
  });

  const toyBlueMat = new THREE.MeshStandardMaterial({
    map: textures.toyBlueMap,
    roughness: 0.42,
    metalness: 0.06,
  });

  const toyYellowMat = new THREE.MeshStandardMaterial({
    map: textures.toyYellowMap,
    roughness: 0.42,
    metalness: 0.06,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#e0a83b'),
    roughness: 0.28,
    metalness: 0.78,
  });

  const ironMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2c2e33'),
    roughness: 0.5,
    metalness: 0.7,
  });

  const ropeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d2b07a'),
    roughness: 0.92,
    metalness: 0.0,
  });

  const cableMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2a2623'),
    roughness: 0.8,
    metalness: 0.2,
  });

  const bulbMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#fff5cc'),
    emissive: new THREE.Color('#ffbe44'),
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });

  const bulbHaloMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ffd36b'),
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });

  const flameOuterMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ff7b1c'),
    transparent: true,
    opacity: 0.9,
  });

  const flameInnerMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#fff3a8'),
  });

  const flameHaloMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ffae38'),
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
  });

  const cheeseGoldMat = new THREE.MeshStandardMaterial({
    map: textures.cheeseSideMap,
    bumpMap: textures.cheeseSideBump,
    bumpScale: 0.025,
    color: new THREE.Color('#ffcf38'),
    emissive: new THREE.Color('#7a4500'),
    emissiveIntensity: 0.35,
    roughness: 0.34,
    metalness: 0.12,
  });

  const cheeseRindMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#e89e18'),
    emissive: new THREE.Color('#663400'),
    emissiveIntensity: 0.28,
    roughness: 0.38,
    metalness: 0.14,
  });

  const cheeseHoleMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#b56808'),
    roughness: 0.6,
    metalness: 0.05,
  });

  const pinWhiteMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#fbf7ee'),
    roughness: 0.28,
    metalness: 0.06,
  });

  const pinRedMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#e0322c'),
    roughness: 0.32,
    metalness: 0.06,
  });

  const trophyGoldMat = new THREE.MeshStandardMaterial({
    map: textures.cheeseSideMap,
    bumpMap: textures.cheeseSideBump,
    bumpScale: 0.03,
    color: new THREE.Color('#ffd84d'),
    emissive: new THREE.Color('#995a00'),
    emissiveIntensity: 0.42,
    roughness: 0.22,
    metalness: 0.42,
  });

  const getTrimMat = (variant: TrimVariant): THREE.Material | null => {
    if (variant === 'yellow') return trimYellowMat;
    if (variant === 'blue') return trimBlueMat;
    if (variant === 'red') return trimRedMat;
    return null;
  };

  // ---------------------------------------------------------------------------
  // Modular Construction Helpers
  // ---------------------------------------------------------------------------

  interface DeckOptions {
    centerX: number;
    topY: number;
    centerZ: number;
    width: number;
    length: number;
    thickness?: number;
    yaw?: number;
    frontTrim?: TrimVariant;
    sideTrim?: TrimVariant;
    backTrim?: TrimVariant;
    addJoists?: boolean;
    friction?: number;
  }

  function addDeck(opts: DeckOptions): THREE.Group {
    const thickness = opts.thickness ?? DECK_THICKNESS;
    const yaw = opts.yaw ?? 0;
    const friction = opts.friction ?? 1.05;
    const centerY = opts.topY - thickness * 0.5;
    const q = quatFromEulerYXZ(0, yaw);

    const deckGroup = new THREE.Group();
    deckGroup.position.set(opts.centerX, centerY, opts.centerZ);
    deckGroup.quaternion.copy(q);

    // Main wooden deck slab
    const slabGeo = createTiledBoxGeometry(opts.width, thickness, opts.length);
    const slabMesh = new THREE.Mesh(slabGeo, woodMat);
    slabMesh.castShadow = true;
    slabMesh.receiveShadow = true;
    deckGroup.add(slabMesh);

    // Underside timber joists for visual solidity from below/side angles
    if (opts.addJoists !== false) {
      const joistDepth = 0.26;
      const joistY = -thickness * 0.5 - joistDepth * 0.5 + 0.02;
      const beamCount = Math.max(2, Math.floor(opts.width / 2.8) + 1);
      for (let i = 0; i < beamCount; i++) {
        const t = beamCount === 1 ? 0.5 : i / (beamCount - 1);
        const bx = (t - 0.5) * Math.max(0.4, opts.width - 0.7);
        const joistGeo = createTiledBoxGeometry(0.24, joistDepth, Math.max(0.4, opts.length - 0.35), 2.0, 2.0);
        const joist = new THREE.Mesh(joistGeo, darkTimberMat);
        joist.position.set(bx, joistY, 0);
        joist.castShadow = true;
        joist.receiveShadow = true;
        deckGroup.add(joist);
      }

      const crossCount = Math.max(2, Math.floor(opts.length / 3.8) + 1);
      for (let i = 0; i < crossCount; i++) {
        const t = crossCount === 1 ? 0.5 : i / (crossCount - 1);
        const bz = (t - 0.5) * Math.max(0.4, opts.length - 0.7);
        const crossGeo = createTiledBoxGeometry(Math.max(0.4, opts.width - 0.3), 0.22, 0.24, 2.0, 2.0);
        const cross = new THREE.Mesh(crossGeo, darkTimberMat);
        cross.position.set(0, joistY - 0.02, bz);
        cross.castShadow = true;
        deckGroup.add(cross);
      }
    }

    // Painted trim strips flush with deck top surface (no lip/snagging!)
    const trimH = Math.min(0.28, thickness * 0.55);
    const trimD = 0.14;
    const trimY = thickness * 0.5 - trimH * 0.5 - 0.005;

    const fMat = getTrimMat(opts.frontTrim ?? 'none');
    if (fMat) {
      const geo = createTiledBoxGeometry(opts.width + trimD * 1.4, trimH, trimD, TRIM_TILE, TRIM_TILE);
      const mesh = new THREE.Mesh(geo, fMat);
      mesh.position.set(0, trimY, -opts.length * 0.5 - trimD * 0.45);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      deckGroup.add(mesh);
    }

    const bMat = getTrimMat(opts.backTrim ?? 'none');
    if (bMat) {
      const geo = createTiledBoxGeometry(opts.width + trimD * 1.4, trimH, trimD, TRIM_TILE, TRIM_TILE);
      const mesh = new THREE.Mesh(geo, bMat);
      mesh.position.set(0, trimY, opts.length * 0.5 + trimD * 0.45);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      deckGroup.add(mesh);
    }

    const sMat = getTrimMat(opts.sideTrim ?? 'none');
    if (sMat) {
      const sideGeo = createTiledBoxGeometry(trimD, trimH, opts.length + trimD * 0.8, TRIM_TILE, TRIM_TILE);
      for (const side of [-1, 1]) {
        const mesh = new THREE.Mesh(sideGeo, sMat);
        mesh.position.set(side * (opts.width * 0.5 + trimD * 0.45), trimY, 0);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        deckGroup.add(mesh);
      }
    }

    group.add(deckGroup);

    physics.addStaticBox(
      { x: opts.centerX, y: centerY, z: opts.centerZ },
      { x: opts.width * 0.5, y: thickness * 0.5, z: opts.length * 0.5 },
      toQuat(q),
      friction,
    );

    return deckGroup;
  }

  /**
   * Builds a sloped wooden ramp whose top face connects `startTop` cleanly to `endTop`.
   */
  function addRamp(
    startTop: Vec3,
    endTop: Vec3,
    width: number,
    thickness = 0.52,
    sideTrim: TrimVariant = 'yellow',
    friction = 1.15,
  ): THREE.Group {
    const dx = endTop.x - startTop.x;
    const dy = endTop.y - startTop.y;
    const dz = endTop.z - startTop.z;
    const horizDist = Math.hypot(dx, dz);
    const slopeLen = Math.hypot(horizDist, dy);
    const yaw = Math.atan2(-dx, -dz);
    const pitch = Math.atan2(dy, horizDist);

    const q = quatFromEulerYXZ(pitch, yaw);
    const upNormal = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    const midTop = new THREE.Vector3(
      (startTop.x + endTop.x) * 0.5,
      (startTop.y + endTop.y) * 0.5,
      (startTop.z + endTop.z) * 0.5,
    );
    const center = midTop.clone().addScaledVector(upNormal, -thickness * 0.5);

    const rampGroup = new THREE.Group();
    rampGroup.position.copy(center);
    rampGroup.quaternion.copy(q);

    const slabGeo = createTiledBoxGeometry(width, thickness, slopeLen, WOOD_TILE_U, WOOD_TILE_V);
    const slabMesh = new THREE.Mesh(slabGeo, woodMat);
    slabMesh.castShadow = true;
    slabMesh.receiveShadow = true;
    rampGroup.add(slabMesh);

    // Underside spine beams
    const railCount = width >= 3 ? 2 : 1;
    for (let i = 0; i < railCount; i++) {
      const rx = railCount === 1 ? 0 : (i === 0 ? -1 : 1) * (width * 0.34);
      const beam = new THREE.Mesh(
        createTiledBoxGeometry(0.22, 0.24, Math.max(0.6, slopeLen - 0.3), 2.0, 2.0),
        darkTimberMat,
      );
      beam.position.set(rx, -thickness * 0.5 - 0.1, 0);
      beam.castShadow = true;
      rampGroup.add(beam);
    }

    const sMat = getTrimMat(sideTrim);
    if (sMat) {
      const trimH = Math.min(0.24, thickness * 0.55);
      const trimD = 0.12;
      const trimGeo = createTiledBoxGeometry(trimD, trimH, slopeLen, TRIM_TILE, TRIM_TILE);
      for (const side of [-1, 1]) {
        const trim = new THREE.Mesh(trimGeo, sMat);
        trim.position.set(side * (width * 0.5 + trimD * 0.45), thickness * 0.5 - trimH * 0.5 - 0.005, 0);
        trim.castShadow = true;
        trim.receiveShadow = true;
        rampGroup.add(trim);
      }
    }

    group.add(rampGroup);

    physics.addStaticBox(
      { x: center.x, y: center.y, z: center.z },
      { x: width * 0.5, y: thickness * 0.5, z: slopeLen * 0.5 },
      toQuat(q),
      friction,
    );

    return rampGroup;
  }

  /**
   * Adds a brass-capped wooden torch/lantern post with a flickering warm flame.
   */
  function addTorchPost(pos: Vec3, height = 1.65, addCollider = false): THREE.Group {
    const torch = new THREE.Group();
    torch.position.set(pos.x, pos.y, pos.z);

    // Wooden base plinth
    const base = new THREE.Mesh(createTiledBoxGeometry(0.32, 0.16, 0.32, 1.2, 1.2), darkTimberMat);
    base.position.y = 0.08;
    base.castShadow = true;
    base.receiveShadow = true;
    torch.add(base);

    // Main wooden post
    const post = new THREE.Mesh(createTiledBoxGeometry(0.18, height, 0.18, 1.2, 1.8), postWoodMat);
    post.position.y = 0.12 + height * 0.5;
    post.castShadow = true;
    post.receiveShadow = true;
    torch.add(post);

    const topY = 0.12 + height;

    // Brass collar & cup
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.14, 8), brassMat);
    collar.position.y = topY + 0.04;
    collar.castShadow = true;
    torch.add(collar);

    const brazier = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.13, 0.14, 8), ironMat);
    brazier.position.y = topY + 0.15;
    brazier.castShadow = true;
    torch.add(brazier);

    // Iron lantern corner struts & brass cap roof
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.36, 0.028), ironMat);
      strut.position.set(Math.cos(ang) * 0.14, topY + 0.38, Math.sin(ang) * 0.14);
      torch.add(strut);
    }

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.18, 8), brassMat);
    cap.position.y = topY + 0.62;
    cap.castShadow = true;
    torch.add(cap);

    // Animated warm flame
    const flameBaseY = topY + 0.25;
    const outerFlame = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.32, 7), flameOuterMat);
    outerFlame.position.y = flameBaseY + 0.11;
    torch.add(outerFlame);

    const innerFlame = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.2, 6), flameInnerMat);
    innerFlame.position.y = flameBaseY + 0.08;
    torch.add(innerFlame);

    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), flameHaloMat);
    halo.position.y = flameBaseY + 0.14;
    torch.add(halo);

    animatedFlames.push({
      outer: outerFlame,
      inner: innerFlame,
      halo,
      baseY: flameBaseY,
      phase: animatedFlames.length * 1.37 + pos.x * 0.4 + pos.z * 0.2,
    });

    if (addCollider) {
      physics.addStaticCylinder(
        { x: pos.x, y: pos.y + height * 0.5, z: pos.z },
        height * 0.5,
        0.16,
        undefined,
        0.5,
      );
    }

    group.add(torch);
    return torch;
  }

  /**
   * Adds a red-and-white striped obstacle bollard/cone with matching cylinder collider.
   */
  function addBollard(pos: Vec3, height = 0.92, radius = 0.24, withCollider = true): THREE.Group {
    const g = new THREE.Group();
    g.position.set(pos.x, pos.y, pos.z);

    // Weighted dark timber/rubber octagonal base
    const base = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.18, radius * 1.28, 0.12, 10), ironMat);
    base.position.y = 0.06;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    // Tapered striped cone/bollard body
    const bodyH = height - 0.18;
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.68, radius * 0.98, bodyH, 16),
      stripeRedWhiteMat,
    );
    body.position.y = 0.12 + bodyH * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Rounded white/red top dome
    const cap = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.68, 14, 10), pinRedMat);
    cap.position.y = 0.12 + bodyH;
    cap.castShadow = true;
    g.add(cap);

    if (withCollider) {
      physics.addStaticCylinder(
        { x: pos.x, y: pos.y + height * 0.5, z: pos.z },
        height * 0.5,
        radius * 0.95,
        undefined,
        0.5,
      );
    }

    group.add(g);
    return g;
  }

  /**
   * Adds a tall red-and-white striped architectural pillar with brass trim.
   */
  function addStripedPillar(pos: Vec3, height = 5.4, radius = 0.36): THREE.Group {
    const g = new THREE.Group();
    g.position.set(pos.x, pos.y, pos.z);

    const plinth = new THREE.Mesh(createTiledBoxGeometry(radius * 2.7, 0.36, radius * 2.7, 1.5, 1.5), darkTimberMat);
    plinth.position.y = 0.18;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    g.add(plinth);

    const colH = height - 0.55;
    const colGeo = new THREE.CylinderGeometry(radius * 0.92, radius, colH, 18);
    // Scale cylinder UVs vertically so diagonal stripes stay crisp
    const uv = colGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * 1.5, uv.getY(i) * (colH / 1.6));
    }
    uv.needsUpdate = true;

    const col = new THREE.Mesh(colGeo, stripeRedWhiteMat);
    col.position.y = 0.36 + colH * 0.5;
    col.castShadow = true;
    col.receiveShadow = true;
    g.add(col);

    const ringBot = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.02, 0.055, 8, 18), brassMat);
    ringBot.rotation.x = Math.PI / 2;
    ringBot.position.y = 0.4;
    g.add(ringBot);

    const ringTop = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.96, 0.06, 8, 18), brassMat);
    ringTop.rotation.x = Math.PI / 2;
    ringTop.position.y = height - 0.2;
    g.add(ringTop);

    const finial = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.72, 14, 12), brassMat);
    finial.position.y = height + 0.08;
    finial.castShadow = true;
    g.add(finial);

    physics.addStaticCylinder(
      { x: pos.x, y: pos.y + height * 0.5, z: pos.z },
      height * 0.5,
      radius * 1.05,
      undefined,
      0.5,
    );

    group.add(g);
    return g;
  }

  /**
   * Adds an overhead catenary string of warm glowing incandescent bulbs between two points.
   */
  function addStringLights(pA: Vec3, pB: Vec3, sag = 0.85, bulbCount = 9): void {
    const vA = new THREE.Vector3(pA.x, pA.y, pA.z);
    const vB = new THREE.Vector3(pB.x, pB.y, pB.z);
    const mid = vA.clone().lerp(vB, 0.5);
    mid.y -= sag;

    const curve = new THREE.CatmullRomCurve3([
      vA,
      vA.clone().lerp(vB, 0.25).setY(THREE.MathUtils.lerp(vA.y, vB.y, 0.25) - sag * 0.75),
      mid,
      vA.clone().lerp(vB, 0.75).setY(THREE.MathUtils.lerp(vA.y, vB.y, 0.75) - sag * 0.75),
      vB,
    ]);

    const wireGeo = new THREE.TubeGeometry(curve, 24, 0.025, 6, false);
    const wireMesh = new THREE.Mesh(wireGeo, cableMat);
    group.add(wireMesh);

    const socketGeo = new THREE.CylinderGeometry(0.032, 0.038, 0.08, 8);
    const bulbGeo = new THREE.SphereGeometry(0.085, 10, 8);
    const haloGeo = new THREE.SphereGeometry(0.24, 10, 8);

    for (let i = 1; i <= bulbCount; i++) {
      const t = i / (bulbCount + 1);
      const pt = curve.getPoint(t);

      const socket = new THREE.Mesh(socketGeo, ironMat);
      socket.position.set(pt.x, pt.y - 0.04, pt.z);
      group.add(socket);

      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(pt.x, pt.y - 0.13, pt.z);
      group.add(bulb);

      const halo = new THREE.Mesh(haloGeo, bulbHaloMat);
      halo.position.set(pt.x, pt.y - 0.13, pt.z);
      group.add(halo);

      twinkleBulbs.push({
        halo,
        phase: twinkleBulbs.length * 0.91,
      });
    }
  }

  /**
   * Adds wooden fence posts linked by double sagging hemp ropes, plus optional low collision rails.
   */
  function addRopeRailing(points: readonly Vec3[], height = 1.05, addCollider = true): void {
    if (points.length < 2) return;

    const postGeo = createTiledBoxGeometry(0.16, height, 0.16, 1.2, 1.5);
    const capGeo = new THREE.BoxGeometry(0.2, 0.07, 0.2);

    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const post = new THREE.Mesh(postGeo, postWoodMat);
      post.position.set(p.x, p.y + height * 0.5, p.z);
      post.castShadow = true;
      post.receiveShadow = true;
      group.add(post);

      const cap = new THREE.Mesh(capGeo, brassMat);
      cap.position.set(p.x, p.y + height + 0.035, p.z);
      cap.castShadow = true;
      group.add(cap);

      if (i < points.length - 1) {
        const next = points[i + 1];
        const vA = new THREE.Vector3(p.x, p.y, p.z);
        const vB = new THREE.Vector3(next.x, next.y, next.z);
        const segLen = vA.distanceTo(vB);

        // Upper & lower sagging ropes
        for (const frac of [0.82, 0.44]) {
          const rA = vA.clone().setY(vA.y + height * frac);
          const rB = vB.clone().setY(vB.y + height * frac);
          const rMid = rA.clone().lerp(rB, 0.5);
          rMid.y -= Math.min(0.16, segLen * 0.045);
          const ropeCurve = new THREE.CatmullRomCurve3([rA, rMid, rB]);
          const ropeMesh = new THREE.Mesh(
            new THREE.TubeGeometry(ropeCurve, 12, 0.038, 6, false),
            ropeMat,
          );
          ropeMesh.castShadow = true;
          group.add(ropeMesh);
        }

        if (addCollider && segLen > 0.2) {
          const mid = vA.clone().lerp(vB, 0.5);
          const yaw = Math.atan2(-(next.x - p.x), -(next.z - p.z));
          const q = quatFromEulerYXZ(0, yaw);
          physics.addStaticBox(
            { x: mid.x, y: mid.y + height * 0.5, z: mid.z },
            { x: 0.12, y: height * 0.5, z: segLen * 0.5 },
            toQuat(q),
            0.4,
          );
        }
      }
    }
  }

  /**
   * Adds a giant colorful wooden toy block with painted trim edges and exact box collider.
   */
  function addToyBlock(
    pos: Vec3,
    size: number,
    yaw: number,
    variant: 'blue' | 'yellow' | 'checker',
  ): THREE.Group {
    const g = new THREE.Group();
    const q = quatFromEulerYXZ(0, yaw);
    g.position.set(pos.x, pos.y + size * 0.5, pos.z);
    g.quaternion.copy(q);

    const faceMat =
      variant === 'blue' ? toyBlueMat : variant === 'yellow' ? toyYellowMat : checkerRedWhiteMat;
    const frameMat =
      variant === 'blue' ? trimBlueMat : variant === 'yellow' ? trimYellowMat : trimRedMat;

    const core = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), faceMat);
    core.castShadow = true;
    core.receiveShadow = true;
    g.add(core);

    // Subtle raised wooden edge frame bars so it looks like a handcrafted nursery toy cube
    const bar = Math.max(0.08, size * 0.075);
    const inset = size * 0.5 - bar * 0.35;
    const xBarGeo = new THREE.BoxGeometry(size + 0.03, bar, bar);
    const yBarGeo = new THREE.BoxGeometry(bar, size + 0.03, bar);
    const zBarGeo = new THREE.BoxGeometry(bar, bar, size + 0.03);

    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const m = new THREE.Mesh(xBarGeo, frameMat);
        m.position.set(0, sy * inset, sz * inset);
        g.add(m);
      }
    }
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const m = new THREE.Mesh(yBarGeo, frameMat);
        m.position.set(sx * inset, 0, sz * inset);
        g.add(m);
      }
    }
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const m = new THREE.Mesh(zBarGeo, frameMat);
        m.position.set(sx * inset, sy * inset, 0);
        g.add(m);
      }
    }

    group.add(g);

    physics.addStaticBox(
      { x: pos.x, y: pos.y + size * 0.5, z: pos.z },
      { x: size * 0.5, y: size * 0.5, z: size * 0.5 },
      toQuat(q),
      0.6,
    );

    return g;
  }

  /**
   * Adds a low red-and-white slalom barrier bar on wooden feet.
   */
  function addSlalomBarrier(centerPos: Vec3, width: number, yaw: number): void {
    const height = 0.54;
    const depth = 0.24;
    const q = quatFromEulerYXZ(0, yaw);

    const g = new THREE.Group();
    g.position.set(centerPos.x, centerPos.y + height * 0.5, centerPos.z);
    g.quaternion.copy(q);

    // Painted striped board
    const board = new THREE.Mesh(
      createTiledBoxGeometry(width, 0.32, depth, 1.4, 0.7),
      stripeRedWhiteMat,
    );
    board.position.y = 0.08;
    board.castShadow = true;
    board.receiveShadow = true;
    g.add(board);

    // Wooden feet
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(createTiledBoxGeometry(0.18, height, 0.42, 1.0, 1.0), darkTimberMat);
      leg.position.set(sx * (width * 0.42), 0, 0);
      leg.castShadow = true;
      leg.receiveShadow = true;
      g.add(leg);
    }

    group.add(g);

    physics.addStaticBox(
      { x: centerPos.x, y: centerPos.y + height * 0.5, z: centerPos.z },
      { x: width * 0.5, y: height * 0.5, z: depth * 0.55 },
      toQuat(q),
      0.5,
    );
  }

  /**
   * Registers a checkpoint with an ornate wooden mast, hanging lantern, and pennant flag
   * that illuminates bright gold when activated.
   */
  function addCheckpoint(opts: {
    id: number;
    name: string;
    postPos: Vec3;
    spawnPos: Vec3;
    spawnYaw: number;
    triggerPos: Vec3;
    triggerRadius: number;
    fallY: number;
    initiallyActivated?: boolean;
  }): void {
    const initiallyActivated = opts.initiallyActivated ?? false;

    const cpGroup = new THREE.Group();
    cpGroup.position.set(opts.postPos.x, opts.postPos.y, opts.postPos.z);

    // Pedestal base
    const base = new THREE.Mesh(createTiledBoxGeometry(0.46, 0.22, 0.46, 1.2, 1.2), darkTimberMat);
    base.position.y = 0.11;
    base.castShadow = true;
    base.receiveShadow = true;
    cpGroup.add(base);

    // Tall wooden mast
    const mastH = 3.1;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, mastH, 10), postWoodMat);
    mast.position.y = 0.2 + mastH * 0.5;
    mast.castShadow = true;
    cpGroup.add(mast);

    // Brass finial
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), brassMat);
    finial.position.y = 0.22 + mastH;
    finial.castShadow = true;
    cpGroup.add(finial);

    // Crossbar arm holding hanging lantern
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.08, 0.08), darkTimberMat);
    arm.position.set(-0.32, 2.65, 0);
    arm.castShadow = true;
    cpGroup.add(arm);

    const lanternCage = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.34, 6, 1, true), ironMat);
    lanternCage.position.set(-0.62, 2.38, 0);
    cpGroup.add(lanternCage);

    const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.16, 6), brassMat);
    lanternCap.position.set(-0.62, 2.61, 0);
    cpGroup.add(lanternCap);

    const lanternMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(initiallyActivated ? '#ffe47a' : '#8d99ae'),
      emissive: new THREE.Color(initiallyActivated ? '#ffaa00' : '#222833'),
      emissiveIntensity: initiallyActivated ? 2.4 : 0.15,
      roughness: 0.25,
    });
    const lanternCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 1), lanternMat);
    lanternCore.position.set(-0.62, 2.38, 0);
    cpGroup.add(lanternCore);

    // Pennant flag on opposite side
    const flagPivot = new THREE.Group();
    flagPivot.position.set(0.08, 2.88, 0);

    const flagShape = new THREE.Shape();
    flagShape.moveTo(0, 0.26);
    flagShape.lineTo(1.05, 0.06);
    flagShape.lineTo(0.84, -0.02);
    flagShape.lineTo(1.05, -0.14);
    flagShape.lineTo(0, -0.26);
    flagShape.closePath();

    const flagGeo = new THREE.ShapeGeometry(flagShape);
    const flagMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(initiallyActivated ? '#ffd23f' : '#e6e8ec'),
      emissive: new THREE.Color(initiallyActivated ? '#ff9900' : '#000000'),
      emissiveIntensity: initiallyActivated ? 0.85 : 0.0,
      roughness: 0.45,
      side: THREE.DoubleSide,
    });
    const flagMesh = new THREE.Mesh(flagGeo, flagMat);
    flagMesh.castShadow = true;
    flagPivot.add(flagMesh);
    cpGroup.add(flagPivot);

    // Subtle ground glow ring around trigger center
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(initiallyActivated ? '#ffd84d' : '#a8c6e8'),
      transparent: true,
      opacity: initiallyActivated ? 0.5 : 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beaconRing = new THREE.Mesh(new THREE.RingGeometry(1.45, 1.72, 28), ringMat);
    beaconRing.rotation.x = -Math.PI / 2;
    beaconRing.position.set(
      opts.triggerPos.x - opts.postPos.x,
      0.035,
      opts.triggerPos.z - opts.postPos.z,
    );
    cpGroup.add(beaconRing);

    group.add(cpGroup);

    const setLitState = (lit: boolean): void => {
      if (lit) {
        lanternMat.color.set('#ffe47a');
        lanternMat.emissive.set('#ffaa00');
        lanternMat.emissiveIntensity = 2.6;
        flagMat.color.set('#ffd23f');
        flagMat.emissive.set('#ff9900');
        flagMat.emissiveIntensity = 0.9;
        ringMat.color.set('#ffd84d');
        ringMat.opacity = 0.55;
      } else {
        lanternMat.color.set('#8d99ae');
        lanternMat.emissive.set('#222833');
        lanternMat.emissiveIntensity = 0.15;
        flagMat.color.set('#e6e8ec');
        flagMat.emissive.set('#000000');
        flagMat.emissiveIntensity = 0.0;
        ringMat.color.set('#a8c6e8');
        ringMat.opacity = 0.18;
      }
    };

    const animEntry: AnimatedCheckpoint = {
      checkpoint: null as unknown as CourseCheckpoint,
      flagPivot,
      flagMesh,
      lanternCore,
      beaconRing,
      phase: opts.id * 1.15,
      visualActive: initiallyActivated,
      activatePulse: 0,
      setLit: setLitState,
    };

    const checkpoint: CourseCheckpoint = {
      id: opts.id,
      name: opts.name,
      spawnPos: opts.spawnPos,
      spawnYaw: opts.spawnYaw,
      triggerPos: opts.triggerPos,
      triggerRadius: opts.triggerRadius,
      fallY: opts.fallY,
      activated: initiallyActivated,
      activateVisual: () => {
        if (!animEntry.visualActive) {
          animEntry.visualActive = true;
          animEntry.activatePulse = 1.0;
          setLitState(true);
        }
      },
    };

    animEntry.checkpoint = checkpoint;
    checkpoints.push(checkpoint);
    animatedCheckpoints.push(animEntry);
  }

  /**
   * Adds a collectible floating golden Swiss cheese wedge.
   */
  function addCollectible(pos: Vec3): void {
    const id = collectibles.length;
    const root = new THREE.Group();
    root.position.set(pos.x, pos.y, pos.z);

    const wedgeMesh = createCheeseWedgeGroup(1.15, cheeseGoldMat, cheeseRindMat, cheeseHoleMat);
    // Tilt slightly for a dynamic floating silhouette
    wedgeMesh.rotation.z = 0.22;
    root.add(wedgeMesh);

    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffe066'),
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.56, 24), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.26;
    root.add(ring);

    group.add(root);

    const animEntry: AnimatedWedge = {
      wedge: null as unknown as CollectibleWedge,
      root,
      ring,
      baseY: pos.y,
      phase: id * 0.85,
      popping: false,
      popProgress: 0,
    };

    const wedge: CollectibleWedge = {
      id,
      position: { ...pos },
      collected: false,
      collectVisual: () => {
        if (!animEntry.popping && animEntry.root.visible) {
          animEntry.popping = true;
          animEntry.popProgress = 0;
        }
      },
    };

    animEntry.wedge = wedge;
    collectibles.push(wedge);
    animatedWedges.push(animEntry);
  }

  // ===========================================================================
  // SECTION 1 — START PLAZA (z: +6 to -8, y = 0, width 10m)
  // ===========================================================================
  addDeck({
    centerX: 0,
    topY: 0,
    centerZ: -1.0,
    width: 10.0,
    length: 14.0,
    frontTrim: 'yellow',
    sideTrim: 'none',
    backTrim: 'none',
  });

  // Twin red-and-white striped pillars flanking launch gate + catenary string lights
  addStripedPillar({ x: -4.35, y: 0, z: -6.7 }, 5.4, 0.36);
  addStripedPillar({ x: 4.35, y: 0, z: -6.7 }, 5.4, 0.36);
  addStringLights(
    { x: -4.35, y: 5.1, z: -6.7 },
    { x: 4.35, y: 5.1, z: -6.7 },
    0.85,
    11,
  );
  // Subtle cross-plaza decorative string lights from pillars back to rear posts
  addStringLights(
    { x: -4.35, y: 4.9, z: -6.7 },
    { x: -4.55, y: 2.35, z: 5.3 },
    0.55,
    7,
  );
  addStringLights(
    { x: 4.35, y: 4.9, z: -6.7 },
    { x: 4.55, y: 2.35, z: 5.3 },
    0.55,
    7,
  );

  // Rope-and-post wooden railings along back and sides (leaving front launch wide open)
  addRopeRailing(
    [
      { x: -4.65, y: 0, z: -4.6 },
      { x: -4.65, y: 0, z: -1.2 },
      { x: -4.65, y: 0, z: 2.2 },
      { x: -4.65, y: 0, z: 5.55 },
      { x: -2.3, y: 0, z: 5.55 },
      { x: 0.0, y: 0, z: 5.55 },
      { x: 2.3, y: 0, z: 5.55 },
      { x: 4.65, y: 0, z: 5.55 },
      { x: 4.65, y: 0, z: 2.2 },
      { x: 4.65, y: 0, z: -1.2 },
      { x: 4.65, y: 0, z: -4.6 },
    ],
    1.05,
    true,
  );

  // Four red-and-white striped bollards/cones ahead to weave around or hop past
  addBollard({ x: -2.25, y: 0, z: -1.6 });
  addBollard({ x: 2.25, y: 0, z: -1.6 });
  addBollard({ x: -1.25, y: 0, z: -4.5 });
  addBollard({ x: 1.25, y: 0, z: -4.5 });

  // Brass-capped wooden corner torch posts
  addTorchPost({ x: -4.55, y: 0, z: 5.3 }, 1.75);
  addTorchPost({ x: 4.55, y: 0, z: 5.3 }, 1.75);
  addTorchPost({ x: -4.55, y: 0, z: -7.55 }, 1.6);
  addTorchPost({ x: 4.55, y: 0, z: -7.55 }, 1.6);

  // Checkpoint 0 — Start Plaza
  addCheckpoint({
    id: 0,
    name: 'Start Plaza',
    postPos: { x: 3.9, y: 0, z: 3.5 },
    spawnPos: { x: 0, y: 0.72, z: 3.5 },
    spawnYaw: 0,
    triggerPos: { x: 0, y: 0.5, z: 3.5 },
    triggerRadius: 3.5,
    fallY: -10.0,
    initiallyActivated: true,
  });

  // Collectible #0 — inviting first cheese wedge between front bollards
  addCollectible({ x: 0, y: 1.35, z: -4.5 });

  // ===========================================================================
  // SECTION 2 — SKY STEPS (z: -10 to -34.2, gentle rise y: 0 -> 2.2)
  // ===========================================================================
  // Step 2A: z in [-10.0, -15.0], gap 2.0m, y = 0.45 (blue trim)
  addDeck({
    centerX: -0.7,
    topY: 0.45,
    centerZ: -12.5,
    width: 5.2,
    length: 5.0,
    frontTrim: 'blue',
    sideTrim: 'blue',
  });
  addTorchPost({ x: -3.05, y: 0.45, z: -10.35 }, 1.5);
  addTorchPost({ x: 1.65, y: 0.45, z: -14.65 }, 1.5);

  // Collectible #1 — guides launch arc from Start Plaza onto Step 2A
  addCollectible({ x: -0.35, y: 1.75, z: -9.0 });

  // Step 2B: z in [-17.2, -22.2], gap 2.2m, y = 1.05 (yellow trim)
  addDeck({
    centerX: 1.3,
    topY: 1.05,
    centerZ: -19.7,
    width: 4.8,
    length: 5.0,
    frontTrim: 'yellow',
    sideTrim: 'yellow',
  });
  addTorchPost({ x: 3.45, y: 1.05, z: -17.55 }, 1.5);
  addTorchPost({ x: -0.85, y: 1.05, z: -21.85 }, 1.5);

  // Checkpoint 1 — Sky Steps (mid-section safe landing on Step 2B)
  addCheckpoint({
    id: 1,
    name: 'Sky Steps',
    postPos: { x: 3.25, y: 1.05, z: -19.7 },
    spawnPos: { x: 1.3, y: 1.8, z: -19.7 },
    spawnYaw: 0,
    triggerPos: { x: 1.3, y: 1.55, z: -19.7 },
    triggerRadius: 3.5,
    fallY: -9.0,
  });

  // Step 2C: z in [-24.6, -29.2], gap 2.4m, y = 1.65 (blue trim)
  addDeck({
    centerX: -1.1,
    topY: 1.65,
    centerZ: -26.9,
    width: 4.8,
    length: 4.6,
    frontTrim: 'blue',
    sideTrim: 'blue',
  });
  addTorchPost({ x: -3.25, y: 1.65, z: -28.85 }, 1.5);

  // Collectible #2 — guides jump arc from Step 2B to Step 2C
  addCollectible({ x: 0.1, y: 2.75, z: -23.4 });

  // Step 2D: z in [-31.4, -34.2], gap 2.2m, y = 2.0 (yellow trim)
  addDeck({
    centerX: 0.3,
    topY: 2.0,
    centerZ: -32.8,
    width: 4.6,
    length: 2.8,
    frontTrim: 'yellow',
    sideTrim: 'yellow',
  });
  addTorchPost({ x: 2.35, y: 2.0, z: -31.75 }, 1.5);

  // ===========================================================================
  // SECTION 3 — NARROW PLANK BRIDGES (z: -36.2 to -67.6, y: 2.2 -> 3.5)
  // ===========================================================================
  // Checkpoint 2 Wide Rest Deck: z in [-36.2, -41.4], gap 2.0m from 2D, y = 2.2
  addDeck({
    centerX: 0,
    topY: 2.2,
    centerZ: -38.8,
    width: 7.2,
    length: 5.2,
    frontTrim: 'yellow',
    sideTrim: 'blue',
  });
  addTorchPost({ x: -3.25, y: 2.2, z: -36.6 }, 1.55);
  addTorchPost({ x: 3.25, y: 2.2, z: -36.6 }, 1.55);
  addTorchPost({ x: -3.25, y: 2.2, z: -41.0 }, 1.55);
  addTorchPost({ x: 3.25, y: 2.2, z: -41.0 }, 1.55);

  addCheckpoint({
    id: 2,
    name: 'Narrow Plank Bridges',
    postPos: { x: 3.1, y: 2.2, z: -38.8 },
    spawnPos: { x: 0, y: 2.95, z: -38.8 },
    spawnYaw: 0,
    triggerPos: { x: 0, y: 2.7, z: -38.8 },
    triggerRadius: 3.6,
    fallY: -8.0,
  });

  // Narrow Plank Bridge 1 (width 1.75m, yellow-trimmed, gentle rise 2.2 -> 2.85)
  addRamp(
    { x: 0, y: 2.2, z: -41.4 },
    { x: 0, y: 2.85, z: -52.4 },
    1.75,
    0.42,
    'yellow',
    1.12,
  );

  // Collectible #3 — centered along Narrow Plank Bridge 1
  addCollectible({ x: 0, y: 3.5, z: -46.9 });

  // Mid-Rest Torch Pad: z in [-52.4, -56.4], y = 2.85
  addDeck({
    centerX: 0.1,
    topY: 2.85,
    centerZ: -54.4,
    width: 4.8,
    length: 4.0,
    frontTrim: 'blue',
    sideTrim: 'yellow',
  });
  addTorchPost({ x: -2.05, y: 2.85, z: -52.75 }, 1.5);
  addTorchPost({ x: 2.25, y: 2.85, z: -52.75 }, 1.5);
  addTorchPost({ x: -2.05, y: 2.85, z: -56.05 }, 1.5);
  addTorchPost({ x: 2.25, y: 2.85, z: -56.05 }, 1.5);

  // Narrow Plank Bridge 2 (width 1.55m, slight right turn toward +X, rise 2.85 -> 3.5)
  addRamp(
    { x: 0.4, y: 2.85, z: -56.4 },
    { x: 2.4, y: 3.5, z: -67.6 },
    1.55,
    0.42,
    'yellow',
    1.12,
  );

  // Collectible #4 — along Narrow Plank Bridge 2
  addCollectible({ x: 1.4, y: 4.15, z: -62.0 });

  // ===========================================================================
  // SECTION 4 — BOLLARD SLALOM & RAMPS
  // Gentle right curve toward +X and -Z (z: -67.6 to -107.7, y: 3.5 -> 6.5 -> 4.5)
  // ===========================================================================
  const sec4Yaw = -0.26; // ~15 deg right toward +X and -Z
  const s4FwdX = -Math.sin(sec4Yaw);
  const s4FwdZ = -Math.cos(sec4Yaw);
  const s4RightX = Math.cos(sec4Yaw);
  const s4RightZ = -Math.sin(sec4Yaw);
  const s4OriginX = 2.4;
  const s4OriginZ = -67.6;

  const s4Point = (along: number, lateral: number, y: number): Vec3 => ({
    x: s4OriginX + s4FwdX * along + s4RightX * lateral,
    y,
    z: s4OriginZ + s4FwdZ * along + s4RightZ * lateral,
  });

  // Entry Deck (Checkpoint 3): s in [0, 4.8], width 6.8m, y = 3.5
  const s4EntryCenter = s4Point(2.4, 0, 3.5);
  addDeck({
    centerX: s4EntryCenter.x,
    topY: 3.5,
    centerZ: s4EntryCenter.z,
    width: 6.8,
    length: 4.8,
    yaw: sec4Yaw,
    frontTrim: 'blue',
    sideTrim: 'yellow',
  });
  addTorchPost(s4Point(0.5, -3.05, 3.5), 1.55);
  addTorchPost(s4Point(0.5, 3.05, 3.5), 1.55);

  const cp3Post = s4Point(2.4, 2.95, 3.5);
  addCheckpoint({
    id: 3,
    name: 'Bollard Slalom & Ramps',
    postPos: cp3Post,
    spawnPos: { x: s4EntryCenter.x, y: 4.25, z: s4EntryCenter.z },
    spawnYaw: sec4Yaw,
    triggerPos: { x: s4EntryCenter.x, y: 4.0, z: s4EntryCenter.z },
    triggerRadius: 3.6,
    fallY: -6.5,
  });

  // Smooth inclined wooden ramp up (~11.16 deg pitch): s in [4.8, 20.0], y: 3.5 -> 6.5
  addRamp(s4Point(4.8, 0, 3.5), s4Point(20.0, 0, 6.5), 5.6, 0.56, 'yellow', 1.2);

  // Collectible #5 — cresting the upward slalom ramp
  addCollectible(s4Point(18.5, 0, 7.35));

  // Wide Slalom Plateau: s in [20.0, 31.5], width 8.0m, y = 6.5
  const s4SlalomCenter = s4Point(25.75, 0, 6.5);
  addDeck({
    centerX: s4SlalomCenter.x,
    topY: 6.5,
    centerZ: s4SlalomCenter.z,
    width: 8.0,
    length: 11.5,
    yaw: sec4Yaw,
    frontTrim: 'red',
    sideTrim: 'blue',
  });

  // Corner torches + side railings along slalom deck
  addTorchPost(s4Point(20.4, -3.65, 6.5), 1.6);
  addTorchPost(s4Point(20.4, 3.65, 6.5), 1.6);
  addTorchPost(s4Point(31.1, -3.65, 6.5), 1.6);
  addTorchPost(s4Point(31.1, 3.65, 6.5), 1.6);
  addRopeRailing(
    [s4Point(20.6, -3.75, 6.5), s4Point(25.75, -3.75, 6.5), s4Point(30.9, -3.75, 6.5)],
    1.0,
    true,
  );
  addRopeRailing(
    [s4Point(20.6, 3.75, 6.5), s4Point(25.75, 3.75, 6.5), s4Point(30.9, 3.75, 6.5)],
    1.0,
    true,
  );

  // Red-and-white bollards lining the slalom + 3 alternating low barriers
  addBollard(s4Point(21.6, -2.5, 6.5));
  addBollard(s4Point(21.6, 2.5, 6.5));
  addSlalomBarrier(s4Point(23.1, -1.65, 6.5), 3.1, sec4Yaw);
  addBollard(s4Point(24.8, 2.7, 6.5));
  addSlalomBarrier(s4Point(26.1, 1.65, 6.5), 3.1, sec4Yaw);
  addBollard(s4Point(27.8, -2.7, 6.5));
  addSlalomBarrier(s4Point(29.1, -1.65, 6.5), 3.1, sec4Yaw);
  addBollard(s4Point(30.5, 2.5, 6.5));

  // Collectible #6 — positioned along the clean slalom S-curve
  addCollectible(s4Point(26.1, -2.15, 7.5));

  // Gentle Decline Ramp (-11.31 deg pitch) teaching S turn-around braking: s in [31.5, 41.5], y: 6.5 -> 4.5
  addRamp(s4Point(31.5, 0, 6.5), s4Point(41.5, 0, 4.5), 5.6, 0.56, 'red', 1.15);

  // ===========================================================================
  // SECTION 5 — STEPPED SKYWAY (z: -107.5 to -141.6, y: 4.5 -> 7.8)
  // ===========================================================================
  // Checkpoint 4 Landing Deck at foot of decline ramp (re-aligning straight to -Z)
  addDeck({
    centerX: 13.4,
    topY: 4.5,
    centerZ: -110.8,
    width: 8.4,
    length: 6.6,
    frontTrim: 'blue',
    sideTrim: 'yellow',
  });
  addTorchPost({ x: 9.55, y: 4.5, z: -108.0 }, 1.6);
  addTorchPost({ x: 17.25, y: 4.5, z: -108.0 }, 1.6);
  addTorchPost({ x: 9.55, y: 4.5, z: -113.7 }, 1.6);
  addTorchPost({ x: 17.25, y: 4.5, z: -113.7 }, 1.6);

  // Subtle side safety railing on outer curve (+X side) of landing deck
  addRopeRailing(
    [
      { x: 17.35, y: 4.5, z: -107.8 },
      { x: 17.35, y: 4.5, z: -110.8 },
    ],
    1.0,
    true,
  );

  addCheckpoint({
    id: 4,
    name: 'Stepped Skyway',
    postPos: { x: 9.8, y: 4.5, z: -111.0 },
    spawnPos: { x: 13.4, y: 5.25, z: -111.0 },
    spawnYaw: 0,
    triggerPos: { x: 13.4, y: 5.0, z: -111.0 },
    triggerRadius: 3.8,
    fallY: -5.5,
  });

  // Main Safer Stepped Wide Pads (Blue, Yellow, Red trims)
  // Pad 5A: z in [-116.3, -120.7], gap 2.2m, y = 5.15
  addDeck({
    centerX: 11.4,
    topY: 5.15,
    centerZ: -118.5,
    width: 4.6,
    length: 4.4,
    frontTrim: 'blue',
    sideTrim: 'blue',
  });
  addTorchPost({ x: 9.35, y: 5.15, z: -120.35 }, 1.5);

  // Pad 5B: z in [-123.1, -127.5], gap 2.4m, y = 5.85
  addDeck({
    centerX: 13.6,
    topY: 5.85,
    centerZ: -125.3,
    width: 4.6,
    length: 4.4,
    frontTrim: 'yellow',
    sideTrim: 'yellow',
  });
  addTorchPost({ x: 15.65, y: 5.85, z: -123.45 }, 1.5);

  // Collectible #7 — on the main route above Pad 5B
  addCollectible({ x: 13.6, y: 6.9, z: -125.3 });

  // Pad 5C: z in [-130.0, -134.4], gap 2.5m, y = 6.55
  addDeck({
    centerX: 11.2,
    topY: 6.55,
    centerZ: -132.2,
    width: 4.6,
    length: 4.4,
    frontTrim: 'red',
    sideTrim: 'red',
  });
  addTorchPost({ x: 9.15, y: 6.55, z: -134.05 }, 1.5);

  // Pad 5D: z in [-136.8, -141.6], gap 2.4m, y = 7.25
  addDeck({
    centerX: 13.0,
    topY: 7.25,
    centerZ: -139.2,
    width: 5.0,
    length: 4.8,
    frontTrim: 'blue',
    sideTrim: 'yellow',
  });
  addTorchPost({ x: 15.2, y: 7.25, z: -141.2 }, 1.5);

  // Optional High-Risk Narrow Fast Beam parallel on the right (+X = 17.4, width 1.15m)
  // Entry hop from right edge of CP4 deck (2.1m horiz, +0.4m vert), exit hop to Sec 6 (2.4m, +0.4m)
  addRamp(
    { x: 17.4, y: 4.9, z: -116.2 },
    { x: 17.4, y: 7.4, z: -141.6 },
    1.15,
    0.38,
    'red',
    1.15,
  );
  // Decorative timber struts beneath the narrow fast beam
  for (const bz of [-121.0, -129.0, -137.0]) {
    const t = (-116.2 - bz) / (-116.2 - -141.6);
    const beamY = 4.9 + t * (7.4 - 4.9);
    const strut = new THREE.Mesh(createTiledBoxGeometry(0.32, 2.2, 0.32, 1.2, 1.5), darkTimberMat);
    strut.position.set(17.4, beamY - 1.48, bz);
    strut.castShadow = true;
    group.add(strut);
  }

  // Bonus Collectibles #8 and #9 rewarding the narrow fast beam!
  addCollectible({ x: 17.4, y: 6.6, z: -124.5 });
  addCollectible({ x: 17.4, y: 7.55, z: -134.0 });

  // ===========================================================================
  // SECTION 6 — TOYBLOCK GAUNTLET (z: -144.0 to -184.0, y: 7.8 -> 9.0)
  // ===========================================================================
  // Wide Toyblock Entry & Obstacle Deck: z in [-144.0, -158.0], width 10.0m, y = 7.8
  addDeck({
    centerX: 13.4,
    topY: 7.8,
    centerZ: -151.0,
    width: 10.0,
    length: 14.0,
    frontTrim: 'yellow',
    sideTrim: 'blue',
  });
  addTorchPost({ x: 8.75, y: 7.8, z: -144.4 }, 1.65);
  addTorchPost({ x: 18.05, y: 7.8, z: -144.4 }, 1.65);
  addTorchPost({ x: 8.75, y: 7.8, z: -157.5 }, 1.65);
  addTorchPost({ x: 18.05, y: 7.8, z: -157.5 }, 1.65);

  // Festive overhead string lights across the Toyblock Gauntlet entrance
  addStringLights(
    { x: 8.75, y: 9.75, z: -144.4 },
    { x: 18.05, y: 9.75, z: -144.4 },
    0.55,
    9,
  );

  // Checkpoint 5 — Toyblock Gauntlet
  addCheckpoint({
    id: 5,
    name: 'Toyblock Gauntlet',
    postPos: { x: 17.6, y: 7.8, z: -146.5 },
    spawnPos: { x: 13.4, y: 8.55, z: -146.5 },
    spawnYaw: 0,
    triggerPos: { x: 13.4, y: 8.3, z: -146.5 },
    triggerRadius: 3.8,
    fallY: -2.5,
  });

  // Giant colorful blue/yellow mouse-and-cheese toy blocks!
  // Left stacked pair (framing gauntlet)
  addToyBlock({ x: 9.65, y: 7.8, z: -149.2 }, 1.75, 0.14, 'blue');
  addToyBlock({ x: 9.75, y: 9.55, z: -149.25 }, 1.35, -0.22, 'yellow');
  // Right playful block
  addToyBlock({ x: 17.0, y: 7.8, z: -150.4 }, 1.85, -0.18, 'yellow');
  // Centerpiece slalom toy blocks (wide ~3.2m lanes on either side)
  addToyBlock({ x: 12.1, y: 7.8, z: -152.2 }, 1.55, 0.25, 'yellow');
  addToyBlock({ x: 15.1, y: 7.8, z: -155.1 }, 1.65, -0.3, 'blue');
  // Back-left red/white checker accent block
  addToyBlock({ x: 9.6, y: 7.8, z: -155.8 }, 1.5, 0.1, 'checker');

  // --- Balancing Hinged Wooden Seesaw Plank (z: -158.35 to -169.85) ---
  const seesawPivot: Vec3 = { x: 13.4, y: 7.88, z: -164.1 };
  const seesawHalfExtents: Vec3 = { x: 1.35, y: 0.22, z: 5.75 };
  const seesawBody = physics.addSeesaw(
    seesawPivot,
    seesawHalfExtents,
    { x: 1, y: 0, z: 0 },
    0,
  );

  // Seesaw Three.js visual plank synced to Rapier rigid body
  const seesawGroup = new THREE.Group();
  seesawGroup.position.set(seesawPivot.x, seesawPivot.y, seesawPivot.z);

  const seesawBoard = new THREE.Mesh(
    createTiledBoxGeometry(
      seesawHalfExtents.x * 2,
      seesawHalfExtents.y * 2,
      seesawHalfExtents.z * 2,
      2.2,
      2.2,
    ),
    woodMat,
  );
  seesawBoard.castShadow = true;
  seesawBoard.receiveShadow = true;
  seesawGroup.add(seesawBoard);

  // Yellow side rails & blue center pivot indicator band on the seesaw
  for (const sx of [-1, 1]) {
    const rail = new THREE.Mesh(
      createTiledBoxGeometry(0.12, 0.2, seesawHalfExtents.z * 2, TRIM_TILE, TRIM_TILE),
      trimYellowMat,
    );
    rail.position.set(sx * (seesawHalfExtents.x + 0.05), seesawHalfExtents.y - 0.1, 0);
    rail.castShadow = true;
    seesawGroup.add(rail);
  }
  const pivotBand = new THREE.Mesh(
    createTiledBoxGeometry(seesawHalfExtents.x * 2 + 0.14, 0.04, 0.45, 1.0, 1.0),
    trimBlueMat,
  );
  pivotBand.position.y = seesawHalfExtents.y + 0.004;
  seesawGroup.add(pivotBand);

  group.add(seesawGroup);

  // Static architectural fulcrum cradle beneath the seesaw (outside plank width)
  const cradleGroup = new THREE.Group();
  for (const sx of [-1, 1]) {
    const bracket = new THREE.Mesh(createTiledBoxGeometry(0.28, 1.3, 0.9, 1.2, 1.2), darkTimberMat);
    bracket.position.set(seesawPivot.x + sx * (seesawHalfExtents.x + 0.34), seesawPivot.y - 0.35, seesawPivot.z);
    bracket.castShadow = true;
    cradleGroup.add(bracket);
  }
  const axleRod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.09, seesawHalfExtents.x * 2 + 0.96, 14),
    brassMat,
  );
  axleRod.rotation.z = Math.PI / 2;
  axleRod.position.set(seesawPivot.x, seesawPivot.y, seesawPivot.z);
  axleRod.castShadow = true;
  cradleGroup.add(axleRod);

  // Two subtle static tilt-limiter stop beams below the seesaw (~7 deg max tilt so it stays fun & fair!)
  for (const dz of [-3.1, 3.1]) {
    const stopPos: Vec3 = { x: seesawPivot.x, y: seesawPivot.y - 0.78, z: seesawPivot.z + dz };
    const stopMesh = new THREE.Mesh(createTiledBoxGeometry(3.2, 0.36, 0.36, 1.5, 1.5), darkTimberMat);
    stopMesh.position.set(stopPos.x, stopPos.y, stopPos.z);
    stopMesh.castShadow = true;
    cradleGroup.add(stopMesh);
    physics.addStaticBox(stopPos, { x: 1.6, y: 0.18, z: 0.18 }, undefined, 0.8);
  }
  group.add(cradleGroup);

  // Collectible #10 — hovering right above the seesaw balance point!
  addCollectible({ x: 13.4, y: 9.45, z: -164.1 });

  // --- Bowling Alley Deck & Knockable Red-and-White Bowling Pins ---
  // Deck: z in [-170.2, -178.4], width 8.8m, y = 8.4
  addDeck({
    centerX: 13.4,
    topY: 8.4,
    centerZ: -174.3,
    width: 8.8,
    length: 8.2,
    frontTrim: 'none',
    sideTrim: 'red',
  });
  addTorchPost({ x: 9.35, y: 8.4, z: -170.6 }, 1.6);
  addTorchPost({ x: 17.45, y: 8.4, z: -170.6 }, 1.6);
  addTorchPost({ x: 9.35, y: 8.4, z: -178.0 }, 1.6);
  addTorchPost({ x: 17.45, y: 8.4, z: -178.0 }, 1.6);

  // Decorative checker & toy blocks flanking the bowling alley
  addToyBlock({ x: 9.85, y: 8.4, z: -174.6 }, 1.35, 0.12, 'checker');
  addToyBlock({ x: 16.95, y: 8.4, z: -174.6 }, 1.35, -0.15, 'blue');

  // 6 Knockable Bowling Pins in a classic 1-2-3 triangle formation
  const pinRadius = 0.16;
  const pinHalfHeight = 0.45;
  const pinCenterY = 8.4 + pinHalfHeight + 0.01;
  const pinPositions: readonly Vec3[] = [
    { x: 13.4, y: pinCenterY, z: -173.6 },
    { x: 12.82, y: pinCenterY, z: -174.55 },
    { x: 13.98, y: pinCenterY, z: -174.55 },
    { x: 12.24, y: pinCenterY, z: -175.5 },
    { x: 13.4, y: pinCenterY, z: -175.5 },
    { x: 14.56, y: pinCenterY, z: -175.5 },
  ];

  for (const pPos of pinPositions) {
    const body = physics.addDynamicProp(pPos, pinHalfHeight, pinRadius, 0.45);
    const pinMesh = createBowlingPinGroup(pinWhiteMat, pinRedMat);
    pinMesh.position.set(pPos.x, pPos.y, pPos.z);
    group.add(pinMesh);
    dynamicPins.push({
      mesh: pinMesh,
      body,
      initialPos: { ...pPos },
    });
  }

  // Gentle climb ramp up to Summit elevation (y: 8.4 -> 9.0, z: -178.4 -> -184.0)
  addRamp(
    { x: 13.4, y: 8.4, z: -178.4 },
    { x: 13.4, y: 9.0, z: -184.0 },
    6.4,
    0.54,
    'yellow',
    1.15,
  );

  // ===========================================================================
  // SECTION 7 — SUMMIT ARCH (FINISH) (z: -186.0 to -202.0, y = 9.0)
  // ===========================================================================
  // Collectible #11 (12th wedge!) — hovering above the celebratory final hop!
  addCollectible({ x: 13.4, y: 10.35, z: -185.0 });

  // Grand Celebratory Boardwalk: z in [-186.0, -202.0], width 11.0m, y = 9.0
  addDeck({
    centerX: 13.4,
    topY: 9.0,
    centerZ: -194.0,
    width: 11.0,
    length: 16.0,
    frontTrim: 'yellow',
    sideTrim: 'blue',
    backTrim: 'yellow',
  });

  // Checkered red-and-white finish threshold strip inlaid cleanly on the boardwalk
  const finishStrip = new THREE.Mesh(
    createTiledBoxGeometry(9.8, 0.03, 1.5, 1.5, 1.5),
    checkerRedWhiteMat,
  );
  finishStrip.position.set(13.4, 9.016, -194.0);
  finishStrip.receiveShadow = true;
  group.add(finishStrip);

  // Perimeter rope-and-post wooden railings along sides & back (prevents overshooting the finish!)
  addRopeRailing(
    [
      { x: 8.2, y: 9.0, z: -186.6 },
      { x: 8.2, y: 9.0, z: -190.4 },
      { x: 8.2, y: 9.0, z: -194.0 },
      { x: 8.2, y: 9.0, z: -197.8 },
      { x: 8.2, y: 9.0, z: -201.5 },
      { x: 10.8, y: 9.0, z: -201.5 },
      { x: 13.4, y: 9.0, z: -201.5 },
      { x: 16.0, y: 9.0, z: -201.5 },
      { x: 18.6, y: 9.0, z: -201.5 },
      { x: 18.6, y: 9.0, z: -197.8 },
      { x: 18.6, y: 9.0, z: -194.0 },
      { x: 18.6, y: 9.0, z: -190.4 },
      { x: 18.6, y: 9.0, z: -186.6 },
    ],
    1.1,
    true,
  );

  // Checkpoint 6 — Summit Arch arrival
  addCheckpoint({
    id: 6,
    name: 'Summit Arch',
    postPos: { x: 9.1, y: 9.0, z: -188.0 },
    spawnPos: { x: 13.4, y: 9.75, z: -188.0 },
    spawnYaw: 0,
    triggerPos: { x: 13.4, y: 9.5, z: -188.0 },
    triggerRadius: 4.2,
    fallY: -1.0,
  });

  // Tall Red-and-White Striped Finish Archway at z = -194.0
  const archZ = -194.0;
  const archHalfSpan = 4.35;
  const archPillarH = 5.2;
  addStripedPillar({ x: 13.4 - archHalfSpan, y: 9.0, z: archZ }, archPillarH, 0.42);
  addStripedPillar({ x: 13.4 + archHalfSpan, y: 9.0, z: archZ }, archPillarH, 0.42);

  // Curved red-and-white overhead arch spanning between the twin pillars
  const archCurvePoints: THREE.Vector3[] = [];
  const archSegs = 20;
  for (let i = 0; i <= archSegs; i++) {
    const t = i / archSegs;
    const angle = Math.PI * (1 - t); // pi -> 0
    const ax = 13.4 + Math.cos(angle) * archHalfSpan;
    const ay = 9.0 + archPillarH - 0.1 + Math.sin(angle) * 2.75;
    archCurvePoints.push(new THREE.Vector3(ax, ay, archZ));
  }
  const archCurve = new THREE.CatmullRomCurve3(archCurvePoints);
  const archTubeGeo = new THREE.TubeGeometry(archCurve, 32, 0.34, 14, false);
  const archUV = archTubeGeo.attributes.uv;
  for (let i = 0; i < archUV.count; i++) {
    archUV.setXY(i, archUV.getX(i) * 8.0, archUV.getY(i) * 1.5);
  }
  archUV.needsUpdate = true;
  const archTubeMesh = new THREE.Mesh(archTubeGeo, stripeRedWhiteMat);
  archTubeMesh.castShadow = true;
  archTubeMesh.receiveShadow = true;
  group.add(archTubeMesh);

  // Golden crown emblem at apex of the Summit Archway
  const archApex = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), brassMat);
  archApex.position.set(13.4, 9.0 + archPillarH + 2.85, archZ);
  archApex.castShadow = true;
  group.add(archApex);

  // Six grand corner torches around the Summit Boardwalk
  addTorchPost({ x: 8.5, y: 9.0, z: -186.5 }, 1.85);
  addTorchPost({ x: 18.3, y: 9.0, z: -186.5 }, 1.85);
  addTorchPost({ x: 8.5, y: 9.0, z: -194.0 }, 1.85);
  addTorchPost({ x: 18.3, y: 9.0, z: -194.0 }, 1.85);
  addTorchPost({ x: 8.5, y: 9.0, z: -201.2 }, 1.85);
  addTorchPost({ x: 18.3, y: 9.0, z: -201.2 }, 1.85);

  // Festive criss-crossing string lights framing the Summit Plaza
  addStringLights(
    { x: 13.4 - archHalfSpan, y: 14.0, z: archZ },
    { x: 8.5, y: 11.4, z: -186.5 },
    0.55,
    8,
  );
  addStringLights(
    { x: 13.4 + archHalfSpan, y: 14.0, z: archZ },
    { x: 18.3, y: 11.4, z: -186.5 },
    0.55,
    8,
  );
  addStringLights(
    { x: 13.4 - archHalfSpan, y: 14.0, z: archZ },
    { x: 8.5, y: 11.4, z: -201.2 },
    0.55,
    8,
  );
  addStringLights(
    { x: 13.4 + archHalfSpan, y: 14.0, z: archZ },
    { x: 18.3, y: 11.4, z: -201.2 },
    0.55,
    8,
  );
  addStringLights(
    { x: 8.5, y: 11.4, z: -201.2 },
    { x: 18.3, y: 11.4, z: -201.2 },
    0.65,
    10,
  );

  // Rotating Giant Golden Swiss Cheese Trophy & Finish Zone
  const finishCenter: Vec3 = { x: 13.4, y: 9.8, z: -196.4 };
  const finishZone: CourseFinishZone = {
    position: finishCenter,
    radius: 3.4,
  };

  // Low decorative floor medallion (flush so wheel rolls freely into finishZone)
  const daisBase = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.55, 0.08, 24), brassMat);
  daisBase.position.set(finishCenter.x, 9.04, finishCenter.z);
  daisBase.receiveShadow = true;
  group.add(daisBase);

  const daisInner = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.05, 0.09, 24), darkTimberMat);
  daisInner.position.set(finishCenter.x, 9.045, finishCenter.z);
  daisInner.receiveShadow = true;
  group.add(daisInner);

  const finishRingMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ffe066'),
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const finishBeaconRing = new THREE.Mesh(new THREE.RingGeometry(2.45, 2.85, 36), finishRingMat);
  finishBeaconRing.rotation.x = -Math.PI / 2;
  finishBeaconRing.position.set(finishCenter.x, 9.06, finishCenter.z);
  group.add(finishBeaconRing);

  const summitTrophy = new THREE.Group();
  summitTrophy.position.set(finishCenter.x, 11.35, finishCenter.z);
  const giantWedge = createCheeseWedgeGroup(3.2, trophyGoldMat, cheeseRindMat, cheeseHoleMat);
  giantWedge.rotation.z = 0.24;
  summitTrophy.add(giantWedge);

  const trophyHalo = new THREE.Mesh(
    new THREE.SphereGeometry(1.75, 16, 12),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffda55'),
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    }),
  );
  summitTrophy.add(trophyHalo);
  group.add(summitTrophy);

  // ===========================================================================
  // Dynamic Prop Reset & Per-Frame Update
  // ===========================================================================
  function resetDynamicProps(): void {
    // Reset seesaw to level orientation & zero angular velocity
    seesawBody.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    seesawBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
    seesawGroup.position.set(seesawPivot.x, seesawPivot.y, seesawPivot.z);
    seesawGroup.quaternion.set(0, 0, 0, 1);

    // Reset all knockable bowling pins upright & stationary
    for (const pin of dynamicPins) {
      pin.body.setTranslation(pin.initialPos, true);
      pin.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      pin.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      pin.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      pin.mesh.position.set(pin.initialPos.x, pin.initialPos.y, pin.initialPos.z);
      pin.mesh.quaternion.set(0, 0, 0, 1);
    }
  }

  function update(dt: number, elapsed: number): void {
    const safeDt = Math.min(dt, 0.1);

    // 1. Torch flame flicker
    for (let i = 0; i < animatedFlames.length; i++) {
      const f = animatedFlames[i];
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

    // 2. Subtle warm twinkle on string light halos
    for (let i = 0; i < twinkleBulbs.length; i++) {
      const b = twinkleBulbs[i];
      const s = 0.92 + Math.sin(elapsed * 3.1 + b.phase) * 0.12;
      b.halo.scale.setScalar(s);
    }

    // 3. Collectible golden Swiss cheese wedges (bob, spin, pop on collect, auto-restore if reset)
    for (let i = 0; i < animatedWedges.length; i++) {
      const item = animatedWedges[i];

      if (!item.wedge.collected && !item.root.visible && !item.popping) {
        item.popProgress = 0;
        item.root.visible = true;
        item.root.scale.setScalar(1);
      }

      if (item.popping) {
        item.popProgress += safeDt * 4.5;
        if (item.popProgress >= 1) {
          item.popping = false;
          item.root.visible = false;
        } else {
          // Snappy pop-up then shrink away
          const p = item.popProgress;
          const popScale = p < 0.35 ? 1 + (p / 0.35) * 0.55 : Math.max(0.001, 1.55 * (1 - (p - 0.35) / 0.65));
          item.root.scale.setScalar(popScale);
          item.root.position.y = item.baseY + p * 0.9;
          item.root.rotation.y += safeDt * 12.0;
        }
        continue;
      }

      if (!item.root.visible) continue;

      item.root.position.y = item.baseY + Math.sin(elapsed * 2.6 + item.phase) * 0.18;
      item.root.rotation.y = elapsed * 1.85 + item.phase;
      const ringPulse = 0.92 + Math.sin(elapsed * 3.8 + item.phase) * 0.1;
      item.ring.scale.setScalar(ringPulse);
    }

    // 4. Checkpoint flags & activation glow pulses
    for (let i = 0; i < animatedCheckpoints.length; i++) {
      const cp = animatedCheckpoints[i];
      if (!cp.checkpoint.activated && cp.visualActive) {
        cp.visualActive = false;
        cp.activatePulse = 0;
        cp.setLit(false);
      }
      const flutterSpeed = cp.visualActive ? 5.2 : 2.6;
      const flutterAmp = cp.visualActive ? 0.22 : 0.09;
      cp.flagPivot.rotation.y = Math.sin(elapsed * flutterSpeed + cp.phase) * flutterAmp;
      cp.lanternCore.rotation.y = elapsed * (cp.visualActive ? 2.4 : 0.8) + cp.phase;

      if (cp.activatePulse > 0) {
        cp.activatePulse = Math.max(0, cp.activatePulse - safeDt * 1.4);
        const pulseScale = 1 + (1 - cp.activatePulse) * 0.65;
        cp.beaconRing.scale.setScalar(pulseScale);
      } else {
        const idlePulse = 1 + Math.sin(elapsed * 2.8 + cp.phase) * 0.05;
        cp.beaconRing.scale.setScalar(idlePulse);
      }
    }

    // 5. Rotating giant Summit Swiss cheese trophy & pulsing finish ring
    summitTrophy.rotation.y = elapsed * 1.15;
    summitTrophy.position.y = 11.35 + Math.sin(elapsed * 2.1) * 0.24;
    const fRingScale = 1.0 + Math.sin(elapsed * 3.4) * 0.07;
    finishBeaconRing.scale.setScalar(fRingScale);

    // 6. Sync dynamic seesaw plank to Rapier rigid body
    const sPos = seesawBody.translation();
    const sRot = seesawBody.rotation();
    seesawGroup.position.set(sPos.x, sPos.y, sPos.z);
    seesawGroup.quaternion.set(sRot.x, sRot.y, sRot.z, sRot.w);

    // 7. Sync all dynamic bowling pins to their Rapier rigid bodies
    for (let i = 0; i < dynamicPins.length; i++) {
      const pin = dynamicPins[i];
      const pPos = pin.body.translation();
      const pRot = pin.body.rotation();
      pin.mesh.position.set(pPos.x, pPos.y, pPos.z);
      pin.mesh.quaternion.set(pRot.x, pRot.y, pRot.z, pRot.w);
    }
  }

  return {
    group,
    checkpoints,
    collectibles,
    finishZone,
    totalCollectibles: collectibles.length,
    update,
    resetDynamicProps,
  };
}
