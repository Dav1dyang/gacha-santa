# The works behind the service door, and the key that opens it: the second model file.
#
# Nobody sees any of this until a door is opened, so it is kept out of the file every visitor downloads.
# What every visitor does see (the shut door, its hinges, the caps the coin return button can wear) is in
# machine.py.
#
# Everything in the bay is given in the bay's own axes, as you see it standing behind the machine with the
# door open: u to the right, v up from the ground, w out of the bay's back wall toward you. The page hangs
# the lot from one object that stands on the back wall, turned to face the back, so these read side by
# side with the numbers in site/toy3d.js the same way machine.py's do.
#
# As in machine.py: what never moves is built where it stands (and joined into one mesh, with its plain
# colors painted on its corners), and what the page moves is built about the point it turns or slides on.
#
# Every thing a finger goes for is at least 0.2 across, which is 44 pixels on a phone when the page comes
# in close to the open bay. check() at the foot of this file fails the build if one is smaller, pokes out
# of the bay, or sits over another.
import math

import gs_lib as gs
from gs_lib import Piece
from machine import BACK, BAY_W, BAY_H, BAY_D, DOOR_Y, DOOR_T, HINGE_X, KEYHOLE, LOCK_OUT, LOCK_SCALE, CREAM, CORAL, STEEL, PLUM, SNOW, WHITE_LO

U0, U1, V0, V1 = -BAY_W / 2, BAY_W / 2, DOOR_Y - BAY_H / 2, DOOR_Y + BAY_H / 2  # the bay's walls: left, right, floor, ceiling

# ---------- the same numbers as site/toy3d.js: keep them in step ----------
# Where the page puts each thing it moves (u, v, w), and for the ones that rest at an angle, the turn about w.
PLACES = {
    'socket_off': (-0.43, 0.575, 0.11),  # the lamp's five sockets, in a row along the floor
    'socket_amber': (-0.215, 0.575, 0.11),
    'socket_pink': (0.0, 0.575, 0.11),
    'socket_periwinkle': (0.215, 0.575, 0.11),
    'socket_butter': (0.43, 0.575, 0.11),
    'plug': (-0.43, 0.63, 0.11),         # its tip, seated in the first socket
    'gear_big': (-0.35, 1.1, 0.03, 0.2443),
    'gear_mid': (-0.0847, 1.15, 0.03, 0.4191),
    'gear_small': (0.1118, 1.101, 0.03, 0.1043),
    'pawl': (-0.1406, 1.4156, 0.085, -2.1817),
    'coin': (0.39, 1.065, 0.058),
    'bell': (0.4125, 1.87, 0.13),
    'loose_screw': (0.075, 1.44, 0.11),
    'switch': (-0.3475, 1.9475, 0.15),   # the seat on the switch, where the cap in use sits
    'switch_plug': (-0.455, 1.9475, 0.095),  # the tip of the switch's plug, in the switch's left side
    'seat_dome': (-0.1125, 1.9475, 0.08),  # where each cap waits in the tray while another is in use
    'seat_star': (0.1225, 1.9475, 0.08),
    'seat_heart': (-0.3475, 1.7125, 0.08),
    'seat_square': (-0.1125, 1.7125, 0.08),
    'seat_dish': (0.1225, 1.7125, 0.08),
    'lamp_ring': (0.556, 0.87, 0.24),    # where the lamp's wire leaves the bay, in the right wall
}
BAY_CAP = 1.75
BAY_COIN = 1.12
# ^ how many times larger than on the front of the machine a cap and the coin are drawn in the bay, where they have to be pinched
BULB = (0.4125, V1 - 0.06, 0.22)         # the middle of the bay's light, which its lining is shaded from
LAMP_RING = PLACES['lamp_ring']
# from the tip of the plug's pin to the top of its neck (the page has the same number: the wire it draws starts there)
PLUG_TALL = 0.265
MODULE = 0.0225                          # the size of a gear tooth: every gear shares it, so they mesh
TEETH = {'gear_big': 14, 'gear_mid': 10, 'gear_small': 8}
SOCKETS = [PLACES[name] for name in PLACES if name.startswith('socket_')]
SEATS = [PLACES[name] for name in PLACES if name.startswith('seat_')]
SOCKET, PLUG, SCREW, COIN, BELL = 0.21, 0.21, 0.21, 0.205, 0.255  # how far across each is


