// Login: the sign-in page. Signing in (with the username or an email of the account and the password, or a passkey:
// the one this device last used is tried by itself), creating an account, Forgot Password and the reset link, turning
// passkey sign-in on right after a password sign-in, and the links emails carry: verifying the account's email, and
// confirming another email of the account's. The API checks everything again; the checks here only say what's wrong
// sooner. Signing in with Apple, Google, or Microsoft is on standby: its code is commented out (see APPLE, GOOGLE, AND
// MICROSOFT below).

const authForm = document.getElementById('auth-form');
const pageTitle = document.querySelector('header .logo');
const formHint = document.getElementById('form-hint');
const usernameInput = document.getElementById('username');
const usernameLabel = document.getElementById('username-label');
const emailInput = document.getElementById('email');
const birthdateInput = document.getElementById('birthdate');
const passwordInput = document.getElementById('password');
const passwordLabel = document.getElementById('password-label');
const verifyInput = document.getElementById('verify-password');
const termsInput = document.getElementById('agree-terms');
const passkeyInput = document.getElementById('turn-on-passkey');
const primaryBtn = document.getElementById('primary-action-btn');
const passkeyBtn = document.getElementById('passkey-btn');
const toggleBtn = document.getElementById('toggle-mode-btn');
const forgotBtn = document.getElementById('forgot-btn');
const statusMessage = document.getElementById('status-message');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SESSION_KEYS = ['prismal_jwt', 'prismal_username', 'prismal_last_activity'];

// The API's rules (account.js readUsername, passwords.js passwordRuleProblem). Usernames: 5 to 30
// characters, any you can see, counted the way a person does (an emoji is one). Passwords: 8 to 256
// characters, any at all, counted as Unicode characters (an emoji joined from several, like a family, is
// several).
const MIN_USERNAME = LIMITS.usernameMin;
const MAX_USERNAME = LIMITS.username;
const MIN_PASSWORD = LIMITS.passwordMin;
const MAX_PASSWORD = LIMITS.password;
// Invisible characters (control, format, and default-ignorable ones, and the blank Braille pattern),
// except the joiners, variation selectors, and tags inside emoji (the API's HIDDEN_CHARACTERS)
const HIDDEN_CHARACTERS = /(?![\u200C\u200D\uFE00-\uFE0F\u{E0020}-\u{E007F}\u{E0100}-\u{E01EF}])[\p{Cc}\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}\u2800]/u;

// Characters as a person counts them (an accented letter or an emoji is one)
function countCharacters(text) {
  if (typeof Intl === 'object' && typeof Intl.Segmenter === 'function') {
    return [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(text)].length;
  }
  return [...text].length;
}

// What's wrong with a new username, or '' when it's fine
function usernameProblem(value) {
  const name = value.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (HIDDEN_CHARACTERS.test(name)) return "Usernames can't have invisible characters, or ones that change which way text runs.";
  const length = countCharacters(name);
  if (length < MIN_USERNAME || length > MAX_USERNAME) return `Usernames are ${MIN_USERNAME} to ${MAX_USERNAME} characters. Any characters you can see work, spaces included.`;
  return '';
}

// What's wrong with a new password, or '' when it's fine
function passwordProblem(value) {
  const length = [...value.normalize('NFKC')].length;
  if (length < MIN_PASSWORD) return `Password must be at least ${MIN_PASSWORD} characters.`;
  if (length > MAX_PASSWORD) return `Password can be at most ${MAX_PASSWORD} characters.`;
  return '';
}

// Prismal Planning is for people 18 and older (the API's readBirthdate): an account can't be made for anyone younger.
// The birth date is typed in this device's date format (a 2-digit year is a past one: 90 is 1990), or picked on a
// calendar (its button, from Dates.js, up to today), and goes to the API as YYYY-MM-DD.
const MIN_AGE = LIMITS.ageMin;
const MAX_AGE = LIMITS.age;
const pageOpened = createSafeMidnight(new Date());
birthdateInput.placeholder = datePattern();
birthdateInput.translate = false;
birthdateInput.after(DatePicker.button(birthdateInput, {
  label: 'Birth date',
  min: new Date(pageOpened.getFullYear() - MAX_AGE, pageOpened.getMonth(), pageOpened.getDate()),
  max: pageOpened,
  today: false,
  pastYears: true
}));

// The birth date typed (or picked), as a Date (an invalid one when it isn't a real day)
function typedBirthdate() {
  return birthdateInput.value.trim() ? parseTypedDate(birthdateInput.value, { pastYears: true }) : new Date(NaN);
}

// What's wrong with the birth date, or '' when it's fine
function birthdateProblem(date) {
  if (isNaN(date.getTime())) return birthdateInput.value.trim() ? `That birth date isn't a real day. Use ${datePattern()}.` : 'Enter your birth date.';
  const now = new Date();
  let age = now.getFullYear() - date.getFullYear();
  if (now.getMonth() < date.getMonth() || (now.getMonth() === date.getMonth() && now.getDate() < date.getDate())) age--;
  if (age < 0 || age > MAX_AGE) return 'Enter your birth date.';
  if (age < MIN_AGE) return `Prismal Planning is for people ${MIN_AGE} and older, so an account can't be made for someone younger.`;
  return '';
}

// Why the last page signed out, when it says (see Session.js, Process Budget.js, Settings Page.js)
const SIGNED_OUT_REASONS = {
  idle: "You were signed out after 15 minutes without activity, to keep your budget safe. Please sign in again.",
  expired: "You've been signed out (your session ended, or it was signed out from another device). Please sign in again.",
  everywhere: "You've been signed out on every device, and your Quick Budget icons were turned off.",
  quickKey: "That Quick Budget icon doesn't work anymore: your password changed, the icon was replaced or turned off, or the budget it adds to was deleted or isn't shared with you anymore. Delete it, then sign in and tap Quick Budget on Home to make a new one."
};

// What unlocks a passkey on this device, like "Face ID or Touch ID" (see Passkeys.js)
const UNLOCK = Passkeys.unlockName() ? ` (${Passkeys.unlockName()})` : '';
document.getElementById('passkey-label').textContent = `Turn on passkey sign-in${UNLOCK}`;

