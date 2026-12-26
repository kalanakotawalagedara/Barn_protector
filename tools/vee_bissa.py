"""Vee bissa: a 16th-century Sri Lankan raised village grain barn, built from scratch.

Run with blender_run. Z is up, the front faces -Y, the origin is bottom-centre.
Every sub-mesh is made only of closed (watertight) shells, quads wherever possible.
All textures are computed here with numpy; none holds any light or shadow.
"""
import bpy
import bmesh
import json
import math
import os
import struct
import numpy as np
from mathutils import Vector, noise

TAU = math.tau
rng = np.random.default_rng(1562)

# ---------------------------------------------------------------- textures

def vnoise(size, cx, cy, seed):
    """Tileable value noise, cx by cy cells."""
    g = np.random.default_rng(seed).random((cy, cx))
    x = np.arange(size) * cx / size
    y = np.arange(size) * cy / size
    x0 = x.astype(int) % cx
    y0 = y.astype(int) % cy
    fx = x - np.floor(x)
    fy = y - np.floor(y)
    fx = fx * fx * (3 - 2 * fx)
    fy = fy * fy * (3 - 2 * fy)
    x1 = (x0 + 1) % cx
    y1 = (y0 + 1) % cy
    a = g[np.ix_(y0, x0)] * (1 - fx) + g[np.ix_(y0, x1)] * fx
    b = g[np.ix_(y1, x0)] * (1 - fx) + g[np.ix_(y1, x1)] * fx
    return a * (1 - fy)[:, None] + b * fy[:, None]


def fbm(size, cx, cy, seed, octaves=4):
    out = np.zeros((size, size))
    amp, total = 1.0, 0.0
    for o in range(octaves):
        out += amp * vnoise(size, cx << o, cy << o, seed + o * 17)
        total += amp
        amp *= 0.55
    return out / total


def mix(a, b, t):
    a = np.asarray(a, float)
    b = np.asarray(b, float)
    return a + (b - a) * np.clip(t, 0, 1)[..., None]


def shade(colour, factor):
    return np.clip(colour * factor[..., None], 0, 1)


def strokes(size, count, length, width, angle, spread, seed):
    """Tileable thin strokes (straw, fibres). Returns (coverage, tone)."""
    r = np.random.default_rng(seed)
    cover = np.zeros((size, size))
    tone = np.zeros((size, size))
    n = int(length)
    t = np.linspace(-0.5, 0.5, n * 2)
    for _ in range(count):
        cx, cy = r.random() * size, r.random() * size
        a = angle + r.normal() * spread
        L = length * (0.6 + r.random() * 0.8)
        v = r.random()
        px = cx + np.cos(a) * t * L
        py = cy + np.sin(a) * t * L
        for w in range(-width, width + 1):
            prof = 1.0 - (w / (width + 1)) ** 2
            ix = np.round(px - np.sin(a) * w).astype(int) % size
            iy = np.round(py + np.cos(a) * w).astype(int) % size
            cover[iy, ix] = prof
            tone[iy, ix] = v
    return cover, tone


def tex_granite():
    s = 512
    big = fbm(s, 4, 4, 1)
    mid = fbm(s, 16, 16, 2)
    fine = vnoise(s, 256, 256, 3)
    col = mix((0.36, 0.33, 0.29), (0.55, 0.52, 0.46), (big - 0.35) * 2.4)
    col = mix(col, (0.45, 0.37, 0.28), (mid - 0.55) * 4)
    col = mix(col, (0.19, 0.18, 0.17), (vnoise(s, 200, 200, 4) - 0.72) * 6)
    col = mix(col, (0.72, 0.69, 0.63), (vnoise(s, 160, 160, 5) - 0.76) * 6)
    col = mix(col, (0.44, 0.46, 0.33), (fbm(s, 6, 6, 8) - 0.62) * 5)  # pale lichen
    height = mid * 0.6 + big * 0.5 + fine * 0.25
    return col, height, 5.0


def tex_wood():
    s = 512
    warp = fbm(s, 3, 6, 11) * 9
    y = np.arange(s)[:, None] / s
    grain = np.sin((y * 34 + warp) * TAU) * 0.5 + 0.5
    fine = vnoise(s, 8, 256, 12)
    col = mix((0.17, 0.095, 0.05), (0.34, 0.20, 0.105), grain ** 2 * 0.7 + fine * 0.5 - 0.15)
    col = mix(col, (0.42, 0.29, 0.17), (vnoise(s, 6, 128, 13) - 0.66) * 3)
    crack = np.clip((vnoise(s, 5, 90, 14) - 0.74) * 8, 0, 1)
    col = mix(col, (0.07, 0.04, 0.025), crack)
    return col, grain * 0.25 + fine * 0.35 - crack * 0.8, 3.0


