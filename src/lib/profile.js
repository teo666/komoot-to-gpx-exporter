// Elevation profile (sparkline) of a track.

/**
 * Downsamples the elevations of a track to a fixed number of values,
 * spaced by distance along the track (so stops do not stretch the line).
 * @param {Array<{lat: number, lng: number, ele: number|null}>} points - Track points.
 * @param {number} [samples=64] - Number of values.
 * @returns {{values: Array<number>, min: number, max: number}|null} The profile, or null without elevations.
 */
export function buildElevationProfile(points, samples = 64) {
  const withElevation = points.filter((point) => Number.isFinite(point.ele));
  if (withElevation.length < 2) {
    return null;
  }

  const cumulative = [0];
  for (let i = 1; i < withElevation.length; i += 1) {
    cumulative.push(cumulative[i - 1] + haversine(withElevation[i - 1], withElevation[i]));
  }

  const total = cumulative.at(-1);
  const values = [];
  let index = 0;
  for (let sample = 0; sample < samples; sample += 1) {
    const target = total * (sample / (samples - 1));
    while (index < cumulative.length - 1 && cumulative[index + 1] < target) {
      index += 1;
    }

    values.push(withElevation[index].ele);
  }

  return { values, min: Math.min(...values), max: Math.max(...values) };
}

/**
 * SVG path of a profile: the line and the closed area under it.
 * @param {{values: Array<number>, min: number, max: number}} profile
 * @param {number} width - Drawing width.
 * @param {number} height - Drawing height.
 * @returns {{line: string, area: string}} Path data.
 */
export function profilePaths(profile, width, height) {
  const range = profile.max - profile.min || 1;
  const step = width / (profile.values.length - 1);
  const coordinates = profile.values.map((value, index) => {
    const x = round(index * step);
    // Keep 1px of margin so the stroke is not clipped.
    const y = round(1 + (height - 2) * (1 - (value - profile.min) / range));
    return `${x},${y}`;
  });

  const line = `M${coordinates.join("L")}`;
  return { line, area: `${line}L${round(width)},${height}L0,${height}Z` };
}

/**
 * Great-circle distance in metres.
 * @param {{lat: number, lng: number}} a
 * @param {{lat: number, lng: number}} b
 * @returns {number}
 */
export function haversine(a, b) {
  const toRadians = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toRadians;
  const dLng = (b.lng - a.lng) * toRadians;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toRadians) * Math.cos(b.lat * toRadians) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * @param {number} value
 * @returns {number} The value with at most one decimal.
 */
function round(value) {
  return Math.round(value * 10) / 10;
}
