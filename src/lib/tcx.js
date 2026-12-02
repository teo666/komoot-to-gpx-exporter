// TCX (Garmin Training Center v2) course export: the format Garmin
// Connect and Garmin devices import as a "Course", with the highlights as
// course points.

import { escapeXml } from "./gpx.js";
import { haversine } from "./profile.js";

export const TCX_MIME = "application/vnd.garmin.tcx+xml";
const COURSE_NAME_MAX = 15;
const COURSE_POINT_NAME_MAX = 10;
// Speed used for synthetic times when a tour has no duration (5 km/h).
const FALLBACK_SPEED_MPS = 5000 / 3600;

/**
 * Builds a TCX document with one course per tour.
 * Trackpoints need a time: real times are used when the tour has them,
 * otherwise times are spread over the tour duration by distance, starting
 * at `options.now`.
 * @param {Object|Array<Object>} tours - One tour model or several.
 * @param {Object} [options]
 * @param {Date} [options.now] - Start of synthetic times (defaults to now).
 * @returns {string} The TCX XML document.
 */
export function buildTcx(tours, options = {}) {
  const list = Array.isArray(tours) ? tours : [tours];
  const now = options.now instanceof Date ? options.now : new Date();
  const courses = list.map((tour) => courseElement(tour, now)).join("");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2 http://www.garmin.com/xmlschemas/TrainingCenterDatabasev2.xsd">',
    `<Courses>${courses}</Courses>`,
    "</TrainingCenterDatabase>"
  ].join("");
}

/**
 * @param {Object} tour - A tour model.
 * @param {Date} now - Start of synthetic times.
 * @returns {string} One <Course>.
 */
function courseElement(tour, now) {
  const points = withDistanceAndTime(tour, now);
  const first = points[0];
  const last = points.at(-1);
  const totalDistance = last?.distance ?? 0;
  const totalSeconds = points.length > 1 ? (Date.parse(last.time) - Date.parse(first.time)) / 1000 : 0;

  const lap = points.length === 0 ? "" : [
    "<Lap>",
    `<TotalTimeSeconds>${round(totalSeconds, 1)}</TotalTimeSeconds>`,
    `<DistanceMeters>${round(totalDistance, 1)}</DistanceMeters>`,
    positionElement("BeginPosition", first),
    optionalNumber("BeginAltitudeMeters", first.ele),
    positionElement("EndPosition", last),
    optionalNumber("EndAltitudeMeters", last.ele),
    "<Intensity>Active</Intensity>",
    "</Lap>"
  ].join("");

  const trackpoints = points
    .map((point) => [
      "<Trackpoint>",
      `<Time>${point.time}</Time>`,
      positionElement("Position", point),
      optionalNumber("AltitudeMeters", point.ele),
      `<DistanceMeters>${round(point.distance, 1)}</DistanceMeters>`,
      "</Trackpoint>"
    ].join(""))
    .join("");

  const coursePoints = (tour.waypoints || [])
    .map((waypoint) => coursePointElement(waypoint, points))
    .join("");

  return [
    "<Course>",
    `<Name>${escapeXml(truncate(tour.name, COURSE_NAME_MAX) || "Komoot")}</Name>`,
    lap,
    points.length ? `<Track>${trackpoints}</Track>` : "",
    `<Notes>${escapeXml([tour.name, tour.url].filter(Boolean).join(" – "))}</Notes>`,
    coursePoints,
    "</Course>"
  ].join("");
}

/**
 * Adds the cumulative distance and a time to every point.
 * @param {Object} tour - A tour model.
 * @param {Date} now - Start of synthetic times.
 * @returns {Array<Object>} Points with `distance` (m) and `time` (ISO).
 */
function withDistanceAndTime(tour, now) {
  let distance = 0;
  const points = tour.points.map((point, index) => {
    if (index > 0) {
      distance += haversine(tour.points[index - 1], point);
    }

    return { ...point, distance };
  });

  if (points.length > 0 && points.every((point) => point.time)) {
    return points;
  }

  // Synthetic times, spread by distance over the tour duration.
  const start = Math.floor(now.getTime() / 1000) * 1000;
  const duration = tour.duration > 0 ? tour.duration : distance / FALLBACK_SPEED_MPS;
  return points.map((point) => ({
    ...point,
    time: new Date(start + Math.round((distance > 0 ? point.distance / distance : 0) * duration) * 1000).toISOString()
  }));
}

/**
 * A highlight or POI as a course point, at the time of the closest track point.
 * @param {{lat: number, lng: number, ele: number|null, name: string}} waypoint
 * @param {Array<Object>} points - Track points with times.
 * @returns {string} One <CoursePoint>, or "" without track.
 */
function coursePointElement(waypoint, points) {
  if (points.length === 0) {
    return "";
  }

  let closest = points[0];
  let best = Infinity;
  for (const point of points) {
    const distance = haversine(point, waypoint);
    if (distance < best) {
      best = distance;
      closest = point;
    }
  }

  return [
    "<CoursePoint>",
    `<Name>${escapeXml(truncate(waypoint.name, COURSE_POINT_NAME_MAX) || "Point")}</Name>`,
    `<Time>${closest.time}</Time>`,
    positionElement("Position", waypoint),
    optionalNumber("AltitudeMeters", waypoint.ele),
    "<PointType>Generic</PointType>",
    waypoint.name ? `<Notes>${escapeXml(waypoint.name)}</Notes>` : "",
    "</CoursePoint>"
  ].join("");
}

/**
 * @param {string} name
 * @param {{lat: number, lng: number}} point
 * @returns {string}
 */
function positionElement(name, point) {
  return `<${name}><LatitudeDegrees>${point.lat}</LatitudeDegrees><LongitudeDegrees>${point.lng}</LongitudeDegrees></${name}>`;
}

/**
 * @param {string} name
 * @param {number|null} value
 * @returns {string} The element, or "" without a value.
 */
function optionalNumber(name, value) {
  return Number.isFinite(value) ? `<${name}>${value}</${name}>` : "";
}

/**
 * Cuts a text to a number of characters (TCX limits names), without
 * splitting emoji, and collapses whitespace (TCX names are tokens).
 * @param {string} value
 * @param {number} max
 * @returns {string}
 */
export function truncate(value, max) {
  return Array.from(String(value ?? "").replace(/\s+/g, " ").trim()).slice(0, max).join("").trim();
}

/**
 * @param {number} value
 * @param {number} decimals
 * @returns {number}
 */
function round(value, decimals) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}