def tex_clay():
    s = 1024
    big = fbm(s, 5, 5, 21)
    smear = fbm(s, 4, 48, 22, 3)          # horizontal hand-smoothing streaks
    mid = fbm(s, 20, 20, 23)
    col = mix((0.52, 0.255, 0.14), (0.66, 0.36, 0.205), (big - 0.3) * 2.0)
    col = mix(col, (0.43, 0.20, 0.115), (mid - 0.52) * 2.4)
    col = shade(col, 0.90 + smear * 0.2)
    pores = np.clip((vnoise(s, 320, 320, 24) - 0.76) * 6, 0, 1)
    col = mix(col, (0.27, 0.12, 0.07), pores * 0.75)
    grit = np.clip((vnoise(s, 400, 400, 25) - 0.82) * 8, 0, 1)
    col = mix(col, (0.74, 0.52, 0.35), grit * 0.6)
    cover, _ = strokes(s, 260, 22, 0, 0.0, 0.8, 26)   # chaff in the plaster
    col = mix(col, (0.80, 0.60, 0.33), cover * 0.55)
    height = smear * 1.1 + mid * 0.5 - pores * 0.55 + grit * 0.3 + cover * 0.2
    return col, height, 4.0


def tex_bamboo():
    """Flat plaited bamboo splints: an over-two under-two twill."""
    s = 512
    n = 16
    y, x = np.mgrid[0:s, 0:s].astype(float)
    u, v = x / s * n, y / s * n
    iu, iv = np.floor(u).astype(int), np.floor(v).astype(int)
    fu, fv = u - iu, v - iv
    over = ((iu + iv) % 4) < 2
    across = np.where(over, fv, fu)
    round_ = np.sin(np.clip(across, 0.04, 0.96) * math.pi)
    ids = np.where(over, iv * 31 % 16, iu * 17 % 16 + 16)
    tone = np.random.default_rng(31).random(32)[ids]
    col = mix((0.60, 0.45, 0.24), (0.82, 0.67, 0.41), tone)
    fibre = np.where(over, vnoise(s, 8, 256, 32), vnoise(s, 256, 8, 33))
    col = shade(col, 0.82 + fibre * 0.34)
    gap = np.clip((0.09 - np.minimum(across, 1 - across)) * 14, 0, 1)
    col = mix(col, (0.30, 0.20, 0.10), gap)
    return col, round_ * 1.4 + fibre * 0.25, 5.0


def tex_straw():
    """Dry straw lying down the slope (v axis)."""
    s = 1024
    base = fbm(s, 24, 4, 41)
    col = mix((0.40, 0.27, 0.11), (0.60, 0.45, 0.19), base)
    height = base * 0.3
    layers = [(2600, (0.45, 0.30, 0.12), (0.68, 0.50, 0.21), 0.4),
              (2400, (0.62, 0.46, 0.19), (0.84, 0.67, 0.31), 0.7),
              (900, (0.76, 0.60, 0.28), (0.93, 0.79, 0.45), 1.0)]
    for i, (count, lo, hi, h) in enumerate(layers):
        cover, tone = strokes(s, count, 130, 1, math.pi / 2, 0.075, 42 + i)
        col = np.where(cover[..., None] > 0, mix(lo, hi, tone) * (0.78 + 0.22 * cover[..., None]), col)
        height = np.where(cover > 0, h + cover * 0.5, height)
    col = shade(col, 0.9 + 0.2 * fbm(s, 6, 6, 47))
    return col, height, 2.6


def tex_cadjan():
    """Plaited coconut fronds: leaflets woven diagonally from a midrib."""
    s = 1024
    y, x = np.mgrid[0:s, 0:s].astype(float)
    n = 14
    a = (x + y) / s * n
    b = (x - y) / s * n
    ia, ib = np.floor(a).astype(int), np.floor(b).astype(int)
    over = ((ia + ib) % 2) == 0
    across = np.where(over, a - ia, b - ib)
    ids = np.where(over, ib % n, ia % n + n)
    tone = np.random.default_rng(51).random(2 * n)[ids]
    col = mix((0.50, 0.36, 0.14), (0.74, 0.58, 0.27), tone)
    veins = np.sin(across * math.pi * 7) * 0.5 + 0.5
    col = shade(col, 0.86 + veins * 0.16 + fbm(s, 12, 12, 52) * 0.14)
    gap = np.clip((0.07 - np.minimum(across, 1 - across)) * 18, 0, 1)
    col = mix(col, (0.24, 0.16, 0.07), gap)
    rib = np.abs(((y / s * 2) % 1.0) - 0.5)
    ribm = np.clip((0.035 - rib) * 90, 0, 1)
    col = mix(col, (0.46, 0.31, 0.13), ribm)
    height = np.sin(np.clip(across, 0.03, 0.97) * math.pi) + veins * 0.15 + ribm * 1.2
    return col, height, 3.5


