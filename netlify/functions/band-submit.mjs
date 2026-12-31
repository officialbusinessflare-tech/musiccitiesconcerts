/**
 * Saves a band submission, then opens a task in the ClickUp Band Submissions list.
 * The record is saved first; if ClickUp is down, band-sweep opens the task later.
 */
import crypto from 'node:crypto';
import { UUID, clean, cleanUrl, createTask, json, submissions, uploads } from './_bands-core.mjs';

export default async (req) => {
  const b = await req.json().catch(() => null);
  if (!b) return json({ error: 'Something was missing. Please try again.' }, 400);
  if (clean(b.website, 100)) return json({ ok: true }); // hidden field, only bots fill it

  const r = {
    id: crypto.randomUUID(),
    t: new Date().toISOString(),
    band: clean(b.band, 120).replace(/\s+/g, ' '),
    from: clean(b.from, 120).replace(/\s+/g, ' '),
    contact: clean(b.contact, 120),
    email: clean(b.email, 200),
    scene: clean(b.scene, 1500),
    news: clean(b.news, 1000),
    ai: clean(b.ai, 1000),
    permission: b.permission === true,
  };
  if (!r.band || !r.from || !r.contact) return json({ error: 'Please add your band name, where you are from and a contact name.' }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email)) return json({ error: 'Please check the email address.' }, 400);

  const links = [b.music1, b.music2].map(cleanUrl);
  r.videoLink = cleanUrl(b.videoLink);
  if (links.includes(null) || r.videoLink === null) return json({ error: 'One of the links does not look right.' }, 400);
  r.musicLinks = links.filter(Boolean);

  try {
    if (b.uploadId) {
      if (!UUID.test(b.uploadId)) return json({ error: 'Please upload the video again.' }, 400);
      const up = uploads();
      const meta = await up.get(`${b.uploadId}/meta`, { type: 'json' });
      const { blobs } = await up.list({ prefix: `${b.uploadId}/` });
      if (!meta || meta.done || blobs.length !== meta.count + 1) return json({ error: 'The video did not finish. Please upload it again.' }, 400);
      r.uploadId = b.uploadId;
      r.viewKey = meta.viewKey;
    }
    const hasVideo = r.uploadId || r.videoLink;
    if (!hasVideo && !r.musicLinks.length) return json({ error: 'Send a video, a music link, or both.' }, 400);
    if (hasVideo && !r.permission) return json({ error: 'Please tick the permission box so we can post your video.' }, 400);

    await submissions().setJSON(r.id, r);
    if (r.uploadId) {
      const up = uploads();
      const meta = await up.get(`${r.uploadId}/meta`, { type: 'json' });
      await up.setJSON(`${r.uploadId}/meta`, { ...meta, done: true });
    }
  } catch (err) {
    console.error('band-submit store error:', err);
    return json({ error: 'We could not save that. Please try again.' }, 500);
  }

  try {
    r.taskId = await createTask(r);
    await submissions().setJSON(r.id, r);
  } catch (err) {
    console.error('band-submit ClickUp error, band-sweep will retry:', err);
  }
  return json({ ok: true });
};

export const config = {
  path: '/band-submit',
  method: 'POST',
  rateLimit: { action: 'rate_limit', aggregateBy: ['ip', 'domain'], windowSize: 60, windowLimit: 10 },
};
