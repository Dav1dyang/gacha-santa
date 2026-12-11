# The 3D models

The capsule machine, its moving parts and the capsules are modelled in Blender and reach the page as one
small file, `site/assets/models.glb` (served as `/models.glb`). What is behind the service door on the
machine's back comes in a second, smaller file, `site/assets/works.glb` (served as `/works.glb`), which
nobody is sent until a door is about to open. This page says how the files are made, what a model has to
look like to fit in them, and how to add another one.

Only the solid shapes come from Blender. Colors, the printed faces, labels, stickers, shadows and every
movement are still made in `site/toy3d.js`, so wording and palette can change without opening Blender.

## What it looks like

The machine drawn by the page, as it was built from code and as it is from the model file (same page,
camera and light), on a desktop and on a phone:

![The code-made machine beside the Blender one, on the site](img/models-on-the-site.jpg)

The same meshes rendered in Blender, with their wireframe, UV layouts and numbers:

![The machine in Blender: render, wireframe, UV layouts, numbers](img/models-in-blender.jpg)

Both sheets were made on 2026-12-10 for the look check that went with the change.

## From Blender to the page

```
tools/blender/gs_lib.py     small helpers: turned shapes, plates, tubes, UVs, the export
tools/blender/capsule.py    the capsule (two sizes), the rolled paper and the marker
tools/blender/machine.py    the machine and everything on it
tools/blender/works.py      what is behind the service door: the bay, the sockets, the gears, the key
tools/blender/build.py      builds them all and writes two raw GLBs: the machine, and the works
tools/blender/look.py       renders the look check pictures (beauty, wireframe, UV sheets)
tools/pack-models.mjs       shrinks the raw GLB for phones and checks it obeys the rules below
site/assets/models.glb      the packed machine, committed, copied to public/ by the build
site/assets/works.glb       the packed works, the same
```

To rebuild after changing a script (Blender 5.3 or later; nothing is opened, nothing in your own files is touched):

```
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python tools/blender/build.py -- /tmp/models.raw.glb /tmp/works.raw.glb
node tools/pack-models.mjs /tmp/models.raw.glb site/assets/models.glb
node tools/pack-models.mjs /tmp/works.raw.glb site/assets/works.glb
npm test
```

`build.py` prints a line per part (triangles, n-gons, UV layers). `npm test` then runs the page's own
reader on both files, checks that each holds exactly the shapes the page lists for it, that each is still
inside its budget, and that the page and the scripts still agree on the machine's measurements and on
where every part behind the door rests (`PLACES`, one table in `site/toy3d.js` and one in `works.py`). To look at the
result before wiring it up, `look.py` renders the pictures used for the look check:

```
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python tools/blender/look.py -- /tmp/look
```

The scripts run only in a Blender started this way: in the background, with no file open, and once. Inside
an open Blender, on a saved file, or in a Blender that already holds data of a kind they make (a scene,
collection, object, mesh, curve, material, image, camera, light or world) named `GS_...`, they stop with a
message before they make anything. They find their own data by name and by a `gs_made` mark, and neither
can prove who made a datablock (a copy you make of one of their objects carries the mark along), so they
do not run where your work is, and they never remove or remake a build: every rebuild is a new Blender.
To look at the models in your own Blender, import the raw GLB there (File, Import, glTF 2.0): it holds the
named parts with their UVs and plain materials.

The page loads the file next to the 3D code, after the page has painted (`loadToy` in `site/play.js`).
`loadModels` in `site/toy3d.js` reads it once and keeps each shape by name; `shape('body')` hands one out.
The page lists every shape it draws (`SHAPES`), and `loadModels` refuses a file that lacks any of them. If
the file cannot be fetched, cannot be read or is refused, the still poster simply stays and the page works
from its buttons, the same as on a device without WebGL 2 (which fetches neither the code nor the models).

