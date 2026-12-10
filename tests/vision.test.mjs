import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { reset, setConfig, queueAi, calls, geminiOk, geminiError } from './support/hatchable-stub.mjs';
import {
  cleanText, normalizeVisionResult, parseJson, askGemini, identifyItemImage, isTransientError, isRetiredModelError
} from 'lib/vision.js';

const noSleep = async () => {};

beforeEach(() => reset());

test('cleanText removes control characters and URLs and enforces the length cap', () => {
  assert.equal(cleanText('blue\u0000 bottle https://evil.example/x www.spam.test end', 100), 'blue bottle end');
  assert.equal(cleanText('a'.repeat(50), 10), 'a'.repeat(10));
  assert.equal(cleanText(null, 10), '');
});

test('normalizeVisionResult bounds untrusted model output to a fixed shape', () => {
  const result = normalizeVisionResult({
    item_name: 'Water bottle',
    category: 'Water Bottle',
    colors: ['blue', 'silver', 'red', 'green', 'black', 'white'],
    visible_details: Array.from({ length: 10 }, (_, i) => 'detail ' + i),
    brand: 'Milton',
    model: '',
    visual_description: 'A steel bottle.',
    injected: 'ignore me'
  });
  assert.equal(result.colors.length, 5);
  assert.equal(result.visible_details.length, 6);
  assert.equal(result.injected, undefined);
  assert.deepEqual(Object.keys(result).sort(), ['brand', 'category', 'colors', 'item_name', 'model', 'visible_details', 'visual_description']);
});

test('normalizeVisionResult falls back safely for empty or non-object answers', () => {
  for (const value of [null, 'text', 42, {}]) {
    const result = normalizeVisionResult(value);
    assert.equal(result.item_name, 'Unidentified item');
    assert.equal(result.category, 'Other');
    assert.deepEqual(result.colors, []);
  }
});

test('parseJson tolerates code fences and surrounding prose', () => {
  assert.deepEqual(parseJson('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(parseJson('Here you go: {"a":{"b":2}} thanks'), { a: { b: 2 } });
  assert.throws(() => parseJson('no json here'), /invalid JSON/);
});

test('isTransientError recognises overload, rate-limit and timeout failures', () => {
  for (const status of [408, 429, 500, 502, 503, 504]) assert.equal(isTransientError({ status }), true);
  assert.equal(isTransientError(new Error('The Gemini request timed out.')), true);
  assert.equal(isTransientError(new Error('The model is overloaded. Please try again later.')), true);
  assert.equal(isTransientError({ status: 400, message: 'Bad image' }), false);
  assert.equal(isTransientError({ status: 412, message: 'No google key configured' }), false);
});

test('isRetiredModelError recognises unknown or retired models', () => {
  assert.equal(isRetiredModelError(new Error('models/gemini-x is not found for API version v1beta')), true);
  assert.equal(isRetiredModelError(new Error('Request failed with 404')), true);
  assert.equal(isRetiredModelError(new Error('The model is overloaded')), false);
});

test('askGemini uses the configured model and returns parsed JSON', async () => {
  setConfig({ gemini_model: 'gemini-test-primary' });
  queueAi(geminiOk({ item_name: 'Umbrella' }));
  const answer = await askGemini([{ text: 'hi' }], 'unit-test', { sleep: noSleep });
  assert.deepEqual(answer, { item_name: 'Umbrella' });
  assert.equal(calls.ai.length, 1);
  assert.match(calls.ai[0].path, /gemini-test-primary:generateContent$/);
  assert.equal(calls.ai[0].body.generationConfig.responseMimeType, 'application/json');
});

test('askGemini retries a 503 burst and succeeds without the user seeing an error', async () => {
  // Regression: real-photo testing showed ~40% of identifications failed on a single 503.
  queueAi(geminiError(503, 'The model is overloaded.'), geminiError(503, 'The model is overloaded.'), geminiOk({ item_name: 'Headphones' }));
  const sleeps = [];
  const answer = await askGemini([{ text: 'hi' }], 'unit-test', { sleep: async ms => { sleeps.push(ms); } });
  assert.equal(answer.item_name, 'Headphones');
  assert.equal(calls.ai.length, 3);
  assert.deepEqual(sleeps, [400, 800], 'uses exponential backoff');
});

test('askGemini falls back to the secondary model after repeated overload', async () => {
  setConfig({ gemini_model: 'primary', gemini_fallback_model: 'secondary' });
  queueAi(geminiError(503, 'busy'), geminiError(503, 'busy'), geminiError(503, 'busy'), geminiError(503, 'busy'), geminiOk({ item_name: 'Keys' }));
  const answer = await askGemini([{ text: 'hi' }], 'unit-test', { sleep: noSleep });
  assert.equal(answer.item_name, 'Keys');
  assert.match(calls.ai.at(-1).path, /models\/secondary:/);
});

test('askGemini switches straight to the fallback when the primary model is retired', async () => {
  setConfig({ gemini_model: 'old-model', gemini_fallback_model: 'new-model' });
  queueAi(geminiError(404, 'models/old-model is not found'), geminiOk({ ok: true }));
  await askGemini([{ text: 'hi' }], 'unit-test', { sleep: noSleep });
  assert.equal(calls.ai.length, 2);
  assert.match(calls.ai[1].path, /models\/new-model:/);
});

test('askGemini does not retry permanent errors such as a missing API key', async () => {
  queueAi(geminiError(412, 'No google key configured', 'setup_required'));
  await assert.rejects(askGemini([{ text: 'hi' }], 'unit-test', { sleep: noSleep }), error => error.status === 412);
  assert.equal(calls.ai.length, 1);
});

test('askGemini stops retrying once the time budget is spent', async () => {
  let clock = 0;
  queueAi(geminiError(503, 'busy'), geminiError(503, 'busy'), geminiError(503, 'busy'), geminiOk({}));
  const now = () => {
    clock += 7000; // every check looks like a slow call
    return clock;
  };
  await assert.rejects(askGemini([{ text: 'hi' }], 'unit-test', { sleep: noSleep, now }), error => error.status === 503);
  assert.ok(calls.ai.length < 4, 'never spends the whole retry and fallback chain past the budget');
});

test('identifyItemImage sends the image inline and normalises the answer', async () => {
  queueAi(geminiOk({ item_name: 'Scientific calculator', category: 'Calculator', brand: 'Casio', model: 'fx-85WA', colors: ['grey'] }));
  const item = await identifyItemImage({ mimeType: 'image/jpeg', base64: 'AAAA' });
  assert.equal(item.brand, 'Casio');
  assert.equal(item.category, 'Calculator');
  const parts = calls.ai[0].body.contents[0].parts;
  assert.match(parts[0].text, /Ignore text, handwriting/);
  assert.deepEqual(parts[1], { inlineData: { mimeType: 'image/jpeg', data: 'AAAA' } });
});

test('identifyItemImage rejects unvalidated input before calling the AI', async () => {
  await assert.rejects(identifyItemImage({ mimeType: 'image/gif', base64: 'AAAA' }), /validated JPG, PNG or WebP/);
  await assert.rejects(identifyItemImage(null), /validated/);
  assert.equal(calls.ai.length, 0);
});
