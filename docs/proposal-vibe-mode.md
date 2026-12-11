# Proposal: "Make something" mode

**Status: PROPOSAL, not built. Design first; nothing here is built until it is approved.**

Working name in this file: **make mode** (the handoff note calls it "vibe coding" mode).

## 1. The idea in one paragraph

An organizer can switch a party from "buy each other something small" to **"make each other something small"**.
Names are drawn the same way, with the same capsule machine. Each person then builds a little thing for the
person they drew (a tiny site, a toy, a tool) and pastes a link to it before a **reveal date** the organizer
sets. On that date every link becomes a wrapped gift in a silly shape, and its owner unwraps it. A cozy room
with a fireplace, a rocking chair and a tree holds all the gifts of that party, each with a name tag.

## 2. Decisions already made

| Decision | Made by | Date |
|---|---|---|
| The room belongs to one party. It is not public. | You | 2026-12-10 |
| A gift's tag does not say who made it, unless the organizer turns on "show who made it". | You | 2026-12-10 |
| "Show who made it" works as section 3 describes: the organizer's switch, off to start, and only after the reveal date. Agreed, since people can guess the maker anyway. | You | 2026-12-10 |
| The first group to use it is your coworkers. After that it is shared publicly, so anyone can run one. | You | 2026-12-10 |
| Free services only. Nothing here may need a paid plan, for you or for anyone who runs their own copy. | You | 2026-12-10 |
| The reveal must work from personal links alone, without email. | You (handoff note) | earlier |
| Email needs your own sending domain and a confirm step before it is used for more than it is today. | You (handoff note) | earlier |
| Phones: Android only for buzz. iPhone gets none. | You | 2026-12-10 |

## 3. What it must never do