The second file is fetched by `site/egg.js`, and only for somebody with a key: when the key is found, or
when a key holder asks for the back to be opened. `loadWorks` in `site/toy3d.js` reads it against its own
list (`WORKS`) and fits the bay behind the door. A visitor without a key never downloads it. If it cannot
be fetched or is refused, the door rattles and stays shut, and a message says it is stuck.

## What a model must be

These are the rules the page and the packer rely on. `tools/pack-models.mjs` refuses a file that breaks
the ones it can check.

1. **One object per thing that moves by itself**, named `GS_<name>`, with one mesh and one material slot.
   Parts that always move together and are drawn with the same material are one object (the four feet, the
   four screws, the ten bright rods on the window).
2. **Built in the frame the page hangs it in.** A part is modelled around the point the page turns or moves
   it by, in the page's own units and directions. The dial is built around its axle, the door around the
   middle of the dome (the page hangs it from a hinge above), the lock lying on its back so that the page's
   quarter turn stands it up. Parts that never move are built where they stand on the machine.
3. **The page places what moves; fixed parts are built in place.** Anything the page moves, hangs from
   another object or sets on the front panel (handle, door, hat, lock, lamp and its seat, coin funnel,
   button, coin, capsules) is built around the point the page holds it by (rule 2) and placed by the
   numbers in `site/toy3d.js`; `machine.py` repeats them only to pose a render. The parts that never move
   are built standing where they belong, so that parts sharing a material can be one mesh and one draw:
   `feet`, `chamber`, `lining`,
   `bin_floor`, `flats`, `trim_cream` and `screws` around the machine's own origin (the middle of the floor
   under it), `body` around the middle of the lower half, and the window shapes around the middle of the
   window. The page gives `body` and the window group one lift each (`BASE + LOW_H / 2` and `WIN_Y`) and
   sets the window's far cheek against its wall; everything else about where a fixed part stands is in the
   file. So the machine's measurements (`W`, `D`, `BASE`, `LOW_H`, `TOP_H`, `SHELL`, `FRONT`, `DIAL`,
   `SLOT`, `CHUTE`, `HOLE`, `BOW`, `HAT_TILT`) are written in both `site/toy3d.js` and `machine.py`. Change
   one, change the other, and rebuild the models; `npm test` fails while the two disagree.
4. **No position, turn or size on a mesh object.** Blender empties carry those for renders; the page ignores
   them. The packer stores its own stretch on each mesh node (see the top of `tools/pack-models.mjs`).
5. **Site directions.** The page has y up and z toward the viewer; Blender has z up. `gs.site((x, y, z))`
   takes a point in page directions and gives it back in Blender's.
6. **Faces.** Quads wherever the shape allows, triangles only at the pole of a turned shape and at the tip
   of a rounded end. No n-gons. Outward normals. Flat printed areas (the faces at the front, back and sides
   of the body) stay flat and exact, because stickers and labels float a hair above them.
7. **Nothing cut through the body.** Hollows are shallow pockets with a floor. The capsule on its way out
   and the coin going in are hidden by the solid body, so a real hole would show them.
8. **One UV layer, inside the 0 to 1 square.** Create it explicitly (`bm.loops.layers.uv.verify()`); a mesh
   made by script has none otherwise. Two kinds of layout are in use:
   - **Even skin** for clay and plastic: every part is unwrapped at the same scale, one UV square for 2.56
     page units (`UV_UNIT` in `gs_lib.py`). Turned shapes are unrolled, flat faces are projected straight on.
     The page's grain texture repeats 5.6 times across the square, so its freckles are the same size on
     every part. Islands may lie on top of one another here: the grain is one repeating tile, so only the
     scale matters, and at this scale the body alone would not fit in the square once.
   - **A picture layout** for parts the page paints a canvas onto: the capsule's colored half (a flat view
     of the bowl centered on its face), the rolled paper, the clear half.
