// Gacha Santa API. One endpoint, POST { action, ... }. Anyone can start a party; no accounts.
// Matches never leave the server except to the person they belong to.
import crypto from 'node:crypto';
import { dangerouslyDeleteByTag } from '@vercel/functions';
import { readGame, createGame, writeGame, deleteGame, Conflict, storageKind, KEEP_DAYS } from '../lib/store.js';
import { partySlug, SLUG_PATTERN } from '../lib/words.js';

const MAX_PLAYERS = 40;
const MIN_PLAYERS = 3;
const LIMITS = { name: 24, wish: 140, title: 40, budget: 24, date: 40, email: 120 };

class Fail extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
const fail = (status, code, message) => {
  throw new Fail(status, code, message);
};

// ---------- small helpers ----------
// Control characters become spaces, runs of spaces collapse, length is counted in whole characters.
function clean(v, max) {
  if (typeof v !== 'string') return '';
  const chars = Array.from(v).map((c) => (c.codePointAt(0) < 32 || c.codePointAt(0) === 127 ? ' ' : c));
  const s = chars.join('').split(' ').filter(Boolean).join(' ');
  return Array.from(s).slice(0, max).join('');
}
function cleanEmail(v) {
  const s = clean(v, LIMITS.email).toLowerCase();
  if (!s) return '';
  if (!/^[^ @]+@[^ @]+[.][^ @]{2,}$/.test(s)) fail(400, 'bad_email', 'That email address does not look right.');
  return s;
}
const ABC = 'abcdefghjkmnpqrstuvwxyz23456789';
function slug(n) {
  let s = '';
  for (let i = 0; i < n; i++) s += ABC[crypto.randomInt(ABC.length)];
  return s;
}
const newToken = () => crypto.randomBytes(18).toString('base64url');
const partyPath = (id) => (SLUG_PATTERN.test(id) ? `/${id}` : `/?p=${id}`);
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const sameSecret = (a, b) => crypto.timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)));
const emailEnabled = () => Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
const NL = String.fromCharCode(10);
const DQ = String.fromCharCode(34);
const SQ = String.fromCharCode(39);
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', [DQ]: '&quot;', [SQ]: '&#39;' };
const esc = (s) => Array.from(String(s)).map((c) => ESC[c] || c).join('');

// Party addresses are friendly word slugs. Parties made before that used short random ids, which still work.
function partyId(v) {
  if (typeof v !== 'string' || !(SLUG_PATTERN.test(v) || /^[a-z0-9]{6,16}$/.test(v))) fail(404, 'no_party', 'That party link does not look right.');
  return v;
}

// Best-effort brake on one network making lots of parties or sign-ups. It lives in memory, so it resets
// when the server instance does; it slows down scripts, it is not a wall.
const hits = new Map();
function slowDown(ctx, bucket, max, minutes) {
  if (ctx.noLimit || !ctx.ip) return;
  const key = `${bucket}:${ctx.ip}`;
  const now = Date.now();
  const recent = (hits.get(key) || []).filter((at) => now - at < minutes * 60e3);
  if (recent.length >= max) fail(429, 'slow_down', 'Too many tries from this network. Wait a few minutes.');
  recent.push(now);
  if (hits.size > 5000) hits.clear();
  hits.set(key, recent);
}
// A network that asks for address after address that does not exist is guessing. After 30 misses in ten
// minutes it has to wait. (Pages stop asking once they learn their party is gone, so real visitors never get here.)
const MISSES = 30;
function recentMisses(ip) {
  return (hits.get(`miss:${ip}`) || []).filter((at) => Date.now() - at < 10 * 60e3);
}
function noteMiss(ip) {
  if (!ip) return;
  if (hits.size > 5000) hits.clear();
  hits.set(`miss:${ip}`, [...recentMisses(ip), Date.now()]);
}

function findMe(game, pid, token) {
  if (typeof pid !== 'string' || typeof token !== 'string' || !token) return null;
  const p = game.players.find((x) => x.id === pid);
  if (!p) return null;
  const h = sha(token);
  const ok =
    crypto.timingSafeEqual(Buffer.from(h), Buffer.from(p.th)) ||
    (p.th2 ? crypto.timingSafeEqual(Buffer.from(h), Buffer.from(p.th2)) : false);
  return ok ? p : null;
}
function needMe(game, b) {
  const me = findMe(game, b.pid, b.token);
  if (!me) fail(401, 'who', 'This browser is not signed up for the party. Use your personal link.');
  return me;
}
function needHost(game, b) {
  const me = needMe(game, b);
  if (!me.host) fail(403, 'not_host', 'Only an organizer can do that.');
  return me;
}
function nameTaken(game, name, exceptId) {
  const k = name.toLocaleLowerCase();
  return game.players.some((p) => p.id !== exceptId && p.name.toLocaleLowerCase() === k);
}

