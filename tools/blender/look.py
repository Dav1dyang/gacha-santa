# Renders the models for a look check, without the site: a beauty picture, the same view as clay with
# every edge drawn, and each texture with its UV layout on top.
#
#   blender --background --factory-startup --python-exit-code 1 --python tools/blender/look.py -- <folder for the pictures>
#
# Like the build, it runs only in a Blender of its own (as above), once, and stops with a message inside
# an open Blender or on a saved file, before it makes a folder or a picture.
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy

import build
import capsule
import gs_lib as gs

BACKDROP = '#EEF0FF'


def stage(sc):
    """Soft light from the upper front, an even glow from everywhere else, and a plain backdrop."""
    world = gs.own(bpy.data.worlds.new(gs.PREFIX + 'look_world'))
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputWorld')
    mix = nt.nodes.new('ShaderNodeMixShader')
    path = nt.nodes.new('ShaderNodeLightPath')
    glow = nt.nodes.new('ShaderNodeBackground')
    back = nt.nodes.new('ShaderNodeBackground')
    glow.inputs['Color'].default_value = (1, 1, 1, 1)
    glow.inputs['Strength'].default_value = 0.62
    back.inputs['Color'].default_value = (*gs.srgb(BACKDROP), 1)
    nt.links.new(path.outputs['Is Camera Ray'], mix.inputs[0])  # the camera sees the backdrop; the models see the glow
    nt.links.new(glow.outputs[0], mix.inputs[1])
    nt.links.new(back.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs['Surface'])
    sc.world = world
    coll = gs.collection('look')
    for name, turn, power in (('key', (48, 0, -28), 1.9), ('rim', (-62, 0, 150), 0.5)):
        data = gs.own(bpy.data.lights.new(gs.PREFIX + 'look_' + name, 'SUN'))
        data.energy = power
        data.angle = math.radians(35)  # a wide sun: soft-edged shadows
        ob = gs.own(bpy.data.objects.new(gs.PREFIX + 'look_' + name, data))
        ob.rotation_euler = [math.radians(a) for a in turn]
        coll.objects.link(ob)
    cam = gs.own(bpy.data.cameras.new(gs.PREFIX + 'look_camera'))
    cam.type = 'ORTHO'
    ob = gs.own(bpy.data.objects.new(gs.PREFIX + 'look_camera', cam))
    coll.objects.link(ob)
    sc.camera = ob
    sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in {e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items} else 'BLENDER_EEVEE_NEXT'
    sc.render.image_settings.file_format = 'PNG'
    sc.render.film_transparent = False
    sc.view_settings.view_transform = 'Standard'  # colors come out as their hex codes say, as on the page
    sc.view_settings.look = 'None'
    try:
        sc.eevee.taa_render_samples = 64
    except AttributeError:
        pass
    return coll


def aim(sc, center, width, size, tilt=9.0):
    cam = sc.camera
    t = math.radians(tilt)
    cam.location = (center[0], center[1] - 30 * math.cos(t), center[2] + 30 * math.sin(t))
    cam.rotation_euler = (math.pi / 2 - t, 0, 0)
    cam.data.ortho_scale = width
    cam.data.clip_start, cam.data.clip_end = 1, 80
    sc.render.resolution_x, sc.render.resolution_y = size
    sc.render.resolution_percentage = 100


def shot(sc, path):
    window = bpy.context.window or bpy.context.window_manager.windows[0]
    window.scene = sc  # render the scene that is on screen; see export_glb in gs_lib.py for why
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


