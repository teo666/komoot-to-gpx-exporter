import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { buildGpx } from "../../src/lib/gpx.js";
import { fetchTimelineItems, timelineUrl, timelineWaypoints } from "../../src/lib/timeline.js";
import { buildTourModel } from "../../src/lib/tour.js";
import { fixture, hasXmllint, xmllint } from "./helpers.mjs";

describe("timelineUrl", () => {
  test("reads the link and carries the share token over", () => {
    const metadata = { _links: { timeline: { href: "https://api.komoot.de/v007/tours/1/timeline/" } } };
    assert.equal(timelineUrl(metadata, "https://api.komoot.de/v007/tours/1/coordinates"), "https://api.komoot.de/v007/tours/1/timeline/");
    assert.equal(
      timelineUrl(metadata, "https://api.komoot.de/v007/tours/1/coordinates?share_token=abc"),
      "https://api.komoot.de/v007/tours/1/timeline/?share_token=abc"
    );
    assert.equal(timelineUrl({}, null), null);
    assert.equal(timelineUrl(fixture("planned-tour"), null), "https://api.komoot.de/v007/tours/984826729/timeline/");
  });
});

describe("fetchTimelineItems", () => {
  test("follows next links, at most 5 pages", async () => {
    const requested = [];
    const fetchJson = async (url) => {
      requested.push(url);
      const page = Number(new URL(url).searchParams.get("page") || 0);
      return { _embedded: { items: [{ page }] }, _links: { next: { href: `https://x.test/t?page=${page + 1}` } } };
    };
    const items = await fetchTimelineItems("https://x.test/t", fetchJson);
    assert.equal(items.length, 5);
    assert.equal(requested.length, 5);
  });

  test("single page", async () => {
    const items = await fetchTimelineItems("https://x.test/t", async () => fixture("planned-timeline"));
    assert.equal(items.length, 5);
  });
});

describe("timelineWaypoints", () => {
  test("real timeline: POIs and highlights", () => {
    const waypoints = timelineWaypoints(fixture("planned-timeline")._embedded.items);
    assert.ok(waypoints.length >= 2);
    assert.deepEqual(waypoints[0], { lat: 43.837284, lng: 10.506183, ele: null, name: "Lucca", type: "POI" });
    assert.ok(waypoints.some((waypoint) => waypoint.type === "Highlight" && waypoint.ele !== null));
  });

  test("skips items without position, dedupes", () => {
    const highlight = { type: "highlight", _embedded: { reference: { name: "H", start_point: { lat: 1, lng: 2, alt: 3 } } } };
    assert.deepEqual(timelineWaypoints([
      highlight,
      highlight,
      { type: "poi", _embedded: { reference: { name: "no position" } } },
      { type: "other", _embedded: { reference: { location: { lat: 1, lng: 1 } } } },
      null
    ]), [{ lat: 1, lng: 2, ele: 3, name: "H", type: "Highlight" }]);
  });

  test("GPX with waypoints is valid against the schema", { skip: !hasXmllint && "xmllint not installed" }, () => {
    const tour = buildTourModel({
      reference: { tourId: "984826729", resourceName: "tours" },
      items: fixture("planned-coordinates").items,
      metadata: fixture("planned-tour")
    });
    tour.waypoints = timelineWaypoints(fixture("planned-timeline")._embedded.items);
    const gpx = buildGpx(tour);
    assert.match(gpx, /<\/metadata><wpt lat="43\.837284" lon="10\.506183"><name>Lucca<\/name><type>POI<\/type><\/wpt>/);
    const result = xmllint(gpx, "gpx11.xsd");
    assert.ok(result.ok, result.output);
  });
});
