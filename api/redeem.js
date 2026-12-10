import { db } from 'hatchable';
import { sha256Hex, normalizePickupToken } from 'lib/crypto.js';
import { mutationAllowed, requirePolicyAcceptance, numericSetting, reserveUserDailyLimit, recordSecurityEvent } from 'lib/security.js';
import { fail } from 'lib/http.js';

export const access = 'user';
export const methods = ['POST'];

/** Finder redeems the owner's single-use pickup token in person. */
export default async function redeem(req, res) {
  if (!await mutationAllowed(req, res)) return undefined;
  if (!await requirePolicyAcceptance(req.user.id, res)) return undefined;
  const token = normalizePickupToken(req.body?.token);
  if (!token) return fail(res, 400, 'Enter a valid pickup token.');

  const dailyLimit = await numericSetting('redeem_daily_limit', 20, { max: 100 });
  if (!await reserveUserDailyLimit(req.user.id, 'redeem', dailyLimit)) {
    res.setHeader('Retry-After', '3600');
    return fail(res, 429, 'Daily token redemption limit reached. Please try again tomorrow.');
  }

  const redeemed = (await db.query('SELECT * FROM redeem_recovery_token($1,$2)', [await sha256Hex(token), req.user.id])).rows[0];
  if (!redeemed) return fail(res, 404, 'Token is invalid, expired or not assigned to your account.');
  await recordSecurityEvent('pickup_token_redeemed', 'match', redeemed.match_id);
  return res.json({
    ok: true,
    match_id: redeemed.match_id,
    awaiting_owner_confirmation: true,
    message: 'Token accepted. The owner must confirm receipt before the case closes and finder karma is awarded.'
  });
}