def tex_coir():
    s = 512
    y, x = np.mgrid[0:s, 0:s].astype(float)
    twist = ((x / s * 8 + y / s * 3) % 1.0)
    strand = np.sin(twist * math.pi)
    col = mix((0.18, 0.11, 0.06), (0.45, 0.29, 0.15), strand)
    cover, tone = strokes(s, 2200, 26, 0, 1.1, 0.7, 61)
    col = np.where(cover[..., None] > 0, mix((0.30, 0.19, 0.09), (0.62, 0.45, 0.25), tone), col)
    return col, strand * 1.5 + cover * 0.5, 4.0


TMP = "/tmp/vee_bissa_tex"
os.makedirs(TMP, exist_ok=True)


def save_image(name, rgb, data=False):
    size = rgb.shape[0]
    img = bpy.data.images.new(name + "_raw", size, size, alpha=False)
    rgba = np.ones((size, size, 4), np.float32)
    rgba[..., :3] = np.clip(rgb, 0, 1)
    img.pixels.foreach_set(rgba.ravel())
    path = os.path.join(TMP, name + ".jpg")
    scene = bpy.context.scene
    scene.render.image_settings.file_format = "JPEG"
    img.filepath_raw = path
    img.file_format = "JPEG"
    img.save(quality=88)
    bpy.data.images.remove(img)
    out = bpy.data.images.load(path)
    out.name = name
    if data:
        out.colorspace_settings.name = "Non-Color"
    out.pack()
    return out


def material(name, maker, roughness, strength=1.0):
    col, height, bump = maker()
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * bump * 0.5
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * bump * 0.5
    nrm = np.dstack((-dx, -dy, np.ones_like(height)))
    nrm /= np.linalg.norm(nrm, axis=2)[..., None]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Specular IOR Level"].default_value = 0.25
    t = nodes.new("ShaderNodeTexImage")
    t.image = save_image(name.lower() + "_albedo", col)
    links.new(t.outputs["Color"], bsdf.inputs["Base Color"])
    tn = nodes.new("ShaderNodeTexImage")
    tn.image = save_image(name.lower() + "_normal", nrm * 0.5 + 0.5, True)
    nm = nodes.new("ShaderNodeNormalMap")
    nm.inputs["Strength"].default_value = strength
    links.new(tn.outputs["Color"], nm.inputs["Color"])
    links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


GRANITE = material("WeatheredGranite", tex_granite, 0.93)
WOOD = material("UmberJakWood", tex_wood, 0.82)
CLAY = material("AnthillClayPlaster", tex_clay, 0.95)
BAMBOO = material("AgedBamboo", tex_bamboo, 0.76)
STRAW = material("DryStrawThatch", tex_straw, 0.92)
CADJAN = material("WovenCadjan", tex_cadjan, 0.90)
COIR = material("CoirRope", tex_coir, 0.97)

# ---------------------------------------------------------------- mesh builder