# ---------- small helpers ----------
def shade(p, tone):
    """Paint every corner of a piece by where it is: tone(u, v, w) gives a color."""
    if p.col is None:
        p.col = p.bm.loops.layers.float_color.new('Color')
    for f in p.bm.faces:
        for loop in f.loops:
            co = loop.vert.co
            loop[p.col] = (*tone(co.x, co.z, -co.y), 1)


def curve(points, samples):
    """A smooth line through points in space (the curve three.js calls CatmullRomCurve3, evenly timed)."""
    def blend(t, p0, p1, p2, p3):
        v0, v1 = (p2 - p0) * 0.5, (p3 - p1) * 0.5
        return (2 * p1 - 2 * p2 + v0 + v1) * t ** 3 + (-3 * p1 + 3 * p2 - 2 * v0 - v1) * t ** 2 + v0 * t + p1
    last = len(points) - 1
    out = []
    for i in range(samples + 1):
        at = last * i / samples
        k = min(int(at), last - 1)
        four = [points[max(k - 1, 0)], points[k], points[k + 1], points[min(k + 2, last)]]
        out.append(tuple(blend(at - k, *(q[c] for q in four)) for c in range(3)))
    return out


def stud(r, h, n=8):
    """The rounded head of a pin, face to the front."""
    return gs.revolve([(r, 0.0), (r, h * 0.5), (r * 0.74, h), (0.0, h)], n, 'z')


# ---------- the bay's lining ----------
def bay_liner():
    """A skin just inside the bay: its back wall and the four walls round it. The bay has one small warm
    light, and its glow is painted onto this skin (brightest by the light, fading away from it), so the
    page needs no extra lamp for it."""
    near, far = gs.srgb('#FFF1D6'), gs.srgb('#DDB5A8')
    def tone(u, v, w):
        k = 1 / (1 + (math.dist((u, v, w), BULB) / 0.8) ** 2)
        return tuple(f + (n - f) * k for n, f in zip(near, far))
    gap = 0.004
    half_w, half_h = BAY_W / 2 - gap, BAY_H / 2 - gap
    nu, nv = 6, 9
    p = Piece()
    p.loft([[(-half_w + 2 * half_w * i / nu, DOOR_Y - half_h + 2 * half_h * j / nv, gap) for i in range(nu + 1)] for j in range(nv + 1)], closed=False, flat=True)
    shade(p, tone)
    out = [p.done('back', solid=False, facing=(0, 0, 1))]
    outline = gs.rounded(2 * half_w, 2 * half_h, 0.096, 3, soft=False)
    p = Piece()  # from the mouth in to the back wall: stacked this way round, the faces look into the bay
    p.loft([[(x, DOOR_Y + y, BAY_D - 0.035) for x, y in outline], [(x, DOOR_Y + y, gap) for x, y in outline]], flat=True)
    shade(p, tone)
    out.append(p.done('walls', solid=False))
    return gs.merged('bay_liner', out)


