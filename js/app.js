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
import { syncService, googleDriveProvider } from './sync/index.js';
import { APP_VERSION, VERSION_LOG } from './version.js';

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
  detailCommentSection: document.getElementById('detail-comment-section'),
  detailCommentToggleBtn: document.getElementById('detail-comment-toggle-btn'),
  detailCommentText: document.getElementById('detail-comment-text'),
  detailCommentForm: document.getElementById('detail-comment-form'),
  detailCommentInput: document.getElementById('detail-comment-input'),
  detailCommentCancelBtn: document.getElementById('detail-comment-cancel-btn'),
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
  syncHeaderBtn: document.getElementById('sync-header-btn'),
  settingsBtn: document.getElementById('settings-btn'),
  settingsBackdrop: document.getElementById('settings-backdrop'),
  settingsCloseBtn: document.getElementById('settings-close-btn'),
  syncStatusPill: document.getElementById('sync-status-pill'),
  syncLastTime: document.getElementById('sync-last-time'),
  syncAccountText: document.getElementById('sync-account-text'),
  syncErrorText: document.getElementById('sync-error-text'),
  googleSigninBtn: document.getElementById('google-signin-btn'),
  syncNowBtn: document.getElementById('sync-now-btn'),
  googleSignoutBtn: document.getElementById('google-signout-btn'),
  googleSetupDetails: document.getElementById('google-setup-details'),
  googleClientIdInput: document.getElementById('google-client-id-input'),
  saveGoogleClientIdBtn: document.getElementById('save-google-client-id-btn'),
  providerSelect: document.getElementById('provider-select'),
  providerDesc: document.getElementById('provider-desc'),
  customEndpointWrap: document.getElementById('custom-endpoint-wrap'),
  customEndpointInput: document.getElementById('custom-endpoint-input'),
  saveEndpointBtn: document.getElementById('save-endpoint-btn'),
  exportBtn: document.getElementById('export-btn'),
  importFileInput: document.getElementById('import-file-input'),
  appVersionBadge: document.getElementById('app-version-badge'),
  versionLogList: document.getElementById('version-log-list'),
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

let activeAudio = null;
let activeUtterance = null;
let speakingResetTimer = null;
let cachedEnglishVoice = null;

function pickEnglishVoice() {
  if (!('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (!voices.length) return null;
  // Prefer local en-US voice (e.g. Samantha on iOS), then any en-US, then any English voice
  return (
    voices.find((v) => v.lang === 'en-US' && v.localService) ||
    voices.find((v) => v.lang === 'en-US') ||
    voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('en') && v.localService) ||
    voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('en')) ||
    null
  );
}

if ('speechSynthesis' in window) {
  cachedEnglishVoice = pickEnglishVoice();
  if (typeof window.speechSynthesis.addEventListener === 'function') {
    window.speechSynthesis.addEventListener('voiceschanged', () => {
      cachedEnglishVoice = pickEnglishVoice();
    });
  }
}

