// Toolbar popup: the saved tracks and the history, downloadable from any
// page (not only komoot.com), with the export settings chosen in the widget.

import { buildFileName, fallbackFileName } from "../lib/filename.js";
import { renderExport } from "../lib/export.js";
import { ExportError, prepareTour } from "../lib/prepare.js";
import { DETECTED_UNITS_STORAGE_KEY, SETTINGS_STORAGE_KEY, sanitizeSettings } from "../lib/settings.js";
import { tourPageUrl } from "../lib/tour-ref.js";
import { formatDistance, formatElevation, resolveUnits } from "../lib/units.js";

const api = globalThis.browser ?? globalThis.chrome;
const LIST_KEYS = { saved: "komootGpxTracks", history: "komootGpxHistory" };

const state = {
  tab: "saved",
  saved: [],
  history: [],
  settings: sanitizeSettings(null),
  detectedUnits: null,
  busy: false
};

const $ = (id) => document.getElementById(id);

/**
 * @param {string} key - Message name in _locales.
 * @param {...*} substitutions
 * @returns {string} The translated text (the key when missing).
 */
function t(key, ...substitutions) {
  try {
    return api.i18n.getMessage(key, substitutions.map(String)) || key;
  } catch (_error) {
    return key;
  }
}

function uiLanguage() {
  try {
    return api.i18n.getUILanguage();
  } catch (_error) {
    return undefined;
  }
}

/**
 * Reads the lists and settings written by the content script.
 */
async function load() {
  const stored = await api.storage.local.get([LIST_KEYS.saved, LIST_KEYS.history, SETTINGS_STORAGE_KEY, DETECTED_UNITS_STORAGE_KEY]);
  const valid = (list) => (Array.isArray(list) ? list.filter((item) => typeof item?.coordinatesUrl === "string") : []);
  state.saved = valid(stored[LIST_KEYS.saved]);
  state.history = valid(stored[LIST_KEYS.history]);
  state.settings = sanitizeSettings(stored[SETTINGS_STORAGE_KEY]);
  state.detectedUnits = stored[DETECTED_UNITS_STORAGE_KEY] || null;
  render();
}

function render() {
  const tracks = state[state.tab];
  for (const [tab, label] of [["saved", "tabSaved"], ["history", "tabHistory"]]) {
    const button = $(`tab-${tab}`);
    button.textContent = t(label, state[tab].length);
    button.setAttribute("aria-selected", state.tab === tab ? "true" : "false");
  }

  const empty = $("empty");
  empty.hidden = tracks.length > 0;
  empty.textContent = state.tab === "saved" ? t("savedEmpty", t("addTrace")) : t("historyEmpty");

  const list = $("list");
  list.replaceChildren(...tracks.map(buildItem));

  const downloadAll = $("download-all");
  downloadAll.hidden = state.tab !== "saved" || state.saved.length === 0;
  downloadAll.disabled = state.busy;
}

/**
 * @param {Object} track - A saved or history entry.
 * @returns {HTMLLIElement}
 */
function buildItem(track) {
  const item = document.createElement("li");
  item.className = "item";

  const pageUrl = tourPageUrl(track);
  const title = document.createElement(pageUrl ? "a" : "span");
  title.className = "item-title";
  title.textContent = track.name || `komoot-tour-${track.tourId || "track"}`;
  if (pageUrl) {
    title.href = pageUrl;
    title.target = "_blank";
    title.rel = "noopener noreferrer";
    title.title = t("openOnKomoot");
  }

  const meta = document.createElement("span");
  meta.className = "item-meta";
  meta.textContent = [track.tourId ? t("idLabel", track.tourId) : t("unknownId"), formatStats(track.stats)].filter(Boolean).join(" · ");

  const button = document.createElement("button");
  button.type = "button";
  button.className = "item-download";
  button.textContent = t("download");
  button.disabled = state.busy;
  button.addEventListener("click", () => downloadOne(track));

  if (pageUrl) {
    const icon = document.createElement("span");
    icon.className = "item-link-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = "\u2197";
    title.append(" ", icon);
  }

  item.append(title, meta, button);
  return item;
}

/**
 * @param {Object|null} stats
 * @returns {string} "59,6 km · ↑555 m"
 */
function formatStats(stats) {
  if (!stats) {
    return "";
  }

  const units = currentUnits();
  const parts = [];
  if (stats.distance != null) {
    parts.push(formatDistance(stats.distance, units, uiLanguage()));
  }

  if (stats.elevationUp != null) {
    parts.push(`↑${formatElevation(stats.elevationUp, units, uiLanguage())}`);
  }

  return parts.join(" · ");
}

/**
 * @returns {"metric"|"imperial"} The units chosen in the settings, Komoot's, or the browser's.
 */
function currentUnits() {
  return resolveUnits(state.settings.units, state.detectedUnits, uiLanguage());
}

