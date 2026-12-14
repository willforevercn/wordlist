const STORAGE_KEY = 'wordlist_entries_v1';

function generateId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `w_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function loadRaw() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveRaw(entries) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
}

export const wordStorage = {
  getAll() {
    return loadRaw();
  },

  findById(id) {
    return loadRaw().find((item) => item.id === id) || null;
  },

  findByWord(word) {
    const normalized = String(word || '').trim().toLowerCase();
    if (!normalized) return null;
    return loadRaw().find((item) => item.normalized === normalized) || null;
  },

  add(lookupResult) {
    const entries = loadRaw();
    const now = new Date().toISOString();
    const word = String(lookupResult.word || '').trim();
    const entry = {
      id: generateId(),
      word,
      normalized: word.toLowerCase(),
      phonetic: lookupResult.phonetic || '',
      audioUrl: lookupResult.audioUrl || '',
      englishDefinitions: Array.isArray(lookupResult.englishDefinitions)
        ? lookupResult.englishDefinitions
        : [],
      chineseTranslation: lookupResult.chineseTranslation || '',
      chineseDefinitions: Array.isArray(lookupResult.chineseDefinitions)
        ? lookupResult.chineseDefinitions
        : [],
      notes: lookupResult.notes || '',
      provider: lookupResult.provider || 'manual',
      createdAt: lookupResult.createdAt || now,
      updatedAt: now,
    };
    entries.unshift(entry);
    saveRaw(entries);
    return entry;
  },

  update(id, patch) {
    const entries = loadRaw();
    const index = entries.findIndex((item) => item.id === id);
    if (index === -1) return null;

    const current = entries[index];
    const nextWord = patch.word !== undefined ? String(patch.word).trim() : current.word;
    const updated = {
      ...current,
      ...patch,
      id: current.id,
      word: nextWord,
      normalized: nextWord.toLowerCase(),
      createdAt: current.createdAt,
      updatedAt: new Date().toISOString(),
    };
    entries[index] = updated;
    saveRaw(entries);
    return updated;
  },

  remove(id) {
    const entries = loadRaw();
    const filtered = entries.filter((item) => item.id !== id);
    saveRaw(filtered);
    return filtered.length !== entries.length;
  },

  exportJson() {
    return JSON.stringify(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        words: loadRaw(),
      },
      null,
      2
    );
  },

  importJson(jsonText) {
    const parsed = JSON.parse(jsonText);
    const incoming = Array.isArray(parsed) ? parsed : parsed?.words;
    if (!Array.isArray(incoming)) {
      throw new Error('Invalid backup format: expected a JSON array or { words: [...] }.');
    }

    const existing = loadRaw();
    const byNormalized = new Map(existing.map((e) => [e.normalized, e]));
    let addedCount = 0;

    for (const item of incoming) {
      const word = String(item?.word || '').trim();
      if (!word) continue;
      const normalized = word.toLowerCase();
      if (byNormalized.has(normalized)) continue;

      const entry = {
        id: item.id || generateId(),
        word,
        normalized,
        phonetic: String(item.phonetic || ''),
        audioUrl: String(item.audioUrl || ''),
        englishDefinitions: Array.isArray(item.englishDefinitions) ? item.englishDefinitions : [],
        chineseTranslation: String(item.chineseTranslation || ''),
        chineseDefinitions: Array.isArray(item.chineseDefinitions) ? item.chineseDefinitions : [],
        notes: String(item.notes || ''),
        provider: String(item.provider || 'imported'),
        createdAt: item.createdAt || new Date().toISOString(),
        updatedAt: item.updatedAt || new Date().toISOString(),
      };
      existing.push(entry);
      byNormalized.set(normalized, entry);
      addedCount += 1;
    }

    saveRaw(existing);
    return { addedCount, totalCount: existing.length };
  },
};

/**
 * Format local YYYY-MM-DD key for grouping.
 */
function toLocalDateKey(isoString) {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return 'unknown';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDateGroupLabel(dateKey) {
  if (dateKey === 'unknown') return 'Unknown Date';
  const todayKey = toLocalDateKey(new Date().toISOString());
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayKey = toLocalDateKey(yesterday.toISOString());

  if (dateKey === todayKey) return 'Today';
  if (dateKey === yesterdayKey) return 'Yesterday';

  const [y, m, d] = dateKey.split('-').map(Number);
  const dateObj = new Date(y, m - 1, d);
  return dateObj.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatTimeOnly(isoString) {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export function formatFullDateTime(isoString) {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * Group words by local date.
 * @param {Array} words
 * @param {'desc' | 'asc'} direction
 */
export function groupByDate(words, direction = 'desc') {
  const sorted = [...words].sort((a, b) => {
    const ta = new Date(a.createdAt).getTime() || 0;
    const tb = new Date(b.createdAt).getTime() || 0;
    return direction === 'desc' ? tb - ta : ta - tb;
  });

  const map = new Map();
  for (const w of sorted) {
    const key = toLocalDateKey(w.createdAt);
    if (!map.has(key)) {
      map.set(key, { key, label: formatDateGroupLabel(key), items: [] });
    }
    map.get(key).items.push(w);
  }
  return Array.from(map.values());
}

/**
 * Group words alphabetically by first letter.
 * @param {Array} words
 * @param {'asc' | 'desc'} direction
 */
export function groupByAlphabet(words, direction = 'asc') {
  const sorted = [...words].sort((a, b) => {
    const cmp = a.word.localeCompare(b.word, undefined, { sensitivity: 'base' });
    return direction === 'asc' ? cmp : -cmp;
  });

  const map = new Map();
  for (const w of sorted) {
    const first = (w.word.trim()[0] || '#').toUpperCase();
    const key = /^[A-Z]$/.test(first) ? first : '#';
    if (!map.has(key)) {
      map.set(key, { key, label: key, items: [] });
    }
    map.get(key).items.push(w);
  }
  return Array.from(map.values());
}
