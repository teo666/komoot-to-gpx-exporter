import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { ExportError, prepareTour } from "../../src/lib/prepare.js";
import { buildReferenceFromTourId } from "../../src/lib/tour-ref.js";
import { fixture } from "./helpers.mjs";

const reference = buildReferenceFromTourId("984826729", "tour");

/** Fake API with the planned tour fixtures. */
function fakeApi(overrides = {}) {
  const responses = {
    [reference.coordinatesUrl]: fixture("planned-coordinates"),
    [reference.metadataUrl]: fixture("planned-tour"),
    "https://api.komoot.de/v007/tours/984826729/timeline/": fixture("planned-timeline"),
    ...overrides
  };
  const requested = [];
  return {
    requested,
    fetchJson: async (url) => {
      requested.push(url);
      const response = responses[url];
      if (response instanceof Error) {
        throw response;
      }

      if (!response) {
        throw new Error(`404 ${url}`);
      }

      return response;
    }
  };
}

describe("prepareTour", () => {
  test("coordinates, metadata and waypoints", async () => {
    const api = fakeApi();
    const { tour, metadata } = await prepareTour(reference, { fetchJson: api.fetchJson, settings: { includeWaypoints: true } });
    assert.equal(String(metadata.id), "984826729");
    assert.equal(tour.points.length, 1551);
    assert.ok(tour.waypoints.length > 0);
    assert.equal(api.requested.length, 3);
  });

  test("no timeline request when waypoints are off", async () => {
    const api = fakeApi();
    const { tour } = await prepareTour(reference, { fetchJson: api.fetchJson, settings: { includeWaypoints: false } });
    assert.deepEqual(tour.waypoints, []);
    assert.equal(api.requested.length, 2);
  });

  test("a timeline error only drops the waypoints", async () => {
    const api = fakeApi({ "https://api.komoot.de/v007/tours/984826729/timeline/": new Error("boom") });
    const { tour } = await prepareTour(reference, { fetchJson: api.fetchJson });
    assert.deepEqual(tour.waypoints, []);
  });

  test("inline fallback when the API refuses the coordinates", async () => {
    const api = fakeApi({ [reference.coordinatesUrl]: new Error("403") });
    const inline = { items: [{ lat: 1, lng: 2 }, { lat: 3, lng: 4 }], name: "Inline", tour: { name: "Inline", type: "tour_recorded", date: "2026-01-01T00:00:00Z" } };
    const { tour } = await prepareTour(reference, { fetchJson: api.fetchJson, inlineFallback: () => inline });
    assert.equal(tour.points.length, 2);
  });

  test("errors: API error without fallback, invalid payload, too few points", async () => {
    await assert.rejects(prepareTour(reference, { fetchJson: fakeApi({ [reference.coordinatesUrl]: new Error("403") }).fetchJson }), /403/);
    await assert.rejects(
      prepareTour(reference, { fetchJson: fakeApi({ [reference.coordinatesUrl]: { nope: true } }).fetchJson }),
      (error) => error instanceof ExportError && error.code === "invalidResponse"
    );
    await assert.rejects(
      prepareTour(reference, { fetchJson: fakeApi({ [reference.coordinatesUrl]: { items: [{ lat: 1, lng: 1 }] } }).fetchJson }),
      (error) => error instanceof ExportError && error.code === "notEnoughPoints"
    );
  });
});
