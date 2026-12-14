import {
  dictionaryService,
  getCustomEndpointUrl,
  saveCustomEndpointUrl,
} from './dictionary/index.js';
import {
  wordStorage,
  groupByDate,
  groupByAlphabet,
  formatTimeOnly,
  formatFullDateTime,
} from './storage.js';

// App UI state
const state = {
  viewMode: 'date', // 'date' | 'alpha'
  dateDir: 'desc',  // 'desc' (newest) | 'asc' (oldest)
  alphaDir: 'asc',  // 'asc' (A-Z) | 'desc' (Z-A)
  searchQuery: '',
  activeWordId: null,
  isLookingUp: false,
};

// DOM references
const els = {
  wordCountBadge: document.getElementById('word-count-badge'),
  addForm: document.getElementById('add-word-form'),
  newWordInput: document.getElementById('new-word-input'),
  addWordBtn: document.getElementById('add-word-btn'),
  tabDate: document.getElementById('tab-date'),
  tabAlpha: document.getElementById('tab-alpha'),
  sortDirBtn: document.getElementById('sort-dir-btn'),
  searchInput: document.getElementById('search-input'),
  wordList: document.getElementById('word-list'),
  alphaRail: document.getElementById('alpha-rail'),
  emptyState: document.getElementById('empty-state'),
  emptyTitle: document.getElementById('empty-title'),
  emptyDesc: document.getElementById('empty-desc'),
  toast: document.getElementById('toast'),

  // Detail Sheet
  detailBackdrop: document.getElementById('detail-backdrop'),
  detailWordTitle: document.getElementById('detail-word-title'),
  detailPhonetic: document.getElementById('detail-phonetic'),
  detailAudioBtn: document.getElementById('detail-audio-btn'),
  detailCloseBtn: document.getElementById('detail-close-btn'),
  detailTimestamp: document.getElementById('detail-timestamp'),
  detailReadView: document.getElementById('detail-read-view'),
  detailZhMain: document.getElementById('detail-zh-main'),
  detailZhDefs: document.getElementById('detail-zh-defs'),
  detailEnDefs: document.getElementById('detail-en-defs'),
  detailNotesSection: document.getElementById('detail-notes-section'),
  detailNotesText: document.getElementById('detail-notes-text'),
  detailProviderCaption: document.getElementById('detail-provider-caption'),
  detailRelookupBtn: document.getElementById('detail-relookup-btn'),
  detailEditBtn: document.getElementById('detail-edit-btn'),
  detailDeleteBtn: document.getElementById('detail-delete-btn'),

  // Edit Form
  detailEditForm: document.getElementById('detail-edit-form'),
  editPhonetic: document.getElementById('edit-phonetic'),
  editZhMain: document.getElementById('edit-zh-main'),
  editZhDefs: document.getElementById('edit-zh-defs'),
  editEnDefs: document.getElementById('edit-en-defs'),
  editNotes: document.getElementById('edit-notes'),
  editCancelBtn: document.getElementById('edit-cancel-btn'),

  // Settings Sheet
  settingsBtn: document.getElementById('settings-btn'),
  settingsBackdrop: document.getElementById('settings-backdrop'),
  settingsCloseBtn: document.getElementById('settings-close-btn'),
  providerSelect: document.getElementById('provider-select'),
  providerDesc: document.getElementById('provider-desc'),
  customEndpointWrap: document.getElementById('custom-endpoint-wrap'),
  customEndpointInput: document.getElementById('custom-endpoint-input'),
  saveEndpointBtn: document.getElementById('save-endpoint-btn'),
  exportBtn: document.getElementById('export-btn'),
  importFileInput: document.getElementById('import-file-input'),
};

