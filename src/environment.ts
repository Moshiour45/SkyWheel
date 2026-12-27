import * as THREE from 'three';
import type { SkyBiomeInfo, Vec3, WeatherEventKind } from './types';

export const SKY_BIOMES: readonly SkyBiomeInfo[] = [
  { id: 'morning', name: 'Sunlit Morning', minDistance: 0 },
  { id: 'sunset', name: 'Golden Sunset', minDistance: 250 },
  { id: 'twilight', name: 'Cotton-Candy Twilight', minDistance: 600 },
  { id: 'aurora', name: 'Starry Aurora', minDistance: 1000 },
];

export function getSkyBiomeForDistance(distanceMeters: number): SkyBiomeInfo {
  const d = Number.isFinite(distanceMeters) ? distanceMeters : 0;
  let active = SKY_BIOMES[0];
  for (let i = 1; i < SKY_BIOMES.length; i++) {
    if (d >= SKY_BIOMES[i].minDistance) {
      active = SKY_BIOMES[i];
    }
  }
  return active;
}

interface BiomeVisualPreset {
  zenith: THREE.Color;
  midSky: THREE.Color;
  horizon: THREE.Color;
  nadir: THREE.Color;
  sunColor: THREE.Color;
  starStrength: number;
  auroraStrength: number;
  fogColor: THREE.Color;
  bgColor: THREE.Color;
  sunLightColor: THREE.Color;
  sunLightIntensity: number;
  hemiSkyColor: THREE.Color;
  hemiGroundColor: THREE.Color;
  hemiIntensity: number;
  rimLightColor: THREE.Color;
  rimIntensity: number;
  cloudEmissive: THREE.Color;
  horizonCloudEmissive: THREE.Color;
  moteColor: THREE.Color;
  moteOpacity: number;
  moteScaleMul: number;
  fireflyFactor: number;
}

