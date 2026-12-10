import { db } from 'hatchable';
import { mutationAllowed, requirePolicyAcceptance, reserveUserDailyLimit } from 'lib/security.js';
import { toId, fail } from 'lib/http.js';

export const access = 'user';
export const methods = ['POST'];

const REASONS = ['personal_information','impersonation','scam_or_payment','unsafe_contact','abusive_content','incorrect_item','other'];

/** Lets a signed-in user flag a report, user or match for project-admin review. */
export default async function flagContent(req, res) {
  if (!await mutationAllowed(req, res)) return undefined;
  if (!await requirePolicyAcceptance(req.user.id, res)) return undefined;
  const targetType = String(req.body?.target_type || '');
  const targetRaw = String(req.body?.target_id || '').trim();
  const reason = String(req.body?.reason || '');
  const note = String(req.body?.note || '').trim().slice(0, 500);
  if (!['report','user','match'].includes(targetType) || !targetRaw || targetRaw.length > 120 || !REASONS.includes(reason)) {
    return fail(res, 400, 'Choose a valid item, user or match and a report reason.');
  }
  if (targetType === 'user' && targetRaw === req.user.id) return fail(res, 400, 'You cannot report your own account.');
  if (targetType !== 'user' && !toId(targetRaw)) return fail(res, 400, 'Choose a valid report or match.');
  if (targetType === 'match') {
    const participant = (await db.query('SELECT id FROM get_match_parties($1,$2)', [Number(targetRaw), req.user.id])).rows[0];
    if (!participant) return fail(res, 404, 'Match not found.');
  }
  if (!await reserveUserDailyLimit(req.user.id, 'flag', 10)) {
    res.setHeader('Retry-After', '3600');
    return fail(res, 429, 'Daily report limit reached. Please try again tomorrow.');
  }
  const result = await db.query(
    'INSERT INTO moderation_flags(reporter_id,target_type,target_id,reason,note) VALUES($1,$2,$3,$4,$5) RETURNING id',
    [req.user.id, targetType, targetRaw, reason, note]
  );
  res.setHeader('Cache-Control', 'private, no-store');
  return res.status(201).json({ ok: true, flag_id: result.rows[0]?.id, message: 'Thanks. Your report has been sent to the Reunio project administrators.' });
}
