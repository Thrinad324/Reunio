import crypto from 'node:crypto';

/**
 * Hex-encoded SHA-256 digest of a string. Used for one-way storage of
 * pickup tokens and IP addresses so raw values never reach the database.
 * @param {unknown} value
 * @returns {Promise<string>}
 */
export async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(value)));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Creates a high-entropy one-time pickup token and the hash that is persisted.
 * The raw token is shown to the owner exactly once.
 * @returns {Promise<{ token: string, hash: string }>}
 */
export async function createPickupToken() {
  const token = crypto.randomUUID() + crypto.randomUUID();
  return { token, hash: await sha256Hex(token) };
}

export const PICKUP_TOKEN_MIN_LENGTH = 30;
export const PICKUP_TOKEN_MAX_LENGTH = 200;

/**
 * @param {unknown} value
 * @returns {string | null} trimmed token, or null when it cannot be a valid token
 */
export function normalizePickupToken(value) {
  const token = String(value ?? '').trim();
  if (token.length < PICKUP_TOKEN_MIN_LENGTH || token.length > PICKUP_TOKEN_MAX_LENGTH) return null;
  return token;
}
