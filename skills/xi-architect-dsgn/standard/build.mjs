// node standard/build.mjs [--audit] → standard/specimen.html: the office drawing standard, drawn by the kit it documents.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { archPage } from "../kit/arch-page.mjs";
import { a, k } from "./common.mjs";
import { s01, s02, s03, s04 } from "./plates-a.mjs";
import { s00, s05, s06, s07, s08 } from "./plates-b.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const only = process.argv.find((arg) => arg.startsWith("--only="))?.slice(7);
const INDEX = [
  ["S-00", "Index", "The standard in one paragraph; provenance"],
  ["S-01", "Pens and line types", "Ten pens, their widths and uses; hierarchy in plan"],
  ["S-02", "Value and mass", "Profile, edges, shade side, one meaningful face, poché, context"],
  ["S-03", "Projections", "One pavilion as plan, section, elevation, iso, dimetric, trimetric, plan oblique, exploded"],
  ["S-04", "Symbols", "Grid, section and elevation markers, room tag, north, scale, dimensions, door, break, leader"],
  ["S-05", "Annotation and type", "Keyed leaders in a column; title, label, caption"],
  ["S-06", "Hatch and material", "Hatch library and a wall base detail"],
  ["S-07", "Palettes", "Nine material boards, accent families, the paper theme"],
  ["S-08", "Sheets and boards", "Board grids, sheet navigation, paper sizes, the web collapse"],
  ["A-201", "Daylight study (example)", "examples/daylight — section and cutaway isometric; the sun moves the light through both"],
];
const plates = { s00: () => s00(INDEX), s01, s02, s03, s04, s05, s06, s07, s08 };
const chosen = Object.entries(plates).filter(([id]) => !only || only.split(",").includes(id));
const body = a.hatchDefs("ah").replace("<defs>", '<svg class="iso-svg" width="0" height="0" style="position:absolute" aria-hidden="true"><defs>').replace("</defs>", "</defs></svg>") + chosen.map(([, plate]) => plate()).join("");
const file = join(HERE, only ? `specimen-${only.replace(/,/g, "-")}.html` : "specimen.html");
writeFileSync(file, archPage({ k, title: "XI Drawing Standard", heading: "XI Drawing Standard · xi-architect-dsgn", body, width: 1240 }));
console.log(`specimen: ${chosen.length} plates → ${file}`);