# ---------- the fittings that never move ----------
def bay_fittings():
    """Everything screwed to the bay that stays put, in one mesh, its colors painted on: the tray the spare
    caps sit in, with the switch at its head and the switch's wire; the rail the coin rides down
    and the plate behind it; the dish the loose screw lies in; the bar the sockets stand on; the holder
    of the bay's light; the pins the gears and the pawl turn on; the hook the bell hangs from; and the
    two rubber rings where wires leave the bay."""
    out = []
    seat_tone, rail = '#EFDCC4', STEEL

    # the cap tray: a plate with the switch at its head and a round seat for each of the five caps
    soft = 0.012
    p = Piece()
    p.plate(gs.rounded(0.755 - 2 * soft, 0.52 - 2 * soft, 0.08, 4), 0.04, soft, seg=2, back=False)
    out.append(p.done('tray_plate', move=(-0.1125, 1.83, 0.02), color=CREAM))
    for u, v, w in SEATS:
        p = Piece()
        p.loft(gs.revolve([(0.108, 0.0), (0.108, 0.012), (0.1, 0.02), (0.0, 0.02)], 10, 'z'))
        out.append(p.done('seat', move=(u, v, 0.04), color=seat_tone))
    su, sv, sw = PLACES['switch']
    p = Piece()
    p.box(0.215, 0.215, sw - 0.04, 0.035, 2)
    out.append(p.done('switch', move=(su, sv, 0.04 + (sw - 0.04) / 2), color=CORAL))
    ring = (su - 0.1525, sv - 0.4475)  # where its wire leaves the bay, below the tray's corner
    wire = curve(((su - 0.1575, sv, 0.095), (su - 0.18, sv - 0.04, 0.095), (su - 0.18, sv - 0.25, 0.09), (su - 0.175, sv - 0.39, 0.06), (*ring, 0.0)), 12)
    p = Piece()
    p.tube(wire, 0.018, 6, (0, 0, 1), caps=False)
    out.append(p.done('switch_wire', color=PLUM))
    p = Piece()
    p.loft(stud(0.045, 0.022, 10))
    out.append(p.done('wire_ring', move=(*ring, 0.0), color=PLUM))

    # the coin chute: a plate on the wall and one steel rail bent into a U, which the coin rests in
    cu, cv = PLACES['coin'][0], PLACES['coin'][1]
    soft = 0.008
    p = Piece()
    p.plate(gs.rounded(0.3 - 2 * soft, 0.575 - 2 * soft, 0.07, 3), 0.03, soft, seg=1, back=False)
    out.append(p.done('chute_plate', move=(cu, 1.1925, 0.015), color=CREAM))
    bend = COIN * BAY_COIN / 2 + 0.02  # the rail's middle line: the coin rests against the rail's inner side
    path = [(cu - bend, 1.46, 0.055)] + [(cu + bend * math.cos(a), cv + bend * math.sin(a), 0.055) for a in (math.pi + math.pi * i / 12 for i in range(13))] + [(cu + bend, 1.46, 0.055)]
    p = Piece()
    p.tube(path, 0.018, 6, (0, 0, 1))
    out.append(p.done('chute_rail', sharp=70, color=rail))

    # the dish the loose screw lies in: a shallow tray on the wall, its rim low enough to see the screw over
    xu, xv, xw = PLACES['loose_screw']
    rim = gs.rounded(0.3, 0.2, 0.05, 3, soft=False)  # seen from above: (u, w) about its middle
    def level(inset, v):
        return [(x, v, -z) for x, z in gs.grow(rim, -inset)]
    p = Piece()
    p.loft([[(0, 0.0, 0)], level(0.02, 0.0), level(0.0, 0.015), level(0.0, 0.04), level(0.01, 0.05), level(0.024, 0.046), level(0.034, 0.02), [(0, 0.02, 0)]])
    out.append(p.done('dish', move=(xu, xv - SCREW / 2 - 0.02, xw), color=CREAM))

    # the bar the sockets stand on
    p = Piece()
    p.box(1.0, 0.05, 0.2, 0.02, 1)
    out.append(p.done('socket_bar', move=(0, SOCKETS[0][1] - SOCKET / 2 - 0.025, 0.1), color=WHITE_LO))

    # the holder of the bay's light, on the ceiling
    p = Piece()
    p.loft(gs.revolve([(0.105, 0.0), (0.105, -0.025), (0.092, -0.045), (0.066, -0.056)], 12, 'y'))
    out.append(p.done('light_cup', move=(BULB[0], V1 - 0.004, BULB[2]), color=SNOW))

    # the pins: one through each gear, one through the pawl, standing on a post
    for name in TEETH:
        u, v, w = PLACES[name][:3]
        p = Piece()
        p.loft(stud(0.038, 0.02))
        out.append(p.done('pin', move=(u, v, w + (0.08 if name == 'gear_big' else 0.05)), color=rail))
    u, v, w = PLACES['pawl'][:3]
    p = Piece()
    p.loft(gs.revolve([(0.03, 0.0), (0.03, w)], 8, 'z'))
    out.append(p.done('post', move=(u, v, 0.0), color=WHITE_LO))
    p = Piece()
    p.loft(stud(0.03, 0.018))
    out.append(p.done('pin', move=(u, v, w + 0.04), color=rail))

    # the hook the bell hangs from
    bu, bv, bw = PLACES['bell']
    p = Piece()
    p.tube([(bu, bv + 0.045, 0.0), (bu, bv + 0.045, bw - 0.02), (bu, bv + 0.03, bw), (bu, bv, bw)], 0.014, 6, (1, 0, 0))
    out.append(p.done('hook', sharp=70, color=rail))

    # the rubber ring in the right wall, where the lamp's wire leaves
    p = Piece()
    p.loft(gs.revolve([(0.045, 0.0), (0.045, -0.012), (0.03, -0.022), (0.0, -0.022)], 10, 'x'))
    out.append(p.done('lamp_ring', move=LAMP_RING, color=PLUM))
    return gs.merged('bay_fittings', out)


