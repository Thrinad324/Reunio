import { db } from 'hatchable';
import { audit, mutationAllowed } from 'lib/security.js';
import { toId, fail, deleteStoredFiles } from 'lib/http.js';

export const access = 'admin';
export const methods = ['POST', 'DELETE'];

const ACTIVE_STATUSES = "('suggested','accepted','verified')";

/** Deletes a report and its stored photo objects. */
async function deleteReport(req, res) {
  const reportId = toId(req.body?.report_id);
  if (!reportId) return fail(res, 400, 'Choose a report.');
  const row = (await db.query('SELECT * FROM moderate_report($1,$2)', [reportId, 'delete'])).rows[0];
  if (!row?.ok) return fail(res, 404, 'Report not found.');
  await deleteStoredFiles([row.photo_key, row.photo_thumb_key], { reportId });
  await audit(req, String(req.member?.id || ''), 'admin_delete_report', 'report', reportId);
  return res.json({ ok: true, message: 'Report and stored photos deleted.' });
}

/** Hides or restores an item immediately in both report and public-search projections. */
async function moderateReport(req, res) {
  const reportId = toId(req.body?.report_id);
  const action = String(req.body?.action || '');
  if (!reportId || !['hide', 'restore'].includes(action)) return fail(res, 400, 'Choose a valid report moderation action.');
  const row = (await db.query('SELECT * FROM moderate_report($1,$2)', [reportId, action])).rows[0];
  if (!row?.ok) return fail(res, 404, 'Report not found.');
  await audit(req, String(req.member?.id || ''), 'admin_' + action + '_report', 'report', reportId);
  return res.json({ ok: true, message: action === 'hide' ? 'Report hidden from public listings.' : 'Report restored to eligible public listings.' });
}

/** Resolves a user-submitted moderation flag. */
async function resolveFlag(req, res) {
  const flagId = toId(req.body?.flag_id);
  const status = String(req.body?.status || 'dismissed');
  if (!flagId || !['reviewed', 'dismissed'].includes(status)) return fail(res, 400, 'Choose a valid review action.');
  const result = (await db.query('SELECT resolve_moderation_flag($1,$2,$3) AS updated', [
    flagId, String(req.member?.id || ''), status
  ])).rows[0];
  if (!result?.updated) return fail(res, 404, 'Open moderation report not found.');
  await audit(req, String(req.member?.id || ''), 'admin_resolve_flag', 'moderation_flag', flagId);
  return res.json({ ok: true, message: status === 'reviewed' ? 'Flag marked as reviewed.' : 'Flag dismissed.' });
}

/** Marks a support request resolved. */
async function resolveSupport(req, res) {
  const requestId = toId(req.body?.request_id);
  if (!requestId) return fail(res, 400, 'Choose a valid support request.');
  const result = (await db.query(
    'SELECT resolve_support_request($1,$2) AS updated',
    [requestId, String(req.member?.id || '')]
  )).rows[0];
  if (!result?.updated) return fail(res, 404, 'Open support request not found.');
  await audit(req, String(req.member?.id || ''), 'admin_resolve_support', 'support_request', requestId);
  return res.json({ ok: true, message: 'Support request marked as resolved.' });
}

/** Unmatches or force-closes a match. Recovery karma is not awarded. */
async function moderateMatch(req, res) {
  const matchId = toId(req.body?.match_id);
  const action = String(req.body?.action || '');
  if (!matchId || !['unmatch', 'force_close'].includes(action)) return fail(res, 400, 'Choose a valid moderation action.');

  const pair = (await db.query(
    "UPDATE matches SET status='rejected',owner_response='rejected',finder_response='rejected' " +
    `WHERE id=$1 AND status IN ${ACTIVE_STATUSES} RETURNING lost_report_id,found_report_id`,
    [matchId]
  )).rows[0];
  if (!pair) return fail(res, 404, 'Active match not found.');

  if (action === 'force_close') {
    await db.query(
      "UPDATE reports SET status='closed',updated_at=now() WHERE id IN ($1,$2) AND NOT EXISTS(" +
      `SELECT 1 FROM matches m WHERE (m.lost_report_id=reports.id OR m.found_report_id=reports.id) AND m.status IN ${ACTIVE_STATUSES})`,
      [pair.lost_report_id, pair.found_report_id]
    );
  }
  await audit(req, String(req.member?.id || ''), 'admin_' + action, 'match', matchId);
  return res.json({
    ok: true,
    message: action === 'force_close'
      ? 'Match force-closed without awarding recovery karma.'
      : 'Match removed; reports can be matched again.'
  });
}

export default async function moderate(req, res) {
  if (!await mutationAllowed(req, res)) return undefined;
  if (req.method === 'DELETE') return deleteReport(req, res);
  const action = String(req.body?.action || '');
  if (action === 'hide' || action === 'restore') return moderateReport(req, res);
  if (action === 'resolve_flag' || action === 'dismiss_flag') {
    return resolveFlag(req, res);
  }
  if (action === 'resolve_support') return resolveSupport(req, res);
  return moderateMatch(req, res);
}
