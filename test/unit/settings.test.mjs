import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { DEFAULT_SETTINGS, SETTING_CHOICES, sanitizeSettings } from "../../src/lib/settings.js";

describe("sanitizeSettings", () => {
  test("defaults for missing or invalid input", () => {
    assert.deepEqual(sanitizeSettings(undefined), { ...DEFAULT_SETTINGS });
    assert.deepEqual(sanitizeSettings("x"), { ...DEFAULT_SETTINGS });
  });

  test("keeps valid values, drops unknown keys and wrong types", () => {
    const settings = sanitizeSettings({ includeWaypoints: false, timesForPlanned: "yes", other: 1 });
    assert.equal(settings.includeWaypoints, false);
    assert.equal(settings.timesForPlanned, DEFAULT_SETTINGS.timesForPlanned);
    assert.ok(!("other" in settings));
  });

  test("choice settings only accept their options", () => {
    for (const [key, choices] of Object.entries(SETTING_CHOICES)) {
      assert.equal(sanitizeSettings({ [key]: choices.at(-1) })[key], choices.at(-1));
      assert.equal(sanitizeSettings({ [key]: "nope" })[key], DEFAULT_SETTINGS[key]);
      assert.ok(choices.includes(DEFAULT_SETTINGS[key]), `${key} default is a valid choice`);
    }
  });
});
