import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  keywords, similarity, isSuspiciousText, matchingAgent, rankCandidates, notificationAgent,
  MATCH_THRESHOLD, MATCH_WEIGHTS, TEXT_ONLY_WEIGHTS, RECOVERY_POLICY
} from 'lib/agents.js';

const base = new Date('2026-12-01T10:00:00Z');
const at = hours => new Date(base.getTime() + hours * 3600000).toISOString();

const lostBottle = {
  type: 'lost', title: 'Blue steel water bottle', category: 'Water Bottle',
  description: 'Blue stainless flask with a dented cap and a sticker', location_name: 'Library', occurred_at: at(0)
};
const foundBottle = {
  type: 'found', title: 'Metal flask', category: 'Water Bottle',
  description: 'Blue metallic bottle, dented lid, sticker on side', location_name: 'Library', occurred_at: at(5)
};
const foundLaptop = {
  type: 'found', title: 'Grey laptop', category: 'Laptop',
  description: 'Silver laptop with stickers', location_name: 'Cafeteria', occurred_at: at(5)
};

test('weights always sum to 100', () => {
  const sum = weights => Object.values(weights).reduce((a, b) => a + b, 0);
  assert.equal(sum(MATCH_WEIGHTS), 100);
  assert.equal(sum(TEXT_ONLY_WEIGHTS), 100);
});

test('keywords drop filler words and expand synonyms', () => {
  const words = keywords('The AirPods were found near the library');
  assert.ok(words.has('earbuds'));
  assert.ok(words.has('library'));
  assert.ok(!words.has('the'));
  assert.ok(!words.has('found'));
});

test('similarity understands synonyms people actually use', () => {
  assert.ok(similarity('lost my flask', 'found a water bottle') > 0);
  assert.ok(similarity('grey mobile', 'gray smartphone') > 0.5);
  assert.equal(similarity('', 'anything'), 0);
});

test('isSuspiciousText flags padded or repetitive descriptions that game the matcher', () => {
  assert.equal(isSuspiciousText('bottle '.repeat(30)), true);
  assert.equal(isSuspiciousText('x'.repeat(800)), true);
  assert.equal(isSuspiciousText('A blue bottle with a dented cap'), false);
});

test('a matching lost/found pair scores above the threshold with a full breakdown', () => {
  const result = matchingAgent(lostBottle, foundBottle);
  assert.ok(result.score >= MATCH_THRESHOLD, 'score ' + result.score);
  assert.equal(result.category_score, 100);
  assert.equal(result.location_score, 100);
  assert.ok(result.time_score > 90);
  assert.equal(result.image_score, 0, 'no visual signal without two photo descriptions');
});

test('visual descriptions add an image signal when both reports have one', () => {
  const result = matchingAgent(
    { ...lostBottle, visual_description: 'blue stainless steel bottle dented cap' },
    { ...foundBottle, visual_description: 'blue metal bottle with dented lid' }
  );
  assert.ok(result.image_score > 0);
});

test('unrelated items score below the threshold', () => {
  assert.ok(matchingAgent(lostBottle, foundLaptop).score < MATCH_THRESHOLD);
});

test('time window: found far later, or long before the loss, scores zero', () => {
  assert.equal(matchingAgent(lostBottle, { ...foundBottle, occurred_at: at(400) }).score, 0);
  assert.equal(matchingAgent(lostBottle, { ...foundBottle, occurred_at: at(-13) }).score, 0);
  assert.ok(matchingAgent(lostBottle, { ...foundBottle, occurred_at: at(-11) }).score > 0, '12h clock-skew tolerance');
});

test('rankCandidates keeps only the best few above the threshold, best first', () => {
  const weaker = { ...foundBottle, title: 'Bottle', description: 'bottle', location_name: 'Gym' };
  const ranked = rankCandidates(lostBottle, [foundLaptop, weaker, foundBottle], { limit: 2 });
  assert.ok(ranked.length >= 1 && ranked.length <= 2);
  assert.equal(ranked[0].found, foundBottle);
  assert.ok(ranked.every(item => item.score.score >= MATCH_THRESHOLD));
  for (let i = 1; i < ranked.length; i++) assert.ok(ranked[i - 1].score.score >= ranked[i].score.score);
});

test('rankCandidates works from the found side too', () => {
  const ranked = rankCandidates(foundBottle, [lostBottle]);
  assert.equal(ranked[0].lost, lostBottle);
  assert.equal(ranked[0].found, foundBottle);
});

test('notification copy and recovery policy', () => {
  assert.match(notificationAgent('match', 'Blue bottle'), /possible match.*Blue bottle/);
  assert.match(notificationAgent('received', 'Blue bottle'), /received/);
  assert.deepEqual(RECOVERY_POLICY, { expiresHours: 72, karmaPoints: 25 });
});
