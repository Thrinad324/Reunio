(function dashboardPage() {
  'use strict';

  const { byId: $, escapeHTML: esc, toast, api, createModal, delegate, setBusy, currentUser, authClient } = window.ReunioUI;
  const editModal = createModal('edit-report-modal');
  const state = { reports: [] };

  const post = (path, body, method = 'POST') => api(path, { method, body: JSON.stringify(body) });
  const note = text => `<p class="handoff-note">${text}</p>`;
  const istDate = value => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
  };
  const istDateOnly = value => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' });
  };
  const actionButton = (action, id, label, style = 'btn-line') =>
    `<button class="btn ${style}" type="button" data-action="${action}" data-id="${Number(id)}">${label}</button>`;

  /** Next step available to the current user for a match, as HTML. */
  function matchActions(match) {
    const isOwner = match.role === 'owner';
    switch (match.status) {
      case 'recovered':
        return note('Case closed. This item has been returned.');
      case 'suggested': {
        const mine = isOwner ? match.owner_response : match.finder_response;
        if (mine === 'accepted') return note('You accepted this lead. Waiting for the other participant to respond.');
        return `<div class="match-response-actions">${actionButton('accept', match.id, 'Accept match', 'btn-lime')}${actionButton('reject', match.id, 'Not a match')}</div>`;
      }
      case 'accepted':
        return isOwner
          ? `<div class="match-response-actions">${actionButton('verify', match.id, 'Verify ownership', 'btn-lime')}</div>`
          : note('Both people accepted this lead. The owner can now verify ownership.');
      case 'verified':
        if (isOwner && match.handoff_ready) {
          return note('The finder redeemed the pickup token. Confirm that you received your item.') +
            `<div class="match-response-actions">${actionButton('confirm-receipt', match.id, 'Confirm I received it', 'btn-dark')}</div>`;
        }
        if (isOwner && match.token_issued) return note('Pickup token issued. Waiting for the finder to redeem it at the handoff.');
        if (isOwner) return `<div class="match-response-actions">${actionButton('create-token', match.id, 'Create pickup token', 'btn-dark')}</div>`;
        return match.handoff_ready
          ? note('Pickup token accepted. Waiting for the owner to confirm receipt.')
          : note('The owner will share a one-time pickup token when you meet. Redeem it below.');
      default:
        return '';
    }
  }

  function renderNotifications(data) {
    $('unread-count').textContent = (data.unread_count || 0) + ' new';
    $('notifications').innerHTML = data.notifications.length
      ? data.notifications.map(item => `
        <article class="notification-row ${item.read_at ? 'is-read' : 'is-unread'}">
          <div class="notification-copy">
            <div class="notification-meta"><span class="pill">${esc(String(item.kind).replace(/_/g, ' '))}</span><time datetime="${esc(item.created_at)}">${esc(istDate(item.created_at))} IST</time></div>
            <p>${esc(item.message)}</p>
          </div>
          ${item.read_at
            ? '<span class="read-mark">Read</span>'
            : `<button class="btn btn-line notification-read" type="button" data-action="mark-read" data-source="${esc(item.source)}" data-id="${Number(item.id)}">Mark read<span class="sr-only">: ${esc(item.message)}</span></button>`}
        </article>`).join('')
      : '<div class="dash-empty">No updates yet. Match and handoff activity will appear here.</div>';
  }

  function renderKarma(data) {
    $('karma-rank').textContent = data.rank ? 'Your rank #' + data.rank : 'Your rank —';
    $('karma-history').innerHTML = data.history.length
      ? data.history.map(item => `<div class="karma-entry"><div><strong>${esc(item.reason)}</strong><small>${esc(istDateOnly(item.created_at))} IST</small></div><span class="karma-points">${Number(item.points) > 0 ? '+' : ''}${Number(item.points)} pts</span></div>`).join('')
      : '<div class="dash-empty">Your first successful handoff will appear here.</div>';
    $('karma-leaderboard').innerHTML = data.leaderboard.length
      ? `<ol class="karma-list" aria-label="Top helpers">${data.leaderboard.map(item => `<li class="karma-entry"><div><strong>Community helper #${Number(item.rank)}</strong><small>Community contributor</small></div><span class="karma-points">${Number(item.points)} pts</span></li>`).join('')}</ol>`
      : '<div class="dash-empty">The leaderboard will grow as items are returned.</div>';
  }

  function renderReports(reports) {
    $('reports').innerHTML = reports.length
      ? reports.map((report, index) => {
          const active = ['matched', 'verified', 'recovered'].includes(report.status);
          const label = `<span class="sr-only"> ${esc(report.title)}</span>`;
          const buttons = [
            active ? '' : `<button class="btn btn-line" type="button" data-action="edit" data-index="${index}">Edit${label}</button>`,
            report.status === 'open' ? `<button class="btn btn-line" type="button" data-action="close" data-index="${index}">Close${label}</button>` : '',
            report.status === 'closed' ? `<button class="btn btn-line" type="button" data-action="reopen" data-index="${index}">Reopen${label}</button>` : '',
            `<button class="btn btn-line" type="button" data-action="delete" data-index="${index}">Delete${label}</button>`
          ].join('');
          return `<article class="dash-row report-row"><div class="report-main"><span class="pill">${esc(report.type)} · ${esc(report.status)}</span><h3>${esc(report.title)}</h3><p>${esc(report.location_name)} · ${esc(istDateOnly(report.created_at))} IST</p></div><div class="report-actions">${buttons}</div></article>`;
        }).join('')
      : '<div class="dash-empty">No reports yet. Your first case starts on the home page.</div>';
  }

  function renderMatches(matches) {
    $('matches').innerHTML = matches.length
      ? matches.map(match => `
        <article class="dash-row match-card" data-match-id="${Number(match.id)}" style="display:block" aria-label="Match ${Number(match.id)}: ${esc(match.lost_title)} and ${esc(match.found_title)}">
          <div style="display:flex;justify-content:space-between;gap:10px"><span class="pill">${esc(match.status)} · ${esc(match.role)}</span><span class="score">${Number(match.score)}% match</span></div>
          ${match.photo_url ? `<img class="match-photo" src="${esc(match.photo_url)}" alt="Photo of the found item: ${esc(match.found_title)}" loading="lazy">` : ''}
          <h3>${esc(match.lost_title)} <span aria-hidden="true">↔</span><span class="sr-only">matched with</span> ${esc(match.found_title)}</h3>
          <p>${esc(match.lost_location)} · ${esc(match.found_location)}</p>
          <p class="score-breakdown">Text ${Number(match.text_score)}% · Photo ${Number(match.image_score)}% · Location ${Number(match.location_score)}% · Time ${Number(match.time_score)}%</p>
          ${matchActions(match)}
          <div class="match-response-actions">${actionButton('flag-match', match.id, 'Report a concern')}${actionButton('block-participant', match.id, 'Block participant')}</div>
        </article>`).join('')
      : '<div class="dash-empty">No matches yet. We will keep connecting the clues.</div>';
  }

  async function init() {
    if (!await currentUser()) {
      location.href = '/login?next=' + encodeURIComponent('/dashboard');
      return;
    }
    try {
      const policy = await api('terms/status');
      if (!policy.accepted) {
        location.href = '/login?next=' + encodeURIComponent('/dashboard');
        return;
      }
    } catch (error) {
      toast(error.message || 'We could not verify the current policy acceptance.');
      return;
    }
    const regions = ['reports', 'matches', 'notifications'].map($);
    regions.forEach(region => setBusy(region, true));
    try {
      const [reports, matches, notifications, locations, karma] = await Promise.all([
        api('my-reports'), api('matches'), api('notifications'), api('locations'), api('karma')
      ]);
      state.reports = reports.reports;
      $('edit-location-suggestions').innerHTML = locations.locations.map(item => `<option value="${esc(item.name)}"></option>`).join('');
      $('my-count').textContent = reports.reports.length;
      $('match-count').textContent = matches.matches.length;
      $('karma-count').textContent = reports.karma || 0;
      renderReports(reports.reports);
      renderMatches(matches.matches);
      renderNotifications(notifications);
      renderKarma(karma);
    } catch (error) {
      toast(error.message);
    } finally {
      regions.forEach(region => setBusy(region, false));
    }
  }

  /** Runs an API action with the button disabled, then refreshes the dashboard. */
  async function run(button, task, successMessage) {
    button.disabled = true;
    try {
      const result = await task();
      const message = typeof successMessage === 'function' ? successMessage(result) : successMessage;
      if (message) toast(message);
      await init();
      return result;
    } catch (error) {
      toast(error.message);
      button.disabled = false;
      return null;
    }
  }

  function localDateTime(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  }

  function openEditReport(report) {
    $('edit-report-id').value = report.id;
    $('edit-title').value = report.title || '';
    $('edit-description').value = report.description || '';
    $('edit-category').value = report.category || '';
    $('edit-location').value = report.location_name || '';
    $('edit-occurred').value = localDateTime(report.occurred_at);
    editModal.open();
  }

  function showVerificationForm(id, button) {
    const card = button.closest('[data-match-id]');
    if (!card) return;
    button.closest('.match-response-actions')?.remove();
    const box = document.createElement('form');
    box.className = 'verify-box verify-form';
    box.setAttribute('aria-labelledby', `verify-title-${id}`);
    box.innerHTML = `
      <strong id="verify-title-${id}">Confirm the hidden details</strong>
      <p id="verify-help-${id}" class="item-meta">Enter three details you know about your item. At least two of the three must match. You have two tries for this match; repeated failed checks across the found report can lock further verification.</p>
      ${[1, 2, 3].map(n => `<label class="sr-only" for="verify-${id}-${n}">Detail ${n}</label><input class="field" id="verify-${id}-${n}" maxlength="120" placeholder="Detail ${n}" aria-describedby="verify-help-${id}" autocomplete="off" required>`).join('')}
      <button class="btn btn-dark" type="submit">Submit verification</button>
      <p class="item-meta" data-attempts role="status">2 tries for this match · up to 4 failed checks across the found report</p>`;
    card.appendChild(box);
    box.querySelector('input').focus();
    box.addEventListener('submit', async event => {
      event.preventDefault();
      const submit = box.querySelector('button');
      submit.disabled = true;
      const answers = [...box.querySelectorAll('input')].map(input => input.value);
      try {
        const result = await post('verify', { match_id: id, answers });
        toast(result.message);
        if (result.passed) {
          await init();
          return;
        }
        box.querySelector('[data-attempts]').textContent = result.attempts_remaining + ' match attempt(s) left · ' + result.found_report_attempts_remaining + ' found-report failure(s) left';
        if (result.attempts_remaining <= 0) box.querySelectorAll('input,button').forEach(input => { input.disabled = true; });
        else submit.disabled = false;
      } catch (error) {
        toast(error.message);
        submit.disabled = false;
      }
    });
  }

  async function createToken(id, button) {
    button.disabled = true;
    try {
      const result = await post('recovery', { match_id: id });
      const tokenBox = document.createElement('div');
      tokenBox.className = 'verify-box';
      tokenBox.setAttribute('role', 'region');
      tokenBox.setAttribute('aria-label', 'One-time pickup token');
      tokenBox.innerHTML = '<strong>One-time pickup token</strong><p class="item-meta">Give this token to the finder when you meet. It expires in 72 hours and can only be used once.</p><code tabindex="0" style="display:block;word-break:break-all;margin:10px 0"></code><button class="btn btn-line" type="button">Copy token</button>';
      tokenBox.querySelector('code').textContent = result.token;
      tokenBox.querySelector('button').addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(result.token);
          toast('Pickup token copied.');
        } catch {
          toast('Copy failed. Select the token and copy it manually.');
        }
      });
      button.closest('[data-match-id]').appendChild(tokenBox);
      button.remove();
      tokenBox.querySelector('code').focus();
      toast('Pickup token created. Share it with the finder.');
    } catch (error) {
      toast(error.message);
      button.disabled = false;
    }
  }

  const reportAt = button => state.reports[Number(button.dataset.index)];
  const matchId = button => Number(button.dataset.id);

  delegate($('reports'), {
    edit: button => openEditReport(reportAt(button)),
    close: button => {
      if (!confirm('Close this report? It can be reopened later if there is no active match.')) return;
      run(button, () => post('reports', { report_id: reportAt(button).id, action: 'close' }, 'PUT'), 'Report closed.');
    },
    reopen: button => run(button, () => post('reports', { report_id: reportAt(button).id, action: 'reopen' }, 'PUT'), 'Report reopened.'),
    delete: button => {
      if (!confirm('Delete this report and its stored photos? This cannot be undone.')) return;
      run(button, () => post('reports', { report_id: reportAt(button).id }, 'DELETE'), 'Report deleted.');
    }
  });

  delegate($('matches'), {
    accept: button => run(button, () => post('matches/respond', { match_id: matchId(button), response: 'accept' }), result => result.message),
    reject: button => run(button, () => post('matches/respond', { match_id: matchId(button), response: 'reject' }), result => result.message),
    verify: button => showVerificationForm(matchId(button), button),
    'create-token': button => createToken(matchId(button), button),
    'confirm-receipt': button => run(button, () => post('confirm-receipt', { match_id: matchId(button) }), result => result.message),
    'flag-match': button => {
      const noteText = prompt('Tell the project administrators what safety or accuracy concern you noticed (optional):');
      if (noteText === null) return;
      run(button, () => post('flags', { target_type: 'match', target_id: String(matchId(button)), reason: 'other', note: noteText }), result => result.message);
    },
    'block-participant': button => {
      if (!confirm('Block the other participant? You will not be paired together in future matches.')) return;
      run(button, () => post('blocks', { match_id: matchId(button) }), result => result.message);
    }
  });

  delegate($('notifications'), {
    'mark-read': button => run(button, () => post('notifications/read', { source: button.dataset.source, id: matchId(button) }))
  });

  $('edit-report-form').addEventListener('submit', async event => {
    event.preventDefault();
    const button = event.target.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      await post('reports', {
        report_id: Number($('edit-report-id').value),
        action: 'edit',
        title: $('edit-title').value,
        description: $('edit-description').value,
        category: $('edit-category').value,
        location_name: $('edit-location').value,
        occurred_at: new Date($('edit-occurred').value).toISOString()
      }, 'PUT');
      editModal.close();
      toast('Report updated.');
      await init();
    } catch (error) {
      toast(error.message);
    } finally {
      button.disabled = false;
    }
  });

  $('redeem-form').addEventListener('submit', async event => {
    event.preventDefault();
    const button = event.target.querySelector('button[type="submit"]');
    const result = await run(button, () => post('redeem', { token: $('redeem-token').value }), data => data.message);
    if (result) {
      $('redeem-token').value = '';
      button.disabled = false;
    }
  });

  $('download-my-data').addEventListener('click', async event => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      const data = await api('my-data');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'reunio-my-data.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast('Your Reunio data export is ready.');
    } catch (error) {
      toast(error.message || 'Your data export could not be created.');
    } finally {
      button.disabled = false;
    }
  });

  $('delete-my-data').addEventListener('click', async event => {
    const button = event.currentTarget;
    if (!confirm('Permanently delete your Reunio reports, photos, clues, notifications, matches and karma? This cannot be undone. Your Hatchable sign-in account will remain until the project owner removes it.')) return;
    button.disabled = true;
    try {
      const result = await post('delete-my-data', { confirm: true });
      sessionStorage.setItem('reunioDataDeleted', '1');
      toast(result.message);
      await (await authClient()).signOut();
      location.replace('/');
    } catch (error) {
      toast(error.message || 'Your Reunio data could not be deleted.');
      button.disabled = false;
    }
  });

  $('signout').addEventListener('click', async () => {
    try {
      await (await authClient()).signOut();
    } catch {
      // Fall through: the redirect below still leaves the dashboard.
    }
    location.href = '/';
  });

  init();
})();
