import { wordStorage } from '../storage.js';
import { GoogleDriveSyncProvider } from './providers/googleDrive.js';

const LAST_SYNC_KEY = 'wordlist_last_sync_at_v1';

/**
 * Deterministic two-way merge of local and remote word lists (including
 * soft-delete tombstones). Keeps the newest `updatedAt` per normalized word.
 *
 * @param {Array} localEntries
 * @param {Array} remoteEntries
 * @returns {Array}
 */
export function mergeWordLists(localEntries = [], remoteEntries = []) {
  const byKey = new Map();

  const upsert = (item) => {
    if (!item || !item.word) return;
    const key = String(item.normalized || item.word).trim().toLowerCase();
    if (!key) return;

    const normalizedItem = {
      ...item,
      normalized: key,
      deletedAt: item.deletedAt || null,
      updatedAt: item.updatedAt || item.createdAt || new Date(0).toISOString(),
    };

    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, normalizedItem);
      return;
    }

    const existingTs = new Date(existing.updatedAt).getTime() || 0;
    const incomingTs = new Date(normalizedItem.updatedAt).getTime() || 0;
    if (incomingTs > existingTs) {
      byKey.set(key, normalizedItem);
    }
  };

  for (const item of localEntries) upsert(item);
  for (const item of remoteEntries) upsert(item);

  return Array.from(byKey.values());
}

/**
 * Facade & orchestrator for pluggable cloud sync providers.
 */
export class SyncService {
  constructor() {
    /** @type {Map<string, import('./types.js').SyncProvider>} */
    this.providers = new Map();
    /** @type {string | null} */
    this.activeProviderId = null;
    this.isSyncing = false;
    this.lastError = '';
    this.lastSyncedAt = this.#loadLastSyncedAt();
    this.listeners = new Set();
    this.pushTimer = null;
  }

  #loadLastSyncedAt() {
    try {
      return localStorage.getItem(LAST_SYNC_KEY) || '';
    } catch {
      return '';
    }
  }

  #saveLastSyncedAt(iso) {
    this.lastSyncedAt = iso;
    try {
      if (iso) localStorage.setItem(LAST_SYNC_KEY, iso);
      else localStorage.removeItem(LAST_SYNC_KEY);
    } catch {
      // Ignore
    }
  }

  register(provider) {
    this.providers.set(provider.id, provider);
    if (!this.activeProviderId) {
      this.activeProviderId = provider.id;
    }
    return this;
  }

  getActiveProvider() {
    return this.providers.get(this.activeProviderId) || null;
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  #notify() {
    const status = this.getStatus();
    for (const fn of this.listeners) {
      try {
        fn(status);
      } catch (err) {
        console.error(err);
      }
    }
  }

  getStatus() {
    const provider = this.getActiveProvider();
    return {
      providerId: provider?.id || null,
      providerName: provider?.name || '',
      accountLabel: provider?.getAccountLabel() || '',
      configured: Boolean(provider?.isConfigured()),
      signedIn: Boolean(provider?.isSignedIn()),
      syncing: this.isSyncing,
      lastSyncedAt: this.lastSyncedAt,
      lastError: this.lastError,
    };
  }

  async signInAndSync() {
    const provider = this.getActiveProvider();
    if (!provider) throw new Error('No sync provider registered.');

    this.lastError = '';
    this.#notify();

    try {
      await provider.signIn();
      this.#notify();
      return await this.syncNow();
    } catch (err) {
      this.lastError = err.message || 'Sign-in failed.';
      this.#notify();
      throw err;
    }
  }

  async signOut() {
    const provider = this.getActiveProvider();
    clearTimeout(this.pushTimer);
    if (provider) {
      await provider.signOut();
    }
    this.lastError = '';
    this.#notify();
  }

  /**
   * Two-way sync: pull remote, merge with local (including tombstones),
   * persist locally, and push merged snapshot back to cloud.
   */
  async syncNow() {
    const provider = this.getActiveProvider();
    if (!provider) throw new Error('No sync provider registered.');
    if (!provider.isSignedIn()) {
      return this.signInAndSync();
    }
    if (this.isSyncing) return null;

    this.isSyncing = true;
    this.lastError = '';
    this.#notify();

    try {
      const localAll = wordStorage.getAllIncludingDeleted();
      const remotePayload = await provider.pull();
      const remoteAll = Array.isArray(remotePayload?.words) ? remotePayload.words : [];

      const merged = mergeWordLists(localAll, remoteAll);
      wordStorage.replaceAllRaw(merged);

      const now = new Date().toISOString();
      await provider.push({
        version: 1,
        updatedAt: now,
        words: merged,
      });

      this.#saveLastSyncedAt(now);
      return {
        totalActive: merged.filter((w) => !w.deletedAt).length,
        syncedAt: now,
      };
    } catch (err) {
      this.lastError = err.message || 'Sync failed.';
      throw err;
    } finally {
      this.isSyncing = false;
      this.#notify();
    }
  }

  /**
   * Automatically restores session and syncs in the background if the user has
   * a valid saved token, or attempts a silent refresh if previously signed in.
   * Never pops up a login prompt or surfaces noisy errors when expired.
   */
  async autoSyncIfPossible() {
    const provider = this.getActiveProvider();
    if (!provider || !provider.isConfigured() || this.isSyncing) return false;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;

    if (!provider.isSignedIn()) {
      if (typeof provider.trySilentSignIn !== 'function') return false;
      const ok = await provider.trySilentSignIn();
      this.#notify();
      if (!ok) return false;
    }

    try {
      await this.syncNow();
      return true;
    } catch (err) {
      console.warn('Auto-sync skipped:', err);
      return false;
    }
  }

  /**
   * Debounced background sync after local mutations (only when already signed in).
   */
  schedulePush() {
    const provider = this.getActiveProvider();
    if (!provider?.isSignedIn()) return;

    clearTimeout(this.pushTimer);
    this.pushTimer = setTimeout(() => {
      this.syncNow().catch((err) => {
        console.warn('Background sync failed:', err);
      });
    }, 1500);
  }
}

export const googleDriveProvider = new GoogleDriveSyncProvider();
export const syncService = new SyncService().register(googleDriveProvider);