class Builder:
    def __init__(self):
        self.verts, self.faces, self.uvs, self.mats, self.used = [], [], [], [], []

    def slot(self, mat):
        if mat not in self.used:
            self.used.append(mat)
        return self.used.index(mat)

    def v(self, co):
        self.verts.append(Vector(co))
        return len(self.verts) - 1

    def ring(self, points):
        return [self.v(p) for p in points]

    def face(self, idx, uv, mat):
        self.faces.append(idx)
        self.uvs.append(uv)
        self.mats.append(self.slot(mat))

    def band(self, a, b, va, vb, mat, ulen):
        """Quads between two closed loops of equal length. ulen: u span once round."""
        n = len(a)
        for i in range(n):
            j = (i + 1) % n
            u0, u1 = ulen * i / n, ulen * (i + 1) / n
            self.face((a[i], a[j], b[j], b[i]), ((u0, va), (u1, va), (u1, vb), (u0, vb)), mat)

    def cap(self, loop, centre, mat, steps=2, scale=1.0, bulge=Vector((0, 0, 0))):
        """Close a loop with concentric quad rings and a small fan."""
        centre = Vector(centre)
        pts = [self.verts[i].copy() for i in loop]
        e1 = (pts[0] - centre).normalized()
        nrm = e1.cross(pts[len(pts) // 4] - centre).normalized()
        e2 = nrm.cross(e1)

        def uv(i):
            d = self.verts[i] - centre
            return (d.dot(e1) / scale, d.dot(e2) / scale)

        prev = loop
        n = len(loop)
        for s in range(1, steps + 1):
            t = 1.0 - s / (steps + 1)
            cur = self.ring([centre + (p - centre) * t + bulge * (1 - t * t) for p in pts])
            for i in range(n):
                j = (i + 1) % n
                q = (prev[i], prev[j], cur[j], cur[i])
                self.face(q, tuple(uv(k) for k in q), mat)
            prev = cur
        c = self.v(centre + bulge)
        for i in range(n):
            t = (prev[i], prev[(i + 1) % n], c)
            self.face(t, tuple(uv(k) for k in t), mat)

    def tube(self, path, radii, n, mat, tile=0.5, closed=False, power=2.0, rough=0.0,
             up=Vector((0, 0, 1)), cap_mat=None, squash=1.0):
        """Sweep a (super)elliptic section along a path; capped unless closed."""
        path = [Vector(p) for p in path]
        count = len(path)
        loops, dist = [], [0.0]
        for i in range(1, count):
            dist.append(dist[-1] + (path[i] - path[i - 1]).length)
        for k, p in enumerate(path):
            if closed:
                d = path[(k + 1) % count] - path[(k - 1) % count]
            else:
                d = path[min(k + 1, count - 1)] - path[max(k - 1, 0)]
            d.normalize()
            ref = up if abs(d.dot(up)) < 0.95 else Vector((1, 0, 0))
            a = ref.cross(d).normalized()
            b = d.cross(a).normalized()
            r = radii[k] if isinstance(radii, (list, tuple)) else radii
            pts = []
            for i in range(n):
                th = TAU * (i + 0.5) / n
                c, s = math.cos(th), math.sin(th)
                e = 2.0 / power
                x = math.copysign(abs(c) ** e, c)
                y = math.copysign(abs(s) ** e, s)
                q = p + a * (x * r) + b * (y * r * squash)
                if rough:
                    q += (a * x + b * y) * noise.noise(q * 7.3) * rough
                pts.append(q)
            loops.append(self.ring(pts))
        r0 = radii[0] if isinstance(radii, (list, tuple)) else radii
        ulen = max(1.0, round(TAU * r0 / tile))
        # u runs along the length (wood grain, rope twist), v goes round
        total = count if closed else count - 1
        length = dist[-1] + ((path[0] - path[-1]).length if closed else 0.0)
        if closed:
            fit = max(1.0, round(length / tile)) * tile / length
        else:
            fit = 1.0
        for k in range(total):
            a, b = loops[k], loops[(k + 1) % count]
            ua = dist[k] * fit / tile
            ub = (dist[k + 1] if k + 1 < count else length) * fit / tile
            for i in range(n):
                j = (i + 1) % n
                v0, v1 = ulen * i / n, ulen * (i + 1) / n
                self.face((a[i], a[j], b[j], b[i]), ((ua, v0), (ua, v1), (ub, v1), (ub, v0)), mat)
        if not closed:
            cm = cap_mat or mat
            self.cap(loops[0], path[0], cm, 1, tile)
            self.cap(loops[-1], path[-1], cm, 1, tile)

    def make(self, name, parent, smooth_angle=0.75):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.verts, [], self.faces)
        for m in self.used:
            mesh.materials.append(m)
        layer = mesh.uv_layers.new(name="UVMap")
        li = 0
        for p in mesh.polygons:
            p.material_index = self.mats[p.index]
            for k in range(p.loop_total):
                layer.data[p.loop_start + k].uv = self.uvs[p.index][k]
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bad = [e for e in bm.edges if len(e.link_faces) != 2]
        assert not bad, f"{name}: {len(bad)} non-manifold edges"
        for f in bm.faces:
            f.smooth = True
        for e in bm.edges:
            f1, f2 = e.link_faces
            e.smooth = e.calc_face_angle(0.0) < smooth_angle and f1.material_index == f2.material_index
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        obj.parent = parent
        return obj


root = bpy.data.objects.new("VeeBissa", None)
bpy.context.collection.objects.link(root)

# ---------------------------------------------------------------- 1. stone pillars
PX, PY, PILLAR_TOP = 0.66, 0.58, 0.50
stone = Builder()
for k, (sx, sy) in enumerate([(-1, -1), (1, -1), (-1, 1), (1, 1)]):
    n, levels = 32, 9
    loops = []
    for li in range(levels):
        t = li / (levels - 1)
        z = PILLAR_TOP * t
        half = 0.215 - 0.075 * t
        if li in (0, levels - 1):
            half -= 0.014            # worn arrises
        pts = []
        for i in range(n):
            th = TAU * i / n
            c, s = math.cos(th), math.sin(th)
            x = math.copysign(abs(c) ** 0.42, c) * half
            y = math.copysign(abs(s) ** 0.42, s) * half
            p = Vector((sx * PX + x, sy * PY + y, z))
            q = p * 6.0 + Vector((k * 9.1, 0, 0))
            amp = 1.0 + noise.noise(q) * 0.17 + noise.noise(q * 2.7) * 0.08
            p.x = sx * PX + x * amp
            p.y = sy * PY + y * amp
            if 0 < li < levels - 1:
                p.z += noise.noise(q * 1.7) * 0.014
            pts.append(p)
        loops.append(stone.ring(pts))
    for li in range(levels - 1):
        stone.band(loops[li], loops[li + 1], li * PILLAR_TOP / 8 / 0.6,
                   (li + 1) * PILLAR_TOP / 8 / 0.6, GRANITE, 2.0)
    stone.cap(loops[0], (sx * PX, sy * PY, 0.0), GRANITE, 2, 0.6)
    stone.cap(loops[-1], (sx * PX, sy * PY, PILLAR_TOP), GRANITE, 2, 0.6)
stone.make("StonePillars", root, 0.55)

# ---------------------------------------------------------------- 2. sleepers and deck
timber = Builder()
SLEEP_H = 0.17
for sy in (-1, 1):
    path = [(x, sy * PY, PILLAR_TOP + SLEEP_H / 2) for x in np.linspace(-1.08, 1.08, 15)]
    timber.tube(path, SLEEP_H / 2, 20, WOOD, tile=0.9, power=5.0, rough=0.007, squash=1.0)
DECK_Z = PILLAR_TOP + SLEEP_H
POLE_R = 0.056
poles = 17
for i in range(poles):
    x = -0.928 + i * (1.856 / (poles - 1))
    half = 0.86 + rng.random() * 0.07
    r = POLE_R * (0.95 + rng.random() * 0.07)
    path = [(x + noise.noise(Vector((i * 3.1, y * 2, 0))) * 0.004, y, DECK_Z + r - 0.004)
            for y in np.linspace(-half, half, 9)]
    timber.tube(path, r, 10, WOOD, tile=0.7, power=2.6, rough=0.004)
DECK_TOP = DECK_Z + 2 * POLE_R - 0.008


def circle(cx, cy, cz, ax, ay, r, n):
    """A loop of points in the plane of unit vectors ax, ay."""
    c = Vector((cx, cy, cz))
    return [c + Vector(ax) * (math.cos(TAU * i / n) * r) + Vector(ay) * (math.sin(TAU * i / n) * r)
            for i in range(n)]


# coir lashings where the outer poles cross the sleepers
for sy in (-1, 1):
    for x in (-0.928, 0.928, -0.464, 0.464):
        for off in (-0.022, 0.022):
            sec = []
            zc = PILLAR_TOP + (SLEEP_H + 0.11) / 2
            for i in range(20):
                th = TAU * i / 20
                c, s = math.cos(th), math.sin(th)
                sec.append((x + off + 0.008 * s,
                            sy * PY + math.copysign(abs(c) ** 0.55, c) * 0.097,
                            zc + math.copysign(abs(s) ** 0.55, s) * 0.150))
            timber.tube(sec, 0.012, 6, COIR, tile=0.12, closed=True, up=Vector((1, 0, 0)))
timber.make("TimberSleepersDeck", root)

# ---------------------------------------------------------------- 3. clay silo body
Z0 = DECK_TOP
H = 2.40
KNOTS = [(0.03, 0.655), (0.18, 0.725), (0.50, 0.838), (0.82, 0.890), (1.08, 0.900),
         (1.40, 0.882), (1.72, 0.815), (1.98, 0.720), (2.18, 0.628), (2.28, 0.590)]


def catmull(h):
    k = KNOTS
    i = 0
    while i < len(k) - 2 and h > k[i + 1][0]:
        i += 1
    p0, p1, p2, p3 = k[max(i - 1, 0)], k[i], k[i + 1], k[min(i + 2, len(k) - 1)]
    t = (h - p1[0]) / (p2[0] - p1[0])
    m1 = (p2[1] - p0[1]) / (p2[0] - p0[0]) * (p2[0] - p1[0])
    m2 = (p3[1] - p1[1]) / (p3[0] - p1[0]) * (p2[0] - p1[0])
    t2, t3 = t * t, t * t * t
    return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2


profile = [(0.58, 0.0, 0), (0.635, 0.008, 0)]          # (radius, height, ring weight)
steps = 92
for i in range(steps + 1):
    h = 0.03 + (2.26 - 0.03) * i / steps
    weight = min(1.0, (h - 0.03) / 0.12, (2.26 - h) / 0.1)
    profile.append((catmull(h), h, max(weight, 0.0)))
# the thick access rim, its inner wall, the lid ledge and the recessed floor
profile += [(0.605, 2.285, 0), (0.622, 2.315, 0), (0.624, 2.352, 0), (0.612, 2.382, 0),
            (0.585, 2.398, 0), (0.540, 2.400, 0), (0.505, 2.392, 0), (0.482, 2.372, 0),
            (0.475, 2.345, 0), (0.473, 2.300, 0), (0.470, 2.288, 0), (0.425, 2.285, 0),
            (0.405, 2.265, 0), (0.400, 2.215, 0)]
SEG = 64
clay = Builder()
loops, vlen = [], [0.0]
for idx, (r, h, w) in enumerate(profile):
    pts = []
    ring_phase = (h / 0.165) % 1.0
    ridge = math.exp(-((ring_phase - 0.5) / 0.11) ** 2)
    for i in range(SEG):
        th = TAU * i / SEG
        q = Vector((math.cos(th) * r * 2.4, math.sin(th) * r * 2.4, h * 2.4))
        wob = noise.noise(q * 2.2) * 0.0045
        ridge_w = math.exp(-((((h + wob * 2.5 + noise.noise(q * 0.8) * 0.014) / 0.165) % 1.0 - 0.5) / 0.11) ** 2)
        rr = r + w * (ridge_w * 0.011 - 0.003 + noise.noise(q) * 0.011) + noise.noise(q * 4.0) * 0.0025
        pts.append((math.cos(th) * rr, math.sin(th) * rr, Z0 + h))
    loops.append(clay.ring(pts))
for i in range(1, len(profile)):
    vlen.append(vlen[-1] + math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]))