function normalizeAudioUrl(url) {
  const trimmed = String(url || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  return trimmed;
}

/**
 * Pronounce a word reliably on iOS Safari and desktop browsers.
 *
 * Uses Web Speech API synchronously inside the user tap gesture so iOS Safari
 * never blocks playback due to async gesture expiration or unconditional
 * `speechSynthesis.cancel()` bugs. Falls back to dictionary audio if
 * SpeechSynthesis is unavailable.
 */
function pronounceWord(entry, triggerBtn = null) {
  if (!entry?.word) return;

  const setSpeaking = (speaking) => {
    clearTimeout(speakingResetTimer);
    if (triggerBtn) triggerBtn.classList.toggle('speaking', speaking);
    if (speaking) {
      // Safety reset in case iOS Safari omits the onend callback
      speakingResetTimer = setTimeout(() => {
        if (triggerBtn) triggerBtn.classList.remove('speaking');
      }, 4000);
    }
  };

  if (activeAudio) {
    activeAudio.pause();
    activeAudio = null;
  }

  const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
  if (synth && typeof SpeechSynthesisUtterance !== 'undefined') {
    const startUtterance = () => {
      const utterance = new SpeechSynthesisUtterance(entry.word);
      utterance.lang = 'en-US';
      utterance.volume = 1;
      utterance.rate = 0.95;
      utterance.pitch = 1;

      const voice = cachedEnglishVoice || pickEnglishVoice();
      if (voice) {
        cachedEnglishVoice = voice;
        utterance.voice = voice;
      }

      // Hold a strong reference so iOS WebKit does not GC the utterance mid-speech
      activeUtterance = utterance;
      utterance.onstart = () => setSpeaking(true);
      utterance.onend = () => {
        if (activeUtterance === utterance) activeUtterance = null;
        setSpeaking(false);
      };
      utterance.onerror = () => {
        if (activeUtterance === utterance) activeUtterance = null;
        setSpeaking(false);
      };

      setSpeaking(true);
      synth.speak(utterance);
    };

    // Important iOS Safari fix: calling synth.cancel() when idle causes Safari to
    // silently drop the immediately following synth.speak() call.
    if (synth.speaking || synth.pending) {
      synth.cancel();
      setTimeout(startUtterance, 60);
    } else {
      startUtterance();
    }
    return;
  }

  // Fallback for browsers without SpeechSynthesis
  const audioUrl = normalizeAudioUrl(entry.audioUrl);
  if (audioUrl) {
    const audio = new Audio(audioUrl);
    audio.playsInline = true;
    activeAudio = audio;
    setSpeaking(true);
    audio.onended = () => {
      if (activeAudio === audio) activeAudio = null;
      setSpeaking(false);
    };
    audio.onerror = () => {
      if (activeAudio === audio) activeAudio = null;
      setSpeaking(false);
      showToast('Could not play pronunciation audio');
    };
    audio.play().catch(() => {
      if (activeAudio === audio) activeAudio = null;
      setSpeaking(false);
      showToast('Could not play pronunciation audio');
    });
  } else {
    showToast('Pronunciation is not supported in this browser');
  }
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
          const timeText =
            state.viewMode === 'date'
              ? formatTimeOnly(w.createdAt)
              : formatFullDateTime(w.createdAt);

          const commentLine =
            w.notes && w.notes.trim()
              ? `<div class="word-comment-preview">💬 ${escapeHtml(w.notes.trim())}</div>`
              : '';

          return `
            <div class="word-card" role="button" tabindex="0" data-word-id="${escapeHtml(w.id)}">
              <div class="word-card-top">
                <div class="word-title-wrap">
                  <span class="word-text">${escapeHtml(w.word)}</span>
                  ${w.phonetic ? `<span class="phonetic">${escapeHtml(w.phonetic)}</span>` : ''}
                </div>
                <div class="word-card-right">
                  <span class="word-time">${escapeHtml(timeText)}</span>
                  <button
                    type="button"
                    class="card-speak-btn"
                    data-speak-id="${escapeHtml(w.id)}"
                    aria-label="Pronounce ${escapeHtml(w.word)}"
                    title="Pronounce"
                  >
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
                      <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
                      <path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
                    </svg>
                  </button>
                </div>
              </div>
              ${commentLine}
            </div>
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
    syncService.schedulePush();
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
    syncService.schedulePush();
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

  els.detailAudioBtn.dataset.wordId = entry.id;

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

  // Customized Comment section (always visible for quick commenting)
  const hasComment = Boolean(entry.notes && entry.notes.trim());
  els.detailCommentText.textContent = hasComment
    ? entry.notes.trim()
    : 'No comment yet. Tap Add Comment to write your own note.';
  els.detailCommentText.classList.toggle('empty', !hasComment);
  els.detailCommentText.classList.remove('hidden');
  els.detailCommentToggleBtn.textContent = hasComment ? 'Edit Comment' : 'Add Comment';
  els.detailCommentToggleBtn.classList.remove('hidden');
  els.detailCommentForm.classList.add('hidden');
  els.detailCommentInput.value = entry.notes || '';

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
  syncService.schedulePush();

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
    syncService.schedulePush();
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
  if (!window.confirm(`Delete "${entry.word}" from WordLog?`)) return;

  wordStorage.remove(entry.id);
  syncService.schedulePush();
  closeDetailSheet();
  renderList();
  showToast(`Deleted "${entry.word}"`);
}

/* Cloud Sync UI */
function renderSyncStatus(status = syncService.getStatus()) {
  els.syncHeaderBtn.classList.toggle('connected', status.signedIn);
  els.syncHeaderBtn.classList.toggle('syncing', status.syncing);
  els.syncHeaderBtn.classList.toggle('error', Boolean(status.lastError) && !status.syncing);

  if (status.syncing) {
    els.syncStatusPill.textContent = 'Syncing…';
    els.syncStatusPill.classList.add('connected');
  } else if (status.signedIn) {
    els.syncStatusPill.textContent = 'Connected';
    els.syncStatusPill.classList.add('connected');
  } else if (status.configured) {
    els.syncStatusPill.textContent = 'Not signed in';
    els.syncStatusPill.classList.remove('connected');
  } else {
    els.syncStatusPill.textContent = 'Not configured';
    els.syncStatusPill.classList.remove('connected');
  }

  els.syncLastTime.textContent = status.lastSyncedAt
    ? `Last synced ${formatFullDateTime(status.lastSyncedAt)}`
    : '';

  if (status.accountLabel) {
    els.syncAccountText.textContent = status.signedIn
      ? `Signed in as ${status.accountLabel}`
      : `Last account: ${status.accountLabel}`;
    els.syncAccountText.classList.remove('hidden');
    els.syncHeaderBtn.title = status.signedIn
      ? `Google Drive Sync (${status.accountLabel})`
      : `Google Drive Sync (last: ${status.accountLabel})`;
  } else {
    els.syncAccountText.textContent = '';
    els.syncAccountText.classList.add('hidden');
    els.syncHeaderBtn.title = 'Google Drive Sync';
  }

  if (status.lastError) {
    els.syncErrorText.textContent = status.lastError;
    els.syncErrorText.classList.remove('hidden');
  } else {
    els.syncErrorText.textContent = '';
    els.syncErrorText.classList.add('hidden');
  }

  els.googleSigninBtn.classList.toggle('hidden', status.signedIn);
  els.googleSigninBtn.disabled = !status.configured || status.syncing;
  els.syncNowBtn.classList.toggle('hidden', !status.signedIn);
  els.syncNowBtn.disabled = status.syncing;
  els.syncNowBtn.textContent = status.syncing ? 'Syncing…' : 'Sync Now';
  els.googleSignoutBtn.classList.toggle('hidden', !status.signedIn);
  els.googleSignoutBtn.disabled = status.syncing;
}

async function handleGoogleSignInAndSync() {
  if (!googleDriveProvider.isConfigured()) {
    openSettingsSheet();
    els.googleSetupDetails.open = true;
    showToast('Enter your Google OAuth Client ID first');
    return;
  }
  try {
    const res = await syncService.signInAndSync();
    renderList();
    if (res) {
      showToast(`Synced ${res.totalActive} word${res.totalActive === 1 ? '' : 's'} with Google Drive`);
    }
  } catch (err) {
    showToast(err.message || 'Google Drive sync failed', 3500);
  }
}

async function handleManualSync() {
  try {
    const res = await syncService.syncNow();
    renderList();
    if (res) {
      showToast(`Synced ${res.totalActive} word${res.totalActive === 1 ? '' : 's'} with Google Drive`);
    }
  } catch (err) {
    showToast(err.message || 'Sync failed', 3500);
  }
}

async function handleGoogleSignOut() {
  await syncService.signOut();
  showToast('Signed out of Google Drive');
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

  els.googleClientIdInput.value = googleDriveProvider.getClientId();
  els.googleSetupDetails.open = !googleDriveProvider.isConfigured();
  renderSyncStatus();
  renderVersionLog();
}

function renderVersionLog() {
  els.appVersionBadge.textContent = `v${APP_VERSION}`;
  els.versionLogList.innerHTML = VERSION_LOG.map(
    (entry) => `
      <div class="version-entry">
        <div class="version-entry-header">
          <span class="version-entry-tag">v${escapeHtml(entry.version)}</span>
          <span class="version-entry-date">${escapeHtml(entry.date)}</span>
        </div>
        <ul>
          ${entry.changes.map((c) => `<li>${escapeHtml(c)}</li>`).join('')}
        </ul>
      </div>
    `
  ).join('');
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
  a.download = `wordlog-backup-${today}.json`;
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
    syncService.schedulePush();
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
  const speakBtn = e.target.closest('.card-speak-btn');
  if (speakBtn?.dataset.speakId) {
    e.stopPropagation();
    const entry = wordStorage.findById(speakBtn.dataset.speakId);
    if (entry) pronounceWord(entry, speakBtn);
    return;
  }
  const card = e.target.closest('.word-card');
  if (card?.dataset.wordId) {
    openDetailSheet(card.dataset.wordId);
  }
});

els.wordList.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  if (e.target.closest('.card-speak-btn')) return;
  const card = e.target.closest('.word-card');
  if (card?.dataset.wordId) {
    e.preventDefault();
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
  const entry = wordStorage.findById(state.activeWordId);
  if (entry) pronounceWord(entry, els.detailAudioBtn);
});

els.detailCommentToggleBtn.addEventListener('click', () => {
  const entry = wordStorage.findById(state.activeWordId);
  if (!entry) return;
  els.detailCommentInput.value = entry.notes || '';
  els.detailCommentText.classList.add('hidden');
  els.detailCommentToggleBtn.classList.add('hidden');
  els.detailCommentForm.classList.remove('hidden');
  els.detailCommentInput.focus();
});

els.detailCommentCancelBtn.addEventListener('click', () => {
  els.detailCommentForm.classList.add('hidden');
  els.detailCommentText.classList.remove('hidden');
  els.detailCommentToggleBtn.classList.remove('hidden');
});

els.detailCommentForm.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!state.activeWordId) return;
  const nextComment = els.detailCommentInput.value.trim();
  wordStorage.update(state.activeWordId, { notes: nextComment });
  syncService.schedulePush();
  renderList();
  openDetailSheet(state.activeWordId);
  showToast(nextComment ? 'Comment saved' : 'Comment cleared');
});
els.detailRelookupBtn.addEventListener('click', handleRelookup);
els.detailEditBtn.addEventListener('click', openEditMode);
els.detailDeleteBtn.addEventListener('click', handleDeleteWord);
els.editCancelBtn.addEventListener('click', () => {
  els.detailEditForm.classList.add('hidden');
  els.detailReadView.classList.remove('hidden');
});
els.detailEditForm.addEventListener('submit', handleSaveEdit);

// Settings & Cloud Sync Sheet events
els.syncHeaderBtn.addEventListener('click', () => {
  const status = syncService.getStatus();
  if (!status.configured) {
    openSettingsSheet();
    els.googleSetupDetails.open = true;
    showToast('Set up Google Client ID to enable cloud sync');
    return;
  }
  if (!status.signedIn) {
    handleGoogleSignInAndSync();
  } else {
    handleManualSync();
  }
});
els.googleSigninBtn.addEventListener('click', handleGoogleSignInAndSync);
els.syncNowBtn.addEventListener('click', handleManualSync);
els.googleSignoutBtn.addEventListener('click', handleGoogleSignOut);
els.saveGoogleClientIdBtn.addEventListener('click', () => {
  googleDriveProvider.setClientId(els.googleClientIdInput.value);
  googleDriveProvider.preload();
  renderSettings();
  showToast(googleDriveProvider.isConfigured() ? 'Google Client ID saved' : 'Google Client ID cleared');
});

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

syncService.subscribe((status) => {
  renderSyncStatus(status);
  if (!status.syncing && status.lastSyncedAt) {
    renderList();
  }
});

// Preload Google Identity Services in the background so iOS Safari allows
// synchronous OAuth popup opening on the very first tap.
googleDriveProvider.preload();

// Initial render
renderSyncStatus();
renderList();

// Auto-sync on startup if a valid session exists (or silent refresh succeeds)
syncService.autoSyncIfPossible();

// Auto-sync when returning to the app or coming back online
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  const status = syncService.getStatus();
  const lastTs = status.lastSyncedAt ? new Date(status.lastSyncedAt).getTime() : 0;
  if (Date.now() - lastTs > 30_000) {
    syncService.autoSyncIfPossible();
  }
});

window.addEventListener('online', () => {
  syncService.autoSyncIfPossible();
});