9. **No pictures in the file.** The site's security headers forbid the decoders compressed textures and
   Draco or meshopt need, and the page paints its own textures anyway. Plain tints that never change are
   painted on the corners instead (vertex colors): the marker, the dish in the floor, the vents and recesses.
10. **Materials are placeholders.** The page gives every shape its real material. A Blender material only
    has to look right in a render and survive export without a texture.

## The parts

Triangles as built on 2026-12-11. "Hangs from" is the page object the shape is added to.

| Shape | What it is | Triangles | Hangs from | Moves |
|---|---|---|---|---|
| `body` | lower half, a rounded box with a seam down the front | 748 | machine | no |
| `feet` | four pegs with rounded toes | 504 | machine | no |
| `chamber` | upper walls (a U from above, closed underneath) | 246 | machine | no |
| `lining` | pale inside of the chamber | 6 | machine | no |
| `bin_floor` | floor of the chamber with the dish the capsules leave by | 240 | machine | no |
| `flats` | air holes, vent slots, dark insides of the door and handle recess | 197 | machine | no |
| `trim_cream` | coin unit pill, lip and scoop tray of the exit, the arrows on the dial's ring | 1,106 | machine | no |
| `trim_coral` | the lid, and the wide ring the dial sits in | 1,180 | machine | no |
| `clear_trim` | the rail the display card hangs from, the cover over the price slip | 246 | machine | no |
| `card_paper`, `slip_paper` | the display card inside the glass, the price slip on the coin unit | 120, 40 | machine | the page paints them; a tap slides the card out and the next of three in |
| `screws` | pan-head screws on the side and front, and the service door's two hinges | 636 | machine | no |
| `shell_glass` | clear window: bowed front and two flat sides | 144 | window | no |
| `shell_cheek` | the far side of the window, drawn solid | 48 | window | swaps sides when the machine turns |
| `shell_beads` | bright molded edges of the window | 928 | window | no |
| `hat_cone`, `hat_trim` | the hat, and its brim and bobble | 644, 864 | hat | wobbles when tapped |
| `lock`, `lock_keyhole` | lock barrel: one on the cap, and the same shape again as the keyhole of the service door | 168, 17 | machine, service door | turns when tapped |
| `lamp_seat`, `lamp` | the little light on the coin unit | 140, 144 | machine | lights up; rests at the color of the socket its wire is in |
| `funnel` | lips round the coin slot, sloping in to the slit | 288 | machine | breathes while waiting for a token |
| `return_btn` | the coin return's plain cap, a dome | 192 | machine | presses in |
| `cap_star`, `cap_heart`, `cap_square`, `cap_dish` | the four other caps the coin return can wear | 140, 126, 112, 154 | machine (the one worn), bay (all five) | the worn one presses in |
| `service_door`, `service_trim` | the door on the back, and the two steel straps that carry it | 238, 136 | door hinge line | swings right round and lies open |
| `service_paper` | the sheet of paper inside the door, where notes go | 2 | service door | the page paints it |
| `door_flap`, `door_pull` | clear flap over the exit, and its finger lip | 119, 32 | door hinge | swings open |
| `dial_knob`, `dial_grip` | handle: knob with cap, and the bar | 660, 300 | handle | turns |
| `dial_glow` | ring of light round the handle | 480 | machine | fades in and out |
| `coin` | token: disc, rims and a star on each face | 620 | coin | flies into the slot |
| `capsule_base`, `capsule_lid`, `capsule_roll` | capsule in the window | 624, 360, 250 | capsule | physics |
| `capsule_hero_base`, `capsule_hero_lid`, `capsule_hero_roll` | the capsule that leaves and opens | 2,400, 1,392, 854 | capsule | physics, opens |
| `capsule_pen` | the marker: in the prize capsule, and again hanging from the key's ring | 672 | capsule, key ring | with what carries it |

Behind the service door (`works.glb`). Everything hangs from the bay, a group set into the back of the body,
except the latch and the key, which are on the door.