// The link in a password reset email is /login.html?reset=<token>. The code moves out of the address
// right away (into this tab's session storage, so a reload still works), so it isn't left showing in the
// address bar or saved in the browser's history. The link in an email verification email,
// /login.html?verify=<token>, and the one that confirms another email of the account's (Other Emails, in Settings
// under Email), /login.html?sheet-email=<token>, are checked with the API as soon as the page opens, and leave the
// address too.
const pageParams = new URLSearchParams(location.search);
const RESET_TOKEN_KEY = 'prismal_reset_token';
let resetToken = pageParams.get('reset');
const verifyToken = pageParams.get('verify');
const sheetEmailToken = pageParams.get('sheet-email');
try {
  if (resetToken) sessionStorage.setItem(RESET_TOKEN_KEY, resetToken);
  else if (!verifyToken && !sheetEmailToken) resetToken = sessionStorage.getItem(RESET_TOKEN_KEY);
} catch (e) {}
if (pageParams.has('reset') || pageParams.has('verify') || pageParams.has('sheet-email')) history.replaceState(null, '', location.pathname);

// Signed in on this device (a verification link can be opened either way)
const signedInHere = (() => {
  try { return !!localStorage.getItem('prismal_jwt'); } catch (e) { return false; }
})();

// The reset code is used up (or given up on): forget it
function forgetResetToken() {
  resetToken = null;
  try { sessionStorage.removeItem(RESET_TOKEN_KEY); } catch (e) {}
}

// What each mode shows. Groups it doesn't list are hidden, and their inputs disabled so the
// browser's required checks skip them. passkeys: the passkey button and passkey autofill.
const ALL_GROUPS = ['username-group', 'email-group', 'age-group', 'password-group', 'verify-password-group', 'terms-group', 'turnstile-group', 'passkey-group'];
const MODES = {
  login: {
    title: 'Sign In To Prismal Planning',
    groups: ['username-group', 'password-group', 'passkey-group'],
    primary: 'Login',
    toggle: 'New Account?',
    showForgot: true,
    // providers: true, (On standby, see APPLE, GOOGLE, AND MICROSOFT)
    passkeys: true
  },
  create: {
    title: 'Create Your Account',
    hint: `Prismal Planning is for people ${MIN_AGE} and older.`,
    groups: ['username-group', 'email-group', 'age-group', 'password-group', 'verify-password-group', 'terms-group', 'turnstile-group'],
    primary: 'Create Account',
    toggle: 'Back to Login',
    // providers: true, (On standby)
    newPassword: true
  },
  // On standby: someone new, back from signing in with Apple, Google, or Microsoft, gets the rest of a new account (no
  // password; the email only when the provider didn't check one, see showProviderSignup)
  // provider: {
  //   title: 'Create Your Account',
  //   groups: ['username-group', 'email-group', 'age-group', 'terms-group', 'turnstile-group'],
  //   primary: 'Create Account',
  //   toggle: 'Back to Login'
  // },
  forgot: {
    title: 'Reset Your Password',
    hint: "Enter your account's email (or another email you added to it), and we'll send you a link to choose a new password.",
    groups: ['email-group'],
    primary: 'Send Reset Link',
    toggle: 'Back to Login'
  },
  reset: {
    title: 'Choose A New Password',
    hint: `Pick a new password (at least ${MIN_PASSWORD} characters, any you like). Changing it signs you out on every device, and turns off passkey sign-in until you turn it back on in Settings.`,
    groups: ['password-group', 'verify-password-group'],
    primary: 'Set New Password',
    toggle: 'Back to Login',
    newPassword: true,
    passwordLabel: 'New Password'
  },
  // Signed in with a password with "Turn on passkey sign-in" switched on
  offer: {
    title: 'Turn On Passkey Sign-In?',
    hint: `Next time, sign in with a passkey${UNLOCK} instead of typing your password. Your password keeps working too, and your face or fingerprint never leaves this device. You can change this anytime in Settings.`,
    groups: [],
    primary: 'Yes, Turn It On',
    toggle: 'No Thanks'
  },
  // The link in an email verification email (signed in here: on to the Budgets, Calendars & Spreadsheets page or Home; signed
  // out: sign in)
  verify: {
    title: 'Verify Your Email',
    groups: [],
    primary: signedInHere ? 'Open Budgets, Calendars & Spreadsheets' : 'Sign In',
    toggle: signedInHere ? 'Go Home' : ''
  },
  // The link that confirms another email of the account's (the same next steps as verify)
  sheetEmail: {
    title: 'Confirm Your Email',
    groups: [],
    primary: signedInHere ? 'Open Budgets, Calendars & Spreadsheets' : 'Sign In',
    toggle: signedInHere ? 'Go Home' : ''
  }
};

let mode = 'login';
// A new password known from data breaches that the person said to use anyway (the API only warns about one: it's sent
// again with leakedOk), or null
let leakedOkFor = null;

// Switch the page to a mode: its title, hint, fields, and buttons. holdAssist: the device's last passkey is about to be
// tried by itself (tryLastPasskey), so passkey autofill waits for it
function setMode(newMode, { holdAssist = false } = {}) {
  mode = newMode;
  const config = MODES[mode];
  setStatus('');
  pageTitle.textContent = config.title;
  formHint.textContent = config.hint || '';
  formHint.classList.toggle('hidden', !config.hint);

  for (const id of ALL_GROUPS) {
    const group = document.getElementById(id);
    // The passkey checkbox only shows where this browser can make one
    const shown = config.groups.includes(id) && (id !== 'passkey-group' || Passkeys.usable);
    group.classList.toggle('hidden', !shown);
    group.querySelectorAll('input').forEach(input => { input.disabled = !shown; });
  }

  passwordLabel.textContent = config.passwordLabel || 'Password';
  passwordInput.autocomplete = config.newPassword ? 'new-password' : 'current-password';
  usernameInput.autocomplete = config.passkeys ? 'username webauthn' : 'username';
  // Signing in takes the username or the email; a new account picks a username
  usernameLabel.textContent = mode === 'create' ? 'Username' : 'Username or Email';
  usernameInput.maxLength = 400; // Room for 30 emoji; the rule itself is checked on submit
  primaryBtn.textContent = config.primary;
  toggleBtn.textContent = config.toggle;
  toggleBtn.classList.toggle('hidden', !config.toggle);
  forgotBtn.classList.toggle('hidden', !config.showForgot);
  passkeyBtn.classList.toggle('hidden', !(config.passkeys && Passkeys.supported));
  if (config.passkeys && !holdAssist) startPasskeyAutofill();
  else if (!config.passkeys) stopPasskeyAutofill();
  if (mode === 'create') startTurnstile(); // Its check runs while the form is filled in
  // On standby (APPLE, GOOGLE, AND MICROSOFT below):
  // if (mode === 'provider') {
  //   usernameLabel.textContent = 'Username';
  //   startTurnstile();
  // } else {
  //   providerSignup = null;
  // }
  // renderProviders();
}