// What a browser is allowed to see. No tokens, no other people's emails, no pairs.
function view(game, me) {
  const drawn = game.status === 'drawn';
  let match = null;
  if (me && drawn && game.pairs[me.id]) {
    const r = game.players.find((p) => p.id === game.pairs[me.id]);
    if (r) match = { name: r.name, wish: r.wish };
  }
  return {
    party: {
      id: game.id,
      title: game.title,
      budget: game.budget,
      date: game.date,
      status: game.status,
      drawId: game.drawId,
      min: MIN_PLAYERS,
    },
    players: game.players.map((p) => ({
      id: p.id,
      name: p.name,
      host: Boolean(p.host),
      owner: Boolean(p.owner),
      opened: drawn && p.seen === game.drawId,
    })),
    me: me
      ? {
          id: me.id,
          name: me.name,
          wish: me.wish,
          email: me.email,
          host: Boolean(me.host),
          owner: Boolean(me.owner),
          opened: drawn && me.seen === game.drawId,
        }
      : null,
    match,
    emailEnabled: emailEnabled(),
    // How many times the stored party has changed. A page sends it back when it asks again (see state).
    rev: game.rev || 0,
  };
}

async function load(id, opts) {
  const cur = await readGame(id, opts);
  if (!cur) fail(404, 'no_party', 'We could not find that party. Check the link.');
  return cur;
}

// Read, change, write back only if nobody else wrote in between. Retry on a clash.
async function mutate(id, fn) {
  for (let i = 0; i < 6; i++) {
    const cur = await load(id);
    const game = cur.data;
    const out = await fn(game);
    if (out && out.skipWrite) return { game, out };
    try {
      await writeGame(id, game, cur.etag);
      return { game, out };
    } catch (e) {
      if (e instanceof Conflict) {
        await new Promise((r) => setTimeout(r, 40 + crypto.randomInt(120)));
        continue;
      }
      throw e;
    }
  }
  fail(409, 'busy', 'Lots of people at once. Please try again.');
}

function newPlayer(b, extra) {
  const name = clean(b.name, LIMITS.name);
  if (!name) fail(400, 'need_name', 'Add your name first.');
  const token = newToken();
  return {
    token,
    player: {
      id: 'p' + slug(8),
      name,
      wish: clean(b.wish, LIMITS.wish),
      email: cleanEmail(b.email),
      th: sha(token),
      th2: '',
      host: false,
      owner: false,
      seen: '',
      joinedAt: Date.now(),
      ...extra,
    },
  };
}

function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------- email (optional, off until RESEND_API_KEY + EMAIL_FROM are set) ----------
async function sendRevealEmails(game, mail) {
  if (!emailEnabled() || mail.length === 0) return { sent: 0 };
  const details = [game.budget && `Budget: ${game.budget}`, game.date && `Exchange: ${game.date}`].filter(Boolean);
  const batch = mail.map((m) => ({
    from: process.env.EMAIL_FROM,
    to: [m.email],
    subject: `Your Secret Santa capsule is ready (${game.title})`,
    text:
      [
        `Hi ${m.name},`,
        `Names are drawn for ${game.title}. Open your personal link and turn the crank to see who you got:`,
        m.link,
        ...(details.length ? [details.join(NL)] : []),
        `This link is only for you. Keep it secret!`,
      ].join(NL + NL),
    html:
      `<div style='font-family:system-ui,sans-serif;font-size:16px;line-height:1.5;color:#1f2347'>` +
      `<p>Hi ${esc(m.name)},</p>` +
      `<p>Names are drawn for <strong>${esc(game.title)}</strong>. Open your personal link and turn the crank to see who you got.</p>` +
      `<p><a href='${esc(m.link)}' style='display:inline-block;background:#d2353f;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:700'>Open my capsule</a></p>` +
      (details.length ? `<p>${details.map(esc).join('<br>')}</p>` : '') +
      `<p style='color:#5b6088'>This link is only for you. Keep it secret!</p></div>`,
  }));
  try {
    const r = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(batch),
    });
    if (!r.ok) {
      console.error('email failed', r.status, await r.text());
      return { sent: 0, failed: mail.length };
    }
    return { sent: mail.length };
  } catch (e) {
    console.error('email failed', e);
    return { sent: 0, failed: mail.length };
  }
}

