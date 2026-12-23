import { candidateUrl } from './web-identity.js';

const ttl = 15 * 60_000;
const enc = new TextEncoder();
const key = (secret: string) =>
  crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ]);
const payload = (subject: string, url: string, expiry: number) =>
  enc.encode(JSON.stringify(['onboarding-render-v1', subject, candidateUrl(url).href, expiry]));
export async function authorizeRender(secret: string, subject: string, url: string, now: number) {
  const expiry = now + ttl;
  const signature = await crypto.subtle.sign(
    'HMAC',
    await key(secret),
    payload(subject, url, expiry),
  );
  return (
    expiry +
    '.' +
    Array.from(new Uint8Array(signature), (v) => v.toString(16).padStart(2, '0')).join('')
  );
}
export async function verifyRender(
  secret: string,
  subject: string,
  url: string,
  now: number,
  authorization: unknown,
) {
  if (typeof authorization !== 'string') return false;
  const m = /^(\d{1,16})\.([a-f0-9]{64})$/.exec(authorization);
  if (!m) return false;
  const expiry = Number(m[1]);
  if (!Number.isSafeInteger(expiry) || expiry <= now || expiry > now + ttl) return false;
  return crypto.subtle.verify(
    'HMAC',
    await key(secret),
    Uint8Array.from(m[2].match(/../g)!, (x) => parseInt(x, 16)),
    payload(subject, url, expiry),
  );
}
