import { db, storage, auth } from 'hatchable';
import { sensitiveCategories } from 'lib/security.js';
export const access = 'public';
export const methods = ['GET'];
export default async function (req, res) {
  await auth.getUser(req);
  const categories = await sensitiveCategories();
  const result = await db.query('SELECT public_home_payload($1::text[],$2::int) AS payload', [categories, 9]);
  const payload = result.rows[0]?.payload || {};
  const reports = await Promise.all((payload.reports || []).map(async row => ({
    id: row.report_id,
    category: row.category,
    title: row.display_title,
    location_name: row.public_area,
    item_date: row.item_date,
    thumbnail_url: row.photo_thumb_key ? await storage.url(row.photo_thumb_key, { ttl: 1800 }) : null
  })));
  res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=30');
  return res.json({ stats: payload.stats || {}, reports, sensitive_counts: payload.sensitive_counts || [] });
}
