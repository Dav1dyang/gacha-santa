# The capsule machine: every solid part of it, built to the measurements in site/toy3d.js.
#
# Points are given in the site's axes (x right, y up, z toward the viewer), so the numbers here read side
# by side with the ones in toy3d.js. Two kinds of part come out of this file:
#
#   parts that never move on their own (the body, the feet, the trims) are built where they stand on the
#   machine, and parts that share a material are joined into one mesh, so each is a single draw;
#
#   parts the page moves or hangs from something (the dial, the door, the hat, the lock) are built around
#   the same point the page turns or slides them about, so the page's own position and angle still apply.
#
# The page places the second kind with its own numbers; the empties made here repeat those numbers so that
# the machine stands assembled in Blender and in any glTF viewer, and the page does not read them. The first
# kind is already in place when it arrives, which is why the measurements below must match the page's:
# change one side, change the other, rebuild (npm test fails while they disagree).
import math

import gs_lib as gs
from gs_lib import Piece

# ---------- the same numbers as site/toy3d.js: keep them in step ----------
W = 1.6
D = 1.6
BASE = 0.14
LOW_H = 2.24
TOP_H = 1.44
SEAM = BASE + LOW_H
SHELL = 0.62
HAT_TILT = -0.22
FRONT = 0.83
DIAL = (0.2, 1.12)
SLOT = (-0.2, 1.88)
CHUTE = (-0.38, 0.58)
BIN_FLOOR = SEAM + 0.02
HOLE = (0, 0.14)
WIN_H = TOP_H - 0.02
WIN_Y = SEAM + TOP_H / 2
BOW = 0.26
WIN_R = (WIN_H * WIN_H / 4 + BOW * BOW) / (2 * BOW)
WIN_A = math.asin(WIN_H / 2 / WIN_R)
WIN_Z = D / 2 - WIN_R * math.cos(WIN_A)
GX = W / 2 - 0.012
BOARD_W, BOARD_H, BOARD_Y = 1.24, 1.6, BASE + LOW_H / 2 + 0.02
BACK = -D / 2

BODY, BODY_LO, BUTTER, MINT, CREAM, SNOW, PLUM = '#EF6567', '#CC323E', '#FAD86F', '#80DAAC', '#FFF1DE', '#FFF8EE', '#3B1F47'
VENT = '#C94A52'


def dome(rx, rz, n, steps, low=-90.0, axis='z', at=(0, 0, 0)):
    """Rings for a ball squashed along its axis: rx across, rz along. low: where it starts, in degrees
    (-90 is a whole ball, 0 a half)."""
    profile = [(rx * math.cos(math.radians(low + (90 - low) * i / steps)), rz * math.sin(math.radians(low + (90 - low) * i / steps))) for i in range(steps + 1)]
    profile = [(0.0, h) if r < 1e-9 else (r, h) for r, h in profile]
    return gs.revolve(profile, n, axis, at)


# ---------- the body ----------
def body():
    p = Piece()
    p.box(W, LOW_H, D, 0.16, 6)
    return p.done('body')


def feet():
    profile = [(0.07, 0.16), (0.054, 0.02), (0.05, 0.0), (0.042, -0.014), (0.03, -0.02), (0.0, -0.02)]  # a stubby peg with a rounded toe
    out = []
    for x, z in ((-0.62, 0.62), (0.62, 0.62), (-0.62, -0.62), (0.62, -0.62)):
        p = Piece()
        p.loft(gs.revolve(profile, 12, 'y'))
        out.append(p.done('foot', move=(x, 0, z)))
    return gs.merged('feet', out)


