const key = 'shopmate-token';

export function signOut() {
  sessionStorage.removeItem(key);
  window.dispatchEvent(new Event('shopmate-locked'));
}

export async function api(url, options = {}) {
  const token = globalThis.sessionStorage?.getItem(key);
  const headers = new Headers(options.headers);
  if (token) headers.set('Authorization', 'Bearer '+token);
  const res = await fetch(url, {...options, headers});
  if (res.status === 401 && token) signOut();
  return res;
}

export async function unlock(password) {
  const res = await fetch('/api/session',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({password})});
  if (!res.ok) throw new Error('Sign-in failed. Check your password.');
  sessionStorage.setItem(key,(await res.json()).token);
}