const BIOME_PRESETS: readonly BiomeVisualPreset[] = [
  // 0: morning (Sunlit Morning)
  {
    zenith: new THREE.Color(0.11, 0.45, 0.85),
    midSky: new THREE.Color(0.36, 0.72, 0.98),
    horizon: new THREE.Color(1.0, 0.94, 0.82),
    nadir: new THREE.Color(0.76, 0.89, 0.98),
    sunColor: new THREE.Color(1.0, 0.92, 0.7),
    starStrength: 0.0,
    auroraStrength: 0.0,
    fogColor: new THREE.Color(0xd2ebfc),
    bgColor: new THREE.Color(0x88c8f7),
    sunLightColor: new THREE.Color(0xfff1d4),
    sunLightIntensity: 2.6,
    hemiSkyColor: new THREE.Color(0x8fd2ff),
    hemiGroundColor: new THREE.Color(0xffdba4),
    hemiIntensity: 1.05,
    rimLightColor: new THREE.Color(0xffd79e),
    rimIntensity: 0.55,
    cloudEmissive: new THREE.Color(0x38342e),
    horizonCloudEmissive: new THREE.Color(0x524b42),
    moteColor: new THREE.Color(0xffffff),
    moteOpacity: 0.62,
    moteScaleMul: 1.0,
    fireflyFactor: 0.0,
  },
  // 1: sunset (Golden Sunset)
  {
    zenith: new THREE.Color(0.2, 0.22, 0.54),
    midSky: new THREE.Color(0.84, 0.44, 0.48),
    horizon: new THREE.Color(1.0, 0.72, 0.42),
    nadir: new THREE.Color(0.88, 0.64, 0.56),
    sunColor: new THREE.Color(1.0, 0.68, 0.34),
    starStrength: 0.14,
    auroraStrength: 0.0,
    fogColor: new THREE.Color(0xf7c39a),
    bgColor: new THREE.Color(0xe38b72),
    sunLightColor: new THREE.Color(0xffbe7a),
    sunLightIntensity: 2.35,
    hemiSkyColor: new THREE.Color(0xffb49a),
    hemiGroundColor: new THREE.Color(0xffc988),
    hemiIntensity: 0.98,
    rimLightColor: new THREE.Color(0xff9a62),
    rimIntensity: 0.78,
    cloudEmissive: new THREE.Color(0x5c3626),
    horizonCloudEmissive: new THREE.Color(0x7a4630),
    moteColor: new THREE.Color(0xffe090),
    moteOpacity: 0.72,
    moteScaleMul: 1.12,
    fireflyFactor: 0.22,
  },
  // 2: twilight (Cotton-Candy Twilight)
  {
    zenith: new THREE.Color(0.11, 0.11, 0.34),
    midSky: new THREE.Color(0.48, 0.28, 0.62),
    horizon: new THREE.Color(0.98, 0.62, 0.78),
    nadir: new THREE.Color(0.58, 0.46, 0.72),
    sunColor: new THREE.Color(1.0, 0.78, 0.88),
    starStrength: 0.74,
    auroraStrength: 0.16,
    fogColor: new THREE.Color(0xc8a4d8),
    bgColor: new THREE.Color(0x7a5496),
    sunLightColor: new THREE.Color(0xffd2e6),
    sunLightIntensity: 1.9,
    hemiSkyColor: new THREE.Color(0xc49eff),
    hemiGroundColor: new THREE.Color(0xffb6cc),
    hemiIntensity: 0.96,
    rimLightColor: new THREE.Color(0x9be2ff),
    rimIntensity: 0.85,
    cloudEmissive: new THREE.Color(0x3e2a54),
    horizonCloudEmissive: new THREE.Color(0x573a6e),
    moteColor: new THREE.Color(0xffe878),
    moteOpacity: 0.9,
    moteScaleMul: 1.48,
    fireflyFactor: 0.88,
  },
  // 3: aurora (Starry Aurora)
  {
    zenith: new THREE.Color(0.03, 0.06, 0.18),
    midSky: new THREE.Color(0.08, 0.19, 0.36),
    horizon: new THREE.Color(0.24, 0.56, 0.62),
    nadir: new THREE.Color(0.12, 0.24, 0.38),
    sunColor: new THREE.Color(0.74, 0.96, 1.0),
    starStrength: 1.0,
    auroraStrength: 1.0,
    fogColor: new THREE.Color(0x36647a),
    bgColor: new THREE.Color(0x162d48),
    sunLightColor: new THREE.Color(0xc8f4ff),
    sunLightIntensity: 1.78,
    hemiSkyColor: new THREE.Color(0x68e4c8),
    hemiGroundColor: new THREE.Color(0x9a88d8),
    hemiIntensity: 0.98,
    rimLightColor: new THREE.Color(0x66ffc8),
    rimIntensity: 0.95,
    cloudEmissive: new THREE.Color(0x1b3a4a),
    horizonCloudEmissive: new THREE.Color(0x244d5e),
    moteColor: new THREE.Color(0xfff07a),
    moteOpacity: 0.96,
    moteScaleMul: 1.65,
    fireflyFactor: 1.0,
  },
];

function smoothstep01(t: number): number {
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  return c * c * (3 - 2 * c);
}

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

interface WindRibbonData {
  ox: number;
  oy: number;
  oz: number;
  length: number;
  thickness: number;
  speedMul: number;
  phase: number;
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
  uniform vec3 uZenith;
  uniform vec3 uMidSky;
  uniform vec3 uHorizon;
  uniform vec3 uNadir;
  uniform vec3 uSunColor;
  uniform float uStarStrength;
  uniform float uAuroraStrength;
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

