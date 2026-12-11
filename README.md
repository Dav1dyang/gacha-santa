# Gacha Santa

A free Secret Santa generator with a 3D capsule machine. Friends drop their names in, the organizer draws, and each person drops in a token, turns the crank and cracks open a capsule with one name inside.

**Live:** https://gacha-santa.vercel.app (English) and https://gacha-santa.vercel.app/zh-tw (繁體中文)

![Gacha Santa](site/assets/og.png)

- No accounts, no app, no email needed. A party is a link.
- Works for a group chat spread across cities and for a room full of people (the organizer can show a QR code).
- English and Traditional Chinese, switchable in place. Adding a language is two small files.
- Phone extras: tilt to roll the capsules, shake or twist to turn the crank, and on Android a small buzz for every button, machine part and outcome.
- One static page, one serverless function, one JSON file per party. No framework, no database server.

## How a party works

1. **Start a party.** Type a party name and your name. You get an address like `gacha-santa.vercel.app/cozy-otter-mochi-42`.
2. **Share the invite.** Paste the link in the group chat, or open "Show a QR code to scan" on the organizer desk.
3. **Friends join.** Each types a name and an optional gift hint. A capsule lands in the machine for each person.
4. **Draw.** When everyone is in (3 to 40 people), an organizer presses "Draw the names". Joining closes.
5. **Reveal.** Each person opens the same link, drops their token in the slot, turns the crank and opens their capsule. Only they see the name inside.

Organizer extras, all on the organizer desk: budget and exchange day, co-organizers, removing someone before the draw, a new personal link for someone who is locked out, undoing the draw, and deleting the party (creator only).

## Privacy and security

