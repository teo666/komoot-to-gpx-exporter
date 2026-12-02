// GPX 1.1 generation from Komoot coordinates.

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
 * Builds a GPX 1.1 XML string from a track name, an array of track points,
 * and an optional source URL for the metadata link.
 * @param {Object} params
 * @param {string} params.name - The track/route name.
 * @param {Array<{lat: number, lng: number, ele: number|null, time: string|null}>} params.trackPoints - Ordered track points.
 * @param {string} params.sourceUrl - The originating Komoot page URL.
 * @returns {string} The complete GPX XML document as a string.
 */
export function buildGpx({ name, trackPoints, sourceUrl }) {
  const metadataName = escapeXml(name);
  const escapedSourceUrl = escapeXml(sourceUrl);

  const segments = trackPoints
    .map((point) => {
      const ele = point.ele == null ? "" : `<ele>${point.ele}</ele>`;
      const time = point.time == null ? "" : `<time>${point.time}</time>`;

      return `<trkpt lat="${point.lat}" lon="${point.lng}">${ele}${time}</trkpt>`;
    })
    .join("");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="Komoot GPX Export" xmlns="http://www.topografix.com/GPX/1/1">',
    `<metadata><name>${metadataName}</name><link href="${escapedSourceUrl}" /></metadata>`,
    `<trk><name>${metadataName}</name><trkseg>${segments}</trkseg></trk>`,
    '</gpx>'
  ].join("");
}

/**
 * Escapes special XML characters (&, <, >, ", ') in a string.
 * @param {*} value - The value to escape (coerced to string).
 * @returns {string} The XML-safe string.
 */
export function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}
