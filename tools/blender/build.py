# Builds every Gacha Santa model in Blender and writes them to one GLB.
#
#   blender --background --factory-startup --python-exit-code 1 --python tools/blender/build.py -- models.raw.glb
#
# The raw GLB then goes through tools/pack-models.mjs, which shrinks it for phones.
# It runs only in a Blender started like this, in the background with no file open, and once: it stops
# with a message anywhere else, or if the Blender already holds a build (gs_lib.alone and gs_lib.begin say
# why). It removes nothing. To look at the models in your own Blender, import the raw GLB there.
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import gs_lib as gs
import capsule
import machine


def run(out=None):
    gs.begin()
    parts = dict(capsule.build(gs.collection('capsule')))
    parts.update(machine.build(gs.collection('machine')))
    objects = list(parts.values())
    rows = gs.stats(objects)
    if out:
        gs.export_glb(out, objects)
    return {'parts': rows, 'total_tris': sum(r['tris'] for r in rows.values()), 'out': out}


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    report = run(args[0] if args else None)
    for name, row in report['parts'].items():
        print('%-24s %6d tris %6d verts  ngons %d  uv %s  colors %s' % (name, row['tris'], row['verts'], row['ngons'], row['uv'], row['colors']))
    print('total', report['total_tris'], 'triangles ->', report['out'])