// ---------- actions ----------
const actions = {
  async create(b, ctx) {
    slowDown(ctx, 'create', 8, 10);
    const { token, player } = newPlayer(b, { host: true, owner: true });
    const game = {
      v: 2,
      id: '',
      title: clean(b.title, LIMITS.title) || 'Secret Santa',
      budget: clean(b.budget, LIMITS.budget),
      date: clean(b.date, LIMITS.date),
      status: 'open',
      drawId: null,
      drawnAt: null,
      createdAt: Date.now(),
      players: [player],
      pairs: {},
    };
    // Pick an address; in the rare case it is taken, pick again.
    for (let tries = 0; ; tries++) {
      game.id = ctx.forceId || partySlug();
      try {
        await createGame(game.id, game);
        break;
      } catch (e) {
        if (!(e instanceof Conflict) || ctx.forceId || tries >= 4) throw e;
      }
    }
    return { pid: player.id, token, ...view(game, player) };
  },

  // An open page asks this every few seconds, and says which revision it is showing (have). Then the answer
  // may come from this instance's memory of the party when that is at least as new (lib/store.js), which
  // saves a storage read. Who is asking is still worked out for every request, from the key it sends.
  async state(b) {
    const id = partyId(b.p);
    let cur = await load(id, { have: b.have });
    let me = findMe(cur.data, b.pid, b.token);
    let out = view(cur.data, me);
    // Two things are only ever said from storage, never from a remembered copy: who somebody is giving to,
    // and that a key has failed (a browser lets go of a key it is told has failed).
    if (cur.remembered && (out.match || (b.pid && !me))) {
      cur = await load(id);
      me = findMe(cur.data, b.pid, b.token);
      out = view(cur.data, me);
    }
    return { ...out, authFailed: Boolean(b.pid && !me) };
  },

  async join(b, ctx) {
    let made;
    const { game } = await mutate(partyId(b.p), (game) => {
      if (game.status !== 'open') fail(409, 'closed', 'Names are already drawn for this party.');
      if (game.players.length >= MAX_PLAYERS) fail(409, 'full', 'This party is full.');
      slowDown(ctx, 'join', 80, 10);
      made = newPlayer(b);
      if (nameTaken(game, made.player.name)) fail(409, 'name_taken', 'Someone already used that name. Add an initial?');
      game.players.push(made.player);
    });
    return { pid: made.player.id, token: made.token, ...view(game, made.player) };
  },

  async me(b) {
    let meId;
    const { game } = await mutate(partyId(b.p), (game) => {
      const me = needMe(game, b);
      meId = me.id;
      if (typeof b.name === 'string') {
        const name = clean(b.name, LIMITS.name);
        if (!name) fail(400, 'need_name', 'Your name cannot be empty.');
        if (name !== me.name) {
          if (game.status !== 'open') fail(409, 'closed', 'Names are locked once the draw happens.');
          if (nameTaken(game, name, me.id)) fail(409, 'name_taken', 'Someone already used that name.');
          me.name = name;
        }
      }
      if (typeof b.wish === 'string') me.wish = clean(b.wish, LIMITS.wish);
      if (typeof b.email === 'string') me.email = cleanEmail(b.email);
    });
    return view(game, game.players.find((p) => p.id === meId));
  },

  async leave(b) {
    const { game } = await mutate(partyId(b.p), (game) => {
      const me = needMe(game, b);
      if (me.owner) fail(400, 'owner_stays', 'The organizer who started the party cannot leave it.');
      if (game.status !== 'open') fail(409, 'closed', 'Names are drawn. Ask an organizer to undo the draw first.');
      game.players = game.players.filter((p) => p.id !== me.id);
    });
    return view(game, null);
  },

  async kick(b) {
    let meId;
    const { game } = await mutate(partyId(b.p), (game) => {
      const me = needHost(game, b);
      meId = me.id;
      const t = game.players.find((p) => p.id === b.target);
      if (!t) fail(404, 'no_player', 'That person is not in the party.');
      if (t.owner || t.id === me.id) fail(400, 'cannot', 'You cannot remove that person.');
      if (game.status !== 'open') fail(409, 'closed', 'Undo the draw before removing someone.');
      game.players = game.players.filter((p) => p.id !== t.id);
    });
    return view(game, game.players.find((p) => p.id === meId));
  },

  async cohost(b) {
    let meId;
    const { game } = await mutate(partyId(b.p), (game) => {
      const me = needHost(game, b);
      meId = me.id;
      const t = game.players.find((p) => p.id === b.target);
      if (!t) fail(404, 'no_player', 'That person is not in the party.');
      if (t.owner) fail(400, 'cannot', 'The person who started the party is always an organizer.');
      t.host = Boolean(b.on);
    });
    return view(game, game.players.find((p) => p.id === meId));
  },

  async settings(b) {
    let meId;
    const { game } = await mutate(partyId(b.p), (game) => {
      meId = needHost(game, b).id;
      const title = clean(b.title, LIMITS.title);
      if (title) game.title = title;
      if (typeof b.budget === 'string') game.budget = clean(b.budget, LIMITS.budget);
      if (typeof b.date === 'string') game.date = clean(b.date, LIMITS.date);
    });
    return view(game, game.players.find((p) => p.id === meId));
  },

  async draw(b, ctx) {
    let meId;
    let mail = [];
    const id = partyId(b.p);
    const { game } = await mutate(id, (game) => {
      meId = needHost(game, b).id;
      if (game.status !== 'open') fail(409, 'closed', 'Names are already drawn.');
      const n = game.players.length;
      if (n < MIN_PLAYERS) fail(400, 'too_few', `You need at least ${MIN_PLAYERS} people to keep it a secret.`);
      // One big circle in random order: nobody draws themselves, no two people draw each other.
      const order = shuffle(game.players.map((p) => p.id));
      game.pairs = {};
      order.forEach((pid, i) => (game.pairs[pid] = order[(i + 1) % n]));
      game.status = 'drawn';
      game.drawId = slug(6);
      game.drawnAt = Date.now();
      mail = [];
      for (const p of game.players) {
        p.seen = '';
        p.th2 = '';
        if (p.email && emailEnabled() && ctx.mail !== false) {
          const alt = newToken();
          p.th2 = sha(alt);
          mail.push({ email: p.email, name: p.name, link: `${ctx.origin}${partyPath(id)}#k=${p.id}.${alt}` });
        }
      }
    });
    const emailed = ctx.mail === false ? { sent: 0 } : await sendRevealEmails(game, mail);
    return { ...view(game, game.players.find((p) => p.id === meId)), emailed };
  },

  async reset(b) {
    let meId;
    const { game } = await mutate(partyId(b.p), (game) => {
      meId = needHost(game, b).id;
      if (game.status !== 'drawn') fail(409, 'open', 'There is no draw to undo.');
      game.status = 'open';
      game.pairs = {};
      game.drawId = null;
      game.drawnAt = null;
      for (const p of game.players) {
        p.seen = '';
        p.th2 = '';
      }
    });
    return view(game, game.players.find((p) => p.id === meId));
  },

  async seen(b) {
    let meId;
    const { game } = await mutate(partyId(b.p), (game) => {
      const me = needMe(game, b);
      meId = me.id;
      if (game.status !== 'drawn' || me.seen === game.drawId) return { skipWrite: true };
      me.seen = game.drawId;
    });
    return view(game, game.players.find((p) => p.id === meId));
  },

  // Organizer rescue for someone locked out (new phone, in-app browser). Replaces their old link.
  async relink(b, ctx) {
    let meId;
    let link;
    const id = partyId(b.p);
    const { game } = await mutate(id, (game) => {
      meId = needHost(game, b).id;
      const t = game.players.find((p) => p.id === b.target);
      if (!t) fail(404, 'no_player', 'That person is not in the party.');
      if (t.id === meId) fail(400, 'cannot', 'Use your own personal link instead.');
      const token = newToken();
      t.th = sha(token);
      t.th2 = '';
      link = `${ctx.origin}${partyPath(id)}#k=${t.id}.${token}`;
    });
    return { ...view(game, game.players.find((p) => p.id === meId)), link };
  },

  // Only the person who started the party can delete it. Gone for everyone, no undo.
  async destroy(b) {
    const id = partyId(b.p);
    const { data: game } = await load(id);
    const me = needMe(game, b);
    if (!me.owner) fail(403, 'not_owner', 'Only the person who started the party can delete it.');
    await deleteGame(id);
    return { deleted: true };
  },
};

