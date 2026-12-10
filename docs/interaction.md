# How the machine behaves

Every state the capsule machine can be in, what each part does in that state, and what happens when things
go sideways. `site/play.js` decides what happens when, `site/toy3d.js` draws and simulates, `site/sound.js`
makes the noises, `site/egg.js` is the hidden part.

Spoiler warning: the last third of this page describes things the site itself never mentions.

## 1. The machine's states

One machine, one state at a time. The state is the answer to "what would a real machine do if I touched it now?"

| State | When | Lamp | Handle | Coin slot | Leaves by |
|---|---|---|---|---|---|
| **Free** | Home page, before the draw, after your reveal | Off | Turns freely, ratchets, stirs the capsules | Blinks when tapped | Names get drawn and you have not opened yours |
| **Locked** | Names are drawn and your token is still in your hand | Red, pulsing | Gives about 20 degrees, stiffens, hits a stop, springs back | Lips breathe, ring glows | Token goes in |
| **Open** | Token is in | Green | Two full turns drop the capsule | Dark | Capsule drops, or the token is handed back |
| **Dropping** | Two turns done | Green | Still | Dark | Your own capsule slides to the hole in the window floor and drops through, rattles down inside, rolls out pushing the clear door open, and stops in the doorway (about a second and a half) |
| **Capsule loose** | Capsule tips out of the doorway; the door swings shut behind it | Green | Still | Dark | Capsule comes to rest (2.6 s at most) |
| **Cracking** | Capsule floats to the middle of the screen | (covered) | (covered) | (covered) | Three taps or clicks, a good shake, or "Open it for me". It never opens by itself |
| **Revealed** | Capsule is open | (covered) | (covered) | (covered) | "Got it, my lips are sealed" or Escape |
| **Turned around** | Dragged sideways past a fifth of a turn | As before | Out of reach | Out of reach | Dragged back, or the "Back to the front" button |
| **Being written on** | Marker in hand, board close up | As before | Out of reach | Out of reach | "Done" |

Rules that hold across all of them:

- **One thing at a time.** While a reveal is running nothing else can start: tokens, the stray token and the marker all wait or bounce off.
- **A token in the machine pins it.** From "Open" until the capsule is out, the machine cannot be turned around.
- **The reveal always faces front.** If the machine is turned around when a token is used, it turns back first.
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
| Coin return (mint button) | Tap | Presses in. With a token in and the handle not yet turned: token comes back out | Spring | `tap` |
| Window | Tap | Capsules under the finger jump, the rest shiver, machine rocks a hair | Fingernail on glass | `glass` |
| Body | Tap | Machine rocks on its feet, capsules jostle | Knuckles on hollow plastic | `knock` |
| Body or window | Drag sideways | The whole machine turns with the finger | Low drag, two feet landing | `turn` |
| Capsule door | Tap | Swings open and claps shut | Flap, clap | `tap` |
| Santa hat | Tap | Wobbles | Jingle bell | `tap` |
| Lock button on the cap | Tap | Twists | Latch | `tap` |
| Lamp (free state) | Tap | Blinks amber three times | Two beeps | `tap` |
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

**One row under the machine.** The tilt button and, for those who have one, the marker button share a single row and never touch. With a marker in hand the tilt button shrinks to one line and sits beside it, and its "Tilt is on" message appears as a passing note (at the top of the screen on a phone, where it covers nothing you need to touch; at the bottom on a computer), so nothing under the machine moves. Without a marker the message replaces the button, then folds away smoothly.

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

None of this is mentioned anywhere on the site.

### What is there

1. **The back of the machine is a note board.** Drag the machine sideways and it turns around. On its back is a
   cream board held by four screws. Whatever people have drawn on it is there for everyone, on every page of the
   site. Older notes fade, like marker on something that gets wiped down now and then.
2. **A stray token.** On a phone with tilt on, three hard shakes inside about three seconds make the coin return
   cough up a mint token with a star on it. It is a real thing on the page: it falls, rolls the way the phone
   leans, hops when the phone is shaken, and bounces off cards, names and buttons.
