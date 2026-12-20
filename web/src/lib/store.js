// App-wide state: the active API adapter, the signed-in user (`me`), a data version counter that
// refreshes every mounted query after a mutation, toasts and confirmation dialogs.
import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'preact/hooks';

let adapter = null;
const state = { me: null, ready: false, version: 0, toasts: [], dialog: null, supportOpen: false, supportMode: 'tali' };
const subs = new Set();
let tick = 0; // bumped on every change so late subscribers can detect missed updates
const emit = () => { tick++; subs.forEach((f) => f()); };

export function setAdapter(a) { adapter = a; }
export const api = {
  call: (method, args) => adapter.call(method, args),
  openDocument: (ref, opts) => adapter.openDocument(ref, opts),
  downloadExport: (jobId) => adapter.downloadExport(jobId),
  get mode() { return adapter.mode; },
};

export function getState() { return state; }
export function setState(patch) { Object.assign(state, patch); emit(); }

/** Subscribe a component to the store. Subscribes before paint and re-renders if a change landed in between. */
export function useStore(selector = (s) => s) {
  const [, force] = useReducer((x) => x + 1, 0);
  const seen = useRef(tick);
  seen.current = tick;
  useLayoutEffect(() => {
    subs.add(force);
    if (seen.current !== tick) force();
    return () => subs.delete(force);
  }, []);
  return selector(state);
}

export async function boot() {
  try {
    const me = await adapter.init();
    setState({ me, ready: true });
  } catch (e) {
    setState({ ready: true, bootError: e.message || 'Could not start the app.' });
  }
}

export async function refreshMe() {
  try { setState({ me: await adapter.call('auth.me', {}) }); } catch { /* ignore */ }
}

/** Bump the data version: every `useApi` query refetches. Also refreshes `me` (unread counts, workspace status). */
export function invalidate() { setState({ version: state.version + 1 }); refreshMe(); }

// ------------------------------------------------------------------ queries & actions
/**
 * `useApi('requirements.list', { status })` → `{ data, error, loading, reload }`.
 * Refetches when the args change or after any mutation. Keeps previous data while refreshing.
 * Pass `null` as the method to skip.
 */
export function useApi(method, args = {}, { skip = false } = {}) {
  const version = useStore((s) => s.version);
  const key = method && !skip ? `${method}:${JSON.stringify(args)}` : null;
  const [res, setRes] = useState({ data: undefined, error: null, loading: !!key, key: null });
  const [nonce, setNonce] = useState(0);
  const live = useRef(true);
  useEffect(() => () => { live.current = false; }, []);
  useEffect(() => {
    if (!key) { setRes({ data: undefined, error: null, loading: false, key: null }); return; }
    let cancelled = false;
    setRes((r) => ({ ...r, loading: true, data: r.key === key ? r.data : undefined, error: null }));
    adapter.call(method, args).then(
      (data) => { if (!cancelled && live.current) setRes({ data, error: null, loading: false, key }); },
      (error) => { if (!cancelled && live.current) setRes({ data: undefined, error, loading: false, key }); },
    );
    return () => { cancelled = true; };
  }, [key, version, nonce]);
  return { data: res.data, error: res.error, loading: res.loading && res.data === undefined, refreshing: res.loading, reload: () => setNonce((n) => n + 1) };
}

/**
 * Run a mutation. Shows a success toast (string or fn(result)) and an error toast on failure.
 * Returns the result, or `undefined` on error (pass `onError` to handle field errors yourself).
 */
export async function act(method, args = {}, { success, onError, quiet = false, invalidate: inv = true } = {}) {
  try {
    const result = await adapter.call(method, args);
    if (inv) invalidate();
    const msg = typeof success === 'function' ? success(result) : success;
    if (msg) toast(msg, 'success');
    return result ?? true;
  } catch (e) {
    if (onError) onError(e);
    if (!quiet) toast(e.message || 'Something went wrong.', 'error');
    return undefined;
  }
}

/** Hook wrapper around `act` that tracks a busy flag: `const [run, busy] = useAction(); run('x.y', args, opts)`. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const run = async (method, args, opts) => {
    setBusy(true);
    try { return await act(method, args, opts); } finally { setBusy(false); }
  };
  return [run, busy];
}

// ------------------------------------------------------------------ toasts
let toastSeq = 0;
export function toast(message, tone = 'info', ms = 4500) {
  const id = ++toastSeq;
  setState({ toasts: [...state.toasts, { id, message, tone }] });
  setTimeout(() => dismissToast(id), tone === 'error' ? ms + 2500 : ms);
  return id;
}
export function dismissToast(id) { setState({ toasts: state.toasts.filter((t) => t.id !== id) }); }

// ------------------------------------------------------------------ confirmation dialogs
/**
 * `const values = await ask({ title, message, confirmLabel, tone: 'danger', fields: [{ name, label, type, required, minLength, options, placeholder, help }] })`
 * Resolves to the field values (or `{}`) when confirmed, `null` when cancelled.
 */
export function ask(opts) {
  return new Promise((resolve) => setState({ dialog: { ...opts, resolve } }));
}
export function closeDialog(value) {
  const d = state.dialog;
  setState({ dialog: null });
  d?.resolve(value);
}

// ------------------------------------------------------------------ support widget
export function openSupport(mode = 'tali') { setState({ supportOpen: true, supportMode: mode }); }
export function closeSupport() { setState({ supportOpen: false }); }

// ------------------------------------------------------------------ files
export async function openDocument(ref, opts) {
  try { await adapter.openDocument(ref, opts); } catch (e) { toast(e.message || 'Could not open the document.', 'error'); }
}
export async function downloadExport(jobId) {
  try { await adapter.downloadExport(jobId); } catch (e) { toast(e.message || 'Could not download the export.', 'error'); }
}
