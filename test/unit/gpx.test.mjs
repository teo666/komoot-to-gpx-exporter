import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { buildGpx, escapeXml, normalizeTrackPoints, offsetTime } from "../../src/lib/gpx.js";
import { readStartTime } from "../../src/lib/tour.js";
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

  test("no times without a start time (planned tours)", () => {
    const points = normalizeTrackPoints(fixture("planned-coordinates").items);
    assert.ok(points.every((point) => point.time === null));
  });

  test("recorded tour: first point at `date`, last at `date + duration`", () => {
    const metadata = fixture("recorded-tour");
    const points = normalizeTrackPoints(fixture("recorded-coordinates").items, { startTime: readStartTime(metadata) });
    assert.equal(points[0].time, "2026-10-27T07:50:06.000Z");
    assert.equal(points.at(-1).time, new Date(Date.parse(metadata.date) + metadata.duration * 1000).toISOString());
    assert.ok(points.every((point, index) => index === 0 || point.time >= points[index - 1].time));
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

  test("recorded tour with times is valid against the schema", { skip: !hasXmllint && "xmllint not installed" }, () => {
    const metadata = fixture("recorded-tour");
    const recorded = buildGpx({
      name: metadata.name,
      trackPoints: normalizeTrackPoints(fixture("recorded-coordinates").items, { startTime: readStartTime(metadata) }),
      sourceUrl: "https://www.komoot.com/tour/3368123274"
    });
    assert.ok(recorded.includes('<ele>601.1</ele><time>2026-10-27T07:50:06.000Z</time>'));
    const result = xmllint(recorded, "gpx11.xsd");
    assert.ok(result.ok, result.output);
  });
});
