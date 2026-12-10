import { db, config } from 'hatchable';

export const access = 'admin';
export const methods = ['GET'];

const COUNTS_SQL = `
  SELECT count(*)::int AS reports,
         count(*) FILTER (WHERE status='open')::int AS open,
         count(*) FILTER (WHERE status='matched')::int AS matched,
         count(*) FILTER (WHERE status='verified')::int AS verified,
         count(*) FILTER (WHERE status='recovered')::int AS recovered
  FROM reports`;

const RECENT_SQL = `
  SELECT r.id, r.type, r.title, r.category, r.location_name, r.created_at, r.is_hidden,
         CASE
           WHEN EXISTS (SELECT 1 FROM matches m WHERE (m.lost_report_id=r.id OR m.found_report_id=r.id) AND m.status='recovered') THEN 'recovered'
           WHEN EXISTS (SELECT 1 FROM matches m WHERE (m.lost_report_id=r.id OR m.found_report_id=r.id) AND m.status='verified') THEN 'verified'
           WHEN EXISTS (SELECT 1 FROM matches m WHERE (m.lost_report_id=r.id OR m.found_report_id=r.id) AND m.status IN ('suggested','accepted')) THEN 'matched'
           ELSE r.status
         END AS status
  FROM reports r
  ORDER BY r.created_at DESC
  LIMIT 20`;

const MATCHES_SQL = `
  SELECT m.id, m.status, m.score, l.title AS lost_title, f.title AS found_title, m.created_at
  FROM matches m
  JOIN reports l ON l.id=m.lost_report_id
  JOIN reports f ON f.id=m.found_report_id
  ORDER BY m.created_at DESC
  LIMIT 20`;

const KARMA_SQL = `
  SELECT row_number() OVER (ORDER BY points DESC) AS rank, points
  FROM (SELECT beneficiary_id, sum(points)::int AS points FROM karma_awards GROUP BY beneficiary_id ORDER BY points DESC LIMIT 10) top_helpers
  ORDER BY points DESC`;

/** Project-administrator overview, with privacy-safe audit data and operational readiness signals. */
export default async function overview(req, res) {
  const [counts, recent, matches, karma, flags, supportRequests, auditEvents, backupRuns, locks, retentionEnabled, unclaimedDays, photoRetentionDays, backupEnabled] = await Promise.all([
    db.query(COUNTS_SQL),
    db.query(RECENT_SQL),
    db.query(MATCHES_SQL),
    db.query(KARMA_SQL),
    db.query('SELECT * FROM admin_moderation_flags() LIMIT 50'),
    db.query('SELECT * FROM admin_support_requests() LIMIT 100'),
    db.query('SELECT id,actor_id,action,target_type,target_id,created_at FROM audit_events ORDER BY created_at DESC LIMIT 50'),
    db.query('SELECT id,status,record_counts,error_summary,created_at FROM backup_runs ORDER BY created_at DESC LIMIT 10'),
    db.query('SELECT count(*)::int AS locked_reports FROM found_report_verification_limits WHERE locked_at IS NOT NULL'),
    config.get('retention_enabled'),
    config.get('unclaimed_days'),
    config.get('photo_retention_days'),
    config.get('backup_enabled')
  ]);
  res.setHeader('Cache-Control', 'private, no-store');
  return res.json({
    counts: counts.rows[0],
    recent: recent.rows,
    matches: matches.rows,
    karma: karma.rows,
    flags: flags.rows,
    support_requests: supportRequests.rows,
    audit_events: auditEvents.rows,
    verification_locks: Number(locks.rows[0]?.locked_reports || 0),
    retention: {
      enabled: String(retentionEnabled ?? 'false').toLowerCase() === 'true',
      unclaimed_days: Number(unclaimedDays || 90),
      photo_retention_days: Number(photoRetentionDays || 180),
      requires_project_owner_approval: true
    },
    backup: {
      enabled: String(backupEnabled ?? 'false').toLowerCase() === 'true',
      runs: backupRuns.rows,
      note: 'Automated encrypted backup remains disabled until a protected destination and encryption method are approved.'
    },
    staff_access_note: 'Staff and moderation access is currently limited to invited Hatchable project administrators. Verify that a second administrator is assigned in Hatchable Console.'
  });
}
