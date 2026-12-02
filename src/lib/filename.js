// Download file names, safe on Windows, macOS, Linux and Android and
// accepted by chrome.downloads / browser.downloads.

const MAX_BASE_LENGTH = 150;
const FALLBACK_BASE = "komoot-tour";
const RESERVED_WINDOWS_NAMES = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])$/i;

/**
 * Turns a tour name into a safe file name.
 * - characters forbidden on Windows and control characters become spaces;
 * - spaces are collapsed, leading/trailing dots and spaces are removed
 *   (Windows drops them, Chrome rejects them);
 * - the name is cut at 150 characters without splitting emoji or other
 *   characters outside the Basic Multilingual Plane;
 * - Windows device names (CON, NUL, COM1…) get a leading underscore.
 * @param {string} name - The raw tour name.
 * @param {string} [extension="gpx"] - The file extension, without dot.
 * @returns {string} The file name.
 */
export function buildFileName(name, extension = "gpx") {
  const cleaned = String(name ?? "")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ");

  let base = trimEdges(cleaned);
  const characters = Array.from(base);
  if (characters.length > MAX_BASE_LENGTH) {
    base = trimEdges(characters.slice(0, MAX_BASE_LENGTH).join(""));
  }

  if (!base) {
    base = FALLBACK_BASE;
  }

  if (RESERVED_WINDOWS_NAMES.test(base.split(".")[0])) {
    base = `_${base}`;
  }

  return `${base}.${extension}`;
}

/**
 * Removes leading and trailing spaces and dots.
 * @param {string} value
 * @returns {string}
 */
function trimEdges(value) {
  return value.replace(/^[\s.]+|[\s.]+$/g, "");
}

/**
 * Fallback file name built from the tour id, used when the browser rejects
 * the one built from the tour name.
 * @param {string|null} tourId - The tour id.
 * @param {string} [extension="gpx"] - The file extension, without dot.
 * @returns {string} The file name.
 */
export function fallbackFileName(tourId, extension = "gpx") {
  return `${FALLBACK_BASE}-${tourId || "track"}.${extension}`;
}
