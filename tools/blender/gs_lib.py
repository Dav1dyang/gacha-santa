# Shared helpers for the Gacha Santa models. These scripts run only in a Blender started for the job (in the
# background, with no file open: see alone()), never inside one somebody is working in, and they build
# once (see begin()): nothing here removes or remakes a build. Everything they make is named GS_..., lives
# in its own scene (GS_Models) and carries a mark.
#
# Axes: Blender is Z up and the site (three.js, glTF) is Y up. The exporter turns Blender (x, y, z) into
# (x, z, -y), so the front of every model faces Blender -Y and "up" is Blender +Z.
import math

import bmesh
import bpy
from mathutils import Matrix, Vector

PREFIX = 'GS_'
SCENE = PREFIX + 'Models'
MARK = 'gs_made'  # a custom property on every datablock these scripts create


def srgb(hex_color):
    """'#F59AB9' to linear RGB, which is what Blender materials and vertex colors hold."""
    h = hex_color.lstrip('#')
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return tuple(out)


def alone():
    """Stop unless this Blender was started for the job: in the background, with no saved file open.

    These scripts find and change data by name and by mark, and neither can prove who made a datablock: a
    copy somebody makes of one of our objects carries our mark along. So the scripts do not run where
    anybody's work is."""
    if not bpy.app.background or bpy.data.filepath:
        raise RuntimeError('Run this in a Blender of its own: blender --background --factory-startup --python <script>. '
                           'It does not run inside an open Blender or on a saved file (see docs/models.md).')


def begin():
    """Called once, before the first part is made. Stops if this Blender already holds anything named GS_...
    or marked as ours, whoever made it: a build happens once, in a Blender started for it. There is no
    removing and remaking, so these scripts never delete a datablock that was there before they ran."""
    alone()
    for kind in ('scenes', 'collections', 'objects', 'meshes', 'curves', 'materials', 'images', 'cameras', 'lights', 'worlds'):
        for block in getattr(bpy.data, kind):
            if block.name.startswith(PREFIX) or block.get(MARK):
                raise RuntimeError('%s is already in this Blender. Build once, in a clean one: '
                                   'blender --background --factory-startup --python <script>.' % block.name)


def own(block):
    """Mark a datablock as made by these scripts, so that mine() can tell it from one that only shares a name."""
    block[MARK] = 1
    return block


def mine(store, name):
    """The datablock of that name if these scripts made it, None if there is none. One of that name without
    the mark is not ours: the script stops, and neither uses it, changes it nor numbers a new one around it."""
    block = store.get(name)
    if block is not None and not block.get(MARK):
        raise RuntimeError('%s is already in this Blender and these scripts did not make it. '
                           'Start a clean one: blender --background --factory-startup.' % name)
    return block


def made(store, name):
    """The datablock GS_<name>, which these scripts must have made earlier in the run."""
    block = mine(store, PREFIX + name)
    if block is None:
        raise RuntimeError('%s%s has not been built' % (PREFIX, name))
    return block


def fresh(name):
    """The name for a new object, GS_<name>. Blender quietly numbers a second object of the same name, and
    the part would leave the file under the wrong one: stop instead."""
    full = PREFIX + name
    if bpy.data.objects.get(full) is not None:
        raise RuntimeError('%s is already in this Blender. Every part is built once, in a clean Blender.' % full)
    return full


def scene():
    alone()
    s = mine(bpy.data.scenes, SCENE)
    if not s:
        s = own(bpy.data.scenes.new(SCENE))
        s.unit_settings.system = 'NONE'  # the models are in the site's own units, not meters
    return s


def collection(name, parent=None):
    full = PREFIX + name
    c = mine(bpy.data.collections, full)
    if not c:
        c = own(bpy.data.collections.new(full))
        (parent or scene().collection).children.link(c)
    return c


def empty(name, coll, location=(0, 0, 0), parent=None):
    """A named point with no shape: where a part sits, and the point it turns about."""
    ob = own(bpy.data.objects.new(fresh(name), None))
    ob.empty_display_size = 0.15
    ob.location = location
    ob.parent = parent
    coll.objects.link(ob)
    return ob


