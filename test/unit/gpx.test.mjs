import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { buildGpx, escapeXml, normalizeTrackPoints, toIsoTime } from "../../src/lib/gpx.js";
import { fixture, hasXmllint, xmllint } from "./helpers.mjs";

describe("normalizeTrackPoints", () => {
  test("keeps valid points, elevation optional", () => {
    assert.deepEqual(normalizeTrackPoints([
      { lat: 1, lng: 2, alt: 3, t: 0 },
      { lat: "4", lng: "5" },
      { lat: "x", lng: 1 },
      null,
      { lat: 6, lng: 7, alt: null }
    ]), [
      { lat: 1, lng: 2, ele: 3, time: null },
      { lat: 4, lng: 5, ele: null, time: null },
      { lat: 6, lng: 7, ele: 0, time: null }
    ]);
  });

  test("real coordinates", () => {
    const { items } = fixture("planned-coordinates");
    const points = normalizeTrackPoints(items);
    assert.equal(points.length, items.length);
    assert.deepEqual(points[0], { lat: 43.837514, lng: 10.506205, ele: 14.6, time: null });
  });
});

describe("toIsoTime", () => {
  test("epoch seconds and milliseconds", () => {
    assert.equal(toIsoTime(1700000000), "2023-11-14T22:13:20.000Z");
    assert.equal(toIsoTime(1700000000000), "2023-11-14T22:13:20.000Z");
  });

  test("rejects small and invalid values", () => {
    assert.equal(toIsoTime(0), null);
    assert.equal(toIsoTime(4078), null);
    assert.equal(toIsoTime("x"), null);
  });
});

describe("escapeXml", () => {
  test("escapes the five XML entities", () => {
    assert.equal(escapeXml(`<a href="x">Tom & Jerry's</a>`), "&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&apos;s&lt;/a&gt;");
  });
});

describe("buildGpx", () => {
  const trackPoints = normalizeTrackPoints(fixture("planned-coordinates").items);
  const gpx = buildGpx({
    name: "Lucca <loop> & hills",
    trackPoints,
    sourceUrl: "https://www.komoot.com/tour/984826729?a=1&b=2"
  });

  test("header, escaped name and link", () => {
    assert.ok(gpx.startsWith('<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1"'));
    assert.ok(gpx.includes("<name>Lucca &lt;loop&gt; &amp; hills</name>"));
    assert.ok(gpx.includes('<link href="https://www.komoot.com/tour/984826729?a=1&amp;b=2" />'));
  });

  test("one trkpt per point, in order", () => {
    assert.equal(gpx.match(/<trkpt /g).length, trackPoints.length);
    assert.ok(gpx.includes('<trkpt lat="43.837514" lon="10.506205"><ele>14.6</ele></trkpt>'));
  });

  test("is valid against the GPX 1.1 schema", { skip: !hasXmllint && "xmllint not installed" }, () => {
    const result = xmllint(gpx, "gpx11.xsd");
    assert.ok(result.ok, result.output);
  });
});
