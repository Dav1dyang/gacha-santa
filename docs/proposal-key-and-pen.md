# Proposal: a key and a pen

**Status: APPROVED by the owner on 2026-12-10. Built so far: the server half only (part 13). Nothing a visitor
can see or touch has changed: the page, the models and the cutover from the outside board are not built.** It
replaces part 5 of `docs/interaction.md` ("The hidden part") once the page is built. Spoilers throughout.

Parts 1 to 12 are the design as approved, with the owner's answers recorded in part 12. Where building the
server showed that a line of the design could not hold as written, the line is corrected in place and marked
"As built".

## 1. The idea in one paragraph

Today the stray token buys a star capsule with a paint marker in it, and the marker writes on a board on the
outside of the machine's back. In this proposal the star capsule holds a **key ring: a small brass key and the
marker**. The back of the machine becomes a locked service door with a keyhole. The key opens it. Behind the door
are two things. The **inside face of the door** is where notes go now: ink from the pen, or scratches from the
tip of the key. And the **works of the machine** sit in the opening: a few chunky parts on wires that can be
unplugged and plugged in somewhere else. Two of those connections change how the machine looks on the front
for every visitor: the color of its lamp, and the cap on its coin return button.

## 2. Why change it

| Today | Proposed | What it buys |
|---|---|---|
| Notes are on the outside of the back. Anyone who turns the machine around sees them. | Notes are on the inside of the door. Only people who found the key see them. | A real secret, and the site's owner is less exposed: a crude drawing is no longer one swipe away for every visitor. |
| The reward for finding the token is one thing to do (draw). | Three things to do: open, tinker, write. | The find feels bigger, and there is a reason to come back. |
| Nothing a finder does shows on the front. | The lamp and one button carry the last finder's choice. | Visitors without a key can tell that somebody has been in there. That is the hook. |

## 3. Where the feeling comes from

The brief names a repair game as the feeling to aim for. I read what its makers published about it (links at
the end). They wrote about three things that carry over, and I use them as principles. Nothing of that game's
look, objects or levels is copied.

| From the sources | How it is used here |
|---|---|
| The player can pick a thing up and look at it. | Every inner part can be lifted on its wire and turned a little under the finger before it goes anywhere. |
| The camera stays put. | Opening the door brings the back of the machine close and holds it still. No orbiting while inside. |
| The part in the hand keeps its full color while the parts set down are greyed toward the background. They rejected blur for this because it cost speed and hid detail. | When a plug is lifted, everything else dims and loses a little color, and the sockets it fits glow softly. That is the whole instruction: no arrows, no text. |

The sources say nothing about input, snapping, pacing or mistakes. The rules below on those are my own design:

- **No timer, no score, no way to fail.** A plug let go in mid-air drifts back to where it was. A plug pushed at
  a socket of the wrong shape wobbles and pops out.
- **Things follow the finger exactly, then help at the end.** A plug moves one to one with the finger. Within
  about 24 px of a socket it fits, it leans toward it. On release it seats with a click, a small squash, a sound
  and a buzz.
- **Every step is one slow, physical move.** Key in, key turns, latch gives, door swings with weight.
- **Big targets.** Nothing smaller than 44 px to grab, and a little slack around each.
- **One line of words at most per step,** in the same voice as the rest of the site.

## 4. What is behind the door

Everything is in the machine's own toy language: thick walls, round corners, pastel plastic, soft shadows.

