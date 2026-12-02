// Download file names.

/**
 * Sanitizes a track name into a safe filename with a .gpx extension.
 * Strips invalid filesystem characters and truncates to 251 characters.
 * @param {string} name - The raw track name.
 * @returns {string} The sanitized filename ending in .gpx.
 */
export function buildFileName(name) {
  const sanitized = name
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const baseName = sanitized || "komoot-tour";
  return `${baseName.slice(0, 251)}.gpx`;
}
