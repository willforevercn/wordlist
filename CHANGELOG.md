# Version Log (Changelog)

All notable changes to **WordLog** are documented in this file.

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
