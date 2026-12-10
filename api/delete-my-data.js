import { db } from 'hatchable';
import { mutationAllowed } from 'lib/security.js';
import { deleteStoredFiles, fail } from 'lib/http.js';

export const access = 'user';
export const methods = ['POST'];

/** Removes the signed-in user's Reunio data; the Hatchable identity is managed separately by the project owner. */
export default async function deleteMyData(req, res) {
  if (!await mutationAllowed(req, res)) return undefined;
  if (req.body?.confirm !== true) return fail(res, 400, 'Confirm that you want to delete your Reunio data.');

  const userId = req.user.id;
  const reports = (await db.query(
    'SELECT id,photo_key,photo_thumb_key FROM reports WHERE user_id=$1',
    [userId]
  )).rows;
  for (const report of reports) {
    await deleteStoredFiles([report.photo_key, report.photo_thumb_key], { reportId: report.id });
  }
  const result = (await db.query('SELECT delete_user_app_data($1) AS result', [userId])).rows[0]?.result || {};
  res.setHeader('Cache-Control', 'private, no-store');
  return res.json({
    ok: true,
    deleted_reports: Number(result.deleted_reports || reports.length),
    deleted_matches: Number(result.deleted_matches || 0),
    platform_account_remains: true,
    message: 'Your Reunio reports, photos and related app records were deleted. To remove your Hatchable sign-in account too, contact the Reunio project owner and ask them to delete it in Hatchable Console > Users.'
  });
}
