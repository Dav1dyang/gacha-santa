# The capsule: a clear lid over a colored bowl with a tiny face, a rolled paper slip inside, and, for the
# prize capsule, a stubby paint marker instead of the slip.
#
# Unit radius, origin at the center, face toward the front (Blender -Y). Two sizes of the same model:
#   capsule_*       drawn up to 24 times inside the machine's window, about 30 px across on a phone
#   capsule_hero_*  drawn once, large, when a capsule is cracked open
# Parts that move apart when it opens are separate objects (lid, base, roll). The bowl, its cream seam band
# and the cream tray that closes it never move apart, so they are one mesh and one draw call.
import math

import bmesh
import bpy
from mathutils import Vector

import gs_lib as gs

# ---------- where things sit in the textures (shared with site/toy3d.js, which paints them) ----------
# Bowl texture, square. The face is the only detail, so the map spends its pixels there: a flat view of the
# sphere centered on the face, true to scale out to FACE_FLAT degrees, with the rest of the bowl squeezed
# into a thin outer ring of plain color. No seam, and no stretched face.
FACE_DROP = 32.0  # the face sits this many degrees below the seam
FACE_AT = (0.5, 0.56)  # UV of the face center
FACE_FLAT = 45.0  # degrees around the face that are mapped true to scale ...
FACE_FLAT_R = 0.36  # ... onto a disc of this UV radius
FACE_RIM_R = 0.44  # the far side of the bowl ends here
CREAM_AT = (0.17, 0.055)  # the seam band and the tray sample a cream patch in the bottom-left corner
# Paper texture, square: the sheet (candy stripes) on top, the two rolled ends and the red tie underneath.
SHEET_V = (0.30, 1.0)
END_AT = ((0.14, 0.14), (0.40, 0.14))
END_R = 0.12
TIE_U = (0.62, 0.98)
TIE_V = (0.03, 0.19)

ROLL_R = 0.25
ROLL_H = 0.48  # half length

LEVELS = {
    'bin': {'seg': 24, 'bowl': 7, 'dome': 6, 'fine': False, 'roll_seg': 12, 'pen_seg': 16},
    'hero': {'seg': 48, 'bowl': 14, 'dome': 12, 'fine': True, 'roll_seg': 24, 'pen_seg': 24},
}


def face_uv(p):
    """Flat map of the bowl centered on the face (see FACE_* above). p is a point on the unit sphere."""
    drop = math.radians(FACE_DROP)
    center = Vector((0, -math.cos(drop), -math.sin(drop)))
    up = Vector((0, -math.sin(drop), math.cos(drop)))
    right = Vector((1, 0, 0))
    d = p.normalized()
    angle = math.degrees(math.acos(max(-1, min(1, d.dot(center)))))
    a, b = d.dot(right), d.dot(up)
    flat = math.hypot(a, b)
    if flat < 1e-9:
        return FACE_AT
    if angle <= FACE_FLAT:
        r = angle / FACE_FLAT * FACE_FLAT_R
    else:
        r = FACE_FLAT_R + (angle - FACE_FLAT) / (180 - FACE_DROP - FACE_FLAT) * (FACE_RIM_R - FACE_FLAT_R)
    return (FACE_AT[0] + r * a / flat, FACE_AT[1] + r * b / flat)


def build_base(name, lv):
    """Bowl, seam band and tray in one closed, soft-edged piece."""
    n = lv['bowl']
    rim = math.degrees(math.acos(0.055))  # the bowl stops just under the seam
    bowl = [(math.sin(math.radians(rim * k / n)), -math.cos(math.radians(rim * k / n))) for k in range(n + 1)]
    bowl[0] = (0, -1)
    if lv['fine']:
        band = [(1.020, -0.050), (1.033, -0.034), (1.038, -0.006), (1.034, 0.020), (1.021, 0.038)]
        tray = [(1.000, 0.047), (0.972, 0.050), (0.945, 0.044), (0.915, 0.024), (0.70, 0.004), (0.35, -0.008), (0, -0.012)]
    else:
        band = [(1.026, -0.044), (1.038, -0.006), (1.026, 0.034)]
        tray = [(0.985, 0.050), (0.915, 0.024), (0.45, -0.004), (0, -0.012)]
    profile = bowl + band + tray

    def uv(p, ring, turn, span):
        if span < n:
            return face_uv(p)
        return (CREAM_AT[0] + p.x * 0.03, CREAM_AT[1] + p.y * 0.03)

    return gs.lathe(name, profile, lv['seg'], uv, sharp=(n,))


