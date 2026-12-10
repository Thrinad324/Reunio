import { db } from 'hatchable';
import { mutationAllowed, CURRENT_POLICY_VERSION } from 'lib/security.js';
import { fail } from 'lib/http.js';

export const access = 'user';
export const methods = ['POST'];

/** Records acceptance of the currently displayed draft policy version. */
export default async function acceptTerms(req, res) {
  if (!await mutationAllowed(req, res)) return undefined;
  if (req.body?.version !== CURRENT_POLICY_VERSION || req.body?.accepted !== true) {
    return fail(res, 400, 'Please accept the current Terms and Privacy notice to continue.');
  }
  await db.query('SELECT save_terms_acceptance($1,$2)', [req.user.id, CURRENT_POLICY_VERSION]);
  res.setHeader('Cache-Control', 'private, no-store');
  return res.json({ ok: true, version: CURRENT_POLICY_VERSION });
}
