// Data Komoot embeds in the page HTML: coordinates links in inline scripts
// and the server-side props passed to `kmtBoot.setProps("<json>")`.

import { DISCOVERY_PATTERN, TRACK_RESOURCES } from "./constants.js";

const KMT_PROPS_MARKER = "kmtBoot.setProps(";

/**
 * Finds the first coordinates URL of a real track (tours, smart tours) in
 * script sources.
 * @param {Iterable<string>} sources - Inline script contents.
 * @returns {{coordinatesUrl: string, resourceName: string, tourId: string}|null}
 */
export function findCoordinatesUrl(sources) {
  const pattern = new RegExp(DISCOVERY_PATTERN.source, "gi");

  for (const source of sources) {
    if (!source) {
      continue;
    }

    const normalized = source.replace(/\\\//g, "/");
    pattern.lastIndex = 0;
    let match;
    while ((match = pattern.exec(normalized))) {
      if (TRACK_RESOURCES.has(match[1].toLowerCase())) {
        return { coordinatesUrl: match[0], resourceName: match[1], tourId: match[2] };
      }
    }
  }

  return null;
}

/**
 * Parses the props Komoot passes to `kmtBoot.setProps("<json>")`.
 * @param {Iterable<string>} sources - Inline script contents.
 * @returns {Array<Object>} The parsed props of every matching script.
 */
export function readKmtProps(sources) {
  const result = [];

  for (const source of sources) {
    const start = source ? source.indexOf(KMT_PROPS_MARKER) : -1;
    if (start < 0) {
      continue;
    }

    const literal = readStringLiteral(source, start + KMT_PROPS_MARKER.length);
    if (!literal) {
      continue;
    }

    try {
      result.push(JSON.parse(JSON.parse(literal)));
    } catch (_error) {
      // Not the JSON we expect: skip it.
    }
  }

  return result;
}

/**
 * Reads a tour embedded in the page props at `page._embedded.tour`.
 * @param {Iterable<string>} sources - Inline script contents.
 * @param {string|null} tourId - The numeric tour id the data must belong to.
 * @returns {{items: Array<Object>, name: string, tour: Object}|null} The coordinates, name and raw tour, or null.
 */
export function findInlineTour(sources, tourId) {
  if (!tourId) {
    return null;
  }

  for (const props of readKmtProps(sources)) {
    const tour = props?.page?._embedded?.tour;
    const items = tour?._embedded?.coordinates?.items;
    if (String(tour?.id) === String(tourId) && Array.isArray(items)) {
      return { items, name: typeof tour.name === "string" ? tour.name.trim() : "", tour };
    }
  }

  return null;
}

/**
 * Extracts a double-quoted string literal (quotes included) starting at
 * the given index, without a regex: the literal can be megabytes long.
 * @param {string} source - The script source.
 * @param {number} index - Index of the opening quote.
 * @returns {string|null} The literal, or null if there is none.
 */
export function readStringLiteral(source, index) {
  if (source[index] !== '"') {
    return null;
  }

  for (let i = index + 1; i < source.length; i += 1) {
    if (source[i] === "\\") {
      i += 1;
    } else if (source[i] === '"') {
      return source.slice(index, i + 1);
    }
  }

  return null;
}
