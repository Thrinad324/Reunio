(function helpPage() {
  'use strict';
  const $ = id => document.getElementById(id);
  const { api, currentUser, toast } = window.ReunioUI;

  $('support-form').addEventListener('submit', async event => {
    event.preventDefault();
    const button = $('support-submit');
    const message = $('support-message').value.trim();
    if (!message) return;
    button.disabled = true;
    $('support-status').textContent = 'Sending your request…';
    try {
      if (!await currentUser()) {
        sessionStorage.setItem('reunioSupportDraft', JSON.stringify({
          category: $('support-category').value,
          message
        }));
        location.href = '/login?next=' + encodeURIComponent('/help.html');
        return;
      }
      const result = await api('support', {
        method: 'POST',
        body: JSON.stringify({ category: $('support-category').value, message })
      });
      $('support-form').reset();
      $('support-status').textContent = 'Request #' + result.ticket_id + ' sent. Project administrators can review it in the protected queue.';
      toast(result.message);
    } catch (error) {
      $('support-status').textContent = error.message || 'Your request could not be sent.';
    } finally {
      button.disabled = false;
    }
  });

  try {
    const raw = sessionStorage.getItem('reunioSupportDraft');
    if (raw) {
      const draft = JSON.parse(raw);
      $('support-category').value = draft.category || 'other';
      $('support-message').value = String(draft.message || '').slice(0, 1000);
      sessionStorage.removeItem('reunioSupportDraft');
      $('support-status').textContent = 'Your saved message is ready. Review it and submit below.';
      $('support-message').focus();
    }
  } catch {
    sessionStorage.removeItem('reunioSupportDraft');
  }
})();