// Preprost odjemalec za REST API (lokalni strežnik ali Vercel funkcije).
import { getToken } from '../../lib/session.js';

export async function api(method, path, body) {
  const token = getToken();
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`/api${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    let message = 'Prišlo je do napake na strežniku.';
    try {
      const data = await res.json();
      if (data && data.error) message = data.error;
    } catch {
      /* telo ni JSON */
    }
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }

  if (res.status === 204) return null;
  return res.json();
}