def chamber():
    """The walls of the upper half (a U seen from above, open at the front for the clear shell) and the
    flat cap on top. The back corners are true arcs, so they line up with the body's below them."""
    w, d, t, r, front = W / 2, D / 2, 0.1, 0.16, D / 2 - SHELL
    plan = [(-w, front)]  # (x, z), round the outside and back along the inside
    plan += [(-w + r + r * math.cos(a), -d + r + r * math.sin(a)) for a in (math.radians(180 + 90 * i / 6) for i in range(7))]
    plan += [(w - r + r * math.cos(a), -d + r + r * math.sin(a)) for a in (math.radians(270 + 90 * i / 6) for i in range(7))]
    plan += [(w, front), (w - t, front), (w - t, -d + t), (-w + t, -d + t), (-w + t, front)]
    p = Piece()
    p.loft([[(x, SEAM, z) for x, z in plan], [(x, SEAM + TOP_H, z) for x, z in plan]], flat=True)
    # the underside: it shows past the body's rounded top edge when the machine is seen from below the seam
    outer = plan[:16]
    inner = [(-w + t, front)] + [(-w + t, -d + t)] * 7 + [(w - t, -d + t)] * 7 + [(w - t, front)]
    p.loft([[(x, SEAM, z) for x, z in outer], [(x, SEAM, z) for x, z in inner]], closed=False, flat=True)
    walls = p.done('walls')
    p = Piece()
    p.box(W + 0.14, 0.24, D + 0.44, 0.1, 5)
    cap = p.done('cap', move=(0, SEAM + TOP_H + 0.1, 0.15))
    return gs.merged('chamber', [walls, cap])


def lining():
    """The pale inside of the chamber: its back and its two sides, one folded sheet."""
    x, zb, zf = W / 2 - 0.1 - 0.002, -D / 2 + 0.1 + 0.002, D / 2 - SHELL
    plan = [(-x, zf), (-x, zb), (x, zb), (x, zf)]
    p = Piece()
    p.loft([[(px, SEAM, pz) for px, pz in plan], [(px, SEAM + TOP_H, pz) for px, pz in plan]], closed=False, flat=True)
    return p.done('lining', solid=False, facing=(0, 0, 1))


def bin_floor():
    """The floor the capsules sit on, with the hole they leave by: a shallow countersunk dish, its three
    tones painted on the corners. It stays above the body's top, so a capsule dropping through still
    vanishes into the body."""
    y, per, hx, hz = BIN_FLOOR + 0.002, 12, HOLE[0], HOLE[1]
    x0, x1, z0, z1 = -(W - 0.04) / 2, (W - 0.04) / 2, 0.05 - (D - 0.1) / 2, 0.05 + (D - 0.1) / 2
    corners = [(x1, z1), (x1, z0), (x0, z0), (x0, z1)]
    edge = []
    for i, a in enumerate(corners):
        b = corners[(i + 1) % 4]
        edge += [(a[0] + (b[0] - a[0]) * k / per, a[1] + (b[1] - a[1]) * k / per) for k in range(per)]
    def ring(r, drop):  # the same directions as the edge points, so the floor's faces fan out evenly
        return [(hx + r * (ex - hx) / math.hypot(ex - hx, ez - hz), y - drop, hz + r * (ez - hz) / math.hypot(ex - hx, ez - hz)) for ex, ez in edge]
    p = Piece()
    p.loft([[(ex, y, ez) for ex, ez in edge], ring(0.3, 0), ring(0.25, 0.014), [(hx, y - 0.014, hz)]], flat=True, colors=['#F3B7B3', '#DC9A99', '#9C4450'])
    return p.done('bin_floor', solid=False, facing=(0, 1, 0), sharp=8)


def flats():
    """Everything on the machine that is a flat patch of one plain color: the three air holes in the side,
    the four vent slots in the back, and the dark insides of the door and the handle recess."""
    out = []
    def patch(outline, axis, color, facing, at):
        ring = [{'z': (u, v, 0), 'x': (0, v, u)}[axis] for u, v in outline]
        p = Piece()
        p.loft([[(0, 0, 0)], ring], flat=True, color=color)
        out.append(p.done('patch', solid=False, facing=facing, move=at))
    round_ = lambda r, n: [(r * math.cos(math.tau * j / n), r * math.sin(math.tau * j / n)) for j in range(n)]
    for z in (-0.42, -0.24, -0.06):
        patch(round_(0.04, 16), 'x', VENT, (1, 0, 0), (W / 2 + 0.001, 0.5, z))
    for i in range(4):
        patch(gs.rounded(0.62, 0.05, 0.025, 4, soft=False), 'z', VENT, (0, 0, -1), (0, SEAM + 0.5 + i * 0.13, BACK - 0.001))
    patch(round_(0.21, 24), 'z', PLUM, (0, 0, 1), (CHUTE[0], CHUTE[1], FRONT - 0.027))
    patch(round_(0.36, 24), 'z', '#D9505A', (0, 0, 1), (DIAL[0], DIAL[1], FRONT - 0.027))
    return gs.merged('flats', out)


