# How the machine behaves

Every state the capsule machine can be in, what each part does in that state, and what happens when things
go sideways. `site/play.js` decides what happens when, `site/toy3d.js` draws and simulates, `site/sound.js`
makes the noises, `site/egg.js` is the hidden part.

Spoiler warning: the last third of this page describes things the site itself never mentions.

## 1. The machine's states

One machine, one state at a time. The state is the answer to "what would a real machine do if I touched it now?"

| State | When | Lamp | Handle | Coin slot | Leaves by |
|---|---|---|---|---|---|
| **Free** | Home page, before the draw, after your reveal | Off, or resting at the color everybody shares (part 5) | Turns freely, ratchets, stirs the capsules | Blinks when tapped | Names get drawn and you have not opened yours |
| **Locked** | Names are drawn and your token is still in your hand | Red, pulsing | Gives about 20 degrees, stiffens, hits a stop, springs back | Lips breathe, ring glows | Token goes in |
| **Open** | Token is in | Green | Two full turns drop the capsule | Dark | Capsule drops, or the token is handed back |
| **Dropping** | Two turns done | Green | Still | Dark | Your own capsule slides to the hole in the window floor and drops through, rattles down inside, rolls out pushing the clear door open, and stops in the doorway (about a second and a half) |
| **Capsule loose** | Capsule tips out of the doorway; the door swings shut behind it | Green | Still | Dark | Capsule comes to rest (2.6 s at most) |
| **Cracking** | Capsule floats to the middle of the screen | (covered) | (covered) | (covered) | Three taps or clicks, a good shake, or "Open it for me". It never opens by itself |
| **Revealed** | Capsule is open | (covered) | (covered) | (covered) | "Got it, my lips are sealed" or Escape |
| **Turned around, door shut** | Dragged sideways past a fifth of a turn | As before | Out of reach | Out of reach | Dragged back, or the "Back to the front" button. With a key: a tap on the keyhole |
| **Key in the lock** | A key holder tapped the keyhole | As before | Out of reach | Out of reach | Tapping or turning the key (the door opens), or turning the machine away (the key comes out) |
| **Door open** | The key was turned, or "Open the back" was pressed | As before | Out of reach (the gears turn it) | Out of reach | "Close it up", a sideways swipe across the bay, or anything that needs the front |
| **Part in hand** | A plug or a spare cap is lifted in the open bay | Dark while its plug is out | Out of reach | Out of reach | Seating it, or letting go (it goes back where it was) |
| **Writing inside** | "Write" with the door open | As before | Out of reach | Out of reach | "Done" |

Rules that hold across all of them:

- **One thing at a time.** While a reveal is running nothing else can start: tokens, the stray token and the key all wait or bounce off.
- **A token in the machine pins it.** From "Open" until the capsule is out, the machine cannot be turned around.
- **The reveal always faces front.** If the machine is turned around when a token is used, it turns back first. If the door is open, whatever is in a hand goes home, the door swings shut and latches, the machine turns to the front, and then the reveal begins.
- **Opening the capsule is always yours to do.** On a phone and on a computer alike, the capsule waits. With a mouse, or after "Turn it for me", the machine turns its own handle and then still waits for your taps. Only "Open it for me" and "Skip the suspense" open it, and only because you asked.
- **The machine holds one capsule for each person who has not opened theirs.** When you open yours it is gone from the window for good, and when a friend opens theirs you see it slip down the hole on your screen too. If the organizer undoes the draw, every capsule comes back.
- **Nothing is revealed until the capsule opens.** The name is only put on the page at that moment, and the server only marks the capsule as opened then.

## 2. Every part, and what it answers with