// The message under the form (light for good news, red otherwise)
function setStatus(message, isSuccess = false) {
  statusMessage.textContent = message;
  statusMessage.style.color = isSuccess ? 'var(--BASE_COLOR)' : 'var(--LINK_LIGHT)';
}

// Drop ?deleted (or anything else) so a reload doesn't bring it back
function clearPageParams() {
  history.replaceState(null, '', location.pathname);
}

toggleBtn.addEventListener('click', () => {
  if (mode === 'offer') {
    declinePasskeys();
    return;
  }
  if (mode === 'verify' || mode === 'sheetEmail') {
    leaveTo('/index.html');
    return;
  }
  if (mode === 'reset') forgetResetToken();
  setMode(mode === 'login' ? 'create' : 'login');
});

forgotBtn.addEventListener('click', () => setMode('forgot'));

authForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (mode === 'offer') {
    addPasskey();
    return;
  }
  if (mode === 'verify' || mode === 'sheetEmail') {
    if (signedInHere) leaveTo('/menu/spreadsheets.html');
    else setMode('login');
    return;
  }
  // On standby (APPLE, GOOGLE, AND MICROSOFT below):
  // if (mode === 'provider') {
  //   registerWithProvider();
  //   return;
  // }
  setStatus('');

  const username = usernameInput.value.trim();
  const email = emailInput.value.trim();
  const password = passwordInput.value;

  if (mode === 'create' || mode === 'reset') {
    if (password !== verifyInput.value) {
      setStatus("Passwords do not match.");
      return;
    }
    const problem = passwordProblem(password);
    if (problem) {
      setStatus(problem);
      return;
    }
  }
  if (mode === 'create') {
    const problem = usernameProblem(username);
    if (problem) {
      setStatus(problem);
      return;
    }
  }
  if ((mode === 'create' || mode === 'forgot') && !EMAIL_PATTERN.test(email)) {
    setStatus("Enter a valid email address.");
    return;
  }
  if (mode === 'create') {
    const problem = birthdateProblem(typedBirthdate());
    if (problem) {
      setStatus(problem);
      return;
    }
  }
  if (mode === 'create' && !termsInput.checked) {
    setStatus("Please agree to the Privacy Policy & Terms of Use to create an account.");
    return;
  }

  // A new account goes with the answer from the check that this is a person (waiting for it a moment if it's still running)
  let turnstileToken = '';
  if (mode === 'create') {
    primaryBtn.disabled = true;
    setStatus("Checking that you're a person...", true);
    turnstileToken = await turnstilePassed();
    primaryBtn.disabled = false;
    if (!turnstileToken) {
      setStatus(TURNSTILE_WAITING);
      return;
    }
    setStatus('');
  }

  // (A password known from data breaches, used anyway once the person said so: see leakedOkFor)
  const leakedOk = leakedOkFor !== null && leakedOkFor === password ? { leakedOk: true } : {};
  const requests = {
    login: ['/api/login', { username, password }],
    create: ['/api/register', { username, email, birthdate: mode === 'create' ? formatToYMD(typedBirthdate()) : '', password, agreedToTerms: true, turnstileToken, ...leakedOk }],
    forgot: ['/api/password/forgot', { email }],
    reset: ['/api/password/reset', { token: resetToken, password, ...leakedOk }]
  };
  const [endpoint, body] = requests[mode];
  primaryBtn.disabled = true;
  const { ok, status, data } = await api(endpoint, body);
  primaryBtn.disabled = false;
  if (turnstileToken) resetTurnstile(); // Used up either way

  if (ok && data.success) {
    if (mode === 'login') {
      signedIn(data, password);
    } else if (mode === 'create') {
      // The username and password stay filled in, ready to log in
      setMode('login');
      setStatus(data.verificationSent
        ? `Account created! We emailed a link to ${email} to verify it (it works for 24 hours). If it isn't in your inbox, check your spam folder. Please log in.`
        : "Account created! Please log in.", true);
    } else if (mode === 'forgot') {
      setStatus("If an account uses that email, a reset link is on its way. It works for 1 hour, so check your inbox (and spam folder).", true);
    } else {
      // The new password signed out every device, including this one
      SESSION_KEYS.forEach(key => localStorage.removeItem(key));
      forgetResetToken();
      setMode('login');
      usernameInput.value = data.username || '';
      passwordInput.value = '';
      setStatus(data.passkeysTurnedOff
        ? "Password changed! Log in with your new password. Passkey sign-in was turned off to be safe, and you can turn it back on in Settings."
        : "Password changed! Log in with your new password.", true);
    }
  } else if ((mode === 'create' || mode === 'reset') && data.leaked) {
    // Known from data breaches: a warning, not a refusal. Used anyway, the form goes again with it (a new account's
    // check that it's a person runs again: each answer is used once).
    if (window.confirm("That password has shown up in data breaches, so it's one of the first that attackers try. A different one is safer.\n\nUse it anyway?")) {
      leakedOkFor = password;
      authForm.requestSubmit();
    } else {
      setStatus("Pick a different password, then try again.");
      passwordInput.focus();
    }
  } else if (mode === 'reset' && data.expired) {
    forgetResetToken();
    setMode('forgot');
    setStatus("That reset link has expired or was already used. Enter your email to get a new one.");
  } else {
    setStatus(status === 0 ? "Failed to connect to the server." : (data.error || "An error occurred."));
  }
});

// POST to the API: { ok, status (0 when it couldn't be reached), data }. signedIn: send the session.
async function api(endpoint, body, signedIn = false) {
  const headers = { 'Content-Type': 'application/json' };
  if (signedIn) headers.Authorization = `Bearer ${localStorage.getItem('prismal_jwt')}`;
  try {
    const response = await fetch(`${window.API_BASE_URL}${endpoint}`, { method: 'POST', headers, body: JSON.stringify(body) });
    const data = await response.json().catch(() => null);
    return { ok: response.ok, status: response.status, data: data || {} };
  } catch (err) {
    console.error(err);
    return { ok: false, status: 0, data: {} };
  }
}