def trim_cream():
    """The cream fittings that never move: the note board's backing plate, the long pill the coin unit
    sits on, and the raised rings round the door and the handle. The rings are only the half that shows."""
    out = []
    soft = 0.02
    p = Piece()
    p.plate(gs.rounded(BOARD_W + 0.12 - 2 * soft, BOARD_H + 0.12 - 2 * soft, 0.14, 5), 0.05, soft, back=False)
    out.append(p.done('backplate', about_y=math.pi, move=(0, BOARD_Y, BACK - 0.012)))
    soft = 0.03
    p = Piece()
    p.plate(gs.rounded(1.2 - 2 * soft, 0.44 - 2 * soft, 0.19, 6), 0.08, soft, back=False)
    out.append(p.done('pill', move=(0, SLOT[1], FRONT - 0.01)))
    for (x, y), big, tube, n in ((CHUTE, 0.21, 0.045, 36), (DIAL, 0.36, 0.05, 44)):
        p = Piece()
        p.loft(gs.revolve(gs.arc2(big, 0, tube, -20, 200, 8), n, 'z'))
        out.append(p.done('ring', move=(x, y, FRONT - 0.02)))
    return gs.merged('trim_cream', out)


def screws():
    """Four pan-head screws holding the note board on."""
    profile = [(0.028, 0.0), (0.028, 0.006), (0.024, 0.013), (0.015, 0.018), (0.0, 0.02)]
    out = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            p = Piece()
            p.loft(gs.revolve(profile, 10, 'z'))
            out.append(p.done('screw', about_y=math.pi, move=(sx * (BOARD_W / 2 + 0.005), BOARD_Y + sy * (BOARD_H / 2 + 0.005), BACK - 0.03)))
    return gs.merged('screws', out)


# ---------- the cap's lock ----------
def lock():
    """Stands on end here (its face looks up); the page lays it on its back and turns it about its own axis."""
    p = Piece()
    p.loft(gs.revolve([(0.055, -0.025), (0.055, 0.016), (0.052, 0.022), (0.046, 0.025), (0.0, 0.025)], 24, 'y'))
    return p.done('lock')


def lock_keyhole():
    """A real keyhole shape, so the turn of the lock can be seen. Once the page lays the lock on its back,
    +z here points down the machine: the round part is at the top and the slot hangs below it."""
    cz, r, half = -0.008, 0.015, 0.006
    meet = math.degrees(math.atan2(math.sqrt(r * r - half * half), half))
    outline = [(r * math.cos(math.radians(a)), cz + r * math.sin(math.radians(a))) for a in (meet - (360 - 2 * (90 - meet)) * i / 14 for i in range(15))]
    outline += [(-half, 0.024), (half, 0.024)]
    p = Piece()
    p.loft([[(0, 0.026, 0)], [(x, 0.026, z) for x, z in outline]], flat=True)
    return p.done('lock_keyhole', solid=False, facing=(0, 1, 0))


# ---------- the clear shell ----------
def bow(n):
    """The curve of the window's front, as (y, z) from its bottom edge to its top."""
    return [(WIN_R * math.sin(t), WIN_Z + WIN_R * math.cos(t)) for t in (-WIN_A + 2 * WIN_A * i / n for i in range(n + 1))]


def cheek(x, z_shift=0.0):
    """One flat side of the shell: from the wall's front edge out to the curve."""
    p = Piece()
    p.loft([[(x, y, D / 2 - SHELL - z_shift) for y, z in bow(24)], [(x, y, z - z_shift) for y, z in bow(24)]], closed=False, flat=True)
    return p


def shell_glass():
    p = Piece()
    p.loft([[(-GX, y, z) for y, z in bow(24)], [(GX, y, z) for y, z in bow(24)]], closed=False)
    out = [p.done('pane', solid=False, facing=(0, 0, 1))]
    for side in (-1, 1):
        out.append(cheek(side * GX).done('cheek', solid=False, facing=(side, 0, 0)))
    return gs.merged('shell_glass', out)


