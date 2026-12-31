/**
 * Hourly. Opens the ClickUp task for any submission that does not have one yet,
 * and clears video pieces that were never submitted (older than 2 days).
 * Submitted videos are never deleted here.
 */
import { createTask, submissions, uploads } from './_bands-core.mjs';

export default async () => {
  const subs = submissions();
  for (const { key } of (await subs.list()).blobs) {
    const r = await subs.get(key, { type: 'json' });
    if (!r || r.taskId) continue;
    try {
      r.taskId = await createTask(r);
      await subs.setJSON(key, r);
    } catch (err) { console.error('band-sweep task error:', key, err); }
  }
  const up = uploads();
  const { blobs } = await up.list();
  for (const { key } of blobs.filter((x) => x.key.endsWith('/meta'))) {
    const meta = await up.get(key, { type: 'json' });
    if (!meta || meta.done || Date.now() - meta.t < 2 * 86400e3) continue;
    const id = key.slice(0, -'/meta'.length);
    for (const x of blobs.filter((y) => y.key.startsWith(id + '/') && y.key !== key)) await up.delete(x.key);
    await up.delete(key);
  }
};

export const config = { schedule: '25 * * * *' };