def posed(coll, name, at, level='hero', lift=0.0, star=False, color='#F59AB9'):
    """A capsule put together from the built parts the way the page poses it. lift 0 is closed, 1 is the
    middle of the opening: the lid flying off, the bowl dropping away, the slip jumping up."""
    tag = 'capsule_hero_' if level == 'hero' else 'capsule_'
    root = gs.empty('look_' + name, coll, at)
    shell = gs.material('look_shell_' + name, '#FFFFFF', roughness=0.42, coat=0.35, coat_roughness=0.4,
                        image=capsule.shell_image('look_shell_' + name, color, star))
    made = []

    def copy(part, where, turn=None, material=None):
        hold = gs.empty('look_%s_%s_at' % (name, part), coll, where, root)
        if turn:
            hold.rotation_mode = 'YXZ'
            hold.rotation_euler = turn
        ob = gs.own(bpy.data.objects.new('%slook_%s_%s' % (gs.PREFIX, name, part), gs.made(bpy.data.objects, part).data))
        ob.parent = hold
        coll.objects.link(ob)
        if material:
            ob.material_slots[0].link = 'OBJECT'
            ob.material_slots[0].material = material
        made.append(ob)

    copy(tag + 'base', (0, 0, -0.6 * lift), material=shell)
    copy('capsule_pen' if star else tag + 'roll', (0.05, 0, 0.3 + 0.5 * lift), (0.25 * (1 - 0.7 * lift), 0.5 * (1 - 0.7 * lift), 0))
    copy(tag + 'lid', (-0.5 * lift, 0, 1.3 * lift), (0, -0.6 * lift, 0))
    return made


def as_clay(coll, objects):
    """Swap every surface for plain clay and draw each mesh's edges over it."""
    clay = gs.material('look_clay', '#F3EFE9', roughness=0.85)
    ink = gs.material('look_ink', '#2A2140', roughness=1.0, emission='#2A2140', emission_strength=1.0)
    for ob in objects:
        ob.material_slots[0].link = 'OBJECT'
        ob.material_slots[0].material = clay
        wire = ob.copy()  # shares the mesh; the edges are made by a modifier on this copy alone
        wire.name = ob.name + '_wire'
        coll.objects.link(wire)
        wire.material_slots[0].link = 'OBJECT'
        wire.material_slots[0].material = ink
        mod = wire.modifiers.new('edges', 'WIREFRAME')
        mod.thickness = 0.009
        mod.use_replace = True
        mod.use_even_offset = False


