/**
 * Base contract for all dictionary lookup providers.
 *
 * To add a new dictionary backend (e.g. Youdao, DeepL, OpenAI, Gemini, or a
 * custom API), subclass `DictionaryProvider`, implement `lookup(word)`, and
 * return `this.normalizeResult(...)`.
 */
export class DictionaryProvider {
  /**
   * @param {{ id: string, name: string, description?: string }} meta
   */
  constructor({ id, name, description = '' }) {
    if (!id || !name) {
      throw new Error('DictionaryProvider requires an id and name.');
    }
    this.id = id;
    this.name = name;
    this.description = description;
  }

  /**
   * Look up a word and return a normalized WordLookupResult.
   * @param {string} _word
   * @param {{ signal?: AbortSignal }} [_options]
   * @returns {Promise<WordLookupResult>}
   */
  async lookup(_word, _options = {}) {
    throw new Error(`Provider "${this.id}" must implement lookup(word).`);
  }

  /**
   * Guarantees a consistent shape for consumers regardless of provider.
   * @param {Partial<WordLookupResult> & { word: string }} data
   * @returns {WordLookupResult}
   */
  normalizeResult(data) {
    const englishDefinitions = Array.isArray(data.englishDefinitions)
      ? data.englishDefinitions
          .filter((item) => item && item.definition)
          .map((item) => ({
            partOfSpeech: String(item.partOfSpeech || '').trim(),
            definition: String(item.definition || '').trim(),
            example: String(item.example || '').trim(),
          }))
      : [];

    const chineseDefinitions = Array.isArray(data.chineseDefinitions)
      ? data.chineseDefinitions.map((s) => String(s || '').trim()).filter(Boolean)
      : [];

    return {
      word: String(data.word || '').trim(),
      phonetic: String(data.phonetic || '').trim(),
      audioUrl: String(data.audioUrl || '').trim(),
      englishDefinitions,
      englishSource: String(data.englishSource || '').trim(),
      chineseTranslation: String(data.chineseTranslation || '').trim(),
      chineseDefinitions,
      chineseSource: String(data.chineseSource || '').trim(),
      provider: this.id,
      warnings: Array.isArray(data.warnings) ? data.warnings.filter(Boolean) : [],
    };
  }
}

/**
 * Helper to fetch JSON with a timeout and optional external AbortSignal.
 * @param {string} url
 * @param {{ timeoutMs?: number, signal?: AbortSignal, headers?: Record<string, string> }} [options]
 */
export async function fetchJsonWithTimeout(url, options = {}) {
  const { timeoutMs = 8000, signal, headers } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      clearTimeout(timer);
      controller.abort();
    } else {
      signal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers,
    });
    if (!response.ok) {
      const err = new Error(`HTTP ${response.status} from ${url}`);
      err.status = response.status;
      throw err;
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
    if (signal) {
      signal.removeEventListener('abort', onExternalAbort);
    }
  }
}

/**
 * @typedef {Object} EnglishDefinitionItem
 * @property {string} partOfSpeech
 * @property {string} definition
 * @property {string} example
 */

/**
 * @typedef {Object} WordLookupResult
 * @property {string} word
 * @property {string} phonetic
 * @property {string} audioUrl
 * @property {EnglishDefinitionItem[]} englishDefinitions
 * @property {string} chineseTranslation
 * @property {string[]} chineseDefinitions
 * @property {string} provider
 * @property {string[]} warnings
 */
