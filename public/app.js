const API = '/api';
const $ = id => document.getElementById(id);

function toast(message) {
  $('toast').textContent = message;
  $('toast').classList.add('show');
  setTimeout(() => $('toast').classList.remove('show'), 4200);
}
function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}
function updateClueFields() {
  const found = $('report-type').value === 'found';
  $('clue-heading').textContent = found
    ? 'Hidden details only the true owner would know'
    : 'Optional extra context (not used to verify ownership)';
  $('clue-help').textContent = found
    ? 'Add three details you can observe but do not reveal publicly. The owner must describe at least two correctly.'
    : 'You can leave these blank. Ownership checks use the finder’s hidden details, not clues written on a lost report.';
  ['clue-one', 'clue-two', 'clue-three'].forEach(id => {
    $(id).required = found;
    $(id).placeholder = found ? 'Hidden detail ' + (id.slice(-1)) : 'Optional context';
  });
  $('clue-section').hidden = false;
}
function openReport(type) {
  $('report-type').value = type;
  $('modal-title').textContent = type === 'lost' ? 'Report a lost item' : 'Report a found item';
  updateClueFields();
  $('report-modal').classList.add('open');
  document.body.style.overflow = 'hidden';
}
function closeReport() {
  $('report-modal').classList.remove('open');
  document.body.style.overflow = '';
}
$('report-type').addEventListener('change', event => {
  $('modal-title').textContent = event.target.value === 'lost' ? 'Report a lost item' : 'Report a found item';
  updateClueFields();
});
$('report-modal').addEventListener('click', event => {
  if (event.target.id === 'report-modal') closeReport();
});

