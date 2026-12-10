// End-to-end tests of POST /api/identify through the real handler, with the database
// and Gemini replaced by the in-memory stub. Covers what a real user hits in the form.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { reset, setConfig, queueAi, onQuery, calls, geminiOk, geminiError } from './support/hatchable-stub.mjs';
import { makeRequest, makeResponse, PNG_DATA_URL } from './support/http.mjs';
import identify, { access, methods } from '../api/identify.js';

const consented = { photo_consent: true, photo_ai_consent: true, photo_ai_safe: true };

/** A database where the user accepted the terms and every rate limit has room. */
function happyDatabase({ termsAccepted = true, userLimitOk = true, ipLimitOk = true } = {}) {
  onQuery(sql => {
    if (sql.includes('terms_acceptances')) return { rows: [{ accepted: termsAccepted }] };
    if (sql.includes('record_ip_action')) return { rows: [{ allowed: ipLimitOk }] };
    if (sql.includes('record_user_action')) return { rows: [{ allowed: userLimitOk }] };
    return { rows: [] };
  });
}

async function call(body, options = {}) {
  const res = makeResponse();
  await identify(makeRequest({ body, ...options }), res);
  return res;
}

beforeEach(() => {
  reset();
  happyDatabase();
});

test('route is POST-only and requires a signed-in app user', () => {
  assert.equal(access, 'user');
  assert.deepEqual(methods, ['POST']);
});

test('identifies a photo WITHOUT a category chosen first and suggests one', async () => {
  // Regression: the form used to refuse identification until the user picked a category.
  queueAi(geminiOk({ item_name: 'Over-ear headphones', category: 'Headphones', brand: 'Koss', colors: ['black'], visual_description: 'Black over-ear headphones.' }));
  const res = await call({ ...consented, photo_data: PNG_DATA_URL, category: '' });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.identified, true);
  assert.equal(res.body.suggested_category, 'Headphones');
  assert.equal(res.body.item.brand, 'Koss');
});

test('still identifies when the user left the category on "Other"', async () => {
  queueAi(geminiOk({ item_name: 'Umbrella', category: 'Umbrella' }));
  const res = await call({ ...consented, photo_data: PNG_DATA_URL, category: 'Other' });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.suggested_category, 'Umbrella');
});

test('falls back to keyword category suggestion when the model says "Other"', async () => {
  queueAi(geminiOk({ item_name: 'Steel thermos flask', category: 'Other' }));
  const res = await call({ ...consented, photo_data: PNG_DATA_URL });
  assert.equal(res.body.suggested_category, 'Water Bottle');
});

test('survives a Gemini 503 burst thanks to retries', async () => {
  queueAi(geminiError(503, 'The model is overloaded.'), geminiOk({ item_name: 'Backpack', category: 'Bag / Backpack' }));
  const res = await call({ ...consented, photo_data: PNG_DATA_URL });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.item.item_name, 'Backpack');
});

test('never sends a photo to AI without all three consents', async () => {
  for (const missing of ['photo_consent', 'photo_ai_consent', 'photo_ai_safe']) {
    const res = await call({ ...consented, [missing]: false, photo_data: PNG_DATA_URL });
    assert.equal(res.statusCode, 409, missing);
    assert.equal(res.body.skipped, 'skipped_no_ai_consent');
  }
  assert.equal(calls.ai.length, 0);
});

test('blocks sensitive categories and sensitive wording before calling AI', async () => {
  for (const body of [
    { category: 'Passport' },
    { category: 'ID Card' },
    { category: 'Other', title: 'Found a passport near the library' },
    { category: 'Other', description: 'blue debit card' }
  ]) {
    const res = await call({ ...consented, photo_data: PNG_DATA_URL, ...body });
    assert.equal(res.statusCode, 409, JSON.stringify(body));
    assert.equal(res.body.skipped, 'skipped_sensitive');
  }
  assert.equal(calls.ai.length, 0);
});

