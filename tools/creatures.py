"""Pests and village props for the game. Each root is moved apart here and re-centred in Godot.
Front faces -Y, lowest point at z=0 relative to the root."""
import bpy
import bmesh
import math
import random
from mathutils import Vector

random.seed(7)
TAU = math.tau
MATS = {}


def mat(name, rgb, rough=0.85):
    if name not in MATS:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        lin = [c ** 2.2 for c in rgb]
        b.inputs["Base Color"].default_value = (*lin, 1)
        b.inputs["Roughness"].default_value = rough
        b.inputs["Specular IOR Level"].default_value = 0.2
        MATS[name] = m
    return MATS[name]


def painted():
    if "Painted" not in bpy.data.materials:
        m = bpy.data.materials.new("Painted")
        m.use_nodes = True
        nodes = m.node_tree.nodes
        b = nodes["Principled BSDF"]
        b.inputs["Roughness"].default_value = 0.85
        b.inputs["Specular IOR Level"].default_value = 0.2
        col = nodes.new("ShaderNodeVertexColor")
        col.layer_name = "Col"
        m.node_tree.links.new(col.outputs["Color"], b.inputs["Base Color"])
    return bpy.data.materials["Painted"]


class Part:
    def __init__(self):
        self.bm = bmesh.new()
        self.mats = []

    def slot(self, m):
        if m not in self.mats:
            self.mats.append(m)
        return self.mats.index(m)

    def ball(self, c, r, m, seg=12, rings=8, rot=None):
        k = self.slot(m)
        grid = []
        r = Vector(r) if isinstance(r, (tuple, list)) else Vector((r, r, r))
        for j in range(1, rings):
            ph = math.pi * j / rings
            row = []
            for i in range(seg):
                th = TAU * i / seg
                p = Vector((math.sin(ph) * math.cos(th) * r.x, math.sin(ph) * math.sin(th) * r.y, -math.cos(ph) * r.z))
                if rot:
                    p.rotate(rot)
                row.append(self.bm.verts.new(Vector(c) + p))
            grid.append(row)
        poles = []
        for s in (-1, 1):
            p = Vector((0, 0, s * r.z))
            if rot:
                p.rotate(rot)
            poles.append(self.bm.verts.new(Vector(c) + p))
        faces = []
        for j in range(len(grid) - 1):
            for i in range(seg):
                n = (i + 1) % seg
                faces.append(self.bm.faces.new((grid[j][i], grid[j][n], grid[j + 1][n], grid[j + 1][i])))
        for i in range(seg):
            n = (i + 1) % seg
            faces.append(self.bm.faces.new((poles[0], grid[0][n], grid[0][i])))
            faces.append(self.bm.faces.new((poles[1], grid[-1][i], grid[-1][n])))
        for f in faces:
            f.material_index = k
            f.smooth = True

    def tube(self, pts, radii, m, seg=8):
        k = self.slot(m)
        pts = [Vector(p) for p in pts]
        loops = []
        for i, p in enumerate(pts):
            d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            a = d.orthogonal().normalized()
            if loops:
                a = prev_a - d * prev_a.dot(d)
                a.normalize()
            prev_a = a
            b = d.cross(a)
            r = radii[i]
            loops.append([self.bm.verts.new(p + (a * math.cos(TAU * s / seg) + b * math.sin(TAU * s / seg)) * r)
                          for s in range(seg)])
        faces = []
        for i in range(len(loops) - 1):
            for s in range(seg):
                n = (s + 1) % seg
                faces.append(self.bm.faces.new((loops[i][s], loops[i][n], loops[i + 1][n], loops[i + 1][s])))
        faces.append(self.bm.faces.new(loops[0][::-1]))
        faces.append(self.bm.faces.new(loops[-1]))
        for f in faces:
            f.material_index = k
            f.smooth = True

    def make(self, name, parent, pivot=(0, 0, 0)):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        for v in self.bm.verts:
            v.co -= Vector(pivot)
        # one vertex-coloured material per mesh keeps the draw calls low
        layer = self.bm.loops.layers.float_color.new("Col")
        colours = [tuple(m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value) for m in self.mats]
        for f in self.bm.faces:
            for loop in f.loops:
                loop[layer] = colours[f.material_index]
            f.material_index = 0
        me = bpy.data.meshes.new(name)
        self.bm.to_mesh(me)
        self.bm.free()
        me.materials.append(painted())
        o = bpy.data.objects.new(name, me)
        bpy.context.collection.objects.link(o)
        o.parent = parent
        o.location = pivot
        return o


