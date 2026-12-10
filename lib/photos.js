import { storage } from 'hatchable';
import crypto from 'node:crypto';
import { identifyItemImage } from 'lib/vision.js';
import { reserveUserDailyLimit, numericSetting, photoAiEnabled } from 'lib/security.js';
import { photoAiGate, classifyVisionError, photoExtension } from 'lib/report-rules.js';

/**
 * Runs optional Gemini identification for a report photo, honouring (in order)
 * the sensitive-category rule, the user's AI consent, the admin switch and the daily AI quota.
 * Never throws: a failure is reported as a status so the report is still saved.
 * @param {{ id: string }} user
 * @param {{ mimeType: string, base64: string }} image
 * @param {{ sensitive: boolean, aiConsent: boolean, aiCategorySafe?: boolean }} options
 * @returns {Promise<{ status: string, description: string }>}
 */
export async function describePhoto(user, image, { sensitive, aiConsent, aiCategorySafe = true }) {
  const gated = photoAiGate({ sensitive, aiConsent, aiCategorySafe, aiEnabled: await photoAiEnabled() });
  if (gated) return { status: gated, description: '' };
  if (!await reserveUserDailyLimit(user.id, 'identify', await numericSetting('identify_daily_limit', 20))) {
    return { status: 'daily_limit', description: '' };
  }
  try {
    const identified = await identifyItemImage(image);
    return { status: 'identified', description: String(identified.visual_description || '').slice(0, 600) };
  } catch (error) {
    const status = classifyVisionError(error);
    if (status === 'unavailable') {
      console.error('Gemini photo identification failed ' + JSON.stringify({
        status: error?.status || null,
        hint: error?.hint || null,
        message: String(error?.message || 'Unknown Gemini error').slice(0, 240)
      }));
    }
    return { status, description: '' };
  }
}

/**
 * Stores a validated image privately under the user's folder with an unguessable name.
 * @returns {Promise<string>} the storage key
 */
export async function storePhoto(userId, bytes, mimeType, prefix = '') {
  const key = 'reports/' + userId + '/' + prefix + crypto.randomUUID() + '.' + photoExtension(mimeType);
  await storage.put(key, bytes, mimeType);
  return key;
}