for i in range(len(profile) - 1):
    clay.band(loops[i], loops[i + 1], vlen[i] / 1.4, vlen[i + 1] / 1.4, CLAY, 4.0)
clay.cap(loops[0], (0, 0, Z0), CLAY, 5, 1.4)
clay.cap(loops[-1], (0, 0, Z0 + 2.215), CLAY, 4, 1.4)
clay.make("ClaySiloBody", root, 0.9)

# ---------------------------------------------------------------- 4. woven bamboo lid
lid = Builder()
LID_Z = Z0 + 2.287
LR = 0.458
n = 64
bottom = lid.ring(circle(0, 0, LID_Z, (1, 0, 0), (0, 1, 0), LR, n))
top = lid.ring(circle(0, 0, LID_Z + 0.062, (1, 0, 0), (0, 1, 0), LR, n))
lid.band(bottom, top, 0.0, 0.12, BAMBOO, 6.0)
lid.cap(bottom, (0, 0, LID_Z), BAMBOO, 4, 0.62)
lid.cap(top, (0, 0, LID_Z + 0.062), BAMBOO, 6, 0.62, Vector((0, 0, 0.012)))
lid.tube(circle(0, 0, LID_Z + 0.066, (1, 0, 0), (0, 1, 0), 0.437, 64), 0.026, 10, BAMBOO,
         tile=0.35, closed=True)