let toastTimer = null;
function showToast(message, durationMs = 2600) {
  els.toast.textContent = message;
  els.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.classList.add('hidden');
  }, durationMs);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function updateSortControls() {
  const isDate = state.viewMode === 'date';
  els.tabDate.classList.toggle('active', isDate);
  els.tabDate.setAttribute('aria-selected', String(isDate));
  els.tabAlpha.classList.toggle('active', !isDate);
  els.tabAlpha.setAttribute('aria-selected', String(!isDate));

  if (isDate) {
    els.sortDirBtn.textContent = state.dateDir === 'desc' ? 'Newest' : 'Oldest';
  } else {
    els.sortDirBtn.textContent = state.alphaDir === 'asc' ? 'A → Z' : 'Z → A';
  }
}

function filterWords(words, query) {
  const q = query.trim().toLowerCase();
  if (!q) return words;
  return words.filter((w) => {
    if (w.word.toLowerCase().includes(q)) return true;
    if ((w.chineseTranslation || '').toLowerCase().includes(q)) return true;
    if ((w.notes || '').toLowerCase().includes(q)) return true;
    if ((w.chineseDefinitions || []).some((d) => d.toLowerCase().includes(q))) return true;
    if ((w.englishDefinitions || []).some((d) => (d.definition || '').toLowerCase().includes(q))) {
      return true;
    }
    return false;
  });
}

function renderList() {
  const allWords = wordStorage.getAll();
  els.wordCountBadge.textContent = String(allWords.length);

  const filtered = filterWords(allWords, state.searchQuery);
  updateSortControls();

  if (filtered.length === 0) {
    els.wordList.innerHTML = '';
    els.alphaRail.classList.add('hidden');
    els.wordList.classList.remove('with-rail');
    els.emptyState.classList.remove('hidden');

    if (allWords.length > 0 && state.searchQuery.trim()) {
      els.emptyTitle.textContent = 'No matching words';
      els.emptyDesc.textContent = `No saved words match "${state.searchQuery.trim()}".`;
    } else {
      els.emptyTitle.textContent = 'No words yet';
      els.emptyDesc.textContent =
        'Add an English word above to look up its English and Chinese explanations and save it with a timestamp.';
    }
    return;
  }

  els.emptyState.classList.add('hidden');

  const groups =
    state.viewMode === 'date'
      ? groupByDate(filtered, state.dateDir)
      : groupByAlphabet(filtered, state.alphaDir);

  const html = groups
    .map((group) => {
      const itemsHtml = group.items
        .map((w) => {
          const firstEn = w.englishDefinitions?.[0];
          const enPreview = firstEn
            ? `${firstEn.partOfSpeech ? `<span class="pos-tag">${escapeHtml(firstEn.partOfSpeech)}</span>` : ''}${escapeHtml(firstEn.definition)}`
            : '<span style="opacity:0.65">No English definition yet</span>';

          const zhLine = w.chineseTranslation
            ? `<div class="word-zh">${escapeHtml(w.chineseTranslation)}</div>`
            : '';

          const timeText =
            state.viewMode === 'date'
              ? formatTimeOnly(w.createdAt)
              : formatFullDateTime(w.createdAt);

          return `
            <button type="button" class="word-card" data-word-id="${escapeHtml(w.id)}">
              <div class="word-card-top">
                <div class="word-title-wrap">
                  <span class="word-text">${escapeHtml(w.word)}</span>
                  ${w.phonetic ? `<span class="phonetic">${escapeHtml(w.phonetic)}</span>` : ''}
                </div>
                <span class="word-time">${escapeHtml(timeText)}</span>
              </div>
              ${zhLine}
              <div class="word-en-preview">${enPreview}</div>
            </button>
          `;
        })
        .join('');

      return `
        <section class="group-section" id="group-${escapeHtml(group.key)}">
          <div class="group-header">
            <span>${escapeHtml(group.label)}</span>
            <span>${group.items.length}</span>
          </div>
          <div class="group-items">${itemsHtml}</div>
        </section>
      `;
    })
    .join('');

  els.wordList.innerHTML = html;

  // Render A-Z quick jump rail in Alphabetical mode
  if (state.viewMode === 'alpha' && groups.length > 1) {
    els.alphaRail.innerHTML = groups
      .map(
        (g) =>
          `<button type="button" data-jump-key="${escapeHtml(g.key)}" aria-label="Jump to ${escapeHtml(g.label)}">${escapeHtml(g.label)}</button>`
      )
      .join('');
    els.alphaRail.classList.remove('hidden');
    els.wordList.classList.add('with-rail');
  } else {
    els.alphaRail.classList.add('hidden');
    els.wordList.classList.remove('with-rail');
  }
}

