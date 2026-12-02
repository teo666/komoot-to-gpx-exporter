import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  buildReferenceFromTourId,
  canonicalTourUrl,
  tourPageUrl,
  extractDiscoverTourId,
  isListPath,
  parseCoordinatesUrl,
  parseTourIdInput,
  readPageTour,
  toAbsoluteUrl,
  withShareToken
} from "../../src/lib/tour-ref.js";

const API = "https://api.komoot.de/v007";

describe("readPageTour", () => {
  test("regular tour page", () => {
    assert.deepEqual(readPageTour("https://www.komoot.com/it-it/tour/984826729"), {
      rawId: "984826729", kind: "tour", shareToken: null
    });
  });

  test("editorial tour page with an e-id", () => {
    assert.deepEqual(readPageTour("https://www.komoot.com/tour/E984826729?ref=x"), {
      rawId: "e984826729", kind: "discover", shareToken: null
    });
  });

  test("smart tour page", () => {
    assert.deepEqual(readPageTour("https://www.komoot.com/it-it/smarttour/37406527/saline-di-sicciole"), {
      rawId: "37406527", kind: "discover", shareToken: null
    });
  });

  test("focusedTour wins over the path", () => {
    assert.deepEqual(readPageTour("https://www.komoot.com/discover/Lucca/@43.8,10.5/tours?focusedTour=e984826729"), {
      rawId: "e984826729", kind: "discover", shareToken: null
    });
  });

  test("keeps a valid share token, drops a malformed one", () => {
    assert.equal(readPageTour("https://www.komoot.com/tour/1?share_token=abc_DEF-1").shareToken, "abc_DEF-1");
    assert.equal(readPageTour("https://www.komoot.com/tour/1?share_token=a%20b").shareToken, null);
  });

  test("no open tour on list pages and invalid URLs", () => {
    assert.equal(readPageTour("https://www.komoot.com/discover/Lucca/@43.8,10.5/tours"), null);
    assert.equal(readPageTour("https://www.komoot.com/tour/abc"), null);
    assert.equal(readPageTour("not a url"), null);
  });
});

describe("isListPath", () => {
  test("discover and collection pages are lists", () => {
    assert.equal(isListPath("/discover/Lucca/@43.8,10.5/tours"), true);
    assert.equal(isListPath("/it-it/discover"), true);
    assert.equal(isListPath("/tour/1"), false);
    assert.equal(isListPath("/discovery"), false);
    assert.equal(isListPath("/it-it/collection/2526528/slug"), true);
  });
});

describe("buildReferenceFromTourId", () => {
  test("regular tour", () => {
    assert.deepEqual(buildReferenceFromTourId("123", "tour", null, "https://www.komoot.com/tour/123"), {
      coordinatesUrl: `${API}/tours/123/coordinates`,
      metadataUrl: `${API}/tours/123/`,
      resourceName: "tours",
      tourId: "123",
      name: "",
      pageUrl: "https://www.komoot.com/tour/123"
    });
  });

  test("editorial discover id", () => {
    const reference = buildReferenceFromTourId("E984826729");
    assert.equal(reference.coordinatesUrl, `${API}/tours/984826729/coordinates`);
    assert.equal(reference.metadataUrl, `${API}/discover_tours/e984826729`);
    assert.equal(reference.resourceName, "tours");
  });

  test("smart tour discover id", () => {
    const reference = buildReferenceFromTourId("37406527", "discover");
    assert.equal(reference.coordinatesUrl, `${API}/smart_tours/37406527/coordinates`);
    assert.equal(reference.metadataUrl, `${API}/discover_tours/37406527`);
  });

  test("share token is added to both URLs", () => {
    const reference = buildReferenceFromTourId("5", "tour", "tok");
    assert.equal(reference.coordinatesUrl, `${API}/tours/5/coordinates?share_token=tok`);
    assert.equal(reference.metadataUrl, `${API}/tours/5/?share_token=tok`);
  });

  test("unknown id formats", () => {
    assert.equal(buildReferenceFromTourId("x12"), null);
    assert.equal(buildReferenceFromTourId(""), null);
  });
});

