"""Offline tests for the edition pipeline: paper.md -> pandoc -> edition_filter.lua -> build_edition.py ->
check_edition.py. They need pandoc (3.1 or later) and no network or browser.

Run from the skill folder: python3 -B -I -m unittest discover -s tests
"""
from __future__ import annotations

import json
import re
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

SKILL = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SKILL / "scripts"))
import build_edition  # noqa: E402
import check_edition  # noqa: E402
import exhibits  # noqa: E402

SPECIMEN = SKILL / "examples" / "specimen"
HAS_PANDOC = shutil.which("pandoc") is not None

BIB = """@article{doe2025,
  author = {Doe, Jane and Roe, Rick},
  title = {Exposure and work},
  journal = {Journal of Specimens},
  year = {2025},
  volume = {3},
  pages = {1--20}
}
"""

FRONT = """---
title: A small paper
byline: "J. Doe — Department of Specimens"
date: 1 November 2026
series: Working draft v0.1
abstract: One paragraph that says what the paper finds.
bibliography: refs.bib
side:
  - label: Cite as
    text: Doe (2026). A small paper.
---
"""

BODY = """
# Introduction {#intro}

Exposure is not change [@doe2025, p. 4].[^one] The bar chart shows it ([](#ex-shares)), and [](#method)
explains why.

## A subsection

- a list item

::: {.exhibit #ex-shares}
:::

# Method {#method}

Two clocks, one task.[^two]

# References {.unnumbered #references}

::: {#refs}
:::

[^one]: A note citing @doe2025. [claimed · read in full · p. 12]{.meta}

[^two]: A note without a meta line.
"""


def make_paper(td: str, body: str = BODY, front: str = FRONT, key: bool = False, label: str = "") -> Path:
    paper = Path(td) / "paper"
    (paper / "exhibits").mkdir(parents=True)
    (paper / "data").mkdir()
    spec = json.loads((SPECIMEN / "exhibits" / "ex-shares.json").read_text(encoding="utf-8"))
    spec["key"] = key
    if label:
        spec["label"] = label
    (paper / "exhibits" / "ex-shares.json").write_text(json.dumps(spec), encoding="utf-8")
    shutil.copy(SPECIMEN / "data" / "shares.csv", paper / "data" / "shares.csv")
    (paper / "refs.bib").write_text(BIB, encoding="utf-8")
    (paper / "paper.md").write_text(front + body, encoding="utf-8")
    return paper


