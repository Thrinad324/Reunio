import { db, auth, storage, config, scheduler } from 'hatchable';
import crypto from 'node:crypto';
import { intakeAgent, notificationAgent } from 'lib/agents.js';
import { identifyItemImage } from 'lib/vision.js';
import { decodeImageDataUrl } from 'lib/images.js';
import {
  mutationAllowed, reserveUserDailyLimit,
  sensitiveCategories, isSensitiveCategory, containsPersonalData, getSensitivePhotoAIEnabled
} from 'lib/security.js';

export const access = 'public';
export const methods = ['GET','POST','PUT','DELETE'];
const CATEGORIES = [
  'ID Card','Phone','Laptop','Tablet','Headphones','Charger / Cable','Wallet / Purse','Keys',
  'Bag / Backpack','Water Bottle','Book / Notebook','Calculator','Watch','Jewellery / Accessory',
  'Clothing','Umbrella','Spectacles','Other','Bank Card','Debit Card','Credit Card','Passport',
  'Aadhaar','Driving Licence','License'
];
const safeLimit = (value, fallback) => Math.max(1, Math.min(100, Number(value) || fallback));

async function resolveLocation(value) {
  const name = String(value || '').replace(/\s+/g, ' ').trim();
  if (!name || name.length > 100 || containsPersonalData(name)) return null;
  const existing = (await db.query(
    'SELECT id,name FROM campus_locations WHERE lower(name)=lower($1) LIMIT 1',
    [name]
  )).rows[0];
  if (existing) return existing;
  const inserted = (await db.query(
    'INSERT INTO campus_locations(name) SELECT $1 WHERE NOT EXISTS (SELECT 1 FROM campus_locations WHERE lower(name)=lower($1)) ON CONFLICT(name) DO NOTHING RETURNING id,name',
    [name]
  )).rows[0];
  if (inserted) return inserted;
  return (await db.query(
    'SELECT id,name FROM campus_locations WHERE lower(name)=lower($1) LIMIT 1',
    [name]
  )).rows[0] || null;
}

async function publicReports(req, res) {
  // Public-safe read-only projection; no visitor data is written.
  const categories = await sensitiveCategories();
  const requestedCategory = String(req.query?.category || '').trim();
  const requestedLocation = String(req.query?.location || '').trim();
  if (requestedCategory && !CATEGORIES.includes(requestedCategory)) return res.status(400).json({ error: 'Choose a valid category filter.' });
  if (requestedCategory && isSensitiveCategory(requestedCategory, categories)) {
    const counts = (await db.query('SELECT * FROM public_sensitive_counts($1::text[])', [categories])).rows;
    return res.json({ reports: [], sensitive_counts: counts });
  }
  let location = null;
  if (requestedLocation) {
    const row = (await db.query('SELECT name FROM campus_locations WHERE lower(name)=lower($1)', [requestedLocation])).rows[0];
    if (!row) return res.status(400).json({ error: 'Choose a valid campus area filter.' });
    location = row.name;
  }
  const result = await db.query(
    'SELECT * FROM public_found_items($1::text[],$2::int,$3::text,$4::text)',
    [categories, Math.min(30, Math.max(1, Number(req.query?.limit) || 9)), requestedCategory || null, location]
  );
  const reports = await Promise.all(result.rows.map(async row => ({
    id: row.report_id,
    category: row.category,
    title: row.display_title,
    location_name: row.public_area,
    item_date: row.item_date,
    thumbnail_url: row.photo_thumb_key ? await storage.url(row.photo_thumb_key, { ttl: 1800 }) : null
  })));
  res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=30');
  return res.json({ reports });
}