lid.tube(circle(0, 0, LID_Z + 0.074, (1, 0, 0), (0, 1, 0), 0.437, 64), 0.008, 6, COIR,
         tile=0.1, closed=True)
for off in (-0.11, 0.11):
    half = math.sqrt(0.43 ** 2 - off ** 2)
    lid.tube([(off, y, LID_Z + 0.078 + 0.008 * (1 - (y / half) ** 2)) for y in np.linspace(-half, half, 9)],
             0.017, 10, BAMBOO, tile=0.35)
lid.tube([(x, 0, LID_Z + 0.09 + 0.055 * math.sin(math.pi * (x + 0.15) / 0.3)) for x in np.linspace(-0.15, 0.15, 11)],
         0.016, 8, COIR, tile=0.12)
lid.make("BambooLid", root)

# ---------------------------------------------------------------- 5. roof struts
struts = Builder()
RIM_Z = Z0 + 2.37
RING_Z = 4.06
RING_R = 0.72
for i in range(8):
    a = TAU * (i + 0.5) / 8
    d = Vector((math.cos(a), math.sin(a), 0))
    p0 = d * 0.552 + Vector((0, 0, RIM_Z - 0.03))
    p1 = d * RING_R + Vector((0, 0, RING_Z))
    struts.tube([p0.lerp(p1, t) for t in (0, 0.25, 0.5, 0.75, 1.0)], [0.040, 0.038, 0.036, 0.034, 0.033],
                12, WOOD, tile=0.5, power=3.0, rough=0.003)
    for t in (0.90, 0.94):
        c = p0.lerp(p1, t)
        axis = (p1 - p0).normalized()
        e1 = axis.orthogonal().normalized()
        e2 = axis.cross(e1)
        struts.tube(circle(c.x, c.y, c.z, e1, e2, 0.042, 16), 0.011, 6, COIR, tile=0.1, closed=True)
struts.tube(circle(0, 0, RING_Z, (1, 0, 0), (0, 1, 0), RING_R, 64), 0.043, 12, WOOD, tile=0.8, closed=True)


