// Units shown to the user (lists, popup, file descriptions). Exported
// files always store metres, as GPX and TCX require.

const METERS_PER_MILE = 1609.344;
const FEET_PER_METER = 3.28084;
// Countries that use miles and feet.
const IMPERIAL_REGIONS = new Set(["US", "LR", "MM"]);

/**
 * Reads the unit preference Komoot puts in the page props
 * (`kmtx.session.metric`, from the account settings or the session).
 * @param {Array<Object>} propsList - Parsed kmtBoot props.
 * @returns {"metric"|"imperial"|null} The units, or null when not found.
 */
export function readKomootUnits(propsList) {
  for (const props of propsList || []) {
    const metric = props?.kmtx?.session?.metric;
    if (typeof metric === "boolean") {
      return metric ? "metric" : "imperial";
    }
  }

  return null;
}

/**
 * Guesses the units from a language tag (en-US → imperial).
 * @param {string|undefined} locale - e.g. "it", "en-US".
 * @returns {"metric"|"imperial"}
 */
export function unitsFromLocale(locale) {
  try {
    const region = new Intl.Locale(locale || "en").maximize().region;
    return IMPERIAL_REGIONS.has(region) ? "imperial" : "metric";
  } catch (_error) {
    return "metric";
  }
}

/**
 * Picks the units to use: the setting, or with "auto" the preference read
 * from Komoot, or the browser language.
 * @param {"auto"|"metric"|"imperial"} setting
 * @param {"metric"|"imperial"|null} detected - From readKomootUnits.
 * @param {string|undefined} locale - Browser UI language.
 * @returns {"metric"|"imperial"}
 */
export function resolveUnits(setting, detected, locale) {
  if (setting === "metric" || setting === "imperial") {
    return setting;
  }

  if (detected === "metric" || detected === "imperial") {
    return detected;
  }

  return unitsFromLocale(locale);
}

/**
 * @param {number} meters
 * @param {"metric"|"imperial"} units
 * @param {string} [locale] - Number format (language-neutral "59.6" without).
 * @returns {string} "59.6 km" or "37.0 mi".
 */
export function formatDistance(meters, units, locale) {
  const value = units === "imperial" ? meters / METERS_PER_MILE : meters / 1000;
  return `${formatNumber(value, 1, locale)} ${units === "imperial" ? "mi" : "km"}`;
}

/**
 * @param {number} meters
 * @param {"metric"|"imperial"} units
 * @param {string} [locale]
 * @returns {string} "555 m" or "1,821 ft".
 */
export function formatElevation(meters, units, locale) {
  const value = units === "imperial" ? meters * FEET_PER_METER : meters;
  return `${formatNumber(value, 0, locale)} ${units === "imperial" ? "ft" : "m"}`;
}

/**
 * @param {number} value
 * @param {number} decimals
 * @param {string} [locale] - Without a locale: plain digits, "." decimals.
 * @returns {string}
 */
function formatNumber(value, decimals, locale) {
  if (!locale) {
    return value.toFixed(decimals);
  }

  try {
    return new Intl.NumberFormat(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(value);
  } catch (_error) {
    return value.toFixed(decimals);
  }
}
