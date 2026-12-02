// GPX 1.1 serialization of tour models (see buildTourModel in tour.js).
// Element order follows the GPX 1.1 schema.

import { formatTourSummary } from "./tour.js";

export const GPX_MIME = "application/gpx+xml";
const DEFAULT_CREATOR = "Komoot GPX Export";

/**
 * Builds a GPX 1.1 document with one track per tour.
 * @param {Object|Array<Object>} tours - One tour model or several.
 * @param {Object} [options]
 * @param {string} [options.creator] - The `creator` attribute (app name and version).
 * @param {string} [options.name] - Document name (defaults to the tour name for a single tour).
 * @param {"metric"|"imperial"} [options.units="metric"] - Units of the <desc> summaries (coordinates and elevations are always metres).
 * @param {boolean} [options.route=false] - Also write a <rte> through the planned via points,
 *   for navigation devices that recompute the route (Garmin, Wahoo…).
 * @returns {string} The complete GPX XML document.
 */
export function buildGpx(tours, options = {}) {
  const list = Array.isArray(tours) ? tours : [tours];
  const single = list.length === 1 ? list[0] : null;
  const name = options.name || single?.name || "Komoot tours";

  const metadata = [
    element("name", name),
    single ? optionalElement("desc", formatTourSummary(single, options.units)) : "",
    single?.url ? linkElement(single.url) : "",
    optionalElement("time", single?.time),
    boundsElement(list.flatMap((tour) => tour.points))
  ].join("");

  const waypoints = list.flatMap((tour) => tour.waypoints || []).map(waypointElement).join("");
  const routes = options.route ? list.filter((tour) => tour.via?.length >= 2).map(routeElement).join("") : "";
  const tracks = list.map((tour) => trackElement(tour, options.units)).join("");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<gpx version="1.1" creator="${escapeXml(options.creator || DEFAULT_CREATOR)}" xmlns="http://www.topografix.com/GPX/1/1">`,
    `<metadata>${metadata}</metadata>`,
    waypoints,
    routes,
    tracks,
    "</gpx>"
  ].join("");
}

/**
 * One <trk> with a single segment.
 * @param {Object} tour - A tour model.
 * @param {"metric"|"imperial"} [units] - Units of the summary.
 * @returns {string}
 */
function trackElement(tour, units) {
  const points = tour.points
    .map((point) => `<trkpt lat="${point.lat}" lon="${point.lng}">${optionalElement("ele", point.ele)}${optionalElement("time", point.time)}</trkpt>`)
    .join("");

  return [
    "<trk>",
    element("name", tour.name),
    optionalElement("desc", formatTourSummary(tour, units)),
    tour.url ? linkElement(tour.url) : "",
    optionalElement("type", tour.sport),
    `<trkseg>${points}</trkseg>`,
    "</trk>"
  ].join("");
}

/**
 * One <rte> through the planned start, via points and end.
 * @param {Object} tour - A tour model with `via` points.
 * @returns {string}
 */
function routeElement(tour) {
  const points = tour.via
    .map((point) => `<rtept lat="${point.lat}" lon="${point.lng}">${optionalElement("ele", point.ele)}</rtept>`)
    .join("");

  return [
    "<rte>",
    element("name", tour.name),
    tour.url ? linkElement(tour.url) : "",
    optionalElement("type", tour.sport),
    points,
    "</rte>"
  ].join("");
}

/**
 * One <wpt> (highlights, points of interest).
 * @param {{lat: number, lng: number, ele?: number|null, name?: string, desc?: string, type?: string}} waypoint
 * @returns {string}
 */
function waypointElement(waypoint) {
  return [
    `<wpt lat="${waypoint.lat}" lon="${waypoint.lng}">`,
    optionalElement("ele", waypoint.ele),
    optionalElement("name", waypoint.name),
    optionalElement("desc", waypoint.desc),
    optionalElement("type", waypoint.type),
    "</wpt>"
  ].join("");
}

/**
 * @param {string} href
 * @returns {string} A <link> to the Komoot page.
 */
function linkElement(href) {
  return `<link href="${escapeXml(href)}"><text>komoot</text></link>`;
}

/**
 * @param {Array<{lat: number, lng: number}>} points
 * @returns {string} The <bounds> of the points, or "" without points.
 */
function boundsElement(points) {
  if (points.length === 0) {
    return "";
  }

  let minLat = Infinity;
  let minLon = Infinity;
  let maxLat = -Infinity;
  let maxLon = -Infinity;
  for (const { lat, lng } of points) {
    minLat = Math.min(minLat, lat);
    maxLat = Math.max(maxLat, lat);
    minLon = Math.min(minLon, lng);
    maxLon = Math.max(maxLon, lng);
  }

  return `<bounds minlat="${minLat}" minlon="${minLon}" maxlat="${maxLat}" maxlon="${maxLon}"/>`;
}

/**
 * @param {string} name
 * @param {*} value
 * @returns {string} The element with escaped text.
 */
function element(name, value) {
  return `<${name}>${escapeXml(value)}</${name}>`;
}

/**
 * @param {string} name
 * @param {*} value
 * @returns {string} The element, or "" when the value is null or empty.
 */
function optionalElement(name, value) {
  return value == null || value === "" ? "" : element(name, value);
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