def shell_cheek():
    """The side panel again, on its own and in its own place: the page backs the far side of the shell
    with it, and moves it across when the machine is turned around."""
    return cheek(0.0, WIN_Z).done('shell_cheek', solid=False, facing=(1, 0, 0))


def shell_beads():
    """The molded edges: a clear rod along every edge of the shell."""
    out = []
    def rod(path, r, up):
        p = Piece()
        p.tube(path, r, 8, up)
        out.append(p.done('rod', sharp=70))  # eight sides, shaded round
    h = WIN_H / 2
    for side in (-1, 1):
        x = side * GX
        rod([(x, y, z) for y, z in bow(20)], 0.032, (1, 0, 0))
        rod([(x, -h, D / 2 - SHELL), (x, h, D / 2 - SHELL)], 0.02, (1, 0, 0))
        for end in (-1, 1):
            rod([(x, end * h, D / 2 - SHELL), (x, end * h, D / 2)], 0.02, (1, 0, 0))
    for end in (-1, 1):
        rod([(-GX, end * h, D / 2), (GX, end * h, D / 2)], 0.03, (0, 1, 0))
    return gs.merged('shell_beads', out)


# ---------- the hat ----------
def spline(points, samples):
    """The curve three.js draws through a list of points (SplineCurve.getPoints)."""
    def blend(t, p0, p1, p2, p3):
        v0, v1 = (p2 - p0) * 0.5, (p3 - p1) * 0.5
        return (2 * p1 - 2 * p2 + v0 + v1) * t ** 3 + (-3 * p1 + 3 * p2 - 2 * v0 - v1) * t ** 2 + v0 * t + p1
    last = len(points) - 1
    out = []
    for i in range(samples + 1):
        at = last * i / samples
        k = min(int(at), last)
        w = at - k
        four = [points[max(k - 1, 0)], points[k], points[min(k + 1, last)], points[min(k + 2, last)]]
        out.append(tuple(blend(w, *(q[c] for q in four)) for c in (0, 1)))
    return out


def hat_cone():
    profile = spline([(0.62, 0), (0.6, 0.2), (0.52, 0.48), (0.4, 0.74), (0.26, 0.96), (0.12, 1.12), (0, 1.2)], 12)
    profile = [(0.0, h) if r < 1e-6 else (r, h) for r, h in profile]
    rings = gs.revolve(profile, 28, 'y')
    flop = lambda p: (p[0] + 0.6 * (p[1] / 1.2) ** 3, p[1] - 0.34 * (p[1] / 1.2) ** 3, p[2])  # the tip flops over to one side
    p = Piece(uv_scale=0.6)
    p.loft([[flop(q) for q in ring] for ring in rings])
    return p.done('hat_cone')


def hat_trim():
    """The fur: the brim and the bobble, one mesh."""
    p = Piece(uv_scale=0.6)
    p.loft(gs.revolve(gs.arc2(0.62, 0.06, 0.17, 0, 360, 10), 32, 'y'))
    brim = p.done('brim')
    p = Piece(uv_scale=0.6)
    p.loft(dome(0.19, 0.19, 16, 8, axis='y', at=(0.62, 0.9, 0)))
    return gs.merged('hat_trim', [brim, p.done('bobble')])


# ---------- the coin unit ----------
def lamp_seat():
    p = Piece()
    p.loft(gs.revolve([(0.058, -0.015), (0.058, 0.007), (0.055, 0.0125), (0.049, 0.015), (0.0, 0.015)], 20, 'z'))
    return p.done('lamp_seat')


def lamp():
    p = Piece()
    p.loft(dome(0.04, 0.028, 16, 5, low=-20))
    return p.done('lamp')


def funnel():
    """The chunky lips round the coin slot. The mouth is a real funnel: it slopes in to the slit, which
    the page lays across the bottom of it."""
    soft = 0.028
    mouth = [[(x, y, 0.035) for x, y in gs.rounded(0.07, 0.32, 0.024, 5)], [(x, y, 0.012) for x, y in gs.rounded(0.046, 0.296, 0.014, 5)]]
    p = Piece()
    p.plate(gs.rounded(0.2 - 2 * soft, 0.5 - 2 * soft, 0.07, 5), 0.07, soft, back=False, front_hole=mouth)
    return p.done('funnel')


