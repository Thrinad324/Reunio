import { db } from 'hatchable';
import { requirePolicyAcceptance } from 'lib/security.js';

export const access = 'user';
export const methods = ['GET'];

/** The signed-in user's own reports and karma total. */
export default async function myReports(req, res) {
  if (!await requirePolicyAcceptance(req.user.id, res)) return undefined;
  const [reports, summary] = await Promise.all([
    db.query('SELECT * FROM list_user_reports($1)', [req.user.id]),
    db.query('SELECT karma_user_summary($1) AS summary', [req.user.id])
  ]);
  return res.json({ reports: reports.rows, karma: Number(summary.rows[0]?.summary?.total || 0) });
}
