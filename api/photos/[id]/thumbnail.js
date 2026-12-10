import { db, storage, auth } from 'hatchable';
import { sensitiveCategories } from 'lib/security.js';
import { toId, fail, PUBLIC_THUMBNAIL_TTL } from 'lib/http.js';

export const access = 'public';
export const methods = ['GET'];

/** Blurred public thumbnail for eligible, non-sensitive found items. */
export default async function thumbnail(req, res) {
  // Intentionally public: the session is read only so signed-in and anonymous visitors are handled explicitly.
  await auth.getUser(req);
  const reportId = toId(req.params?.id);
  if (!reportId) return fail(res, 400, 'Invalid report.');
  const categories = await sensitiveCategories();
  const key = (await db.query('SELECT public_thumbnail_key($1,$2::text[]) AS photo_key', [reportId, categories])).rows[0]?.photo_key;
  if (!key) return fail(res, 404, 'Thumbnail not found.');
  return res.json({ url: await storage.url(key, { ttl: PUBLIC_THUMBNAIL_TTL }) });
}
