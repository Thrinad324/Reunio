import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  inferSensitiveCategory, containsPersonalData, parseCategoryList, isSensitiveCategory, clientIp, DEFAULT_SENSITIVE_CATEGORIES
} from 'lib/privacy.js';
import {
  isCategory, isAcceptableEventDate, intakeReport, personalDataError, validateNewReport, validateReportEdit,
  parsePrivateClues, photoAiGate, classifyVisionError, visionMessage, suggestCategory, photoExtension,
  FUTURE_TOLERANCE_MS, MESSAGES
} from 'lib/report-rules.js';
import { decodeImageDataUrl } from 'lib/images.js';
import { escapeHtml } from 'lib/notify.js';
import { PNG_DATA_URL, JPEG_DATA_URL } from './support/http.mjs';

test('inferSensitiveCategory detects identity documents and payment items in free text', () => {
  // Regression: these regexes were double-escaped and silently never matched anything.
  assert.equal(inferSensitiveCategory('Found a passport near Block C'), 'Passport');
  assert.equal(inferSensitiveCategory('aadhar card in the canteen'), 'Aadhaar');
  assert.equal(inferSensitiveCategory("driver's license"), 'Driving Licence');
  assert.equal(inferSensitiveCategory('my student ID'), 'ID Card');
  assert.equal(inferSensitiveCategory('blue Debit Card'), 'Bank Card');
  assert.equal(inferSensitiveCategory('brown leather wallet'), 'Wallet / Purse');
  assert.equal(inferSensitiveCategory('blue water bottle'), null);
  assert.equal(inferSensitiveCategory('passports'), null, 'matches whole words only');
});

test('containsPersonalData catches emails, phone numbers and ID/card numbers', () => {
  for (const text of ['mail me at a.b@college.edu', 'call 9876543210', '+91 9876543210', '1234 5678 9012 3456', 'PAN ABCDE1234F', 'id 123456789012']) {
    assert.equal(containsPersonalData(text), true, text);
  }
  for (const text of ['Blue bottle with dented cap', 'Room 204, Block B', 'lost on 12/10']) {
    assert.equal(containsPersonalData(text), false, text);
  }
});

test('sensitive category configuration is parsed, de-duplicated and case-insensitive', () => {
  assert.deepEqual(parseCategoryList(' A, B ,A,, C '), ['A', 'B', 'C']);
  assert.deepEqual(parseCategoryList(''), [...DEFAULT_SENSITIVE_CATEGORIES]);
  assert.equal(isSensitiveCategory('passport', DEFAULT_SENSITIVE_CATEGORIES), true);
  assert.equal(isSensitiveCategory(' ID CARD ', DEFAULT_SENSITIVE_CATEGORIES), true);
  assert.equal(isSensitiveCategory('Water Bottle', DEFAULT_SENSITIVE_CATEGORIES), false);
});

test('clientIp takes the first forwarded address', () => {
  assert.equal(clientIp({ headers: { 'x-forwarded-for': '1.2.3.4, 10.0.0.1' } }), '1.2.3.4');
  assert.equal(clientIp({ headers: { 'x-real-ip': '5.6.7.8' } }), '5.6.7.8');
  assert.equal(clientIp({}), '');
});

test('event dates may not be in the future beyond clock skew', () => {
  const now = Date.parse('2026-12-10T12:00:00Z');
  assert.equal(isAcceptableEventDate('2026-12-10T11:00:00Z', now), true);
  assert.equal(isAcceptableEventDate(new Date(now + FUTURE_TOLERANCE_MS - 1000).toISOString(), now), true);
  assert.equal(isAcceptableEventDate('2026-12-11T12:00:00Z', now), false);
  assert.equal(isAcceptableEventDate('not a date', now), false);
});

test('intakeReport trims and caps every field', () => {
  const data = intakeReport({ title: '  ' + 'x'.repeat(150), description: 'd'.repeat(2000), location_name: ' Library ' });
  assert.equal(data.title.length, 100);
  assert.equal(data.description.length, 1000);
  assert.equal(data.location_name, 'Library');
  assert.equal(data.category, 'Other');
});

test('validateNewReport walks through each rule in order', () => {
  const now = Date.parse('2026-12-10T12:00:00Z');
  const good = { type: 'found', title: 'Blue bottle', category: 'Water Bottle', description: 'dented cap', location_name: 'Library', occurred_at: '2026-12-10T09:00:00Z' };
  const check = (input, overrides = {}) => validateNewReport({ ...good, ...input }, intakeReport({ ...good, ...input, ...overrides }), now);
  assert.equal(check({}), null);
  assert.equal(check({ type: 'stolen' }), 'Choose lost or found.');
  assert.match(check({ title: '' }), /Complete the item/);
  assert.match(check({ occurred_at: '2027-01-01T00:00:00Z' }), /future/);
  assert.equal(check({ category: 'Spaceship' }), 'Choose a valid category.');
  assert.match(check({ description: '' }), /description or a photo/);
  assert.equal(check({ description: '', photo_data: PNG_DATA_URL }), null);
  assert.equal(check({ description: 'call 9876543210' }), MESSAGES.personalData);
});

