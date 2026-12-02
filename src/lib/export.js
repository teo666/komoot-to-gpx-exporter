// Export formats offered by the extension, on top of the tour model.

import { GPX_MIME, buildGpx } from "./gpx.js";
import { TCX_MIME, buildTcx } from "./tcx.js";

export const FORMATS = Object.freeze({
  // GPX track (default).
  "gpx-track": { extension: "gpx", mime: GPX_MIME },
  // GPX track plus a route through the planned via points.
  "gpx-track-route": { extension: "gpx", mime: GPX_MIME },
  // TCX course for Garmin Connect and Garmin devices.
  tcx: { extension: "tcx", mime: TCX_MIME }
});

/**
 * Renders tours in an export format.
 * @param {Object|Array<Object>} tours - One tour model or several.
 * @param {Object} [options]
 * @param {string} [options.format="gpx-track"] - A key of FORMATS.
 * @param {string} [options.creator] - App name and version.
 * @param {string} [options.name] - Document name for several tours.
 * @param {"metric"|"imperial"} [options.units] - Units of human-readable summaries.
 * @returns {{content: string, extension: string, mime: string}}
 */
export function renderExport(tours, options = {}) {
  const format = FORMATS[options.format] ? options.format : "gpx-track";
  const { extension, mime } = FORMATS[format];
  const content = format === "tcx"
    ? buildTcx(tours)
    : buildGpx(tours, { creator: options.creator, name: options.name, units: options.units, route: format === "gpx-track-route" });

  return { content, extension, mime };
}