| What | How it is protected |
|---|---|
| The party address (`adjective-noun-noun-NN`) | About 45 million combinations. It only lets someone see the list of names and join **before** the draw. It never reveals a match. |
| Who you are | A long random key made when you join, kept in your browser and in your personal link (`...#k=...`). The server stores only its SHA-256 hash. The key sits after the `#`, so browsers do not send it in requests or referrers. |
| Your parties | The home page lists the parties this browser has joined, with a way back to each. The list is made from the keys already in the browser and is kept nowhere else. "Forget in this browser" removes a party's key from the browser. After that, only your personal link opens it. |
| One browser, one person | A browser remembers one person for each party, and anyone who opens the party in that browser sees that person's page. On a shared computer, use "Forget in this browser" when you are done, or a private window. Opening a personal link makes the browser that person instead, in place of whoever it remembered for that party. If the server refuses the link's key, the page shows nobody and the browser lets go of that key. A page that is already open stays who it was until it is loaded again, with one exception: forgetting a party closes it in every tab. A page never removes or changes a saved key other than the one it is using. |
| Who drew whom | Sent only to the person it belongs to, after their key checks out. Organizers see who has opened their capsule, not what was inside. |
| The one exception | An organizer can make a new personal link for someone who is locked out. Whoever opens that link sees that person's match, and the old link stops working. The page says so at the moment it happens. |
| Stored data | Party name, optional budget and date, names, optional gift hints. For the machine itself: the lines of the notes on its board, and two short words and two times for its look (both described below). No tracking, no ads, no analytics. |
| Language | Visitors in Taiwan, and anyone whose browser asks for Traditional Chinese first, get the Traditional Chinese page first (the hosting network reports the country and the browser sends its language list; neither is stored). If you switch language by hand, that choice is kept in your browser and in one small cookie, `gs-lang`, holding only the language code. |
| Retention | Every change renews a 60 day expiry, so a party deletes itself 60 days after its last change. The creator can delete it at any time. |
| Search engines | Party pages send `noindex` and are not in the sitemap. |
| Abuse | Creating, joining and guessing addresses are rate limited per network (best effort, in memory). A strict Content-Security-Policy allows only this site's own scripts. Everything people type is written to the page as text, never as markup. |
| Behind the machine's door | The machine has one anonymous sheet of notes and two settings that everybody shares, its lamp color and its button cap (see [docs/interaction.md](docs/interaction.md), which has spoilers). A note is a few lines and nothing else: no name, no party, no address. A setting is one of five fixed values. Both are small on purpose, rate limited, and the site's owner can wipe, reset, pin or switch them off. |
| The machine's look | The server keeps two settings that are the same for every visitor: the color of the machine's lamp and the cap on its coin return button (see [docs/proposal-key-and-pen.md](docs/proposal-key-and-pen.md), which has spoilers). Each is one word from a short fixed list, so nothing typed or uploaded is ever stored. What is stored for the machine is those two words and two times (the last change, and the moment the site's allowance of changes is full again), plus a yes or no while the owner has pinned them. No address, no device details, nothing about who chose. Changes are rate limited, and the whole site takes at most 520 of them from visitors in any 30 days, which keeps them to about half of the free plan's storage writes. Both settings go back to the defaults 60 days after the last change, and the site's owner can reset them, pin them or switch them off with the board. |

The draw is one random cycle (shuffle everyone, each person gives to the next), so nobody draws themselves and no two people draw each other.

## Run it locally

Needs Node 22.

```bash
npm install
npm run dev     # http://localhost:4173, parties kept in memory
npm test        # plays a whole party against the API
```

A full browser test (an organizer on a desktop, a friend on a phone, a friend with a Chinese-language browser) lives in `tests/e2e.cjs`:

```bash
npm i --no-save playwright && npx playwright install chromium
npm run dev                 # in one terminal
node tests/e2e.cjs          # in another
```

## Deploy your own

1. Fork this repository and import it in [Vercel](https://vercel.com/new). The build settings come from `vercel.json`.
2. In the project's **Storage** tab, create a **Blob** store with **private** access and connect it to the project. That adds `BLOB_READ_WRITE_TOKEN` for you.
3. Set your address in `site.config.json` (`url`), commit, and deploy.

| Environment variable | Needed | What it does |
|---|---|---|
| `BLOB_READ_WRITE_TOKEN` | yes | Added by the connected Blob store. Parties are stored as `parties/<address>.json`. |
| `SELFTEST_KEY` | no | Any secret string. `GET /api/santa?selftest=<key>` then plays a whole party against real storage and cleans up after itself. |
| `WALL_KEY` | recommended | Any secret string. Lets you wipe the public note board or take one note down (`{"action":"wall-clean","key":"..."}`), and reset or pin the machine's look (`look-reset`, `look-pin`). Without it nobody can, including you. |
| `WALL_OFF` | no | Set to `1` to close the note board: nothing is shown and nothing can be written. The machine's look then reads as its defaults and visitors cannot change it. Your own `look-reset` and `look-pin` still work while it is closed. |
| `RESEND_API_KEY`, `EMAIL_FROM` | no | Turns on an optional email field. When names are drawn, each person who left an address is emailed their personal link through [Resend](https://resend.com). Off on the public site: on an open site it would let strangers send mail from your domain, so only switch it on for a deployment you keep to yourself, and add email to the "What do you store?" answer. |

**Using your own domain:** add it in Vercel, then change `url` in `site.config.json`. Canonical links, the sitemap, social cards and `hreflang` all follow from that one line.

## Add a language

1. Copy `site/i18n/en.json` to `site/i18n/<code>.json` and translate the values. Keep the keys and the `{placeholders}`. A value like `"{n} capsule|{n} capsules"` holds a singular and a plural form.
2. Add an entry to `site/i18n/languages.json` (code, address path, `htmlLang`, button label, and an optional web font).

The build writes a full page for that language at its path, adds it to the sitemap and the `hreflang` links, and the language button appears by itself. The build fails if a translation is missing a string.

Which language someone sees first: one named in the address, then one they chose by hand before, then one the server picked, then their browser's language, then English. The server's rules live in `vercel.json`: visitors in Taiwan are sent `/zh-tw`, and so is a browser whose first language is Traditional Chinese (`zh-TW`, `zh-HK`, `zh-MO` or `zh-Hant`). To send another country or browser language to another language, copy those rules with that country's code or language pattern and that language's path and code.

## How it is put together

```
api/santa.js          the one serverless function: every action is a POST { action, ... }
lib/store.js          one private JSON blob per party, with compare-and-swap writes, remembered for one poll tick so people watching a party share one storage read
lib/words.js          friendly party addresses
site/index.html       page template ({{t:key}} is filled per language at build time)
site/app.js           party logic: who is in, what state the party is in, what each person can do
site/play.js          token, tilt, shake, haptics and the reveal sequence
site/toy3d.js         the 3D machine, capsule physics and the capsule that rolls loose over the page (three.js)
site/sound.js         every sound effect, synthesized in the browser (no audio files)
site/egg.js           the hidden part (spoilers in docs/interaction.md)
site/qr.js            QR code for in-person invites, loaded on demand
site/i18n/            wording, one JSON file per language
site/assets/          poster, social cards, icons (re-render with tools/render-assets.cjs) and models.glb
tools/blender/        the 3D models, as Blender scripts; tools/pack-models.mjs shrinks them into models.glb
build.mjs             writes public/: per-language pages, bundles, sitemap, robots.txt
dev.mjs               local server with the same headers and address rules as vercel.json
tests/                API test (npm test), browser test and sound level test
docs/interaction.md   every state of the machine, what each part does, and the edge cases
docs/models.md        how the 3D models are made, the rules they follow and their size budget
```

- **Front end:** plain HTML, CSS and JavaScript. [three.js](https://threejs.org) r187 for the machine, bundled with [esbuild](https://esbuild.github.io) and loaded after the page has painted. Its shapes are modelled in Blender and arrive in one small file ([docs/models.md](docs/models.md)). A still picture stands in until then, and on devices without WebGL.
- **Back end:** one Node 22 function on Vercel and [Vercel Blob](https://vercel.com/docs/vercel-blob). Two people joining at the same moment cannot overwrite each other: writes are conditional on the file's ETag and retried.
- **Accessibility:** the whole flow works from the keyboard, the token and the reveal are ordinary buttons, reduced-motion settings skip the animation, and both light and dark themes are designed.

## Credits

Built by [David Yang](https://github.com/Dav1dyang) with Claude. Uses three.js (MIT) and qrcode-generator (MIT). Fonts: Fredoka, Nunito and Chiron GoRound TC (SIL Open Font License) from Google Fonts.

## License

[MIT](LICENSE). Use it, change it, run your own.
