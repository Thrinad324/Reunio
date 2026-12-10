import { db, email } from 'hatchable';

const APP_URL = 'https://the-lost-found-xkve.hatchable.site';

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

export async function sendTransactionalToUsers(userIds, subject, message) {
  const ids = [...new Set((userIds || []).filter(Boolean))];
  if (!ids.length) return false;
  try {
    const result = await db.query(
      'SELECT email FROM users WHERE id=ANY($1) AND email IS NOT NULL',
      [ids]
    );
    const addresses = [...new Set(result.rows.map(row => row.email).filter(Boolean))];
    if (!addresses.length) return false;
    await email.send({
      to: addresses,
      subject,
      html: '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:28px;color:#14241f"><p style="font-size:11px;letter-spacing:2px;color:#557f3d">LOST &amp; FOUND DETECTIVE</p><h1 style="font-size:24px">' + escapeHtml(subject) + '</h1><p style="font-size:15px;line-height:1.7">' + escapeHtml(message) + '</p><p><a href="' + APP_URL + '/dashboard" style="display:inline-block;background:#c7f36b;color:#14241f;padding:12px 18px;border-radius:24px;text-decoration:none;font-weight:bold">Open your dashboard</a></p><p style="font-size:11px;color:#68766f">Private ownership details are never included in these emails.</p></div>',
      text: subject + '\n\n' + message + '\n\nOpen your dashboard: ' + APP_URL + '/dashboard\n\nPrivate ownership details are never included in these emails.'
    });
    return true;
  } catch (error) {
    // In-app notifications remain available if the plan's email allowlist or quota blocks delivery.
    console.error('Transactional email delivery failed', {
      status: error?.status || null,
      code: error?.body?.code || error?.code || null,
      message: String(error?.message || 'Unknown email delivery error').slice(0, 300)
    });
    return false;
  }
}
