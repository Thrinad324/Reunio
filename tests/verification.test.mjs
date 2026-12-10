import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeAnswer, editDistance, clueMatches, validAnswers, scoreAnswers,
  REQUIRED_CORRECT_ANSWERS, MAX_VERIFICATION_ATTEMPTS, MAX_ANSWER_LENGTH
} from 'lib/verification.js';
import { createPickupToken, normalizePickupToken, sha256Hex, PICKUP_TOKEN_MIN_LENGTH } from 'lib/crypto.js';

test('policy: two of three answers, two attempts', () => {
  assert.equal(REQUIRED_CORRECT_ANSWERS, 2);
  assert.equal(MAX_VERIFICATION_ATTEMPTS, 2);
});

test('normalizeAnswer ignores case, accents, punctuation and spacing', () => {
  assert.equal(normalizeAnswer('  Blue-ish   STICKER! '), 'blue ish sticker');
  assert.equal(normalizeAnswer('Café'), 'cafe');
  assert.equal(normalizeAnswer(null), '');
});

test('editDistance is a correct Levenshtein distance', () => {
  assert.equal(editDistance('kitten', 'sitting'), 3);
  assert.equal(editDistance('', 'abc'), 3);
  assert.equal(editDistance('same', 'same'), 0);
});

test('clueMatches accepts exact, reordered, partial-word and small-typo answers', () => {
  assert.equal(clueMatches('Red sticker', 'red sticker'), true);
  assert.equal(clueMatches('sticker red', 'red sticker'), true);
  assert.equal(clueMatches('Spiderman sticker on the cap', 'spiderman sticker on cap'), true);
  assert.equal(clueMatches('scrach on lid', 'scratch on lid'), true);
});

test('clueMatches rejects wrong or empty answers', () => {
  assert.equal(clueMatches('green tape', 'red sticker'), false);
  assert.equal(clueMatches('', 'red sticker'), false);
  assert.equal(clueMatches('red sticker', ''), false);
});

test('validAnswers requires exactly three non-empty bounded strings', () => {
  assert.equal(validAnswers(['a', 'b', 'c']), true);
  assert.equal(validAnswers(['a', 'b']), false);
  assert.equal(validAnswers(['a', ' ', 'c']), false);
  assert.equal(validAnswers(['a', 'b', 'x'.repeat(MAX_ANSWER_LENGTH + 1)]), false);
  assert.equal(validAnswers('a,b,c'), false);
  assert.equal(validAnswers(['a', 'b', 3]), false);
});

test('scoreAnswers passes with 2/3 and fails with 1/3', () => {
  const expected = ['red sticker', 'dent on cap', 'initials TK'];
  assert.deepEqual(scoreAnswers(['red sticker', 'dent on the cap', 'nothing'], expected), { correct: 2, passed: true });
  assert.deepEqual(scoreAnswers(['red sticker', 'wrong', 'wrong'], expected), { correct: 1, passed: false });
});

test('pickup tokens are long, random, and stored only as a SHA-256 hash', async () => {
  const first = await createPickupToken();
  const second = await createPickupToken();
  assert.notEqual(first.token, second.token);
  assert.ok(first.token.length >= PICKUP_TOKEN_MIN_LENGTH);
  assert.equal(first.hash, await sha256Hex(first.token));
  assert.match(first.hash, /^[a-f0-9]{64}$/);
  assert.notEqual(first.hash, first.token);
});

test('normalizePickupToken trims and rejects implausible tokens', () => {
  assert.equal(normalizePickupToken('  ' + 'a'.repeat(40) + '  '), 'a'.repeat(40));
  assert.equal(normalizePickupToken('short'), null);
  assert.equal(normalizePickupToken('a'.repeat(500)), null);
  assert.equal(normalizePickupToken(undefined), null);
});

test('sha256Hex matches a known vector', async () => {
  assert.equal(await sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});
