import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { reset, setConfig, queueAi, onQuery, calls, geminiOk, geminiError } from './support/hatchable-stub.mjs';
import { makeRequest, makeResponse } from './support/http.mjs';
import {
  mutationAllowed, trustedHosts, numericSetting, sensitiveCategories, requirePolicyAcceptance, photoAiEnabled,
  DEFAULT_TRUSTED_ORIGINS, CURRENT_POLICY_VERSION
} from 'lib/security.js';
import { needsReview, blendScores, reviewPayload, reviewAllowed, reviewMatch, REVIEW_BAND, CLEAR_MARGIN } from 'lib/review.js';
import { toId, fail, toPublicReport } from 'lib/http.js';
import acceptTerms from '../api/terms/accept.js';

beforeEach(() => reset());

test('CSRF guard: JSON only, and the Origin must be this host or a trusted front end', async () => {
  const check = async headers => {
    const res = makeResponse();
    const allowed = await mutationAllowed(makeRequest({ headers }), res);
    return { allowed, status: res.statusCode };
  };
  assert.deepEqual(await check({ 'content-type': 'text/plain' }), { allowed: false, status: 415 });
  assert.equal((await check({})).allowed, true, 'no Origin header (same-origin fetch) is allowed');
  assert.equal((await check({ origin: 'https://reunio.test' })).allowed, true);
  assert.equal((await check({ origin: 'https://' + DEFAULT_TRUSTED_ORIGINS })).allowed, true, 'the Vercel site is trusted');
  assert.deepEqual(await check({ origin: 'https://evil.example' }), { allowed: false, status: 403 });
  assert.deepEqual(await check({ origin: 'not a url' }), { allowed: false, status: 403 });
});

test('trusted front-end hosts are configurable', async () => {
  setConfig({ trusted_origins: 'reunio.example.org, other.example.org' });
  const res = makeResponse();
  assert.equal(await mutationAllowed(makeRequest({ headers: { origin: 'https://other.example.org' } }), res), true);
  assert.equal(await mutationAllowed(makeRequest({ headers: { origin: 'https://' + DEFAULT_TRUSTED_ORIGINS } }), makeResponse()), false);
  assert.ok(trustedHosts({ headers: { host: 'A.test', 'x-forwarded-host': 'b.test, c.test' } }, '').has('c.test'));
});

test('numeric settings fall back and are clamped', async () => {
  assert.equal(await numericSetting('missing', 7), 7);
  setConfig({ big: '5000', bad: 'abc', low: '-3' });
  assert.equal(await numericSetting('big', 10), 100);
  assert.equal(await numericSetting('bad', 10), 10);
  assert.equal(await numericSetting('low', 10), 1);
});

test('sensitive categories always include the defaults plus configured extras', async () => {
  setConfig({ sensitive_categories: 'Laptop' });
  const categories = await sensitiveCategories();
  assert.ok(categories.includes('Passport'));
  assert.ok(categories.includes('Laptop'));
});

test('photo AI is on by default and can be switched off', async () => {
  assert.equal(await photoAiEnabled(), true);
  setConfig({ photo_ai_enabled: 'FALSE' });
  assert.equal(await photoAiEnabled(), false);
});

test('policy acceptance gate answers 428 with the version to accept', async () => {
  onQuery(() => ({ rows: [{ accepted: false }] }));
  const res = makeResponse();
  assert.equal(await requirePolicyAcceptance('user-1', res), false);
  assert.equal(res.statusCode, 428);
  assert.equal(res.body.version, CURRENT_POLICY_VERSION);
});

test('POST /api/terms/accept only records the current version', async () => {
  const stale = makeResponse();
  await acceptTerms(makeRequest({ body: { version: 'old-version', accepted: true } }), stale);
  assert.equal(stale.statusCode, 400);
  const ok = makeResponse();
  await acceptTerms(makeRequest({ body: { version: CURRENT_POLICY_VERSION, accepted: true } }), ok);
  assert.equal(ok.statusCode, 200);
  assert.deepEqual(calls.db.at(-1).params, ['user-1', CURRENT_POLICY_VERSION]);
});

test('reviewer agent is consulted only for borderline scores and blended 60/40', () => {
  assert.equal(needsReview(50 - REVIEW_BAND, 50), true);
  assert.equal(needsReview(50 + CLEAR_MARGIN - 1, 50), true);
  assert.equal(needsReview(50 + CLEAR_MARGIN, 50), false);
  assert.equal(needsReview(10, 50), false);
  assert.equal(blendScores(40, 90), 60);
});

test('reviewer never sees hidden clues or user ids', () => {
  const payload = reviewPayload({ title: 'Bottle', category: 'Water Bottle', description: 'blue', user_id: 'u1', clue_one: 'secret', location_name: 'Library', occurred_at: new Date('2026-12-01T00:00:00Z') });
  assert.deepEqual(Object.keys(payload).sort(), ['category', 'description', 'location', 'occurred_at', 'photo_description', 'title']);
  assert.ok(!JSON.stringify(payload).includes('secret'));
});

test('reviewer is skipped for sensitive items or when switched off', async () => {
  const isSensitive = category => category === 'Passport';
  assert.equal(await reviewAllowed({ category: 'Passport' }, { category: 'Passport' }, isSensitive), false);
  assert.equal(await reviewAllowed({ category: 'Keys' }, { category: 'Keys' }, isSensitive), true);
  setConfig({ ai_match_review: 'false' });
  assert.equal(await reviewAllowed({ category: 'Keys' }, { category: 'Keys' }, isSensitive), false);
});

test('reviewMatch clamps the probability and degrades gracefully', async () => {
  queueAi(geminiOk({ same_item_probability: 140 }));
  assert.equal(await reviewMatch({ title: 'a' }, { title: 'b' }), 100);
  queueAi(geminiOk({ same_item_probability: 'unsure' }));
  assert.equal(await reviewMatch({ title: 'a' }, { title: 'b' }), null);
  queueAi(geminiError(400, 'bad request'));
  assert.equal(await reviewMatch({ title: 'a' }, { title: 'b' }), null, 'never throws');
});

test('http helpers: ids, errors and the public projection', async () => {
  assert.equal(toId('42'), 42);
  for (const bad of ['', null, '0', '-1', '1.5', 'abc']) assert.equal(toId(bad), null);
  const res = makeResponse();
  fail(res, 404, 'Not found', { code: 'x' });
  assert.deepEqual([res.statusCode, res.body], [404, { error: 'Not found', code: 'x' }]);
  const report = await toPublicReport({ report_id: 1, category: 'Keys', display_title: 'Found item', public_area: 'Reported area', item_date: '2026-12-01', photo_thumb_key: 'k', user_id: 'secret' });
  assert.equal(report.user_id, undefined);
  assert.match(report.thumbnail_url, /^https:\/\/storage\.test\/k\?ttl=1800$/);
});
