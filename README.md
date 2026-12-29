# WordLog — Bilingual iOS Vocabulary Notebook (生词本 PWA)

A lightweight, zero-build, iOS-friendly Progressive Web App for building and reviewing your personal English–Chinese vocabulary notebook.

## Features

- **Fast Word Entry & Batch Add**:
  - Enter any English word or phrase to automatically look up its **English definition** (Free Dictionary API: IPA phonetics, parts of speech, examples) and **Chinese explanation** (static A–Z sharded **ECDICT** 55,180+ word offline dictionary with MyMemory fallback).
  - **Batch Add**: Tap the batch icon beside `Add` (or paste multiple lines directly) to clean bullets, deduplicate, and look up a whole list at once with live progress.
  - **Inline Spelling Correction**: Fix typos directly in Word Detail while preserving comments, timestamps, and review history (with automatic re-lookup and sync-safe tombstones).
- **Clean Vocabulary List & Consolidated Filter**:
  - Compact 2-row sticky header (Add + Search/Filter) with clean cards showing Word, optional `✓` mastered badge, Phonetic, one-tap pronunciation, and full multi-line comments.
  - One **Filter** panel consolidates **Sort** (`Newest / Oldest / A → Z / Z → A` + A–Z jump rail), **Status** (`All / Learning / ✓ Mastered`), and **Category** (`All / Words / Others`).
- **Smart Flashcard Review**:
  - **Learning / Mix / ✓ Mastered** review modes + **All / Words / Others** category filter.
  - **Smart Weighted Sampling**: Prioritizes frequently missed (`Still Learning`) and long-unreviewed words with cooldown for recently reviewed cards; tune weights anytime in **Settings → Review Settings**.
  - **2-Stage Progressive Reveal & Swipe Gestures**: Tap once for your Comment hint, tap again for full definitions & collapsed examples; swipe left (`Still Learning` / `Forgot · Re-learn`) or right (`✓ Mastered` / `✓ Still Mastered`), or edit comments inline on the card.
- **Google Drive Cloud Sync & Backup**:
  - Private two-way sync to your own Google Drive `appDataFolder` (`drive.appdata` scope only) with soft-delete tombstones and automatic background sync.
  - Full **JSON Export / Smart Merge Import** and **CSV Export** (`Word, Phonetic, Comment, Status, Added At`, Excel-ready UTF-8 BOM).
- **iOS Ready & Offline Capable**: Supports iOS Safari safe areas, Light/Dark mode, Home Screen installation, reliable synchronous Web Speech pronunciation, and offline PWA caching.

## Run Locally

No build step or Node.js required. From the project root:

```bash
python -m http.server 8080
```

Then open `http://localhost:8080` in your browser.

## Publish to GitHub Pages (Free HTTPS for iOS)

GitHub Pages provides free HTTPS hosting, which is required for iOS PWA installation and offline caching.

1. In your GitHub repo, go to **Settings → Pages** and set **Build and deployment → Source** to **GitHub Actions**.
2. The included workflow (`.github/workflows/deploy.yml`) builds and publishes the app to `https://<your-username>.github.io/wordlist/`.

## Install on iPhone / iPad

1. Open your published GitHub Pages URL in **Safari** on iOS.
2. Tap the **Share** button (square with upward arrow).
3. Scroll down and tap **Add to Home Screen**.
4. Launch **WordLog** from your Home Screen like a native app.

## Switching Dictionary Providers

1. Create a new class extending `DictionaryProvider` in `js/dictionary/providers/` that implements `lookup(word)` and returns a normalized `WordLookupResult`.
2. Register it in `js/dictionary/index.js` via `dictionaryService.register(new MyProvider())`.
3. Select it as the default (or switch at runtime in the app's **Settings** sheet).

## Google Drive Cloud Sync Setup (One-Time, Free)

WordLog includes a pluggable sync layer (`js/sync/`) with **Google Drive (`appDataFolder`)** built in. Words are saved to a private, hidden app folder in each signed-in user's own Google Drive (`drive.appdata` scope—the app cannot access any other Drive files).

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create a project, then enable **Google Drive API**.
2. Configure the **OAuth consent screen** (`External`, scope `https://www.googleapis.com/auth/drive.appdata`, add your Gmail under Test users).
3. Under **Credentials → Create Credentials → OAuth client ID** (`Web application`), add your authorized JavaScript origin (e.g. `https://willforevercn.github.io`, and `http://localhost:8080` for local testing).
4. Paste the Client ID in **Settings → Cloud Sync → Google OAuth Client ID Setup** (or into `DEFAULT_GOOGLE_CLIENT_ID` in `js/sync/config.js`).
