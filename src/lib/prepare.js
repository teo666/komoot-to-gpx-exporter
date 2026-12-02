// Fetching what an export needs (coordinates, metadata, timeline) and
// building the tour model. Shared by the content script and the popup.

import { fetchTimelineItems, timelineUrl, timelineWaypoints } from "./timeline.js";
import { buildTourModel } from "./tour.js";

/**
 * An export failure with a stable code, translated by the caller:
 * "invalidResponse" (no coordinates) or "notEnoughPoints".
 */
export class ExportError extends Error {
  /**
   * @param {"invalidResponse"|"notEnoughPoints"} code
   */
  constructor(code) {
    super(code);
    this.name = "ExportError";
    this.code = code;
  }
}

/**
 * Fetches the coordinates, metadata and (optionally) waypoints of a track
 * and builds its tour model.
 * @param {Object} reference - Track reference (coordinatesUrl, metadataUrl, tourId, name…).
 * @param {Object} options
 * @param {(url: string) => Promise<Object>} options.fetchJson - JSON fetcher (throws on HTTP errors).
 * @param {Object} [options.settings] - Export settings (includeWaypoints, timesForPlanned).
 * @param {(tourId: string|null) => ({items: Array, name: string, tour: Object}|null)} [options.inlineFallback]
 *   Data embedded in the page, used when the API refuses the coordinates.
 * @param {(label: string, details: Object) => void} [options.onDebug] - Debug logger.
 * @returns {Promise<{tour: Object, metadata: Object|null}>} The tour model and the metadata used.
 */
export async function prepareTour(reference, { fetchJson, settings = {}, inlineFallback = null, onDebug = () => {} }) {
  let [coordinatesPayload, metadataPayload] = await Promise.all([
    fetchJson(reference.coordinatesUrl).catch((error) => ({ error })),
    reference.metadataUrl ? fetchJson(reference.metadataUrl).catch(() => null) : Promise.resolve(null)
  ]);

  // The API may refuse a tour the page itself could show (e.g. private
  // tours): fall back to the data Komoot embeds in the page HTML.
  if (!Array.isArray(coordinatesPayload?.items)) {
    const inlineTour = inlineFallback?.(reference.tourId) || null;
    if (inlineTour) {
      onDebug("download:inline-fallback", { tourId: reference.tourId, points: inlineTour.items.length });
      coordinatesPayload = { items: inlineTour.items };
      metadataPayload = metadataPayload || inlineTour.tour || { name: inlineTour.name };
    } else if (coordinatesPayload?.error) {
      throw coordinatesPayload.error;
    }
  }

  if (!Array.isArray(coordinatesPayload?.items)) {
    throw new ExportError("invalidResponse");
  }

  const tour = buildTourModel({
    reference,
    items: coordinatesPayload.items,
    metadata: metadataPayload,
    name: typeof reference.name === "string" ? reference.name.trim() : "",
    options: { timesForPlanned: !!settings.timesForPlanned }
  });
  if (tour.points.length < 2) {
    throw new ExportError("notEnoughPoints");
  }

  if (settings.includeWaypoints !== false) {
    tour.waypoints = await loadWaypoints(metadataPayload, reference, fetchJson, onDebug);
  }

  return { tour, metadata: metadataPayload };
}

/**
 * Loads the highlights and points of interest of a tour as waypoints.
 * Best effort: a failure only means a file without waypoints.
 * @returns {Promise<Array<Object>>}
 */
async function loadWaypoints(metadata, reference, fetchJson, onDebug) {
  const url = timelineUrl(metadata, reference.coordinatesUrl);
  if (!url) {
    return [];
  }

  try {
    return timelineWaypoints(await fetchTimelineItems(url, fetchJson));
  } catch (error) {
    onDebug("download:timeline-failed", { url, message: error instanceof Error ? error.message : String(error) });
    return [];
  }
}
