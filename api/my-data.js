import { db } from 'hatchable';

export const access = 'user';
export const methods = ['GET'];

/** Returns a user-scoped JSON export without storage keys, pickup tokens or plaintext verification answers. */
export default async function myData(req, res) {
  const result = await db.query('SELECT user_export_payload($1) AS data', [req.user.id]);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Disposition', 'attachment; filename="reunio-my-data.json"');
  return res.json(result.rows[0]?.data || {});
}
