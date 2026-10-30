#!/usr/bin/env python3
"""Check a built edition page before anyone reads it. Stdlib only.

Usage: python3 -I scripts/check_edition.py <page.html>     (prints each check; exit 1 if any fails)

What it checks, and why:
- offline: nothing is loaded from the web (scripts, stylesheets, images, frames, media, CSS url() and @import).
  Links to the web stay allowed: following one is the reader's choice, not the page's.
- fonts: every @font-face is embedded as a data URI, and both families are present
- structure: the HTML is balanced, every non-void element closing in order
- ids: unique; every #link, label and ARIA reference points at an element that exists
- exhibits: each has its label, title, claim, source line and a known status; each chart is a named image
- numbers: each value printed on a chart is in that exhibit's data table
- platform rules: the stylesheet keeps its reduced-motion and print rules
- no build marker is left in the page
It proves structure and fidelity, not taste or argument.
"""
from __future__ import annotations

import re
import sys
from html.parser import HTMLParser
from pathlib import Path

VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}
LOADS = {"script": ("src",), "link": ("href",), "img": ("src", "srcset"), "iframe": ("src",), "frame": ("src",),
         "embed": ("src",), "object": ("data",), "source": ("src", "srcset"), "video": ("src", "poster"),
         "audio": ("src",), "track": ("src",), "image": ("href", "xlink:href"), "use": ("href", "xlink:href"),
         "base": ("href",)}
REFS = ("aria-labelledby", "aria-describedby", "aria-controls", "for")
STATUSES = {"verified", "claimed", "proposed", "illustrative", "schematic"}
FAMILIES = ("Archivo", "Commit Mono")
MARKERS = ("<!--sec:", "<!--exhibit:", "<!--sn-->", "<!--sn-meta-->", "<!--/sn-->", "<!--xref:")


