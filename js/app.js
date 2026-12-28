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
  getWordStatus,
  getWordCategory,
  isToday,
  isWithinLastDays,
} from './storage.js';
import { syncService, googleDriveProvider } from './sync/index.js';
import { APP_VERSION, VERSION_LOG } from './version.js';

const REVIEW_PREFS_KEY = 'wordlist_review_prefs_v1';

function loadReviewPrefs() {
  try {
    const raw = localStorage.getItem(REVIEW_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const opt1 = String(parsed?.opt1 || '10');
      const opt2 = String(parsed?.opt2 || '20');
      const activeSize = String(parsed?.activeSize || opt1);
      return { opt1, opt2, activeSize };
    }
  } catch {
    // Ignore
  }
  return { opt1: '10', opt2: '20', activeSize: '10' };
}

function saveReviewPrefs(prefs) {
  try {
    localStorage.setItem(REVIEW_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore
  }
}

const initialReviewPrefs = loadReviewPrefs();

// App UI state
const state = {
  activeTab: 'words', // 'words' | 'review'
  wordsSort: 'date',  // 'date' | 'alpha'
  dateDir: 'desc',    // 'desc' (newest) | 'asc' (oldest)
  alphaDir: 'asc',    // 'asc' (A-Z) | 'desc' (Z-A)
  searchQuery: '',
  statusFilter: 'all',    // 'all' | 'unmastered' | 'mastered'
  categoryFilter: 'all',  // 'all' | 'word' | 'other'
  activeWordId: null,
  newWordCommentFlow: false,
  isLookingUp: false,

  // Flashcard Review state
  reviewScope: 'all', // 'all' | 'today' | '7d'
  reviewOpt1: initialReviewPrefs.opt1,
  reviewOpt2: initialReviewPrefs.opt2,
  reviewSize: initialReviewPrefs.activeSize,
  reviewQueue: [],
  reviewIndex: 0,
  reviewStage: 0, // 0 = word only, 1 = comment hint, 2 = full definitions
  reviewMasteredCount: 0,
  reviewLearningCount: 0,
  reviewComplete: false,
};

// DOM references
const els = {
  wordCountBadge: document.getElementById('word-count-badge'),
  addForm: document.getElementById('add-word-form'),
  newWordInput: document.getElementById('new-word-input'),
  addWordBtn: document.getElementById('add-word-btn'),
  wordsControls: document.getElementById('words-controls'),
  tabDate: document.getElementById('tab-date'),
  tabAlpha: document.getElementById('tab-alpha'),
  navWords: document.getElementById('nav-words'),
  navReview: document.getElementById('nav-review'),
  sortDirBtn: document.getElementById('sort-dir-btn'),
  listSearchRow: document.getElementById('list-search-row'),
  searchInput: document.getElementById('search-input'),
  statusFilterAll: document.getElementById('status-filter-all'),
  statusFilterUnmastered: document.getElementById('status-filter-unmastered'),
  statusFilterMastered: document.getElementById('status-filter-mastered'),
  catFilterAll: document.getElementById('cat-filter-all'),
  catFilterWord: document.getElementById('cat-filter-word'),
  catFilterOther: document.getElementById('cat-filter-other'),
  wordList: document.getElementById('word-list'),
  alphaRail: document.getElementById('alpha-rail'),
  emptyState: document.getElementById('empty-state'),
  emptyTitle: document.getElementById('empty-title'),
  emptyDesc: document.getElementById('empty-desc'),
  toast: document.getElementById('toast'),

  // Review View
  reviewView: document.getElementById('review-view'),
  reviewScopeAll: document.getElementById('review-scope-all'),
  reviewScopeToday: document.getElementById('review-scope-today'),
  reviewScope7d: document.getElementById('review-scope-7d'),
  scopeCountAll: document.getElementById('scope-count-all'),
  scopeCountToday: document.getElementById('scope-count-today'),
  scopeCount7d: document.getElementById('scope-count-7d'),
  reviewSizePills: document.getElementById('review-size-pills'),
  reviewProgressWrap: document.getElementById('review-progress-wrap'),
  reviewProgressText: document.getElementById('review-progress-text'),
  reviewPoolHint: document.getElementById('review-pool-hint'),
  reviewProgressBar: document.getElementById('review-progress-bar'),
  reviewCardStage: document.getElementById('review-card-stage'),
  flashcard: document.getElementById('flashcard'),
  flashcardSwipeStamp: document.getElementById('flashcard-swipe-stamp'),
  flashcardStatusTag: document.getElementById('flashcard-status-tag'),
  flashcardWord: document.getElementById('flashcard-word'),
  flashcardPhonetic: document.getElementById('flashcard-phonetic'),
  flashcardSpeakBtn: document.getElementById('flashcard-speak-btn'),
  flashcardStageComment: document.getElementById('flashcard-stage-comment'),
  flashcardBackComment: document.getElementById('flashcard-back-comment'),
  flashcardStageDefs: document.getElementById('flashcard-stage-defs'),
  flashcardBackZh: document.getElementById('flashcard-back-zh'),
  flashcardBackZhDefs: document.getElementById('flashcard-back-zh-defs'),
  flashcardBackEnDefs: document.getElementById('flashcard-back-en-defs'),
  flashcardExamples: document.getElementById('flashcard-examples'),
  flashcardExamplesSummary: document.getElementById('flashcard-examples-summary'),
  flashcardExamplesList: document.getElementById('flashcard-examples-list'),
  flashcardTapHint: document.getElementById('flashcard-tap-hint'),
  reviewLearningBtn: document.getElementById('review-learning-btn'),
  reviewMasteredBtn: document.getElementById('review-mastered-btn'),
  reviewComplete: document.getElementById('review-complete'),
  reviewSummaryText: document.getElementById('review-summary-text'),
  reviewNextRoundBtn: document.getElementById('review-next-round-btn'),
  reviewEmpty: document.getElementById('review-empty'),
  reviewEmptyTitle: document.getElementById('review-empty-title'),
  reviewEmptyDesc: document.getElementById('review-empty-desc'),

  // Detail Sheet
  detailBackdrop: document.getElementById('detail-backdrop'),
  detailWordTitle: document.getElementById('detail-word-title'),
  detailPhonetic: document.getElementById('detail-phonetic'),
  detailAudioBtn: document.getElementById('detail-audio-btn'),
  detailCloseBtn: document.getElementById('detail-close-btn'),
  detailTimestamp: document.getElementById('detail-timestamp'),
  detailCatWord: document.getElementById('detail-cat-word'),
  detailCatOther: document.getElementById('detail-cat-other'),
  detailMasteredBtn: document.getElementById('detail-mastered-btn'),
  detailReadView: document.getElementById('detail-read-view'),
  detailZhMain: document.getElementById('detail-zh-main'),
  detailZhDefs: document.getElementById('detail-zh-defs'),
  detailZhSource: document.getElementById('detail-zh-source'),
  detailEnDefs: document.getElementById('detail-en-defs'),
  detailEnSource: document.getElementById('detail-en-source'),
  detailCommentSection: document.getElementById('detail-comment-section'),
  detailCommentSaveBtn: document.getElementById('detail-comment-save-btn'),
  detailCommentInput: document.getElementById('detail-comment-input'),
  detailRelookupBtn: document.getElementById('detail-relookup-btn'),
  detailDoneBtn: document.getElementById('detail-done-btn'),
  detailDeleteBtn: document.getElementById('detail-delete-btn'),

  // Settings Sheet
  syncHeaderBtn: document.getElementById('sync-header-btn'),
  syncCloudIcon: document.getElementById('sync-cloud-icon'),
  syncCloudOffIcon: document.getElementById('sync-cloud-off-icon'),
  syncHeaderLabel: document.getElementById('sync-header-label'),
  settingsBtn: document.getElementById('settings-btn'),
  settingsBackdrop: document.getElementById('settings-backdrop'),
  settingsCloseBtn: document.getElementById('settings-close-btn'),
  syncStatusPill: document.getElementById('sync-status-pill'),
  syncLastTime: document.getElementById('sync-last-time'),
  syncErrorText: document.getElementById('sync-error-text'),
  googleSigninBtn: document.getElementById('google-signin-btn'),
  syncNowBtn: document.getElementById('sync-now-btn'),
  googleSignoutBtn: document.getElementById('google-signout-btn'),
  googleSetupDetails: document.getElementById('google-setup-details'),
  googleClientIdInput: document.getElementById('google-client-id-input'),
  saveGoogleClientIdBtn: document.getElementById('save-google-client-id-btn'),
  reviewOpt1: document.getElementById('review-opt-1'),
  reviewOpt2: document.getElementById('review-opt-2'),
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
  const isReview = state.activeTab === 'review';
  const isDate = state.wordsSort === 'date';
  const isAlpha = state.wordsSort === 'alpha';

  els.navWords.classList.toggle('active', !isReview);
  els.navWords.setAttribute('aria-selected', String(!isReview));
  els.navReview.classList.toggle('active', isReview);
  els.navReview.setAttribute('aria-selected', String(isReview));

  els.wordsControls.classList.toggle('hidden', isReview);

  els.tabDate.classList.toggle('active', isDate);
  els.tabDate.setAttribute('aria-selected', String(isDate));
  els.tabAlpha.classList.toggle('active', isAlpha);
  els.tabAlpha.setAttribute('aria-selected', String(isAlpha));

  if (isDate) {
    els.sortDirBtn.textContent = state.dateDir === 'desc' ? 'Newest' : 'Oldest';
  } else {
    els.sortDirBtn.textContent = state.alphaDir === 'asc' ? 'A → Z' : 'Z → A';
  }
}

function filterWords(words, query) {
  let list = words;
  if (state.statusFilter === 'mastered') {
    list = list.filter((w) => w.mastered);
  } else if (state.statusFilter === 'unmastered') {
    list = list.filter((w) => !w.mastered);
  }
  if (state.categoryFilter !== 'all') {
    list = list.filter((w) => getWordCategory(w) === state.categoryFilter);
  }
  const q = query.trim().toLowerCase();
  if (!q) return list;
  return list.filter((w) => {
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
  updateSortControls();

  if (state.activeTab === 'review') {
    els.wordList.classList.add('hidden');
    els.emptyState.classList.add('hidden');
    els.alphaRail.classList.add('hidden');
    els.reviewView.classList.remove('hidden');
    renderReviewView();
    return;
  }

  els.reviewView.classList.add('hidden');
  els.wordList.classList.remove('hidden');

  const masteredCount = allWords.filter((w) => w.mastered).length;
  const unmasteredCount = allWords.length - masteredCount;
  els.statusFilterAll.textContent = `All (${allWords.length})`;
  els.statusFilterUnmastered.textContent = `Learning (${unmasteredCount})`;
  els.statusFilterMastered.textContent = `✓ Mastered (${masteredCount})`;

  els.statusFilterAll.classList.toggle('active', state.statusFilter === 'all');
  els.statusFilterUnmastered.classList.toggle('active', state.statusFilter === 'unmastered');
  els.statusFilterMastered.classList.toggle('active', state.statusFilter === 'mastered');

  els.catFilterAll.classList.toggle('active', state.categoryFilter === 'all');
  els.catFilterWord.classList.toggle('active', state.categoryFilter === 'word');
  els.catFilterOther.classList.toggle('active', state.categoryFilter === 'other');

  const filtered = filterWords(allWords, state.searchQuery);

  if (filtered.length === 0) {
    els.wordList.innerHTML = '';
    els.alphaRail.classList.add('hidden');
    els.wordList.classList.remove('with-rail');
    els.emptyState.classList.remove('hidden');

    if (allWords.length > 0 && state.searchQuery.trim()) {
      els.emptyTitle.textContent = 'No matching words';
      els.emptyDesc.textContent = `No saved words match "${state.searchQuery.trim()}".`;
    } else if (allWords.length > 0 && state.statusFilter === 'mastered') {
      els.emptyTitle.textContent = 'No mastered words yet';
      els.emptyDesc.textContent = 'Mark words as ✓ Mastered in Review or Word Detail to see them here.';
    } else if (allWords.length > 0 && state.statusFilter === 'unmastered') {
      els.emptyTitle.textContent = 'All words mastered!';
      els.emptyDesc.textContent = 'Switch to "All" or "✓ Mastered" to view your mastered words.';
    } else if (allWords.length > 0 && state.categoryFilter !== 'all') {
      els.emptyTitle.textContent = state.categoryFilter === 'other' ? 'No items in Others' : 'No items in Words';
      els.emptyDesc.textContent = 'Switch category filter to "All" to see everything.';
    } else {
      els.emptyTitle.textContent = 'No words yet';
      els.emptyDesc.textContent =
        'Add an English word above to look up its English and Chinese explanations and save it with a timestamp.';
    }
    return;
  }

  els.emptyState.classList.add('hidden');

  const groups =
    state.wordsSort === 'date'
      ? groupByDate(filtered, state.dateDir)
      : groupByAlphabet(filtered, state.alphaDir);

  const html = groups
    .map((group) => {
      const itemsHtml = group.items
        .map((w) => {
          const timeText =
            state.wordsSort === 'date'
              ? formatTimeOnly(w.createdAt)
              : formatFullDateTime(w.createdAt);

          const commentLine =
            w.notes && w.notes.trim()
              ? `<div class="word-comment-preview"><span class="word-comment-icon" aria-hidden="true">💬</span><span class="word-comment-text">${escapeHtml(w.notes.trim())}</span></div>`
              : '';

          return `
            <div class="word-card" role="button" tabindex="0" data-word-id="${escapeHtml(w.id)}">
              <div class="word-card-top">
                <div class="word-title-wrap">
                  <span class="word-text">${escapeHtml(w.word)}</span>
                  ${w.mastered ? '<span class="mastered-badge" title="Mastered" aria-label="Mastered">✓</span>' : ''}
                  ${getWordCategory(w) === 'other' ? '<span class="cat-badge">Other</span>' : ''}
                  ${w.phonetic ? `<span class="phonetic">${escapeHtml(w.phonetic)}</span>` : ''}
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
                <span class="word-time">${escapeHtml(timeText)}</span>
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
  if (state.wordsSort === 'alpha' && groups.length > 1) {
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

/* Flashcard Review Mode */
function getConfiguredReviewSizes() {
  const opts = [state.reviewOpt1];
  if (state.reviewOpt2 && state.reviewOpt2 !== state.reviewOpt1) {
    opts.push(state.reviewOpt2);
  }
  return opts;
}

function formatReviewSizeLabel(val) {
  return val === 'all' ? 'All' : String(val);
}

function getReviewPool(scope = state.reviewScope) {
  const unmastered = wordStorage.getAll().filter((w) => !w.mastered);
  if (scope === 'today') {
    return unmastered.filter((w) => isToday(w.createdAt));
  }
  if (scope === '7d') {
    return unmastered.filter((w) => isWithinLastDays(w.createdAt, 7));
  }
  return unmastered;
}

function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function startReviewRound() {
  const sizes = getConfiguredReviewSizes();
  if (!sizes.includes(state.reviewSize)) {
    state.reviewSize = sizes[0];
  }

  const pool = getReviewPool(state.reviewScope);
  const shuffled = shuffleArray(pool);
  const limit = state.reviewSize === 'all' ? shuffled.length : Number(state.reviewSize) || 10;

  state.reviewQueue = shuffled.slice(0, limit).map((w) => w.id);
  state.reviewIndex = 0;
  state.reviewStage = 0;
  state.reviewMasteredCount = 0;
  state.reviewLearningCount = 0;
  state.reviewComplete = false;
}

function renderReviewView() {
  // Update scope counts (unmastered only)
  const allPool = getReviewPool('all');
  const todayPool = getReviewPool('today');
  const d7Pool = getReviewPool('7d');

  els.scopeCountAll.textContent = String(allPool.length);
  els.scopeCountToday.textContent = String(todayPool.length);
  els.scopeCount7d.textContent = String(d7Pool.length);

  els.reviewScopeAll.classList.toggle('active', state.reviewScope === 'all');
  els.reviewScopeToday.classList.toggle('active', state.reviewScope === 'today');
  els.reviewScope7d.classList.toggle('active', state.reviewScope === '7d');

  // Render max 2 configured round size pills
  const sizes = getConfiguredReviewSizes();
  if (!sizes.includes(state.reviewSize)) {
    state.reviewSize = sizes[0];
  }
  els.reviewSizePills.innerHTML = sizes
    .map(
      (val) => `
      <button
        type="button"
        class="size-pill ${val === state.reviewSize ? 'active' : ''}"
        data-review-size="${escapeHtml(val)}"
      >${escapeHtml(formatReviewSizeLabel(val))}</button>
    `
    )
    .join('');

  if (state.reviewComplete) {
    els.reviewProgressWrap.classList.add('hidden');
    els.reviewCardStage.classList.add('hidden');
    els.reviewEmpty.classList.add('hidden');
    els.reviewComplete.classList.remove('hidden');

    const total = state.reviewMasteredCount + state.reviewLearningCount;
    const remaining = getReviewPool(state.reviewScope).length;
    els.reviewSummaryText.textContent =
      `Reviewed ${total} word${total === 1 ? '' : 's'} · ${state.reviewMasteredCount} Mastered · ${state.reviewLearningCount} Still Learning` +
      (remaining > 0 ? ` (${remaining} unmastered left)` : ' (All mastered!)');
    els.reviewNextRoundBtn.textContent = remaining > 0 ? 'Next Round' : 'Done';
    els.reviewNextRoundBtn.disabled = remaining === 0;
    return;
  }

  // Filter out any word that may have been deleted mid-round
  const currentId = state.reviewQueue[state.reviewIndex];
  const currentEntry = currentId ? wordStorage.findById(currentId) : null;

  if (!currentEntry) {
    els.reviewProgressWrap.classList.add('hidden');
    els.reviewCardStage.classList.add('hidden');
    els.reviewComplete.classList.add('hidden');
    els.reviewEmpty.classList.remove('hidden');

    const totalWords = wordStorage.getAll().length;
    if (totalWords === 0) {
      els.reviewEmptyTitle.textContent = 'No words to review';
      els.reviewEmptyDesc.textContent = 'Add some English words above first, then come back to review them.';
    } else if (state.reviewScope === 'today') {
      els.reviewEmptyTitle.textContent = 'No unmastered words from today';
      els.reviewEmptyDesc.textContent = 'Switch to 7 Days or All to review earlier words.';
    } else if (state.reviewScope === '7d') {
      els.reviewEmptyTitle.textContent = 'No unmastered words from last 7 days';
      els.reviewEmptyDesc.textContent = 'Switch to All to review older words.';
    } else {
      els.reviewEmptyTitle.textContent = 'All caught up!';
      els.reviewEmptyDesc.textContent = 'Every word in your list is marked Mastered.';
    }
    return;
  }

  els.reviewEmpty.classList.add('hidden');
  els.reviewComplete.classList.add('hidden');
  els.reviewProgressWrap.classList.remove('hidden');
  els.reviewCardStage.classList.remove('hidden');

  const totalInRound = state.reviewQueue.length;
  const currentNum = state.reviewIndex + 1;
  const pct = Math.round((currentNum / totalInRound) * 100);
  els.reviewProgressText.textContent = `${currentNum} / ${totalInRound}`;
  els.reviewPoolHint.textContent = `${getReviewPool(state.reviewScope).length} unmastered in range`;
  els.reviewProgressBar.style.width = `${pct}%`;

  const status = getWordStatus(currentEntry);
  els.flashcardStatusTag.textContent =
    status === 'learning'
      ? `Learning · Reviewed ${currentEntry.reviewCount}×`
      : 'New';

  // Word header (always visible)
  els.flashcardWord.textContent = currentEntry.word;
  els.flashcardPhonetic.textContent = currentEntry.phonetic || '';

  // Stage 1: Comment hint
  const hasComment = Boolean(currentEntry.notes && currentEntry.notes.trim());
  els.flashcardBackComment.textContent = hasComment ? currentEntry.notes.trim() : '';
  els.flashcardStageComment.classList.toggle('hidden', !hasComment || state.reviewStage < 1);

  // Stage 2: Full Chinese + English + Collapsed Examples
  els.flashcardBackZh.textContent = currentEntry.chineseTranslation || '暂无中文释义';
  els.flashcardBackZhDefs.innerHTML = (currentEntry.chineseDefinitions || [])
    .map((d) => `<li>${escapeHtml(d)}</li>`)
    .join('');

  if (currentEntry.englishDefinitions && currentEntry.englishDefinitions.length > 0) {
    els.flashcardBackEnDefs.innerHTML = currentEntry.englishDefinitions
      .slice(0, 3)
      .map(
        (d) => `
        <li>
          ${d.partOfSpeech ? `<span class="pos-tag">${escapeHtml(d.partOfSpeech)}</span>` : ''}
          <span>${escapeHtml(d.definition)}</span>
        </li>
      `
      )
      .join('');
  } else {
    els.flashcardBackEnDefs.innerHTML = '<li>No English explanation yet.</li>';
  }

  // Collapsed examples toggle (#5)
  const examples = (currentEntry.englishDefinitions || [])
    .map((d) => (d.example || '').trim())
    .filter(Boolean);
  if (examples.length > 0) {
    els.flashcardExamples.classList.remove('hidden');
    els.flashcardExamplesSummary.textContent = `Examples (${examples.length})`;
    els.flashcardExamplesList.innerHTML = examples
      .map((ex) => `<li>“${escapeHtml(ex)}”</li>`)
      .join('');
  } else {
    els.flashcardExamples.classList.add('hidden');
    els.flashcardExamples.open = false;
  }

  els.flashcardStageDefs.classList.toggle('hidden', state.reviewStage < 2);

  if (state.reviewStage === 0) {
    els.flashcardTapHint.textContent = hasComment
      ? 'Tap once for Comment hint'
      : 'Tap card to reveal';
    els.flashcardTapHint.classList.remove('hidden');
  } else if (state.reviewStage === 1) {
    els.flashcardTapHint.textContent = 'Tap again for definitions';
    els.flashcardTapHint.classList.remove('hidden');
  } else {
    els.flashcardTapHint.classList.add('hidden');
  }
}

function advanceFlashcardStage() {
  const currentId = state.reviewQueue[state.reviewIndex];
  const currentEntry = currentId ? wordStorage.findById(currentId) : null;
  if (!currentEntry) return;
  const hasComment = Boolean(currentEntry.notes && currentEntry.notes.trim());

  if (state.reviewStage === 0) {
    state.reviewStage = hasComment ? 1 : 2;
  } else if (state.reviewStage === 1) {
    state.reviewStage = 2;
  } else {
    state.reviewStage = 0;
    els.flashcardExamples.open = false;
  }
  renderReviewView();
}

function handleReviewAnswer(mastered) {
  const currentId = state.reviewQueue[state.reviewIndex];
  if (!currentId) return;

  wordStorage.recordReview(currentId, mastered);
  syncService.schedulePush();

  if (mastered) {
    state.reviewMasteredCount += 1;
  } else {
    state.reviewLearningCount += 1;
  }

  state.reviewIndex += 1;
  state.reviewStage = 0;
  els.flashcardExamples.open = false;

  if (state.reviewIndex >= state.reviewQueue.length) {
    state.reviewComplete = true;
  }

  renderReviewView();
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
    openDetailSheet(saved.id, { autoFocusComment: true });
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
    openDetailSheet(saved.id, { autoFocusComment: true });
    console.error(err);
  } finally {
    state.isLookingUp = false;
    els.addWordBtn.disabled = false;
    els.addWordBtn.classList.remove('loading');
  }
}

/* Word Detail & Edit Sheet */
function hasUnsavedComment() {
  if (!state.activeWordId) return false;
  const entry = wordStorage.findById(state.activeWordId);
  if (!entry) return false;
  return els.detailCommentInput.value.trim() !== (entry.notes || '').trim();
}

function updateCommentSaveButton() {
  els.detailCommentSaveBtn.classList.toggle('hidden', !hasUnsavedComment());
}

function saveInlineComment({ showSavedToast = false } = {}) {
  if (!state.activeWordId) return false;
  const entry = wordStorage.findById(state.activeWordId);
  if (!entry) return false;

  const nextComment = els.detailCommentInput.value.trim();
  const prevComment = (entry.notes || '').trim();
  if (nextComment === prevComment) {
    updateCommentSaveButton();
    return false;
  }

  wordStorage.update(state.activeWordId, { notes: nextComment });
  syncService.schedulePush();
  renderList();
  updateCommentSaveButton();
  if (showSavedToast) {
    showToast(nextComment ? 'Comment saved' : 'Comment cleared');
  }
  return true;
}

function openDetailSheet(wordId, { autoFocusComment = false } = {}) {
  const entry = wordStorage.findById(wordId);
  if (!entry) return;

  state.activeWordId = entry.id;
  state.newWordCommentFlow = Boolean(autoFocusComment);
  els.detailWordTitle.textContent = entry.word;
  els.detailPhonetic.textContent = entry.phonetic || '';
  els.detailTimestamp.textContent = `Added ${formatFullDateTime(entry.createdAt)}`;

  const category = getWordCategory(entry);
  els.detailCatWord.classList.toggle('active', category === 'word');
  els.detailCatOther.classList.toggle('active', category === 'other');

  const status = getWordStatus(entry);
  if (status === 'mastered') {
    els.detailMasteredBtn.textContent = '✓ Mastered';
    els.detailMasteredBtn.classList.add('mastered');
    els.detailMasteredBtn.title = 'Tap to unmark as mastered';
  } else if (status === 'learning') {
    els.detailMasteredBtn.textContent = `Learning (${entry.reviewCount}×) · Mark ✓`;
    els.detailMasteredBtn.classList.remove('mastered');
    els.detailMasteredBtn.title = 'Tap to mark as mastered';
  } else {
    els.detailMasteredBtn.textContent = 'New · Mark ✓';
    els.detailMasteredBtn.classList.remove('mastered');
    els.detailMasteredBtn.title = 'Tap to mark as mastered';
  }

  els.detailAudioBtn.dataset.wordId = entry.id;

  // Chinese section
  const zhSourceLabel =
    entry.chineseSource ||
    (entry.provider === 'ecdict-free-dict'
      ? 'ECDICT'
      : entry.provider === 'free-dict-mymemory'
        ? 'MyMemory'
        : entry.provider || '');
  els.detailZhSource.textContent = zhSourceLabel ? `Source: ${zhSourceLabel}` : '';
  els.detailZhMain.textContent = entry.chineseTranslation || '暂无中文释义';
  els.detailZhDefs.innerHTML = (entry.chineseDefinitions || [])
    .map((d) => `<li>${escapeHtml(d)}</li>`)
    .join('');

  // English section
  const enSourceLabel =
    entry.englishSource ||
    (entry.provider === 'ecdict-free-dict' || entry.provider === 'free-dict-mymemory'
      ? 'Free Dictionary'
      : entry.provider || '');
  els.detailEnSource.textContent = enSourceLabel ? `Source: ${enSourceLabel}` : '';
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
    els.detailEnDefs.innerHTML = '<li>No English explanation yet. Tap Refresh to look up.</li>';
  }

  // Customized Comment — directly editable; Enter = newline, Cmd/Ctrl+Enter or Save to save
  els.detailCommentInput.value = entry.notes || '';
  els.detailCommentInput.placeholder = state.newWordCommentFlow
    ? 'Add a comment… (Enter = new line, ⌘/Ctrl+Enter to finish)'
    : 'Tap to add a comment… (Enter = new line, ⌘/Ctrl+Enter to save)';
  updateCommentSaveButton();

  els.detailReadView.classList.remove('hidden');
  els.detailBackdrop.classList.remove('hidden');

  if (autoFocusComment) {
    requestAnimationFrame(() => {
      els.detailCommentInput.focus();
    });
  }
}

function closeDetailSheet({ focusNewWord = false, skipConfirm = false } = {}) {
  if (!skipConfirm && hasUnsavedComment()) {
    const shouldSave = window.confirm('Save changes to your comment?\n\nOK = Save, Cancel = Discard');
    if (shouldSave) {
      saveInlineComment({ showSavedToast: true });
    }
  }
  els.detailBackdrop.classList.add('hidden');
  els.detailCommentSaveBtn.classList.add('hidden');
  state.activeWordId = null;
  state.newWordCommentFlow = false;
  if (focusNewWord) {
    requestAnimationFrame(() => {
      els.newWordInput.focus();
    });
  }
}

async function handleRelookup() {
  const entry = wordStorage.findById(state.activeWordId);
  if (!entry || els.detailRelookupBtn.disabled) return;

  saveInlineComment({ showSavedToast: false });
  els.detailRelookupBtn.disabled = true;
  els.detailRelookupBtn.classList.add('spinning');

  try {
    const result = await dictionaryService.lookup(entry.word);
    wordStorage.update(entry.id, {
      phonetic: result.phonetic || entry.phonetic,
      audioUrl: result.audioUrl || entry.audioUrl,
      englishDefinitions:
        result.englishDefinitions.length > 0 ? result.englishDefinitions : entry.englishDefinitions,
      englishSource: result.englishSource || entry.englishSource,
      chineseTranslation: result.chineseTranslation || entry.chineseTranslation,
      chineseDefinitions:
        result.chineseDefinitions.length > 0 ? result.chineseDefinitions : entry.chineseDefinitions,
      chineseSource: result.chineseSource || entry.chineseSource,
      provider: result.provider,
    });
    syncService.schedulePush();
    renderList();
    openDetailSheet(entry.id);
    showToast(result.warnings?.length ? result.warnings[0] : 'Definition refreshed');
  } catch (err) {
    showToast('Refresh failed');
    console.error(err);
  } finally {
    els.detailRelookupBtn.disabled = false;
    els.detailRelookupBtn.classList.remove('spinning');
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
  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

  els.syncHeaderBtn.classList.remove(
    'state-connected',
    'state-syncing',
    'state-reconnect',
    'state-signed-out',
    'state-offline',
    'state-error'
  );
  els.syncCloudIcon.classList.toggle('hidden', isOffline);
  els.syncCloudOffIcon.classList.toggle('hidden', !isOffline);

  if (isOffline) {
    els.syncHeaderBtn.classList.add('state-offline');
    els.syncHeaderLabel.textContent = 'Offline';
    els.syncStatusPill.textContent = 'Offline';
    els.syncStatusPill.classList.remove('connected');
  } else if (status.syncing) {
    els.syncHeaderBtn.classList.add('state-syncing');
    els.syncHeaderLabel.textContent = 'Syncing…';
    els.syncStatusPill.textContent = status.accountLabel
      ? `Syncing ${status.accountLabel}…`
      : 'Syncing…';
    els.syncStatusPill.classList.add('connected');
  } else if (status.lastError) {
    els.syncHeaderBtn.classList.add('state-error');
    els.syncHeaderLabel.textContent = 'Sync failed';
    els.syncStatusPill.textContent = 'Sync failed';
    els.syncStatusPill.classList.remove('connected');
  } else if (status.signedIn) {
    els.syncHeaderBtn.classList.add('state-connected');
    els.syncHeaderLabel.textContent = status.accountLabel || 'Connected';
    els.syncStatusPill.textContent = status.accountLabel
      ? `Connected to ${status.accountLabel}`
      : 'Connected';
    els.syncStatusPill.classList.add('connected');
  } else if (status.configured && status.accountLabel) {
    els.syncHeaderBtn.classList.add('state-reconnect');
    els.syncHeaderLabel.textContent = 'Reconnect';
    els.syncStatusPill.textContent = `Not signed in · ${status.accountLabel}`;
    els.syncStatusPill.classList.remove('connected');
  } else if (status.configured) {
    els.syncHeaderBtn.classList.add('state-signed-out');
    els.syncHeaderLabel.textContent = 'Sign in to sync';
    els.syncStatusPill.textContent = 'Not signed in';
    els.syncStatusPill.classList.remove('connected');
  } else {
    els.syncHeaderBtn.classList.add('state-signed-out');
    els.syncHeaderLabel.textContent = 'Configure sync';
    els.syncStatusPill.textContent = 'Not configured';
    els.syncStatusPill.classList.remove('connected');
  }

  els.syncLastTime.textContent = status.lastSyncedAt
    ? `Last synced ${formatFullDateTime(status.lastSyncedAt)}`
    : '';

  els.syncHeaderBtn.title = status.accountLabel
    ? status.signedIn
      ? `Connected to ${status.accountLabel}`
      : `Google Drive Sync (${status.accountLabel})`
    : 'Google Drive Sync';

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
  els.reviewOpt1.value = state.reviewOpt1;
  els.reviewOpt2.value = state.reviewOpt2;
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
  state.wordsSort = 'date';
  renderList();
});

els.tabAlpha.addEventListener('click', () => {
  state.wordsSort = 'alpha';
  renderList();
});

els.navWords.addEventListener('click', () => {
  state.activeTab = 'words';
  renderList();
});

els.navReview.addEventListener('click', () => {
  const wasReview = state.activeTab === 'review';
  state.activeTab = 'review';
  if (!wasReview) {
    startReviewRound();
  }
  renderList();
});

for (const btn of [els.statusFilterAll, els.statusFilterUnmastered, els.statusFilterMastered]) {
  btn.addEventListener('click', () => {
    state.statusFilter = btn.dataset.statusFilter;
    renderList();
  });
}

for (const btn of [els.catFilterAll, els.catFilterWord, els.catFilterOther]) {
  btn.addEventListener('click', () => {
    state.categoryFilter = btn.dataset.catFilter;
    renderList();
  });
}

// Review mode event handlers
for (const btn of [els.reviewScopeAll, els.reviewScopeToday, els.reviewScope7d]) {
  btn.addEventListener('click', () => {
    state.reviewScope = btn.dataset.scope;
    startReviewRound();
    renderReviewView();
  });
}

els.reviewSizePills.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-review-size]');
  if (!btn) return;
  state.reviewSize = btn.dataset.reviewSize;
  saveReviewPrefs({
    opt1: state.reviewOpt1,
    opt2: state.reviewOpt2,
    activeSize: state.reviewSize,
  });
  startReviewRound();
  renderReviewView();
});

// Swipe Gesture (Option A: Left = Still Learning, Right = Mastered)
let swipeStartX = 0;
let swipeStartY = 0;
let swipeDx = 0;
let swipeTracking = false;
let swipeHorizontal = false;
let justSwiped = false;

function resetFlashcardSwipeVisuals() {
  els.flashcard.classList.remove('dragging', 'swiping-left', 'swiping-right');
  els.flashcard.style.transform = '';
  els.flashcard.style.opacity = '';
  els.flashcardSwipeStamp.classList.add('hidden');
  els.flashcardSwipeStamp.classList.remove('left', 'right');
}

els.flashcard.addEventListener('pointerdown', (e) => {
  if (e.target.closest('button') || e.target.closest('details')) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  swipeStartX = e.clientX;
  swipeStartY = e.clientY;
  swipeDx = 0;
  swipeTracking = true;
  swipeHorizontal = false;
});

els.flashcard.addEventListener('pointermove', (e) => {
  if (!swipeTracking) return;
  const dx = e.clientX - swipeStartX;
  const dy = e.clientY - swipeStartY;

  if (!swipeHorizontal) {
    if (Math.abs(dx) < 10) return;
    if (Math.abs(dy) > Math.abs(dx)) {
      swipeTracking = false;
      return;
    }
    swipeHorizontal = true;
    els.flashcard.classList.add('dragging');
    try {
      els.flashcard.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture unsupported
    }
  }

  swipeDx = dx;
  const rotate = Math.max(-12, Math.min(12, dx * 0.045));
  els.flashcard.style.transform = `translateX(${dx}px) rotate(${rotate}deg)`;

  if (dx > 24) {
    els.flashcard.classList.add('swiping-right');
    els.flashcard.classList.remove('swiping-left');
    els.flashcardSwipeStamp.textContent = '✓ MASTERED';
    els.flashcardSwipeStamp.className = 'swipe-stamp right';
  } else if (dx < -24) {
    els.flashcard.classList.add('swiping-left');
    els.flashcard.classList.remove('swiping-right');
    els.flashcardSwipeStamp.textContent = 'STILL LEARNING';
    els.flashcardSwipeStamp.className = 'swipe-stamp left';
  } else {
    els.flashcard.classList.remove('swiping-left', 'swiping-right');
    els.flashcardSwipeStamp.classList.add('hidden');
  }
});

const finishFlashcardSwipe = () => {
  if (!swipeTracking) return;
  swipeTracking = false;

  if (!swipeHorizontal) return;
  const dx = swipeDx;
  swipeHorizontal = false;
  justSwiped = true;
  setTimeout(() => {
    justSwiped = false;
  }, 200);

  const SWIPE_THRESHOLD = 85;
  els.flashcard.classList.remove('dragging');

  if (Math.abs(dx) >= SWIPE_THRESHOLD) {
    const isMastered = dx > 0;
    const exitX = isMastered ? 360 : -360;
    els.flashcard.style.transform = `translateX(${exitX}px) rotate(${isMastered ? 12 : -12}deg)`;
    els.flashcard.style.opacity = '0';
    setTimeout(() => {
      resetFlashcardSwipeVisuals();
      handleReviewAnswer(isMastered);
    }, 160);
  } else {
    resetFlashcardSwipeVisuals();
  }
};

els.flashcard.addEventListener('pointerup', finishFlashcardSwipe);
els.flashcard.addEventListener('pointercancel', () => {
  swipeTracking = false;
  swipeHorizontal = false;
  resetFlashcardSwipeVisuals();
});

els.flashcard.addEventListener('click', (e) => {
  if (justSwiped) return;
  if (e.target.closest('button') || e.target.closest('details')) return;
  advanceFlashcardStage();
});

els.flashcard.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  if (e.target.closest('button') || e.target.closest('details')) return;
  e.preventDefault();
  advanceFlashcardStage();
});

els.flashcardSpeakBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  const currentId = state.reviewQueue[state.reviewIndex];
  const entry = currentId ? wordStorage.findById(currentId) : null;
  if (entry) pronounceWord(entry, els.flashcardSpeakBtn);
});

els.reviewLearningBtn.addEventListener('click', () => handleReviewAnswer(false));
els.reviewMasteredBtn.addEventListener('click', () => handleReviewAnswer(true));
els.reviewNextRoundBtn.addEventListener('click', () => {
  startReviewRound();
  renderReviewView();
});

els.sortDirBtn.addEventListener('click', () => {
  if (state.wordsSort === 'date') {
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

for (const btn of [els.detailCatWord, els.detailCatOther]) {
  btn.addEventListener('click', () => {
    const entry = wordStorage.findById(state.activeWordId);
    if (!entry) return;
    const nextCat = btn.dataset.detailCat;
    if (getWordCategory(entry) === nextCat) return;
    wordStorage.setCategory(entry.id, nextCat);
    syncService.schedulePush();
    els.detailCatWord.classList.toggle('active', nextCat === 'word');
    els.detailCatOther.classList.toggle('active', nextCat === 'other');
    renderList();
    showToast(`Category set to ${nextCat === 'other' ? 'Other' : 'Word'}`);
  });
}

els.detailMasteredBtn.addEventListener('click', () => {
  const entry = wordStorage.findById(state.activeWordId);
  if (!entry) return;
  const nextMastered = !entry.mastered;
  wordStorage.setMastered(entry.id, nextMastered);
  syncService.schedulePush();
  renderList();
  openDetailSheet(entry.id);
  showToast(nextMastered ? `Marked "${entry.word}" as Mastered` : `Moved "${entry.word}" back to Learning`);
});

els.detailCommentInput.addEventListener('input', updateCommentSaveButton);

els.detailCommentSaveBtn.addEventListener('click', () => {
  saveInlineComment({ showSavedToast: true });
});

els.detailCommentInput.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || !(e.metaKey || e.ctrlKey) || e.isComposing) return;
  e.preventDefault();
  if (state.newWordCommentFlow) {
    const saved = saveInlineComment({ showSavedToast: false });
    if (saved) showToast('Comment saved');
    closeDetailSheet({ focusNewWord: true, skipConfirm: true });
  } else {
    saveInlineComment({ showSavedToast: true });
    els.detailCommentInput.blur();
  }
});
els.detailRelookupBtn.addEventListener('click', handleRelookup);
els.detailDoneBtn.addEventListener('click', () => closeDetailSheet());
els.detailDeleteBtn.addEventListener('click', handleDeleteWord);

// Settings & Cloud Sync Sheet events
els.syncHeaderBtn.addEventListener('click', () => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    showToast('You are offline — changes are saved locally');
    return;
  }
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

const handleReviewOptChange = () => {
  state.reviewOpt1 = els.reviewOpt1.value;
  state.reviewOpt2 = els.reviewOpt2.value;
  const sizes = getConfiguredReviewSizes();
  if (!sizes.includes(state.reviewSize)) {
    state.reviewSize = sizes[0];
  }
  saveReviewPrefs({
    opt1: state.reviewOpt1,
    opt2: state.reviewOpt2,
    activeSize: state.reviewSize,
  });
  if (state.activeTab === 'review') {
    startReviewRound();
    renderReviewView();
  }
  showToast('Review round options saved');
};
els.reviewOpt1.addEventListener('change', handleReviewOptChange);
els.reviewOpt2.addEventListener('change', handleReviewOptChange);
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
  renderSyncStatus();
  syncService.autoSyncIfPossible();
});

window.addEventListener('offline', () => {
  renderSyncStatus();
});

// Gentle periodic background sync every 2 minutes while tab stays open & signed in
setInterval(() => {
  if (document.visibilityState !== 'visible') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  const status = syncService.getStatus();
  if (status.signedIn && !status.syncing) {
    syncService.syncNow().catch(() => {});
  }
}, 120_000);
