import * as THREE from 'three';
import type { Vec3 } from './types';

export interface EnvironmentOptions {
  isMobile?: boolean;
}

interface CloudPuffData {
  x: number;
  relY: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  rotY: number;
  driftX: number;
  driftZ: number;
  bobPhase: number;
  bobAmp: number;
  bobSpeed: number;
}

interface HorizonCloudData {
  angle: number;
  radius: number;
  y: number;
  sx: number;
  sy: number;
  sz: number;
  rotY: number;
  angularSpeed: number;
}

interface MoteData {
  ox: number;
  oy: number;
  oz: number;
  phase: number;
  speed: number;
  scale: number;
}

interface ParticleSlot {
  active: boolean;
  age: number;
  maxAge: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  baseScale: number;
  gravity: number;
  drag: number;
  mode: 'crumb' | 'dust' | 'sparkle' | 'confetti';
}

interface ParticlePool {
  mesh: THREE.InstancedMesh;
  slots: ParticleSlot[];
  cursor: number;
  dirty: boolean;
}

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uSunDir;
  uniform float uTime;
  varying vec3 vWorldDir;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p *= 2.03;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float y = dir.y;

    // Stylized sunlit UE5 sky palette
    vec3 zenithColor = vec3(0.11, 0.45, 0.85);   // Rich cerulean zenith
    vec3 midSkyColor = vec3(0.36, 0.72, 0.98);   // Bright azure mid-sky
    vec3 horizonColor = vec3(1.00, 0.94, 0.82);  // Warm sunlit cream horizon glow
    vec3 nadirColor = vec3(0.76, 0.89, 0.98);    // Airy cloud-bounce mist below

    vec3 col;
    if (y >= 0.0) {
      float tHorizon = pow(1.0 - clamp(y, 0.0, 1.0), 3.2);
      float tZenith = smoothstep(0.08, 0.78, y);
      col = mix(midSkyColor, zenithColor, tZenith);
      col = mix(col, horizonColor, tHorizon);
    } else {
      float tDown = smoothstep(0.0, 0.42, -y);
      col = mix(horizonColor, nadirColor, tDown);
    }

    // Subtle high-altitude wispy cirrus streaks above horizon
    if (y > 0.04) {
      vec2 skyUv = dir.xz / (y + 0.22) * 1.45 + vec2(uTime * 0.008, uTime * 0.004);
      float wisp = fbm(skyUv * vec2(1.1, 2.2));
      float wispMask = smoothstep(0.56, 0.84, wisp) * smoothstep(0.04, 0.28, y) * smoothstep(0.88, 0.22, y);
      col = mix(col, vec3(1.0, 0.98, 0.94), wispMask * 0.26);
    }

    // Warm sun scattering glow + crisp glowing sun disc
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float wideHalo = pow(sunDot, 5.0) * 0.28;
    float tightHalo = pow(sunDot, 48.0) * 0.65;
    float sunDisc = smoothstep(0.9968, 0.9986, sunDot);

    col += vec3(1.0, 0.86, 0.56) * wideHalo;
    col += vec3(1.0, 0.95, 0.78) * tightHalo;
    col = mix(col, vec3(1.0, 0.99, 0.92) * 1.35, sunDisc);

    gl_FragColor = vec4(col, 1.0);
  }
