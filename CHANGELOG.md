# Version Log (Changelog)

All notable changes to **WordLog** are documented in this file.

## v1.9.0 — 2026-12-28
- **Flashcard Review Modes & Smart Weighted Sampling**: Replaced time-range pills with **Learning / Mix / ✓ Mastered** modes and **All / Words / Others** category filters. Weighted sampling prioritizes frequently missed (`Still Learning`) and long-unreviewed words (with cooldown for recently reviewed cards), with customizable coefficients under **Settings → Review Settings → Smart Sampling Weights**. Reviewing `Mastered` cards adapts button & swipe labels (`Forgot · Re-learn` / `✓ Still Mastered`).
- **Inline Flashcard Comment Editing**: Edit existing comments (`Edit`) or add new comments (`+ Add comment · 添加备注` at Stage 2) directly on the flashcard without leaving Review.
- **Simplified Main List Header & Cleaner Cards**: Consolidated Sort (`Newest / Oldest / A → Z / Z → A`), Status (`All / Learning / ✓ Mastered`), and Category (`All / Words / Others`) into a single **Filter** panel with active-filter chips, shrinking the sticky bar from 4 rows to 2 rows. Removed the `Other` badge from main word list cards.
- **Word Detail Redesign & Spelling Correction**: Auto-expanding full-height Comment box with no internal scrollbar, `Word | Other` toggle pinned to the right of the phonetic row, Added timestamp & `Mastered` toggle moved to the bottom, and inline spelling edit (pencil icon) with automatic re-lookup and cloud-sync tombstone safety.
- **Batch Add Words**: Added a compact Batch Add button beside `Add` (and automatic multi-line paste detection) with bullet cleanup, duplicate detection, 3-way concurrent dictionary lookup, and live progress bar.
- **Smart JSON Merge & CSV Export**: Upgraded JSON import to timestamp-based smart merge (`added` + `updated` counts) and added **Export CSV** (`Word, Phonetic, Comment, Status, Added At` with UTF-8 BOM for Excel).
- **Cleanup**: Fixed stale offline lookup toast message and refreshed `README.md`.

## v1.8.3 — 2026-12-28
- **Sticky Input & Filters on Scroll**: Replaced `overflow-x: hidden` with `overflow-x: clip` and pinned the `#words-controls` bar (New Word input, sort, search, and Mastered/Category filters) to the top while scrolling, letting the `WordLog` title row scroll away to maximize mobile list space.

## v1.8.2 — 2026-12-28
- **Cleaner Word List Comments**: Removed the `💬` speech bubble icon from comment previews on main Word List cards.

## v1.8.1 — 2026-12-28
- **Multi-Line Comment Rendering in Word List**: Preserved explicit line breaks (`\n`) on main Word List cards, removed the 2-line truncation so full comments are visible, and aligned multi-line text cleanly beside the `💬` icon.

## v1.8.0 — 2026-12-27
- **2-Stage Review Reveal**: Tapping a flashcard now reveals your **Comment · 备注** hint first, then full Chinese & English definitions on the second tap (jumps straight to definitions if no comment).
- **Collapsed Examples in Review**: Added English example sentences collapsed by default (`Examples (N)`) on the Review card.
- **Swipe Gestures (Option A)**: Swipe left on a flashcard for **Still Learning** or swipe right for **✓ Mastered** with live tilt and stamp feedback.
- **Mastered & Category Filters**: Replaced `Hide ✓` with **All / Learning / ✓ Mastered** status filters and added **All / Words / Others** category filters (auto-classifying single words vs. multi-word entries, editable in Word Detail).
- **Multi-Line Comments**: `Enter` now inserts a newline on both mobile and desktop; use `Cmd/Ctrl + Enter` or the inline **Save** button to save.

## v1.7.2 — 2026-12-16
- Replaced silent auto-save on close/blur with a **Save / Discard confirmation** when closing with unsaved comment changes (plus an inline **Save** button when dirty) to prevent accidental overwrites.
- Added gentle 2-minute periodic background sync while the tab is open and signed in.

## v1.7.1 — 2026-12-15
- Removed the redundant **Edit** button/form from the Word Detail sheet (leaving clean **Done** and **Delete** buttons, with inline comment editing).
- Restored re-lookup as a circular **Refresh** icon button in the top-right corner of the Word Detail header (spins while refreshing).
- Added individual **Source** labels on both the Chinese (`ECDICT` / `MyMemory`) and English (`Free Dictionary` / `ECDICT`) explanation sections.

## v1.7.0 — 2026-12-15
- Upgraded the default Chinese dictionary to a static A–Z sharded **ECDICT** dataset (`data/ecdict/a.json` – `z.json`, 55,180+ common words, MIT open-source) for fast, dictionary-grade, offline-capable Chinese definitions (with MyMemory fallback for rare words and ECDICT English fallback when offline).
- Replaced the **Re-lookup** button in the Word Detail sheet with a **Done** button to save & close cleanly.

## v1.6.1 — 2026-12-15
- Moved the pronounce speaker button right next to the phonetic on main list cards, and unified the same circular SVG speaker icon across the Word Detail and Flashcard Review screens.
- Unified the first Chinese explanation line with the rest of the Chinese definition lines (normal size and text color).
- Replaced the Add/Edit Comment toggle with a directly editable inline comment box; adding a new word now auto-focuses Comment, and pressing **Enter** saves the comment, closes the detail sheet, and focuses the new-word input for rapid entry.

