/** Synonym groups so "AirPods" can match "earbuds", "flask" can match "bottle", etc. */
const ALIASES = Object.freeze({
  earbuds: 'earphones earbuds airpods wireless earbuds',
  earbud: 'earphones earbuds airpods wireless earbuds',
  airpods: 'earphones earbuds airpods wireless earbuds',
  headset: 'headphones headset earphones',
  headphones: 'headphones headset earphones',
  mobile: 'phone mobile smartphone',
  smartphone: 'phone mobile smartphone',
  backpack: 'bag backpack schoolbag',
  schoolbag: 'bag backpack schoolbag',
  bottle: 'water bottle flask',
  flask: 'water bottle flask',
  adapter: 'charger adapter power cable',
  charger: 'charger adapter power cable',
  notebook: 'notebook book diary',
  diary: 'notebook book diary',
  // Materials and colours as vision models and people describe them differently.
  steel: 'metal metallic steel stainless',
  stainless: 'metal metallic steel stainless',
  metal: 'metal metallic steel stainless',
  metallic: 'metal metallic steel stainless',
  aluminium: 'metal metallic aluminium aluminum',
  aluminum: 'metal metallic aluminium aluminum',
  grey: 'grey gray silver',
  gray: 'grey gray silver',
  silver: 'grey gray silver',
  navy: 'navy blue',
  maroon: 'maroon red',
  cap: 'cap lid',
  lid: 'cap lid',
  spectacles: 'spectacles glasses eyeglasses',
  glasses: 'spectacles glasses eyeglasses',
  wallet: 'wallet purse',
  purse: 'wallet purse',
  laptop: 'laptop notebook computer',
  phone: 'phone mobile smartphone',
  keys: 'keys key keychain',
  key: 'keys key keychain'
});

/** Filler words that carry no identifying information and would dilute similarity. */
const STOP_WORDS = new Set([
  'the', 'and', 'with', 'its', 'for', 'from', 'that', 'this', 'there', 'their', 'has', 'have', 'was', 'were',
  'are', 'not', 'but', 'any', 'some', 'very', 'into', 'onto', 'near', 'beside', 'standing', 'lying', 'placed',
  'shown', 'visible', 'image', 'photo', 'picture', 'appears', 'item', 'object', 'featuring', 'various', 'which',
  'lost', 'found', 'left', 'after', 'during'
]);

export const MATCH_THRESHOLD = 50;
export const MATCH_WINDOW_HOURS = 336;
/** A found report may be logged at most this many hours before the reported loss. */
export const EARLY_FOUND_TOLERANCE_HOURS = 12;
/** Weights when both reports carry an AI visual description. Sum = 100. */
export const MATCH_WEIGHTS = Object.freeze({ visual: 40, text: 30, category: 10, location: 10, time: 10 });
/** Weights when visual descriptions are unavailable. Sum = 100. */
export const TEXT_ONLY_WEIGHTS = Object.freeze({ text: 50, category: 20, location: 15, time: 15 });

const HOUR_MS = 3600000;
const ZERO_SCORE = Object.freeze({ score: 0, image_score: 0, text_score: 0, category_score: 0, location_score: 0, time_score: 0 });

/**
 * Tokenises text into lower-case words (3+ chars, filler words removed) expanded with synonyms.
 * @param {unknown} value
 * @returns {Set<string>}
 */
export function keywords(value) {
  const source = String(value ?? '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ');
  const result = new Set();
  for (const word of source.split(/\s+/).filter(item => item.length > 2 && !STOP_WORDS.has(item))) {
    result.add(word);
    for (const alias of String(ALIASES[word] || '').split(' ').filter(Boolean)) result.add(alias);
  }
  return result;
}

/**
 * Overlap of keyword sets, 0..1.
 * @param {unknown} a
 * @param {unknown} b
 */
export function similarity(a, b) {
  const left = keywords(a);
  const right = keywords(b);
  if (!left.size || !right.size) return 0;
  const shared = [...left].filter(word => right.has(word)).length;
  return shared / Math.max(left.size, right.size);
}

const timestamp = value => {
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : 0;
};

/**
 * Detects padded or repetitive descriptions that try to game the matcher.
 * @param {unknown} value
 */
export function isSuspiciousText(value) {
  const text = String(value ?? '');
  if (text.length > 750) return true;
  const tokens = text.toLowerCase().split(/\s+/).filter(Boolean);
  return tokens.length > 20 && new Set(tokens).size <= 5;
}

const searchableText = report => [
  report.title,
  report.category,
  isSuspiciousText(report.description) ? '' : report.description
].join(' ');

const sameText = (a, b) => String(a ?? '').toLowerCase() === String(b ?? '').toLowerCase();

/**
 * Scores how likely a found report is the lost item (0..100) with a per-signal breakdown.
 * @param {object} lost
 * @param {object} found
 * @param {{ windowHours?: number }} [options]
 */
export function matchingAgent(lost, found, { windowHours = MATCH_WINDOW_HOURS } = {}) {
  const deltaHours = (timestamp(found.occurred_at) - timestamp(lost.occurred_at)) / HOUR_MS;
  if (deltaHours < -EARLY_FOUND_TOLERANCE_HOURS || deltaHours > windowHours) return { ...ZERO_SCORE };

  const hasVisuals = Boolean(lost.visual_description && found.visual_description);
  const visual = hasVisuals ? similarity(lost.visual_description, found.visual_description) : 0;
  const text = similarity(searchableText(lost), searchableText(found));
  const category = sameText(lost.category, found.category) ? 1 : 0;
  const location = sameText(lost.location_name, found.location_name) ? 1 : 0;
  const time = Math.max(0, 1 - Math.max(0, deltaHours) / windowHours);

  const score = hasVisuals
    ? visual * MATCH_WEIGHTS.visual + text * MATCH_WEIGHTS.text + category * MATCH_WEIGHTS.category +
      location * MATCH_WEIGHTS.location + time * MATCH_WEIGHTS.time
    : text * TEXT_ONLY_WEIGHTS.text + category * TEXT_ONLY_WEIGHTS.category +
      location * TEXT_ONLY_WEIGHTS.location + time * TEXT_ONLY_WEIGHTS.time;

  return {
    score: Math.round(score),
    image_score: Math.round(visual * 100),
    text_score: Math.round(text * 100),
    category_score: category * 100,
    location_score: location * 100,
    time_score: Math.round(time * 100)
  };
}

/**
 * Ranks candidates for a queued report and keeps the best few above the threshold.
 * @param {object} report the queued report (lost or found)
 * @param {object[]} candidates reports of the opposite type
 * @param {{ threshold?: number, windowHours?: number, limit?: number }} [options]
 */
export function rankCandidates(report, candidates, { threshold = MATCH_THRESHOLD, windowHours = MATCH_WINDOW_HOURS, limit = 3 } = {}) {
  return candidates
    .map(candidate => {
      const lost = report.type === 'lost' ? report : candidate;
      const found = report.type === 'found' ? report : candidate;
      return { lost, found, score: matchingAgent(lost, found, { windowHours }) };
    })
    .filter(item => item.score.score >= threshold)
    .sort((a, b) => b.score.score - a.score.score)
    .slice(0, limit);
}

/** In-app notification copy. */
export const notificationAgent = (kind, title) => kind === 'match'
  ? 'A possible match was found for ' + title + '. Sign in to review the lead.'
  : 'Your report for ' + title + ' has been received.';

/** Recovery policy: token lifetime and finder reward. */
export const RECOVERY_POLICY = Object.freeze({ expiresHours: 72, karmaPoints: 25 });