`;

function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function wrapAround(val: number, center: number, span: number): number {
  const half = span * 0.5;
  let offset = (val - center + half) % span;
  if (offset < 0) offset += span;
  return center - half + offset;
}

export class Environment {
  private readonly scene: THREE.Scene;
  private readonly root = new THREE.Group();

  private readonly sunDir = new THREE.Vector3(0.46, 0.64, -0.62).normalize();
  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly rimLight: THREE.DirectionalLight;

  private readonly skyMesh: THREE.Mesh;
  private readonly skyMaterial: THREE.ShaderMaterial;

  private readonly cloudSeaMesh: THREE.InstancedMesh;
  private readonly cloudSeaPuffs: CloudPuffData[] = [];

  private readonly horizonCloudMesh: THREE.InstancedMesh;
  private readonly horizonClouds: HorizonCloudData[] = [];

  private readonly moteMesh: THREE.InstancedMesh;
  private readonly motes: MoteData[] = [];

  private readonly crumbPool: ParticlePool;
  private readonly dustPool: ParticlePool;
  private readonly sparklePool: ParticlePool;
  private readonly confettiPool: ParticlePool;

  private readonly disposableGeometries: THREE.BufferGeometry[] = [];
  private readonly disposableMaterials: THREE.Material[] = [];

  // Pre-allocated scratch math objects (zero per-frame GC)
  private readonly dummy = new THREE.Object3D();
  private readonly tmpColor = new THREE.Color();
  private readonly hiddenMatrix = new THREE.Matrix4().makeScale(0, 0, 0);

  // Infinite player-centered toroidal cloud sea span & smoothed vertical anchor
  private readonly cloudSpanX = 360;
  private readonly cloudSpanZ = 360;
  private cloudBaseY = -18;
  private horizonBaseY = 0;

  constructor(
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    options: EnvironmentOptions = {},
  ) {
    this.scene = scene;
    this.root.name = 'SkyWheelEnvironment';
    const isMobile = Boolean(options.isMobile);
    const densityScale = isMobile ? 0.65 : 1;

    // Renderer tone mapping & shadow configuration
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // Warm sunlit sky fog & fallback background
    scene.background = new THREE.Color(0x88c8f7);
    scene.fog = new THREE.FogExp2(0xd2ebfc, 0.0024);

    // 1. Procedural Sky Dome (radius 420, BackSide)
    const skyGeo = new THREE.SphereGeometry(420, 32, 24);
    this.skyMaterial = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      uniforms: {
        uSunDir: { value: this.sunDir.clone() },
        uTime: { value: 0 },
      },
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMaterial);
    this.skyMesh.renderOrder = -10;
    this.skyMesh.frustumCulled = false;
    this.disposableGeometries.push(skyGeo);
    this.disposableMaterials.push(this.skyMaterial);
    this.root.add(this.skyMesh);

    // 2. Sunlit Lighting Rig
    const shadowMapSize = isMobile ? 1024 : 2048;
    this.sunLight = new THREE.DirectionalLight(0xfff1d4, 2.6);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.03;
    this.sunLight.shadow.camera.left = -28;
    this.sunLight.shadow.camera.right = 28;
    this.sunLight.shadow.camera.top = 28;
    this.sunLight.shadow.camera.bottom = -28;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 140;
    this.sunLight.position.copy(this.sunDir).multiplyScalar(54);
    this.sunLight.target.position.set(0, 0, 0);
    this.root.add(this.sunLight);
    this.root.add(this.sunLight.target);

    // Warm sky / golden bounce hemisphere light
    this.hemiLight = new THREE.HemisphereLight(0x8fd2ff, 0xffdba4, 1.05);
    this.root.add(this.hemiLight);

    // Subtle warm backlit rim fill light (non-shadow casting)
    this.rimLight = new THREE.DirectionalLight(0xffd79e, 0.55);
    this.rimLight.position.set(-24, 18, 30);
    this.root.add(this.rimLight);

    // 3. Multi-layered drifting cloud sea below the course (y = -16 to -38)
    this.cloudSeaMesh = this.createCloudSea(densityScale);
    this.root.add(this.cloudSeaMesh);

    // 4. Distant horizon cumulus ring
    this.horizonCloudMesh = this.createHorizonClouds(densityScale);
    this.updateHorizonClouds(0, { x: 0, y: 0, z: 0 });
    this.root.add(this.horizonCloudMesh);

    // 5. Subtle sunlit floating motes around the player
    this.moteMesh = this.createSunlitMotes(densityScale);
    this.root.add(this.moteMesh);

    // 6. Pooled InstancedMesh particle systems
    const crumbGeo = new THREE.DodecahedronGeometry(0.088, 0);
    const crumbMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.55,
      metalness: 0.04,
    });
    this.crumbPool = this.createParticlePool(crumbGeo, crumbMat, 160, 'crumb');

    const dustGeo = new THREE.IcosahedronGeometry(0.145, 1);
    const dustMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    this.dustPool = this.createParticlePool(dustGeo, dustMat, 140, 'dust');

    const sparkleGeo = new THREE.OctahedronGeometry(0.11, 0);
    const sparkleMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
    });
    this.sparklePool = this.createParticlePool(sparkleGeo, sparkleMat, 120, 'sparkle');

    const confettiGeo = new THREE.BoxGeometry(0.145, 0.022, 0.088);
    const confettiMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.08,
      emissive: 0x241a06,
      emissiveIntensity: 0.2,
    });
    this.confettiPool = this.createParticlePool(confettiGeo, confettiMat, 220, 'confetti');

    this.scene.add(this.root);
  }

  private createCloudSea(densityScale: number): THREE.InstancedMesh {
    const rng = createRng(19843);
    const clusterCount = Math.max(1, Math.round(72 * densityScale));
    const puffs: CloudPuffData[] = [];
    const puffColors: THREE.Color[] = [];

    const palette = [
      new THREE.Color(0xffffff),
      new THREE.Color(0xfffaf0),
      new THREE.Color(0xfff4e0),
      new THREE.Color(0xf0f7ff),
    ];

    for (let c = 0; c < clusterCount; c++) {
      // Distribute across 3 altitude layers relative to cloudBaseY (default y = -18 -> -16 to -38)
      const layer = c % 3;
      const baseRelY =
        layer === 0 ? 0.5 - rng() * 5.0 : layer === 1 ? -5.5 - rng() * 6.5 : -12.5 - rng() * 7.0;
      const cx = (rng() - 0.5) * this.cloudSpanX;
      const cz = (rng() - 0.5) * this.cloudSpanZ;
      const clusterScale = (layer === 0 ? 1.0 : layer === 1 ? 1.35 : 1.7) * (0.8 + rng() * 0.55);
      const driftX = (0.55 + rng() * 0.65) * (layer === 0 ? 1.1 : 0.72);
      const driftZ = (rng() - 0.5) * 0.22;
      const subPuffs = 4 + Math.floor(rng() * 3);
      const baseTint = palette[Math.floor(rng() * palette.length)];

      for (let p = 0; p < subPuffs; p++) {
        const isCenter = p === 0;
        const angle = (p / Math.max(1, subPuffs - 1)) * Math.PI * 2 + rng() * 0.7;
        const offsetDist = isCenter ? 0 : (3.2 + rng() * 4.4) * clusterScale;
        const px = cx + Math.cos(angle) * offsetDist;
        const pz = cz + Math.sin(angle) * offsetDist * 0.85;
        const relY = Math.max(-20, Math.min(2, baseRelY + (isCenter ? 1.1 : (rng() - 0.5) * 1.4)));

        const sx = (isCenter ? 6.6 : 4.2 + rng() * 3.4) * clusterScale;
        const sy = (isCenter ? 2.8 : 1.8 + rng() * 1.35) * clusterScale;
        const sz = (isCenter ? 5.8 : 3.8 + rng() * 3.2) * clusterScale;

        puffs.push({
          x: px,
          relY,
          z: pz,
          sx,
          sy,
          sz,
          rotY: rng() * Math.PI * 2,
          driftX,
          driftZ,
          bobPhase: rng() * Math.PI * 2,
          bobAmp: 0.22 + rng() * 0.28,
          bobSpeed: 0.35 + rng() * 0.3,
        });

        // Subtle sunlit warm highlight on higher puffs, soft cool blue tint on lower puffs
        const col = baseTint.clone();
        if (layer === 2) {
          col.lerp(new THREE.Color(0xdbeeff), 0.35);
        } else if (isCenter) {
          col.lerp(new THREE.Color(0xfff8ea), 0.3);
        }
        puffColors.push(col);
      }
    }

    this.cloudSeaPuffs.push(...puffs);

    const geo = new THREE.IcosahedronGeometry(1, 2);
    const mat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      emissive: 0x38342e,
      emissiveIntensity: 0.22,
    });
    this.disposableGeometries.push(geo);
    this.disposableMaterials.push(mat);

    const mesh = new THREE.InstancedMesh(geo, mat, puffs.length);
    mesh.frustumCulled = false;
    mesh.receiveShadow = false;
    mesh.castShadow = false;

    for (let i = 0; i < puffs.length; i++) {
      const pf = puffs[i];
      this.dummy.position.set(pf.x, this.cloudBaseY + pf.relY, pf.z);
      this.dummy.rotation.set(0, pf.rotY, 0);
      this.dummy.scale.set(pf.sx, pf.sy, pf.sz);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(i, this.dummy.matrix);
      mesh.setColorAt(i, puffColors[i]);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

    return mesh;
  }

  private createHorizonClouds(densityScale: number): THREE.InstancedMesh {
    const rng = createRng(55421);
    const clusterCount = Math.max(1, Math.round(26 * densityScale));
    const clouds: HorizonCloudData[] = [];
    const colors: THREE.Color[] = [];

    for (let c = 0; c < clusterCount; c++) {
      const baseAngle = (c / clusterCount) * Math.PI * 2 + (rng() - 0.5) * 0.16;
      const baseRadius = 185 + rng() * 95;
      const baseY = -6 + rng() * 34;
      const angularSpeed = 0.0025 + rng() * 0.003;
      const puffsInCluster = 3 + Math.floor(rng() * 3);

      for (let p = 0; p < puffsInCluster; p++) {
        const isPeak = p === 0;
        clouds.push({
          angle: baseAngle + (p - 1) * 0.032 + (rng() - 0.5) * 0.015,
          radius: baseRadius + (rng() - 0.5) * 14,
          y: baseY + (isPeak ? 6.5 : (rng() - 0.5) * 4.5),
          sx: isPeak ? 22 + rng() * 14 : 15 + rng() * 12,
          sy: isPeak ? 12 + rng() * 7 : 7 + rng() * 5,
          sz: isPeak ? 18 + rng() * 10 : 12 + rng() * 9,
          rotY: rng() * Math.PI * 2,
          angularSpeed,
        });

        const warmCol = new THREE.Color(0xfff9ee);
        if (!isPeak) {
          warmCol.lerp(new THREE.Color(0xe6f2ff), 0.25);
        }
        colors.push(warmCol);
      }
    }

    this.horizonClouds.push(...clouds);

    const geo = new THREE.IcosahedronGeometry(1, 2);
    const mat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      emissive: 0x524b42,
      emissiveIntensity: 0.28,
    });
    this.disposableGeometries.push(geo);
    this.disposableMaterials.push(mat);

    const mesh = new THREE.InstancedMesh(geo, mat, clouds.length);
    mesh.frustumCulled = false;

    for (let i = 0; i < clouds.length; i++) {
      mesh.setColorAt(i, colors[i]);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

    return mesh;
  }

  private createSunlitMotes(densityScale: number): THREE.InstancedMesh {
    const rng = createRng(88109);
    const count = Math.max(1, Math.round(90 * densityScale));

    for (let i = 0; i < count; i++) {
      this.motes.push({
        ox: (rng() - 0.5) * 38,
        oy: -2 + rng() * 16,
        oz: (rng() - 0.5) * 38,
        phase: rng() * Math.PI * 2,
        speed: 0.45 + rng() * 0.7,
        scale: 0.032 + rng() * 0.036,
      });
    }

    const geo = new THREE.OctahedronGeometry(1, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    this.disposableGeometries.push(geo);
    this.disposableMaterials.push(mat);

    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.frustumCulled = false;
    const warmGold = new THREE.Color(0xfff3c4);
    const softCream = new THREE.Color(0xffffff);
    for (let i = 0; i < count; i++) {
      const m = this.motes[i];
      this.dummy.position.set(m.ox, m.oy, m.oz);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(m.scale);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(i, this.dummy.matrix);
      mesh.setColorAt(i, i % 3 === 0 ? warmGold : softCream);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

    return mesh;
  }

  private createParticlePool(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    capacity: number,
    mode: ParticleSlot['mode'],
  ): ParticlePool {
    this.disposableGeometries.push(geometry);
    this.disposableMaterials.push(material);

    const mesh = new THREE.InstancedMesh(geometry, material, capacity);
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;

    const slots: ParticleSlot[] = [];
    const white = new THREE.Color(0xffffff);
    for (let i = 0; i < capacity; i++) {
      slots.push({
        active: false,
        age: 0,
        maxAge: 1,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        vrx: 0,
        vry: 0,
        vrz: 0,
        baseScale: 1,
        gravity: 0,
        drag: 0,
        mode,
      });
      mesh.setMatrixAt(i, this.hiddenMatrix);
      mesh.setColorAt(i, white);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

    this.root.add(mesh);

    return { mesh, slots, cursor: 0, dirty: false };
  }

  private acquireSlot(pool: ParticlePool): { slot: ParticleSlot; index: number } {
    const len = pool.slots.length;
    for (let i = 0; i < len; i++) {
      const idx = (pool.cursor + i) % len;
      if (!pool.slots[idx].active) {
        pool.cursor = (idx + 1) % len;
        return { slot: pool.slots[idx], index: idx };
      }
    }
    const idx = pool.cursor;
    pool.cursor = (pool.cursor + 1) % len;
    return { slot: pool.slots[idx], index: idx };
  }

  public spawnCheeseCrumbs(pos: Vec3, count = 10, intensity = 1): void {
    const crumbColors = [0xffd84a, 0xf7b924, 0xffe67a, 0xe89b14];
    const clampedIntensity = Math.max(0.35, intensity);

    for (let i = 0; i < count; i++) {
      const { slot, index } = this.acquireSlot(this.crumbPool);
      const angle = Math.random() * Math.PI * 2;
      const horizSpeed = (1.2 + Math.random() * 3.4) * clampedIntensity;

      slot.active = true;
      slot.age = 0;
      slot.maxAge = 0.55 + Math.random() * 0.55;
      slot.x = pos.x + (Math.random() - 0.5) * 0.35;
      slot.y = pos.y + (Math.random() - 0.3) * 0.25;
      slot.z = pos.z + (Math.random() - 0.5) * 0.35;
      slot.vx = Math.cos(angle) * horizSpeed;
      slot.vy = (2.4 + Math.random() * 3.8) * clampedIntensity;
      slot.vz = Math.sin(angle) * horizSpeed;
      slot.rx = Math.random() * Math.PI * 2;
      slot.ry = Math.random() * Math.PI * 2;
      slot.rz = Math.random() * Math.PI * 2;
      slot.vrx = (Math.random() - 0.5) * 14;
      slot.vry = (Math.random() - 0.5) * 14;
      slot.vrz = (Math.random() - 0.5) * 14;
      slot.baseScale = 0.65 + Math.random() * 0.85;
      slot.gravity = -21;
      slot.drag = 0.5;
      slot.mode = 'crumb';

      this.tmpColor.setHex(crumbColors[i % crumbColors.length]);
      this.crumbPool.mesh.setColorAt(index, this.tmpColor);
    }
    this.crumbPool.dirty = true;
    if (this.crumbPool.mesh.instanceColor) {
      this.crumbPool.mesh.instanceColor.needsUpdate = true;
    }
  }

  public spawnDustPuff(pos: Vec3, count = 10): void {
    const dustColors = [0xfbf1dc, 0xf2e2c4, 0xfff8ea, 0xe8d5b3];

    for (let i = 0; i < count; i++) {
      const { slot, index } = this.acquireSlot(this.dustPool);
      const angle = (i / Math.max(1, count)) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const speed = 1.1 + Math.random() * 2.1;

      slot.active = true;
      slot.age = 0;
      slot.maxAge = 0.42 + Math.random() * 0.32;
      slot.x = pos.x + Math.cos(angle) * 0.22;
      slot.y = pos.y + 0.08 + Math.random() * 0.12;
      slot.z = pos.z + Math.sin(angle) * 0.22;
      slot.vx = Math.cos(angle) * speed;
      slot.vy = 0.55 + Math.random() * 1.05;
      slot.vz = Math.sin(angle) * speed;
      slot.rx = Math.random() * Math.PI;
      slot.ry = Math.random() * Math.PI;
      slot.rz = Math.random() * Math.PI;
      slot.vrx = (Math.random() - 0.5) * 3.5;
      slot.vry = (Math.random() - 0.5) * 3.5;
      slot.vrz = (Math.random() - 0.5) * 3.5;
      slot.baseScale = 0.75 + Math.random() * 0.9;
      slot.gravity = 0.6;
      slot.drag = 3.2;
      slot.mode = 'dust';

      this.tmpColor.setHex(dustColors[i % dustColors.length]);
      this.dustPool.mesh.setColorAt(index, this.tmpColor);
    }
    this.dustPool.dirty = true;
    if (this.dustPool.mesh.instanceColor) {
      this.dustPool.mesh.instanceColor.needsUpdate = true;
    }
  }

  public spawnCheckpointSparkles(pos: Vec3): void {
    const sparkleColors = [0xfff8b8, 0xffdc4a, 0xffb324, 0xffffff];
    const count = 28;

    for (let i = 0; i < count; i++) {
      const { slot, index } = this.acquireSlot(this.sparklePool);
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.35;
      const ringRadius = 0.35 + Math.random() * 1.15;

      slot.active = true;
      slot.age = 0;
      slot.maxAge = 0.85 + Math.random() * 0.65;
      slot.x = pos.x + Math.cos(angle) * ringRadius;
      slot.y = pos.y + 0.15 + Math.random() * 0.85;
      slot.z = pos.z + Math.sin(angle) * ringRadius;
      slot.vx = Math.cos(angle) * (0.4 + Math.random() * 1.1);
      slot.vy = 2.6 + Math.random() * 3.2;
      slot.vz = Math.sin(angle) * (0.4 + Math.random() * 1.1);
      slot.rx = Math.random() * Math.PI;
      slot.ry = Math.random() * Math.PI;
      slot.rz = Math.random() * Math.PI;
      slot.vrx = (Math.random() - 0.5) * 8;
      slot.vry = 5 + Math.random() * 6;
      slot.vrz = (Math.random() - 0.5) * 8;
      slot.baseScale = 0.7 + Math.random() * 0.85;
      slot.gravity = -1.6;
      slot.drag = 1.1;
      slot.mode = 'sparkle';

      this.tmpColor.setHex(sparkleColors[i % sparkleColors.length]);
      this.sparklePool.mesh.setColorAt(index, this.tmpColor);
    }
    this.sparklePool.dirty = true;
    if (this.sparklePool.mesh.instanceColor) {
      this.sparklePool.mesh.instanceColor.needsUpdate = true;
    }
  }

  public spawnVictoryConfetti(pos: Vec3): void {
    const confettiColors = [
      0xffd43b, // cheese-gold
      0x34a2f7, // sky-blue
      0xf24b3d, // coral-red
      0x4cd97b, // festive mint
      0xfff6e5, // warm cream
      0xc46df7, // cheerful violet
    ];
    const count = 78;

    for (let i = 0; i < count; i++) {
      const { slot, index } = this.acquireSlot(this.confettiPool);
      const angle = Math.random() * Math.PI * 2;
      const spread = 1.6 + Math.random() * 5.2;

      slot.active = true;
      slot.age = 0;
      slot.maxAge = 2.2 + Math.random() * 1.4;
      slot.x = pos.x + (Math.random() - 0.5) * 1.6;
      slot.y = pos.y + 0.6 + Math.random() * 1.4;
      slot.z = pos.z + (Math.random() - 0.5) * 1.6;
      slot.vx = Math.cos(angle) * spread;
      slot.vy = 5.5 + Math.random() * 6.5;
      slot.vz = Math.sin(angle) * spread;
      slot.rx = Math.random() * Math.PI * 2;
      slot.ry = Math.random() * Math.PI * 2;
      slot.rz = Math.random() * Math.PI * 2;
      slot.vrx = (Math.random() - 0.5) * 12;
      slot.vry = (Math.random() - 0.5) * 12;
      slot.vrz = (Math.random() - 0.5) * 12;
      slot.baseScale = 0.85 + Math.random() * 0.75;
      slot.gravity = -6.8;
      slot.drag = 1.65;
      slot.mode = 'confetti';

      this.tmpColor.setHex(confettiColors[i % confettiColors.length]);
      this.confettiPool.mesh.setColorAt(index, this.tmpColor);
    }
    this.confettiPool.dirty = true;
    if (this.confettiPool.mesh.instanceColor) {
      this.confettiPool.mesh.instanceColor.needsUpdate = true;
    }
  }

  private updatePool(pool: ParticlePool, dt: number, elapsed: number): void {
    let anyChanged = pool.dirty;
    pool.dirty = false;

    for (let i = 0; i < pool.slots.length; i++) {
      const p = pool.slots[i];
      if (!p.active) continue;

      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        pool.mesh.setMatrixAt(i, this.hiddenMatrix);
        anyChanged = true;
        continue;
      }

      const lifeT = p.age / p.maxAge;
      const damp = Math.exp(-p.drag * dt);
      p.vx *= damp;
      p.vz *= damp;
      p.vy += p.gravity * dt;
      if (p.mode === 'confetti') {
        // Gentle lateral flutter as confetti falls
        p.vx += Math.sin(elapsed * 5.0 + i * 1.7) * 1.4 * dt;
        p.vz += Math.cos(elapsed * 4.2 + i * 2.3) * 1.4 * dt;
        if (p.vy < -2.6) p.vy = -2.6;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      p.rx += p.vrx * dt;
      p.ry += p.vry * dt;
      p.rz += p.vrz * dt;

      let s = p.baseScale;
      if (p.mode === 'crumb') {
        s *= lifeT < 0.7 ? 1.0 : Math.max(0, (1 - lifeT) / 0.3);
      } else if (p.mode === 'dust') {
        const grow = Math.min(1, lifeT * 4.5);
        const fade = Math.max(0, 1 - lifeT);
        s *= (0.45 + grow * 0.95) * fade;
      } else if (p.mode === 'sparkle') {
        const twinkle = 0.65 + 0.35 * Math.sin(elapsed * 18 + i * 2.1);
        const env = Math.sin(lifeT * Math.PI);
        s *= env * twinkle;
      } else {
        // confetti
        s *= lifeT < 0.78 ? 1.0 : Math.max(0, (1 - lifeT) / 0.22);
      }

      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(p.rx, p.ry, p.rz);
      this.dummy.scale.setScalar(Math.max(0.0001, s));
      this.dummy.updateMatrix();
      pool.mesh.setMatrixAt(i, this.dummy.matrix);
      anyChanged = true;
    }

    if (anyChanged) {
      pool.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private updateHorizonClouds(elapsed: number, center: Vec3): void {
    for (let i = 0; i < this.horizonClouds.length; i++) {
      const c = this.horizonClouds[i];
      const a = c.angle + elapsed * c.angularSpeed;
      const px = center.x + Math.cos(a) * c.radius;
      const pz = center.z + Math.sin(a) * c.radius;
      const py = this.horizonBaseY + c.y + Math.sin(elapsed * 0.25 + i) * 0.6;

      this.dummy.position.set(px, py, pz);
      this.dummy.rotation.set(0, c.rotY - a * 0.2, 0);
      this.dummy.scale.set(c.sx, c.sy, c.sz);
      this.dummy.updateMatrix();
      this.horizonCloudMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.horizonCloudMesh.instanceMatrix.needsUpdate = true;
  }

  public update(dt: number, elapsed: number, playerPos: Vec3): void {
    const safeDt = Math.min(Math.max(dt, 0), 0.05);

    // Smoothly track player altitude for endless cloud sea & horizon (snap on large teleports)
    const targetCloudBaseY = playerPos.y - 18;
    const targetHorizonBaseY = playerPos.y;
    if (Math.abs(targetCloudBaseY - this.cloudBaseY) > 14) {
      this.cloudBaseY = targetCloudBaseY;
      this.horizonBaseY = targetHorizonBaseY;
    } else {
      const followT = 1 - Math.exp(-safeDt * 2.4);
      this.cloudBaseY += (targetCloudBaseY - this.cloudBaseY) * followT;
      this.horizonBaseY += (targetHorizonBaseY - this.horizonBaseY) * followT;
    }

    // 1. Keep sky dome centered on player & animate cirrus drift
    this.skyMesh.position.set(playerPos.x, this.horizonBaseY, playerPos.z);
    this.skyMaterial.uniforms.uTime.value = elapsed;

    // 2. Follow playerPos with primary sun shadow frustum (razor sharp shadows across full course)
    this.sunLight.target.position.set(playerPos.x, playerPos.y, playerPos.z);
    this.sunLight.position
      .set(playerPos.x, playerPos.y, playerPos.z)
      .addScaledVector(this.sunDir, 54);
    this.sunLight.target.updateMatrixWorld();

    // 3. Drift multi-layered cloud sea with infinite player-centered toroidal wrap
    for (let i = 0; i < this.cloudSeaPuffs.length; i++) {
      const pf = this.cloudSeaPuffs[i];
      pf.x = wrapAround(pf.x + pf.driftX * safeDt, playerPos.x, this.cloudSpanX);
      pf.z = wrapAround(pf.z + pf.driftZ * safeDt, playerPos.z, this.cloudSpanZ);

      const bobY = this.cloudBaseY + pf.relY + Math.sin(elapsed * pf.bobSpeed + pf.bobPhase) * pf.bobAmp;
      this.dummy.position.set(pf.x, bobY, pf.z);
      this.dummy.rotation.set(0, pf.rotY, 0);
      this.dummy.scale.set(pf.sx, pf.sy, pf.sz);
      this.dummy.updateMatrix();
      this.cloudSeaMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.cloudSeaMesh.instanceMatrix.needsUpdate = true;

    // 4. Slowly drift distant horizon clouds anchored 1:1 to player XZ & altitude
    this.updateHorizonClouds(elapsed, playerPos);

    // 5. Drift sunlit floating motes around the player
    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i];
      const wx = playerPos.x + ((((m.ox + elapsed * 0.45 - playerPos.x) % 38) + 57) % 38 - 19);
      const wz = playerPos.z + ((((m.oz + elapsed * 0.25 - playerPos.z) % 38) + 57) % 38 - 19);
      const wy = playerPos.y + m.oy + Math.sin(elapsed * m.speed + m.phase) * 0.65;
      const pulse = m.scale * (0.65 + 0.35 * Math.sin(elapsed * 2.2 + m.phase));

      this.dummy.position.set(wx, wy, wz);
      this.dummy.rotation.set(elapsed * 0.8 + m.phase, elapsed * 1.1, 0);
      this.dummy.scale.setScalar(pulse);
      this.dummy.updateMatrix();
      this.moteMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.moteMesh.instanceMatrix.needsUpdate = true;

    // 6. Step pooled particle systems
    this.updatePool(this.crumbPool, safeDt, elapsed);
    this.updatePool(this.dustPool, safeDt, elapsed);
    this.updatePool(this.sparklePool, safeDt, elapsed);
    this.updatePool(this.confettiPool, safeDt, elapsed);
  }

  public dispose(): void {
    this.scene.remove(this.root);
    for (const geo of this.disposableGeometries) {
      geo.dispose();
    }
    for (const mat of this.disposableMaterials) {
      mat.dispose();
    }
    this.disposableGeometries.length = 0;
    this.disposableMaterials.length = 0;
  }
}