function setStatus(text, kind = "idle") {
  const status = $("status");
  status.textContent = text;
  status.dataset.state = kind;
}

function setBusy(isBusy) {
  state.busy = isBusy;
  render();
}

/**
 * Extension pages may read api.komoot.de directly (host permission).
 * Cookies are sent, so private tours of a logged-in user can work too.
 * @param {string} url
 */
async function fetchJson(url) {
  const response = await fetch(url, { credentials: "include" });
  if (!response.ok) {
    throw new Error(t("errorRequestFailed", response.status));
  }

  return response.json();
}

/**
 * @param {Object} track
 * @returns {Promise<{tour: Object, metadata: Object|null}>}
 */
async function prepare(track) {
  try {
    return await prepareTour(track, { fetchJson, settings: state.settings });
  } catch (error) {
    if (error instanceof ExportError) {
      throw new Error(t(error.code === "notEnoughPoints" ? "errorNotEnoughPoints" : "errorInvalidResponse"));
    }

    throw error;
  }
}

function creator() {
  const version = api.runtime.getManifest?.()?.version;
  return version ? `Komoot GPX Export ${version}` : "Komoot GPX Export";
}

/**
 * Saves a file through the downloads API, retrying with a plain name when
 * the browser rejects the one built from the tour name.
 */
async function saveFile(filename, content, mime, fallbackName) {
  const url = URL.createObjectURL(new Blob([content], { type: `${mime};charset=utf-8` }));
  const download = (name) => api.downloads.download({ url, filename: name, saveAs: false, conflictAction: "uniquify" });
  try {
    try {
      await download(filename);
    } catch (error) {
      if (!fallbackName || !/file ?name/i.test(String(error?.message || error))) {
        throw error;
      }

      await download(fallbackName);
    }
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}

async function downloadOne(track) {
  if (state.busy) {
    return;
  }

  setBusy(true);
  setStatus(t("statusPreparing", track.name || track.tourId || ""));
  try {
    const { tour } = await prepare(track);
    const { content, extension, mime } = renderExport([tour], { format: state.settings.format, creator: creator(), units: currentUnits() });
    const filename = buildFileName(tour.name, extension);
    await saveFile(filename, content, mime, fallbackFileName(track.tourId, extension));
    setStatus(t("statusDownloaded", filename), "success");
  } catch (error) {
    setStatus(error instanceof Error ? error.message : t("errorExportFailed"), "error");
  } finally {
    setBusy(false);
  }
}

async function downloadAll() {
  if (state.busy || state.saved.length === 0) {
    return;
  }

  const tracks = [...state.saved];
  const merged = state.settings.downloadAllMode === "merged";
  const tours = [];
  let failed = 0;
  setBusy(true);
  try {
    for (let i = 0; i < tracks.length; i++) {
      const track = tracks[i];
      setStatus(t("statusDownloadingProgress", i + 1, tracks.length, track.name || track.tourId || ""));
      try {
        const { tour } = await prepare(track);
        if (merged) {
          tours.push(tour);
        } else {
          const { content, extension, mime } = renderExport([tour], { format: state.settings.format, creator: creator(), units: currentUnits() });
          await saveFile(buildFileName(tour.name, extension), content, mime, fallbackFileName(track.tourId, extension));
          tours.push(tour);
        }
      } catch (_error) {
        failed++;
      }
    }

    if (merged && tours.length > 0) {
      const { content, extension, mime } = renderExport(tours, {
        format: state.settings.format,
        creator: creator(),
        units: currentUnits(),
        name: t("mergedFileTitle", tours.length)
      });
      const date = new Date().toISOString().slice(0, 10);
      const filename = `komoot-${tours.length}-tracks-${date}.${extension}`;
      await saveFile(filename, content, mime);
      setStatus(failed === 0 ? t("statusDownloaded", filename) : t("statusMergedPartial", tours.length, tracks.length, failed), failed === 0 ? "success" : "error");
      return;
    }

    setStatus(
      failed === 0 ? t("statusDownloadedCount", tours.length) : t("statusDownloadedPartial", tours.length, tracks.length, failed),
      failed === 0 ? "success" : "error"
    );
  } finally {
    setBusy(false);
  }
}

function init() {
  document.documentElement.lang = uiLanguage() || "en";
  for (const element of document.querySelectorAll("[data-i18n]")) {
    element.textContent = t(element.dataset.i18n);
  }

  $("tab-saved").addEventListener("click", () => {
    state.tab = "saved";
    render();
  });
  $("tab-history").addEventListener("click", () => {
    state.tab = "history";
    render();
  });
  $("download-all").addEventListener("click", downloadAll);
  api.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && (changes[LIST_KEYS.saved] || changes[LIST_KEYS.history] || changes[SETTINGS_STORAGE_KEY] || changes[DETECTED_UNITS_STORAGE_KEY])) {
      load();
    }
  });

  load().catch((error) => setStatus(String(error?.message || error), "error"));
}

init();
