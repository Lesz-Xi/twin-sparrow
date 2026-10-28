"""Offline tests for the exhibit grammar, its spec checks, layout pieces and page assembly. No network, no browser.
The edition pipeline (pandoc, filter, build, checks) is tested in test_edition.py.

Run from the skill folder: python3 -B -I -m unittest discover -s tests
"""
from __future__ import annotations

import copy
import json
import re
import sys
import tempfile
import unittest
from pathlib import Path

SKILL = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SKILL / "scripts"))
import assemble  # noqa: E402
import exhibits  # noqa: E402

SPECIMEN = SKILL / "examples" / "specimen"


def specimen_specs():
    for path in sorted((SPECIMEN / "exhibits").glob("*.json")):
        yield path.stem, json.loads(path.read_text(encoding="utf-8")), path.parent


def svgs(markup: str) -> list[str]:
    return re.findall(r"<svg class=\"chart.*?</svg>", markup, flags=re.S)


class GrammarTests(unittest.TestCase):
    def test_every_specimen_exhibit_is_valid(self):
        for name, spec, base in specimen_specs():
            self.assertEqual(exhibits.validate_spec(spec, base), [], name)

    def test_rendering_is_deterministic(self):
        for name, spec, base in specimen_specs():
            self.assertEqual(exhibits.render_exhibit(spec, base, 1), exhibits.render_exhibit(spec, base, 1), name)

    def test_no_colour_is_written_into_the_markup(self):
        # colours live in the stylesheet's validated tokens, never in the SVG or table markup
        for name, spec, base in specimen_specs():
            out = exhibits.render_exhibit(spec, base, 1)
            self.assertNotRegex(out, r'(fill|stroke|color|background)\s*[:=]\s*"?#', name)

    def test_every_mark_carries_a_key_and_every_chart_a_name(self):
        for name, spec, base in specimen_specs():
            out = exhibits.render_exhibit(spec, base, 1)
            for svg in svgs(out):
                self.assertIn('role="img"', svg, name)
                self.assertRegex(svg, r'aria-labelledby="[a-z0-9-]+-t [a-z0-9-]+-d"', name)
                for mark in re.findall(r"<(?:rect|circle|path)[^>]*class=\"mk [^>]*>", svg):
                    self.assertIn("data-key=", mark, name)

    def test_every_exhibit_has_claim_status_and_source(self):
        for name, spec, base in specimen_specs():
            out = exhibits.render_exhibit(spec, base, 1)
            self.assertIn('class="ex-claim"', out, name)
            self.assertIn(f'data-status="{spec["status"]}"', out, name)
            self.assertRegex(out, r'<p class="ex-source"><span>Sources?:</span> .+?\.</p>', name)

    def test_wide_and_narrow_layouts_are_both_drawn(self):
        for name, spec, base in specimen_specs():
            if spec["kind"] == "table" or spec.get("chart", {}).get("type") == "heat":
                continue
            out = exhibits.render_exhibit(spec, base, 1)
            for w in (960, 640, 360):
                self.assertIn(f'viewBox="0 0 {w} ', out, name)

    def test_text_stays_on_the_canvas(self):
        # start-anchored text begins at x >= 0; end-anchored text does not run off the left edge
        for name, spec, base in specimen_specs():
            for svg in svgs(exhibits.render_exhibit(spec, base, 1)):
                width = float(re.search(r'viewBox="0 0 ([\d.]+) ', svg).group(1))
                for x, cls, anchor, text in re.findall(r'<text x="([-\d.]+)" y="[-\d.]+" class="([^"]+)" text-anchor="(\w+)"[^>]*>([^<]*)</text>', svg):
                    x = float(x)
                    mono = not cls.startswith("lab")
                    w = exhibits.text_w(text, exhibits.FS_LAB if not mono else exhibits.FS_TICK, mono)
                    if anchor == "start":
                        self.assertGreaterEqual(x, 0, (name, text))
                    elif anchor == "end":
                        self.assertGreaterEqual(x - w, -2, (name, text))
                    else:
                        self.assertGreaterEqual(x - w / 2, -8, (name, text))
                        self.assertLessEqual(x + w / 2, width + 8, (name, text))

    def test_axes_round_out_to_whole_ticks_with_least_waste(self):
        self.assertEqual(exhibits.nice_domain(0, 41)[:2], (0, 50))
        self.assertEqual(exhibits.nice_domain(0, 36)[:2], (0, 40))
        lo, hi, tks = exhibits.nice_domain(0, 31)
        self.assertTrue(lo <= 0 and hi >= 31 and tks[0] == lo and tks[-1] == hi)

    def test_log_axes_round_out_to_decades(self):
        self.assertEqual(exhibits.log_domain([2, 4300]), (1.0, 10000.0, [1.0, 10.0, 100.0, 1000.0, 10000.0]))
        self.assertEqual(exhibits.log_domain([3, 40])[2], [1.0, 2.0, 5.0, 10.0, 20.0, 50.0, 100.0])

    def test_a_log_chart_draws_decade_ticks_and_keeps_its_order(self):
        spec = json.loads((SPECIMEN / "exhibits" / "ex-waits.json").read_text())
        out = exhibits.render_exhibit(spec, SPECIMEN / "exhibits", 1)
        for label in (">1<", ">10<", ">100<", ">1,000<", ">10,000<"):
            self.assertIn(label, out)
        wide = re.search(r'<svg class="chart v-wide".*?</svg>', out, re.S).group(0)
        xs = [float(x) for x in re.findall(r'<circle class="mk dot [^"]*" cx="([\d.]+)"', wide)]
        self.assertEqual(xs, sorted(xs))                          # chat, phone, counter, email, post: rising waits

    def test_heat_few_counts_map_to_their_rank(self):
        rows = [{"s": "A", "c": "x"}, {"s": "A", "c": "x"}, {"s": "A", "c": "y"}, {"s": "B", "c": "x"}, {"s": "B", "c": "x"}, {"s": "B", "c": "x"}]
        out = exhibits.heat_table({"type": "heat", "row": "s", "col": "c"}, rows, "cap")
        self.assertRegex(out, r'class="h2"[^>]*>2<')
        self.assertRegex(out, r'class="h1"[^>]*>1<')
        self.assertRegex(out, r'class="h3"[^>]*>3<')
        self.assertEqual(out.count('class="hk h'), 3)

    def test_only_long_tables_may_break_across_printed_pages(self):
        spec = json.loads((SPECIMEN / "exhibits" / "ex-atlas.json").read_text())
        self.assertIn('class="exhibit ex-table ex-long"', exhibits.render_exhibit(spec, SPECIMEN / "exhibits", 1))  # 24 rows
        with tempfile.TemporaryDirectory() as td:
            short = Path(td) / "short.csv"
            rows = (SPECIMEN / "data" / "atlas.csv").read_text(encoding="utf-8").splitlines()[:6]
            short.write_text("\n".join(rows) + "\n", encoding="utf-8")
            out = exhibits.render_exhibit(dict(spec, data=str(short)), Path(td), 1)
        self.assertIn('class="exhibit ex-table"', out)

    def test_table_exhibit_keeps_every_row_and_sorts(self):
        spec = json.loads((SPECIMEN / "exhibits" / "ex-atlas.json").read_text())
        out = exhibits.render_exhibit(spec, SPECIMEN / "exhibits", 1)
        rows = re.findall(r'<tr tabindex="0" data-key="([^"]+)"', out)
        self.assertEqual(len(rows), 24)
        hours = [float(x) for x in re.findall(r'<td class="n" data-sv="([\d.]+)">', out)]
        self.assertEqual(hours, sorted(hours, reverse=True))
        self.assertIn('data-f-sector="Sector C"', out)