def put(name, mesh, coll, material=None, parent=None):
    """Link a mesh into a collection as an object named GS_<name>.

    A mesh object never carries a position or a turn of its own: it hangs from an empty that does. The
    packing step rewrites mesh transforms when it shrinks the numbers, so only the empties can be trusted
    to say where a part sits and what it turns about."""
    ob = own(bpy.data.objects.new(fresh(name), mesh))
    ob.parent = parent
    coll.objects.link(ob)
    if material:
        mesh.materials.append(material)
    return ob


# ---------- geometry ----------
def lathe(name, profile, seg, uv, radius=None, close_seam=False, sharp=(), color=None, phase=0.0):
    """Revolve a profile about Z into a clean quad mesh with a UV layer.

    profile  list of (r, z), from one end to the other. A point with r == 0 becomes a single pole vertex.
    seg      steps around.
    uv       f(point: Vector, ring: int, turn: float 0..1, span: int) -> (u, v). Called once per face
             corner, so a wrap-around map gets a clean seam. span is the number of the strip of faces the
             corner belongs to (strip i lies between ring i and ring i + 1), so a map can change at a ring.
    radius   optional f(turn) -> scale applied to r, for shapes that are not perfectly round (rolled paper).
    close_seam  when radius() differs at turn 0 and turn 1, wall off the step between them.
    sharp    ring numbers whose edge loop should shade as a hard crease.
    color    optional f(span: int) -> linear (r, g, b) painted on one strip of faces.
    phase    turns the whole shape about Z, as a fraction of a full turn (moves where the seam sits).
    """
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.verify()
    col = bm.loops.layers.float_color.new('Color') if color else None
    open_seam = radius is not None
    cols = seg + 1 if open_seam else seg
    rings = []
    for (r, z) in profile:
        if r == 0:
            rings.append([bm.verts.new((0, 0, z))])
            continue
        ring = []
        for j in range(cols):
            turn = j / seg
            a = (turn + phase) * math.tau - math.pi / 2  # turn 0 is at the front (-Y), going counter-clockwise from above
            k = radius(turn) if radius else 1
            ring.append(bm.verts.new((r * k * math.cos(a), r * k * math.sin(a), z)))
        rings.append(ring)

    def corner(loop, ring, turn, span):
        loop[uvl].uv = uv(loop.vert.co, ring, turn, span)

    def paint(face, span):
        if col:
            rgb = color(span)
            for loop in face.loops:
                loop[col] = (*rgb, 1)

    for i in range(len(rings) - 1):
        a, b = rings[i], rings[i + 1]
        for j in range(seg):
            j2 = j + 1 if open_seam else (j + 1) % seg
            t0, t1 = j / seg, (j + 1) / seg
            if len(a) == 1 and len(b) == 1:
                continue
            if len(a) == 1:  # fan around the first pole
                f = bm.faces.new((a[0], b[j2], b[j]))
                where = [(i, (t0 + t1) / 2), (i + 1, t1), (i + 1, t0)]
            elif len(b) == 1:  # fan around the last pole
                f = bm.faces.new((a[j], a[j2], b[0]))
                where = [(i, t0), (i, t1), (i + 1, (t0 + t1) / 2)]
            else:
                f = bm.faces.new((a[j], a[j2], b[j2], b[j]))
                where = [(i, t0), (i, t1), (i + 1, t1), (i + 1, t0)]
            for loop, (ring, turn) in zip(f.loops, where):
                corner(loop, ring, turn, i)
            paint(f, i)
            f.smooth = True
    if open_seam and close_seam:
        for i in range(len(rings) - 1):
            a, b = rings[i], rings[i + 1]
            if len(a) == 1 or len(b) == 1:
                continue
            if (a[0].co - a[-1].co).length < 1e-6 and (b[0].co - b[-1].co).length < 1e-6:
                continue
            f = bm.faces.new((a[-1], a[0], b[0], b[-1]))
            for loop, (ring, turn) in zip(f.loops, [(i, 1), (i, 0), (i + 1, 0), (i + 1, 1)]):
                corner(loop, ring, turn, i)
            paint(f, i)
            f.smooth = False
    bm.normal_update()
    # The profile may run either way; make every face point outward.
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    for i in sharp:
        ring = rings[i]
        if len(ring) > 1:
            ring_set = set(ring)
            for v in ring:
                for e in v.link_edges:
                    if e.other_vert(v) in ring_set:
                        e.smooth = False
    mesh = own(bpy.data.meshes.new(PREFIX + name))
    bm.to_mesh(mesh)
    bm.free()
    if color:
        mesh.color_attributes.active_color = mesh.color_attributes['Color']
        mesh.color_attributes.render_color_index = 0
    return mesh


