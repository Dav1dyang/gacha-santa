# Builds every Gacha Santa model in Blender and writes them to one GLB.
#
#   From a terminal:      blender --background --python tools/blender/build.py -- models.raw.glb
#   From an open Blender: import build; build.run('/path/models.raw.glb')   (with tools/blender on sys.path)
#
# The raw GLB then goes through tools/pack-models.mjs, which shrinks it for phones.
# Everything is made in a scene of its own (GS_Models), named GS_... and marked as made here; a rebuild
# removes only what carries that mark, so nothing else in the file is touched.
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importlib

import gs_lib as gs
import capsule
import machine

for module in (gs, capsule, machine):  # pick up edits when run again in an open Blender
    importlib.reload(module)


def run(out=None):
    gs.wipe()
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