def root(name, x):
    o = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(o)
    o.location = (x, 0, 0)
    return o


black = mat("Black", (0.04, 0.03, 0.03), 0.4)
white = mat("Ivory", (0.93, 0.89, 0.76), 0.6)

# ---- rat
rat = root("Rat", -4)
fur = mat("RatFur", (0.36, 0.31, 0.29))
pink = mat("RatPink", (0.85, 0.55, 0.52))
belly = mat("RatBelly", (0.66, 0.59, 0.52))
p = Part()
p.ball((0, 0.04, 0.17), (0.14, 0.23, 0.13), fur)
p.ball((0, 0.02, 0.135), (0.12, 0.2, 0.09), belly)
p.ball((0, -0.20, 0.20), (0.10, 0.13, 0.095), fur)
p.tube([(0, -0.27, 0.19), (0, -0.36, 0.17)], [0.06, 0.012], fur)
p.ball((0, -0.362, 0.17), 0.022, pink, 8, 6)
for s in (-1, 1):
    p.ball((s * 0.085, -0.17, 0.30), (0.062, 0.02, 0.062), pink)
    p.ball((s * 0.064, -0.272, 0.23), 0.022, black, 8, 6)
    for dz in (-0.01, 0.025):
        p.tube([(s * 0.03, -0.31, 0.175), (s * 0.17, -0.30, 0.175 + dz)], [0.004, 0.002], white, 4)
p.make("Body", rat)
p = Part()
p.tube([(0, 0.24, 0.15), (0, 0.36, 0.09), (0.04, 0.48, 0.07), (0.02, 0.60, 0.10), (-0.05, 0.68, 0.17)],
       [0.035, 0.028, 0.022, 0.016, 0.008], pink)
p.make("Tail", rat, (0, 0.24, 0.15))
for nm, sx, y in (("LegFL", 1, -0.12), ("LegFR", -1, -0.12), ("LegBL", 1, 0.17), ("LegBR", -1, 0.17)):
    p = Part()
    p.tube([(sx * 0.09, y, 0.14), (sx * 0.11, y, 0.03)], [0.04, 0.024], fur)
    p.ball((sx * 0.11, y - 0.025, 0.018), (0.03, 0.045, 0.018), pink, 8, 5)
    p.make(nm, rat, (sx * 0.09, y, 0.14))

# ---- rose-ringed parakeet (girawa)
bird = root("Parakeet", -2)
green = mat("Leaf", (0.30, 0.78, 0.20), 0.7)
dgreen = mat("DeepGreen", (0.08, 0.46, 0.22), 0.7)
yellow = mat("Lime", (0.72, 0.86, 0.25), 0.7)
red = mat("Beak", (0.92, 0.18, 0.10), 0.45)
blue = mat("TailBlue", (0.10, 0.55, 0.66), 0.7)
ring = mat("NeckRing", (0.85, 0.28, 0.36), 0.7)
p = Part()
p.ball((0, 0, 0.22), (0.11, 0.17, 0.12), green)
p.ball((0, -0.06, 0.18), (0.095, 0.11, 0.09), yellow)
p.ball((0, -0.14, 0.34), 0.092, green)
p.ball((0, -0.135, 0.295), (0.085, 0.085, 0.022), ring)
p.tube([(0, -0.20, 0.35), (0, -0.265, 0.345), (0, -0.285, 0.29)], [0.048, 0.036, 0.006], red)
for s in (-1, 1):
    p.ball((s * 0.067, -0.19, 0.37), 0.022, white, 8, 6)
    p.ball((s * 0.080, -0.20, 0.37), 0.013, black, 8, 6)
    p.tube([(s * 0.05, 0.0, 0.12), (s * 0.05, -0.02, 0.0)], [0.022, 0.016], ring, 6)
