import * as THREE from 'three';
import { mulberry32, TAU } from './geometryBuilder';

type RGB = [number, number, number];

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function vnoise(size: number, cx: number, cy: number, seed: number): Float32Array {
  const rng = mulberry32(seed);
  const g = new Float32Array(cx * cy);
  for (let i = 0; i < g.length; i++) g[i] = rng();

  const out = new Float32Array(size * size);
  for (let py = 0; py < size; py++) {
    const y = (py * cy) / size;
    const y0 = Math.floor(y) % cy;
    const y1 = (y0 + 1) % cy;
    const fy0 = y - Math.floor(y);
    const fy = fy0 * fy0 * (3 - 2 * fy0);
    const row0 = y0 * cx;
    const row1 = y1 * cx;
    const oRow = py * size;
    for (let px = 0; px < size; px++) {
      const x = (px * cx) / size;
      const x0 = Math.floor(x) % cx;
      const x1 = (x0 + 1) % cx;
      const fx0 = x - Math.floor(x);
      const fx = fx0 * fx0 * (3 - 2 * fx0);
      const a = g[row0 + x0] * (1 - fx) + g[row0 + x1] * fx;
      const b = g[row1 + x0] * (1 - fx) + g[row1 + x1] * fx;
      out[oRow + px] = a * (1 - fy) + b * fy;
    }
  }
  return out;
}

function fbm(size: number, cx: number, cy: number, seed: number, octaves = 4): Float32Array {
  const out = new Float32Array(size * size);
  let amp = 1.0;
  let total = 0.0;
  for (let o = 0; o < octaves; o++) {
    const n = vnoise(size, Math.min(cx << o, size), Math.min(cy << o, size), seed + o * 17);
    for (let i = 0; i < out.length; i++) out[i] += amp * n[i];
    total += amp;
    amp *= 0.55;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

function strokes(
  size: number,
  count: number,
  length: number,
  width: number,
  angle: number,
  spread: number,
  seed: number
): { cover: Float32Array; tone: Float32Array } {
  const rng = mulberry32(seed);
  const cover = new Float32Array(size * size);
  const tone = new Float32Array(size * size);
  const steps = Math.max(4, Math.floor(length * 1.4));
  for (let s = 0; s < count; s++) {
    const cx = rng() * size;
    const cy = rng() * size;
    // approximate normal using Box-Muller
    const u1 = Math.max(rng(), 1e-6);
    const u2 = rng();
    const gauss = Math.sqrt(-2 * Math.log(u1)) * Math.cos(TAU * u2);
    const a = angle + gauss * spread;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const L = length * (0.6 + rng() * 0.8);
    const v = rng();
    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1) - 0.5;
      const px = cx + ca * t * L;
      const py = cy + sa * t * L;
      for (let w = -width; w <= width; w++) {
        const prof = 1.0 - (w / (width + 1)) * (w / (width + 1));
        const ix = (((Math.round(px - sa * w) % size) + size) % size);
        const iy = (((Math.round(py + ca * w) % size) + size) % size);
        const idx = iy * size + ix;
        cover[idx] = prof;
        tone[idx] = v;
      }
    }
  }
  return { cover, tone };
}

function buildTexturesFromBuffers(
  size: number,
  col: Float32Array,
  height: Float32Array,
  bump: number,
  maxAnisotropy: number
): { map: THREE.DataTexture; normalMap: THREE.DataTexture } {
  const colorData = new Uint8Array(size * size * 4);
  const normalData = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const yUp = (y - 1 + size) % size;
    const yDn = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xLt = (x - 1 + size) % size;
      const xRt = (x + 1) % size;
      const i = y * size + x;
      const o = i * 4;

      colorData[o] = Math.round(clamp01(col[i * 3]) * 255);
      colorData[o + 1] = Math.round(clamp01(col[i * 3 + 1]) * 255);
      colorData[o + 2] = Math.round(clamp01(col[i * 3 + 2]) * 255);
      colorData[o + 3] = 255;

      const dx = (height[y * size + xRt] - height[y * size + xLt]) * bump * 0.5;
      const dy = (height[yDn * size + x] - height[yUp * size + x]) * bump * 0.5;
      const inv = 1 / Math.hypot(-dx, -dy, 1);
      const nx = -dx * inv;
      const ny = -dy * inv;
      const nz = inv;
      normalData[o] = Math.round((nx * 0.5 + 0.5) * 255);
      normalData[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normalData[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normalData[o + 3] = 255;
    }
  }

  const map = new THREE.DataTexture(colorData, size, size, THREE.RGBAFormat);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = Math.min(8, maxAnisotropy);
  map.needsUpdate = true;

  const normalMap = new THREE.DataTexture(normalData, size, size, THREE.RGBAFormat);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.generateMipmaps = true;
  normalMap.minFilter = THREE.LinearMipmapLinearFilter;
  normalMap.magFilter = THREE.LinearFilter;
  normalMap.anisotropy = Math.min(8, maxAnisotropy);
  normalMap.needsUpdate = true;

  return { map, normalMap };
}