class ReadoutTests(unittest.TestCase):
    """The hover readout is a data sentence: a value, then what it is and the comparison the claim is about."""

    def load(self, name):
        spec = json.loads((SPECIMEN / "exhibits" / f"{name}.json").read_text())
        return spec, exhibits.load_rows(SPECIMEN / "exhibits" / spec["data"])[1]

    def test_bar_readout_ranks_and_compares(self):
        spec, rows = self.load("ex-shares")
        ro = exhibits.readouts(spec["views"][0]["chart"], rows, "%", "2026")
        self.assertEqual(ro["sector-c"], ("44.0%", "Sector C, 2026: highest of 8; 10.5 points above Sector F"))
        self.assertEqual(ro["sector-g"][1], "Sector G, 2026: 8th of 8; 36.5 points below Sector C")

    def test_dot_readout_gives_both_values_and_the_gap(self):
        spec, rows = self.load("ex-estimates")
        val, read = exhibits.readouts(spec["chart"], rows, "%")["source-3-survey"]
        self.assertEqual(val, "41%")
        self.assertEqual(read, "Source 3 (survey): Highly exposed 19%, Exposed 41%; 22 points apart")

    def test_a_single_series_dot_ranks_and_a_log_one_compares_in_ratios(self):
        spec, rows = self.load("ex-waits")
        ro = exhibits.readouts(spec["chart"], rows, " min")
        self.assertEqual(ro["post"], ("4,300 min", "Post: Median wait 4,300 min; highest of 5, 17.9× Email"))
        self.assertEqual(ro["phone"][1], "Phone: Median wait 12 min; 4th of 5, 6.0× Chat")
        self.assertEqual(ro["chat"][1], "Chat: Median wait 2 min; lowest of 5; Phone is 6.0× this")
        linear = exhibits.readouts(dict(spec["chart"], scale="linear"), rows, " min")
        self.assertEqual(linear["email"][1], "Email: Median wait 240 min; 2nd of 5, 195 min above Counter")

    def test_dumbbell_readout_gives_the_change_and_the_ratio(self):
        spec, rows = self.load("ex-clocks")
        self.assertEqual(exhibits.readouts(spec["chart"], rows, " min")["task-4-approval"],
                         ("+17 min", "Task 4 · approval: Stated 5 min, Experienced 22 min (4.4×)"))

    def test_line_readout_is_per_year_and_compares_the_accent(self):
        spec, rows = self.load("ex-regions")
        ro = exhibits.readouts(spec["panels"][1]["chart"], rows, "%")
        self.assertEqual(ro["x-2023"], ("2023", "Region 2 25%, All regions 15%; Region 2 is 10 points above All regions"))
        self.assertIn("1 point below", exhibits.readouts(spec["panels"][0]["chart"], rows, "%")["x-2020"][1])

    def test_every_year_has_a_hover_column_and_every_panel_shares_its_key(self):
        spec, base = json.loads((SPECIMEN / "exhibits" / "ex-regions.json").read_text()), SPECIMEN / "exhibits"
        out = exhibits.render_exhibit(spec, base, 5)
        years = {r["year"] for r in exhibits.load_rows(base / spec["data"])[1]}
        for y in years:
            self.assertEqual(out.count(f'class="xcol" data-mode="x" data-key="x-{y}"'), 4 * 3, y)  # 4 panels × 3 widths

    def test_data_table_holds_every_view_and_panel(self):
        for name, must in (("ex-regions", ["region_2", "region_3", "region_4"]),
                           ("ex-trend", ["group_a_index", "others_index"]),
                           ("ex-shares", ["share_2024"])):
            spec = json.loads((SPECIMEN / "exhibits" / f"{name}.json").read_text())
            table = re.search(r'<table class="dt">.*?</table>', exhibits.render_exhibit(spec, SPECIMEN / "exhibits", 1), re.S).group(0)
            for f in must:
                self.assertIn(f">{f}<", table, (name, f))

    def test_every_hover_target_carries_a_sentence(self):
        for name, spec, base in specimen_specs():
            if spec["kind"] == "table":
                continue
            out = exhibits.render_exhibit(spec, base, 1)
            for tag in re.findall(r"<(?:rect|circle|g|tr|td)[^>]*data-key=[^>]*>", out):
                if 'class="mk line' in tag or 'class="mk end' in tag:
                    continue  # series marks: their years answer through the hover columns
                self.assertIn("data-read=", tag, (name, tag[:120]))


