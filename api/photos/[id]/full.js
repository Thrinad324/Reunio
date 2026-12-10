import { db, storage } from 'hatchable';
import { toId, fail, PRIVATE_PHOTO_TTL } from 'lib/http.js';
import { requirePolicyAcceptance } from 'lib/security.js';

export const access = 'user';
export const methods = ['GET'];

/** Short-lived full-resolution photo URL for the finder or the verified owner only. */
export default async function fullPhoto(req, res) {
  if (!await requirePolicyAcceptance(req.user.id, res)) return undefined;
  const reportId = toId(req.params?.id);
  if (!reportId) return fail(res, 400, 'Invalid report.');
  const key = (await db.query('SELECT full_photo_key_for_user($1,$2) AS photo_key', [reportId, req.user.id])).rows[0]?.photo_key;
  if (!key) return fail(res, 404, 'Photo not found.');
  res.setHeader('Cache-Control', 'private, no-store');
  return res.json({ url: await storage.url(key, { ttl: PRIVATE_PHOTO_TTL }) });
}