@unittest.skipUnless(HAS_PANDOC, "pandoc is not installed")
class EditionBuildTests(unittest.TestCase):
    def build(self, **kw):
        self.td = tempfile.TemporaryDirectory()
        self.addCleanup(self.td.cleanup)
        out, notes = build_edition.build(make_paper(self.td.name, **kw))
        return out.read_text(encoding="utf-8"), json.loads((out.parent / "build-info.json").read_text()), notes

    def test_a_paper_builds_into_the_edition_layout(self):
        page, receipt, _ = self.build()
        self.assertIn('<span class="sec-n">I.</span>Introduction</h2>', page)
        self.assertIn('<span class="sec-n">II.</span>Method</h2>', page)
        self.assertIn('<h2 id="references-h">References</h2>', page)        # unnumbered
        self.assertIn('<h3 id="a-subsection">A subsection</h3>', page)       # subsections sit under h2
        self.assertIn('<p class="series">1 November 2026 · Working draft v0.1</p>', page)
        self.assertEqual(len(re.findall(r'<figure class="exhibit[^"]*" id="ex-shares"', page)), 1)
        self.assertIn('<a class="xref" href="#ex-shares">Figure 1</a>', page)
        self.assertIn('<a class="xref" href="#method">Section II</a>', page)
        self.assertIn('href="#ref-doe2025"', page)
        self.assertIn('id="ref-doe2025"', page)

    def test_the_details_sit_top_left_above_the_outline_and_notes_mark_the_text(self):
        page, _, _ = self.build()
        rail = page.index('<div class="rail">')
        self.assertLess(rail, page.index('<aside class="details"'))
        self.assertLess(page.index('<aside class="details"'), page.index('<nav class="outline"'))
        self.assertLess(page.index('<nav class="outline"'), page.index('<header class="cover">'))
        self.assertNotIn("cv-side", page)
        self.assertIn('<main class="text has-notes" id="text">', page)

    def test_footnotes_become_numbered_margin_notes_with_their_meta(self):
        page, receipt, _ = self.build()
        notes = re.findall(r'<span class="sn-n">(\d+)</span><span class="sn-body">(.*?)</span></span>', page)
        self.assertEqual([n for n, _ in notes], ["1", "2"])
        self.assertIn('Doe and Roe (<a href="#ref-doe2025"', notes[0][1])     # a citation inside a note resolves
        self.assertIn('<span class="sn-meta">claimed · read in full · p.\u00a012', notes[0][1])   # pandoc keeps "p. 12" together
        self.assertNotIn("sn-meta", notes[1][1])
        self.assertEqual(receipt["notes"], 2)

    def test_the_receipt_hashes_inputs_and_records_the_checks(self):
        page, receipt, _ = self.build()
        self.assertEqual(set(receipt["sources"]), {"paper.md", "refs.bib", "exhibits/ex-shares.json", "data/shares.csv"})
        self.assertTrue(all(c["ok"] for c in receipt["checks"]))
        self.assertEqual(receipt["exhibits"], [{"id": "ex-shares", "label": "Figure 1", "status": "illustrative", "key": False}])
        self.assertRegex(receipt["page"]["sha256"], r"^[0-9a-f]{64}$")

    def test_a_rebuild_is_byte_identical(self):
        with tempfile.TemporaryDirectory() as td:
            paper = make_paper(td)
            first = build_edition.build(paper)[0].read_bytes()
            second = build_edition.build(paper)[0].read_bytes()
        self.assertEqual(first, second)

    def test_raw_html_in_the_paper_stays_text(self):
        page, _, _ = self.build(body=BODY.replace("Two clocks, one task.",
                                                  "Two clocks <script>alert(1)</script> <!--exhibit:ex-shares--> one task."))
        self.assertNotIn("<script>alert(1)", page)
        self.assertIn("&lt;script&gt;alert(1)&lt;/script&gt;", page)
        self.assertEqual(len(re.findall(r'<figure class="exhibit[^"]*" id="ex-shares"', page)), 1)

    def test_an_exhibit_with_its_own_label_keeps_it_everywhere(self):
        page, receipt, _ = self.build(label="Box 1")
        self.assertIn('<a class="xref" href="#ex-shares">Box 1</a>', page)
        self.assertIn('<span class="o-lab">Box 1</span>', page)
        self.assertEqual(receipt["exhibits"][0]["label"], "Box 1")

    def test_key_exhibits_fill_the_strip(self):
        page, receipt, notes = self.build(key=True)
        self.assertIn('<li class="kf-tile" id="kf-ex-shares">', page)
        self.assertIn('<span class="kf-ref">I · Introduction ↓</span>', page)
        self.assertTrue(any("1 key exhibits" in n for n in notes))


    def test_the_skeleton_is_valid_source(self):
        # templates/paper.md shows every convention; only its placeholder exhibit has no spec
        with tempfile.TemporaryDirectory() as td:
            paper = Path(td)
            shutil.copy(SKILL / "templates" / "paper.md", paper / "paper.md")
            (paper / "references.bib").write_text("", encoding="utf-8")
            meta = build_edition.read_meta(paper)
            secs = build_edition.split_sections(build_edition.render_text(paper))
            with self.assertRaises(SystemExit) as cm:
                build_edition.build(paper)
        self.assertEqual([(s["id"], s["unnumbered"]) for s, _ in secs],
                         [("intro", False), ("method", False), ("findings", False), ("references", True)])
        self.assertEqual([x for _, c in secs for x in build_edition.XREF.findall(c)], ["ex-name", "method"])
        self.assertIn("ex-name.json not found", str(cm.exception))
        self.assertEqual(meta["running-head"], {"left": "Short title", "right": "Working draft v0.1"})


