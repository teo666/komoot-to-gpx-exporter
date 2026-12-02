// Validates an XML document against an XSD with libxml2 compiled to
// WebAssembly (same results on every machine, no system xmllint needed).
// Usage: node validate-xml.mjs <document.xml> <schema.xsd>
// Exit code 0 when valid; errors are printed on stderr.
import { readFileSync } from "node:fs";
import path from "node:path";
import { validateXML } from "xmllint-wasm";

const [documentPath, schemaPath] = process.argv.slice(2);
const result = await validateXML({
  xml: [{ fileName: path.basename(documentPath), contents: readFileSync(documentPath, "utf8") }],
  schema: [{ fileName: path.basename(schemaPath), contents: readFileSync(schemaPath, "utf8") }]
});

if (!result.valid) {
  process.stderr.write(result.rawOutput || JSON.stringify(result.errors, null, 2));
  process.exit(1);
}
