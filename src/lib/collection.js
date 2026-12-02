// Komoot collections (komoot.com/collection/<id>): the list of tours they
// contain, from /collections/<id>/compilation/.

import { API_BASE } from "./constants.js";
import { readTourStats } from "./tour.js";
import { canonicalTourUrl } from "./tour-ref.js";

const PAGE_SIZE = 50;
const MAX_PAGES = 10;

/**
 * Returns the id of the collection a page shows.
 * @param {string} href - The page URL.
 * @returns {string|null} The collection id, or null on other pages.
 */
export function readPageCollection(href) {
  try {
    return new URL(href).pathname.match(/\/collection\/(\d+)(?:[/?#]|$)/i)?.[1] || null;
  } catch (_error) {
    return null;
  }
}

/**
 * URL of the first page of a collection's content.
 * @param {string} collectionId
 * @returns {string}
 */
export function compilationUrl(collectionId) {
  return `${API_BASE}/collections/${collectionId}/compilation/?page=0&limit=${PAGE_SIZE}`;
}

/**
 * Downloads every page of a collection (following `_links.next`, at most
 * 10 pages) and returns the track references of its tours, in order.
 * Highlights and other non-tour items are skipped.
 * @param {string} collectionId
 * @param {(url: string) => Promise<Object>} fetchJson - JSON fetcher.
 * @returns {Promise<Array<Object>>} Track references.
 */
export async function fetchCollectionTours(collectionId, fetchJson) {
  const items = [];
  let next = compilationUrl(collectionId);
  for (let page = 0; next && page < MAX_PAGES; page += 1) {
    const payload = await fetchJson(next);
    items.push(...(payload?._embedded?.items || []));
    next = payload?._links?.next?.href || null;
  }

  return collectionTourReferences(items);
}

/**
 * Turns collection items into track references (regular tours: planned or
 * recorded), keeping their name and statistics.
 * @param {Array<Object>} items - Compilation items.
 * @returns {Array<Object>} Track references, without duplicates.
 */
export function collectionTourReferences(items) {
  const references = [];
  const seen = new Set();

  for (const item of items) {
    const tourId = item?.id == null ? "" : String(item.id);
    if (!/^tour_/.test(item?.type || "") || !/^\d+$/.test(tourId) || seen.has(tourId)) {
      continue;
    }

    seen.add(tourId);
    const reference = {
      coordinatesUrl: `${API_BASE}/tours/${tourId}/coordinates`,
      metadataUrl: `${API_BASE}/tours/${tourId}/`,
      resourceName: "tours",
      tourId,
      name: typeof item.name === "string" ? item.name.trim() : "",
      stats: readTourStats(item)
    };
    reference.pageUrl = canonicalTourUrl(reference);
    references.push(reference);
  }

  return references;
}