- **Never show a match to anyone but its owner.** Who makes for whom stays secret, including in the room,
  unless the organizer has switched on "show who made it", and then only after the reveal date.
  This switch is the one planned exception to the site's standing rule that a match is only ever shown to its
  owner: a tag reading "For Ben, from Ana" tells the whole party that Ana drew Ben. It is here because you asked
  for it, it is off unless the organizer turns it on, it cannot take effect before the reveal date, and the
  organizer is told in plain words what it shows before they confirm. A capsule party (today's mode) never has it.
- **Never open a gift early.** The server decides when the date has come, not the clock on a phone.
- **Never become a place that hosts things.** A gift is a link and a few words. No files, no uploads.
- **Never fetch a gift link from the server**, for a preview or anything else. People's links are only ever
  opened by people, in their own browser.
- **Never require an account or an email.**

## 4. How a party runs

| Stage | Organizer | Everyone | The machine and the room |
|---|---|---|---|
| Set up | Starts a party, switches on make mode, picks a reveal date and time | | Wording across the page changes to making |
| Sign-ups | Shares the invite | Join with a name, an optional hint, an optional email | A capsule each, as today |
| Draw | Draws the names | Drop a token, crank, open the capsule: "You are making something for Ben" | As today |
| Making | Sees how many gifts are in (a count, never who drew whom) | Paste a link, give it a short name, pick a wrap. Can change it until the reveal | The room opens. Each gift appears under the tree when it is pasted, wrapped, tagged "For Ben". Nobody can open anything |
| Reveal | Can announce it | Open the page from their personal link. Their gift glows. They unwrap it | The room is the main view |
| After | | Can open each other's unwrapped gifts (see question 2) | Stays until the party deletes itself, 60 days after its last change |

## 5. The parts

### The switch and the date

- The switch is in the organizer's desk, and can be flipped only while sign-ups are open. After the draw the
  mode is fixed, because the capsule already told people what kind of exchange it is.
- The date is a real moment in time. The organizer picks a day and a time in their own time zone; each person
  sees it in theirs ("24 Dec, 8:00 PM your time").
- It must be at least a day away and no more than 45 days after the draw. A party deletes itself 60 days after
  its last change, so a longer wait could outlive the party.
- The organizer can move the date later at any time, and earlier only if every gift is in.

### Pasting a gift

| Field | Rule |
|---|---|
| Link | Required. `https://` only, up to 300 characters. Shown with its site name in view, so nobody clicks blind |
| Name of the gift | Optional, up to 40 characters, plain text |
| A line for them | Optional, up to 140 characters, plain text |
| Wrap | One of about six silly shapes (a sock, a fish, a very long tube, a pyramid, a lumpy ball, a box with ears) and a paper color. A random one is picked if they do not choose |

The person pasting is told, right there, who will be able to open it and when.

### Who sees what

| | Before the reveal date | After it |
|---|---|---|
| The maker | Their own link and wrap, and who it is for | The same |
| The person it is for | A wrapped gift with their name on it. Not the link, the name of the gift, or the maker | The link, the name and the line. The maker only if the organizer switched that on |
| Others in the party | A wrapped gift tagged "For Ben" | The same, and the link once Ben has unwrapped it (question 2). The maker only if switched on |
| The organizer | The same as others, plus how many gifts are in. Who is still missing only once all the others are in (question 4) | The same |
| A stranger with the invite link | Names only, as today. Nothing about gifts | The same |

The server sends a link only to people who are allowed to see it at that moment. It is never in the page
waiting to be uncovered.

### The gift reveal

1. On the date the room is the first thing on the page. Your gift glows and its tag sways.
2. Tap it: it comes to the middle of the screen, wrapped, in its silly shape.
3. Pull the ribbon, then tear the paper: three tugs, with a small buzz each on Android. "Open it for me" is
   always there, and so is skipping.
4. The paper falls away to a card: the gift's name, the line written for you, and one big button that says
   where it goes and opens it in a new tab.
5. Closing the card puts the unwrapped gift back under the tree, lid off.

### The room

- One room per party. Fireplace, rocking chair, tree, rug, a window. Gifts sit under the tree and along the
  hearth.
- The camera stays where it is. Leaning the phone, or dragging, shifts the view a little, like looking through
  a window.
- Small things answer a tap: the chair rocks, the fire pops, a bauble swings. These are for play and tell
  nobody anything.
- Every gift is also a real button on the page, in a plain list under the room. The list is the thing that
  must work; the room is the lovely way to look at it.

## 6. Email

Email is a reminder and nothing more. Everything works without it.

| Message | When | Needs |
|---|---|---|
| "Names are drawn. You are making for Ben. Reveal is on 24 Dec" with the personal link | At the draw | Exists today; only the words change |
| "Your gift for Ben is not in yet" | A few days before the date, only to people with nothing pasted | Your own sending domain, a confirm step, and a daily job |
| "The gifts are ready" with the personal link | On the date | The same |

- **Confirm step:** when someone adds an email they get one message with a link. Until they press it, the
  address gets nothing else.
- **Your domain:** the reminders should come from an address at a domain you own, with the records the mail
  service asks for. That setup is yours to do; I can write out the steps.
- **The daily job** is the only new moving part on the server. It would run once a day and look at parties with
  a date coming up.

## 7. Edge cases

| Situation | What happens |
|---|---|
| Someone has not pasted anything by the date | Their person gets a wrapped box that opens to a slip: "Yours is still being made." When the link arrives, the gift replaces the slip and glows |
| A link is pasted, or fixed, after the date | Allowed. The gift shows a small "updated" mark |
| The link is dead or wrong | The person it is for sees "Tell the organizer if this does not open." The organizer can ask the maker; they never see who made what unless makers are shown |
| Someone pastes something they should not | The organizer can remove a gift (it becomes the "still being made" slip). Links only ever show to people in the party |
| The organizer wants to undo the draw | Allowed until the first gift is pasted. After that it is refused, with the reason, because gifts would be orphaned |
| Someone drops out after the draw | As today, they cannot leave. The organizer can paste a stand-in gift for their person from the desk |
| The page is open across the reveal moment | A countdown reaches zero and the page asks the server again. The server is the judge |
| A phone's clock is wrong | No effect. Only the server's time counts |
| The organizer moves the date | Everyone sees the new date on their next refresh. Confirmed emails get one note |
| "Show who made it" is switched on after the reveal | Tags gain "from Ana" for everyone in the party on their next refresh. It can be switched off again; it cannot be un-seen |
| The party deletes itself | Links and the room go with it, 60 days after the last change. The page says the date this will happen |
| 40 people | The room shows every gift, smaller and stacked; the list below is unchanged |
| No WebGL, reduced motion, keyboard or screen reader | The list is the whole experience: each gift is a button, unwrapping is one press, the card reads out |
| Chinese and English | Every string in both. Dates in the reader's own format |
| Someone opens the room without their key | They see the sign-in state as today, and no gifts |

## 8. What is stored

| New | Where | Who can read it |
|---|---|---|
| Mode, reveal moment, "show who made it" | On the party | Anyone who can see the party |
| Per person: link, gift name, line, wrap, when it was pasted, whether it was unwrapped | On the party | By the table in part 5 |
| Whether an email is confirmed | On the person | Only that person |

Nothing else. No link is ever fetched, checked or previewed by the server.

## 9. Models

The room and the gifts are new models, made the same way as the rebuilt machine: built in Blender, reviewed,
and shrunk for phones. The look comes from the reference pictures in `reference/` (the pastel room and the toy
kitchen): thick, rounded, matte, warm light, nothing sharp.

- Room shell with window, fireplace with a flame that is a moving picture (not thousands of particles),
  rocking chair, tree with baubles, rug.
- Six wrapped shapes, a ribbon, a tag, and each shape's unwrapped state.
- Lighting is painted into the textures ahead of time, so phones do not have to compute shadows.
- The room loads only when someone opens it. It is never part of the first page.

## 10. A first slice

| Slice | What people get | Needs |
|---|---|---|
| 1 | The switch, the date, pasting a link, and a flat reveal on the date from the personal link | No new models, no email changes |
| 2 | Wrapped silly shapes and the unwrapping | Gift models |
| 3 | The room | Room models |
| 4 | Reminders | Your domain, the confirm step, the daily job |

Slice 1 alone is a complete exchange. Each later slice makes it nicer without changing how it works.

## 11. Questions only you can answer

| # | Question | My recommendation |
|---|---|---|
| 1 | **When is your coworkers' reveal?** (Who is answered: coworkers first, then public.) Their date decides how many slices must be live by then. Christmas is two weeks away. | If it is this Christmas: slices 1 and 2 only, the room after. |
| 2 | After Ben unwraps his gift, can the others in the party open it too? | **Yes, with the maker told so when pasting.** A room where you may touch only one gift is a sad room. |
| 3 | When makers are shown, does that also tell Ben who made his before everyone else sees? | **No, everyone at once.** Simpler, and it is the organizer's call either way. |
| 4 | May the organizer see which people have not pasted a gift yet? | **A count only until everything is in, then names of who is missing.** Names of who has pasted, shown next to gifts that land in the room tagged "For Ben" one by one, would let the organizer pair the first maker with the first tagged gift. The other safe choice is names from the start, with tagged gifts held back until all are in. |
| 5 | Should the capsule reveal (who you make for) change at all in make mode? | **No.** Same machine, new words. |