p.tube([(0, 0.12, 0.21), (0, 0.34, 0.15), (0, 0.55, 0.11)], [0.06, 0.035, 0.006], blue)
p.tube([(0, 0.12, 0.19), (0, 0.42, 0.12)], [0.045, 0.006], dgreen)
p.make("Body", bird)
for nm, s in (("WingL", 1), ("WingR", -1)):
    p = Part()
    p.ball((s * 0.23, 0.02, 0.27), (0.17, 0.11, 0.022), green)
    p.ball((s * 0.38, 0.07, 0.27), (0.17, 0.075, 0.014), dgreen)
    p.ball((s * 0.50, 0.12, 0.27), (0.10, 0.04, 0.010), blue)
    p.make(nm, bird, (s * 0.08, 0, 0.27))

# ---- toque macaque (rilawa)
monk = root("Macaque", 0)
coat = mat("MacaqueCoat", (0.62, 0.42, 0.22))
cap = mat("MacaqueCap", (0.36, 0.20, 0.09))
face = mat("MacaqueFace", (0.90, 0.66, 0.52))
cream = mat("MacaqueBelly", (0.86, 0.76, 0.56))
p = Part()
p.ball((0, 0.06, 0.45), (0.19, 0.27, 0.20), coat)
p.ball((0, -0.08, 0.52), (0.18, 0.18, 0.20), coat)
p.ball((0, -0.14, 0.47), (0.13, 0.13, 0.15), cream)
p.ball((0, -0.20, 0.76), (0.17, 0.155, 0.16), coat)
p.ball((0, -0.20, 0.88), (0.13, 0.13, 0.065), cap)
p.tube([(0, -0.2, 0.91), (0, -0.19, 0.97)], [0.07, 0.015], cap)
p.ball((0, -0.315, 0.75), (0.11, 0.065, 0.105), face)
p.ball((0, -0.36, 0.71), (0.072, 0.052, 0.05), face)
p.tube([(-0.035, -0.408, 0.695), (0.035, -0.408, 0.695)], [0.007, 0.007], black, 5)
for s in (-1, 1):
    p.ball((s * 0.045, -0.375, 0.79), 0.024, black, 8, 6)
    p.ball((s * 0.052, -0.392, 0.800), 0.008, white, 6, 4)
    p.ball((s * 0.175, -0.18, 0.78), (0.045, 0.03, 0.065), face)
p.make("Body", monk)
p = Part()
p.tube([(0, 0.29, 0.50), (0, 0.48, 0.55), (0, 0.62, 0.74), (0, 0.63, 0.97), (0, 0.52, 1.08), (0, 0.44, 1.02)],
       [0.055, 0.045, 0.04, 0.035, 0.03, 0.022], coat)
p.make("Tail", monk, (0, 0.29, 0.50))
for nm, sx, y, z in (("LegFL", 1, -0.12, 0.54), ("LegFR", -1, -0.12, 0.54), ("LegBL", 1, 0.18, 0.45), ("LegBR", -1, 0.18, 0.45)):
    p = Part()
    knee = (sx * 0.20, y + (-0.03 if y < 0 else -0.10), z * 0.55)
    p.tube([(sx * 0.13, y, z), knee, (sx * 0.19, y - 0.02, 0.05)], [0.085, 0.052, 0.038], coat)
    p.ball((sx * 0.19, y - 0.06, 0.035), (0.05, 0.085, 0.035), face, 8, 5)
    p.make(nm, monk, (sx * 0.13, y, z))

