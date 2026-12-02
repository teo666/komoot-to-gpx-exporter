// Helpers to drive the built Chrome extension (dist/chrome) in Playwright's
// Chromium against the live komoot.com site.
import { mkdtemp, readdir, readFile, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const extensionDir = path.join(rootDir, "dist", "chrome");

// Public tours used by the tests (checked on 2026-12-02).
export const TOURS = {
  // Editorial tour (planned): komoot.com/tour/984826729, discover id e984826729.
  planned: { id: "984826729", url: "https://www.komoot.com/it-it/tour/984826729" },
  // Public recorded tour (tour_recorded, 2026-10-27T07:50:06Z, 16839 s).
  recorded: { id: "3368123274", url: "https://www.komoot.com/it-it/tour/3368123274" },
  // Smart tour: komoot.com/smarttour/37406527.
  smart: { id: "37406527", url: "https://www.komoot.com/it-it/smarttour/37406527" },
  // Public collection of 10 planned tours.
  collection: { id: "2526528", url: "https://www.komoot.com/it-it/collection/2526528" }
};

/**
 * Launches Chromium with the extension loaded and downloads saved to a
 * temporary folder.
 * @returns {Promise<{context: import("playwright").BrowserContext, extensionId: string, downloadsDir: string, close: Function}>}
 */
export async function launchWithExtension() {
  const userDataDir = await mkdtemp(path.join(os.tmpdir(), "komoot-gpx-profile-"));
  const downloadsDir = await mkdtemp(path.join(os.tmpdir(), "komoot-gpx-downloads-"));
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: "chromium",
    headless: process.env.HEADED ? false : true,
    acceptDownloads: true,
    downloadsPath: downloadsDir,
    locale: "en-US",
    args: [
      `--disable-extensions-except=${extensionDir}`,
      `--load-extension=${extensionDir}`
    ]
  });

  let [worker] = context.serviceWorkers();
  if (!worker) {
    worker = await context.waitForEvent("serviceworker");
  }

  const extensionId = new URL(worker.url()).host;

  // Playwright saves downloads under GUID names: record the file names the
  // extension asks for.
  await worker.evaluate(() => {
    const original = chrome.downloads.download.bind(chrome.downloads);
    self.__requestedFileNames = [];
    chrome.downloads.download = (options, ...rest) => {
      self.__requestedFileNames.push(options.filename);
      return original(options, ...rest);
    };
  });

  return {
    context,
    extensionId,
    downloadsDir,
    worker,
    async close() {
      await context.close();
      await rm(userDataDir, { recursive: true, force: true });
      await rm(downloadsDir, { recursive: true, force: true });
    }
  };
}

/**
 * Opens a Komoot page, dismisses the cookie banner and waits for the widget.
 * @param {import("playwright").BrowserContext} context
 * @param {string} url
 * @returns {Promise<import("playwright").Page>}
 */
export async function openKomoot(context, url) {
  const page = context.pages()[0] || await context.newPage();
  await navigate(page, url);
  await dismissCookieBanner(page);
  return page;
}

/**
 * Loads a Komoot page and waits for the widget. Komoot's router may start
 * its own navigation (e.g. after history.back()), which aborts page.goto:
 * retry once in that case.
 * @param {import("playwright").Page} page
 * @param {string} url
 */
export async function navigate(page, url) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      await page.goto(url, { waitUntil: "domcontentloaded" });
      break;
    } catch (error) {
      if (attempt > 0 || !/interrupted|ERR_ABORTED|frame was detached/i.test(String(error))) {
        throw error;
      }

      await page.waitForLoadState("load").catch(() => {});
    }
  }

  await page.locator("#komoot-gpx-export-widget[data-ready='true']").waitFor({ timeout: 20000 });
}

/**
 * Rejects optional cookies when Komoot shows its consent banner.
 * @param {import("playwright").Page} page
 */
export async function dismissCookieBanner(page) {
  const reject = page.getByRole("button", { name: /reject|rifiuta|ablehnen|refuser|rechazar|only necessary|solo necessari/i }).first();
  try {
    await reject.click({ timeout: 4000 });
  } catch (_error) {
    // No banner.
  }
}

/**
 * Returns a locator inside the widget's (open) shadow root.
 * @param {import("playwright").Page} page
 * @param {string} selector
 */
export function widget(page, selector) {
  return page.locator(`#komoot-gpx-export-host ${selector}`);
}

/**
 * Expands the widget if it is collapsed.
 * @param {import("playwright").Page} page
 */
export async function expandWidget(page) {
  const collapsed = await widget(page, "#komoot-gpx-export-widget").getAttribute("data-collapsed");
  if (collapsed === "true") {
    await widget(page, "#komoot-gpx-export-collapse").click();
  }
}

/**
 * Waits for the status line to match a pattern.
 * @param {import("playwright").Page} page
 * @param {RegExp} pattern
 */
export async function waitForStatus(page, pattern, timeout = 20000) {
  await page.waitForFunction(
    ([source, flags]) => {
      const text = document.getElementById("komoot-gpx-export-host")?.shadowRoot?.getElementById("komoot-gpx-export-status")?.textContent || "";
      return new RegExp(source, flags).test(text);
    },
    [pattern.source, pattern.flags],
    { timeout }
  );
}

/**
 * Waits until `count` new files appear in the downloads folder and returns
 * their contents. Downloads go through chrome.downloads in the extension, so
 * they are read from disk rather than from Playwright download events.
 * @param {string} downloadsDir
 * @param {Set<string>} known - Files already seen (updated in place).
 * @param {number} [count=1]
 * @returns {Promise<Array<{file: string, text: string}>>}
 */
export async function waitForDownloads(downloadsDir, known, count = 1, timeout = 30000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const files = (await readdir(downloadsDir)).filter((file) => !known.has(file) && !file.endsWith(".crdownload"));
    if (files.length >= count) {
      const result = [];
      for (const file of files) {
        const fullPath = path.join(downloadsDir, file);
        if ((await stat(fullPath)).size === 0) {
          continue;
        }

        known.add(file);
        result.push({ file, text: await readFile(fullPath, "utf8") });
      }

      if (result.length >= count) {
        return result;
      }
    }

    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  throw new Error(`Timed out waiting for ${count} download(s) in ${downloadsDir}`);
}

/**
 * Returns the file names the extension passed to chrome.downloads.download.
 * @param {import("playwright").Worker} worker - The extension service worker.
 * @returns {Promise<Array<string>>}
 */
export async function downloadedFileNames(worker) {
  return worker.evaluate(() => self.__requestedFileNames || []);
}
