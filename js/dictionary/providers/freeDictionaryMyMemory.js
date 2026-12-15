import { DictionaryProvider, fetchJsonWithTimeout } from '../types.js';

const FREE_DICT_BASE = 'https://api.dictionaryapi.dev/api/v2/entries/en/';
const MYMEMORY_BASE = 'https://api.mymemory.translated.net/get';

/**
 * Keyless bilingual provider combining:
 * - Free Dictionary API (English definitions, phonetics, audio, examples)
 * - MyMemory Translation API (English -> Simplified Chinese translation)
 */
export class FreeDictionaryMyMemoryProvider extends DictionaryProvider {
  constructor() {
    super({
      id: 'free-dict-mymemory',
      name: 'Free Dictionary + MyMemory',
      description: 'Free keyless English dictionary with Simplified Chinese translation.',
    });
  }

  /**
   * @param {string} rawWord
   * @param {{ signal?: AbortSignal }} [options]
   */
  async lookup(rawWord, options = {}) {
    const word = rawWord.trim();
    const warnings = [];

    const [englishResult, wordZhResult] = await Promise.allSettled([
      this.#fetchEnglish(word, options.signal),
      this.#translateToChinese(word, options.signal),
    ]);

    let phonetic = '';
    let audioUrl = '';
    let englishDefinitions = [];

    if (englishResult.status === 'fulfilled') {
      ({ phonetic, audioUrl, englishDefinitions } = englishResult.value);
    } else {
      const err = englishResult.reason;
      if (err && err.status === 404) {
        warnings.push('No English dictionary entry found; you can edit it manually.');
      } else {
        warnings.push('English dictionary lookup failed (offline or rate-limited).');
      }
    }

    let chineseTranslation = '';
    if (wordZhResult.status === 'fulfilled') {
      chineseTranslation = wordZhResult.value;
    } else {
      warnings.push('Chinese translation lookup failed.');
    }

    // Also translate the top English definition into Chinese for richer context.
    const chineseDefinitions = [];
    if (englishDefinitions.length > 0) {
      const topDefs = englishDefinitions.slice(0, 2);
      const defTranslations = await Promise.allSettled(
        topDefs.map((item) => this.#translateToChinese(item.definition, options.signal))
      );
      for (const res of defTranslations) {
        if (res.status === 'fulfilled' && res.value) {
          chineseDefinitions.push(res.value);
        }
      }
    }

    return this.normalizeResult({
      word,
      phonetic,
      audioUrl,
      englishDefinitions,
      englishSource: englishDefinitions.length > 0 ? 'Free Dictionary' : '',
      chineseTranslation,
      chineseDefinitions,
      chineseSource: chineseTranslation || chineseDefinitions.length > 0 ? 'MyMemory' : '',
      warnings,
    });
  }

  async #fetchEnglish(word, signal) {
    const url = `${FREE_DICT_BASE}${encodeURIComponent(word)}`;
    const payload = await fetchJsonWithTimeout(url, { timeoutMs: 8000, signal });

    if (!Array.isArray(payload) || payload.length === 0) {
      return { phonetic: '', audioUrl: '', englishDefinitions: [] };
    }

    const entry = payload[0];
    let phonetic = entry.phonetic || '';
    let audioUrl = '';

    if (Array.isArray(entry.phonetics)) {
      for (const p of entry.phonetics) {
        if (!phonetic && p.text) phonetic = p.text;
        if (!audioUrl && p.audio) audioUrl = p.audio;
      }
    }

    const englishDefinitions = [];
    if (Array.isArray(entry.meanings)) {
      for (const meaning of entry.meanings) {
        const partOfSpeech = meaning.partOfSpeech || '';
        const defs = Array.isArray(meaning.definitions) ? meaning.definitions : [];
        // Keep up to 2 definitions per part of speech, max 6 total
        for (const d of defs.slice(0, 2)) {
          if (englishDefinitions.length >= 6) break;
          if (d.definition) {
            englishDefinitions.push({
              partOfSpeech,
              definition: d.definition,
              example: d.example || '',
            });
          }
        }
        if (englishDefinitions.length >= 6) break;
      }
    }

    return { phonetic, audioUrl, englishDefinitions };
  }

  async #translateToChinese(text, signal) {
    const trimmed = String(text || '').trim();
    if (!trimmed) return '';

    const url = `${MYMEMORY_BASE}?q=${encodeURIComponent(trimmed)}&langpair=en|zh-CN`;
    const payload = await fetchJsonWithTimeout(url, { timeoutMs: 8000, signal });

    const translated = payload?.responseData?.translatedText || '';
    if (!translated || translated.toLowerCase() === trimmed.toLowerCase()) {
      // Try secondary match if primary echoed the input
      const matches = Array.isArray(payload?.matches) ? payload.matches : [];
      const best = matches.find(
        (m) => m.translation && m.translation.toLowerCase() !== trimmed.toLowerCase()
      );
      return best ? String(best.translation).trim() : String(translated).trim();
    }
    return String(translated).trim();
  }
}
