# Proposal: a key and a pen

**Status: PROPOSAL, not built. Nothing in this file exists on the site yet.** It replaces part 5 of
`docs/interaction.md` ("The hidden part") if approved. Spoilers throughout.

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
- Last one to plug in wins. Two people at once: both requests are kept in order by the same conditional write
  the party sign-ups use, and the later one stands.
- None of it can change how anybody's reveal works. A reveal in progress never changes color mid-way: a new
  setting is picked up only while the machine is idle.

### What "for everyone" means exactly

- There is one machine for the whole site, the home page and every party page.
- A visitor's page asks for the two settings once, after the machine has loaded. The answer is cached at the
  edge for about a minute, so no matter how many people visit, the server does this work about once a minute.
- So a change shows for other people **the next time they load a page, within about a minute**. It does not
  pop in live on a page somebody already has open. A party page checks again when its tab comes back to the
  front.
- The settings live with the notes. Like them, they return to the defaults 60 days after the last change.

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
| Two people change the lamp in the same second | Both are accepted in order. The later one stands. The earlier person sees theirs until their next load. |
| Someone keeps flipping the settings | A limit per network (about 10 changes in 10 minutes) and one change every few seconds site-wide. Past it: "Give the machine a minute." The plug stays where they put it on their own screen and is tried again on closing. |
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
| An old copy of the page in someone's cache | It asks for the board the old way and gets an empty board, so inside notes are never painted on the outside by an old page. |
| Somebody already has the marker | They have the key too, from their next visit. One passing note: "There is a key on your marker now." |
| Notes already on the outside board | See question 1. |
| The 60-day reset | Notes and both settings go back to the defaults 60 days after the last change to either. |
| The owner closes the board (`WALL_OFF=1`) | The door stays locked for everyone, the settings freeze at their defaults, notes are kept for later. |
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
today). For the machine, two short words and a time. No address, no device details, no account.

## 10. What it costs

| | Cost |
|---|---|
| Every visitor | One small extra request after the machine loads, answered from the edge cache. A few spare button caps in the model. |
| Key holders only | The works and the door are loaded when the door first opens, the way the hidden part is loaded only when needed today. |
| Server | One more stored object field and two small actions. No new service. |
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

| # | Question | My recommendation |
|---|---|---|
| 1 | The notes already on the outside board: move them inside, leave them outside, or wipe them? | **Move them inside.** They were made by people who found the marker, and those people get keys. |
| 2 | Today the token needs a phone, tilt and hard shakes. Should there be a second way that works with a mouse, a keyboard or reduced motion? | **Yes, one quiet second way** (for example pressing the coin return five times in a row). A secret that some people can never reach is a shame. It does make the key easier to find. |
| 3 | Which things are public? | **Lamp color and button cap** to start. A light inside the capsule window could be a third once the new model has one. |
| 4 | Can someone rub out their own scratch? | **Yes.** A mark its author cannot remove fights "one note each" and makes cleaning up harder. |
| 5 | Do party pages show the shared look too, or only the home page? | **Both.** It is one machine. Nothing a stranger picks can affect a party. |

## Sources

- [Adrienne Law on making something digital feel physical](https://www.itsnicethat.com/articles/nicer-tuesdays-november-2019-adrienne-law-ustwo-games-digital-121219), It's Nice That, 2019
- [Technical Art in Assemble with Care](https://ustwogames.co.uk/news/technical-art-in-assemble-with-care/), ustwo games, 2020
