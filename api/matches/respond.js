import { db } from 'hatchable';
import { sendTransactionalToUsers } from 'lib/notify.js';
import { mutationAllowed, requirePolicyAcceptance, recordSecurityEvent } from 'lib/security.js';
import { toId, fail } from 'lib/http.js';

export const access = 'user';
export const methods = ['POST'];

function responseMessage(decision, status) {
  if (decision === 'reject') return 'A possible match was declined. This suggestion is now closed.';
  if (status === 'accepted') return 'Both people accepted this possible match. The owner can now verify ownership.';
  return 'The other participant accepted this possible match. Review it from your dashboard.';
}

/** Owner or finder accepts/rejects a suggested match. */
export default async function respond(req, res) {
  if (!await mutationAllowed(req, res)) return undefined;
  if (!await requirePolicyAcceptance(req.user.id, res)) return undefined;
  const matchId = toId(req.body?.match_id);
  const decision = String(req.body?.response || '');
  if (!matchId || !['accept', 'reject'].includes(decision)) return fail(res, 400, 'Choose a match and accept or reject it.');

  const result = (await db.query('SELECT * FROM respond_to_match($1,$2,$3)', [matchId, req.user.id, decision])).rows[0];
  if (!result) return fail(res, 404, 'Match not found or no longer available.');

  const message = responseMessage(decision, result.status);
  await db.query('SELECT insert_notification_event($1,NULL,$2,$3,$4)', [
    result.other_user_id, matchId, decision === 'reject' ? 'match_rejected' : 'match_accepted', message
  ]);
  await recordSecurityEvent(decision === 'reject' ? 'match_rejected' : 'match_accepted', 'match', matchId);
  if (decision === 'accept') {
    await sendTransactionalToUsers(
      [result.other_user_id],
      'A possible match was accepted',
      'A participant accepted a possible item match. Sign in to review it and continue the secure verification process.'
    );
  }
  return res.json({
    ok: true,
    status: result.status,
    owner_response: result.owner_response,
    finder_response: result.finder_response,
    message
  });
}
