// node standard/verify.mjs [page.html] [--shots] [--sheets S-01,S-03]
// For every sheet on the page: arch-lint at 1440 and at 390, the engine's line-end check, and (with --shots) a capture
// of the sheet at 1440 into standard/shots/. Prints one line per check; exits 1 if anything fails.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const BROWSER = join(ROOT, "engine", "browser");
const argv = process.argv.slice(2);
const page = resolve(argv.find((arg) => !arg.startsWith("--")) ?? join(HERE, "specimen.html"));
const shots = argv.includes("--shots");
const pick = argv.find((arg) => arg.startsWith("--sheets="))?.slice(9).split(",");
const html = readFileSync(page, "utf8");
const sheets = [...new Set([...html.matchAll(/data-sheet="([^"]+)"/g)].map((m) => m[1]))].filter((id) => !pick || pick.includes(id));
const run = (args) => spawnSync(process.execPath, args, { encoding: "utf8" });
let bad = 0;
if (shots) mkdirSync(join(HERE, "shots"), { recursive: true });
for (const id of sheets) {
  const select = `[data-sheet="${id}"]`;
  for (const width of ["1440", "390"]) {
    const r = run([join(ROOT, "kit", "arch-lint.mjs"), page, "--select", select, "--width", width, "--height", "1100", "--json"]);
    let result;
    try {
      result = JSON.parse(r.stdout);
    } catch {
      console.log(`ERROR ${id} lint ${width}: ${r.stderr.slice(0, 300)}`);
      bad++;
      continue;
    }
    const failed = result.checks.filter((c) => !c.pass);
    if (failed.length) bad++;
    console.log(`${failed.length ? "FAIL" : "pass"} ${id} arch-lint @${width}${failed.length ? " · " + failed.map((c) => `${c.name}: ${c.detail}`).join(" | ") : ""}`);
  }
  const lines = run([join(BROWSER, "lines.mjs"), page, "--select", select, "--height", "6000", ...(shots ? ["--out", join(HERE, "shots", `${id}-lines.png`)] : [])]);
  const verdict = (lines.stdout + lines.stderr).split("\n").find((l) => l.startsWith("line ends")) ?? lines.stderr.trim().slice(0, 200);
  if (lines.status !== 0) bad++;
  console.log(`${lines.status === 0 ? "pass" : "FAIL"} ${id} ${verdict}`);
  if (shots) {
    const cap = run([join(BROWSER, "capture.mjs"), page, "--out", join(HERE, "shots", `${id}.png`), "--select", select, "--height", "1100"]);
    if (cap.status !== 0) console.log(`ERROR ${id} capture: ${cap.stderr.slice(0, 200)}`);
  }
}
console.log(bad ? `verify: ${bad} failing checks across ${sheets.length} sheets` : `verify: ${sheets.length} sheets clean`);
process.exit(bad ? 1 : 0);
