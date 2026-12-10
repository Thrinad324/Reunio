import { db } from 'hatchable';
import { requirePolicyAcceptance } from 'lib/security.js';

export const access = 'user';
export const methods = ['GET'];

/** The user's notifications with an unread count. */
export default async function notifications(req, res) {
  if (!await requirePolicyAcceptance(req.user.id, res)) return undefined;
  const { rows } = await db.query('SELECT * FROM user_notifications($1)', [req.user.id]);
  return res.json({ notifications: rows, unread_count: rows.filter(item => !item.read_at).length });
}
