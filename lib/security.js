import { db, config } from 'hatchable';
import crypto from 'node:crypto';

export async function mutationAllowed(req, res) {
  const contentType = String(req.headers['content-type'] || '').toLowerCase();
  if (!contentType.startsWith('application/json')) {
    res.status(415).json({ error: 'Send this request as application/json.' });
    return false;
  }
  const origin = String(req.headers.origin || '');
  const host = String(req.headers.host || '').toLowerCase();
  if (origin) {
    let originHost = '';
    try { originHost = new URL(origin).host.toLowerCase(); } catch (error) {}
    if (!originHost || !host || originHost !== host) {
      res.status(403).json({ error: 'Cross-origin requests are not allowed.' });
      return false;
    }
  }
  return true;
}

async function sha256(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(value)));
  return Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function audit(req, actorId, action, targetType, targetId) {
  const forwarded = String(req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || '').split(',')[0].trim();
  const ipHash = forwarded ? await sha256(forwarded) : null;
  await db.query('SELECT log_audit_event($1,$2,$3,$4,$5,$6)', [
    actorId || null, action, targetType, targetId == null ? null : String(targetId),
    ipHash, String(req.headers['user-agent'] || '').slice(0, 300)
  ]);
}

export async function sensitiveCategories() {
  const configured = await config.get('sensitive_categories');
  const base = 'ID Card,Wallet / Purse,Bank Card,Debit Card,Credit Card,Passport,Aadhaar,Driving Licence,License';
  return [...new Set(String(configured || base).split(',').map(value => value.trim()).filter(Boolean))];
}

export function isSensitiveCategory(category, categories) {
  const normalized = String(category || '').trim().toLowerCase();
  return categories.some(value => value.toLowerCase() === normalized);
}

export function containsPersonalData(value) {
  const text = String(value || '');
  if (/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(text)) return true;
  if (/(?:\+?91[\s-]?)?[6-9]\d{9}\b/.test(text)) return true;
  if (/\b\d{12}\b|\b\d{16}\b|\b\d{4}[\s-]\d{4}[\s-]\d{4}[\s-]\d{4}\b/.test(text)) return true;
  if (/\b[A-Z]{5}\d{4}[A-Z]\b/i.test(text)) return true;
  if (/\b\d{8,}\b/.test(text)) return true;
  return false;
}

export async function reserveUserDailyLimit(userId, action, limit) {
  const result = await db.query('SELECT record_user_action($1,$2,$3) AS allowed', [userId, action, limit]);
  return Boolean(result.rows[0]?.allowed);
}

export async function consumeUserLimit(req, res, action, limit) {
  if (await reserveUserDailyLimit(req.user.id, action, limit)) return true;
  res.setHeader('Retry-After', '3600');
  res.status(429).json({ error: 'Daily limit reached. Please try again tomorrow.' });
  return false;
}

export async function consumeIpLimit(req, res, action, limit = 60) {
  const rawIp = String(req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || '').split(',')[0].trim();
  if (!rawIp) return true;
  const ipHash = await sha256(rawIp);
  const result = await db.query('SELECT record_ip_action($1,$2,$3) AS allowed', [ipHash, action, limit]);
  if (result.rows[0]?.allowed) return true;
  res.setHeader('Retry-After', '60');
  res.status(429).json({ error: 'Too many requests from this network. Please try again shortly.' });
  return false;
}

export async function getSensitivePhotoAIEnabled() {
  const value = await config.get('photo_ai_enabled');
  return String(value ?? 'true').toLowerCase() !== 'false';
}