// ---------- the note board on the back of the machine ----------
// One shared picture for the whole site, made of short marker lines. No names, no text, no addresses are kept
// with a note: only its lines, when it was made, and a fingerprint of the secret that lets its maker change it.
// It is deliberately small: the newest 60 notes, each with a limited amount of line, and the oldest gives way.
// A line is drawn with one of four pens (digits 0 to 3) or scratched with the key (digit 4). A scratch is one
// more color and nothing else: it counts toward the same limits, and its maker can change it or rub it out.
const WALL = '_wall'; // not a possible party address
const WALL_NOTES = 60;
const WALL_LINES = 40;
const WALL_INK = 6000 * 1.15; // board pixels of line per note (the page allows 6000; a little slack for rounding)
const BOARD = { w: 372, h: 480 };
const LINE = /^[0-4][A-Za-z0-9_-]{6,400}$/; // a color digit, then points packed two bytes each as base64url
function cleanLines(v) {
  if (!Array.isArray(v) || v.length > WALL_LINES) fail(400, 'bad_note', 'That note is too big.');
  let ink = 0;
  for (const line of v) {
    if (typeof line !== 'string' || !LINE.test(line)) fail(400, 'bad_note', 'That note could not be read.');
    const pts = Buffer.from(line.slice(1), 'base64url');
    for (let i = 2; i + 1 < pts.length; i += 2) ink += Math.hypot(((pts[i] - pts[i - 2]) * BOARD.w) / 255, ((pts[i + 1] - pts[i - 1]) * BOARD.h) / 255);
  }
  if (ink > WALL_INK) fail(400, 'bad_note', 'That note is too big.');
  return v;
}
async function readWall() {
  const cur = await readGame(WALL);
  return cur || { data: { notes: [] }, etag: null };
}
const UNCHANGED = Symbol('nothing to write'); // a change that turned out to change nothing marks its answer with this
async function changeWall(fn) {
  for (let i = 0; i < 6; i++) {
    const cur = await readWall();
    const out = fn(cur.data);
    if (out && out[UNCHANGED]) return out;
    try {
      if (cur.etag === null) await createGame(WALL, cur.data); else await writeGame(WALL, cur.data, cur.etag);
      return out;
    } catch (e) {
      if (!(e instanceof Conflict)) throw e;
      await new Promise((r) => setTimeout(r, 40 + crypto.randomInt(120)));
    }
  }
  fail(409, 'busy', 'Lots of people at once. Please try again.');
}
const wallOff = () => process.env.WALL_OFF === '1';
async function wallView() {
  if (wallOff()) return { notes: [], off: true };
  return { notes: (await readWall()).data.notes.map((n) => ({ id: n.id, s: n.s })) };
}
// Leave a note, change your own, or (with no lines) take it down.
actions.wall = async (b, ctx) => {
  if (wallOff()) fail(403, 'wall_off', 'The board is closed for now.');
  slowDown(ctx, 'wall', 12, 10);
  const lines = cleanLines(b.strokes);
  const id = typeof b.id === 'string' ? b.id.slice(0, 16) : '';
  const secret = typeof b.secret === 'string' ? b.secret.slice(0, 64) : '';
  let counted = false;
  return changeWall((wall) => {
    const at = id && secret ? wall.notes.findIndex((n) => n.id === id && n.k === sha(secret)) : -1;
    if (at >= 0) {
      if (lines.length) wall.notes[at].s = lines; else wall.notes.splice(at, 1);
      return lines.length ? { id } : { id: null };
    }
    if (!lines.length) return { id: null };
    // This runs again when somebody else's change reached storage first (another note, or a change to the
    // machine's look). One request is one new note, so it counts against the network once.
    if (!counted) slowDown(ctx, 'wall-new', 4, 10);
    counted = true;
    const fresh = { id: slug(8), k: '', at: Date.now(), s: lines };
    const key = newToken();
    fresh.k = sha(key);
    wall.notes.push(fresh);
    while (wall.notes.length > WALL_NOTES) wall.notes.shift();
    return { id: fresh.id, secret: key };
  });
};
// The same notes are on the inside of the machine's back door in the design that replaces the outside board
// (docs/proposal-key-and-pen.md). A page built for the door asks under these names. Today they are the same
// read and the same write, so the day old pages stop being answered is a change to the old names only.
actions.door = actions.wall;
// The site's owner can take one note down, or wipe the board, with the WALL_KEY.
function needWallKey(b) {
  if (!process.env.WALL_KEY || typeof b.key !== 'string' || !sameSecret(b.key, process.env.WALL_KEY)) fail(403, 'not_owner', 'That needs the board key.');
}
actions['wall-clean'] = async (b) => {
  needWallKey(b);
  return changeWall((wall) => {
    wall.notes = typeof b.id === 'string' ? wall.notes.filter((n) => n.id !== b.id) : [];
    return { left: wall.notes.length };
  });
};