/* Add New Word */
async function handleAddWord(event) {
  event.preventDefault();
  if (state.isLookingUp) return;

  const rawWord = els.newWordInput.value.trim();
  if (!rawWord) return;

  const existing = wordStorage.findByWord(rawWord);
  if (existing) {
    showToast(`"${existing.word}" is already in your list.`);
    els.newWordInput.value = '';
    openDetailSheet(existing.id);
    return;
  }

  state.isLookingUp = true;
  els.addWordBtn.disabled = true;
  els.addWordBtn.classList.add('loading');

  try {
    const result = await dictionaryService.lookup(rawWord);
    const saved = wordStorage.add(result);
    els.newWordInput.value = '';
    renderList();

    if (result.warnings?.length) {
      showToast(`Saved "${saved.word}" (${result.warnings[0]})`, 3500);
    } else {
      showToast(`Added "${saved.word}"`);
    }
    openDetailSheet(saved.id);
  } catch (err) {
    // Still allow saving offline/on unexpected error so user doesn't lose the word
    const saved = wordStorage.add({
      word: rawWord,
      provider: 'manual',
    });
    els.newWordInput.value = '';
    renderList();
    showToast(`Saved "${saved.word}" (lookup failed — tap Edit to add meanings)`, 3500);
    openDetailSheet(saved.id);
    console.error(err);
  } finally {
    state.isLookingUp = false;
    els.addWordBtn.disabled = false;
    els.addWordBtn.classList.remove('loading');
  }
}

/* Word Detail & Edit Sheet */
function openDetailSheet(wordId) {
  const entry = wordStorage.findById(wordId);
  if (!entry) return;

  state.activeWordId = entry.id;
  els.detailWordTitle.textContent = entry.word;
  els.detailPhonetic.textContent = entry.phonetic || '';
  els.detailTimestamp.textContent = `Added ${formatFullDateTime(entry.createdAt)}`;

  if (entry.audioUrl) {
    els.detailAudioBtn.classList.remove('hidden');
    els.detailAudioBtn.dataset.audioUrl = entry.audioUrl;
  } else {
    els.detailAudioBtn.classList.add('hidden');
    els.detailAudioBtn.dataset.audioUrl = '';
  }

  // Chinese section
  els.detailZhMain.textContent = entry.chineseTranslation || '暂无中文释义 (Tap Edit to add)';
  els.detailZhDefs.innerHTML = (entry.chineseDefinitions || [])
    .map((d) => `<li>${escapeHtml(d)}</li>`)
    .join('');

  // English section
  if (entry.englishDefinitions && entry.englishDefinitions.length > 0) {
    els.detailEnDefs.innerHTML = entry.englishDefinitions
      .map(
        (d) => `
        <li>
          ${d.partOfSpeech ? `<span class="pos-tag">${escapeHtml(d.partOfSpeech)}</span>` : ''}
          <span>${escapeHtml(d.definition)}</span>
          ${d.example ? `<div class="en-example">“${escapeHtml(d.example)}”</div>` : ''}
        </li>
      `
      )
      .join('');
  } else {
    els.detailEnDefs.innerHTML = '<li>No English explanation yet. Tap Edit or Re-lookup.</li>';
  }

  // Notes section
  if (entry.notes && entry.notes.trim()) {
    els.detailNotesSection.classList.remove('hidden');
    els.detailNotesText.textContent = entry.notes;
  } else {
    els.detailNotesSection.classList.add('hidden');
  }

  els.detailProviderCaption.textContent = `Source: ${entry.provider || 'manual'}`;

  // Show read view, hide edit form
  els.detailReadView.classList.remove('hidden');
  els.detailEditForm.classList.add('hidden');
  els.detailBackdrop.classList.remove('hidden');
}

