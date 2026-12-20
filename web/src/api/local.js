// Browser-only adapter for the single-file demo: the same core service layer (including all permission
// checks) runs in the page with seeded fictional data. State is kept in localStorage when possible.
import { seedDemo } from '../../../core/seed.js';
import { createService, demoHasher } from '../../../core/service/index.js';
import { AppError, clock, fromBase64 } from '../../../core/util.js';

export const mode = 'local';
const KEY = 'talhex-prototype-state-v1';
let state;
let session = { userId: null, membershipId: null };

function fresh() {
  clock.offsetMs = 0;
  const s = seedDemo({ hasher: demoHasher, demo: true });
  state = { db: s.db, svc: s.svc };
  session = { userId: null, membershipId: null };
}

function restore() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return false;
    const saved = JSON.parse(raw);
    if (saved.seededOn !== new Date().toISOString().slice(0, 10)) return false; // re-seed daily so dates stay realistic
    clock.offsetMs = saved.clockOffsetMs || 0;
    state = { db: saved.db, svc: createService(saved.db, { hasher: demoHasher, demo: true }) };
    session = saved.session || session;
    return true;
  } catch { return false; }
}

let saveTimer = null;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify({ seededOn: state.seededOn, db: state.db, session, clockOffsetMs: clock.offsetMs })); } catch { /* storage full or disabled: keep in memory */ }
  }, 150);
}

const ctx = () => (session.userId ? state.svc.buildContext(session.userId, session.membershipId) : null);

export async function init() {
  if (!restore()) fresh();
  state.seededOn = new Date().toISOString().slice(0, 10);
  persist();
  return state.svc.call('auth.me', ctx());
}

const tick = () => new Promise((r) => setTimeout(r, 0));

/** Mirrors server/index.js routing for session-changing methods. Errors are thrown as plain objects like the server's. */
export async function call(method, args = {}) {
  await tick();
  try {
    const svc = state.svc;
    let result;
    switch (method) {
      case 'auth.login': { const r = svc.call('auth.login', null, args); session = { userId: r.userId, membershipId: r.membershipId }; result = svc.call('auth.me', ctx()); break; }
      case 'auth.logout': session = { userId: null, membershipId: null }; result = { ok: true }; break;
      case 'auth.switchContext': { const r = svc.call(method, ctx(), args); session.membershipId = r.membershipId; result = svc.call('auth.me', ctx()); break; }
      case 'signup.complete': case 'talent.register': { const r = svc.call(method, ctx(), args); session = { userId: r.userId, membershipId: r.membershipId }; result = r; break; }
      case 'demo.loginAs': {
        const c = svc.buildContext(args.userId, args.membershipId);
        if (!c) throw new AppError('NOT_FOUND', 'Unknown demo user.', 404);
        session = { userId: c.userId, membershipId: c.membershipId }; result = svc.call('auth.me', ctx()); break;
      }
      case 'demo.reset': fresh(); state.seededOn = new Date().toISOString().slice(0, 10); result = { ok: true }; break;
      default: result = svc.call(method, ctx(), args);
    }
    persist();
    return result;
  } catch (e) {
    persist(); // failed calls can still write audit entries (e.g. failed sign-in)
    if (e instanceof AppError) throw Object.assign(new Error(e.message), e.toJSON());
    console.error(e);
    throw Object.assign(new Error('Something went wrong in the prototype.'), { code: 'INTERNAL' });
  }
}

function blobFor(file) { return new Blob([fromBase64(file.base64)], { type: file.mime }); }
function save(file) {
  const url = URL.createObjectURL(blobFor(file));
  const a = document.createElement('a');
  a.href = url; a.download = file.filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export async function openDocument({ id, version }, { preview = false } = {}) {
  const file = await call('documents.content', { id, version });
  if (preview && file.mime === 'application/pdf') {
    const url = URL.createObjectURL(blobFor(file));
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } else save(file);
}

export async function downloadExport(jobId) { save(await call('exports.content', { jobId })); }