def build_lid(name, lv):
    """Clear dome with a stepped collar where it snaps onto the bowl."""
    n = lv['dome']
    collar = [(1.004, 0.050), (1.015, 0.064), (1.015, 0.120)] if lv['fine'] else [(1.004, 0.050), (1.015, 0.085)]
    start = math.degrees(math.asin(0.15))
    dome = [(math.cos(math.radians(start + (90 - start) * k / n)), math.sin(math.radians(start + (90 - start) * k / n))) for k in range(n + 1)]
    dome[-1] = (0, 1)
    profile = collar + dome

    def uv(p, ring, turn, span):  # flat view from above, the rim on the outside
        from_top = math.degrees(math.acos(max(-1, min(1, p.normalized().z)))) / 90
        flat = math.hypot(p.x, p.y)
        if flat < 1e-9:
            return (0.5, 0.5)
        return (0.5 + 0.47 * from_top * p.x / flat, 0.5 + 0.47 * from_top * p.y / flat)

    return gs.lathe(name, profile, lv['seg'], uv)


def build_roll(name, lv):
    """A rolled slip of paper tied with a ribbon. The sheet's edge shows as a small step along its length."""
    R, H, seg = ROLL_R, ROLL_H, lv['roll_seg']
    if lv['fine']:  # the ends are dished rings, like the layers of a roll seen end-on
        end = [(0, 0.030), (0.30, 0.012), (0.52, 0.030), (0.74, 0.010), (0.90, 0.022), (0.97, 0.004), (1.0, 0.020)]
    else:
        end = [(0, 0.026), (0.55, 0.014), (0.95, 0.004), (1.0, 0.020)]
    bottom = [(r * R, -H + z) for r, z in end]
    top = [(r * R, H - z) for r, z in reversed(end)]
    profile = bottom + top
    ends = len(end) - 1  # strips in each end

    def uv(p, ring, turn, span):
        if span == ends:  # the sheet
            return (turn, SHEET_V[0] + (p.z + H) / (2 * H) * (SHEET_V[1] - SHEET_V[0]))
        c = END_AT[0] if span < ends else END_AT[1]
        return (c[0] + END_R * p.x / R, c[1] + END_R * p.y / R)

    paper = gs.lathe(name + '_paper', profile, seg, uv, radius=lambda t: 0.95 + 0.05 * t, close_seam=True, phase=0.12)

    def red(p, ring, turn, span):
        return (TIE_U[0] + turn * (TIE_U[1] - TIE_U[0]), TIE_V[0] + (p.z + 0.075) / 0.15 * (TIE_V[1] - TIE_V[0]))

    # The ribbon's edges are sunk under the paper all the way round, and its corners line up with the
    # paper's, so the two meet in a clean line even on the coarse model.
    ribbon = [(R * 0.93, -0.075), (R + 0.018, -0.058), (R + 0.024, 0), (R + 0.018, 0.058), (R * 0.93, 0.075)]
    if not lv['fine']:
        ribbon = [(R * 0.93, -0.070), (R + 0.022, -0.045), (R + 0.022, 0.045), (R * 0.93, 0.070)]
    tie = gs.lathe(name + '_tie', ribbon, seg, red, phase=0.12)
    # the knot: a small soft bead on the front of the ribbon
    kn = 4 if lv['fine'] else 2
    bead = [(0, -1)] + [(math.sin(math.pi * k / (kn + 1)), -math.cos(math.pi * k / (kn + 1))) for k in range(1, kn + 1)] + [(0, 1)]
    knot = gs.lathe(name + '_knot', bead, 8 if lv['fine'] else 6, lambda p, ring, turn, span: ((TIE_U[0] + TIE_U[1]) / 2 + p.x * 0.02, (TIE_V[0] + TIE_V[1]) / 2 + p.z * 0.02))
    for v in knot.vertices:
        v.co = Vector((v.co.x * 0.085, v.co.y * 0.045 - (R + 0.034), v.co.z * 0.062))
    return gs.join(name, [paper, tie, knot])


PEN_CREAM, PEN_RED, PEN_PLUM = '#FFF8EE', '#EF6567', '#3B1F47'


