// Reading Komoot tour metadata (/tours/<id>/, /discover_tours/<id>,
// or the tour embedded in the page HTML).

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
