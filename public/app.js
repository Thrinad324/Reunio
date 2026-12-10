(function homePage() {
  'use strict';

  const { byId: $, escapeHTML, toast, api, createModal, setBusy, currentUser } = window.ReunioUI;
  const modal = createModal('report-modal');
  const CLUE_IDS = ['clue-one', 'clue-two', 'clue-three'];
  const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
  const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
  const SUBMIT_LABEL = 'Submit report <span aria-hidden="true">↗</span>';
  let photoPreviewUrl = null;
  /** Gemini's description of the current photo, reused when the report is saved. */
  let identifiedDescription = '';

  function localDateOffsetIso(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : date.toISOString();
  }

  function revokePhotoPreview() {
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    photoPreviewUrl = null;
    $('photo-preview').removeAttribute('src');
    $('photo-preview-wrap').hidden = true;
  }

  function updatePhotoPreview() {
    revokePhotoPreview();
    identifiedDescription = '';
    const file = $('photo').files[0];
    if (!file) return;
    photoPreviewUrl = URL.createObjectURL(file);
    $('photo-preview').src = photoPreviewUrl;
    $('photo-preview-wrap').hidden = false;
  }
  const ITEM_ICONS = {
    Phone: '📱', Laptop: '💻', Headphones: '🎧', 'Water Bottle': '🧴',
    'Book / Notebook': '📓', Keys: '🔑', 'Wallet / Purse': '👛',
    'Bag / Backpack': '🎒', 'ID Card': '🪪', Watch: '⌚'
  };

  const isFoundReport = () => $('report-type').value === 'found';
  const modalTitle = type => (type === 'lost' ? 'Report a lost item' : 'Report a found item');

  function updateClueFields() {
    const found = isFoundReport();
    $('clue-heading').textContent = found
      ? 'Hidden details only the true owner would know (required)'
      : 'Optional extra context (not used to verify ownership)';
    $('clue-help').textContent = found
      ? 'Add three details you can observe but do not reveal publicly. The owner must describe at least two correctly.'
      : 'You can leave these blank. Ownership checks use the finder’s hidden details, not clues written on a lost report.';
    CLUE_IDS.forEach((id, index) => {
      $(id).required = found;
      $(id).placeholder = found ? 'Hidden detail ' + (index + 1) : 'Optional context';
    });
  }

  function openReport(type) {
    $('report-type').value = type;
    $('modal-title').textContent = modalTitle(type);
    updateClueFields();
    modal.open();
  }

  function itemIcon(category) {
    return `<span class="item-icon" aria-hidden="true">${ITEM_ICONS[category] || '✳'}</span>`;
  }

  function renderReportCard(item, index) {
    const date = new Date(item.item_date || item.created_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' });
    const visual = item.thumbnail_url
      ? `<img src="${escapeHTML(item.thumbnail_url)}" alt="Blurred photo of the found ${escapeHTML(item.category)}" loading="lazy" width="420" height="315">`
      : itemIcon(item.category);
    return `
      <article class="card item-card">
        <div class="item-visual">${visual}</div>
        <div class="item-body">
          <span class="pill">${escapeHTML(item.category)}</span>
          <h3>${escapeHTML(item.title)}</h3>
          <div class="item-meta">${escapeHTML(item.location_name)} · <time datetime="${escapeHTML(item.item_date || '')}">${escapeHTML(date)}</time></div>
          <div class="match-response-actions"><button class="btn btn-line item-action" type="button" data-mine-index="${index}" aria-label="This might be mine: ${escapeHTML(item.title)}">This might be mine <span aria-hidden="true">↗</span></button><button class="btn btn-line" type="button" data-flag-index="${index}" aria-label="Report this listing">Report listing</button></div>
        </div>
      </article>`;
  }

  const EMPTY_LISTING = '<article class="card item-card"><div class="item-body"><span class="pill">NO MATCHING FINDS</span><h3>No items in this view.</h3><div class="item-meta">Try another category or area.</div></div></article>';

  let listedReports = [];
  async function loadReports() {
    const grid = $('listing-grid');
    setBusy(grid, true);
    try {
      const params = new URLSearchParams();
      if ($('filter-category').value) params.set('category', $('filter-category').value);
      if ($('filter-location').value) params.set('location', $('filter-location').value);
      const query = params.toString();
      const { reports, sensitive_counts: sensitiveCounts = [] } = await api('reports' + (query ? '?' + query : ''));
      listedReports = reports;
      grid.innerHTML = reports.length ? reports.map(renderReportCard).join('') : EMPTY_LISTING;
      const privateCountNote = sensitiveCounts.length
        ? ' ' + sensitiveCounts.map(item => Number(item.item_count) + ' ' + escapeHTML(item.category) + (Number(item.item_count) === 1 ? ' reported privately' : ' reported privately')).join(' · ') + '. Sign in to review your own reports or contact the Reunio project support queue.'
        : '';
      $('listing-note').textContent = reports.length
        ? `${reports.length} found item${reports.length === 1 ? '' : 's'} shown. Private clues and full-resolution photos stay hidden.` + privateCountNote
        : 'Filters apply to public found-item details only.' + privateCountNote;
    } catch {
      $('listing-note').textContent = 'Live listings are temporarily unavailable.';
    } finally {
      setBusy(grid, false);
    }
  }

  function applyLostPrefill(data) {
    openReport('lost');
    $('category').value = data.category || '';
    $('title').value = data.title || '';
    $('description').value = data.description || '';
    $('location').value = data.location_name || '';
    $('occurred').value = '';
    toast('Review the suggested item details and add when you lost it.');
  }

  function redirectToLogin() {
    location.href = '/login?next=' + encodeURIComponent('/');
  }

  async function prefillLostReport(item) {
    const data = {
      category: item.category,
      title: item.title,
      location_name: item.location_name,
      description: 'Possible match: ' + item.title + ' was reported at ' + item.location_name + '. Please confirm the details and add anything unique to your item.'
    };
    if (!await currentUser()) {
      sessionStorage.setItem('lostReportPrefill', JSON.stringify(data));
      redirectToLogin();
      return;
    }
    applyLostPrefill(data);
  }

  async function restoreLostPrefill() {
    try {
      if (!await currentUser()) return;
      const raw = sessionStorage.getItem('lostReportPrefill');
      if (raw) {
        sessionStorage.removeItem('lostReportPrefill');
        applyLostPrefill(JSON.parse(raw));
      }
      const flagId = sessionStorage.getItem('reunioFlagTarget');
      if (flagId) {
        sessionStorage.removeItem('reunioFlagTarget');
        const note = prompt('Tell the project administrators why this listing should be reviewed (optional):');
        if (note !== null) {
          const result = await api('flags', {
            method: 'POST',
            body: JSON.stringify({ target_type: 'report', target_id: String(flagId), reason: 'other', note })
          });
          toast(result.message);
        }
      }
    } catch (error) {
      toast(error.message || 'The saved action could not be completed.');
    }
  }

  async function flagPublicListing(item) {
    if (!await currentUser()) {
      sessionStorage.setItem('reunioFlagTarget', String(item.id));
      redirectToLogin();
      return;
    }
    const note = prompt('Tell the project administrators why this listing should be reviewed (optional):');
    if (note === null) return;
    const result = await api('flags', {
      method: 'POST',
      body: JSON.stringify({ target_type: 'report', target_id: String(item.id), reason: 'other', note })
    });
    toast(result.message);
  }

  /** Resizes (and optionally blurs) an image file into a JPEG data URL. */
  function resizeImage(file, maxDimension, quality, blur = 0) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const image = new Image();
        image.onerror = reject;
        image.onload = () => {
          const scale = Math.min(1, maxDimension / Math.max(image.width, image.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(image.width * scale));
          canvas.height = Math.max(1, Math.round(image.height * scale));
          const context = canvas.getContext('2d');
          if (blur) context.filter = `blur(${blur}px)`;
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        image.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  /**
   * Image intelligence: once the user has a photo and has agreed to AI, Gemini describes it
   * and we fill in any fields the user has left empty. Nothing is overwritten.
   */
  async function identifyPhoto() {
    const photo = $('photo').files[0];
    const status = $('photo-status');
    if (!photo) return;
    if (!PHOTO_TYPES.includes(photo.type)) { status.textContent = 'Use a JPG, PNG or WebP image.'; return; }
    if (photo.size > PHOTO_MAX_BYTES) { status.textContent = 'Choose an image smaller than 5 MB.'; return; }
    const missing = [];
    if (!$('photo-consent').checked) missing.push('private photo storage');
    if (!$('photo-ai-consent').checked) missing.push('AI identification');
    if (!$('photo-ai-safe').checked) missing.push('the no-private-info confirmation');
    if (missing.length) {
      status.textContent = '✨ Auto-identify is ready — tick ' + missing.join(', ') + ' below and Reunio will recognise the item and fill in the form for you.';
      return;
    }
    if (!await currentUser()) {
      status.textContent = 'Sign in to use AI photo identification.';
      return;
    }
    if (identifyPhoto.running === photo) return;
    identifyPhoto.running = photo;
    try {
      const policy = await api('terms/status');
      if (!policy.accepted) {
        status.textContent = 'Please accept the current Reunio Terms and Privacy notice before using photo identification. Redirecting you to the acceptance step…';
        location.href = '/login?next=' + encodeURIComponent('/');
        return;
      }
      status.textContent = 'Recognising your photo…';
      const result = await api('identify', {
        method: 'POST',
        body: JSON.stringify({
          photo_data: await resizeImage(photo, 1024, 0.8),
          photo_consent: true,
          photo_ai_consent: true,
          photo_ai_safe: true,
          category: $('category').value,
          title: $('title').value,
          description: $('description').value
        })
      });
      const { item, suggested_category: category } = result;
      if (!item || item.item_name === 'Unidentified item') {
        status.textContent = 'We could not spot one clear item in this photo. Try a closer, well-lit picture of just the item, or describe it yourself.';
        return;
      }
      const productIdentity = [item.brand, item.model]
        .filter(Boolean)
        .filter(value => !String(item.item_name || '').toLowerCase().includes(String(value).toLowerCase()));
      const suggestedTitle = [item.item_name, ...productIdentity].filter(Boolean).join(' — ');
      const detailLines = [
        item.visual_description,
        item.brand ? 'Brand: ' + item.brand : '',
        item.model ? 'Model: ' + item.model : '',
        Array.isArray(item.visible_details) && item.visible_details.length
          ? 'Visible details: ' + item.visible_details.join(', ')
          : ''
      ].filter(Boolean);
      if (!$('title').value.trim()) $('title').value = suggestedTitle.slice(0, 100);
      if ((!$('category').value || $('category').value === 'Other') && category) $('category').value = category;
      if (!$('description').value.trim()) $('description').value = detailLines.join(' ').slice(0, 1000);
      if ($('photo').files[0] === photo) identifiedDescription = String(item.visual_description || '').slice(0, 600);
      const identityLabel = [item.brand, item.model].filter(Boolean).join(' ');
      status.textContent = `Recognised: ${item.item_name}${identityLabel ? ' (' + identityLabel + ')' : ''}. We filled in the empty fields; please check them.`;
    } catch (error) {
      status.textContent = error?.message || 'We could not recognise this photo. You can still describe the item yourself.';
      if (error?.status === 428) {
        status.textContent = 'Please accept the current Reunio Terms and Privacy notice before using photo identification.';
      }
    } finally {
      identifyPhoto.running = null;
    }
  }

  function fillLocationSelect(select, placeholder, locations) {
    select.innerHTML = `<option value="">${escapeHTML(placeholder)}</option>` +
      locations.map(location => `<option value="${escapeHTML(location.name)}">${escapeHTML(location.name)}</option>`).join('');
  }

  async function loadLocations() {
    try {
      const { locations } = await api('locations');
      $('location-suggestions').innerHTML = locations
        .map(location => `<option value="${escapeHTML(location.name)}"></option>`).join('');
      fillLocationSelect($('filter-location'), 'All areas', locations);
    } catch {
      $('location').placeholder = 'Enter a place or area';
      $('location-suggestions').replaceChildren();
      toast('Saved area suggestions could not be loaded. You can still enter a place manually.');
    }
  }

  async function refreshStats() {
    try {
      const stats = await api('stats');
      $('stat-recovered').textContent = stats.recovered;
      $('stat-active').textContent = stats.active;
      $('stat-rate').textContent = stats.recovery_rate + '%';
    } catch {
      // Keep neutral placeholders when stats are unavailable.
    }
  }

  async function buildReport() {
    const report = {
      type: $('report-type').value,
      category: $('category').value,
      title: $('title').value.trim(),
      description: $('description').value.trim(),
      location_name: $('location').value,
      occurred_at: localDateOffsetIso($('occurred').value),
      private_clues: CLUE_IDS.map(id => $(id).value.trim())
    };
    if (!isFoundReport() && report.private_clues.every(clue => !clue)) report.private_clues = [];
    const photo = $('photo').files[0];
    if (photo) {
      if (!$('photo-consent').checked) throw new Error('Please agree to private photo storage before uploading.');
      if (photo.size > PHOTO_MAX_BYTES) throw new Error('Choose an image smaller than 5 MB.');
      if (!PHOTO_TYPES.includes(photo.type)) throw new Error('Use a JPG, PNG or WebP image.');
      report.photo_consent = true;
      report.photo_ai_consent = $('photo-ai-consent').checked;
      report.photo_ai_safe = $('photo-ai-safe').checked;
      if (identifiedDescription && report.photo_ai_consent && report.photo_ai_safe) report.ai_visual_description = identifiedDescription;
      report.photo_data = await resizeImage(photo, 1400, 0.78);
      report.photo_thumb_data = await resizeImage(photo, 420, 0.48, 2.8);
    }
    return { report, hasPhoto: Boolean(photo) };
  }

  function successMessage(result) {
    let message = `Report #${result.report.id} saved. We'll notify you when a possible match is found.`;
    if (result.vision_status === 'identified') message += ' Photo ID: ' + result.vision_message;
    else if (result.vision_message && result.vision_status !== 'skipped_no_ai_consent') message += ' ' + result.vision_message;
    return message;
  }

  async function submitReport(event) {
    event.preventDefault();
    const form = event.target;
    const button = $('submit-report');
    button.disabled = true;
    form.setAttribute('aria-busy', 'true');
    button.textContent = 'Submitting report…';
    try {
      if (!await currentUser()) {
        redirectToLogin();
        return;
      }
      const policy = await api('terms/status');
      if (!policy.accepted) {
        toast('Please accept the current Terms and Privacy notice before submitting a report.');
        redirectToLogin();
        return;
      }
      const { report, hasPhoto } = await buildReport();
      button.textContent = hasPhoto ? 'Identifying photo & saving…' : 'Saving your report…';
      let result;
      try {
        result = await api('reports', { method: 'POST', body: JSON.stringify(report) });
      } catch (error) {
        if (error.status !== 409 || !error.data?.duplicate) throw error;
        const duplicate = error.data.duplicate;
        const proceed = confirm('You already have a similar report nearby in time and location: ' + duplicate.title + '. Do you still want to submit a separate report?');
        if (!proceed) {
          toast('No report submitted. Your existing report is unchanged.');
          return;
        }
        report.duplicate_confirmed = true;
        result = await api('reports', { method: 'POST', body: JSON.stringify(report) });
      }
      modal.close();
      form.reset();
      revokePhotoPreview();
      identifiedDescription = '';
      $('photo-status').textContent = '';
      updateClueFields();
      toast(successMessage(result), 7000);
      loadReports();
      refreshStats();
    } catch (error) {
      toast(error.message || 'Something went wrong.');
    } finally {
      button.disabled = false;
      form.removeAttribute('aria-busy');
      button.innerHTML = SUBMIT_LABEL;
    }
  }

  document.querySelectorAll('[data-open-report]').forEach(button => {
    button.addEventListener('click', () => openReport(button.dataset.openReport));
  });
  $('listing-grid').addEventListener('click', event => {
    const mineButton = event.target.closest('[data-mine-index]');
    if (mineButton) {
      prefillLostReport(listedReports[Number(mineButton.dataset.mineIndex)]);
      return;
    }
    const flagButton = event.target.closest('[data-flag-index]');
    if (flagButton) {
      flagPublicListing(listedReports[Number(flagButton.dataset.flagIndex)]).catch(error => toast(error.message));
    }
  });
  $('report-type').addEventListener('change', event => {
    $('modal-title').textContent = modalTitle(event.target.value);
    updateClueFields();
  });
  $('report-form').addEventListener('submit', submitReport);
  $('photo').addEventListener('change', () => {
    updatePhotoPreview();
    identifyPhoto();
  });
  $('remove-photo').addEventListener('click', () => {
    $('photo').value = '';
    revokePhotoPreview();
    identifiedDescription = '';
    $('photo-status').textContent = 'Photo removed. The report will be saved without an image.';
  });
  $('photo-consent').addEventListener('change', identifyPhoto);
  $('photo-ai-consent').addEventListener('change', identifyPhoto);
  $('photo-ai-safe').addEventListener('change', identifyPhoto);
  $('refresh-listings').addEventListener('click', loadReports);
  $('filter-category').addEventListener('change', loadReports);
  $('filter-location').addEventListener('change', loadReports);
  $('clear-filters').addEventListener('click', () => {
    $('filter-category').value = '';
    $('filter-location').value = '';
    loadReports();
  });

  updateClueFields();
  loadReports();
  loadLocations().then(restoreLostPrefill);
  refreshStats();
  if (sessionStorage.getItem('reunioDataDeleted') === '1') {
    sessionStorage.removeItem('reunioDataDeleted');
    toast('Your Reunio app data was deleted. Your Hatchable sign-in identity remains with the project owner.');
  }
})();
