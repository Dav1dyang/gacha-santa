// Storage for party state: one private JSON blob per party.
// Reads bypass the CDN cache and writes are conditional on the ETag,
// so two people signing up at the same moment never overwrite each other.
// Every write renews a 60 day expiry, so a party deletes itself 60 days after its last change.
import { get, put, del, BlobPreconditionFailedError } from '@vercel/blob';

const MEM = process.env.SANTA_MEM === '1'; // local testing only
const mem = new Map();
const path = (id) => `parties/${id}.json`;
export const KEEP_DAYS = 60;

export class Conflict extends Error {}

export function storageKind() {
  if (MEM) return 'memory';
  return process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID ? 'blob' : 'unconfigured';
}

export async function readGame(id) {
  if (MEM) {
    const hit = mem.get(id);
    return hit ? { data: JSON.parse(hit.body), etag: hit.etag } : null;
  }
  const res = await get(path(id), { access: 'private', useCache: false });
  if (!res || res.statusCode !== 200) return null;
  const body = await new Response(res.stream).text();
  // A compressed download reports a weak tag (W/ prefix); conditional writes need the plain one.
  const tag = res.blob.etag || '';
  return { data: JSON.parse(body), etag: tag.startsWith('W/') ? tag.slice(2) : tag };
}

export async function createGame(id, data) {
  const body = JSON.stringify(data);
  if (MEM) {
    if (mem.has(id)) throw new Conflict('exists');
    mem.set(id, { body, etag: String(Math.random()) });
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
}

export async function writeGame(id, data, etag) {
  const body = JSON.stringify(data);
  if (MEM) {
    const hit = mem.get(id);
    if (!hit || hit.etag !== etag) throw new Conflict('stale');
    mem.set(id, { body, etag: String(Math.random()) });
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
}

export async function deleteGame(id) {
  if (MEM) {
    mem.delete(id);
    return;
  }
  await del(path(id));
}
