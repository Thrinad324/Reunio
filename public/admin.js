(function adminPage() {
  'use strict';

  const { byId: $, escapeHTML: esc, toast, api, delegate } = window.ReunioUI;
  const dateText = value => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
  };
  const cells = values => values.map(value => `<td>${value}</td>`).join('');
  const action = (name, id, label, context) =>
    `<button class="btn btn-line" type="button" data-action="${esc(name)}" data-id="${esc(id)}"><span>${esc(label)}</span><span class="sr-only"> ${esc(context)}</span></button>`;

  function render(data) {
    const counts = data.counts || {};
    $('stats').innerHTML = [
      ['TOTAL REPORTS', counts.reports], ['OPEN', counts.open], ['MATCHED', counts.matched],
      ['VERIFIED', counts.verified], ['RECOVERED', counts.recovered], ['VERIFICATION LOCKS', data.verification_locks || 0],
      ['OPEN FLAGS', (data.flags || []).filter(flag => flag.status === 'open').length]
    ].map(([label, value]) => `<div class="card ops-stat"><strong>${esc(value ?? 0)}</strong><span>${esc(label)}</span></div>`).join('');

    $('rows').innerHTML = (data.recent || []).map(report => {
      const stateAction = report.is_hidden ? action('restore', report.id, 'Restore', 'report #' + report.id) : action('hide', report.id, 'Hide', 'report #' + report.id);
      return `<tr>${cells([
        '#' + esc(report.id), esc(report.type), esc(report.title), esc(report.category), esc(report.location_name),
        esc(report.status), esc(dateText(report.created_at)),
        `<div class="ops-actions">${stateAction}${action('delete', report.id, 'Delete', 'report #' + report.id)}</div>`
      ])}</tr>`;
    }).join('') || '<tr><td colspan="8">No reports yet.</td></tr>';

    $('matches').innerHTML = (data.matches || []).map(match => `<tr>${cells([
      '#' + esc(match.id), esc(match.lost_title), esc(match.found_title), esc(match.status), esc(match.score) + '%',
      `<div class="ops-actions">${action('unmatch', match.id, 'Unmatch', 'match #' + match.id)}${action('force-close', match.id, 'Force close', 'match #' + match.id)}</div>`
    ])}</tr>`).join('') || '<tr><td colspan="6">No matches yet.</td></tr>';

    $('flags').innerHTML = (data.flags || []).map(flag => `<tr>${cells([
      '#' + esc(flag.id), esc(flag.target_type) + ' · ' + esc(flag.target_id),
      esc(String(flag.reason).replace(/_/g, ' ')), esc(flag.note || '—'), esc(dateText(flag.created_at)),
      flag.status === 'open'
        ? `<div class="ops-actions">${action('review-flag', flag.id, 'Mark reviewed', 'flag #' + flag.id)}${action('dismiss-flag', flag.id, 'Dismiss', 'flag #' + flag.id)}</div>`
        : esc(flag.status)
    ])}</tr>`).join('') || '<tr><td colspan="6">No reports in the moderation queue.</td></tr>';

    $('support').innerHTML = (data.support_requests || []).map(ticket => `<tr>${cells([
      '#' + esc(ticket.id), esc(ticket.user_id), esc(ticket.category), esc(ticket.message), esc(dateText(ticket.created_at)),
      ticket.status === 'open' ? action('resolve-support', ticket.id, 'Mark resolved', 'support ticket #' + ticket.id) : esc(ticket.status)
    ])}</tr>`).join('') || '<tr><td colspan="6">No support requests yet.</td></tr>';

    $('karma').innerHTML = (data.karma || []).length
      ? `<ol class="karma-list">${data.karma.map(row => `<li class="karma-row"><span>Community helper #${esc(row.rank)}</span><strong>${esc(row.points)} pts</strong></li>`).join('')}</ol>`
      : '<p>No karma awarded yet.</p>';

    $('audit').innerHTML = (data.audit_events || []).map(event => `<tr>${cells([
      esc(event.actor_id || 'System'), esc(event.action), esc(event.target_type) + ' · ' + esc(event.target_id || '—'), esc(dateText(event.created_at))
    ])}</tr>`).join('') || '<tr><td colspan="4">No audit events available.</td></tr>';

    const retention = data.retention || {};
    $('retention-status').textContent = retention.enabled
      ? `Automatic retention is enabled. Draft settings: ${Number(retention.unclaimed_days)} days for ageing open reports and ${Number(retention.photo_retention_days)} days for recovered-case photos. Confirm project-owner approval and policy text before relying on these values.`
      : 'Automatic retention cleanup is disabled. The 90-day unclaimed, 180-day photo and 365-day audit settings are placeholders pending project-owner approval.';
    const backup = data.backup || {};
    $('backup-status').textContent = backup.enabled
      ? 'Backup setting is on, but the scheduled encrypted-backup destination is not yet configured. Verify the latest backup run before relying on recovery.'
      : 'Scheduled backups are disabled. No personal-data backup is being written. Configure an encrypted destination and restore test before enabling this setting. ' + (backup.runs || []).length + ' backup run record(s) on file.';
  }

  async function load() {
    try {
      render(await api('admin/overview'));
    } catch (error) {
      $('error').hidden = false;
      $('error').textContent = [401, 403].includes(error.status)
        ? 'This operations page is only for invited Reunio project administrators. Sign in with an administrator account, or return to the site.'
        : error.message;
    }
  }

  async function moderate(target, request, question, success) {
    if (question && !confirm(question)) return;
    target.disabled = true;
    try {
      const result = await api('admin/moderate', { method: request.method || 'POST', body: JSON.stringify(request.body) });
      toast(result.message || success);
      await load();
    } catch (error) {
      toast(error.message);
      target.disabled = false;
    }
  }

  delegate($('rows'), {
    hide: target => moderate(target, { body: { report_id: Number(target.dataset.id), action: 'hide' } }, 'Hide this report from public listings?', 'Report hidden.'),
    restore: target => moderate(target, { body: { report_id: Number(target.dataset.id), action: 'restore' } }, 'Restore this report to eligible listings?', 'Report restored.'),
    delete: target => moderate(target, { method: 'DELETE', body: { report_id: Number(target.dataset.id) } }, 'Permanently delete this report and its photos?', 'Report deleted.')
  });
  delegate($('matches'), {
    unmatch: target => moderate(target, { body: { match_id: Number(target.dataset.id), action: 'unmatch' } }, 'Remove this suggested match?', 'Match removed.'),
    'force-close': target => moderate(target, { body: { match_id: Number(target.dataset.id), action: 'force_close' } }, 'Force-close this case without recovery karma?', 'Case closed.')
  });
  delegate($('flags'), {
    'review-flag': target => moderate(target, { body: { flag_id: Number(target.dataset.id), action: 'resolve_flag', status: 'reviewed' } }, null, 'Flag reviewed.'),
    'dismiss-flag': target => moderate(target, { body: { flag_id: Number(target.dataset.id), action: 'dismiss_flag', status: 'dismissed' } }, 'Dismiss this moderation flag?', 'Flag dismissed.')
  });
  delegate($('support'), {
    'resolve-support': target => moderate(target, { body: { request_id: Number(target.dataset.id), action: 'resolve_support' } }, 'Mark this support request as resolved?', 'Support request resolved.')
  });

  load();
})();