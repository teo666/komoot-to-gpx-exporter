// Export settings, stored in storage.local and shared by every Komoot tab
// (and the toolbar popup).

export const SETTINGS_STORAGE_KEY = "komootGpxSettings";

export const DEFAULT_SETTINGS = Object.freeze({
  // Add the tour's highlights and points of interest as waypoints.
  includeWaypoints: true,
  // Add Komoot's estimated times to planned and smart tours.
  timesForPlanned: false,
  // "Download all": one file per track, or one GPX with a track per tour.
  downloadAllMode: "separate",
  // File format, see FORMATS in export.js.
  format: "gpx-track",
  // Units shown in the lists and file descriptions: "auto" follows Komoot.
  units: "auto"
});

// The units Komoot uses for the user, as last seen on a komoot.com page
// ("metric" | "imperial"), for the popup.
export const DETECTED_UNITS_STORAGE_KEY = "komootGpxDetectedUnits";

// Allowed values of the settings that are a choice between options.
export const SETTING_CHOICES = Object.freeze({
  downloadAllMode: Object.freeze(["separate", "merged"]),
  format: Object.freeze(["gpx-track", "gpx-track-route", "tcx"]),
  units: Object.freeze(["auto", "metric", "imperial"])
});

/**
 * Returns a complete, valid settings object: unknown keys are dropped,
 * missing or invalid values fall back to the defaults.
 * @param {*} raw - The stored value.
 * @returns {Object} The settings.
 */
export function sanitizeSettings(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  const settings = {};

  for (const [key, fallback] of Object.entries(DEFAULT_SETTINGS)) {
    const value = source[key];
    if (typeof fallback === "boolean") {
      settings[key] = typeof value === "boolean" ? value : fallback;
    } else {
      settings[key] = SETTING_CHOICES[key]?.includes(value) ? value : fallback;
    }
  }

  return settings;
}
