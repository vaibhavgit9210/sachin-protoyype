// Server adapter: JSON-RPC over fetch with an HttpOnly session cookie and a CSRF header.
let csrf = null;

export const mode = 'server';

export async function init() {
  const r = await fetch('/api/session', { credentials: 'same-origin' });
  const j = await r.json();
  csrf = j.csrf;
  return j.me;
}

export async function call(method, args = {}) {
  let r;
  try {
    r = await fetch(`/api/rpc/${method}`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf || '' }, body: JSON.stringify(args) });
  } catch {
    throw Object.assign(new Error('Network error — check your connection and try again.'), { code: 'NETWORK' });
  }
  const j = await r.json().catch(() => ({ error: { code: 'BAD_RESPONSE', message: 'Unexpected response from the server.' } }));
  if (j.csrf) csrf = j.csrf;
  if (!r.ok || j.error) throw Object.assign(new Error(j.error?.message || 'Request failed.'), j.error || {}, { status: r.status });
  return j.result;
}

/** Opens a document (PDFs inline when `preview`), via a short-lived signed URL that is re-authorised on download. */
export async function openDocument({ id, version }, { preview = false } = {}) {
  const { url } = await call('documents.link', { id, version, inline: preview });
  if (preview) window.open(url, '_blank', 'noopener');
  else clickDownload(url);
}

export async function downloadExport(jobId) {
  const { url } = await call('exports.link', { jobId });
  clickDownload(url);
}

function clickDownload(url) {
  const a = document.createElement('a');
  a.href = url; a.rel = 'noopener'; a.download = '';
  document.body.appendChild(a); a.click(); a.remove();
}
