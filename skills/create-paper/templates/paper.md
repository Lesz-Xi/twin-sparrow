---
# create-paper edition source. Build: python3 -I <skill>/scripts/build_edition.py <this folder>
# Required: title, byline, date, abstract. Everything else is optional.
title: "Title in plain words: what the paper shows"
byline: "A. Author · B. Author — Institution"
date: 28 October 2026
series: Working draft v0.1                 # after the date on the cover's first line, and in the running head
abstract: >-
  One paragraph: the question, the evidence used, what it shows, and what it does not show.
jel: J24 · O33                            # optional classification codes
keywords: exposure · workflow · evaluation
note: ""                                  # optional boxed note under the abstract (e.g. "Synthetic data throughout.")
side:                                     # the paper's details, top left; the build adds the Evidence counts
  - label: Cite as
    text: "Author, A. and B. Author (2026). Title. Working draft v0.1."
  - label: This version
    text: "28 October 2026 · what changed since the last version."
  - label: Files
    text: "This page · PDF · data (n CSV)"
# argument:                               # optional, for a method or position paper: the strip under the cover becomes
#   - step: "A heading of this paper"     # the argument, 3-5 steps, each a line in the paper's own words and the
#     exhibit: ex-id                      # exhibit placed under it. Without it, the strip is the exhibits marked key.
running-head:                             # optional; defaults to the title, and the series with the date
  left: Short title
  right: Working draft v0.1
bibliography: references.bib              # BibTeX or CSL JSON, beside this file; citations are formatted offline
---

# Introduction {#intro}

Each `#` heading is a numbered section (I., II.); its `{#id}` is the anchor. A citation is written
`[@key, p. 4]` or `@key`. A footnote becomes a margin note beside its line.[^scope]

Exhibits are numbered by the build in reading order, so refer to them by id: `[](#ex-name)` becomes
"Figure 1" or "Table 1", as here ([](#ex-name)), and `[](#method)` becomes "[](#method)".

## A subsection

Subsections (`##`) sit inside their section and stay out of the outline.

::: {.exhibit #ex-name}
:::

# Data and method {#method}

An exhibit block stays empty. Its title, claim, units, panels, notes, source line and status live in
exhibits/ex-name.json, with its data in a CSV; the build refuses an exhibit without them. Tables and
pictures of data are exhibits too, so a Markdown table or an image in the text stops the build.

# Findings {#findings}

One claim per exhibit, in the order the argument needs them.

# References {.unnumbered #references}

::: {#refs}
:::

[^scope]: A margin note: one or two sentences. A `{.meta}` span at its end becomes the note's small second
    line: the source's status and how much of it was read. [claimed · read in full · p. 12]{.meta}