| Part | Touch | What you see | What you hear | Phone buzz |
|---|---|---|---|---|
| Handle, free or open | Drag round | Turns with the finger; capsules get stirred every eighth of a turn | Ratchet tick per tooth | `tick` per tooth |
| Handle, free or open | Tap | Flicks half a turn and eases to a stop; quick taps add up. Four taps drop the capsule | Ratchet ticks | `tick` per tooth |
| Handle, locked | Drag | Gives a little, stiffens, stops; machine rocks; hint appears; your token wiggles | Two dull thuds | `no` |
| Coin slot | Tap | Lamp blinks; if your token is waiting, it goes in | Click | `tap` |
| Token (yours, gold) | Tap, or drag onto the machine | Flies to the slot edge-on, slips in, lamp turns green | Whoosh, then a coin ring and rattle | `coin` |
| Coin return (mint button) | Tap | Presses in. With a token in and the handle not yet turned: token comes back out. It answers a touch a little way round it too: it is a very small button | A click to suit the cap it wears: spring (dome), ting (star), flick (heart), click (square), knock (arcade dish) | `tap` |
| Window | Tap | Capsules under the finger jump, the rest shiver, machine rocks a hair | Fingernail on glass | `glass` |
| Display card, inside the glass | Tap | It slides up the glass and out under the lid, and the next of the three cards comes down. Only on this screen: everybody starts from the first card, and nothing is kept or sent. A sideways drag that begins on it still turns the machine | Soft whoosh | `tap` |
| Body | Tap | Machine rocks on its feet, capsules jostle | Knuckles on hollow plastic | `knock` |
| Body or window | Drag sideways | The whole machine turns with the finger | Low drag, two feet landing | `turn` |
| Capsule door | Tap | Swings open and claps shut | Flap, clap | `tap` |
| Santa hat | Tap | Wobbles | Jingle bell | `tap` |
| Lock button on the cap | Tap | Twists | Latch | `tap` |
| Lamp (free state) | Tap | Blinks three times, in the color it rests at (amber when it rests dark) | Two beeps | `tap` |
| Keyhole on the back, no key | Tap | The door rattles on its hinges: "Locked. Somebody has the key." | Two dull thuds | `no` |
| Keyhole on the back, with a key | Tap | The key slides into the lock | Click | `tick` |
| Key in the lock | Tap, or drag round | Turns a quarter, stiffer as it goes, and gives: the latch is thrown, the door swings right round and lies open | Latch, knock, flap | `thud` |
| Lamp's plug (door open) | Drag to a socket, or tap a socket | Lifts out (the lamp goes dark), trails its wire, leans in near a socket and seats: that socket lights and so does the lamp on the front | A small pluck out, click in, chime when it is saved | `tick`, `tap` |
| A cap on the rack (door open) | Drag to the switch, or tap it | Swaps with the cap on the switch; the small picture of the front button changes | Tap, click, chime when it is saved | `tap` |
| Cap on the switch | Tap | Presses in | Spring | `tap` |
| Gears | Drag round, or tap | The train turns, and the handle on the front with it; locked, they rattle | Ratchet ticks, or two dull thuds | `tick`, or `no` |
| Coin in its chute | Tap | Hops and falls back | Coin ring | `coin` |
| Bell | Tap | Swings | One brass note | `coin` |
| Loose screw | Tap, or lean the phone | Slides to the low side of its dish and stops at the rim | Tick, a faint ting at the rim | `tap` |
| Open bay | Swipe sideways | Toward the door: to the paper. Away from it: closes up | Marker cap, or press | None |
| Paper inside the door (writing) | Drag | A line in marker, or a pale scratch with the key | Felt-tip squeak, or a dry scrape | `glass` with the key |
| "1 turn each" sticker | Tap | Wiggles | Flick | `tap` |
| A name in the list | Tap | That person's capsule hops | Tap | `tap` |
| Capsules knocking | (physics) | They collide | Clack, louder for harder hits | None |
| Loose capsule | (physics) | Bounces off cards, names and buttons, which dip when hit | Tap per bounce | `tick` |
| Big capsule | Tap | Rocks away from the finger and swells | Tap | `press` |
| Capsule opens | | Clear half flies off, colored half drops, paper jumps up, confetti | Pop and four rising bells | `reveal` |
| Any page button | Press | Sinks 3 px | Soft press | `tap` |

