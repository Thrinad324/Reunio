import { db } from 'hatchable';
import { mutationAllowed, requirePolicyAcceptance, recordSecurityEvent } from 'lib/security.js';
import { toId, fail } from 'lib/http.js';

export const access = 'user';
export const methods = ['POST'];

/** Blocks the other participant in a match and prevents future matches between both accounts. */
export default async function blockParticipant(req, res) {
  if (!await mutationAllowed(req, res)) return undefined;
  if (!await requirePolicyAcceptance(req.user.id, res)) return undefined;
  const matchId = toId(req.body?.match_id);
  if (!matchId) return fail(res, 400, 'Choose a valid match.');
  const blocked = (await db.query('SELECT block_match_participant($1,$2) AS blocked', [matchId, req.user.id])).rows[0]?.blocked;
  if (!blocked) return fail(res, 404, 'Match not found or you are not a participant.');
  await recordSecurityEvent('participant_blocked', 'match', matchId);
  res.setHeader('Cache-Control', 'private, no-store');
  return res.json({ ok: true, message: 'This participant will not be paired with you in future matches.' });
}