## v1.6.0 — 2026-12-14
- Added a native iOS-style **Bottom Tab Bar** (`Words` | `Review`), separating vocabulary browsing (`By Date` / `By A–Z` + sort + search) from focused Flashcard Review with zero header layout jump.

## v1.5.4 — 2026-12-14
- Unified the header sync button and account display into a single sleek pill with a 6-state filled cloud icon (`Connected`, `Syncing`, `Reconnect`, `Sign in to sync`, `Offline`, and `Sync failed`), removing duplicate status dots.

## v1.5.3 — 2026-12-14
- Displayed the signed-in Google account directly under **WordLog** in the main header (showing `Local only · Sign in to sync` for signed-out users and `<email> · Tap to reconnect` when a token expires).
- Combined the Settings Cloud Sync status badge into a single **`Connected to <email>`** pill.

## v1.5.2 — 2026-12-14
- Balanced **Still Learning** and **✓ Mastered** flashcard buttons using matching soft-tinted amber and green styles so neither looks pre-selected.
- Styled the **Privacy Policy ↗** link in Settings to match iOS accent colors in both light and dark modes.

## v1.5.1 — 2026-12-14
- Added versioned cache-busting query strings (`?v=1.5.1`) to `style.css` and `app.js` and enabled HTTP revalidation (`cache: 'no-cache'`) in `sw.js` so GitHub Pages' 10-minute HTTP cache never serves mismatched old CSS/JS after a deploy.

## v1.5.0 — 2026-12-14
- Added **Flashcard Review Mode** (`By Date | By A–Z | Review`) that randomly samples unmastered (`New` + `Learning`) words within the chosen time range (**All / Today / 7 Days**).
- Added **Review Round Size** configuration in **Settings** (choose up to 2 quick-select options shown on the Review screen; default **10 / 20**, including **All**).
- Added word learning states (`New`, `Learning`, `Mastered`), `Still Learning` / `✓ Mastered` flashcard actions (no in-round repeats), Mastered `✓` badge + **Hide ✓** filter on the main list, and a Mastered toggle in the Word Detail sheet.

## v1.4.4 — 2026-12-14
- Persisted the Google OAuth access token in `localStorage` until it expires so refreshing or reopening WordLog restores your session automatically without tapping Sync.
- Added automatic background sync on startup, app resume (`visibilitychange`), and network reconnect (`online`), plus a silent token refresh attempt (`prompt: 'none'`) when previously signed in.

## v1.4.3 — 2026-12-14
- Displayed the signed-in Google account email (`Signed in as ...`) in **Settings → Cloud Sync · Google Drive** and in the top-bar Cloud Sync tooltip.
- Fixed intermittent unresponsive **Sign in with Google** button on Safari by preloading Google Identity Services, invoking `requestAccessToken()` synchronously inside the tap gesture, and wiring `error_callback` directly into `initTokenClient()`.

## v1.4.2 — 2026-12-14
- Moved **Comment · 备注** above Chinese and English explanations in the Word Detail sheet and Edit form.
- Simplified main list cards to show only the word (with phonetic, timestamp, and pronounce button) and its comment; tap a card to view full Chinese and English explanations.

## v1.4.1 — 2026-12-14
- Configured the default Google OAuth Client ID for one-tap Google Drive sync.
- Switched Service Worker (`sw.js`) to **network-first** with offline cache fallback so iPhone Safari loads updates on the first refresh.
- Split `.github/workflows/deploy.yml` into `build` + `deploy` jobs to prevent GitHub Pages artifact race failures.

## v1.4.0 — 2026-12-14
- Renamed the app from **Wordlist** to **WordLog** across the UI, PWA manifest, iOS Home Screen title, icon, and backup exports.
- Added an in-app **Version Log** in **Settings** and `CHANGELOG.md` so you can verify the running version on iPhone Safari at a glance.

## v1.3.0 — 2026-12-14
- Added a pluggable cloud sync abstraction layer (`js/sync/`) with **Google Drive (`appDataFolder`)** support.
- Added soft-delete tombstones (`deletedAt`) and two-way timestamp-based merge for safe multi-device syncing.
- Added a top-bar Cloud Sync status button and Settings controls for Google Sign-In and Client ID setup.

## v1.2.0 — 2026-12-14
- Fixed iPhone Safari word pronunciation by invoking Web Speech API (`speechSynthesis`) synchronously inside the user tap gesture and avoiding idle `cancel()` calls.
- Equalized the **Cancel** and **Save Comment** button dimensions in the inline comment form.

## v1.1.0 — 2026-12-13
- Added one-tap **word pronunciation** on every word card and in the Word Detail sheet.
- Added **customized comments** (`Comment · 备注`) with inline Add/Edit in the detail sheet and card preview.

## v1.0.0 — 2026-12-13
- Initial release of the iOS-ready Progressive Web App (PWA) with GitHub Pages deployment.
- Added automatic English & Chinese lookup via a pluggable dictionary abstraction layer (`js/dictionary/`).
- Added word timestamp recording, **By Date** and **By A–Z** lookup views, instant search, and `localStorage` persistence with JSON export/import.
