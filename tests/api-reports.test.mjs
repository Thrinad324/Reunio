// POST /api/reports through the real handler: validation, photo storage, AI description
// (reused from the form or generated at save time) and privacy rules.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { reset, setConfig, queueAi, onQuery, calls, geminiOk, geminiError, setUser } from './support/hatchable-stub.mjs';
import { makeRequest, makeResponse, JPEG_DATA_URL } from './support/http.mjs';
import reports from '../api/reports.js';

const NOW = new Date(Date.now() - 3600000).toISOString();
const FOUND = {
  type: 'found', category: 'Water Bottle', title: 'Blue bottle', description: 'Blue steel bottle',
  location_name: 'Library entrance', occurred_at: NOW, private_clues: ['black loop', 'white band', 'shine']
};
const PHOTO = { photo_data: JPEG_DATA_URL, photo_consent: true, photo_ai_consent: true, photo_ai_safe: true };

function database() {
  onQuery(sql => {
    if (sql.includes('terms_acceptances')) return { rows: [{ accepted: true }] };
    if (sql.includes('record_user_action')) return { rows: [{ allowed: true }] };
    if (sql.includes('FROM campus_locations')) return { rows: [{ id: 7, name: 'Library entrance' }] };
    if (sql.includes('INSERT INTO reports')) return { rows: [{ id: 42, type: 'found', category: 'Water Bottle', title: 'Blue bottle', location_name: 'Library entrance', status: 'open', created_at: NOW }] };
    return { rows: [] };
  });
}

async function post(body) {
  const res = makeResponse();
  await reports(makeRequest({ body, method: 'POST' }), res);
  return res;
}

const insertedReport = () => calls.db.find(entry => entry.sql.includes('INSERT INTO reports'));

beforeEach(() => {
  reset();
  database();
});

test('creates a found report with private clues and a confirmation notification', async () => {
  const res = await post(FOUND);
  assert.equal(res.statusCode, 201);
  assert.equal(res.body.report.id, 42);
  const clues = calls.db.find(entry => entry.sql.includes('INSERT INTO private_clues'));
  assert.deepEqual(clues.params.slice(2), ['black loop', 'white band', 'shine']);
  assert.ok(calls.db.some(entry => entry.sql.includes('INSERT INTO notifications')));
});

test('reuses the AI description from the form instead of calling Gemini again', async () => {
  // Regression: a second Gemini call at save time failed during an overload burst,
  // leaving the saved report without its visual description.
  const res = await post({ ...FOUND, ...PHOTO, ai_visual_description: 'A blue bottle with a black cap and white band.' });
  assert.equal(res.statusCode, 201);
  assert.equal(calls.ai.length, 0, 'no second AI call');
  const params = insertedReport().params;
  assert.equal(params[10], 'A blue bottle with a black cap and white band.');
  assert.equal(params[11], 'identified');
  assert.equal(calls.stored.size, 1, 'photo stored privately');
});

test('falls back to describing the photo at save time when the form had no AI result', async () => {
  queueAi(geminiOk({ item_name: 'Bottle', category: 'Water Bottle', visual_description: 'Server-side description.' }));
  await post({ ...FOUND, ...PHOTO });
  assert.equal(calls.ai.length, 1);
  assert.equal(insertedReport().params[10], 'Server-side description.');
});

test('saves the report even when Gemini stays unavailable', async () => {
  for (let i = 0; i < 6; i++) queueAi(geminiError(503, 'The model is overloaded.'));
  const res = await post({ ...FOUND, ...PHOTO });
  assert.equal(res.statusCode, 201);
  assert.equal(insertedReport().params[11], 'unavailable');
  assert.match(res.body.vision_message, /temporarily unavailable/);
});

test('never trusts a form AI description without consent, for sensitive items or with personal data', async () => {
  const cases = [
    { ...FOUND, ...PHOTO, photo_ai_consent: false, ai_visual_description: 'desc' },
    { ...FOUND, ...PHOTO, category: 'Passport', ai_visual_description: 'desc' },
    { ...FOUND, ...PHOTO, ai_visual_description: 'call me on 9876543210' }
  ];
  for (const body of cases) {
    reset();
    database();
    queueAi(geminiOk({ visual_description: 'from server' }));
    await post(body);
    assert.notEqual(insertedReport().params[10], body.ai_visual_description, JSON.stringify(body).slice(0, 80));
  }
});

test('form AI descriptions are sanitised and capped', async () => {
  await post({ ...FOUND, ...PHOTO, ai_visual_description: 'Blue https://evil.example bottle ' + 'x'.repeat(900) });
  const description = insertedReport().params[10];
  assert.ok(description.length <= 600);
  assert.ok(!description.includes('evil.example'));
});

test('admin switch disables reuse of form AI results too', async () => {
  setConfig({ photo_ai_enabled: 'false' });
  await post({ ...FOUND, ...PHOTO, ai_visual_description: 'desc' });
  assert.equal(insertedReport().params[10], '');
  assert.equal(insertedReport().params[11], 'disabled_by_admin');
});

test('sensitive wording turns the report private and hides the title', async () => {
  await post({ ...FOUND, title: 'Found a passport', description: 'near the gate' });
  const params = insertedReport().params;
  assert.equal(params[2], 'Passport');
  assert.equal(params[3], 'Sensitive item');
});

test('validation: clues, personal data, photo consent and sign-in', async () => {
  assert.equal((await post({ ...FOUND, private_clues: ['only one'] })).statusCode, 400);
  assert.equal((await post({ ...FOUND, description: 'mail me at a@b.co' })).statusCode, 400);
  assert.equal((await post({ ...FOUND, ...PHOTO, photo_consent: false })).statusCode, 400);
  setUser(null);
  assert.equal((await post(FOUND)).statusCode, 401);
});