class Scan(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack: list[str] = []
        self.unbalanced: list[str] = []
        self.ids: list[str] = []
        self.hrefs: list[str] = []
        self.refs: list[tuple[str, str]] = []
        self.loads: list[str] = []
        self.style_attrs: list[str] = []
        self.styles: list[str] = []
        self._in_style = False

    def _attrs(self, tag, attrs):
        a = {k: (v or "") for k, v in attrs}
        if a.get("id"):
            self.ids.append(a["id"])
        if tag == "a" and a.get("href", "").startswith("#"):
            self.hrefs.append(a["href"][1:])
        for k in REFS:
            for ref in a.get(k, "").split():
                self.refs.append((k, ref))
        for k in LOADS.get(tag, ()):
            v = a.get(k, "").strip()
            if v and not v.startswith(("data:", "#")):
                self.loads.append(f"<{tag} {k}={v[:80]}>")
        if a.get("style"):
            self.style_attrs.append(a["style"])

    def handle_starttag(self, tag, attrs):
        self._attrs(tag, attrs)
        if tag == "style":
            self._in_style = True
        if tag not in VOID:
            self.stack.append(tag)

    def handle_startendtag(self, tag, attrs):
        self._attrs(tag, attrs)

    def handle_endtag(self, tag):
        if tag == "style":
            self._in_style = False
        if tag in VOID:
            return
        if self.stack and self.stack[-1] == tag:
            self.stack.pop()
            return
        self.unbalanced.append(f"</{tag}> closes <{self.stack[-1] if self.stack else 'nothing'}>")
        if tag in self.stack:
            while self.stack and self.stack.pop() != tag:
                pass

    def handle_data(self, data):
        if self._in_style:
            self.styles.append(data)


def numbers(text: str) -> list[float]:
    out = []
    for t in text:
        m = re.match(r"^\s*([−-]?\d[\d,]*(?:\.\d+)?)", t)
        if m:
            out.append(float(m.group(1).replace(",", "").replace("−", "-")))
    return out


def run(page: str) -> list[tuple[str, bool, str]]:
    scan = Scan()
    scan.feed(page)
    scan.close()
    css = "".join(scan.styles)
    results = []

    def check(name, ok, detail=""):
        results.append((name, bool(ok), "" if ok else detail))

    css_urls = re.findall(r"url\(\s*(?!['\"]?data:)([^)]*)\)", css + " ".join(scan.style_attrs))
    imports = re.findall(r"@import[^;]*", css)
    check("offline: nothing is loaded from the web", not (scan.loads or css_urls or imports),
          "; ".join(scan.loads[:4] + css_urls[:4] + imports[:2]))

    faces = re.findall(r"@font-face\s*\{([^}]*)\}", css)
    embedded = [f for f in faces if re.search(r"src:\s*url\('data:font/woff2;base64,", f)]
    families = {re.search(r"font-family:\s*'?([^;']+)'?", f).group(1).strip() for f in embedded}
    check("fonts: every font is embedded, both families present",
          faces and len(embedded) == len(faces) and all(fam in families for fam in FAMILIES),
          f"{len(embedded)} of {len(faces)} embedded; families {sorted(families)}")

    check("structure: every element closes, in order", not scan.unbalanced and not scan.stack,
          "; ".join(scan.unbalanced[:5]) + (f"; still open: {scan.stack[-5:]}" if scan.stack else ""))

    seen, dupes = set(), set()
    for i in scan.ids:
        (dupes if i in seen else seen).add(i)
    check("ids: each id is used once", not dupes, ", ".join(sorted(dupes)[:8]))
    dangling = sorted({h for h in scan.hrefs if h not in seen}) + sorted({f"{k}={r}" for k, r in scan.refs if r not in seen})
    check("ids: every #link, label and ARIA reference resolves", not dangling, ", ".join(dangling[:8]))

    figures = re.findall(r'(<figure class="exhibit[^"]*" id="([^"]+)" data-status="([^"]*)".*?</figure>)', page, re.S)
    bad, number_gaps = [], []
    for markup, ex_id, status in figures:
        missing = [part for part in ("ex-label", "ex-title", "ex-claim", "ex-source")
                   if not re.search(rf'class="(?:[^"]* )?{part}[ "]', markup)]
        if status not in STATUSES:
            missing.append(f"status {status!r}")
        for svg in re.findall(r"<svg class=\"chart[^>]*>", markup):
            if 'role="img"' not in svg or "aria-labelledby=" not in svg:
                missing.append("a chart without role=img and a name")
                break
        if missing:
            bad.append(f"{ex_id}: {', '.join(missing)}")
        table = re.search(r'<table class="dt">.*?</table>', markup, re.S)
        if table:
            data = numbers(re.findall(r'<td class="n">([^<]*)</td>', table.group(0)))
            shown = numbers(re.findall(r'<text[^>]*class="val[^"]*"[^>]*>([^<]*)</text>', markup))
            stray = sorted({v for v in shown if not any(abs(v - d) < 0.051 for d in data)})
            if stray:
                number_gaps.append(f"{ex_id}: {stray[:5]}")
    check("exhibits: each has label, title, claim, source line, a known status and named charts",
          not bad, "; ".join(bad[:5]))
    check("numbers: each value printed on a chart is in its data table", not number_gaps, "; ".join(number_gaps[:5]))

    check("platform rules: reduced motion and print are both styled",
          "prefers-reduced-motion:reduce" in css.replace(" ", "") and "@media print" in css)
    left = [m for m in MARKERS if m in page]
    check("no build marker is left in the page", not left, ", ".join(left))
    return results


def main(argv: list[str]) -> int:
    if len(argv) != 1:
        print("usage: python3 -I scripts/check_edition.py <page.html>", file=sys.stderr)
        return 2
    results = run(Path(argv[0]).read_text(encoding="utf-8"))
    for name, ok, detail in results:
        print(f"{'PASS' if ok else 'FAIL'}  {name}{'' if ok or not detail else '  — ' + detail}")
    failed = [r for r in results if not r[1]]
    print(f"{len(results) - len(failed)}/{len(results)} passed")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
