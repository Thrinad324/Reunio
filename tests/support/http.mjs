// Minimal request/response doubles matching the Hatchable handler contract.

/**
 * Builds a request as Hatchable passes it to a handler.
 * @param {{ body?: unknown, headers?: Record<string, string>, user?: { id: string } | null, method?: string }} [options]
 */
export function makeRequest({ body = {}, headers = {}, user = { id: 'user-1' }, method = 'POST' } = {}) {
  return {
    method,
    body,
    user,
    headers: { 'content-type': 'application/json', host: 'reunio.test', ...headers }
  };
}

/** Captures status, headers and JSON body written by a handler. */
export function makeResponse() {
  const res = {
    statusCode: 200,
    headers: {},
    body: undefined,
    status(code) {
      res.statusCode = code;
      return res;
    },
    setHeader(name, value) {
      res.headers[name.toLowerCase()] = value;
    },
    json(payload) {
      res.body = payload;
      return res;
    }
  };
  return res;
}

/** A tiny but real PNG (8x8) as a data URL, valid for the magic-byte check. */
export const PNG_DATA_URL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8CAFTEMNQkAVr4/wTdGnNsAAAAASUVORK5CYII=';

/** A tiny JPEG header, valid for the magic-byte check. */
export const JPEG_DATA_URL = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]).toString('base64');