def return_btn():
    p = Piece()
    p.loft(dome(0.06, 0.036, 16, 7))
    return p.done('return_btn')


# ---------- the door ----------
def door_flap():
    """A shallow clear dome, hung from the hinge above it by the page."""
    profile = [(0.0, 0.12 - 0.0597)] + [(0.24 * math.sin(f), 0.12 * math.cos(f) - 0.0597) for f in (1.05 * i / 7 for i in range(1, 8))]
    p = Piece()
    p.loft(gs.revolve(profile, 28, 'z'))
    return p.done('door_flap', solid=False, facing=(0, 0, 1))


def door_pull():
    p = Piece()
    p.loft(dome(0.032, 0.06, 12, 6, axis='x'))
    return p.done('door_pull')


# ---------- the handle ----------
def dial_knob():
    """The knob and the little cap at its middle, built about the point the dial turns on. The face is
    flat (the printed arrows lie on it) and the edge swells into a rounded rim."""
    rim = gs.arc2(0.265, 0.06, 0.038, -58, 128, 6)
    rings = gs.revolve([(0.285, -0.03)] + rim + [(0.0, 0.09)], 44, 'z')
    p = Piece()
    p.loft(rings[:-1])
    p.loft(rings[-2:], flat=True)  # the face is laid out flat, so the grain does not pinch toward the middle
    knob = p.done('knob')
    p = Piece()
    p.loft(dome(0.05, 0.03, 14, 5, low=-40, at=(0, 0, 0.27)))
    return gs.merged('dial_knob', [knob, p.done('cap')])


def dial_grip():
    """The bar you turn it by: a fat pill lying across the knob."""
    ends = [(0.09 * math.cos(math.radians(a)), 0.09 * math.sin(math.radians(a))) for a in (-90 + 90 * i / 4 for i in range(5))]
    profile = [(0.0, -0.27)] + [(r, -0.18 + h) for r, h in ends[1:]] + [(r, 0.18 - h) for r, h in reversed(ends[1:])] + [(0.0, 0.27)]
    p = Piece()
    p.loft(gs.revolve(profile, 14, 'x', at=(0, 0, 0.17)))
    return p.done('dial_grip')


def dial_glow():
    p = Piece()
    p.loft(gs.revolve(gs.arc2(0.435, 0, 0.022, 0, 360, 6), 40, 'z'))
    return p.done('dial_glow', sharp=75)


# ---------- the token ----------
def coin():
    """One piece: the disc, a raised rim on both faces, and a star standing proud of each."""
    half = [(0.072, 0.011), (0.077, 0.019), (0.086, 0.023), (0.095, 0.019), (0.1, 0.01)]
    profile = [(0.0, 0.011)] + half + [(r, -h) for r, h in reversed(half)] + [(0.0, -0.011)]
    p = Piece()
    p.loft(gs.revolve(profile, 28, 'z'))
    out = [p.done('disc', sharp=65)]
    star = [((0.028 if i % 2 else 0.06) * math.cos(math.tau * i / 10 + math.pi / 2), (0.028 if i % 2 else 0.06) * math.sin(math.tau * i / 10 + math.pi / 2)) for i in range(10)]
    for side in (1, -1):
        p = Piece()
        p.loft([[(x, y, side * 0.011) for x, y in star], [(x, y, side * 0.017) for x, y in star], [(0, 0, side * 0.017)]], flat=True)
        out.append(p.done('star'))
    return gs.merged('coin', out)


