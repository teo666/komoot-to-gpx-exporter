import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { buildGpx, escapeXml } from "../../src/lib/gpx.js";
import { buildTourModel } from "../../src/lib/tour.js";
import { fixture, hasXmllint, xmllint } from "./helpers.mjs";

const skipXml = !hasXmllint && "xmllint not installed";

/** Planned editorial tour, as downloaded from /tour/984826729. */
function plannedTour(name) {
  return buildTourModel({
    reference: { tourId: "984826729", resourceName: "tours", pageUrl: "https://www.komoot.com/it-it/tour/984826729?ref=x" },
    items: fixture("planned-coordinates").items,
    metadata: fixture("planned-tour"),
    name
  });
}

/** Public recorded tour. */
function recordedTour() {
  return buildTourModel({
    reference: { tourId: "3368123274", resourceName: "tours" },
    items: fixture("recorded-coordinates").items,
    metadata: fixture("recorded-tour")
  });
}

describe("escapeXml", () => {
  test("escapes the five XML entities", () => {
    assert.equal(escapeXml(`<a href="x">Tom & Jerry's</a>`), "&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&apos;s&lt;/a&gt;");
  });
});

describe("buildGpx – planned tour", () => {
  const tour = plannedTour("Lucca <loop> & hills");
  const gpx = buildGpx([tour], { creator: "Komoot GPX Export 1.2.3" });

  test("header and creator", () => {
    assert.ok(gpx.startsWith('<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="Komoot GPX Export 1.2.3"'));
  });

  test("metadata: escaped name, summary, canonical link, bounds, no time", () => {
    const metadata = gpx.match(/<metadata>(.*?)<\/metadata>/)[1];
    assert.ok(metadata.startsWith("<name>Lucca &lt;loop&gt; &amp; hills</name><desc>59.6 km · ↑555 m · ↓555 m · 2:46 h</desc>"));
    assert.ok(metadata.includes('<link href="https://www.komoot.com/tour/984826729"><text>komoot</text></link>'));
    assert.match(metadata, /<bounds minlat="43\.\d+" minlon="10\.\d+" maxlat="43\.\d+" maxlon="10\.\d+"\/>$/);
    assert.ok(!metadata.includes("<time>"));
  });

  test("track: name, desc, link, sport type, one trkpt per point", () => {
    assert.match(gpx, /<trk><name>Lucca &lt;loop&gt; &amp; hills<\/name><desc>[^<]+<\/desc><link href="[^"]+"><text>komoot<\/text><\/link><type>racebike<\/type><trkseg>/);
    assert.equal(gpx.match(/<trkpt /g).length, tour.points.length);
    assert.ok(gpx.includes('<trkpt lat="43.837514" lon="10.506205"><ele>14.6</ele></trkpt>'));
  });

  test("is valid against the GPX 1.1 schema", { skip: skipXml }, () => {
    const result = xmllint(gpx, "gpx11.xsd");
    assert.ok(result.ok, result.output);
  });
});

describe("buildGpx – recorded tour", () => {
  const gpx = buildGpx(recordedTour());

  test("metadata time is the start of the recording", () => {
    assert.match(gpx, /<\/link><time>2026-10-27T07:50:06\.000Z<\/time><bounds /);
    assert.ok(gpx.includes('<ele>601.1</ele><time>2026-10-27T07:50:06.000Z</time>'));
    assert.ok(gpx.includes("<type>mtb_easy</type>"));
  });

  test("is valid against the GPX 1.1 schema", { skip: skipXml }, () => {
    const result = xmllint(gpx, "gpx11.xsd");
    assert.ok(result.ok, result.output);
  });
});

describe("buildGpx – several tours", () => {
  const gpx = buildGpx([plannedTour(), recordedTour()], { name: "My tours" });

  test("one track per tour, generic metadata", () => {
    assert.equal(gpx.match(/<trk>/g).length, 2);
    assert.match(gpx, /<metadata><name>My tours<\/name><bounds /);
  });

  test("is valid against the GPX 1.1 schema", { skip: skipXml }, () => {
    const result = xmllint(gpx, "gpx11.xsd");
    assert.ok(result.ok, result.output);
  });
});
