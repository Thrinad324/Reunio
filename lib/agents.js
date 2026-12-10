const aliases = {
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
  diary: 'notebook book diary'
};
const words = value => {
  const source = String(value || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ');
  const result = new Set();
  for (const word of source.split(/\s+/).filter(item => item.length > 2)) {
    result.add(word);
    for (const alias of String(aliases[word] || '').split(' ').filter(Boolean)) result.add(alias);
  }
  return result;
};
const similarity = (a, b) => {
  const left = words(a), right = words(b);
  if (!left.size || !right.size) return 0;
  const shared = [...left].filter(word => right.has(word)).length;
  return shared / Math.max(left.size, right.size);
};
const locationSimilarity = (a, b) => {
  const normalize = value => String(value || '').toLowerCase()
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
  const leftValue = normalize(a), rightValue = normalize(b);
  if (!leftValue || !rightValue) return 0;
  if (leftValue === rightValue) return 1;
  const left = new Set(leftValue.split(' ')), right = new Set(rightValue.split(' '));
  const shared = [...left].filter(word => right.has(word)).length;
  return shared / Math.max(left.size, right.size);
};
const validDate = value => {
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : 0;
};
const suspiciousText = value => {
  const text = String(value || '');
  if (text.length > 750) return true;
  const tokens = text.toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length > 20 && new Set(tokens).size <= 5) return true;
  return false;
};

export const MATCH_THRESHOLD = 50;
export const MATCH_WINDOW_HOURS = 336;
export const MATCH_WEIGHTS = { visual: 40, text: 30, category: 10, location: 10, time: 10 };

export function intakeAgent(input) {
  return {
    title: String(input.title || '').trim().slice(0, 100),
    category: String(input.category || 'Other').trim().slice(0, 60),
    description: String(input.description || '').trim().slice(0, 1000),
    location_name: String(input.location_name || '').trim().slice(0, 100),
    occurred_at: input.occurred_at
  };
}

export function matchingAgent(lost, found) {
  const lostTime = validDate(lost.occurred_at);
  const foundTime = validDate(found.occurred_at);
  const deltaHours = (foundTime - lostTime) / 3600000;
  const directionValid = deltaHours >= -12 && deltaHours <= MATCH_WINDOW_HOURS;
  if (!directionValid) {
    return { score: 0, image_score: 0, text_score: 0, category_score: 0, location_score: 0, time_score: 0 };
  }

  const hasPhotos = Boolean(lost.visual_description && found.visual_description);
  const visual = hasPhotos ? similarity(lost.visual_description, found.visual_description) : 0;
  const leftText = [lost.title, lost.category, suspiciousText(lost.description) ? '' : lost.description].join(' ');
  const rightText = [found.title, found.category, suspiciousText(found.description) ? '' : found.description].join(' ');
  const text = similarity(leftText, rightText);
  const category = lost.category?.toLowerCase() === found.category?.toLowerCase() ? 1 : 0;
  const location = locationSimilarity(lost.location_name, found.location_name);
  const time = Math.max(0, 1 - Math.max(0, deltaHours) / MATCH_WINDOW_HOURS);
  const score = hasPhotos
    ? visual * MATCH_WEIGHTS.visual + text * MATCH_WEIGHTS.text + category * MATCH_WEIGHTS.category + location * MATCH_WEIGHTS.location + time * MATCH_WEIGHTS.time
    : text * 50 + category * 20 + location * 15 + time * 15;
  return {
    score: Math.round(score),
    image_score: Math.round(visual * 100),
    text_score: Math.round(text * 100),
    category_score: Math.round(category * 100),
    location_score: Math.round(location * 100),
    time_score: Math.round(time * 100)
  };
}
export const notificationAgent = (kind, title) => kind === 'match'
  ? 'A possible match was found for ' + title + '. Sign in to review the lead.'
  : 'Your report for ' + title + ' has been received.';
export const recoveryAgent = () => ({ expiresHours: 72, karmaPoints: 25 });