// The token stands in for the password on every other page (Session.js signs out after 15 idle minutes). Home asks once,
// after each sign-in, whether to turn notifications on (Notifications.js).
// (A browser whose storage is full gets room first: what icons' pages kept of what they showed last only saves them a
// moment the next time they open, see WHAT AN ICON'S PAGE SHOWED LAST in Process Budget.js.)
function saveSession(data) {
  const keep = () => {
    localStorage.setItem('prismal_jwt', data.token);
    localStorage.setItem('prismal_username', data.username);
    localStorage.setItem('prismal_last_activity', Date.now().toString());
  };
  try {
    keep();
  } catch (err) {
    Object.keys(localStorage).filter(key => key.startsWith('prismal_icon_copy:')).forEach(key => localStorage.removeItem(key));
    keep();
  }
  try { localStorage.setItem('prismal_ask_push', '1'); } catch (err) {}
}

// On to the budget, signed in: Home, or the page a sign-out sent here from (returnPath)
function goToBudget() {
  stopPasskeyAutofill();
  const path = returnPath() || "/index.html";
  if (typeof window.transitionTo === 'function') {
    window.transitionTo(path, true);
  } else {
    window.location.replace(path);
  }
}

// The page this tab was on when it was sent here to sign in (Session.js toLoginPage), read once: one of the site's own
// signed-in pages, like the Snapshot page opened from a home screen icon after its sign-in ended. Never another site, and
// never a public page, the Quick pages, or Home (where signing in goes anyway).
function returnPath() {
  let path = null;
  try {
    path = sessionStorage.getItem('prismal_return_to');
    sessionStorage.removeItem('prismal_return_to');
  } catch (err) {}
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return null;
  let page = null;
  try { page = typeof window.pageKeyOf === 'function' ? window.pageKeyOf(new URL(path, location.origin).pathname) : null; } catch (err) {}
  if (!page || ['home', 'login', 'notfound', 'privacy', 'guide', 'quick', 'quickcal', 'quicklists', 'generic'].includes(page)) return null;
  return path;
}

// Off to another page of the site (it slides out like any link)
function leaveTo(path) {
  if (typeof window.transitionTo === 'function') window.transitionTo(path, true);
  else window.location.replace(path);
}

// The link in a verification email: the API verifies the address it was sent to (signed in or not)
async function verifyEmailLink(token) {
  setMode('verify');
  setStatus('Verifying your email...', true);
  primaryBtn.disabled = true;
  const { ok, status, data } = await api('/api/email/verify', { token });
  primaryBtn.disabled = false;
  if (ok && data.success) {
    setStatus(`Your email, ${data.email}, is verified! You can connect spreadsheets and calendars now (Menu, then Budgets, Calendars & Spreadsheets).`, true);
  } else if (data.expired) {
    setStatus(signedInHere
      ? "That verification link has expired, or your email changed since it was sent. Open Settings and tap Send Verification Email for a new one."
      : "That verification link has expired, or your email changed since it was sent. Sign in, then tap Send Verification Email in Settings for a new one.");
  } else {
    setStatus(status === 0 ? "Failed to connect to the server. Open the link again to try once more." : (data.error || "An error occurred."));
  }
}

// The link that confirms one of the account's other emails (Settings, under Email): the API confirms it for the account
// that added it (signed in or not). Then it signs in to that account too, and its spreadsheets can be connected.
async function confirmSheetEmailLink(token) {
  setMode('sheetEmail');
  setStatus('Confirming the email...', true);
  primaryBtn.disabled = true;
  const { ok, status, data } = await api('/api/sheets/emails/verify', { token });
  primaryBtn.disabled = false;
  if (ok && data.success) {
    setStatus(`${data.email} is confirmed! It signs in to ${data.username} now (with that account's password), and spreadsheets it shares with admin@prismalplanning.org can be connected (Menu, then Budgets, Calendars & Spreadsheets).`, true);
  } else if (data.expired) {
    setStatus("That link has expired, a newer one was sent, or the email was removed. Add it again in Settings, under Email (Other Emails), for a new link.");
  } else {
    setStatus(status === 0 ? "Failed to connect to the server. Open the link again to try once more." : (data.error || "An error occurred."));
  }
}

// =====================================================================
// #region CREATE ACCOUNT'S CHECK THAT THIS IS A PERSON (Cloudflare Turnstile)
// =====================================================================
// Cloudflare's Turnstile script loads the first time Create Account opens, and its check runs by itself while the
// form is filled in (a box shows only when it needs a tap). Its answer goes with the new account, and the API asks
// Cloudflare whether it passed. Each answer works once, so a new check starts after every try. The real site uses its
// own key; anywhere else (like a copy on this computer) uses Cloudflare's test key, which always passes.

const TURNSTILE_SITE_KEY = location.hostname === 'prismalplanning.org' ? '0x4AAAAAAFWoa5trvO9p87Ky' : '1x00000000000000000000AA';
const TURNSTILE_SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const TURNSTILE_WAIT_MS = 15000;
const TURNSTILE_WAITING = "The check that you're a person hasn't finished. If a box shows above Create Account, tap it, then press Create Account again. (If nothing shows, a content blocker may be stopping it.)";
let turnstileWidget = null;  // The check's ID once it's on the page
let turnstileLoading = null; // Cloudflare's script while it loads
let turnstileAnswer = '';    // The latest passed check's answer ('' when there isn't one)
const turnstileWaits = new Set(); // The waits for an answer (turnstilePassed), each told when one comes or can't

