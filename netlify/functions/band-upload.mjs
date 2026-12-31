/**
 * Receives a band's video in pieces, since one request cannot carry a phone video.
 *   POST /band-upload            { size }  returns { id, chunk, count }
 *   POST /band-upload?id=..&n=0  raw bytes of piece n
 */
import crypto from 'node:crypto';
import { CHUNK, MAX_BYTES, UUID, json, uploads } from './_bands-core.mjs';

const looksLikeVideo = (b) =>
  b.subarray(4, 8).toString('latin1') === 'ftyp' ||
  ['moov', 'mdat', 'wide', 'free'].includes(b.subarray(4, 8).toString('latin1')) ||
  b.subarray(0, 4).toString('hex') === '1a45dfa3';

export default async (req) => {
  const q = new URL(req.url).searchParams;
  const store = uploads();
  try {
    if (!q.has('id')) {
      const { size } = await req.json().catch(() => ({}));
      if (!Number.isInteger(size) || size < 1000) return json({ error: 'That file looks empty.' }, 400);
      if (size > MAX_BYTES) return json({ error: 'That video is over 500 MB. Send a link instead.' }, 413);
      const id = crypto.randomUUID();
      const count = Math.ceil(size / CHUNK);
      await store.setJSON(`${id}/meta`, {
        size, count, viewKey: crypto.randomBytes(18).toString('hex'), t: Date.now(),
      });
      return json({ id, chunk: CHUNK, count });
    }

    const id = q.get('id');
    const n = Number(q.get('n'));
    if (!UUID.test(id)) return json({ error: 'Bad upload.' }, 400);
    const meta = await store.get(`${id}/meta`, { type: 'json' });
    if (!meta || meta.done) return json({ error: 'Upload not found.' }, 404);
    if (!Number.isInteger(n) || n < 0 || n >= meta.count) return json({ error: 'Bad piece.' }, 400);
    const body = Buffer.from(await req.arrayBuffer());
    const want = n === meta.count - 1 ? meta.size - CHUNK * (meta.count - 1) : CHUNK;
    if (body.length !== want) return json({ error: 'Piece arrived incomplete.' }, 400);
    if (n === 0 && !looksLikeVideo(body)) return json({ error: 'Please send an MP4, MOV or WebM video.' }, 415);
    await store.set(`${id}/${n}`, body.buffer.slice(body.byteOffset, body.byteOffset + body.length));
    return json({ ok: true });
  } catch (err) {
    console.error('band-upload error:', err);
    return json({ error: 'The upload hit a problem.' }, 500);
  }
};

export const config = {
  path: '/band-upload',
  method: 'POST',
  rateLimit: { action: 'rate_limit', aggregateBy: ['ip', 'domain'], windowSize: 60, windowLimit: 300 },
};