def sheet(name, nu, nv, point):
    """A bent rectangle of paper, nu quads across and nv up. point(u, v) gives a place in the site's axes
    for u and v from 0 to 1. Its UVs are the whole picture (u across, v up), so the page can paint it."""
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.verify()
    grid = [[bm.verts.new(site(point(i / nu, j / nv))) for i in range(nu + 1)] for j in range(nv + 1)]
    for j in range(nv):
        for i in range(nu):
            corners = ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))
            face = bm.faces.new([grid[b][a] for a, b in corners])
            face.smooth = True
            for loop, (a, b) in zip(face.loops, corners):
                loop[uvl].uv = (a / nu, b / nv)
    mesh = own(bpy.data.meshes.new(PREFIX + name))
    bm.to_mesh(mesh)
    bm.free()
    return mesh


def join(name, meshes):
    """Merge several meshes into one (same material, one draw call on the page)."""
    bm = bmesh.new()
    for m in meshes:
        bm.from_mesh(m)
    mesh = own(bpy.data.meshes.new(PREFIX + name))
    bm.to_mesh(mesh)
    bm.free()
    for m in meshes:
        bpy.data.meshes.remove(m)
    return mesh


def arc(cx, cz, r, a0, a1, steps):
    """Points on a circle in the profile plane, angles in degrees measured from +r toward +z."""
    out = []
    for i in range(steps + 1):
        a = math.radians(a0 + (a1 - a0) * i / steps)
        out.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    return out


# ---------- building in the site's axes ----------
# The machine is built the way site/toy3d.js describes it: x to the right, y up, z toward the viewer. Every
# point below is given in those axes and turned into Blender's as it is stored, so the numbers here can be
# read side by side with the ones in toy3d.js.
UV_UNIT = 2.56  # one UV square covers this many scene units on every part, so the clay grain is one size everywhere


def site(p):
    """A point in the site's axes as a Blender vector."""
    return Vector((p[0], -p[2], p[1]))


def circle(r, n, at=(0, 0, 0), axis='z', ry=None, start=0.0):
    """n points round a circle (an ellipse when ry is given), counter-clockwise seen from the end of the axis."""
    ry = r if ry is None else ry
    out = []
    for j in range(n):
        a = start + math.tau * j / n
        u, v = r * math.cos(a), ry * math.sin(a)
        p = {'z': (u, v, 0), 'y': (v, 0, u), 'x': (0, u, v)}[axis]
        out.append((at[0] + p[0], at[1] + p[1], at[2] + p[2]))
    return out


def revolve(profile, n, axis='z', at=(0, 0, 0)):
    """Rings for a turned shape. profile is a list of (r, h): distance from the axis and height along it.
    r == 0 makes a pole (a single point)."""
    rings = []
    for (r, h) in profile:
        lift = {'z': (0, 0, h), 'y': (0, h, 0), 'x': (h, 0, 0)}[axis]
        centre = (at[0] + lift[0], at[1] + lift[1], at[2] + lift[2])
        rings.append([centre] if r == 0 else circle(r, n, centre, axis))
    return rings


def arc2(cx, cy, r, a0, a1, steps):
    """Points on a circle in a flat (r, h) profile, angles in degrees."""
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / steps)), cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / steps))) for i in range(steps + 1)]


def rounded(w, h, r, steps=6, soft=True):
    """The outline of a rounded rectangle, counter-clockwise from the bottom left. soft corners are the
    quadratic curves the page has always drawn (a little squarer than a true arc); otherwise true arcs."""
    x, y = -w / 2, -h / 2
    corners = [((x + w - r, y), (x + w, y), (x + w, y + r)), ((x + w, y + h - r), (x + w, y + h), (x + w - r, y + h)),
               ((x + r, y + h), (x, y + h), (x, y + h - r)), ((x, y + r), (x, y), (x + r, y))]
    out = []
    for a, c, b in corners:
        for i in range(steps + 1):
            t = i / steps
            if soft:
                p = ((1 - t) ** 2 * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1])
            else:
                o = (a[0] + b[0] - c[0], a[1] + b[1] - c[1])  # the arc's center
                a0 = math.atan2(a[1] - o[1], a[0] - o[0])
                p = (o[0] + r * math.cos(a0 + t * math.pi / 2), o[1] + r * math.sin(a0 + t * math.pi / 2))
            if not out or math.dist(p, out[-1]) > 1e-9:  # a corner as wide as the plate ends where the next one starts
                out.append(p)
    if math.dist(out[0], out[-1]) < 1e-9:
        out.pop()
    return out


