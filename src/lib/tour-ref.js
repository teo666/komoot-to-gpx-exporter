// Komoot URLs and tour ids: parsing page URLs, user input and API links,
// and building the API references (coordinates + metadata) of a tour.
// Pure functions: the page URL is always passed in.

import {
  API_BASE,
  API_VERSION,
  DISCOVER_TOUR_PATTERN,
  DISCOVERY_PATTERN,
  FOCUSED_TOUR_PARAM,
  SHARE_TOKEN_PARAM
} from "./constants.js";

/**
 * Resolves a relative or absolute URL string against a base URL.
 * @param {string} url - The URL to resolve.
 * @param {string} [base] - The base URL (defaults to the current page).
 * @returns {string|null} The absolute URL, or null on failure.
 */
export function toAbsoluteUrl(url, base = globalThis.location?.href) {
  if (typeof url !== "string" || !url.trim()) {
    return null;
  }

  try {
    return new URL(url, base).href;
  } catch (_error) {
    return null;
  }
}

/**
 * Reads the share token of a private tour shared by link.
 * @param {URL} url - A Komoot page URL.
 * @returns {string|null} The token, or null when absent or malformed.
 */
export function readShareToken(url) {
  const token = url.searchParams.get(SHARE_TOKEN_PARAM);
  return token && /^[A-Za-z0-9_-]+$/.test(token) ? token : null;
}

/**
 * Adds the share token to a Komoot API URL, so that private tours shared
 * by link can be read without being logged in.
 * @param {string|null} url - The API URL.
 * @param {string|null} shareToken - The token, if any.
 * @returns {string|null} The URL with the token, or the URL unchanged.
 */
export function withShareToken(url, shareToken) {
  if (!url || !shareToken) {
    return url;
  }

  try {
    const parsed = new URL(url);
    parsed.searchParams.set(SHARE_TOKEN_PARAM, shareToken);
    return parsed.href;
  } catch (_error) {
    return url;
  }
}

/**
 * Returns the tour open according to a page URL:
 * - the `focusedTour` query parameter of discover pages (desktop layout);
 * - `/smarttour/<id>/…` pages (opened from lists on narrow screens);
 * - `/tour/<id>` pages (regular tours).
 * List pages without any of these have no open tour.
 * A `share_token` parameter (private tours shared by link) is kept along.
 * @param {string} href - The page URL.
 * @returns {{rawId: string, kind: "discover"|"tour", shareToken: string|null}|null} The open tour, or null.
 */
