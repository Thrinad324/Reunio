export function decodeImageDataUrl(dataUrl, maxBytes, allowedTypes = ['image/jpeg','image/png','image/webp']) {
  const value = String(dataUrl || '');
  if (value.length > Math.ceil(maxBytes * 4 / 3) + 128) throw new Error('Image exceeds the allowed size.');
  const comma = value.indexOf(',');
  if (comma < 0) throw new Error('Invalid image data.');
  const prefix = value.slice(0, comma);
  const mimeType = prefix === 'data:image/jpeg;base64' ? 'image/jpeg'
    : prefix === 'data:image/png;base64' ? 'image/png'
    : prefix === 'data:image/webp;base64' ? 'image/webp' : '';
  if (!mimeType || !allowedTypes.includes(mimeType)) throw new Error('Use a JPG, PNG or WebP image.');
  const base64 = value.slice(comma + 1);
  if (!base64 || !/^[A-Za-z0-9+/]*={0,2}$/.test(base64)) throw new Error('Invalid image encoding.');
  const bytes = Uint8Array.from(atob(base64), character => character.charCodeAt(0));
  if (!bytes.length || bytes.length > maxBytes) throw new Error('Image exceeds the allowed size.');
  let valid = false;
  if (mimeType === 'image/jpeg') valid = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mimeType === 'image/png') valid = bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
  if (mimeType === 'image/webp') valid = bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
  if (!valid) throw new Error('The file contents do not match the selected image format.');
  return { mimeType, base64, bytes };
}
