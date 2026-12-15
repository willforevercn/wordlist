import { DictionaryProvider, fetchJsonWithTimeout } from '../types.js';

const FREE_DICT_BASE = 'https://api.dictionaryapi.dev/api/v2/entries/en/';
const MYMEMORY_BASE = 'https://api.mymemory.translated.net/get';
const ECDICT_BASE = './data/ecdict/';

/** In-memory cache of loaded A-Z ECDICT shards so repeated lookups are 0ms. */
const shardCache = new Map();
const shardInFlight = new Map();

async function loadEcdictShard(letter) {
  if (!/^[a-z]$/.test(letter)) return null;
  if (shardCache.has(letter)) return shardCache.get(letter);
  if (shardInFlight.has(letter)) return shardInFlight.get(letter);

  const promise = fetch(`${ECDICT_BASE}${letter}.json`)
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      if (data) shardCache.set(letter, data);
      return data;
    })
    .catch(() => null)
    .finally(() => {
      shardInFlight.delete(letter);
    });

  shardInFlight.set(letter, promise);
  return promise;
}

function parseEcdictDefinitions(rawDef) {
  if (!rawDef) return [];
  const posMap = {
    n: 'noun',
    v: 'verb',
    a: 'adj',
    s: 'adj',
    r: 'adv',
  };

  return String(rawDef)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const m = line.match(/^([a-zA-Z]{1,6})\.\s*(.+)$/);
      if (m) {
        const rawPos = m[1].toLowerCase();
        return {
          partOfSpeech: posMap[rawPos] || rawPos,
          definition: m[2].trim(),
          example: '',
        };
      }
      return { partOfSpeech: '', definition: line, example: '' };
    });
}

/**
 * Default hybrid provider combining:
 * - Static A-Z sharded ECDICT (55k+ common words, instant/offline Chinese + fallback English)
 * - Free Dictionary API (primary English definitions, IPA phonetics, audio, examples)
 * - MyMemory Translation API (fallback Chinese for rare words/phrases not in ECDICT)
 */
export class EcdictFreeDictionaryProvider extends DictionaryProvider {
  constructor() {
    super({
      id: 'ecdict-free-dict',
      name: 'ECDICT (Static Chinese) + Free Dictionary',
      description: 'Fast offline-capable static Chinese dictionary (55k+ words) with Free Dictionary English definitions.',
    });
  }

  /**
   * @param {string} rawWord
   * @param {{ signal?: AbortSignal }} [options]
   */
  async lookup(rawWord, options = {}) {
    const word = rawWord.trim();
    const key = word.toLowerCase();
    const first = key[0] || '';
    const warnings = [];

    const [ecdictRes, englishRes] = await Promise.allSettled([
      loadEcdictShard(first).then((shard) => (shard ? shard[key] || null : null)),
      this.#fetchEnglish(word, options.signal),
    ]);

    const ecdictEntry = ecdictRes.status === 'fulfilled' ? ecdictRes.value : null;
    const ecdictPhonetic = ecdictEntry?.[0] ? `/${ecdictEntry[0]}/` : '';
    const ecdictTransRaw = ecdictEntry?.[1] || '';
    const ecdictDefRaw = ecdictEntry?.[2] || '';

    // Parse Chinese lines from static ECDICT
    const zhLines = ecdictTransRaw
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    let chineseTranslation = zhLines[0] || '';
    let chineseDefinitions = zhLines.slice(1);
    let chineseSource = chineseTranslation ? 'ECDICT' : '';

    // Parse English from Free Dictionary API, falling back to ECDICT English
    let phonetic = '';
    let audioUrl = '';
    let englishDefinitions = [];
    let englishSource = '';

    if (englishRes.status === 'fulfilled') {
      ({ phonetic, audioUrl, englishDefinitions } = englishRes.value);
      if (englishDefinitions.length > 0) {
        englishSource = 'Free Dictionary';
      }
    }

    if (!phonetic && ecdictPhonetic) {
      phonetic = ecdictPhonetic;
    }

    if (englishDefinitions.length === 0 && ecdictDefRaw) {
      englishDefinitions = parseEcdictDefinitions(ecdictDefRaw);
      if (englishDefinitions.length > 0) {
        englishSource = 'ECDICT';
      }
    }

    // Fallback to MyMemory only if word was not in static ECDICT
    if (!chineseTranslation) {
      try {
        chineseTranslation = await this.#translateFallback(word, options.signal);
        if (chineseTranslation) {
          chineseSource = 'MyMemory';
        }
      } catch {
        warnings.push('Chinese lookup failed (word not in static dictionary and offline).');
      }
    }

    if (englishDefinitions.length === 0) {
      warnings.push('No English dictionary entry found.');
    }

    return this.normalizeResult({
      word,
      phonetic,
      audioUrl,
      englishDefinitions,
      englishSource,
      chineseTranslation,
      chineseDefinitions,
      chineseSource,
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

  async #translateFallback(text, signal) {
    const trimmed = String(text || '').trim();
    if (!trimmed) return '';

    const url = `${MYMEMORY_BASE}?q=${encodeURIComponent(trimmed)}&langpair=en|zh-CN`;
    const payload = await fetchJsonWithTimeout(url, { timeoutMs: 8000, signal });
    const translated = payload?.responseData?.translatedText || '';
    return String(translated).trim();
  }
}
