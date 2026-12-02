# Komoot GPX Exporter - Technical Documentation

## Overview

The Komoot GPX Exporter is a cross-browser extension (Chrome and Firefox) designed to capture tour data from the Komoot website and export it as high-quality GPX files. It supports both static page scraping and dynamic tour discovery through network interception.

## 🏗 Architecture & Design Decisions

### 1. Context Separation & Interception

Modern web applications like Komoot execute their logic in the **Main World** (the page's execution context). Browser extensions, however, run content scripts in an **Isolated World**.

- **Decision**: To intercept network requests made by Komoot (fetch/XHR), we use a dual-interceptor approach.
- **Implementation**:
  - `page-hook.js`: Injected into the Main World to monkey-patch `window.fetch` and `window.XMLHttpRequest`. It intercepts responses from Komoot's discovery APIs.
  - `content.js` (built from `src/content/index.js` and `src/lib/`): Acts as the orchestrator. It receives data from `page-hook.js` via a secure `window.postMessage` bridge.

### 2. UI Isolation (Shadow DOM)

- **Decision**: The extension's UI is injected into the host page but encapsulated within a **Shadow DOM**.
- **Rationale**: This prevents "style leakage." Komoot's global CSS cannot affect the extension's UI, and the extension's CSS cannot break the layout of the Komoot website. It also ensures that the extension remains functional even if Komoot updates its theme or adds breaking CSS changes.

### 3. Asynchronous Download Flow

- **Decision**: All downloads are handled via the `chrome.downloads` API in the background script.
- **Rationale**:
  - **Persistence**: Downloads managed by the browser's download manager are more stable.
  - **Large File Support**: We use `Blob` and `URL.createObjectURL` to handle large GPX files that would exceed `data:` URI character limits.

---

## 🔁 Process Flow: Track Discovery & Export

```mermaid
sequenceDiagram
    participant K as Komoot Page
    participant PH as page-hook.js (Main World)
    participant CS as content.js (Isolated World)
    participant BG as background.js (Service Worker)

    Note over K,PH: Discovery phase
    K->>K: fetch(/api/discover_tours/...)
    PH->>PH: Intercept Response
    PH-->>CS: window.postMessage(tourData)
    CS->>CS: Register Track in State
    CS->>CS: Update UI (widget status/lists)

    Note over K,CS: Download phase
    User->>CS: Click "Download"
    CS->>K: fetch(coordinatesUrl)
    K-->>CS: GeoJSON Coordinates
    CS->>CS: normalizeTrackPoints()
    CS->>CS: buildGpx()
    CS->>CS: createObjectURL(blob)
    CS->>BG: chrome.runtime.sendMessage(blobUrl)
    BG->>BG: chrome.downloads.download()
```

---

## 🛠 Component Breakdown

### `page-hook.js` (The Spy)

- **Role**: Main context network interceptor.
- **Key Logic**: Patches `fetch` and `XHR`. Only filters for URLs matching the `API_VERSION` (currently `v007`) and `discover_tours` pattern.
- **Security**: Uses `window.postMessage(data, window.location.origin)` to ensure data is only sent back to the extension on the same origin.

### `content.js` (The Orchestrator)

Source: `src/content/index.js` (state, UI, discovery flow, downloads) plus the pure modules of `src/lib/`, bundled by esbuild into one IIFE:

- `constants.js`: API version and base URL, URL parameters, URL patterns.
- `tour-ref.js`: page URL → open tour, user input → tour ids, tour id → API references (coordinates and metadata), coordinates/discover URL parsing, share tokens.
- `gpx.js`: track point normalization and GPX generation.
- `filename.js`: download file names.
- `inline-data.js`: coordinates links and `kmtBoot.setProps` props embedded in the page HTML.

- **UI Logic**: Renders one floating widget (bottom-left by default). The header shows the title, the saved-tracks badge and the status line, and is the drag handle: a click/tap toggles collapse, a movement over `DRAG_THRESHOLD_PX` drags it (Pointer Events, so mouse, pen and touch behave the same; `touch-action: none` on the header avoids page scrolling while dragging). The body holds "Add Trace", "+ ID" and the Saved/History tabs. The widget is anchored by `left`/`bottom` so expanding grows upwards, and it is clamped to the viewport on drag, resize, collapse and any size change (`ResizeObserver`). Collapsed state, position and active tab are stored in `storage.local` (key `komootGpxUi`); the widget stays hidden until the stylesheet and these preferences are loaded, to avoid a visible jump.
- **GPX Logic**:
  - `normalizeTrackPoints`: Converts Komoot's internal coordinate format (including altitude and timestamps) into standard GPS data.
  - `buildGpx`: Generates a valid GPX 1.1 XML document with metadata links back to the source tour.
- **Discovery Logic**: Scans `document.scripts` on initial load to find any pre-loaded tour data that might have preceded the network hook injection.
- **Focused Tour Watcher**: Watches the page URL for the `focusedTour` query parameter. Komoot is a single-page app and changes the URL with `history.pushState` / `replaceState`, which fire no event, so `page-hook.js` wraps them (plus the Navigation API's `navigatesuccess` where available) and posts `komoot-gpx:url-change` through the bridge; `popstate`, `hashchange` and `visibilitychange` are handled directly. A 5-second poll, paused in background tabs, remains as a safety net and to notice a reloaded extension. Komoot updates it every time a tour is opened, even when the tour data comes from the app cache and no `discover_tours` request is made. Discover ids come in two flavours: `e984826729` is an editorial tour (coordinates at `/v007/tours/984826729/coordinates`) and `37406527` is a smart tour (coordinates at `/v007/smart_tours/37406527/coordinates`); `/v007/tours/<smart id>` answers 403. The name of both is available at `/v007/discover_tours/<id>`.
- **Open tour detection**: `readPageTour()` derives the open tour from the URL: the `focusedTour` parameter (desktop discover layout), `/smarttour/<id>/…` (tours opened from lists on narrow screens) or `/tour/<id>` (regular tours, coordinates at `/v007/tours/<id>/coordinates`). On `/discover/` list pages without any of these there is no open tour, and inline page data is not used either, because it describes many tours at once. When inline data is used (other pages), only track resources (`tours`, `smart_tours`) are accepted: highlights also expose `/coordinates`, but as a single point.
- **Stale copies after an extension reload**: Chrome keeps already-injected content scripts running in open tabs, but they lose access to storage and APIs. Every URL check (event or fallback poll) looks at `runtime.id`; when it disappears the widget shows a "reload this page" notice (pre-translated at startup) and disables its controls instead of failing silently.
- **Prefetch handling**: On some discover pages Komoot prefetches `discover_tours/<id>` for every tour in the list. A network payload only becomes the active track (and enters the history) when its id matches the open tour from `readPageTour()`; the others are kept in an in-memory cache (`state.discoveredTours`) so that focusing one later reuses Komoot's exact coordinates link and name.
- **History**: Every detected track (network hook, inline scripts or `focusedTour`) is recorded in the "History" tab of the widget, most recent first, capped at `MAX_HISTORY` (100). It is persisted in `storage.local` (key `komootGpxHistory`), survives reloads and is kept in sync across open Komoot tabs. From the history a track can be selected, added to the saved list, downloaded or removed. Missing names are resolved lazily from the tour metadata endpoint.
- **Persistence**: The saved list (`state.tracks`, key `komootGpxTracks`, max `MAX_TRACKS` = 100) and the history (`state.history`, key `komootGpxHistory`, max `MAX_HISTORY`) share one mechanism (`PERSISTED_LISTS`, `loadPersistedLists`, `savePersistedList`). Writes are deferred until the stored list has been read, then the in-memory entries are merged with the stored ones and saved, so nothing detected during startup overwrites older data. `storage.onChanged` keeps lists in sync across tabs; echoes of this tab's own writes are ignored (they arrive asynchronously and could roll the list back).
- **Localization**: All UI strings go through `t(key, ...substitutions)`, a thin wrapper around `i18n.getMessage`. Translations live in `src/_locales/{en,it,es,de,fr}/messages.json` (`$1`…`$9` are substitutions); `default_locale` is `en`, and the manifests use `__MSG_extName__` / `__MSG_extDescription__`. The language follows the browser UI language; dates use `i18n.getUILanguage()`. To add a language, copy `en/messages.json` to a new folder and translate the `message` fields.
- **Units**: Distances and elevations shown to the user (lists, popup, profile label, `<desc>` of exported files) follow the "Units" setting (`src/lib/units.js`): metric, imperial, or "Like on Komoot" (default). Komoot puts its unit preference for the session (from the account settings when logged in) in the page props as `kmtx.session.metric`; the content script reads it at page load and remembers it in `storage.local` (`komootGpxDetectedUnits`) for the popup. Without it, the browser language decides (en-US → imperial). Coordinates and elevations in GPX/TCX are always metres, as the formats require.
- **Links to Komoot**: Every saved and history entry has an ↗ link to its page on komoot.com (`tourPageUrl` in `src/lib/tour-ref.js`: `/tour/<id>` or `/smarttour/<id>`, with the `share_token` of private tours shared by link), built from the stored entry, so it keeps working after the browser is closed. The popup links the entry names the same way.
- **Statistics and profile**: Saved and history entries store `stats` (`distance`, `elevationUp`, `elevationDown`, `duration`, `sport`, `type`; `readTourStats` in `src/lib/tour.js`), taken from whatever metadata the extension already has (discover responses, add by ID, downloads) or looked up lazily for older entries: at most 3 metadata requests at a time, once per track and page load. The list shows "ID · 59,6 km · ↑555 m". The active entry also shows an elevation profile (`src/lib/profile.js`: 64 elevations spaced by distance, drawn as an SVG sparkline); its coordinates are fetched on demand and cached in memory (30 tracks), never in storage.
- **Download all**: Downloads the saved tracks one after the other. With the "Download all" setting on "One GPX file", every tour is prepared first (`prepareTour`) and written into a single GPX with one `<trk>` per tour, the waypoints of all of them and global bounds (`komoot-<n>-tracks-<date>.gpx`); tracks that fail are skipped and counted in the status line.
- **Collections**: On `komoot.com/collection/<id>` pages the widget shows "+ Add the whole collection". It reads `/v007/collections/<id>/compilation/` (`src/lib/collection.js`, following `_links.next`, at most 10 pages of 50), keeps the regular tours (`type: tour_*`), and adds them to the saved list in the collection's order with their name and statistics (no extra request per tour), saving and rendering once. Saved tracks that are not in the collection are never pushed out: if the list would exceed `MAX_TRACKS`, only the first tours are added and the status says so. 401/403 → "private or does not exist". Collection pages count as list pages, so their inline data does not select a tour.
- **Settings**: The gear button next to "+ ID" swaps the Saved/History tabs for the export settings (`src/lib/settings.js`): "Highlights as waypoints" (default on), "Times for planned tours" (default off; recorded tours always keep their real times) and "Download all" (separate files or one GPX file). They are stored in `storage.local` (key `komootGpxSettings`), validated with `sanitizeSettings` and kept in sync across tabs. New settings are declared in `DEFAULT_SETTINGS` (plus `SETTING_CHOICES` for options) and in `settingControls()`.
- **Add by ID**: The "+ ID" button opens a modal that accepts a tour id (`984826729`, `e984826729`) or a Komoot link (`/tour/984826729`, `?focusedTour=e984826729`). A bare numeric id is ambiguous, so it is tried first as a regular tour (`/tours/<id>`) and then as a smart tour (`/smart_tours/<id>`); links and `e` ids are unambiguous. The tour is verified by fetching its coordinates (404 → "not found", 401/403 → "private") and requiring at least two valid points; on success it is added to the saved list and the history, otherwise the error is shown inside the modal.

### `popup.html` / `popup.js` (Toolbar popup)

Source: `src/popup.html`, `src/popup.css`, `src/popup/index.js` (bundled into `popup.js`). The toolbar button opens a popup with the Saved and History lists read from `storage.local` (kept in sync through `storage.onChanged`), each entry with its statistics, a link to the tour page and a Download button, plus "Download all". Downloads work from any page: the popup fetches `api.komoot.de` itself (extension pages bypass CORS thanks to the host permission, and send cookies, so a logged-in user's private tours may work there even when the content script cannot read them), prepares the tour with the same `src/lib/prepare.js` as the content script, follows the export settings (format, waypoints, times, Download all mode) and saves through `downloads.download`. The settings themselves are changed in the widget.

### `background.js` (The Dispatcher)

- **Role**: Simple service worker that acts as a bridge to privileged browser APIs.
- **Key Logic**: Listens for `komoot-gpx:download` messages and calls `chrome.downloads.download`.

### `content.css` (The Look)

- **Design**: Uses a "Dark Glassmorphism" aesthetic with HSL-tailored colors (`#c9f36b` green accent).
- **Isolation**: Styles are targeted at `:host` and internal IDs within the Shadow DOM.

---

## ⚙ API & Data Handling

### Versioning

The extension centralizes the Komoot API version in a constant `API_VERSION`. This allows for quick updates if Komoot shifts from `v007` to a newer endpoint version.

### GPX Construction Details

- **Namespace**: `http://www.topografix.com/GPX/1/1`
- **Model**: `buildTourModel` (`src/lib/tour.js`) turns coordinates and metadata into a format-neutral tour (name, type, sport, start time, distance, duration, elevation, canonical Komoot URL, points, waypoints); `buildGpx` (`src/lib/gpx.js`) serializes one or more tours.
- **Metadata**: `<metadata>` has the name, a language-neutral summary in `<desc>` ("59.6 km · ↑555 m · ↓555 m · 2:46 h"), a `<link>` to the canonical tour page (`komoot.com/tour/<id>` or `/smarttour/<id>`, never with the share token), the start `<time>` (recorded tours only) and the `<bounds>`. Each `<trk>` repeats name, summary and link and carries the Komoot sport as `<type>` (e.g. `racebike`, `hike`). The `creator` attribute includes the extension version. Element order follows the GPX 1.1 schema; the unit tests validate the output against the official XSD.
- **Waypoints**: The highlights and points of interest of the tour come from its timeline (`_links.timeline.href` in the metadata, up to 5 pages, with the share token carried over) and become `<wpt>` elements (`<type>Highlight</type>` at the highlight's mid point, `<type>POI</type>` at the POI location). Best effort: if the timeline cannot be loaded, the file is written without waypoints.
- **Points**: Each `<trkpt>` includes `lat`, `lon`, and optionally `<ele>` (elevation) and `<time>`.
- **Times**: Komoot's `t` is an offset in milliseconds from the start of the tour (the last point's `t` equals `duration` × 1000), and the start is the metadata `date`. Recorded tours (`type: "tour_recorded"`) get `<time>` = `date + t`. Planned and smart tours only have Komoot's estimated times, which Strava or Garmin Connect would take for a real activity, so they get none by default. The type comes from `type` (`/tours/<id>/`) or from the JSON in `source` (`/discover_tours/<id>`).

### Formats

`renderExport` (`src/lib/export.js`) renders tour models in the format chosen in the settings:

- **GPX – track** (default): as described above.
- **GPX – track + route**: adds a `<rte>` (between the waypoints and the track) through the planned start, via points and end, read from the metadata `path` (`[{index, location}]`, elevation taken from the track point at `index`). Navigation devices (Garmin, Wahoo…) recompute a route from these points. Recorded tours have no `path`, so they get no route.
- **TCX – Garmin course** (`src/lib/tcx.js`): one `<Course>` per tour with a lap (total time and distance, begin/end), a track whose points carry the cumulative `DistanceMeters`, and the highlights/POIs as `<CoursePoint>` (type `Generic`, at the time of the closest track point). TCX requires a time on every point: recorded tours keep their real times; otherwise times are spread by distance over the tour duration from the moment of export. Course names are cut to 15 characters and course point names to 10, as the schema requires; the full name goes into `<Notes>`.

All three are validated in the unit tests against the official XSDs (GPX 1.1, TCX v2).

### Robustness Features

- **Logging**: `logDebug` (console.debug) is used for expected situations such as payloads without a coordinates link or a failed name lookup; `logWarn` is reserved for real failures (script injection, storage, downloads), because Chrome lists every content-script `console.warn` on the extension's Errors page.

- **File names**: `buildFileName` replaces characters forbidden on Windows and control characters, removes leading/trailing dots and spaces, cuts at 150 characters without splitting emoji, and prefixes Windows device names (`CON`, `NUL`, `COM1`…) with `_`. If the downloads API still rejects the name, the download is retried as `komoot-tour-<id>.gpx` before falling back to an anchor download.
- **Duplicate Prevention**: Tracks are deduplicated using their unique coordinates URL.
- **Capacity**: The saved list is capped at `MAX_TRACKS` (100) and the history at `MAX_HISTORY` (100) to keep `storage.local` small.
- **Blob Management**: Blob URLs are automatically revoked after 10 seconds to clean up memory.

---

## 🔍 Fetch / XHR Interception: Rationale & Mechanism

### Why Interception Is Necessary

Komoot is a single-page application (SPA). When a user navigates between tours, the page does not fully reload — instead, Komoot fetches tour data via `fetch()` and `XHR` calls from its own JavaScript code running in the **main world** (the page's execution context).

A browser extension's content script runs in an **isolated world** and **cannot observe network requests** initiated by the page. The standard extension APIs (`webRequest`, `declarativeNetRequest`) can observe HTTP traffic but **cannot read response bodies** in Manifest V3. This means there is no standards-compliant extension API that allows the extension to read the JSON payload returned by Komoot's discover-tour endpoints.

The only viable approach is to **monkey-patch `window.fetch` and `XMLHttpRequest`** in the page's own execution context, intercept the specific API responses we need, and relay them to the content script.

### What Is Intercepted

The hook targets a **single, narrow pattern**: Komoot's discover-tour API endpoint:

```
/api/v007/discover_tours/{tourId}
```

All other requests pass through completely untouched. The hook:

1. Calls the **original** `fetch()` / `XHR.send()` — the request is never modified, blocked, or delayed.
2. Checks the **response URL** against the discover-tour pattern.
3. If it matches and the response is successful (HTTP 2xx), **clones** the response (for `fetch`) or reads `responseText`/`response` (for XHR) and posts the payload to the content script.
4. Returns the **original, unmodified response** to the calling page code.

### Security Measures

| Concern | Mitigation |
|---|---|
| Data leakage | `postMessage` is scoped to `window.location.origin` — only same-origin listeners receive it. |
| Message spoofing | The content script validates `event.source === window`, `payload.type`, and `payload.source` before processing. |
| Scope of patching | Only `fetch`, `XHR` and `history.pushState` / `replaceState` are patched (the latter only to report URL changes, calling the original first); no other globals are modified. |
| Response integrity | The original response is never mutated; `response.clone()` is used for `fetch`. |
| Injection method | `page-hook.js` is loaded via a `src`-based `<script>` element pointing to `chrome.runtime.getURL()`, which complies with CSP and avoids inline code. |

### Alternatives Considered

| Alternative | Why It Was Rejected |
|---|---|
| `webRequest` API (MV2) | Deprecated in Manifest V3; not available for new submissions. |
| `declarativeNetRequest` (MV3) | Can only modify/block requests — **cannot read response bodies**. |
| Polling the DOM for data | Komoot does not reliably render all tour metadata in the DOM; coordinates are never in the DOM. |
| Periodically re-fetching the API | Would require authentication tokens the extension does not have; would double network traffic. |
| `MutationObserver` on `<script>` tags | Only works for SSR-injected inline scripts (handled separately by `discoverTourEndpoints()`); does not cover SPA navigations. |
