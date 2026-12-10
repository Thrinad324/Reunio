import { db } from 'hatchable';
import { mutationAllowed, requirePolicyAcceptance } from 'lib/security.js';
import { toId, fail } from 'lib/http.js';

export const access = 'user';
export const methods = ['POST'];

/** Marks one notification (or notification event) as read. */
export default async function markRead(req, res) {
  if (!await mutationAllowed(req, res)) return undefined;
  if (!await requirePolicyAcceptance(req.user.id, res)) return undefined;
  const source = String(req.body?.source || '');
  const id = toId(req.body?.id);
  if (!id || !['event', 'notification'].includes(source)) return fail(res, 400, 'Choose a valid notification.');
  const result = (await db.query('SELECT mark_notification_read($1,$2,$3) AS updated', [req.user.id, source, id])).rows[0];
  if (!result?.updated) return fail(res, 404, 'Notification not found.');
  return res.json({ ok: true });
}
