import { db } from 'hatchable';
import { RECOVERY_POLICY } from 'lib/agents.js';
import { createPickupToken } from 'lib/crypto.js';
import { sendTransactionalToUsers } from 'lib/notify.js';
import { mutationAllowed, requirePolicyAcceptance, numericSetting, reserveUserDailyLimit, recordSecurityEvent } from 'lib/security.js';
import { toId, fail } from 'lib/http.js';

export const access = 'user';
export const methods = ['POST'];

const FINDER_MESSAGE = 'The owner created a one-time pickup token. They will share it with you; meet in a well-lit public place you both consider safe, then wait for the owner to confirm receipt. Never share your home address or personal phone number, and never pay anyone.';

/** Only the verified lost-item owner may create one single-use 72-hour token. */
export default async function recovery(req, res) {
  if (!await mutationAllowed(req, res)) return undefined;
  if (!await requirePolicyAcceptance(req.user.id, res)) return undefined;
  const matchId = toId(req.body?.match_id);
  if (!matchId) return fail(res, 400, 'Choose a valid match.');

  const parties = (await db.query('SELECT * FROM get_match_parties($1,$2)', [matchId, req.user.id])).rows[0];
  if (!parties || parties.owner_id !== req.user.id || parties.status !== 'verified') {
    return fail(res, 404, 'Verified match not found.');
  }
  const dailyLimit = await numericSetting('recovery_daily_limit', 20, { max: 100 });
  if (!await reserveUserDailyLimit(req.user.id, 'recovery', dailyLimit)) {
    res.setHeader('Retry-After', '3600');
    return fail(res, 429, 'Daily pickup-token limit reached. Please try again tomorrow.');
  }

  const { token, hash } = await createPickupToken();
  const saved = (await db.query('SELECT * FROM create_owner_recovery_token($1,$2,$3)', [matchId, req.user.id, hash])).rows[0];
  if (!saved) return fail(res, 409, 'A pickup token is already active for this match. Check your dashboard.');

  await recordSecurityEvent('pickup_token_created', 'match', matchId);
  if (parties.finder_id) {
    await db.query('SELECT insert_notification_event($1,$2,$3,$4,$5)', [parties.finder_id, parties.found_report_id, matchId, 'token_created', FINDER_MESSAGE]);
    await sendTransactionalToUsers([parties.finder_id], 'Pickup token created', FINDER_MESSAGE);
  }

  return res.status(201).json({
    token,
    expires_at: saved.expires_at,
    token_id: saved.token_id,
    policy: { expires_hours: RECOVERY_POLICY.expiresHours, karma_points: RECOVERY_POLICY.karmaPoints },
    instruction: 'Give this one-time token to the finder when you meet. The finder redeems it; you confirm receipt afterwards.'
  });
}
