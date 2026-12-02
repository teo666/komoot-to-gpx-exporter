import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { readStartTime, readTourType, shouldIncludeTimes } from "../../src/lib/tour.js";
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