def grow(outline, d):
    """A closed flat outline pushed outward by d (inward when negative), point for point."""
    n = len(outline)
    out = []
    for i, p in enumerate(outline):
        a, b = outline[i - 1], outline[(i + 1) % n]
        e1 = (p[0] - a[0], p[1] - a[1])
        e2 = (b[0] - p[0], b[1] - p[1])
        nx, ny = 0.0, 0.0
        for e in (e1, e2):
            length = math.hypot(*e)
            if length > 1e-9:
                nx += e[1] / length
                ny -= e[0] / length
        length = math.hypot(nx, ny) or 1
        out.append((p[0] + nx / length * d, p[1] + ny / length * d))
    return out


class Piece:
    """One lump of geometry, built in the site's axes. It gets its UVs and its smooth and hard edges when
    it is done(), and only then is it moved to where it belongs."""

    def __init__(self, uv_scale=1.0):
        self.bm = bmesh.new()
        self.uvl = self.bm.loops.layers.uv.verify()
        self.flat = self.bm.faces.layers.int.new('gs_flat')  # 1: this face takes its UVs from a flat projection
        self.col = None
        self.uv_scale = uv_scale

    def _paint(self, face, color):
        if color is None:
            return
        if self.col is None:
            self.col = self.bm.loops.layers.float_color.new('Color')
        for loop in face.loops:
            loop[self.col] = (*srgb(color), 1)

    def loft(self, rings, closed=True, flat=False, color=None, colors=None):
        """Join a stack of rings with quads. Every ring has the same number of points, or is one point (a
        pole, joined with triangles). Rings that run counter-clockwise about the way the stack advances
        face outward. flat: UVs by projection instead of unrolling. colors: one color per strip of faces."""
        n = max(len(r) for r in rings)
        vs = [[self.bm.verts.new(site(p)) for p in ring] for ring in rings]
        cols = n if closed else n - 1
        # unrolled UVs: u runs round the longest ring, v from ring to ring, both in scene units
        longest = max((r for r in rings if len(r) > 1), key=lambda r: sum(math.dist(r[j], r[(j + 1) % n]) for j in range(cols)))
        round_ = [0.0]
        for j in range(cols):
            round_.append(round_[-1] + math.dist(longest[j], longest[(j + 1) % n]))
        along = [0.0]
        for a, b in zip(rings, rings[1:]):
            gaps = [math.dist(a[j % len(a)], b[j % len(b)]) for j in range(n)]
            along.append(along[-1] + sum(gaps) / len(gaps))
        k = self.uv_scale / UV_UNIT
        parts = max(1, math.ceil(round_[-1] * k - 1e-6))  # more than one square round: start again every so often
        cuts = [round(cols * s / parts) for s in range(parts + 1)]
        squeeze_u = min(1.0, 1 / max(1e-9, max((round_[cuts[s + 1]] - round_[cuts[s]]) * k for s in range(parts))))
        squeeze_v = min(1.0, 1 / max(1e-9, along[-1] * k))
        for i in range(len(rings) - 1):
            a, b = vs[i], vs[i + 1]
            for j in range(cols):
                j2 = (j + 1) % n
                if len(a) == 1 and len(b) == 1:
                    continue
                if len(a) == 1:
                    f, where = self.bm.faces.new((a[0], b[j2], b[j])), [(i, j + 0.5), (i + 1, j + 1), (i + 1, j)]
                elif len(b) == 1:
                    f, where = self.bm.faces.new((a[j], a[j2], b[0])), [(i, j), (i, j + 1), (i + 1, j + 0.5)]
                else:
                    f, where = self.bm.faces.new((a[j], a[j2], b[j2], b[j])), [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
                f[self.flat] = 1 if flat else 0
                part = max(s for s in range(parts) if cuts[s] <= j)
                for loop, (ring, col) in zip(f.loops, where):
                    lo, hi = math.floor(col), math.ceil(col)
                    u = (round_[lo] + round_[hi]) / 2 - round_[cuts[part]]
                    loop[self.uvl].uv = (u * k * squeeze_u, along[ring] * k * squeeze_v)
                self._paint(f, colors[i] if colors else color)
        return vs

    def box(self, w, h, d, r, seg):
        """A box with every edge rounded: w wide (x), h tall (y), d deep (z), centered."""
        made = bmesh.ops.create_cube(self.bm, size=1.0)['verts']
        for v in made:
            v.co = Vector((v.co.x * w, v.co.y * d, v.co.z * h))
        edges = list({e for v in made for e in v.link_edges})
        bmesh.ops.bevel(self.bm, geom=edges, offset=r, offset_type='OFFSET', segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)
        for f in self.bm.faces:
            f[self.flat] = 1

    def pocket(self, facing, outline, depth, lip=0.0, seg=3):
        """Sink a hollow with a floor into the flat face that looks along `facing`, which is (0, 0, 1) or
        (0, 0, -1) in the site's axes. A hollow, never a hole: what moves about inside the lump stays hidden.
        outline is its mouth on that face, in x and y, the same on both sides of its middle lines (a
        rounded() rectangle). lip rounds the mouth over, in `seg` steps."""
        bm, fz = self.bm, facing[2]
        bm.normal_update()
        want = site(facing)
        face = max((f for f in bm.faces if f.normal.dot(want) > 0.999), key=lambda f: f.calc_area())
        corners = list(face.verts)
        out = sum(v.co.dot(want) for v in corners) / len(corners)  # how far out the face stands
        bmesh.ops.delete(bm, geom=[face], context='FACES_ONLY')

        def ring(grown, sunk):
            return [bm.verts.new(site((x, y, fz * (out - sunk)))) for x, y in (grow(outline, grown) if grown else outline)]
        turns = [math.pi / 2 * i / seg for i in range(seg + 1)] if lip else [math.pi / 2]
        rings = [ring(lip * (1 - math.sin(a)), lip * (1 - math.cos(a))) for a in turns] + [ring(0.0, depth)]
        n = len(outline)
        made = []
        # the face's own four corners each take the points of the mouth that lie in their quarter
        quarter = lambda x, y: (x > 0, y > 0)
        own_corner = {quarter(v.co.x, v.co.z): v for v in corners}
        mouth = grow(outline, lip) if lip else outline
        for i in range(n):
            j = (i + 1) % n
            a, b = quarter(*mouth[i]), quarter(*mouth[j])
            made.append(bm.faces.new((own_corner[a], rings[0][i], rings[0][j]) if a == b else (own_corner[a], rings[0][i], rings[0][j], own_corner[b])))
        for near, far in zip(rings, rings[1:]):
            for i in range(n):
                j = (i + 1) % n
                made.append(bm.faces.new((near[i], near[j], far[j], far[i])))
        for f in made:
            f[self.flat] = 1
        self._ladder(rings[-1], outline)

    def plate(self, outline, depth, soft, seg=3, back=True, front_hole=None, color=None):
        """A flat plate with softly rounded edges: the outline is its flat front face, which then swells by
        `soft` as it turns the corner (the page's slab()). It lies in x and y, centered on z. back=False
        leaves off the face nobody sees. front_hole: rings that run from the front face down into a pocket,
        in place of a closed front."""
        rings = []
        for i in range(seg + 1):  # the front corner
            a = math.pi / 2 * i / seg
            rings.append([(x, y, depth / 2 - soft + soft * math.cos(a)) for x, y in grow(outline, soft * math.sin(a))])
        if not back:  # the side runs straight down into whatever the plate sits on
            rings.append([(x, y, -depth / 2) for x, y in grow(outline, soft)])
        for i in range(seg + 1 if back else 0):  # the back corner
            a = math.pi / 2 * (1 - i / seg)
            if i == 0 and depth - 2 * soft < 1e-6:
                continue
            rings.append([(x, y, -depth / 2 + soft - soft * math.cos(a)) for x, y in grow(outline, soft * math.sin(a))])
        cx = sum(p[0] for p in outline) / len(outline)
        cy = sum(p[1] for p in outline) / len(outline)
        stack = (list(reversed(front_hole)) if front_hole else []) + rings + ([[(cx, cy, -depth / 2)]] if back else [])
        made = self.loft(stack, flat=True, color=color)
        if not front_hole:
            self._ladder(made[0], outline, color)

    def _ladder(self, verts, outline, color=None):
        """Close a flat outline that is the same on both sides of its long middle line: a row of quads
        running across the narrow way, like the rungs of a ladder, instead of a fan of slivers."""
        wide = max(p[0] for p in outline) - min(p[0] for p in outline) >= max(p[1] for p in outline) - min(p[1] for p in outline)
        along = (lambda i: outline[i][0]) if wide else (lambda i: outline[i][1])
        across = (lambda i: outline[i][1]) if wide else (lambda i: outline[i][0])
        one = sorted((i for i in range(len(outline)) if across(i) > 1e-9), key=along)
        two = sorted((i for i in range(len(outline)) if across(i) < -1e-9), key=along)
        assert len(one) == len(two), 'the outline is not the same on both sides'
        faces = [(verts[one[a]], verts[one[a + 1]], verts[two[a + 1]], verts[two[a]]) for a in range(len(one) - 1)]
        for i in range(len(outline)):  # a point on the middle line closes that end with a triangle
            if abs(across(i)) <= 1e-9:
                end = 0 if along(i) < 0 else -1
                faces.append((verts[i], verts[one[end]], verts[two[end]]))
        for corners in faces:
            f = self.bm.faces.new(corners)
            f[self.flat] = 1
            self._paint(f, color)

    def tube(self, path, r, sides, up=(1, 0, 0), caps=True, color=None):
        """A round rod along a path of points. up is any direction the path never runs along."""
        rings = []
        for i, p in enumerate(path):
            a, b = path[max(0, i - 1)], path[min(len(path) - 1, i + 1)]
            t = Vector(b) - Vector(a)
            t.normalize()
            side = t.cross(Vector(up))
            side.normalize()
            out = side.cross(t)
            rings.append([tuple(Vector(p) + r * (math.cos(math.tau * j / sides) * out + math.sin(math.tau * j / sides) * side)) for j in range(sides)])
        if caps:
            rings = [[tuple(path[0])]] + rings + [[tuple(path[-1])]]
        self.loft(rings, color=color)

    def done(self, name, solid=True, facing=None, sharp=40.0, move=None, color=None, about_y=0.0):
        """Finish the piece and hand back a Blender mesh.
        solid   a closed (or nearly closed) lump: make every face point outward.
        facing  for an open sheet: the direction (site axes) its front should face.
        sharp   edges that turn more than this many degrees shade as a crease.
        about_y turn it this many radians about the upright axis first (a plate that should face backward).
        move    where to put it (site axes), after the UVs are laid out."""
        bm = self.bm
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-7)
        bmesh.ops.dissolve_degenerate(bm, dist=1e-7, edges=bm.edges[:])
        bm.normal_update()
        if solid:
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        elif facing:
            want = site(facing)
            if sum(f.normal.dot(want) * f.calc_area() for f in bm.faces) < 0:
                bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        bm.normal_update()
        limit = math.radians(sharp)
        for f in bm.faces:
            f.smooth = True
            if color is not None:
                self._paint(f, color)
        for e in bm.edges:
            if len(e.link_faces) == 2 and e.calc_face_angle(0) > limit:
                e.smooth = False
        # flat faces: project along whichever axis the face looks down, in scene units, each side on its own
        groups = {}
        for f in bm.faces:
            if f[self.flat]:
                n = f.normal
                axis = max(range(3), key=lambda i: abs(n[i]))
                groups.setdefault((axis, n[axis] > 0), []).append(f)
        k = self.uv_scale / UV_UNIT
        for (axis, _), faces in groups.items():
            a, b = [i for i in range(3) if i != axis]
            lo_a = min(l.vert.co[a] for f in faces for l in f.loops)
            lo_b = min(l.vert.co[b] for f in faces for l in f.loops)
            hi = max(max(l.vert.co[a] - lo_a, l.vert.co[b] - lo_b) for f in faces for l in f.loops)
            squeeze = min(1.0, 1 / max(1e-9, hi * k))
            for f in faces:
                for l in f.loops:
                    l[self.uvl].uv = ((l.vert.co[a] - lo_a) * k * squeeze, (l.vert.co[b] - lo_b) * k * squeeze)
        bm.faces.layers.int.remove(self.flat)
        if about_y:
            bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(about_y, 3, 'Z'), verts=bm.verts[:])
        if move:
            bmesh.ops.translate(bm, verts=bm.verts[:], vec=site(move))
        mesh = own(bpy.data.meshes.new(PREFIX + name))
        bm.to_mesh(mesh)
        bm.free()
        if self.col is not None:
            mesh.color_attributes.active_color = mesh.color_attributes['Color']
            mesh.color_attributes.render_color_index = 0
        return mesh