| Part | What you can do | Who sees the result |
|---|---|---|
| **Lamp wire**: a fat plug on a wire that runs to the front lamp, and a strip of colored sockets | Unplug it, plug it into another color | **Everyone.** Sets the lamp's resting color and the color it blinks when tapped |
| **Button wire and a tray of spare caps**: dome (today's), star, heart, square, arcade dish | Pull the cap's plug, seat another | **Everyone.** Changes the cap on the coin return button |
| **Gear train and ratchet** | Watch it. Flick a gear and the handle on the front turns with it | Only you |
| **Coin chute** | A coin sits in it. Tap it and it rings | Only you |
| **Bell** | Tap it | Only you |
| **Inside of the door** | Write with the pen, scratch with the key | **Everyone with a key** |

### The two public settings, and what they may never touch

The lamp and the coin return button both do a job today, so each one is split into what it does and what it
looks like.

| Part | What it does (fixed, never public) | What it looks like (public) |
|---|---|---|
| Lamp | Red and pulsing while your token is waiting. Green once the token is in. | Its color when the machine is free, and the color of the blink when tapped. Choices: off (today's), amber, pink, periwinkle, butter. **No red and no green**, so nobody mistakes a color choice for "locked" or "go". |
| Coin return button | Hands a token back; presses in when tapped. Same place, same size to tap, same label for screen readers. | The shape and color of its cap, and the click it makes. |

Rules for both:

- The server holds a short list of allowed values and refuses anything else. Nothing typed, nothing uploaded.
- **Only a finished connection is sent.** Pulling a plug out changes only your own screen. The public machine
  is always in a state somebody plugged in on purpose, even if a tab is closed with a wire in the hand.
- Last one to plug in wins. As built: the whole site takes one change every five seconds. Two people at the
  same instant are put in order by the same conditional write the party sign-ups use; the first is taken and
  the second is asked to wait, and the page tries again when the door closes. The whole site also has an
  allowance of changes (part 13): once it is spent, a change is refused until one comes back, at most about an
  hour and a half later.
- None of it can change how anybody's reveal works. A reveal in progress never changes color mid-way: a new
  setting is picked up only while the machine is idle.

### What "for everyone" means exactly

- There is one machine for the whole site, the home page and every party page.
- A visitor's page asks for the two settings once, after the machine has loaded. As built: the hosting network
  keeps the answer for up to a day in each of its regions, and is told to drop it the moment a setting
  changes. So no matter how many people visit, storage is read a few times a day. (The first plan was a copy
  kept for about a minute. On the free plan that could cost more storage reads than the whole site is allowed.
  The numbers are in part 13.)
- So a change shows for other people **the next time they load a page**. If the network could not be told about
  a change, its copy lives out its time: a day and ten minutes at worst. It does not pop in live on a page
  somebody already has open. A party page checks again when its tab comes back to the front.
- The settings live with the notes and keep their own time. As built: both return to the defaults 60 days after
  the last change to either setting, whether or not notes are still being written.

## 5. Writing inside the door

| | Pen | Key |
|---|---|---|
| Mark | Round felt-tip line in four colors | Thin pale scratch with a dark edge, as if through paint |
| Sound and feel | Squeak | Scrape, with a fine buzz |
| Runs out | Yes, the same ink meter as today | No ink, but it counts toward the same limits |
| Ages | Older notes fade | Scratches stay crisp until the note is dropped |
| Can its author undo or erase it | Yes | **Yes** (my recommendation, see question 4) |

Both kinds of line belong to the same single note per device, under the same limits as today: 40 lines, a fixed
total length, 60 notes on the door, the oldest gives way. A scratch is stored as one more "color" in the same
format, so nothing new is kept about anybody.

## 6. The states it adds

These join the table in part 1 of `docs/interaction.md`.

| State | When | Leaves by |
|---|---|---|
| **Back, door shut** | Machine turned around | Turning it back. With a key: tapping the keyhole |
| **Door open** | Key turned | "Close it up", turning the machine, or anything that needs the front (see below) |
| **Part in hand** | A plug or cap is lifted | Seating it, or letting go (it returns) |
| **Writing inside** | Pen or key picked up from the tools row | "Done" |

How they sit with the rules that already hold:

| Existing rule | With the door |
|---|---|
| One thing at a time | While a reveal runs the keyhole does nothing. While a part is in the hand nothing else can start. |
| A token in the machine pins it | It cannot be turned around, so the door cannot be reached. |
| The reveal always faces front | If a reveal starts while the door is open (you tap your own token), the loose part goes home, the door swings shut and latches, the machine turns to the front, then the reveal begins. |
| Nothing is revealed until the capsule opens | Unchanged. The door has nothing to do with any party. |

## 7. Every flow, step by step

### A. Finding the key (same path as today until the capsule opens)

| Step | You do | The site does |
|---|---|---|
| 1 to 3 | Shake hard three times, catch the token, drop it in | As today |
| 4 | Crack the star capsule | It opens on a key ring: a brass key and the marker. "You found the keys" |
| 5 | "Open the back", or "Maybe later" | Machine turns around and comes close |

### B. Opening the door

| Step | You do | The site does |
|---|---|---|
| 1 | Tap the keyhole, or drag the key to it | Key slides in. A soft click |
| 2 | Drag it a quarter turn, or tap again | Key turns with the finger, resists near the end, then gives: latch clunk, a `thud` |
| 3 | (nothing) | Door swings open on its hinge with a little weight and settles. The works are lit from inside. Tools appear under the machine |

### C. Changing the lamp

| Step | You do | The site does |
|---|---|---|
| 1 | Press the lamp plug | It lifts. Everything else dims, the color sockets glow |
| 2 | Pull | Plug comes out with a pop (`tick`). On your screen the front lamp goes dark. Nothing is sent |
| 3 | Carry it | The wire trails behind in a curve. Near a socket the plug leans in |
| 4 | Let go on a socket | Click, squash, `tap`. The socket lights. This is the moment it is sent |
| 5 | (nothing) | A passing note: "The lamp is pink now, for everybody." If the server refuses: the plug hops back to the old socket, "Could not reach the machine. It is back the way it was." |

### D. Swapping the button cap

Same five steps with the caps in the tray. The cap you remove goes into the tray; the new one seats on the
switch. A small picture of the front button on the inside wall shows the result without turning the machine.

### E. Writing

As today's steps 5 to 7, on the inside of the door, with one more tool in the row: the key. "Done" sends the
note. The message becomes "Your note is inside the door, for whoever has a key."

### F. Closing

"Close it up": any part in the hand goes home, the door swings shut, the key turns back and returns to its ring,
the machine steps back and turns to the front. You see your changes on the front as it comes round. That turn
is the payoff, so it is not rushed.

### G. Coming back

The button under the machine says "Open the back" in place of "Write on the back". The key stays with the
phone, as the marker does today.

### H. A visitor without a key

On the front they see a lamp color and a button that may not be the ones from last week. On the back they see
a shut door with a keyhole. Tapping the keyhole rattles it (`no`) and says "Locked. Somebody has the key."
Nothing tells them how to get one.

## 8. Edge cases

| Situation | What happens |
|---|---|
| Tab closed, or phone locked, with a plug in the hand | Nothing was sent. The public machine keeps its last finished setting. On return the plug is back in its socket. |
| Finger slides off the screen, or a call comes in, mid-carry | The part returns to where it was. |
| Plug let go over nothing | It drifts back on its wire. |
| Plug pushed at the wrong kind of socket | It wobbles, pops out, and returns. No message. |
| Two people change the lamp in the same second | As built: the first is taken. The second is told "Give the machine a minute", keeps the plug where they put it on their own screen, and is tried again on closing. (As first written, both were accepted in order. That cannot hold together with the next row, and the brake is the rule that was built.) |
| Someone keeps flipping the settings | A limit per network (10 changes in 10 minutes) and one change every five seconds site-wide. Past it: "Give the machine a minute." The plug stays where they put it on their own screen and is tried again on closing. As built, the limit per network counts tries: an ask that was told to wait, or that chose what was already there, counts too. Neither of those two keeps the site inside the free plan, so the whole site also has an allowance: 40 changes saved up, and one back every 90 minutes. Past that the answer is `machine_resting` and the wait is up to an hour and a half. See "What a change costs" in part 13. |
| No connection when a plug is seated | The plug returns and says so. Nothing is queued: a setting that arrives an hour late would undo somebody else's. |
| No connection on "Done" after writing | As today: the note is kept on the phone and sent next time. |
| News arrives from the server while the door is open (names drawn, a friend joins) | The page updates as usual. The door stays open. If your own capsule is now waiting, the page says so and the token is there when you close up. |
| Your own token is waiting (handle locked) | The door works anyway. The lamp on the front is red because of your token, not because of anyone's color choice. |
| Tab in the background | The machine holds still, as today. A part in the hand returns. |
| Tilt is on while the door is open | The capsules in front still roll. The inner parts are on wires and do not float. One loose screw in the tray rolls with the phone, for fun. |
| Window resized or phone rotated with the door open | The view refits. A part in the hand returns. |
| Reduced motion | The door opens with a fade, parts move without the swing, and each public setting also has a plain row of buttons under the machine. |
| Keyboard only, or a screen reader | Once a key is held, the tools row has ordinary buttons: "Lamp color", "Button", "Write", "Close". Each choice is read out. Getting the key that way depends on question 2. |
| No WebGL, or the 3D code has not loaded | No door, as there is no back today. The public lamp color still shows on the still picture only if we choose to tint it (I would not). |
| Dark mode | The works are lit by their own small light, so they read the same. |
| Language switched with the door open | Tools and notes change in place, as today. |
| Storage blocked or private browsing | The key lasts until the page is closed, as the marker does today. |
| An old copy of the page in someone's cache | It asks for the board the old way and gets an empty board, so inside notes are never painted on the outside by an old page. **Not done yet:** this is the cutover in part 13. Until then the old way still answers with every note. |
| Somebody already has the marker | They have the key too, from their next visit. One passing note: "There is a key on your marker now." |
| Notes already on the outside board | See question 1. |
| The 60-day reset | As built: both settings go back to the defaults 60 days after the last change to either setting. The notes are kept as they are today: the stored board deletes itself 60 days after the last change to anything in it, a setting included. |
| The owner closes the board (`WALL_OFF=1`) | The door stays locked for everyone, the settings read as their defaults and cannot be changed, notes are kept for later. As built: what was chosen is kept too, and shows again when the board reopens, if that is within its 60 days. The owner's own reset and pin still work while it is closed, so the look can be put right before reopening. |
| Someone calls the server directly, without ever finding a key | They can. See part 9. |

## 9. What is honest about it

- **The key is a story, not a lock.** Finding it happens in the browser, so the server cannot check it. Anyone
  who reads the code can send a setting or read the notes. What keeps this safe is not secrecy. It is that the
  server accepts only a handful of fixed values, limits how often, and stores nothing about who asked.
- **"Only people with a key can see inside" is true on the site and not true of the data.** The notes are
  public data, exactly as today. The page simply does not ask for them until the door opens.
- **It is still an open drawing surface on the public internet.** The same limits as today apply, and the same
  owner tools: wipe everything, remove one note, close it. One tool is added: reset or pin the two settings.
- **Nothing here touches a party.** No names, no matches, no keys to parties. Matches are still only ever
  shown to their owner.

What is stored: per note, its lines, a time, and the fingerprint of a secret that stays in the phone (as
today). For the machine, two short words and two times (the last change, and the moment the site's allowance
of changes is full again, left out at the first change to the look after it has passed), and one yes or no
while the owner has pinned them. No address, no device details, no account.

## 10. What it costs

| | Cost |
|---|---|
| Every visitor | One small extra request after the machine loads, answered from the edge cache. A few spare button caps in the model. |
| Key holders only | The works and the door are loaded when the door first opens, the way the hidden part is loaded only when needed today. |
| Server | One more stored object field, one read, one action and two owner tools. No new service. As built it adds one small package from the host (`@vercel/functions`), used to tell the network that a setting changed. |
| Models | New, and made the same way as the rebuilt machine: built in Blender, reviewed, shrunk for phones. List below. |

**Models this needs:** service door with hinge, latch and keyhole; key ring with key and marker; the bay behind
the door; lamp wire, plug and socket strip; button switch, plug and five caps; gear train with ratchet; coin
chute and coin; bell; tray and one loose screw.

## 11. A first slice

If approved, I would build it in three steps, each one shippable:

1. **Door and key.** The key opens the door; notes move inside; the pen and the key both write. This reuses
   nearly everything that exists and needs only the door model.
2. **The lamp.** One public setting, on a part the machine already has.
3. **The works.** Button caps, gears, chute and bell, once the models are made.

## 12. Questions only you can answer

All five were settled on 2026-12-10, when the owner approved the design.

| # | Question | My recommendation | Settled |
|---|---|---|---|
| 1 | The notes already on the outside board: move them inside, leave them outside, or wipe them? | **Move them inside.** They were made by people who found the marker, and those people get keys. | Moot: the live board holds no notes. The rule if any appear before the cutover: they move inside. The server keeps one set of notes, so nothing has to be moved. |
| 2 | Today the token needs a phone, tilt and hard shakes. Should there be a second way that works with a mouse, a keyboard or reduced motion? | **Yes, one quiet second way** (for example pressing the coin return five times in a row). A secret that some people can never reach is a shame. It does make the key easier to find. | Yes, one quiet second way that works without shaking a phone. It is part of the page. Not built. |
| 3 | Which things are public? | **Lamp color and button cap** to start. A light inside the capsule window could be a third once the new model has one. | The lamp color and the button cap, exactly the two the owner first asked for. Built on the server. |
| 4 | Can someone rub out their own scratch? | **Yes.** A mark its author cannot remove fights "one note each" and makes cleaning up harder. | Yes. Built: a scratch is changed or emptied by its maker like any other line. |
| 5 | Do party pages show the shared look too, or only the home page? | **Both.** It is one machine. Nothing a stranger picks can affect a party. | Both. It is part of the page. Not built. |

## 13. What is built so far: the server half

Built on 2026-12-10 in `api/santa.js`, checked by `npm test`. The site wide allowance of changes was added on
2026-12-11, on the owner's yes, and set to the owner's numbers the same day. Nothing here is used by the page yet.

| Built | Not built |
|---|---|
| The two settings, their lists, their limits, the site wide allowance of changes and their 60 day rule | Everything a visitor sees or touches: the door, the key ring, the works, the plugs, the wording |
| The read every page will ask, kept by the network | The page asking it, on the home page and on party pages |
| Scratches as a fifth color | The key as a tool, and how a scratch is drawn |
| The owner's reset and pin | The second way to find the key (question 2) |
| The door's own names for reading and writing notes | The cutover: old pages still get every note the old way |

### The requests

Everything goes to `/api/santa`. A refusal is `{ "error": { "code", "message" } }` with the status shown.

| Request | Answer | Refusals |
|---|---|---|
| `GET ?look=1` | `{ "lamp", "cap" }`, plus `"pinned": true` while pinned, or `"off": true` (and the defaults) while the board is closed | 400 `bad_request` for any other spelling of an address with `look` in it (`?look=1&x=2`, `?look=%31`, `?look=1&door=1`), and for a request that carries an `Authorization` header |
| `POST { "action": "look", "part": "lamp" or "cap", "value": "<one of the list>" }` | The look after the change, as above | 400 `bad_look` not on the list. 429 `slow_down` more than 10 tries from one network in 10 minutes. 429 `machine_resting` the site's allowance of changes is spent. 429 `machine_busy` less than five seconds after the last change by anyone. 403 `look_pinned`. 403 `wall_off`. 409 `busy` |
| `GET ?door=1` | `{ "notes": [{ "id", "s" }] }`, the same read as `?wall=1` | |
| `POST { "action": "door", "strokes", "id", "secret" }` | The same write as the `wall` action, with the same limits and one shared count per network | As `wall` |
| `POST { "action": "look-reset", "key" }` | Both settings at their defaults. A pin stays. Nothing is written if they are there already | 403 `not_owner` |
| `POST { "action": "look-pin", "key", "on": true or false }` | The look, pinned or unpinned. Nothing is written when unpinning what is not pinned | 403 `not_owner`, 400 `bad_look` |

The lists are `off`, `amber`, `pink`, `periwinkle`, `butter` for the lamp and `dome`, `star`, `heart`, `square`,
`dish` for the cap. The first of each is the default. A scratch is a line whose color digit is `4`.

What the page should know when it is built:

- Choosing what is already there is answered like a change and writes nothing.
- `machine_busy` clears in about five seconds, so trying once more on closing the door is right. That second
  try can be answered `machine_resting`. `slow_down` takes up to 10 minutes, and it counts tries: every ask with a
  real choice in it, taken or not.
- `machine_resting` means the whole site's allowance of changes is spent. One comes back within about an hour
  and a half (ten minutes more at worst, if two servers' clocks disagree), and the answer does not say when. Do not try again on closing the door: keep the choice on the visitor's own
  screen and say the machine is resting. When both waits apply, this is the one that is named.
- The order a change is judged in: closed (`wall_off`), not on the list (`bad_look`), too many tries from the
  network (`slow_down`), pinned (`look_pinned`), already there (answered, nothing written), allowance spent
  (`machine_resting`), too soon after the last change (`machine_busy`).
- A change that is taken is not free. It costs two of the 2,000 storage writes the whole site has in a month,
  and one of the 40 changes the site has saved up. See "What a change costs" below before deciding when the
  page sends.
- After a change, show what the change request answered. The shared read is a copy held by the network and
  may be a moment behind.
- The page in production skips a line whose color digit it does not know, so a scratch is never painted by an
  old page.

### The owner's tools

Each tool is one request with the `WALL_KEY` in it. Sent this way, the key is typed once, is not shown, and
does not end up in the shell's history or in the list of running programs:

```bash
read -rs KEY
printf '{"action":"look-reset","key":"%s"}' "$KEY" | curl -X POST https://<site>/api/santa -H 'content-type: application/json' --data-binary @-
unset KEY
```

| To do | The request |
|---|---|
| Put both settings back to the defaults | `{"action":"look-reset","key":"..."}` |
| Hold them as they are | `{"action":"look-pin","key":"...","on":true}`. Every change is refused until the same with `"on":false` |
| Hold a look of your choosing | Set it the ordinary way, then pin |
| Close everything | `WALL_OFF=1`, as today. The look reads as the defaults and visitors cannot change it |

A pin is part of the stored look, so it lasts as long as the look does: 60 days from when it was set. Pin again
to renew it. Pinning, pinning again and unpinning are each a change to the look, and each starts the 60 days
again. A reset or an unpin that would change nothing writes nothing and starts nothing again. Both tools work
while `WALL_OFF=1`, so the look can be put right before the board is opened again. `WALL_OFF=1` is the switch
that does not run out. `wall-clean` with no `id` still wipes every note, exactly as before, and leaves the look
and a pin alone.

### How long the network keeps the read, and why

The site runs on Vercel's free plan, and every party and the board live in Vercel Blob. The numbers below were
read from Vercel's documentation on 2026-12-10 (links under Sources).

| Fact | Number |
|---|---|
| Blob reads a month on the free plan ("simple operations") | 10,000 |
| Blob writes a month on the free plan ("advanced operations") | 2,000. A write that sets a 60 day expiry, as every write here does, reads as two of them |
| Going over either | Blob stops working for the whole site until 30 days have passed |
| Regions that each keep their own copy of a cached answer | 19 |
| Longest a copy may be kept | 1 year, best effort |
| Dropping copies by tag | On every plan, at most 50 calls a second on the free one |

A copy that has run out costs one Blob read to replace, in each region that is asked. So the reads this one
request costs in a month for one kind of visitor, if every region is asked all the time and nothing ever
changes:

| Copy kept for | Reads a month, one copy in each of 19 regions | Share of the 10,000 |
|---|---|---|
| 1 minute (the first plan) | 820,800 | 82 times over |
| 1 hour | 13,680 | over |
| 12 hours | 1,140 | 11% |
| 24 hours (built) | 570 | 6% |

That is for one copy in each region. The network keeps a separate copy for each different `Accept` and
`Accept-Encoding` that requests arrive with, and browsers do not all send the same ones. How many kinds there
are in practice has not been measured (it is on the list below), so the row to read is the built one times
that number. That is why the copy is kept for a day and not 12 hours: with five kinds, a day is 2,850 reads a
month (29%) and 12 hours would be 5,700 (57%). This site is small and is asked from a few regions, so the real
figure should be a small part of these.

For scale: an open party page asks for its party as often as every 8 seconds while somebody is using it (less
often once the names are drawn or the tab sits idle, and not at all while it is hidden), and each ask is a Blob
read. The look had to cost next to nothing beside that.

So the read is kept for a day (`s-maxage=86400`), and for ten minutes more the network may go on handing out
its copy while it fetches a new one (`stale-while-revalidate=600`). Near the end of the look's 60 days the two
together are cut to the time it has left, so no copy outlives the look, and in its last second the answer is
not kept at all. The browser keeps nothing (`max-age=0`), because a browser's copy cannot be dropped. When a
setting changes, the server asks the network to delete its copies (they are filed under the tag `gs-look`), so
the next page to ask gets the new look. Each change then costs one more read for every copy that is asked
for afterward: one in each region, for each kind of request (see the `Accept` note above).

With the allowance at its most, 520 changes in 30 days, the changes cost more reads than the day running out
does:

| Copies asked for between changes (regions times kinds) | Reads in 30 days, at most (520 changes and 30 days) | Share of the 10,000 |
|---|---|---|
| 1 | 550 | 5.5% |
| 5 | 2,750 | 27.5% |
| 18 | 9,900 | 99% |
| 19 | 10,450 | over |

This site is small, so the first rows are the likely ones. If it were asked from many regions and many kinds
of browser between every two changes, a machine changed as often as the allowance lets it would use up the
reads: 19 copies asked for between every two changes, all month, is already over. The allowance the owner
chose is looser than the one first built (12 saved up and one back every three hours, which came to 5,358
reads at 19 copies), so this matters more than it did, and it is the reason to count the kinds on the first
deploy. The table further up, with its 6% and 29%, is for a month in which nothing changes. Its worst case
(all 19 regions, five kinds in each, 95 copies) would be far over at 520 changes: 52,250 reads.

The day was chosen as if that deletion never worked, for three reasons. It has not been seen working: nothing
was deployed, and it cannot be tried on a preview, because previews share storage with the real site. A change
made through a preview would drop only the preview's copies. And a read that is on its way while a change
lands can be filed just after the deletion. In each case the wrong copy is gone within a day and ten minutes.

An address with `look` in it is answered only in its one plain spelling, `?look=1`. Any other spelling would be
a separate copy and a separate Blob read, so it is refused before storage is touched, and so is a request
carrying an `Authorization` header, which the network never keeps a copy for. While `WALL_OFF=1` storage is not
read at all.

**None of this is a ceiling.** It keeps honest visitors, mistakes and stray links cheap. Somebody who means to
can still make every request miss the copy (a made up `Accept` header is enough), and each of those is a Blob
read. The same is true today of the board's read and of every party page, so it is not new, but the look does
not fix it either.

**Before any deploy, a preview included.** Previews share storage with the real site, so every build that can
reach it has to carry the allowance. A build of this branch from before the allowance was added would store
the look without the allowance's time, and the next visitor would find the allowance full again. A build with
the numbers first built (12 saved up, one back every three hours) is no better beside this one: it believes
a stored time no more than 36 hours ahead, this one stores times up to 60 hours ahead, and a time it does not
believe reads as a full allowance. The same holds once for anybody who makes the numbers smaller later: a
time stored under the larger ones can read as full on the day of the change. Nothing from this branch has been
deployed, so no such build exists today. Deploy only from the merged commit or later.

**To check on the first deploy.** None of this needs a test change on the real site, and none should be made.

1. Ask `?look=1` twice (`curl -i`). The second answer should say `x-vercel-cache: HIT`, and the
   `cache-control` the browser is sent should not carry `s-maxage`.
2. Open the same address in a browser or two, then ask with `curl -i` again from the same place. If an ask
   right after another program's is a `MISS`, the two are kept as separate copies. Count the kinds and
   multiply the table above.
3. The first time a setting is changed for real (the owner choosing a look to keep, or the first visitor once
   the page sends changes), ask again. The new value should be there at once. If the old one is still served
   ten minutes later, the deletion is not working, a change takes up to a day and ten minutes to show, and the
   day (`LOOK_FRESH`) should be made shorter.

### What a change costs, and the allowance that caps it

Each change that is taken is a storage write. Every write here sets a 60 day expiry, and such a write counts
as two of the 2,000 "advanced operations" the free plan gives in a month. So the whole site has about 1,000
writes a month: every sign-up, every draw, every note, and now every change of the lamp or the cap.

About 33 changes a day, every day, would use the whole month with nothing left for parties. That is not an
attack. One visitor who opens the door and tries every lamp color and every cap makes 8 changes. Going over
is not gentle: Blob stops for the whole site until 30 days have passed.

The two limits in the brief (10 tries in 10 minutes for one network, one change every five seconds for the
whole site) keep the machine from flickering. They allow far more than 33 a day, so on their own they do not
keep the site inside the free plan. The limit per network is kept in the memory of one copy of the server,
like the site's other limits: it slows a script down, it is not a wall.

**Decided on 2026-12-11: the owner said yes to a site wide allowance, and then chose its numbers.** The whole
site has 40 changes saved up and gets one back every 90 minutes.

| Allowance | Most changes by visitors in any 30 days | Share of the month's writes |
|---|---|---|
| 12 saved up, one back every 3 hours (first built) | 252 | 25% |
| 20 saved up, one back every 90 minutes | 500 | 50% |
| 40 saved up, one back every 90 minutes (**the owner's choice, built**) | 520 | 52% |
| 60 saved up, one back every 90 minutes | 540 | 54% |

The first row is what I built on the owner's yes. The owner then asked for more room and chose the third.
Five visitors in a row can each try every lamp color and every cap before the machine rests, and in the
worst month about half the writes are left to parties and notes. How often one comes back sets nearly all of
the month's total (480 of the 520). How many are saved up sets what one busy hour can take: 40 changes, 80
of the month's 2,000 operations. They are two lines in `api/santa.js` (`LOOK_SAVED` and `LOOK_BACK`).

How it works:

- What is kept is one more time in the stored look: the moment the allowance is full again. Each change taken
  moves that moment 90 minutes later. A change is refused while taking it would put the moment more than 60
  hours away (40 times 90 minutes). Nothing is counted per visitor and nothing about who asked is stored.
- It is the stored time itself, like the five second wait, so it holds across every copy of the server.
- The refusal is 429 `machine_resting`. It is judged before the five second wait, so a page hears of the long
  wait first and is not sent round again for the short one. One change comes back about an hour and a half later
  at most.
- Choosing what is already there takes nothing. A refused try takes nothing either, though it still costs a
  read.
- The time stops counting the moment it has passed. It is left out of what is stored at the next change to the
  look. Until then it sits in storage unread, and a note written in between carries it along.
- The 520 is visitors' changes. The owner's reset and pin are outside the allowance: it never refuses them,
  and they take nothing from it and give nothing back. Each one that changes something is one more write.
- The 520 is changes that are stored: 1,040 of the 2,000 "advanced operations", 52%. When two changes reach
  storage in the same instant, both send a write, storage turns one away, and that one is judged again and
  refused. Vercel's pricing page does not say whether a write that storage turns away is counted. It is not
  counted here, and I could not rule it out. In ordinary use it is rare. Somebody who sends many at once on
  purpose could make it common, which is one more way the limits are not a wall.
- `npm test` asks for a change every ten minutes for 30 days, each time from another network, and counts 520
  taken and 520 writes.

What it means for the page. This is for whoever builds the page to settle, with the owner:

- One visitor who tries every lamp color and every cap uses 8 of the 40, so five such visitors in a row
  empty it. The next can then be told the machine is resting, for up to an hour and a half. Their choice
  stays on their own screen.
- It still helps if the page sends less: only the final choice when the door closes, not each plug as it is
  seated. A visit is then two changes at most, and a busy month costs fewer writes and fewer reads. That
  changes part 7 (flows C and D), where seating is the moment it is sent.
- Those two are two requests, because the write takes one setting at a time, as the brief asked. Sent
  together, the second is answered `machine_busy` and has to be tried again five seconds later. If the page
  is to send both on closing, either it waits and tries again, or the write learns to take both settings in
  one request, which would also make it one change and not two. Not built.
- `look-pin` still stops every change at once, and `WALL_OFF=1` closes notes and settings together.

What the allowance does not cover: notes (12 writes in 10 minutes for one network and no limit for the site,
as it has been since the board was built), parties, and reads. None of those is changed here.

### The 60 day rule, as built

Everything stored here expires 60 days after its last write: that is a setting on the stored file itself, and it
is how parties and the board are kept today. The settings share the board's file, so a note written every month
would keep that file, and with it an old lamp color, for good. So the settings carry their own time. They read
as the defaults once that time is 60 days old, wherever the file stands, and a choice made after that does not
bring the old one back. A setting change is a write like any other, so it also keeps the notes for another 60
days.

A pin is part of the look and goes with it. The brief for this half said changes are "refused until unpinned";
as built that holds for 60 days from the pin, and then the look and its pin lapse together. Pinning again
renews it.

Servers do not share one clock. A stored time up to ten minutes ahead of the server reading it is believed,
and the five second wait is counted from it. A stored time further ahead than that counts as never set.

The allowance's time is part of the stored look and lapses with it. By then it has long passed: it is never
more than 60 hours ahead. It is given the same ten minutes for the clocks, and a time further off than that
is not believed: the allowance then reads as full, so a bad value in storage cannot lock the machine.

### The cutover: not done

Today the old names (`?wall=1` and the `wall` action) and the door's names (`?door=1` and the `door` action) are
the same read and the same write, so the page in production is answered exactly as before. When the page with
the door ships, one more change is needed and has **not** been made: `?wall=1` answers with an empty board for
everyone, so that an old copy of the page in somebody's cache paints nothing on the outside. To decide at the
same time: whether a note sent the old way by such a page is still taken (today it is, and it would show inside
the door).

## Sources

- [Adrienne Law on making something digital feel physical](https://www.itsnicethat.com/articles/nicer-tuesdays-november-2019-adrienne-law-ustwo-games-digital-121219), It's Nice That, 2019
- [Technical Art in Assemble with Care](https://ustwogames.co.uk/news/technical-art-in-assemble-with-care/), ustwo games, 2020

For part 13, Vercel's documentation as read on 2026-12-10:

- [Vercel Blob usage and pricing](https://vercel.com/docs/vercel-blob/usage-and-pricing): what the free plan includes, what counts as an operation, and what happens past the limit
- [Vercel regions](https://vercel.com/docs/regions): the 19 regions
- [CDN cache](https://vercel.com/docs/caching/cdn-cache): one cache per region and per deployment, and how long a copy may be kept
- [Purging the CDN cache](https://vercel.com/docs/caching/cdn-cache/purge): tags, on every plan, and the limits
- [Cache-Control headers](https://vercel.com/docs/caching/cache-control-headers): what the network keeps and what the browser is sent
- [The @vercel/functions package](https://vercel.com/docs/functions/functions-api-reference/vercel-functions-package): the call that drops copies by tag
