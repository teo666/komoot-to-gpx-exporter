// End-to-end tests against the live komoot.com site (network required).
// Run with `pnpm build && pnpm test:e2e` (HEADED=1 to watch).
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import {
  TOURS,
  downloadedFileNames,
  expandWidget,
  launchWithExtension,
  navigate,
  openKomoot,
  waitForDownloads,
  waitForStatus,
  widget
} from "./extension.mjs";

/**
 * Like assert.match, without dumping a whole GPX file on failure.
 * @param {string} text
 * @param {RegExp} pattern
 */
function assertContains(text, pattern) {
  assert.ok(pattern.test(text), `${pattern} not found in: ${text.slice(0, 400)}…`);
}

describe("widget on komoot.com", () => {
  let browser;
  const seen = new Set();

  before(async () => {
    browser = await launchWithExtension();
  });

  after(async () => {
    await browser?.close();
  });

  test("detects the open tour and records it in the history", async () => {
    const page = await openKomoot(browser.context, TOURS.planned.url);
    await waitForStatus(page, /Lucca/);
    await expandWidget(page);
    await widget(page, "#komoot-gpx-export-tab-history").click();
    await widget(page, "#komoot-gpx-export-history-list li").first().waitFor();
    const title = await widget(page, "#komoot-gpx-export-history-list .komoot-gpx-export-track-title").first().textContent();
    assert.match(title, /Lucca/);
  });

  test("adds the tour to the saved list and downloads a GPX", async () => {
    const page = browser.context.pages()[0];
    await widget(page, "#komoot-gpx-export-tab-saved").click();
    await widget(page, "#komoot-gpx-export-button").click();
    await widget(page, "#komoot-gpx-export-track-list li").first().waitFor();
    await widget(page, "#komoot-gpx-export-track-list .komoot-gpx-export-track-download").first().click();

    const [download] = await waitForDownloads(browser.downloadsDir, seen);
    assertContains(download.text, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
    assertContains(download.text, /<gpx version="1\.1"/);
    // The API translates names into the browser language (en-US here).
    assertContains(download.text, /<trk><name>[^<]*Lucca[^<]*<\/name>/);
    assert.ok(!download.text.includes("<time>"), "planned tours must not get estimated times");
    assertContains(download.text, /creator="Komoot GPX Export \d+\.\d+\.\d+"/);
    assertContains(download.text, /<metadata><name>[^<]*Lucca[^<]*<\/name><desc>59\.6 km · ↑555 m · ↓555 m · 2:46 h<\/desc><link href="https:\/\/www\.komoot\.com\/tour\/984826729">/);
    assertContains(download.text, /<type>racebike<\/type>/);
    // Highlights and points of interest from the timeline.
    assertContains(download.text, /<\/metadata><wpt lat="[\d.]+" lon="[\d.]+">(<ele>[^<]*<\/ele>)?<name>Lucca<\/name><type>POI<\/type><\/wpt>/);
    assertContains(download.text, /<type>Highlight<\/type><\/wpt>/);
    const points = download.text.match(/<trkpt /g) || [];
    assert.ok(points.length > 1000, `expected many track points, got ${points.length}`);
    await waitForStatus(page, /\.gpx/);
  });

  test("recorded tours get real timestamps", async () => {
    const page = await openKomoot(browser.context, TOURS.recorded.url);
    await waitForStatus(page, /Stifter/);
    await expandWidget(page);
    await widget(page, "#komoot-gpx-export-tab-history").click();
    await widget(page, "#komoot-gpx-export-history-list .komoot-gpx-export-track-download").first().click();
    const [download] = await waitForDownloads(browser.downloadsDir, seen);
    assertContains(download.text, /<trkpt lat="48\.722289" lon="13\.643652"><ele>601\.1<\/ele><time>2026-10-27T07:50:06\.000Z<\/time><\/trkpt>/);
    assertContains(download.text, /<time>2026-10-27T12:30:45\.000Z<\/time><\/trkpt><\/trkseg>/);
    // Emoji and dashes survive in the file name.
    const names = await downloadedFileNames(browser.worker);
    assert.ok(names.includes("🪨 Adalbert Stifter Bike Trail gravel loop – BAVARIAN FOREST.gpx"), names.join(" | "));
    await navigate(page, TOURS.planned.url);
  });

  test("follows single-page navigation without waiting for a poll", async () => {
    const page = browser.context.pages()[0];
    await waitForStatus(page, /Lucca/);
    // Let Komoot's router finish hydrating, or it may rewrite the URL we push.
    await page.waitForLoadState("load");
    await page.waitForTimeout(1500);
    const started = Date.now();
    // What Komoot's router does when a tour is opened from a list.
    await page.evaluate(() => history.pushState({}, "", "/it-it/smarttour/37406527"));
    await waitForStatus(page, /Pirano|Portorož|37406527/, 3000);
    assert.ok(Date.now() - started < 3000);
    await page.evaluate(() => history.back());
    await waitForStatus(page, /Lucca|984826729/, 3000);
    await page.waitForLoadState("load");
  });

  test("settings: waypoints off, estimated times on", async () => {
    const page = browser.context.pages()[0];
    await navigate(page, TOURS.planned.url);
    await expandWidget(page);
    await widget(page, "#komoot-gpx-export-settings").click();
    await widget(page, "#komoot-gpx-export-view-settings").waitFor();
    assert.equal(await widget(page, "#komoot-gpx-export-tabs").isHidden(), true);
    if (process.env.SCREENSHOTS) {
      await page.screenshot({ path: `${process.env.SCREENSHOTS}/settings.png` });
    }

    await widget(page, "[data-setting='includeWaypoints']").uncheck();
    await widget(page, "[data-setting='timesForPlanned']").check();
    const stored = await browser.worker.evaluate(() => chrome.storage.local.get("komootGpxSettings"));
    assert.equal(stored.komootGpxSettings.includeWaypoints, false);
    assert.equal(stored.komootGpxSettings.timesForPlanned, true);

    await widget(page, "#komoot-gpx-export-settings").click();
    await widget(page, "#komoot-gpx-export-tab-saved").click();
    await widget(page, "#komoot-gpx-export-track-list .komoot-gpx-export-track-download").first().click();
    const [download] = await waitForDownloads(browser.downloadsDir, seen);
    assert.ok(!download.text.includes("<wpt"), "no waypoints when disabled");
    assertContains(download.text, /<trkpt [^>]+><ele>[^<]+<\/ele><time>2022-11-24T21:54:46\.449Z<\/time><\/trkpt>/);

    // Back to the defaults for the next tests.
    await widget(page, "#komoot-gpx-export-settings").click();
    await widget(page, "[data-setting='includeWaypoints']").check();
    await widget(page, "[data-setting='timesForPlanned']").uncheck();
    await widget(page, "#komoot-gpx-export-settings").click();
  });

  test("list shows statistics and the profile of the active track", async () => {
    const page = browser.context.pages()[0];
    await expandWidget(page);
    await widget(page, "#komoot-gpx-export-tab-saved").click();
    const meta = widget(page, "#komoot-gpx-export-track-list .komoot-gpx-export-track-meta").first();
    await page.waitForFunction(() => /km/.test(document.getElementById("komoot-gpx-export-host")?.shadowRoot?.querySelector("#komoot-gpx-export-track-list .komoot-gpx-export-track-meta")?.textContent || ""), null, { timeout: 15000 });
    assert.match(await meta.textContent(), /ID 984826729 · 59[.,]6 km · ↑555 m/);
    await widget(page, "#komoot-gpx-export-track-list .komoot-gpx-export-track-title").first().click();
    await widget(page, "#komoot-gpx-export-track-list li[data-active='true'] svg.komoot-gpx-export-track-profile").waitFor({ timeout: 15000 });
    if (process.env.SCREENSHOTS) {
      await page.screenshot({ path: `${process.env.SCREENSHOTS}/list.png` });
    }
  });

  test("adds a smart tour by ID", async () => {
    const page = browser.context.pages()[0];
    await widget(page, "#komoot-gpx-export-by-id").click();
    await widget(page, "#komoot-gpx-export-modal-input").fill(TOURS.smart.id);
    await widget(page, "#komoot-gpx-export-modal-submit").click();
    await page.waitForFunction(() => {
      const list = document.getElementById("komoot-gpx-export-host")?.shadowRoot?.getElementById("komoot-gpx-export-track-list");
      return list && list.children.length >= 2;
    }, null, { timeout: 20000 });
    const titles = await widget(page, "#komoot-gpx-export-track-list .komoot-gpx-export-track-title").allTextContents();
    assert.ok(titles.some((title) => /Pirano|Portorož/.test(title)), titles.join(" | "));
  });

  test("keeps the saved list after a reload", async () => {
    const page = browser.context.pages()[0];
    await page.reload({ waitUntil: "domcontentloaded" });
    await widget(page, "#komoot-gpx-export-widget[data-ready='true']").waitFor({ timeout: 20000 });
    await expandWidget(page);
    await widget(page, "#komoot-gpx-export-tab-saved").click();
    await page.waitForFunction(() => {
      const list = document.getElementById("komoot-gpx-export-host")?.shadowRoot?.getElementById("komoot-gpx-export-track-list");
      return list && list.children.length >= 2;
    }, null, { timeout: 20000 });
  });

  test("download all as one GPX file", async () => {
    const page = browser.context.pages()[0];
    await widget(page, "#komoot-gpx-export-settings").click();
    await widget(page, "[data-setting='downloadAllMode']").selectOption("merged");
    await widget(page, "#komoot-gpx-export-settings").click();
    await widget(page, "#komoot-gpx-export-tab-saved").click();
    await widget(page, "#komoot-gpx-export-download-all").click();

    const [download] = await waitForDownloads(browser.downloadsDir, seen);
    assert.equal((download.text.match(/<trk>/g) || []).length, 2);
    assertContains(download.text, /<metadata><name>Komoot – 2 (tracks|tracce)<\/name><bounds /);
    const names = await downloadedFileNames(browser.worker);
    assert.match(names.at(-1), /^komoot-2-tracks-\d{4}-\d{2}-\d{2}\.gpx$/);

    await widget(page, "#komoot-gpx-export-settings").click();
    await widget(page, "[data-setting='downloadAllMode']").selectOption("separate");
    await widget(page, "#komoot-gpx-export-settings").click();
  });

  test("adds a whole collection", async () => {
    const page = browser.context.pages()[0];
    await navigate(page, TOURS.collection.url);
    await expandWidget(page);
    const before = await widget(page, "#komoot-gpx-export-track-list li").count();
    // A collection page is a list: no tour gets selected from its inline data.
    await waitForStatus(page, /^(?!.*(Bike|Runde|Tour )).*/);
    await widget(page, "#komoot-gpx-export-collection").click();
    await waitForStatus(page, /10/);
    const after = await widget(page, "#komoot-gpx-export-track-list li").count();
    assert.equal(after - before, 10);
    if (process.env.SCREENSHOTS) {
      await page.screenshot({ path: `${process.env.SCREENSHOTS}/collection.png` });
    }

    await navigate(page, TOURS.planned.url);
    assert.equal(await widget(page, "#komoot-gpx-export-collection").isHidden(), true);
  });

  test("file formats: TCX course and GPX track + route", async () => {
    const page = browser.context.pages()[0];
    await expandWidget(page);
    const setFormat = async (format) => {
      await widget(page, "#komoot-gpx-export-settings").click();
      await widget(page, "[data-setting='format']").selectOption(format);
      await widget(page, "#komoot-gpx-export-settings").click();
      await widget(page, "#komoot-gpx-export-tab-saved").click();
    };
    const downloadFirst = async () => {
      await widget(page, "#komoot-gpx-export-track-list .komoot-gpx-export-track-download").first().click();
      const [download] = await waitForDownloads(browser.downloadsDir, seen);
      return { ...download, name: (await downloadedFileNames(browser.worker)).at(-1) };
    };

    await setFormat("tcx");
    const tcx = await downloadFirst();
    assert.match(tcx.name, /\.tcx$/);
    assertContains(tcx.text, /<TrainingCenterDatabase [^>]+><Courses><Course><Name>[^<]{1,15}<\/Name><Lap>/);
    assertContains(tcx.text, /<CoursePoint><Name>/);

    await setFormat("gpx-track-route");
    const route = await downloadFirst();
    assert.match(route.name, /\.gpx$/);
    assertContains(route.text, /<rte><name>[^<]+<\/name>.*<rtept /);

    await setFormat("gpx-track");
  });

  test("toolbar popup lists the tracks and downloads them", async () => {
    const popup = await browser.context.newPage();
    await popup.setViewportSize({ width: 400, height: 640 });
    await popup.goto(`chrome-extension://${browser.extensionId}/popup.html`);
    await popup.locator("#list li").first().waitFor();
    assert.ok(await popup.locator("#list li").count() >= 12);
    assert.match(await popup.locator("#list .item-meta").first().textContent(), /km/);

    await popup.locator("#tab-history").click();
    assert.ok(await popup.locator("#list li").count() >= 2);
    await popup.locator("#tab-saved").click();

    await popup.locator(".item-download").first().click();
    const [download] = await waitForDownloads(browser.downloadsDir, seen);
    assertContains(download.text, /<gpx version="1\.1"/);
    assertContains(download.text, /<trkpt /);
    await popup.waitForFunction(() => document.getElementById("status").dataset.state === "success", null, { timeout: 20000 });
    if (process.env.SCREENSHOTS) {
      await popup.screenshot({ path: `${process.env.SCREENSHOTS}/popup.png` });
    }

    await popup.close();
  });

  test("every entry links to its page on komoot.com", async () => {
    const page = browser.context.pages()[0];
    await navigate(page, TOURS.planned.url);
    await expandWidget(page);
    await widget(page, "#komoot-gpx-export-tab-history").click();
    const links = await widget(page, "#komoot-gpx-export-history-list a.komoot-gpx-export-track-link").evaluateAll((elements) => elements.map((element) => element.href));
    assert.ok(links.includes("https://www.komoot.com/tour/984826729"), links.join(" | "));
    assert.ok(links.includes("https://www.komoot.com/smarttour/37406527"), links.join(" | "));
    if (process.env.SCREENSHOTS) {
      await page.screenshot({ path: `${process.env.SCREENSHOTS}/links.png` });
    }

    const [opened] = await Promise.all([
      browser.context.waitForEvent("page"),
      widget(page, "#komoot-gpx-export-history-list a.komoot-gpx-export-track-link").first().click()
    ]);
    await opened.waitForLoadState("domcontentloaded");
    assert.match(opened.url(), /komoot\.com\/(it-it\/)?(tour|smarttour)\/\d+/);
    await opened.close();

    const popup = await browser.context.newPage();
    await popup.goto(`chrome-extension://${browser.extensionId}/popup.html`);
    await popup.locator("#list a.item-title").first().waitFor();
    assert.match(await popup.locator("#list a.item-title").first().getAttribute("href"), /^https:\/\/www\.komoot\.com\/(tour|smarttour)\/\d+$/);
    await popup.close();
  });

  test("units: like on Komoot by default, imperial on request", async () => {
    const page = browser.context.pages()[0];
    await navigate(page, TOURS.planned.url);
    await expandWidget(page);
    const detected = await browser.worker.evaluate(() => chrome.storage.local.get("komootGpxDetectedUnits"));
    assert.equal(detected.komootGpxDetectedUnits, "metric");

    const firstMeta = () => widget(page, "#komoot-gpx-export-track-list .komoot-gpx-export-track-meta").first().textContent();
    await widget(page, "#komoot-gpx-export-tab-saved").click();
    assert.match(await firstMeta(), / km · ↑[\d.,]+ m$/);

    await widget(page, "#komoot-gpx-export-settings").click();
    await widget(page, "[data-setting='units']").selectOption("imperial");
    await widget(page, "#komoot-gpx-export-settings").click();
    await widget(page, "#komoot-gpx-export-tab-saved").click();
    assert.match(await firstMeta(), / mi · ↑[\d.,]+ ft$/);

    await widget(page, "#komoot-gpx-export-track-list .komoot-gpx-export-track-download").first().click();
    const [download] = await waitForDownloads(browser.downloadsDir, seen);
    assertContains(download.text, /<desc>[\d.]+ mi · ↑\d+ ft · ↓\d+ ft/);
    assertContains(download.text, /<ele>[\d.]+<\/ele>/);

    const popup = await browser.context.newPage();
    await popup.goto(`chrome-extension://${browser.extensionId}/popup.html`);
    await popup.locator("#list .item-meta").first().waitFor();
    assert.match(await popup.locator("#list .item-meta").first().textContent(), / mi · ↑[\d.,]+ ft$/);
    await popup.close();

    await widget(page, "#komoot-gpx-export-settings").click();
    await widget(page, "[data-setting='units']").selectOption("auto");
    await widget(page, "#komoot-gpx-export-settings").click();
  });
});
