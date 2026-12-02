import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  buildTourModel,
  formatTourSummary,
  normalizeTrackPoints,
  offsetTime,
  readStartTime,
  readTourType,
  shouldIncludeTimes
} from "../../src/lib/tour.js";
import { fixture } from "./helpers.mjs";

describe("readTourType", () => {
  test("from the type field of /tours/<id>/", () => {
    assert.equal(readTourType(fixture("planned-tour")), "tour_planned");
    assert.equal(readTourType(fixture("recorded-tour")), "tour_recorded");
  });

  test("from the source JSON of /discover_tours/<id>", () => {
    assert.equal(readTourType(fixture("smart-discover")), "smart_tour");
  });

  test("unknown", () => {
    assert.equal(readTourType(null), null);
    assert.equal(readTourType({ source: "not json" }), null);
    assert.equal(readTourType({ type: "" }), null);
  });
});

describe("readStartTime", () => {
  test("parses `date`", () => {
    assert.equal(readStartTime(fixture("recorded-tour")), Date.parse("2026-10-27T07:50:06.000Z"));
    assert.equal(readStartTime({ date: "nope" }), null);
    assert.equal(readStartTime(null), null);
  });
});

describe("shouldIncludeTimes", () => {
  test("recorded tours always, planned ones only on request", () => {
    assert.equal(shouldIncludeTimes("tour_recorded"), true);
    assert.equal(shouldIncludeTimes("tour_planned"), false);
    assert.equal(shouldIncludeTimes("smart_tour"), false);
    assert.equal(shouldIncludeTimes(null), false);
    assert.equal(shouldIncludeTimes("tour_planned", { timesForPlanned: true }), true);
  });
});

describe("normalizeTrackPoints", () => {
  test("keeps valid points, elevation optional", () => {
    assert.deepEqual(normalizeTrackPoints([
      { lat: 1, lng: 2, alt: 3, t: 0 },
      { lat: "4", lng: "5" },
      { lat: "x", lng: 1 },
      null,
      { lat: 6, lng: 7, alt: null },
      { lat: null, lng: 7 }
    ]), [
      { lat: 1, lng: 2, ele: 3, time: null },
      { lat: 4, lng: 5, ele: null, time: null },
      { lat: 6, lng: 7, ele: null, time: null }
    ]);
  });

  test("real coordinates", () => {
    const { items } = fixture("planned-coordinates");
    const points = normalizeTrackPoints(items);
    assert.equal(points.length, items.length);
    assert.deepEqual(points[0], { lat: 43.837514, lng: 10.506205, ele: 14.6, time: null });
  });
});

describe("timestamps", () => {
  test("offsetTime adds Komoot's millisecond offset to the start", () => {
    const start = Date.parse("2026-10-27T07:50:06.000Z");
    assert.equal(offsetTime(start, 0), "2026-10-27T07:50:06.000Z");
    assert.equal(offsetTime(start, 1500), "2026-10-27T07:50:07.500Z");
    assert.equal(offsetTime(null, 1500), null);
    assert.equal(offsetTime(start, -1), null);
    assert.equal(offsetTime(start, undefined), null);
    assert.equal(offsetTime(start, "x"), null);
  });

  test("recorded tour: first point at `date`, last at `date + duration`", () => {
    const metadata = fixture("recorded-tour");
    const points = normalizeTrackPoints(fixture("recorded-coordinates").items, { startTime: readStartTime(metadata) });
    assert.equal(points[0].time, "2026-10-27T07:50:06.000Z");
    assert.equal(points.at(-1).time, new Date(Date.parse(metadata.date) + metadata.duration * 1000).toISOString());
    assert.ok(points.every((point, index) => index === 0 || point.time >= points[index - 1].time));
  });
});

describe("buildTourModel", () => {
  test("planned tour: no times, canonical URL, stats", () => {
    const tour = buildTourModel({
      reference: { tourId: "984826729", resourceName: "tours", pageUrl: "https://www.komoot.com/discover/x?focusedTour=e984826729" },
      items: fixture("planned-coordinates").items,
      metadata: fixture("planned-tour")
    });
    assert.equal(tour.name, "The hills around Lucca - Ring tour");
    assert.equal(tour.type, "tour_planned");
    assert.equal(tour.sport, "racebike");
    assert.equal(tour.time, null);
    assert.equal(tour.url, "https://www.komoot.com/tour/984826729");
    assert.equal(Math.round(tour.distance), 59634);
    assert.ok(tour.points.every((point) => point.time === null));
  });

  test("planned tour with timesForPlanned gets estimated times", () => {
    const tour = buildTourModel({
      reference: { tourId: "984826729", resourceName: "tours" },
      items: fixture("planned-coordinates").items,
      metadata: fixture("planned-tour"),
      options: { timesForPlanned: true }
    });
    assert.equal(tour.time, "2022-11-24T21:54:46.449Z");
    assert.equal(tour.points[0].time, "2022-11-24T21:54:46.449Z");
  });

  test("smart tour: discover metadata, smarttour URL", () => {
    const tour = buildTourModel({
      reference: { tourId: "37406527", resourceName: "smart_tours" },
      items: fixture("smart-coordinates").items,
      metadata: fixture("smart-discover")
    });
    assert.equal(tour.type, "smart_tour");
    assert.equal(tour.url, "https://www.komoot.com/smarttour/37406527");
    assert.equal(tour.time, null);
  });

  test("explicit name wins, fallback without any name", () => {
    assert.equal(buildTourModel({ reference: { tourId: "1" }, items: [], metadata: { name: "Meta" }, name: " Mine " }).name, "Mine");
    assert.equal(buildTourModel({ reference: { tourId: "1" }, items: [] }).name, "komoot-tour-1");
  });
});

describe("formatTourSummary", () => {
  test("formats known values only", () => {
    assert.equal(formatTourSummary({ distance: 59634.2, elevationUp: 554.6, elevationDown: 554.5, duration: 9945 }), "59.6 km · ↑555 m · ↓555 m · 2:46 h");
    assert.equal(formatTourSummary({ distance: 1500, elevationUp: null, elevationDown: null, duration: null }), "1.5 km");
    assert.equal(formatTourSummary({ distance: null, elevationUp: null, elevationDown: null, duration: 59 * 60 }), "0:59 h");
  });
});