// Load Cloudflare's script (once) and put the check on the page. Opened as Create Account, the page loads first: the
// page slides in once everything on it has loaded (Layout.js), and the check's script and frame would hold that up.
function startTurnstile() {
  if (turnstileWidget !== null || turnstileLoading) return;
  if (document.readyState !== 'complete') {
    window.addEventListener('load', startTurnstile, { once: true });
    return;
  }
  // The check's frame asks which site it's on, and this page otherwise sends no address at all (see login.html). A
  // code from an emailed link has left the address bar by now, so only the site's own address goes.
  document.querySelector('meta[name="referrer"]')?.setAttribute('content', 'strict-origin');
  turnstileLoading = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = TURNSTILE_SCRIPT;
    script.async = true;
    script.addEventListener('load', resolve);
    script.addEventListener('error', reject);
    document.head.appendChild(script);
  }).then(() => {
    turnstileWidget = window.turnstile.render('#turnstile-group', {
      sitekey: TURNSTILE_SITE_KEY,
      action: 'signup',
      theme: 'dark',
      appearance: 'interaction-only',
      size: 'flexible',
      callback: (answer) => {
        turnstileAnswer = answer;
        answerTurnstileWaits(answer);
      },
      'expired-callback': () => { turnstileAnswer = ''; },
      // (It tries again by itself after an error, so a wait goes on for that)
      'error-callback': () => { turnstileAnswer = ''; }
    });
  }).catch((error) => {
    console.warn("Couldn't load the check that you're a person:", error);
    turnstileLoading = null; // The next try loads it again
    // (It can't answer now: a wait for it ends at once, and says it hasn't finished)
    answerTurnstileWaits('');
  });
}

// Tell each wait for the check's answer what came ('' for none)
function answerTurnstileWaits(answer) {
  for (const finish of [...turnstileWaits]) finish(answer);
}

// The check's answer once it has passed, or '' when it hasn't: it says when it passes (its callback), so the wait ends
// right then. TURNSTILE_WAIT_MS only catches a check that never answers (one waiting for a tap, or stuck).
function turnstilePassed() {
  startTurnstile();
  if (turnstileAnswer) return Promise.resolve(turnstileAnswer);
  return new Promise((resolve) => {
    const finish = (answer) => {
      clearTimeout(timer);
      turnstileWaits.delete(finish);
      resolve(answer);
    };
    const timer = setTimeout(() => finish(turnstileAnswer), TURNSTILE_WAIT_MS);
    turnstileWaits.add(finish);
  });
}

// An answer works once: forget it, and start a new check for the next try
function resetTurnstile() {
  turnstileAnswer = '';
  if (turnstileWidget !== null && window.turnstile) window.turnstile.reset(turnstileWidget);
}

//#endregion

// =====================================================================
// #region PASSKEY SIGN-IN (the button, and passkey autofill on the username box)
// =====================================================================

let signInReady = null; // { options, at }: a challenge fetched ahead, so a tap starts the device's check right away
let autofill = null;    // { controller, settled }: the autofill request waiting on the username box
let autofillTimer = null;
let autofillRun = 0;    // Bumped on every start and stop, so an older start that's still loading gives up

// Fetch a sign-in challenge. Resolves to '' when it's ready, or an error to show.
async function prepareSignIn() {
  const { ok, status, data } = await api('/api/passkey/login/options', {});
  signInReady = ok && data.options ? { options: data.options, at: Date.now() } : null;
  if (signInReady) return '';
  return status === 0 ? "Failed to connect to the server." : (data.error || "Passkey sign-in isn't available right now.");
}

// Is the challenge fetched ahead still fresh enough to use?
const signInIsFresh = () => !!signInReady && Date.now() - signInReady.at < Passkeys.FRESH_MS;

// Keeps a challenge ready while the login page is up (a new one before it gets old), for the button and for
// passkey autofill: browsers with autofill list the site's passkeys under the username box, and that request
// waits there until one is picked. Safari only lets a tap start the device's check if the tap doesn't have
// to wait on the server first, which is why the challenge is fetched ahead even without autofill.
async function startPasskeyAutofill() {
  // (Its run is taken as it stops the last one, so a stop while that closes, like the last passkey being tried by
  // itself, makes this one give up: the browser takes one passkey request at a time)
  const stopped = stopPasskeyAutofill();
  const run = autofillRun;
  await stopped;
  if (run !== autofillRun || !Passkeys.usable || mode !== 'login') return;
  if (!signInIsFresh() && await prepareSignIn()) return;
  if (run !== autofillRun || mode !== 'login') return;
  autofillTimer = setTimeout(startPasskeyAutofill, Passkeys.FRESH_MS);
  if (!(await Passkeys.autofillAvailable()) || run !== autofillRun) return;
  const controller = new AbortController();
  const request = navigator.credentials.get({ publicKey: Passkeys.signInRequest(signInReady.options), mediation: 'conditional', signal: controller.signal });
  autofill = { controller, settled: request.then(() => {}, () => {}) };
  let credential;
  try {
    credential = await request;
  } catch (error) {
    // (A phone can stop it when the page goes to the background: it starts again when the page is back. A browser
    // ends one it has no passkey to offer for, or whose time ran out, as NotAllowedError: nothing went wrong either.)
    if (error.name !== 'AbortError' && error.name !== 'NotAllowedError') console.warn("Passkey autofill stopped:", error);
    if (autofill && autofill.controller === controller) autofill = null;
    return;
  }
  if (autofill && autofill.controller === controller) autofill = null;
  clearTimeout(autofillTimer);
  await finishPasskeySignIn(credential);
}

// Cancels the autofill request. Resolves once it has closed (a second at most): Chrome and Edge refuse a
// new passkey request while the old one is still closing, and say it was "cancelled or timed out".
function stopPasskeyAutofill() {
  autofillRun++;
  clearTimeout(autofillTimer);
  if (!autofill) return Promise.resolve();
  const { controller, settled } = autofill;
  autofill = null;
  controller.abort();
  return Promise.race([settled, new Promise(resolve => setTimeout(resolve, 1000))]);
}

// Back on the login page (another app, another tab, or the phone woke up): a fresh challenge, and autofill
// waiting again if the phone stopped it
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && mode === 'login' && !holdingSignIn && (!autofill || !signInIsFresh())) startPasskeyAutofill();
});

// The device's passkey sheet. It has to open right in the tap (Safari refuses one that waited on anything
// first), so nothing is awaited before it. If the browser refused it at once (the autofill request it just
// cancelled was still closing: "A request is already pending", or a no faster than anyone could answer), it's
// tried once more as soon as that request has closed. autofillClosed: resolves when it has.
async function requestPasskey(options, autofillClosed) {
  const publicKey = Passkeys.signInRequest(options);
  const started = Date.now();
  try {
    return await navigator.credentials.get({ publicKey });
  } catch (error) {
    const refusedAtOnce = /pending/i.test(error.message || '') || Date.now() - started < Passkeys.INSTANT_MS;
    if (error.name !== 'NotAllowedError' || !refusedAtOnce) throw error;
    await autofillClosed;
    await new Promise(resolve => setTimeout(resolve, 100));
    return navigator.credentials.get({ publicKey });
  }
}

