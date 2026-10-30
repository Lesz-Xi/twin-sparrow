#!/usr/bin/env python3
"""Page structure for the Annotated Atlas edition (Paper board D, chosen by Chief 2026-10-28).

Layout v2 (Chief, the same day): the rail at left holds the paper's details on top and the outline under
them; the content beside it opens with the cover (the title across its full width, the rest on the 760px
measure) and a key-findings strip of the 3–5 exhibits the author marked key, each captioned by its claim.
The text follows on the same measure, with margin notes to its right. Each exhibit appears once, in the
text; key exhibits link back to their tile. Stdlib only.
"""
from __future__ import annotations

import html

import exhibits

NUMBER_WORDS = {1: "one", 2: "two", 3: "three", 4: "four", 5: "five", 6: "six", 7: "seven", 8: "eight",
                9: "nine", 10: "ten", 11: "eleven", 12: "twelve"}
ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV"]


def esc(s) -> str:
    return html.escape(str(s), quote=True)


def status_icon(status: str, size: int = 8) -> str:
    return (f'<svg viewBox="0 0 8 8" width="{size}" height="{size}" aria-hidden="true" class="si">'
            f'{exhibits.STATUS_ICON[status]}</svg>')


def status_counts(statuses: list[str]) -> str:
    order = ("verified", "claimed", "proposed", "illustrative", "schematic")
    # a no-break space before each separator, so a wrapped line ends with "·" rather than starting with it
    return "\u00a0· ".join(f"{statuses.count(s)}\u00a0{s}" for s in order if statuses.count(s))


def cover(meta: dict) -> str:
    """The cover, across the content: series line, title, byline, abstract, keywords and note.
    The paper's details are not here: they sit top-left in the rail (details())."""
    note = f'<p class="specimen-note">{esc(meta["note"])}</p>' if meta.get("note") else ""
    return (
        '<header class="cover">'
        '<div class="cv-main">'
        f'<p class="series">{esc(meta["series"])}</p>'
        f'<h1>{esc(meta["title"])}</h1>'
        f'<p class="byline">{esc(meta["byline"])}</p>'
        f'<p class="abstract">{esc(meta["abstract"])}</p>'
        f'<p class="kw">{meta_line(meta)}</p>{note}'
        '</div>'
        '</header>'
    )


def details(items: list[dict]) -> str:
    """The paper's details (this version, source, files, evidence): top-left, above the outline."""
    rows = "".join(f'<div class="cv-item"><p class="cv-k">{esc(i["label"])}</p><p class="cv-v">{esc(i["text"])}</p></div>'
                   for i in items)
    return f'<aside class="details" aria-label="About this paper">{rows}</aside>' if rows else ""


def rail(details_html: str, outline_html: str) -> str:
    """The left column: what the paper is (its details), then where the reader is (the outline, which stays in view)."""
    return f'<div class="rail">{details_html}{outline_html}</div>'


def meta_line(meta: dict) -> str:
    bits = []
    if meta.get("jel"):
        bits.append(f'<b>JEL</b> {esc(meta["jel"])}')
    if meta.get("keywords"):
        bits.append(f'<b>Keywords</b> {esc(meta["keywords"])}')
    return "   ".join(bits)


def key_findings(entries: list[dict], total: int) -> str:
    """The strip under the cover: only the exhibits the author marked key (3–5), in reading order, one row.
    entries: id, label, status, claim, ref, thumb. Every exhibit stays listed in the outline rail, so the
    strip is a selection, never a second index."""
    n = len(entries)
    tiles = "".join(
        f'<li class="kf-tile" id="kf-{esc(e["id"])}"><a href="#{esc(e["id"])}">'
        f'<span class="kf-label"><span class="kf-n">{esc(e["label"])}</span>'
        f'<span class="kf-status">{status_icon(e["status"])}{esc(e["status"])}</span></span>'
        f'{e["thumb"]}'
        f'<span class="kf-claim">{esc(e["claim"])}</span>'
        f'<span class="kf-ref">{esc(e["ref"])} ↓</span></a></li>'
        for e in entries)
    of = NUMBER_WORDS.get(total, str(total))
    return (
        f'<section class="kf" aria-labelledby="kf-h" style="--kf-n:{n}">'
        '<header class="kf-head">'
        f'<h2 id="kf-h">Key findings</h2>'
        f'<p class="kf-of">{n} of {of} exhibits<span class="kf-hint"> · each opens in the text ↓</span></p>'
        '</header>'
        f'<ol class="kf-tiles">{tiles}</ol>'
        '</section>'
    )