export function readPageTour(href) {
  let url;
  try {
    url = new URL(href);
  } catch (_error) {
    return null;
  }

  const shareToken = readShareToken(url);

  const focused = url.searchParams.get(FOCUSED_TOUR_PARAM);
  if (focused && /^e?\d+$/i.test(focused)) {
    return { rawId: focused.toLowerCase(), kind: "discover", shareToken };
  }

  const smartTour = url.pathname.match(/\/smarttour\/(e?\d+)(?:[/?#]|$)/i);
  if (smartTour) {
    return { rawId: smartTour[1].toLowerCase(), kind: "discover", shareToken };
  }

  const tour = url.pathname.match(/\/tour\/(e?\d+)(?:[/?#]|$)/i);
  if (tour) {
    const rawId = tour[1].toLowerCase();
    return { rawId, kind: rawId.startsWith("e") ? "discover" : "tour", shareToken };
  }

  return null;
}

/**
 * Tells whether a page lists many tours (discover lists/maps, collections),
 * so that inline data and network responses do not describe one open tour.
 * @param {string} pathname - The page path.
 * @returns {boolean} True on /discover/ and /collection/ pages.
 */
export function isListPath(pathname) {
  return /\/(?:discover|collection)(?:[/?#]|$)/i.test(pathname);
}

/**
 * Builds a track reference from a Komoot tour id.
 *
 * Discover ids (the `focusedTour` URL parameter) come in two flavours:
 * - "e984826729": editorial tour, coordinates under /tours/984826729/;
 * - "37406527": smart tour, coordinates under /smart_tours/37406527/.
 * Their metadata (name) is always available at /discover_tours/<id>.
 * Regular tours (komoot.com/tour/123) use /tours/123/ for both.
 *
 * @param {string} rawId - The tour id, optionally prefixed with "e".
 * @param {"discover"|"tour"} [kind="discover"] - How to interpret a numeric id.
 * @param {string|null} [shareToken=null] - Share token of a private tour shared by link.
 * @param {string|null} [pageUrl=null] - The Komoot page the tour comes from.
 * @returns {Object|null} A track reference, or null for unknown id formats.
 */
export function buildReferenceFromTourId(rawId, kind = "discover", shareToken = null, pageUrl = null) {
  const text = String(rawId).trim().toLowerCase();
  const match = text.match(/^(e?)(\d+)$/);
  if (!match) {
    return null;
  }

  const isEditorial = match[1] === "e";
  const tourId = match[2];

  if (kind === "tour" && !isEditorial) {
    return {
      coordinatesUrl: withShareToken(`${API_BASE}/tours/${tourId}/coordinates`, shareToken),
      metadataUrl: withShareToken(`${API_BASE}/tours/${tourId}/`, shareToken),
      resourceName: "tours",
      tourId,
      name: "",
      pageUrl
    };
  }

  const resourceName = isEditorial ? "tours" : "smart_tours";
  return {
    coordinatesUrl: withShareToken(`${API_BASE}/${resourceName}/${tourId}/coordinates`, shareToken),
    metadataUrl: withShareToken(`${API_BASE}/discover_tours/${text}`, shareToken),
    resourceName,
    tourId,
    name: "",
    pageUrl
  };
}

/**
 * Turns user input into the tour ids to try, in order:
 * - "e984826729" or ?focusedTour=…: a discover tour;
 * - ".../tour/984826729": a regular tour;
 * - a bare "984826729": ambiguous, so first a regular tour, then a smart tour.
 * Links of private tours keep their `share_token`.
 * @param {string} value - The raw input.
 * @returns {Array<{rawId: string, kind: "discover"|"tour", shareToken?: string|null}>} Candidates (empty if invalid).
 */
export function parseTourIdInput(value) {
  const text = String(value || "").trim();
  if (!text) {
    return [];
  }

  const idPattern = /^e?\d+$/i;
  if (idPattern.test(text)) {
    return /^e/i.test(text)
      ? [{ rawId: text, kind: "discover" }]
      : [{ rawId: text, kind: "tour" }, { rawId: text, kind: "discover" }];
  }

  try {
    const url = new URL(text);
    const shareToken = readShareToken(url);
    const focused = url.searchParams.get(FOCUSED_TOUR_PARAM);
    if (focused && idPattern.test(focused)) {
      return [{ rawId: focused, kind: "discover", shareToken }];
    }

    const tourMatch = url.pathname.match(/\/tours?\/(e?\d+)(?:[/?#]|$)/i);
    if (tourMatch) {
      return [{ rawId: tourMatch[1], kind: /^e/i.test(tourMatch[1]) ? "discover" : "tour", shareToken }];
    }

    const discoverMatch = url.pathname.match(/\/(?:smarttour|discover_tours)\/(e?\d+)(?:[/?#]|$)/i);
    if (discoverMatch) {
      return [{ rawId: discoverMatch[1], kind: "discover", shareToken }];
    }
  } catch (_error) {
    // Not a URL: fall through.
  }

  return [];
}

/**
 * Extracts the tour identifier from a discover-tour API URL.
 * @param {string} url - The URL to extract the tour ID from.
 * @param {string} [base] - Base URL for relative links.
 * @returns {string|null} The tour ID (e.g. "e984826729"), or null if the URL does not match.
 */
export function extractDiscoverTourId(url, base) {
  const normalized = toAbsoluteUrl(url, base);
  if (!normalized) {
    return null;
  }

  try {
    const parsedUrl = new URL(normalized);
    const pathMatch = parsedUrl.pathname.match(new RegExp(`^/api/${API_VERSION}/discover_tours/(e?\\d+)/?$`, "i"));
    if (pathMatch?.[1]) {
      return pathMatch[1];
    }
  } catch (_error) {
    // Keep the regex fallback below.
  }

  return normalized.match(DISCOVER_TOUR_PATTERN)?.[1] || null;
}

/**
 * Parses a Komoot coordinates API URL to extract the resource name, tour ID,
 * and full coordinates URL.
 * @param {string} url - The coordinates URL (absolute or relative).
 * @param {string} [base] - Base URL for relative links.
 * @returns {{coordinatesUrl: string, resourceName: string|null, tourId: string|null}|null}
 */
export function parseCoordinatesUrl(url, base) {
  const absolute = toAbsoluteUrl(url, base);
  if (!absolute) {
    return null;
  }

  const match = absolute.match(DISCOVERY_PATTERN);
  if (!match) {
    return { coordinatesUrl: absolute, resourceName: null, tourId: null };
  }

  return {
    coordinatesUrl: match[0],
    resourceName: match[1],
    tourId: match[2]
  };
}

/**
 * Returns the public komoot.com page of a tour, without share token (the
 * link ends up in files that may be shared with others).
 * @param {{resourceName?: string|null, tourId?: string|null}} reference - A track reference.
 * @returns {string|null} The page URL, or null without a tour id.
 */
export function canonicalTourUrl(reference) {
  if (!reference?.tourId) {
    return null;
  }

  const path = reference.resourceName === "smart_tours" ? "smarttour" : "tour";
  return `https://www.komoot.com/${path}/${reference.tourId}`;
}

/**
 * Returns the komoot.com page of a saved track, to open it again later.
 * Unlike canonicalTourUrl, it keeps the share token: the link stays in the
 * user's own lists, and a private tour shared by link needs it.
 * @param {{coordinatesUrl?: string, resourceName?: string|null, tourId?: string|null}} track - A saved or history entry.
 * @returns {string|null} The page URL, or null without a tour id.
 */
export function tourPageUrl(track) {
  const url = canonicalTourUrl(track);
  if (!url) {
    return null;
  }

  let shareToken = null;
  try {
    shareToken = track.coordinatesUrl ? readShareToken(new URL(track.coordinatesUrl)) : null;
  } catch (_error) {
    shareToken = null;
  }

  return withShareToken(url, shareToken);
}
