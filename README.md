# WordLog — Bilingual iOS Vocabulary Notebook (生词本 PWA)

A lightweight, iOS-friendly Progressive Web App for building your personal English–Chinese vocabulary notebook.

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
4. Launch **WordLog** from your Home Screen like a native app.

## Switching Dictionary Providers

See `js/dictionary/README` comments in `js/dictionary/index.js`:

1. Create a new class extending `DictionaryProvider` in `js/dictionary/providers/` that implements `lookup(word)` and returns a normalized `WordLookupResult`.
2. Register it in `js/dictionary/index.js` via `dictionaryService.register(new MyProvider())`.
3. Select it as the default (or switch at runtime in the app's **Settings** sheet).

## Google Drive Cloud Sync Setup (One-Time, Free)

WordLog includes a pluggable sync layer (`js/sync/`) with **Google Drive (`appDataFolder`)** built in. Words are saved to a private, hidden app folder in each signed-in user's own Google Drive (`drive.appdata` scope—the app cannot access any other Drive files).

Only the app owner needs to do this one-time setup (~3 minutes):

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create a new project (e.g. `wordlog-app`).
2. Go to **APIs & Services → Library**, search for **Google Drive API**, and click **Enable**.
3. Go to **APIs & Services → OAuth consent screen**:
   - Choose **External** and fill in App Name (`WordLog`) and your email.
   - Under **Scopes**, add `https://www.googleapis.com/auth/drive.appdata`.
   - Under **Test users**, add your Gmail address (and any friends/family Gmail addresses you want to share the app with—up to 100 in Testing mode, no Google review needed).
4. Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Web application**.
   - **Authorized JavaScript origins**: add `https://willforevercn.github.io` (and `http://localhost:8080` if you want to test sync locally).
   - Click **Create** and copy the **Client ID** (`...apps.googleusercontent.com`).
5. Use the Client ID:
   - **For yourself right away**: Open **Settings → Cloud Sync → Google OAuth Client ID Setup**, paste your Client ID, and click **Save Client ID**.
   - **For friends & family (zero setup for them)**: Paste the public Client ID into `DEFAULT_GOOGLE_CLIENT_ID` in `js/sync/config.js` and push to `main`.

