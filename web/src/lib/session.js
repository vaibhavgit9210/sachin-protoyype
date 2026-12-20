// Session helpers shared by layouts and views.
import { navigate } from './router.jsx';
import { api, getState, invalidate, refreshMe, setState, toast } from './store.js';

const HOME = { company: '/company', talent: '/talent-portal', employee: '/employee', hr: '/hr' };

/** Landing path for the active workspace of `me` (super admins land on the admin console). */
export function portalHome(me = getState().me) {
  const a = me?.active;
  if (!a) return '/login';
  if (a.role === 'super_admin') return '/hr/admin';
  return HOME[a.portal] || '/';
}

export async function signIn(email, password) {
  const me = await api.call('auth.login', { email, password });
  setState({ me });
  invalidate();
  return me;
}

export async function signOut() {
  try { await api.call('auth.logout', {}); } catch { /* ignore */ }
  await refreshMe();
  invalidate();
  navigate('/login');
  toast('You have been signed out.');
}

export async function switchWorkspace(membershipId) {
  try {
    const me = await api.call('auth.switchContext', { membershipId });
    setState({ me });
    invalidate();
    navigate(portalHome(me));
  } catch (e) { toast(e.message, 'error'); }
}

export async function loginAs(userId, membershipId, { to } = {}) {
  try {
    const me = await api.call('demo.loginAs', { userId, membershipId });
    setState({ me });
    invalidate();
    navigate(to || portalHome(me));
    return me;
  } catch (e) { toast(e.message, 'error'); return null; }
}