def rafter_z(r):
    return 3.575 + (1.38 - r) * 0.79


for i in range(16):
    a = TAU * i / 16
    d = Vector((math.cos(a), math.sin(a), 0))
    r_in = 0.10 if i % 2 == 0 else 0.42
    pts = [d * r + Vector((0, 0, rafter_z(r))) for r in np.linspace(r_in, 1.40, 8)]
    struts.tube(pts, 0.029, 10, WOOD, tile=0.5, power=2.4, rough=0.003)
# king post gathers the rafters under the apex
struts.tube([(0, 0, z) for z in np.linspace(4.45, 4.90, 5)], 0.075, 14, WOOD, tile=0.6, power=3.0)
for i in range(4):                      # tie beams to the post
    a = TAU * i / 4 + TAU / 16
    d = Vector((math.cos(a), math.sin(a), 0))
    struts.tube([d * r + Vector((0, 0, RING_Z + (RING_R - r) / RING_R * 0.45)) for r in np.linspace(RING_R, 0.04, 6)],
                0.025, 8, WOOD, tile=0.5)
struts.make("RoofStruts", root)

# ---------------------------------------------------------------- 6. stepped thatch roof cap
roof = Builder()
TS = 144


class Layer:
    def __init__(self, r_out, z_out, r_in, z_in, thick, seed, mat, teeth):
        self.r_out, self.z_out, self.r_in, self.z_in = r_out, z_out, r_in, z_in
        self.thick, self.seed, self.mat, self.teeth = thick, seed, mat, teeth
        self.slant = math.hypot(r_out - r_in, z_in - z_out)

    def point(self, th, t, lift=0.0, ragged=True, crest=False):
        """Outer surface. t: 0 at the eave, 1 at the top. lift: along the normal."""
        r = self.r_out + (self.r_in - self.r_out) * t
        z = self.z_out + (self.z_in - self.z_out) * t
        q = Vector((math.cos(th) * 14, math.sin(th) * 14, self.seed))
        fade = max(0.0, 1.0 - t * 2.2)
        if ragged:
            jag = noise.noise(q * 2.3) * 0.040 + noise.noise(q * 5.1) * 0.022
            saw = abs(((th / TAU * self.teeth) % 1.0) - 0.5) * 2.0 if self.teeth else 0.0
            r += (jag - saw * 0.035) * fade * 0.75
            z -= (jag - saw * 0.035) * fade
        # straw bundles: rounded ridges running down the slope, and a sagging belly
        bundle = abs(math.sin(th * 26 + noise.noise(q) * 1.6 + self.seed))
        if crest:
            bundle = 0.9
        bulge = 0.024 * bundle * min(1.0, (1 - t) * 1.6) + 0.030 * math.sin(math.pi * min(t * 1.15, 1.0))
        bulge += noise.noise(Vector((q.x, q.y, t * 9 + self.seed))) * 0.012
        nr, nz = (self.z_in - self.z_out) / self.slant, (self.r_out - self.r_in) / self.slant
        r += nr * (bulge + lift)
        z += nz * (bulge + lift)
        return Vector((math.cos(th) * max(r, 0.0), math.sin(th) * max(r, 0.0), z))


def thatch_shell(layer, apex):
    """A closed, thick skirt of thatch: top surface, rounded eave and underside."""
    L = layer
    ts = [i / 10 for i in range(11)]
    nr, nz = (L.z_in - L.z_out) / L.slant, (L.r_out - L.r_in) / L.slant
    down = Vector((0, 0, L.thick / max(nz, 0.5)))
    top, under = [], []
    for t in ts:
        top.append(roof.ring([L.point(TAU * i / TS, t) for i in range(TS)]))
        pts = []
        for i in range(TS):
            th = TAU * i / TS
            r = L.r_out + (L.r_in - L.r_out) * t
            z = L.z_out + (L.z_in - L.z_out) * t
            p = L.point(th, t)
            flat = Vector((math.cos(th) * r, math.sin(th) * r, z)) - down
            if t == 0:
                flat = p - down
                flat.x *= 0.975
                flat.y *= 0.975
            pts.append(flat)
        under.append(roof.ring(pts))
    ulen = round(TAU * L.r_out / 0.9)
    for k in range(10):
        va, vb = ts[k] * L.slant / 0.9, ts[k + 1] * L.slant / 0.9
        roof.band(top[k], top[k + 1], va, vb, L.mat, ulen)
        roof.band(under[k], under[k + 1], va, vb, CADJAN, max(1, round(TAU * L.r_out / 1.3)))
    # the cut ends of the straw: a rounded, solid eave
    mid = []
    for i in range(TS):
        a, b = roof.verts[top[0][i]], roof.verts[under[0][i]]
        m = a.lerp(b, 0.5)
        out = Vector((a.x, a.y, 0)).normalized()
        m += out * (0.026 + noise.noise(Vector((i * 0.71, L.seed, 0))) * 0.016) + Vector((0, 0, -0.012))
        mid.append(roof.v(m))
    roof.band(top[0], mid, 0.0, 0.07, L.mat, ulen * 3)
    roof.band(mid, under[0], 0.07, 0.14, L.mat, ulen * 3)
    if apex:
        roof.cap(top[-1], (0, 0, L.z_in + 0.05), L.mat, 2, 0.9)
        roof.cap(under[-1], (0, 0, L.z_in - down.z + 0.03), CADJAN, 2, 1.0)
    else:
        roof.band(top[-1], under[-1], 0.0, 0.1, L.mat, ulen)