passkeyBtn.addEventListener('click', async () => {
  setStatus('');
  if (!Passkeys.usable) {
    setStatus(Passkeys.onIpAddress ? Passkeys.IP_ADDRESS_TEXT : "This browser can't use passkeys.");
    return;
  }
  passkeyBtn.disabled = true;
  const autofillClosed = stopPasskeyAutofill(); // One passkey request at a time (not waited on: see requestPasskey)
  // Without a challenge ready, this tap has to wait on the server first, and Safari may then not let it
  // open the passkey sheet: the next tap will
  const hadToWait = !signInIsFresh();
  if (hadToWait) {
    const error = await prepareSignIn();
    if (error) {
      passkeyBtn.disabled = false;
      setStatus(error);
      startPasskeyAutofill();
      return;
    }
  }
  let credential;
  try {
    credential = await requestPasskey(signInReady.options, autofillClosed);
  } catch (error) {
    passkeyBtn.disabled = false;
    setStatus(hadToWait && error.name === 'NotAllowedError'
      ? "Passkey sign-in is ready now. Tap Sign In With A Passkey again."
      : Passkeys.problem(error));
    startPasskeyAutofill();
    return;
  }
  await finishPasskeySignIn(credential);
  passkeyBtn.disabled = false;
});

// As soon as the login page shows, the passkey this device last signed in with (Passkeys.lastUsed) is tried by itself:
// the device asks for the face, fingerprint, or PIN for that one passkey, so signing back in (whichever account it is,
// with several on the device) takes one step. Not after Logout or Sign Out Everywhere, so another account can sign in.
// While it's asking, the device doesn't offer its own sign-in help too (its saved passwords under the passkey's sheet):
// the username and password boxes wait (holdSignInBoxes), and so does passkey autofill. Some browsers (like Safari) only
// open a passkey request right in a tap, and say no at once otherwise; then, or when it's cancelled, the page carries on
// as usual (the boxes with the device's own help, the button, and the passkeys under the username box), and a page that
// wasn't in front yet tries it again once it is. Cancelled twice in a row (or the device doesn't have that passkey
// anymore), it isn't tried by itself again until this device signs in again (with a password too).
const lastPasskeyToTry = () => (Passkeys.usable ? Passkeys.lastUsed() : null);
let holdingSignIn = false; // The last passkey is being tried (holdSignInBoxes)
async function tryLastPasskey() {
  const only = lastPasskeyToTry();
  if (!only || mode !== 'login') {
    holdSignInBoxes(false);
    return;
  }
  holdSignInBoxes(true);
  await stopPasskeyAutofill();
  if (mode !== 'login' || (!signInIsFresh() && await prepareSignIn())) {
    holdSignInBoxes(false);
    startPasskeyAutofill();
    return;
  }
  let credential;
  const started = Date.now();
  try {
    credential = await navigator.credentials.get({ publicKey: Passkeys.signInRequest(signInReady.options, only) });
  } catch (error) {
    // (A no that came at once is the browser's own, not the person's. One while the page wasn't in front, like a window
    // that opened behind another, is tried again once it is.)
    const atOnce = Date.now() - started < Passkeys.INSTANT_MS;
    if (error.name === 'NotAllowedError' && !atOnce) Passkeys.declinedLast(only);
    else if (error.name !== 'NotAllowedError' && error.name !== 'AbortError') console.warn("The passkey wasn't tried by itself:", error);
    holdSignInBoxes(false);
    if (mode === 'login') startPasskeyAutofill();
    if (error.name === 'NotAllowedError' && atOnce && !document.hasFocus()) tryOnceInFront();
    return;
  }
  holdSignInBoxes(false);
  await finishPasskeySignIn(credential);
}

// The last passkey's try by itself, again when the page comes in front (once per visit)
let waitedForFront = false;
function tryOnceInFront() {
  if (waitedForFront) return;
  waitedForFront = true;
  window.addEventListener('focus', () => {
    if (mode === 'login' && !holdingSignIn) tryLastPasskey();
  }, { once: true });
}

// The username and password boxes wait (disabled, and their autocomplete off) while the last passkey is tried by itself,
// so the device has nothing to fill in under the passkey's sheet; then they're back as they were
function holdSignInBoxes(hold) {
  holdingSignIn = hold;
  for (const input of [usernameInput, passwordInput]) {
    if (hold) {
      if (input.dataset.autocomplete === undefined) input.dataset.autocomplete = input.autocomplete;
      input.autocomplete = 'off';
      input.disabled = true;
    } else if (input.dataset.autocomplete !== undefined) {
      input.autocomplete = input.dataset.autocomplete;
      delete input.dataset.autocomplete;
      input.disabled = input.closest('.hidden') !== null;
    }
  }
}

// The device answered: the API checks it and, when it's good, signs in the passkey's account (and the device remembers
// it as the one to try first next time)
async function finishPasskeySignIn(credential) {
  signInReady = null; // Its challenge is used up
  setStatus('');
  const { ok, status, data } = await api('/api/passkey/login', Passkeys.signInAnswer(credential));
  if (ok && data.success) {
    Passkeys.rememberLast(credential);
    saveSession(data);
    goToBudget();
    return;
  }
  // A passkey that can't sign in isn't tried by itself again
  if (data.unknownPasskey || data.passkeysOff) Passkeys.forgetLast(credential.id);
  if (data.unknownPasskey) Passkeys.forget(credential.id); // So the device stops offering it
  if (data.passkeysOff && passkeyInput && !passkeyInput.disabled) {
    // Turned off in Settings: signing in with the password with the switch on turns it back on
    passkeyInput.checked = true;
    setStatus("Passkey sign-in is turned off for this account. Sign in with your password: \"Turn on passkey sign-in\" is on, so it turns back on.");
    startPasskeyAutofill();
    return;
  }
  setStatus(status === 0 ? "Failed to connect to the server." : (data.error || "That passkey couldn't sign you in."));
  startPasskeyAutofill();
}

//#endregion

// =====================================================================
// #region TURNING PASSKEYS ON (the checkbox, or the question after a password sign-in)
// =====================================================================

let offerPassword = ''; // The password just typed: adding a passkey checks it again
let addReady = null;    // { options, at }: a challenge for making a passkey, fetched ahead
let addPreparing = null;

