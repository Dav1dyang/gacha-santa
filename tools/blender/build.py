# Builds every Gacha Santa model in Blender and writes them to two GLBs: the one every visitor downloads,
# and the works behind the service door, which is fetched only by somebody who opens it.
#
#   blender --background --factory-startup --python-exit-code 1 --python tools/blender/build.py -- models.raw.glb works.raw.glb
#
# Each raw GLB then goes through tools/pack-models.mjs, which shrinks it for phones.
# It runs only in a Blender started like this, in the background with no file open, and once: it stops
# with a message anywhere else, or if the Blender already holds a build (gs_lib.alone and gs_lib.begin say
# why). It removes nothing. To look at the models in your own Blender, import the raw GLB there.
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import gs_lib as gs
import capsule
import machine
import works


def run(out=None, works_out=None):
    gs.begin()
    parts = dict(capsule.build(gs.collection('capsule')))
    stands = machine.build(gs.collection('machine'))
    parts.update(stands)
    behind = works.build(gs.collection('works'), parts)
    rows, works_rows = gs.stats(list(parts.values())), gs.stats(list(behind.values()))
    if out:
        gs.export_glb(out, list(parts.values()))
    if works_out:
        gs.export_glb(works_out, list(behind.values()))
    return {'parts': rows, 'total_tris': sum(r['tris'] for r in rows.values()), 'out': out,
            'works': works_rows, 'works_tris': sum(r['tris'] for r in works_rows.values()), 'works_out': works_out}


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    report = run(*args[:2])
    for group in ('parts', 'works'):
        for name, row in report[group].items():
            print('%-24s %6d tris %6d verts  ngons %d  uv %s  colors %s' % (name, row['tris'], row['verts'], row['ngons'], row['uv'], row['colors']))
    print('total', report['total_tris'], 'triangles ->', report['out'])
    print('works', report['works_tris'], 'triangles ->', report['works_out'])
