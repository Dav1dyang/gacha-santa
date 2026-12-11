// Storage for party state: one private JSON blob per party.
// Reads bypass the CDN cache and writes are conditional on the ETag,
// so two people signing up at the same moment never overwrite each other.
// Every write renews a 60 day expiry, so a party deletes itself 60 days after its last change.
//
// A read from storage is counted against the plan's monthly allowance, and an open party page asks about its
// party every few seconds. So each server instance remembers, for one tick of that poll, the text of every
// party it last read or wrote. Every write also adds one to the record's revision number (rev). A page that
// says which revision it is showing can then be answered from memory, when the remembered copy is at least
// that new. Several people watching one party cost one storage read per tick that way, not one each, and no
// page is ever shown something older than it already has. Everything else still reads storage every time.
// Records whose name starts with an underscore are the site's own (the note board), not parties: they get no
// revision and are never remembered.
import { get, put, del, BlobPreconditionFailedError } from '@vercel/blob';

const MEM = process.env.SANTA_MEM === '1'; // local testing only
const mem = new Map();
const path = (id) => `parties/${id}.json`;
export const KEEP_DAYS = 60;
export const REMEMBER_MS = 8000; // one tick of the page's poll (site/app.js)

export class Conflict extends Error {}

export function storageKind() {
  if (MEM) return 'memory';
  return process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID ? 'blob' : 'unconfigured';
}

// What this instance last saw of each party: the stored text (never the object, which callers go on to change),
// its revision, and the moment storage was known to hold exactly that. For a read that is the moment storage
// was asked, not the moment the answer came, so a slow answer is not trusted for longer. For a write it is
// the moment the write landed. Only parties that exist are kept: memory can never be the one to say a party is gone.
const seen = new Map();
const flying = new Map(); // reads of a party that are on their way to storage right now
let reads = 0; // reads that reached storage
let slow = 0; // tests only: how long storage takes to answer
const isParty = (id) => !id.startsWith('_');
function remember(id, body, rev = 0, at) {
  if (!isParty(id)) return;
  // A read that was asked before this instance learned of something newer arrives late, with the older text. Keep the newer.
  const kept = seen.get(id);
  if (kept && kept.rev > rev && kept.at >= at) return;
  if (!kept && seen.size >= 500) seen.clear();
  seen.set(id, { body, rev, at });
}
// The remembered copy of a party, when it is at least as new as the revision a page shows and no older than one tick.
function recall(id, have) {
  const kept = seen.get(id);
  return kept && kept.rev >= have && Date.now() - kept.at < REMEMBER_MS ? kept : null;
}

// Reads a party from storage. With { have: n }, the revision a page says it is showing, the answer may come
// from memory instead (marked remembered, with no etag: it is for looking, never for writing back).
export async function readGame(id, { have } = {}) {
  if (Number.isInteger(have) && have >= 0) {
    let kept = recall(id, have);
    if (!kept && flying.has(id)) {
      // Someone else is asking storage about this party right now. Wait for that answer: it may do for this page too.
      try { await flying.get(id); } catch {}
      kept = recall(id, have);
    }
    if (kept) return { data: JSON.parse(kept.body), etag: null, remembered: true };
  }
  const asking = fromStorage(id);
  if (isParty(id)) {
    flying.set(id, asking);
    const landed = () => { if (flying.get(id) === asking) flying.delete(id); };
    asking.then(landed, landed);
  }
  return asking;
}
// One read that reaches storage, remembered as of the moment it asked.
async function fromStorage(id) {
  reads++;
  const at = Date.now();
  let body, etag;
  if (MEM) {
    const hit = mem.get(id);
    if (hit) ({ body, etag } = hit);
    if (slow) await new Promise((done) => setTimeout(done, slow));
  } else {
    const res = await get(path(id), { access: 'private', useCache: false });
    if (res && res.statusCode === 200) {
      body = await new Response(res.stream).text();
      // A compressed download reports a weak tag (W/ prefix); conditional writes need the plain one.
      const tag = res.blob.etag || '';
      etag = tag.startsWith('W/') ? tag.slice(2) : tag;
    }
  }
  if (body === undefined) {
    seen.delete(id);
    return null;
  }
  const data = JSON.parse(body);
  remember(id, body, data.rev, at);
  return { data, etag };
}

export async function createGame(id, data) {
  if (isParty(id)) data.rev = 1;
  const body = JSON.stringify(data);
  if (MEM) {
    if (mem.has(id)) throw new Conflict('exists');
    mem.set(id, { body, etag: String(Math.random()) });
    remember(id, body, data.rev, Date.now());
    return;
  }
  try {
    await put(path(id), body, {
      access: 'private',
      addRandomSuffix: false,
      allowOverwrite: false,
      contentType: 'application/json',
      ttlDays: KEEP_DAYS,
    });
  } catch (e) {
    // The only expected failure here is that this address is already taken.
    if (await readGame(id)) throw new Conflict('exists');
    throw e;
  }
  remember(id, body, data.rev, Date.now());
}

// Writes back what readGame gave, changed, if nobody else wrote in between. The revision goes up by one on
// the caller's own object, so the answer it builds from that object carries the new number.
export async function writeGame(id, data, etag) {
  if (etag === null) throw new Error('writeGame was given a remembered copy: read the party from storage first');
  if (isParty(id)) data.rev = (data.rev || 0) + 1;
  const body = JSON.stringify(data);
  if (MEM) {
    const hit = mem.get(id);
    if (!hit || hit.etag !== etag) throw new Conflict('stale');
    mem.set(id, { body, etag: String(Math.random()) });
    remember(id, body, data.rev, Date.now());
    return;
  }
  try {
    await put(path(id), body, {
      access: 'private',
      addRandomSuffix: false,
      allowOverwrite: true,
      ifMatch: etag,
      contentType: 'application/json',
      ttlDays: KEEP_DAYS,
    });
  } catch (e) {
    if (e instanceof BlobPreconditionFailedError) throw new Conflict('stale');
    throw e;
  }
  remember(id, body, data.rev, Date.now());
}

export async function deleteGame(id) {
  seen.delete(id);
  if (MEM) {
    mem.delete(id);
    return;
  }
  await del(path(id));
  seen.delete(id); // a read that landed while the delete was on its way may have put it back
}

// For tests, with in-memory storage only: how many reads reached storage, storage that takes a while to
// answer, a poll tick going by, and a change (or, with no function, a delete) made the way another server
// instance would make it, which this one's memory never hears of.
export const testing = MEM
  ? {
      reads: () => reads,
      slow(ms) {
        slow = ms;
      },
      tick() {
        for (const kept of seen.values()) kept.at -= REMEMBER_MS;
      },
      elsewhere(id, fn) {
        if (!fn) return void mem.delete(id);
        const data = JSON.parse(mem.get(id).body);
        fn(data);
        data.rev = (data.rev || 0) + 1;
        mem.set(id, { body: JSON.stringify(data), etag: String(Math.random()) });
      },
    }
  : null;
