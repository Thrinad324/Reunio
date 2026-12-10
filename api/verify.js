import { db } from 'hatchable';
import { sendTransactionalToUsers } from 'lib/notify.js';
import { mutationAllowed, requirePolicyAcceptance, numericSetting, recordSecurityEvent } from 'lib/security.js';
import { toId, fail } from 'lib/http.js';
import { validAnswers, scoreAnswers, MAX_VERIFICATION_ATTEMPTS } from 'lib/verification.js';

export const access = 'user';
export const methods = ['POST'];

async function attemptsUsed(matchId, userId) {
  const result = await db.query(
    'SELECT count(*)::int AS total FROM verification_attempts WHERE match_id=$1 AND user_id=$2',
    [matchId, userId]
  );
  return result.rows[0]?.total || 0;
}

/** Owner answers the finder's three hidden clues; two of three must match. */
export default async function verify(req, res) {
  if (!await mutationAllowed(req, res)) return undefined;
  if (!await requirePolicyAcceptance(req.user.id, res)) return undefined;
  const matchId = toId(req.body?.match_id);
  const answers = req.body?.answers;
  if (!matchId || !validAnswers(answers)) return fail(res, 400, 'Answer all three verification questions.');

  // This owner-checked function returns clues from the matched FOUND report only.
  const match = (await db.query('SELECT * FROM owner_verification_clues($1,$2)', [matchId, req.user.id])).rows[0];
  if (!match) return fail(res, 404, 'Match not found.');
  if (['verified', 'recovered'].includes(match.match_status)) return fail(res, 409, 'This match is already verified.');
  if (match.match_status !== 'accepted') return fail(res, 409, 'Both people must accept the match before ownership can be verified.');

  const parties = (await db.query('SELECT * FROM get_match_parties($1,$2)', [matchId, req.user.id])).rows[0];
  if (!parties?.found_report_id) return fail(res, 404, 'Match not found.');
  const foundReportId = parties.found_report_id;
  const globalLimit = await numericSetting('verification_failures_per_found_report', 4, { min: 1, max: 10 });
  const lock = (await db.query('SELECT * FROM found_report_verification_status($1)', [foundReportId])).rows[0];
  if (lock?.locked_at || Number(lock?.attempts_used || 0) >= globalLimit) {
    return fail(res, 429, 'Ownership checks for this found report are locked. Please contact the Reunio project administrators.');
  }

  const used = await attemptsUsed(matchId, req.user.id);
  if (used >= MAX_VERIFICATION_ATTEMPTS) return fail(res, 429, 'Maximum verification attempts reached.');

  const { correct, passed } = scoreAnswers(answers, [match.clue_one, match.clue_two, match.clue_three]);
  let totalFailures = Number(lock?.attempts_used || 0);
  if (!passed) {
    const reserved = (await db.query(
      'SELECT reserve_found_verification_attempt($1,$2) AS attempts_used',
      [foundReportId, globalLimit]
    )).rows[0];
    if (!reserved?.attempts_used) {
      await db.query(
        "INSERT INTO moderation_flags(reporter_id,target_type,target_id,reason,note) VALUES($1,'report',$2,'verification_lockout','Found-report verification failure limit reached.') ON CONFLICT DO NOTHING",
        [req.user.id, String(foundReportId)]
      );
      return fail(res, 429, 'Ownership checks for this found report are locked. Please contact the Reunio desk.');
    }
    totalFailures = Number(reserved.attempts_used);
    if (totalFailures >= globalLimit) {
      await db.query(
        "INSERT INTO moderation_flags(reporter_id,target_type,target_id,reason,note) VALUES($1,'report',$2,'verification_lockout','Found-report verification failure limit reached.') ON CONFLICT DO NOTHING",
        [req.user.id, String(foundReportId)]
      );
    }
  }

  const attempt = await db.query(
    'INSERT INTO verification_attempts(match_id,user_id,found_report_id,answers,score,passed,attempt_number) ' +
    'VALUES($1,$2,$3,$4::jsonb,$5,$6,$7) ' +
    'ON CONFLICT(match_id,user_id,attempt_number) DO NOTHING RETURNING id',
    [matchId, req.user.id, foundReportId, JSON.stringify([]), correct / 3, passed, used + 1]
  );
  if (!attempt.rows[0]) return fail(res, 429, 'Verification attempt already used. Refresh to check remaining attempts.');

  await recordSecurityEvent(passed ? 'ownership_verification_passed' : 'ownership_verification_failed', 'found_report', foundReportId);
  if (passed) {
    const verified = (await db.query('SELECT * FROM mark_match_verified($1,$2)', [matchId, req.user.id])).rows[0];
    if (!verified) return fail(res, 409, 'This match changed. Refresh your dashboard.');
    const message = 'The owner passed the private ownership check. Arrange the safe handoff from your dashboard.';
    await db.query('SELECT insert_notification_event($1,$2,$3,$4,$5)', [verified.finder_id, verified.found_report_id, matchId, 'verified', message]);
    await sendTransactionalToUsers([verified.finder_id], 'Ownership verified', message);
  }

  return res.json({
    passed,
    attempts_remaining: passed ? 0 : Math.max(0, MAX_VERIFICATION_ATTEMPTS - used - 1),
    found_report_attempts_remaining: Math.max(0, globalLimit - totalFailures),
    message: passed
      ? 'Ownership verified. The finder can now arrange a safe handoff.'
      : 'Those details did not match. Check what you know about the item and try once more.'
  });
}