def build_pen(name, lv):
    """The prize: a stubby paint marker. One mesh, its three colors painted on as vertex colors."""
    profile = [
        (0, -0.640), (0.045, -0.632), (0.078, -0.600), (0.086, -0.520),  # nib
        (0.150, -0.500), (0.190, -0.440), (0.190, -0.400),  # collar
        (0.236, -0.384), (0.250, -0.356), (0.250, 0.140),  # body
        (0.284, 0.146), (0.290, 0.172), (0.290, 0.500), (0.270, 0.560), (0.200, 0.600), (0, 0.612),  # cap
    ]
    tones = [gs.srgb(PEN_PLUM)] * 6 + [gs.srgb(PEN_CREAM)] * 3 + [gs.srgb(PEN_RED)] * 6
    return gs.lathe(name, profile, lv['pen_seg'], lambda p, ring, turn, span: (turn, (p.z + 0.64) / 1.252),
                    sharp=(3, 6, 9, 10), color=lambda span: tones[span])


# ---------- stand-in textures, so a Blender render shows what the page will paint ----------
def _image(name, size, paint):
    import numpy as np
    full = gs.PREFIX + name
    img = gs.mine(bpy.data.images, full) or gs.own(bpy.data.images.new(full, size, size, alpha=False))
    ys, xs = np.mgrid[0:size, 0:size]
    u, v = (xs + 0.5) / size, (ys + 0.5) / size  # Blender images start at the bottom-left, like UVs
    rgb = np.clip(paint(np, u, v), 0, 1)  # painted in linear light, stored the way a picture file is
    rgb = np.where(rgb <= 0.0031308, rgb * 12.92, 1.055 * rgb ** (1 / 2.4) - 0.055)
    px = np.concatenate([rgb, np.ones((size, size, 1))], axis=2).astype(np.float32)
    img.pixels.foreach_set(px.ravel())
    img.pack()
    return img


def _mix(np, base, tone, amount):
    return base * (1 - amount[..., None]) + np.array(tone)[None, None, :] * amount[..., None]


def _soft(np, dist, edge):
    return np.clip(0.5 - dist / edge, 0, 1)


def shell_image(name, hex_color, star=False, size=512):
    ink, blush, gold, cream = gs.srgb('#29204D'), gs.srgb('#FF6E78'), gs.srgb('#FAD86F'), gs.srgb('#FFF3E6')

    def paint(np, u, v):
        px = 1.5 / size
        rgb = np.zeros(u.shape + (3,)) + np.array(gs.srgb(hex_color))
        cx, cy = FACE_AT
        s = 0.092
        if star:
            x, y = u - cx, v - (cy + 0.008)
            ang = np.arctan2(x, y) % (math.tau / 5)
            ang = np.abs(ang - math.tau / 10)
            r = np.hypot(x, y)
            outer, inner = 0.174, 0.084
            # distance to the edge of a five-pointed star, from its two-triangle wedge
            ax, ay = r * np.cos(ang), r * np.sin(ang)
            p1 = (inner, 0.0)
            p2 = (outer * math.cos(math.tau / 10), outer * math.sin(math.tau / 10))
            ex, ey = p2[0] - p1[0], p2[1] - p1[1]
            side = ((ax - p1[0]) * ey - (ay - p1[1]) * ex) / math.hypot(ex, ey)
            rgb = _mix(np, rgb, gold, _soft(np, side, px) )
            s, cy = 0.036, cy - 0.011
        x, y = u - cx, v - cy
        for sx in (-1, 1):
            rgb = _mix(np, rgb, blush, 0.5 * _soft(np, np.hypot((x - sx * 1.95 * s) / (0.5 * s), (y + 0.55 * s) / (0.3 * s)) - 1, px / (0.3 * s)))
        for sx in (-1, 1):
            rgb = _mix(np, rgb, ink, _soft(np, np.hypot(x - sx * 1.15 * s, y) - 0.3 * s, px))
        yy = y + 0.12 * s  # the smile: the lower part of a ring
        a = np.arctan2(-yy, x)
        on_arc = (a > 0.25) & (a < math.pi - 0.25)
        ring = np.abs(np.hypot(x, yy) - 0.42 * s) - 0.08 * s
        tips = np.minimum(np.hypot(x - 0.42 * s * math.cos(0.25), yy + 0.42 * s * math.sin(0.25)), np.hypot(x + 0.42 * s * math.cos(0.25), yy + 0.42 * s * math.sin(0.25))) - 0.08 * s
        rgb = _mix(np, rgb, ink, np.maximum(_soft(np, ring, px) * on_arc, _soft(np, tips, px)))
        patch = (u < 0.34) & (v < 0.11)
        rgb[patch] = cream
        return rgb

    return _image(name, size, paint)


