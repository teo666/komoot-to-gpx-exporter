// GPX 1.1 generation from Komoot coordinates.

/**
 * Converts raw coordinate items from the Komoot API into normalized track points
 * with latitude, longitude, optional elevation, and optional ISO timestamp.
 * Filters out items with invalid lat/lng values.
 * @param {Array<Object>} items - Raw coordinate items from the API response.
 * @returns {Array<{lat: number, lng: number, ele: number|null, time: string|null}>}
 */
export function normalizeTrackPoints(items) {
  return items
    .map((item) => {
      const lat = Number(item?.lat);
      const lng = Number(item?.lng);
      const ele = Number.isFinite(Number(item?.alt)) ? Number(item.alt) : null;
      const time = toIsoTime(item?.t);

      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        return null;
      }

      return { lat, lng, ele, time };
    })
    .filter(Boolean);
}

/**
 * Converts a numeric timestamp (seconds or milliseconds) to an ISO 8601 string.
 * Handles both Unix seconds (>1e9) and milliseconds (>1e11) formats.
 * @param {*} value - The timestamp value to convert.
 * @returns {string|null} The ISO date string, or null if the value is not a valid timestamp.
 */
export function toIsoTime(value) {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue) || numericValue <= 0) {
    return null;
  }

  let milliseconds;
  if (numericValue > 100000000000) {
    milliseconds = numericValue;
  } else if (numericValue > 1000000000) {
    milliseconds = numericValue * 1000;
  } else {
    return null;
  }

  const date = new Date(milliseconds);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date.toISOString();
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
