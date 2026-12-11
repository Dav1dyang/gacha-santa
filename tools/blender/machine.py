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
BACK = -D / 2
# The back is a service door. It hangs on the left as you face the back (that is +x here), stands proud of
# the body, and closes a bay sunk into it. The paper on its inside is the size the note board always was.
DOOR_W, DOOR_H, DOOR_T = 1.36, 1.96, 0.07
DOOR_Y = BASE + LOW_H / 2          # the door's middle, and the bay's
DOOR_GAP = 0.006                   # the air between the shut door and the body
HINGE_X, HINGE_Y = 0.73, 0.62      # the line the door swings about, and how far up and down from the middle its two hinges sit
BAY_W, BAY_H, BAY_D = 1.12, 1.72, 0.4
BOARD_W, BOARD_H, BOARD_DROP = 1.24, 1.6, 0.13  # the writing paper, and how far below the door's middle its own middle is
KEYHOLE = (-0.43, 0.79)            # the keyhole, measured from the door's middle
LOCK_SCALE = 2.6                   # the door's lock is the lid's little lock, drawn this many times larger
LOCK_OUT = 0.015                   # how far the middle of that lock stands out from the door's outer face

BODY, MINT, CREAM, SNOW, PLUM = '#EF6567', '#80DAAC', '#FFF1DE', '#FFF8EE', '#3B1F47'
# look B: warm white moulded plastic, a coral lid and dial ring, cream trim
WHITE, WHITE_LO, CORAL, STEEL = '#EFE8DC', '#DDD3C4', '#EF7068', '#C9CCD2'
VENT, PART_LINE, INSIDE = '#C9BCAA', '#CDBFAE', '#4A3A45'

# the paper card that hangs inside the front of the window, where a real machine shows what is in it.
# It hangs from under the lid, clear of where the capsules rest, so a party of two or three is never hidden.
CARD_W, CARD_H, CARD_X, CARD_GAP = 0.62, 0.74, -0.34, 0.035
CARD_Y = SEAM + TOP_H - 0.03 - CARD_H  # its bottom edge
ARCH_W, ARCH_DROP = 0.22, 0.25  # the exit: half its width (and the radius of its round top), and how far its straight part hangs below the middle
RING_IN, RING_OUT = 0.3, 0.45   # the coral ring the dial sits in
LINE_Y = 1.625                  # the part line round the body
SEAM_X = 0.66                   # the panel seam down the front, under the part line
TRAY = (0.5, 0.27, 0.34)        # the scoop under the exit: width, how far it stands out, and the height of its rim
SLIP = (0.24, 0.3)              # the paper slip on the front panel
BAND = (0.3, 0.9, 0.4, 1.2)     # the name band on the side: its middle (z, y), its width and its height


def dome(rx, rz, n, steps, low=-90.0, axis='z', at=(0, 0, 0)):
    """Rings for a ball squashed along its axis: rx across, rz along. low: where it starts, in degrees
    (-90 is a whole ball, 0 a half)."""
    profile = [(rx * math.cos(math.radians(low + (90 - low) * i / steps)), rz * math.sin(math.radians(low + (90 - low) * i / steps))) for i in range(steps + 1)]
    profile = [(0.0, h) if r < 1e-9 else (r, h) for r, h in profile]
    return gs.revolve(profile, n, axis, at)


# ---------- the body ----------
def body():
    """The lower half: a box with every edge rounded. The bay behind the service door is sunk into its back:
    a hollow with a floor, so the capsule dropping through the middle of the body is never seen from it."""
    p = Piece()
    p.box(W, LOW_H, D, 0.16, 6)
    p.pocket((0, 0, -1), gs.rounded(BAY_W, BAY_H, 0.1, 3, soft=False), BAY_D, lip=0.03)
    return p.done('body')


def feet():
    profile = [(0.1, 0.16), (0.1, 0.03), (0.094, 0.006), (0.08, -0.012), (0.06, -0.02), (0.0, -0.02)]  # a stubby round foot with a soft edge
    out = []
    for x, z in ((-0.6, 0.6), (0.6, 0.6), (-0.6, -0.6), (0.6, -0.6)):
        p = Piece()
        p.loft(gs.revolve(profile, 14, 'y'))
        out.append(p.done('foot', move=(x, 0, z)))
    return gs.merged('feet', out)


