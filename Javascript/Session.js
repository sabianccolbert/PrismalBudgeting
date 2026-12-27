// Session: keeps a signed-in page signed in only while it's used. Every signed-in page loads this (public
// pages and the login page don't). After 15 minutes without a tap, key, or scroll, the page signs out (the
// server's session ends too) and the login page says why; the last minute shows a countdown first. Signing
// out in another tab signs this one out the next time it checks, and signing in to another account there opens
// this page again as that account.

const TIMEOUT_DURATION = IDLE_SIGN_OUT_MS; // 15 minutes (Layout.js)
const WARNING_SECONDS = 60;               // The idle warning shows for the last minute
let lastThrottleTime = 0;
let idleWarning = null;
const SIGNED_IN_ON_LOAD = !!localStorage.getItem('prismal_jwt'); // (Opened signed out, it's the login page: Boot.js)
const ACCOUNT_ON_LOAD = localStorage.getItem('prismal_username');

// 1. Still signed in? Signs out (and returns false) after 15 minutes without activity, or when another
// tab signed out
function verifySession() {
  const token = localStorage.getItem('prismal_jwt');
  const lastActivity = localStorage.getItem('prismal_last_activity');

  // If not logged in, send to login page
  if (!token) {
    if (typeof clearTabData === 'function') clearTabData();
    toLoginPage();
    return false;
  }

  // Another tab signed in to another account: what's on this page isn't that account's
  if (localStorage.getItem('prismal_username') !== ACCOUNT_ON_LOAD) {
    openAsOtherAccount();
    return false;
  }

  // If 15+ minutes have passed since last activity
  if (lastActivity && Date.now() - parseInt(lastActivity, 10) >= TIMEOUT_DURATION) {
    // The server ends the session too (Layout.js), then this browser forgets it. Nothing more is saved
    // (and leaving doesn't ask about it).
    if (typeof workspaceLoaded !== 'undefined') workspaceLoaded = false;
    if (typeof endServerSession === 'function') endServerSession();
    if (typeof clearSignedInData === 'function') clearSignedInData();
    else ['prismal_jwt', 'prismal_username', 'prismal_last_activity'].forEach(key => localStorage.removeItem(key));
    try { sessionStorage.setItem('prismal_signed_out', 'idle'); } catch (e) {} // The login page says why

    toLoginPage();
    return false;
  }
  return true;
}

// Off to the login page, sliding right like any sign-out (Layout.js)
// The page it was on is kept for this tab, so signing in again comes back to it (Login.js goToBudget): a Snapshot icon on
// a home screen, opened after the sign-in ended, opens the Snapshot page again, not Home. In a home screen icon's app,
// a sign-in that ended while the page was open goes back to the icon's page instead (Layout.js signedOutToIconPage).
function toLoginPage() {
  try { sessionStorage.setItem('prismal_return_to', location.pathname + location.search + location.hash); } catch (e) {}
  if (SIGNED_IN_ON_LOAD && typeof signedOutToIconPage === 'function' && signedOutToIconPage()) return;
  if (typeof transitionTo === 'function') transitionTo('/login.html', true, 'right');
  else window.location.replace('/login.html');
}

// The page opens again as the account this browser is signed in to now, and says so. Nothing more is saved from it, and
// what this tab kept for the account before (its Undo list, its open budget) goes, as signing out does.
let openingAgain = false;
function openAsOtherAccount() {
  if (openingAgain) return;
  openingAgain = true;
  if (typeof workspaceLoaded !== 'undefined') workspaceLoaded = false;
  if (typeof clearTabData === 'function') clearTabData();
  try { sessionStorage.setItem('prismal_budget_notice', 'account'); } catch (e) {}
  window.location.reload();
}

// The server refused a request's sign-in (refused, its token; null for one asked with none, just after another tab signed
// out). When another tab signed in since it was asked, this browser's sign-in is a newer one, which isn't ended with it:
// the page opens again as whoever that is, or, for the same account with changes still to save, stays (they're sent again
// with it: Process Budget.js retryUnsavedChanges). false when there's no newer one.
function useNewerSignIn(refused) {
  const token = localStorage.getItem('prismal_jwt');
  if (!token || token === refused) return false;
  if (localStorage.getItem('prismal_username') !== ACCOUNT_ON_LOAD) {
    openAsOtherAccount();
    return true;
  }
  if (openingAgain || (typeof workspaceLoaded !== 'undefined' && workspaceLoaded && hasUnsavedChanges())) return true;
  openingAgain = true;
  if (typeof workspaceLoaded !== 'undefined') workspaceLoaded = false;
  window.location.reload();
  return true;
}

// 2. A tap, key, scroll, or mouse move counts as activity. Checked and saved at most every 5 seconds
// (mouse moves come dozens of times a second).
function updateActivity() {
  const now = Date.now();
  if (now - lastThrottleTime < 5000) return;
  lastThrottleTime = now;

  // A page left idle too long signs out before this counts as activity
  if (!verifySession()) return;
  localStorage.setItem('prismal_last_activity', now.toString());
}

// 3. The last minute before an idle sign-out: a notice counting down. Any tap, key, or scroll counts as
// activity, which keeps you signed in and takes the notice away. (A page left in the background just
// signs out when it's opened again.)
function updateIdleWarning() {
  const lastActivity = parseInt(localStorage.getItem('prismal_last_activity') || '0', 10);
  const secondsLeft = Math.ceil((TIMEOUT_DURATION - (Date.now() - lastActivity)) / 1000);
  const showing = !!localStorage.getItem('prismal_jwt') && lastActivity > 0 && secondsLeft > 0 && secondsLeft <= WARNING_SECONDS && document.visibilityState === 'visible';
  if (!showing) {
    if (idleWarning) {
      idleWarning.remove();
      idleWarning = null;
    }
    if (lastActivity > 0 && secondsLeft <= 0) verifySession();
    return;
  }
  if (!idleWarning) {
    idleWarning = document.createElement('div');
    idleWarning.className = 'idleWarning';
    idleWarning.setAttribute('role', 'alert');
    (window.ScreenLayer ? window.ScreenLayer.notes : document.body).appendChild(idleWarning); // Always on the visible screen (Layout.js)
  }
  idleWarning.textContent = `For your security, you'll be signed out in ${secondsLeft} second${secondsLeft === 1 ? '' : 's'}. Tap anywhere or press a key to stay signed in.`;
}

// 4. Immediate check on page load
verifySession();

// 5. Listen for user activity (mouse, touch, keyboard, scroll)
['click', 'mousemove', 'keydown', 'touchstart', 'scroll'].forEach(eventType => {
  window.addEventListener(eventType, updateActivity, { passive: true });
});

// 6. Catch when user unlocks phone or switches back to tab
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    verifySession();
  }
});
window.addEventListener('pageshow', verifySession);
window.addEventListener('storage', (event) => { if (event.key === 'prismal_username' && event.newValue) verifySession(); });

// 7. Active check every 30 seconds while page stays open, and the idle warning every second
setInterval(verifySession, 30000);
setInterval(updateIdleWarning, 1000);
