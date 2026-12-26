import * as THREE from 'three';
import { MeshStats } from './types';

export const TAU = Math.PI * 2;

export type Vec3 = [number, number, number];

/** Deterministic PRNG (Mulberry32) */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic smooth 3D gradient-like value noise matching mathutils.noise feel */
function hash3(ix: number, iy: number, iz: number): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647);
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296 * 2 - 1;
}

export function noise3(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const n000 = hash3(ix, iy, iz);
  const n100 = hash3(ix + 1, iy, iz);
  const n010 = hash3(ix, iy + 1, iz);
  const n110 = hash3(ix + 1, iy + 1, iz);
  const n001 = hash3(ix, iy, iz + 1);
  const n101 = hash3(ix + 1, iy, iz + 1);
  const n011 = hash3(ix, iy + 1, iz + 1);
  const n111 = hash3(ix + 1, iy + 1, iz + 1);

  const x00 = n000 + (n100 - n000) * ux;
  const x10 = n010 + (n110 - n010) * ux;
  const x01 = n001 + (n101 - n001) * ux;
  const x11 = n011 + (n111 - n011) * ux;

  const y0 = x00 + (x10 - x00) * uy;
  const y1 = x01 + (x11 - x01) * uy;

  return y0 + (y1 - y0) * uz;
}

/** Convert Blender (x, y, z) Z-up front -Y to Three.js (x, z, -y) Y-up front +Z */
export function b2t(x: number, y: number, z: number): Vec3 {
  return [x, z, -y];
}