def merged(name, meshes):
    """join(), keeping the vertex colors switched on when the pieces carry them."""
    mesh = join(name, meshes)
    if 'Color' in mesh.color_attributes:
        mesh.color_attributes.active_color = mesh.color_attributes['Color']
        mesh.color_attributes.render_color_index = 0
    return mesh


# ---------- materials ----------
def material(name, color='#FFFFFF', roughness=0.5, metallic=0.0, alpha=1.0, coat=0.0, coat_roughness=0.03,
             sheen=0.0, sheen_roughness=0.5, image=None, vertex_color=False, emission=None, emission_strength=0.0):
    """A plain Principled material: everything here survives glTF export as core PBR or a KHR extension."""
    full = PREFIX + name
    mat = mine(bpy.data.materials, full) or own(bpy.data.materials.new(full))
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    nodes.clear()
    out = nodes.new('ShaderNodeOutputMaterial')
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    rgb = srgb(color)
    bsdf.inputs['Base Color'].default_value = (*rgb, 1)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Alpha'].default_value = alpha
    bsdf.inputs['Coat Weight'].default_value = coat
    bsdf.inputs['Coat Roughness'].default_value = coat_roughness
    bsdf.inputs['Sheen Weight'].default_value = sheen
    bsdf.inputs['Sheen Roughness'].default_value = sheen_roughness
    if emission:
        bsdf.inputs['Emission Color'].default_value = (*srgb(emission), 1)
        bsdf.inputs['Emission Strength'].default_value = emission_strength
    if image:
        tex = nodes.new('ShaderNodeTexImage')
        tex.image = image
        links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    if vertex_color:
        attr = nodes.new('ShaderNodeVertexColor')
        attr.layer_name = 'Color'
        links.new(attr.outputs['Color'], bsdf.inputs['Base Color'])
    if alpha < 1:
        mat.surface_render_method = 'BLENDED'
        mat.use_transparency_overlap = False
    mat.diffuse_color = (*rgb, alpha)
    return mat


