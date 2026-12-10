import { db, auth, scheduler } from 'hatchable';
import { notificationAgent } from 'lib/agents.js';
import { decodeImageDataUrl } from 'lib/images.js';
import { describePhoto, storePhoto } from 'lib/photos.js';
import { toId, fail, toPublicReport, deleteStoredFiles } from 'lib/http.js';
import {
  mutationAllowed, requirePolicyAcceptance, containsPersonalData, reserveUserDailyLimit, numericSetting, sensitiveCategories, isSensitiveCategory,
  photoAiEnabled
} from 'lib/security.js';
import { cleanText } from 'lib/vision.js';
import { inferSensitiveCategory } from 'lib/privacy.js';
import {
  isCategory, intakeReport, validateNewReport, validateReportEdit, parsePrivateClues, visionMessage,
  MESSAGES, PHOTO_MAX_BYTES, THUMBNAIL_MAX_BYTES, SENSITIVE_TITLE
} from 'lib/report-rules.js';

export const access = 'public';
export const methods = ['GET', 'POST', 'PUT', 'DELETE'];

const PUBLIC_LIST_DEFAULT = 9;
const PUBLIC_LIST_MAX = 30;

async function findLocation(name) {
  const clean = String(name || '').trim().slice(0, 100);
  if (!clean) return null;
  const result = await db.query('SELECT id,name FROM campus_locations WHERE lower(name)=lower($1) ORDER BY id LIMIT 1', [clean]);
  return result.rows[0] || null;
}

/** Creates a safe, user-supplied place/area label when no saved suggestion exists. */
async function resolveLocation(name) {
  const clean = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 100);
  if (!clean || containsPersonalData(clean)) return null;
  const existing = await findLocation(clean);
  if (existing) return existing;
  const inserted = await db.query(
    'INSERT INTO campus_locations(name) VALUES($1) ON CONFLICT(name) DO NOTHING RETURNING id,name',
    [clean]
  );
  return inserted.rows[0] || await findLocation(clean);
}

async function hasActiveMatch(reportId) {
  const result = await db.query('SELECT report_has_active_match($1) AS active', [reportId]);
  return Boolean(result.rows[0]?.active);
}

/** Queues a refresh of the search/matching projection without failing the request. */
async function syncProjection(reportId) {
  try {
    await scheduler.now('/api/jobs/sync-report-index', { report_id: reportId });
  } catch (error) {
    console.error('Report projection sync deferred to hourly job', { reportId });
  }
}

/** GET — public, read-only listing of non-sensitive found items. */
async function listPublicReports(req, res) {
  const categories = await sensitiveCategories();
  const requestedCategory = String(req.query?.category || '').trim();
  const requestedLocation = String(req.query?.location || '').trim();

  if (requestedCategory && !isCategory(requestedCategory)) return fail(res, 400, 'Choose a valid category filter.');
  if (requestedCategory && isSensitiveCategory(requestedCategory, categories)) {
    const counts = await db.query('SELECT * FROM public_sensitive_counts($1::text[])', [categories]);
    return res.json({ reports: [], sensitive_counts: counts.rows });
  }

  let locationName = null;
  if (requestedLocation) {
    const location = await findLocation(requestedLocation);
    if (!location) return fail(res, 400, 'Choose a valid place or area filter.');
    locationName = location.name;
  }

  const limit = Math.min(PUBLIC_LIST_MAX, Math.max(1, Number(req.query?.limit) || PUBLIC_LIST_DEFAULT));
  const [result, counts] = await Promise.all([
    db.query(
      'SELECT * FROM public_found_items($1::text[],$2::int,$3::text,$4::text)',
      [categories, limit, requestedCategory || null, locationName]
    ),
    db.query('SELECT * FROM public_sensitive_counts($1::text[])', [categories])
  ]);
  const reports = await Promise.all(result.rows.map(toPublicReport));
  res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=30');
  return res.json({ reports, sensitive_counts: counts.rows });
}

/** DELETE — the owner withdraws a report and its photos. */
async function withdrawReport(req, res, user) {
  const reportId = toId(req.body?.report_id);
  if (!reportId) return fail(res, 400, 'Choose a valid report.');
  const removed = (await db.query('SELECT * FROM withdraw_report_for_owner($1,$2)', [reportId, user.id])).rows[0];
  if (!removed) return fail(res, 404, 'Report not found.');
  await deleteStoredFiles([removed.photo_key, removed.photo_thumb_key], { reportId });
  await syncProjection(reportId);
  return res.json({ ok: true, report_id: reportId });
}