def bay_bulb():
    """The bay's light: half a ball under its holder. Built where it hangs."""
    p = Piece()
    p.loft(gs.revolve([(0.07 * math.cos(a), -0.05 - 0.07 * math.sin(a)) if i < 4 else (0.0, -0.12) for i, a in enumerate(math.pi / 2 * i / 4 for i in range(5))], 12, 'y'))
    return p.done('bay_bulb', move=(BULB[0], V1 - 0.004, BULB[2]))


# ---------- the lamp's wire: a socket (drawn five times), the plug, and the wire as it rests ----------
def socket():
    """One socket: a chunky block with a hole in its top. Built about its middle. The page draws it five
    times and gives each its color, so the lamp's colors are kept in one place; the hole is painted dark
    on the corners, which stays dark under any color."""
    p = Piece()
    p.box(SOCKET, SOCKET, 0.2, 0.04, 2)
    out = [p.done('block', color='#FFFFFF')]
    p = Piece()
    p.loft([[(0, SOCKET / 2 + 0.0004, 0)], gs.circle(0.05, 10, (0, SOCKET / 2 + 0.0004, 0), 'y')], flat=True)
    out.append(p.done('hole', solid=False, facing=(0, 1, 0), color='#2A1A33'))
    return gs.merged('socket', out)


def plug():
    """The lamp's plug, fat enough to pinch. Built about its tip, standing up: the pin, the body, and
    the neck the wire leaves by."""
    p = Piece()
    p.loft(gs.revolve([(0.0, 0.0), (0.03, 0.0), (0.03, 0.05), (0.085, 0.055), (PLUG / 2, 0.078), (PLUG / 2, 0.17), (0.09, 0.215), (0.055, 0.245), (0.038, PLUG_TALL), (0.0, PLUG_TALL)], 12, 'y'))
    return p.done('plug')


def switch_plug():
    """The button switch's plug: the collar its wire goes in by, pushed into the switch's side. Built about
    its tip, lying on its side. It is small: what a finger pulls is the cap, and this can pop with it."""
    p = Piece()
    p.loft(gs.revolve([(0.0, 0.0), (0.04, 0.0), (0.04, -0.035), (0.026, -0.05), (0.0, -0.05)], 8, 'x'))
    return p.done('switch_plug')


def lamp_wire():
    """The wire from the plug's neck to the ring in the right wall, drooping across the bay in front of
    the sockets: how it lies with the plug in the first socket. Built where it hangs. The page draws this
    wire itself, from the plug to the same ring, because the plug can be carried: so this one is only here
    to look at, and is not in the file the page fetches."""
    pu, pv, pw = PLACES['plug']
    top = pv + PLUG_TALL
    ru, rv, rw = LAMP_RING
    path = curve(((pu, top - 0.01, pw), (pu + 0.03, top + 0.035, pw + 0.07), (pu + 0.16, top + 0.01, pw + 0.14), (0.0, 0.77, 0.27), (0.3, 0.77, 0.27), (0.48, rv - 0.04, 0.26), (ru - 0.006, rv, rw)), 24)
    p = Piece()
    p.tube(path, 0.02, 6, (0, 0, 1), caps=False)
    return p.done('lamp_wire')


# ---------- the gear train ----------
def gear(name, teeth, thick=0.05, ratchet=False):
    """A gear, built about its middle, face to the front. Every gear has teeth of one size (MODULE), so
    any two set their pitch circles apart mesh. With ratchet, a saw-toothed wheel stands on its face for
    the pawl to catch, a shade darker: that gear's two colors are painted on its corners."""
    step = math.tau / teeth
    pitch = MODULE * teeth / 2
    low, high = pitch - 1.25 * MODULE, pitch + MODULE
    turn = lambda a, r: (r * math.cos(a), r * math.sin(a))
    outline = []
    for k in range(teeth):
        a = step * k
        outline += [turn(a - 0.32 * step, low), turn(a - 0.16 * step, high), turn(a + 0.16 * step, high), turn(a + 0.32 * step, low)]
    p = Piece()
    p.loft([[(x, y, 0.0) for x, y in outline], [(x, y, thick) for x, y in outline], [(0, 0, thick)]], flat=True)
    out = [p.done('wheel', color=CORAL if ratchet else None)]
    if ratchet:
        saw = []
        for k in range(12):
            a = math.tau * k / 12
            saw += [turn(a, 0.1), turn(a + math.tau / 12 * 0.92, 0.074)]
        p = Piece()
        p.loft([[(x, y, thick) for x, y in saw], [(x, y, thick + 0.03) for x, y in saw], [(0, 0, thick + 0.03)]], flat=True)
        out.append(p.done('ratchet', color='#D4605A'))
    return gs.merged(name, out)


