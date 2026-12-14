# Wordlist — Bilingual iOS Web App (PWA)

A lightweight, iOS-friendly Progressive Web App for building your personal English–Chinese vocabulary list.

## Features

- **Add New Words**: Enter any English word to automatically look up its **English definition** (phonetics, audio pronunciation, parts of speech, examples) and **Chinese explanation**, while automatically recording the exact **date and time** it was added.
- **Pluggable Dictionary Architecture**: Clean abstraction layer (`js/dictionary/`) so you can swap or add dictionary/translation providers (e.g., Free Dictionary + MyMemory, OpenAI/Gemini, Youdao, or your own backend) without touching the UI or storage code.
- **Flexible Lookup & Browsing**:
  - **By Date**: Grouped by date (newest or oldest first) with exact timestamps.
  - **By Alphabet**: Sorted A–Z or Z–A with letter headers and a quick A–Z jump bar.
  - **Instant Search**: Filter by English word or English/Chinese explanation.
- **iOS Ready & Offline Capable**: Supports iOS Safari safe areas, Light/Dark mode, Home Screen installation, offline access to saved words, and JSON export/import backup.

## Run Locally

No build step or Node.js required. From the project root:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080` in your browser.

## Publish to GitHub Pages (Free HTTPS for iOS)

GitHub Pages provides free HTTPS hosting, which is required for iOS PWA installation and offline caching.

1. Create a new repository on GitHub (e.g. `wordlist`).
2. Push this repo to GitHub:
   ```bash
   git remote add origin https://github.com/<your-username>/wordlist.git
   git push -u origin main
   ```
3. In your GitHub repo, go to **Settings → Pages**:
   - Under **Build and deployment → Source**, select **GitHub Actions**.
   - The included workflow (`.github/workflows/deploy.yml`) will automatically publish the app to `https://<your-username>.github.io/wordlist/`.

## Install on iPhone / iPad

1. Open your published GitHub Pages URL in **Safari** on iOS.
2. Tap the **Share** button (square with upward arrow).
3. Scroll down and tap **Add to Home Screen**.
4. Launch **Wordlist** from your Home Screen like a native app.

## Switching Dictionary Providers

See `js/dictionary/README` comments in `js/dictionary/index.js`:

1. Create a new class extending `DictionaryProvider` in `js/dictionary/providers/` that implements `lookup(word)` and returns a normalized `WordLookupResult`.
2. Register it in `js/dictionary/index.js` via `dictionaryService.register(new MyProvider())`.
3. Select it as the default (or switch at runtime in the app's **Settings** sheet).
