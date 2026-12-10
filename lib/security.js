import { db, config } from 'hatchable';
import { sha256Hex } from 'lib/crypto.js';
import { clientIp, parseCategoryList, containsPersonalData, isSensitiveCategory, DEFAULT_SENSITIVE_CATEGORIES } from 'lib/privacy.js';

// Re-exported for existing callers.
export { containsPersonalData, isSensitiveCategory };

/** Public front ends that proxy /api to this project (e.g. the Vercel deployment). */
export const DEFAULT_TRUSTED_ORIGINS = 'reunio-gamma.vercel.app';

/**
 * Host names a browser request may legitimately originate from: the API host
 * itself, the forwarded host from a trusted proxy, and the configured front-end hosts.
 * @param {{ headers: Record<string, unknown> }} req
 * @param {unknown} [configured] comma-separated extra host names
 * @returns {Set<string>}
 */
export function trustedHosts(req, configured = DEFAULT_TRUSTED_ORIGINS) {
  const hosts = [req.headers.host, req.headers['x-forwarded-host'], configured]
    .flatMap(value => String(value || '').split(','))
    .map(value => value.trim().toLowerCase())
    .filter(Boolean);
  return new Set(hosts);
}

/**
 * CSRF guard for every state-changing request. Requires a JSON body (which
 * forces a CORS pre-flight for cross-site callers) and, when the browser sends
 * an Origin header, that it matches the serving host.
 * Sends the error response itself and returns false when the request is refused.
 * @returns {Promise<boolean>}
 */
export async function mutationAllowed(req, res) {
  const contentType = String(req.headers['content-type'] || '').toLowerCase();
  if (!contentType.startsWith('application/json')) {
    res.status(415).json({ error: 'Send this request as application/json.' });
    return false;
  }
  const origin = String(req.headers.origin || '');
  if (!origin) return true;
  let originHost = '';
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    originHost = '';
  }
  const configured = (await config.get('trusted_origins')) || DEFAULT_TRUSTED_ORIGINS;
  if (!originHost || !trustedHosts(req, configured).has(originHost)) {
    res.status(403).json({ error: 'Cross-origin requests are not allowed.' });
    return false;
  }
  return true;
}

/** Writes an audit entry. The client IP is stored only as a SHA-256 hash. */
export async function audit(req, actorId, action, targetType, targetId) {
  const ip = clientIp(req);
  const ipHash = ip ? await sha256Hex(ip) : null;
  await db.query('SELECT log_audit_event($1,$2,$3,$4,$5,$6)', [
    actorId || null,
    action,
    targetType,
    targetId == null ? null : String(targetId),
    ipHash,
    String(req.headers['user-agent'] || '').slice(0, 300)
  ]);
}

/** @returns {Promise<string[]>} configured sensitive categories */
export async function sensitiveCategories() {
  const configured = parseCategoryList(await config.get('sensitive_categories'));
  return [...new Set([...DEFAULT_SENSITIVE_CATEGORIES, ...configured])];
}

/**
 * Reads a numeric project setting, falling back when unset or invalid and clamping to a range.
 * @param {string} name
 * @param {number} fallback
 * @param {{ min?: number, max?: number }} [range]
 */
export async function numericSetting(name, fallback, { min = 1, max = 100 } = {}) {
  return Math.max(min, Math.min(max, Number(await config.get(name)) || fallback));
}

/** Atomically records one action against the user's daily quota. */
export async function reserveUserDailyLimit(userId, action, limit) {
  const result = await db.query('SELECT record_user_action($1,$2,$3) AS allowed', [userId, action, limit]);
  return Boolean(result.rows[0]?.allowed);
}

/** Like reserveUserDailyLimit, but sends a 429 response when the quota is used up. */
export async function consumeUserLimit(req, res, action, limit) {
  if (await reserveUserDailyLimit(req.user.id, action, limit)) return true;
  res.setHeader('Retry-After', '3600');
  res.status(429).json({ error: 'Daily limit reached. Please try again tomorrow.' });
  return false;
}

/** Per-network rate limit keyed by a hash of the client IP. */
export async function consumeIpLimit(req, res, action, limit = 60) {
  const ip = clientIp(req);
  if (!ip) return true;
  const result = await db.query('SELECT record_ip_action($1,$2,$3) AS allowed', [await sha256Hex(ip), action, limit]);
  if (result.rows[0]?.allowed) return true;
  res.setHeader('Retry-After', '60');
  res.status(429).json({ error: 'Too many requests from this network. Please try again shortly.' });
  return false;
}

export const CURRENT_POLICY_VERSION = 'reunio-privacy-terms-draft-2026-12-10';

/** True only after the signed-in app user accepted the currently displayed Terms/Privacy version. */
export async function requirePolicyAcceptance(userId, res) {
  const result = await db.query(
    'SELECT EXISTS(SELECT 1 FROM terms_acceptances WHERE user_id=$1 AND version=$2) AS accepted',
    [userId, CURRENT_POLICY_VERSION]
  );
  if (result.rows[0]?.accepted) return true;
  res.status(428).json({
    error: 'Please accept the current Reunio Terms and Privacy notice before continuing.',
    policy_required: true,
    version: CURRENT_POLICY_VERSION
  });
  return false;
}

/** Records a privacy-safe event for the signed-in user; never pass clues, answers, tokens or photos. */
export async function recordSecurityEvent(action, targetType, targetId = null) {
  await db.query(
    'INSERT INTO security_events(action,target_type,target_id) VALUES($1,$2,$3)',
    [String(action).slice(0, 80), String(targetType).slice(0, 40), targetId == null ? null : String(targetId).slice(0, 80)]
  );
}

/** Whether the project owner allows optional Gemini photo identification. */
export async function photoAiEnabled() {
  const value = await config.get('photo_ai_enabled');
  return String(value ?? 'true').toLowerCase() !== 'false';
}