def chamber():
    """The walls of the upper half: a U seen from above, open at the front for the clear shell. The back
    corners are true arcs, so they line up with the body's below them. With them, the band that closes
    the top under the lid (the lid itself is in trim_coral())."""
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
    p.box(W + 0.03, 0.1, D + 0.03, 0.035, 3)
    return gs.merged('chamber', [walls, p.done('collar', move=(0, SEAM + TOP_H + 0.02, 0))])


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
    p.loft([[(ex, y, ez) for ex, ez in edge], ring(0.3, 0), ring(0.25, 0.014), [(hx, y - 0.014, hz)]], flat=True, colors=['#F9E3DA', '#EBCBC0', '#9A6A68'])
    return p.done('bin_floor', solid=False, facing=(0, 1, 0), sharp=8)


def z_card(y):
    """How far forward the paper card stands at height y: the curve of the glass, a little way inside it."""
    return WIN_Z + math.sqrt((WIN_R - CARD_GAP) ** 2 - (y - WIN_Y) ** 2)


def arch(n=14):
    """The outline of the exit, about its middle: straight sides under a round top, counter-clockwise from
    the bottom left."""
    return [(-ARCH_W, -ARCH_DROP), (ARCH_W, -ARCH_DROP)] + [(ARCH_W * math.cos(math.pi * i / n), ARCH_W * math.sin(math.pi * i / n)) for i in range(n + 1)]


def flats():
    """Everything on the machine that is a flat patch of one plain color: the three air holes in the side,
    the four vent slots in the back, the dark inside of the exit, and the part line that runs round the
    body under the coin unit."""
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
    patch(arch(), 'z', INSIDE, (0, 0, 1), (CHUTE[0], CHUTE[1] - 0.02, FRONT - 0.027))
    # The body's own outline, a hair outside it. The outline starts and ends on the back, so the line is
    # left open there, stopping at either side of the doorway: the service door covers the gap when shut.
    line = gs.rounded(W + 0.004, D + 0.004, 0.162, 6, soft=False)
    jamb = BAY_W / 2 + 0.03
    line = [(jamb, line[0][1])] + line + [(-jamb, line[-1][1])]
    p = Piece()
    p.loft([[(x, LINE_Y - 0.006, z) for x, z in line], [(x, LINE_Y + 0.006, z) for x, z in line]], closed=False, flat=True, color=PART_LINE)
    out.append(p.done('part_line'))
    p = Piece()
    p.loft([[(SEAM_X - 0.005, 0.3, D / 2 + 0.001), (SEAM_X + 0.005, 0.3, D / 2 + 0.001)], [(SEAM_X - 0.005, LINE_Y, D / 2 + 0.001), (SEAM_X + 0.005, LINE_Y, D / 2 + 0.001)]], closed=False, flat=True, color=PART_LINE)
    out.append(p.done('seam', solid=False, facing=(0, 0, 1)))
    return gs.merged('flats', out)


def trim_cream():
    """The cream fittings that never move: the long pill the coin unit sits on, the raised lip round the
    exit, the scoop tray under it (a real dish, open underneath where nobody looks), and the two curved
    arrows that stand proud of the coral ring round the dial."""
    out = []
    soft = 0.03
    p = Piece()
    p.plate(gs.rounded(1.2 - 2 * soft, 0.44 - 2 * soft, 0.19, 6), 0.08, soft, back=False)
    out.append(p.done('pill', move=(0, SLOT[1], FRONT - 0.01)))
    cx, cy = CHUTE[0], CHUTE[1] - 0.02
    path = [(cx - ARCH_W, cy - ARCH_DROP, FRONT - 0.02)] + [(cx + ARCH_W * math.cos(a), cy + ARCH_W * math.sin(a), FRONT - 0.02) for a in (math.pi - math.pi * i / 16 for i in range(17))] + [(cx + ARCH_W, cy - ARCH_DROP, FRONT - 0.02)]
    p = Piece()
    p.tube(path, 0.034, 8, (0, 0, 1))
    out.append(p.done('exit_lip', sharp=70))
    rim = gs.rounded(TRAY[0], TRAY[1], 0.1, 5, soft=False)  # seen from above: (x, z) about the tray's middle
    def level(inset, y):
        return [(x, y, -z) for x, z in gs.grow(rim, -inset)]
    p = Piece()
    p.loft([level(0.03, TRAY[2] - 0.13), level(0.0, TRAY[2] - 0.1), level(0.0, TRAY[2] - 0.02), level(0.012, TRAY[2]), level(0.036, TRAY[2] - 0.004),
            level(0.06, TRAY[2] - 0.05), level(0.1, TRAY[2] - 0.075), [(0, TRAY[2] - 0.075, 0)]])
    out.append(p.done('tray', move=(CHUTE[0], 0, D / 2 - 0.03 + TRAY[1] / 2)))
    mid, top = (RING_IN + RING_OUT) / 2 + 0.01, FRONT + 0.003  # the arrows stand a little proud of the ring's face
    for start in (2.72, 2.72 - math.pi):  # each runs clockwise: this way round
        end = start - 1.15
        p = Piece()
        p.tube([(DIAL[0] + mid * math.cos(a), DIAL[1] + mid * math.sin(a), top) for a in (start + (end - start) * i / 10 for i in range(11))], 0.021, 6, (0, 0, 1))
        out.append(p.done('shaft', sharp=70))
        ax, ay, tx, ty = math.cos(end), math.sin(end), math.sin(end), -math.cos(end)  # out from the middle, and the way it points
        head = [(DIAL[0] + mid * ax + s * ax + f * tx, DIAL[1] + mid * ay + s * ay + f * ty) for s, f in ((0.062, -0.014), (-0.062, -0.014), (0.0, 0.1))]
        p = Piece()
        p.loft([[(x, y, top - 0.012) for x, y in head], [(x, y, top + 0.013) for x, y in head], [(sum(x for x, y in head) / 3, sum(y for x, y in head) / 3, top + 0.013)]], flat=True)
        out.append(p.done('head'))
    return gs.merged('trim_cream', out)


