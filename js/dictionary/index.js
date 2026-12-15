import { EcdictFreeDictionaryProvider } from './providers/ecdictFreeDictionary.js';
import { FreeDictionaryMyMemoryProvider } from './providers/freeDictionaryMyMemory.js';
import { CustomEndpointProvider } from './providers/customEndpoint.js';

const PROVIDER_PREF_KEY = 'wordlist_active_provider_v2';
const CUSTOM_URL_KEY = 'wordlist_custom_endpoint_v1';

/**
 * Facade & registry for dictionary lookup providers.
 *
 * The rest of the application ONLY talks to `dictionaryService.lookup(word)`,
 * so switching dictionary implementations requires zero changes to UI or storage.
 */
export class DictionaryService {
  constructor() {
    /** @type {Map<string, import('./types.js').DictionaryProvider>} */
    this.providers = new Map();
    /** @type {string | null} */
    this.activeProviderId = null;
  }

  /**
   * Register a provider. The first registered provider becomes the default.
   * @param {import('./types.js').DictionaryProvider} provider
   */
  register(provider) {
    this.providers.set(provider.id, provider);
    if (!this.activeProviderId) {
      this.activeProviderId = provider.id;
    }
    return this;
  }

  /**
   * Switch the active provider by id.
   * @param {string} id
   */
  setActiveProvider(id) {
    if (!this.providers.has(id)) {
      throw new Error(`Unknown dictionary provider: ${id}`);
    }
    this.activeProviderId = id;
    try {
      localStorage.setItem(PROVIDER_PREF_KEY, id);
    } catch {
      // Ignore storage errors in restricted environments
    }
  }

  getActiveProvider() {
    return this.providers.get(this.activeProviderId) || null;
  }

  listProviders() {
    return Array.from(this.providers.values()).map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
    }));
  }

  /**
   * Query the active dictionary provider for a word.
   * @param {string} word
   * @param {{ signal?: AbortSignal, providerId?: string }} [options]
   */
  async lookup(word, options = {}) {
    const provider = options.providerId
      ? this.providers.get(options.providerId)
      : this.getActiveProvider();

    if (!provider) {
      throw new Error('No dictionary provider is registered.');
    }

    return provider.lookup(word, options);
  }
}

// Instantiate default service with built-in providers
export const dictionaryService = new DictionaryService();
export const ecdictFreeDictProvider = new EcdictFreeDictionaryProvider();
export const freeDictProvider = new FreeDictionaryMyMemoryProvider();
export const customEndpointProvider = new CustomEndpointProvider();

dictionaryService.register(ecdictFreeDictProvider);
dictionaryService.register(freeDictProvider);
dictionaryService.register(customEndpointProvider);

// Restore user's saved provider preference & custom URL if present
try {
  const savedCustomUrl = localStorage.getItem(CUSTOM_URL_KEY);
  if (savedCustomUrl) {
    customEndpointProvider.setEndpointUrl(savedCustomUrl);
  }
  const savedProvider = localStorage.getItem(PROVIDER_PREF_KEY);
  if (savedProvider && dictionaryService.providers.has(savedProvider)) {
    dictionaryService.activeProviderId = savedProvider;
  }
} catch {
  // Ignore localStorage access errors
}

export function saveCustomEndpointUrl(url) {
  customEndpointProvider.setEndpointUrl(url);
  try {
    localStorage.setItem(CUSTOM_URL_KEY, customEndpointProvider.endpointUrl);
  } catch {
    // Ignore
  }
}

export function getCustomEndpointUrl() {
  return customEndpointProvider.endpointUrl;
}