def pawl():
    """The catch that rides on the ratchet. Built about its pin, pointing along +u; the page lays it
    over to rest on the wheel."""
    long_, r0, r1 = 0.27, 0.055, 0.024
    lean = math.asin((r0 - r1) / long_)
    outline = [(r0 * math.cos(a), r0 * math.sin(a)) for a in (math.pi / 2 - lean + (math.pi + 2 * lean) * i / 8 for i in range(9))]
    outline += [(long_ + r1 * math.cos(a), r1 * math.sin(a)) for a in (-math.pi / 2 + lean + (math.pi - 2 * lean) * i / 4 for i in range(5))]
    soft = 0.008
    p = Piece()
    p.plate(gs.grow(outline, -soft), 0.04, soft, seg=1)
    return p.done('pawl', move=(0, 0, 0.02))


# ---------- the bell, the loose screw ----------
def bell():
    """A desk bell on its side would be a dome; this one hangs: built about the point it hangs from, with
    its clapper showing under the rim."""
    p = Piece()
    p.loft(gs.revolve([(0.0, 0.0), (0.022, -0.004), (0.026, -0.03), (0.05, -0.044), (0.084, -0.09), (0.1, -0.15), (0.106, -0.19), (BELL / 2, -0.226), (0.119, -0.236), (0.06, -0.228), (0.0, -0.228)], 14, 'y'))
    out = [p.done('dome')]
    p = Piece()
    p.loft(gs.revolve([(0.0, -0.225), (0.022, -0.232), (0.032, -0.252), (0.022, -0.272), (0.0, -0.28)], 8, 'y'))
    out.append(p.done('clapper'))
    return gs.merged('bell', out)


def loose_screw():
    """One fat screw, lying on its side along u. Built about its middle, so it rolls about its own length."""
    p = Piece()
    p.loft(gs.revolve([(0.0, -0.105), (0.078, -0.105), (SCREW / 2, -0.09), (SCREW / 2, -0.056), (0.056, -0.049), (0.056, 0.085), (0.034, 0.105), (0.0, 0.105)], 10, 'x'))
    return p.done('loose_screw', sharp=50)


# ---------- on the door: the latch behind the lock, the key, its ring ----------
def latch():
    """The back of the door's lock: a boss and the tongue that catches the frame. Built about the lock's
    own line, lying on the door's inside face, the tongue pointing up (locked); it turns with the key."""
    p = Piece()
    p.loft(gs.revolve([(0.05, 0.0), (0.05, 0.014), (0.04, 0.022), (0.0, 0.022)], 10, 'z'))
    out = [p.done('boss')]
    soft = 0.005
    p = Piece()
    p.plate(gs.rounded(0.05 - 2 * soft, 0.15 - 2 * soft, 0.02, 2), 0.016, soft, seg=1, back=False)
    out.append(p.done('tongue', move=(0, 0.06, 0.008)))
    return gs.merged('latch', out)


def key():
    """A small brass key, built about the line it turns on. +w points out of the lock: the shoulder that
    stops against the lock's face is at 0, the blade runs back from it and the bow stands out in front,
    upright, a ring big enough to take a finger and thumb."""
    p = Piece()
    p.loft(gs.revolve([(0.0, -0.15), (0.02, -0.15), (0.024, -0.14), (0.024, 0.0), (0.042, 0.0), (0.042, 0.026), (0.024, 0.034), (0.024, 0.08)], 8, 'z'))
    out = [p.done('shaft', sharp=50)]
    p = Piece()
    p.box(0.026, 0.07, 0.075, 0.006, 1)
    out.append(p.done('bit', move=(0, -0.05, -0.1)))
    big, small = 0.075, 0.034
    ring = [(big + small * math.cos(math.tau * i / 6), small * math.sin(math.tau * i / 6)) for i in range(7)]
    p = Piece()
    p.loft(gs.revolve(ring, 14, 'x', (0, 0, 0.08 + big)))
    out.append(p.done('bow'))
    return gs.merged('key', out)


