import { containsPersonalData } from 'lib/privacy.js';

/** Every category a report may use. Sensitive ones are filtered by configuration. */
export const CATEGORIES = Object.freeze([
  'ID Card', 'Phone', 'Laptop', 'Tablet', 'Headphones', 'Charger / Cable', 'Wallet / Purse', 'Keys',
  'Bag / Backpack', 'Water Bottle', 'Book / Notebook', 'Calculator', 'Watch', 'Jewellery / Accessory',
  'Clothing', 'Umbrella', 'Spectacles', 'Other', 'Bank Card', 'Debit Card', 'Credit Card', 'Passport',
  'Aadhaar', 'Driving Licence', 'License'
]);
export const REPORT_TYPES = Object.freeze(['lost', 'found']);
export const TITLE_MAX = 100;
export const DESCRIPTION_MAX = 1000;
export const CLUE_MAX = 100;
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const THUMBNAIL_MAX_BYTES = 512 * 1024;
/** Small allowance for clock skew between the browser and the server. */
export const FUTURE_TOLERANCE_MS = 5 * 60 * 1000;
export const SENSITIVE_TITLE = 'Sensitive item';

export const MESSAGES = Object.freeze({
  personalData: 'Please do not type names, phone numbers, email addresses or ID numbers. Use the private clues instead.',
  idCardName: 'Please do not type a person’s name on an ID-card report. Use hidden physical details instead.',
  clues: 'For a found item, add exactly three hidden details (100 characters each).',
  location: 'Enter a valid place or area without phone numbers, emails or identity details.'
});

/** @param {unknown} value */
export const isCategory = value => CATEGORIES.includes(String(value));

/**
 * @param {unknown} value
 * @param {number} [now]
 * @returns {boolean} true for a parseable date that is not meaningfully in the future
 */
export function isAcceptableEventDate(value, now = Date.now()) {
  const time = Date.parse(String(value ?? ''));
  return Number.isFinite(time) && time <= now + FUTURE_TOLERANCE_MS;
}

/**
 * Normalises the user-supplied report fields.
 * @param {Record<string, unknown>} input
 */
export function intakeReport(input) {
  return {
    title: String(input?.title ?? '').trim().slice(0, TITLE_MAX),
    category: String(input?.category ?? 'Other').trim().slice(0, 60),
    description: String(input?.description ?? '').trim().slice(0, DESCRIPTION_MAX),
    location_name: String(input?.location_name ?? '').trim().slice(0, 100),
    occurred_at: input?.occurred_at
  };
}

/** Returns an error message when free text contains contact or ID data, else null. */
export function personalDataError({ title, description, category }) {
  if (containsPersonalData(title) || containsPersonalData(description)) return MESSAGES.personalData;
  if (category === 'ID Card' && /\b[A-Z][a-z]{2,}\s+[A-Z][a-z]{2,}\b/.test(title + ' ' + description)) {
    return MESSAGES.idCardName;
  }
  return null;
}

/**
 * Validates a new report (POST). Returns the first error message, or null.
 * @param {Record<string, any>} input raw request body
 * @param {ReturnType<typeof intakeReport>} data normalised fields
 * @param {number} [now]
 */
export function validateNewReport(input, data, now = Date.now()) {
  if (!REPORT_TYPES.includes(input?.type)) return 'Choose lost or found.';
  if (!data.title || !data.category || !data.location_name || !data.occurred_at ||
      Number.isNaN(Date.parse(String(data.occurred_at)))) {
    return 'Complete the item, category, location and date fields.';
  }
  if (!isAcceptableEventDate(data.occurred_at, now)) return 'The item date cannot be in the future.';
  if (!isCategory(data.category)) return 'Choose a valid category.';
  if (!data.description && !input.photo_data) return 'Add a short description or a photo so matching has enough information.';
  return personalDataError(data);
}

/**
 * Validates an edit (PUT action=edit). Returns an error message, or null.
 * @param {{ title: string, description: string, category: string, occurred_at: string }} fields
 */
export function validateReportEdit(fields, now = Date.now()) {
  const { title, description, category, occurred_at: occurredAt } = fields;
  if (!title || title.length > TITLE_MAX || description.length > DESCRIPTION_MAX || !isCategory(category) ||
      !isAcceptableEventDate(occurredAt, now)) {
    return 'Check the item name, category, description and date.';
  }
  return containsPersonalData(title) || containsPersonalData(description) ? MESSAGES.personalData : null;
}

/**
 * Private clues: optional (≤3) on lost reports, exactly three non-empty on found reports.
 * @param {'lost'|'found'} type
 * @param {unknown} clues
 * @returns {string[] | null} trimmed clues, or null when invalid
 */
