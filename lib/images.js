export const IMAGE_TYPES = Object.freeze(['image/jpeg', 'image/png', 'image/webp']);

const DATA_URL_PREFIXES = Object.freeze({
  'data:image/jpeg;base64': 'image/jpeg',
  'data:image/png;base64': 'image/png',
  'data:image/webp;base64': 'image/webp'
});

const startsWith = (bytes, signature, offset = 0) => signature.every((value, index) => bytes[offset + index] === value);

/** Magic-byte checks so a renamed file cannot masquerade as an image. */
const SIGNATURE_CHECKS = Object.freeze({
  'image/jpeg': bytes => startsWith(bytes, [0xff, 0xd8, 0xff]),
  'image/png': bytes => bytes.length >= 8 && startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  'image/webp': bytes => bytes.length >= 12 && startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)
});

/**
 * Decodes and validates a base64 image data URL.
 * Rejects oversized payloads before decoding, unknown types, malformed base64
 * and files whose bytes do not match the declared format.
 * @param {unknown} dataUrl
 * @param {number} maxBytes maximum decoded size
 * @param {string[]} [allowedTypes]
 * @returns {{ mimeType: string, base64: string, bytes: Uint8Array }}
 * @throws {Error} with a user-safe message
 */
export function decodeImageDataUrl(dataUrl, maxBytes, allowedTypes = IMAGE_TYPES) {
  const value = String(dataUrl || '');
  if (value.length > Math.ceil(maxBytes * 4 / 3) + 128) throw new Error('Image exceeds the allowed size.');
  const comma = value.indexOf(',');
  if (comma < 0) throw new Error('Invalid image data.');

  const mimeType = DATA_URL_PREFIXES[value.slice(0, comma)] || '';
  if (!mimeType || !allowedTypes.includes(mimeType)) throw new Error('Use a JPG, PNG or WebP image.');

  const base64 = value.slice(comma + 1);
  if (!base64 || !/^[A-Za-z0-9+/]*={0,2}$/.test(base64)) throw new Error('Invalid image encoding.');

  const bytes = Uint8Array.from(atob(base64), character => character.charCodeAt(0));
  if (!bytes.length || bytes.length > maxBytes) throw new Error('Image exceeds the allowed size.');
  if (!SIGNATURE_CHECKS[mimeType](bytes)) throw new Error('The file contents do not match the selected image format.');
  return { mimeType, base64, bytes };
}
