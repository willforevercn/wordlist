# WordLog — Project Guidelines

WordLog (生词本) is a lightweight, zero-build, iOS-friendly Progressive Web App (PWA) built with vanilla HTML5, CSS3, and ES Modules, hosted on GitHub Pages (`https://willforevercn.github.io/wordlist/`).

## Collaboration & UI Rules

- **Plan first**: Present a concise plan or options before implementing non-trivial changes.
- **Visual-first UI proposals**: For UI layout, color, or icon proposals, show a visual preview or interactive HTML mockup before coding.
- **Keep main list cards clean**: Word list cards intentionally show only Word + Phonetic + Speaker + Comment (definitions live in Word Detail and Flashcard Review).

## Git & PR Workflow

- **Never push directly to `main`**. Always create a branch (`feat/...`, `fix/...`, `chore/...`), open a PR via `gh`, and immediately merge (`--merge --delete-branch`), then sync local `main`.
- **Single unchained shell commands**: Run `git add`, `git commit`, `git push`, `gh pr create`, `gh pr merge`, etc. as separate single commands (never chained with `&&` or `;`) so approval prefix-matching works cleanly.

## Release Checklist

For every user-facing release, update all four places together:

1. `js/version.js`: Bump `APP_VERSION` and prepend a new entry to `VERSION_LOG`.
2. `CHANGELOG.md`: Add the matching release section at the top.
3. `index.html`: Bump `?v=X.Y.Z` cache-busting query strings on `css/style.css` and `js/app.js`.
4. `sw.js`: Increment `CACHE_NAME` (`wordlog-shell-vN`).

## Technical Constraints (Keep Intact)

- **Do not rename `localStorage` keys without migration**:
  - `wordlist_entries_v1`
  - `wordlist_active_provider_v2`
  - `wordlist_custom_endpoint_v1`
  - `wordlist_review_prefs_v1`
  - `wordlist_google_client_id_v1`
  - `wordlist_google_account_v1`
  - `wordlist_google_session_v1`
  - `wordlist_last_sync_at_v1`
- **iOS Safari synchronous user gestures**: `window.speechSynthesis.speak()` and Google Identity Services `tokenClient.requestAccessToken()` MUST run synchronously inside click/tap handlers (no `await` before them; preload GIS on page load; never call `speechSynthesis.cancel()` when idle).
- **GitHub Pages HTTP cache**: Keep `fetch(request, { cache: 'no-cache' })` in `sw.js` alongside `?v=X.Y.Z` query strings in `index.html`.
- **GitHub Actions deploy workflow**: Keep `build` and `deploy` (`needs: build`) as two separate jobs in `.github/workflows/deploy.yml`.

## Local Preview

No build step or Node.js required:

```bash
python -m http.server 8080
```