def trim_coral():
    """The coral parts that never move: the lid, flush with the body so the window bulges out under it,
    and the wide ring the dial sits in."""
    p = Piece()
    p.box(W + 0.05, 0.16, D + 0.05, 0.07, 4)
    out = [p.done('lid', move=(0, SEAM + TOP_H + 0.14, 0))]
    profile = [(RING_OUT + 0.02, 0.0)] + gs.arc2(RING_OUT, 0.015, 0.02, 0, 90, 4) + gs.arc2(RING_IN + 0.02, 0.015, 0.02, 90, 180, 4) + [(RING_IN, 0.0)]
    p = Piece()
    p.loft(gs.revolve(profile, 40, 'z'))
    out.append(p.done('ring', move=(DIAL[0], DIAL[1], FRONT - 0.03)))
    return gs.merged('trim_coral', out)


def clear_trim():
    """The clear holders for paper: the rail the display card hangs from, across its top edge just inside
    the glass, and the little cover over the price slip on the coin unit."""
    out = []
    top = CARD_Y + CARD_H - 0.014
    p = Piece()
    p.tube([(CARD_X - CARD_W / 2 - 0.03, top, z_card(top) + 0.02), (CARD_X + CARD_W / 2 + 0.03, top, z_card(top) + 0.02)], 0.014, 8, (0, 1, 0))
    out.append(p.done('card_rail', sharp=70))
    soft = 0.006
    p = Piece()
    p.plate(gs.rounded(0.39 - 2 * soft, 0.21 - 2 * soft, 0.05, 5), 0.016, soft, back=False)
    out.append(p.done('slip_cover', move=(0.14, SLOT[1], FRONT + 0.04)))
    return gs.merged('clear_trim', out)


def card_paper():
    """The display card: a sheet of paper that follows the curve of the glass and hangs from its top edge,
    its free bottom corner lifting away from the glass. Built about the middle of its bottom edge, so the
    page can slide it up along the glass and out, and drop another in. Its UVs are the whole picture; the
    page paints it."""
    def point(u, v):
        y = v * CARD_H
        curl = max(0.0, u - 0.66) * max(0.0, 0.3 - v) / (0.34 * 0.3)
        return ((u - 0.5) * CARD_W - 0.02 * curl * curl, y + 0.04 * curl * curl, z_card(CARD_Y + y) - z_card(CARD_Y) - 0.085 * curl * curl)
    return gs.sheet('card_paper', 6, 10, point)


def slip_paper():
    """A little paper slip for the front panel, one corner lifting. Built about its middle; the page sticks
    it on a touch crooked and paints it."""
    def point(u, v):
        lift = max(0.0, u - 0.6) * max(0.0, 0.4 - v) / (0.4 * 0.4)
        return ((u - 0.5) * SLIP[0] - 0.012 * lift * lift, (v - 0.5) * SLIP[1] + 0.012 * lift * lift, 0.04 * lift * lift)
    return gs.sheet('slip_paper', 4, 5, point)


