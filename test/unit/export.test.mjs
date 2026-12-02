import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { FORMATS, renderExport } from "../../src/lib/export.js";
import { SETTING_CHOICES } from "../../src/lib/settings.js";
import { buildTcx, truncate } from "../../src/lib/tcx.js";
import { timelineWaypoints } from "../../src/lib/timeline.js";
import { buildTourModel, readViaPoints } from "../../src/lib/tour.js";
import { fixture, hasXmllint, xmllint } from "./helpers.mjs";

const skipXml = !hasXmllint && "xmllint not installed";

function plannedTour() {
  const tour = buildTourModel({
    reference: { tourId: "984826729", resourceName: "tours" },
    items: fixture("planned-coordinates").items,
    metadata: fixture("planned-tour")
  });
  tour.waypoints = timelineWaypoints(fixture("planned-timeline")._embedded.items);
  return tour;
}

function recordedTour() {
  return buildTourModel({
    reference: { tourId: "3368123274", resourceName: "tours" },
    items: fixture("recorded-coordinates").items,
    metadata: fixture("recorded-tour")
  });
}

describe("formats", () => {
  test("the format setting offers exactly the export formats", () => {
    assert.deepEqual([...SETTING_CHOICES.format].sort(), Object.keys(FORMATS).sort());
  });

  test("unknown formats fall back to a GPX track", () => {
    const result = renderExport(plannedTour(), { format: "nope" });
    assert.equal(result.extension, "gpx");
    assert.ok(!result.content.includes("<rte>"));
  });
});

describe("via points", () => {
  test("planned tour path: start, via points, end, with elevations", () => {
    const tour = plannedTour();
    assert.ok(tour.via.length >= 2);
    assert.deepEqual(tour.via[0], { lat: 43.837514, lng: 10.506205, ele: 14.6 });
  });

  test("recorded tours and invalid paths have none", () => {
    assert.deepEqual(recordedTour().via, []);
    assert.deepEqual(readViaPoints({ path: [{ location: { lat: 1, lng: 2 } }] }), []);
    assert.deepEqual(readViaPoints(null), []);
  });
});

describe("GPX track + route", () => {
  const { content, extension, mime } = renderExport(plannedTour(), { format: "gpx-track-route", creator: "Test" });

  test("route between waypoints and track", () => {
    assert.equal(extension, "gpx");
    assert.equal(mime, "application/gpx+xml");
    assert.match(content, /<\/wpt><rte><name>[^<]+<\/name><link [^>]+><text>komoot<\/text><\/link><type>racebike<\/type><rtept lat="43\.837514" lon="10\.506205"><ele>14\.6<\/ele><\/rtept>/);
    assert.match(content, /<\/rte><trk>/);
  });

  test("is valid against the GPX 1.1 schema", { skip: skipXml }, () => {
    const result = xmllint(content, "gpx11.xsd");
    assert.ok(result.ok, result.output);
  });
});

describe("TCX course", () => {
  const now = new Date("2026-12-02T10:00:00.400Z");

  test("planned tour: synthetic times over the duration, distances, course points", () => {
    const tour = plannedTour();
    const tcx = buildTcx(tour, { now });
    assert.match(tcx, /<Course><Name>The hills aroun<\/Name><Lap><TotalTimeSeconds>9945<\/TotalTimeSeconds><DistanceMeters>\d+(\.\d)?<\/DistanceMeters>/);
    assert.ok(tcx.includes("<Trackpoint><Time>2026-12-02T10:00:00.000Z</Time><Position><LatitudeDegrees>43.837514</LatitudeDegrees>"));
    assert.equal(tcx.match(/<Trackpoint>/g).length, tour.points.length);
    assert.ok(tcx.includes("<CoursePoint><Name>Lucca</Name>"));
    assert.ok(tcx.includes("<PointType>Generic</PointType>"));
    const total = Number(tcx.match(/<Lap><TotalTimeSeconds>[^<]+<\/TotalTimeSeconds><DistanceMeters>([^<]+)</)[1]);
    assert.ok(Math.abs(total - tour.distance) / tour.distance < 0.01);
  });

  test("recorded tour keeps its real times", () => {
    const tcx = buildTcx(recordedTour(), { now });
    assert.ok(tcx.includes("<Time>2026-10-27T07:50:06.000Z</Time>"));
    assert.ok(tcx.includes("<TotalTimeSeconds>16839</TotalTimeSeconds>"));
  });

  test("planned and recorded courses are valid against the TCX v2 schema", { skip: skipXml }, () => {
    const result = xmllint(renderExport([plannedTour(), recordedTour()], { format: "tcx" }).content, "tcx2.xsd");
    assert.ok(result.ok, result.output);
  });

  test("names are cut to the TCX limits without splitting emoji", () => {
    assert.equal(truncate("🪨 Adalbert Stifter Bike Trail", 15), "🪨 Adalbert Stif");
    assert.equal(truncate("  a   b  ", 10), "a b");
    assert.equal(truncate(null, 10), "");
  });

  test("extension and MIME type", () => {
    const { extension, mime } = renderExport(plannedTour(), { format: "tcx" });
    assert.equal(extension, "tcx");
    assert.equal(mime, "application/vnd.garmin.tcx+xml");
  });
});