Sound is synthesized, starts only after the first tap (browsers require it), and the speaker button in the
header turns it off for good on that device.

### Phone buzz

Every buzz has a name, and the names live in one table at the top of `site/play.js`. The page and the machine
use the same ones, so a button and the handle feel like parts of the same toy.

| Name | Milliseconds | Feels like | Used for |
|---|---|---|---|
| `glass` | 5 | A fingernail | The window |
| `tick` | 6 | One tooth of a ratchet | The handle turning, a loose capsule bouncing off the page |
| `tap` | 8 | A button | Every page button, link-button and drawer; the small parts of the machine; a name in the list |
| `knock` | 10 | Knuckles | The body |
| `press` | 12 | Something giving | The big capsule being cracked |
| `turn` | 14 | A weight shifting | The machine swinging round |
| `coin` | 18 | A coin landing | The token going in |
| `thud` | 30 | A drop | A capsule landing: yours when you start or join a party, and the one you crank out |
| `yes` | 10, pause 40, 10 | A nod | It worked: copied, saved, tilt turned on, a link made, the draw undone |
| `no` | 18, pause 40, 18 | A shake of the head | The locked handle; a request that was refused; a copy that failed |
| `gone` | 24, pause 50, 12 | Letting go | Leaving, removing a person, deleting a party, forgetting one on this device |
| `out` | 20, pause 30, 20 | Something handed back | The hidden token (see the last part of this page) |
| `draw` | 12, 34, 12, 34, 12, 70, 36 | Three teeth, then a drop | The organizer draws the names |
| `reveal` | 40, pause 60, 90 | The pop | The capsule opens |

Rules:

- **Only what you just did.** A buzz answers the finger. News that arrives from the server (a friend joins, names
  are drawn, someone opens a capsule) is seen and heard, never felt. A phone buzzing with nobody touching it reads
  as a notification, and this page does not send those.
- **Never the only sign.** Everything that buzzes also shows or says something. iPhones do not let web pages
  buzz, and computers have nothing to buzz with.
- **A big buzz is never cut short by a small one.** Browsers cancel the buzz in progress when a new one starts,
  so a new buzz only replaces a playing one if it is longer.
- **Not before the first tap.** Browsers refuse it, so the page does not ask.
- **The phone decides.** There is no switch on the page. A phone on silent or Do Not Disturb, or with vibration
  off, stays still.

## 3. Phone movement

| Movement | Needs | What it does |
|---|---|---|
| Lean left or right | Tilt on | Capsules roll downhill; the machine turns to show its side, like a thing held in the hand |
| Tip back or forward | Tilt on | The machine tips to show its cap or its face |
| Shake | Tilt on | Capsules are thrown around; the machine rocks |
| Shake or twist during "Turn the crank" | Tilt on | Turns the handle |
| Shake during "crack it open" | Tilt on | Rocks and cracks the capsule |
| Lean while the big capsule floats | Tilt on | The capsule turns with the phone |

**One row under the machine.** The tilt button and, for those who have one, the key's button ("Open the back") share a single row and never touch. With a key in hand the tilt button shrinks to one line and sits beside it, and its "Tilt is on" message appears as a passing note (at the top of the screen on a phone, where it covers nothing you need to touch; at the bottom on a computer), so nothing under the machine moves. Without a marker the message replaces the button, then folds away smoothly.

