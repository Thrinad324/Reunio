// The agentic recovery workflow through its real handlers: ownership verification,
// one-time pickup token, redemption by the finder and confirmation by the owner.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { reset, onQuery, calls } from './support/hatchable-stub.mjs';
import { makeRequest, makeResponse } from './support/http.mjs';
import { sha256Hex } from 'lib/crypto.js';
import { sendTransactionalToUsers } from 'lib/notify.js';
import verify from '../api/verify.js';
import recovery from '../api/recovery.js';
import redeem from '../api/redeem.js';
import confirmReceipt from '../api/confirm-receipt.js';
import respond from '../api/matches/respond.js';

const CLUES = { clue_one: 'red sticker', clue_two: 'dent on cap', clue_three: 'initials TK' };

/**
 * A scripted database: each entry maps a SQL fragment to rows (or a function of params).
 * Policy acceptance and rate limits pass unless overridden.
 */
function database(script = {}) {
  const defaults = {
    terms_acceptances: [{ accepted: true }],
    record_user_action: [{ allowed: true }],
    queue_email_notification: []
  };
  const table = { ...defaults, ...script };
  onQuery((sql, params) => {
    const key = Object.keys(table).find(fragment => sql.includes(fragment));
    if (!key) return { rows: [] };
    const value = table[key];
    return { rows: typeof value === 'function' ? value(params) : value };
  });
}

const call = async (handler, body, user = { id: 'owner-1' }) => {
  const res = makeResponse();
  await handler(makeRequest({ body, user }), res);
  return res;
};

beforeEach(() => reset());

test('verify: the owner passes with two of three hidden details', async () => {
  database({
    owner_verification_clues: [{ match_status: 'accepted', ...CLUES }],
    get_match_parties: [{ found_report_id: 9 }],
    found_report_verification_status: [{ attempts_used: 0, locked_at: null }],
    'count(*)::int AS total': [{ total: 0 }],
    'INSERT INTO verification_attempts': [{ id: 1 }],
    mark_match_verified: [{ finder_id: 'finder-1', found_report_id: 9 }]
  });
  const res = await call(verify, { match_id: 5, answers: ['Red sticker', 'dent on the cap', 'no idea'] });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.passed, true);
  const attempt = calls.db.find(entry => entry.sql.includes('INSERT INTO verification_attempts'));
  assert.equal(attempt.params[3], '[]', 'typed answers are never stored');
  assert.ok(calls.db.some(entry => entry.sql.includes('insert_notification_event')), 'the finder is notified');
});

test('verify: wrong answers fail, consume an attempt and reveal nothing', async () => {
  database({
    owner_verification_clues: [{ match_status: 'accepted', ...CLUES }],
    get_match_parties: [{ found_report_id: 9 }],
    found_report_verification_status: [{ attempts_used: 0 }],
    'count(*)::int AS total': [{ total: 0 }],
    reserve_found_verification_attempt: [{ attempts_used: 1 }],
    'INSERT INTO verification_attempts': [{ id: 2 }]
  });
  const res = await call(verify, { match_id: 5, answers: ['blue', 'scratch', 'none'] });
  assert.equal(res.body.passed, false);
  assert.equal(res.body.attempts_remaining, 1);
  assert.ok(!JSON.stringify(res.body).includes('red sticker'), 'correct clues are never echoed');
});

test('verify: blocked before both people accept, after two attempts, and when locked', async () => {
  database({ owner_verification_clues: [{ match_status: 'suggested', ...CLUES }] });
  assert.equal((await call(verify, { match_id: 5, answers: ['a', 'b', 'c'] })).statusCode, 409);

  database({
    owner_verification_clues: [{ match_status: 'accepted', ...CLUES }],
    get_match_parties: [{ found_report_id: 9 }],
    found_report_verification_status: [{ attempts_used: 0 }],
    'count(*)::int AS total': [{ total: 2 }]
  });
  assert.equal((await call(verify, { match_id: 5, answers: ['a', 'b', 'c'] })).statusCode, 429);

  database({
    owner_verification_clues: [{ match_status: 'accepted', ...CLUES }],
    get_match_parties: [{ found_report_id: 9 }],
    found_report_verification_status: [{ attempts_used: 4, locked_at: '2026-12-10' }]
  });
  assert.equal((await call(verify, { match_id: 5, answers: ['a', 'b', 'c'] })).statusCode, 429);
});

