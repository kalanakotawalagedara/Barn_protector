import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import {
  BarnBuilder,
  circlePoints,
  mulberry32,
  noise3,
  TAU,
  Vec3,
} from './geometryBuilder';
import { BarnMaterials, createBarnMaterials } from './textures';
import { BARN_PARTS, MeshStats } from './types';

function linspace(start: number, end: number, count: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    out.push(start + ((end - start) * i) / (count - 1));
  }
  return out;
}

function vNormTuple(a: Vec3): Vec3 {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

function vCrossTuple(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

/**
 * The 16th-century Sri Lankan Vee Bissa raised village grain barn.
 * Six watertight procedural sub-meshes ported directly from tools/vee_bissa.py,
 * with explode, clay + real quad wireframe, solo part view, shake, and .glb export.
 */
export class Barn {
  readonly group = new THREE.Group();
  readonly materials: BarnMaterials;
  readonly meshes: Record<string, THREE.Mesh> = {};
  readonly wires: Record<string, THREE.LineSegments> = {};
  readonly info: Record<string, MeshStats> = {};

  explode = 0;
  explodeTarget = 0;
  wireframe = false;
  solo = '';
  shake = 0;
  private time = 0;

  constructor(maxAnisotropy = 4) {
    this.group.name = 'VeeBissa';
    this.materials = createBarnMaterials(maxAnisotropy);
    this.buildAll();
    this.refresh();
  }

  private buildAll(): void {
    const rng = mulberry32(1562);
    const { granite, wood, clay, bamboo, straw, cadjan, coir, clayOverride } = this.materials;

    const addPart = (name: string, builder: BarnBuilder) => {
      const built = builder.build(name, clayOverride);
      this.meshes[name] = built.mesh;
      this.wires[name] = built.wire;
      this.info[name] = built.stats;
      this.group.add(built.mesh);
      this.group.add(built.wire);
    };

    // ---------------------------------------------------------------- 1. StonePillars
    const PX = 0.66;
    const PY = 0.58;
    const PILLAR_TOP = 0.5;
    const stone = new BarnBuilder();
    const corners: [number, number][] = [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ];
    corners.forEach(([sx, sy], k) => {
      const n = 28;
      const levels = 9;
      const loops: number[][] = [];
      for (let li = 0; li < levels; li++) {
        const t = li / (levels - 1);
        const z = PILLAR_TOP * t;
        let half = 0.215 - 0.075 * t;
        if (li === 0 || li === levels - 1) half -= 0.014;
        const pts: Vec3[] = [];
        for (let i = 0; i < n; i++) {
          const th = (TAU * i) / n;
          const c = Math.cos(th);
          const s = Math.sin(th);
          const x = Math.sign(c) * Math.pow(Math.abs(c), 0.42) * half;
          const y = Math.sign(s) * Math.pow(Math.abs(s), 0.42) * half;
          const px = sx * PX + x;
          const py = sy * PY + y;
          const qx = px * 6 + k * 9.1;
          const qy = py * 6;
          const qz = z * 6;
          const amp = 1.0 + noise3(qx, qy, qz) * 0.14 + noise3(qx * 2.7, qy * 2.7, qz * 2.7) * 0.06;
          let pz = z;
          if (li > 0 && li < levels - 1) {
            pz += noise3(qx * 1.7, qy * 1.7, qz * 1.7) * 0.014;
          }
          pts.push([sx * PX + x * amp, sy * PY + y * amp, pz]);
        }
        loops.push(stone.ring(pts));
      }
      for (let li = 0; li < levels - 1; li++) {
        stone.band(
          loops[li],
          loops[li + 1],
          (li * PILLAR_TOP) / 8 / 0.6,
          ((li + 1) * PILLAR_TOP) / 8 / 0.6,
          granite,
          2.0
        );
      }
      stone.cap(loops[0], [sx * PX, sy * PY, 0], granite, 2, 0.6);
      stone.cap(loops[levels - 1], [sx * PX, sy * PY, PILLAR_TOP], granite, 2, 0.6);
    });
    addPart('StonePillars', stone);

    // ---------------------------------------------------------------- 2. TimberSleepersDeck
    const timber = new BarnBuilder();
    const SLEEP_H = 0.17;
    for (const sy of [-1, 1]) {
      const path: Vec3[] = linspace(-1.08, 1.08, 13).map((x) => [x, sy * PY, PILLAR_TOP + SLEEP_H / 2]);
      timber.tube(path, SLEEP_H / 2, 16, wood, 0.9, false, 5.0, 0.007);
    }
    const DECK_Z = PILLAR_TOP + SLEEP_H;
    const POLE_R = 0.056;
    const poles = 17;
    for (let i = 0; i < poles; i++) {
      const x = -0.928 + i * (1.856 / (poles - 1));
      const half = 0.86 + rng() * 0.07;
      const r = POLE_R * (0.95 + rng() * 0.07);
      const path: Vec3[] = linspace(-half, half, 7).map((y) => [
        x + noise3(i * 3.1, y * 2, 0) * 0.004,
        y,
        DECK_Z + r - 0.004,
      ]);
      timber.tube(path, r, 10, wood, 0.7, false, 2.6, 0.004);
    }
    const DECK_TOP = DECK_Z + 2 * POLE_R - 0.008;

    // Coir lashings
    for (const sy of [-1, 1]) {
      for (const x of [-0.928, 0.928, -0.464, 0.464]) {
        for (const off of [-0.022, 0.022]) {
          const zc = PILLAR_TOP + (SLEEP_H + 0.11) / 2;
          const sec: Vec3[] = [];
          for (let i = 0; i < 16; i++) {
            const th = (TAU * i) / 16;
            const c = Math.cos(th);
            const s = Math.sin(th);
            sec.push([
              x + off + 0.008 * s,
              sy * PY + Math.sign(c) * Math.pow(Math.abs(c), 0.55) * 0.097,
              zc + Math.sign(s) * Math.pow(Math.abs(s), 0.55) * 0.15,
            ]);
          }
          timber.tube(sec, 0.012, 6, coir, 0.12, true, 2.0, 0, [1, 0, 0]);
        }
      }
    }
    addPart('TimberSleepersDeck', timber);

    // ---------------------------------------------------------------- 3. ClaySiloBody
    const Z0 = DECK_TOP;
    const KNOTS: [number, number][] = [
      [0.03, 0.655],
      [0.18, 0.725],
      [0.5, 0.838],
      [0.82, 0.89],
      [1.08, 0.9],
      [1.4, 0.882],
      [1.72, 0.815],
      [1.98, 0.72],
      [2.18, 0.628],
      [2.28, 0.59],
    ];
    const catmull = (h: number): number => {
      let i = 0;
      while (i < KNOTS.length - 2 && h > KNOTS[i + 1][0]) i++;
      const p0 = KNOTS[Math.max(i - 1, 0)];
      const p1 = KNOTS[i];
      const p2 = KNOTS[i + 1];
      const p3 = KNOTS[Math.min(i + 2, KNOTS.length - 1)];
      const t = (h - p1[0]) / (p2[0] - p1[0]);
      const m1 = ((p2[1] - p0[1]) / (p2[0] - p0[0])) * (p2[0] - p1[0]);
      const m2 = ((p3[1] - p1[1]) / (p3[0] - p1[0])) * (p2[0] - p1[0]);
      const t2 = t * t;
      const t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2;
    };

    const profile: [number, number, number][] = [
      [0.58, 0, 0],
      [0.635, 0.008, 0],
    ];
    const steps = 64;
    for (let i = 0; i <= steps; i++) {
      const h = 0.03 + ((2.26 - 0.03) * i) / steps;
      const weight = Math.max(0, Math.min(1, (h - 0.03) / 0.12, (2.26 - h) / 0.1));
      profile.push([catmull(h), h, weight]);
    }
    profile.push(
      [0.605, 2.285, 0],
      [0.622, 2.315, 0],
      [0.624, 2.352, 0],
      [0.612, 2.382, 0],
      [0.585, 2.398, 0],
      [0.54, 2.4, 0],
      [0.505, 2.392, 0],
      [0.482, 2.372, 0],
      [0.475, 2.345, 0],
      [0.473, 2.3, 0],
      [0.47, 2.288, 0],
      [0.425, 2.285, 0],
      [0.405, 2.265, 0],
      [0.4, 2.215, 0]
    );
    const SEG = 48;
    const clayB = new BarnBuilder();
    const loops: number[][] = [];
    const vlen: number[] = [0];
    for (const [r, h, w] of profile) {
      const pts: Vec3[] = [];
      for (let i = 0; i < SEG; i++) {
        const th = (TAU * i) / SEG;
        const c = Math.cos(th);
        const s = Math.sin(th);
        const qx = c * r * 2.4;
        const qy = s * r * 2.4;
        const qz = h * 2.4;
        const wob = noise3(qx * 2.2, qy * 2.2, qz * 2.2) * 0.0045;
        const phase = ((((h + wob * 2.5 + noise3(qx * 0.8, qy * 0.8, qz * 0.8) * 0.014) / 0.165) % 1) + 1) % 1;
        const ridgeW = Math.exp(-Math.pow((phase - 0.5) / 0.11, 2));
        const rr = r + w * (ridgeW * 0.011 - 0.003 + noise3(qx, qy, qz) * 0.011) + noise3(qx * 4, qy * 4, qz * 4) * 0.0025;
        pts.push([c * rr, s * rr, Z0 + h]);
      }
      loops.push(clayB.ring(pts));
    }
    for (let i = 1; i < profile.length; i++) {
      vlen.push(vlen[vlen.length - 1] + Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]));
    }
    for (let i = 0; i < profile.length - 1; i++) {
      clayB.band(loops[i], loops[i + 1], vlen[i] / 1.4, vlen[i + 1] / 1.4, clay, 4.0);
    }
    clayB.cap(loops[0], [0, 0, Z0], clay, 3, 1.4);
    clayB.cap(loops[loops.length - 1], [0, 0, Z0 + 2.215], clay, 3, 1.4);
    addPart('ClaySiloBody', clayB);

    // ---------------------------------------------------------------- 4. BambooLid
    const lidB = new BarnBuilder();
    const LID_Z = Z0 + 2.287;
    const LR = 0.458;
    const nLid = 48;
    const bottom = lidB.ring(circlePoints(0, 0, LID_Z, [1, 0, 0], [0, 1, 0], LR, nLid));
    const top = lidB.ring(circlePoints(0, 0, LID_Z + 0.062, [1, 0, 0], [0, 1, 0], LR, nLid));
    lidB.band(bottom, top, 0, 0.12, bamboo, 6.0);
    lidB.cap(bottom, [0, 0, LID_Z], bamboo, 3, 0.62);
    lidB.cap(top, [0, 0, LID_Z + 0.062], bamboo, 4, 0.62, [0, 0, 0.012]);
    lidB.tube(circlePoints(0, 0, LID_Z + 0.066, [1, 0, 0], [0, 1, 0], 0.437, 48), 0.026, 8, bamboo, 0.35, true);
    lidB.tube(circlePoints(0, 0, LID_Z + 0.074, [1, 0, 0], [0, 1, 0], 0.437, 48), 0.008, 6, coir, 0.1, true);
    for (const off of [-0.11, 0.11]) {
      const half = Math.sqrt(0.43 * 0.43 - off * off);
      lidB.tube(
        linspace(-half, half, 9).map((y) => [off, y, LID_Z + 0.078 + 0.008 * (1 - (y / half) * (y / half))]),
        0.017,
        8,
        bamboo,
        0.35
      );
    }
    lidB.tube(
      linspace(-0.15, 0.15, 11).map((x) => [x, 0, LID_Z + 0.09 + 0.055 * Math.sin((Math.PI * (x + 0.15)) / 0.3)]),
      0.016,
      8,
      coir,
      0.12
    );
    addPart('BambooLid', lidB);

    // ---------------------------------------------------------------- 5. RoofStruts
    const struts = new BarnBuilder();
    const RIM_Z = Z0 + 2.37;
    const RING_Z = 4.06;
    const RING_R = 0.72;
    for (let i = 0; i < 8; i++) {
      const a = (TAU * (i + 0.5)) / 8;
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      const p0: Vec3 = [dx * 0.552, dy * 0.552, RIM_Z - 0.03];
      const p1: Vec3 = [dx * RING_R, dy * RING_R, RING_Z];
      struts.tube(
        [0, 0.25, 0.5, 0.75, 1].map((t) => [
          p0[0] + (p1[0] - p0[0]) * t,
          p0[1] + (p1[1] - p0[1]) * t,
          p0[2] + (p1[2] - p0[2]) * t,
        ]),
        [0.04, 0.038, 0.036, 0.034, 0.033],
        10,
        wood,
        0.5,
        false,
        3.0,
        0.003
      );
      const axis = vNormTuple([p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]]);
      const ref: Vec3 = Math.abs(axis[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
      const e1 = vNormTuple(vCrossTuple(axis, ref));
      const e2 = vCrossTuple(axis, e1);
      for (const t of [0.9, 0.94]) {
        const cx = p0[0] + (p1[0] - p0[0]) * t;
        const cy = p0[1] + (p1[1] - p0[1]) * t;
        const cz = p0[2] + (p1[2] - p0[2]) * t;
        struts.tube(circlePoints(cx, cy, cz, e1, e2, 0.042, 12), 0.011, 6, coir, 0.1, true);
      }
    }
    struts.tube(circlePoints(0, 0, RING_Z, [1, 0, 0], [0, 1, 0], RING_R, 48), 0.043, 10, wood, 0.8, true);

    const rafterZ = (r: number) => 3.575 + (1.38 - r) * 0.79;
    for (let i = 0; i < 16; i++) {
      const a = (TAU * i) / 16;
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      const rIn = i % 2 === 0 ? 0.1 : 0.42;
      struts.tube(
        linspace(rIn, 1.4, 7).map((r) => [dx * r, dy * r, rafterZ(r)]),
        0.029,
        8,
        wood,
        0.5,
        false,
        2.4,
        0.003
      );
    }
    struts.tube(
      linspace(4.45, 4.9, 5).map((z) => [0, 0, z]),
      0.075,
      12,
      wood,
      0.6,
      false,
      3.0
    );
    for (let i = 0; i < 4; i++) {
      const a = (TAU * i) / 4 + TAU / 16;
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      struts.tube(
        linspace(RING_R, 0.04, 6).map((r) => [dx * r, dy * r, RING_Z + ((RING_R - r) / RING_R) * 0.45]),
        0.025,
        8,
        wood,
        0.5
      );
    }
    addPart('RoofStruts', struts);

    // ---------------------------------------------------------------- 6. ThatchRoofCap
    const roof = new BarnBuilder();
    const TS = 72;

    interface Layer {
      rOut: number;
      zOut: number;
      rIn: number;
      zIn: number;
      thick: number;
      seed: number;
      mat: THREE.Material;
      teeth: number;
      slant: number;
    }

    const makeLayer = (
      rOut: number,
      zOut: number,
      rIn: number,
      zIn: number,
      thick: number,
      seed: number,
      mat: THREE.Material,
      teeth: number
    ): Layer => ({
      rOut,
      zOut,
      rIn,
      zIn,
      thick,
      seed,
      mat,
      teeth,
      slant: Math.hypot(rOut - rIn, zIn - zOut),
    });

    const layerPoint = (L: Layer, th: number, t: number, lift = 0, ragged = true, crest = false): Vec3 => {
      let r = L.rOut + (L.rIn - L.rOut) * t;
      let z = L.zOut + (L.zIn - L.zOut) * t;
      const qx = Math.cos(th) * 14;
      const qy = Math.sin(th) * 14;
      const fade = Math.max(0, 1 - t * 2.2);
      if (ragged) {
        const jag = noise3(qx * 2.3, qy * 2.3, L.seed * 2.3) * 0.04 + noise3(qx * 5.1, qy * 5.1, L.seed * 5.1) * 0.022;
        const saw = L.teeth ? Math.abs((((th / TAU) * L.teeth) % 1) - 0.5) * 2.0 : 0;
        r += (jag - saw * 0.035) * fade * 0.75;
        z -= (jag - saw * 0.035) * fade;
      }
      let bundle = Math.abs(Math.sin(th * 26 + noise3(qx, qy, L.seed) * 1.6 + L.seed));
      if (crest) bundle = 0.9;
      let bulge = 0.024 * bundle * Math.min(1, (1 - t) * 1.6) + 0.03 * Math.sin(Math.PI * Math.min(t * 1.15, 1));
      bulge += noise3(qx, qy, t * 9 + L.seed) * 0.012;
      const nr = (L.zIn - L.zOut) / L.slant;
      const nz = (L.rOut - L.rIn) / L.slant;
      r += nr * (bulge + lift);
      z += nz * (bulge + lift);
      return [Math.cos(th) * Math.max(r, 0), Math.sin(th) * Math.max(r, 0), z];
    };

    const thatchShell = (L: Layer, apex: boolean) => {
      const ts = linspace(0, 1, 9);
      const nz = (L.rOut - L.rIn) / L.slant;
      const downZ = L.thick / Math.max(nz, 0.5);
      const topLoops: number[][] = [];
      const underLoops: number[][] = [];

      for (const t of ts) {
        topLoops.push(roof.ring(Array.from({ length: TS }, (_, i) => layerPoint(L, (TAU * i) / TS, t))));
        const underPts: Vec3[] = [];
        for (let i = 0; i < TS; i++) {
          const th = (TAU * i) / TS;
          const r = L.rOut + (L.rIn - L.rOut) * t;
          const z = L.zOut + (L.zIn - L.zOut) * t;
          if (t === 0) {
            const p = layerPoint(L, th, t);
            underPts.push([p[0] * 0.975, p[1] * 0.975, p[2] - downZ]);
          } else {
            underPts.push([Math.cos(th) * r, Math.sin(th) * r, z - downZ]);
          }
        }
        underLoops.push(roof.ring(underPts));
      }

      const ulen = Math.max(1, Math.round((TAU * L.rOut) / 0.9));
      for (let k = 0; k < ts.length - 1; k++) {
        const va = (ts[k] * L.slant) / 0.9;
        const vb = (ts[k + 1] * L.slant) / 0.9;
        roof.band(topLoops[k], topLoops[k + 1], va, vb, L.mat, ulen);
        roof.band(underLoops[k], underLoops[k + 1], va, vb, cadjan, Math.max(1, Math.round((TAU * L.rOut) / 1.3)));
      }
      // Rounded cut eave
      const mid: number[] = [];
      for (let i = 0; i < TS; i++) {
        const a = roof.verts[topLoops[0][i]];
        const b = roof.verts[underLoops[0][i]];
        const mx = (a[0] + b[0]) * 0.5;
        const my = (a[1] + b[1]) * 0.5;
        const mz = (a[2] + b[2]) * 0.5;
        const len = Math.hypot(a[0], a[1]) || 1;
        const push = 0.026 + noise3(i * 0.71, L.seed, 0) * 0.016;
        mid.push(roof.v([mx + (a[0] / len) * push, my + (a[1] / len) * push, mz - 0.012]));
      }
      roof.band(topLoops[0], mid, 0, 0.07, L.mat, ulen * 3);
      roof.band(mid, underLoops[0], 0.07, 0.14, L.mat, ulen * 3);
      if (apex) {
        roof.cap(topLoops[topLoops.length - 1], [0, 0, L.zIn + 0.05], L.mat, 2, 0.9);
        roof.cap(underLoops[underLoops.length - 1], [0, 0, L.zIn - downZ + 0.03], cadjan, 2, 1.0);
      } else {
        roof.band(topLoops[topLoops.length - 1], underLoops[underLoops.length - 1], 0, 0.1, L.mat, ulen);
      }
    };

    const L1 = makeLayer(1.52, 3.66, 0.88, 4.17, 0.13, 1.7, cadjan, 56);
    const L2 = makeLayer(1.16, 4.1, 0.56, 4.58, 0.135, 4.3, straw, 0);
    const L3 = makeLayer(0.78, 4.55, 0.05, 5.12, 0.125, 8.9, straw, 0);
    thatchShell(L1, false);
    thatchShell(L2, false);
    thatchShell(L3, true);

    // Coir bindings: hoops + radial ties
    const hoopSpecs: [Layer, number[]][] = [
      [L1, [0.17, 0.4]],
      [L2, [0.19, 0.43]],
      [L3, [0.15, 0.47, 0.7]],
    ];
    for (const [L, hoops] of hoopSpecs) {
      for (const t of hoops) {
        roof.tube(
          Array.from({ length: 48 }, (_, i) => layerPoint(L, (TAU * i) / 48, t, 0.014, false, true)),
          0.019,
          6,
          coir,
          0.16,
          true
        );
      }
    }
    const tieSpecs: [Layer, number, number, number][] = [
      [L1, 16, 0.07, 0.5],
      [L2, 12, 0.08, 0.56],
      [L3, 8, 0.07, 0.86],
    ];
    for (const [L, count, t0, t1] of tieSpecs) {
      for (let i = 0; i < count; i++) {
        const th = (TAU * (i + 0.5)) / count;
        roof.tube(
          linspace(t0, t1, 7).map((t) => layerPoint(L, th + 0.012 * Math.sin(t * 9), t, 0.014, false, true)),
          0.011,
          5,
          coir,
          0.12
        );
      }
    }

    // Top sheaf knot
    const knot: [number, number][] = [
      [0.15, 4.9],
      [0.125, 4.99],
      [0.072, 5.06],
      [0.062, 5.1],
      [0.095, 5.17],
      [0.112, 5.23],
      [0.08, 5.28],
    ];
    const kl: number[][] = [];
    knot.forEach(([r, zRaw], k) => {
      const z = zRaw + 0.09;
      const pts: Vec3[] = [];
      for (let i = 0; i < 32; i++) {
        const th = (TAU * i) / 32;
        const rr = r * (1.0 + 0.13 * Math.abs(Math.sin(th * 9 + k * 0.2)));
        pts.push([Math.cos(th) * rr, Math.sin(th) * rr, z]);
      }
      kl.push(roof.ring(pts));
    });
    for (let k = 0; k < knot.length - 1; k++) {
      roof.band(kl[k], kl[k + 1], k * 0.09, (k + 1) * 0.09, straw, 2);
    }
    roof.cap(kl[0], [0, 0, 4.97], straw, 2, 0.5);
    roof.cap(kl[kl.length - 1], [0, 0, 5.4], straw, 2, 0.5);
    for (const [z, r] of [
      [5.152, 0.074],
      [5.182, 0.07],
    ] as [number, number][]) {
      roof.tube(circlePoints(0, 0, z, [1, 0, 0], [0, 1, 0], r, 20), 0.017, 6, coir, 0.1, true);
    }
    addPart('ThatchRoofCap', roof);
  }

  totals(): MeshStats {
    const out: MeshStats = { faces: 0, quads: 0, tris: 0 };
    for (const part of Object.keys(this.info)) {
      out.faces += this.info[part].faces;
      out.quads += this.info[part].quads;
      out.tris += this.info[part].tris;
    }
    return out;
  }

  setWireframe(on: boolean): void {
    this.wireframe = on;
    this.refresh();
  }

  setSolo(part: string): void {
    this.solo = this.solo === part ? '' : part;
    this.refresh();
  }

  reset(): void {
    this.wireframe = false;
    this.solo = '';
    this.explode = 0;
    this.explodeTarget = 0;
    this.shake = 0;
    this.group.rotation.set(0, 0, 0);
    this.refresh();
    this.place();
  }

  private refresh(): void {
    for (const spec of BARN_PARTS) {
      const shown = this.solo === '' || this.solo === spec.id;
      const mesh = this.meshes[spec.id];
      const wire = this.wires[spec.id];
      mesh.visible = shown;
      mesh.material = this.wireframe ? mesh.userData.clayMaterial : mesh.userData.originalMaterial;
      wire.visible = shown && this.wireframe;
    }
  }

  private place(): void {
    for (const spec of BARN_PARTS) {
      const y = spec.explodeY * this.explode;
      this.meshes[spec.id].position.y = y;
      this.wires[spec.id].position.y = y;
    }
  }

  update(delta: number): void {
    this.time += delta;
    if (Math.abs(this.explode - this.explodeTarget) > 0.001) {
      this.explode = THREE.MathUtils.lerp(this.explode, this.explodeTarget, 1 - Math.exp(-7 * delta));
      this.place();
    }
    this.shake = Math.max(this.shake - delta * 1.8, 0);
    this.group.rotation.z = Math.sin(this.time * 31) * this.shake * 0.035;
    this.group.rotation.x = Math.sin(this.time * 23) * this.shake * 0.02;
  }

  /** Export the six watertight barn meshes directly to a real binary .glb download. */
  async downloadGLB(): Promise<string> {
    const exporter = new GLTFExporter();
    const exportGroup = new THREE.Group();
    exportGroup.name = 'VeeBissa';
    for (const spec of BARN_PARTS) {
      const src = this.meshes[spec.id];
      const clone = new THREE.Mesh(src.geometry, src.userData.originalMaterial);
      clone.name = spec.id;
      exportGroup.add(clone);
    }
    return new Promise((resolve) => {
      exporter.parse(
        exportGroup,
        (result) => {
          const buffer = result as ArrayBuffer;
          const blob = new Blob([buffer], { type: 'model/gltf-binary' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'vee_bissa.glb';
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          resolve(`vee_bissa.glb (${(buffer.byteLength / 1048576).toFixed(1)} MB) sent to your downloads`);
        },
        () => resolve('Could not export .glb in this browser'),
        { binary: true }
      );
    });
  }

  dispose(): void {
    for (const spec of BARN_PARTS) {
      this.meshes[spec.id].geometry.dispose();
      this.wires[spec.id].geometry.dispose();
      (this.wires[spec.id].material as THREE.Material).dispose();
    }
    this.materials.dispose();
  }
}
