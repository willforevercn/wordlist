import { SyncProvider } from '../types.js';
import { DEFAULT_GOOGLE_CLIENT_ID } from '../config.js';

const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
const DRIVE_SCOPE =
  'https://www.googleapis.com/auth/drive.appdata https://www.googleapis.com/auth/userinfo.email';
const DRIVE_FILES_URL = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files';
const DRIVE_ABOUT_URL = 'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress,displayName)';
const USERINFO_URL = 'https://www.googleapis.com/oauth2/v3/userinfo';
const REMOTE_FILENAME = 'wordlist-data.json';

const CLIENT_ID_STORAGE_KEY = 'wordlist_google_client_id_v1';
const ACCOUNT_STORAGE_KEY = 'wordlist_google_account_v1';
const SESSION_STORAGE_KEY = 'wordlist_google_session_v1';

let gisLoadPromise = null;

function loadGoogleIdentityScript() {
  if (typeof window !== 'undefined' && window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GIS_SCRIPT_URL}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Sign-In script.')), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error('Could not load Google Sign-In (check your internet connection).'));
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

/**
 * Syncs `wordlist-data.json` to the user's private Google Drive `appDataFolder`.
 *
 * Uses Google Identity Services (OAuth 2.0) directly in the browser with no
 * backend server. Only requests `drive.appdata`, so the app cannot access any
 * of the user's other Google Drive files.
 */
export class GoogleDriveSyncProvider extends SyncProvider {
  constructor() {
    super({
      id: 'google-drive',
      name: 'Google Drive (App Data)',
      description: 'Private sync to your own Google Drive quota (app-only hidden folder).',
    });

    this.clientId = this.#loadClientId();
    this.accountEmail = this.#loadAccountEmail();
    const savedSession = this.#loadSession();
    this.accessToken = savedSession.accessToken;
    this.tokenExpiresAt = savedSession.tokenExpiresAt;
    this.remoteFileId = null;
    this.tokenClient = null;
    this.tokenClientForId = null;
    this.pendingAuth = null;
  }

  #loadSession() {
    try {
      const raw = localStorage.getItem(SESSION_STORAGE_KEY);
      if (!raw) return { accessToken: null, tokenExpiresAt: 0 };
      const parsed = JSON.parse(raw);
      if (parsed?.accessToken && Number(parsed.tokenExpiresAt) > Date.now() + 60_000) {
        return {
          accessToken: String(parsed.accessToken),
          tokenExpiresAt: Number(parsed.tokenExpiresAt),
        };
      }
      localStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    return { accessToken: null, tokenExpiresAt: 0 };
  }

  #saveSession(accessToken, tokenExpiresAt) {
    this.accessToken = accessToken || null;
    this.tokenExpiresAt = Number(tokenExpiresAt) || 0;
    try {
      if (this.accessToken && this.tokenExpiresAt) {
        localStorage.setItem(
          SESSION_STORAGE_KEY,
          JSON.stringify({ accessToken: this.accessToken, tokenExpiresAt: this.tokenExpiresAt })
        );
      } else {
        localStorage.removeItem(SESSION_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }

  /**
   * Preload Google Identity Services in the background so `signIn()` can call
   * `requestAccessToken()` synchronously inside the user's tap gesture (required
   * by iOS Safari's popup blocker).
   */
  preload() {
    if (!this.isConfigured()) return;
    loadGoogleIdentityScript()
      .then(() => {
        this.#ensureTokenClient();
      })
      .catch(() => {
        // Non-fatal while offline; will retry when user taps Sign in
      });
  }

  #ensureTokenClient() {
    if (!window.google?.accounts?.oauth2 || !this.clientId) return null;
    if (this.tokenClient && this.tokenClientForId === this.clientId) {
      return this.tokenClient;
    }

    this.tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: this.clientId,
      scope: DRIVE_SCOPE,
      callback: (response) => this.#handleTokenResponse(response),
      error_callback: (err) => this.#handleTokenError(err),
    });
    this.tokenClientForId = this.clientId;
    return this.tokenClient;
  }

  #handleTokenResponse(response) {
    const pending = this.pendingAuth;
    this.pendingAuth = null;
    if (!pending) return;

    if (response?.error) {
      pending.reject(new Error(response.error_description || response.error));
      return;
    }
    if (!response?.access_token) {
      pending.reject(new Error('No access token returned by Google.'));
      return;
    }

    const expiresInSec = Number(response.expires_in) || 3600;
    this.#saveSession(response.access_token, Date.now() + expiresInSec * 1000);
    this.#fetchAccountEmail().finally(() => pending.resolve(true));
  }

  #handleTokenError(err) {
    const pending = this.pendingAuth;
    this.pendingAuth = null;
    if (!pending) return;

    let msg = err?.message || 'Google sign-in failed.';
    if (err?.type === 'popup_closed') {
      msg = 'Sign-in popup was closed.';
    } else if (err?.type === 'popup_failed_to_open') {
      msg = 'Sign-in popup was blocked by browser — tap Sign in again or allow popups.';
    }
    pending.reject(new Error(msg));
  }

  #loadAccountEmail() {
    try {
      return localStorage.getItem(ACCOUNT_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  }

  #saveAccountEmail(email) {
    this.accountEmail = String(email || '').trim();
    try {
      if (this.accountEmail) {
        localStorage.setItem(ACCOUNT_STORAGE_KEY, this.accountEmail);
      } else {
        localStorage.removeItem(ACCOUNT_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }

  #loadClientId() {
    try {
      const saved = localStorage.getItem(CLIENT_ID_STORAGE_KEY);
      if (saved && saved.trim()) return saved.trim();
    } catch {
      // Ignore storage errors
    }
    return DEFAULT_GOOGLE_CLIENT_ID.trim();
  }

  getClientId() {
    return this.clientId;
  }

  hasHardcodedClientId() {
    return Boolean(DEFAULT_GOOGLE_CLIENT_ID.trim());
  }

  setClientId(nextId) {
    const cleaned = String(nextId || '').trim();
    this.clientId = cleaned || DEFAULT_GOOGLE_CLIENT_ID.trim();
    this.tokenClient = null;
    this.tokenClientForId = null;
    this.#saveSession(null, 0);
    this.remoteFileId = null;
    try {
      if (cleaned) {
        localStorage.setItem(CLIENT_ID_STORAGE_KEY, cleaned);
      } else {
        localStorage.removeItem(CLIENT_ID_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }

  isConfigured() {
    return Boolean(this.clientId);
  }

  isSignedIn() {
    // Consider token valid with a 60s safety margin
    return Boolean(this.accessToken && Date.now() < this.tokenExpiresAt - 60_000);
  }

  hasSignedInBefore() {
    return Boolean(this.accountEmail);
  }

  /**
   * Attempts to silently refresh an expired token without showing a popup.
   * Returns true if a valid token is available, false if user interaction is needed.
   */
  async trySilentSignIn() {
    if (this.isSignedIn()) return true;
    if (!this.isConfigured() || !this.hasSignedInBefore()) return false;

    try {
      await loadGoogleIdentityScript();
      const tokenClient = this.#ensureTokenClient();
      if (!tokenClient) return false;

      return await new Promise((resolve) => {
        const timer = setTimeout(() => {
          if (this.pendingAuth) {
            this.pendingAuth = null;
            resolve(false);
          }
        }, 5000);

        this.pendingAuth = {
          resolve: () => {
            clearTimeout(timer);
            resolve(true);
          },
          reject: () => {
            clearTimeout(timer);
            resolve(false);
          },
        };

        try {
          tokenClient.requestAccessToken({
            prompt: 'none',
            login_hint: this.accountEmail,
          });
        } catch {
          clearTimeout(timer);
          this.pendingAuth = null;
          resolve(false);
        }
      });
    } catch {
      return false;
    }
  }

  getAccountLabel() {
    return this.accountEmail || '';
  }

  async #fetchAccountEmail() {
    try {
      const res = await this.#authFetch(USERINFO_URL);
      const data = await res.json();
      if (data?.email) {
        this.#saveAccountEmail(data.email);
        return this.accountEmail;
      }
    } catch {
      // Fall back to Drive about endpoint
    }
    try {
      const res = await this.#authFetch(DRIVE_ABOUT_URL);
      const data = await res.json();
      const email = data?.user?.emailAddress || data?.user?.displayName || '';
      if (email) {
        this.#saveAccountEmail(email);
        return this.accountEmail;
      }
    } catch {
      // Non-fatal if profile info cannot be fetched
    }
    return this.accountEmail;
  }

  signIn({ prompt = '' } = {}) {
    if (!this.isConfigured()) {
      return Promise.reject(new Error('Google OAuth Client ID is not configured yet.'));
    }

    // If GIS is already preloaded, invoke requestAccessToken() SYNCHRONOUSLY
    // inside the click gesture so iOS Safari never blocks the OAuth popup.
    const tokenClient = this.#ensureTokenClient();
    if (tokenClient) {
      return new Promise((resolve, reject) => {
        if (this.pendingAuth) {
          this.pendingAuth.reject(new Error('Previous sign-in was superseded.'));
        }
        this.pendingAuth = { resolve, reject };
        try {
          const req = { prompt };
          if (this.accountEmail) req.login_hint = this.accountEmail;
          tokenClient.requestAccessToken(req);
        } catch (err) {
          this.pendingAuth = null;
          reject(err);
        }
      });
    }

    // GIS not yet loaded (slow connection or just configured): load it now and
    // ask the user to tap once more so Safari allows the popup synchronously.
    return loadGoogleIdentityScript().then(() => {
      this.#ensureTokenClient();
      throw new Error('Google Sign-In is ready — please tap Sign in again.');
    });
  }

  async signOut() {
    const token = this.accessToken;
    this.#saveSession(null, 0);
    this.remoteFileId = null;
    this.#saveAccountEmail('');

    if (token && window.google?.accounts?.oauth2?.revoke) {
      await new Promise((resolve) => {
        window.google.accounts.oauth2.revoke(token, () => resolve());
      });
    }
  }

  async #authFetch(url, options = {}) {
    if (!this.isSignedIn()) {
      const err = new Error('Google Drive session expired. Tap Sign in to reconnect.');
      err.code = 'AUTH_EXPIRED';
      throw err;
    }

    const headers = new Headers(options.headers || {});
    headers.set('Authorization', `Bearer ${this.accessToken}`);

    const response = await fetch(url, { ...options, headers });
    if (response.status === 401) {
      this.#saveSession(null, 0);
      const err = new Error('Google Drive session expired. Tap Sign in to reconnect.');
      err.code = 'AUTH_EXPIRED';
      throw err;
    }
    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new Error(`Google Drive error (${response.status}): ${text.slice(0, 140)}`);
    }
    return response;
  }

  async #findRemoteFileId() {
    if (this.remoteFileId) return this.remoteFileId;

    const query = encodeURIComponent(`name='${REMOTE_FILENAME}' and trashed=false`);
    const url = `${DRIVE_FILES_URL}?spaces=appDataFolder&q=${query}&fields=files(id,name,modifiedTime)&pageSize=1`;
    const res = await this.#authFetch(url);
    const data = await res.json();
    const file = Array.isArray(data.files) ? data.files[0] : null;
    this.remoteFileId = file?.id || null;
    return this.remoteFileId;
  }

  async pull() {
    const fileId = await this.#findRemoteFileId();
    if (!fileId) return null;

    const res = await this.#authFetch(`${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}?alt=media`);
    const text = await res.text();
    if (!text.trim()) return null;
    return JSON.parse(text);
  }

  async push(payload) {
    const bodyJson = JSON.stringify(payload);
    const existingId = await this.#findRemoteFileId();

    if (existingId) {
      await this.#authFetch(
        `${DRIVE_UPLOAD_URL}/${encodeURIComponent(existingId)}?uploadType=media`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json; charset=UTF-8' },
          body: bodyJson,
        }
      );
      return;
    }

    // First-time upload: create wordlist-data.json inside appDataFolder via multipart upload
    const boundary = `wordlist_boundary_${Date.now()}`;
    const metadata = JSON.stringify({
      name: REMOTE_FILENAME,
      parents: ['appDataFolder'],
      mimeType: 'application/json',
    });

    const multipartBody = [
      `--${boundary}`,
      'Content-Type: application/json; charset=UTF-8',
      '',
      metadata,
      `--${boundary}`,
      'Content-Type: application/json; charset=UTF-8',
      '',
      bodyJson,
      `--${boundary}--`,
    ].join('\r\n');

    const res = await this.#authFetch(`${DRIVE_UPLOAD_URL}?uploadType=multipart&fields=id`, {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    });
    const created = await res.json();
    if (created?.id) {
      this.remoteFileId = created.id;
    }
  }
}
