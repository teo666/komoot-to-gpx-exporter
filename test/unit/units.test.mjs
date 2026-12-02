import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { buildGpx } from "../../src/lib/gpx.js";
import { buildTourModel, formatTourSummary } from "../../src/lib/tour.js";
import { formatDistance, formatElevation, readKomootUnits, resolveUnits, unitsFromLocale } from "../../src/lib/units.js";
import { fixture } from "./helpers.mjs";

describe("units", () => {
  test("readKomootUnits reads kmtx.session.metric", () => {
    assert.equal(readKomootUnits([{ kmtx: { session: { metric: true } } }]), "metric");
    assert.equal(readKomootUnits([{}, { kmtx: { session: { metric: false } } }]), "imperial");
    assert.equal(readKomootUnits([{ kmtx: {} }]), null);
    assert.equal(readKomootUnits(null), null);
  });

  test("unitsFromLocale", () => {
    assert.equal(unitsFromLocale("en-US"), "imperial");
    assert.equal(unitsFromLocale("en"), "imperial");
    assert.equal(unitsFromLocale("en-GB"), "metric");
    assert.equal(unitsFromLocale("it"), "metric");
    assert.equal(unitsFromLocale("de-DE"), "metric");
    assert.equal(unitsFromLocale(undefined), "imperial");
    assert.equal(unitsFromLocale("not a locale!"), "metric");
  });

  test("resolveUnits: setting, then Komoot, then the browser language", () => {
    assert.equal(resolveUnits("imperial", "metric", "it"), "imperial");
    assert.equal(resolveUnits("metric", "imperial", "en-US"), "metric");
    assert.equal(resolveUnits("auto", "imperial", "it"), "imperial");
    assert.equal(resolveUnits("auto", null, "it"), "metric");
    assert.equal(resolveUnits("auto", null, "en-US"), "imperial");
  });

  test("formatDistance and formatElevation", () => {
    assert.equal(formatDistance(59634, "metric"), "59.6 km");
    assert.equal(formatDistance(59634, "imperial"), "37.1 mi");
    assert.equal(formatDistance(59634, "metric", "it"), "59,6 km");
    assert.equal(formatElevation(554.6, "metric"), "555 m");
    assert.equal(formatElevation(554.6, "imperial"), "1820 ft");
    assert.equal(formatElevation(554.6, "imperial", "en-US"), "1,820 ft");
  });

  test("file summaries follow the units, coordinates stay metric", () => {
    const tour = buildTourModel({
      reference: { tourId: "984826729", resourceName: "tours" },
      items: fixture("planned-coordinates").items,
      metadata: fixture("planned-tour")
    });
    assert.equal(formatTourSummary(tour, "imperial"), "37.1 mi · ↑1820 ft · ↓1819 ft · 2:46 h");
    const gpx = buildGpx(tour, { units: "imperial" });
    assert.ok(gpx.includes("<desc>37.1 mi · ↑1820 ft · ↓1819 ft · 2:46 h</desc>"));
    assert.ok(gpx.includes("<ele>14.6</ele>"));
  });
});
