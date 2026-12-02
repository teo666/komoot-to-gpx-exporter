import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { buildFileName } from "../../src/lib/filename.js";

describe("buildFileName", () => {
  test("keeps ordinary names", () => {
    assert.equal(buildFileName("Le colline intorno a Lucca - Giro ad anello"), "Le colline intorno a Lucca - Giro ad anello.gpx");
  });

  test("replaces characters forbidden on Windows and collapses spaces", () => {
    assert.equal(buildFileName('a/b\\c:d*e?f"g<h>i|j'), "a b c d e f g h i j.gpx");
    assert.equal(buildFileName("  many    spaces  "), "many spaces.gpx");
  });

  test("falls back for empty names", () => {
    assert.equal(buildFileName(""), "komoot-tour.gpx");
    assert.equal(buildFileName("///"), "komoot-tour.gpx");
  });
});
