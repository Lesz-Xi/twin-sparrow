"""Offline tests for latex_master.py: a LaTeX manuscript stays the master and its edition is regenerated.
They need pandoc (3.1 or later); no network or browser.
"""
from __future__ import annotations

import shutil
import sys
import tempfile
import unittest
from pathlib import Path

SKILL = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SKILL / "scripts"))
import latex_master as lm  # noqa: E402

TEX = r"""\documentclass{article}
\usepackage{booktabs,longtable,natbib,enumitem}
\title{A Small Master:\\Its Edition}
\date{Working draft v0.2 --- 1 November 2026}
\begin{document}
\maketitle
\begin{center}
\small A note on what this draft is.\\
Authors to be supplied.
\end{center}
\begin{abstract}
% Claim map: C01.
One paragraph, with a range of 2028--2031.
\end{abstract}

\section{First part}
\label{sec:first}
Exposure is not change \citep[p.~4]{doe2025}. Table~\ref{tab:clocks} and Section~\ref{sec:second} carry it.

\begin{table}[htbp]
\centering
\begin{tabular}{ll}
\toprule
Clock & Source \\
\midrule
Stated, 60--90 minutes & \citet[Act \S9(b)]{ra11032} \\
Firm-reported, 9.9 days & \citet{wbes2023} \\
\bottomrule
\end{tabular}
\caption{Stated and experienced time.}
\label{tab:clocks}
\end{table}

\section{Second part}
\label{sec:second}
\begin{description}[style=nextline]
\item[Augment.] A human remains primary.
\item[Fix without AI.] The constraint is not cognitive.
\end{description}
The anchor sentence ends here.

\begin{longtable}{ll}
\toprule
Setting & Work \\
\midrule
\endfirsthead
\toprule Setting & Work \\
\midrule
\endhead
Retail & Stock, messages \\
Health & Notes, referrals \\
\bottomrule
\caption{Authored candidate sites. Nothing is implied.}
\end{longtable}

\section*{Disclosure}
Drafted with assistance.

\bibliographystyle{plainnat}
\bibliography{references}
\end{document}
"""

CITES = {"ra11032": "RA 11032", "wbes2023": "World Bank Enterprise Survey 2023"}
MAP = {"label:tab:clocks": ["ex-clocks"], "caption:Authored candidate sites": ["ex-sites", "ex-choices"]}


@unittest.skipUnless(shutil.which("pandoc"), "pandoc is not installed")
class LatexMasterTests(unittest.TestCase):
    def setUp(self):
        self.td = tempfile.TemporaryDirectory()
        self.addCleanup(self.td.cleanup)
        self.path = Path(self.td.name) / "main.tex"
        self.path.write_text(TEX, encoding="utf-8")

    def convert(self, tex=TEX, mapping=MAP):
        self.path.write_text(tex, encoding="utf-8")
        return lm.to_markdown(self.path, mapping)

    def test_front_parts_come_from_the_tex(self):
        p = lm.tex_parts(TEX)
        self.assertEqual(p["title"], "A Small Master: Its Edition")
        self.assertEqual(p["date"], "Working draft v0.2 — 1 November 2026")
        self.assertEqual(p["abstract"], "One paragraph, with a range of 2028–2031.")
        self.assertEqual(p["front_lines"], ["A note on what this draft is.", "Authors to be supplied."])

    def test_tables_are_read_by_label_or_caption_with_cells_as_text(self):
        self.assertEqual(lm.rows_of(TEX, "label:tab:clocks", CITES),
                         [["Stated, 60–90 minutes", "RA 11032, Act §9(b)"], ["Firm-reported, 9.9 days", "World Bank Enterprise Survey 2023"]])
        self.assertEqual(lm.rows_of(TEX, "caption:Authored candidate sites"), [["Retail", "Stock, messages"], ["Health", "Notes, referrals"]])

    def test_the_body_converts_with_exhibits_references_and_terms(self):
        md = self.convert()
        self.assertIn("# First part {#sec-first}", md)
        self.assertIn("[@doe2025, p. 4]", md)
        self.assertIn("[](#ex-clocks) and [](#sec-second) carry it.", md)
        self.assertIn("::: {.exhibit #ex-clocks}\n:::", md)
        self.assertIn("::: {.exhibit #ex-sites}\n:::\n\n::: {.exhibit #ex-choices}\n:::", md)
        self.assertIn("Augment.\n\n:   A human remains primary.", md)          # list options dropped, terms kept
        self.assertNotIn("A note on what this draft is", md)                     # front block goes to the front matter
        self.assertNotIn("One paragraph", md)                                    # so does the abstract
        self.assertEqual(lm.word_diff(TEX, md), [])

    def test_the_word_comparison_catches_a_changed_word(self):
        md = self.convert().replace("Exposure is not change", "Exposure is change")
        self.assertEqual(len(lm.word_diff(TEX, md)), 1)

    def test_insertion_needs_its_anchor_once(self):
        md = self.convert()
        self.assertIn("ends here.\n\n::: {.exhibit #ex-flow}\n:::", lm.insert_after(md, "The anchor sentence ends here.", ["ex-flow"]))
        with self.assertRaises(SystemExit):
            lm.insert_after(md, "A sentence that left the text.", ["ex-flow"])

    def test_an_unmapped_table_stops_the_run(self):
        with self.assertRaises(SystemExit) as cm:
            self.convert(mapping={"label:tab:clocks": ["ex-clocks"]})
        self.assertIn("tables with no exhibit", str(cm.exception))

    def test_a_bare_ref_stops_the_run(self):
        with self.assertRaises(SystemExit) as cm:
            self.convert(TEX.replace("Section~\\ref{sec:second}", "\\ref{sec:second}"))
        self.assertIn("bare \\ref", str(cm.exception))

    def test_an_unknown_citation_in_a_cell_stops_the_run(self):
        with self.assertRaises(SystemExit) as cm:
            lm.rows_of(TEX, "label:tab:clocks", {"ra11032": "RA 11032"})
        self.assertIn("wbes2023", str(cm.exception))

    def test_front_matter_writes_json_strings_yaml_can_read(self):
        fm = lm.front_matter({"title": 'A "quoted" title: yes', "side": [{"label": "Files", "text": "This page"}],
                              "running-head": {"left": "Short"}}, comment="Generated; edit the .tex.")
        self.assertTrue(fm.startswith("---\n# Generated; edit the .tex.\ntitle: \"A \\\"quoted\\\" title: yes\"\n"))
        self.assertIn('side:\n  - label: "Files"\n    text: "This page"\n', fm)


if __name__ == "__main__":
    unittest.main()
