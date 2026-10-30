#!/usr/bin/env python3
"""Exhibit grammar for create-paper editions: spec + CSV -> HTML figure with inline SVG.

Stdlib only and deterministic: the same spec and data always produce the same bytes.
Colours are never written into the SVG; marks carry role classes (m-a accent, m-b second
series, m-c context) and the edition stylesheet maps them to validated tokens
(references/visual-system.md). Every mark carries data-key so edition.js can link a
chart, its data table and the readout.

Usage as a library: validate_spec(spec, base) -> [errors]; render_exhibit(spec, base, number) -> html.
"""
from __future__ import annotations

import csv
import html
import math
import re
from pathlib import Path

FULL, WIDE, NARROW = 960, 640, 360   # wide exhibit (D layout) · column and print · phone
TW, TH = 186, 44                       # key-findings thumbnail
CLAIM_ADVISORY = 110                   # a key finding's claim longer than this crowds its tile
MAX_KEY = 5                            # the key-findings strip is one row
LONG_TABLE = 20                        # a table exhibit longer than this may break across printed pages
FS_LAB, FS_TICK, FS_VAL = 12.5, 11.0, 11.0
STATUSES = ("verified", "claimed", "proposed", "illustrative", "schematic")
KINDS = ("figure", "table", "schematic")
CHARTS = ("bar", "dot", "dumbbell", "line", "stacked100", "heat", "flow")
ROLES = {"accent": "m-a", "second": "m-b", "context": "m-c"}
STATUS_ICON = {
    "verified": '<circle cx="4" cy="4" r="3.25" class="si-fill"/>',
    "claimed": '<circle cx="4" cy="4" r="3.25" class="si-ring"/><path d="M4 .75a3.25 3.25 0 0 1 0 6.5z" class="si-fill"/>',
    "proposed": '<path d="M4 .9 7.3 6.9H.7z" class="si-ring"/>',
    "illustrative": '<circle cx="4" cy="4" r="3.25" class="si-ring"/>',
    "schematic": '<path d="M4 .6 7.4 4 4 7.4 .6 4z" class="si-ring"/>',
}


# ---------------------------------------------------------------- small helpers

def esc(value) -> str:
    return html.escape(str(value), quote=True)


def fmt(x: float) -> str:
    """Coordinate formatting: two decimals at most, no trailing zeros, no '-0'."""
    s = f"{x:.2f}".rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


def num(value):
    if value is None:
        return None
    s = str(value).strip().replace(",", "")
    if s == "" or s.lower() in ("na", "n/a", "nan", "-", "—"):
        return None
    try:
        return float(s)
    except ValueError:
        return None


def fmt_num(v: float, decimals: int | None = None) -> str:
    if decimals is None:
        decimals = 0 if abs(v - round(v)) < 1e-9 else (1 if abs(v * 10 - round(v * 10)) < 1e-9 else 2)
    return f"{v:,.{decimals}f}"