function mixRGB(dst: Float32Array, idx: number, a: RGB, b: RGB, tRaw: number): void {
  const t = clamp01(tRaw);
  dst[idx] = a[0] + (b[0] - a[0]) * t;
  dst[idx + 1] = a[1] + (b[1] - a[1]) * t;
  dst[idx + 2] = a[2] + (b[2] - a[2]) * t;
}

function mixInPlace(dst: Float32Array, idx: number, target: RGB, tRaw: number): void {
  const t = clamp01(tRaw);
  dst[idx] = dst[idx] + (target[0] - dst[idx]) * t;
  dst[idx + 1] = dst[idx + 1] + (target[1] - dst[idx + 1]) * t;
  dst[idx + 2] = dst[idx + 2] + (target[2] - dst[idx + 2]) * t;
}

function makeMaterial(
  name: string,
  size: number,
  col: Float32Array,
  height: Float32Array,
  bump: number,
  roughness: number,
  maxAnisotropy: number
): THREE.MeshStandardMaterial {
  const { map, normalMap } = buildTexturesFromBuffers(size, col, height, bump, maxAnisotropy);
  const mat = new THREE.MeshStandardMaterial({
    name,
    map,
    normalMap,
    roughness,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  return mat;
}

export interface BarnMaterials {
  granite: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  clay: THREE.MeshStandardMaterial;
  bamboo: THREE.MeshStandardMaterial;
  straw: THREE.MeshStandardMaterial;
  cadjan: THREE.MeshStandardMaterial;
  coir: THREE.MeshStandardMaterial;
  clayOverride: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export function createBarnMaterials(maxAnisotropy = 4): BarnMaterials {
  // 1. WeatheredGranite
  const granite = (() => {
    const s = 256;
    const big = fbm(s, 4, 4, 1);
    const mid = fbm(s, 16, 16, 2);
    const fine = vnoise(s, 128, 128, 3);
    const speckDark = vnoise(s, 100, 100, 4);
    const speckLight = vnoise(s, 80, 80, 5);
    const lichen = fbm(s, 6, 6, 8);
    const col = new Float32Array(s * s * 3);
    const height = new Float32Array(s * s);
    for (let i = 0; i < s * s; i++) {
      const o = i * 3;
      mixRGB(col, o, [0.36, 0.33, 0.29], [0.55, 0.52, 0.46], (big[i] - 0.35) * 2.4);
      mixInPlace(col, o, [0.45, 0.37, 0.28], (mid[i] - 0.55) * 4);
      mixInPlace(col, o, [0.19, 0.18, 0.17], (speckDark[i] - 0.72) * 6);
      mixInPlace(col, o, [0.72, 0.69, 0.63], (speckLight[i] - 0.76) * 6);
      mixInPlace(col, o, [0.44, 0.46, 0.33], (lichen[i] - 0.62) * 5);
      height[i] = mid[i] * 0.6 + big[i] * 0.5 + fine[i] * 0.25;
    }
    return makeMaterial('WeatheredGranite', s, col, height, 5.0, 0.93, maxAnisotropy);
  })();

  // 2. UmberJakWood
  const wood = (() => {
    const s = 256;
    const warp = fbm(s, 3, 6, 11);
    const fine = vnoise(s, 8, 128, 12);
    const hi = vnoise(s, 6, 64, 13);
    const cr = vnoise(s, 5, 48, 14);
    const col = new Float32Array(s * s * 3);
    const height = new Float32Array(s * s);
    for (let y = 0; y < s; y++) {
      const yn = y / s;
      for (let x = 0; x < s; x++) {
        const i = y * s + x;
        const o = i * 3;
        const grain = Math.sin((yn * 34 + warp[i] * 9) * TAU) * 0.5 + 0.5;
        mixRGB(col, o, [0.17, 0.095, 0.05], [0.34, 0.2, 0.105], grain * grain * 0.7 + fine[i] * 0.5 - 0.15);
        mixInPlace(col, o, [0.42, 0.29, 0.17], (hi[i] - 0.66) * 3);
        const crack = clamp01((cr[i] - 0.74) * 8);
        mixInPlace(col, o, [0.07, 0.04, 0.025], crack);
        height[i] = grain * 0.25 + fine[i] * 0.35 - crack * 0.8;
      }
    }
    return makeMaterial('UmberJakWood', s, col, height, 3.0, 0.82, maxAnisotropy);
  })();

  // 3. AnthillClayPlaster
  const clay = (() => {
    const s = 256;
    const big = fbm(s, 5, 5, 21);
    const smear = fbm(s, 4, 32, 22, 3);
    const mid = fbm(s, 18, 18, 23);
    const poresN = vnoise(s, 128, 128, 24);
    const gritN = vnoise(s, 128, 128, 25);
    const chaff = strokes(s, 180, 10, 0, 0.0, 0.8, 26);
    const col = new Float32Array(s * s * 3);
    const height = new Float32Array(s * s);
    for (let i = 0; i < s * s; i++) {
      const o = i * 3;
      mixRGB(col, o, [0.52, 0.255, 0.14], [0.66, 0.36, 0.205], (big[i] - 0.3) * 2.0);
      mixInPlace(col, o, [0.43, 0.2, 0.115], (mid[i] - 0.52) * 2.4);
      const sf = 0.9 + smear[i] * 0.2;
      col[o] = clamp01(col[o] * sf);
      col[o + 1] = clamp01(col[o + 1] * sf);
      col[o + 2] = clamp01(col[o + 2] * sf);
      const pore = clamp01((poresN[i] - 0.76) * 6);
      mixInPlace(col, o, [0.27, 0.12, 0.07], pore * 0.75);
      const grit = clamp01((gritN[i] - 0.82) * 8);
      mixInPlace(col, o, [0.74, 0.52, 0.35], grit * 0.6);
      mixInPlace(col, o, [0.8, 0.6, 0.33], chaff.cover[i] * 0.55);
      height[i] = smear[i] * 1.1 + mid[i] * 0.5 - pore * 0.55 + grit * 0.3 + chaff.cover[i] * 0.2;
    }
    return makeMaterial('AnthillClayPlaster', s, col, height, 4.0, 0.95, maxAnisotropy);
  })();

  // 4. AgedBamboo (plaited over-two under-two twill)
  const bamboo = (() => {
    const s = 256;
    const n = 16;
    const f1 = vnoise(s, 8, 128, 32);
    const f2 = vnoise(s, 128, 8, 33);
    const rng = mulberry32(31);
    const tones = Array.from({ length: 32 }, () => rng());
    const col = new Float32Array(s * s * 3);
    const height = new Float32Array(s * s);
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const i = y * s + x;
        const o = i * 3;
        const u = (x / s) * n;
        const v = (y / s) * n;
        const iu = Math.floor(u);
        const iv = Math.floor(v);
        const fu = u - iu;
        const fv = v - iv;
        const over = (iu + iv) % 4 < 2;
        const across = over ? fv : fu;
        const round_ = Math.sin(Math.min(0.96, Math.max(0.04, across)) * Math.PI);
        const id = over ? (iv * 31) % 16 : ((iu * 17) % 16) + 16;
        mixRGB(col, o, [0.6, 0.45, 0.24], [0.82, 0.67, 0.41], tones[id]);
        const fibre = over ? f1[i] : f2[i];
        const sf = 0.82 + fibre * 0.34;
        col[o] *= sf;
        col[o + 1] *= sf;
        col[o + 2] *= sf;
        const gap = clamp01((0.09 - Math.min(across, 1 - across)) * 14);
        mixInPlace(col, o, [0.3, 0.2, 0.1], gap);
        height[i] = round_ * 1.4 + fibre * 0.25;
      }
    }
    return makeMaterial('AgedBamboo', s, col, height, 5.0, 0.76, maxAnisotropy);
  })();

  // 5. DryStrawThatch
  const straw = (() => {
    const s = 256;
    const base = fbm(s, 20, 4, 41);
    const tint = fbm(s, 6, 6, 47);
    const col = new Float32Array(s * s * 3);
    const height = new Float32Array(s * s);
    for (let i = 0; i < s * s; i++) {
      mixRGB(col, i * 3, [0.4, 0.27, 0.11], [0.6, 0.45, 0.19], base[i]);
      height[i] = base[i] * 0.3;
    }
    const layers: [number, RGB, RGB, number][] = [
      [900, [0.45, 0.3, 0.12], [0.68, 0.5, 0.21], 0.4],
      [850, [0.62, 0.46, 0.19], [0.84, 0.67, 0.31], 0.7],
      [420, [0.76, 0.6, 0.28], [0.93, 0.79, 0.45], 1.0],
    ];
    layers.forEach(([count, lo, hi, h], li) => {
      const st = strokes(s, count, 38, 1, Math.PI / 2, 0.08, 42 + li);
      for (let i = 0; i < s * s; i++) {
        if (st.cover[i] > 0) {
          const o = i * 3;
          const t = st.tone[i];
          const f = 0.78 + 0.22 * st.cover[i];
          col[o] = (lo[0] + (hi[0] - lo[0]) * t) * f;
          col[o + 1] = (lo[1] + (hi[1] - lo[1]) * t) * f;
          col[o + 2] = (lo[2] + (hi[2] - lo[2]) * t) * f;
          height[i] = h + st.cover[i] * 0.5;
        }
      }
    });
    for (let i = 0; i < s * s; i++) {
      const sf = 0.9 + 0.2 * tint[i];
      col[i * 3] *= sf;
      col[i * 3 + 1] *= sf;
      col[i * 3 + 2] *= sf;
    }
    return makeMaterial('DryStrawThatch', s, col, height, 2.6, 0.92, maxAnisotropy);
  })();

  // 6. WovenCadjan (plaited coconut fronds)
  const cadjan = (() => {
    const s = 256;
    const n = 14;
    const rng = mulberry32(51);
    const tones = Array.from({ length: 2 * n }, () => rng());
    const f = fbm(s, 12, 12, 52);
    const col = new Float32Array(s * s * 3);
    const height = new Float32Array(s * s);
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const i = y * s + x;
        const o = i * 3;
        const a = ((x + y) / s) * n;
        const b = ((x - y + s) / s) * n;
        const ia = Math.floor(a);
        const ib = Math.floor(b);
        const over = (ia + ib) % 2 === 0;
        const across = over ? a - ia : b - ib;
        const id = over ? ((ib % n) + n) % n : (((ia % n) + n) % n) + n;
        mixRGB(col, o, [0.5, 0.36, 0.14], [0.74, 0.58, 0.27], tones[id]);
        const veins = Math.sin(across * Math.PI * 7) * 0.5 + 0.5;
        const sf = 0.86 + veins * 0.16 + f[i] * 0.14;
        col[o] *= sf;
        col[o + 1] *= sf;
        col[o + 2] *= sf;
        const gap = clamp01((0.07 - Math.min(across, 1 - across)) * 18);
        mixInPlace(col, o, [0.24, 0.16, 0.07], gap);
        const rib = Math.abs(((y / s) * 2) % 1 - 0.5);
        const ribm = clamp01((0.035 - rib) * 90);
        mixInPlace(col, o, [0.46, 0.31, 0.13], ribm);
        height[i] = Math.sin(Math.min(0.97, Math.max(0.03, across)) * Math.PI) + veins * 0.15 + ribm * 1.2;
      }
    }
    return makeMaterial('WovenCadjan', s, col, height, 3.5, 0.9, maxAnisotropy);
  })();

  // 7. CoirRope
  const coir = (() => {
    const s = 128;
    const st = strokes(s, 700, 10, 0, 1.1, 0.7, 61);
    const col = new Float32Array(s * s * 3);
    const height = new Float32Array(s * s);
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const i = y * s + x;
        const o = i * 3;
        const twist = ((x / s) * 8 + (y / s) * 3) % 1;
        const strand = Math.sin(twist * Math.PI);
        mixRGB(col, o, [0.18, 0.11, 0.06], [0.45, 0.29, 0.15], strand);
        if (st.cover[i] > 0) {
          mixRGB(col, o, [0.3, 0.19, 0.09], [0.62, 0.45, 0.25], st.tone[i]);
        }
        height[i] = strand * 1.5 + st.cover[i] * 0.5;
      }
    }
    return makeMaterial('CoirRope', s, col, height, 4.0, 0.97, maxAnisotropy);
  })();

  const clayOverride = new THREE.MeshStandardMaterial({
    name: 'StudioClayWire',
    color: new THREE.Color(0.9, 0.87, 0.8),
    roughness: 1.0,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  return {
    granite,
    wood,
    clay,
    bamboo,
    straw,
    cadjan,
    coir,
    clayOverride,
    dispose: () => {
      [granite, wood, clay, bamboo, straw, cadjan, coir].forEach((m) => {
        m.map?.dispose();
        m.normalMap?.dispose();
        m.dispose();
      });
      clayOverride.dispose();
    },
  };
}

/** Seamless noise texture for the village ground shader */
export function createGroundNoiseTexture(): THREE.DataTexture {
  const s = 128;
  const n = fbm(s, 4, 4, 1505, 4);
  const data = new Uint8Array(s * s * 4);
  for (let i = 0; i < s * s; i++) {
    const v = Math.round(clamp01(n[i]) * 255);
    const o = i * 4;
    data[o] = v;
    data[o + 1] = v;
    data[o + 2] = v;
    data[o + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, s, s, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