# ---------- putting it together ----------
def build(coll):
    """Make every part, each hanging from an empty that stands where the page puts it. Returns the mesh
    objects by name."""
    m = gs.material
    red = m('clay_red', BODY, roughness=0.82, sheen=0.7, sheen_roughness=0.55)
    cream = m('clay_cream', CREAM, roughness=0.82, sheen=0.7, sheen_roughness=0.55)
    snow = m('clay_snow', SNOW, roughness=0.82, sheen=0.7, sheen_roughness=0.55)
    fur = m('fuzz_snow', SNOW, roughness=1.0, sheen=1.0, sheen_roughness=0.8)
    butter = m('satin_butter', BUTTER, roughness=0.42, coat=0.35, coat_roughness=0.4)
    glass = m('glass', '#E9EDFF', roughness=0.05, alpha=0.16)
    pale = m('lining', '#F6C6C2', roughness=1.0)
    made = {}
    root = gs.empty('machine', coll)  # the page's "rig": turn this and the whole machine turns

    def hold(name, at=(0, 0, 0), parent=None):
        return gs.empty(name, coll, gs.site(at), parent or root)

    def part(name, mesh, material, at=(0, 0, 0), parent=None):
        made[name] = gs.put(name, mesh, coll, material, hold(name + '_at', at, parent))
        return made[name]

    part('body', body(), red, (0, BASE + LOW_H / 2, 0))
    part('feet', feet(), m('clay_red_dark', BODY_LO, roughness=0.82, sheen=0.7, sheen_roughness=0.55))
    part('chamber', chamber(), red)
    part('lining', lining(), pale)
    part('bin_floor', bin_floor(), m('floor', '#FFFFFF', roughness=1.0, vertex_color=True))
    part('flats', flats(), m('print', '#FFFFFF', roughness=1.0, vertex_color=True))
    part('trim_cream', trim_cream(), cream)
    part('screws', screws(), butter)
    part('lamp_seat', lamp_seat(), snow, (-0.42, SLOT[1], FRONT + 0.03))
    part('lamp', lamp(), m('lamp', SNOW, roughness=0.4), (-0.42, SLOT[1], FRONT + 0.045))
    part('funnel', funnel(), butter, (SLOT[0], SLOT[1], FRONT + 0.04))
    part('return_btn', return_btn(), m('clay_mint', MINT, roughness=0.82, sheen=0.7, sheen_roughness=0.55), (0.44, SLOT[1], FRONT + 0.035))

    on_cap = hold('lock_at', (0.52, SEAM + TOP_H + 0.1, D / 2 + 0.38))
    on_cap.rotation_euler = (math.pi / 2, 0, 0)  # laid on its back, face to the front
    made['lock'] = gs.put('lock', lock(), coll, butter, on_cap)
    made['lock_keyhole'] = gs.put('lock_keyhole', lock_keyhole(), coll, m('plum', PLUM, roughness=1.0), on_cap)

    shell = hold('shell', (0, WIN_Y, 0))
    made['shell_glass'] = gs.put('shell_glass', shell_glass(), coll, glass, shell)
    made['shell_beads'] = gs.put('shell_beads', shell_beads(), coll, m('bead', '#FFFFFF', roughness=0.05, alpha=0.34), shell)
    part('shell_cheek', shell_cheek(), pale, (-GX + 0.006, 0, WIN_Z), shell)

    hat = hold('hat', (0.2, SEAM + TOP_H + 0.22, 0.2))
    hat.rotation_euler = (0, -HAT_TILT, 0)  # the page's turn about z is Blender's about -y
    hat.scale = (0.6, 0.6, 0.6)
    made['hat_cone'] = gs.put('hat_cone', hat_cone(), coll, red, hat)
    made['hat_trim'] = gs.put('hat_trim', hat_trim(), coll, fur, hat)

    hinge = hold('door_hinge', (CHUTE[0], CHUTE[1] + 0.18, FRONT + 0.01))
    part('door_flap', door_flap(), m('door', '#FFFFFF', roughness=0.08, coat=1.0, alpha=0.28), (0, -0.18, 0), hinge)
    part('door_pull', door_pull(), snow, (0, -0.34, 0.04), hinge)

    dial = hold('dial', (DIAL[0], DIAL[1], FRONT))
    made['dial_knob'] = gs.put('dial_knob', dial_knob(), coll, snow, dial)
    made['dial_grip'] = gs.put('dial_grip', dial_grip(), coll, m('clay_butter', BUTTER, roughness=0.6, sheen=0.7, sheen_roughness=0.55), dial)
    part('dial_glow', dial_glow(), m('glow', '#FFF2B8', roughness=1.0, emission='#FFF2B8', emission_strength=1.0), (DIAL[0], DIAL[1], FRONT + 0.005))

    part('coin', coin(), m('gold', '#FFD35A', roughness=0.38, metallic=0.35, coat=0.4), (1.3, 0.3, 0.5))  # set down beside the machine; the page flies it about
    return made