def screws():
    """The steel fittings that never move. Pan-head screws: four at the corners of the name band on the
    side, two beside the seam down the front. And the two hinges the service door hangs on: a barrel on the
    line the door swings about, on a block that stands on the body. The barrel is thinner than the gap
    between that line and the door's edge, and the block keeps to the body's side of the door's outer
    face, so the door swings a full half turn and touches neither."""
    profile = [(0.028, 0.0), (0.028, 0.006), (0.024, 0.013), (0.015, 0.018), (0.0, 0.02)]
    out = []
    axis = BACK - DOOR_GAP - DOOR_T
    for sy in (-1, 1):
        p = Piece()
        p.loft(gs.revolve([(0.0, -0.15), (0.03, -0.15), (0.045, -0.135), (0.045, 0.135), (0.03, 0.15), (0.0, 0.15)], 8, 'y'))
        out.append(p.done('barrel', move=(HINGE_X, DOOR_Y + sy * HINGE_Y, axis)))
        p = Piece()
        p.box(0.07, 0.26, 0.12, 0.02, 1)
        out.append(p.done('block', move=(HINGE_X - 0.005, DOOR_Y + sy * HINGE_Y, BACK)))
    for sx in (-1, 1):
        for sy in (-1, 1):
            p = Piece()
            p.loft(gs.revolve(profile, 10, 'z'))
            out.append(p.done('screw', about_y=math.pi / 2, move=(W / 2 - 0.004, BAND[1] + sy * (BAND[3] / 2 + 0.045), BAND[0] + sx * (BAND[2] / 2 - 0.04))))
    for y in (0.36, LINE_Y - 0.09):
        p = Piece()
        p.loft(gs.revolve(profile, 10, 'z'))
        out.append(p.done('screw', move=(SEAM_X + 0.05, y, D / 2 - 0.004)))
    return gs.merged('screws', out)


# ---------- the service door ----------
# All three are built about the line the door swings on, which runs up its outer face 0.05 out from its
# edge: x is measured back from that line toward the door's far edge, z from the outer face in toward the body.
def service_door():
    """The door itself: a thick plate, soft at every edge, the same on both faces."""
    soft = 0.02
    p = Piece()
    p.plate(gs.rounded(DOOR_W - 2 * soft, DOOR_H - 2 * soft, 0.1, 4), DOOR_T, soft, seg=2)
    return p.done('service_door', about_y=math.pi, move=(-HINGE_X, 0, DOOR_T / 2))


def service_trim():
    """The two steel straps that carry the door, one beside each hinge. They move with it."""
    out = []
    soft, long_, tall, thick = 0.008, 0.36, 0.11, 0.024
    for sy in (-1, 1):
        p = Piece()
        p.plate(gs.rounded(long_ - 2 * soft, tall - 2 * soft, tall / 2 - soft, 3), thick, soft, seg=1, back=False)
        out.append(p.done('strap', about_y=math.pi, move=(-0.05 - long_ / 2, sy * HINGE_Y, -thick / 2)))
    return gs.merged('service_trim', out)


def service_paper():
    """The paper on the inside of the door, where notes are written. It is flat and its UVs are the whole
    picture (u across, v up, as you read it with the door open), so the page can paint it and can tell
    where on it a finger is."""
    def point(u, v):
        return (-HINGE_X + (u - 0.5) * BOARD_W, -BOARD_DROP + (v - 0.5) * BOARD_H, DOOR_T + 0.002)
    return gs.sheet('service_paper', 1, 1, point)


# ---------- the caps the coin return button can wear ----------
# The round one (return_btn, below) is the one it has always worn. Each of these sits on the same seat: built
# about the same point, face to the front, as tall as the round one, and sunk as deep into the panel.
def cap(name, outline, top=0.036, sunk=0.04):
    """A cap with the given outline: a softly domed face, a rounded shoulder, straight sides."""
    rings = [[(0, 0, top)]]
    for scale, z in ((0.6, top - 0.003), (0.92, top - 0.012), (1.0, top - 0.027), (1.0, -sunk)):
        rings.append([(x * scale, y * scale, z) for x, y in outline])
    p = Piece()
    p.loft(rings, flat=True)
    return p.done(name)


def cap_star():
    turn = lambda a, r: (r * math.cos(math.radians(a)), r * math.sin(math.radians(a)))
    outline = []
    for k in range(5):  # each point is blunted: three points across its tip, then the notch
        a = 90 + 72 * k
        outline += [turn(a - 10, 0.061), turn(a, 0.066), turn(a + 10, 0.061), turn(a + 36, 0.037)]
    return cap('cap_star', outline)


