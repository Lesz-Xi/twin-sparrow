#!/usr/bin/env python3
"""Build a create-paper edition: one paper folder -> one offline HTML page and its build receipt.

Usage: python3 -I scripts/build_edition.py <paper_dir> [--out <page.html>] [--strip key|argument]
       (default out: <paper_dir>/build/paper.html; the receipt is build-info.json beside it)
       The strip under the cover is the argument when the front matter has one, else the key findings;
       --strip chooses, for comparing the two.

The paper folder holds:
  paper.md        Pandoc Markdown with YAML front matter (templates/paper.md is the skeleton)
  exhibits/*.json one spec per exhibit, each pointing to its CSV (references/visual-system.md)
  a bibliography  if the front matter names one (BibTeX or CSL JSON); citations are formatted offline

Pandoc does the text: citations (citeproc), notes and maths (MathML). edition_filter.lua marks sections,
exhibits, notes and cross-references; this script draws them with layout.py and exhibits.py, assembles the
page with assemble.py and refuses to finish unless check_edition.py passes. Print the PDF from the page with
print_pdf.mjs. Stdlib only, plus pandoc 3.1 or later.
"""
from __future__ import annotations

import collections
import hashlib
import html
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SKILL = HERE.parent
sys.dont_write_bytecode = True   # the skill folder ships no caches (see _research/tests/test_packages.py)
sys.path.insert(0, str(HERE))
import assemble  # noqa: E402
import check_edition  # noqa: E402
import exhibits  # noqa: E402
import layout  # noqa: E402

READER = "markdown-raw_html-raw_attribute-raw_tex"   # no raw markup: a paper cannot inject HTML or fake a marker
FILTER = HERE / "edition_filter.lua"
META_TEMPLATE = SKILL / "templates" / "meta.json.tpl"
REQUIRED = ("title", "byline", "date", "abstract")

SEC = re.compile(r"<!--sec:(.*?)-->")
EXHIBIT = re.compile(r"<!--exhibit:([\w-]+)-->")
NOTE = re.compile(r"<!--sn-->(.*?)(?:<!--sn-meta-->(.*?))?<!--/sn-->", re.S)
XREF = re.compile(r"<!--xref:([\w-]+)-->")


def pandoc(args: list[str], cwd: Path, stdin: str | None = None) -> str:
    exe = shutil.which("pandoc")
    if not exe:
        raise SystemExit("pandoc is not installed; the edition needs pandoc 3.1 or later")
    proc = subprocess.run([exe, *args], cwd=cwd, input=stdin, capture_output=True, text=True, timeout=180)
    if proc.returncode != 0 or proc.stderr.strip():
        raise SystemExit(f"pandoc stopped the build:\n{proc.stderr.strip() or f'exit {proc.returncode}'}")
    return proc.stdout


def pandoc_version() -> str:
    exe = shutil.which("pandoc")
    out = subprocess.run([exe, "--version"], capture_output=True, text=True, timeout=30).stdout if exe else ""
    return out.splitlines()[0].split()[-1] if out else ""


FRONT = re.compile(r"\A---[ \t]*\n(.*?\n)(?:---|\.\.\.)[ \t]*\n", re.S)


def read_meta(paper: Path) -> dict:
    """The front matter as plain text, so layout.py escapes it like any other text. Only the YAML block is
    read here: the plain writer would otherwise try to spell the body's maths as text."""
    front = FRONT.match((paper / "paper.md").read_text(encoding="utf-8"))
    if not front:
        raise SystemExit("paper.md must open with its YAML front matter, between --- lines")
    meta = json.loads(pandoc(["-f", READER, "-t", "plain", "--wrap=none", "--template", str(META_TEMPLATE)],
                             paper, stdin=f"---\n{front.group(1)}---\n"))
    errors = [f"front matter needs {k}" for k in REQUIRED if not str(meta.get(k, "")).strip()]
    side = meta.get("side", [])
    if not isinstance(side, list) or not all(isinstance(s, dict) and {"label", "text"} <= s.keys() for s in side):
        errors.append("side: a list of items, each with a label and a text")
    head = meta.get("running-head", {})
    if not isinstance(head, dict) or not set(head) <= {"left", "right"}:
        errors.append("running-head: a map with left and/or right")
    argument = meta.get("argument", [])
    if not isinstance(argument, list) or not all(isinstance(a, dict) and set(a) == {"step", "exhibit"}
                                                  and str(a["step"]).strip() and str(a["exhibit"]).strip() for a in argument):
        errors.append("argument: a list of steps, each with a step (its line) and an exhibit (its id)")
    if errors:
        raise SystemExit("paper.md front matter:\n" + "\n".join(errors))
    return meta


