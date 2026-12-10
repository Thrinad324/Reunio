/** Answers needed (out of three) to prove ownership. */
export const REQUIRED_CORRECT_ANSWERS = 2;
/** Verification attempts allowed per owner per match. */
export const MAX_VERIFICATION_ATTEMPTS = 2;
export const MAX_ANSWER_LENGTH = 120;

/**
 * Lower-cases, strips accents and punctuation, and collapses whitespace so
 * "Blue-ish  Sticker!" and "blueish sticker" compare sensibly.
 * @param {unknown} value
 * @returns {string}
 */
export function normalizeAnswer(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

/**
 * Levenshtein distance using a single rolling row (O(n) memory).
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
export function editDistance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const above = row[j];
      const substitution = diagonal + (a[i - 1] === b[j - 1] ? 0 : 1);
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, substitution);
      diagonal = above;
    }
  }
  return row[b.length];
}

/**
 * Tolerant comparison of an owner's answer with a finder's hidden clue:
 * exact match, ≥60% shared words, or a small typo distance.
 * @param {unknown} answer
 * @param {unknown} expected
 * @returns {boolean}
 */
export function clueMatches(answer, expected) {
  const given = normalizeAnswer(answer);
  const target = normalizeAnswer(expected);
  if (!given || !target) return false;
  if (given === target) return true;

  const givenWords = new Set(given.split(' '));
  const targetWords = new Set(target.split(' '));
  const shared = [...givenWords].filter(word => targetWords.has(word)).length;
  if (shared / Math.max(givenWords.size, targetWords.size) >= 0.6) return true;

  const compactGiven = given.replace(/ /g, '');
  const compactTarget = target.replace(/ /g, '');
  const longest = Math.max(compactGiven.length, compactTarget.length);
  const tolerance = Math.min(3, Math.max(1, Math.floor(longest * 0.15)));
  return editDistance(compactGiven, compactTarget) <= tolerance;
}

/**
 * @param {unknown} answers
 * @returns {answers is string[]} true when exactly three non-empty answers within length limits
 */
export function validAnswers(answers) {
  return Array.isArray(answers) &&
    answers.length === 3 &&
    answers.every(value => typeof value === 'string' && value.trim() && value.length <= MAX_ANSWER_LENGTH);
}

/**
 * @param {string[]} answers
 * @param {string[]} expected
 * @returns {{ correct: number, passed: boolean }}
 */
export function scoreAnswers(answers, expected) {
  const correct = answers.reduce((total, answer, index) => total + (clueMatches(answer, expected[index]) ? 1 : 0), 0);
  return { correct, passed: correct >= REQUIRED_CORRECT_ANSWERS };
}