class AtlasTests(unittest.TestCase):
    def test_thumbnails_are_deterministic_colourless_and_unlabelled(self):
        for name, spec, base in specimen_specs():
            a, b = exhibits.render_thumb(spec, base), exhibits.render_thumb(spec, base)
            self.assertEqual(a, b, name)
            self.assertIn('viewBox="0 0 186 44"', a, name)
            self.assertIn('aria-hidden="true"', a, name)
            self.assertNotRegex(a, r'(fill|stroke)="#', name)
            self.assertNotIn("<text", a, name)

    def test_table_thumbnails_are_drawn_from_each_tables_shape(self):
        spec = json.loads((SPECIMEN / "exhibits" / "ex-atlas.json").read_text())
        base = SPECIMEN / "exhibits"
        full = exhibits.render_thumb(spec, base)
        narrow = exhibits.render_thumb(dict(spec, columns=spec["columns"][:3]), base)
        self.assertNotEqual(full, narrow)
        self.assertEqual(full.count('class="tb"'), 2)           # a rule above and below, faint rules between
        self.assertIn('class="m-b"', full)                      # the bar column keeps its scaled bars

    def test_key_exhibits_link_back_to_their_tile_and_others_do_not(self):
        spec = json.loads((SPECIMEN / "exhibits" / "ex-shares.json").read_text())
        out = exhibits.render_exhibit(spec, SPECIMEN / "exhibits", 1, key_position=2)
        self.assertIn('href="#kf-ex-shares">↑ key finding 2<', out)
        self.assertNotIn("ex-back", exhibits.render_exhibit(spec, SPECIMEN / "exhibits", 1))

    def test_a_schematic_cannot_be_a_key_finding(self):
        spec = json.loads((SPECIMEN / "exhibits" / "ex-flow.json").read_text())
        spec["key"] = True
        self.assertTrue(any("cannot be a key finding" in e for e in exhibits.validate_spec(spec, SPECIMEN / "exhibits")))
        spec["key"] = "yes"
        self.assertTrue(any("true or false" in e for e in exhibits.validate_spec(spec, SPECIMEN / "exhibits")))

    def test_a_column_with_one_value_in_every_row_is_advised_as_a_note(self):
        spec = json.loads((SPECIMEN / "exhibits" / "ex-atlas.json").read_text())
        self.assertEqual(exhibits.advisories(spec, SPECIMEN / "exhibits"), [])
        with tempfile.TemporaryDirectory() as td:
            rows = (SPECIMEN / "data" / "atlas.csv").read_text(encoding="utf-8").splitlines()
            head = rows[0].split(",")
            i = head.index("status")
            same = [rows[0]] + [",".join(c if k != i else "proposed" for k, c in enumerate(r.split(","))) for r in rows[1:]]
            (Path(td) / "same.csv").write_text("\n".join(same) + "\n", encoding="utf-8")
            notes = exhibits.advisories(dict(spec, data="same.csv"), Path(td))
        self.assertTrue(any("one value in every row" in n for n in notes), notes)

    def test_proposed_counts_and_tiles(self):
        import layout
        self.assertEqual(layout.status_counts(["proposed", "verified", "illustrative", "claimed"]),
                         "1\u00a0verified\u00a0· 1\u00a0claimed\u00a0· 1\u00a0proposed\u00a0· 1\u00a0illustrative")
        tile = layout.key_findings([{"id": "x", "label": "Table 3", "status": "proposed", "claim": "C.", "ref": "V", "thumb": ""}], 7)
        self.assertIn(exhibits.STATUS_ICON["proposed"], tile)
        self.assertIn(">proposed<", tile)

    def test_specimen_claims_fit_their_tiles(self):
        for name, spec, base in specimen_specs():
            self.assertEqual(exhibits.advisories(spec), [], name)