/** PUT — edit, close or reopen one of the user's reports. */
async function updateReport(req, res, user) {
  const reportId = toId(req.body?.report_id);
  const action = String(req.body?.action || 'edit');
  if (!reportId || !['edit', 'close', 'reopen'].includes(action)) return fail(res, 400, 'Choose a valid report action.');

  const existing = (await db.query('SELECT id,status FROM reports WHERE id=$1 AND user_id=$2', [reportId, user.id])).rows[0];
  if (!existing) return fail(res, 404, 'Report not found.');

  if (action === 'reopen' || action === 'close') {
    if (action === 'reopen' && existing.status !== 'closed') return fail(res, 409, 'Only closed reports can be reopened.');
    if (action === 'close' && await hasActiveMatch(reportId)) return fail(res, 409, 'Resolve the active match before closing this report.');
    const status = action === 'close' ? 'closed' : 'open';
    await db.query('UPDATE reports SET status=$1,updated_at=now() WHERE id=$2 AND user_id=$3', [status, reportId, user.id]);
    return res.json({ ok: true, status });
  }

  const fields = {
    title: String(req.body?.title || '').trim(),
    description: String(req.body?.description || '').trim(),
    category: String(req.body?.category || '').trim(),
    occurred_at: String(req.body?.occurred_at || '')
  };
  const invalid = validateReportEdit(fields);
  if (invalid) return fail(res, 400, invalid);
  if (await hasActiveMatch(reportId)) return fail(res, 409, 'This report has an active match and cannot be edited yet.');
  const location = await resolveLocation(String(req.body?.location_name || '').trim());
  if (!location) return fail(res, 400, MESSAGES.location);

  const inferredSensitiveCategory = inferSensitiveCategory(fields.title + ' ' + fields.description);
  if (inferredSensitiveCategory) fields.category = inferredSensitiveCategory;
  const sensitive = isSensitiveCategory(fields.category, await sensitiveCategories());
  const updated = await db.query(
    'UPDATE reports SET title=$1,description=$2,category=$3,location_id=$4,location_name=$5,occurred_at=$6,updated_at=now() ' +
    'WHERE id=$7 AND user_id=$8 RETURNING id,title,description,category,location_name,occurred_at,status',
    [sensitive ? SENSITIVE_TITLE : fields.title, fields.description, fields.category, location.id, location.name,
      new Date(fields.occurred_at).toISOString(), reportId, user.id]
  );
  await syncProjection(reportId);
  return res.json({ ok: true, report: updated.rows[0] });
}

