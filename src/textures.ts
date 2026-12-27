import * as THREE from 'three';
import type { CheeseSkinId, GameTextures } from './types';

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to acquire 2D canvas context for procedural textures');
  }
  return { canvas, ctx };
}

function toTexture(canvas: HTMLCanvasElement, isSrgb: boolean): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function hash2D(ix: number, iy: number, periodX: number, periodY: number, seed: number): number {
  const wx = ((ix % periodX) + periodX) % periodX;
  const wy = ((iy % periodY) + periodY) % periodY;
  let n = Math.imul(wx, 374761393) + Math.imul(wy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

/** Seamless tileable 2D value noise over [0, 1) x [0, 1). */
function tileNoise2D(u: number, v: number, freqX: number, freqY: number, seed: number): number {
  const x = u * freqX;
  const y = v * freqY;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = smoothstep(x - x0);
  const fy = smoothstep(y - y0);

  const a = hash2D(x0, y0, freqX, freqY, seed);
  const b = hash2D(x0 + 1, y0, freqX, freqY, seed);
  const c = hash2D(x0, y0 + 1, freqX, freqY, seed);
  const d = hash2D(x0 + 1, y0 + 1, freqX, freqY, seed);

  const top = a + (b - a) * fx;
  const bottom = c + (d - c) * fx;
  return top + (bottom - top) * fy;
}

function tileFbm2D(u: number, v: number, baseX: number, baseY: number, seed: number): number {
  let sum = 0;
  let amp = 0.55;
  let norm = 0;
  for (let o = 0; o < 4; o++) {
    const scale = 1 << o;
    sum += tileNoise2D(u, v, baseX * scale, baseY * scale, seed + o * 97) * amp;
    norm += amp;
    amp *= 0.5;
  }
  return sum / norm;
}

interface WoodKnot {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  strength: number;
}

interface WoodPlankSet {
  woodMap: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  woodRoughness: THREE.CanvasTexture;
}

function generateHoneyOakPlanks(): WoodPlankSet {
  const W = 1024;
  const H = 512;
  const rng = createRng(42071);

  const albedo = makeCanvas(W, H);
  const bump = makeCanvas(W, H);
  const rough = makeCanvas(W, H);

  const albedoImg = albedo.ctx.createImageData(W, H);
  const bumpImg = bump.ctx.createImageData(W, H);
  const roughImg = rough.ctx.createImageData(W, H);

  const aData = albedoImg.data;
  const bData = bumpImg.data;
  const rData = roughImg.data;

  const plankCount = 6;
  const plankH = H / plankCount;

  // Per-plank visual properties and staggered vertical butt seams
  const buttJoints: number[] = [];
  const plankTint: Array<{ r: number; g: number; b: number; grainPhase: number; seed: number }> = [];
  const plankKnots: WoodKnot[][] = [];

  for (let p = 0; p < plankCount; p++) {
    // Stagger butt joints nicely across rows
    const joint = ((p * 0.37 + 0.14 + (rng() - 0.5) * 0.08) % 1 + 1) % 1;
    buttJoints.push(joint);

    const warmth = (rng() - 0.5) * 20;
    const bright = (rng() - 0.5) * 16;
    plankTint.push({
      r: 214 + bright + warmth * 0.65,
      g: 152 + bright * 0.8 + warmth * 0.25,
      b: 79 + bright * 0.5 - warmth * 0.35,
      grainPhase: rng() * Math.PI * 2,
      seed: 100 + p * 31,
    });

    const knots: WoodKnot[] = [];
    const kCount = rng() > 0.35 ? 2 : 1;
    for (let k = 0; k < kCount; k++) {
      let kx = (0.18 + k * 0.48 + (rng() - 0.5) * 0.22) % 1;
      // Keep knots slightly clear of butt joints
      if (Math.abs(kx - joint) < 0.08) {
        kx = (kx + 0.16) % 1;
      }
      knots.push({
        cx: kx * W,
        cy: (p + 0.26 + rng() * 0.48) * plankH,
        rx: 20 + rng() * 18,
        ry: 7 + rng() * 6,
        strength: 0.7 + rng() * 0.3,
      });
    }
    plankKnots.push(knots);
  }

  for (let y = 0; y < H; y++) {
    const pIdx = Math.min(plankCount - 1, Math.floor(y / plankH));
    const localY = y - pIdx * plankH;
    const distTop = localY;
    const distBottom = plankH - 1 - localY;
    const edgeDistY = Math.min(distTop, distBottom);

    const plank = plankTint[pIdx];
    const buttX = buttJoints[pIdx] * W;
    const knots = plankKnots[pIdx];
    const v = y / H;

    for (let x = 0; x < W; x++) {
      const u = x / W;

      // Wrap-aware horizontal distance to the plank's butt joint
      let dxButt = Math.abs(x - buttX);
      if (dxButt > W * 0.5) dxButt = W - dxButt;

      // Subtle brightness shift on the right side of each butt joint
      const isSecondBoard = x > buttX ? 1 : 0;
      const boardShift = isSecondBoard ? -7 : 5;

      // Knot displacement & darkening
      let knotWarp = 0;
      let knotDark = 0;
      let knotBump = 0;
      for (let k = 0; k < knots.length; k++) {
        const kn = knots[k];
        let dx = x - kn.cx;
        if (dx > W * 0.5) dx -= W;
        if (dx < -W * 0.5) dx += W;
        const dy = y - kn.cy;
        const nx = dx / kn.rx;
        const ny = dy / kn.ry;
        const d2 = nx * nx + ny * ny;
        if (d2 < 9.0) {
          const d = Math.sqrt(d2);
          // Deflect grain around knot
          knotWarp += Math.exp(-d2 * 0.35) * (dy / kn.ry) * 1.35 * kn.strength;
          if (d < 1.35) {
            const core = Math.max(0, 1 - d / 1.35);
            const ring = 0.5 + 0.5 * Math.sin(d * 11.5);
            knotDark = Math.max(knotDark, core * (0.55 + 0.45 * ring) * kn.strength);
            knotBump -= core * 28 * kn.strength;
          }
        }
      }

      // Seamless wood grain along X
      const fbm = tileFbm2D(u, v, 6, 18, plank.seed);
      const fine = tileNoise2D(u, v, 16, 96, plank.seed + 503);
      const ringCoord =
        (localY / plankH) * 9.5 +
        (fbm - 0.5) * 4.4 +
        knotWarp +
        Math.sin(u * Math.PI * 2 * 2 + plank.grainPhase) * 0.45;
      const grainWave = Math.sin(ringCoord * Math.PI * 2);
      const grainBand = Math.pow(0.5 + 0.5 * grainWave, 1.45);
      const fiberStreak = (fine - 0.5) * 2.0;

      let r = plank.r + boardShift - grainBand * 34 + fiberStreak * 11;
      let g = plank.g + boardShift * 0.78 - grainBand * 27 + fiberStreak * 8;
      let b = plank.b + boardShift * 0.48 - grainBand * 18 + fiberStreak * 5;

      // Subtle sunlit golden patina variation across the board
      const sheen = (tileNoise2D(u, v, 4, 8, plank.seed + 77) - 0.5) * 14;
      r += sheen;
      g += sheen * 0.85;
      b += sheen * 0.4;

      // Apply knot warmth & darkening
      if (knotDark > 0) {
        r = r * (1 - knotDark * 0.52) + 64 * knotDark * 0.52;
        g = g * (1 - knotDark * 0.58) + 34 * knotDark * 0.58;
        b = b * (1 - knotDark * 0.62) + 14 * knotDark * 0.62;
      }

      // Bump & roughness baseline
      let bumpVal = 176 - grainBand * 16 + fiberStreak * 10 + knotBump;
      let roughVal = 148 + grainBand * 26 + Math.abs(fiberStreak) * 12 + knotDark * 48;

      // Horizontal plank bevel & dark gap
      const gapHalfH = 2.2;
      const bevelH = 6.5;
      if (edgeDistY < gapHalfH) {
        const t = edgeDistY / gapHalfH;
        const groove = 0.22 + 0.35 * t;
        r *= groove;
        g *= groove * 0.92;
        b *= groove * 0.82;
        bumpVal = 24 + t * 55;
        roughVal = 238;
      } else if (edgeDistY < bevelH) {
        const t = (edgeDistY - gapHalfH) / (bevelH - gapHalfH);
        const bevelFactor = smoothstep(t);
        // Subtle top-lit chamfer on top edge, shadow chamfer on bottom edge
        const chamferLight = distTop < distBottom ? (1 - bevelFactor) * 16 : -(1 - bevelFactor) * 20;
        r += chamferLight;
        g += chamferLight * 0.88;
        b += chamferLight * 0.65;
        bumpVal = 95 + bevelFactor * (bumpVal - 95);
        roughVal = 198 - bevelFactor * (198 - roughVal);
      }

      // Vertical butt-joint seam & subtle chamfer
      if (dxButt < 1.8) {
        const t = dxButt / 1.8;
        const groove = 0.26 + 0.35 * t;
        r *= groove;
        g *= groove * 0.92;
        b *= groove * 0.84;
        bumpVal = Math.min(bumpVal, 32 + t * 58);
        roughVal = Math.max(roughVal, 234);
      } else if (dxButt < 5.0) {
        const t = smoothstep((dxButt - 1.8) / 3.2);
        r *= 0.86 + 0.14 * t;
        g *= 0.86 + 0.14 * t;
        b *= 0.86 + 0.14 * t;
        bumpVal = Math.min(bumpVal, 110 + t * 65);
      }

      const idx = (y * W + x) * 4;
      aData[idx] = clampByte(r);
      aData[idx + 1] = clampByte(g);
      aData[idx + 2] = clampByte(b);
      aData[idx + 3] = 255;

      const bByte = clampByte(bumpVal);
      bData[idx] = bByte;
      bData[idx + 1] = bByte;
      bData[idx + 2] = bByte;
      bData[idx + 3] = 255;

      const rByte = clampByte(roughVal);
      rData[idx] = rByte;
      rData[idx + 1] = rByte;
      rData[idx + 2] = rByte;
      rData[idx + 3] = 255;
    }
  }

  albedo.ctx.putImageData(albedoImg, 0, 0);
  bump.ctx.putImageData(bumpImg, 0, 0);
  rough.ctx.putImageData(roughImg, 0, 0);

  // Stamp forged dark iron nail heads on either side of each plank's butt joint
  const drawNail = (nx: number, ny: number) => {
    const drawWrapped = (cx: number) => {
      // Albedo nail head with subtle recessed wood shadow & specular glint
      const aCtx = albedo.ctx;
      aCtx.save();
      aCtx.fillStyle = 'rgba(42, 22, 8, 0.55)';
      aCtx.beginPath();
      aCtx.arc(cx, ny, 5.2, 0, Math.PI * 2);
      aCtx.fill();

      const grad = aCtx.createRadialGradient(cx - 1.4, ny - 1.4, 0.6, cx, ny, 4.1);
      grad.addColorStop(0, '#72655c');
      grad.addColorStop(0.45, '#3b312b');
      grad.addColorStop(1, '#1d1612');
      aCtx.fillStyle = grad;
      aCtx.beginPath();
      aCtx.arc(cx, ny, 3.9, 0, Math.PI * 2);
      aCtx.fill();
      aCtx.restore();

      // Bump: recessed ring + raised hammered dome
      const bCtx = bump.ctx;
      bCtx.save();
      bCtx.fillStyle = '#383838';
      bCtx.beginPath();
      bCtx.arc(cx, ny, 5.1, 0, Math.PI * 2);
      bCtx.fill();
      const bGrad = bCtx.createRadialGradient(cx - 0.8, ny - 0.8, 0.5, cx, ny, 3.8);
      bGrad.addColorStop(0, '#f2f2f2');
      bGrad.addColorStop(0.7, '#b5b5b5');
      bGrad.addColorStop(1, '#585858');
      bCtx.fillStyle = bGrad;
      bCtx.beginPath();
      bCtx.arc(cx, ny, 3.8, 0, Math.PI * 2);
      bCtx.fill();
      bCtx.restore();

      // Roughness: smoother semi-metallic iron cap
      const rCtx = rough.ctx;
      rCtx.save();
      rCtx.fillStyle = '#585858';
      rCtx.beginPath();
      rCtx.arc(cx, ny, 3.8, 0, Math.PI * 2);
      rCtx.fill();
      rCtx.restore();
    };

    const wx = ((nx % W) + W) % W;
    drawWrapped(wx);
    if (wx < 12) drawWrapped(wx + W);
    if (wx > W - 12) drawWrapped(wx - W);
  };

  for (let p = 0; p < plankCount; p++) {
    const buttX = buttJoints[p] * W;
    const yTop = p * plankH + plankH * 0.28;
    const yBot = p * plankH + plankH * 0.72;
    drawNail(buttX - 18, yTop);
    drawNail(buttX - 18, yBot);
    drawNail(buttX + 18, yTop);
    drawNail(buttX + 18, yBot);
  }

  return {
    woodMap: toTexture(albedo.canvas, true),
    woodBump: toTexture(bump.canvas, false),
    woodRoughness: toTexture(rough.canvas, false),
  };
}

function generatePaintedTrim(
  baseRgb: [number, number, number],
  seed: number,
): THREE.CanvasTexture {
  const S = 512;
  const { canvas, ctx } = makeCanvas(S, S);
  const img = ctx.createImageData(S, S);
  const data = img.data;

  const stripCount = 4;
  const stripH = S / stripCount;
  const [br, bg, bb] = baseRgb;

  for (let y = 0; y < S; y++) {
    const sIdx = Math.min(stripCount - 1, Math.floor(y / stripH));
    const localY = y - sIdx * stripH;
    const edgeDist = Math.min(localY, stripH - 1 - localY);
    const v = y / S;
    const stripTone = ((sIdx % 2 === 0 ? 1 : -1) * 5) + (sIdx - 1.5) * 2.5;

    for (let x = 0; x < S; x++) {
      const u = x / S;

      // Subtle wood-grain show-through beneath vibrant satin paint
      const grainFbm = tileFbm2D(u, v, 5, 16, seed + sIdx * 23);
      const fineFiber = tileNoise2D(u, v, 14, 72, seed + 211);
      const wave = Math.sin(((localY / stripH) * 6.5 + (grainFbm - 0.5) * 3.1) * Math.PI * 2);
      const grainDelta = (wave * 0.5 + (fineFiber - 0.5) * 0.7) * 11;

      // Gentle brush stroke warmth
      const brush = (tileNoise2D(u, v, 3, 24, seed + 419) - 0.5) * 8;

      let r = br + stripTone + grainDelta + brush;
      let g = bg + stripTone * 0.92 + grainDelta * 0.9 + brush * 0.9;
      let b = bb + stripTone * 0.82 + grainDelta * 0.8 + brush * 0.8;

      // Crisp painted wood bevels & subtle seam grooves
      if (edgeDist < 2.2) {
        const t = edgeDist / 2.2;
        const dark = 0.58 + 0.34 * t;
        r *= dark;
        g *= dark;
        b *= dark;
      } else if (edgeDist < 7.5) {
        const t = smoothstep((edgeDist - 2.2) / 5.3);
        const hi = localY < stripH * 0.5 ? (1 - t) * 26 : -(1 - t) * 22;
        r += hi;
        g += hi * 0.95;
        b += hi * 0.88;
      }

      const idx = (y * S + x) * 4;
      data[idx] = clampByte(r);
      data[idx + 1] = clampByte(g);
      data[idx + 2] = clampByte(b);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);

  // Subtle painted screw/nail dimples along seams
  for (let s = 0; s < stripCount; s++) {
    const cy = (s + 0.5) * stripH;
    const xPos = ((s * 140 + 88) % S);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
    ctx.beginPath();
    ctx.arc(xPos, cy, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.beginPath();
    ctx.arc(xPos - 1, cy - 1, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  return toTexture(canvas, true);
}

interface CheeseHole {
  x: number;
  y: number;
  rx: number;
  ry: number;
  rot: number;
  depth: number;
}

function generateCheeseSideTextures(): {
  cheeseSideMap: THREE.CanvasTexture;
  cheeseSideBump: THREE.CanvasTexture;
} {
  const S = 512;
  const cx = S * 0.5;
  const cy = S * 0.5;
  const maxR = S * 0.5;

  const albedo = makeCanvas(S, S);
  const bump = makeCanvas(S, S);

  // Curated + well-balanced Swiss cheese eye layout (normalized to [-1, 1] radius)
  const holes: CheeseHole[] = [
    { x: -0.34, y: -0.28, rx: 0.145, ry: 0.13, rot: 0.25, depth: 1.0 },
    { x: 0.29, y: -0.34, rx: 0.125, ry: 0.115, rot: -0.4, depth: 0.95 },
    { x: 0.04, y: -0.04, rx: 0.155, ry: 0.14, rot: 0.12, depth: 1.0 },
    { x: -0.46, y: 0.14, rx: 0.11, ry: 0.10, rot: -0.2, depth: 0.9 },
    { x: 0.44, y: 0.08, rx: 0.135, ry: 0.118, rot: 0.55, depth: 0.95 },
    { x: -0.18, y: 0.44, rx: 0.13, ry: 0.115, rot: -0.3, depth: 0.95 },
    { x: 0.26, y: 0.42, rx: 0.105, ry: 0.095, rot: 0.18, depth: 0.88 },
    { x: -0.04, y: -0.54, rx: 0.095, ry: 0.088, rot: -0.1, depth: 0.85 },
    { x: -0.58, y: -0.14, rx: 0.075, ry: 0.07, rot: 0.4, depth: 0.8 },
    { x: 0.56, y: -0.22, rx: 0.072, ry: 0.068, rot: -0.5, depth: 0.8 },
    { x: -0.28, y: 0.16, rx: 0.068, ry: 0.064, rot: 0.6, depth: 0.78 },
    { x: 0.18, y: 0.18, rx: 0.062, ry: 0.058, rot: -0.2, depth: 0.75 },
    { x: 0.06, y: 0.64, rx: 0.068, ry: 0.06, rot: 0.1, depth: 0.78 },
    { x: -0.46, y: 0.44, rx: 0.062, ry: 0.058, rot: 0.35, depth: 0.75 },
    { x: 0.48, y: 0.36, rx: 0.058, ry: 0.054, rot: -0.45, depth: 0.74 },
    { x: -0.16, y: -0.34, rx: 0.052, ry: 0.048, rot: 0.2, depth: 0.7 },
    { x: 0.36, y: -0.54, rx: 0.055, ry: 0.05, rot: 0.15, depth: 0.72 },
    { x: -0.38, y: -0.54, rx: 0.052, ry: 0.048, rot: -0.25, depth: 0.7 },
  ];

  const aImg = albedo.ctx.createImageData(S, S);
  const bImg = bump.ctx.createImageData(S, S);
  const aData = aImg.data;
  const bData = bImg.data;

  for (let y = 0; y < S; y++) {
    const ny = (y - cy) / maxR;
    const v = y / S;

    for (let x = 0; x < S; x++) {
      const nx = (x - cx) / maxR;
      const u = x / S;
      const distR = Math.sqrt(nx * nx + ny * ny);

      // Creamy buttery golden Swiss cheese base with gentle waxy mottling
      const mottle = tileFbm2D(u, v, 8, 8, 911);
      const micro = tileNoise2D(u, v, 32, 32, 1307);

      // Slight warm toasted amber gradient toward the wheel's outer rind
      const rindT = Math.max(0, Math.min(1, (distR - 0.74) / 0.26));
      const rindSmooth = smoothstep(rindT);

      let r = 252 - rindSmooth * 24 + (mottle - 0.5) * 14 + (micro - 0.5) * 6;
      let g = 204 - rindSmooth * 46 + (mottle - 0.5) * 16 + (micro - 0.5) * 5;
      let b = 62 - rindSmooth * 28 + (mottle - 0.5) * 12 + (micro - 0.5) * 4;

      let bumpVal = 216 - rindSmooth * 32 + (mottle - 0.5) * 12 + (micro - 0.5) * 6;

      // Evaluate Swiss cheese eyes (recessed amber cavities + soft waxy lip)
      for (let i = 0; i < holes.length; i++) {
        const h = holes[i];
        const dx = nx - h.x;
        const dy = ny - h.y;
        const cosR = Math.cos(h.rot);
        const sinR = Math.sin(h.rot);
        const lx = (dx * cosR + dy * sinR) / h.rx;
        const ly = (-dx * sinR + dy * cosR) / h.ry;
        const d2 = lx * lx + ly * ly;

        if (d2 < 1.56) {
          const d = Math.sqrt(d2);
          if (d >= 1.0) {
            // Soft outer waxy lip around the hole
            const lipT = 1 - (d - 1.0) / 0.25;
            if (lipT > 0) {
              const lip = smoothstep(lipT);
              // Subtle top-left highlight / bottom-right shading on the lip
              const dirLight = (-lx * 0.65 - ly * 0.75) / Math.max(0.01, d);
              r += lip * (8 + dirLight * 10);
              g += lip * (5 + dirLight * 9);
              b += lip * (2 + dirLight * 6);
              bumpVal = Math.min(248, bumpVal + lip * 16);
            }
          } else {
            // Inside recessed Swiss cheese hole
            const depthT = smoothstep(1 - d);
            const wallSlope = Math.pow(depthT, 0.58) * h.depth;
            // Directional shading inside concave cavity (light from top-left hits bottom-right inner wall)
            const innerCatch = Math.max(0, lx * 0.6 + ly * 0.75) * (1 - depthT * 0.5);

            const targetR = 172 + innerCatch * 42;
            const targetG = 104 + innerCatch * 34;
            const targetB = 18 + innerCatch * 14;

            const blend = Math.min(1, wallSlope * 1.08);
            r = r * (1 - blend) + targetR * blend;
            g = g * (1 - blend) + targetG * blend;
            b = b * (1 - blend) + targetB * blend;

            // Deep concave dome in bump map
            const holeBump = 216 - Math.sqrt(Math.max(0, 1 - d2)) * 188 * h.depth;
            bumpVal = Math.min(bumpVal, holeBump);
          }
        }
      }

      const idx = (y * S + x) * 4;
      aData[idx] = clampByte(r);
      aData[idx + 1] = clampByte(g);
      aData[idx + 2] = clampByte(b);
      aData[idx + 3] = 255;

      const bByte = clampByte(bumpVal);
      bData[idx] = bByte;
      bData[idx + 1] = bByte;
      bData[idx + 2] = bByte;
      bData[idx + 3] = 255;
    }
  }

  albedo.ctx.putImageData(aImg, 0, 0);
  bump.ctx.putImageData(bImg, 0, 0);

  return {
    cheeseSideMap: toTexture(albedo.canvas, true),
    cheeseSideBump: toTexture(bump.canvas, false),
  };
}

function drawStylizedMouseEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);

  // Warm gold circular medallion badge
  ctx.fillStyle = '#3d1e0a';
  ctx.beginPath();
  ctx.arc(0, 3, radius * 1.06, 0, Math.PI * 2);
  ctx.fill();

  const medGrad = ctx.createRadialGradient(-radius * 0.25, -radius * 0.25, radius * 0.1, 0, 0, radius);
  medGrad.addColorStop(0, '#ffe484');
  medGrad.addColorStop(0.75, '#f2b82e');
  medGrad.addColorStop(1, '#cf8814');
  ctx.fillStyle = medGrad;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();

  // Inner dark chestnut emblem ring
  ctx.strokeStyle = '#5a2d11';
  ctx.lineWidth = radius * 0.1;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.86, 0, Math.PI * 2);
  ctx.stroke();

  // Stylized mouse head silhouette (ears + cute rounded face)
  const earOffsetX = radius * 0.46;
  const earOffsetY = -radius * 0.34;
  const earR = radius * 0.34;

  // Ears outer
  ctx.fillStyle = '#fff9ee';
  ctx.strokeStyle = '#4f270e';
  ctx.lineWidth = radius * 0.08;
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(dir * earOffsetX, earOffsetY, earR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner pastel-pink ear cup
    ctx.fillStyle = '#f59ab0';
    ctx.beginPath();
    ctx.arc(dir * earOffsetX, earOffsetY + radius * 0.02, earR * 0.56, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff9ee';
  }

  // Head shape
  ctx.fillStyle = '#fff9ee';
  ctx.beginPath();
  ctx.ellipse(0, radius * 0.1, radius * 0.48, radius * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cute eyes with catchlights
  ctx.fillStyle = '#24140a';
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(dir * radius * 0.17, radius * 0.02, radius * 0.07, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(dir * radius * 0.17 - radius * 0.02, radius * 0.0, radius * 0.026, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#24140a';
  }

  // Cute pink button nose
  ctx.fillStyle = '#eb6b88';
  ctx.beginPath();
  ctx.ellipse(0, radius * 0.21, radius * 0.095, radius * 0.068, 0, 0, Math.PI * 2);
  ctx.fill();

  // Whiskers
  ctx.strokeStyle = '#4f270e';
  ctx.lineWidth = radius * 0.045;
  ctx.lineCap = 'round';
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(dir * radius * 0.18, radius * 0.19);
    ctx.lineTo(dir * radius * 0.52, radius * 0.12);
    ctx.moveTo(dir * radius * 0.18, radius * 0.25);
    ctx.lineTo(dir * radius * 0.50, radius * 0.28);
    ctx.stroke();
  }

  ctx.restore();
}

function generateCheeseRimMap(): THREE.CanvasTexture {
  const W = 1024;
  const H = 512;
  const { canvas, ctx } = makeCanvas(W, H);

  // Top & bottom golden cheese rim edges
  const rimGrad = ctx.createLinearGradient(0, 0, 0, H);
  rimGrad.addColorStop(0.0, '#e39d1b');
  rimGrad.addColorStop(0.12, '#f8c336');
  rimGrad.addColorStop(0.24, '#e9a520');
  rimGrad.addColorStop(0.76, '#e9a520');
  rimGrad.addColorStop(0.88, '#f8c336');
  rimGrad.addColorStop(1.0, '#e39d1b');
  ctx.fillStyle = rimGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle cheese rim dimples on top and bottom bands
  const rng = createRng(7731);
  for (let i = 0; i < 42; i++) {
    const x = rng() * W;
    const isTop = i % 2 === 0;
    const y = isTop ? 14 + rng() * 82 : H - 14 - rng() * 82;
    const rx = 8 + rng() * 14;
    const ry = 6 + rng() * 9;
    const drawDimple = (px: number) => {
      const g = ctx.createRadialGradient(px - rx * 0.2, y - ry * 0.2, 1, px, y, rx);
      g.addColorStop(0, 'rgba(176, 102, 14, 0.55)');
      g.addColorStop(0.7, 'rgba(196, 122, 22, 0.28)');
      g.addColorStop(1, 'rgba(248, 195, 54, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(px, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    drawDimple(x);
    if (x < 30) drawDimple(x + W);
    if (x > W - 30) drawDimple(x - W);
  }

  // Warm brown center label band (22% .. 78% of height)
  const bandTop = Math.round(H * 0.21);
  const bandH = Math.round(H * 0.58);
  const bandBot = bandTop + bandH;

  // Soft shadow lip where label meets cheese
  ctx.fillStyle = 'rgba(72, 34, 8, 0.45)';
  ctx.fillRect(0, bandTop - 7, W, bandH + 14);

  const bandGrad = ctx.createLinearGradient(0, bandTop, 0, bandBot);
  bandGrad.addColorStop(0.0, '#6a3819');
  bandGrad.addColorStop(0.18, '#814722');
  bandGrad.addColorStop(0.5, '#733e1c');
  bandGrad.addColorStop(0.82, '#683617');
  bandGrad.addColorStop(1.0, '#53290f');
  ctx.fillStyle = bandGrad;
  ctx.fillRect(0, bandTop, W, bandH);

  // Subtle horizontal woven/kraft grain on the brown band
  for (let i = 0; i < 180; i++) {
    const gy = bandTop + rng() * bandH;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 220, 168, 0.035)' : 'rgba(28, 12, 4, 0.05)';
    ctx.fillRect(0, gy, W, 1 + rng() * 2);
  }

  // Crisp golden-cream twin pinstripe trim lines framing the center band
  ctx.fillStyle = '#f8d36b';
  ctx.fillRect(0, bandTop + 10, W, 6);
  ctx.fillRect(0, bandBot - 16, W, 6);
  ctx.fillStyle = '#b9781a';
  ctx.fillRect(0, bandTop + 16, W, 3);
  ctx.fillRect(0, bandBot - 19, W, 3);

  // Two clean repetitions around circumference: emblem + bold "SKYWHEEL" text
  const midY = H * 0.5;
  for (let rep = 0; rep < 2; rep++) {
    const base = rep * 512;
    // Stylized mouse-head medallion emblem
    drawStylizedMouseEmblem(ctx, base + 94, midY, 62);

    // Bold crisp "SKYWHEEL" text
    ctx.save();
    ctx.font = '900 58px "Trebuchet MS", "Arial Black", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const textX = base + 332;
    const textY = midY + 3;

    // Deep drop shadow
    ctx.fillStyle = '#381908';
    ctx.fillText('SKYWHEEL', textX + 3, textY + 5);

    // Crisp cream-gold outline & fill
    ctx.strokeStyle = '#47220b';
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    ctx.strokeText('SKYWHEEL', textX, textY);

    const textGrad = ctx.createLinearGradient(0, midY - 30, 0, midY + 30);
    textGrad.addColorStop(0, '#fff9e6');
    textGrad.addColorStop(0.55, '#ffe38a');
    textGrad.addColorStop(1, '#f4bc3d');
    ctx.fillStyle = textGrad;
    ctx.fillText('SKYWHEEL', textX, textY);

    // Tiny decorative gold diamond dots flanking text
    ctx.fillStyle = '#ffd966';
    for (const dx of [-166, 166]) {
      ctx.beginPath();
      ctx.moveTo(textX + dx, midY - 7);
      ctx.lineTo(textX + dx + 7, midY);
      ctx.lineTo(textX + dx, midY + 7);
      ctx.lineTo(textX + dx - 7, midY);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  return toTexture(canvas, true);
}

function generateStripeRedWhite(): THREE.CanvasTexture {
  const S = 512;
  const { canvas, ctx } = makeCanvas(S, S);
  const img = ctx.createImageData(S, S);
  const data = img.data;

  // 4 seamless diagonal cycles across [0, 1] x [0, 1]
  const cycles = 4;

  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const phase = ((u + v) * cycles) % 1;
      // Soft anti-aliased edge transition between crisp red & warm cream-white
      const edgeWidth = 0.025;
      let redMix: number;
      if (phase < 0.5 - edgeWidth) {
        redMix = 1;
      } else if (phase < 0.5 + edgeWidth) {
        redMix = 1 - smoothstep((phase - (0.5 - edgeWidth)) / (edgeWidth * 2));
      } else if (phase < 1.0 - edgeWidth) {
        redMix = 0;
      } else {
        redMix = smoothstep((phase - (1.0 - edgeWidth)) / edgeWidth);
      }

      const grain = (tileNoise2D(u, v, 16, 16, 515) - 0.5) * 9;

      const r = (250 * (1 - redMix) + 228 * redMix) + grain;
      const g = (245 * (1 - redMix) + 52 * redMix) + grain * 0.7;
      const b = (234 * (1 - redMix) + 46 * redMix) + grain * 0.7;

      const idx = (y * S + x) * 4;
      data[idx] = clampByte(r);
      data[idx + 1] = clampByte(g);
      data[idx + 2] = clampByte(b);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return toTexture(canvas, true);
}

function generateCheckerRedWhite(): THREE.CanvasTexture {
  const S = 512;
  const { canvas, ctx } = makeCanvas(S, S);
  const cells = 4;
  const cellSize = S / cells;

  for (let row = 0; row < cells; row++) {
    for (let col = 0; col < cells; col++) {
      const isRed = (row + col) % 2 === 0;
      ctx.fillStyle = isRed ? '#e3362e' : '#faf6ec';
      ctx.fillRect(col * cellSize, row * cellSize, cellSize, cellSize);

      // Subtle painted bevel sheen inside each checker cell
      ctx.strokeStyle = isRed ? 'rgba(255, 195, 180, 0.16)' : 'rgba(180, 160, 130, 0.14)';
      ctx.lineWidth = 3;
      ctx.strokeRect(col * cellSize + 2, row * cellSize + 2, cellSize - 4, cellSize - 4);
    }
  }

  // Subtle canvas/wood micro-variation so checkers never look flat/sterile
  const rng = createRng(9901);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
  for (let i = 0; i < 60; i++) {
    ctx.fillRect(0, rng() * S, S, 2);
  }

  return toTexture(canvas, true);
}

function drawToyBlockFrame(
  ctx: CanvasRenderingContext2D,
  S: number,
  framePrimary: string,
  frameDark: string,
  frameLight: string,
  innerBg: string,
  seed: number,
): void {
  const pad = 42;
  const r = 28;

  // Outer painted wooden frame
  const bgGrad = ctx.createLinearGradient(0, 0, S, S);
  bgGrad.addColorStop(0, frameLight);
  bgGrad.addColorStop(0.5, framePrimary);
  bgGrad.addColorStop(1, frameDark);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, S, S);

  // Subtle wood grain lines across outer painted frame
  const rng = createRng(seed);
  for (let i = 0; i < 55; i++) {
    const y = rng() * S;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(0, y, S, 2 + rng() * 3);
  }

  // Crisp outer chamfer border
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, S - 10, S - 10);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.lineWidth = 6;
  ctx.strokeRect(12, 12, S - 24, S - 24);

  // Recessed rounded inner decal panel
  const x = pad;
  const y = pad;
  const w = S - pad * 2;
  const h = S - pad * 2;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();

  ctx.fillStyle = innerBg;
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = frameDark;
  ctx.stroke();

  // Inner bright inset rim
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.stroke();
  ctx.restore();

  // Cute playful corner rivets / dots
  const corners = [
    [pad + 26, pad + 26],
    [S - pad - 26, pad + 26],
    [pad + 26, S - pad - 26],
    [S - pad - 26, S - pad - 26],
  ];
  ctx.fillStyle = framePrimary;
  for (const [cx, cy] of corners) {
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fill();
  }
}

function generateToyBlueMap(): THREE.CanvasTexture {
  const S = 512;
  const { canvas, ctx } = makeCanvas(S, S);

  drawToyBlockFrame(ctx, S, '#2b93eb', '#1862a8', '#56b5ff', '#f2f9ff', 3011);

  const cx = S * 0.5;
  const cy = S * 0.52;

  // Soft sunlit halo behind the cute mouse decal
  ctx.fillStyle = '#d4ecff';
  ctx.beginPath();
  ctx.arc(cx, cy - 6, 134, 0, Math.PI * 2);
  ctx.fill();

  // Playful floating stars around mouse
  const drawStar = (sx: number, sy: number, rad: number, color: string) => {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const d = i % 2 === 0 ? rad : rad * 0.45;
      if (i === 0) ctx.moveTo(Math.cos(a) * d, Math.sin(a) * d);
      else ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  drawStar(cx - 122, cy - 104, 18, '#f7c12c');
  drawStar(cx + 124, cy - 96, 15, '#f7c12c');
  drawStar(cx + 114, cy + 96, 14, '#ff7b89');

  // Cute stylized cartoon white mouse head
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#1b4978';
  ctx.lineJoin = 'round';

  // Big round ears
  for (const dir of [-1, 1]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(dir * 74, -56, 54, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffb3c4';
    ctx.beginPath();
    ctx.arc(dir * 74, -54, 31, 0, Math.PI * 2);
    ctx.fill();
  }

  // Chubby pear-shaped mouse face
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(0, 14, 78, 68, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Rosy cheeks
  ctx.fillStyle = 'rgba(255, 140, 165, 0.45)';
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(dir * 42, 26, 16, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glossy dark eyes
  for (const dir of [-1, 1]) {
    ctx.fillStyle = '#1a2736';
    ctx.beginPath();
    ctx.arc(dir * 28, -2, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(dir * 28 - 4, -6, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cute pink nose & happy smile
  ctx.fillStyle = '#f26a8d';
  ctx.beginPath();
  ctx.ellipse(0, 26, 16, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#1b4978';
  ctx.beginPath();
  ctx.arc(-10, 38, 10, 0.1 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(10, 38, 10, 0.15 * Math.PI, 0.9 * Math.PI);
  ctx.stroke();

  // Red-and-white scarf bow accent at chin
  ctx.fillStyle = '#e63c35';
  ctx.beginPath();
  ctx.roundRect(-42, 68, 84, 22, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-18, 70, 12, 18);
  ctx.fillRect(8, 70, 12, 18);

  // Whiskers
  ctx.lineCap = 'round';
  ctx.lineWidth = 5.5;
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(dir * 38, 22);
    ctx.lineTo(dir * 92, 10);
    ctx.moveTo(dir * 40, 34);
    ctx.lineTo(dir * 90, 38);
    ctx.stroke();
  }

  ctx.restore();
  return toTexture(canvas, true);
}

function generateToyYellowMap(): THREE.CanvasTexture {
  const S = 512;
  const { canvas, ctx } = makeCanvas(S, S);

  drawToyBlockFrame(ctx, S, '#f5b822', '#c4830c', '#ffd65c', '#fff9e8', 6047);

  const cx = S * 0.5;
  const cy = S * 0.52;

  // Soft warm circular badge
  ctx.fillStyle = '#ffefc2';
  ctx.beginPath();
  ctx.arc(cx, cy - 4, 134, 0, Math.PI * 2);
  ctx.fill();

  // Chunky isometric Swiss cheese wedge decal
  ctx.save();
  ctx.translate(cx, cy + 6);
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#7a450a';
  ctx.lineJoin = 'round';

  // Top wedge face (bright sunny gold)
  ctx.fillStyle = '#ffe052';
  ctx.beginPath();
  ctx.moveTo(-108, 12);
  ctx.lineTo(44, -84);
  ctx.quadraticCurveTo(96, -54, 110, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Front thick vertical cheese slice face (rich warm cheddar)
  ctx.fillStyle = '#f5b624';
  ctx.beginPath();
  ctx.moveTo(-108, 12);
  ctx.lineTo(110, 6);
  ctx.lineTo(110, 74);
  ctx.lineTo(-108, 78);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Swiss cheese holes on top face
  ctx.fillStyle = '#d48612';
  ctx.beginPath();
  ctx.ellipse(22, -32, 18, 11, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-26, -12, 12, 8, -0.1, 0, Math.PI * 2);
  ctx.fill();

  // Swiss cheese holes on front face
  const frontHoles: Array<[number, number, number]> = [
    [-58, 44, 17],
    [4, 48, 22],
    [66, 38, 15],
    [-22, 28, 9],
    [42, 62, 10],
  ];
  for (const [hx, hy, hr] of frontHoles) {
    ctx.fillStyle = '#b9690b';
    ctx.beginPath();
    ctx.arc(hx, hy, hr, 0, Math.PI * 2);
    ctx.fill();
    // Subtle inner rim highlight
    ctx.fillStyle = '#d88816';
    ctx.beginPath();
    ctx.arc(hx + hr * 0.16, hy + hr * 0.16, hr * 0.65, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sparkle accents around cheese wedge
  ctx.fillStyle = '#2b93eb';
  const drawSparkle = (sx: number, sy: number, size: number) => {
    ctx.beginPath();
    ctx.moveTo(sx, sy - size);
    ctx.quadraticCurveTo(sx + size * 0.2, sy - size * 0.2, sx + size, sy);
    ctx.quadraticCurveTo(sx + size * 0.2, sy + size * 0.2, sx, sy + size);
    ctx.quadraticCurveTo(sx - size * 0.2, sy + size * 0.2, sx - size, sy);
    ctx.quadraticCurveTo(sx - size * 0.2, sy - size * 0.2, sx, sy - size);
    ctx.closePath();
    ctx.fill();
  };
  drawSparkle(-96, -74, 20);
  drawSparkle(96, -82, 16);
  ctx.fillStyle = '#e84a3c';
  drawSparkle(108, -42, 11);

  ctx.restore();
  return toTexture(canvas, true);
}

export interface CheeseSkinTextures {
  sideMap: THREE.CanvasTexture;
  sideBump: THREE.CanvasTexture;
  rimMap: THREE.CanvasTexture;
}

const cheeseSkinCache = new Map<CheeseSkinId, CheeseSkinTextures>();

function generateCheddarSideTextures(): {
  sideMap: THREE.CanvasTexture;
  sideBump: THREE.CanvasTexture;
} {
  const S = 512;
  const cx = S * 0.5;
  const cy = S * 0.5;
  const maxR = S * 0.5;

  const albedo = makeCanvas(S, S);
  const bump = makeCanvas(S, S);
  const aImg = albedo.ctx.createImageData(S, S);
  const bImg = bump.ctx.createImageData(S, S);
  const aData = aImg.data;
  const bData = bImg.data;

  for (let y = 0; y < S; y++) {
    const ny = (y - cy) / maxR;
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const nx = (x - cx) / maxR;
      const u = x / S;
      const distR = Math.sqrt(nx * nx + ny * ny);

      const marble = tileFbm2D(u, v, 6, 6, 4109);
      const swirl = tileFbm2D(u + marble * 0.14, v - marble * 0.12, 10, 10, 4217);
      const flake = tileNoise2D(u, v, 36, 36, 4391);
      const crystal = tileNoise2D(u, v, 64, 64, 4513);

      const rindT = smoothstep(Math.max(0, Math.min(1, (distR - 0.72) / 0.28)));
      // Creamy pale-gold marbling patches inside rich sharp orange cheddar
      const creamPatch = smoothstep(Math.max(0, Math.min(1, (swirl - 0.56) / 0.28)));
      const crystalSpeck = crystal > 0.91 ? (crystal - 0.91) / 0.09 : 0;

      let r = 244 - rindT * 46 + (marble - 0.5) * 20 + creamPatch * 16 + crystalSpeck * 24;
      let g = 132 - rindT * 52 + (marble - 0.5) * 24 + creamPatch * 56 + crystalSpeck * 44;
      let b = 20 - rindT * 12 + (marble - 0.5) * 14 + creamPatch * 48 + crystalSpeck * 52;

      // Subtle flaky micro-texture
      const micro = (flake - 0.5) * 12;
      r += micro;
      g += micro * 0.75;
      b += micro * 0.35;

      let bumpVal = 206 - rindT * 26 + (swirl - 0.5) * 24 + (flake - 0.5) * 18 + crystalSpeck * 28;
      // Subtle aged-cheddar fissures
      const crack = Math.abs(tileFbm2D(u, v, 14, 14, 4637) - 0.5);
      if (crack < 0.025 && distR < 0.85) {
        const cAmt = 1 - crack / 0.025;
        r -= cAmt * 26;
        g -= cAmt * 22;
        b -= cAmt * 8;
        bumpVal -= cAmt * 42;
      }

      const idx = (y * S + x) * 4;
      aData[idx] = clampByte(r);
      aData[idx + 1] = clampByte(g);
      aData[idx + 2] = clampByte(b);
      aData[idx + 3] = 255;

      const bByte = clampByte(bumpVal);
      bData[idx] = bByte;
      bData[idx + 1] = bByte;
      bData[idx + 2] = bByte;
      bData[idx + 3] = 255;
    }
  }

  albedo.ctx.putImageData(aImg, 0, 0);
  bump.ctx.putImageData(bImg, 0, 0);

  return {
    sideMap: toTexture(albedo.canvas, true),
    sideBump: toTexture(bump.canvas, false),
  };
}

function generateBlueSideTextures(): {
  sideMap: THREE.CanvasTexture;
  sideBump: THREE.CanvasTexture;
} {
  const S = 512;
  const cx = S * 0.5;
  const cy = S * 0.5;
  const maxR = S * 0.5;

  const albedo = makeCanvas(S, S);
  const bump = makeCanvas(S, S);
  const aImg = albedo.ctx.createImageData(S, S);
  const bImg = bump.ctx.createImageData(S, S);
  const aData = aImg.data;
  const bData = bImg.data;

  for (let y = 0; y < S; y++) {
    const ny = (y - cy) / maxR;
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const nx = (x - cx) / maxR;
      const u = x / S;
      const distR = Math.sqrt(nx * nx + ny * ny);

      const warpX = tileFbm2D(u, v, 4, 4, 5113) - 0.5;
      const warpY = tileFbm2D(u, v, 4, 4, 5237) - 0.5;
      const wu = u + warpX * 0.24;
      const wv = v + warpY * 0.24;

      // Branching organic teal/indigo marbling veins
      const ridgeA = 1 - Math.abs(tileFbm2D(wu, wv, 5, 5, 5419) * 2 - 1);
      const ridgeB = 1 - Math.abs(tileFbm2D(wu + 0.31, wv - 0.19, 9, 9, 5581) * 2 - 1);
      const veinCore = Math.max(Math.pow(ridgeA, 6.2), Math.pow(ridgeB, 7.2) * 0.85);
      const veinHalo = Math.max(Math.pow(ridgeA, 2.8) * 0.65, Math.pow(ridgeB, 3.4) * 0.45);
      const pocketNoise = tileNoise2D(wu, wv, 18, 18, 5711);
      const pocketMask = Math.max(0, (veinCore * pocketNoise - 0.26) / 0.74);

      const mottle = tileFbm2D(u, v, 8, 8, 5801);
      const micro = tileNoise2D(u, v, 36, 36, 5923);
      const rindT = smoothstep(Math.max(0, Math.min(1, (distR - 0.78) / 0.22)));
      const innerMask = 1 - smoothstep(Math.max(0, Math.min(1, (distR - 0.80) / 0.16)));

      // Creamy ivory-white paste with subtle golden-slate outer edge
      let r = 247 - rindT * 52 + (mottle - 0.5) * 14 + (micro - 0.5) * 6;
      let g = 241 - rindT * 46 + (mottle - 0.5) * 12 + (micro - 0.5) * 5;
      let b = 223 - rindT * 24 + (mottle - 0.5) * 10 + (micro - 0.5) * 5;

      // Soft sage-teal halo around veins
      const haloMix = Math.min(0.65, veinHalo * innerMask * 0.75);
      r = r * (1 - haloMix) + 148 * haloMix;
      g = g * (1 - haloMix) + 186 * haloMix;
      b = b * (1 - haloMix) + 182 * haloMix;

      // Artistic teal-indigo veining
      const veinMix = Math.min(0.95, veinCore * innerMask * 1.15);
      const indigoShift = tileNoise2D(u, v, 7, 7, 5997);
      const vr = 32 + indigoShift * 26;
      const vg = 96 - indigoShift * 28;
      const vb = 114 + indigoShift * 36;
      r = r * (1 - veinMix) + vr * veinMix;
      g = g * (1 - veinMix) + vg * veinMix;
      b = b * (1 - veinMix) + vb * veinMix;

      // Deep porous pockets at vein intersections
      if (pocketMask > 0) {
        const pm = Math.min(1, pocketMask * 1.4) * innerMask;
        r = r * (1 - pm) + 22 * pm;
        g = g * (1 - pm) + 52 * pm;
        b = b * (1 - pm) + 74 * pm;
      }

      const bumpVal =
        214 - rindT * 24 + (mottle - 0.5) * 14 - veinMix * 52 - pocketMask * innerMask * 90 + (micro - 0.5) * 8;

      const idx = (y * S + x) * 4;
      aData[idx] = clampByte(r);
      aData[idx + 1] = clampByte(g);
      aData[idx + 2] = clampByte(b);
      aData[idx + 3] = 255;

      const bByte = clampByte(bumpVal);
      bData[idx] = bByte;
      bData[idx + 1] = bByte;
      bData[idx + 2] = bByte;
      bData[idx + 3] = 255;
    }
  }

  albedo.ctx.putImageData(aImg, 0, 0);
  bump.ctx.putImageData(bImg, 0, 0);

  return {
    sideMap: toTexture(albedo.canvas, true),
    sideBump: toTexture(bump.canvas, false),
  };
}

function generateGoudaSideTextures(): {
  sideMap: THREE.CanvasTexture;
  sideBump: THREE.CanvasTexture;
} {
  const S = 512;
  const cx = S * 0.5;
  const cy = S * 0.5;
  const maxR = S * 0.5;

  const albedo = makeCanvas(S, S);
  const bump = makeCanvas(S, S);
  const aImg = albedo.ctx.createImageData(S, S);
  const bImg = bump.ctx.createImageData(S, S);
  const aData = aImg.data;
  const bData = bImg.data;

  // Delicate small Gouda eyes
  const pinholes = [
    { x: -0.26, y: -0.18, r: 0.042 },
    { x: 0.31, y: -0.22, r: 0.036 },
    { x: 0.08, y: 0.28, r: 0.045 },
    { x: -0.34, y: 0.24, r: 0.032 },
    { x: 0.38, y: 0.14, r: 0.034 },
    { x: -0.05, y: -0.38, r: 0.030 },
    { x: 0.14, y: -0.04, r: 0.028 },
  ];

  for (let y = 0; y < S; y++) {
    const ny = (y - cy) / maxR;
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const nx = (x - cx) / maxR;
      const u = x / S;
      const distR = Math.sqrt(nx * nx + ny * ny);

      const mottle = tileFbm2D(u, v, 7, 7, 6131);
      const micro = tileNoise2D(u, v, 32, 32, 6277);
      const crystal = tileNoise2D(u, v, 56, 56, 6421);
      const caramelT = smoothstep(Math.max(0, Math.min(1, (distR - 0.58) / 0.30)));

      // Warm caramelized amber-gold interior
      let r = 246 - caramelT * 24 + (mottle - 0.5) * 16 + (micro - 0.5) * 6;
      let g = 178 - caramelT * 40 + (mottle - 0.5) * 16 + (micro - 0.5) * 5;
      let b = 46 - caramelT * 20 + (mottle - 0.5) * 10 + (micro - 0.5) * 4;

      // Tiny aged Gouda butterscotch crystals
      if (crystal > 0.935 && distR < 0.84) {
        const c = (crystal - 0.935) / 0.065;
        r += c * 28;
        g += c * 38;
        b += c * 42;
      }

      let bumpVal = 216 + (mottle - 0.5) * 10 + (micro - 0.5) * 5;

      for (let i = 0; i < pinholes.length; i++) {
        const h = pinholes[i];
        const dx = (nx - h.x) / h.r;
        const dy = (ny - h.y) / h.r;
        const d2 = dx * dx + dy * dy;
        if (d2 < 1.0) {
          const depth = Math.sqrt(1 - d2);
          const blend = smoothstep(depth);
          r = r * (1 - blend * 0.72) + 150 * (blend * 0.72);
          g = g * (1 - blend * 0.75) + 84 * (blend * 0.75);
          b = b * (1 - blend * 0.8) + 14 * (blend * 0.8);
          bumpVal = Math.min(bumpVal, 216 - depth * 120);
        }
      }

      // Glossy crimson-red wax outer lip hugging the edge of the wheel face
      if (distR > 0.84) {
        const waxMix = smoothstep(Math.max(0, Math.min(1, (distR - 0.84) / 0.06)));
        const waxSheen = (mottle - 0.5) * 18;
        r = r * (1 - waxMix) + (196 + waxSheen) * waxMix;
        g = g * (1 - waxMix) + (24 + waxSheen * 0.3) * waxMix;
        b = b * (1 - waxMix) + (34 + waxSheen * 0.3) * waxMix;
        bumpVal = bumpVal * (1 - waxMix) + 232 * waxMix;
      }

      const idx = (y * S + x) * 4;
      aData[idx] = clampByte(r);
      aData[idx + 1] = clampByte(g);
      aData[idx + 2] = clampByte(b);
      aData[idx + 3] = 255;

      const bByte = clampByte(bumpVal);
      bData[idx] = bByte;
      bData[idx + 1] = bByte;
      bData[idx + 2] = bByte;
      bData[idx + 3] = 255;
    }
  }

  albedo.ctx.putImageData(aImg, 0, 0);
  bump.ctx.putImageData(bImg, 0, 0);

  return {
    sideMap: toTexture(albedo.canvas, true),
    sideBump: toTexture(bump.canvas, false),
  };
}

function generateBirthdaySideTextures(): {
  sideMap: THREE.CanvasTexture;
  sideBump: THREE.CanvasTexture;
} {
  const S = 512;
  const cx = S * 0.5;
  const cy = S * 0.5;
  const maxR = S * 0.5;

  const albedo = makeCanvas(S, S);
  const bump = makeCanvas(S, S);
  const aImg = albedo.ctx.createImageData(S, S);
  const bImg = bump.ctx.createImageData(S, S);
  const aData = aImg.data;
  const bData = bImg.data;

  for (let y = 0; y < S; y++) {
    const ny = (y - cy) / maxR;
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const nx = (x - cx) / maxR;
      const u = x / S;
      const distR = Math.sqrt(nx * nx + ny * ny);
      const angle = Math.atan2(ny, nx);

      // Creamy swirled pastel vanilla buttercream cake face
      const swirl = Math.sin(distR * 22 - angle * 3) * 0.5 + 0.5;
      const cream = tileFbm2D(u, v, 8, 8, 7103);

      let r = 255 - swirl * 4 + (cream - 0.5) * 8;
      let g = 246 - swirl * 8 + (cream - 0.5) * 8;
      let b = 220 - swirl * 12 + (cream - 0.5) * 10;
      let bumpVal = 196 + swirl * 18 + (cream - 0.5) * 10;

      // Scalloped pastel-pink frosting border around the cake perimeter
      const scallopEdge = 0.81 + Math.sin(angle * 16) * 0.032;
      if (distR > scallopEdge) {
        const frostMix = smoothstep(Math.max(0, Math.min(1, (distR - scallopEdge) / 0.045)));
        r = r * (1 - frostMix) + 252 * frostMix;
        g = g * (1 - frostMix) + 152 * frostMix;
        b = b * (1 - frostMix) + 194 * frostMix;
        bumpVal = bumpVal * (1 - frostMix) + (226 + Math.sin(angle * 16) * 12) * frostMix;
      }

      const idx = (y * S + x) * 4;
      aData[idx] = clampByte(r);
      aData[idx + 1] = clampByte(g);
      aData[idx + 2] = clampByte(b);
      aData[idx + 3] = 255;

      const bByte = clampByte(bumpVal);
      bData[idx] = bByte;
      bData[idx + 1] = bByte;
      bData[idx + 2] = bByte;
      bData[idx + 3] = 255;
    }
  }

  albedo.ctx.putImageData(aImg, 0, 0);
  bump.ctx.putImageData(bImg, 0, 0);

  // Scatter colorful glossy rainbow sprinkles across the vanilla cake face
  const sprinkleColors = [
    '#ff5c8a', // bubblegum pink
    '#3cc4ff', // sky cyan
    '#ffd43b', // sunny yellow
    '#52d97b', // mint green
    '#b575ff', // pastel lavender
    '#ff7b3b', // tangerine
  ];
  const rng = createRng(77019);
  const aCtx = albedo.ctx;
  const bCtx = bump.ctx;

  for (let i = 0; i < 165; i++) {
    const rNorm = Math.sqrt(rng()) * 0.78;
    const theta = rng() * Math.PI * 2;
    const sx = cx + Math.cos(theta) * rNorm * maxR;
    const sy = cy + Math.sin(theta) * rNorm * maxR;
    const len = 12 + rng() * 11;
    const wid = 4.6 + rng() * 1.8;
    const rot = rng() * Math.PI * 2;
    const color = sprinkleColors[i % sprinkleColors.length];

    // Albedo sprinkle with drop shadow + glossy highlight
    aCtx.save();
    aCtx.translate(sx, sy);
    aCtx.rotate(rot);
    aCtx.lineCap = 'round';

    aCtx.strokeStyle = 'rgba(130, 92, 68, 0.25)';
    aCtx.lineWidth = wid + 1.5;
    aCtx.beginPath();
    aCtx.moveTo(-len * 0.5 + 1.5, 2.0);
    aCtx.lineTo(len * 0.5 + 1.5, 2.0);
    aCtx.stroke();

    aCtx.strokeStyle = color;
    aCtx.lineWidth = wid;
    aCtx.beginPath();
    aCtx.moveTo(-len * 0.5, 0);
    aCtx.lineTo(len * 0.5, 0);
    aCtx.stroke();

    aCtx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    aCtx.lineWidth = wid * 0.32;
    aCtx.beginPath();
    aCtx.moveTo(-len * 0.35, -wid * 0.22);
    aCtx.lineTo(len * 0.35, -wid * 0.22);
    aCtx.stroke();
    aCtx.restore();

    // Raised bump capsule for each sprinkle
    bCtx.save();
    bCtx.translate(sx, sy);
    bCtx.rotate(rot);
    bCtx.lineCap = 'round';
    bCtx.strokeStyle = '#fafafa';
    bCtx.lineWidth = wid + 1;
    bCtx.beginPath();
    bCtx.moveTo(-len * 0.5, 0);
    bCtx.lineTo(len * 0.5, 0);
    bCtx.stroke();
    bCtx.restore();
  }

  return {
    sideMap: toTexture(albedo.canvas, true),
    sideBump: toTexture(bump.canvas, false),
  };
}

interface CustomRimTheme {
  edgeStops: [string, string, string];
  bandStops: [string, string, string];
  pinstripeMain: string;
  pinstripeSub: string;
  labelText: string;
  textStops: [string, string, string];
  textStroke: string;
  textShadow: string;
  diamondColor: string;
  dimpleColor: string;
  seed: number;
}

function generateBrandedCheeseRimMap(theme: CustomRimTheme): THREE.CanvasTexture {
  const W = 1024;
  const H = 512;
  const { canvas, ctx } = makeCanvas(W, H);
  const rng = createRng(theme.seed);

  const rimGrad = ctx.createLinearGradient(0, 0, 0, H);
  rimGrad.addColorStop(0.0, theme.edgeStops[0]);
  rimGrad.addColorStop(0.12, theme.edgeStops[1]);
  rimGrad.addColorStop(0.24, theme.edgeStops[2]);
  rimGrad.addColorStop(0.76, theme.edgeStops[2]);
  rimGrad.addColorStop(0.88, theme.edgeStops[1]);
  rimGrad.addColorStop(1.0, theme.edgeStops[0]);
  ctx.fillStyle = rimGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle rim speckles/dimples on top & bottom edges
  for (let i = 0; i < 36; i++) {
    const x = rng() * W;
    const isTop = i % 2 === 0;
    const y = isTop ? 14 + rng() * 76 : H - 14 - rng() * 76;
    const rx = 7 + rng() * 12;
    const ry = 5 + rng() * 8;
    const drawDimple = (px: number) => {
      ctx.fillStyle = theme.dimpleColor;
      ctx.beginPath();
      ctx.ellipse(px, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    drawDimple(x);
    if (x < 30) drawDimple(x + W);
    if (x > W - 30) drawDimple(x - W);
  }

  const bandTop = Math.round(H * 0.21);
  const bandH = Math.round(H * 0.58);
  const bandBot = bandTop + bandH;

  ctx.fillStyle = 'rgba(20, 10, 4, 0.36)';
  ctx.fillRect(0, bandTop - 7, W, bandH + 14);

  const bandGrad = ctx.createLinearGradient(0, bandTop, 0, bandBot);
  bandGrad.addColorStop(0.0, theme.bandStops[0]);
  bandGrad.addColorStop(0.5, theme.bandStops[1]);
  bandGrad.addColorStop(1.0, theme.bandStops[2]);
  ctx.fillStyle = bandGrad;
  ctx.fillRect(0, bandTop, W, bandH);

  // Subtle sheen lines across the center band
  for (let i = 0; i < 140; i++) {
    const gy = bandTop + rng() * bandH;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 240, 210, 0.04)' : 'rgba(12, 6, 4, 0.05)';
    ctx.fillRect(0, gy, W, 1 + rng() * 2);
  }

  // Twin pinstripe borders
  ctx.fillStyle = theme.pinstripeMain;
  ctx.fillRect(0, bandTop + 10, W, 6);
  ctx.fillRect(0, bandBot - 16, W, 6);
  ctx.fillStyle = theme.pinstripeSub;
  ctx.fillRect(0, bandTop + 16, W, 3);
  ctx.fillRect(0, bandBot - 19, W, 3);

  const midY = H * 0.5;
  for (let rep = 0; rep < 2; rep++) {
    const base = rep * 512;
    drawStylizedMouseEmblem(ctx, base + 94, midY, 62);

    ctx.save();
    ctx.font = '900 56px "Trebuchet MS", "Arial Black", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const textX = base + 332;
    const textY = midY + 3;

    ctx.fillStyle = theme.textShadow;
    ctx.fillText(theme.labelText, textX + 3, textY + 5);

    ctx.strokeStyle = theme.textStroke;
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    ctx.strokeText(theme.labelText, textX, textY);

    const textGrad = ctx.createLinearGradient(0, midY - 30, 0, midY + 30);
    textGrad.addColorStop(0, theme.textStops[0]);
    textGrad.addColorStop(0.55, theme.textStops[1]);
    textGrad.addColorStop(1, theme.textStops[2]);
    ctx.fillStyle = textGrad;
    ctx.fillText(theme.labelText, textX, textY);

    ctx.fillStyle = theme.diamondColor;
    for (const dx of [-160, 160]) {
      ctx.beginPath();
      ctx.moveTo(textX + dx, midY - 7);
      ctx.lineTo(textX + dx + 7, midY);
      ctx.lineTo(textX + dx, midY + 7);
      ctx.lineTo(textX + dx - 7, midY);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  return toTexture(canvas, true);
}

function generateBirthdayRimMap(): THREE.CanvasTexture {
  const W = 1024;
  const H = 512;
  const { canvas, ctx } = makeCanvas(W, H);
  const rng = createRng(88421);

  // Soft pastel vanilla cake base along edges
  const baseGrad = ctx.createLinearGradient(0, 0, 0, H);
  baseGrad.addColorStop(0.0, '#ffe8b8');
  baseGrad.addColorStop(0.14, '#fff4d6');
  baseGrad.addColorStop(0.5, '#ff99c2');
  baseGrad.addColorStop(0.86, '#fff4d6');
  baseGrad.addColorStop(1.0, '#ffe8b8');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  // Rich glossy pink buttercream frosting center band with wavy drips
  const bandTop = Math.round(H * 0.16);
  const bandBot = Math.round(H * 0.84);
  const frostGrad = ctx.createLinearGradient(0, bandTop, 0, bandBot);
  frostGrad.addColorStop(0.0, '#ff87b8');
  frostGrad.addColorStop(0.25, '#ffa6cb');
  frostGrad.addColorStop(0.5, '#ff92bf');
  frostGrad.addColorStop(0.75, '#f97eb3');
  frostGrad.addColorStop(1.0, '#eb6ca3');
  ctx.fillStyle = frostGrad;

  ctx.beginPath();
  ctx.moveTo(0, bandTop);
  for (let x = 0; x <= W; x += 16) {
    const wave = Math.sin((x / W) * Math.PI * 2 * 10) * 16 + Math.cos((x / W) * Math.PI * 2 * 5) * 6;
    ctx.lineTo(x, bandTop + wave);
  }
  for (let x = W; x >= 0; x -= 16) {
    const wave = Math.sin((x / W) * Math.PI * 2 * 10 + 1.1) * 16 + Math.cos((x / W) * Math.PI * 2 * 5) * 6;
    ctx.lineTo(x, bandBot + wave);
  }
  ctx.closePath();
  ctx.fill();

  // White vanilla piping trim lines
  ctx.strokeStyle = '#fff9ef';
  ctx.lineWidth = 7;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 16) {
    const y = bandTop + 26 + Math.sin((x / W) * Math.PI * 2 * 16) * 4;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  ctx.beginPath();
  for (let x = 0; x <= W; x += 16) {
    const y = bandBot - 26 + Math.sin((x / W) * Math.PI * 2 * 16) * 4;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Colorful rainbow sprinkles across the pink frosting rim
  const sprinkleColors = ['#fff59d', '#4dd0ff', '#69f0ae', '#ce93d8', '#ff8a65', '#ffffff'];
  for (let i = 0; i < 120; i++) {
    const sx = rng() * W;
    const sy = bandTop + 34 + rng() * (bandBot - bandTop - 68);
    const rot = rng() * Math.PI;
    const len = 12 + rng() * 10;
    const color = sprinkleColors[i % sprinkleColors.length];
    const drawSprinkle = (px: number) => {
      ctx.save();
      ctx.translate(px, sy);
      ctx.rotate(rot);
      ctx.lineCap = 'round';
      ctx.strokeStyle = color;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-len * 0.5, 0);
      ctx.lineTo(len * 0.5, 0);
      ctx.stroke();
      ctx.restore();
    };
    drawSprinkle(sx);
    if (sx < 24) drawSprinkle(sx + W);
    if (sx > W - 24) drawSprinkle(sx - W);
  }

  // Festive piped lettering + mouse badge repeated twice
  const midY = H * 0.5;
  for (let rep = 0; rep < 2; rep++) {
    const base = rep * 512;
    drawStylizedMouseEmblem(ctx, base + 94, midY, 58);

    ctx.save();
    ctx.font = '900 54px "Trebuchet MS", "Arial Black", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const textX = base + 332;
    const textY = midY + 2;

    ctx.fillStyle = '#a8326a';
    ctx.fillText('BIRTHDAY', textX + 3, textY + 5);

    ctx.strokeStyle = '#c43e7d';
    ctx.lineWidth = 8;
    ctx.lineJoin = 'round';
    ctx.strokeText('BIRTHDAY', textX, textY);

    const textGrad = ctx.createLinearGradient(0, midY - 28, 0, midY + 28);
    textGrad.addColorStop(0, '#ffffff');
    textGrad.addColorStop(0.55, '#fff6cc');
    textGrad.addColorStop(1, '#ffe078');
    ctx.fillStyle = textGrad;
    ctx.fillText('BIRTHDAY', textX, textY);
    ctx.restore();
  }

  return toTexture(canvas, true);
}

export function createCheeseSkinTextures(skin: CheeseSkinId): CheeseSkinTextures {
  const cached = cheeseSkinCache.get(skin);
  if (cached) {
    return cached;
  }

  let result: CheeseSkinTextures;

  switch (skin) {
    case 'swiss': {
      const { cheeseSideMap, cheeseSideBump } = generateCheeseSideTextures();
      const cheeseRimMap = generateCheeseRimMap();
      result = {
        sideMap: cheeseSideMap,
        sideBump: cheeseSideBump,
        rimMap: cheeseRimMap,
      };
      break;
    }

    case 'cheddar': {
      const { sideMap, sideBump } = generateCheddarSideTextures();
      const rimMap = generateBrandedCheeseRimMap({
        edgeStops: ['#cf660e', '#f28b1c', '#dc7212'],
        bandStops: ['#6e2b06', '#8d3a0b', '#572004'],
        pinstripeMain: '#ffcf66',
        pinstripeSub: '#c97214',
        labelText: 'CHEDDAR',
        textStops: ['#fff7db', '#ffd873', '#f59f20'],
        textStroke: '#4a1b04',
        textShadow: '#2e1002',
        diamondColor: '#ffd466',
        dimpleColor: 'rgba(130, 52, 6, 0.34)',
        seed: 7741,
      });
      result = { sideMap, sideBump, rimMap };
      break;
    }

    case 'blue': {
      const { sideMap, sideBump } = generateBlueSideTextures();
      const rimMap = generateBrandedCheeseRimMap({
        edgeStops: ['#b8b29b', '#e6dfc8', '#c8c0a6'],
        bandStops: ['#2b3b4c', '#3d546a', '#212e3c'],
        pinstripeMain: '#e8c468',
        pinstripeSub: '#8fa4b8',
        labelText: 'SKY BLUE',
        textStops: ['#f6fcff', '#a8e8ea', '#e8c468'],
        textStroke: '#172330',
        textShadow: '#0d151e',
        diamondColor: '#66d6d2',
        dimpleColor: 'rgba(42, 86, 98, 0.32)',
        seed: 7753,
      });
      result = { sideMap, sideBump, rimMap };
      break;
    }

    case 'gouda': {
      const { sideMap, sideBump } = generateGoudaSideTextures();
      const rimMap = generateBrandedCheeseRimMap({
        edgeStops: ['#9c111d', '#d92132', '#b81725'],
        bandStops: ['#8a0d18', '#b81524', '#6d0912'],
        pinstripeMain: '#ffd966',
        pinstripeSub: '#cc8f1a',
        labelText: 'GOUDA',
        textStops: ['#fff9e0', '#ffe078', '#f2b024'],
        textStroke: '#57070e',
        textShadow: '#380408',
        diamondColor: '#ffe078',
        dimpleColor: 'rgba(92, 6, 14, 0.28)',
        seed: 7789,
      });
      result = { sideMap, sideBump, rimMap };
      break;
    }

    case 'birthday': {
      const { sideMap, sideBump } = generateBirthdaySideTextures();
      const rimMap = generateBirthdayRimMap();
      result = { sideMap, sideBump, rimMap };
      break;
    }
  }

  cheeseSkinCache.set(skin, result);
  return result;
}

export function createGameTextures(): GameTextures {
  const { woodMap, woodBump, woodRoughness } = generateHoneyOakPlanks();
  const trimYellowMap = generatePaintedTrim([246, 193, 44], 1101);
  const trimBlueMap = generatePaintedTrim([46, 154, 240], 2207);
  const trimRedMap = generatePaintedTrim([234, 78, 62], 3313);
  const { cheeseSideMap, cheeseSideBump } = generateCheeseSideTextures();
  const cheeseRimMap = generateCheeseRimMap();
  if (!cheeseSkinCache.has('swiss')) {
    cheeseSkinCache.set('swiss', {
      sideMap: cheeseSideMap,
      sideBump: cheeseSideBump,
      rimMap: cheeseRimMap,
    });
  }
  const stripeRedWhiteMap = generateStripeRedWhite();
  const checkerRedWhiteMap = generateCheckerRedWhite();
  const toyBlueMap = generateToyBlueMap();
  const toyYellowMap = generateToyYellowMap();

  return {
    woodMap,
    woodBump,
    woodRoughness,
    trimYellowMap,
    trimBlueMap,
    trimRedMap,
    cheeseSideMap,
    cheeseSideBump,
    cheeseRimMap,
    stripeRedWhiteMap,
    checkerRedWhiteMap,
    toyBlueMap,
    toyYellowMap,
  };
}