async function loadReports() {
  try {
    const params = new URLSearchParams();
    if ($('filter-category').value) params.set('category', $('filter-category').value);
    if ($('filter-location').value) params.set('location', $('filter-location').value);
    const query = params.toString();
    const response = await fetch(API + '/reports' + (query ? '?' + query : ''));
    if (!response.ok) throw new Error('Could not load reports');
    const { reports } = await response.json();
    if (!reports.length) {
      $('listing-grid').innerHTML = '<article class="card item-card"><div class="item-body"><span class="pill">NO MATCHING FINDS</span><h3>No items in this view.</h3><div class="item-meta">Try another category or campus location.</div></div></article>';
      $('listing-note').textContent = 'Filters apply to public found-item details only.';
      return;
    }
    $('listing-grid').innerHTML = reports.map((item, index) => `
      <article class="card item-card">
        <div class="item-visual">${item.thumbnail_url ? `<img src="${escapeHTML(item.thumbnail_url)}" alt="Blurred item thumbnail" loading="lazy">` : itemIcon(item.category)}</div>
        <div class="item-body">
          <span class="pill">${escapeHTML(item.category)}</span>
          <h3>${escapeHTML(item.title)}</h3>
          <div class="item-meta">${escapeHTML(item.location_name)} · ${new Date(item.item_date || item.created_at).toLocaleDateString()}</div>
          <button class="btn btn-line item-action" type="button" data-mine-index="${index}">This might be mine ↗</button>
        </div>
      </article>`).join('');
    document.querySelectorAll('[data-mine-index]').forEach(button => {
      button.addEventListener('click', () => prefillLostReport(reports[Number(button.dataset.mineIndex)]));
    });
    $('listing-note').textContent = 'Live found-item reports. Private clues and full-resolution photos stay hidden.';
  } catch (error) {
    $('listing-note').textContent = 'Live listings are temporarily unavailable.';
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
async function prefillLostReport(item) {
  const data = {
    category: item.category,
    title: item.title,
    location_name: item.location_name,
    description: 'Possible match: ' + item.title + ' was reported at ' + item.location_name + '. Please confirm the details and add anything unique to your item.'
  };
  const session = await window.hatchable.auth.getSession();
  if (!session?.user) {
    sessionStorage.setItem('lostReportPrefill', JSON.stringify(data));
    location.href = '/login?next=' + encodeURIComponent('/');
    return;
  }
  applyLostPrefill(data);
}
async function restoreLostPrefill() {
  try {
    const raw = sessionStorage.getItem('lostReportPrefill');
    if (!raw) return;
    sessionStorage.removeItem('lostReportPrefill');
    const session = await window.hatchable.auth.getSession();
    if (session?.user) applyLostPrefill(JSON.parse(raw));
  } catch (error) { /* Ignore malformed or unavailable session storage. */ }
}
function compressThumbnail(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const image = new Image();
      image.onerror = reject;
      image.onload = () => {
        const scale = Math.min(1, 420 / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext('2d');
        context.filter = 'blur(2.8px)';
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        context.filter = 'none';
        resolve(canvas.toDataURL('image/jpeg', 0.48));
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
async function loadLocations() {
  try {
    const response = await fetch(API + '/locations');
    if (!response.ok) throw new Error('Could not load campus locations.');
    const data = await response.json();
    $('location').innerHTML = '<option value="">Choose campus location</option>' +
      data.locations.map(location => `<option value="${escapeHTML(location.name)}">${escapeHTML(location.name)}</option>`).join('');
    $('filter-location').innerHTML = '<option value="">All campus locations</option>' +
      data.locations.map(location => `<option value="${escapeHTML(location.name)}">${escapeHTML(location.name)}</option>`).join('');
  } catch (error) {
    $('location').innerHTML = '<option value="">Campus locations unavailable</option>';
    toast('Campus locations could not be loaded. Please refresh the page.');
  }
}
function itemIcon(category) {
  return ({
    Phone: '📱', Laptop: '💻', Headphones: '🎧', 'Water Bottle': '🧴',
    'Book / Notebook': '📓', Keys: '🔑', 'Wallet / Purse': '👛',
    'Bag / Backpack': '🎒', 'ID Card': '🪪', Watch: '⌚'
  })[category] || '✳';
}
async function refreshStats() {
  try {
    const response = await fetch(API + '/stats');
    if (!response.ok) return;
    const stats = await response.json();
    $('stat-recovered').textContent = stats.recovered;
    $('stat-active').textContent = stats.active;
    $('stat-rate').textContent = stats.recovery_rate + '%';
  } catch (error) { /* Keep neutral placeholders when stats are unavailable. */ }
}
function compressImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const image = new Image();
      image.onerror = reject;
      image.onload = () => {
        const scale = Math.min(1, 1400 / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

$('report-form').addEventListener('submit', async event => {
  event.preventDefault();
  const button = $('submit-report');
  button.disabled = true;
  button.textContent = 'Submitting report…';
  try {
    const session = await window.hatchable.auth.getSession();
    if (!session?.user) {
      location.href = '/login?next=' + encodeURIComponent('/');
      return;
    }
    const report = {
      type: $('report-type').value,
      category: $('category').value,
      title: $('title').value.trim(),
      description: $('description').value.trim(),
      location_name: $('location').value,
      occurred_at: new Date($('occurred').value).toISOString(),
      private_clues: ['clue-one', 'clue-two', 'clue-three'].map(id => $(id).value.trim())
    };
    const photo = $('photo').files[0];
    if (photo) {
      if (!$('photo-consent').checked) throw new Error('Please agree to private photo storage before uploading.');
      report.photo_consent = true;
      report.photo_ai_consent = $('photo-ai-consent').checked;
      if (photo.size > 5 * 1024 * 1024) throw new Error('Choose an image smaller than 5 MB.');
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(photo.type)) throw new Error('Use a JPG, PNG or WebP image.');
      report.photo_data = await compressImage(photo);
      report.photo_thumb_data = await compressThumbnail(photo);
    }
    button.textContent = photo ? 'Identifying photo & matching…' : 'Finding possible matches…';
    const response = await fetch(API + '/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(report)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not submit report.');
    closeReport();
    event.target.reset();
    updateClueFields();
    let message = `Report #${result.report.id} saved. ${result.matches_found} possible match(es) found.`;
    if (result.vision_status === 'identified') message += ' Photo ID: ' + result.vision_message;
    if (result.vision_status === 'needs_ai_setup') message += ' Connect the Google AI provider in Hatchable Setup to enable photo recognition.';
    if (result.vision_status === 'unavailable') message += ' Photo saved; image recognition is temporarily unavailable.';
    toast(message);
    loadReports();
    refreshStats();
  } catch (error) {
    toast(error.message || 'Something went wrong.');
  } finally {
    button.disabled = false;
    button.textContent = 'Submit report ↗';
  }
});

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