def cap_heart():
    outline = []
    for i in range(18):  # the usual heart curve, with a point on the notch and one on the tip
        t = math.tau * i / 18
        outline.append((-16 * math.sin(t) ** 3, 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t) + 2.5))
    return cap('cap_heart', [(x * 0.0041, y * 0.0041) for x, y in outline])


def cap_square():
    return cap('cap_square', gs.rounded(0.12, 0.12, 0.032, 3, soft=False))


def cap_dish():
    """An arcade button: a raised rim round a shallow dish."""
    p = Piece()
    p.loft(gs.revolve([(0.0, 0.02), (0.028, 0.022), (0.042, 0.029), (0.049, 0.036), (0.056, 0.035), (0.062, 0.026), (0.062, -0.04)], 14, 'z'))
    return p.done('cap_dish')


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
    """A tinted clear cover the shape of the exit, bulging a little, hung from the hinge above it by the
    page. It stops short of the tray, so a capsule in the tray shows under it."""
    n, w, cy, low = 14, ARCH_W - 0.008, -0.02, -0.215
    edge = [(-w, low), (w, low)] + [(w * math.cos(math.pi * i / n), w * math.sin(math.pi * i / n)) for i in range(n + 1)]
    mid = (0.0, -0.05)
    rings = [[(mid[0] + (x - mid[0]) * k, cy + mid[1] + (y - mid[1]) * k, 0.06 * (1 - k * k)) for x, y in edge] for k in (1.0, 0.86, 0.62, 0.34)]
    p = Piece()
    p.loft(rings + [[(mid[0], cy + mid[1], 0.06)]], flat=True)
    return p.done('door_flap', solid=False, facing=(0, 0, 1))


def door_pull():
    """The finger lip along the bottom edge of the flap."""
    p = Piece()
    p.tube([(-ARCH_W + 0.03, 0, 0), (ARCH_W - 0.03, 0, 0)], 0.024, 8, (0, 1, 0))
    return p.done('door_pull', sharp=70)


# ---------- the handle ----------
def dial_knob():
    """The knob, built about the point the dial turns on. The face is flat and the edge swells into a
    rounded rim."""
    rim = gs.arc2(0.25, 0.06, 0.038, -58, 128, 6)
    rings = gs.revolve([(0.27, -0.03)] + rim + [(0.0, 0.09)], 44, 'z')
    p = Piece()
    p.loft(rings[:-1])
    p.loft(rings[-2:], flat=True)  # the face is laid out flat, so the grain does not pinch toward the middle
    return p.done('dial_knob')


def dial_grip():
    """The bar you turn it by: a chunky block with soft edges, standing across the knob."""
    p = Piece()
    p.box(0.53, 0.17, 0.2, 0.07, 4)
    return p.done('dial_grip', move=(0, 0, 0.16))