| Shape | What it is | Triangles | Moves |
|---|---|---|---|
| `bay_liner` | the box the works sit in: back wall, four sides, soft front edge | 140 | no |
| `bay_fittings` | everything in the bay that stays put: the cap rack, the switch, the lamp's holder, shelves, the coin chute, the bell's bracket, the screw's dish, the ring the lamp's wire leaves by | 1,530 | no |
| `bay_bulb` | the work light in the top corner | 84 | no (it glows) |
| `socket` | one socket, used five times in a row, each its own color | 118 | lights when the plug is in it |
| `plug` | the plug on the end of the lamp's wire | 192 | carried by a finger from socket to socket |
| `switch_plug` | the peg on the switch that a cap sits on | 48 | no |
| `gear_big`, `gear_mid`, `gear_small` | the gear train on the handle's shaft | 240, 120, 96 | turn with the handle on the front, and turn it |
| `pawl` | the catch that rides the big gear | 110 | rides up each tooth and drops |
| `bell` | a brass bell | 300 | swings and rings when tapped |
| `loose_screw` | a screw nobody put back, lying in its dish | 120 | slides to whichever side the phone leans |
| `latch` | the bar behind the lock | 98 | turns with the key |
| `key`, `key_ring` | the brass key, and the ring the marker hangs from | 316, 180 | slides into the lock, turns a quarter |

Still made on the page, on purpose: every flat picture (what is printed on the display card and the price
slip, the stickers, the name plate, the side lettering, the notes on the paper inside the door, the small
picture in the bay of the cap the front is wearing), the soft shadows under things, the long reflections on
the window, and the lamp's wire, which is a tube the page lays along a curve from the plug to the ring in the
bay's wall, so that it follows the plug when a finger carries it. No text and no picture is in either file.

## Budget

Stated before the machine was built, checked by `npm test`:

| | Limit | Now |
|---|---|---|
| Machine, all parts | 12,000 triangles | 11,965 (it was about 45,400 as code) |
| Capsule in the window | 1,300 triangles, 3 draws | 1,234 |
| Capsule that leaves and opens | 5,000 triangles | 4,646 |
| Marker | 700 triangles | 672 |
| `models.glb` as sent (brotli) | 150 KB | 107 KB |
| The works, all parts | 5,000 triangles | 3,692 |
| `works.glb` as sent (brotli) | 45 KB | 30 KB (130 KB on disk) |

The machine has 35 triangles to spare, so anything new on the front or the outside has to be painted, or
paid for by simplifying something else. The works have room.

How the file stays small: positions and UVs are stored as 16 bit whole numbers and normals as 8 bit
(`KHR_mesh_quantization`, which three.js reads with no decoder), identical corners are merged, and the
server's brotli does the rest. Vercel compresses `.glb` on its own; no setting is needed.

Triangles are spent where a curve is seen in outline (the dial, the door rings, the hat) and saved where
nothing can tell (flat faces are a few large quads, hidden backs are left off).

## Adding a model

1. Decide what moves by itself. Each of those is one object, built around the point it moves by.
2. Write a builder beside the others (`def my_part(): ... return p.done('my_part')`) and add it to the
   module's `build()` with a placeholder material and an empty at the place the page will put it.
3. Build, pack, and run `look.py` (add a view for it). Check the wireframe and the UV sheet as well as the
   beauty picture.
4. On the page: add its name to `SHAPES`, then `part('my_part', material)` and `add(...)` with the same
   numbers. Keep the movement code in `site/toy3d.js`.
5. Give it a line in the table above and, if it is big, a line in the budget check in `tests/selftest.mjs`.
   A part behind the service door goes in `works.py` instead, its name in `WORKS`, and where it rests in
   `PLACES`, which is written once in `works.py` and once in `site/toy3d.js`.
6. Re-render the still pictures if the machine's look changed: `node tools/render-assets.cjs`.
