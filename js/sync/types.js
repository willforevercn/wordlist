/**
 * Base contract for cloud sync providers (e.g. Google Drive, Firebase, GitHub Gist).
 *
 * The UI and storage layer only interact with `SyncService`, so swapping or adding
 * cloud backends requires zero changes to the rest of the app.
 */
export class SyncProvider {
  /**
   * @param {{ id: string, name: string, description?: string }} meta
   */
  constructor({ id, name, description = '' }) {
    if (!id || !name) {
      throw new Error('SyncProvider requires an id and name.');
    }
    this.id = id;
    this.name = name;
    this.description = description;
  }

  /** Whether required provider configuration (e.g. OAuth Client ID) is present. */
  isConfigured() {
    return false;
  }

  /** Whether the user currently has a valid, non-expired session. */
  isSignedIn() {
    return false;
  }

  /** Optional display label for the signed-in account. */
  getAccountLabel() {
    return '';
  }

  /** Interactive sign-in flow. */
  async signIn() {
    throw new Error(`SyncProvider "${this.id}" must implement signIn().`);
  }

  /** Sign out and revoke/clear session tokens. */
  async signOut() {
    throw new Error(`SyncProvider "${this.id}" must implement signOut().`);
  }

  /**
   * Pull the remote word list payload.
   * Returns `null` if no remote file exists yet.
   * @returns {Promise<{ version: number, updatedAt: string, words: Array } | null>}
   */
  async pull() {
    throw new Error(`SyncProvider "${this.id}" must implement pull().`);
  }

  /**
   * Push the merged word list payload to the cloud.
   * @param {{ version: number, updatedAt: string, words: Array }} _payload
   */
  async push(_payload) {
    throw new Error(`SyncProvider "${this.id}" must implement push(payload).`);
  }
}
