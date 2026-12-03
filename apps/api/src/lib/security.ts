import { createHmac, timingSafeEqual } from 'node:crypto';

export const escapeHtml = (value: unknown) =>
  String(value ?? '').replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

export function isValidPaystackSignature(rawBody: string, signature: string | undefined, secret: string | undefined) {
  if (!signature || !secret) return false;
  const expected = Buffer.from(createHmac('sha512', secret).update(rawBody).digest('hex'));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

// "<userId>_<timestamp>_<random>.<ext>", no path separators
export const isOwnUpload = (name: unknown, userId: string): name is string =>
  typeof name === 'string' && name.startsWith(`${userId}_`) && /^[A-Za-z0-9_-]+(\.[A-Za-z0-9]+)?$/.test(name);
