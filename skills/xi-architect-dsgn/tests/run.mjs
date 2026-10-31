// node tests/run.mjs — builds the fixtures, then proves arch-lint catches what it claims to catch:
// the clean plate passes every check (and the engine's line-end check); each broken plate fails its named check.
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const LINT = join(HERE, "..", "kit", "arch-lint.mjs");
const LINES = join(HERE, "..", "engine", "browser", "lines.mjs");
execFileSync(process.execPath, [join(HERE, "build-fixtures.mjs")], { stdio: "inherit" });
const expect = JSON.parse(readFileSync(join(HERE, "fixtures", "expect.json"), "utf8"));
let bad = 0;
for (const [name, wanted] of Object.entries(expect)) {
  const run = spawnSync(process.execPath, [LINT, join(HERE, "fixtures", `${name}.html`), "--json"], { encoding: "utf8" });
  let result;
  try {
    result = JSON.parse(run.stdout);
  } catch {
    console.log(`ERROR ${name}: ${run.stderr || run.stdout}`);
    bad++;
    continue;
  }
  const failed = result.checks.filter((c) => !c.pass).map((c) => c.name);
  const ok = wanted.length ? wanted.every((w) => failed.includes(w)) && failed.every((f) => wanted.includes(f)) : failed.length === 0;
  if (!ok) bad++;
  console.log(`${ok ? "ok  " : "BAD "} ${name.padEnd(18)} expected [${wanted.join(", ") || "clean"}] · failed [${failed.join(", ") || "none"}]`);
}
const lines = spawnSync(process.execPath, [LINES, join(HERE, "fixtures", "clean.html"), "--select", ".arch-sheet"], { encoding: "utf8" });
const lineOut = (lines.stdout + lines.stderr).trim().split("\n").filter((l) => l.startsWith("line ends"));
console.log(`${lines.status === 0 ? "ok  " : "BAD "} clean line ends    ${lineOut.join(" ") || lines.stderr}`);
if (lines.status !== 0) bad++;
console.log(bad ? `fixtures: ${bad} unexpected results` : "fixtures: all as expected");
process.exit(bad ? 1 : 0);