# ---- wild tusker
ele = root("Elephant", 3.5)
hide = mat("ElephantHide", (0.40, 0.37, 0.36), 0.95)
inner = mat("ElephantPink", (0.62, 0.45, 0.43), 0.95)
nail = mat("ElephantNail", (0.72, 0.67, 0.58), 0.8)
p = Part()
p.ball((0, 0.25, 1.55), (0.72, 1.05, 0.78), hide, 20, 14)
p.ball((0, -0.35, 1.68), (0.66, 0.6, 0.74), hide, 18, 12)
p.ball((0, 0.78, 1.55), (0.64, 0.6, 0.66), hide, 16, 12)
p.tube([(0, 1.30, 1.70), (0, 1.45, 1.30), (0, 1.47, 0.85)], [0.08, 0.05, 0.03], hide)
p.ball((0, 1.47, 0.78), (0.05, 0.05, 0.12), black)
p.make("Body", ele)
p = Part()
p.ball((0, -1.03, 2.05), (0.47, 0.45, 0.55), hide, 18, 12)
for s in (-1, 1):
    p.ball((s * 0.17, -1.08, 2.45), (0.24, 0.26, 0.20), hide)
    p.ball((s * 0.66, -0.82, 1.98), (0.40, 0.07, 0.56), hide, 16, 10)
    p.ball((s * 0.66, -0.875, 1.95), (0.28, 0.035, 0.42), inner, 16, 10)
    p.ball((s * 0.37, -1.36, 2.12), 0.052, black, 8, 6)
    p.tube([(s * 0.22, -1.30, 1.72), (s * 0.30, -1.62, 1.35), (s * 0.30, -1.95, 1.28), (s * 0.24, -2.14, 1.44)],
           [0.085, 0.066, 0.045, 0.008], white, 10)
p.tube([(0, -1.34, 2.00), (0, -1.58, 1.62), (0, -1.66, 1.18), (0, -1.64, 0.78), (0, -1.70, 0.48), (0, -1.90, 0.42)],
       [0.27, 0.19, 0.14, 0.11, 0.085, 0.065], hide, 14)
p.make("Head", ele, (0, -0.75, 1.95))
for nm, sx, y in (("LegFL", 1, -0.45), ("LegFR", -1, -0.45), ("LegBL", 1, 0.80), ("LegBR", -1, 0.80)):
    p = Part()
    p.tube([(sx * 0.42, y, 1.45), (sx * 0.43, y, 0.75), (sx * 0.43, y, 0.10), (sx * 0.43, y, 0.0)],
           [0.33, 0.21, 0.22, 0.24], hide, 14)
    for a in (-0.6, 0.0, 0.6):
        p.ball((sx * 0.43 + math.sin(a) * 0.22, y - math.cos(a) * 0.22, 0.07), (0.055, 0.035, 0.07), nail, 8, 6)
    p.make(nm, ele, (sx * 0.42, y, 1.25))

# ---- coconut palm
palm = root("Palm", 8)
trunk = mat("PalmTrunk", (0.47, 0.37, 0.26), 0.95)
ringc = mat("PalmRing", (0.34, 0.26, 0.18), 0.95)
leaf = mat("PalmLeaf", (0.24, 0.48, 0.13), 0.8)
leaf2 = mat("PalmLeafDry", (0.47, 0.55, 0.16), 0.8)
nut = mat("KingCoconut", (0.92, 0.56, 0.10), 0.6)
p = Part()
spine = [Vector((0.9 * (i / 14) ** 2, 0, 7.0 * i / 14)) for i in range(15)]
p.tube(spine, [0.25 - 0.11 * i / 14 for i in range(15)], trunk, 10)
for i in range(1, 14):
    r = 0.25 - 0.11 * i / 14
    p.tube([spine[i] - Vector((0, 0, 0.04)), spine[i] + Vector((0, 0, 0.04))], [r + 0.025, r + 0.012], ringc, 10)
top = spine[-1]
for i in range(11):
    a = TAU * i / 11 + random.random() * 0.3
    d = Vector((math.cos(a), math.sin(a), 0))
    side = Vector((-d.y, d.x, 0))
    lift = random.uniform(0.5, 1.5)
    L = random.uniform(2.6, 3.4)
    mid = [top + d * (L * t) + Vector((0, 0, lift * math.sin(t * 2.4) - 1.5 * t * t)) for t in [j / 9 for j in range(10)]]
    m = leaf if i % 4 else leaf2
    p.tube(mid, [0.05 * (1 - j / 10) + 0.008 for j in range(10)], m, 5)
    for j in range(1, 9):
        wid = 0.75 * math.sin(math.pi * (j + 0.6) / 10.5)
        for s in (-1, 1):
            a0 = mid[j]
            tip = a0 + side * (s * wid) + d * 0.35 + Vector((0, 0, -wid * 0.5))
            p.tube([a0, a0.lerp(tip, 0.5) + Vector((0, 0, 0.05)), tip], [0.035, 0.045, 0.004], m, 3)