function vAdd(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}
function vSub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function vScale(a: Vec3, s: number): Vec3 {
  return [a[0] * s, a[1] * s, a[2] * s];
}
function vDot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function vCross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function vLen(a: Vec3): number {
  return Math.hypot(a[0], a[1], a[2]);
}
function vNorm(a: Vec3): Vec3 {
  const l = vLen(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}
function vLerp(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function vOrthogonal(d: Vec3): Vec3 {
  const ref: Vec3 = Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  return vNorm(vCross(d, ref));
}

export function circlePoints(
  cx: number,
  cy: number,
  cz: number,
  ax: Vec3,
  ay: Vec3,
  r: number,
  n: number
): Vec3[] {
  const out: Vec3[] = [];
  for (let i = 0; i < n; i++) {
    const th = (TAU * i) / n;
    const c = Math.cos(th) * r;
    const s = Math.sin(th) * r;
    out.push([cx + ax[0] * c + ay[0] * s, cy + ax[1] * c + ay[1] * s, cz + ax[2] * c + ay[2] * s]);
  }
  return out;
}

/**
 * Quad-preserving mesh builder ported from tools/vee_bissa.py Builder.
 * Builds in Blender coordinates (Z-up, front -Y) and converts to Three.js (Y-up, front +Z)
 * on finalize, while also recording exact quad edges for the studio wireframe overlay.
 */
export class BarnBuilder {
  verts: Vec3[] = [];
  faces: number[][] = [];
  uvs: [number, number][][] = [];
  mats: number[] = [];
  used: THREE.Material[] = [];

  slot(mat: THREE.Material): number {
    let idx = this.used.indexOf(mat);
    if (idx === -1) {
      idx = this.used.length;
      this.used.push(mat);
    }
    return idx;
  }

  v(co: Vec3): number {
    this.verts.push([co[0], co[1], co[2]]);
    return this.verts.length - 1;
  }

  ring(points: Vec3[]): number[] {
    return points.map((p) => this.v(p));
  }

  face(idx: number[], uv: [number, number][], mat: THREE.Material): void {
    this.faces.push(idx);
    this.uvs.push(uv);
    this.mats.push(this.slot(mat));
  }

  band(a: number[], b: number[], va: number, vb: number, mat: THREE.Material, ulen: number): void {
    const n = a.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const u0 = (ulen * i) / n;
      const u1 = (ulen * (i + 1)) / n;
      this.face(
        [a[i], a[j], b[j], b[i]],
        [
          [u0, va],
          [u1, va],
          [u1, vb],
          [u0, vb],
        ],
        mat
      );
    }
  }

  cap(
    loop: number[],
    centre: Vec3,
    mat: THREE.Material,
    steps = 2,
    scale = 1.0,
    bulge: Vec3 = [0, 0, 0]
  ): void {
    const pts = loop.map((i) => this.verts[i].slice() as Vec3);
    const e1 = vNorm(vSub(pts[0], centre));
    const qtr = pts[Math.floor(pts.length / 4)];
    const nrm = vNorm(vCross(e1, vSub(qtr, centre)));
    const e2 = vCross(nrm, e1);

    const uvOf = (idx: number): [number, number] => {
      const d = vSub(this.verts[idx], centre);
      return [vDot(d, e1) / scale, vDot(d, e2) / scale];
    };

    let prev = loop;
    const n = loop.length;
    for (let s = 1; s <= steps; s++) {
      const t = 1 - s / (steps + 1);
      const bScale = 1 - t * t;
      const cur = this.ring(
        pts.map((p) => {
          const d = vSub(p, centre);
          return [
            centre[0] + d[0] * t + bulge[0] * bScale,
            centre[1] + d[1] * t + bulge[1] * bScale,
            centre[2] + d[2] * t + bulge[2] * bScale,
          ];
        })
      );
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const q = [prev[i], prev[j], cur[j], cur[i]];
        this.face(q, q.map(uvOf), mat);
      }
      prev = cur;
    }
    const c = this.v(vAdd(centre, bulge));
    for (let i = 0; i < n; i++) {
      const tri = [prev[i], prev[(i + 1) % n], c];
      this.face(tri, tri.map(uvOf), mat);
    }
  }

  tube(
    path: Vec3[],
    radii: number | number[],
    n: number,
    mat: THREE.Material,
    tile = 0.5,
    closed = false,
    power = 2.0,
    rough = 0.0,
    up: Vec3 = [0, 0, 1],
    capMat?: THREE.Material,
    squash = 1.0
  ): void {
    const count = path.length;
    const loops: number[][] = [];
    const dist: number[] = [0];
    for (let i = 1; i < count; i++) {
      dist.push(dist[dist.length - 1] + vLen(vSub(path[i], path[i - 1])));
    }
    for (let k = 0; k < count; k++) {
      const p = path[k];
      const dRaw = closed
        ? vSub(path[(k + 1) % count], path[(k - 1 + count) % count])
        : vSub(path[Math.min(k + 1, count - 1)], path[Math.max(k - 1, 0)]);
      const d = vNorm(dRaw);
      const ref: Vec3 = Math.abs(vDot(d, up)) < 0.95 ? up : [1, 0, 0];
      const a = vNorm(vCross(ref, d));
      const b = vNorm(vCross(d, a));
      const r = Array.isArray(radii) ? radii[k] : radii;
      const pts: Vec3[] = [];
      for (let i = 0; i < n; i++) {
        const th = (TAU * (i + 0.5)) / n;
        const c = Math.cos(th);
        const s = Math.sin(th);
        const e = 2.0 / power;
        const x = Math.sign(c) * Math.pow(Math.abs(c), e);
        const y = Math.sign(s) * Math.pow(Math.abs(s), e);
        let q: Vec3 = [
          p[0] + a[0] * x * r + b[0] * y * r * squash,
          p[1] + a[1] * x * r + b[1] * y * r * squash,
          p[2] + a[2] * x * r + b[2] * y * r * squash,
        ];
        if (rough > 0) {
          const ns = noise3(q[0] * 7.3, q[1] * 7.3, q[2] * 7.3) * rough;
          q = [q[0] + (a[0] * x + b[0] * y) * ns, q[1] + (a[1] * x + b[1] * y) * ns, q[2] + (a[2] * x + b[2] * y) * ns];
        }
        pts.push(q);
      }
      loops.push(this.ring(pts));
    }

    const r0 = Array.isArray(radii) ? radii[0] : radii;
    const ulen = Math.max(1, Math.round((TAU * r0) / tile));
    const total = closed ? count : count - 1;
    const length = dist[dist.length - 1] + (closed ? vLen(vSub(path[0], path[count - 1])) : 0);
    const fit = closed ? (Math.max(1, Math.round(length / tile)) * tile) / length : 1.0;

    for (let k = 0; k < total; k++) {
      const a = loops[k];
      const b = loops[(k + 1) % count];
      const ua = (dist[k] * fit) / tile;
      const ub = ((k + 1 < count ? dist[k + 1] : length) * fit) / tile;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const v0 = (ulen * i) / n;
        const v1 = (ulen * (i + 1)) / n;
        this.face(
          [a[i], a[j], b[j], b[i]],
          [
            [ua, v0],
            [ua, v1],
            [ub, v1],
            [ub, v0],
          ],
          mat
        );
      }
    }
    if (!closed) {
      const cm = capMat ?? mat;
      this.cap(loops[0], path[0], cm, 1, tile);
      this.cap(loops[loops.length - 1], path[count - 1], cm, 1, tile);
    }
  }

  build(name: string, clayMat: THREE.Material): {
    mesh: THREE.Mesh;
    wire: THREE.LineSegments;
    stats: MeshStats;
  } {
    // Track unique undirected edges of polygons (real quad wireframe)
    const edgeSet = new Set<string>();
    const edgePositions: number[] = [];

    // Group triangles per material slot
    const matCount = this.used.length;
    const posPerMat: number[][] = Array.from({ length: matCount }, () => []);
    const uvPerMat: number[][] = Array.from({ length: matCount }, () => []);

    let quads = 0;
    let tris = 0;

    for (let fi = 0; fi < this.faces.length; fi++) {
      const f = this.faces[fi];
      const fuv = this.uvs[fi];
      const mi = this.mats[fi];
      const n = f.length;
      if (n === 4) quads++;
      tris += n - 2;

      // Record unique polygon edges (no diagonals inside quads)
      for (let i = 0; i < n; i++) {
        const a = f[i];
        const b = f[(i + 1) % n];
        const lo = a < b ? a : b;
        const hi = a < b ? b : a;
        const key = `${lo}_${hi}`;
        if (!edgeSet.has(key)) {
          edgeSet.add(key);
          const va = b2t(this.verts[a][0], this.verts[a][1], this.verts[a][2]);
          const vb = b2t(this.verts[b][0], this.verts[b][1], this.verts[b][2]);
          edgePositions.push(va[0], va[1], va[2], vb[0], vb[1], vb[2]);
        }
      }

      const pArr = posPerMat[mi];
      const uArr = uvPerMat[mi];
      // Fan triangulate
      for (let k = 1; k < n - 1; k++) {
        const idxs = [f[0], f[k], f[k + 1]];
        const uvs = [fuv[0], fuv[k], fuv[k + 1]];
        for (let t = 0; t < 3; t++) {
          const v = this.verts[idxs[t]];
          const tv = b2t(v[0], v[1], v[2]);
          pArr.push(tv[0], tv[1], tv[2]);
          uArr.push(uvs[t][0], uvs[t][1]);
        }
      }
    }

    // Merge into single BufferGeometry with material groups
    const totalFloats = posPerMat.reduce((s, a) => s + a.length, 0);
    const totalVerts = totalFloats / 3;
    const positions = new Float32Array(totalFloats);
    const uvs = new Float32Array(totalVerts * 2);
    const geometry = new THREE.BufferGeometry();

    let vOffset = 0;
    for (let mi = 0; mi < matCount; mi++) {
      const pArr = posPerMat[mi];
      const uArr = uvPerMat[mi];
      if (pArr.length === 0) continue;
      positions.set(pArr, vOffset * 3);
      uvs.set(uArr, vOffset * 2);
      const count = pArr.length / 3;
      geometry.addGroup(vOffset, count, mi);
      vOffset += count;
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    geometry.computeBoundingBox();

    // Ensure outward normals on closed shells using signed volume
    let signedVol = 0;
    for (let i = 0; i < totalVerts; i += 3) {
      const ax = positions[i * 3], ay = positions[i * 3 + 1], az = positions[i * 3 + 2];
      const bx = positions[(i + 1) * 3], by = positions[(i + 1) * 3 + 1], bz = positions[(i + 1) * 3 + 2];
      const cx = positions[(i + 2) * 3], cy = positions[(i + 2) * 3 + 1], cz = positions[(i + 2) * 3 + 2];
      signedVol += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
    }
    if (signedVol < 0) {
      for (let i = 0; i < totalVerts; i += 3) {
        // swap vertex 1 and 2
        for (let k = 0; k < 3; k++) {
          const i1 = (i + 1) * 3 + k;
          const i2 = (i + 2) * 3 + k;
          const tmp = positions[i1];
          positions[i1] = positions[i2];
          positions[i2] = tmp;
        }
        for (let k = 0; k < 2; k++) {
          const i1 = (i + 1) * 2 + k;
          const i2 = (i + 2) * 2 + k;
          const tmp = uvs[i1];
          uvs[i1] = uvs[i2];
          uvs[i2] = tmp;
        }
      }
      (geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      (geometry.getAttribute('uv') as THREE.BufferAttribute).needsUpdate = true;
      geometry.computeVertexNormals();
    }

    const mesh = new THREE.Mesh(geometry, this.used.length === 1 ? this.used[0] : this.used);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.originalMaterial = mesh.material;
    mesh.userData.clayMaterial = clayMat;

    const wireGeo = new THREE.BufferGeometry();
    wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgePositions, 3));
    const wireMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vec3 toEye = normalize(cameraPosition - worldPos.xyz);
          worldPos.xyz += toEye * 0.012;
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        void main() {
          gl_FragColor = vec4(0.04, 0.025, 0.015, 0.52);
        }
      `,
    });
    const wire = new THREE.LineSegments(wireGeo, wireMat);
    wire.name = `${name}_wire`;
    wire.visible = false;
    wire.renderOrder = 2;

    return {
      mesh,
      wire,
      stats: { faces: this.faces.length, quads, tris },
    };
  }
}

/**
 * Vertex-colored creature & prop builder ported from tools/creatures.py Part.
 * Converts Blender (x, y, z) to Three.js (x, z, -y) so front faces +Z.
 */
export class PartBuilder {
  private positions: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];

  private pushTri(a: Vec3, b: Vec3, c: Vec3, rgb: [number, number, number]): void {
    const ta = b2t(a[0], a[1], a[2]);
    const tb = b2t(b[0], b[1], b[2]);
    const tc = b2t(c[0], c[1], c[2]);
    const n = vNorm(vCross(vSub(tb, ta), vSub(tc, ta)));
    this.positions.push(ta[0], ta[1], ta[2], tb[0], tb[1], tb[2], tc[0], tc[1], tc[2]);
    this.normals.push(n[0], n[1], n[2], n[0], n[1], n[2], n[0], n[1], n[2]);
    // Convert sRGB palette values into linear vertex colors for Three.js
    const lr = Math.pow(rgb[0], 2.2);
    const lg = Math.pow(rgb[1], 2.2);
    const lb = Math.pow(rgb[2], 2.2);
    this.colors.push(lr, lg, lb, lr, lg, lb, lr, lg, lb);
  }

  private pushSmoothTri(
    a: Vec3,
    b: Vec3,
    c: Vec3,
    na: Vec3,
    nb: Vec3,
    nc: Vec3,
    rgb: [number, number, number]
  ): void {
    const ta = b2t(a[0], a[1], a[2]);
    const tb = b2t(b[0], b[1], b[2]);
    const tc = b2t(c[0], c[1], c[2]);
    const tna = b2t(na[0], na[1], na[2]);
    const tnb = b2t(nb[0], nb[1], nb[2]);
    const tnc = b2t(nc[0], nc[1], nc[2]);
    this.positions.push(ta[0], ta[1], ta[2], tb[0], tb[1], tb[2], tc[0], tc[1], tc[2]);
    this.normals.push(tna[0], tna[1], tna[2], tnb[0], tnb[1], tnb[2], tnc[0], tnc[1], tnc[2]);
    const lr = Math.pow(rgb[0], 2.2);
    const lg = Math.pow(rgb[1], 2.2);
    const lb = Math.pow(rgb[2], 2.2);
    this.colors.push(lr, lg, lb, lr, lg, lb, lr, lg, lb);
  }

  ball(c: Vec3, r: number | Vec3, rgb: [number, number, number], seg = 12, rings = 8): void {
    const rv: Vec3 = Array.isArray(r) ? r : [r, r, r];
    const grid: Vec3[][] = [];
    const ngrid: Vec3[][] = [];
    for (let j = 1; j < rings; j++) {
      const ph = (Math.PI * j) / rings;
      const row: Vec3[] = [];
      const nrow: Vec3[] = [];
      for (let i = 0; i < seg; i++) {
        const th = (TAU * i) / seg;
        const nx = Math.sin(ph) * Math.cos(th);
        const ny = Math.sin(ph) * Math.sin(th);
        const nz = -Math.cos(ph);
        row.push([c[0] + nx * rv[0], c[1] + ny * rv[1], c[2] + nz * rv[2]]);
        nrow.push(vNorm([nx / rv[0], ny / rv[1], nz / rv[2]]));
      }
      grid.push(row);
      ngrid.push(nrow);
    }
    const pBot: Vec3 = [c[0], c[1], c[2] - rv[2]];
    const pTop: Vec3 = [c[0], c[1], c[2] + rv[2]];
    const nBot: Vec3 = [0, 0, -1];
    const nTop: Vec3 = [0, 0, 1];

    for (let j = 0; j < grid.length - 1; j++) {
      for (let i = 0; i < seg; i++) {
        const ni = (i + 1) % seg;
        this.pushSmoothTri(grid[j][i], grid[j][ni], grid[j + 1][ni], ngrid[j][i], ngrid[j][ni], ngrid[j + 1][ni], rgb);
        this.pushSmoothTri(grid[j][i], grid[j + 1][ni], grid[j + 1][i], ngrid[j][i], ngrid[j + 1][ni], ngrid[j + 1][i], rgb);
      }
    }
    for (let i = 0; i < seg; i++) {
      const ni = (i + 1) % seg;
      this.pushSmoothTri(pBot, grid[0][ni], grid[0][i], nBot, ngrid[0][ni], ngrid[0][i], rgb);
      const last = grid.length - 1;
      this.pushSmoothTri(pTop, grid[last][i], grid[last][ni], nTop, ngrid[last][i], ngrid[last][ni], rgb);
    }
  }

  tube(pts: Vec3[], radii: number[], rgb: [number, number, number], seg = 8): void {
    const loops: Vec3[][] = [];
    const nloops: Vec3[][] = [];
    let prevA: Vec3 | null = null;
    for (let i = 0; i < pts.length; i++) {
      const d = vNorm(vSub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]));
      let a = vOrthogonal(d);
      if (prevA) {
        const dot = vDot(prevA, d);
        const proj: Vec3 = [prevA[0] - d[0] * dot, prevA[1] - d[1] * dot, prevA[2] - d[2] * dot];
        if (vLen(proj) > 0.001) a = vNorm(proj);
      }
      prevA = a;
      const b = vNorm(vCross(d, a));
      const r = radii[i];
      const loop: Vec3[] = [];
      const nloop: Vec3[] = [];
      for (let s = 0; s < seg; s++) {
        const th = (TAU * s) / seg;
        const c = Math.cos(th);
        const sn = Math.sin(th);
        const radial: Vec3 = [a[0] * c + b[0] * sn, a[1] * c + b[1] * sn, a[2] * c + b[2] * sn];
        loop.push([pts[i][0] + radial[0] * r, pts[i][1] + radial[1] * r, pts[i][2] + radial[2] * r]);
        nloop.push(radial);
      }
      loops.push(loop);
      nloops.push(nloop);
    }

    for (let i = 0; i < loops.length - 1; i++) {
      for (let s = 0; s < seg; s++) {
        const ns = (s + 1) % seg;
        this.pushSmoothTri(loops[i][s], loops[i][ns], loops[i + 1][ns], nloops[i][s], nloops[i][ns], nloops[i + 1][ns], rgb);
        this.pushSmoothTri(loops[i][s], loops[i + 1][ns], loops[i + 1][s], nloops[i][s], nloops[i + 1][ns], nloops[i + 1][s], rgb);
      }
    }
    // caps
    const cStart = pts[0];
    const cEnd = pts[pts.length - 1];
    for (let s = 0; s < seg; s++) {
      const ns = (s + 1) % seg;
      this.pushTri(cStart, loops[0][ns], loops[0][s], rgb);
      this.pushTri(cEnd, loops[loops.length - 1][s], loops[loops.length - 1][ns], rgb);
    }
  }

  slab(pts: Vec3[], rgb: [number, number, number]): void {
    const n = pts.length / 2;
    const bot = pts.slice(0, n);
    const top = pts.slice(n);
    for (let i = 1; i < n - 1; i++) {
      this.pushTri(bot[0], bot[i + 1], bot[i], rgb);
      this.pushTri(top[0], top[i], top[i + 1], rgb);
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.pushTri(bot[i], bot[j], top[j], rgb);
      this.pushTri(bot[i], top[j], top[i], rgb);
    }
  }

  box(a: Vec3, b: Vec3, rgb: [number, number, number]): void {
    const [x0, y0, z0] = a;
    const [x1, y1, z1] = b;
    this.slab(
      [
        [x0, y0, z0],
        [x1, y0, z0],
        [x1, y1, z0],
        [x0, y1, z0],
        [x0, y0, z1],
        [x1, y0, z1],
        [x1, y1, z1],
        [x0, y1, z1],
      ],
      rgb
    );
  }

  buildGeometry(pivotBlender: Vec3 = [0, 0, 0]): THREE.BufferGeometry {
    const tp = b2t(pivotBlender[0], pivotBlender[1], pivotBlender[2]);
    const pos = new Float32Array(this.positions.length);
    for (let i = 0; i < this.positions.length; i += 3) {
      pos[i] = this.positions[i] - tp[0];
      pos[i + 1] = this.positions[i + 1] - tp[1];
      pos[i + 2] = this.positions[i + 2] - tp[2];
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geo.computeBoundingSphere();
    return geo;
  }

  makeMesh(name: string, mat: THREE.Material, pivotBlender: Vec3 = [0, 0, 0]): THREE.Mesh {
    const mesh = new THREE.Mesh(this.buildGeometry(pivotBlender), mat);
    mesh.name = name;
    const tp = b2t(pivotBlender[0], pivotBlender[1], pivotBlender[2]);
    mesh.position.set(tp[0], tp[1], tp[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}

export { vAdd, vSub, vScale, vLerp, vNorm };
