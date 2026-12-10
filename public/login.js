(async function loginPage() {
  'use strict';

  const $ = id => document.getElementById(id);
  const { api } = window.ReunioUI;
  let auth;
  try {
    auth = await window.ReunioUI.authClient();
  } catch (error) {
    $('msg').textContent = error.message;
    $('msg').className = 'msg err';
    $('submit').disabled = true;
    return;
  }
  const PASSKEY_DECLINED_KEY = 'lfd_passkey_declined';
  const POLICY_VERSION = 'reunio-privacy-terms-draft-2026-12-10';
  let step = 'email';
  let hasPasskey = false;

  /** Only same-site relative paths are allowed as post-login redirects. */
  function safeNext() {
    const value = new URLSearchParams(location.search).get('next') || '/';
    const isRelative = value.startsWith('/') && !value.startsWith('//');
    return isRelative && !/[\\\u0000-\u001f]/.test(value) ? value : '/';
  }
  const next = safeNext();
  const go = () => location.replace(next);

  function say(text, isError = false) {
    $('msg').textContent = text;
    $('msg').className = 'msg' + (isError ? ' err' : '');
    $('email').setAttribute('aria-invalid', String(isError && step === 'email'));
    $('code').setAttribute('aria-invalid', String(isError && step === 'code'));
  }

  /** Accepts the version the server currently requires, so a cached page can never send a stale one. */
  async function recordPolicyAcceptance() {
    let version = POLICY_VERSION;
    try {
      const status = await api('terms/status');
      if (status.accepted) return;
      if (status.version) version = status.version;
    } catch {
      // Fall back to the version bundled with this page.
    }
    await api('terms/accept', {
      method: 'POST',
      body: JSON.stringify({ version, accepted: true })
    });
  }

  function showEmailStep() {
    step = 'email';
    $('code-step').hidden = true;
    $('code').required = false;
    $('email').required = true;
    $('email-step').hidden = false;
    $('back').hidden = true;
    $('submit').innerHTML = 'Email me a code <span aria-hidden="true">↗</span>';
    $('title').textContent = 'Welcome back.';
    $('sub').textContent = 'A one-time code. No password, no fuss.';
    say('');
    $('email').focus();
  }

  function showPolicyStep() {
    step = 'policy';
    $('email-step').hidden = true;
    $('code-step').hidden = true;
    $('email').required = false;
    $('code').required = false;
    $('back').hidden = true;
    $('submit').textContent = 'Accept & continue';
    $('title').textContent = 'One more step.';
    $('sub').textContent = 'Please review and accept the current Reunio Terms and Privacy notice draft.';
    say('');
    $('terms-consent').focus();
  }

  function showCodeStep(email) {
    step = 'code';
    $('email-step').hidden = true;
    $('code-step').hidden = false;
    $('code').required = true;
    $('back').hidden = false;
    $('submit').textContent = 'Verify & sign in';
    $('title').textContent = 'Check your inbox.';
    $('sub').textContent = 'Enter the six-digit code we sent to ' + email;
    say('Code sent. It expires in 10 minutes.');
    $('code').focus();
  }

  function offerPasskey() {
    $('form').hidden = true;
    $('passkey').hidden = false;
    $('title').textContent = 'Make next time effortless.';
    $('sub').textContent = 'One quick setup, then sign in with your device.';
    $('add').focus();
  }

  async function requestCode() {
    if (!$('terms-consent').checked) throw new Error('Please accept the Terms and Privacy notice to continue.');
    const email = $('email').value.trim();
    if (!$('email').checkValidity()) throw new Error('Enter a valid email address.');
    const result = await auth.startLogin({ email });
    hasPasskey = Boolean(result?.has_passkey);
    if (hasPasskey && auth.supportsPasskeys()) {
      try {
        const passkey = await auth.signInWithPasskey({ email });
        if (passkey?.user) {
          await recordPolicyAcceptance();
          return go();
        }
      } catch {
        // Fall back to the emailed code; consent is recorded after successful sign-in.
      }
    }
    return showCodeStep(email);
  }

  async function verifyCode() {
    if (!$('terms-consent').checked) throw new Error('Please accept the Terms and Privacy notice to continue.');
    const code = $('code').value.trim();
    if (!/^\d{6}$/.test(code)) throw new Error('Enter the six-digit code from your email.');
    await auth.verifyCode({ email: $('email').value.trim(), code });
    await recordPolicyAcceptance();
    const declined = localStorage.getItem(PASSKEY_DECLINED_KEY) === '1';
    if (!hasPasskey && auth.supportsPasskeys() && !declined) offerPasskey();
    else go();
  }

  $('form').addEventListener('submit', async event => {
    event.preventDefault();
    const button = $('submit');
    button.disabled = true;
    try {
      if (step === 'email') await requestCode();
      else if (step === 'code') await verifyCode();
      else if (step === 'policy') {
        if (!$('terms-consent').checked) throw new Error('Please accept the Terms and Privacy notice to continue.');
        await recordPolicyAcceptance();
        go();
      }
    } catch (error) {
      say(error.message || 'Could not sign in. Try again.', true);
    } finally {
      button.disabled = false;
    }
  });
  $('back').addEventListener('click', showEmailStep);
  $('add').addEventListener('click', async () => {
    try {
      await auth.registerPasskey();
      go();
    } catch (error) {
      say(error.message, true);
    }
  });
  $('skip').addEventListener('click', () => {
    localStorage.setItem(PASSKEY_DECLINED_KEY, '1');
    go();
  });

  auth.getSession().then(async session => {
    if (!session?.user) return;
    try {
      const status = await api('terms/status');
      if (status.accepted) go();
      else showPolicyStep();
    } catch (error) {
      showPolicyStep();
      say(error.message || 'We could not check your policy acceptance. Please try again.', true);
    }
  });
})();