def dial_glow():
    p = Piece()
    p.loft(gs.revolve(gs.arc2(RING_OUT + 0.035, 0, 0.022, 0, 360, 6), 40, 'z'))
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
    clay = dict(roughness=0.82, sheen=0.7, sheen_roughness=0.55)
    white = m('satin_white', WHITE, roughness=0.5, coat=0.3, coat_roughness=0.35)
    coral = m('satin_coral', CORAL, roughness=0.5, coat=0.3, coat_roughness=0.35)
    red = m('clay_red', BODY, **clay)  # the hat stays Santa red
    cream = m('clay_cream', CREAM, **clay)
    snow = m('clay_snow', SNOW, **clay)
    fur = m('fuzz_snow', SNOW, roughness=1.0, sheen=1.0, sheen_roughness=0.8)
    steel = m('satin_steel', STEEL, roughness=0.35, metallic=0.6)
    glass = m('glass', '#E9EDFF', roughness=0.05, alpha=0.16)
    clear = m('clear', '#FFFFFF', roughness=0.05, alpha=0.3)
    paper = m('paper', '#FFFDF8', roughness=1.0)
    pale = m('lining', '#F8D9CF', roughness=1.0)
    made = {}
    root = gs.empty('machine', coll)  # the page's "rig": turn this and the whole machine turns

    def hold(name, at=(0, 0, 0), parent=None):
        return gs.empty(name, coll, gs.site(at), parent or root)

    def part(name, mesh, material, at=(0, 0, 0), parent=None):
        made[name] = gs.put(name, mesh, coll, material, hold(name + '_at', at, parent))
        return made[name]

    part('body', body(), white, (0, BASE + LOW_H / 2, 0))
    part('feet', feet(), m('satin_white_dark', WHITE_LO, roughness=0.5, coat=0.3, coat_roughness=0.35))
    part('chamber', chamber(), white)
    part('lining', lining(), pale)
    part('bin_floor', bin_floor(), m('floor', '#FFFFFF', roughness=1.0, vertex_color=True))
    part('flats', flats(), m('print', '#FFFFFF', roughness=1.0, vertex_color=True))
    part('trim_cream', trim_cream(), cream)
    part('trim_coral', trim_coral(), coral)
    part('clear_trim', clear_trim(), clear)
    part('screws', screws(), steel)
    card = part('card_paper', card_paper(), paper, (CARD_X, CARD_Y, z_card(CARD_Y)))
    card.parent.rotation_euler = (0, 0.03, 0)  # a touch crooked (the page's turn about z is Blender's about -y)
    slip = part('slip_paper', slip_paper(), paper, (-0.5, 1.02, D / 2 + 0.003))
    slip.parent.rotation_euler = (0, -0.09, 0)
    part('lamp_seat', lamp_seat(), snow, (-0.42, SLOT[1], FRONT + 0.03))
    part('lamp', lamp(), m('lamp', SNOW, roughness=0.4), (-0.42, SLOT[1], FRONT + 0.045))
    part('funnel', funnel(), steel, (SLOT[0], SLOT[1], FRONT + 0.04))
    mint = m('clay_mint', MINT, **clay)
    part('return_btn', return_btn(), mint, (0.44, SLOT[1], FRONT + 0.035))
    for i, make in enumerate((cap_star, cap_heart, cap_square, cap_dish)):  # the spare caps, set down in a row beside the machine
        part(make.__name__, make(), mint, (1.2 + 0.22 * i, 0.04, 1.0)).parent.rotation_euler = (-math.pi / 2, 0, 0)

    swing = hold('service_swing', (HINGE_X, DOOR_Y, BACK - DOOR_GAP - DOOR_T))  # the line the door swings about
    made['service_door'] = gs.put('service_door', service_door(), coll, cream, swing)
    made['service_trim'] = gs.put('service_trim', service_trim(), coll, steel, swing)
    made['service_paper'] = gs.put('service_paper', service_paper(), coll, paper, swing)

    on_cap = hold('lock_at', (0.52, SEAM + TOP_H + 0.14, D / 2 + 0.03))  # on the front edge of the lid
    on_cap.rotation_euler = (math.pi / 2, 0, 0)  # laid on its back, face to the front
    made['lock'] = gs.put('lock', lock(), coll, steel, on_cap)
    plum = m('plum', PLUM, roughness=1.0)
    made['lock_keyhole'] = gs.put('lock_keyhole', lock_keyhole(), coll, plum, on_cap)
    # The service door's lock is the same shape drawn again, larger: the page does that itself, so here it is
    # only stood in place to be looked at, and is left out of what build() hands back (nothing is in the file twice).
    on_door = hold('service_lock_at', (-HINGE_X + KEYHOLE[0], KEYHOLE[1], -LOCK_OUT), swing)
    on_door.rotation_euler = (math.pi / 2, 0, math.pi)  # face to the back, the slot of the keyhole hanging down
    on_door.scale = (LOCK_SCALE, LOCK_SCALE, LOCK_SCALE)
    gs.put('service_lock_seen', made['lock'].data, coll, None, on_door)
    gs.put('service_keyhole_seen', made['lock_keyhole'].data, coll, None, on_door)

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
    part('door_flap', door_flap(), m('door', '#C9B8C4', roughness=0.08, coat=1.0, alpha=0.4), (0, -0.18, 0), hinge)
    part('door_pull', door_pull(), cream, (0, -0.41, 0.012), hinge)

    dial = hold('dial', (DIAL[0], DIAL[1], FRONT))
    made['dial_knob'] = gs.put('dial_knob', dial_knob(), coll, snow, dial)
    made['dial_grip'] = gs.put('dial_grip', dial_grip(), coll, cream, dial)
    part('dial_glow', dial_glow(), m('glow', '#FFF2B8', roughness=1.0, emission='#FFF2B8', emission_strength=1.0), (DIAL[0], DIAL[1], FRONT + 0.005))

    part('coin', coin(), m('gold', '#FFD35A', roughness=0.38, metallic=0.35, coat=0.4), (1.3, 0.3, 0.5))  # set down beside the machine; the page flies it about
    return made