test('verify: rejects malformed input and unknown matches', async () => {
  database();
  assert.equal((await call(verify, { match_id: 'x', answers: ['a', 'b', 'c'] })).statusCode, 400);
  assert.equal((await call(verify, { match_id: 5, answers: ['a', 'b'] })).statusCode, 400);
  assert.equal((await call(verify, { match_id: 5, answers: ['a', 'b', 'c'] })).statusCode, 404);
});

test('recovery: only the verified owner gets a one-time token, stored as a hash', async () => {
  database({
    get_match_parties: [{ owner_id: 'owner-1', finder_id: 'finder-1', found_report_id: 9, status: 'verified' }],
    create_owner_recovery_token: [{ token_id: 3, expires_at: '2026-12-13T00:00:00Z' }]
  });
  const res = await call(recovery, { match_id: 5 });
  assert.equal(res.statusCode, 201);
  assert.ok(res.body.token.length >= 30);
  assert.equal(res.body.policy.expires_hours, 72);
  const saved = calls.db.find(entry => entry.sql.includes('create_owner_recovery_token'));
  assert.equal(saved.params[2], await sha256Hex(res.body.token), 'only the SHA-256 hash is persisted');

  const finder = await call(recovery, { match_id: 5 }, { id: 'finder-1' });
  assert.equal(finder.statusCode, 404, 'the finder cannot mint a token');
});

test('redeem: the finder redeems by hash; invalid or reused tokens are refused', async () => {
  const token = 'a'.repeat(40);
  const hash = await sha256Hex(token);
  database({ redeem_recovery_token: params => (params[0] === hash ? [{ match_id: 5 }] : []) });
  const ok = await call(redeem, { token }, { id: 'finder-1' });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.body.awaiting_owner_confirmation, true);
  assert.equal((await call(redeem, { token: 'b'.repeat(40) }, { id: 'finder-1' })).statusCode, 404);
  assert.equal((await call(redeem, { token: 'short' }, { id: 'finder-1' })).statusCode, 400);
});

test('confirm receipt closes the case and announces the karma award', async () => {
  database({ confirm_owner_receipt: [{ finder_id: 'finder-1' }] });
  const res = await call(confirmReceipt, { match_id: 5 });
  assert.equal(res.statusCode, 200);
  assert.match(res.body.message, /25 karma points/);
  database();
  assert.equal((await call(confirmReceipt, { match_id: 5 })).statusCode, 404, 'cannot confirm twice');
});

test('match response: accept/reject notifies the other participant', async () => {
  database({ respond_to_match: [{ status: 'accepted', other_user_id: 'finder-1', owner_response: 'accepted', finder_response: 'accepted' }] });
  const res = await call(respond, { match_id: 5, response: 'accept' });
  assert.equal(res.statusCode, 200);
  assert.match(res.body.message, /owner can now verify/);
  assert.equal((await call(respond, { match_id: 5, response: 'maybe' })).statusCode, 400);
});

test('emails go only to users who opted in, never include clues, and never throw', async () => {
  onQuery(() => ({ rows: [{ email: 'a@x.test' }, { email: 'a@x.test' }] }));
  assert.equal(await sendTransactionalToUsers(['u1', 'u1', null], 'A possible match <b>', 'Sign in <now>'), true);
  assert.equal(calls.emails.length, 1);
  assert.deepEqual(calls.emails[0].to, ['a@x.test']);
  assert.ok(!calls.emails[0].html.includes('<b>'), 'subject is HTML-escaped');
  assert.equal(calls.db[0].params[1], 'matches', 'match emails respect the matches preference');
  assert.equal(await sendTransactionalToUsers([], 's', 'm'), false);
  onQuery(() => { throw new Error('db down'); });
  assert.equal(await sendTransactionalToUsers(['u1'], 'Status', 'm'), false);
});