**Turning tilt on.** iPhones (and recent Android browsers) only share movement after a tap and a system
question. A button under the machine shows a small phone with a ball rolling in it, "Turn on tilt", and one line
of what it is for. After the tap it says what happened ("Tilt is on. Give your phone a shake!" or "Motion is
switched off for this site. Tapping and dragging still work.") and then leaves. Tapping your token asks the same
question, so nobody has to find the button first.

## 4. Edge cases

| Situation | What happens |
|---|---|
| No WebGL, or the 3D code is still loading | A still picture of the machine stands in. The token is a button: tap it and the reveal plays with a flat capsule. Nothing hidden is offered. |
| Reduced motion is on | No tilt, no physics, no flying token. The token button goes straight to the name. |
| Sound is blocked or muted | Everything works silently. |
| Movement permission refused | The button says so once. Tap and drag do everything. |
| Phone held sideways | Tilt is ignored (the picture would be wrong); everything else works. |
| Token dragged and dropped away from the machine | It glides back to where it was. |
| Someone walks in after the token is in | "Take my token back", or the mint coin return button: the token pops out, the handle locks again, nothing was revealed. |
| Do not want to crank or tap | "Turn it for me" and "Open it for me", and "Skip the suspense" at any point. |
| Reload in the middle of a reveal | Nothing was marked as opened, so the token is waiting again. |
| Reload after the reveal | The name is on the page, with "Replay the capsule". |
| Organizer undoes the draw during someone's reveal | The reveal they are watching finishes; the page then shows that sign-ups are open again. |
| Tab in the background | Refreshing pauses. The machine stops drawing. |
| Page scrolling, typing in a field, machine off screen | The machine holds still (it competes with the keyboard and with scrolling), then carries on where it stopped. |
| Slow phone | The machine drops its drawing sharpness one step at a time instead of stuttering. |
| Window resized while a capsule is loose | It is nudged back inside the window. |
| Loose capsule never settles | After 2.6 s it floats to the middle anyway. |
| Double tap on the token | The second tap does nothing. |
| 40 people | The window shows 24 capsules, sized to fit; every person still gets a capsule of their own color at the reveal. As capsules leave, the ones that did not fit drop in from above. |
| Replay after opening | Your capsule is already out of the window, so the replay starts at the door. |
| Long names | They wrap on the slip; the type scales with the width. |
| Language switched mid-reveal | Buttons and labels change in place; the machine's printed labels repaint. |
| Dark mode | Own palette for the page; the machine keeps its colors and its floor shadow darkens. |
| Keyboard only | Token, "Turn it for me", "Open it for me" and "Got it" are ordinary buttons; Escape closes the reveal. |
| Old links (`/?p=...`) | Still open the same party. |

## 5. The hidden part

None of this is mentioned anywhere on the site. The design behind it, and the server's half, are in
`docs/proposal-key-and-pen.md`.

![From the front, round to the door, into the works, and back](img/behind-the-door.jpg)

The picture is taken from the page on a phone, by a script that works the machine the way a finger would.

### What is there

1. **The back of the machine is a service door.** Drag the machine sideways and it turns around. On its back
   is a door on two hinges, with a keyhole. Without a key it is locked: tap the keyhole and the door rattles.
   Nothing says how to get a key, and a visitor without one is sent nothing of what is behind it.
2. **A stray token.** On a phone with tilt on, three hard shakes inside about three seconds make the coin return
   cough up a mint token with a star on it. With no phone to shake, five quick presses of the coin return do
   the same. The token is a real thing on the page: it falls, rolls the way the phone leans, hops when the
   phone is shaken, and bounces off cards, names and buttons.
3. **A key ring.** Catch the token (tap it, or carry it to the machine) and it buys a plum capsule with a star.
   Inside is a key ring: a brass key and a paint marker. It stays with that phone. Somebody who found the
   marker before there was a key has the key now, and is told so once.
4. **The works.** The key opens the door, and the door swings right round and lies open. Behind it is a bay:
   five sockets and the lamp's plug, a rack of five button caps and a switch, a gear train, a coin, a bell
   and a loose screw.
5. **Two settings for everybody.** The socket the lamp's wire is plugged into is the color the lamp on the
   front rests at. The cap on the switch is the cap on the coin return button. Both are the same for every
   visitor, on the home page and on every party page. Everything else in the bay is only to play with.
6. **One note each.** Inside the door is a sheet of paper that everyone with a key shares: draw on it with the
   marker, or scratch it with the key. Four colors, undo, erase, and a marker that slowly runs out of ink.

### The path, step by step

| Step | You do | The site does |
|---|---|---|
| 1 | Shake hard three times, or press the coin return five times | Coin return presses in, a mint token pops out and tumbles onto the page |
| 2 | Chase it: lean the phone, shake, or grab and throw it | Token rolls, bounces (a "ting" each time), comes to rest on things |
| 3 | Tap it, or drop it on the machine | It flies into the slot; the machine turns its own handle |
| 4 | Tap the star capsule three times (or shake) | It opens: "You found the keys" |
| 5 | "Open the back", or "Maybe later" | Machine turns around and comes close; the key slides in, turns, the latch is thrown; the door swings open; the camera comes in on the bay; tools appear under it |
| 6 | Carry the lamp's plug to another socket, or tap the socket | The lamp is that color at once, here. The change is sent then: "The lamp is pink now, for everybody." |
| 7 | Tap another cap, or carry it to the switch | The same for the button: "The button is a star now, for everybody." |
| 8 | "Write" | The camera goes across to the paper inside the door; the pen tools appear. "Done" sends the note and comes back to the bay |
| 9 | "Close it up" | Anything in a hand goes home, the door swings shut, the key turns back and comes out, the machine turns to the front wearing the new look |
| Later | "Open the back" button under the machine | The works download then, if they have not already, and the door opens the same way |
| Later, by hand | Turn the machine round, tap the keyhole, then tap or turn the key | The same, a step at a time |

The tools under an open door are four buttons: **Lamp color**, **Button**, **Write**, **Close it up**. The
first two unfold a row of five named choices, with the one in use marked. They do exactly what carrying a
plug or a cap does, so the two settings need no pointer and no fine aim. Otherwise one row is open at a
time, to keep the tools short. With reduced motion both rows are unfolded from the start, and each button
still folds and unfolds its own row and says which it is.

### Its rules and edge cases

| Situation | What happens |
|---|---|
| No key | The keyhole rattles and says "Locked. Somebody has the key." The second model file and the notes are never fetched. |
| A key, and the door is asked for | The works (`/works.glb`, about 30 KB) are fetched once: when the capsule that holds the key opens, or, on a later visit, when the door is first asked for. If they cannot be, the door rattles: "The door is stuck. Try again in a moment." |
| A reveal is running | The keyhole and "Open the back" do nothing until it is over. |
| A reveal starts while the door is open | Whatever is in a hand goes home, the door shuts and latches, the machine turns to the front, and then the reveal begins. A machine that has scrolled off the screen is brought back into view first, because it holds still while nobody can see it. With reduced motion the door is closed the same way before the card shows. |
| "Write" pressed while the door is swinging shut | Nothing: the paper takes ink only while the door stands open. |
| The key is found, and the page is closed on the card | The key is kept from the moment the capsule opens on it, so it is still there next time. |
| "Done" pressed twice quickly | The notes are sent one at a time, so the second changes the first instead of leaving a second note. |
| The phone is held at a steady tilt with the door open | The loose screw slides to the rim and stops there. Nothing more is drawn until the tilt changes. (A party page still waiting for its own token keeps its lamp pulsing, as it does on the front.) |
| Key in the lock, machine dragged round to the front | The key comes out. |
| A plug or cap let go over nothing, or outside the picture | It goes back to where it was. Nothing is sent. A part cannot be drawn outside the bay, but which seat it is over is judged by where the finger is when it lifts, so letting go far away never seats it. |
| A finger takes hold of a part, a gear or the key, on a phone | The page does not scroll under it, whichever way the finger first moves, so a plug can be lifted straight up. A drag that starts on nothing in particular still scrolls the page up and down, as it does on the front. While a part is held, a second finger on the machine does not scroll the page either. |
| A second finger while one is carrying, turning or drawing | It is ignored, and lifting it ends nothing. One finger owns a gesture from touch to lift. A part let go over the wrong kind of place is out of the hand at once, so no other finger can carry it on while it wobbles back. |
| A key that has left the lock while a finger was on it | Letting go opens nothing. |
| The same part chosen again before the first choice has landed | Only the later one is sent, when the parts have stopped moving. The same choice pressed twice is one choice. A part sent back where it started before it has landed sends nothing. |
| A phone narrower than about 390 px | The camera comes in closer on the bay (up to 1.19 times), so that neighbouring sockets and spare caps stay at least 44 px apart at 320 px wide. A page resized while the camera is on its way in ends at the right distance for its new size. |
| The page is resized, hidden or paused with a part in the hand | The same: it goes back, nothing is sent. |
| When a setting is sent | At the moment the plug or the cap is seated. Never while it is in the hand, and never because the door closed. |
| What is shown afterwards | What the server answered. The look is not read back. |
| A second change within five seconds of anybody's, or too many tries from one network | "Give the machine a minute." It stays where it was put, on this screen only, and is sent once more when the door closes: no sooner than five seconds after it was turned away, and at once if the door has shut by the time the answer comes. If that is refused as too soon again, it goes back: "The machine was still busy. It is back the way it was." If it meets a spent allowance instead, the next row applies. The second try is never sent while the door is on its way open; a door opened again before the answer came keeps the choice until it next closes. |
| The site's allowance of changes is used up | "The machine has been changed a lot lately and is resting for an hour or two. Only you can see this change." It stays where it was put, on this screen only, until a look the page has read is next put on (one that was already waiting for the door to close counts). It is not sent again: trying would only cost more. |
| A refusal the page has no words for, or an answer that is not a look or cannot be read | "The machine did not take that. It is back the way it was." |
| Two answers come back out of order | The answer to the later change is the one shown. A refusal of an earlier choice that comes in after the same part has been chosen again changes nothing: it is not said, not kept and not tried again. An answer to a read that was asked before this page's own change was taken, or before the board was closed, is dropped. |
| The owner has pinned the look | "The machine is staying as it is for now." It goes back. |
| No connection | "Could not reach the machine. It is back the way it was." Nothing is queued: a setting that arrives late would undo somebody else's. |
| The owner has closed the board (`WALL_OFF=1`) | The door stays locked for key holders too: "The back is closed for now." The machine wears the plain look. The page learns it from the read of the look (the door waits up to four seconds for the first one), from the notes, or from a refused change or note; whichever says so first, an open door is closed up (one caught on its way open goes straight back) and nothing of this page's own is kept to send later. A note refused this way stays on the phone, and is not sent again by itself. |
| When the look is read | Once per page, after the machine has loaded; a party page asks again when its tab comes back to the front, at most once a minute. One exact address, `GET /api/santa?look=1`, with nothing added, so the network can hand everybody the same copy. |
| A new look arrives mid-reveal, or while this door is open | It waits, and is put on when the machine is idle with its door shut. A reveal never changes color half way. |
| Somebody else changed the look | A page already open shows it after its next read. The network may keep a copy for up to a day (and hand it out for up to ten minutes more while it fetches a fresh one), and is told to drop it when a change is saved. |
| Ordinary shaking | Only rattles the capsules. It takes three jolts of roughly twice that force. |
| Shaking during your own reveal | Counts toward the crank or the crack, never toward the token: jolts made while a reveal is running are not saved up for afterwards. |
| Already have the key | Neither shaking nor the coin return gives a second token. |
| Token ignored | It stays where it rolled until the page is reloaded. It sleeps when still, so it costs nothing. |
| Token tapped while a reveal is running, or the machine is turned around | It hops out of your fingers. Try again after. |
| Your own token pressed, and the machine scrolled away again while it turns to the front | It goes on turning and takes the token: a machine with a token on its way is not held still for being off screen. |
| Your own token still waiting (handle locked) | The stray token works anyway; afterward the machine is locked for your token again. With the door open, the gears are locked too, and rattle. |
| Reduced motion | Tilt is off, so shaking gives nothing; the coin return still does. The door and the camera jump instead of swinging, with a short fade across the jump. |
| Keyboard only, with a key | "Open the back", the four tools, the choices and the pen's buttons are all ordinary buttons, and focus stays on the one that was pressed. Drawing a note needs a pointer. |
| Keyboard only, no key | There is no way to find one: both ways in need a pointer or a phone to shake. The door stays a locked door. |
| Page scrolls while writing | Touches on the paper draw instead of scrolling. Scroll from anywhere outside the machine. |
| Marker runs dry mid-line | The line ends there, a dry squeak, and a hint: undo a line to get ink back. A scratch uses the same allowance. |
| Too many lines | 40 lines per note; the 41st is refused the same way. |
| "Done" with no connection | The note is kept on the phone, a message says so, and it is sent again on the next "Done" or the next visit. It is kept from the moment "Done" is pressed, so a page closed straight afterwards loses nothing. An answer that does not say the note was taken counts as not sent. Known limit: if the server took a new note and its answer was lost on the way back, the next save leaves a second copy that this phone cannot rub out (it ages off the paper like any other). |
| The paper is full | It keeps the newest 60 notes. The oldest gives way. |
| Somebody draws something they should not | See "For the site's owner" below. |
| Private browsing, storage blocked | The key and the note last until the page is closed. |
| Two people write at the same moment | Both are kept: writes are conditional and retried, the same way sign-ups are. Under very heavy traffic a write can still be turned away after six tries; the note is then kept on the phone like any other that did not get through. |
| Language switch | The token's label, the tools and the choices change in place. A prize card already on the screen keeps the language it was made in. |

### What is stored, and who can see it

- A note is its lines only: a color (or "scratch") and a list of points per line. No name, no party, no address, no device details.
- With each note the server keeps when it was made and a SHA-256 fingerprint of a random secret. The secret
  stays in the phone that made the note, so only that phone can change or erase it. That is also how an author
  rubs out their own scratch: Undo, or "Erase mine".
- The look is two words, one from each fixed list of five. Nothing about who chose them is kept.
- The key is a story, not a lock. The server does not know who holds one: anybody who sends the right request
  can read the notes or change the look. What keeps that harmless is that the server takes only those ten
  fixed values and drawings, and limits how often (the proposal, part 9).
- Everything behind the door deletes itself 60 days after the last change to it.

### For the site's owner

It is an open drawing board and two public switches on the public internet. The limits are deliberate:
drawings only (no typing, no links, no pictures), a small amount of ink, one note per phone, 60 notes at
most, ten fixed values for the look, and limits on how often either can change. That keeps the damage small.
It does not make it impossible for someone to draw something crude.

| Tool | How |
|---|---|
| Wipe every note | `{"action":"wall-clean","key":"<WALL_KEY>"}` posted to `/api/santa` |
| Take one note down | The same, with `"id":"<note id>"`. Ids are listed by `GET /api/santa?door=1`. |
| Put the lamp and the button back to plain | `{"action":"look-reset","key":"<WALL_KEY>"}` |
| Hold the look as it is | `{"action":"look-pin","key":"<WALL_KEY>","on":true}`. Every change is refused until the same with `"on":false`. |
| Close everything | Set `WALL_OFF=1`. The door stays locked, the look reads as plain and cannot be changed; notes are kept for when it reopens. |

`WALL_KEY` must be set for the first four to work. How to send them without the key ending up in the
shell's history, and what each costs, is in `docs/proposal-key-and-pen.md`, part 13.