def argument(entries: list[dict]) -> str:
    """The strip under the cover for a paper whose contribution is an argument or a method: its steps, in the author's
    order, one row. Each tile: the step's number and exhibit, the exhibit's status, its thumbnail, the step's line
    (best in the paper's own words, such as its headings), the exhibit's claim, and its section by number only, since
    the step already names the place. entries as in key_findings(), plus step and sec. The strip makes no claim of
    its own: the heading says "argument", not "findings"."""
    n = len(entries)
    tiles = "".join(
        f'<li class="kf-tile" id="kf-{esc(e["id"])}"><a href="#{esc(e["id"])}">'
        f'<span class="kf-label"><span class="kf-n">{i} · {esc(e["label"])}</span>'
        f'<span class="kf-status">{status_icon(e["status"])}{esc(e["status"])}</span></span>'
        f'{e["thumb"]}'
        f'<span class="kf-step">{esc(e["step"])}</span>'
        f'<span class="kf-claim">{esc(e["claim"])}</span>'
        f'<span class="kf-ref">{esc(e.get("sec") or e["ref"])} ↓</span></a></li>'
        for i, e in enumerate(entries, 1))
    words = NUMBER_WORDS.get(n, str(n))
    return (
        f'<section class="kf kf-argument" aria-labelledby="kf-h" style="--kf-n:{n}">'
        '<header class="kf-head">'
        '<h2 id="kf-h">The argument</h2>'
        f'<p class="kf-of">{words} steps<span class="kf-hint"> · each opens in the text ↓</span></p>'
        '</header>'
        f'<ol class="kf-tiles">{tiles}</ol>'
        '</section>'
    )


def outline(sections: list[dict]) -> str:
    """sections: id, numeral, heading, exhibits=[{id, label, status, short}]."""
    items = []
    for s in sections:
        leaves = "".join(
            f'<li><a href="#{esc(x["id"])}" data-ex="{esc(x["id"])}">{status_icon(x["status"], 7)}'
            f'<span class="o-lab">{esc(x["label"])}</span><span class="o-t">{esc(x["short"])}</span></a></li>'
            for x in s["exhibits"])
        sub = f'<ol class="o-ex">{leaves}</ol>' if leaves else ""
        items.append(f'<li class="o-sec"><a href="#{esc(s["id"])}" data-sec="{esc(s["id"])}">'
                     f'<span class="o-n">{esc(s["numeral"])}</span><span>{esc(s["heading"])}</span></a>{sub}</li>')
    return ('<nav class="outline" aria-label="Outline"><p class="outline-h">Outline</p>'
            f'<ol>{"".join(items)}</ol></nav>')


def sidenote(n: int, body_html: str, meta_html: str = "") -> str:
    """A margin note: beside its line on wide screens, a tap-to-open note on narrow ones, a margin column in
    print. body_html and meta_html are already-safe HTML (pandoc renders them); n is the note's number in
    order of use across the paper, and also its id."""
    meta = f'<span class="sn-meta">{meta_html}</span>' if meta_html else ""
    return (f'<label for="sn-{n}" class="sn-ref" title="Note {n}"><span class="vh">Note </span>{n}</label>'
            f'<input type="checkbox" id="sn-{n}" class="sn-toggle">'
            f'<span class="sn" role="note"><span class="sn-n">{n}</span>'
            f'<span class="sn-body">{body_html}{meta}</span></span>')


def section(sec: dict, body_html: str) -> str:
    """A numbered section (I., II.) or, with an empty numeral, an unnumbered one such as the references."""
    numeral = f'<span class="sec-n">{esc(sec["numeral"])}.</span>' if sec["numeral"] else ""
    return (f'<section class="sec" id="{esc(sec["id"])}" aria-labelledby="{esc(sec["id"])}-h">'
            f'<h2 id="{esc(sec["id"])}-h">{numeral}{esc(sec["heading"])}</h2>{body_html}</section>')


# the theme switch's sun and moon: 16-unit grid, 1.25 stroke in the text colour, no fill
_SVG = '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" focusable="false">{}</svg>'
THEME_ICON = {
    "light": _SVG.format('<circle cx="8" cy="8" r="2.75"/><path d="M8 1.25v1.5M8 13.25v1.5M1.25 8h1.5M13.25 8h1.5'
                         'M3.23 3.23l1.06 1.06M11.71 11.71l1.06 1.06M3.23 12.77l1.06-1.06M11.71 4.29l1.06-1.06"/>'),
    "dark": _SVG.format('<path d="M13.25 9.6A5.5 5.5 0 0 1 6.4 2.75a5.5 5.5 0 1 0 6.85 6.85z"/>'),
}


def paper_top(key_findings: bool = True, label: str = "Key findings") -> str:
    """The thin bar above the page: a link to the strip under the cover (only when the paper has one; label names
    it, "Key findings" or "The argument") and the theme
    switch, nothing else. The switch is one control, sun · track · moon; edition.js sets aria-checked to the
    theme actually showing, so until the viewer presses it the page follows the system."""
    return (
        '<header class="paper-top">'
        '<span class="pt-r">' + (f'<a href="#kf-h">{esc(label)}</a>' if key_findings else "")
        + '<button type="button" class="theme" role="switch" aria-checked="false" aria-label="Dark theme" title="Dark theme">'
        + THEME_ICON["light"] + '<span class="theme-track" aria-hidden="true"><span class="theme-thumb"></span></span>'
        + THEME_ICON["dark"] + '</button></span></header>'
    )