test('ID-card reports may not include a person’s name', () => {
  assert.equal(personalDataError({ title: 'ID card', description: 'Name Rahul Sharma', category: 'ID Card' }), MESSAGES.idCardName);
  assert.equal(personalDataError({ title: 'Blue bottle', description: 'Steel Flask', category: 'Water Bottle' }), null);
});

test('validateReportEdit rejects bad fields and personal data', () => {
  const now = Date.parse('2026-12-10T12:00:00Z');
  const fields = { title: 'Bottle', description: 'blue', category: 'Water Bottle', occurred_at: '2026-12-09T00:00:00Z' };
  assert.equal(validateReportEdit(fields, now), null);
  assert.match(validateReportEdit({ ...fields, category: 'Nope' }, now), /Check the item/);
  assert.equal(validateReportEdit({ ...fields, description: 'me@x.com' }, now), MESSAGES.personalData);
});

test('private clues: found reports need exactly three, lost reports up to three', () => {
  assert.deepEqual(parsePrivateClues('found', [' a ', 'b', 'c']), ['a', 'b', 'c']);
  assert.equal(parsePrivateClues('found', ['a', 'b']), null);
  assert.equal(parsePrivateClues('found', ['a', ' ', 'c']), null);
  assert.deepEqual(parsePrivateClues('lost', []), []);
  assert.equal(parsePrivateClues('lost', ['a', 'b', 'c', 'd']), null);
  assert.equal(parsePrivateClues('lost', ['x'.repeat(101)]), null);
});

test('photoAiGate applies sensitive > consent > category > admin switch, in that order', () => {
  assert.equal(photoAiGate({ sensitive: true, aiConsent: true, aiEnabled: true }), 'skipped_sensitive');
  assert.equal(photoAiGate({ sensitive: false, aiConsent: false, aiEnabled: true }), 'skipped_no_ai_consent');
  assert.equal(photoAiGate({ sensitive: false, aiConsent: true, aiEnabled: true, aiCategorySafe: false }), 'skipped_uncertain_category');
  assert.equal(photoAiGate({ sensitive: false, aiConsent: true, aiEnabled: false }), 'disabled_by_admin');
  assert.equal(photoAiGate({ sensitive: false, aiConsent: true, aiEnabled: true }), null);
});

test('vision errors and messages are user-friendly', () => {
  assert.equal(classifyVisionError({ status: 412 }), 'needs_ai_setup');
  assert.equal(classifyVisionError({ hint: 'setup_required' }), 'needs_ai_setup');
  assert.equal(classifyVisionError(new Error('No google key configured')), 'needs_ai_setup');
  assert.equal(classifyVisionError({ status: 503 }), 'unavailable');
  assert.equal(visionMessage('identified', 'A blue bottle'), 'A blue bottle');
  assert.match(visionMessage('skipped_sensitive'), /never sent to Gemini/);
  assert.equal(visionMessage('unknown-status'), null);
});

test('suggestCategory maps descriptions to safe categories only', () => {
  assert.equal(suggestCategory('stainless thermos'), 'Water Bottle');
  assert.equal(suggestCategory('black AirPods case'), 'Headphones');
  assert.equal(suggestCategory('grey MacBook'), 'Laptop');
  assert.equal(suggestCategory('mystery object'), null);
  assert.ok(!['ID Card', 'Passport', 'Bank Card'].includes(suggestCategory('passport id card bank card')));
});

test('categories and file extensions', () => {
  assert.equal(isCategory('Umbrella'), true);
  assert.equal(isCategory('Electronics'), false);
  assert.equal(photoExtension('image/png'), 'png');
  assert.equal(photoExtension('image/webp'), 'webp');
  assert.equal(photoExtension('image/jpeg'), 'jpg');
});

test('decodeImageDataUrl validates type, encoding, size and magic bytes', () => {
  assert.equal(decodeImageDataUrl(PNG_DATA_URL, 1024).mimeType, 'image/png');
  assert.equal(decodeImageDataUrl(JPEG_DATA_URL, 1024).mimeType, 'image/jpeg');
  assert.throws(() => decodeImageDataUrl('garbage', 1024), /Invalid image data/);
  assert.throws(() => decodeImageDataUrl('data:image/gif;base64,R0lGOD', 1024), /JPG, PNG or WebP/);
  assert.throws(() => decodeImageDataUrl('data:image/png;base64,***', 1024), /Invalid image encoding/);
  assert.throws(() => decodeImageDataUrl(PNG_DATA_URL, 10), /exceeds/);
  assert.throws(() => decodeImageDataUrl(PNG_DATA_URL.replace('image/png', 'image/jpeg'), 1024), /do not match/);
  assert.throws(() => decodeImageDataUrl(PNG_DATA_URL, 1024, ['image/jpeg']), /JPG, PNG or WebP/);
});

test('escapeHtml neutralises markup in notification emails', () => {
  assert.equal(escapeHtml('<img src=x onerror="a">&\''), '&lt;img src=x onerror=&quot;a&quot;&gt;&amp;&#39;');
});
