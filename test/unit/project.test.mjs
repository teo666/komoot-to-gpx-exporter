// Consistency checks across project files.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";
import { rootDir } from "./helpers.mjs";

const readJson = (relative) => JSON.parse(readFileSync(path.join(rootDir, relative), "utf8"));

describe("versions", () => {
  test("package.json and both manifests share the version", () => {
    const version = readJson("package.json").version;
    assert.equal(readJson("manifests/chrome.json").version, version);
    assert.equal(readJson("manifests/firefox.json").version, version);
  });
});

describe("translations", () => {
  const localesDir = path.join(rootDir, "src", "_locales");
  const english = readJson("src/_locales/en/messages.json");
  const placeholders = (message) => [...new Set(message.match(/\$\d/g) || [])].sort().join(",");

  for (const locale of readdirSync(localesDir)) {
    test(`${locale} has the same keys and placeholders as en`, () => {
      const messages = readJson(`src/_locales/${locale}/messages.json`);
      assert.deepEqual(Object.keys(messages).sort(), Object.keys(english).sort());
      for (const [key, { message }] of Object.entries(english)) {
        assert.equal(placeholders(messages[key].message), placeholders(message), `${locale}.${key}`);
      }
    });
  }
});
