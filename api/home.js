import { db, auth } from 'hatchable';
import { sensitiveCategories } from 'lib/security.js';
import { toPublicReport } from 'lib/http.js';

export const access = 'public';
export const methods = ['GET'];

/** One-call payload for the home page: stats, recent safe finds and sensitive-category counts. */
export default async function home(req, res) {
  // Intentionally public: the session is read only so signed-in and anonymous visitors are handled explicitly.
  await auth.getUser(req);
  const categories = await sensitiveCategories();
  const result = await db.query('SELECT public_home_payload($1::text[],$2::int) AS payload', [categories, 9]);
  const payload = result.rows[0]?.payload || {};
  const reports = await Promise.all((payload.reports || []).map(toPublicReport));
  res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=30');
  return res.json({ stats: payload.stats || {}, reports, sensitive_counts: payload.sensitive_counts || [] });
}
