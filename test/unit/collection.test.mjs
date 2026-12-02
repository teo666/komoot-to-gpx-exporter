import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { collectionTourReferences, compilationUrl, fetchCollectionTours, readPageCollection } from "../../src/lib/collection.js";
import { fixture } from "./helpers.mjs";

describe("readPageCollection", () => {
  test("collection pages, with or without locale and slug", () => {
    assert.equal(readPageCollection("https://www.komoot.com/it-it/collection/2526528/exciting-cycle"), "2526528");
    assert.equal(readPageCollection("https://www.komoot.com/collection/1083001"), "1083001");
    assert.equal(readPageCollection("https://www.komoot.com/tour/1"), null);
    assert.equal(readPageCollection("nope"), null);
  });
});

describe("collectionTourReferences", () => {
  test("real compilation: 10 planned tours with names and stats", () => {
    const references = collectionTourReferences(fixture("collection-compilation")._embedded.items);
    assert.equal(references.length, 10);
    assert.deepEqual(Object.keys(references[0]).sort(), ["coordinatesUrl", "metadataUrl", "name", "pageUrl", "resourceName", "stats", "tourId"]);
    assert.equal(references[0].coordinatesUrl, `https://api.komoot.de/v007/tours/${references[0].tourId}/coordinates`);
    assert.equal(references[0].pageUrl, `https://www.komoot.com/tour/${references[0].tourId}`);
    assert.ok(references[0].name);
    assert.ok(references[0].stats.distance > 0);
  });

  test("skips highlights, invalid ids and duplicates", () => {
    const references = collectionTourReferences([
      { id: 1, type: "tour_recorded", name: "A" },
      { id: 1, type: "tour_recorded", name: "A again" },
      { id: 2, type: "highlight", name: "H" },
      { id: "x", type: "tour_planned" },
      { type: "tour_planned" }
    ]);
    assert.deepEqual(references.map((reference) => reference.tourId), ["1"]);
  });
});

describe("fetchCollectionTours", () => {
  test("follows next links", async () => {
    const items = fixture("collection-compilation")._embedded.items;
    const requested = [];
    const fetchJson = async (url) => {
      requested.push(url);
      const page = Number(new URL(url).searchParams.get("page"));
      return {
        _embedded: { items: items.slice(page * 4, page * 4 + 4) },
        _links: page < 2 ? { next: { href: `https://api.komoot.de/v007/collections/7/compilation/?page=${page + 1}&limit=4` } } : {}
      };
    };
    const references = await fetchCollectionTours("7", fetchJson);
    assert.equal(references.length, 10);
    assert.equal(requested[0], compilationUrl("7"));
    assert.equal(requested.length, 3);
  });
});
