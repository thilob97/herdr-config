#!/bin/sh
# Gemeinsamer Nachweis für dieses Repo: führt die Schritte aus .fabric/pipeline.json
# nacheinander per `sh -c` aus und bricht beim ersten Fehler ab.
set -eu
root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$root"
node - <<'JS'
const fs = require("node:fs");
const { spawnSync } = require("node:child_process");

let data;
try {
  data = JSON.parse(fs.readFileSync(".fabric/pipeline.json", "utf8"));
} catch (err) {
  console.error(`Ungültige .fabric/pipeline.json: ${err.message}`);
  process.exit(1);
}

for (const step of Array.isArray(data.steps) ? data.steps : []) {
  const name = step?.name;
  const command = step?.run;
  if (typeof name !== "string" || !name.trim() || typeof command !== "string" || !command.trim()) {
    console.error(`Ungültiger Schritt in .fabric/pipeline.json: ${JSON.stringify(step)}`);
    process.exit(1);
  }
  console.log(`==> ${name}`);
  const result = spawnSync("sh", ["-c", command], { cwd: ".", stdio: "inherit" });
  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status ?? 1);
}
JS
