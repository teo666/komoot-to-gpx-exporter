import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const fixturesDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../fixtures");
export const rootDir = path.resolve(fixturesDir, "../..");

/**
 * Reads a JSON fixture (real Komoot API responses, see test/fixtures).
 * @param {string} name - File name without extension.
 */
export function fixture(name) {
  return JSON.parse(readFileSync(path.join(fixturesDir, `${name}.json`), "utf8"));
}

/**
 * XML schema validation is always available: it runs libxml2 compiled to
 * WebAssembly (xmllint-wasm), so results do not depend on the system.
 */
export const hasXmllint = true;

/**
 * Validates an XML document against an XSD schema of test/fixtures.
 * @param {string} xml - The document.
 * @param {string} schema - Schema file name in test/fixtures.
 * @returns {{ok: boolean, output: string}}
 */
export function xmllint(xml, schema) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "komoot-gpx-xml-"));
  const file = path.join(dir, "doc.xml");
  writeFileSync(file, xml);
  try {
    execFileSync(process.execPath, [path.join(rootDir, "test", "unit", "validate-xml.mjs"), file, path.join(fixturesDir, schema)], { stdio: "pipe" });
    return { ok: true, output: "" };
  } catch (error) {
    return { ok: false, output: String(error.stderr || error.message) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
