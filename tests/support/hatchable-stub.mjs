// In-memory stand-in for the Hatchable runtime SDK. Each test resets it with `reset()`
// and programs only what it needs: config values, AI responses and database answers.

const state = {
  config: new Map(),
  aiQueue: [],
  aiCalls: [],
  dbHandler: () => ({ rows: [] }),
  dbCalls: [],
  stored: new Map(),
  emails: [],
  scheduled: [],
  user: undefined
};

/** Restores the stub to a clean default state. */
export function reset() {
  state.config = new Map();
  state.aiQueue = [];
  state.aiCalls = [];
  state.dbHandler = () => ({ rows: [] });
  state.dbCalls = [];
  state.stored = new Map();
  state.emails = [];
  state.scheduled = [];
  state.user = undefined;
}

/** Sets project configuration values returned by `config.get`. */
export function setConfig(values) {
  for (const [key, value] of Object.entries(values)) state.config.set(key, value);
}

/** Queues AI gateway responses; each `ai.fetch` call consumes one. */
export function queueAi(...responses) {
  state.aiQueue.push(...responses);
}

/** Programs database answers: `handler(sql, params)` returns `{ rows }`. */
export function onQuery(handler) {
  state.dbHandler = handler;
}

export const calls = {
  get ai() { return state.aiCalls; },
  get db() { return state.dbCalls; },
  get emails() { return state.emails; },
  get stored() { return state.stored; }
};

/** A successful Gemini generateContent response whose text is `payload` as JSON. */
export function geminiOk(payload) {
  return {
    ok: true,
    status: 200,
    json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }] })
  };
}

/** A failed Gemini response, e.g. `geminiError(503, 'The model is overloaded.')`. */
export function geminiError(status, message, hint) {
  return { ok: false, status, error: { message, hint }, json: async () => ({}) };
}

export const config = {
  async get(key) {
    return state.config.has(key) ? state.config.get(key) : undefined;
  }
};

export const ai = {
  async fetch(request) {
    state.aiCalls.push(request);
    const next = state.aiQueue.shift();
    if (!next) throw new Error('Test did not queue an AI response.');
    if (next instanceof Error) throw next;
    return next;
  }
};

export const db = {
  async query(sql, params = []) {
    state.dbCalls.push({ sql, params });
    return state.dbHandler(sql, params) || { rows: [] };
  }
};

export const storage = {
  async put(key, bytes, mimeType) {
    state.stored.set(key, { bytes, mimeType });
  },
  async url(key, { ttl } = {}) {
    return 'https://storage.test/' + key + '?ttl=' + ttl;
  },
  async del(key) {
    state.stored.delete(key);
  }
};

export const auth = {
  async getUser() {
    return state.user === undefined ? { id: 'user-1' } : state.user;
  }
};

/** Sets the signed-in user returned by auth.getUser (null = signed out). */
export function setUser(user) {
  state.user = user;
}

export const scheduler = {
  async now(path, payload) {
    state.scheduled.push({ path, payload });
  }
};

export const email = {
  async send(message) {
    state.emails.push(message);
  }
};
