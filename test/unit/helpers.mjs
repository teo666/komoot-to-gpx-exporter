import { execFileSync, spawnSync } from "node:child_process";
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
 * Tells whether xmllint is installed (macOS and GitHub's Ubuntu runners have it).
 */
export const hasXmllint = spawnSync("xmllint", ["--version"]).status === 0;

/**
 * Validates an XML document with xmllint, optionally against an XSD schema.
 * @param {string} xml - The document.
 * @param {string} [schema] - Schema file name in test/fixtures.
 * @returns {{ok: boolean, output: string}}
 */
export function xmllint(xml, schema) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "komoot-gpx-xml-"));
  const file = path.join(dir, "doc.xml");
  writeFileSync(file, xml);
  const args = ["--noout"];
  if (schema) {
    args.push("--schema", path.join(fixturesDir, schema));
  }

  args.push(file);
  try {
    execFileSync("xmllint", args, { stdio: "pipe" });
    return { ok: true, output: "" };
  } catch (error) {
    return { ok: false, output: String(error.stderr || error.message) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
