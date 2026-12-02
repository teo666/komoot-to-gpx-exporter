// Tour timeline (/tours/<id>/timeline/): the highlights and points of
// interest along a tour, exported as GPX waypoints.

import { SHARE_TOKEN_PARAM } from "./constants.js";
import { withShareToken } from "./tour-ref.js";

const MAX_TIMELINE_PAGES = 5;

/**
 * Returns the timeline URL of a tour from its metadata, carrying over the
 * share token of a private tour shared by link.
 * @param {Object|null} metadata - Tour metadata (`_links.timeline.href`).
 * @param {string|null} coordinatesUrl - The coordinates URL (may carry `share_token`).
 * @returns {string|null} The timeline URL, or null when unknown.
 */
export function timelineUrl(metadata, coordinatesUrl) {
  const href = metadata?._links?.timeline?.href;
  if (typeof href !== "string" || !href) {
    return null;
  }

  let shareToken = null;
  try {
    shareToken = coordinatesUrl ? new URL(coordinatesUrl).searchParams.get(SHARE_TOKEN_PARAM) : null;
  } catch (_error) {
    shareToken = null;
  }

  return withShareToken(href, shareToken);
}

/**
 * Downloads every page of a timeline (at most 5) and returns their items.
 * @param {string} url - The first page.
 * @param {(url: string) => Promise<Object>} fetchJson - JSON fetcher.
 * @returns {Promise<Array<Object>>} The timeline items, in order.
 */
export async function fetchTimelineItems(url, fetchJson) {
  const items = [];
  let next = url;
  for (let page = 0; next && page < MAX_TIMELINE_PAGES; page += 1) {
    const payload = await fetchJson(next);
    items.push(...(payload?._embedded?.items || []));
    next = payload?._links?.next?.href || null;
  }

  return items;
}

/**
 * Turns timeline items into waypoints: highlights at their mid point
 * (falling back to the start point), points of interest at their location.
 * Items without a valid position are skipped, duplicates are removed.
 * @param {Array<Object>} items - Timeline items.
 * @returns {Array<{lat: number, lng: number, ele: number|null, name: string, type: string}>}
 */
export function timelineWaypoints(items) {
  const waypoints = [];
  const seen = new Set();

  for (const item of items || []) {
    const reference = item?._embedded?.reference;
    if (!reference) {
      continue;
    }

    let position = null;
    let type = null;
    if (item.type === "highlight") {
      position = reference.mid_point || reference.start_point;
      type = "Highlight";
    } else if (item.type === "poi") {
      position = reference.location;
      type = "POI";
    }

    const lat = Number(position?.lat);
    const lng = Number(position?.lng);
    if (!type || position?.lat == null || position?.lng == null || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      continue;
    }

    const name = typeof reference.name === "string" ? reference.name.trim() : "";
    const key = `${lat},${lng},${name}`;
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    const alt = position.alt == null ? NaN : Number(position.alt);
    waypoints.push({ lat, lng, ele: Number.isFinite(alt) ? alt : null, name, type });
  }

  return waypoints;
}