class LayoutTests(unittest.TestCase):
    def setUp(self):
        import layout
        self.layout = layout

    def test_a_margin_note_is_a_numbered_toggle_with_its_meta_line(self):
        note = self.layout.sidenote(2, "B", "m")
        self.assertIn('<label for="sn-2" class="sn-ref"', note)
        self.assertIn('<input type="checkbox" id="sn-2" class="sn-toggle">', note)
        self.assertIn('<span class="sn-n">2</span><span class="sn-body">B<span class="sn-meta">m</span>', note)
        self.assertNotIn("sn-meta", self.layout.sidenote(3, "A"))

    def test_unnumbered_sections_carry_no_numeral(self):
        numbered = self.layout.section({"id": "s", "numeral": "II", "heading": "Change"}, "<p>x</p>")
        plain = self.layout.section({"id": "r", "numeral": "", "heading": "References"}, "")
        self.assertIn('<span class="sec-n">II.</span>Change</h2><p>x</p>', numbered)
        self.assertIn('<h2 id="r-h">References</h2>', plain)

    def test_theme_switch_is_one_named_switch_between_sun_and_moon(self):
        top = self.layout.paper_top()
        buttons = re.findall(r"<button [^>]*>.*?</button>", top)
        self.assertEqual(len(buttons), 1)
        self.assertIn('role="switch" aria-checked="false" aria-label="Dark theme" title="Dark theme"', buttons[0])
        self.assertEqual(buttons[0].count("<svg"), 2)                    # the sun and the moon, either side of the track
        self.assertIn('<span class="theme-track" aria-hidden="true"><span class="theme-thumb"></span></span>', buttons[0])
        self.assertNotIn('href="#text"', top)                            # the bar names no "Text" link
        self.assertNotIn('href="#kf-h"', self.layout.paper_top(key_findings=False))

    def test_key_findings_say_how_many_of_how_many(self):
        e = [{"id": "x", "label": "Fig 1", "status": "verified", "claim": "C.", "ref": "I", "thumb": ""}]
        out = self.layout.key_findings(e, 9)
        self.assertIn("1 of nine exhibits", out)
        self.assertIn('id="kf-x"', out)