  vec3 starLayer(vec2 uv, float scale, float threshold, float timeOffset) {
    vec2 grid = uv * scale;
    vec2 cell = floor(grid);
    vec2 local = fract(grid);

    float h1 = hash(cell);
    if (h1 < threshold) return vec3(0.0);

    float h2 = hash(cell + vec2(19.37, 41.13));
    float h3 = hash(cell + vec2(73.11, 13.79));
    vec2 pos = vec2(0.2 + 0.6 * h2, 0.2 + 0.6 * h3);
    float dist = length(local - pos);
    float core = smoothstep(0.095, 0.012, dist);
    float twinkle = 0.55 + 0.45 * sin(uTime * (2.2 + h3 * 4.2) + h2 * 42.0 + timeOffset);
    float brightness = (0.55 + 0.45 * ((h1 - threshold) / (1.0 - threshold))) * twinkle;
    vec3 tint = mix(vec3(0.82, 0.91, 1.0), vec3(1.0, 0.95, 0.82), h2);
    return tint * core * brightness;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float y = dir.y;

    vec3 col;
    if (y >= 0.0) {
      float tHorizon = pow(1.0 - clamp(y, 0.0, 1.0), 3.2);
      float tZenith = smoothstep(0.08, 0.78, y);
      col = mix(uMidSky, uZenith, tZenith);
      col = mix(col, uHorizon, tHorizon);
    } else {
      float tDown = smoothstep(0.0, 0.42, -y);
      col = mix(uHorizon, uNadir, tDown);
    }

    // Subtle high-altitude wispy cirrus streaks above horizon
    if (y > 0.04) {
      vec2 skyUv = dir.xz / (y + 0.22) * 1.45 + vec2(uTime * 0.008, uTime * 0.004);
      float wisp = fbm(skyUv * vec2(1.1, 2.2));
      float wispMask = smoothstep(0.56, 0.84, wisp) * smoothstep(0.04, 0.28, y) * smoothstep(0.88, 0.22, y);
      vec3 wispTint = mix(uHorizon, vec3(1.0, 0.98, 0.94), 0.58);
      col = mix(col, wispTint, wispMask * (0.26 - 0.14 * uAuroraStrength));
    }

    // Twinkling stars in twilight & aurora biomes
    if (uStarStrength > 0.001 && y > 0.02) {
      vec2 starUv = dir.xz / (y + 0.36);
      float elevMask = smoothstep(0.03, 0.28, y);
      vec3 stars =
        starLayer(starUv, 24.0, 0.88, 0.0) * 1.15 +
        starLayer(starUv + vec2(4.7, -2.3), 46.0, 0.91, 1.9) * 0.85;
      col += stars * elevMask * uStarStrength;
    }

    // Shimmering green-violet aurora ribbons overhead at 1000m+
    if (uAuroraStrength > 0.001 && y > 0.06) {
      vec2 aUv = dir.xz / (y + 0.30);
      float warp1 = fbm(aUv * 0.85 + vec2(uTime * 0.07, -uTime * 0.045));
      float wave1 = sin(aUv.x * 1.85 + uTime * 0.36 + warp1 * 2.8);
      float ribbon1 = exp(-abs(aUv.y * 1.25 + wave1 * 0.55 - 0.22) * 3.8);

      float warp2 = fbm(aUv * 1.12 - vec2(uTime * 0.055, uTime * 0.06));
      float wave2 = cos(aUv.x * 1.35 - uTime * 0.28 + warp2 * 2.5);
      float ribbon2 = exp(-abs(aUv.y * 1.05 + wave2 * 0.62 + 0.42) * 3.5);

      float shimmer = 0.62 + 0.38 * sin(aUv.x * 7.2 + uTime * 1.35 + wave1 * 2.2);
      float auroraMask = smoothstep(0.08, 0.34, y) * smoothstep(0.96, 0.42, y);
      float band = (ribbon1 * 0.9 + ribbon2 * 0.72) * shimmer * auroraMask;

      float colorMix = clamp(ribbon2 * 0.65 + smoothstep(0.24, 0.74, y) * 0.6, 0.0, 1.0);
      vec3 emerald = vec3(0.14, 0.98, 0.66);
      vec3 violet = vec3(0.66, 0.32, 0.98);
      vec3 auroraCol = mix(emerald, violet, colorMix);
      col += auroraCol * band * uAuroraStrength * 0.76;
    }

    // Sun / moon scattering glow + crisp glowing disc
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float sunFade = 1.0 - uAuroraStrength * 0.38;
    float wideHalo = pow(sunDot, 5.0) * 0.28 * sunFade;
    float tightHalo = pow(sunDot, 48.0) * 0.65 * sunFade;
    float sunDisc = smoothstep(0.9968, 0.9986, sunDot);

    col += uSunColor * wideHalo;
    col += mix(uSunColor, vec3(1.0), 0.45) * tightHalo;
    col = mix(col, mix(uSunColor, vec3(1.0), 0.68) * 1.32, sunDisc);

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
  private readonly sceneBgColor: THREE.Color;
  private readonly sceneFog: THREE.FogExp2;

  private readonly cloudSeaMesh: THREE.InstancedMesh;
  private readonly cloudSeaMaterial: THREE.MeshLambertMaterial;
  private readonly cloudSeaPuffs: CloudPuffData[] = [];

  private readonly horizonCloudMesh: THREE.InstancedMesh;
  private readonly horizonCloudMaterial: THREE.MeshLambertMaterial;
  private readonly horizonClouds: HorizonCloudData[] = [];

  private readonly moteMesh: THREE.InstancedMesh;
  private readonly moteMaterial: THREE.MeshBasicMaterial;
  private readonly motes: MoteData[] = [];
  private fireflyFactor = 0;
  private moteScaleMul = 1;
  private readonly baseBiomeMoteColor = new THREE.Color(0xffffff);
  private baseBiomeMoteOpacity = 0.62;
  private readonly cheeseRainGoldColor = new THREE.Color(0xffc933);

  private readonly windRibbonMesh: THREE.InstancedMesh;
  private readonly windRibbonMaterial: THREE.MeshBasicMaterial;
  private readonly windRibbons: WindRibbonData[] = [];
  private weatherKind: WeatherEventKind = 'none';
  private windStrength = 0;
  private windRibbonBlend = 0;
  private cheeseRainBlend = 0;
  private cheeseRainFallY = 0;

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
    const morning = BIOME_PRESETS[0];
    this.sceneBgColor = morning.bgColor.clone();
    this.sceneFog = new THREE.FogExp2(morning.fogColor.getHex(), 0.0024);
    scene.background = this.sceneBgColor;
    scene.fog = this.sceneFog;

    // 1. Procedural Sky Dome (radius 420, BackSide)
    const skyGeo = new THREE.SphereGeometry(420, 32, 24);
    this.skyMaterial = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      uniforms: {
        uSunDir: { value: this.sunDir.clone() },
        uTime: { value: 0 },
        uZenith: { value: morning.zenith.clone() },
        uMidSky: { value: morning.midSky.clone() },
        uHorizon: { value: morning.horizon.clone() },
        uNadir: { value: morning.nadir.clone() },
        uSunColor: { value: morning.sunColor.clone() },
        uStarStrength: { value: morning.starStrength },
        uAuroraStrength: { value: morning.auroraStrength },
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
    this.cloudSeaMaterial = this.cloudSeaMesh.material as THREE.MeshLambertMaterial;
    this.root.add(this.cloudSeaMesh);

    // 4. Distant horizon cumulus ring
    this.horizonCloudMesh = this.createHorizonClouds(densityScale);
    this.horizonCloudMaterial = this.horizonCloudMesh.material as THREE.MeshLambertMaterial;
    this.updateHorizonClouds(0, { x: 0, y: 0, z: 0 });
    this.root.add(this.horizonCloudMesh);

    // 5. Subtle sunlit floating motes around the player (transition into fireflies in twilight/aurora)
    this.moteMesh = this.createSunlitMotes(densityScale);
    this.moteMaterial = this.moteMesh.material as THREE.MeshBasicMaterial;
    this.root.add(this.moteMesh);

    // 5b. Pooled translucent white Wind Ribbons for crosswind gusts
    this.windRibbonMesh = this.createWindRibbons();
    this.windRibbonMaterial = this.windRibbonMesh.material as THREE.MeshBasicMaterial;
    this.root.add(this.windRibbonMesh);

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
    this.sparklePool = this.createParticlePool(sparkleGeo, sparkleMat, 180, 'sparkle');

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

  private createWindRibbons(): THREE.InstancedMesh {
    const rng = createRng(41927);
    const count = 36;

    for (let i = 0; i < count; i++) {
      this.windRibbons.push({
        ox: (rng() - 0.5) * 40,
        oy: -1.2 + rng() * 11.5,
        oz: -22 + rng() * 34,
        length: 2.2 + rng() * 2.8,
        thickness: 0.72 + rng() * 0.68,
        speedMul: 0.78 + rng() * 0.62,
        phase: rng() * Math.PI * 2,
      });
    }

    const geo = new THREE.BoxGeometry(1.0, 0.032, 0.062);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.disposableGeometries.push(geo);
    this.disposableMaterials.push(mat);

    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.frustumCulled = false;
    mesh.visible = false;

    const crispWhite = new THREE.Color(0xffffff);
    const coolSkyTint = new THREE.Color(0xe6f7ff);
    for (let i = 0; i < count; i++) {
      mesh.setMatrixAt(i, this.hiddenMatrix);
      mesh.setColorAt(i, i % 3 === 0 ? coolSkyTint : crispWhite);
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

  public setBiomeProgress(distanceMeters: number): SkyBiomeInfo {
    const d = Math.max(0, Number.isFinite(distanceMeters) ? distanceMeters : 0);

    let fromIdx = 0;
    let toIdx = 0;
    let t = 0;

    if (d < 180) {
      fromIdx = 0;
      toIdx = 0;
      t = 0;
    } else if (d < 310) {
      fromIdx = 0;
      toIdx = 1;
      t = smoothstep01((d - 180) / 130);
    } else if (d < 520) {
      fromIdx = 1;
      toIdx = 1;
      t = 0;
    } else if (d < 680) {
      fromIdx = 1;
      toIdx = 2;
      t = smoothstep01((d - 520) / 160);
    } else if (d < 900) {
      fromIdx = 2;
      toIdx = 2;
      t = 0;
    } else if (d < 1080) {
      fromIdx = 2;
      toIdx = 3;
      t = smoothstep01((d - 900) / 180);
    } else {
      fromIdx = 3;
      toIdx = 3;
      t = 0;
    }

    const a = BIOME_PRESETS[fromIdx];
    const b = BIOME_PRESETS[toIdx];
    const uniforms = this.skyMaterial.uniforms;

    (uniforms.uZenith.value as THREE.Color).lerpColors(a.zenith, b.zenith, t);
    (uniforms.uMidSky.value as THREE.Color).lerpColors(a.midSky, b.midSky, t);
    (uniforms.uHorizon.value as THREE.Color).lerpColors(a.horizon, b.horizon, t);
    (uniforms.uNadir.value as THREE.Color).lerpColors(a.nadir, b.nadir, t);
    (uniforms.uSunColor.value as THREE.Color).lerpColors(a.sunColor, b.sunColor, t);
    uniforms.uStarStrength.value = a.starStrength + (b.starStrength - a.starStrength) * t;
    uniforms.uAuroraStrength.value = a.auroraStrength + (b.auroraStrength - a.auroraStrength) * t;

    this.sceneFog.color.lerpColors(a.fogColor, b.fogColor, t);
    this.sceneBgColor.lerpColors(a.bgColor, b.bgColor, t);

    this.sunLight.color.lerpColors(a.sunLightColor, b.sunLightColor, t);
    this.sunLight.intensity =
      a.sunLightIntensity + (b.sunLightIntensity - a.sunLightIntensity) * t;

    this.hemiLight.color.lerpColors(a.hemiSkyColor, b.hemiSkyColor, t);
    this.hemiLight.groundColor.lerpColors(a.hemiGroundColor, b.hemiGroundColor, t);
    this.hemiLight.intensity = a.hemiIntensity + (b.hemiIntensity - a.hemiIntensity) * t;

    this.rimLight.color.lerpColors(a.rimLightColor, b.rimLightColor, t);
    this.rimLight.intensity = a.rimIntensity + (b.rimIntensity - a.rimIntensity) * t;

    this.cloudSeaMaterial.emissive.lerpColors(a.cloudEmissive, b.cloudEmissive, t);
    this.horizonCloudMaterial.emissive.lerpColors(
      a.horizonCloudEmissive,
      b.horizonCloudEmissive,
      t,
    );

    this.baseBiomeMoteColor.lerpColors(a.moteColor, b.moteColor, t);
    this.baseBiomeMoteOpacity = a.moteOpacity + (b.moteOpacity - a.moteOpacity) * t;
    this.moteMaterial.color.lerpColors(
      this.baseBiomeMoteColor,
      this.cheeseRainGoldColor,
      this.cheeseRainBlend,
    );
    this.moteMaterial.opacity = Math.min(
      1,
      this.baseBiomeMoteOpacity + this.cheeseRainBlend * 0.28,
    );
    this.moteScaleMul = a.moteScaleMul + (b.moteScaleMul - a.moteScaleMul) * t;
    this.fireflyFactor = a.fireflyFactor + (b.fireflyFactor - a.fireflyFactor) * t;

    return getSkyBiomeForDistance(d);
  }

  public setWeather(kind: WeatherEventKind, windStrength: number): void {
    this.weatherKind = kind;
    this.windStrength = Number.isFinite(windStrength) ? windStrength : 0;
  }

  public spawnHoopFireworks(pos: Vec3): void {
    const fireworkColors = [
      0xff3b6b, // magenta-coral
      0xffd93d, // sunlit gold
      0x38e8ff, // bright cyan
      0x6bff8b, // festive mint
      0xc76bff, // electric violet
      0xff8c2b, // tangerine
    ];

    // Radial glowing firework ring burst in sparklePool
    const ringCount = 26;
    for (let i = 0; i < ringCount; i++) {
      const { slot, index } = this.acquireSlot(this.sparklePool);
      const angle = (i / ringCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.14;
      const radialSpeed = 4.4 + Math.random() * 2.6;
      const elev = (Math.random() - 0.25) * 2.6;

      slot.active = true;
      slot.age = 0;
      slot.maxAge = 0.72 + Math.random() * 0.45;
      slot.x = pos.x + Math.cos(angle) * 0.45;
      slot.y = pos.y + Math.sin(angle) * 0.45;
      slot.z = pos.z + (Math.random() - 0.5) * 0.35;
      slot.vx = Math.cos(angle) * radialSpeed;
      slot.vy = Math.sin(angle) * radialSpeed * 0.85 + 1.4 + elev * 0.4;
      slot.vz = (Math.random() - 0.5) * 2.6;
      slot.rx = Math.random() * Math.PI;
      slot.ry = Math.random() * Math.PI;
      slot.rz = Math.random() * Math.PI;
      slot.vrx = (Math.random() - 0.5) * 12;
      slot.vry = (Math.random() - 0.5) * 12;
      slot.vrz = (Math.random() - 0.5) * 12;
      slot.baseScale = 0.85 + Math.random() * 0.75;
      slot.gravity = -3.4;
      slot.drag = 2.3;
      slot.mode = 'sparkle';

      this.tmpColor.setHex(fireworkColors[i % fireworkColors.length]);
      this.sparklePool.mesh.setColorAt(index, this.tmpColor);
    }
    this.sparklePool.dirty = true;
    if (this.sparklePool.mesh.instanceColor) {
      this.sparklePool.mesh.instanceColor.needsUpdate = true;
    }

    // Companion festive confetti burst from hoop center
    const confettiCount = 16;
    for (let i = 0; i < confettiCount; i++) {
      const { slot, index } = this.acquireSlot(this.confettiPool);
      const angle = (i / confettiCount) * Math.PI * 2 + Math.random() * 0.25;
      const speed = 2.6 + Math.random() * 3.4;

      slot.active = true;
      slot.age = 0;
      slot.maxAge = 1.15 + Math.random() * 0.65;
      slot.x = pos.x + (Math.random() - 0.5) * 0.4;
      slot.y = pos.y + (Math.random() - 0.5) * 0.4;
      slot.z = pos.z + (Math.random() - 0.5) * 0.4;
      slot.vx = Math.cos(angle) * speed;
      slot.vy = 2.4 + Math.random() * 3.4;
      slot.vz = Math.sin(angle) * speed;
      slot.rx = Math.random() * Math.PI * 2;
      slot.ry = Math.random() * Math.PI * 2;
      slot.rz = Math.random() * Math.PI * 2;
      slot.vrx = (Math.random() - 0.5) * 14;
      slot.vry = (Math.random() - 0.5) * 14;
      slot.vrz = (Math.random() - 0.5) * 14;
      slot.baseScale = 0.75 + Math.random() * 0.55;
      slot.gravity = -6.2;
      slot.drag = 1.8;
      slot.mode = 'confetti';

      this.tmpColor.setHex(fireworkColors[(i + 2) % fireworkColors.length]);
      this.confettiPool.mesh.setColorAt(index, this.tmpColor);
    }
    this.confettiPool.dirty = true;
    if (this.confettiPool.mesh.instanceColor) {
      this.confettiPool.mesh.instanceColor.needsUpdate = true;
    }
  }

  public spawnTrickBurst(pos: Vec3): void {
    const trickColors = [0x38f2ff, 0x8ef9ff, 0xffdf4a, 0xffb824, 0xffffff];
    const count = 28;

    for (let i = 0; i < count; i++) {
      const { slot, index } = this.acquireSlot(this.sparklePool);
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
      const speed = 2.8 + Math.random() * 2.9;

      slot.active = true;
      slot.age = 0;
      slot.maxAge = 0.48 + Math.random() * 0.34;
      slot.x = pos.x + Math.cos(angle) * 0.28;
      slot.y = pos.y + 0.15 + Math.random() * 0.35;
      slot.z = pos.z + Math.sin(angle) * 0.28;
      slot.vx = Math.cos(angle) * speed;
      slot.vy = 1.6 + Math.random() * 2.8;
      slot.vz = Math.sin(angle) * speed;
      slot.rx = Math.random() * Math.PI;
      slot.ry = Math.random() * Math.PI;
      slot.rz = Math.random() * Math.PI;
      slot.vrx = (Math.random() - 0.5) * 14;
      slot.vry = 8 + Math.random() * 8;
      slot.vrz = (Math.random() - 0.5) * 14;
      slot.baseScale = 0.72 + Math.random() * 0.72;
      slot.gravity = -2.4;
      slot.drag = 2.2;
      slot.mode = 'sparkle';

      this.tmpColor.setHex(trickColors[i % trickColors.length]);
      this.sparklePool.mesh.setColorAt(index, this.tmpColor);
    }
    this.sparklePool.dirty = true;
    if (this.sparklePool.mesh.instanceColor) {
      this.sparklePool.mesh.instanceColor.needsUpdate = true;
    }
  }

  public spawnFeverTrail(pos: Vec3): void {
    const feverColors = [0xffe866, 0xffc82e, 0xfff8cc, 0xffa61f];
    const count = Math.random() < 0.5 ? 2 : 3;

    for (let i = 0; i < count; i++) {
      const { slot, index } = this.acquireSlot(this.sparklePool);
      const angle = Math.random() * Math.PI * 2;
      const spread = 0.16 + Math.random() * 0.28;

      slot.active = true;
      slot.age = 0;
      slot.maxAge = 0.34 + Math.random() * 0.24;
      slot.x = pos.x + Math.cos(angle) * spread;
      slot.y = pos.y + (Math.random() - 0.3) * 0.34;
      slot.z = pos.z + Math.sin(angle) * spread;
      slot.vx = Math.cos(angle) * (0.25 + Math.random() * 0.65);
      slot.vy = 0.55 + Math.random() * 1.15;
      slot.vz = Math.sin(angle) * (0.25 + Math.random() * 0.65);
      slot.rx = Math.random() * Math.PI;
      slot.ry = Math.random() * Math.PI;
      slot.rz = Math.random() * Math.PI;
      slot.vrx = (Math.random() - 0.5) * 10;
      slot.vry = 6 + Math.random() * 6;
      slot.vrz = (Math.random() - 0.5) * 10;
      slot.baseScale = 0.55 + Math.random() * 0.65;
      slot.gravity = 0.4;
      slot.drag = 1.6;
      slot.mode = 'sparkle';

      this.tmpColor.setHex(feverColors[Math.floor(Math.random() * feverColors.length)]);
      this.sparklePool.mesh.setColorAt(index, this.tmpColor);
    }
    this.sparklePool.dirty = true;
    if (this.sparklePool.mesh.instanceColor) {
      this.sparklePool.mesh.instanceColor.needsUpdate = true;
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

    // 5. Drift sunlit floating motes (fireflies in twilight/aurora, golden-amber shimmer during cheeseRain)
    const cheeseRainTarget = this.weatherKind === 'cheeseRain' ? 1 : 0;
    const weatherFade = 1 - Math.exp(-safeDt * 4.5);
    this.cheeseRainBlend += (cheeseRainTarget - this.cheeseRainBlend) * weatherFade;
    if (this.cheeseRainBlend < 0.002 && cheeseRainTarget === 0) {
      this.cheeseRainBlend = 0;
    }
    if (this.cheeseRainBlend > 0.001) {
      this.cheeseRainFallY += safeDt * 4.8 * this.cheeseRainBlend;
    }
    this.moteMaterial.color.lerpColors(
      this.baseBiomeMoteColor,
      this.cheeseRainGoldColor,
      this.cheeseRainBlend,
    );
    this.moteMaterial.opacity = Math.min(
      1,
      this.baseBiomeMoteOpacity + this.cheeseRainBlend * 0.28,
    );

    const firefly = this.fireflyFactor;
    const rainShimmer = this.cheeseRainBlend;
    const scaleMul = this.moteScaleMul * (1 + rainShimmer * 0.28);
    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i];
      const wx = playerPos.x + ((((m.ox + elapsed * 0.45 - playerPos.x) % 38) + 57) % 38 - 19);
      const wz = playerPos.z + ((((m.oz + elapsed * 0.25 - playerPos.z) % 38) + 57) % 38 - 19);
      const rawOy = m.oy - this.cheeseRainFallY * (0.75 + m.speed * 0.5);
      const wrappedOy = ((((rawOy + 2) % 16) + 16) % 16) - 2;
      const wy =
        playerPos.y +
        wrappedOy +
        Math.sin(elapsed * (m.speed + firefly * 0.45 + rainShimmer * 1.4) + m.phase) *
          (0.65 + firefly * 0.35);
      const basePulse = 0.65 + 0.35 * Math.sin(elapsed * (2.2 + rainShimmer * 5.2) + m.phase);
      const fireflyBlink = 0.28 + 1.05 * Math.pow(0.5 + 0.5 * Math.sin(elapsed * 3.8 + m.phase * 1.7), 2.0);
      const pulse = m.scale * scaleMul * (basePulse * (1 - firefly) + fireflyBlink * firefly);

      this.dummy.position.set(wx, wy, wz);
      this.dummy.rotation.set(elapsed * (0.8 + rainShimmer * 2.0) + m.phase, elapsed * 1.1, 0);
      this.dummy.scale.setScalar(pulse);
      this.dummy.updateMatrix();
      this.moteMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.moteMesh.instanceMatrix.needsUpdate = true;

    // 5b. Sweep translucent white Wind Ribbons sideways across player view during windLeft / windRight
    const isWindy = this.weatherKind === 'windLeft' || this.weatherKind === 'windRight';
    const windStrengthAbs = Math.min(1.5, Math.abs(this.windStrength));
    const ribbonTarget = isWindy ? Math.min(1, 0.38 + windStrengthAbs * 0.62) : 0;
    this.windRibbonBlend += (ribbonTarget - this.windRibbonBlend) * (1 - Math.exp(-safeDt * 5.5));
    if (this.windRibbonBlend < 0.004 && ribbonTarget === 0) {
      this.windRibbonBlend = 0;
      this.windRibbonMesh.visible = false;
    } else {
      this.windRibbonMesh.visible = true;
      this.windRibbonMaterial.opacity = 0.44 * this.windRibbonBlend;
      const windDir = this.weatherKind === 'windLeft' ? -1 : 1;
      const sweepSpeed = (14 + windStrengthAbs * 14) * windDir;

      for (let i = 0; i < this.windRibbons.length; i++) {
        const r = this.windRibbons[i];
        r.ox = wrapAround(r.ox + sweepSpeed * r.speedMul * safeDt, 0, 40);
        const rx = playerPos.x + r.ox;
        const ry = playerPos.y + r.oy + Math.sin(elapsed * 4.4 + r.phase) * 0.32;
        const rz = playerPos.z + r.oz;

        const lenScale = r.length * (0.65 + 0.55 * this.windRibbonBlend);
        const tiltZ = Math.cos(elapsed * 4.4 + r.phase) * 0.08 * windDir;
        this.dummy.position.set(rx, ry, rz);
        this.dummy.rotation.set(0, 0, tiltZ);
        this.dummy.scale.set(lenScale, r.thickness, r.thickness);
        this.dummy.updateMatrix();
        this.windRibbonMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.windRibbonMesh.instanceMatrix.needsUpdate = true;
    }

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