@unittest.skipUnless(HAS_PANDOC, "pandoc is not installed")
class EditionRefusalTests(unittest.TestCase):
    """Each of these must stop the build with a message, never write a page."""

    def refuses(self, fragment, body=BODY, front=FRONT):
        with tempfile.TemporaryDirectory() as td:
            paper = make_paper(td, body=body, front=front)
            with self.assertRaises(SystemExit) as cm:
                build_edition.build(paper)
            self.assertFalse((paper / "build" / "paper.html").exists())
        self.assertIn(fragment, str(cm.exception))

    def test_an_unknown_citation(self):
        self.refuses("nobody2020", BODY.replace("[@doe2025, p. 4]", "[@nobody2020]"))

    def test_an_exhibit_without_a_spec(self):
        self.refuses("ex-missing.json not found", BODY.replace("::: {.exhibit #ex-shares}\n:::",
                                                               "::: {.exhibit #ex-shares}\n:::\n\n::: {.exhibit #ex-missing}\n:::"))

    def test_an_exhibit_placed_twice(self):
        self.refuses("placed twice", BODY.replace("Two clocks, one task.", "Two clocks.\n\n::: {.exhibit #ex-shares}\n:::\n"))

    def test_a_cross_reference_to_nothing(self):
        self.refuses("cross-references to nothing", BODY.replace("[](#method)", "[](#nowhere)"))

    def test_text_before_the_first_section(self):
        self.refuses("before the first section heading", "\nA stray paragraph.\n" + BODY)

    def test_a_table_in_the_text(self):
        self.refuses("tables are exhibits", BODY.replace("- a list item", "| a | b |\n|---|---|\n| 1 | 2 |"))

    def test_an_image_in_the_text(self):
        self.refuses("pictures of data are exhibits", BODY.replace("- a list item", "![chart](chart.png)"))

    def test_an_exhibit_block_with_content(self):
        self.refuses("the block stays empty", BODY.replace("::: {.exhibit #ex-shares}\n:::",
                                                           "::: {.exhibit #ex-shares}\nA caption here.\n:::"))

    def test_front_matter_without_a_title(self):
        self.refuses("front matter needs title", front=FRONT.replace("title: A small paper\n", ""))


@unittest.skipUnless(HAS_PANDOC, "pandoc is not installed")
class SpecimenEditionTests(unittest.TestCase):
    """The specimen is built by the same pipeline as any paper."""

    def build_copy(self, mutate=None, strip=None):
        td = tempfile.TemporaryDirectory()
        self.addCleanup(td.cleanup)
        root = Path(td.name) / "specimen"
        shutil.copytree(SPECIMEN, root, ignore=shutil.ignore_patterns("build"))
        if mutate:
            mutate(root)
        return build_edition.build(root, strip=strip)

    @staticmethod
    def with_argument(steps):
        def mutate(root):
            p = root / "paper.md"
            block = "argument:\n" + "".join(f"  - step: {json.dumps(st)}\n    exhibit: {json.dumps(ex)}\n" for st, ex in steps)
            p.write_text(p.read_text(encoding="utf-8").replace("\nside:", "\n" + block + "side:", 1), encoding="utf-8")
        return mutate

    def test_each_exhibit_appears_once_and_every_link_resolves(self):
        out, notes = self.build_copy()
        page = out.read_text(encoding="utf-8")
        ids = set(re.findall(r'\sid="([^"]+)"', page))
        figures = re.findall(r'<figure class="exhibit[^"]*" id="([^"]+)"', page)
        self.assertEqual(len(figures), 10)
        self.assertEqual(len(figures), len(set(figures)), "an exhibit appears twice")
        for href in re.findall(r'href="#([^"]+)"', page):
            self.assertIn(href, ids, f"dangling link #{href}")
        tiles = re.findall(r'<li class="kf-tile" id="kf-([^"]+)">', page)
        keyed = [f for f in figures if json.loads((SPECIMEN / "exhibits" / f"{f}.json").read_text()).get("key")]
        self.assertEqual(tiles, keyed, "the strip lists only key exhibits, in reading order")
        self.assertTrue(3 <= len(tiles) <= exhibits.MAX_KEY)
        leaves = re.findall(r'<a href="#([^"]+)" data-ex=', page)
        self.assertEqual(leaves, figures, "the outline lists every exhibit once, in reading order")
        self.assertEqual(notes, [])

    def test_an_argument_becomes_the_strip_in_the_authors_order(self):
        steps = [("Start from the method", "ex-flow"), ("Measure the symptom twice", "ex-clocks"), ("Then the trend", "ex-trend")]
        out, _ = self.build_copy(self.with_argument(steps))
        page = out.read_text(encoding="utf-8")
        self.assertIn('<h2 id="kf-h">The argument</h2>', page)
        self.assertIn('href="#kf-h">The argument</a>', page)                 # the top bar names the strip it links to
        self.assertNotIn("Key findings", page)
        self.assertEqual(re.findall(r'<li class="kf-tile" id="kf-([^"]+)">', page), ["ex-flow", "ex-clocks", "ex-trend"])
        self.assertIn('<span class="kf-n">1 · Fig', page)
        self.assertIn('<span class="kf-step">Start from the method</span>', page)   # a schematic may be a step
        self.assertRegex(page, r'<span class="kf-ref">Section [IVX]+ ↓</span>')       # the step names the place
        self.assertIn("↑ step 2</a>", page)
        self.assertNotIn("↑ key finding", page)
        self.assertEqual(json.loads((out.parent / "build-info.json").read_text())["strip"], "argument")

    def test_the_key_findings_can_still_be_chosen_beside_an_argument(self):
        steps = [("A", "ex-flow"), ("B", "ex-clocks"), ("C", "ex-trend")]
        page = self.build_copy(self.with_argument(steps), strip="key")[0].read_text(encoding="utf-8")
        self.assertIn('<h2 id="kf-h">Key findings</h2>', page)
        self.assertNotIn('class="kf-step"', page)

    def test_a_malformed_argument_stops_the_build(self):
        three = [("A", "ex-flow"), ("B", "ex-clocks"), ("C", "ex-trend")]
        for steps, why in ((three[:2], "one row of 3 to 5"), (three + [("D", "ex-mix"), ("E", "ex-shares"), ("F", "ex-heat")], "one row of 3 to 5"),
                           (three[:2] + [("C", "ex-nothing")], "not in the text"), (three[:2] + [("C", "ex-flow")], "its own exhibit")):
            with self.subTest(steps=[ex for _, ex in steps]), self.assertRaisesRegex(SystemExit, why):
                self.build_copy(self.with_argument(steps))
        with self.assertRaisesRegex(SystemExit, "has no argument"):
            self.build_copy(strip="argument")

    def test_more_than_five_key_exhibits_stop_the_build(self):
        def five_plus(root):
            for f in ("ex-estimates", "ex-regions"):
                q = root / "exhibits" / f"{f}.json"
                d = json.loads(q.read_text()); d["key"] = True; q.write_text(json.dumps(d))
        with self.assertRaises(SystemExit):
            self.build_copy(five_plus)