// Signed in with a password. The switch on means make a passkey for this device now; off goes straight
// to the budget (nothing about passkeys changes). The autofill request still waiting on the username box closes
// first: a browser takes one passkey request at a time, and a new one while it closes cuts it off as "not allowed".
// (This isn't a tap, so waiting here costs nothing: Safari refuses this first try either way, and Yes makes it.)
async function signedIn(data, password) {
  saveSession(data);
  Passkeys.resumeLast(); // (A passkey whose tries by itself were cancelled is tried again next time)
  if (Passkeys.usable && passkeyInput.checked) {
    offerPassword = password;
    const autofillClosed = stopPasskeyAutofill();
    setMode('offer');
    await autofillClosed;
    if (mode === 'offer') addPasskey(true);
    return;
  }
  goToBudget();
}

// Resolves to '' when a challenge is ready, or an error to show
function prepareNewPasskey() {
  addPreparing = api('/api/passkey/add/options', { password: offerPassword }, true).then(({ ok, status, data }) => {
    addPreparing = null;
    addReady = ok && data.options ? { options: data.options, at: Date.now() } : null;
    if (addReady) return '';
    return status === 0 ? "Failed to connect to the server." : (data.error || "Couldn't turn on passkey sign-in. Please try again.");
  });
  return addPreparing;
}

// Yes (or the switch): the device makes a passkey, and the API saves it and turns passkey sign-in on.
// Right after signing in (firstTry), it's tried straight away; Safari only makes one right in a tap, and
// signing in waited on the server, so there it's refused at once, and Yes (a tap) makes it.
async function addPasskey(firstTry = false) {
  setStatus('');
  const hadToWait = firstTry || !addReady || Date.now() - addReady.at >= Passkeys.FRESH_MS;
  if (!addReady || Date.now() - addReady.at >= Passkeys.FRESH_MS) {
    primaryBtn.disabled = true;
    const error = await (addPreparing || prepareNewPasskey());
    primaryBtn.disabled = false;
    if (error) {
      setStatus(error);
      return;
    }
  }
  let credential;
  const started = Date.now();
  try {
    credential = await navigator.credentials.create({ publicKey: Passkeys.addRequest(addReady.options) });
  } catch (error) {
    if (error.name === 'InvalidStateError') {
      await alreadyHasPasskey();
      return;
    }
    console.warn("The device didn't make a passkey:", error);
    if (hadToWait && error.name === 'NotAllowedError' && Date.now() - started < Passkeys.INSTANT_MS) {
      setStatus("One more step: press Yes, Turn It On, and your device asks for your face, fingerprint, or PIN to make the passkey.", true);
      return;
    }
    setStatus(`${Passkeys.problem(error, true)} Press Yes to try again, or No Thanks to skip it.`);
    return;
  }
  primaryBtn.disabled = toggleBtn.disabled = true;
  const { ok, status, data } = await api('/api/passkey/add', { name: Passkeys.deviceName(), credential: Passkeys.addAnswer(credential) }, true);
  addReady = null;
  if (!ok) {
    primaryBtn.disabled = toggleBtn.disabled = false;
    setStatus(status === 0 ? "Failed to connect to the server." : (data.error || "Couldn't turn on passkey sign-in. Please try again."));
    return;
  }
  Passkeys.rememberLast(credential); // Tried by itself the next time this page shows
  offerPassword = '';
  setStatus("Passkey sign-in is on! Next time, press Sign In With A Passkey, or pick your passkey under the username box.", true);
  setTimeout(goToBudget, 2500);
}

// This device already has one of the account's passkeys, so passkey sign-in only needs to be on
async function alreadyHasPasskey() {
  primaryBtn.disabled = toggleBtn.disabled = true;
  const { ok } = await api('/api/passkey/turn', { on: true }, true);
  offerPassword = '';
  setStatus(ok ? "This device already has a passkey for your account, so passkey sign-in is on." : "This device already has a passkey for your account.", true);
  setTimeout(goToBudget, 2500);
}

// No Thanks: no passkey for this device right now. Passkey sign-in stays as it was for the account (passkeys
// made on other devices keep working); Settings can add one later.
function declinePasskeys() {
  primaryBtn.disabled = toggleBtn.disabled = true;
  offerPassword = '';
  goToBudget();
}

//#endregion

// =====================================================================
// #region APPLE, GOOGLE, AND MICROSOFT (on standby)
// =====================================================================
// Signing in with Apple, Google, or Microsoft (the API's signin.js): a button for each one the server has set up, on
// Sign In and Create Account. It goes to the provider's own sign-in page, which sends the person back here with a code
// in the address (#signin=...), taken out of the address right away: it signs in to the account the provider is
// connected to, or for someone new, makes an account (a username, a birth date, and agreeing to the Privacy Policy &
// Terms of Use, with an email only when the provider didn't check one; no password). The code only works in this tab.
// It's on standby until each provider is set up (its secrets, and its official button and logo): this code and every
// line that uses it (marked "On standby") are commented out, and the API doesn't route to signin.js either.