function closeDetailSheet() {
  els.detailBackdrop.classList.add('hidden');
  state.activeWordId = null;
}

function openEditMode() {
  const entry = wordStorage.findById(state.activeWordId);
  if (!entry) return;

  els.editPhonetic.value = entry.phonetic || '';
  els.editZhMain.value = entry.chineseTranslation || '';
  els.editZhDefs.value = (entry.chineseDefinitions || []).join('\n');
  els.editEnDefs.value = (entry.englishDefinitions || [])
    .map((d) => (d.partOfSpeech ? `${d.partOfSpeech}: ${d.definition}` : d.definition))
    .join('\n');
  els.editNotes.value = entry.notes || '';

  els.detailReadView.classList.add('hidden');
  els.detailEditForm.classList.remove('hidden');
}

function handleSaveEdit(event) {
  event.preventDefault();
  if (!state.activeWordId) return;

  const zhDefs = els.editZhDefs.value
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  const enDefs = els.editEnDefs.value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const match = line.match(/^([a-zA-Z. ]{1,18}):\s*(.+)$/);
      if (match) {
        return { partOfSpeech: match[1].trim(), definition: match[2].trim(), example: '' };
      }
      return { partOfSpeech: '', definition: line, example: '' };
    });

  wordStorage.update(state.activeWordId, {
    phonetic: els.editPhonetic.value.trim(),
    chineseTranslation: els.editZhMain.value.trim(),
    chineseDefinitions: zhDefs,
    englishDefinitions: enDefs,
    notes: els.editNotes.value.trim(),
  });

  renderList();
  openDetailSheet(state.activeWordId);
  showToast('Saved changes');
}

async function handleRelookup() {
  const entry = wordStorage.findById(state.activeWordId);
  if (!entry) return;

  els.detailRelookupBtn.disabled = true;
  els.detailRelookupBtn.textContent = 'Looking up…';

  try {
    const result = await dictionaryService.lookup(entry.word);
    wordStorage.update(entry.id, {
      phonetic: result.phonetic || entry.phonetic,
      audioUrl: result.audioUrl || entry.audioUrl,
      englishDefinitions:
        result.englishDefinitions.length > 0 ? result.englishDefinitions : entry.englishDefinitions,
      chineseTranslation: result.chineseTranslation || entry.chineseTranslation,
      chineseDefinitions:
        result.chineseDefinitions.length > 0 ? result.chineseDefinitions : entry.chineseDefinitions,
      provider: result.provider,
    });
    renderList();
    openDetailSheet(entry.id);
    showToast(result.warnings?.length ? result.warnings[0] : 'Definition updated');
  } catch (err) {
    showToast('Re-lookup failed');
    console.error(err);
  } finally {
    els.detailRelookupBtn.disabled = false;
    els.detailRelookupBtn.textContent = 'Re-lookup';
  }
}

function handleDeleteWord() {
  const entry = wordStorage.findById(state.activeWordId);
  if (!entry) return;
  if (!window.confirm(`Delete "${entry.word}" from your word list?`)) return;

  wordStorage.remove(entry.id);
  closeDetailSheet();
  renderList();
  showToast(`Deleted "${entry.word}"`);
}

/* Settings Sheet */
function renderSettings() {
  const providers = dictionaryService.listProviders();
  const active = dictionaryService.getActiveProvider();

  els.providerSelect.innerHTML = providers
    .map(
      (p) =>
        `<option value="${escapeHtml(p.id)}" ${active && p.id === active.id ? 'selected' : ''}>${escapeHtml(p.name)}</option>`
    )
    .join('');

  els.providerDesc.textContent = active?.description || '';
  els.customEndpointInput.value = getCustomEndpointUrl();
  els.customEndpointWrap.classList.toggle('hidden', active?.id !== 'custom-endpoint');
}