def key_ring():
    """The split ring the key and the marker hang on. Built about the top of the ring, where it passes
    through the key's bow, hanging flat to the door."""
    big, small = 0.1, 0.012
    ring = [(big + small * math.cos(math.tau * i / 5), small * math.sin(math.tau * i / 5)) for i in range(6)]
    p = Piece()
    p.loft(gs.revolve(ring, 18, 'z', (0, -big, 0)))
    return p.done('key_ring')


# ---------- putting it together ----------
def build(coll, machine_parts):
    """Make every part and stand it where the page puts it, so the machine is whole in Blender with its
    door open or shut. Returns the mesh objects by name: these are what goes in the second file.
    machine_parts: the first file's mesh objects by name. Some are drawn again in the bay (the caps, the
    coin, the marker on the key ring): here each gets a second object to look at, which is not exported."""
    m = gs.material
    satin = dict(roughness=0.5, coat=0.3, coat_roughness=0.35)
    painted = m('works_painted', '#FFFFFF', vertex_color=True, **satin)
    steel = m('works_steel', STEEL, roughness=0.35, metallic=0.6)
    brass = m('works_brass', '#E3B23C', roughness=0.32, metallic=0.75)
    made = {}
    root = machine_parts['body'].parent.parent  # the machine itself: the bay turns with it
    bay = gs.empty('works', coll, gs.site((0, 0, BACK + BAY_D)), root)  # stands on the bay's back wall, facing the back
    bay.rotation_euler = (0, 0, math.pi)

    def part(name, mesh, material, at=(0, 0, 0), turn=0.0, parent=None):
        holder = gs.empty(name + '_at', coll, gs.site(at), parent or bay)
        holder.rotation_euler = (0, -turn, 0)  # the page's turn about w is Blender's about -y
        made[name] = gs.put(name, mesh, coll, material, holder)
        return made[name]

    part('bay_liner', bay_liner(), m('works_liner', '#FFFFFF', roughness=1.0, vertex_color=True))
    part('bay_fittings', bay_fittings(), painted)
    part('bay_bulb', bay_bulb(), m('works_bulb', '#FFE9B8', roughness=1.0, emission='#FFE2A0', emission_strength=3.0))
    first = part('socket', socket(), m('works_socket', '#FFFFFF', vertex_color=True, **satin), PLACES['socket_off'])
    for name in PLACES:  # the page draws the one socket five times, each in its lamp color; here the other four are for looking at
        if name.startswith('socket_') and name != 'socket_off':
            gs.put(name + '_seen', first.data, coll, None, gs.empty(name + '_seen_at', coll, gs.site(PLACES[name]), bay))
    snow = m('works_plug', SNOW, **satin)
    part('plug', plug(), snow, PLACES['plug'])
    part('switch_plug', switch_plug(), snow, PLACES['switch_plug'])
    gs.put('lamp_wire_seen', lamp_wire(), coll, m('works_wire', PLUM, roughness=0.6), gs.empty('lamp_wire_seen_at', coll, gs.site((0, 0, 0)), bay))  # not exported: see lamp_wire()
    for name, tone in (('gear_big', CORAL), ('gear_mid', '#FAD86F'), ('gear_small', '#9FB4F7')):
        place = PLACES[name]
        part(name, gear(name, TEETH[name], ratchet=name == 'gear_big'), m('works_' + name, '#FFFFFF' if name == 'gear_big' else tone, vertex_color=name == 'gear_big', **satin), place[:3], place[3])
    part('pawl', pawl(), m('works_pawl', '#80DAAC', **satin), PLACES['pawl'][:3], PLACES['pawl'][3])
    part('bell', bell(), brass, PLACES['bell'])
    part('loose_screw', loose_screw(), steel, PLACES['loose_screw'])

    def seen(name, place, scale, parent=None, turn=None):
        """A second look at a shape from the first file, where the page draws it again. Not exported."""
        first = machine_parts[name]
        holder = gs.empty(name + '_seen_at', coll, gs.site(place), parent or bay)
        holder.scale = (scale, scale, scale)
        if turn:
            holder.rotation_euler = turn
        gs.put(name + '_seen', first.data, coll, None, holder)  # it shares the first one's mesh, and so its material

    seen('return_btn', PLACES['switch'], BAY_CAP)  # the round cap is the one in use: its seat in the tray stands empty
    for name in ('star', 'heart', 'square', 'dish'):
        seen('cap_' + name, PLACES['seat_' + name], BAY_CAP)
    seen('coin', PLACES['coin'], BAY_COIN)

    swing = machine_parts['service_door'].parent  # the door: what hangs here swings with it
    on_lock = gs.empty('latch_at', coll, gs.site((-HINGE_X + KEYHOLE[0], KEYHOLE[1], DOOR_T)), swing)
    on_lock.rotation_euler = (0, -math.pi / 2, 0)  # unlocked: the tongue lies along the door, clear of the frame
    made['latch'] = gs.put('latch', latch(), coll, steel, on_lock)
    in_lock = gs.empty('key_at', coll, gs.site((-HINGE_X + KEYHOLE[0], KEYHOLE[1], -LOCK_OUT - 0.025 * LOCK_SCALE)), swing)
    in_lock.rotation_euler = (0, 0, math.pi)  # pushed home in the lock, its bow standing out behind the machine
    made['key'] = gs.put('key', key(), coll, brass, in_lock)
    on_bow = gs.empty('key_ring_at', coll, gs.site((0, -0.035, 0.155)), in_lock)
    made['key_ring'] = gs.put('key_ring', key_ring(), coll, steel, on_bow)
    seen('capsule_pen', (0, -0.39, 0), 0.36, on_bow)  # the marker, hanging from the ring
    check()
    return made


