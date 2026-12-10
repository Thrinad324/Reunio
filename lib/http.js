import { storage } from 'hatchable';

/**
 * Parses an identifier from a request body or route parameter.
 * @param {unknown} value
 * @returns {number | null} a positive integer, or null
 */
export function toId(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
}

/**
 * Sends a JSON error response.
 * @param {object} res
 * @param {number} status
 * @param {string} message
 * @param {Record<string, unknown>} [extra]
 */
export function fail(res, status, message, extra = {}) {
  return res.status(status).json({ error: message, ...extra });
}

/** Signed thumbnail URL lifetime for public listings, in seconds. */
export const PUBLIC_THUMBNAIL_TTL = 1800;
/** Signed full-photo URL lifetime for verified participants, in seconds. */
export const PRIVATE_PHOTO_TTL = 30;

/**
 * Maps a row from the public found-item projection to the API shape.
 * Never exposes user ids, original photo keys or hidden clues.
 * @param {Record<string, any>} row
 */
export async function toPublicReport(row) {
  return {
    id: row.report_id,
    category: row.category,
    title: row.display_title,
    location_name: row.public_area,
    item_date: row.item_date,
    thumbnail_url: row.photo_thumb_key ? await storage.url(row.photo_thumb_key, { ttl: PUBLIC_THUMBNAIL_TTL }) : null
  };
}

/**
 * Deletes stored files, logging (not throwing) on failure so cleanup never blocks the request.
 * @param {Array<string | null | undefined>} keys
 * @param {Record<string, unknown>} [context]
 */
export async function deleteStoredFiles(keys, context = {}) {
  for (const key of keys.filter(Boolean)) {
    try {
      await storage.del(key);
    } catch (error) {
      console.error('Stored file cleanup failed', { ...context, message: String(error?.message || error).slice(0, 200) });
    }
  }
}