function openSettingsSheet() {
  renderSettings();
  els.settingsBackdrop.classList.remove('hidden');
}

function closeSettingsSheet() {
  els.settingsBackdrop.classList.add('hidden');
}

function handleExportJson() {
  const json = wordStorage.exportJson();
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const today = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `wordlist-backup-${today}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Exported JSON backup');
}

async function handleImportJson(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const { addedCount } = wordStorage.importJson(text);
    renderList();
    showToast(`Imported ${addedCount} new word${addedCount === 1 ? '' : 's'}`);
  } catch (err) {
    showToast(`Import failed: ${err.message}`, 3500);
  } finally {
    event.target.value = '';
  }
}

/* Event Wiring */
els.addForm.addEventListener('submit', handleAddWord);

els.tabDate.addEventListener('click', () => {
  state.viewMode = 'date';
  renderList();
});

els.tabAlpha.addEventListener('click', () => {
  state.viewMode = 'alpha';
  renderList();
});

els.sortDirBtn.addEventListener('click', () => {
  if (state.viewMode === 'date') {
    state.dateDir = state.dateDir === 'desc' ? 'asc' : 'desc';
  } else {
    state.alphaDir = state.alphaDir === 'asc' ? 'desc' : 'asc';
  }
  renderList();
});

els.searchInput.addEventListener('input', (e) => {
  state.searchQuery = e.target.value;
  renderList();
});

els.wordList.addEventListener('click', (e) => {
  const card = e.target.closest('.word-card');
  if (card?.dataset.wordId) {
    openDetailSheet(card.dataset.wordId);
  }
});

els.alphaRail.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-jump-key]');
  if (!btn) return;
  const target = document.getElementById(`group-${btn.dataset.jumpKey}`);
  if (target) {
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
});

// Detail Sheet events
els.detailCloseBtn.addEventListener('click', closeDetailSheet);
els.detailBackdrop.addEventListener('click', (e) => {
  if (e.target === els.detailBackdrop) closeDetailSheet();
});
els.detailAudioBtn.addEventListener('click', () => {
  const url = els.detailAudioBtn.dataset.audioUrl;
  if (!url) return;
  const audio = new Audio(url);
  audio.play().catch(() => showToast('Could not play audio'));
});
els.detailRelookupBtn.addEventListener('click', handleRelookup);
els.detailEditBtn.addEventListener('click', openEditMode);
els.detailDeleteBtn.addEventListener('click', handleDeleteWord);
els.editCancelBtn.addEventListener('click', () => {
  els.detailEditForm.classList.add('hidden');
  els.detailReadView.classList.remove('hidden');
});
els.detailEditForm.addEventListener('submit', handleSaveEdit);

// Settings Sheet events
els.settingsBtn.addEventListener('click', openSettingsSheet);
els.settingsCloseBtn.addEventListener('click', closeSettingsSheet);
els.settingsBackdrop.addEventListener('click', (e) => {
  if (e.target === els.settingsBackdrop) closeSettingsSheet();
});
els.providerSelect.addEventListener('change', (e) => {
  dictionaryService.setActiveProvider(e.target.value);
  renderSettings();
  showToast('Dictionary provider switched');
});
els.saveEndpointBtn.addEventListener('click', () => {
  saveCustomEndpointUrl(els.customEndpointInput.value);
  showToast('Custom endpoint saved');
});
els.exportBtn.addEventListener('click', handleExportJson);
els.importFileInput.addEventListener('change', handleImportJson);

// Register Service Worker for offline PWA support
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Non-fatal in non-HTTPS/dev contexts
    });
  });
}

// Initial render
renderList();
