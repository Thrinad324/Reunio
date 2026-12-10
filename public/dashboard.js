const $ = id => document.getElementById(id);
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
}
function toast(message) {
  $('toast').textContent = message;
  $('toast').classList.add('show');
  setTimeout(() => $('toast').classList.remove('show'), 3500);
}
async function api(path, options = {}) {
  const response = await fetch('/api/' + path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.error || 'Request failed');
  return data;
}
function matchActions(match) {
  if (match.status === 'recovered') return '<p class="handoff-note">Case closed. This item has been returned.</p>';
  if (match.status === 'suggested') {
    const mine = match.role === 'owner' ? match.owner_response : match.finder_response;
    if (mine === 'accepted') return '<p class="handoff-note">You accepted this lead. Waiting for the other participant to respond.</p>';
    return `<div class="match-response-actions"><button class="btn btn-lime" onclick="respondMatch(${Number(match.id)},'accept',this)">Accept match</button><button class="btn btn-line" onclick="respondMatch(${Number(match.id)},'reject',this)">Not a match</button></div>`;
  }
  if (match.status === 'accepted' && match.role === 'owner') {
    return `<button class="btn btn-lime" style="margin-top:12px" onclick="verify(${Number(match.id)},this)">Verify ownership</button>`;
  }
  if (match.status === 'accepted' && match.role === 'finder') {
    return '<p class="handoff-note">Both people accepted this lead. The owner can now verify ownership.</p>';
  }
  if (match.role === 'owner' && match.status === 'verified' && match.handoff_ready) {
    return `<p class="handoff-note">The finder presented the pickup token. Confirm that you received your item.</p><button class="btn btn-dark" style="margin-top:10px" onclick="confirmReceipt(${Number(match.id)},this)">Confirm I received it</button>`;
  }
  if (match.role === 'owner' && match.status === 'verified' && match.token_issued) {
    return '<p class="handoff-note">Pickup token issued. Waiting for the finder to present it at the campus handoff desk.</p>';
  }
  if (match.role === 'owner' && match.status === 'verified') {
    return `<button class="btn btn-dark" style="margin-top:12px" onclick="createToken(${Number(match.id)},this)">Create pickup token</button>`;
  }
  if (match.role === 'finder' && match.status === 'verified' && match.handoff_ready) {
    return '<p class="handoff-note">Pickup token accepted. Waiting for the owner to confirm receipt.</p>';
  }
  if (match.role === 'finder' && match.status === 'verified') {
    return '<p class="handoff-note">The owner will issue a one-time pickup token. Present it at the campus handoff desk.</p>';
  }
  return '';
}
function renderNotifications(data) {
  $('unread-count').textContent = (data.unread_count || 0) + ' new';
  $('notifications').innerHTML = data.notifications.length
    ? data.notifications.map(item => `<article class="notification-row ${item.read_at ? 'is-read' : 'is-unread'}"><div class="notification-copy"><div class="notification-meta"><span class="pill">${esc(item.kind.replace(/_/g,' '))}</span><time>${esc(new Date(item.created_at).toLocaleString())}</time></div><p>${esc(item.message)}</p></div>${item.read_at ? '<span class="read-mark">Read</span>' : `<button class="btn btn-line notification-read" onclick="markNotification('${esc(item.source)}','${esc(item.id)}',this)">Mark read</button>`}</article>`).join('')
    : '<div class="dash-empty">No updates yet. Match and handoff activity will appear here.</div>';
}
function renderKarma(data) {
  $('karma-rank').textContent = data.rank ? 'Your rank #' + data.rank : 'Your rank —';
  $('karma-history').innerHTML = data.history.length
    ? data.history.map(item => `<div class="karma-entry"><div><strong>${esc(item.reason)}</strong><small>${esc(new Date(item.created_at).toLocaleDateString())}</small></div><span class="karma-points">${Number(item.points) > 0 ? '+' : ''}${Number(item.points)} pts</span></div>`).join('')
    : '<div class="dash-empty">Your first successful handoff will appear here.</div>';
  $('karma-leaderboard').innerHTML = data.leaderboard.length
    ? data.leaderboard.map(item => `<div class="karma-entry"><div><strong>Campus helper #${Number(item.rank)}</strong><small>Community contributor</small></div><span class="karma-points">${Number(item.points)} pts</span></div>`).join('')
    : '<div class="dash-empty">The leaderboard will grow as items are returned.</div>';
}
function localDateTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0,16);
}
function openEditReport(report) {
  $('edit-report-id').value = report.id;
  $('edit-title').value = report.title || '';
  $('edit-description').value = report.description || '';
  $('edit-category').value = report.category || '';
  $('edit-location').value = report.location_name || '';
  $('edit-occurred').value = localDateTime(report.occurred_at);
  $('edit-report-modal').classList.add('open');
  document.body.style.overflow = 'hidden';
}
function closeEditReport() {
  $('edit-report-modal').classList.remove('open');
  document.body.style.overflow = '';
}
async function closeOwnReport(id, button) {
  if (!confirm('Close this report? It can be reopened later if there is no active match.')) return;
  button.disabled = true;
  try {
    await api('reports', { method: 'PUT', body: JSON.stringify({ report_id: id, action: 'close' }) });
    toast('Report closed.');
    await init();
  } catch (error) {
    toast(error.message);
    button.disabled = false;
  }
}
async function reopenOwnReport(id, button) {
  button.disabled = true;
  try {
    await api('reports', { method: 'PUT', body: JSON.stringify({ report_id: id, action: 'reopen' }) });
    toast('Report reopened.');
    await init();
  } catch (error) {
    toast(error.message);
    button.disabled = false;
  }
}
async function deleteOwnReport(id, button) {
  if (!confirm('Delete this report and its stored photos? This cannot be undone.')) return;
  button.disabled = true;
  try {
    await api('reports', { method: 'DELETE', body: JSON.stringify({ report_id: id }) });
    toast('Report deleted.');
    await init();
  } catch (error) {
    toast(error.message);
    button.disabled = false;
  }
}
async function init() {
  const session = await hatchable.auth.getSession();
  if (!session?.user) {
    location.href = '/login?next=' + encodeURIComponent('/dashboard');
    return;
  }
  try {
    const [reports, matches, notifications, locations, karma] = await Promise.all([
      api('my-reports'), api('matches'), api('notifications'), api('locations'), api('karma')
    ]);
    $('edit-location').innerHTML = locations.locations.map(item => `<option value="${esc(item.name)}">${esc(item.name)}</option>`).join('');
    $('my-count').textContent = reports.reports.length;
    $('match-count').textContent = matches.matches.length;
    $('karma-count').textContent = reports.karma || 0;
    $('reports').innerHTML = reports.reports.length
      ? reports.reports.map((report, index) => {
          const active = ['matched','verified','recovered'].includes(report.status);
          const edit = !active ? `<button class="btn btn-line" data-edit-index="${index}">Edit</button>` : '';
          const close = report.status === 'open' ? `<button class="btn btn-line" data-close-index="${index}">Close</button>` : '';
          const reopen = report.status === 'closed' ? `<button class="btn btn-line" data-reopen-index="${index}">Reopen</button>` : '';
          return `<article class="dash-row report-row"><div class="report-main"><span class="pill">${esc(report.type)} · ${esc(report.status)}</span><h3>${esc(report.title)}</h3><p>${esc(report.location_name)} · ${new Date(report.created_at).toLocaleDateString()}</p></div><div class="report-actions">${edit}${close}${reopen}<button class="btn btn-line" data-delete-index="${index}">Delete</button></div></article>`;
        }).join('')
      : '<div class="dash-empty">No reports yet. Your first case starts on the home page.</div>';
    document.querySelectorAll('[data-edit-index]').forEach(button => button.addEventListener('click', () => openEditReport(reports.reports[Number(button.dataset.editIndex)])));
    document.querySelectorAll('[data-close-index]').forEach(button => button.addEventListener('click', () => closeOwnReport(reports.reports[Number(button.dataset.closeIndex)].id, button)));
    document.querySelectorAll('[data-reopen-index]').forEach(button => button.addEventListener('click', () => reopenOwnReport(reports.reports[Number(button.dataset.reopenIndex)].id, button)));
    document.querySelectorAll('[data-delete-index]').forEach(button => button.addEventListener('click', () => deleteOwnReport(reports.reports[Number(button.dataset.deleteIndex)].id, button)));
    $('matches').innerHTML = matches.matches.length
      ? matches.matches.map(match => `<article class="dash-row match-card" data-match-id="${Number(match.id)}" style="display:block"><div style="display:flex;justify-content:space-between;gap:10px"><span class="pill">${esc(match.status)} · ${esc(match.role)}</span><span class="score">${Number(match.score)}% match</span></div>${match.photo_url ? `<img class="match-photo" src="${esc(match.photo_url)}" alt="Found item photo" loading="lazy">` : ''}<h3>${esc(match.lost_title)} ↔ ${esc(match.found_title)}</h3><p>${esc(match.lost_location)} · ${esc(match.found_location)}</p><p class="score-breakdown">Text ${Number(match.text_score)}% · Photo ${Number(match.image_score)}% · Location ${Number(match.location_score)}% · Time ${Number(match.time_score)}%</p>${matchActions(match)}</article>`).join('')
      : '<div class="dash-empty">No matches yet. We will keep connecting the clues.</div>';
    renderNotifications(notifications);
    renderKarma(karma);
  } catch (error) {
    toast(error.message);
  }
}
async function respondMatch(id, response, button) {
  button.disabled = true;
  try {
    const result = await api('matches/respond', { method: 'POST', body: JSON.stringify({ match_id: id, response }) });
    toast(result.message);
    await init();
  } catch (error) {
    toast(error.message);
    button.disabled = false;
  }
}
async function markNotification(source, id, button) {
  button.disabled = true;
  try {
    await api('notifications/read', { method: 'POST', body: JSON.stringify({ source, id: Number(id) }) });
    await init();
  } catch (error) {
    toast(error.message);
    button.disabled = false;
  }
}
async function verify(id, button) {
  const card = button.closest('[data-match-id]');
  if (!card || Number(card.dataset.matchId) !== Number(id)) return;
  button.remove();
  const box = document.createElement('div');
  box.className = 'verify-box';
  box.innerHTML = '<strong>Confirm the hidden details</strong><p style="font-size:11px;color:#68766f">Enter the three details you know about your item. At least two of the three must match. You have two attempts in total.</p><form class="verify-form"><input class="field" maxlength="120" placeholder="Detail 1" required><input class="field" maxlength="120" placeholder="Detail 2" required><input class="field" maxlength="120" placeholder="Detail 3" required><button class="btn btn-dark">Submit verification</button><p class="item-meta" data-attempts>2 attempts remaining</p></form>';
  card.appendChild(box);
  box.querySelector('form').onsubmit = async event => {
    event.preventDefault();
    const submit = event.target.querySelector('button');
    submit.disabled = true;
    const answers = [...event.target.querySelectorAll('input')].map(input => input.value);
    try {
      const result = await api('verify', { method: 'POST', body: JSON.stringify({ match_id: id, answers }) });
      if (result.passed) {
        toast(result.message);
        await init();
      } else {
        box.querySelector('[data-attempts]').textContent = result.attempts_remaining + ' attempt(s) remaining';
        toast(result.message);
        if (result.attempts_remaining <= 0) {
          event.target.querySelectorAll('input,button').forEach(input => input.disabled = true);
        } else {
          submit.disabled = false;
        }
      }
    } catch (error) {
      toast(error.message);
      submit.disabled = false;
    }
  };
}
async function createToken(id, button) {
  button.disabled = true;
  try {
    const result = await api('recovery', { method: 'POST', body: JSON.stringify({ match_id: id }) });
    const card = button.closest('[data-match-id]');
    const tokenBox = document.createElement('div');
    tokenBox.className = 'verify-box';
    tokenBox.innerHTML = '<strong>One-time pickup token</strong><p class="item-meta">Give this token to the finder. It expires in 72 hours and can only be used once.</p><code style="display:block;word-break:break-all;margin:10px 0"></code><button class="btn btn-line" type="button">Copy token</button>';
    tokenBox.querySelector('code').textContent = result.token;
    tokenBox.querySelector('button').onclick = async () => {
      await navigator.clipboard.writeText(result.token);
      toast('Pickup token copied.');
    };
    card.appendChild(tokenBox);
    toast('Pickup token created. Share it with the finder.');
  } catch (error) {
    toast(error.message);
    button.disabled = false;
  }
}
async function confirmReceipt(id, button) {
  button.disabled = true;
  try {
    const result = await api('confirm-receipt', { method: 'POST', body: JSON.stringify({ match_id: id }) });
    toast(result.message);
    await init();
  } catch (error) {
    toast(error.message);
    button.disabled = false;
  }
}
$('edit-report-form').onsubmit = async event => {
  event.preventDefault();
  const button = event.target.querySelector('button[type="submit"],button:not([type])');
  if (button) button.disabled = true;
  try {
    await api('reports', { method: 'PUT', body: JSON.stringify({
      report_id: Number($('edit-report-id').value),
      action: 'edit',
      title: $('edit-title').value,
      description: $('edit-description').value,
      category: $('edit-category').value,
      location_name: $('edit-location').value,
      occurred_at: new Date($('edit-occurred').value).toISOString()
    }) });
    closeEditReport();
    toast('Report updated.');
    await init();
  } catch (error) {
    toast(error.message);
    if (button) button.disabled = false;
  }
};
$('edit-report-modal').addEventListener('click', event => {
  if (event.target.id === 'edit-report-modal') closeEditReport();
});
$('redeem-form').onsubmit = async event => {
  event.preventDefault();
  try {
    const result = await api('redeem', { method: 'POST', body: JSON.stringify({ token: $('redeem-token').value }) });
    toast(result.message);
    $('redeem-token').value = '';
    await init();
  } catch (error) {
    toast(error.message);
  }
};
$('signout').onclick = async () => {
  await hatchable.auth.signOut();
  location.href = '/';
};
init();
