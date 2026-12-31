/**
 * Shared helpers for the band submissions page (/submit).
 * Stores: band-uploads (video pieces), band-submissions (one record per band).
 */
import { getStore } from '@netlify/blobs';

export const CHUNK = 4 * 1024 * 1024;
export const MAX_BYTES = 500 * 1024 * 1024;
export const LIST_ID = process.env.BAND_SUBMISSIONS_LIST_ID || '1801060000002212';
export const SITE = 'https://www.themusiccities.com';
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const uploads = () => getStore({ name: 'band-uploads', consistency: 'strong' });
export const submissions = () => getStore({ name: 'band-submissions', consistency: 'strong' });

export const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

export const clean = (v, max) =>
  (typeof v === 'string' ? v : '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, max);

export function cleanUrl(v) {
  let s = clean(v, 600);
  if (!s) return '';
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s;
  try {
    const u = new URL(s);
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return null;
    return u.href.replace(/[()<>\s]/g, encodeURIComponent);
  } catch { return null; }
}

// Everything a band types is shown as plain text in ClickUp.
const esc = (s) => String(s || '').replace(/([\\`*_\[\]<>#|~!])/g, '\\$1');

export function taskBody(r) {
  const line = (k, v) => (v ? `**${k}:** ${esc(v)}\n` : '');
  let md = '## Watch and listen\n';
  md += r.uploadId ? `Uploaded video: ${SITE}/band-video#${r.uploadId}.${r.viewKey}\n` : '';
  md += r.videoLink ? `Video link: ${r.videoLink}\n` : '';
  for (const l of r.musicLinks) md += `Music: ${l}\n`;
  md += '\n## The band\n';
  md += line('Band', r.band) + line('From', r.from) + line('Contact', r.contact) + line('Email', r.email);
  md += line('Scene', r.scene) + line("What's coming up", r.news) + line('AI tools', r.ai || 'Left blank');
  md += line('Permission to edit, post and reuse', r.permission ? 'Yes' : 'No video sent');
  md += `\nReceived ${r.t} from themusiccities.com/submit`;
  return md;
}

export async function createTask(r) {
  const token = process.env.CLICKUP_TOKEN;
  if (!token) throw new Error('CLICKUP_TOKEN missing');
  const res = await fetch(`https://api.clickup.com/api/v2/list/${LIST_ID}/task`, {
    method: 'POST',
    headers: { Authorization: token, 'content-type': 'application/json' },
    body: JSON.stringify({
      name: `${r.band} (${r.from})`,
      markdown_content: taskBody(r),
      assignees: [82314678],
      tags: [r.uploadId || r.videoLink ? 'video in' : 'music only'],
    }),
  });
  if (!res.ok) throw new Error(`ClickUp ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()).id;
}
