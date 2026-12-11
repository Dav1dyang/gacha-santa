// Gacha Santa, the party logic: who is in, what state the party is in, and what each person can do next.
// The machine and the reveal animation live in play.js; all wording lives in site/i18n/*.json.
(() => {
'use strict';
const t = window.t;
const GS = window.GS;
const Gacha = window.Gacha;
const COLORS = Gacha.colors;
const buzz = Gacha.buzz; // phone buzz, by name (the names are in play.js). Only for what this person just did, never for news from the server.
const $ = (s, r = document) => r.querySelector(s);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- tiny DOM helper (everything people type goes in as text, never markup) ----------
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== 'list' && k !== 'form') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
// replaceChildren() would print a skipped child as the word "null", so filter first.
function fill(el, ...kids) {
  el.replaceChildren(...kids.flat().filter((k) => k != null && k !== false));
}
let fid = 0;
function field(label, optional, inputAttrs, hint) {
  const id = 'f' + ++fid;
  const input = h('input', { id, type: 'text', autocomplete: 'off', ...inputAttrs });
  const el = h('div', { class: 'field' },
    h('label', { for: id }, label, optional ? h('span', {}, ' ' + t('optional')) : null),
    input,
    hint ? h('small', {}, hint) : null);
  el.input = input;
  return el;
}

// ---------- storage that never throws ----------
const memStore = {};
const store = {
  get(k) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch { return memStore[k] || null; } },
  set(k, v) { memStore[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k) { delete memStore[k]; try { localStorage.removeItem(k); } catch {} },
  keys() { let own = []; try { own = Object.keys(localStorage); } catch {} return [...new Set([...own, ...Object.keys(memStore)])]; },
};

// ---------- which party is this? ----------
// New parties live at a friendly path like /cozy-otter-mochi-42. Older ones used /?p=abc123.
const SLUG = /^[a-z]{2,10}(-[a-z]{2,10}){2}-[0-9]{2}$/;
const OLD_ID = /^[a-z0-9]{6,16}$/;
const partyPath = (id) => (SLUG.test(id) ? `/${id}` : `/?p=${id}`);
const S = { p: null, creds: null, trial: null, data: null, missing: false, offline: false, rescue: null, emailed: null, prevStatus: null };
const inviteLink = () => location.origin + partyPath(S.p);
const myLink = () => (S.creds ? `${inviteLink()}#k=${S.creds.pid}.${S.creds.token}` : '');
GS.isHome = () => !S.p;

// ---------- the parties this device has joined ----------
// A party's key sits at gs:<party address>, and those entries are the list: forget the key and the party is gone
// from this device. Beside them, gs:list keeps what the home page shows for each one: its name, when it was last
// open here, and how far along it was. (The name "list" is short on purpose. Six letters or more could be read
// as an old party address.)
const OPENED = Date.now();
const STAGES = ['open', 'ready', 'done'];
// Storage can hold anything (an old version's leftovers, a hand edit), so each note is read through a sieve:
// a text title, a real time and a stage this page knows. Anything else is dropped.
function notes() {
  const v = store.get('gs:list');
  const out = {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  for (const [id, n] of Object.entries(v)) {
    if (!n || typeof n !== 'object') continue;
    const clean = {};
    if (typeof n.title === 'string') clean.title = n.title.slice(0, 120);
    if (Number.isFinite(n.at)) clean.at = n.at;
    if (STAGES.includes(n.s)) clean.s = n.s;
    out[id] = clean;
  }
  return out;
}
// Two keys are the same key when both halves match.
const sameKey = (a, b) => Boolean(a && b && a.pid === b.pid && a.token === b.token);
function jot(id, patch) {
  if (!store.get('gs:' + id)) return; // no key, no entry
  const all = notes();
  const next = { ...all[id], ...patch };
  if (JSON.stringify(next) === JSON.stringify(all[id])) return;
  all[id] = next;
  store.set('gs:list', all);
}
function forget(id) {
  store.del('gs:' + id);
  const all = notes();
  if (id in all) { delete all[id]; store.set('gs:list', all); }
}
// How far along a party is for this person: names not drawn yet, a capsule waiting, or a capsule opened.
const stage = (d) => (d.party.status !== 'drawn' ? 'open' : d.me.opened ? 'done' : 'ready');
// A waiting capsule comes first, then whichever party was open here most recently.
function known() {
  const all = notes();
  return store.keys()
    .filter((k) => k.startsWith('gs:') && (SLUG.test(k.slice(3)) || OLD_ID.test(k.slice(3))))
    .map((k) => ({ ...all[k.slice(3)], id: k.slice(3), creds: store.get(k) }))
    .filter((p) => p.creds && typeof p.creds.pid === 'string' && typeof p.creds.token === 'string')
    .sort((a, b) => (b.s === 'ready') - (a.s === 'ready') || (b.at || 0) - (a.at || 0) || a.id.localeCompare(b.id));
}
// Earlier versions remembered a single party, in gs:last. Its name moves into the list.
const last = store.get('gs:last');
if (last) {
  if (last.id && last.title && !notes()[last.id]) jot(last.id, { title: last.title, at: 1 });
  store.del('gs:last');
}

async function api(action, body) {
  let r, j;
  try {
    r = await fetch('/api/santa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, p: S.p, ...(S.creds || {}), ...body }),
    });
    j = await r.json();
  } catch {
    const e = new Error(t('err.offline'));
    e.code = 'offline';
    throw e;
  }
  if (!r.ok || j.error) {
    // The server sends a short code; say it in this visitor's language when we have the words.
    const code = (j.error && j.error.code) || 'server';
    const local = t('err.' + code);
    const e = new Error(local !== 'err.' + code ? local : (j.error && j.error.message) || t('err.server'));
    e.code = code;
    throw e;
  }
  return j;
}

function toast(msg) {
  document.querySelectorAll('.toast').forEach((n) => n.remove());
  const n = h('div', { class: 'toast', role: 'status' }, msg);
  document.body.append(n);
  setTimeout(() => n.remove(), 2600);
}
async function copy(text, input) {
  try {
    await navigator.clipboard.writeText(text);
    toast(t('copied'));
    buzz('yes');
  } catch {
    if (input) { input.focus(); input.select(); toast(t('copy.fail')); }
    buzz('no');
  }
}
function linkRow(value, label) {
  const input = h('input', { readOnly: true, value, 'aria-label': label, onfocus: (e) => e.target.select() });
  return h('div', { class: 'row' }, input, h('button', { class: 'btn small quiet', type: 'button', onclick: () => copy(value, input) }, t('copy')));
}
// Two-step button: the page asks for confirmation in place, no pop-up dialogs.
function confirmButton(label, question, yes, onYes, cls) {
  const box = h('div', { class: 'row flow-wrap' });
  const idle = () => box.replaceChildren(h('button', { class: cls || 'btn small quiet', type: 'button', onclick: ask }, label));
  const ask = () => box.replaceChildren(
    h('span', { class: 'note' }, question),
    h('button', { class: 'btn small go', type: 'button', onclick: async (e) => { e.target.disabled = true; await onYes(); idle(); } }, yes),
    h('button', { class: 'link', type: 'button', onclick: idle }, t('cancel')));
  idle();
  return box;
}
// Runs a request from a form or button and shows any error next to it.
async function run(noteEl, btn, fn) {
  if (btn) btn.disabled = true;
  if (noteEl) { noteEl.textContent = ''; noteEl.className = 'note'; }
  try {
    await fn();
    return true;
  } catch (e) {
    if (noteEl) { noteEl.textContent = e.message; noteEl.className = 'note bad'; }
    else toast(e.message);
    buzz('no');
    return false;
  } finally {
    if (btn) btn.disabled = false;
  }
}
// Party pages are private between friends: ask search engines to leave them alone.
function keepPrivate() {
  if (!$('meta[name=robots]')) document.head.append(h('meta', { name: 'robots', content: 'noindex' }));
}
function remember(out) {
  S.creds = { pid: out.pid, token: out.token };
  store.set('gs:' + S.p, S.creds);
}

// ---------- the reveal (the animation itself lives in play.js) ----------
function myColor() {
  const d = S.data;
  const i = d && d.me ? d.players.findIndex((p) => p.id === d.me.id) : 0;
  return COLORS[Math.max(0, i) % COLORS.length];
}
async function crank(isReplay, viaDrag) {
  const d = S.data;
  if (Gacha.isBusy() || !d || !d.match) return;
  await Gacha.play({
    name: d.match.name,
    wish: d.match.wish,
    color: myColor(),
    index: d.players.findIndex((p) => p.id === d.me.id),
    viaDrag: Boolean(viaDrag),
    onOpen: () => { S.took = d.party.drawId; if (!isReplay) api('seen').then((out) => apply(out, true)).catch(() => {}); },
  });
  render(true);
}

// ---------- rendering ----------
function mode() {
  if (!S.p) return 'landing';
  if (S.missing) return 'missing';
  const d = S.data;
  if (!d) return 'loading';
  if (d.party.status === 'open') return d.me ? 'waiting' : 'join';
  if (!d.me) return 'closed';
  return d.me.opened ? 'revealed' : 'ready';
}
// Each region redraws only when what it shows has changed, and never under someone who is typing in it.
function region(id, sig, fn, force) {
  const el = $('#' + id);
  const typing = el.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && !document.activeElement.readOnly;
  if (!force && (el.dataset.sig === sig || (typing && el.dataset.sig))) return;
  el.dataset.sig = sig;
  fn(el);
}
function apply(data, force) {
  S.data = data;
  S.missing = false;
  if (data.authFailed) {
    // Only the key that was just refused is thrown away. A different one in storage came from another tab.
    const kept = store.get('gs:' + S.p);
    if (!kept || sameKey(kept, S.creds)) forget(S.p);
    S.creds = null;
  }
  else if (data.me) jot(S.p, { title: data.party.title, at: Math.max(OPENED, (notes()[S.p] || {}).at || 0), s: stage(data) });
  render(force);
}
function render(force) {
  const m = mode();
  const d = S.data;
  const party = d && d.party;
  const home = m === 'landing';
  // heading: the home page keeps its headline, a party page shows the party
  $('#title').textContent = party ? party.title : m === 'missing' ? t('missing.h1') : t('hero.title');
  $('#lede').hidden = !home;
  $('#about').hidden = !home;
  document.title = party ? t('party.meta.title', { title: party.title }) : t('meta.title');
  const chips = [];
  if (party && party.budget) chips.push(h('span', { class: 'chip' }, t('chip.budget') + ' ', h('b', {}, party.budget)));
  if (party && party.date) chips.push(h('span', { class: 'chip' }, t('chip.date') + ' ', h('b', {}, party.date)));
  $('#chips').replaceChildren(...chips);
  // machine: one capsule per person; the home page shows a few so the toy is worth poking
  const frame = $('#machine');
  const count = d ? d.players.length : home ? 9 : 0;
  // A capsule leaves the machine when its owner opens it (mine counts from the moment it drops, even before the server hears).
  const gone = d && party.status === 'drawn' ? d.players.map((p, i) => (p.opened || (d.me && p.id === d.me.id && S.took === party.drawId) ? i : -1)).filter((i) => i >= 0) : [];
  Gacha.setCount(count, Boolean(d && frame.dataset.count && Number(frame.dataset.count) < count), gone);
  frame.dataset.count = d ? count : '';
  if (!Gacha.isBusy()) Gacha.setWaiting(m === 'ready', () => { Gacha.nudgeToken(); toast(t('play.locked')); });
  if (party && S.prevStatus === 'open' && party.status === 'drawn' && !reduced) {
    frame.classList.add('nudge');
    setTimeout(() => frame.classList.remove('nudge'), 700);
  }
  S.prevStatus = party ? party.status : null;

  const lang = GS.lang;
  region('main', JSON.stringify([lang, m, d && d.me, d && d.match, party, d && d.players.length, d && d.emailEnabled, S.offline, Boolean(S.creds)]), (el) => renderMain(el, m), force);
  const showList = Boolean(d && S.p && !S.missing);
  $('#roster').hidden = !showList;
  if (showList) region('roster', JSON.stringify([lang, d.players, d.me && d.me.id, party.status]), renderRoster, force);
  const isHost = Boolean(showList && d.me && d.me.host);
  $('#host').hidden = !isHost;
  if (isHost) {
    region('host-invite', lang + S.p + party.status, renderHostInvite, force);
    region('host-draw', JSON.stringify([lang, party.status, d.players.length, d.players.filter((p) => p.opened).length, S.emailed, party.title]), renderHostDraw, force);
    region('host-details', JSON.stringify([lang, party.title, party.budget, party.date, d.me.owner]), renderHostDetails, force);
    region('host-people', JSON.stringify([lang, d.players, party.status, S.rescue]), renderHostPeople, force);
  }
  renderParties();
  renderOthers();
}

// ---------- home page: the parties this device has joined ----------
const P = { all: false, ask: null, host: {}, checked: 0, run: 0 };
const tint = (id) => COLORS[[...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7) % COLORS.length];
function renderParties() {
  const el = $('#parties');
  const rows = S.p ? [] : known();
  el.hidden = !rows.length;
  if (!rows.length) { el.dataset.sig = ''; return; }
  // Three rows, then "Show all". The row being asked about is always on show.
  const shown = P.all ? rows : rows.slice(0, 3);
  const asked = P.ask && rows.find((p) => p.id === P.ask);
  if (!asked) P.ask = null;
  else if (!shown.includes(asked)) shown.push(asked); // news from the server may reorder the list, but never hides a question half answered
  region('parties', JSON.stringify([GS.lang, P.all, P.ask, rows.length, shown.map((p) => [p.id, p.title, p.s, P.host[p.id]])]), () => {
    // Drawing the list again replaces every row, so whatever had keyboard focus is found again afterwards.
    const at = document.activeElement;
    const row = at && el.contains(at) ? at.closest('li') : null;
    const kind = at && el.contains(at) ? (at.tagName === 'A' ? 'a' : '.' + at.classList[0]) : null;
    fill(el,
      h('h2', {}, t('parties.title')),
      h('ul', {}, shown.map(partyRow)),
      rows.length > 3 ? h('button', { class: 'link', type: 'button', 'aria-expanded': String(P.all), onclick: () => { P.all = !P.all; renderParties(); } },
        P.all ? t('parties.less') : t('parties.more', { n: rows.length })) : null);
    if (!kind) return;
    const home = row ? el.querySelector(`li[data-id="${row.dataset.id}"]`) : el;
    const next = home && (row ? home.querySelector(kind) || home.querySelector('a') : el.querySelector(':scope > ' + kind));
    if (next) next.focus();
  });
}
// After the last party is forgotten there is no row left to stand on, so focus moves to the card below.
function focusAfterForget() {
  const first = $('#parties:not([hidden]) a');
  if (first) return first.focus();
  const main = $('#main');
  main.tabIndex = -1;
  main.addEventListener('blur', () => main.removeAttribute('tabindex'), { once: true });
  main.focus({ preventScroll: true });
}
function partyRow(p) {
  const title = p.title || p.id;
  const asking = P.ask === p.id;
  // Forgetting takes two steps, and the question is kept in P so a list update cannot wipe it half answered.
  const ask = (on) => {
    P.ask = on ? p.id : null;
    renderParties();
    const next = $(on ? '#parties .asking .link' : `#parties li[data-id="${p.id}"] .forget`);
    if (next) next.focus();
  };
  const dot = h('i', { 'aria-hidden': 'true' });
  dot.style.setProperty('--c', tint(p.id));
  return h('li', { class: [p.s, asking && 'asking'].filter(Boolean).join(' '), 'data-id': p.id },
    h('a', { href: partyPath(p.id) }, dot, h('span', {}, h('b', {}, title), p.s ? h('small', {}, t('parties.' + p.s)) : null)),
    asking ? null : h('button', { class: 'forget', type: 'button', title: t('parties.forget'), 'aria-label': t('parties.forget.label', { title }), onclick: () => ask(true) }, '×'),
    asking ? h('div', { class: 'row flow-wrap' },
      h('span', { class: 'note', id: 'ask-' + p.id }, t(P.host[p.id] === true ? 'parties.forget.ask.host' : P.host[p.id] === false ? 'parties.forget.ask' : 'parties.forget.ask.unknown', { title })),
      h('button', {
        class: 'btn small go', type: 'button', 'aria-describedby': 'ask-' + p.id,
        onclick: () => {
          // The question was asked about one key. If another tab has swapped it since, ask again instead.
          const same = sameKey(store.get('gs:' + p.id), p.creds);
          if (same) { forget(p.id); buzz('gone'); } else delete P.host[p.id];
          P.ask = null;
          renderParties();
          focusAfterForget();
        },
      }, t('parties.forget.yes')),
      h('button', { class: 'link', type: 'button', onclick: () => ask(false) }, t('cancel'))) : null);
}
// Ask the server about each party, a few at a time. One that is gone drops off the list; one whose capsule is
// waiting moves to the top. Only its name and how far along it is are kept. The match in the answer is not.
async function checkParties() {
  P.checked = Date.now();
  const run = ++P.run; // a newer check makes an older one's late answers stale
  const queue = known();
  const look = async () => {
    for (let p = queue.shift(); p; p = queue.shift()) {
      try {
        const d = await api('state', { p: p.id, pid: p.creds.pid, token: p.creds.token });
        if (run !== P.run) return;
        if (!sameKey(store.get('gs:' + p.id), p.creds)) continue; // the key changed while we asked: this answer is about someone else
        if (!d.me) { forget(p.id); continue; } // this very key no longer opens the party
        jot(p.id, { title: d.party.title, s: stage(d) });
        P.host[p.id] = d.me.host;
      } catch (e) {
        if (e.code === 'no_party') forget(p.id); // only when the server says it is gone, never on a bad connection
      }
    }
  };
  await Promise.all([look(), look(), look(), look()]);
  if (!S.p && run === P.run) renderParties();
}
// A party page gets one quiet link to the others, and only when there are others.
function renderOthers() {
  const el = $('#others');
  const n = S.p ? known().filter((p) => p.id !== S.p).length : 0;
  el.hidden = !n;
  if (n) region('others', GS.lang + n, () => fill(el, h('a', { class: 'link', href: GS.homePath() + '#parties' }, t('parties.others', { n }))));
}

function renderMain(el, m) {
  const d = S.data;
  el.className = 'card';
  if (m === 'loading') return fill(el, h('p', {}, t(S.offline ? 'loading.retry' : 'loading')));

  if (m === 'landing') {
    const title = field(t('start.party'), false, { placeholder: t('start.party.ph'), maxLength: 40, required: true });
    const name = field(t('start.name'), false, { placeholder: t('start.name.ph'), maxLength: 24, required: true, autocomplete: 'given-name' });
    const note = h('p', { class: 'note', role: 'status' }, t('start.note'));
    const btn = h('button', { class: 'btn', type: 'submit' }, t('start.go'));
    const form = h('form', {
      onsubmit: (e) => {
        e.preventDefault();
        run(note, btn, async () => {
          const out = await api('create', { title: title.input.value, name: name.input.value, p: undefined });
          S.p = out.party.id;
          remember(out);
          history.replaceState(null, '', partyPath(S.p));
          keepPrivate();
          if (document.activeElement) document.activeElement.blur();
          apply(out, true);
          buzz('thud'); // their capsule lands in the machine
          scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
        });
      },
    }, title, name, btn, note);
    return fill(el, h('h2', {}, t('start.title')), form);
  }

  if (m === 'missing') {
    return fill(el,
      h('h2', {}, t('missing.title')),
      h('p', {}, t('missing.body')),
      h('p', {}, h('a', { href: GS.homePath(), class: 'link' }, t('missing.cta'))));
  }

  if (m === 'join') {
    const n = d.players.length;
    const owner = d.players.find((p) => p.owner);
    const name = field(t('join.name'), false, { placeholder: t('join.name.ph'), maxLength: 24, required: true, autocomplete: 'given-name' });
    const wish = field(t('join.wish'), true, { placeholder: t('join.wish.ph'), maxLength: 140 }, t('join.wish.help'));
    const email = d.emailEnabled ? field(t('join.email'), true, { type: 'email', maxLength: 120, autocomplete: 'email', inputMode: 'email' }, t('join.email.help')) : null;
    const note = h('p', { class: 'note', role: 'status' });
    const btn = h('button', { class: 'btn', type: 'submit' }, t('join.go'));
    const form = h('form', {
      onsubmit: (e) => {
        e.preventDefault();
        run(note, btn, async () => {
          const out = await api('join', { name: name.input.value, wish: wish.input.value, email: email ? email.input.value : '' });
          remember(out);
          if (document.activeElement) document.activeElement.blur();
          apply(out, true);
          buzz('thud');
        });
      },
    }, name, wish, email, btn, note);
    return fill(el,
      h('h2', {}, t('join.title')),
      h('p', {}, (owner ? t('join.invited', { name: owner.name }) : t('join.invited.anon')) + ' ' + t('join.count', { n })),
      form,
      S.creds === null && n > 0 ? h('p', { class: 'note' }, t('join.already')) : null);
  }

  if (m === 'closed') {
    return fill(el, h('h2', {}, t('closed.title')), h('p', {}, t('closed.body')));
  }

  // Signed-up modes share the drawer for a person's own details.
  const mine = () => {
    const name = field(t('edit.name'), false, { value: d.me.name, maxLength: 24, required: true, disabled: d.party.status !== 'open' });
    const wish = field(t('join.wish'), true, { value: d.me.wish, maxLength: 140, placeholder: t('join.wish.ph') }, t('join.wish.help'));
    const email = d.emailEnabled ? field(t('join.email'), true, { type: 'email', value: d.me.email, maxLength: 120, inputMode: 'email' }) : null;
    const note = h('p', { class: 'note', role: 'status' });
    const btn = h('button', { class: 'btn small quiet', type: 'submit' }, t('save'));
    const form = h('form', {
      onsubmit: (e) => {
        e.preventDefault();
        run(note, btn, async () => {
          const out = await api('me', { name: name.input.value, wish: wish.input.value, ...(email ? { email: email.input.value } : {}) });
          S.data = out;
          el.dataset.sig = '';
          toast(t('saved'));
          buzz('yes');
          render();
        });
      },
    }, name, wish, email, h('div', { class: 'row' }, btn), note);
    return h('details', {}, h('summary', {}, t('edit.title')), h('div', {}, form));
  };
  const personal = (open) => h('details', { open },
    h('summary', {}, t('link.mine')),
    h('div', {}, h('p', { class: 'note' }, t('link.mine.help')), linkRow(myLink(), t('link.mine'))));

  if (m === 'waiting') {
    const owner = d.players.find((p) => p.owner);
    return fill(el,
      h('h2', {}, t('wait.title', { name: d.me.name })),
      h('p', {}, d.me.host ? t('wait.host') : owner ? t('wait.guest', { name: owner.name }) : t('wait.guest.anon')),
      personal(true),
      mine(),
      d.me.owner ? null : confirmButton(t('leave'), t('leave.ask'), t('leave.yes'), async () => {
        await run(null, null, async () => {
          const out = await api('leave');
          S.creds = null;
          forget(S.p);
          apply(out, true);
          buzz('gone');
        });
      }, 'link'));
  }

  if (m === 'ready') {
    el.className = 'card center';
    // Their token carries their initial. Tapping it, dragging it onto the machine or tapping the slot drops it in.
    const initial = [...d.me.name.trim()][0] || '★';
    return fill(el,
      h('h2', {}, t('ready.title')),
      h('p', {}, t('ready.body')),
      Gacha.makeToken(initial.toUpperCase(), t('ready.go'), (dragged) => crank(false, dragged)),
      h('p', { class: 'note' }, t('ready.token.help')));
  }

  // revealed
  el.className = 'card center';
  fill(el,
    h('p', { class: 'slip-label' }, t('reveal.label')),
    h('p', { class: 'who' }, d.match ? d.match.name : '…'),
    h('p', { class: 'hint' }, d.match && d.match.wish ? t('reveal.hint', { wish: d.match.wish }) : t('reveal.nohint')),
    h('p', { class: 'note' }, t('reveal.secret')),
    h('button', { class: 'link', type: 'button', onclick: () => crank(true) }, t('reveal.replay')),
    h('div', { class: 'stack wide' }, personal(false), mine()));
}

function renderRoster(el) {
  const d = S.data;
  const drawn = d.party.status === 'drawn';
  const tags = d.players.map((p, i) => {
    const me = d.me && d.me.id === p.id;
    // Tapping a name makes that person's capsule hop in the machine.
    const tag = h('button', { class: 'tag' + (me ? ' me' : '') + (p.opened ? ' opened' : ''), type: 'button', onclick: () => Gacha.hop(i) },
      h('i', { 'aria-hidden': 'true' }), h('span', {}, p.name),
      me ? h('em', {}, t('roster.you')) : null,
      p.host ? h('em', {}, t('roster.host')) : null,
      p.opened ? h('em', {}, t('roster.opened')) : null);
    tag.style.setProperty('--c', COLORS[i % COLORS.length]);
    return h('li', {}, tag);
  });
  fill(el,
    h('h2', {}, t('roster.title'), h('small', {}, t('roster.count', { n: d.players.length }))),
    h('ul', { class: 'tags' }, tags),
    drawn ? h('p', { class: 'note' }, t('roster.legend')) : null);
}

// The invite link, and a QR code of it for friends who are in the same room.
function renderHostInvite(el) {
  const box = h('div', { class: 'qr', hidden: true });
  const toggle = h('button', { class: 'link', type: 'button', 'aria-expanded': 'false' }, t('desk.qr'));
  toggle.onclick = async () => {
    if (!box.hidden) { box.hidden = true; toggle.textContent = t('desk.qr'); toggle.setAttribute('aria-expanded', 'false'); return; }
    try {
      if (!box.firstChild) {
        const canvas = h('canvas', { role: 'img', 'aria-label': t('desk.qr.label') });
        (await import('/qr.js')).drawQr(canvas, inviteLink());
        box.append(canvas, h('small', {}, t('desk.qr.help')));
      }
      box.hidden = false;
      toggle.textContent = t('desk.qr.hide');
      toggle.setAttribute('aria-expanded', 'true');
    } catch { toast(t('err.offline')); buzz('no'); }
  };
  // Once names are drawn nobody new can join, so the QR code (an invitation to join) goes away; the link stays.
  const open = S.data.party.status === 'open';
  fill(el, h('label', {}, t('desk.invite')), linkRow(inviteLink(), t('desk.invite')), open ? h('div', {}, toggle) : null, open ? box : null);
}

function renderHostDraw(el) {
  const d = S.data;
  const n = d.players.length;
  if (d.party.status === 'open') {
    const short = n < d.party.min;
    const btn = h('button', {
      class: 'btn', type: 'button', disabled: short,
      onclick: () => {
        fill(el,
          h('p', {}, h('strong', {}, t('desk.draw.ask', { n })), ' ' + t('desk.draw.ask2')),
          h('div', { class: 'row' },
            h('button', {
              class: 'btn', type: 'button',
              onclick: (e) => run(null, e.target, async () => { const out = await api('draw'); S.emailed = out.emailed || null; apply(out, true); buzz('draw'); }),
            }, t('desk.draw.yes')),
            h('button', { class: 'btn quiet', type: 'button', onclick: () => renderHostDraw(el) }, t('desk.draw.no'))));
      },
    }, t('desk.draw', { n }));
    return fill(el, h('p', {}, short ? t('desk.short', { min: d.party.min, n }) : t('desk.wait')), btn);
  }
  const k = d.players.filter((p) => p.opened).length;
  const msg = t('desk.announce.text', { title: d.party.title, link: inviteLink() });
  fill(el,
    h('p', {}, h('strong', {}, t('desk.drawn')), ' ' + t('desk.opened', { k, n, count: k })),
    S.emailed && S.emailed.sent ? h('p', { class: 'note good' }, t('desk.emailed', { n: S.emailed.sent })) : null,
    S.emailed && S.emailed.failed ? h('p', { class: 'note bad' }, t('desk.email.fail')) : null,
    h('button', { class: 'btn quiet', type: 'button', onclick: () => copy(msg) }, t('desk.announce')),
    confirmButton(t('desk.undo'), t('desk.undo.ask'), t('desk.undo.yes'), async () => {
      await run(null, null, async () => { const out = await api('reset'); S.emailed = null; apply(out, true); buzz('yes'); });
    }, 'link'));
}

function renderHostDetails(el) {
  const { party, me } = S.data;
  const title = field(t('desk.party'), false, { value: party.title, maxLength: 40, required: true });
  const budget = field(t('desk.budget'), true, { value: party.budget, maxLength: 24, placeholder: t('desk.budget.ph') });
  const date = field(t('desk.date'), true, { value: party.date, maxLength: 40, placeholder: t('desk.date.ph') });
  const note = h('p', { class: 'note', role: 'status' });
  const btn = h('button', { class: 'btn small quiet', type: 'submit' }, t('desk.save'));
  fill(el, h('form', {
    onsubmit: (e) => {
      e.preventDefault();
      run(note, btn, async () => {
        const out = await api('settings', { title: title.input.value, budget: budget.input.value, date: date.input.value });
        if (document.activeElement) document.activeElement.blur();
        apply(out);
        toast(t('saved'));
        buzz('yes');
      });
    },
  }, title, budget, date, h('div', { class: 'row' }, btn), note),
    me.owner ? confirmButton(t('desk.delete'), t('desk.delete.ask'), t('desk.delete.yes'), async () => {
      await run(null, null, async () => {
        await api('destroy');
        forget(S.p);
        buzz('gone');
        location.href = GS.homePath();
      });
    }, 'link') : null);
}

function renderHostPeople(el) {
  const d = S.data;
  const others = d.players.filter((p) => p.id !== d.me.id);
  if (!others.length) return fill(el, h('p', {}, t('desk.people.empty')));
  const act = (action, body, feel) => run(null, null, async () => { apply(await api(action, body), true); buzz(feel); });
  fill(el, h('ul', { class: 'people' }, others.map((p) => {
    const rescue = S.rescue && S.rescue.pid === p.id ? S.rescue : null;
    return h('li', {},
      h('span', { class: 'n' }, p.name, p.host ? ` (${t('roster.host')})` : ''),
      h('div', { class: 'row flow-wrap' },
        p.owner ? null : h('button', { class: 'btn small quiet', type: 'button', onclick: () => act('cohost', { target: p.id, on: !p.host }, 'yes') }, t(p.host ? 'desk.cohost.off' : 'desk.cohost.on')),
        h('button', {
          class: 'btn small quiet', type: 'button',
          onclick: () => run(null, null, async () => { const out = await api('relink', { target: p.id }); S.rescue = { pid: p.id, link: out.link }; apply(out, true); buzz('yes'); }),
        }, t('desk.relink')),
        p.owner || d.party.status !== 'open' ? null : confirmButton(t('desk.kick'), t('desk.kick.ask', { name: p.name }), t('desk.kick.yes'), () => act('kick', { target: p.id }, 'gone'))),
      rescue ? h('div', { class: 'field' },
        h('small', {}, t('desk.relink.help', { name: p.name })),
        linkRow(rescue.link, t('desk.relink.label', { name: p.name }))) : null);
  })));
}

// ---------- boot + polling ----------
const seg = location.pathname.split('/').filter(Boolean);
const q = new URLSearchParams(location.search).get('p');
const trimPath = (p) => (p.length > 1 && p.endsWith('/') ? p.slice(0, -1) : p).toLowerCase();
const isHomePath = GS.langs.some((l) => trimPath(l.path) === trimPath(location.pathname)) || location.pathname === '/index.html';
if (seg.length === 1 && SLUG.test(seg[0])) S.p = seg[0];
else if (q) { if (OLD_ID.test(q) || SLUG.test(q)) S.p = q; else { S.p = 'x'; S.missing = true; } }
else if (!isHomePath) { S.p = 'x'; S.missing = true; } // any other address is a mistyped party link
const stripKey = () => history.replaceState(null, '', location.pathname + location.search);
const k = location.hash.match(/^#k=(p[a-z0-9]+)[.]([A-Za-z0-9_-]+)$/);
if (S.p && k) {
  S.creds = { pid: k[1], token: k[2] };
  // A key from a link is only a candidate. If this browser already holds a different key for the party, that one
  // stays put until the server has accepted the new one, so an old or mistyped link cannot lock anyone out.
  // While that is being asked the key stays in the address, so reloading the page asks again.
  const kept = store.get('gs:' + S.p);
  if (!kept || sameKey(kept, S.creds)) { store.set('gs:' + S.p, S.creds); stripKey(); }
  else S.trial = { from: kept };
} else if (S.p) {
  S.creds = store.get('gs:' + S.p);
}
if (S.p) keepPrivate();
async function refresh() {
  if (!S.p || S.missing) return;
  try {
    const used = S.creds;
    const out = await api('state');
    if (S.creds !== used) return; // an answer about a key this page has since let go of says nothing about who is here now
    S.offline = false;
    const kept = store.get('gs:' + S.p);
    if (S.trial) {
      // The server has answered about the key that came in the link.
      const from = S.trial.from;
      S.trial = null;
      stripKey();
      if (out.me) {
        // It works, so it becomes this browser's key, unless the saved one changed while we asked.
        if (sameKey(kept, from)) store.set('gs:' + S.p, S.creds);
      } else if (out.authFailed && from.pid === used.pid) {
        // It is this same person's older link. Carry on with the key that works.
        S.creds = from;
        return refresh();
      } else if (out.authFailed) {
        // It is some other person's link and it does not work. The saved key is left alone, and this page shows
        // nobody's capsule: opening the saved person's page instead would show the wrong person someone's match.
        S.creds = null;
      }
    } else if (out.authFailed && kept && kept.pid === used.pid && !sameKey(kept, used)) {
      // The server turned this key down, and another tab has since saved a newer key for the same person.
      S.creds = kept;
      return refresh();
    }
    apply(out);
  } catch (e) {
    // Only the server saying "no such party" drops the key. A bad connection never does.
    if (e.code === 'no_party') { if (S.trial) { S.trial = null; stripKey(); } S.missing = true; S.data = null; forget(S.p); render(true); }
    else if (!S.data) { S.offline = true; render(); }
  }
}
GS.onLang(() => render(true));
render();
refresh();
if (!S.p) checkParties();
// Coming back to the home page with the Back button shows it as it was left, so look again.
addEventListener('pageshow', (e) => {
  if (!e.persisted) return;
  if (!S.p) { renderParties(); checkParties(); }
  else keyMoved(); // the key may have changed while this page was put away
});
// What a change to this party's saved key means for a page that is already showing someone.
// "Forget in this browser" means every tab: when the key is gone, the page starts over without it, so nothing
// private stays on screen. A newer key for the same person (a fresh personal link) is picked up the same way.
// A different person's key changes nothing here: a page never turns from one person into another by itself.
function keyMoved() {
  if (S.missing || S.trial || !S.creds) return;
  const now = store.get('gs:' + S.p);
  if (!now || (now.pid === S.creds.pid && now.token !== S.creds.token)) location.reload();
}
addEventListener('storage', (e) => {
  if (!e.key || !e.key.startsWith('gs:')) return;
  if (S.p) return e.key === 'gs:' + S.p ? keyMoved() : renderOthers();
  // Home page. A party's key changed in another tab: what this page knew about that key (organizer or not, a
  // forget question half answered) no longer holds.
  const id = e.key.slice(3);
  if (id !== 'list') { delete P.host[id]; if (P.ask === id) P.ask = null; }
  renderParties();
});
// Poll briskly while someone is around, then back off so an idle tab costs almost nothing.
let tick = 0;
let lastActive = Date.now();
const poke = () => { lastActive = Date.now(); };
['pointerdown', 'keydown', 'scroll'].forEach((ev) => addEventListener(ev, poke, { passive: true }));
setInterval(() => {
  if (document.hidden || Gacha.isBusy()) return;
  tick++;
  const idle = Date.now() - lastActive;
  const drawn = S.data && S.data.party.status === 'drawn';
  const every = idle > 30 * 60e3 ? 40 : idle > 5 * 60e3 || drawn ? 4 : 1;
  if (tick % every === 0) refresh();
}, 8000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  poke();
  refresh();
  if (!S.p && Date.now() - P.checked > 60e3) checkParties();
});
})();
