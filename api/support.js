import { db } from 'hatchable';
import { mutationAllowed, requirePolicyAcceptance, reserveUserDailyLimit, containsPersonalData } from 'lib/security.js';
import { fail } from 'lib/http.js';

export const access = 'user';
export const methods = ['POST'];

const CATEGORIES = ['account','report','matching','safety','privacy','other'];

/** Creates an authenticated support ticket; contact details are taken from the account, not typed into the message. */
export default async function support(req, res) {
  if (!await mutationAllowed(req, res)) return undefined;
  if (!await requirePolicyAcceptance(req.user.id, res)) return undefined;
  const category = String(req.body?.category || 'other');
  const message = String(req.body?.message || '').trim();
  if (!CATEGORIES.includes(category) || !message || message.length > 1000) {
    return fail(res, 400, 'Choose a topic and enter a message of up to 1,000 characters.');
  }
  if (containsPersonalData(message)) {
    return fail(res, 400, 'Please do not include phone numbers, email addresses or identity numbers. Your signed-in account identifies your request.');
  }
  if (!await reserveUserDailyLimit(req.user.id, 'support', 5)) {
    res.setHeader('Retry-After', '3600');
    return fail(res, 429, 'Daily support request limit reached. Please try again tomorrow.');
  }
  const result = await db.query(
    'INSERT INTO support_requests(user_id,category,message) VALUES($1,$2,$3) RETURNING id,created_at',
    [req.user.id, category, message]
  );
  res.setHeader('Cache-Control', 'private, no-store');
  return res.status(201).json({ ok: true, ticket_id: result.rows[0].id, message: 'Your request has been sent to the protected Reunio admin queue.' });
}