L1 = Layer(1.52, 3.66, 0.88, 4.17, 0.130, 1.7, CADJAN, 56)
L2 = Layer(1.16, 4.10, 0.56, 4.58, 0.135, 4.3, STRAW, 0)
L3 = Layer(0.78, 4.55, 0.05, 5.12, 0.125, 8.9, STRAW, 0)
thatch_shell(L1, False)
thatch_shell(L2, False)
thatch_shell(L3, True)

# coir bindings: hoops hugging each layer, and ties running down the slope
for L, hoops in ((L1, (0.17, 0.40)), (L2, (0.19, 0.43)), (L3, (0.15, 0.47, 0.70))):
    for t in hoops:
        roof.tube([L.point(TAU * i / 80, t, 0.014, False, True) for i in range(80)], 0.019, 7, COIR,
                  tile=0.16, closed=True)
for L, count, t0, t1 in ((L1, 16, 0.07, 0.50), (L2, 12, 0.08, 0.56), (L3, 8, 0.07, 0.86)):
    for i in range(count):
        th = TAU * (i + 0.5) / count
        roof.tube([L.point(th + 0.012 * math.sin(t * 9), t, 0.014, False, True) for t in np.linspace(t0, t1, 7)],
                  0.011, 6, COIR, tile=0.12)

# top knot: a tied sheaf closing the apex
knot = [(0.150, 4.90), (0.125, 4.99), (0.072, 5.06), (0.062, 5.10), (0.095, 5.17),
        (0.112, 5.23), (0.080, 5.28)]
kl = []
for k, (r, z) in enumerate(knot):
    z += 0.09
    pts = []
    for i in range(48):
        th = TAU * i / 48
        rr = r * (1.0 + 0.13 * abs(math.sin(th * 9 + k * 0.2)))
        pts.append((math.cos(th) * rr, math.sin(th) * rr, z))
    kl.append(roof.ring(pts))
for k in range(len(knot) - 1):
    roof.band(kl[k], kl[k + 1], k * 0.09, (k + 1) * 0.09, STRAW, 2)
roof.cap(kl[0], (0, 0, 4.97), STRAW, 2, 0.5)
roof.cap(kl[-1], (0, 0, 5.40), STRAW, 2, 0.5)
for z, r in ((5.152, 0.074), (5.182, 0.070)):
    roof.tube(circle(0, 0, z, (1, 0, 0), (0, 1, 0), r, 24), 0.017, 8, COIR, tile=0.1, closed=True)
roof.make("ThatchRoofCap", root, 0.95)

# ---------------------------------------------------------------- report + quad edges
meshes = [o for o in root.children if o.type == "MESH"]
report = {}
blob = bytearray()
blob += struct.pack("<I", len(meshes))
for o in meshes:
    me = o.data
    quads = sum(1 for p in me.polygons if len(p.vertices) == 4)
    tris = sum(len(p.vertices) - 2 for p in me.polygons)
    zs = [v.co.z for v in me.vertices]
    report[o.name] = dict(faces=len(me.polygons), quad_pct=round(100 * quads / len(me.polygons), 1),
                          tris=tris, zmin=round(min(zs), 3), zmax=round(max(zs), 3))
    name = o.name.encode()
    blob += struct.pack("<I", len(name)) + name
    blob += struct.pack("<III", len(me.polygons), quads, tris)
    blob += struct.pack("<I", len(me.edges) * 6)
    for e in me.edges:
        for vi in e.vertices:
            c = me.vertices[vi].co
            blob += struct.pack("<3f", c.x, c.z, -c.y)
open(os.path.join("tools", "barn_edges.bin"), "wb").write(blob)
silo = bpy.data.objects["ClaySiloBody"].data
print("REPORT", json.dumps(report))
print("SILO width", round(2 * max(math.hypot(v.co.x, v.co.y) for v in silo.vertices), 3),
      "height", round(max(v.co.z for v in silo.vertices) - min(v.co.z for v in silo.vertices), 3))