class SpecCheckTests(unittest.TestCase):
    def base(self):
        return json.loads((SPECIMEN / "exhibits" / "ex-shares.json").read_text()), SPECIMEN / "exhibits"

    def assertRejects(self, mutate, fragment):
        spec, base = self.base()
        spec = copy.deepcopy(spec)
        mutate(spec)
        errors = exhibits.validate_spec(spec, base)
        self.assertTrue(any(fragment in e for e in errors), errors)

    def test_rejects_missing_claim(self):
        self.assertRejects(lambda s: s.pop("claim"), "missing claim")

    def test_rejects_two_sentence_claim(self):
        self.assertRejects(lambda s: s.update(claim="One thing holds. Another thing holds."), "one sentence")

    def test_rejects_silent_source(self):
        self.assertRejects(lambda s: s.update(sources=[]), "source line")

    def test_rejects_missing_units(self):
        self.assertRejects(lambda s: s.pop("units"), "units line")

    def test_proposed_is_a_status_with_its_own_shape(self):
        spec, base = self.base()
        self.assertEqual(exhibits.validate_spec(dict(spec, status="proposed"), base), [])
        self.assertEqual(len(set(exhibits.STATUS_ICON.values())), len(exhibits.STATUSES))
        self.assertIn('data-status="proposed"', exhibits.render_exhibit(dict(spec, status="proposed"), base, 1))

    def test_rejects_unknown_status(self):
        self.assertRejects(lambda s: s.update(status="probably"), "status")

    def test_rejects_unknown_field(self):
        self.assertRejects(lambda s: s["views"][0]["chart"].update(value="nope"), "not in")

    def test_rejects_highlight_that_is_not_a_category(self):
        self.assertRejects(lambda s: s["views"][0]["chart"].update(highlight=["Sector Z"]), "highlight")

    def test_rejects_missing_data(self):
        self.assertRejects(lambda s: s.update(data="../data/absent.csv"), "not found")

    def test_rejects_a_bar_chart_that_leaves_zero(self):
        self.assertRejects(lambda s: s["views"][0]["chart"].update(zero=False), "bars start at zero")

    def test_rejects_a_log_scale_on_bars_on_zero_or_without_saying_so(self):
        self.assertRejects(lambda s: s["views"][0]["chart"].update(scale="log"), "log scale is for dot")
        waits = json.loads((SPECIMEN / "exhibits" / "ex-waits.json").read_text())
        self.assertEqual(exhibits.validate_spec(waits, SPECIMEN / "exhibits"), [])
        self.assertTrue(any("says so in its units" in e for e in exhibits.validate_spec(dict(waits, units="Minutes"), SPECIMEN / "exhibits")))
        with tempfile.TemporaryDirectory() as td:
            (Path(td) / "w.csv").write_text("channel,wait_min\nChat,0\nPost,4300\n", encoding="utf-8")
            errors = exhibits.validate_spec(dict(waits, data="w.csv"), Path(td))
        self.assertTrue(any("positive values" in e for e in errors), errors)

    def test_rejects_three_coloured_series(self):
        spec = json.loads((SPECIMEN / "exhibits" / "ex-trend.json").read_text())
        spec["views"][0]["chart"]["series"][0]["role"] = "accent"
        errors = exhibits.validate_spec(spec, SPECIMEN / "exhibits")
        self.assertTrue(any("two coloured series" in e for e in errors), errors)

    def test_rejects_schematic_without_schematic_status(self):
        spec = json.loads((SPECIMEN / "exhibits" / "ex-flow.json").read_text())
        spec["status"] = "verified"
        self.assertTrue(any("schematic" in e for e in exhibits.validate_spec(spec, SPECIMEN / "exhibits")))

    def test_render_refuses_an_invalid_spec(self):
        spec, base = self.base()
        spec = dict(spec, sources=[])
        with self.assertRaises(ValueError):
            exhibits.render_exhibit(spec, base, 1)


class AssemblyTests(unittest.TestCase):
    def test_page_is_single_file_and_offline(self):
        page = assemble.page("T", "<main></main>", head_left="Left", head_right="Right")
        self.assertNotRegex(page, r'(src|href)="https?://')
        self.assertNotRegex(page, r"url\((?!'data:)")
        self.assertEqual(page.count("data:font/woff2;base64,"), 2)
        self.assertIn('@top-left{content:"Left"', page)

    def test_a_changed_font_fails_the_build(self):
        with tempfile.TemporaryDirectory() as td:
            fonts = Path(td)
            src = SKILL / "templates" / "fonts"
            for f in src.iterdir():
                (fonts / f.name).write_bytes(f.read_bytes())
            (fonts / "archivo.woff2").write_bytes(b"not a font")
            with self.assertRaises(SystemExit):
                assemble.verified_fonts(fonts)

    def test_running_head_text_is_escaped(self):
        css = assemble.running_head('A "quoted" head', "B")
        self.assertIn('"A \\"quoted\\" head"', css)


if __name__ == "__main__":
    unittest.main()
