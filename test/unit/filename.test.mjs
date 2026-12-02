import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { buildFileName, fallbackFileName } from "../../src/lib/filename.js";

describe("buildFileName", () => {
  test("keeps ordinary names, accents and emoji", () => {
    assert.equal(buildFileName("Le colline intorno a Lucca - Giro ad anello"), "Le colline intorno a Lucca - Giro ad anello.gpx");
    assert.equal(buildFileName("🪨 Adalbert Stifter – Runde"), "🪨 Adalbert Stifter – Runde.gpx");
  });

  test("replaces forbidden and control characters, collapses spaces", () => {
    assert.equal(buildFileName('a/b\\c:d*e?f"g<h>i|j'), "a b c d e f g h i j.gpx");
    assert.equal(buildFileName("tab\there\nnew\u0000line\u007f"), "tab here new line.gpx");
    assert.equal(buildFileName("  many    spaces  "), "many spaces.gpx");
  });

  test("removes leading and trailing dots and spaces", () => {
    assert.equal(buildFileName("...hidden"), "hidden.gpx");
    assert.equal(buildFileName("Tour to St. Moritz..."), "Tour to St. Moritz.gpx");
  });

  test("cuts long names on character boundaries", () => {
    const name = buildFileName("🚴".repeat(200));
    const base = name.slice(0, -".gpx".length);
    assert.equal(Array.from(base).length, 150);
    assert.ok(base.isWellFormed(), "no lone surrogates");
    assert.equal(buildFileName(`${"a".repeat(149)}. b`), `${"a".repeat(149)}.gpx`);
  });

  test("prefixes Windows device names", () => {
    assert.equal(buildFileName("CON"), "_CON.gpx");
    assert.equal(buildFileName("nul.txt"), "_nul.txt.gpx");
    assert.equal(buildFileName("Com1"), "_Com1.gpx");
    assert.equal(buildFileName("Console"), "Console.gpx");
  });

  test("falls back for empty names and supports other extensions", () => {
    assert.equal(buildFileName(""), "komoot-tour.gpx");
    assert.equal(buildFileName(" ./. "), "komoot-tour.gpx");
    assert.equal(buildFileName(null), "komoot-tour.gpx");
    assert.equal(buildFileName("Loop", "tcx"), "Loop.tcx");
  });

  test("fallbackFileName", () => {
    assert.equal(fallbackFileName("123"), "komoot-tour-123.gpx");
    assert.equal(fallbackFileName(null, "tcx"), "komoot-tour-track.tcx");
  });
});