def stats(objects):
    """Triangles, vertices and UV layers per object, for the budget table."""
    rows = {}
    for ob in objects:
        me = ob.data
        me.calc_loop_triangles()
        rows[ob.name] = {'tris': len(me.loop_triangles), 'verts': len(me.vertices), 'faces': len(me.polygons),
                         'ngons': sum(1 for p in me.polygons if len(p.vertices) > 4), 'uv': [l.name for l in me.uv_layers],
                         'colors': [c.name for c in me.color_attributes], 'materials': [m.name for m in me.materials]}
    return rows


def export_glb(path, objects):
    """Write the given objects to one GLB: geometry, normals, UVs, vertex colors, plain materials. No images
    (the page paints its own labels and faces), no cameras, lights or animation."""
    sc = scene()
    view = sc.view_layers[0]
    # The exporter evaluates whatever scene the window shows. Pointing it at another scene with a context
    # override crashes Blender 5.3, so show this scene for the length of the export and then put back
    # whatever was on screen.
    window = bpy.context.window or bpy.context.window_manager.windows[0]
    shown = window.scene
    window.scene = sc
    try:
        chosen = set(objects)
        for ob in objects:  # a part comes with the empties it hangs from
            while ob.parent:
                ob = ob.parent
                chosen.add(ob)
        for ob in view.objects:
            ob.select_set(ob in chosen, view_layer=view)
        view.objects.active = objects[0]
        return bpy.ops.export_scene.gltf(
            filepath=path, export_format='GLB', use_selection=True, use_active_scene=True, export_yup=True, export_apply=True,
            export_texcoords=True, export_normals=True, export_tangents=False, export_materials='EXPORT',
            export_image_format='NONE', export_vertex_color='ACTIVE', export_all_vertex_colors=False,
            export_active_vertex_color_when_no_material=True, export_cameras=False, export_lights=False,
            export_animations=False, export_skins=False, export_morph=False, export_extras=False,
            export_draco_mesh_compression_enable=False)
    finally:
        window.scene = shown