test('discards the AI answer when the photo turns out to be a sensitive item', async () => {
  queueAi(geminiOk({ item_name: 'Leather wallet', category: 'Wallet / Purse', visual_description: 'brown wallet' }));
  const res = await call({ ...consented, photo_data: PNG_DATA_URL });
  assert.equal(res.statusCode, 409);
  assert.equal(res.body.skipped, 'skipped_sensitive');
  assert.equal(res.body.item, undefined, 'no description of the sensitive item is returned');
});

test('respects the admin switch that disables photo AI', async () => {
  setConfig({ photo_ai_enabled: 'false' });
  const res = await call({ ...consented, photo_data: PNG_DATA_URL });
  assert.equal(res.statusCode, 409);
  assert.equal(res.body.skipped, 'disabled_by_admin');
});

test('requires the current Terms/Privacy acceptance (428)', async () => {
  happyDatabase({ termsAccepted: false });
  const res = await call({ ...consented, photo_data: PNG_DATA_URL });
  assert.equal(res.statusCode, 428);
  assert.equal(res.body.policy_required, true);
});

test('rejects non-JSON and cross-origin requests (CSRF guard)', async () => {
  const notJson = await call({ ...consented }, { headers: { 'content-type': 'text/plain' } });
  assert.equal(notJson.statusCode, 415);
  const crossSite = await call({ ...consented }, { headers: { origin: 'https://evil.example' } });
  assert.equal(crossSite.statusCode, 403);
  const proxied = makeResponse();
  queueAi(geminiOk({ item_name: 'Keys', category: 'Keys' }));
  await identify(makeRequest({
    body: { ...consented, photo_data: PNG_DATA_URL },
    headers: { origin: 'https://reunio.vercel.app', 'x-forwarded-host': 'reunio.vercel.app' }
  }), proxied);
  assert.equal(proxied.statusCode, 200, 'the trusted Vercel front end may proxy requests');
});

test('enforces per-user and per-network rate limits (429)', async () => {
  happyDatabase({ userLimitOk: false });
  const res = await call({ ...consented, photo_data: PNG_DATA_URL }, { headers: { 'x-forwarded-for': '10.0.0.1' } });
  assert.equal(res.statusCode, 429);
  happyDatabase({ ipLimitOk: false });
  const ipRes = await call({ ...consented, photo_data: PNG_DATA_URL }, { headers: { 'x-forwarded-for': '10.0.0.1' } });
  assert.equal(ipRes.statusCode, 429);
  const ipQuery = calls.db.find(entry => entry.sql.includes('record_ip_action'));
  assert.notEqual(ipQuery.params[0], '10.0.0.1', 'the raw IP address is never stored');
  assert.match(ipQuery.params[0], /^[a-f0-9]{64}$/);
});

test('rejects images that are not real JPG/PNG/WebP files (400)', async () => {
  const fake = 'data:image/png;base64,' + Buffer.from('<script>alert(1)</script>').toString('base64');
  for (const photo_data of [undefined, 'not-a-data-url', 'data:image/gif;base64,R0lGOD', fake]) {
    const res = await call({ ...consented, photo_data });
    assert.equal(res.statusCode, 400, String(photo_data).slice(0, 30));
  }
  assert.equal(calls.ai.length, 0);
});

test('explains missing AI setup (412) and transient failure (502)', async () => {
  queueAi(geminiError(412, 'No google key configured', 'setup_required'));
  const setup = await call({ ...consented, photo_data: PNG_DATA_URL });
  assert.equal(setup.statusCode, 412);
  assert.equal(setup.body.setup_required, true);

  queueAi(geminiError(400, 'Bad request'));
  const failed = await call({ ...consented, photo_data: PNG_DATA_URL });
  assert.equal(failed.statusCode, 502);
  assert.match(failed.body.error, /Try another clear image/);
});