# ---------- the rules the bay is laid out by ----------
def check():
    """Fail the build if anything a finger goes for is under 0.2 across, pokes out of the bay, or sits over
    another, or if the gears' places and angles would not mesh. Each thing is given as the box round it:
    (left, floor, right, top)."""
    assert abs(LAMP_RING[0] - (U1 - 0.004)) < 1e-6, 'the ring for the lamp wire is not on the right wall'
    def box(name, wide, tall=None, up=0.0):
        u, v = PLACES[name][:2]
        tall = wide if tall is None else tall
        return (u - wide / 2, v + up - tall / 2, u + wide / 2, v + up + tall / 2)
    radius = {name: MODULE * n / 2 + MODULE for name, n in TEETH.items()}  # to the tips of the teeth
    things = {name: box(name, SOCKET) for name in PLACES if name.startswith('socket_')}
    things['plug'] = box('plug', PLUG, PLUG_TALL - 0.05, up=0.05 + (PLUG_TALL - 0.05) / 2)  # the part above the socket
    things.update({name: box(name, 2 * r) for name, r in radius.items()})
    things['coin'] = box('coin', COIN * BAY_COIN)
    things['bell'] = box('bell', BELL, 0.28, up=-0.14)
    things['loose_screw'] = box('loose_screw', SCREW)
    things.update({name: box(name, 0.12 * BAY_CAP) for name in PLACES if name == 'switch' or name.startswith('seat_')})  # the smallest cap
    for name, (left, floor, right, top) in things.items():
        assert min(right - left, top - floor) >= 0.2 - 1e-9, '%s is under 0.2 across' % name
        assert left >= U0 + 0.004 and right <= U1 - 0.004 and floor >= V0 + 0.004 and top <= V1 - 0.004, '%s pokes out of the bay' % name
    names = list(things)
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            if a in TEETH and b in TEETH:
                continue  # gears overlap by a tooth: that is the point of them
            (al, af, ar, at), (bl, bf, br, bt) = things[a], things[b]
            assert ar <= bl or br <= al or at <= bf or bt <= af, '%s sits over %s' % (a, b)
    for a, b in (('gear_big', 'gear_mid'), ('gear_mid', 'gear_small')):
        (au, av, _, aturn), (bu, bv, _, bturn) = PLACES[a], PLACES[b]
        apart = math.dist((au, av), (bu, bv))
        assert abs(apart - MODULE * (TEETH[a] + TEETH[b]) / 2) < 0.002, '%s and %s are %.4f apart' % (a, b, apart)
        along = math.atan2(bv - av, bu - au)
        astep, bstep = math.tau / TEETH[a], math.tau / TEETH[b]
        # a tooth of one on the line between them meets a gap of the other: the two phases add up to half a tooth
        off = (((along - aturn) % astep) / astep + ((along + math.pi - bturn) % bstep) / bstep - 0.5) % 1
        assert min(off, 1 - off) < 0.02, '%s and %s do not mesh (out by %.3f of a tooth)' % (a, b, min(off, 1 - off))
