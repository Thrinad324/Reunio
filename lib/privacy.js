/** Default categories hidden from public listings and never sent to photo AI. */
export const DEFAULT_SENSITIVE_CATEGORIES = Object.freeze([
  'ID Card', 'Wallet / Purse', 'Bank Card', 'Debit Card', 'Credit Card', 'Passport', 'Aadhaar', 'Driving Licence', 'License'
]);

/**
 * Infers a sensitive report category from free text so a user cannot make an
 * identity document or payment item public by selecting "Other".
 * @param {unknown} value
 * @returns {string|null}
 */
export function inferSensitiveCategory(value) {
  const text = String(value ?? '');
  const rules = [
    [/\b(passport)\b/i, 'Passport'],
    [/\b(aadhaar|aadhar)\b/i, 'Aadhaar'],
    [/\b(driving\s+licen[cs]e|driver'?s\s+licen[cs]e)\b/i, 'Driving Licence'],
    [/\b(pan\s+card|voter\s+id|student\s+id|college\s+id|identity\s+card|id\s+card)\b/i, 'ID Card'],
    [/\b(credit\s+card|debit\s+card|bank\s+card|atm\s+card)\b/i, 'Bank Card'],
    [/\b(wallet|purse|card\s*holder)\b/i, 'Wallet / Purse']
  ];
  return rules.find(([pattern]) => pattern.test(text))?.[1] ?? null;
}

const PERSONAL_DATA_PATTERNS = [
  /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i, // email address
  /(?:\+?91[\s-]?)?[6-9]\d{9}\b/, // Indian mobile number
  /\b\d{12}\b|\b\d{16}\b|\b\d{4}[\s-]\d{4}[\s-]\d{4}[\s-]\d{4}\b/, // Aadhaar / card number
  /\b[A-Z]{5}\d{4}[A-Z]\b/i, // PAN
  /\b\d{8,}\b/ // any other long identifier
];

/**
 * True when free text appears to contain contact details or identity numbers,
 * which must never appear in a public report.
 * @param {unknown} value
 */
export function containsPersonalData(value) {
  const text = String(value ?? '');
  return PERSONAL_DATA_PATTERNS.some(pattern => pattern.test(text));
}

/**
 * Parses the comma-separated sensitive category setting into a de-duplicated list.
 * @param {unknown} configured
 * @returns {string[]}
 */
export function parseCategoryList(configured) {
  const source = String(configured || DEFAULT_SENSITIVE_CATEGORIES.join(','));
  return [...new Set(source.split(',').map(value => value.trim()).filter(Boolean))];
}

/**
 * Case-insensitive membership test.
 * @param {unknown} category
 * @param {string[]} categories
 */
export function isSensitiveCategory(category, categories) {
  const normalized = String(category ?? '').trim().toLowerCase();
  return categories.some(value => value.toLowerCase() === normalized);
}

/**
 * First client IP from proxy headers, or '' when unknown.
 * @param {{ headers?: Record<string, unknown> }} req
 */
export function clientIp(req) {
  const headers = req?.headers || {};
  return String(headers['x-forwarded-for'] || headers['x-real-ip'] || '').split(',')[0].trim();
}
