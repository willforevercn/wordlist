import { DictionaryProvider, fetchJsonWithTimeout } from '../types.js';

/**
 * Configurable adapter for a custom dictionary API endpoint.
 *
 * Expects GET `<endpointUrl>?word=<word>` returning JSON compatible with
 * `WordLookupResult` (e.g., from a Cloudflare Worker, Vercel Function, or
 * personal server wrapping Youdao / DeepL / OpenAI / Gemini).
 */
export class CustomEndpointProvider extends DictionaryProvider {
  /**
   * @param {{ endpointUrl?: string }} [config]
   */
  constructor({ endpointUrl = '' } = {}) {
    super({
      id: 'custom-endpoint',
      name: 'Custom API Endpoint',
      description: 'Query your own JSON endpoint (e.g. Worker wrapping LLM/Youdao/DeepL).',
    });
    this.endpointUrl = endpointUrl;
  }

  setEndpointUrl(url) {
    this.endpointUrl = String(url || '').trim();
  }

  async lookup(rawWord, options = {}) {
    const word = rawWord.trim();
    if (!this.endpointUrl) {
      return this.normalizeResult({
        word,
        warnings: ['Custom API endpoint URL is not configured in Settings.'],
      });
    }

    const separator = this.endpointUrl.includes('?') ? '&' : '?';
    const url = `${this.endpointUrl}${separator}word=${encodeURIComponent(word)}`;
    const payload = await fetchJsonWithTimeout(url, {
      timeoutMs: 10000,
      signal: options.signal,
    });

    return this.normalizeResult({
      word: payload.word || word,
      phonetic: payload.phonetic || '',
      audioUrl: payload.audioUrl || '',
      englishDefinitions: payload.englishDefinitions || [],
      englishSource: payload.englishSource || 'Custom API',
      chineseTranslation: payload.chineseTranslation || '',
      chineseDefinitions: payload.chineseDefinitions || [],
      chineseSource: payload.chineseSource || 'Custom API',
      warnings: payload.warnings || [],
    });
  }
}