export function parsePrivateClues(type, clues) {
  const list = Array.isArray(clues) ? clues : [];
  if (list.length > 3 || list.some(value => typeof value !== 'string' || value.length > CLUE_MAX)) return null;
  if (type === 'found' && (list.length !== 3 || list.some(value => !value.trim()))) return null;
  return list.map(value => value.trim());
}

/**
 * Decides whether a stored photo may be sent to Gemini.
 * @returns {'skipped_sensitive'|'skipped_no_ai_consent'|'disabled_by_admin'|null} null when AI may run
 */
export function photoAiGate({ sensitive, aiConsent, aiEnabled, aiCategorySafe = true }) {
  if (sensitive) return 'skipped_sensitive';
  if (!aiConsent) return 'skipped_no_ai_consent';
  if (!aiCategorySafe) return 'skipped_uncertain_category';
  if (!aiEnabled) return 'disabled_by_admin';
  return null;
}

/** Classifies a Gemini error as missing setup vs. a transient failure. */
export function classifyVisionError(error) {
  const message = String(error?.message || error || '');
  const needsSetup = error?.hint === 'setup_required' || error?.status === 412 ||
    /\b412\b|No google key configured/i.test(message);
  return needsSetup ? 'needs_ai_setup' : 'unavailable';
}

const VISION_MESSAGES = Object.freeze({
  skipped_sensitive: 'Sensitive-category photos are stored privately and are never sent to Gemini.',
  skipped_no_ai_consent: 'Photo saved privately. AI identification was not requested.',
  skipped_uncertain_category: 'Photo saved privately. Choose a clear non-sensitive category before using optional photo AI.',
  disabled_by_admin: 'Photo saved privately. AI photo identification is disabled.',
  daily_limit: 'Photo saved privately. Daily AI limit reached; matching will continue without AI.',
  needs_ai_setup: 'Photo saved privately. Gemini is not connected yet. The project owner must add a Google AI API key in Hatchable Setup; matching still works without photo AI.',
  unavailable: 'Photo saved privately. AI identification is temporarily unavailable.'
});

/**
 * User-facing explanation of what happened to an uploaded photo.
 * @param {string} status
 * @param {string} [visualDescription]
 * @returns {string | null}
 */
export function visionMessage(status, visualDescription = '') {
  if (status === 'identified') return visualDescription;
  return VISION_MESSAGES[status] ?? null;
}

// Keywords that map a photo description to a (non-sensitive) report category.
const CATEGORY_KEYWORDS = [
  ['Water Bottle', /\b(bottle|flask|tumbler|thermos)\b/],
  ['Headphones', /\b(headphones?|earphones?|earbuds?|headset|airpods)\b/],
  ['Phone', /\b(phone|smartphone|iphone|mobile)\b/],
  ['Laptop', /\b(laptop|notebook computer|macbook|chromebook)\b/],
  ['Tablet', /\b(tablet|ipad|e-?reader|kindle)\b/],
  ['Charger / Cable', /\b(charger|cable|adapter|power bank)\b/],
  ['Wallet / Purse', /\b(wallet|purse|card holder)\b/],
  ['Keys', /\b(keys?|keychain|key ring|fob)\b/],
  ['Bag / Backpack', /\b(backpack|bag|rucksack|tote|satchel|pouch)\b/],
  ['Book / Notebook', /\b(book|notebook|textbook|diary|journal)\b/],
  ['Calculator', /\bcalculator\b/],
  ['Watch', /\b(watch|smartwatch|wristwatch)\b/],
  ['Spectacles', /\b(glasses|spectacles|sunglasses|eyewear)\b/],
  ['Umbrella', /\bumbrella\b/],
  ['Jewellery / Accessory', /\b(ring|necklace|bracelet|earrings?|jewell?ery|pendant)\b/],
  ['Clothing', /\b(jacket|hoodie|sweater|shirt|scarf|cap|hat|coat|shoes?|gloves?)\b/]
];

/**
 * Suggests a report category for what a photo shows, or null when unsure.
 * Never suggests sensitive categories such as ID cards.
 * @param {...unknown} texts item name, model category and description
 */
export function suggestCategory(...texts) {
  const text = texts.map(value => String(value ?? '')).join(' ').toLowerCase();
  return CATEGORY_KEYWORDS.find(([, pattern]) => pattern.test(text))?.[0] ?? null;
}

/** @param {string} mimeType */
export function photoExtension(mimeType) {
  if (mimeType === 'image/png') return 'png';
  if (mimeType === 'image/webp') return 'webp';
  return 'jpg';
}