def uv_sheet(path, mesh, image=None, size=1024):
    """The texture a mesh wears, with the outline of every face drawn where it lands on it."""
    import numpy as np
    if image:
        n = image.size[0]
        px = np.empty(n * n * 4, dtype=np.float32)
        image.pixels.foreach_get(px)
        px = px.reshape(n, n, 4).repeat(size // n, 0).repeat(size // n, 1)
    else:
        px = np.ones((size, size, 4), dtype=np.float32) * np.array([0.96, 0.95, 0.93, 1], dtype=np.float32)
    uv = mesh.uv_layers.active.data
    for poly in mesh.polygons:
        loops = list(poly.loop_indices)
        for a, b in zip(loops, loops[1:] + loops[:1]):
            p, q = np.array(uv[a].uv), np.array(uv[b].uv)
            t = np.linspace(0, 1, int(max(2, np.abs(q - p).max() * size * 1.5)))[:, None]
            at = np.clip(((p + (q - p) * t) * size).astype(int), 0, size - 1)
            px[at[:, 1], at[:, 0], :3] = (0.16, 0.13, 0.25)
    out = gs.own(bpy.data.images.new(gs.PREFIX + 'look_uv', size, size, alpha=False))
    out.pixels.foreach_set(px.ravel())
    out.filepath_raw = path
    out.file_format = 'PNG'
    out.save()
    bpy.data.images.remove(out)


def run(folder):
    report = build.run()  # first: outside a Blender of its own it stops here, before a folder is made
    os.makedirs(folder, exist_ok=True)
    sc = gs.scene()
    for ob in list(sc.objects):  # the built parts stay in the file; only the posed copies are in the picture
        ob.hide_render = True
    coll = stage(sc)
    made = []
    made += posed(coll, 'closed', (-4.2, 0, 0))
    made += posed(coll, 'open', (-1.4, 0, 0.15), lift=1.0, color='#80BDFB')
    made += posed(coll, 'prize', (1.4, 0, 0), star=True, color='#FAD86F')
    made += posed(coll, 'bin', (4.2, 0, 0), level='bin', color='#80DAAC')
    for ob in sc.objects:
        if ob.name.startswith(gs.PREFIX + 'look_'):
            ob.hide_render = False
    aim(sc, (0, 0, 0.35), 11.6, (2320, 1100))
    shot(sc, os.path.join(folder, 'capsule-beauty.png'))
    as_clay(coll, made)
    shot(sc, os.path.join(folder, 'capsule-topology.png'))
    data = bpy.data
    uv_sheet(os.path.join(folder, 'capsule-uv-bowl.png'), gs.made(data.meshes, 'capsule_hero_base'), gs.made(data.images, 'capsule_shell_pink'))
    uv_sheet(os.path.join(folder, 'capsule-uv-paper.png'), gs.made(data.meshes, 'capsule_hero_roll'), gs.made(data.images, 'capsule_paper'))
    uv_sheet(os.path.join(folder, 'capsule-uv-lid.png'), gs.made(data.meshes, 'capsule_hero_lid'))
    machine_shots(sc, coll, folder)
    return report


def machine_shots(sc, coll, folder):
    """The machine as the page first shows it, from behind, and close on the front panel; then the same
    front view as clay with every edge drawn; then the UV layout of a few parts."""
    for ob in sc.objects:
        ob.hide_render = True
    parts = [ob for ob in gs.made(bpy.data.collections, 'machine').objects if ob.type == 'MESH']
    for ob in parts:  # the ring of light is dark until a token is in; the spare caps stand beside the machine, out of the picture
        ob.hide_render = ob.name == gs.PREFIX + 'dial_glow' or ob.name.startswith(gs.PREFIX + 'cap_')
    for ob in sc.objects:
        if ob.type == 'LIGHT':
            ob.hide_render = False
    for mat in bpy.data.materials:  # a face that points the wrong way shows up as a hole
        if mat.get(gs.MARK) and mat.name[len(gs.PREFIX):] not in ('glass', 'bead', 'door', 'lining', 'clear', 'paper'):
            mat.use_backface_culling = True
    root = gs.made(bpy.data.objects, 'machine')
    views = (('front', -0.36, (0, 0, 2.1), 4.7, (1300, 1800)), ('back', math.pi - 0.36, (0, 0, 2.1), 4.7, (1300, 1800)),
             ('panel', -0.36, (-0.1, 0, 1.25), 2.3, (1500, 1500)), ('top', -0.36, (0.1, 0, 3.75), 2.6, (1500, 1100)))
    for name, turn, center, width, size in views:
        root.rotation_euler = (0, 0, turn)
        aim(sc, center, width, size, tilt=11.0)
        shot(sc, os.path.join(folder, 'machine-%s.png' % name))
    inside_shots(sc, root, folder, '')
    as_clay(coll, [ob for ob in parts if not ob.hide_render])
    for name, turn, center, width, size in views[:1] + views[2:3]:
        root.rotation_euler = (0, 0, turn)
        aim(sc, center, width, size, tilt=11.0)
        shot(sc, os.path.join(folder, 'machine-%s-topology.png' % name))
    works = [ob for ob in gs.made(bpy.data.collections, 'works').objects if ob.type == 'MESH']
    for ob in works:
        ob.hide_render = False  # so the copies that draw their edges are in the picture too
    as_clay(coll, works)
    inside_shots(sc, root, folder, '-topology')
    for name in ('body', 'trim_cream', 'trim_coral', 'card_paper', 'dial_knob', 'hat_cone', 'funnel', 'bin_floor'):
        uv_sheet(os.path.join(folder, 'machine-uv-%s.png' % name), gs.made(bpy.data.meshes, name), size=768)


def inside_shots(sc, root, folder, suffix):
    """The service door swung open, with the works behind it: the back as the page first shows it, and the
    bay square-on. The works are in the picture only for these."""
    works = [ob for ob in gs.made(bpy.data.collections, 'works').objects if ob.type == 'MESH']
    swing = gs.made(bpy.data.objects, 'service_swing')
    for ob in works:
        ob.hide_render = False
    for name, turn, center, width, size, tilt, open_ in (('inside', math.pi - 0.36, (-0.55, 0, 1.3), 3.5, (1650, 1500), 11.0, 105.0),
                                                         ('bay', math.pi, (0, 0, 1.26), 1.95, (1200, 1500), 0.0, 180.0)):  # an upright picture: its width is its height here
        root.rotation_euler = (0, 0, turn)
        swing.rotation_euler = (0, 0, -math.radians(open_))  # the page turns it about its upright axis, which is z here
        aim(sc, center, width, size, tilt=tilt)
        shot(sc, os.path.join(folder, 'machine-%s%s.png' % (name, suffix)))
    swing.rotation_euler = (0, 0, 0)
    for ob in works:
        ob.hide_render = True


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    print(run(args[0] if args else '.'))