// ---------- the machine's look ----------
// Two things about the machine are the same for every visitor and can be changed from behind its back door:
// the color of its lamp and the cap on its coin return button (docs/proposal-key-and-pen.md). The choices are
// the two short lists below and nothing else: nothing typed, nothing uploaded. They are kept with the notes as
// two words and two times (the last change, and when the site's allowance of changes is full again), and one
// more flag while the owner has pinned them. Nothing about who chose them.
const LOOK = {
  lamp: ['off', 'amber', 'pink', 'periwinkle', 'butter'], // never red or green: on the lamp those mean "wait" and "go"
  cap: ['dome', 'star', 'heart', 'square', 'dish'],
}; // the first of each list is the default
const LOOK_GAP = 5e3; // the whole site takes one change every five seconds
// Every stored change is a write to storage, and the free plan has few of those in a month. So the whole site
// has an allowance: this many changes saved up, and one back this often. That is at most 40 + 480 = 520 changes
// by visitors in any 30 days. The owner's own tools are outside it.
const LOOK_SAVED = 40;
const LOOK_BACK = 90 * 60e3;
const LOOK_KEEP = KEEP_DAYS * 864e5; // both go back to the defaults this long after the last change to either
const LOOK_AHEAD = 10 * 60e3; // a stored time may be this far ahead of this server's clock and still be believed
const LOOK_FRESH = 24 * 3600; // seconds the network may hand out its copy of the read before asking storage again
const LOOK_STALE = 600; // and for this long after that, while it fetches a new copy in the background
const LOOK_TAG = 'gs-look'; // the name the network files its copies of the read under
// After a change, tell the network to drop its copies, so the next page to ask gets the new look. This is a
// courtesy and not a promise: if it fails, or the change came through another environment, a copy lives out its
// day and ten minutes. A change that is already stored is never undone or refused because of it.
async function lookChanged() {
  try {
    await dangerouslyDeleteByTag(LOOK_TAG);
  } catch (e) {
    // One fixed line and a status number. Whatever else the failure carries stays out of the logs.
    console.error('look purge failed', e && Number.isInteger(e.status) && e.status >= 100 && e.status <= 599 ? e.status : 0);
  }
}
// The look as it stands at a given moment. A stored look older than 60 days counts as never set, pin and all.
// Servers do not share one clock, so a stored time a little ahead of this one's is taken as it is. One further
// ahead than an honest clock could be is not believed, and counts as never set too.
// "full" is the moment the allowance is full again. It can honestly be no further off than a whole allowance
// from now (give or take the clocks), so a stored time beyond that is not believed either, and the allowance
// reads as full: a bad value in storage can never lock the machine.
function lookOf(wall, now) {
  const k = wall.look;
  const age = Boolean(k) && typeof k === 'object' && Number.isFinite(k.at) ? now - k.at : NaN;
  const live = age < LOOK_KEEP && age >= -LOOK_AHEAD;
  const word = (part) => (live && LOOK[part].includes(k[part]) ? k[part] : LOOK[part][0]);
  const full = live && Number.isFinite(k.full) && k.full - now <= LOOK_SAVED * LOOK_BACK + LOOK_AHEAD ? k.full : 0;
  return { lamp: word('lamp'), cap: word('cap'), at: live ? k.at : 0, full, pin: live && k.pin === true };
}
// The allowance's time is kept only while it is still ahead: once it has passed, the allowance is full and
// there is nothing to remember.
function keepLook(wall, look, now) {
  wall.look = { lamp: look.lamp, cap: look.cap, at: now, ...(look.full > now ? { full: look.full } : {}), ...(look.pin ? { pin: true } : {}) };
}
const lookAnswer = (look) => ({ lamp: look.lamp, cap: look.cap, ...(look.pin ? { pinned: true } : {}) });
// What every visitor's page asks for: the two words. While the board is closed (WALL_OFF=1) they are the
// defaults, and storage is not read. "fresh" and "stale" are the seconds the network may keep the answer, and
// may go on handing it out while it fetches a new one.
async function lookView() {
  if (wallOff()) return { answer: { lamp: LOOK.lamp[0], cap: LOOK.cap[0], off: true }, fresh: LOOK_FRESH, stale: LOOK_STALE };
  const wall = (await readWall()).data;
  const now = Date.now(); // read after storage has answered, so a slow read cannot make the answer look newer than it is
  const look = lookOf(wall, now);
  // No copy may outlive the look: the two together never run past the moment it goes back to the defaults. In
  // its last second the answer is not kept at all.
  const left = look.at ? Math.floor((look.at + LOOK_KEEP - now) / 1000) : Infinity;
  const fresh = Math.min(LOOK_FRESH, left);
  return { answer: lookAnswer(look), fresh, stale: Math.min(LOOK_STALE, left - fresh) };
}
// Plug the lamp wire into another color, or seat another cap. One setting per request; the last one in stands.
actions.look = async (b, ctx) => {
  if (wallOff()) fail(403, 'wall_off', 'The back of the machine is closed for now.');
  const part = typeof b.part === 'string' && Object.hasOwn(LOOK, b.part) ? b.part : '';
  if (!part || typeof b.value !== 'string' || !LOOK[part].includes(b.value)) fail(400, 'bad_look', 'That is not one of the choices.');
  slowDown(ctx, 'look', 10, 10); // counts every ask with a real choice in it, taken or not: each one reads storage
  const out = await changeWall((wall) => {
    const now = Date.now();
    const look = lookOf(wall, now);
    if (look.pin) fail(403, 'look_pinned', 'The machine is staying as it is for now.');
    if (look[part] === b.value) return { [UNCHANGED]: true, ...lookAnswer(look) };
    // The allowance. Each change taken moves the time it is full again one step later, and a change is taken
    // only while that leaves it no more than a whole allowance away. Asked before the brake: the wait here
    // can be an hour and a half, and a page told only to give the machine a minute would come back for nothing.
    const due = Math.max(look.full, now) + LOOK_BACK;
    if (due - now > LOOK_SAVED * LOOK_BACK) fail(429, 'machine_resting', 'The machine has been changed a lot lately. Try again in an hour or two.');
    // The brake is the stored time itself, so it holds across every copy of the server. Two requests that reach
    // storage at the same instant are put in order by the conditional write, and the second one meets the brake.
    // A stored time a little ahead of this server's clock only makes the wait that much longer.
    if (now - look.at < LOOK_GAP) fail(429, 'machine_busy', 'Give the machine a minute.');
    look[part] = b.value;
    look.full = due;
    keepLook(wall, look, now);
    return lookAnswer(look);
  });
  if (!out[UNCHANGED]) await lookChanged();
  return out;
};
// The owner's tools for the look, behind the same WALL_KEY as the board's. Neither touches a note, and both work
// while the board is closed (WALL_OFF=1), so the look can be put right before it is opened again. One that
// would change nothing writes nothing, so it does not start the 60 days again. The site's allowance of changes
// is for visitors: these tools are never refused by it, take nothing from it and give nothing back to it.
// Reset puts both settings back to the defaults. A pin stays as it was.
actions['look-reset'] = async (b) => {
  needWallKey(b);
  const out = await changeWall((wall) => {
    const now = Date.now();
    const was = lookOf(wall, now);
    if (was.lamp === LOOK.lamp[0] && was.cap === LOOK.cap[0]) return { [UNCHANGED]: true, ...lookAnswer(was) };
    const look = { ...was, lamp: LOOK.lamp[0], cap: LOOK.cap[0] };
    keepLook(wall, look, now);
    return lookAnswer(look);
  });
  if (!out[UNCHANGED]) await lookChanged();
  return out;
};
// Pin (on: true) holds both settings as they are: every change is refused until the owner unpins (on: false).
// A pin is part of the stored look, so like the look it lasts 60 days from when it was set. Pinning, pinning
// again and unpinning are each a change to the look, and each starts the 60 days again.
actions['look-pin'] = async (b) => {
  needWallKey(b);
  if (typeof b.on !== 'boolean') fail(400, 'bad_look', 'Say on: true to pin, or on: false to unpin.');
  const out = await changeWall((wall) => {
    const now = Date.now();
    const was = lookOf(wall, now);
    if (!b.on && !was.pin) return { [UNCHANGED]: true, ...lookAnswer(was) };
    const look = { ...was, pin: b.on };
    keepLook(wall, look, now);
    return lookAnswer(look);
  });
  if (!out[UNCHANGED]) await lookChanged();
  return out;
};