def slug(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", str(s).lower()).strip("-") or "x"


_NARROW_CH = set("iljtfr1.,:;'|!I ()[]")
_WIDE_CH = set("mwMW@%")


def text_w(s: str, size: float, mono: bool = False) -> float:
    """Conservative width estimate (no font metrics in stdlib). Overestimates on purpose."""
    if mono:
        return len(s) * 0.6 * size
    w = 0.0
    for ch in s:
        if ch in _NARROW_CH:
            w += 0.30
        elif ch in _WIDE_CH:
            w += 0.86
        elif ch.isupper() or ch.isdigit():
            w += 0.64
        else:
            w += 0.55
    return w * size


def wrap(s: str, size: float, width: float, mono: bool = False) -> list[str]:
    words, lines, cur = str(s).split(), [], ""
    for word in words:
        trial = (cur + " " + word).strip()
        if cur and text_w(trial, size, mono) > width:
            lines.append(cur)
            cur = word
        else:
            cur = trial
    if cur:
        lines.append(cur)
    return lines or [""]


def nice_step(span: float, target: int) -> float:
    raw = span / max(target, 1)
    mag = 10 ** math.floor(math.log10(raw)) if raw > 0 else 1
    for m in (1, 2, 2.5, 5, 10):
        if raw <= m * mag:
            return m * mag
    return 10 * mag


def ticks(lo: float, hi: float, target: int = 4) -> list[float]:
    if hi <= lo:
        hi = lo + 1
    step = nice_step(hi - lo, target)
    start = math.floor(lo / step) * step
    out, t = [], start
    while t <= hi + step * 1e-9:
        out.append(round(t, 10))
        t += step
    if out[-1] < hi - step * 1e-9:
        out.append(round(out[-1] + step, 10))
    return out


def load_rows(path: Path) -> tuple[list[str], list[dict]]:
    with open(path, newline="", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        rows = [dict(r) for r in reader]
        return list(reader.fieldnames or []), rows


class Svg:
    def __init__(self, width: float, label_id: str):
        self.w, self.parts, self.label_id = width, [], label_id

    def add(self, s: str):
        self.parts.append(s)

    def text(self, x, y, s, cls="lab", anchor="start", extra=""):
        self.add(f'<text x="{fmt(x)}" y="{fmt(y)}" class="{cls}" text-anchor="{anchor}"{extra}>{esc(s)}</text>')

    def done(self, height: float, variant: str) -> str:
        h = math.ceil(height)
        body = "".join(self.parts)
        return (f'<svg class="chart v-{variant}" viewBox="0 0 {self.w} {h}" width="{self.w}" height="{h}" '
                f'role="img" aria-labelledby="{self.label_id}" focusable="false">{body}</svg>')


def variant(width: float) -> str:
    return "narrow" if width < 480 else ("wide" if width < 800 else "full")


def key_attr(key: str, label: str, value_text: str, read: str = "") -> str:
    out = f' data-key="{esc(key)}" data-lab="{esc(label)}" data-val="{esc(value_text)}"'
    return out + (f' data-read="{esc(read)}"' if read else "")


# ---------------------------------------------------------------- readouts: one data sentence per hover target
# The readout leads with a value (data-val) and follows with a sentence (data-read): what the datum is,
# where or when, and the comparison the exhibit's claim is about. Built here so it is deterministic,
# escaped and testable; edition.js only displays it.

def with_unit(v: float, unit: str = "", dec: int | None = None) -> str:
    return f"{fmt_num(v, dec)}{unit}" if unit else fmt_num(v, dec)


def amount(d: float, unit: str = "", dec: int | None = None) -> str:
    """A difference in words: percent units are points, other units keep their suffix."""
    a = fmt_num(abs(d), dec)
    return f"{a} {'point' if a == '1' else 'points'}" if unit == "%" else (f"{a}{unit}" if unit else a)


def ordinal(n: int) -> str:
    return f"{n}{'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


def series_label(s: dict) -> str:
    return s.get("label", s["field"])


def x_key(x: float) -> str:
    return "x-" + slug(fmt_num(x, 0).replace(",", ""))


def compare_phrase(a_label: str, a: float, b_label: str, b: float, unit: str, dec) -> str:
    d = a - b
    if abs(d) < 1e-9:
        return f"{a_label} is level with {b_label}"
    return f"{a_label} is {amount(d, unit, dec)} {'above' if d > 0 else 'below'} {b_label}"


def readouts(chart: dict, rows: list[dict], unit: str = "", view_label: str = "") -> dict[str, tuple[str, str]]:
    """key -> (value, sentence) for every hover target of one chart."""
    t, dec, out = chart["type"], chart.get("decimals"), {}
    where = f", {view_label}" if view_label else ""
    if t == "bar":
        cat, val = chart["category"], chart["value"]
        data = sorted(((r[cat], num(r[val])) for r in rows if num(r[val]) is not None), key=lambda d: -d[1])
        n = len(data)
        for i, (c, v) in enumerate(data):
            if i == 0:
                tail = f"; {amount(v - data[1][1], unit, dec)} above {data[1][0]}" if n > 1 and v != data[1][1] else ""
                read = f"{c}{where}: highest of {n}{tail}"
            elif v == data[0][1]:
                read = f"{c}{where}: level with {data[0][0]} at the top of {n}"
            else:
                read = f"{c}{where}: {ordinal(i + 1)} of {n}; {amount(data[0][1] - v, unit, dec)} below {data[0][0]}"
            out[slug(c)] = (with_unit(v, unit, dec), read)
        for r in rows:
            if num(r[val]) is None:
                out[slug(r[cat])] = ("—", f"{r[cat]}{where}: no value")
    elif t == "dot":
        cat, series = chart["category"], chart["series"]
        lead = next((s for s in series if s.get("role") == "accent"), series[0])
        log = chart.get("scale") == "log"        # a log axis is read in ratios, so its comparisons are ratios
        ranked = sorted(((r[cat], num(r[lead["field"]])) for r in rows if num(r[lead["field"]]) is not None), key=lambda d: -d[1])
        for r in rows:
            present = [(series_label(s), num(r[s["field"]])) for s in series if num(r[s["field"]]) is not None]
            parts = ", ".join(f"{lab} {with_unit(v, unit, dec)}" for lab, v in present)
            gap = ""
            if len(present) == 2:
                a_, b_ = present[0][1], present[1][1]
                gap = (f"; {fmt_num(max(a_, b_) / min(a_, b_), 1)}× apart" if log and min(a_, b_) > 0
                       else f"; {amount(a_ - b_, unit, dec)} apart")
            lv = num(r[lead["field"]])
            if len(series) == 1 and lv is not None and len(ranked) > 1:
                n, i = len(ranked), [c for c, _ in ranked].index(r[cat])
                if i < n - 1:
                    lower_c, lower_v = ranked[i + 1]
                    cmp = (f"{fmt_num(lv / lower_v, 1)}× {lower_c}" if log and lower_v > 0
                           else f"{amount(lv - lower_v, unit, dec)} above {lower_c}")
                    gap = f"; {'highest' if i == 0 else ordinal(i + 1)} of {n}, {cmp}"
                else:
                    higher_c, higher_v = ranked[i - 1]
                    gap = (f"; lowest of {n}; {higher_c} is {fmt_num(higher_v / lv, 1)}× this" if log and lv > 0
                           else f"; lowest of {n}, {amount(higher_v - lv, unit, dec)} below {higher_c}")
            out[slug(r[cat])] = (with_unit(lv, unit, dec) if lv is not None else "—", f"{r[cat]}{where}: {parts}{gap}")
    elif t == "dumbbell":
        cat, a, b = chart["category"], chart["from"], chart["to"]
        for r in rows:
            va, vb = num(r[a["field"]]), num(r[b["field"]])
            if va is None or vb is None:
                out[slug(r[cat])] = ("—", f"{r[cat]}{where}: incomplete")
                continue
            d = vb - va
            ratio = f" ({fmt_num(vb / va, 1)}×)" if va > 0 and d else ""
            sign = "+" if d > 0 else ("−" if d < 0 else "±")
            out[slug(r[cat])] = (f"{sign}{amount(d, unit, dec)}",
                                 f"{r[cat]}{where}: {series_label(a)} {with_unit(va, unit, dec)}, {series_label(b)} {with_unit(vb, unit, dec)}{ratio}")
    elif t == "stacked100":
        cat, segs = chart["category"], chart["segments"]
        lead = next((s for s in segs if s.get("role") == "accent"), segs[0])
        for r in rows:
            vals = [max(num(r[s["field"]]) or 0, 0) for s in segs]
            total = sum(vals) or 1
            pct = {s["field"]: v / total * 100 for s, v in zip(segs, vals)}
            parts = ", ".join(f"{series_label(s)} {fmt_num(pct[s['field']], 0)}%" for s in segs)
            out[slug(r[cat])] = (f"{fmt_num(pct[lead['field']], 0)}% {series_label(lead).lower()}", f"{r[cat]}{where}: {parts}")
    elif t == "line":
        xf, series = chart["x"], chart["series"]
        accents = [s for s in series if s.get("role") == "accent"]
        for r in rows:
            x = num(r[xf])
            if x is None:
                continue
            vals = [(s, num(r[s["field"]])) for s in series if num(r[s["field"]]) is not None]
            parts = ", ".join(f"{series_label(s)} {with_unit(v, unit, dec)}" for s, v in sorted(vals, key=lambda sv: -sv[1]))
            tail = ""
            if len(accents) == 1 and len(vals) >= 2:
                acc = next((sv for sv in vals if sv[0] is accents[0]), None)
                others = [sv for sv in vals if sv[0] is not accents[0]]
                if acc:
                    ref = max(others, key=lambda sv: sv[1]) if len(others) > 1 else others[0]
                    tail = "; " + compare_phrase(series_label(acc[0]), acc[1], series_label(ref[0]), ref[1], unit, dec)
            out[x_key(x)] = (fmt_num(x, 0).replace(",", ""), f"{view_label + ': ' if view_label else ''}{parts}{tail}")
    return out


# ---------------------------------------------------------------- spec validation

def _fields_of(chart: dict) -> list[str]:
    t, out = chart.get("type"), []
    for k in ("category", "x", "row", "col", "value"):
        if isinstance(chart.get(k), str):
            out.append(chart[k])
    for k in ("series", "segments"):
        for s in chart.get(k, []) or []:
            out.append(s.get("field", ""))
    for k in ("from", "to"):
        if isinstance(chart.get(k), dict):
            out.append(chart[k].get("field", ""))
    if t == "heat" and chart.get("value") is None:
        pass
    return [f for f in out if f]


def _charts_of(spec: dict) -> list[dict]:
    charts = []
    for view in spec.get("views") or [{"panels": spec.get("panels"), "chart": spec.get("chart")}]:
        panels = view.get("panels") or spec.get("panels")
        if panels:
            charts += [p.get("chart", {}) for p in panels]
        elif view.get("chart") or spec.get("chart"):
            charts.append(view.get("chart") or spec.get("chart"))
    return charts


def validate_spec(spec: dict, base: Path) -> list[str]:
    errs: list[str] = []
    sid = spec.get("id", "")
    where = f"exhibit {sid or '?'}"
    if not re.fullmatch(r"[a-z][a-z0-9-]*", sid or ""):
        errs.append(f"{where}: id must be a lowercase slug")
    kind = spec.get("kind")
    if kind not in KINDS:
        errs.append(f"{where}: kind must be one of {KINDS}")
    for req in ("title", "claim"):
        if not str(spec.get(req, "")).strip():
            errs.append(f"{where}: missing {req}")
    claim = str(spec.get("claim", "")).strip()
    if claim and len(re.findall(r"[.!?](\s+[A-Z]|$)", claim)) > 1:
        errs.append(f"{where}: the claim must be one sentence (an exhibit with two claims is two exhibits)")
    if spec.get("status") not in STATUSES:
        errs.append(f"{where}: status must be one of {STATUSES}")
    if not [s for s in spec.get("sources", []) if str(s).strip()]:
        errs.append(f"{where}: at least one source line is required (silence is not a source)")
    if kind == "figure" and not str(spec.get("units", "")).strip() and not all(
            str(p.get("units", "")).strip() for p in (spec.get("panels") or [{}])) and not (
            spec.get("views") and all(str(v.get("units", "")).strip() for v in spec["views"])):
        errs.append(f"{where}: a figure needs a units line (on the exhibit or on every panel)")
    if "key" in spec and not isinstance(spec["key"], bool):
        errs.append(f"{where}: key must be true or false")
    if spec.get("key") and kind == "schematic":
        errs.append(f"{where}: a schematic cannot be a key finding (its claim is about method, not a result)")
    if kind == "schematic" and spec.get("status") != "schematic":
        errs.append(f"{where}: a schematic must carry status 'schematic'")
    if kind == "schematic" and spec.get("chart", {}).get("type") != "flow":
        errs.append(f"{where}: a schematic needs chart type 'flow'")
    header: list[str] = []
    rows: list[dict] = []
    if kind in ("figure", "table"):
        data = spec.get("data")
        if not data:
            errs.append(f"{where}: missing data file (no exhibit without data)")
        elif not (base / data).is_file():
            errs.append(f"{where}: data file not found: {data}")
        else:
            header, rows = load_rows(base / data)
            if not rows:
                errs.append(f"{where}: data file has no rows")
    if kind == "figure":
        charts = _charts_of(spec)
        if not charts:
            errs.append(f"{where}: no chart")
        for chart in charts:
            t = chart.get("type")
            if t not in CHARTS or t == "flow":
                errs.append(f"{where}: unknown chart type {t!r}")
                continue
            for f in _fields_of(chart):
                if header and f not in header:
                    errs.append(f"{where}: field {f!r} not in {spec.get('data')}")
            series = chart.get("series") or chart.get("segments") or []
            coloured = [s for s in series if s.get("role", "context") != "context"]
            if len(coloured) > 2:
                errs.append(f"{where}: at most two coloured series (accent, second); fold the rest into context or facet")
            if t == "stacked100" and len(series) > 3:
                errs.append(f"{where}: stacked100 takes at most three segments")
            if t in ("bar", "stacked100") and chart.get("zero") is False:
                errs.append(f"{where}: bars start at zero; a {t} chart cannot set zero to false")
            scale = chart.get("scale", "linear")
            if scale not in ("linear", "log"):
                errs.append(f"{where}: scale must be 'linear' or 'log'")
            elif scale == "log":
                if t not in ("dot", "dumbbell"):
                    errs.append(f"{where}: a log scale is for dot and dumbbell charts; bars and lines measure from a baseline")
                fields = [x.get("field") for x in series] + [chart[k]["field"] for k in ("from", "to") if isinstance(chart.get(k), dict)]
                bad = [r.get(f) for f in fields if f in header for r in rows if (num(r.get(f)) is not None and num(r.get(f)) <= 0)]
                if bad:
                    errs.append(f"{where}: a log scale needs positive values; found {bad[:3]}")
                units = [str(spec.get("units", ""))] + [str(v.get("units", "")) for v in spec.get("views") or []] + \
                        [str(p.get("units", "")) for p in spec.get("panels") or []]
                if not any("log" in u.lower() for u in units):
                    errs.append(f"{where}: a log axis says so in its units line (for example, 'Minutes, log scale')")
            for s in series:
                if s.get("role", "context") not in ROLES:
                    errs.append(f"{where}: unknown role {s.get('role')!r}")
            for hk in chart.get("highlight", []) or []:
                cat = chart.get("category")
                if rows and cat and hk not in {r.get(cat) for r in rows}:
                    errs.append(f"{where}: highlight {hk!r} is not a value of {cat!r}")
            numeric = [s.get("field") for s in series] + [chart.get("value")] if t != "heat" else []
            numeric += [chart[k]["field"] for k in ("from", "to") if isinstance(chart.get(k), dict)]
            for f in [f for f in numeric if f and f in header]:
                bad = [r.get(f) for r in rows if str(r.get(f, "")).strip() and num(r.get(f)) is None]
                if bad:
                    errs.append(f"{where}: field {f!r} has non-numeric values {bad[:3]}")
    if kind == "table":
        cols = spec.get("columns") or []
        if not cols:
            errs.append(f"{where}: a table exhibit lists its columns")
        for c in cols:
            if header and c.get("field") not in header:
                errs.append(f"{where}: column {c.get('field')!r} not in {spec.get('data')}")
    views = spec.get("views") or []
    ids = [v.get("id") for v in views]
    if len(ids) != len(set(ids)):
        errs.append(f"{where}: view ids must be unique")
    if spec.get("print", "default-state") not in ("default-state", "all-states"):
        errs.append(f"{where}: print must be 'default-state' or 'all-states'")
    return errs


# ---------------------------------------------------------------- chart renderers

def _domain(values: list[float], zero=True) -> tuple[float, float]:
    vals = [v for v in values if v is not None]
    lo, hi = (min(vals), max(vals)) if vals else (0.0, 1.0)
    if zero:
        lo, hi = min(lo, 0.0), max(hi, 0.0)
    if hi == lo:
        hi = lo + 1
    return lo, hi


def nice_domain(lo: float, hi: float, target: int = 4) -> tuple[float, float, list[float]]:
    """Round the domain out to whole ticks, choosing the step that wastes the least space (3–6 ticks)."""
    best = None
    for t in (target - 1, target, target + 1, target + 2):
        tks = ticks(lo, hi, max(t, 2))
        if not 3 <= len(tks) <= 7:
            continue
        cand = (tks[-1] - tks[0], len(tks), tks)
        if best is None or cand[:2] < best[:2]:
            best = cand
    tks = best[2] if best else ticks(lo, hi, target)
    return tks[0], tks[-1], tks


def log_domain(values: list[float]) -> tuple[float, float, list[float]]:
    """A log axis rounds out to whole decades. Over one or two decades it also marks 2 and 5, so it has ticks to read."""
    vals = [v for v in values if v is not None and v > 0] or [1.0]
    lo_e, hi_e = math.floor(math.log10(min(vals))), math.ceil(math.log10(max(vals)))
    if hi_e == lo_e:
        hi_e += 1
    tks = []
    for e in range(lo_e, hi_e + 1):
        tks.append(10.0 ** e)
        if hi_e - lo_e <= 2 and e < hi_e:
            tks += [2 * 10.0 ** e, 5 * 10.0 ** e]
    tks = sorted(round(t, 12) for t in tks)
    return tks[0], tks[-1], tks


def _x_axis(svg: Svg, tks, sx, top, bottom, decimals=None, show_labels=True):
    every = 2 if svg.w < 480 and len(tks) > 5 else 1
    for i, t in enumerate(tks):
        x = round(sx(t)) + 0.5
        cls = "base" if abs(t) < 1e-12 else "grid"
        svg.add(f'<line x1="{fmt(x)}" y1="{fmt(top)}" x2="{fmt(x)}" y2="{fmt(bottom)}" class="{cls}"/>')
        if show_labels and (i % every == 0 or i == len(tks) - 1):
            svg.text(x, bottom + 14, fmt_num(t, decimals), cls="tick", anchor="middle")


def render_bar(chart, rows, width, label_id, domain=None, ro=None):
    cat, val = chart["category"], chart["value"]
    hl = set(chart.get("highlight") or [])
    data = [(r[cat], num(r[val])) for r in rows]
    order = chart.get("sort", "desc")
    if order in ("desc", "asc"):
        data.sort(key=lambda d: (d[1] is None, -(d[1] or 0) if order == "desc" else (d[1] or 0)))
    lo, hi = domain or _domain([v for _, v in data])
    labels_mode = chart.get("label_values", "all")
    if labels_mode != "all":
        lo, hi, _ = nice_domain(lo, hi)
    dec = chart.get("decimals")
    svg = Svg(width, label_id)
    narrow = width < 480 or max(text_w(c, FS_LAB) for c, _ in data) + 12 > width * 0.38
    bar_h, gap = 12, 14
    val_room = text_w(fmt_num(hi, dec), FS_VAL, mono=True) + 8
    if narrow:
        x0, x1 = 0.0, width - val_room
    else:
        lab_w = min(max(text_w(c, FS_LAB) for c, _ in data) + 12, width * 0.38)
        x0, x1 = lab_w, width - val_room
    sx = lambda v: x0 + (v - lo) / (hi - lo) * (x1 - x0)
    y = 4.0
    rows_y = []
    for c, v in data:
        if narrow:
            y += 17
            svg.text(0, y - 5, c, cls="lab")
        rows_y.append(y)
        y += bar_h + gap
    height = y - gap + 6
    show_axis = labels_mode != "all"
    if show_axis:
        _x_axis(svg, nice_domain(lo, hi)[2], sx, 0, height - 2, dec)
        height += 18
    for (c, v), yy in zip(data, rows_y):
        key = slug(c)
        role = "m-a" if c in hl else ("m-c" if hl else "m-b")
        vt = "—" if v is None else fmt_num(v, dec)
        band_top = yy - (14 if narrow else 7)
        svg.add(f'<rect class="hit" x="0" y="{fmt(band_top)}" width="{width}" height="{fmt(bar_h + gap + (14 if narrow else 0))}"'
                f'{key_attr(key, c, *(ro or {}).get(key, (vt, c)))}/>')
        if not narrow:
            svg.text(x0 - 10, yy + bar_h - 2, c, cls="lab", anchor="end")
        if v is not None:
            a, b = sorted((sx(0 if lo <= 0 <= hi else lo), sx(v)))
            svg.add(f'<rect class="mk bar {role}" x="{fmt(a)}" y="{fmt(yy)}" width="{fmt(max(b - a, 0.75))}" height="{bar_h}"'
                    f'{key_attr(key, c, *(ro or {}).get(key, (vt, c)))}/>')
            if labels_mode == "all" or (labels_mode == "highlight" and c in hl):
                svg.text(b + 6, yy + bar_h - 2, vt, cls="val" + (" val-a" if c in hl else ""))
        else:
            svg.text(sx(0) + 4, yy + bar_h - 2, "—", cls="val")
    base_x = round(sx(0 if lo <= 0 <= hi else lo)) + 0.5
    if narrow:
        for yy in rows_y:
            svg.add(f'<line x1="{fmt(base_x)}" y1="{fmt(yy - 2)}" x2="{fmt(base_x)}" y2="{fmt(yy + bar_h + 2)}" class="base"/>')
    else:
        svg.add(f'<line x1="{fmt(base_x)}" y1="0" x2="{fmt(base_x)}" y2="{fmt(rows_y[-1] + bar_h + 4)}" class="base"/>')
    return svg.done(height, variant(width)), [("bar", "m-a" if hl else "m-b", None)]


def render_dot(chart, rows, width, label_id, domain=None, ro=None):
    cat, series = chart["category"], chart["series"]
    dec = chart.get("decimals")
    values = [num(r[s["field"]]) for r in rows for s in series]
    log = chart.get("scale") == "log"
    if log:
        lo, hi, tks = log_domain(list(domain) if domain else values)
    else:
        lo, hi, tks = nice_domain(*(domain or _domain(values, zero=chart.get("zero", True))))
    svg = Svg(width, label_id)
    narrow = width < 480 or max(text_w(r[cat], FS_LAB) for r in rows) + 14 > width * 0.38
    pad_r = 14
    lab_w = 0 if narrow else min(max(text_w(r[cat], FS_LAB) for r in rows) + 14, width * 0.38)
    x0, x1 = lab_w + 6, width - pad_r
    if log:
        llo, lhi = math.log10(lo), math.log10(hi)
        sx = lambda v: x0 + (math.log10(v) - llo) / (lhi - llo) * (x1 - x0)
    else:
        sx = lambda v: x0 + (v - lo) / (hi - lo) * (x1 - x0)
    row_h = 38 if narrow else 22
    top = 4
    y = top + (20 if narrow else 0)
    ys = []
    for r in rows:
        ys.append(y + 8)
        y += row_h
    bottom = y - 4
    _x_axis(svg, tks, sx, top, bottom, dec)
    for r, yy in zip(rows, ys):
        c = r[cat]
        key = slug(c)
        parts = [f'{s.get("label", s["field"])} {fmt_num(num(r[s["field"]]), dec)}' for s in series if num(r[s["field"]]) is not None]
        attrs = key_attr(key, c, *(ro or {}).get(key, (" · ".join(parts), c)))
        svg.add(f'<rect class="hit" x="0" y="{fmt(yy - row_h / 2 - (6 if narrow else 0))}" width="{width}" height="{fmt(row_h)}"{attrs}/>')
        if narrow:
            svg.text(0, yy - 12, c, cls="lab")
        else:
            svg.text(x0 - 12, yy + 4, c, cls="lab", anchor="end")
        vals = [num(r[s["field"]]) for s in series]
        present = [v for v in vals if v is not None]
        if len(present) >= 2:
            svg.add(f'<line x1="{fmt(sx(min(present)))}" y1="{fmt(yy)}" x2="{fmt(sx(max(present)))}" y2="{fmt(yy)}" class="span"/>')
        for s, v in zip(series, vals):
            if v is None:
                continue
            role = ROLES[s.get("role", "context")]
            svg.add(f'<circle class="mk dot {role}" cx="{fmt(sx(v))}" cy="{fmt(yy)}" r="4.5"{attrs}/>')
    height = bottom + 20
    legend = [("dot", ROLES[s.get("role", "context")], s.get("label", s["field"])) for s in series]
    return svg.done(height, variant(width)), legend


def render_dumbbell(chart, rows, width, label_id, domain=None, ro=None):
    a_spec, b_spec = chart["from"], chart["to"]
    spec = dict(chart, series=[dict(a_spec, role=a_spec.get("role", "context")), dict(b_spec, role=b_spec.get("role", "accent"))])
    svg_html, legend = render_dot(spec, rows, width, label_id, domain, ro)
    # the 'from' value is drawn as an open ring, the 'to' value filled: direction without colour alone
    svg_html = svg_html.replace(f'class="mk dot {ROLES[spec["series"][0]["role"]]}"',
                                f'class="mk dot ring {ROLES[spec["series"][0]["role"]]}"')
    legend = [("ring", legend[0][1], legend[0][2]), legend[1]]
    return svg_html, legend


def render_line(chart, rows, width, label_id, domain=None, ro=None):
    xf, series = chart["x"], chart["series"]
    dec = chart.get("decimals")
    xs = [num(r[xf]) for r in rows]
    vals = [num(r[s["field"]]) for r in rows for s in series]
    lo, hi, tks = nice_domain(*(domain or _domain(vals, zero=chart.get("zero", True))))
    xlo, xhi = min(x for x in xs if x is not None), max(x for x in xs if x is not None)
    narrow = width < 480
    svg = Svg(width, label_id)
    end_labels = not narrow and chart.get("end_labels", True)
    lab_room = max(text_w(s.get("label", s["field"]), FS_LAB) for s in series) + 14 if end_labels else 12
    left = text_w(fmt_num(hi, dec), FS_TICK, mono=True) + 10
    x0, x1, top, bottom = left, width - lab_room, 14, (156 if narrow else 196)
    sx = lambda v: x0 + (v - xlo) / ((xhi - xlo) or 1) * (x1 - x0)
    sy = lambda v: bottom - (v - lo) / (hi - lo) * (bottom - top)
    for t in tks:
        y = round(sy(t)) + 0.5
        svg.add(f'<line x1="{fmt(x0)}" y1="{fmt(y)}" x2="{fmt(x1)}" y2="{fmt(y)}" class="{"base" if abs(t) < 1e-12 else "grid"}"/>')
        svg.text(x0 - 6, y + 4, fmt_num(t, dec), cls="tick", anchor="end")
    xt = sorted(set(x for x in xs if x is not None))
    step = max(1, math.ceil(len(xt) / (4 if narrow else 7)))
    for i, t in enumerate(xt):
        if i % step == 0 or t == xt[-1]:
            svg.text(sx(t), bottom + 16, fmt_num(t, 0).replace(",", ""), cls="tick", anchor="middle")
    ann = chart.get("annotate")
    if ann:
        ax = sx(float(ann["x"]))
        svg.add(f'<line x1="{fmt(round(ax) + 0.5)}" y1="{fmt(top)}" x2="{fmt(round(ax) + 0.5)}" y2="{fmt(bottom)}" class="ann-rule"/>')
        svg.text(ax + 5, top + 10, ann["text"], cls="ann")
    ends = []
    for s in series:
        role = ROLES[s.get("role", "context")]
        pts = [(sx(x), sy(num(r[s["field"]]))) for r, x in zip(rows, xs) if x is not None and num(r[s["field"]]) is not None]
        d = "M" + " L".join(f"{fmt(px)} {fmt(py)}" for px, py in pts)
        key = slug(s["field"])
        svg.add(f'<path class="mk line {role}" d="{d}" pathLength="1" data-key="{esc(key)}"/>')
        px, py = pts[-1]
        svg.add(f'<circle class="mk end {role}" cx="{fmt(px)}" cy="{fmt(py)}" r="4" data-key="{esc(key)}"/>')
        ends.append([py, s.get("label", s["field"]), px, role])
    if end_labels:
        ends.sort()
        for i in range(1, len(ends)):
            if ends[i][0] - ends[i - 1][0] < 15:
                end_labels = False
        if end_labels:
            for py, lab, px, role in ends:
                svg.text(px + 9, py + 4, lab, cls="lab end-lab")
    # one hover column per x: the nearest year answers, with a crosshair and a point on every series
    for i, t in enumerate(xt):
        cx = sx(t)
        left_edge = x0 if i == 0 else (sx(xt[i - 1]) + cx) / 2
        right_edge = x1 if i == len(xt) - 1 else (cx + sx(xt[i + 1])) / 2
        row = next(r for r, x in zip(rows, xs) if x == t)
        xk = x_key(t)
        val, read = (ro or {}).get(xk, (fmt_num(t, 0).replace(",", ""), ""))
        pts_html = "".join(
            f'<circle class="xpt {ROLES[s.get("role", "context")]}" cx="{fmt(cx)}" cy="{fmt(sy(num(row[s["field"]])))}" r="3.5"/>'
            for s in series if num(row[s["field"]]) is not None)
        svg.add(f'<g class="xcol" data-mode="x"{key_attr(xk, val, val, read)}>'
                f'<rect class="hit" x="{fmt(left_edge)}" y="{fmt(top)}" width="{fmt(max(right_edge - left_edge, 1))}" height="{fmt(bottom - top)}"/>'
                f'<line class="xrule" x1="{fmt(round(cx) + 0.5)}" y1="{fmt(top)}" x2="{fmt(round(cx) + 0.5)}" y2="{fmt(bottom)}"/>{pts_html}</g>')
    legend = [("line", ROLES[s.get("role", "context")], s.get("label", s["field"])) for s in series] if len(series) > 1 else []
    return svg.done(bottom + 24, variant(width)), legend


def render_stacked100(chart, rows, width, label_id, domain=None, ro=None):
    cat, segs = chart["category"], chart["segments"]
    narrow = width < 480 or max(text_w(r[cat], FS_LAB) for r in rows) + 14 > width * 0.36
    svg = Svg(width, label_id)
    lab_w = 0 if narrow else max(text_w(r[cat], FS_LAB) for r in rows) + 14
    x0, x1 = lab_w, width - 2
    bar_h, gap = 14, 14
    y = 4.0
    for r in rows:
        c = r[cat]
        key = slug(c)
        vals = [max(num(r[s["field"]]) or 0, 0) for s in segs]
        total = sum(vals) or 1
        parts = [f'{s.get("label", s["field"])} {fmt_num(v / total * 100, 0)}%' for s, v in zip(segs, vals)]
        if narrow:
            y += 14
            svg.text(0, y - 3, c, cls="lab")
        else:
            svg.text(x0 - 10, y + bar_h - 3, c, cls="lab", anchor="end")
        attrs = key_attr(key, c, *(ro or {}).get(key, (" · ".join(parts), c)))
        svg.add(f'<rect class="hit" x="0" y="{fmt(y - (14 if narrow else 7))}" width="{width}" height="{fmt(bar_h + gap + (14 if narrow else 0))}"{attrs}/>')
        cx = x0
        for i, (s, v) in enumerate(zip(segs, vals)):
            w = v / total * (x1 - x0)
            g = 2 if i < len(segs) - 1 else 0
            if w > 0:
                svg.add(f'<rect class="mk seg {ROLES[s.get("role", "context")]}" x="{fmt(cx)}" y="{fmt(y)}" width="{fmt(max(w - g, 0.5))}" height="{bar_h}"{attrs}/>')
                pct = fmt_num(v / total * 100, 0)
                if text_w(pct, FS_VAL, mono=True) + 10 < w - g:
                    svg.text(cx + 5, y + bar_h - 3, pct, cls=f"val inside in-{ROLES[s.get('role', 'context')]}")
            cx += w
        y += bar_h + gap
    legend = [("rect", ROLES[s.get("role", "context")], s.get("label", s["field"])) for s in segs]
    return svg.done(y - gap + 6, variant(width)), legend


def flow_attr(steps, i) -> str:
    st = steps[i]
    read = st["label"] + (f": {st['note']}" if st.get("note") else "")
    return key_attr(slug(st["id"]), st["label"], f"Step {i + 1} of {len(steps)}", read)


def render_flow(chart, width, label_id):
    steps = chart["steps"]
    narrow = width < 480
    svg = Svg(width, label_id)
    mid = f'{label_id.split()[0]}-{variant(width)[0]}-arr'
    svg.add(f'<defs><marker id="{mid}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">'
            '<path d="M0 0 8 4 0 8z" class="arrowhead"/></marker></defs>')
    arrow = f'url(#{mid})'
    if narrow:
        y, bw = 2.0, width - 2
        for i, st in enumerate(steps):
            lines = wrap(st["label"], FS_LAB, bw - 52)
            note = wrap(st.get("note", ""), FS_VAL, bw - 52, mono=True) if st.get("note") else []
            h = 16 + 16 * len(lines) + 14 * len(note)
            cls = "node node-a" if st.get("emphasis") else "node"
            svg.add(f'<rect class="{cls}" x="1" y="{fmt(y)}" width="{fmt(bw - 1)}" height="{fmt(h)}"{flow_attr(steps, i)}/>')
            svg.text(12, y + 21, f"{i + 1:02d}", cls="step-n")
            for j, ln in enumerate(lines):
                svg.text(42, y + 21 + 16 * j, ln, cls="lab")
            for j, ln in enumerate(note):
                svg.text(42, y + 21 + 16 * len(lines) + 14 * j, ln, cls="note-t")
            y += h
            if i < len(steps) - 1:
                svg.add(f'<line x1="22" y1="{fmt(y)}" x2="22" y2="{fmt(y + 22)}" class="edge" marker-end="{arrow}"/>')
                y += 24
        return svg.done(y + 2, "narrow")
    n = len(steps)
    gapx = 26
    bw = (width - 2 - gapx * (n - 1)) / n
    hs = []
    for st in steps:
        lines = wrap(st["label"], FS_LAB, bw - 20)
        note = wrap(st.get("note", ""), FS_VAL, bw - 20, mono=True) if st.get("note") else []
        hs.append((lines, note))
    h = max(40 + 16 * len(l) + 14 * len(nt) for l, nt in hs)
    for i, (st, (lines, note)) in enumerate(zip(steps, hs)):
        x = 1 + i * (bw + gapx)
        cls = "node node-a" if st.get("emphasis") else "node"
        svg.add(f'<rect class="{cls}" x="{fmt(x)}" y="1" width="{fmt(bw)}" height="{fmt(h)}"{flow_attr(steps, i)}/>')
        svg.text(x + 10, 20, f"{i + 1:02d}", cls="step-n")
        for j, ln in enumerate(lines):
            svg.text(x + 10, 40 + 16 * j, ln, cls="lab")
        for j, ln in enumerate(note):
            svg.text(x + 10, 40 + 16 * len(lines) + 4 + 14 * j, ln, cls="note-t")
        if i < n - 1:
            svg.add(f'<line x1="{fmt(x + bw + 3)}" y1="{fmt(1 + h / 2)}" x2="{fmt(x + bw + gapx - 3)}" y2="{fmt(1 + h / 2)}" class="edge" marker-end="{arrow}"/>')
    return svg.done(h + 3, variant(width))


RENDER = {"bar": render_bar, "dot": render_dot, "dumbbell": render_dumbbell, "line": render_line, "stacked100": render_stacked100}


def _chart_values(chart, rows):
    t = chart["type"]
    if t == "bar":
        return [num(r[chart["value"]]) for r in rows]
    if t in ("dot", "line"):
        return [num(r[s["field"]]) for r in rows for s in chart["series"]]
    if t == "dumbbell":
        return [num(r[chart[k]["field"]]) for r in rows for k in ("from", "to")]
    return []


def heat_table(chart, rows, caption_id, noun: str = ""):
    rf, cf, vf = chart["row"], chart["col"], chart.get("value")
    row_keys = chart.get("rows") or sorted({r[rf] for r in rows})
    col_keys = chart.get("cols") or sorted({r[cf] for r in rows})
    cells: dict[tuple, float] = {}
    for r in rows:
        k = (r[rf], r[cf])
        cells[k] = cells.get(k, 0) + (num(r[vf]) or 0 if vf else 1)
    vals = sorted(v for v in cells.values() if v > 0)
    hi = vals[-1] if vals else 1
    distinct = sorted(set(vals))
    if chart.get("bins"):
        edges = chart["bins"]
        n_bins = len(edges) + 1

        def bin_of(v):
            return 1 + sum(v > e for e in edges)
    elif len(distinct) <= 4:
        n_bins = len(distinct)

        def bin_of(v):
            return 1 + distinct.index(v)
    else:
        edges = [hi * q for q in (0.25, 0.5, 0.75)]
        n_bins = 4

        def bin_of(v):
            return 1 + sum(v > e for e in edges)

    out = [f'<table class="heat" aria-describedby="{caption_id}"><thead><tr><th scope="col"><span class="vh">{esc(chart.get("row_label", rf))}</span></th>']
    out += [f'<th scope="col">{esc(c)}</th>' for c in col_keys]
    out.append('<th scope="col" class="tot">Total</th></tr></thead><tbody>')
    for rk in row_keys:
        total = sum(cells.get((rk, ck), 0) for ck in col_keys)
        row_vals = [(ck, cells.get((rk, ck), 0)) for ck in col_keys]
        top_v = max(v for _, v in row_vals) if row_vals else 0
        tops = " and ".join(ck for ck, v in row_vals if v == top_v and v > 0)
        unit_word = f" {noun}" if noun else ""
        row_read = f"{rk}: {fmt_num(total)}{unit_word}" + (f"; most often {tops} ({fmt_num(top_v)})" if tops else "")
        out.append(f'<tr tabindex="0"{key_attr(slug(rk), rk, fmt_num(total), row_read)}><th scope="row">{esc(rk)}</th>')
        for ck, v in row_vals:
            cell_read = f"{rk} · {ck}: {fmt_num(v)} of {rk}'s {fmt_num(total)}{unit_word}"
            if v > 0:
                out.append(f'<td class="h{bin_of(v)}"{key_attr(slug(rk), rk, fmt_num(v), cell_read)}>{fmt_num(v)}</td>')
            else:
                out.append(f'<td class="h0"{key_attr(slug(rk), rk, "0", cell_read)}><span aria-label="none">—</span></td>')
        out.append(f'<td class="tot">{fmt_num(total)}</td></tr>')
    out.append("</tbody></table>")
    legend = '<p class="heat-key" aria-hidden="true">' + "".join(
        f'<span class="hk h{i}"></span>' for i in range(1, n_bins + 1)) + f'<span class="hk-t">fewer → more</span></p>'
    return "".join(out) + legend


def data_table(charts: list[dict], rows: list[dict], table_ro: dict) -> str:
    """One table for the whole exhibit: the union of the fields of every view and panel, so nothing
    shown in any view is missing here. Rows carry the chart's keys, so focusing a row links its marks."""
    fields: list[str] = []
    for c in charts:
        for f in _fields_of(c):
            if f not in fields:
                fields.append(f)
    first_chart = charts[0]
    first = first_chart.get("category") or first_chart.get("x") or fields[0]
    is_line = first_chart["type"] == "line"
    out = ['<table class="dt"><thead><tr>']
    out += [f'<th scope="col">{esc(f)}</th>' for f in fields]
    out.append("</tr></thead><tbody>")
    for r in rows:
        key = x_key(num(r[first])) if is_line and num(r[first]) is not None else slug(r[first])
        val, read = table_ro.get(key, ("", str(r[first])))
        out.append(f'<tr tabindex="0"{key_attr(key, r[first], val, read)}>')
        for f in fields:
            v = r.get(f, "")
            n = num(v)
            out.append(f'<td class="{"n" if n is not None and f != first else "t"}">{esc(v)}</td>')
        out.append("</tr>")
    out.append("</tbody></table>")
    return "".join(out)


def legend_html(items) -> str:
    if len(items) < 2:
        return ""
    sw = {
        "dot": '<svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true"><circle cx="5" cy="5" r="4" class="{r}"/></svg>',
        "ring": '<svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true"><circle cx="5" cy="5" r="3.6" class="ring {r}"/></svg>',
        "line": '<svg viewBox="0 0 16 10" width="16" height="10" aria-hidden="true"><line x1="0" y1="5" x2="16" y2="5" class="key-line {r}"/></svg>',
        "rect": '<svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true"><rect x="0" y="1" width="10" height="8" class="{r}"/></svg>',
        "bar": '<svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true"><rect x="0" y="1" width="10" height="8" class="{r}"/></svg>',
    }
    return '<ul class="ex-key">' + "".join(
        f'<li>{sw[shape].format(r="sw " + role)}<span>{esc(label)}</span></li>' for shape, role, label in items if label) + "</ul>"


# ---------------------------------------------------------------- exhibit assembly

def _render_panel(chart, rows, label_id, domain, ro=None):
    t = chart["type"]
    full, legend = RENDER[t](chart, rows, FULL, label_id, domain, ro)
    wide, _ = RENDER[t](chart, rows, WIDE, label_id, domain, ro)
    narrow, _ = RENDER[t](chart, rows, NARROW, label_id, domain, ro)
    return full + wide + narrow, legend


def table_exhibit(spec, rows, cap_id):
    cols = spec["columns"]
    sort = spec.get("sort") or {}
    filters = spec.get("filters") or []
    key_field = spec.get("row_key") or cols[0]["field"]
    out = []
    if filters:
        for flt in filters:
            values = flt.get("values") or sorted({r[flt["field"]] for r in rows})
            out.append(f'<div class="t-filter" role="group" aria-label="{esc(flt.get("label", flt["field"]))}">'
                       f'<span class="t-filter-l">{esc(flt.get("label", flt["field"]))}</span>'
                       f'<button type="button" aria-pressed="true" data-filter="{esc(flt["field"])}" data-value="">All</button>')
            out += [f'<button type="button" aria-pressed="false" data-filter="{esc(flt["field"])}" data-value="{esc(v)}">{esc(v)}</button>' for v in values]
            out.append("</div>")
    maxes = {c["field"]: max([num(r[c["field"]]) or 0 for r in rows] or [1]) for c in cols if c.get("bar")}
    out.append('<p class="t-hint" aria-hidden="true">More columns →</p>')
    out.append(f'<div class="t-wrap"><table class="sortable" aria-describedby="{cap_id}"><thead><tr>')
    for c in cols:
        al = c.get("align", "n" if c.get("bar") or c.get("numeric") else "t")
        aria = ""
        if sort.get("field") == c["field"]:
            aria = f' aria-sort="{"descending" if sort.get("dir") == "desc" else "ascending"}"'
        out.append(f'<th scope="col" class="{al}"{aria}><button type="button" data-sort="{esc(c["field"])}">{esc(c.get("label", c["field"]))}</button></th>')
    out.append("</tr></thead><tbody>")
    if sort.get("field"):
        f = sort["field"]
        rows = sorted(rows, key=lambda r: (num(r[f]) if num(r[f]) is not None else r[f]), reverse=sort.get("dir") == "desc")
    for r in rows:
        attrs = "".join(f' data-f-{slug(flt["field"])}="{esc(r[flt["field"]])}"' for flt in filters)
        out.append(f'<tr tabindex="0" data-key="{esc(slug(r[key_field]))}" data-lab="{esc(r[key_field])}" data-val=""{attrs}>')
        for c in cols:
            v = r.get(c["field"], "")
            n = num(v)
            sv = esc(n if n is not None else str(v).lower())
            if c.get("chip"):
                st = str(v).strip().lower()
                icon = STATUS_ICON.get(st)
                inner = (f'<svg viewBox="0 0 8 8" width="8" height="8" aria-hidden="true" class="si">{icon}</svg>' if icon else "") + esc(v)
                out.append(f'<td class="t chip-c" data-sv="{sv}"><span class="chip">{inner}</span></td>')
            elif c.get("bar"):
                w = (n or 0) / (maxes[c["field"]] or 1) * 100
                out.append(f'<td class="n" data-sv="{sv}"><span class="cell-bar" aria-hidden="true"><span style="width:{fmt(w)}%"></span></span><span class="cell-num">{esc(fmt_num(n, c.get("decimals")) if n is not None else v)}</span></td>')
            else:
                al = c.get("align", "n" if c.get("numeric") else "t")
                out.append(f'<td class="{al}" data-sv="{sv}">{esc(v)}</td>')
        out.append("</tr>")
    out.append("</tbody></table></div>")
    return "".join(out)


def render_exhibit(spec: dict, base: Path, number: int | None = None, key_position: int | None = None,
                   strip_word: str = "key finding") -> str:
    """key_position=n adds the link back to this exhibit's tile in the strip under the cover; strip_word names the
    tile ("key finding 2", or "step 2" when the strip is the argument)."""
    errs = validate_spec(spec, base)
    if errs:
        raise ValueError("; ".join(errs))
    sid, kind, status = spec["id"], spec["kind"], spec["status"]
    label = spec.get("label") or f'{"Table" if kind == "table" else "Figure"} {number if number is not None else ""}'.strip()
    t_id, d_id, cap_id = f"{sid}-t", f"{sid}-d", f"{sid}-cap"
    header, rows = load_rows(base / spec["data"]) if spec.get("data") else ([], [])
    icon = f'<svg viewBox="0 0 8 8" width="8" height="8" aria-hidden="true" class="si">{STATUS_ICON[status]}</svg>'
    attrs = f' data-status="{status}" data-print="{spec.get("print", "default-state")}"'
    if spec.get("motion", {}).get("arrive"):
        attrs += " data-arrive"
    views = spec.get("views") or [{"id": "default", "label": "", "chart": spec.get("chart"), "panels": spec.get("panels")}]
    controls = ""
    if len(views) > 1:
        controls = f'<div class="ex-controls" role="group" aria-label="View">' + "".join(
            f'<button type="button" data-view="{esc(v["id"])}" aria-pressed="{"true" if i == 0 else "false"}">{esc(v["label"])}</button>'
            for i, v in enumerate(views)) + "</div>"
    body, legend, data_html = [], [], ""
    if kind == "schematic":
        chart = spec["chart"]
        body.append(f'<div class="ex-views"><div class="view is-active" data-view="default">'
                    f'{render_flow(chart, FULL, f"{t_id} {d_id}")}{render_flow(chart, WIDE, f"{t_id} {d_id}")}'
                    f'{render_flow(chart, NARROW, f"{t_id} {d_id}")}</div></div>')
    elif kind == "table":
        body.append(table_exhibit(spec, rows, cap_id))
    else:
        panels_by_view = []
        for v in views:
            panels = v.get("panels") or spec.get("panels") or [{"chart": v.get("chart") or spec.get("chart")}]
            panels_by_view.append(panels)
        n_panels = len(panels_by_view[0])
        grid = []
        for pi in range(n_panels):
            stack = []
            for vi, (v, panels) in enumerate(zip(views, panels_by_view)):
                p = panels[pi]
                chart = p["chart"]
                if chart["type"] == "heat":
                    stack.append(f'<div class="view{" is-active" if vi == 0 else ""}" data-view="{esc(v["id"])}"'
                                 f'><div class="t-wrap">{heat_table(chart, rows, cap_id, noun_of(spec))}</div></div>')
                    continue
                domain = None
                if spec.get("share_scale") and n_panels > 1:
                    allv = [x for pp in panels for x in _chart_values(pp["chart"], rows)]
                    domain = _domain(allv, zero=chart.get("zero", True) and chart.get("scale") != "log")
                ro = readouts(chart, rows, unit_of(spec, v), v["label"] if len(views) > 1 else "")
                svgs, lg = _render_panel(chart, rows, f"{t_id} {d_id}", domain, ro)
                if vi == 0 and pi == 0:
                    legend = lg
                vu = v.get("units") or ""
                vtext = vu if vu.lower().startswith(str(v["label"]).lower()) else (f'{v["label"]} · {vu}' if vu else v["label"])
                vlabel = f'<p class="view-l">{esc(vtext)}</p>' if len(views) > 1 else ""
                stack.append(f'<div class="view{" is-active" if vi == 0 else ""}" data-view="{esc(v["id"])}"'
                             f'>{vlabel}{svgs}</div>')
            ptitle = panels_by_view[0][pi].get("title")
            punits = panels_by_view[0][pi].get("units")
            head = ""
            if ptitle or punits:
                head = (f'<p class="p-title">{esc(ptitle or "")}</p>' if ptitle else "") + (f'<p class="p-units">{esc(punits)}</p>' if punits else "")
            grid.append(f'<div class="ex-panel">{head}<div class="ex-views">{"".join(stack)}</div></div>')
        cls = "ex-grid" + (" ex-grid-2" if n_panels > 1 else "")
        body.append(f'<div class="{cls}">{"".join(grid)}</div>')
        first_chart = panels_by_view[0][0]["chart"]
        if first_chart["type"] != "heat":
            all_charts = [p["chart"] for panels in panels_by_view for p in panels]
            if first_chart["type"] == "line":
                # the table row for a year speaks for every series in every view and panel
                union, seen = [], set()
                for c in all_charts:
                    for srs in c["series"]:
                        if srs["field"] not in seen:
                            seen.add(srs["field"])
                            union.append(dict(srs, role="context"))
                table_ro = readouts({"type": "line", "x": first_chart["x"], "series": union}, rows, unit_of(spec, views[0]))
            else:
                table_ro = readouts(first_chart, rows, unit_of(spec, views[0]), views[0]["label"] if len(views) > 1 else "")
            data_html = (f'<details class="ex-data"><summary>Data</summary>'
                         f'{data_table(all_charts, rows, table_ro)}</details>')
    units = spec.get("units", "")
    view_units = [v.get("units") for v in views]
    if len(views) > 1 and all(view_units):
        units_line = '<p class="ex-units">' + "".join(
            f'<span data-units="{esc(v["id"])}"{" class=\"is-active\"" if i == 0 else ""}>{esc(u)}</span>'
            for i, (v, u) in enumerate(zip(views, view_units))) + "</p>"
    else:
        units_line = (f'<p class="ex-units">{esc(units)}</p>' if units else "")
    if spec.get("legend"):
        legend = [(it.get("shape", "line"), ROLES[it.get("role", "context")], it["label"]) for it in spec["legend"]]
    readout = '<output class="ex-readout" aria-live="off"></output>' if kind != "table" else ""
    atlas_link = (f'<a class="ex-back" href="#kf-{esc(sid)}">↑ {esc(strip_word)} {key_position}</a>' if key_position else "")
    left = units_line + legend_html(legend)
    # units and key on one row; the readout on its own full-width row below, so its sentence stays on one line
    meta = (f'<div class="ex-meta">{left}</div>' if left else "") + readout
    notes = "".join(f"<p class=\"ex-note\"><span>Note:</span> {esc(n)}</p>" for n in spec.get("notes", []))
    srcs = spec.get("sources", [])
    src = f'<p class="ex-source"><span>{"Sources" if len(srcs) > 1 else "Source"}:</span> {esc("; ".join(srcs))}.</p>'.replace("..</p>", ".</p>")
    return (
        f'<figure class="exhibit ex-{kind}{" ex-long" if kind == "table" and len(rows) > LONG_TABLE else ""}" id="{esc(sid)}"{attrs} aria-labelledby="{t_id}">'
        f'<header class="ex-head">'
        f'<p class="ex-label"><span>{esc(label)}</span><span class="ex-label-r"><span class="ex-status">{icon}{esc(status)}</span>'
        f'{atlas_link}</span></p>'
        f'<h3 class="ex-title" id="{t_id}">{esc(spec["title"])}</h3>'
        f'<p class="ex-claim" id="{d_id}">{esc(spec["claim"])}</p>'
        f'{controls}'
        f'{meta}'
        f'</header>'
        f'{"".join(body)}{data_html}'
        f'<figcaption class="ex-foot" id="{cap_id}">{notes}{src}</figcaption>'
        f'</figure>'
    )


# ---------------------------------------------------------------- atlas: thumbnails, short titles, advisories

def unit_of(spec: dict, view: dict | None = None) -> str:
    """The suffix a readout puts after a number: the view's 'unit', else the exhibit's ('%', ' min', ...)."""
    return (view or {}).get("unit", spec.get("unit", ""))


def noun_of(spec: dict) -> str:
    """What a count counts, for heat-table readouts: spec 'noun', else the last word of the units line."""
    return spec.get("noun") or (str(spec.get("units", "")).split() or [""])[-1].lower()


def short_title(spec: dict) -> str:
    """The outline's name for an exhibit: spec['short'], else the title up to its first comma."""
    return spec.get("short") or str(spec["title"]).split(",")[0].strip()


def advisories(spec: dict, base: Path | None = None) -> list[str]:
    """Soft checks: they never block a build, but they are reported. With the spec's folder, also the data's."""
    out = []
    if base is not None and spec.get("kind") == "table" and spec.get("data"):
        rows = load_rows(base / spec["data"])[1]
        for c in spec.get("columns", []):
            values = {str(r.get(c["field"], "")).strip() for r in rows}
            if len(rows) > 3 and len(values) == 1:
                out.append(f'exhibit {spec.get("id")}: column "{c.get("label", c["field"])}" has one value in every row '
                           f'({next(iter(values))[:40]!r}); say it once, in a note')
    if spec.get("key") and len(str(spec.get("claim", ""))) > CLAIM_ADVISORY:
        out.append(f'exhibit {spec.get("id")}: a key finding\'s claim has {len(spec["claim"])} characters; '
                   f'over {CLAIM_ADVISORY} it crowds its tile — consider tightening it')
    if len(short_title(spec)) > 26:
        out.append(f'exhibit {spec.get("id")}: the outline name "{short_title(spec)}" is long; set "short" (26 characters or fewer)')
    return out


def _first_chart(spec: dict):
    views = spec.get("views") or [{}]
    v = views[0]
    panels = v.get("panels") or spec.get("panels")
    if panels:
        return [p["chart"] for p in panels]
    return [v.get("chart") or spec.get("chart")]


def render_thumb(spec: dict, base: Path) -> str:
    """A small, label-free drawing of the exhibit for its atlas tile, from the same spec and data."""
    kind = spec["kind"]
    rows = load_rows(base / spec["data"])[1] if spec.get("data") else []
    parts: list[str] = []
    add = parts.append
    if kind == "schematic":
        steps = spec["chart"]["steps"]
        n, gap = len(steps), 6
        bw = (TW - gap * (n - 1)) / n
        for i, st in enumerate(steps):
            x = i * (bw + gap)
            add(f'<rect x="{fmt(x + 0.5)}" y="{fmt((TH - 24) / 2 + 0.5)}" width="{fmt(bw - 1)}" height="23" class="{"node node-a" if st.get("emphasis") else "node"}"/>')
            if i < n - 1:
                add(f'<line x1="{fmt(x + bw)}" y1="{fmt(TH / 2)}" x2="{fmt(x + bw + gap)}" y2="{fmt(TH / 2)}" class="edge"/>')
    elif kind == "table":
        # the table's own shape: one block per column, as wide as its text runs; up to five rows; each cell's
        # mark as long as its text, and numbers drawn to scale, so two tables never share a thumbnail
        cols = spec["columns"][:8]
        sort = spec.get("sort") or {}
        if sort.get("field"):
            rows = sorted(rows, key=lambda r: (num(r[sort["field"]]) if num(r[sort["field"]]) is not None else str(r[sort["field"]])),
                          reverse=sort.get("dir") == "desc")
        top = rows[:5]
        numeric = {c["field"] for c in cols if c.get("bar") or c.get("numeric")
                   or (rows and all(num(r.get(c["field"])) is not None for r in rows))}
        weight = [max(min(sum(len(str(r.get(c["field"], ""))) for r in rows) / max(len(rows), 1), 40), 4) for c in cols]
        gap = 4
        widths = [w / sum(weight) * (TW - gap * (len(cols) - 1)) for w in weight]
        longest = {c["field"]: max([len(str(r.get(c["field"], ""))) for r in rows] or [1]) or 1 for c in cols}
        biggest = {f: max([abs(num(r.get(f)) or 0) for r in rows] or [1]) or 1 for f in numeric}
        add('<line x1="0" y1="0.5" x2="186" y2="0.5" class="tb"/>')
        row_h = (TH - 2) / 5
        for i, r in enumerate(top):
            y = 2 + i * row_h + row_h / 2 - 1.5
            x = 0.0
            for c, w in zip(cols, widths):
                f = c["field"]
                if f in numeric:
                    v = abs(num(r.get(f)) or 0)
                    cw = max(v / biggest[f] * w, 1.5)
                    add(f'<rect x="{fmt(x + w - cw)}" y="{fmt(y - 0.5)}" width="{fmt(cw)}" height="3.5" class="{"m-b" if c.get("bar") else "tt"}"/>')
                else:
                    cw = max(len(str(r.get(f, ""))) / longest[f] * w, 2)
                    add(f'<rect x="{fmt(x)}" y="{fmt(y)}" width="{fmt(cw)}" height="2.5" class="tt"/>')
                x += w + gap
            last = i == len(top) - 1
            ly = 2 + (i + 1) * row_h
            add(f'<line x1="0" y1="{fmt(ly - 0.5)}" x2="186" y2="{fmt(ly - 0.5)}" class="{"tb" if last else "tg"}"/>')
    else:
        charts = _first_chart(spec)
        chart = charts[0]
        t = chart["type"]
        if t == "bar":
            cat, val = chart["category"], chart["value"]
            hl = set(chart.get("highlight") or [])
            data = [(r[cat], num(r[val]) or 0) for r in rows]
            if chart.get("sort", "desc") == "desc":
                data.sort(key=lambda d: -d[1])
            hi = max(v for _, v in data) or 1
            gap = 2 if len(data) > 6 else 3
            bh = min(5.0, (TH - 4 - gap * (len(data) - 1)) / len(data))
            for i, (c, v) in enumerate(data):
                role = "m-a" if c in hl else ("m-c" if hl else "m-b")
                add(f'<rect x="1" y="{fmt(2 + i * (bh + gap))}" width="{fmt(v / hi * (TW - 12))}" height="{fmt(bh)}" class="{role}"/>')
            add(f'<line x1="0.5" y1="0" x2="0.5" y2="{TH}" class="tb"/>')
        elif t in ("dot", "dumbbell"):
            series = chart["series"] if t == "dot" else [dict(chart["from"], role=chart["from"].get("role", "context"), ring=True),
                                                        dict(chart["to"], role=chart["to"].get("role", "accent"))]
            vals = [num(r[s["field"]]) for r in rows for s in series]
            if chart.get("scale") == "log":
                lo, hi, _ = log_domain(vals)
                sx = lambda v: 4 + (math.log10(v) - math.log10(lo)) / (math.log10(hi) - math.log10(lo)) * (TW - 10)
            else:
                lo, hi = _domain(vals, zero=chart.get("zero", True))
                sx = lambda v: 4 + (v - lo) / (hi - lo) * (TW - 10)
            step = (TH - 8) / max(len(rows) - 1, 1)
            for i, r in enumerate(rows):
                y = 4 + i * step
                vals = [num(r[s["field"]]) for s in series]
                pres = [v for v in vals if v is not None]
                if len(pres) > 1:
                    add(f'<line x1="{fmt(sx(min(pres)))}" y1="{fmt(y)}" x2="{fmt(sx(max(pres)))}" y2="{fmt(y)}" class="tg"/>')
                for s, v in zip(series, vals):
                    if v is not None:
                        cls = ROLES[s.get("role", "context")] + (" ring" if s.get("ring") else "")
                        add(f'<circle cx="{fmt(sx(v))}" cy="{fmt(y)}" r="3" class="td {cls}"/>')
            add(f'<line x1="0.5" y1="0" x2="0.5" y2="{TH}" class="tb"/>')
        elif t == "line":
            boxes = [(0, 0, TW, TH)] if len(charts) == 1 else [
                ((i % 2) * (TW / 2 + 4), (i // 2) * (TH / 2 + 4), TW / 2 - 4, TH / 2 - 4) for i in range(min(len(charts), 4))]
            allv = [num(r[s["field"]]) for c in charts for r in rows for s in c["series"]]
            lo, hi = _domain(allv, zero=chart.get("zero", True))
            xs = [num(r[chart["x"]]) for r in rows]
            xlo, xhi = min(xs), max(xs)
            for c, (bx, by, bw, bh) in zip(charts, boxes):
                add(f'<line x1="{fmt(bx)}" y1="{fmt(by + bh - 0.5)}" x2="{fmt(bx + bw)}" y2="{fmt(by + bh - 0.5)}" class="tb"/>')
                for s in c["series"]:
                    pts = [(bx + (x - xlo) / ((xhi - xlo) or 1) * bw, by + bh - 2 - (num(r[s["field"]]) - lo) / (hi - lo) * (bh - 4))
                           for r, x in zip(rows, xs) if num(r[s["field"]]) is not None]
                    add(f'<polyline points="{" ".join(f"{fmt(a)},{fmt(b)}" for a, b in pts)}" class="tl {ROLES[s.get("role", "context")]}"/>')
        elif t == "stacked100":
            segs = chart["segments"]
            bh = min(7.0, (TH - 4 * (len(rows) - 1)) / len(rows))
            for i, r in enumerate(rows):
                vals = [max(num(r[s["field"]]) or 0, 0) for s in segs]
                total = sum(vals) or 1
                x = 0.0
                for j, (s, v) in enumerate(zip(segs, vals)):
                    w = v / total * TW
                    add(f'<rect x="{fmt(x)}" y="{fmt(i * (bh + 4))}" width="{fmt(max(w - (1.5 if j < len(segs) - 1 else 0), 0.5))}" height="{fmt(bh)}" class="{ROLES[s.get("role", "context")]}"/>')
                    x += w
        elif t == "heat":
            rf, cf = chart["row"], chart["col"]
            rks = chart.get("rows") or sorted({r[rf] for r in rows})
            cks = chart.get("cols") or sorted({r[cf] for r in rows})
            cells: dict = {}
            for r in rows:
                cells[(r[rf], r[cf])] = cells.get((r[rf], r[cf]), 0) + 1
            distinct = sorted(set(v for v in cells.values() if v > 0))
            cw, ch = (TW - 2 * (len(cks) - 1)) / len(cks), (TH - 2 * (len(rks) - 1)) / len(rks)
            for i, rk in enumerate(rks):
                for j, ck in enumerate(cks):
                    v = cells.get((rk, ck), 0)
                    cls = f"h{1 + distinct.index(v) if len(distinct) <= 4 else min(4, 1 + int(4 * v / (max(distinct) + 1)))}" if v else "h0"
                    add(f'<rect x="{fmt(j * (cw + 2))}" y="{fmt(i * (ch + 2))}" width="{fmt(cw)}" height="{fmt(ch)}" class="{cls}"/>')
    return (f'<svg class="thumb" viewBox="0 0 {TW} {TH}" width="{TW}" height="{TH}" aria-hidden="true" focusable="false">'
            + "".join(parts) + "</svg>")


if __name__ == "__main__":
    import json
    import sys
    if len(sys.argv) != 2:
        sys.exit("usage: exhibits.py <exhibit.json>  (renders one exhibit to stdout)")
    p = Path(sys.argv[1])
    spec = json.loads(p.read_text(encoding="utf-8"))
    errors = validate_spec(spec, p.parent)
    if errors:
        sys.exit("\n".join(errors))
    print(render_exhibit(spec, p.parent))
