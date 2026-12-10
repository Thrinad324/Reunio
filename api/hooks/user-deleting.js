import { db } from 'hatchable';
import { deleteStoredFiles } from 'lib/http.js';

export const access = 'scheduler';
export const methods = ['POST'];

/** Platform hook: remove the user's app data; Hatchable removes/anonymizes its account after this returns 2xx. */
export default async function userDeleting(req, res) {
  if (req.body?.event !== 'user.deleting') {
    return res.status(403).json({ error: 'Platform-invoked only.' });
  }
  const userId = String(req.body?.user?.id || '');
  const mode = req.body?.mode;
  if (!userId || !['delete', 'anonymize'].includes(mode)) {
    return res.status(400).json({ error: 'Missing deletion subject or mode.' });
  }

  const reports = (await db.query(
    'SELECT id,photo_key,photo_thumb_key FROM reports WHERE user_id=$1',
    [userId]
  )).rows;
  for (const report of reports) {
    await deleteStoredFiles([report.photo_key, report.photo_thumb_key], { reportId: report.id });
  }

  const result = (await db.query('SELECT delete_user_app_data($1) AS result', [userId])).rows[0]?.result || {};
  return res.json({
    ok: true,
    deleted_reports: Number(result.deleted_reports || reports.length),
    deleted_matches: Number(result.deleted_matches || 0),
    mode
  });
}