async function act(b, ctx) {
  const fn = Object.prototype.hasOwnProperty.call(actions, b.action) ? actions[b.action] : null;
  if (!fn) fail(400, 'bad_action', 'Unknown request.');
  return fn(b, ctx);
}

// ---------- live self-test: plays a whole party against real storage, then deletes it ----------
async function selfTest(origin) {
  const steps = [];
  const check = (name, ok) => {
    steps.push({ name, ok: Boolean(ok) });
    if (!ok) throw new Error('failed: ' + name);
  };
  const expectFail = async (name, code, fn) => {
    try {
      await fn();
      check(name, false);
    } catch (e) {
      check(name, e instanceof Fail && e.code === code);
    }
  };
  const id = 'zz' + slug(10);
  const ctx = { origin, mail: false, forceId: id, noLimit: true };
  try {
    const a = await act({ action: 'create', title: 'Self test', name: 'Ana' }, ctx);
    check('create party', a.party.id === id && a.me.owner);
    check('party addresses are friendly words', SLUG_PATTERN.test(partySlug()));
    const A = { p: id, pid: a.pid, token: a.token };
    // Four people sign up at the same instant: all four must survive.
    const joined = await Promise.all(
      ['Bo', 'Cy', 'Di', 'Ed'].map((name) => act({ action: 'join', p: id, name, wish: `${name} likes tea`, email: `${name}@example.com` }, ctx)),
    );
    const afterJoin = await act({ action: 'state', p: id }, ctx);
    check('simultaneous sign-ups all saved', afterJoin.players.length === 5);
    check('visitor sees no private data', !afterJoin.me && !afterJoin.match && !JSON.stringify(afterJoin).includes('example.com'));
    await expectFail('duplicate name refused', 'name_taken', () => act({ action: 'join', p: id, name: 'bo' }, ctx));
    const B = { p: id, pid: joined[0].pid, token: joined[0].token };
    await expectFail('non-organizer cannot draw', 'not_host', () => act({ action: 'draw', ...B }, ctx));
    await expectFail('wrong token refused', 'who', () => act({ action: 'draw', p: id, pid: a.pid, token: 'nope' }, ctx));
    await act({ action: 'cohost', ...A, target: B.pid, on: true }, ctx);
    const drawn = await act({ action: 'draw', ...B }, ctx);
    check('co-organizer can draw', drawn.party.status === 'drawn');
    const everyone = [A, ...joined.map((j) => ({ p: id, pid: j.pid, token: j.token }))];
    const states = await Promise.all(everyone.map((c) => act({ action: 'state', ...c }, ctx)));
    check('everyone gets a match', states.every((s) => s.match && s.match.name));
    check('nobody draws themselves', states.every((s) => s.match.name !== s.me.name));
    check('every person is drawn exactly once', new Set(states.map((s) => s.match.name)).size === 5);
    check('matches stay hidden from visitors', !(await act({ action: 'state', p: id }, ctx)).match);
    await expectFail('sign-ups close after the draw', 'closed', () => act({ action: 'join', p: id, name: 'Late' }, ctx));
    const seen = await act({ action: 'seen', ...A }, ctx);
    check('opened flag saved', seen.me.opened);
    const relinked = await act({ action: 'relink', ...A, target: everyone[2].pid }, ctx);
    const newTok = relinked.link.split('.').pop();
    check('rescue link works, old link stops', Boolean((await act({ action: 'state', p: id, pid: everyone[2].pid, token: newTok }, ctx)).match) &&
      (await act({ action: 'state', ...everyone[2] }, ctx)).authFailed);
    const undone = await act({ action: 'reset', ...A }, ctx);
    check('undo reopens sign-ups', undone.party.status === 'open' && !undone.match);
    await expectFail('co-organizer cannot delete the party', 'not_owner', () => act({ action: 'destroy', ...B }, ctx));
    const gone = await act({ action: 'destroy', ...A }, ctx);
    check('creator can delete the party', gone.deleted);
    await expectFail('deleted party is gone for everyone', 'no_party', () => act({ action: 'state', ...B }, ctx));
    return { ok: true, storage: storageKind(), steps };
  } catch (e) {
    return { ok: false, storage: storageKind(), steps, error: String(e && e.message) };
  } finally {
    try {
      await deleteGame(id);
    } catch {}
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').replace(/[^a-zA-Z0-9.:-]/g, '');
  const origin = `${host.startsWith('localhost') || host.startsWith('127.') ? 'http' : 'https'}://${host}`;
  try {
    if (req.method === 'GET') {
      const asked = req.query || {};
      if (Object.hasOwn(asked, 'look')) {
        // Every visitor's page asks this, so the network keeps the answer for a day and storage is read rarely.
        // An address with "look" in it is answered only in its one plain spelling, and this is settled before
        // anything else is looked at. Any other spelling would be one more copy at the network and one more read
        // of storage, and so would a request the network never keeps a copy for (one that carries a login header,
        // even an empty one). The address is judged as it was sent, not only as it was parsed.
        // This keeps mistakes and stray links from costing reads. It does not stop somebody who means to.
        const sent = typeof req.url === 'string' && req.url.includes('?') ? req.url.slice(req.url.indexOf('?') + 1) : null;
        if (asked.look !== '1' || Object.keys(asked).length !== 1 || sent !== 'look=1' || Object.hasOwn(req.headers, 'authorization')) {
          fail(400, 'bad_request', 'Ask for ?look=1 and nothing else.');
        }
        const { answer, fresh, stale } = await lookView();
        // Set only now, after storage answered: an error must never be kept by the network for a day.
        if (fresh >= 1) {
          res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${fresh}${stale >= 1 ? `, stale-while-revalidate=${stale}` : ''}`);
          res.setHeader('Vercel-Cache-Tag', LOOK_TAG);
        }
        return res.status(200).json(answer);
      }
      // A maintainer check: plays a whole party against real storage and cleans up. Needs the SELFTEST_KEY.
      const code = asked.selftest;
      if (typeof code === 'string' && process.env.SELFTEST_KEY && sameSecret(code, process.env.SELFTEST_KEY)) {
        return res.status(200).json(await selfTest(origin));
      }
      if (asked.wall || asked.door) {
        // Everyone gets the same board, so the network can hand out a copy for a few seconds instead of asking storage each time.
        // (?door=1 is the same read under the name a page built for the door uses.)
        res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=20, stale-while-revalidate=120');
        return res.status(200).json(await wallView());
      }
      return res.status(200).json({ ok: true, service: 'gacha-santa', storage: storageKind(), email: emailEnabled() });
    }
    if (req.method !== 'POST') return res.status(405).json({ error: { code: 'method', message: 'Use POST.' } });
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    const ip = String(req.headers['x-real-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0]).trim();
    if (ip && recentMisses(ip).length >= MISSES) fail(429, 'slow_down', 'Too many tries from this network. Wait a few minutes.');
    try {
      return res.status(200).json(await act(body, { origin, ip }));
    } catch (e) {
      if (e instanceof Fail && e.code === 'no_party') noteMiss(ip);
      throw e;
    }
  } catch (e) {
    if (e instanceof Fail) return res.status(e.status).json({ error: { code: e.code, message: e.message } });
    console.error(e);
    return res.status(500).json({ error: { code: 'server', message: 'Something went wrong on our side. Try again.' } });
  }
}
