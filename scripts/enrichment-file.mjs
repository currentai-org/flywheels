// Reads and writes data/enrichment.local.js, the dashboard's additions to each
// partner (flywheel placements, contributions, next steps). The file is a script
// that sets window.PARTNER_ENRICHMENT, so the pages can load it even from file://.

import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const ENRICHMENT_FILE = join(root, "data", "enrichment.local.js");
export const PARTNERS_FILE = join(root, "data", "partners.local.js");

// Pulls the JSON object out of a generated `window.X = {...};` file.
export async function readWindowJson(file) {
  const text = await readFile(file, "utf8");
  const start = text.indexOf("{"), end = text.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error(`No data in ${file}`);
  return JSON.parse(text.slice(start, end + 1));
}

export async function readEnrichment() {
  try {
    const data = await readWindowJson(ENRICHMENT_FILE);
    data.partners ||= {};
    return data;
  } catch (err) {
    if (err.code === "ENOENT") return { version: 1, partners: {} };
    throw err;
  }
}

export async function writeEnrichment(data) {
  await mkdir(dirname(ENRICHMENT_FILE), { recursive: true });
  const tmp = ENRICHMENT_FILE + ".tmp";
  await writeFile(
    tmp,
    "// Flywheel enrichment saved by scripts/serve.mjs. Private partner data: never commit this file.\n" +
      `window.PARTNER_ENRICHMENT = ${JSON.stringify({ version: 1, ...data }, null, 2)};\n`,
  );
  await rename(tmp, ENRICHMENT_FILE); // atomic, so a page never loads half a file
}
