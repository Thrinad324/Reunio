/* Shared browser helpers for Reunio pages. Loaded before each page script. */
(function attachReunioUI(global) {
  'use strict';

  const byId = id => document.getElementById(id);

  /** Escapes text for safe interpolation into HTML templates. */
  function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
  }

  let toastTimer = null;
  /** Shows a transient status message (announced by the toast's aria-live region). */
  function toast(message, duration = 4500) {
    const element = byId('toast');
    if (!element) return;
    element.textContent = message;
    element.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => element.classList.remove('show'), duration);
  }

  /** JSON fetch against the app API. Throws an Error carrying the server message. */
  async function api(path, options = {}) {
    const response = await fetch('/api/' + path, {
      credentials: 'same-origin',
      ...options,
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(options.headers || {}) }
    });
    let data = {};
    try {
      data = await response.json();
    } catch {
      data = {};
    }
    if (!response.ok) {
      const error = new Error(friendlyError(response.status, data.error));
      error.status = response.status;
      error.data = data;
      throw error;
    }
    return data;
  }

  /** Platform gate codes (e.g. "login_required") become plain-language messages. */
  const PLATFORM_ERRORS = Object.freeze({
    login_required: 'Please sign in to continue.',
    unauthorized: 'Please sign in to continue.',
    forbidden: 'You do not have access to this page.',
    not_found: 'That page or item could not be found.'
  });

  function friendlyError(status, error) {
    if (error && PLATFORM_ERRORS[error]) return PLATFORM_ERRORS[error];
    if (error && !/^[a-z_]+$/.test(error)) return error;
    if (status === 401) return PLATFORM_ERRORS.login_required;
    if (status === 403) return PLATFORM_ERRORS.forbidden;
    if (status === 429) return 'Too many requests. Please wait a moment and try again.';
    return 'Request failed. Please try again.';
  }

  const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

  /**
   * Accessible modal dialog: hides background content from assistive tech,
   * traps focus, closes on Escape or backdrop click, and restores focus.
   * @param {string} id the .modal-backdrop element id
   */
  function createModal(id) {
    const backdrop = byId(id);
    let returnFocus = null;

    function focusables() {
      return [...backdrop.querySelectorAll(FOCUSABLE)].filter(element => element.offsetParent !== null);
    }
    function onKeydown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = focusables();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    function setBackgroundInert(inert) {
      for (const sibling of document.body.children) {
        if (sibling === backdrop || sibling.id === 'toast' || sibling.tagName === 'SCRIPT') continue;
        if (inert) sibling.setAttribute('inert', '');
        else sibling.removeAttribute('inert');
      }
    }
    function open() {
      returnFocus = document.activeElement;
      backdrop.classList.add('open');
      backdrop.removeAttribute('aria-hidden');
      setBackgroundInert(true);
      document.body.style.overflow = 'hidden';
      document.addEventListener('keydown', onKeydown);
      const target = backdrop.querySelector('[autofocus]') || focusables()[0];
      if (target) target.focus();
    }
    function close() {
      backdrop.classList.remove('open');
      backdrop.setAttribute('aria-hidden', 'true');
      setBackgroundInert(false);
      document.body.style.overflow = '';
      document.removeEventListener('keydown', onKeydown);
      if (returnFocus && typeof returnFocus.focus === 'function') returnFocus.focus();
    }

    backdrop.setAttribute('aria-hidden', 'true');
    backdrop.addEventListener('click', event => {
      if (event.target === backdrop || event.target.closest('[data-close-modal]')) close();
    });
    return { open, close, element: backdrop };
  }

  /**
   * Routes clicks on [data-action] elements inside `root` to handler functions.
   * @param {Element} root
   * @param {Record<string, (element: HTMLElement, event: Event) => void>} handlers
   */
  function delegate(root, handlers) {
    root.addEventListener('click', event => {
      const target = event.target.closest('[data-action]');
      if (!target || !root.contains(target)) return;
      const handler = handlers[target.dataset.action];
      if (handler) handler(target, event);
    });
  }

  let authPromise = null;
  /**
   * Resolves to the platform auth client. Hatchable injects it into pages it
   * serves; when the static frontend is hosted elsewhere (e.g. Vercel, which
   * proxies /__hatchable/* and /api/* to Hatchable) it is loaded on demand.
   * @returns {Promise<object>} window.hatchable.auth
   */
  function authClient() {
    if (global.hatchable?.auth) return Promise.resolve(global.hatchable.auth);
    if (!authPromise) {
      authPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = '/__hatchable/auth.js';
        script.onload = () => (global.hatchable?.auth ? resolve(global.hatchable.auth) : reject(new Error('Sign-in is unavailable.')));
        script.onerror = () => {
          authPromise = null;
          reject(new Error('Sign-in is temporarily unavailable. Please refresh the page.'));
        };
        document.head.appendChild(script);
      });
    }
    return authPromise;
  }

  /** The signed-in end user, or null (also null when sign-in cannot load). */
  async function currentUser() {
    try {
      const session = await (await authClient()).getSession();
      return session?.user || null;
    } catch {
      return null;
    }
  }

  /** Marks a region busy while content loads (for screen readers). */
  function setBusy(element, busy) {
    if (element) element.setAttribute('aria-busy', busy ? 'true' : 'false');
  }

  global.ReunioUI = Object.freeze({ byId, escapeHTML, toast, api, friendlyError, authClient, currentUser, createModal, delegate, setBusy });
})(typeof window !== 'undefined' ? window : globalThis);
