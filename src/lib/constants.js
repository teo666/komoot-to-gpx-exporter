// Komoot API and page conventions shared by the content script, the popup
// and the tests.

export const API_VERSION = "v007";
export const API_BASE = `https://api.komoot.de/${API_VERSION}`;
export const FOCUSED_TOUR_PARAM = "focusedTour";
export const SHARE_TOKEN_PARAM = "share_token";

// A coordinates endpoint: https://api.komoot.de/v007/<resource>/<id>/coordinates[?…]
export const DISCOVERY_PATTERN = new RegExp(`https://api\\.komoot\\.de/${API_VERSION}/([^"'\\\\\\s<]+)/(\\d+)/coordinates(?:\\?[^"'\\\\\\s<>]*)?`, "i");
export const DISCOVER_TOUR_PATTERN = new RegExp(`/api/${API_VERSION}/discover_tours/(e?\\d+)/?(?:[?#]|$)`, "i");

// Resources whose /coordinates is a real track (highlights expose a single point).
export const TRACK_RESOURCES = new Set(["tours", "smart_tours"]);
