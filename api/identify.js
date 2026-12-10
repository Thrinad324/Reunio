import { identifyItemImage } from 'lib/vision.js';
import { decodeImageDataUrl } from 'lib/images.js';
import { consumeUserLimit, mutationAllowed, requirePolicyAcceptance, numericSetting, consumeIpLimit, photoAiEnabled, sensitiveCategories, isSensitiveCategory } from 'lib/security.js';
import { PHOTO_MAX_BYTES, classifyVisionError, photoAiGate, suggestCategory, isCategory } from 'lib/report-rules.js';
import { fail } from 'lib/http.js';
import { inferSensitiveCategory } from 'lib/privacy.js';

export const access = 'user';
export const methods = ['POST'];

/**
 * Image intelligence while the user fills in a report: Gemini describes the photo and
 * the app suggests an item name, category and description. Applies the same rules as
 * report photos: explicit AI consent, the admin switch, and never for sensitive categories.
 */
export default async function identify(req, res) {
  if (!await mutationAllowed(req, res)) return undefined;
  if (!await requirePolicyAcceptance(req.user.id, res)) return undefined;
  const body = req.body || {};
  const categories = await sensitiveCategories();
  const category = String(body.category || '').trim();
  const inferredSensitiveCategory = inferSensitiveCategory(String(body.title || '') + ' ' + String(body.description || ''));
  const sensitive = Boolean(inferredSensitiveCategory) || isSensitiveCategory(category, categories);
  // The photo itself decides the category, so an empty or "Other" choice is fine. Only a
  // known sensitive category (ID / bank cards etc.) or sensitive wording blocks Gemini.
  const categorySafe = !sensitive && (!category || category === 'Other' || isCategory(category));
  const gated = photoAiGate({
    sensitive,
    aiConsent: body.photo_consent === true && body.photo_ai_consent === true && body.photo_ai_safe === true,
    aiCategorySafe: categorySafe,
    aiEnabled: await photoAiEnabled()
  });
  if (gated) {
    const message = gated === 'skipped_uncertain_category'
      ? 'Choose a known non-sensitive item category before using photo identification. Your photo can still be stored privately without AI.'
      : 'Photo identification was skipped.';
    return fail(res, 409, message, { skipped: gated });
  }
  if (!await consumeIpLimit(req, res, 'identify', 60)) return undefined;
  if (!await consumeUserLimit(req, res, 'identify', await numericSetting('identify_daily_limit', 20))) return undefined;

  let image;
  try {
    image = decodeImageDataUrl(body.photo_data, PHOTO_MAX_BYTES);
  } catch (error) {
    return fail(res, 400, error.message);
  }
  try {
    const item = await identifyItemImage({ mimeType: image.mimeType, base64: image.base64 });
    if (isSensitiveCategory(item.category, categories) || inferSensitiveCategory(item.item_name)) {
      return fail(res, 409, 'This looks like a sensitive item (ID, wallet or payment card). Its photo stays private and is not described by AI.', { skipped: 'skipped_sensitive' });
    }
    const modelCategory = isCategory(item.category) && item.category !== 'Other' ? item.category : null;
    const suggested = modelCategory || suggestCategory(item.item_name, item.category, item.visual_description);
    return res.json({ identified: true, item, suggested_category: suggested });
  } catch (error) {
    console.error('Photo identification failed ' + JSON.stringify({
      status: error?.status || null,
      message: String(error?.message || 'Unknown error').slice(0, 240)
    }));
    if (classifyVisionError(error) === 'needs_ai_setup') {
      return fail(res, 412, 'Connect a Google AI provider in Hatchable Setup to enable photo identification.', { setup_required: true });
    }
    return fail(res, 502, 'Photo identification failed. Try another clear image.');
  }
}
