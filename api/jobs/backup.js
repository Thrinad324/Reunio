import { db, config } from 'hatchable';

export const access = 'scheduler';
export const methods = ['POST'];

/**
 * Records backup readiness but deliberately never writes plaintext personal data.
 * Encryption and a protected backup destination must be configured before this is enabled.
 */
export default async function backup(req, res) {
  const enabled = String(await config.get('backup_enabled') ?? 'false').toLowerCase() === 'true';
  if (!enabled) {
    await db.query(
      "INSERT INTO backup_runs(status,record_counts,error_summary) VALUES('skipped','{}'::jsonb,'Scheduled backup is disabled pending an approved encrypted destination.')"
    );
    return res.json({ ok: true, status: 'skipped', reason: 'backup_disabled' });
  }

  await db.query(
    "INSERT INTO backup_runs(status,record_counts,error_summary) VALUES('failed','{}'::jsonb,'Backup is not started: an encrypted destination and restore-tested encryption workflow are not configured.')"
  );
  return res.status(412).json({
    ok: false,
    status: 'blocked',
    error: 'Encrypted backup destination is not configured. No database or storage data was exported.'
  });
}