for i in range(6):
    a = TAU * i / 6
    p.ball(top + Vector((math.cos(a) * 0.23, math.sin(a) * 0.23, -0.28)), (0.15, 0.15, 0.19), nut)
p.make("Body", palm)

# ---- wattle and daub hut
hut = root("Hut", 14)
daub = mat("Daub", (0.72, 0.52, 0.34), 0.95)
base = mat("MudPlinth", (0.56, 0.33, 0.21), 0.95)
thatch = mat("HutThatch", (0.66, 0.50, 0.24), 0.95)
thatch2 = mat("HutThatchDark", (0.52, 0.38, 0.17), 0.95)
wood = mat("HutWood", (0.27, 0.16, 0.09), 0.9)


def slab(p, pts, m):
    k = p.slot(m)
    vs = [p.bm.verts.new(q) for q in pts]
    n = len(vs) // 2
    faces = [p.bm.faces.new(vs[:n]), p.bm.faces.new(vs[n:][::-1])]
    for i in range(n):
        j = (i + 1) % n
        faces.append(p.bm.faces.new((vs[i], vs[i + n], vs[j + n], vs[j])))
    for f in faces:
        f.material_index = k


def box(p, a, b, m):
    x0, y0, z0 = a
    x1, y1, z1 = b
    slab(p, [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
             (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], m)


p = Part()
box(p, (-2.4, -1.7, 0), (2.4, 1.7, 0.35), base)
box(p, (-2.0, -1.2, 0.35), (2.0, 1.3, 2.1), daub)
box(p, (-0.45, -1.24, 0.35), (0.45, -1.2, 1.75), wood)
for x in (-1.45, 1.45):
    box(p, (x - 0.3, -1.24, 1.0), (x + 0.3, -1.2, 1.5), wood)
for x in (-2.15, -0.75, 0.75, 2.15):
    p.tube([(x, -1.6, 0.35), (x, -1.6, 1.95)], [0.07, 0.06], wood, 6)
for side in (-1, 1):
    for i, m in enumerate((thatch, thatch2, thatch)):
        t0, t1 = i / 3, (i + 1) / 3 + 0.04
        y0, z0 = side * (2.0 * (1 - t0)), 1.85 + 1.75 * t0 + 0.04 * i
        y1, z1 = side * max(2.0 * (1 - t1), -0.02), 1.85 + 1.75 * t1 + 0.04 * i
        quad = [(-2.7 + 0.45 * t0, y0, z0), (2.7 - 0.45 * t0, y0, z0), (2.7 - 0.45 * t1, y1, z1), (-2.7 + 0.45 * t1, y1, z1)]
        slab(p, quad + [(x, y, z + 0.14) for x, y, z in quad], m)
for x in (-1.98, 1.98):
    slab(p, [(x - 0.03, -1.2, 2.1), (x - 0.03, 1.2, 2.1), (x - 0.03, 0, 3.3),
             (x + 0.03, -1.2, 2.1), (x + 0.03, 1.2, 2.1), (x + 0.03, 0, 3.3)], daub)
p.tube([(-2.35, 0, 3.74), (2.35, 0, 3.74)], [0.14, 0.14], thatch2, 8)
p.make("Body", hut)

# ---- paddy clump
paddy = root("Paddy", 18)
stem = mat("PaddyStem", (0.62, 0.66, 0.20), 0.9)
ear = mat("PaddyEar", (0.90, 0.70, 0.24), 0.9)
p = Part()
for i in range(11):
    a = TAU * i / 11
    r0 = random.uniform(0.02, 0.09)
    h = random.uniform(0.35, 0.55)
    d = Vector((math.cos(a), math.sin(a), 0))
    pts = [d * r0, d * (r0 + 0.05) + Vector((0, 0, h * 0.7)), d * (r0 + 0.14) + Vector((0, 0, h))]
    p.tube(pts, [0.012, 0.008, 0.004], stem, 3)
    p.tube([pts[2], pts[2] + d * 0.07 + Vector((0, 0, -0.03)), pts[2] + d * 0.10 + Vector((0, 0, -0.13))],
           [0.008, 0.024, 0.004], ear, 4)
p.make("Body", paddy)
