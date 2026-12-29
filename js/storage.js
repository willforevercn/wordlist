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

/**
 * Infers default category: single word -> 'word', multi-word phrase/other -> 'other'.
 */
export function inferCategory(word) {
  const trimmed = String(word || '').trim();
  return /\s/.test(trimmed) ? 'other' : 'word';
}

/**
 * Returns the category of a word entry ('word' | 'other'), with backward-compatible inference.
 */
export function getWordCategory(entry) {
  if (!entry) return 'word';
  if (entry.category === 'word' || entry.category === 'other') {
    return entry.category;
  }
  return inferCategory(entry.word);
}

export const wordStorage = {
  /**
   * Returns all active (non-deleted) words.
   */
  getAll() {
    return loadRaw().filter((item) => !item.deletedAt);
  },

  /**
   * Returns all records including soft-deleted tombstones (used by cloud sync).
   */
  getAllIncludingDeleted() {
    return loadRaw();
  },

  /**
   * Replaces the raw stored record array (used by cloud sync after merge).
   */
  replaceAllRaw(entries) {
    saveRaw(Array.isArray(entries) ? entries : []);
  },

  findById(id) {
    return loadRaw().find((item) => item.id === id && !item.deletedAt) || null;
  },

  findByWord(word) {
    const normalized = String(word || '').trim().toLowerCase();
    if (!normalized) return null;
    return loadRaw().find((item) => item.normalized === normalized && !item.deletedAt) || null;
  },

  add(lookupResult) {
    const entries = loadRaw();
    const now = new Date().toISOString();
    const word = String(lookupResult.word || '').trim();
    const normalized = word.toLowerCase();

    // If a soft-deleted tombstone exists for this word, resurrect it cleanly
    const existingIdx = entries.findIndex((item) => item.normalized === normalized && item.deletedAt);
    const entry = {
      id: existingIdx !== -1 ? entries[existingIdx].id : generateId(),
      word,
      normalized,
      phonetic: lookupResult.phonetic || '',
      audioUrl: lookupResult.audioUrl || '',
      englishDefinitions: Array.isArray(lookupResult.englishDefinitions)
        ? lookupResult.englishDefinitions
        : [],
      englishSource: lookupResult.englishSource || '',
      chineseTranslation: lookupResult.chineseTranslation || '',
      chineseDefinitions: Array.isArray(lookupResult.chineseDefinitions)
        ? lookupResult.chineseDefinitions
        : [],
      chineseSource: lookupResult.chineseSource || '',
      notes: lookupResult.notes || '',
      provider: lookupResult.provider || 'manual',
      category:
        lookupResult.category === 'word' || lookupResult.category === 'other'
          ? lookupResult.category
          : inferCategory(word),
      mastered: Boolean(lookupResult.mastered),
      masteredAt: lookupResult.masteredAt || null,
      reviewCount: Number(lookupResult.reviewCount) || 0,
      lastReviewedAt: lookupResult.lastReviewedAt || null,
      createdAt: lookupResult.createdAt || now,
      updatedAt: now,
      deletedAt: null,
    };

    if (existingIdx !== -1) {
      entries.splice(existingIdx, 1);
    }
    entries.unshift(entry);
    saveRaw(entries);
    return entry;
  },

  update(id, patch) {
    const entries = loadRaw();
    const index = entries.findIndex((item) => item.id === id && !item.deletedAt);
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
      deletedAt: null,
    };
    entries[index] = updated;
    saveRaw(entries);
    return updated;
  },

  /**
   * Soft-deletes a word using a deletedAt tombstone so deletions sync across devices.
   */
  remove(id) {
    const entries = loadRaw();
    const index = entries.findIndex((item) => item.id === id && !item.deletedAt);
    if (index === -1) return false;

    const now = new Date().toISOString();
    entries[index] = {
      ...entries[index],
      deletedAt: now,
      updatedAt: now,
    };
    saveRaw(entries);
    return true;
  },

  /**
   * Records a flashcard review result (mastered or still learning) and increments reviewCount.
   */
  recordReview(id, mastered) {
    const current = this.findById(id);
    if (!current) return null;
    const now = new Date().toISOString();
    return this.update(id, {
      mastered: Boolean(mastered),
      masteredAt: mastered ? now : null,
      reviewCount: (Number(current.reviewCount) || 0) + 1,
      lastReviewedAt: now,
    });
  },

  /**
   * Toggles mastered status manually from the Word Detail sheet without incrementing reviewCount.
   */
  setMastered(id, mastered) {
    const current = this.findById(id);
    if (!current) return null;
    const now = new Date().toISOString();
    return this.update(id, {
      mastered: Boolean(mastered),
      masteredAt: mastered ? now : null,
    });
  },

  setCategory(id, category) {
    if (category !== 'word' && category !== 'other') return null;
    return this.update(id, { category });
  },

  /**
   * Renames a word's spelling while preserving timestamps, comments, and review history.
   * When the normalized spelling changes, writes a soft-delete tombstone for the old
   * spelling so cloud sync does not resurrect the typo from other devices.
   */
  rename(id, nextWordRaw) {
    const nextWord = String(nextWordRaw || '').trim();
    if (!nextWord) {
      return { error: 'empty' };
    }

    const entries = loadRaw();
    const index = entries.findIndex((item) => item.id === id && !item.deletedAt);
    if (index === -1) return { error: 'not_found' };

    const current = entries[index];
    const nextNormalized = nextWord.toLowerCase();
    const spellingChanged = nextNormalized !== current.normalized;

    if (spellingChanged) {
      const duplicate = entries.find(
        (item) => item.id !== id && !item.deletedAt && item.normalized === nextNormalized
      );
      if (duplicate) {
        return { error: 'duplicate', existing: duplicate };
      }
    }

    const now = new Date().toISOString();
    const prevAutoCat = inferCategory(current.word);
    const nextCategory =
      !current.category || current.category === prevAutoCat
        ? inferCategory(nextWord)
        : current.category;

    const updated = {
      ...current,
      word: nextWord,
      normalized: nextNormalized,
      category: nextCategory,
      updatedAt: now,
      deletedAt: null,
    };
    entries[index] = updated;

    if (spellingChanged) {
      // Remove any stale tombstone for the target spelling
      for (let i = entries.length - 1; i >= 0; i -= 1) {
        if (i !== index && entries[i].deletedAt && entries[i].normalized === nextNormalized) {
          entries.splice(i, 1);
        }
      }
      // Leave a tombstone for the old spelling so remote sync deletes the typo
      entries.push({
        id: generateId(),
        word: current.word,
        normalized: current.normalized,
        createdAt: current.createdAt,
        updatedAt: now,
        deletedAt: now,
      });
    }

    saveRaw(entries);
    return { entry: updated, spellingChanged };
  },

  exportJson() {
    return JSON.stringify(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        words: this.getAll(),
      },
      null,
      2
    );
  },

  exportCsv() {
    const escapeCsvField = (value) => {
      const str = String(value ?? '');
      if (/[",\r\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const formatCsvDateTime = (isoString) => {
      const d = new Date(isoString);
      if (Number.isNaN(d.getTime())) return '';
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      return `${y}-${m}-${day} ${hh}:${mm}`;
    };

    const sorted = [...this.getAll()].sort((a, b) => {
      const ta = new Date(a.createdAt).getTime() || 0;
      const tb = new Date(b.createdAt).getTime() || 0;
      return tb - ta;
    });

    const header = ['Word', 'Phonetic', 'Comment', 'Status', 'Added At'];
    const rows = [header.join(',')];

    for (const entry of sorted) {
      const statusRaw = getWordStatus(entry);
      const statusLabel =
        statusRaw === 'mastered' ? 'Mastered' : statusRaw === 'learning' ? 'Learning' : 'New';
      rows.push(
        [
          entry.word,
          entry.phonetic || '',
          entry.notes || '',
          statusLabel,
          formatCsvDateTime(entry.createdAt),
        ]
          .map(escapeCsvField)
          .join(',')
      );
    }

    // Include UTF-8 BOM so Excel opens Chinese comments cleanly
    return `\uFEFF${rows.join('\r\n')}`;
  },

  importJson(jsonText) {
    const parsed = JSON.parse(jsonText);
    const incoming = Array.isArray(parsed) ? parsed : parsed?.words;
    if (!Array.isArray(incoming)) {
      throw new Error('Invalid backup format: expected a JSON array or { words: [...] }.');
    }

    const existing = loadRaw();
    const activeIndexByNorm = new Map();
    existing.forEach((e, idx) => {
      if (!e.deletedAt && e.normalized) {
        activeIndexByNorm.set(e.normalized, idx);
      }
    });

    let addedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;

    for (const item of incoming) {
      if (item?.deletedAt) continue;
      const word = String(item?.word || '').trim();
      if (!word) continue;
      const normalized = word.toLowerCase();
      const now = new Date().toISOString();
      const incomingCreatedAt = item.createdAt || now;
      const incomingUpdatedAt = item.updatedAt || incomingCreatedAt;

      const normalizedEntry = {
        id: item.id || generateId(),
        word,
        normalized,
        phonetic: String(item.phonetic || ''),
        audioUrl: String(item.audioUrl || ''),
        englishDefinitions: Array.isArray(item.englishDefinitions) ? item.englishDefinitions : [],
        englishSource: String(item.englishSource || ''),
        chineseTranslation: String(item.chineseTranslation || ''),
        chineseDefinitions: Array.isArray(item.chineseDefinitions) ? item.chineseDefinitions : [],
        chineseSource: String(item.chineseSource || ''),
        notes: String(item.notes || ''),
        provider: String(item.provider || 'imported'),
        category:
          item.category === 'word' || item.category === 'other'
            ? item.category
            : inferCategory(word),
        mastered: Boolean(item.mastered),
        masteredAt: item.masteredAt || null,
        reviewCount: Number(item.reviewCount) || 0,
        lastReviewedAt: item.lastReviewedAt || null,
        createdAt: incomingCreatedAt,
        updatedAt: incomingUpdatedAt,
        deletedAt: null,
      };

      if (activeIndexByNorm.has(normalized)) {
        const idx = activeIndexByNorm.get(normalized);
        const local = existing[idx];
        const localTs = new Date(local.updatedAt || local.createdAt || 0).getTime() || 0;
        const incomingTs = new Date(incomingUpdatedAt).getTime() || 0;

        if (incomingTs > localTs) {
          const localCreatedTs = new Date(local.createdAt || 0).getTime() || 0;
          const incCreatedTs = new Date(incomingCreatedAt).getTime() || 0;
          const earliestCreated =
            localCreatedTs && incCreatedTs
              ? localCreatedTs <= incCreatedTs
                ? local.createdAt
                : incomingCreatedAt
              : local.createdAt || incomingCreatedAt;

          existing[idx] = {
            ...local,
            ...normalizedEntry,
            id: local.id,
            createdAt: earliestCreated,
            deletedAt: null,
          };
          updatedCount += 1;
        } else {
          skippedCount += 1;
        }
        continue;
      }

      // Remove any stale tombstone for this word
      const staleIdx = existing.findIndex((e) => e.normalized === normalized && e.deletedAt);
      if (staleIdx !== -1) {
        existing.splice(staleIdx, 1);
        // Rebuild index map after splice
        activeIndexByNorm.clear();
        existing.forEach((e, idx) => {
          if (!e.deletedAt && e.normalized) activeIndexByNorm.set(e.normalized, idx);
        });
      }

      existing.push(normalizedEntry);
      activeIndexByNorm.set(normalized, existing.length - 1);
      addedCount += 1;
    }

    saveRaw(existing);
    return { addedCount, updatedCount, skippedCount, totalCount: this.getAll().length };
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
 * Returns the derived learning status of a word: 'mastered' | 'learning' | 'new'.
 */
export function getWordStatus(entry) {
  if (!entry) return 'new';
  if (entry.mastered) return 'mastered';
  return (Number(entry.reviewCount) || 0) > 0 ? 'learning' : 'new';
}

/**
 * Checks whether an ISO timestamp falls on today's local calendar date.
 */
export function isToday(isoString) {
  return toLocalDateKey(isoString) === toLocalDateKey(new Date().toISOString());
}

/**
 * Checks whether an ISO timestamp falls within the last `days` calendar days (inclusive of today).
 */
export function isWithinLastDays(isoString, days = 7) {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return false;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (days - 1));
  return d.getTime() >= start.getTime();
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
