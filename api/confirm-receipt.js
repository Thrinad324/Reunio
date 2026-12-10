import { db } from 'hatchable';
import { RECOVERY_POLICY } from 'lib/agents.js';
import { sendTransactionalToUsers } from 'lib/notify.js';
import { mutationAllowed, requirePolicyAcceptance, recordSecurityEvent } from 'lib/security.js';
import { toId, fail } from 'lib/http.js';

export const access = 'user';
export const methods = ['POST'];

/** Owner confirms the item is back; closes the case and awards finder karma once. */
export default async function confirmReceipt(req, res) {
  if (!await mutationAllowed(req, res)) return undefined;
  if (!await requirePolicyAcceptance(req.user.id, res)) return undefined;
  const matchId = toId(req.body?.match_id);
  if (!matchId) return fail(res, 400, 'Choose a valid match.');
  const closed = (await db.query('SELECT * FROM confirm_owner_receipt($1,$2)', [matchId, req.user.id])).rows[0];
  if (!closed) return fail(res, 404, 'Match not found, token not redeemed, or receipt already confirmed.');
  const points = RECOVERY_POLICY.karmaPoints;
  await recordSecurityEvent('handoff_confirmed', 'match', matchId);
  await sendTransactionalToUsers(
    [closed.finder_id],
    'Your handoff is complete',
    `The owner confirmed receipt of the item. Your successful handoff earned ${points} karma points. Please complete any handoff only in a well-lit public place you both consider safe. Never share personal addresses or pay anyone.`
  );
  return res.json({ ok: true, message: `Receipt confirmed. The case is closed and the finder has received ${points} karma points.` });
}
