export const APP_VERSION = '1.9.0';

export const VERSION_LOG = [
  {
    version: '1.9.0',
    date: '2026-12-28',
    changes: [
      'Upgraded Flashcard Review with Learning / Mix / ✓ Mastered modes, All / Words / Others category filter, smart weighted spaced-repetition sampling (with customizable weights in Settings), and inline comment editing right on the flashcard.',
      'Simplified the Words tab sticky header from 4 rows to 2 rows by consolidating Sort, Status, and Category into a single Filter panel with removable active chips, and removed the "Other" badge from main list cards.',
      'Redesigned Word Detail layout: auto-expanding full-height Comment box (no internal scroll), Word | Other toggle on the right of the phonetic row, inline spelling correction with auto re-lookup & sync-safe tombstone, and timestamp/Mastered toggle moved to the bottom.',
      'Added Batch Add Words (icon button + multi-line paste auto-trigger) with 3-way concurrent lookup, smart deduplication, and progress bar.',
      'Upgraded JSON import to timestamp-based smart merge and added CSV export (Word, Phonetic, Comment, Status, Added At) with UTF-8 BOM.',
    ],
  },
  {
    version: '1.8.3',
    date: '2026-12-28',
    changes: [
      'Fixed sticky positioning on the Words tab so the New Word input, sort, search, and filters stay pinned at the top while scrolling (with the WordLog title row scrolling away to save vertical space on mobile).',
    ],
  },
  {
    version: '1.8.2',
    date: '2026-12-28',
    changes: [
      'Removed the 💬 speech bubble icon from Word List comment previews for a cleaner look.',
    ],
  },
  {
    version: '1.8.1',
    date: '2026-12-28',
    changes: [
      'Preserved line breaks in Word List comment previews, expanded multi-line comments in full, and aligned wrapped lines neatly beside the 💬 icon.',
    ],
  },
  {
    version: '1.8.0',
    date: '2026-12-27',
    changes: [
      'Upgraded Review flashcard to 2-stage progressive reveal (Tap 1: Comment hint -> Tap 2: full Chinese/English definitions; skips straight to definitions when no comment).',
      'Added collapsed Examples toggle on Review cards and Option A swipe gestures (Swipe left = Still Learning, Swipe right = Mastered).',
      'Added All / Learning / ✓ Mastered status filter and All / Words / Others category filter on the main list, plus Word | Other toggle in Word Detail.',
      'Enabled multi-line comments with Enter = newline and Cmd/Ctrl + Enter (or Save button) to save.',
    ],
  },
  {
    version: '1.7.2',
    date: '2026-12-16',
    changes: [
      'Replaced silent blur auto-save with an unsaved-comment confirmation prompt on close (plus an inline Save button when modified) to prevent accidental edits.',
      'Added periodic background sync every 2 minutes while signed in and active.',
    ],
  },
  {
    version: '1.7.1',
    date: '2026-12-15',
    changes: [
      'Removed the separate Edit form in Word Detail (comments remain directly editable inline).',
      'Added a circular Refresh icon button in the top-right corner of Word Detail to re-lookup definitions with the active dictionary.',
      'Displayed individual Source labels (e.g. ECDICT, Free Dictionary, MyMemory) on both Chinese and English explanation sections.',
    ],
  },
  {
    version: '1.7.0',
    date: '2026-12-15',
    changes: [
      'Upgraded default Chinese dictionary to static A-Z sharded ECDICT (55,180+ common words, dictionary-grade Chinese definitions, offline-capable, with MyMemory fallback for rare words).',
      'Added offline English fallback definitions from ECDICT when Free Dictionary API is unavailable.',
      'Replaced Re-lookup with a Done button in the Word Detail sheet.',
    ],
  },
  {
    version: '1.6.1',
    date: '2026-12-15',
    changes: [
      'Moved the pronounce button right next to the phonetic on word cards, and unified the same speaker icon across Detail and Review screens.',
      'Matched the first Chinese definition line style to the rest of the Chinese explanations.',
      'Made the Comment box directly editable on click/tap without Add/Edit buttons; adding a new word auto-focuses Comment, and pressing Enter saves, closes the sheet, and focuses the new-word input.',
    ],
  },
  {
    version: '1.6.0',
    date: '2026-12-14',
    changes: [
      'Added native iOS-style Bottom Tab Bar separating Words and Review modes with zero top-bar layout shift.',
      'Focused Review mode hides the add-word form, sort toggle, and search bar while remembering your By Date / By A–Z sort on the Words tab.',
    ],
  },
  {
    version: '1.5.4',
    date: '2026-12-14',
    changes: [
      'Unified header account & sync status into a single sleek pill with a 6-state filled cloud icon (Connected, Syncing, Reconnect, Sign in to sync, Offline, Sync failed).',
    ],
  },
  {
    version: '1.5.3',
    date: '2026-12-14',
    changes: [
      'Displayed signed-in account (or "Local only · Sign in to sync" when signed out) directly in the main header.',
      'Combined Settings Cloud Sync badge into a single "Connected to <email>" pill.',
    ],
  },
  {
    version: '1.5.2',
    date: '2026-12-14',
    changes: [
      'Balanced Flashcard Review buttons with matching soft-tinted styles (amber Still Learning + green Mastered).',
      'Styled the Privacy Policy link in Settings to match iOS dark/light mode accent colors.',
    ],
  },
  {
    version: '1.5.1',
    date: '2026-12-14',
    changes: [
      'Added versioned cache-busting query strings to CSS/JS and HTTP revalidation (`cache: no-cache`) in Service Worker so Chrome and Safari never serve stale CSS/JS alongside updated HTML.',
    ],
  },
  {
    version: '1.5.0',
    date: '2026-12-14',
    changes: [
      'Added Flashcard Review mode (By Date | By A–Z | Review) drawing randomly from unmastered (New & Learning) words.',
      'Added time-range filters (All / Today / 7 Days) and configurable 2-slot round size options in Settings (default 10 / 20, supports All).',
      'Added New / Learning / Mastered word statuses, Mastered badge & Hide Mastered filter on the main list, and one-tap Mastered toggle in Word Detail.',
    ],
  },
  {
    version: '1.4.4',
    date: '2026-12-14',
    changes: [
      'Persisted Google OAuth session until token expiry so reopening or refreshing WordLog auto-syncs without tapping Sync.',
      'Added automatic background sync on app launch, app resume, and reconnect (with silent token refresh attempt when previously signed in).',
    ],
  },
  {
    version: '1.4.3',
    date: '2026-12-14',
    changes: [
      'Displayed the signed-in Google account email in Settings → Cloud Sync and on the Cloud Sync button tooltip.',
      'Fixed unresponsive Google Sign-In button on Safari by preloading GIS and calling requestAccessToken() synchronously inside the tap gesture.',
    ],
  },
  {
    version: '1.4.2',
    date: '2026-12-14',
    changes: [
      'Moved Customized Comment above Chinese and English explanations in the detail sheet and edit form.',
      'Simplified main word list cards to show only the word and its comment (tap to view full explanations).',
    ],
  },
  {
    version: '1.4.1',
    date: '2026-12-14',
    changes: [
      'Configured default Google OAuth Client ID for one-tap Google Drive sync.',
      'Switched Service Worker to network-first so iPhone Safari loads updates on the first refresh.',
      'Split GitHub Pages workflow into build + deploy jobs to prevent artifact race failures.',
    ],
  },
  {
    version: '1.4.0',
    date: '2026-12-14',
    changes: [
      'Renamed app to WordLog across UI, PWA manifest, and iOS Home Screen title.',
      'Added in-app Version Log in Settings and CHANGELOG.md.',
    ],
  },
  {
    version: '1.3.0',
    date: '2026-12-14',
    changes: [
      'Added pluggable Cloud Sync layer with Google Drive (appDataFolder) support.',
      'Added soft-delete tombstones and two-way timestamp merge across devices.',
    ],
  },
  {
    version: '1.2.0',
    date: '2026-12-14',
    changes: [
      'Fixed iPhone Safari pronunciation using synchronous Web Speech API playback.',
      'Equalized Cancel and Save Comment button sizes.',
    ],
  },
  {
    version: '1.1.0',
    date: '2026-12-13',
    changes: [
      'Added one-tap word pronunciation on cards and in the detail sheet.',
      'Added customized comments with inline editing and card previews.',
    ],
  },
  {
    version: '1.0.0',
    date: '2026-12-13',
    changes: [
      'Initial iOS PWA release with bilingual English & Chinese lookup.',
      'Added timestamp recording, By Date & By A–Z views, search, and JSON backup.',
    ],
  },
];
