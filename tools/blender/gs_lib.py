# Shared helpers for the Gacha Santa models. Everything this makes in Blender is named GS_..., lives in its
# own scene (GS_Models), and can be removed again with wipe(). Nothing else in the open file is touched.
#
# Axes: Blender is Z up and the site (three.js, glTF) is Y up. The exporter turns Blender (x, y, z) into
# (x, z, -y), so the front of every model faces Blender -Y and "up" is Blender +Z.
import math

import bmesh
import bpy
from mathutils import Vector

PREFIX = 'GS_'
SCENE = PREFIX + 'Models'


def srgb(hex_color):
    """'#F59AB9' to linear RGB, which is what Blender materials and vertex colors hold."""
    h = hex_color.lstrip('#')
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return tuple(out)


def scene():
    s = bpy.data.scenes.get(SCENE)
    if not s:
        s = bpy.data.scenes.new(SCENE)
        s.unit_settings.system = 'NONE'  # the models are in the site's own units, not meters
    return s


def collection(name, parent=None):
    full = PREFIX + name
    c = bpy.data.collections.get(full)
    if not c:
        c = bpy.data.collections.new(full)
        (parent or scene().collection).children.link(c)
    return c


def wipe(prefix=PREFIX):
    """Remove every datablock this project made, and nothing else."""
    kinds = ('objects', 'meshes', 'curves', 'materials', 'images', 'cameras', 'lights', 'worlds', 'collections', 'scenes')
    removed = {}
    for kind in kinds:
        store = getattr(bpy.data, kind)
        for block in [b for b in store if b.name.startswith(prefix)]:
            store.remove(block)
            removed[kind] = removed.get(kind, 0) + 1
    return removed


def empty(name, coll, location=(0, 0, 0), parent=None):
    """A named point with no shape: where a part sits, and the point it turns about."""
    ob = bpy.data.objects.new(PREFIX + name, None)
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
    ob = bpy.data.objects.new(PREFIX + name, mesh)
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
    mesh = bpy.data.meshes.new(PREFIX + name)
    bm.to_mesh(mesh)
    bm.free()
    if color:
        mesh.color_attributes.active_color = mesh.color_attributes['Color']
        mesh.color_attributes.render_color_index = 0
    return mesh


def join(name, meshes):
    """Merge several meshes into one (same material, one draw call on the page)."""
    bm = bmesh.new()
    for m in meshes:
        bm.from_mesh(m)
    mesh = bpy.data.meshes.new(PREFIX + name)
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


# ---------- materials ----------
def material(name, color='#FFFFFF', roughness=0.5, metallic=0.0, alpha=1.0, coat=0.0, coat_roughness=0.03,
             sheen=0.0, sheen_roughness=0.5, image=None, vertex_color=False, emission=None, emission_strength=0.0):
    """A plain Principled material: everything here survives glTF export as core PBR or a KHR extension."""
    full = PREFIX + name
    mat = bpy.data.materials.get(full) or bpy.data.materials.new(full)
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
