import { db, auth } from 'hatchable';
import { sensitiveCategories } from 'lib/security.js';

export const access = 'public';
export const methods = ['GET'];

const EMPTY_STATS = Object.freeze({ recovered: 0, active: 0, recovery_rate: 0 });

/** Public recovery statistics for the home page. */
export default async function stats(req, res) {
  // Intentionally public: the session is read only so signed-in and anonymous visitors are handled explicitly.
  await auth.getUser(req);
  const categories = await sensitiveCategories();
  const result = await db.query('SELECT public_home_payload($1::text[],$2) AS payload', [categories, 9]);
  res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=30');
  return res.json(result.rows[0]?.payload?.stats || EMPTY_STATS);
}
