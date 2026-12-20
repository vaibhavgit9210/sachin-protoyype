// Shared test helpers: a freshly seeded service per test and role-scoped call helpers.
import assert from 'node:assert/strict';
import { seedDemo } from '../core/seed.js';

export function world() {
  const s = seedDemo();
  const { db, svc } = s;
  /** Context for a seeded user key (e.g. 'priya'), optionally for a specific membership role. */
  const as = (key, role) => {
    const userId = key.startsWith('usr_') ? key : `usr_${key}`;
    const m = db.memberships.find((x) => x.userId === userId && x.status === 'active' && (!role || x.role === role));
    const ctx = svc.buildContext(userId, m?.id);
    assert.ok(ctx, `no context for ${key}${role ? ` as ${role}` : ''}`);
    return ctx;
  };
  const call = (who, method, args = {}) => svc.call(method, typeof who === 'string' ? as(who) : who, args);
  const app = (ref) => db.applications.find((a) => a.ref === ref);
  const req = (title) => db.requirements.find((r) => r.title === title);
  return { ...s, as, call, app, req };
}

/** Assert that fn throws an AppError with one of the given codes; returns the error. */
export function rejects(fn, ...codes) {
  let err = null;
  try { fn(); } catch (e) { err = e; }
  assert.ok(err, `expected an error (${codes.join('/')}) but the call succeeded`);
  assert.ok(codes.includes(err.code), `expected ${codes.join('/')} but got ${err.code}: ${err.message}`);
  return err;
}

export const COMPANY_NAMES = ['Acme', 'Meridian', 'Brightline'];
