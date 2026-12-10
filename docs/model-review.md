# Gacha Santa 3D machine review

Reviewed: `site/toy3d.js` (814 lines, saved 12:56, read in full), the palette and `.machine` sizing in `site/style.css`, the poster `site/assets/machine.webp`, and the renders taken at 13:00 (`machine-light.png`, `machine-dark.png`, `home-desktop.png`, `home-phone.png`, `zh-desktop-dark.png`). The renders match the 12:56 code. All 7 reference images loaded and were read. The code changed during the review; everything below is checked against the current code and the 13:00 renders.

Tags: **[seen]** I saw it in a render or photo. **[code]** read or computed from `toy3d.js`. **[measured]** pixel or OKLCH numbers I computed; measurements taken from the reference photos are rough because the photos are in perspective. **[judgment]** my opinion.

## 1. Verdict

Shape is close: the tall square column, flat cap, one clear shell with flat sides and a bowed front, pill coin unit, big round handle, round door and side name all follow the turquoise toy, but the upper half is too tall for the lower half, the bow pokes out past the cap, and one thin layer of capsules leaves the window looking empty where the toy is packed. Soft and cute is mostly there: matte clay, rounded parts, the floppy hat and sleepy capsule faces match the style references, but the faces only read in a 2x close-up, the glass edges are hairlines instead of soft molded corners, and several tiny decals turn into specks at page size. Color is cohesive in light mode (one red family at hue 22, a pastel capsule set like the white machines', and a periwinkle to cream ground that matches the flower poster), with two misses: the periwinkle lining is almost the page color, so the window reads as a hole, and in dark mode the floor shadow glows and the far clear side shows a grey slab.

## 2. Top changes, ranked by impact

### Must fix

**1. Fill the container.**
- Wrong: about 10 capsules lie in one layer. The front row reaches about 26% of the window height, the back row about 35% [measured]. The toy is packed to roughly 85 to 90%, the white machines to about 65% [measured, rough]. Above the pile is an empty lavender box. Only 3 or 4 capsules show a face; the rest face away [seen].
- Change [code]:
  - Size capsules by party size. `const R = 0.2` becomes `let R`. In `setCount`: `R = THREE.MathUtils.clamp(0.3 - 0.006 * count, 0.2, 0.27)`, then `b.mesh.scale.setScalar(R)` for existing capsules. 5 people get 0.27, 10 get 0.24, 17 or more get 0.2. Keep `MAX_BALLS` 24. Simpler fallback: `R = 0.24` and `MAX_BALLS = 20`.
  - Settle faces toward the camera (the settle line in `setCount`): x `0.2 + ((i*37)%17)/17*0.4`, y `0.36 + (((i*29)%13)/13 - 0.5)*0.9`, z `(((i*53)%19)/19 - 0.5)*0.4`. The 0.36 cancels the machine's base turn; the x tilt points the faces down at the camera.
  - Bigger faces: in `colorMat`, `face(g, 128, 158, 24, 0.62)` → `face(g, 128, 158, 34, 0.62)`. In `face()`, eye radius `s * 0.26` → `s * 0.3`.
- Why: the window is the hero and the reference is full. At 17 or more people the size stays at today's 0.2, which matches the toy's capsule to window ratio (about 0.24) [measured, rough]. Small parties get chunkier capsules than the toy [judgment]. Bigger capsules also make faces readable on phones: about 9 CSS px wide with 2 px eyes at R 0.24, against about 5 px with 1 px eyes today [code].

**2. Give the inside the machine's own color.**
- Wrong: the lining `0xc3caf6` renders as #D5D7FF on a #E8EAFA page. That is 1.17:1 at the same hue (283 vs 280) [measured]. In light mode the window reads as a hole through the machine. The toy's inside is its body color; the white machines' inside is white and lit [seen].
- Change [code]: chamber `lining` `0xc3caf6` → `0xF6C6C2`; `binFloor` `0xaeb7ee` → `0xF3B7B3`. Both are tints of the body red (hue 24 and 23, L 0.87 and 0.83) [measured].
- Why: the window stays inside one red object, like the toy. Blue, mint, violet and yellow capsules stand out more on warm pink than on periwinkle (the blue capsule is hue 250 on a hue 278 lining today). White edges still show: white is 1.52:1 on #F6C6C2, against 1.60:1 on the current lining [measured]. If he prefers a cool window, deepen it to `#9AA6F2` (L 0.745) so it separates from the page [judgment].

**3. Stop the far clear side from showing the page.**
- Wrong: through the front you look out through the far (left) clear side. In light mode that strip is the page color (234,235,252) [measured]. In dark mode it is a grey slab, #625F75, about a quarter of the window wide (`machine-dark.png`) [measured]. In both references that side is backed by capsules [seen].
- Change [code]: the camera never sees the left side from outside (base turn -0.36 rad, lean range -0.52 to -0.20 rad). So back only the left clear side: inside `shell`, add a mesh with `cheekGeo` and `new THREE.MeshStandardMaterial({ color: 0xF6C6C2, roughness: 1, side: THREE.DoubleSide })` at `(-GX + 0.006, 0, WIN_Z)`. Keep the right side clear. If he wants it physically honest instead: give both sides their own glass, `sideGlass = glass.clone()`, `base` 0.1 → 0.34, `tint` → `0xF6C6C2` (it still leaves a darker mauve panel in dark mode).
- Why: removes the slab in both themes and at every lean. The near side stays crystal clear, so the shell still reads as one clear molding [judgment].

**4. Tuck the bow under the cap.**
- Wrong: the bow peaks at z 1.1; the cap's front edge is at z 0.87 [code]. In `machine-light.png` the left edge bead bulges past the end of the cap (x 168 vs 180) [seen]. On the white machines the cap overhangs the clear front; on the toy the bulge stays inside the cap's outline [seen].
- Change [code]: `lid` → `box(W + 0.14, 0.24, D + 0.44, 0.1, red)` at z 0.15 (front edge 1.17, back edge stays -0.87). `lock` z `D / 2 + 0.08` → `1.18`. `hat` z 0.05 → 0.2 so it stays centered.
- Why: the shell then sits inside the column like the references, not as a bubble stuck on the front.

**5. Make the edges look molded, and let the reflections pass over the card.**
- Wrong: the edge beads are hairlines (tube radius 0.013, flat white) that read like an outline drawing [seen, code]. The toy's molded edge catches a soft highlight about 6% of the window width [measured, rough]; ours is about 1.6% [code]. The display card draws after the glass (`art()` sets renderOrder 8; shell 3, reflections 5), so the top haze and the upper right glint painted on the curve vanish wherever they cross the card [code]. The card shows no sheen at all [seen].
- Change [code]:
  - `arcGeo` tube radius 0.013 → 0.032 (radial segments 6 → 10); front `run` 0.013 → 0.03; `back` posts and side `run` 0.011 → 0.02.
  - `bead` becomes `glass.clone()` with `tint` white, `base` 0.3, `edge` 0.7, so each edge is a clear rod with bright rims instead of a solid line. The `shell.traverse` render order check still works.
  - `card.renderOrder = 2` after `add(card, ...)`.
- Why: soft rounded edges are what make clear plastic look molded and toy-like. Thicker edges also stop the 2 px lines from flickering on phones when the machine leans [judgment]. The card then sits behind the glass, as it should.

**6. Fix the notches in the coin pill.**
- Wrong: small V nicks at both ends of the cream pill, at mid height [seen]. `slab(1.2, 0.44, 0.08, 0.22)` asks for corner radius 0.22 on an inner height of 0.38, so the outline doubles back 0.06 at each end [code]. The butter funnel has the same fault (radius 0.06 on an inner width of 0.09), too small to see.
- Change [code]: at the top of `slab()`, clamp both radii: `Math.min(r, (h - soft * 2) / 2, (w - soft * 2) / 2)`.
- Why: it is the one visibly broken shape on the front.

**7. Make the floor shadow follow the theme (and the poster).**
- Wrong: in dark mode the floor under the machine is lighter (34,24,58) than the ground beside it (28,20,47) [measured]. The violet shadow `rgba(64,44,120,.3)` is lighter than the dark page, so it glows. The poster has the same shadow baked in (63,44,119 at alpha 51), so it glows too until the canvas fades in [measured].
- Change [code]: in `createToy`, read `matchMedia('(prefers-color-scheme: dark)')` and repaint `shadow` on change. Dark stops: `rgba(4,2,16,.55)` at 0, `rgba(4,2,16,.25)` at 0.45, `rgba(4,2,16,0)` at 0.85. Light stays as is. For the poster, export it without the floor shadow and draw the shadow in CSS under `.machine` with a theme token, or ship a dark poster.
- Why: a glowing shadow makes the machine look pasted onto the dark page.

### Nice to have

**8. Shorter top, taller bottom.**
- Wrong: upper (with cap) to lower body is about 1:1 here (1.98 vs 1.92) [code]. In the photos it is about 0.6 to 0.7 (toy) and 0.75 to 0.8 (white machines) [measured, rough]. The lower half is crowded: the handle ring and the door ring are 0.05 apart [code] and look like they touch [seen].
- Change [code]: `TOP_H` 1.76 → 1.44, `LOW_H` 1.92 → 2.24 (same total, so the camera framing holds). Then `SLOT.y` 1.56 → 1.88, `DIAL.y` 0.87 → 1.12, `CHUTE.y` 0.52 → 0.58. Optional: `BOW` 0.3 → 0.26 so the shorter shell keeps a gentle curve. The cap, card, hat, bin, picture strip and side name follow from `SEAM`, `TOP_H` and `LOW_H` on their own.
- Why: toy proportions (about 0.74), 0.16 of air between the rings, and the same capsules fill more of a shorter window.

**9. Make the coin slot the star.**
- Wrong: the owner's favorite interaction is just one more small part on the pill: funnel 0.13 x 0.31, slit 0.036 x 0.22, about 10 x 23 CSS px on a phone [code].
- Change [code]: name the funnel again (`const funnel = add(slab(...))`) and make it `slab(0.2, 0.5, 0.07, 0.07)`, so it pokes a little past the pill's top and bottom like a chunky piggy bank mouth. Slit `PlaneGeometry(0.036, 0.22)` → `(0.05, 0.3)`. `slotGlow` `art(0.32, 0.5)` → `art(0.42, 0.72)`. `SLOT.x` -0.17 → -0.2. In `frame()` while locked, add `funnel.scale.setScalar(1 + 0.04 * beat)` so it breathes with the lamp.
- Why: when it is your turn, the slot should be the most inviting thing on the front. The coin (radius 0.1) still fits the longer slit [code].

**10. Print the reference graphics: rings, door dome, side name.**
- Wrong: both reference machines have a dark printed ring with tick marks around the handle, a ring with the name printed around the door, a domed clear door, and big side lettering that reads top to bottom [seen]. Ours has no rings, a flat pink flap that mixes with the plum hole into a muddy mauve, and side lettering that reads bottom to top [seen].
- Change [code]:
  - Handle ring: `art(1.0, 1.0)` annulus, radius 0.42 to 0.47, `#3B1F47`, 24 cream `#FFF8EE` ticks, at `(DIAL.x, DIAL.y, FRONT - 0.022)`. The open state glow (radius 0.435) then lights it.
  - Door ring: `art(0.66, 0.66)` annulus, radius 0.26 to 0.31, `#3B1F47`, with "GACHA SANTA ·" in cream about 0.035 tall around it.
  - Door: replace the flat `disc3(0.18, 0.02)` flap with `SphereGeometry(0.24, 32, 10, 0, Math.PI * 2, 0, 1.05)` scaled 0.5 along its axis, turned to face front, base on the door face. Color `#FFFFFF`, opacity 0.28, keep clearcoat and the pull.
  - Side name: `rotateZ(Math.PI / 2)` → `rotateZ(-Math.PI / 2)`; `art(1.56, 0.3)` → `art(1.7, 0.42)`.
- Why: these are the cues that make people say "that is a real capsule machine," and each is one decal or one primitive [judgment]. Do item 8 first: with its positions the two rings clear each other by about 0.04; without it they overlap [code]. On the references they do not touch [seen].

## 3. The container, compared closely

| Part | Turquoise toy | White machines | Ours now | Mark |
|---|---|---|---|---|
| Build | one clear molding: flat clear sides that end in a forward bow [seen] | same [seen] | same: `pane`, two flat `cheek` sides, edge beads [code] | matches |
| Clear part of each side | about 40% of the side depth, then opaque wall [measured, rough] | similar; capsules show through the side [seen] | `SHELL` 0.62 of 1.6 = 39%, plus the 0.3 bow [code] | matches |
| Bow | bulges forward at mid height; the far edge is a curve [seen] | same [seen] | `BOW` 0.3 over a 1.74 tall shell [code] | matches |
| Bow vs cap | stays inside the cap's outline [seen] | cap overhangs the clear front [seen] | pokes 0.23 past the cap [code, seen] | off: item 4 |
| Edges | thick, soft, bright molded corner [seen] | soft bright edges [seen] | hairline white beads [code, seen] | off: item 5 |
| Clarity | nearly invisible face on, bright where it turns away [seen] | same [seen] | fresnel shader, `base` 0.1, `edge` 0.6 [code]; reads right [seen] | matches |
| Reflections | soft vertical highlights [seen] | broad soft glare, bright top [seen] | top haze, two slanted streaks, one glint; the card hides part of them [code, seen] | close: item 5 |
| Inside color | the body color [seen] | white and lit [seen] | periwinkle, 1.17:1 against the page [measured] | off: item 2 |
| Fill | packed, about 85 to 90% [measured, rough] | about 65% [measured, rough] | one layer, 26 to 35% [measured] | off: item 1 |
| Far side | capsules behind it [seen] | capsules behind it [seen] | the page shows through; grey slab in dark mode [measured] | off: item 3 |
| Above the window | body colored band with a small brand label and a red button [seen] | same [seen] | lock button on the cap, display card inside [seen] | close |
| Below the window | instruction strip on a sloped sill right under the shell [seen] | label strip on the sill [seen] | picture strip 0.2 below the seam on the flat front [code] | close |

What already works:
- The shell now reads as clear molded plastic at desktop size: the bow silhouette, the near clear side and the edge beads all register [seen]. The 12:49 render, where the glass was nearly invisible, was much weaker [seen].
- The near (right) clear side adds real depth; you see capsules from the side [seen].
- In dark mode the window glows like a lit machine, as the white machines do [seen]. Keep that.
- The display card inside is a real machine touch (the Japanese wall uses big cards), and its mini capsules are where faces read best [seen].

What not to do [judgment]: do not make the front pane cloudier to hide the far side; it would veil the capsules. Do not add more painted streaks; the thicker edges do that job.

Optional extras, outside the top 10:
- Header band: a body red band 0.16 tall under the cap across the front, with a small cream label and the lock moved onto it; shorten the shell by 0.16. Both references have it, and a shorter window looks fuller.
- Sill: a body red slab 0.05 thick, W wide and 0.32 deep under the bow at `SEAM`, with the picture strip tilted back 0.35 rad on its front lip, as on the toy.

## 4. Shape fidelity checklist (against the turquoise toy)

| Part | Mark | What I see | Fix |
|---|---|---|---|
| Width to height | close | body 1.6 x 3.9, about 1:2.4 [code]; white machines about 1:2.5, toy about 1:2.6 to 1:3 [measured, rough] | keep |
| Upper vs lower split | off | about 1:1 vs 0.6 to 0.8 [measured, rough] | item 8 |
| Cap | close | flat overhanging slab in the body color, like the toy [seen]; too shallow over the bow; no header band | item 4; optional header band |
| Window shape and wrap | close | one shell, clear sides 39% deep, forward bow [code, seen]; thin edges; bow past the cap | items 4 and 5 |
| Label strip | close | coin, turn, capsule pictures under the window [seen]; the toy's sits on a sill right under the shell | optional sill |
| Pill shaped window | off | ours is an opaque cream coin panel; on both references the pill is a clear window onto the works [seen] | optional: keep the coin panel (it carries the slot), or put a clear pill cover over a plum backing with two butter gears that turn with the handle |
| Handle ring and knob | close | raised cream ring, white knob with a bar grip and arrows [seen]; references add a dark ring with ticks | item 10 |
| Round capsule door | close | round porthole, cream ring, flat flap [seen]; references have a dome and a lettered ring | item 10 |
| Side lettering | close | name down the side in cream [seen]; reads bottom to top and is small; references read top to bottom in big letters | item 10 |
| Feet | matches | four short pegs at the corners, like the toy [seen] | optional: body color instead of `BODY_LO` |
| Seam | close | visible line where the halves meet [seen]; the upper walls are square edged at the seam while the lower box has radius 0.16, so the halves look like two parts of different softness [code, seen] | optional: a trim band 0.05 tall at `SEAM`, radius 0.025, `#CC323E` |

## 5. Color

Overall: one system that mostly works. Numbers are OKLCH [measured].

| Role | Hex | L | C | H |
|---|---|---|---|---|
| Body | #EF6567 | 0.680 | 0.171 | 21.9 |
| Button | #CC323E | 0.560 | 0.190 | 22.0 |
| Cream | #FFF1DE | 0.964 | 0.029 | 75.7 |
| Butter | #FAD86F | 0.890 | 0.130 | 91.7 |
| Mint | #80DAAC | 0.819 | 0.109 | 160.4 |
| Lining | #C3CAF6 | 0.848 | 0.062 | 277.9 |
| Page top | #E7EAFC | 0.940 | 0.024 | 278.4 |
| Capsules | #FB817F, #F9A870, #FAD86F, #80DAAC, #80BDFB, #BD9FF2 | 0.74 to 0.89 | 0.109 to 0.149 | 22, 55, 92, 160, 250, 300 |

What works:
- One red family: body, buttons, pressed edges and red text all sit at hue 22 [measured]. Page and machine share it.
- The ground matches the style references: the flower poster runs from a periwinkle sky to a cream and yellow floor, nearly this gradient [seen].
- The capsule set matches the pastel capsules in the white machine photo: pink, mint, yellow, lavender, peach, sky [seen].
- Butter as the one highlight (token, slot, card frame, grip) ties the coin to the slot [seen, code].

What fights, with replacements:
1. Lining #C3CAF6 → #F6C6C2, floor #AEB7EE → #F3B7B3 (item 2).
2. Red capsule #FB817F: same hue as the body (22.3 vs 21.9) and the strongest of the six (C 0.149 vs 0.109 to 0.130). It also bunches the six hues on the warm side (22, 55 and 92 within 70 degrees) and leaves a 90 degree gap from mint to sky. Replace it with pink #F59AB9 (L 0.787, C 0.114, H 358): it matches the pink capsules in the white machine photo and steps away from the body red. Side note: the `style.css` comment says the capsules share one lightness and one strength; they span L 0.74 to 0.89. Fine for pastels, but the note overstates it.
3. Four darks on the machine: #3B1F47 (holes), #29204D (faces, icons), #0F4A31 (FREE and sticker text), #7A4E00 (plate text). Use #29204D for all printed text: 8.91:1 on mint (6.14 now), 10.74:1 on butter (5.18 now). Keep #3B1F47 for holes.
4. Door: the pink flap #FFD0D6 at 0.42 over the plum hole renders as a muddy mauve [seen]. Use a clear flap (#FFFFFF, opacity 0.28) or the dome in item 10.
5. Mint on the machine (FREE tag, return button, sticker) is decoration, while the `style.css` note says mint only means "done." It looks good as the red's complement [judgment]; change the note, not the machine.
6. The button #CC323E is the loudest color on the page (C 0.190), louder than the machine the layout calls "the one loud thing." It needs that depth for white text (5.13:1). Optional and softer: #EF6567 with #29204D text passes at 4.78:1 and makes button and machine one red [judgment].

Dark theme:
- The 3D scene ignores the theme: same lights, same shadow [code].
- Good: the window glows on the dark page like a real machine at night [seen]. A pink lining (item 2) would glow warm instead of cool; I expect that to look fine but did not render it [judgment].
- Bad: the floor shadow glows and the poster does too (item 7); the far clear side is a grey slab (item 3) [measured].
- The card, sticker and FREE colors hold up because they sit on the machine, not on the page [seen].

## 6. Details and cuteness

Works [seen]:
- The floppy hat with its fuzzy brim and pom. It reads at every size, including the phone.
- The coin pill: lamp, butter slot, FREE tag, mint button. Real machine logic in toy form.
- The picture strip (coin, turn, capsule). A real machine touch, readable on desktop.
- The red arrows and butter bar on the handle.
- The crooked "1 turn each" sticker and the yellow lock on the cap.
- The edge beads on the shell (soften them per item 5).

Missing compared with the reference machines [seen]:
- A clear pill window onto the works (toy, white machines).
- A dark printed ring with ticks around the handle (toy, white machines).
- The name printed around the door, and a domed door (toy, white machines).
- A brand label and a small red button on a band under the cap (toy, white machines).
- A sloped sill carrying the instruction strip (toy).
- Price badges above the handle and arrow rings (the Japanese wall). Our handle arrows already echo these.

Cut or change:
- Maker's plate "GACHA SANTA No.1225": the text is about 5 px tall even in the 2x close-up, and a yellow dash on phones [seen]. Cut it, or make it `art(0.56, 0.13)` with only "No.1225".
- Sticker text is unreadable on phones, but the mint dot still works as a sticker. Keep [judgment].
- The three side vents are not on the references. Harmless; keep or cut [judgment].

Capsule faces:
- 2x close-up (`machine-light.png`): clear on the front row, but only 3 or 4 of about 10 capsules show a face [seen].
- Desktop at 1x (`home-desktop.png`): specks. Capsules about 41 px, eyes about 1.6 px [code, seen].
- Phone (`home-phone.png`, canvas 304 px wide, about 75 CSS px per world unit): capsules about 30 px, faces about 5 px wide with 1 px eyes. They do not read [code, seen].
- Item 1 brings them to about 9 px wide with 2 px eyes and turns them to the camera. That is about where a tiny face starts to read [judgment].

## 7. Risks

Phone:
- The canvas is now `min(78vw, 20rem)` (changed after the brief): 304 x 405 on a 390 px phone, 281 x 374 on 360, 250 x 333 on 320 [code]. That is about 75 CSS px per world unit [code].
- Anything under about 2 px disappears: faces, the plate, sticker text, the smiles. FREE (about 7 px tall) and the picture strip icons (about 6 px) are borderline [code, seen].
- The edge beads are about 2 px lines; thin lines flicker when the machine moves [judgment]. Item 5 fixes it.
- Touch is fine now: the handle answers within about 31 px of its center, the slot within 22 px [code].

Dark mode:
- Floor shadow glows, far side slab, poster glows [measured]. Items 3 and 7.
- There is one poster for every language, and it shows English ("SECRET SANTA", "FREE"), so the zh-TW page flashes English labels until the canvas fades in [code, seen]. A zh-TW poster fixes it.

Leaning toward the pointer:
- The machine turns between -0.52 and -0.20 rad [code]. At -0.52 the far see-through strip widens from about 0.31 to about 0.45 world units [code, rough]. Item 3 removes it.
- The tilt (±0.05 rad around the floor point) lifts the front or back feet about 0.03 units, about 2 px, above the contact shadow, which does not tilt with the machine [code]. Barely visible [judgment].
- Faces turn up to about 9 degrees away as it leans. Fine [judgment].

Other:
- If capsules grow (item 1), keep the dropped prize at 0.185 so it still fits the 0.21 door [code].
- With a fixed bigger size and no count based sizing, lower `MAX_BALLS` (24 → 20 at R 0.24), or the top layer crowds the lid [code, judgment].

## Not verified

- I did not render any proposed change. Every number comes from the code or from measurements.
- Measurements from the reference photos (fill, proportions, edge width, clear side depth) are rough, because the photos are angled.
- The home renders use a demo party; I counted about 10 capsules.