class CheckEditionTests(unittest.TestCase):
    """The page checks catch each defect they name; a clean page passes. Runs on the built specimen."""

    @classmethod
    def setUpClass(cls):
        path = SPECIMEN / "build" / "specimen.html"
        if not path.is_file():
            raise unittest.SkipTest("build the specimen first: python3 -I scripts/build_edition.py examples/specimen "
                                    "--out examples/specimen/build/specimen.html")
        cls.page = path.read_text(encoding="utf-8")

    def failing(self, page):
        return [name for name, ok, _ in check_edition.run(page) if not ok]

    def test_the_specimen_passes(self):
        self.assertEqual(self.failing(self.page), [])

    def test_each_defect_is_caught(self):
        p = self.page
        cases = {
            "offline": p.replace("</body>", '<script src="https://cdn.example.com/x.js"></script></body>', 1),
            "offline ": p.replace("</style>", "body{background:url(https://x.example/a.png)}</style>", 1),
            "fonts": p.replace("url('data:font/woff2;base64,", "url('fonts/x.woff2?", 1),
            "structure": re.sub(r'(<main class="text[^"]*" id="text">)', r"\1<div>", p, count=1),
            "ids: each id": p.replace('id="ex-estimates"', 'id="ex-shares"', 1),
            "ids: every": p.replace('href="#ex-shares"', 'href="#ex-nowhere"', 1),
            "numbers": re.sub(r'(class="val val-a"[^>]*>)44\.0<', r"\g<1>47.0<", p, count=1),
            "exhibits": p.replace('class="ex-claim"', 'class="ex-claimx"', 1),
            "exhibits ": p.replace('data-status="illustrative"', 'data-status="probably"', 1),
            "platform": p.replace("prefers-reduced-motion:reduce", "prefers-reduced-motion:nope"),
            "no build marker": p.replace("</main>", "<!--xref:ex-x--></main>", 1),
        }
        for prefix, broken in cases.items():
            self.assertTrue(any(name.startswith(prefix.strip()) for name in self.failing(broken)), prefix)


if __name__ == "__main__":
    unittest.main()
