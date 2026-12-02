// Reading Komoot tour metadata (/tours/<id>/, /discover_tours/<id>,
// or the tour embedded in the page HTML) and building the format-neutral
// tour model the exporters (GPX, TCX…) work from.

import { canonicalTourUrl } from "./tour-ref.js";
import { formatDistance, formatElevation } from "./units.js";

/**
 * Returns the tour type: "tour_recorded", "tour_planned", "smart_tour"…
 * `/tours/<id>/` has a `type` field; `/discover_tours/<id>` only has it
 * inside `source`, a JSON string such as `{"type":"smart_tour",…}`.
 * @param {Object|null} metadata - Tour metadata.
 * @returns {string|null} The type, or null when unknown.
 */
export function readTourType(metadata) {
  if (typeof metadata?.type === "string" && metadata.type) {
    return metadata.type;
  }

  if (typeof metadata?.source === "string") {
    try {
      const source = JSON.parse(metadata.source);
      if (typeof source?.type === "string" && source.type) {
        return source.type;
      }
    } catch (_error) {
      // Not JSON.
    }
  }

  return null;
}

/**
 * Returns the start time of a tour in milliseconds since the epoch.
 * For recorded tours `date` is when the recording started; the `t` of each
 * coordinate is an offset in milliseconds from it.
 * @param {Object|null} metadata - Tour metadata.
 * @returns {number|null} The start time, or null when unknown.
 */
export function readStartTime(metadata) {
  const value = typeof metadata?.date === "string" ? Date.parse(metadata.date) : NaN;
  return Number.isFinite(value) ? value : null;
}

/**
 * Decides whether track points get timestamps. Recorded tours always do.
 * Planned and smart tours only carry Komoot's estimated times, which apps
 * like Strava or Garmin Connect would take for a real activity, so they
 * only get them on request.
 * @param {string|null} type - The tour type.
 * @param {Object} [options]
 * @param {boolean} [options.timesForPlanned=false] - Also add estimated times to planned tours.
 * @returns {boolean} True when timestamps should be written.
 */
export function shouldIncludeTimes(type, options = {}) {
  if (type === "tour_recorded") {
    return true;
  }

  return !!options.timesForPlanned;
}

/**
 * Converts raw coordinate items from the Komoot API into normalized track
 * points with latitude, longitude, optional elevation and optional ISO time.
 * Komoot's `t` is an offset in milliseconds from the start of the tour, so
 * times are only computed when the start time is given.
 * Items with invalid lat/lng values are dropped.
 * @param {Array<Object>} items - Raw coordinate items ({lat, lng, alt, t}).
 * @param {Object} [options]
 * @param {number|null} [options.startTime=null] - Tour start, in ms since the epoch.
 * @returns {Array<{lat: number, lng: number, ele: number|null, time: string|null}>}
 */
export function normalizeTrackPoints(items, options = {}) {
  const startTime = Number.isFinite(options.startTime) ? options.startTime : null;

  return items
    .map((item) => {
      const lat = Number(item?.lat);
      const lng = Number(item?.lng);
      if (item?.lat == null || item?.lng == null || !Number.isFinite(lat) || !Number.isFinite(lng)) {
        return null;
      }

      const alt = item.alt == null ? NaN : Number(item.alt);
      return {
        lat,
        lng,
        ele: Number.isFinite(alt) ? alt : null,
        time: offsetTime(startTime, item.t)
      };
    })
    .filter(Boolean);
}

/**
 * Adds a Komoot time offset to the start of the tour.
 * @param {number|null} startTime - Tour start, in ms since the epoch.
 * @param {*} offset - Milliseconds from the start (`t`).
 * @returns {string|null} The ISO 8601 time, or null when unknown.
 */