3. **A marker.** Catch the token (tap it, or carry it to the machine) and it buys a plum capsule with a star.
   Inside is a paint marker. The marker stays with that phone.
4. **One note each.** With the marker, the board comes up close and you draw with a finger: four colors, undo,
   erase, and a marker that slowly runs out of ink.

### The path, step by step

| Step | You do | The site does |
|---|---|---|
| 1 | Shake hard, three times | Coin return presses in, a mint token pops out and tumbles onto the page |
| 2 | Chase it: lean the phone, shake, or grab and throw it | Token rolls, bounces (a "ting" each time), comes to rest on things |
| 3 | Tap it, or drop it on the machine | It flies into the slot; the machine turns its own handle |
| 4 | Tap the star capsule three times (or shake) | It opens to the marker: "You found the marker" |
| 5 | "Write on the back", or "Maybe later" | Machine turns around and comes close; tools appear under it |
| 6 | Draw | Lines appear on the board; the marker squeaks; the ink meter goes down |
| 7 | "Done" | Machine steps back so you can see it; the note is sent; "Your note is on the back, for whoever finds it." |
| Later | "Write on the back" button under the machine | Same board, your note can be changed or erased |

### Its rules and edge cases

| Situation | What happens |
|---|---|
| Desktop, or tilt never turned on | No token, ever. The board can still be read by turning the machine around. |
| Ordinary shaking | Only rattles the capsules. It takes three jolts of roughly twice that force. |
| Shaking during your own reveal | Counts toward the crank or the crack, never toward the token. |
| Already have the marker | Shaking gives no second token. |
| Token ignored | It stays where it rolled until the page is reloaded. It sleeps when still, so it costs nothing. |
| Token tapped while a reveal is running, or the machine is turned around | It hops out of your fingers. Try again after. |
| Your own token still waiting (handle locked) | The stray token works anyway; afterward the machine is locked for your token again. |
| Page changes under the token (someone joins, a card grows) | It re-checks what is around it a few times a second and settles again. |
| Phone turned upside down | The token rolls up the page and stops at the top edge. |
| Reduced motion | Tilt is off, so the token never appears. |
| Page scrolls while writing | Touches on the board draw instead of scrolling. Scroll from anywhere outside the machine. |
| Marker runs dry mid-line | The line ends there, a dry squeak, and a hint: undo a line to get ink back. |
| Too many lines | 40 lines per note; the 41st is refused the same way. |
| "Done" with no connection | The note is kept on the phone, a message says so, and it is sent again on the next "Done" or the next visit. |
| Board is full | It keeps the newest 60 notes. The oldest gives way. |
| Somebody draws something they should not | See "For the site's owner" below. |
| Private browsing, storage blocked | The marker and the note last until the page is closed. |
| Two people write at the same moment | Both are kept: writes are conditional and retried, the same way sign-ups are. |
| Language switch | The token's label, the tools and the card change in place. |

### What is stored, and who can see it

- A note is its lines only: a color and a list of points per line. No name, no party, no address, no device details.
- With each note the server keeps when it was made and a SHA-256 fingerprint of a random secret. The secret
  stays in the phone that made the note, so only that phone can change or erase it.
- The board is public by design: anyone who turns the machine around sees it, on any page. It has nothing to
  do with any party and cannot leak who drew whom.
- The whole board deletes itself 60 days after the last change to it.

### For the site's owner

It is an open drawing board on the public internet. The limits are deliberate: drawings only (no typing, no
links, no pictures), a small amount of ink, one note per phone, 60 notes at most, and a per-network rate limit.
That keeps the damage small. It does not make it impossible for someone to draw something crude.

| Tool | How |
|---|---|
| Wipe the whole board | `curl -X POST https://<site>/api/santa -H 'content-type: application/json' -d '{"action":"wall-clean","key":"<WALL_KEY>"}'` |
| Take one note down | Same, with `"id":"<note id>"`. Ids are listed by `GET /api/santa?wall=1`. |
| Close the board | Set `WALL_OFF=1`. Nothing is shown and nothing can be written; existing notes are kept for when it reopens. |

`WALL_KEY` must be set for the first two to work. Without it nobody can wipe the board, including you.