def paper_image(name, size=256):
    cream, pink, red = gs.srgb('#FFF8EE'), gs.srgb('#FFC9D6'), gs.srgb('#EF6567')

    def paint(np, u, v):
        rgb = np.zeros(u.shape + (3,)) + np.array(cream)
        down = (SHEET_V[1] - v) / (SHEET_V[1] - SHEET_V[0])
        wave = np.abs(((3 * u + 2 * down) * 2) % 1 - 0.5)
        stripe = np.clip((0.245 - wave) * size / 12 + 0.5, 0, 1) * (v >= SHEET_V[0])
        rgb = _mix(np, rgb, pink, stripe)
        for n, c in enumerate(END_AT):  # the rolled ends: darker toward the middle, the sheet's edge winding in
            x, y = u - c[0], v - c[1]
            r = np.hypot(x, y)
            rgb = _mix(np, rgb, gs.srgb('#F1DCCB'), np.clip(1 - r / END_R, 0, 1) * 0.6 * (v < SHEET_V[0] - 0.02))
            a = (np.arctan2(-y, x) - (2 if n else 0)) % math.tau  # the page draws this with y running down
            gap = np.full(u.shape, 1.0)
            for k in range(3):
                t = (a + math.tau * k) / (math.pi * 5.2)
                gap = np.where(t <= 1, np.minimum(gap, np.abs(r - (0.012 + 0.088 * t))), gap)
            rgb = _mix(np, rgb, gs.srgb('#E2C2AC'), _soft(np, gap - 0.0055, 1.5 / size))
        tie = (u > TIE_U[0] - 0.04) & (v < TIE_V[1] + 0.04)
        rgb[tie] = red
        return rgb

    return _image(name, size, paint)


def build(coll):
    """Make every capsule part at both sizes. Returns {name: object}."""
    mats = {
        'clear': gs.material('capsule_clear', '#FFFFFF', roughness=0.05, alpha=0.24, coat=1.0),
        'shell': gs.material('capsule_shell', '#FFFFFF', roughness=0.42, coat=0.35, coat_roughness=0.4, image=shell_image('capsule_shell_pink', '#F59AB9')),
        'paper': gs.material('capsule_paper', '#FFFFFF', roughness=0.9, image=paper_image('capsule_paper')),
        'pen': gs.material('capsule_pen', '#FFFFFF', roughness=0.42, coat=0.35, coat_roughness=0.4, vertex_color=True),
    }
    parts = {}
    # Laid out side by side so the file is pleasant to open. The page takes only the shapes and moves the
    # parts itself, so these positions are for people, not for the code.
    for level, lv in LEVELS.items():
        tag = 'capsule_hero_' if level == 'hero' else 'capsule_'
        at = gs.empty(tag + 'at', coll, (0 if level == 'hero' else 2.6, 0, 0))
        parts[tag + 'base'] = gs.put(tag + 'base', build_base(tag + 'base', lv), coll, mats['shell'], at)
        parts[tag + 'lid'] = gs.put(tag + 'lid', build_lid(tag + 'lid', lv), coll, mats['clear'], at)
        parts[tag + 'roll'] = gs.put(tag + 'roll', build_roll(tag + 'roll', lv), coll, mats['paper'], lean(tag + 'roll_at', coll, at))
    at = gs.empty('capsule_pen_at', coll, (-2.6, 0, 0))
    parts['capsule_pen'] = gs.put('capsule_pen', build_pen('capsule_pen', LEVELS['hero']), coll, mats['pen'], lean('capsule_pen_lean', coll, at))
    return parts


def lean(name, coll, parent):
    """The slip leans inside the lid, the way the page poses it."""
    ob = gs.empty(name, coll, (0.05, 0, 0.3), parent)
    ob.rotation_mode = 'YXZ'
    ob.rotation_euler = (0.25, 0.5, 0)
    return ob
