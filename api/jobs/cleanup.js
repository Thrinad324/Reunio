import { db, config } from 'hatchable';
import { deleteStoredFiles } from 'lib/http.js';

export const access = 'scheduler';
export const methods = ['POST'];

const numberSetting = async (name, fallback, max) => {
  const value = Number(await config.get(name));
  return Math.max(1, Math.min(max, Number.isFinite(value) && value > 0 ? value : fallback));
};

/** Daily privacy-aware cleanup. Retention of user content stays disabled until the project owner approves the configured policy after qualified review. */
export default async function cleanup(req, res) {
  const enabled = String(await config.get('retention_enabled') ?? 'false').toLowerCase() === 'true';
  const photoDays = await numberSetting('photo_retention_days', 180, 3650);
  const unclaimedDays = await numberSetting('unclaimed_days', 90, 3650);
  const auditDays = await numberSetting('audit_retention_days', 365, 3650);

  let photoReports = [];
  if (enabled) {
    photoReports = (await db.query('SELECT * FROM retention_photo_candidates($1)', [photoDays])).rows;
    for (const report of photoReports) {
      await deleteStoredFiles([report.photo_key, report.photo_thumb_key], { reportId: report.report_id });
    }
    if (photoReports.length) {
      await db.query('SELECT apply_photo_retention($1::bigint[])', [photoReports.map(report => Number(report.report_id))]);
    }
  }

  const result = (await db.query(
    'SELECT cleanup_operational_data($1,$2,$3) AS result',
    [enabled, auditDays, unclaimedDays]
  )).rows[0]?.result || {};
  return res.json({
    ok: true,
    photo_reports_retained_or_removed: photoReports.length,
    cleanup: result,
    note: enabled
      ? 'Approved retention settings were applied. Aged open reports were flagged for admin review, not automatically destroyed.'
      : 'Only expired/used tokens and old rate-limit buckets were pruned. User reports, photos, private clues and audit history were left intact because retention is disabled.'
  });
}