/*
// What a sign-in that came back with a problem (#signin-error=...) says
const PROVIDER_ERRORS = {
  cancelled: "Signing in was cancelled.",
  expired: "That sign-in took too long, or was already used. Please try again.",
  failed: "That sign-in didn't go through. Please try again."
};

let providers = [];        // The ones set up: [{ id, name }]
let providerSignup = null; // Someone new, back from a provider: { code, provider, name, email, emailVerified, personName }

// The providers the server has set up (none, when it can't be reached)
async function loadProviders() {
  try {
    const response = await fetch(`${window.API_BASE_URL}/api/oauth/providers`);
    const data = await response.json();
    providers = Array.isArray(data.providers) ? data.providers.filter(item => item && typeof item.id === 'string' && typeof item.name === 'string') : [];
  } catch (e) {
    providers = [];
  }
  renderProviders();
}

// A button for each provider, where the mode offers them
function renderProviders() {
  const group = document.getElementById('provider-group');
  if (!group) return;
  const shown = providers.length > 0 && !!MODES[mode].providers;
  group.classList.toggle('hidden', !shown);
  if (!shown) return;
  group.replaceChildren(...providers.map(provider => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `providerButton ${provider.id}`;
    button.textContent = `${mode === 'create' ? 'Sign Up' : 'Sign In'} With ${provider.name}`;
    button.addEventListener('click', () => startProviderSignIn(provider, button));
    return button;
  }));
}

// Off to the provider's sign-in page
async function startProviderSignIn(provider, button) {
  button.disabled = true;
  setStatus(`Opening ${provider.name}...`, true);
  const { ok, status, data } = await api('/api/oauth/start', { provider: provider.id, intent: 'signin', browser: signInBrowser() });
  if (ok && data.url) {
    window.location.assign(data.url);
    return;
  }
  button.disabled = false;
  setStatus(status === 0 ? "Failed to connect to the server." : (data.error || "Couldn't start signing in. Please try again."));
}

// Back from a provider: signed in (on to Home), someone new (the rest of their account), or what went wrong
async function finishProviderReturn(code) {
  setMode('login');
  setStatus('Finishing signing in...', true);
  const { ok, status, data } = await api('/api/oauth/finish', { code, browser: signInBrowser() });
  if (ok && data.token) {
    saveSession(data);
    goToBudget();
    return;
  }
  if (ok && data.signup) {
    showProviderSignup({ code, ...data.signup });
    return;
  }
  setStatus(status === 0 ? "Failed to connect to the server." : (data.error || PROVIDER_ERRORS.failed));
}

// The rest of a new account: a username (starting from the provider's name for them), the email when the provider
// didn't check one, the birth date, and agreeing
function showProviderSignup(signup) {
  setMode('provider');
  providerSignup = signup;
  const checked = signup.emailVerified && signup.email;
  formHint.textContent = `Signing up with ${signup.name}${checked ? ` as ${signup.email}` : ''}. Pick a username and add your birth date: Prismal Planning is for people ${MIN_AGE} and older. You won't need a password (you can add one in Settings).`;
  formHint.classList.remove('hidden');
  const emailGroup = document.getElementById('email-group');
  emailGroup.classList.toggle('hidden', !!checked);
  emailInput.disabled = !!checked;
  emailInput.value = checked ? '' : (signup.email || '');
  if (!usernameProblem(signup.personName || '')) usernameInput.value = signup.personName;
}

// Create Account, for someone back from a provider
async function registerWithProvider() {
  if (!providerSignup) return setMode('login');
  setStatus('');
  const username = usernameInput.value.trim();
  const usernameIssue = usernameProblem(username);
  if (usernameIssue) return setStatus(usernameIssue);
  const needsEmail = !(providerSignup.emailVerified && providerSignup.email);
  const email = emailInput.value.trim();
  if (needsEmail && !EMAIL_PATTERN.test(email)) return setStatus("Enter a valid email address.");
  const ageIssue = birthdateProblem(typedBirthdate());
  if (ageIssue) return setStatus(ageIssue);
  if (!termsInput.checked) return setStatus("Please agree to the Privacy Policy & Terms of Use to create an account.");
  primaryBtn.disabled = true;
  setStatus("Checking that you're a person...", true);
  const turnstileToken = await turnstilePassed();
  if (!turnstileToken) {
    primaryBtn.disabled = false;
    return setStatus(TURNSTILE_WAITING);
  }
  setStatus('');
  const { ok, status, data } = await api('/api/oauth/register', {
    code: providerSignup.code,
    browser: signInBrowser(),
    username,
    ...(needsEmail ? { email } : {}),
    birthdate: formatToYMD(typedBirthdate()),
    agreedToTerms: true,
    turnstileToken
  });
  primaryBtn.disabled = false;
  resetTurnstile(); // (Used up either way)
  if (ok && data.token) {
    saveSession(data);
    goToBudget();
    return;
  }
  if (data.expired) {
    setMode('login');
    setStatus(PROVIDER_ERRORS.expired);
    return;
  }
  setStatus(status === 0 ? "Failed to connect to the server." : (data.error || "An error occurred."));
}
*/

//#endregion

// A sign-in that's over but not signed out yet (left 15 minutes idle, or past its end: Boot.js shows this page for it)
// is signed out here, the server's session too, and the page says why
if (readStored('prismal_jwt') && !signedInNow()) {
  const lastActivity = Number(readStored('prismal_last_activity') || 0);
  const idle = lastActivity > 0 && Date.now() - lastActivity >= IDLE_SIGN_OUT_MS;
  endServerSession();
  clearSignedInData();
  try { sessionStorage.setItem('prismal_signed_out', idle ? 'idle' : 'expired'); } catch (e) {}
}

// On standby (APPLE, GOOGLE, AND MICROSOFT above): back from Apple, Google, or Microsoft, #signin=<code> or
// #signin-error=<reason> (taken out of the address right away)
// const providerReturn = new URLSearchParams(location.hash.slice(1));
// if (providerReturn.has('signin') || providerReturn.has('signin-error')) history.replaceState(null, '', location.pathname + location.search);
// loadProviders();

// Start in the mode the link asked for (?new: the front page's Create Account)
if (verifyToken) {
  verifyEmailLink(verifyToken);
} else if (sheetEmailToken) {
  confirmSheetEmailLink(sheetEmailToken);
// On standby:
// } else if (providerReturn.get('signin')) {
//   finishProviderReturn(providerReturn.get('signin'));
} else if (resetToken) {
  setMode('reset');
} else {
  let signedOut = null;
  try {
    signedOut = sessionStorage.getItem('prismal_signed_out');
    sessionStorage.removeItem('prismal_signed_out');
  } catch (e) {}
  // Signing in starts with this device's last passkey (not right after signing out on purpose, with Logout or Sign Out
  // Everywhere, so another account can sign in, or after deleting the account)
  const startsWithPasskey = !pageParams.has('new') && !pageParams.has('deleted') && signedOut !== 'logout' && signedOut !== 'everywhere' && !!lastPasskeyToTry();
  setMode(pageParams.has('new') ? 'create' : 'login', { holdAssist: startsWithPasskey });
  if (startsWithPasskey) holdSignInBoxes(true); // (Before anything can offer to fill them in)
  if (pageParams.has('new')) clearPageParams();
  if (pageParams.has('deleted')) {
    setStatus("Your account and all of its data were deleted.", true);
    clearPageParams();
  // On standby:
  // } else if (providerReturn.has('signin-error')) {
  //   setStatus(PROVIDER_ERRORS[providerReturn.get('signin-error')] || PROVIDER_ERRORS.failed);
  } else if (SIGNED_OUT_REASONS[signedOut]) {
    setStatus(SIGNED_OUT_REASONS[signedOut], true);
  }
  if (startsWithPasskey) tryLastPasskey();
}
