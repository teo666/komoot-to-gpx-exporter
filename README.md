# Komoot GPX Export

A Chrome and Firefox extension (desktop and Firefox for Android) that exports Komoot tours as GPX files.

## Features

- Detects the tour open on komoot.com: regular tours (`/tour/<id>`), editorial and smart tours (`focusedTour`, `/smarttour/<id>`), and private tours shared through a `share_token` link
- One floating widget, bottom-left by default. It can be collapsed and dragged with mouse or touch, and it remembers its position, collapsed state and active tab
- Quick-add button in the collapsed widget, to save the open tour without expanding the panel
- Every entry links back to its page on komoot.com
- **Saved** list (up to 100 tracks, with distance, climb and the elevation profile of the selected one): download them one at a time, all at once, or all in a single GPX file. It survives page reloads and stays in sync between open Komoot tabs
- **History** of every track seen on Komoot, so a track stays reachable even when Komoot serves it from its cache without a new request
- **+ ID**: add a track by typing its tour ID or pasting a Komoot link
- GPX with real timestamps for recorded tours, a summary and link to the tour, and the highlights and points of interest as waypoints
- **Collections**: on a Komoot collection page, add all its tours to the saved list in one click
- **Toolbar popup**: the Saved and History lists, downloadable from any page
- **Formats**: GPX track, GPX track + route (planned via points, for navigation devices), TCX course for Garmin
- **Settings** (⚙): file format, units (like on Komoot, metric or imperial), waypoints on/off, estimated times for planned tours, "Download all" as separate files or one file
- UI in English, Italian, Spanish, German and French. It follows the browser language; the strings are in `src/_locales/<lang>/messages.json`
- No data collection: the extension only talks to `api.komoot.de` (see [PRIVACY.md](PRIVACY.md))

How it works, including network interception, persistence and the Komoot API endpoints it uses, is described in [DOCUMENTATION.md](DOCUMENTATION.md).

## Project layout

```text
manifests/          per-browser manifest.json (chrome.json, firefox.json)
scripts/
  build.mjs         builds dist/<target> and the store zips
  generate-icons.mjs
src/
  content/index.js  content script: widget, track discovery, downloads
  popup/index.js    toolbar popup (with popup.html, popup.css)
  lib/              shared modules: Komoot URLs, tour model, GPX/TCX writers,
                    timeline, collections, settings, file names, inline page data
  content.css       widget styles (loaded into a Shadow DOM)
  page-hook.js      fetch/XHR interception in the page context
  background.js     downloads through the browser downloads API
  _locales/         UI translations
test/
  unit/             unit tests of src/lib (node --test)
  fixtures/         real Komoot API responses, GPX 1.1 schema
  e2e/              end-to-end tests of the built extension on komoot.com
icons/              extension icons
store/              store listing texts, screenshots and their generator
docs/               improvement plan and design notes
```

`src/content/index.js`, `src/popup/index.js` and `src/lib/` are ES modules, bundled by [esbuild](https://esbuild.github.io) into classic `content.js` and `popup.js` scripts (MV3 content scripts cannot be modules). The bundle is not minified, so store reviewers can read it. The other files of `src/` are copied as they are.

## Development

Requirements: Node.js 20 or later and [pnpm](https://pnpm.io). The pnpm version is pinned in `package.json` (`packageManager`); `corepack enable` installs the right one.

```bash
pnpm install
```

```bash
pnpm build
```

The build creates:

- `dist/chrome` and `dist/firefox`: unpacked extensions, to load during development
- `dist/komoot-gpx-chrome-<version>.zip` and `dist/komoot-gpx-firefox-<version>.zip`: packages to upload to the Chrome Web Store and AMO, with `manifest.json` at the archive root and the version read from the manifest

### Unit tests

```bash
pnpm test
```

They cover the pure modules of `src/lib/` with real Komoot API responses saved in `test/fixtures/`, and check that the versions and the translations are consistent. The generated GPX is validated against the official GPX 1.1 schema with libxml2 compiled to WebAssembly (`xmllint-wasm`), so no system tool is needed.

GitHub Actions (`.github/workflows/ci.yml`) runs the unit tests, the build and `web-ext lint` on every pull request; the end-to-end tests run on demand (Run workflow → e2e).

### End-to-end tests

The e2e tests load `dist/chrome` into Playwright's Chromium and drive the widget on the live komoot.com site (network access required):

```bash
pnpm exec playwright install chromium
```

```bash
pnpm build && pnpm test:e2e
```

Set `HEADED=1` to watch the browser.

### Store submission

AMO asks for the source code of bundled extensions. The build is reproducible from this repository with `pnpm install --frozen-lockfile && pnpm build`; mention it in the reviewer notes.

The version is kept in three places, which must match: `package.json`, `manifests/chrome.json` and `manifests/firefox.json`.

## Load the extension

### Chrome

1. Open `chrome://extensions`.
2. Enable Developer mode.
3. Choose Load unpacked.
4. Select `dist/chrome`.

### Firefox

1. Open `about:debugging`.
2. Choose This Firefox.
3. Click Load Temporary Add-on.
4. Select `dist/firefox/manifest.json`.

After rebuilding, reload the extension and then the Komoot tabs. A tab that is not reloaded keeps the old copy of the widget, which shows a "reload this page" notice.
