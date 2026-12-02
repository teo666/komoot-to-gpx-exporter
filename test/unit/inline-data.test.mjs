import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { findCoordinatesUrl, findInlineTour, readKmtProps, readStringLiteral } from "../../src/lib/inline-data.js";

/**
 * Builds an inline script like the one Komoot renders on tour pages.
 * @param {Object} props
 */
function kmtScript(props) {
  return `window.kmtBoot.setProps(${JSON.stringify(JSON.stringify(props))});`;
}

describe("findCoordinatesUrl", () => {
  test("skips highlights and unescapes JSON slashes", () => {
    const source = String.raw`{"a":"https:\/\/api.komoot.de\/v007\/highlights\/4270659\/coordinates","b":"https:\/\/api.komoot.de\/v007\/tours\/1416206151\/coordinates"}`;
    assert.deepEqual(findCoordinatesUrl(["", source]), {
      coordinatesUrl: "https://api.komoot.de/v007/tours/1416206151/coordinates",
      resourceName: "tours",
      tourId: "1416206151"
    });
  });

  test("returns null without track links", () => {
    assert.equal(findCoordinatesUrl(["https://api.komoot.de/v007/highlights/1/coordinates"]), null);
  });
});

describe("kmtBoot props", () => {
  const tour = { id: 42, name: " Loop ", _embedded: { coordinates: { items: [{ lat: 1, lng: 2 }, { lat: 3, lng: 4 }] } } };
  const sources = ["var x = 1;", kmtScript({ page: { _embedded: { tour } } })];

  test("readKmtProps parses the double-encoded JSON", () => {
    const [props] = readKmtProps(sources);
    assert.equal(props.page._embedded.tour.id, 42);
  });

  test("findInlineTour matches the tour id", () => {
    const found = findInlineTour(sources, "42");
    assert.equal(found.name, "Loop");
    assert.equal(found.items.length, 2);
    assert.equal(findInlineTour(sources, "43"), null);
    assert.equal(findInlineTour(sources, null), null);
  });

  test("readStringLiteral handles escapes and missing quotes", () => {
    assert.equal(readStringLiteral('x("a\\"b")', 2), '"a\\"b"');
    assert.equal(readStringLiteral("x(1)", 2), null);
    assert.equal(readStringLiteral('x("open', 2), null);
  });
});
