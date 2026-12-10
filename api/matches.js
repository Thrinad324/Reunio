import { db, storage } from 'hatchable';
import { sensitiveCategories, requirePolicyAcceptance } from 'lib/security.js';
import { PRIVATE_PHOTO_TTL } from 'lib/http.js';

export const access = 'user';
export const methods = ['GET'];

const MATCH_LIMIT = 50;

/** Matches the user participates in. Raw photo keys are replaced by short-lived signed URLs. */
export default async function matches(req, res) {
  if (!await requirePolicyAcceptance(req.user.id, res)) return undefined;
  const categories = await sensitiveCategories();
  const result = await db.query('SELECT * FROM list_user_matches($1,$2::text[],$3)', [req.user.id, categories, MATCH_LIMIT]);
  const items = await Promise.all(result.rows.map(async ({ photo_key: photoKey, ...safe }) => ({
    ...safe,
    photo_url: photoKey ? await storage.url(photoKey, { ttl: PRIVATE_PHOTO_TTL }) : null
  })));
  return res.json({ matches: items });
}
