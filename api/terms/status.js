import { db } from 'hatchable';
import { CURRENT_POLICY_VERSION } from 'lib/security.js';

export const access = 'user';
export const methods = ['GET'];

/** Checks whether the signed-in user accepted the current displayed policy version. */
export default async function termsStatus(req, res) {
  const result = await db.query(
    'SELECT EXISTS(SELECT 1 FROM terms_acceptances WHERE user_id=$1 AND version=$2) AS accepted',
    [req.user.id, CURRENT_POLICY_VERSION]
  );
  res.setHeader('Cache-Control', 'private, no-store');
  return res.json({ accepted: Boolean(result.rows[0]?.accepted), version: CURRENT_POLICY_VERSION });
}