/** POST — create a lost or found report. */
async function createReport(req, res, user) {
  const input = req.body || {};
  const data = intakeReport(input);
  const inferredSensitiveCategory = inferSensitiveCategory(data.title + ' ' + data.description);
  if (inferredSensitiveCategory) data.category = inferredSensitiveCategory;
  const invalid = validateNewReport(input, data);
  if (invalid) return fail(res, 400, invalid);
  const clues = parsePrivateClues(input.type, input.private_clues);
  if (!clues) return fail(res, 400, MESSAGES.clues);
  const location = await resolveLocation(data.location_name);
  if (!location) return fail(res, 400, MESSAGES.location);

  // Prompt before a same-owner report is duplicated in the same category, place and 24-hour window.
  if (input.duplicate_confirmed !== true) {
    const duplicate = (await db.query(
      "SELECT id,title,occurred_at FROM reports WHERE user_id=$1 AND type=$2 AND category=$3 AND location_id=$4 " +
      "AND occurred_at BETWEEN $5::timestamptz-interval '24 hours' AND $5::timestamptz+interval '24 hours' " +
      "AND status IN ('open','matched','verified') ORDER BY abs(extract(epoch FROM (occurred_at-$5::timestamptz))) LIMIT 1",
      [user.id, input.type, data.category, location.id, new Date(data.occurred_at).toISOString()]
    )).rows[0];
    if (duplicate) {
      return fail(res, 409, 'You already have a similar report nearby in time and location.', {
        duplicate: { id: duplicate.id, title: duplicate.title, occurred_at: duplicate.occurred_at }
      });
    }
  }

  let image = null;
  let thumbnail = null;
  if (input.photo_data) {
    if (input.photo_consent !== true) return fail(res, 400, 'Please consent to photo storage before uploading a photo.');
    try {
      image = decodeImageDataUrl(input.photo_data, PHOTO_MAX_BYTES);
      if (input.photo_thumb_data) thumbnail = decodeImageDataUrl(input.photo_thumb_data, THUMBNAIL_MAX_BYTES, ['image/jpeg']);
    } catch (error) {
      return fail(res, 413, error.message);
    }
  }

  // Charge the daily quota only for well-formed submissions, so a typo never costs a user a report.
  if (!await reserveUserDailyLimit(user.id, 'report', await numericSetting('report_daily_limit', 10))) {
    res.setHeader('Retry-After', '3600');
    return fail(res, 429, 'Daily report limit reached. Please try again tomorrow.');
  }
  const sensitive = isSensitiveCategory(data.category, await sensitiveCategories());

  let photoKey = null;
  let photoThumbKey = null;
  let vision = { status: 'no_photo', description: '' };
  if (image) {
    const aiConsent = input.photo_ai_consent === true && input.photo_ai_safe === true;
    // Reuse the description Gemini already produced in the form (same photo, same consents),
    // so saving never pays for a second AI call or fails when Gemini is briefly overloaded.
    const formDescription = cleanText(input.ai_visual_description, 600);
    const reuseForm = Boolean(formDescription) && aiConsent && !sensitive &&
      !containsPersonalData(formDescription) && await photoAiEnabled();
    vision = reuseForm
      ? { status: 'identified', description: formDescription }
      : await describePhoto(user, image, { sensitive, aiConsent, aiCategorySafe: true });
    photoKey = await storePhoto(user.id, image.bytes, image.mimeType);
    if (thumbnail) photoThumbKey = await storePhoto(user.id, thumbnail.bytes, 'image/jpeg', 'thumb-');
  }

  const report = (await db.query(
    'INSERT INTO reports(user_id,type,category,title,description,location_id,location_name,occurred_at,photo_key,photo_thumb_key,visual_description,photo_ai_status) ' +
    'VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id,type,category,title,location_name,status,created_at',
    [user.id, input.type, data.category, sensitive ? SENSITIVE_TITLE : data.title, data.description, location.id, location.name,
      new Date(data.occurred_at).toISOString(), photoKey, photoThumbKey, vision.description, vision.status]
  )).rows[0];

  if (input.type === 'found') {
    await db.query(
      'INSERT INTO private_clues(report_id,user_id,clue_one,clue_two,clue_three) VALUES($1,$2,$3,$4,$5)',
      [report.id, user.id, ...clues]
    );
  }
  if (photoKey) {
    const aiConsentRecorded = input.photo_ai_consent === true && input.photo_ai_safe === true && !sensitive && vision.status !== 'disabled_by_admin';
    await db.query('SELECT save_photo_consent($1,$2,$3,$4,$5)', [user.id, report.id, 'photo-consent-v1', true, aiConsentRecorded]);
  }
  await db.query(
    'INSERT INTO notifications(user_id,report_id,kind,message) VALUES($1,$2,$3,$4)',
    [user.id, report.id, 'received', notificationAgent('received', report.title)]
  );
  await syncProjection(report.id);

  return res.status(201).json({
    report: {
      id: report.id, type: report.type, category: report.category, title: report.title,
      location_name: report.location_name, status: report.status, created_at: report.created_at
    },
    matches_pending: true,
    matches_found: 0,
    vision_status: vision.status,
    vision_message: visionMessage(vision.status, vision.description)
  });
}

export default async function reports(req, res) {
  if (req.method === 'GET') return listPublicReports(req, res);
  if (!await mutationAllowed(req, res)) return undefined;
  const user = await auth.getUser(req);
  if (!user) return fail(res, 401, 'Please sign in to manage reports.');
  if (!await requirePolicyAcceptance(user.id, res)) return undefined;
  if (req.method === 'DELETE') return withdrawReport(req, res, user);
  if (req.method === 'PUT') return updateReport(req, res, user);
  return createReport(req, res, user);
}
