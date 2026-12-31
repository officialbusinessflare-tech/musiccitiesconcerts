/**
 * Hands a submitted video back to the private /band-video page, piece by piece.
 * The key exists only in the ClickUp task, so nobody else can open a video.
 *   POST /band-file { id, key }     returns { count, size }
 *   POST /band-file { id, key, n }  returns piece n
 */
import crypto from 'node:crypto';
import { UUID, json, uploads } from './_bands-core.mjs';

export default async (req) => {
  const { id, key, n } = await req.json().catch(() => ({}));
  if (!UUID.test(id || '') || typeof key !== 'string') return json({ error: 'Not found' }, 404);
  const store = uploads();
  const meta = await store.get(`${id}/meta`, { type: 'json' });
  const a = Buffer.from(key);
  const b = Buffer.from(meta?.viewKey || '');
  if (!meta || !meta.done || a.length !== b.length || !crypto.timingSafeEqual(a, b)) return json({ error: 'Not found' }, 404);
  if (n === undefined) return json({ count: meta.count, size: meta.size });
  if (!Number.isInteger(n) || n < 0 || n >= meta.count) return json({ error: 'Not found' }, 404);
  const data = await store.get(`${id}/${n}`, { type: 'arrayBuffer' });
  if (!data) return json({ error: 'Not found' }, 404);
  return new Response(data, { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' } });
};

export const config = { path: '/band-file', method: 'POST' };