export default async function (req, res) {
  if (req.method === 'GET') return publicReports(req, res);
  if (!await mutationAllowed(req, res)) return;
  const user = await auth.getUser(req);
  if (!user) return res.status(401).json({ error: 'Please sign in to manage reports.' });

  if (req.method === 'DELETE') {
    const reportId = Number(req.body?.report_id);
    if (!Number.isInteger(reportId)) return res.status(400).json({ error: 'Choose a valid report.' });
    const removed = await db.query('SELECT * FROM withdraw_report_for_owner($1,$2)', [reportId, user.id]);
    if (!removed.rows[0]) return res.status(404).json({ error: 'Report not found.' });
    for (const key of [removed.rows[0].photo_key, removed.rows[0].photo_thumb_key].filter(Boolean)) {
      try { await storage.del(key); } catch (error) {}
    }
    try { await scheduler.now('/api/jobs/sync-report-index', { report_id: reportId }); } catch (error) { console.error('report projection cleanup deferred', { reportId }); }
    return res.json({ ok: true, report_id: reportId });
  }

  if (req.method === 'PUT') {
    const reportId = Number(req.body?.report_id);
    const action = String(req.body?.action || 'edit');
    if (!Number.isInteger(reportId) || !['edit','close','reopen'].includes(action)) return res.status(400).json({ error: 'Choose a valid report action.' });
    const existing = (await db.query('SELECT id,status,type,category FROM reports WHERE id=$1 AND user_id=$2', [reportId, user.id])).rows[0];
    if (!existing) return res.status(404).json({ error: 'Report not found.' });
    if (action === 'close' || action === 'reopen') {
      if (action === 'reopen' && existing.status !== 'closed') return res.status(409).json({ error: 'Only closed reports can be reopened.' });
      if (action === 'close') {
        const active = (await db.query('SELECT report_has_active_match($1) AS active', [reportId])).rows[0]?.active;
        if (active) return res.status(409).json({ error: 'Resolve the active match before closing this report.' });
      }
      const status = action === 'close' ? 'closed' : 'open';
      await db.query('UPDATE reports SET status=$1,updated_at=now() WHERE id=$2 AND user_id=$3', [status, reportId, user.id]);
      return res.json({ ok: true, status });
    }
    const title = String(req.body?.title || '').trim();
    const description = String(req.body?.description || '').trim();
    const category = String(req.body?.category || '').trim();
    const locationName = String(req.body?.location_name || '').trim();
    const occurredAt = String(req.body?.occurred_at || '');
    const cats = await sensitiveCategories();
    if (!title || title.length > 100 || description.length > 1000 || locationName.length > 100 ||
        !CATEGORIES.includes(category) || Number.isNaN(Date.parse(occurredAt)) ||
        new Date(occurredAt).getTime() > Date.now() + 300000) {
      return res.status(400).json({ error: 'Check the item name, category, description and date.' });
    }
    if (containsPersonalData(title) || containsPersonalData(description) || containsPersonalData(locationName)) {
      return res.status(400).json({ error: 'Please do not type names, phone numbers, email addresses or ID numbers. Use the private clues instead.' });
    }
    if (await db.query('SELECT report_has_active_match($1) AS active', [reportId]).then(result => result.rows[0]?.active)) {
      return res.status(409).json({ error: 'This report has an active match and cannot be edited yet.' });
    }
    const location = await resolveLocation(locationName);
    if (!location) return res.status(400).json({ error: 'Enter a valid place or area without personal contact information.' });
    const safeTitle = isSensitiveCategory(category, cats) ? 'Sensitive item' : title;
    const updated = await db.query(
      'UPDATE reports SET title=$1,description=$2,category=$3,location_id=$4,location_name=$5,occurred_at=$6,updated_at=now() WHERE id=$7 AND user_id=$8 RETURNING id,title,description,category,location_name,occurred_at,status',
      [safeTitle, description, category, location.id, location.name, new Date(occurredAt).toISOString(), reportId, user.id]
    );
    try { await scheduler.now('/api/jobs/sync-report-index', { report_id: reportId }); } catch (error) { console.error('report projection refresh deferred', { reportId }); }
    return res.json({ ok: true, report: updated.rows[0] });
  }

  const reportDailyLimit = safeLimit(await config.get('report_daily_limit'), 10);
  if (!await reserveUserDailyLimit(user.id, 'report', reportDailyLimit)) {
    res.setHeader('Retry-After', '3600');
    return res.status(429).json({ error: 'Daily report limit reached. Please try again tomorrow.' });
  }
  const input = req.body || {};
  if (!['lost','found'].includes(input.type)) return res.status(400).json({ error: 'Choose lost or found.' });
  const data = intakeAgent(input);
  if (!data.title || data.title.length > 100 || data.description.length > 1000 ||
      !data.category || !data.location_name || String(input.location_name || '').trim().length > 100 ||
      containsPersonalData(data.location_name) || !data.occurred_at || Number.isNaN(Date.parse(data.occurred_at))) {
    return res.status(400).json({ error: 'Complete the item, category, location and date fields.' });
  }
  if (new Date(data.occurred_at).getTime() > Date.now() + 300000) return res.status(400).json({ error: 'The item date cannot be in the future.' });
  if (!CATEGORIES.includes(data.category)) return res.status(400).json({ error: 'Choose a valid category.' });
  if (!data.description && !input.photo_data) return res.status(400).json({ error: 'Add a short description or a photo so matching has enough information.' });
  if (containsPersonalData(data.title) || containsPersonalData(data.description)) return res.status(400).json({ error: 'Please do not type names, phone numbers, email addresses or ID numbers. Use the private clues instead.' });
  if (data.category === 'ID Card' && /\b[A-Z][a-z]{2,}\s+[A-Z][a-z]{2,}\b/.test(data.title + ' ' + data.description)) {
    return res.status(400).json({ error: 'Please do not type a person’s name on an ID-card report. Use hidden physical details instead.' });
  }
  const location = await resolveLocation(data.location_name);
  if (!location) return res.status(400).json({ error: 'Enter a valid place or area without personal contact information.' });
  data.location_name = location.name;

  const cats = await sensitiveCategories();
  const sensitive = isSensitiveCategory(data.category, cats);
  const clues = Array.isArray(input.private_clues) ? input.private_clues : [];
  if (clues.length > 3 || clues.some(value => typeof value !== 'string' || value.length > 100) ||
      (input.type === 'found' && (clues.length !== 3 || clues.some(value => !value.trim())))) {
    return res.status(400).json({ error: 'For a found item, add exactly three hidden details (100 characters each).' });
  }

  let photoKey = null;
  let photoThumbKey = null;
  let visualDescription = '';
  let visionStatus = 'no_photo';
  let image = null;
  let thumbnail = null;
  if (input.photo_data) {
    if (input.photo_consent !== true) return res.status(400).json({ error: 'Please consent to photo storage before uploading a photo.' });
    try {
      image = decodeImageDataUrl(input.photo_data, 5 * 1024 * 1024);
      if (input.photo_thumb_data) thumbnail = decodeImageDataUrl(input.photo_thumb_data, 524288, ['image/jpeg']);
    } catch (error) {
      return res.status(413).json({ error: error.message || 'Invalid photo.' });
    }
    const aiConsent = input.photo_ai_consent === true;
    const aiEnabled = await getSensitivePhotoAIEnabled();
    if (sensitive) visionStatus = 'skipped_sensitive';
    else if (!aiConsent) visionStatus = 'skipped_no_ai_consent';
    else if (!aiEnabled) visionStatus = 'disabled_by_admin';
    else {
      const identifyLimit = safeLimit(await config.get('identify_daily_limit'), 20);
      if (!await reserveUserDailyLimit(user.id, 'identify', identifyLimit)) visionStatus = 'daily_limit';
      else {
        try {
          const identified = await identifyItemImage({ mimeType: image.mimeType, base64: image.base64 });
          visualDescription = String(identified.visual_description || '').slice(0, 600);
          visionStatus = 'identified';
        } catch (error) {
          const errorMessage = String(error?.message || error || '');
          if (error?.hint === 'setup_required' || error?.status === 412 || /\b412\b|No google key configured/i.test(errorMessage)) {
            visionStatus = 'needs_ai_setup';
          } else {
            console.error('Gemini photo identification failed', {
              status: error?.status || null,
              hint: error?.hint || null,
              message: String(error?.message || 'Unknown Gemini error').slice(0, 240)
            });
            visionStatus = 'unavailable';
          }
        }
      }
    }
    photoKey = 'reports/' + user.id + '/' + crypto.randomUUID() + '.' +
      (image.mimeType === 'image/png' ? 'png' : image.mimeType === 'image/webp' ? 'webp' : 'jpg');
    await storage.put(photoKey, image.bytes, image.mimeType);
    if (thumbnail) {
      photoThumbKey = 'reports/' + user.id + '/thumb-' + crypto.randomUUID() + '.jpg';
      await storage.put(photoThumbKey, thumbnail.bytes, 'image/jpeg');
    }
  }

  const safeTitle = sensitive ? 'Sensitive item' : data.title;
  const inserted = await db.query(
    'INSERT INTO reports(user_id,type,category,title,description,location_id,location_name,occurred_at,photo_key,photo_thumb_key,visual_description,photo_ai_status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id,type,category,title,location_name,status,created_at',
    [user.id, input.type, data.category, safeTitle, data.description, location.id, location.name,
      new Date(data.occurred_at).toISOString(), photoKey, photoThumbKey, visualDescription, visionStatus]
  );
  const report = inserted.rows[0];
  if (input.type === 'found') {
    await db.query(
      'INSERT INTO private_clues(report_id,user_id,clue_one,clue_two,clue_three) VALUES($1,$2,$3,$4,$5)',
      [report.id, user.id, ...clues.map(value => value.trim())]
    );
  }
  if (photoKey) {
    await db.query('SELECT save_photo_consent($1,$2,$3,$4,$5)', [
      user.id, report.id, 'photo-consent-v1', true,
      input.photo_ai_consent === true && !sensitive && visionStatus !== 'disabled_by_admin'
    ]);
  }
  await db.query(
    'INSERT INTO notifications(user_id,report_id,kind,message) VALUES($1,$2,$3,$4)',
    [user.id, report.id, 'received', notificationAgent('received', report.title)]
  );
  try { await scheduler.now('/api/jobs/sync-report-index', { report_id: report.id }); } catch (error) { console.error('report projection sync deferred', { reportId: report.id }); }
  return res.status(201).json({
    report: {
      id: report.id, type: report.type, category: report.category, title: report.title,
      location_name: report.location_name, status: report.status, created_at: report.created_at
    },
    matches_pending: true,
    matches_found: 0,
    vision_status: visionStatus,
    vision_message: visionStatus === 'identified' ? visualDescription
      : visionStatus === 'skipped_sensitive' ? 'Sensitive-category photos are stored privately and are never sent to Gemini.'
      : visionStatus === 'skipped_no_ai_consent' ? 'Photo saved privately. AI identification was not requested.'
      : visionStatus === 'disabled_by_admin' ? 'Photo saved privately. AI photo identification is disabled.'
      : visionStatus === 'daily_limit' ? 'Photo saved privately. Daily AI limit reached; matching will continue without AI.'
      : visionStatus === 'needs_ai_setup' ? 'Photo saved privately. Gemini is not connected yet. The project owner must add a Google AI API key in Hatchable Setup; matching still works without photo AI.'
      : visionStatus === 'unavailable' ? 'Photo saved privately. AI identification is temporarily unavailable.' : null
  });
}
