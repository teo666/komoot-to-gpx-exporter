import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { buildElevationProfile, haversine, profilePaths } from "../../src/lib/profile.js";
import { normalizeTrackPoints, readTourStats } from "../../src/lib/tour.js";
import { fixture } from "./helpers.mjs";

describe("haversine", () => {
  test("one degree of latitude is about 111 km", () => {
    assert.equal(Math.round(haversine({ lat: 0, lng: 0 }, { lat: 1, lng: 0 }) / 1000), 111);
  });

  test("track length matches Komoot's distance", () => {
    const points = normalizeTrackPoints(fixture("planned-coordinates").items);
    let total = 0;
    for (let i = 1; i < points.length; i += 1) {
      total += haversine(points[i - 1], points[i]);
    }

    const expected = fixture("planned-tour").distance;
    assert.ok(Math.abs(total - expected) / expected < 0.01, `${total} vs ${expected}`);
  });
});

describe("buildElevationProfile", () => {
  test("real track", () => {
    const profile = buildElevationProfile(normalizeTrackPoints(fixture("planned-coordinates").items), 50);
    assert.equal(profile.values.length, 50);
    assert.equal(profile.values[0], 14.6);
    assert.ok(profile.max > profile.min);
  });

  test("null without elevations", () => {
    assert.equal(buildElevationProfile([{ lat: 0, lng: 0, ele: null }, { lat: 1, lng: 1, ele: null }]), null);
  });
});

describe("profilePaths", () => {
  test("line from left to right, area closed at the bottom", () => {
    const { line, area } = profilePaths({ values: [0, 10, 5], min: 0, max: 10 }, 100, 20);
    assert.equal(line, "M0,19L50,1L100,10");
    assert.equal(area, "M0,19L50,1L100,10L100,20L0,20Z");
  });

  test("flat profile does not divide by zero", () => {
    assert.ok(!profilePaths({ values: [5, 5], min: 5, max: 5 }, 10, 10).line.includes("NaN"));
  });
});

describe("readTourStats", () => {
  test("tour, smart tour and collection item", () => {
    assert.deepEqual(readTourStats(fixture("recorded-tour")), {
      distance: fixture("recorded-tour").distance,
      elevationUp: fixture("recorded-tour").elevation_up,
      elevationDown: fixture("recorded-tour").elevation_down,
      duration: 16839,
      sport: "mtb_easy",
      type: "tour_recorded"
    });
    assert.equal(readTourStats(fixture("smart-discover")).type, "smart_tour");
    assert.equal(readTourStats(fixture("collection-compilation")._embedded.items[0]).type, "tour_planned");
    assert.equal(readTourStats({ name: "x" }), null);
    assert.equal(readTourStats(null), null);
  });
});