export function offsetTime(startTime, offset) {
  const milliseconds = offset == null ? NaN : Number(offset);
  if (startTime == null || !Number.isFinite(milliseconds) || milliseconds < 0) {
    return null;
  }

  const date = new Date(startTime + milliseconds);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/**
 * Builds the format-neutral model of a tour.
 * @param {Object} params
 * @param {Object} params.reference - The track reference (tourId, resourceName, pageUrl…).
 * @param {Array<Object>} params.items - Raw coordinate items ({lat, lng, alt, t, d}).
 * @param {Object|null} [params.metadata=null] - Tour metadata.
 * @param {string} [params.name] - Name to use (defaults to the metadata name).
 * @param {Object} [params.options] - Export options (see shouldIncludeTimes).
 * @returns {Object} The tour model.
 */
export function buildTourModel({ reference, items, metadata = null, name, options = {} }) {
  const type = readTourType(metadata);
  const startTime = readStartTime(metadata);
  const withTimes = shouldIncludeTimes(type, options);
  const metadataName = typeof metadata?.name === "string" ? metadata.name.trim() : "";
  const points = normalizeTrackPoints(items, { startTime: withTimes ? startTime : null });

  return {
    id: reference?.tourId || (metadata?.id != null ? String(metadata.id) : null),
    name: (typeof name === "string" && name.trim()) || metadataName || `komoot-tour-${reference?.tourId || "track"}`,
    type,
    sport: typeof metadata?.sport === "string" ? metadata.sport : null,
    // Only real times are written: the planned date of a planned tour is not one.
    time: withTimes && startTime != null ? new Date(startTime).toISOString() : null,
    distance: finiteOrNull(metadata?.distance),
    duration: finiteOrNull(metadata?.duration),
    elevationUp: finiteOrNull(metadata?.elevation_up ?? metadata?.uphill),
    elevationDown: finiteOrNull(metadata?.elevation_down ?? metadata?.downhill),
    url: canonicalTourUrl(reference) || reference?.pageUrl || null,
    points,
    via: readViaPoints(metadata, points),
    waypoints: []
  };
}

/**
 * Reads the points a planned tour was routed through (start, via points,
 * end) from the metadata `path`: `[{index, location: {lat, lng}}]`, where
 * `index` points into the coordinates. Recorded tours have none.
 * @param {Object|null} metadata - Tour metadata.
 * @param {Array<{ele: number|null}>} points - The track points (for elevations).
 * @returns {Array<{lat: number, lng: number, ele: number|null}>} The route points.
 */
export function readViaPoints(metadata, points = []) {
  if (!Array.isArray(metadata?.path)) {
    return [];
  }

  const via = [];
  for (const step of metadata.path) {
    const lat = Number(step?.location?.lat);
    const lng = Number(step?.location?.lng);
    if (step?.location?.lat == null || step?.location?.lng == null || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      continue;
    }

    const ele = Number.isInteger(step.index) ? points[step.index]?.ele ?? null : null;
    via.push({ lat, lng, ele });
  }

  return via.length >= 2 ? via : [];
}

/**
 * One-line, language-neutral summary of a tour:
 * "59.6 km · ↑555 m · ↓555 m · 2:45 h" (or miles and feet).
 * @param {{distance: number|null, elevationUp: number|null, elevationDown: number|null, duration: number|null}} tour
 * @param {"metric"|"imperial"} [units="metric"]
 * @returns {string} The summary (empty when nothing is known).
 */
export function formatTourSummary(tour, units = "metric") {
  const parts = [];
  if (tour.distance != null) {
    parts.push(formatDistance(tour.distance, units));
  }

  if (tour.elevationUp != null) {
    parts.push(`↑${formatElevation(tour.elevationUp, units)}`);
  }

  if (tour.elevationDown != null) {
    parts.push(`↓${formatElevation(tour.elevationDown, units)}`);
  }

  if (tour.duration != null) {
    const minutes = Math.round(tour.duration / 60);
    parts.push(`${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")} h`);
  }

  return parts.join(" · ");
}

/**
 * @param {*} value
 * @returns {number|null} The number, or null when not finite.
 */
function finiteOrNull(value) {
  const number = value == null ? NaN : Number(value);
  return Number.isFinite(number) ? number : null;
}

/**
 * The compact statistics stored with saved and history entries.
 * @param {Object|null} metadata - Tour metadata (or a collection item).
 * @returns {{distance: number|null, elevationUp: number|null, elevationDown: number|null, duration: number|null, sport: string|null, type: string|null}|null}
 *   The statistics, or null when the metadata has none.
 */
export function readTourStats(metadata) {
  if (!metadata || typeof metadata !== "object") {
    return null;
  }

  const stats = {
    distance: finiteOrNull(metadata.distance),
    elevationUp: finiteOrNull(metadata.elevation_up ?? metadata.uphill),
    elevationDown: finiteOrNull(metadata.elevation_down ?? metadata.downhill),
    duration: finiteOrNull(metadata.duration),
    sport: typeof metadata.sport === "string" ? metadata.sport : null,
    type: readTourType(metadata)
  };

  return stats.distance == null && stats.elevationUp == null && stats.duration == null ? null : stats;
}