describe("parseTourIdInput", () => {
  test("bare numeric id is ambiguous: tour first, then smart tour", () => {
    assert.deepEqual(parseTourIdInput(" 984826729 "), [
      { rawId: "984826729", kind: "tour" },
      { rawId: "984826729", kind: "discover" }
    ]);
  });

  test("e-id", () => {
    assert.deepEqual(parseTourIdInput("e984826729"), [{ rawId: "e984826729", kind: "discover" }]);
  });

  test("links", () => {
    assert.deepEqual(parseTourIdInput("https://www.komoot.com/it-it/tour/984826729?share_token=abc"), [
      { rawId: "984826729", kind: "tour", shareToken: "abc" }
    ]);
    assert.deepEqual(parseTourIdInput("https://www.komoot.com/discover/x?focusedTour=e1"), [
      { rawId: "e1", kind: "discover", shareToken: null }
    ]);
    assert.deepEqual(parseTourIdInput("https://www.komoot.com/smarttour/37406527/slug"), [
      { rawId: "37406527", kind: "discover", shareToken: null }
    ]);
    assert.deepEqual(parseTourIdInput(`${API}/tours/12/coordinates`), [
      { rawId: "12", kind: "tour", shareToken: null }
    ]);
  });

  test("invalid input", () => {
    assert.deepEqual(parseTourIdInput(""), []);
    assert.deepEqual(parseTourIdInput("hello"), []);
    assert.deepEqual(parseTourIdInput("https://www.komoot.com/user/1"), []);
  });
});

describe("API URL parsing", () => {
  test("parseCoordinatesUrl", () => {
    assert.deepEqual(parseCoordinatesUrl(`${API}/smart_tours/37406527/coordinates?x=1`), {
      coordinatesUrl: `${API}/smart_tours/37406527/coordinates?x=1`,
      resourceName: "smart_tours",
      tourId: "37406527"
    });
    assert.deepEqual(parseCoordinatesUrl("/other", "https://api.komoot.de/"), {
      coordinatesUrl: "https://api.komoot.de/other",
      resourceName: null,
      tourId: null
    });
    assert.equal(parseCoordinatesUrl(""), null);
  });

  test("extractDiscoverTourId", () => {
    assert.equal(extractDiscoverTourId("https://www.komoot.com/api/v007/discover_tours/e984826729"), "e984826729");
    assert.equal(extractDiscoverTourId("/api/v007/discover_tours/37406527/", "https://www.komoot.com/"), "37406527");
    assert.equal(extractDiscoverTourId("https://www.komoot.com/api/v007/discover_tours/1/gallery/"), null);
  });

  test("toAbsoluteUrl and withShareToken", () => {
    assert.equal(toAbsoluteUrl("/a", "https://x.test/b"), "https://x.test/a");
    assert.equal(toAbsoluteUrl("   ", "https://x.test/"), null);
    assert.equal(withShareToken(`${API}/tours/1/`, null), `${API}/tours/1/`);
    assert.equal(withShareToken(null, "t"), null);
  });
});

describe("canonicalTourUrl", () => {
  test("tour and smart tour pages, no share token", () => {
    assert.equal(canonicalTourUrl({ tourId: "1", resourceName: "tours" }), "https://www.komoot.com/tour/1");
    assert.equal(canonicalTourUrl({ tourId: "2", resourceName: "smart_tours" }), "https://www.komoot.com/smarttour/2");
    assert.equal(canonicalTourUrl({ tourId: null }), null);
  });
});

describe("tourPageUrl", () => {
  test("canonical page, keeping the share token of private tours", () => {
    assert.equal(tourPageUrl(buildReferenceFromTourId("123", "tour")), "https://www.komoot.com/tour/123");
    assert.equal(tourPageUrl(buildReferenceFromTourId("e984826729")), "https://www.komoot.com/tour/984826729");
    assert.equal(tourPageUrl(buildReferenceFromTourId("37406527", "discover")), "https://www.komoot.com/smarttour/37406527");
    assert.equal(tourPageUrl(buildReferenceFromTourId("5", "tour", "tok_1")), "https://www.komoot.com/tour/5?share_token=tok_1");
    assert.equal(tourPageUrl({ coordinatesUrl: "https://x.test/c" }), null);
  });
});