def render_text(paper: Path) -> str:
    return pandoc(["paper.md", "-f", READER, "-t", "html5", "--citeproc", "--lua-filter", str(FILTER),
                   "--mathml", "--wrap=none", "--fail-if-warnings", "-M", "link-citations=true"], paper)


def split_sections(text: str) -> list[tuple[dict, str]]:
    parts = SEC.split(text)
    if parts[0].strip():
        raise SystemExit("text before the first section heading: every paragraph belongs to a # section")
    out = []
    for raw, chunk in zip(parts[1::2], parts[2::2]):
        out.append((json.loads(raw), chunk))
    return out


def load_specs(paper: Path, order: list[str]) -> dict[str, tuple[dict, Path]]:
    folder = paper / "exhibits"
    specs, errors = {}, []
    for ex in order:
        path = folder / f"{ex}.json"
        if not path.is_file():
            errors.append(f"exhibit {ex}: exhibits/{ex}.json not found")
            continue
        spec = json.loads(path.read_text(encoding="utf-8"))
        if spec.get("id", ex) != ex:
            errors.append(f"exhibit {ex}: its spec says id {spec.get('id')!r}")
        errors += [f"exhibit {ex}: {e}" for e in exhibits.validate_spec(spec, path.parent)]
        specs[ex] = (spec, path.parent)
    if errors:
        raise SystemExit("exhibit specs:\n" + "\n".join(errors))
    return specs


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def build(paper: Path, out: Path | None = None, strip: str | None = None) -> tuple[Path, list[str]]:
    """strip: "key" (the exhibits marked key) or "argument" (the front matter's steps); by default the argument
    when the paper has one."""
    paper = paper.resolve()
    if not (paper / "paper.md").is_file():
        raise SystemExit(f"{paper}: no paper.md")
    out = (out or paper / "build" / "paper.html").resolve()
    meta = read_meta(paper)
    sections_raw = split_sections(render_text(paper))
    advisories: list[str] = []

    # exhibits, in reading order: each once, numbered figures and tables apart
    order = [ex for _, chunk in sections_raw for ex in EXHIBIT.findall(chunk)]
    twice = [ex for ex, n in collections.Counter(order).items() if n > 1]
    if twice:
        raise SystemExit(f"an exhibit appears once, in the text; placed twice: {twice}")
    specs = load_specs(paper, order)
    unused = sorted(p.stem for p in (paper / "exhibits").glob("*.json") if p.stem not in specs) if (paper / "exhibits").is_dir() else []
    if unused:
        advisories.append(f"exhibit specs not placed in the text: {unused}")
    advisories += [a for ex in order for a in exhibits.advisories(*specs[ex])]
    labels, counts = {}, collections.Counter()
    for ex in order:
        own = specs[ex][0].get("label")      # an exhibit with its own label ("Box 1") is not counted as a figure
        if own:
            labels[ex] = (own, None)
            continue
        kind = "Table" if specs[ex][0]["kind"] == "table" else "Figure"
        counts[kind] += 1
        labels[ex] = (kind, counts[kind])
    names = {ex: (k if n is None else f"{k} {n}") for ex, (k, n) in labels.items()}
    short = {ex: (k if n is None else f'{"Table" if k == "Table" else "Fig"} {n}') for ex, (k, n) in labels.items()}
    # the strip under the cover: the argument, step by step, in the author's order (a method paper's schematic may be
    # a step), or the key findings, in reading order (a schematic never is one)
    argument = meta.get("argument", [])
    strip = strip or ("argument" if argument else "key")
    if strip not in ("key", "argument"):
        raise SystemExit(f"--strip is key or argument, not {strip!r}")
    if strip == "argument":
        if not argument:
            raise SystemExit("--strip argument: the front matter has no argument")
        key = [str(a["exhibit"]) for a in argument]
        steps = {str(a["exhibit"]): str(a["step"]) for a in argument}
        missing = [ex for ex in key if ex not in specs]
        if missing:
            raise SystemExit(f"argument steps name exhibits that are not in the text: {missing}")
        if len(set(key)) < len(key):
            raise SystemExit("argument: each step has its own exhibit")
        if not 3 <= len(key) <= exhibits.MAX_KEY:
            raise SystemExit(f"argument: {len(key)} steps; the strip is one row of 3 to {exhibits.MAX_KEY}")
    else:
        key, steps = [ex for ex in order if specs[ex][0].get("key")], {}
        if len(key) > exhibits.MAX_KEY:
            raise SystemExit(f"{len(key)} exhibits are marked key; the strip holds at most {exhibits.MAX_KEY} (one row)")
        if order and len(key) < 3:
            advisories.append(f"{len(key)} key exhibits; the key-findings strip works best with 3 to {exhibits.MAX_KEY}")

    # sections: numbered in order, the unnumbered ones (references) kept in place without a numeral
    sections, numbered = [], 0
    for info, chunk in sections_raw:
        numeral = ""
        if not info.get("unnumbered"):
            numeral = layout.ROMAN[numbered]
            numbered += 1
        sections.append({"id": info["id"], "numeral": numeral, "heading": info["heading"], "exhibits": [
            {"id": ex, "label": short[ex], "status": specs[ex][0]["status"], "short": exhibits.short_title(specs[ex][0])}
            for ex in EXHIBIT.findall(chunk)]})
    taken = collections.Counter([s["id"] for s in sections] + order)
    clash = [i for i, n in taken.items() if n > 1]
    if clash:
        raise SystemExit(f"a section and an exhibit share an id: {clash}")

    # cross-references become their labels: Figure 3, Table 1, Section II
    names.update({s["id"]: (f"Section {s['numeral']}" if s["numeral"] else s["heading"]) for s in sections})
    unknown = sorted({x for _, chunk in sections_raw for x in XREF.findall(chunk) if x not in names})
    if unknown:
        raise SystemExit(f"cross-references to nothing in this paper: {unknown}")

    note_no = 0

    def note(m):
        nonlocal note_no
        note_no += 1
        return layout.sidenote(note_no, m.group(1).strip(), (m.group(2) or "").strip())

    body_secs, tiles = [], {}
    for sec, (_, chunk) in zip(sections, sections_raw):
        chunk = NOTE.sub(note, chunk)
        chunk = XREF.sub(lambda m: f'<a class="xref" href="#{m.group(1)}">{html.escape(names[m.group(1)])}</a>', chunk)
        chunk = EXHIBIT.sub(lambda m: exhibits.render_exhibit(
            specs[m.group(1)][0], specs[m.group(1)][1], labels[m.group(1)][1],
            key_position=(key.index(m.group(1)) + 1) if m.group(1) in key else None,
            strip_word="step" if strip == "argument" else "key finding"), chunk)
        body_secs.append(layout.section(sec, chunk.strip()))
        ref = f'{sec["numeral"]} · {sec["heading"]}' if sec["numeral"] else sec["heading"]
        for x in sec["exhibits"]:
            if x["id"] in key:
                spec, base = specs[x["id"]]
                tiles[x["id"]] = {"id": x["id"], "label": short[x["id"]], "status": spec["status"], "claim": spec["claim"],
                                  "ref": ref, "thumb": exhibits.render_thumb(spec, base), "step": steps.get(x["id"], ""),
                                  "sec": f'Section {sec["numeral"]}' if sec["numeral"] else sec["heading"]}
    entries = [tiles[ex] for ex in key]

    # the rail (the paper's details, then the outline), the cover, the key findings, the text
    side = list(meta.get("side", []))
    if order:
        side.append({"label": "Evidence", "text": layout.status_counts([specs[ex][0]["status"] for ex in order])})
    line = " · ".join(str(meta[k]) for k in ("date", "series") if meta.get(k))
    cover_meta = dict(meta, series=line)
    head = meta.get("running-head", {})
    body = (layout.paper_top(key_findings=bool(entries), label="The argument" if strip == "argument" else "Key findings")
            + '<div class="page"><div class="body">'
            + layout.rail(layout.details(side), layout.outline(sections))
            + '<div class="content">'
            + layout.cover(cover_meta)
            + ((layout.argument(entries) if strip == "argument" else layout.key_findings(entries, len(order))) if entries else "")
            + f'<main class="text{" has-notes" if note_no else ""}" id="text">{"".join(body_secs)}</main>'
            + '</div></div></div>')
    page = assemble.page(meta["title"], body, lang=meta.get("lang", "en"),
                         description=meta.get("description") or meta["abstract"],
                         head_left=head.get("left") or meta["title"],
                         head_right=head.get("right") or " · ".join(str(meta[k]) for k in ("series", "date") if meta.get(k)))

    results = check_edition.run(page)
    failed = [f"{name}: {detail}" for name, ok, detail in results if not ok]
    if failed:
        raise SystemExit("the page failed its checks, so it was not written:\n" + "\n".join(failed))
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(page, encoding="utf-8")

    # the receipt: what went in, what came out, what was checked; no clock, so a rebuild is byte-identical
    sources = {"paper.md": sha256(paper / "paper.md")}
    for bib in ([meta["bibliography"]] if isinstance(meta.get("bibliography"), str) else meta.get("bibliography", [])):
        sources[bib] = sha256(paper / bib)
    for ex in order:
        spec, base = specs[ex]
        sources[f"exhibits/{ex}.json"] = sha256(base / f"{ex}.json")
        data = (base / spec["data"]).resolve() if spec.get("data") else None
        if data:
            sources[str(data.relative_to(paper)) if data.is_relative_to(paper) else str(data)] = sha256(data)
    tools = {str(p.relative_to(SKILL)): sha256(p) for p in (
        FILTER, HERE / "build_edition.py", HERE / "exhibits.py", HERE / "layout.py", HERE / "assemble.py",
        HERE / "check_edition.py", SKILL / "templates" / "edition.css", SKILL / "templates" / "edition.js",
        SKILL / "templates" / "fonts" / "manifest.json", META_TEMPLATE)}
    receipt = {
        "tool": "create-paper build_edition.py",
        "pandoc": pandoc_version(),
        "page": {"file": out.name, "bytes": len(page.encode("utf-8")), "sha256": hashlib.sha256(page.encode("utf-8")).hexdigest()},
        "sources": sources,
        "tools": tools,
        "exhibits": [{"id": ex, "label": names[ex], "status": specs[ex][0]["status"],
                      "key": ex in key} for ex in order],
        "strip": strip,
        "notes": note_no,
        "checks": [{"name": name, "ok": ok} for name, ok, _ in results],
        "advisories": advisories,
    }
    (out.parent / "build-info.json").write_text(json.dumps(receipt, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return out, advisories


def main(argv: list[str]) -> int:
    if not argv or argv[0].startswith("-"):
        print(__doc__.split("\n\n")[1], file=sys.stderr)
        return 2
    out = Path(argv[argv.index("--out") + 1]) if "--out" in argv else None
    page, notes = build(Path(argv[0]), out, argv[argv.index("--strip") + 1] if "--strip" in argv else None)
    print(f"wrote {page} ({page.stat().st_size:,} bytes) and build-info.json; checks passed")
    for n in notes:
        print("advisory:", n)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
