#!/usr/bin/env python3
"""Keep a LaTeX manuscript as the master and regenerate its HTML edition from it.

The .tex stays the source the author edits. On every run, a paper's own small script (for example
`edition/tools/regenerate.py`) calls these functions to rebuild `paper.md`, and the exhibit data that lives in
the .tex's tables, so the edition never drifts from its master. The paper's script supplies only what the LaTeX
cannot say: which exhibit each table becomes, where extra exhibits go, how a citation reads inside a table cell.

Every assumption is checked, never patched over. A table with no mapping, a bare \\ref, an unknown citation in a
cell, or an insertion anchor that has left the text stops the run with a message. Pandoc does the conversion;
the LaTeX is corrected before it runs (tables become markers, list options are dropped so definition terms
survive) rather than repaired afterwards. Stdlib only, plus pandoc 3.1 or later.
"""
from __future__ import annotations

import difflib
import json
import re
import shutil
import subprocess
from dataclasses import dataclass, field
from pathlib import Path

MARK = "EDITIONEXHIBITMARK"
CITE = re.compile(r"\\cite([pt])(?:\[([^\]]*)\])?\{([^}]*)\}")


@dataclass
class Table:
    label: str
    caption: str
    rows: list[list[str]]          # raw LaTeX cells
    span: tuple[int, int]          # where the environment sits in the .tex
    keys: list[str] = field(default_factory=list)


def body_of(tex: str) -> str:
    m = re.search(r"\\begin\{document\}(.*)\\end\{document\}", tex, re.S)
    if not m:
        raise SystemExit("the .tex has no document environment")
    return m.group(1)


def text_of(latex: str, cites: dict[str, str] | None = None) -> str:
    """One short piece of LaTeX (a cell, a title, an abstract) as plain text. A citation reads as the name the
    caller gives its key; an unknown key, or any command left over, stops the run."""
    def cite(m):
        if cites is None:
            raise SystemExit(f"a citation in plain text needs display names: {m.group(0)}")
        keys = [k.strip() for k in m.group(3).split(",")]
        unknown = [k for k in keys if k not in cites]
        if unknown:
            raise SystemExit(f"no display name for citation key(s) {unknown} in: {m.group(0)}")
        out = "; ".join(cites[k] for k in keys)
        return f"{out}, {m.group(2)}" if m.group(2) else out
    s = CITE.sub(cite, latex)
    s = re.sub(r"\\(textbf|emph|textit|text)\{([^{}]*)\}", r"\2", s)
    s = s.replace("\\\\", " ").replace("\\%", "%").replace("\\&", "&").replace("\\S", "§").replace("~", " ")
    s = s.replace("---", "—").replace("--", "–").replace("``", "“").replace("''", "”")
    s = re.sub(r"\\(small|footnotesize|centering|raggedright)\b", "", s)
    left = re.findall(r"\\[A-Za-z]+", s)
    if left:
        raise SystemExit(f"LaTeX left in text: {left[:3]} in {latex[:80]!r}")
    return re.sub(r"\s+", " ", s).strip()


def tex_parts(tex: str) -> dict:
    """Title, date line, abstract and the centred block before the abstract, as plain text."""
    title = re.search(r"\\title\{(.*?)\}\n", tex, re.S)
    date = re.search(r"\\date\{(.*?)\}\n", tex, re.S)
    abstract = re.search(r"\\begin\{abstract\}(.*?)\\end\{abstract\}", tex, re.S)
    if not (title and abstract):
        raise SystemExit("the .tex needs a \\title and an abstract")
    body = body_of(tex)
    head = body[:body.index("\\begin{abstract}")]
    centre = re.search(r"\\begin\{center\}(.*?)\\end\{center\}", head, re.S)
    lines = [text_of(x) for x in re.split(r"\\\\", centre.group(1))] if centre else []
    strip_comments = lambda s: re.sub(r"(?m)^\s*%.*\n?", "", s)
    return {"title": text_of(title.group(1)), "date": text_of(date.group(1)) if date else "",
            "abstract": text_of(strip_comments(abstract.group(1))), "front_lines": [x for x in lines if x]}


def tables(tex: str) -> list[Table]:
    out = []
    for m in re.finditer(r"\\begin\{(table|longtable)\}.*?\\end\{\1\}", tex, re.S):
        env = m.group(0)
        label = re.search(r"\\label\{([^}]*)\}", env)
        caption = re.search(r"\\caption\{(.*?)\}\s*(?:\\label|\\\\|\n|\\end)", env, re.S)
        inner = env.split("\\endhead", 1)[1] if "\\endhead" in env else env.split("\\midrule", 1)[1] if "\\midrule" in env else ""
        inner = inner.split("\\bottomrule", 1)[0]
        rows = []
        for line in re.split(r"\\\\\s*\n", inner):
            line = re.sub(r"\\(mid|top)rule", "", line).strip()
            if not line or "&" not in line:
                continue
            rows.append([c.strip() for c in re.split(r"(?<!\\)&", line)])
        out.append(Table(label.group(1) if label else "", text_of(caption.group(1), {}) if caption else "", rows,
                         (m.start(), m.end())))
    return out


def find_table(tbls: list[Table], key: str) -> Table:
    """key is 'label:<label>' or 'caption:<the caption's opening words>'."""
    kind, _, value = key.partition(":")
    hits = [t for t in tbls if (t.label == value if kind == "label" else t.caption.startswith(value))]
    if len(hits) != 1:
        raise SystemExit(f"table {key!r} matches {len(hits)} tables in the .tex")
    return hits[0]


def rows_of(tex: str, key: str, cites: dict[str, str] | None = None) -> list[list[str]]:
    """A table's body rows, each cell as plain text."""
    return [[text_of(c, cites) for c in r] for r in find_table(tables(tex), key).rows]


def pandoc(text: str, cwd: Path) -> str:
    exe = shutil.which("pandoc")
    if not exe:
        raise SystemExit("pandoc is not installed")
    proc = subprocess.run([exe, "-f", "latex", "-t", "markdown", "--wrap=none"], input=text, cwd=cwd,
                          capture_output=True, text=True, timeout=180)
    if proc.returncode != 0:
        raise SystemExit(f"pandoc could not convert the .tex:\n{proc.stderr.strip()}")
    return proc.stdout


def to_markdown(tex_path: Path, table_map: dict[str, list[str]]) -> str:
    """The .tex body as edition Markdown: sections with slug ids, cross-references as [](#id), citations with
    their locators, each table replaced by its exhibit blocks. table_map: table key -> exhibit ids."""
    tex = tex_path.read_text(encoding="utf-8")
    tbls = tables(tex)
    owners: dict[int, list[str]] = {}
    for key, ids in table_map.items():
        owners[id(find_table(tbls, key))] = ids
    unmapped = [t.label or t.caption[:50] for t in tbls if id(t) not in owners]
    if unmapped:
        raise SystemExit(f"tables with no exhibit: {unmapped}; map each one (label:... or caption:...)")
    ref_ids = {t.label: owners[id(t)][0] for t in tbls if t.label}

    # correct the LaTeX before pandoc: tables become markers, the front centre block goes to the front matter,
    # list options are dropped (pandoc otherwise loses description terms), other centring is unwrapped
    doc = tex
    for n, t in sorted(enumerate(tbls), key=lambda nt: -nt[1].span[0]):
        doc = doc[:t.span[0]] + f"\n\n{MARK}{n}\n\n" + doc[t.span[1]:]
    body = body_of(doc)
    body = body.split("\\bibliographystyle")[0]
    head, rest = body.split("\\begin{abstract}", 1)
    rest = rest.split("\\end{abstract}", 1)[1]
    body = rest
    body = re.sub(r"\\begin\{(itemize|enumerate|description)\}\[[^\]]*\]", r"\\begin{\1}", body)
    body = body.replace("\\begin{center}", "").replace("\\end{center}", "")
    bare = re.findall(r"(?<!Section~)(?<!Table~)(?<!Figure~)(?<!Appendix~)\\ref\{[^}]*\}", body)
    if bare:
        raise SystemExit(f"a bare \\ref the edition cannot name: {bare[:3]}; write Section~\\ref or Table~\\ref")
    md = pandoc("\\begin{document}" + body + "\\end{document}", tex_path.parent)

    md = re.sub(r"\{#([A-Za-z0-9_-]+):([A-Za-z0-9_:-]+)", lambda m: "{#" + m.group(1) + "-" + m.group(2).replace(":", "-"), md)

    def ref(m):
        label = m.group(2)
        if label in ref_ids:
            return f"[](#{ref_ids[label]})"
        if label.startswith(("sec:", "app:")):
            return f"[](#{label.replace(':', '-')})"
        raise SystemExit(f"a reference to {label!r}, which is not a section or a mapped table")
    # pandoc writes a reference as [number](#label), or as [\[label\]](#label) once its table became a marker
    md = re.sub(r"(Section|Table|Figure|Appendix)[ \u00a0]\[(?:\\.|[^\]\\])*\]\(#([^)]+)\)\{reference-type=\"ref\" reference=\"[^\"]+\"\}", ref, md)
    left = re.findall(r"reference-type=", md)
    if left:
        raise SystemExit(f"{len(left)} cross-reference(s) pandoc wrote in a form this script does not know")
    md = re.sub(r"\[@([A-Za-z0-9_:-]+) (?!;)([^\]@;]+)\]", r"[@\1, \2]", md)
    for n, t in enumerate(tbls):
        blocks = "\n\n".join(f"::: {{.exhibit #{x}}}\n:::" for x in owners[id(t)])
        if len(re.findall(rf"(?m)^{MARK}{n}$", md)) != 1:
            raise SystemExit(f"table marker {n} did not survive conversion once")
        md = re.sub(rf"(?m)^{MARK}{n}$", blocks, md)
    for _ in range(8):  # tight lists
        md = re.sub(r"(\n- [^\n]+)\n\n(?=- )", r"\1\n", md)
        md = re.sub(r"(\n\d\.  [^\n]+)\n\n(?=\d\.  )", r"\1\n", md)
    return md.strip() + "\n"


def insert_after(md: str, anchor: str, exhibit_ids: list[str]) -> str:
    """Place exhibits after the paragraph that ends with anchor (it must occur once)."""
    if md.count(anchor + "\n") != 1:
        raise SystemExit(f"insertion anchor not found once in the text: {anchor!r}")
    blocks = "".join(f"\n::: {{.exhibit #{x}}}\n:::\n" for x in exhibit_ids)
    return md.replace(anchor + "\n", anchor + "\n" + blocks, 1)


def front_matter(fields: dict, comment: str = "") -> str:
    """YAML front matter. Strings are written as JSON strings, which YAML reads as they are."""
    out = ["---"] + ([f"# {line}" for line in comment.splitlines()] if comment else [])
    for k, v in fields.items():
        if isinstance(v, str):
            out.append(f"{k}: {json.dumps(v, ensure_ascii=False)}")
        elif isinstance(v, dict):
            out.append(f"{k}:")
            out += [f"  {kk}: {json.dumps(vv, ensure_ascii=False)}" for kk, vv in v.items()]
        elif isinstance(v, list):
            out.append(f"{k}:")
            for item in v:
                first = True
                for kk, vv in item.items():
                    out.append(f"  {'- ' if first else '  '}{kk}: {json.dumps(vv, ensure_ascii=False)}")
                    first = False
    return "\n".join(out + ["---", ""]) + "\n"


def _normal(t: str) -> str:
    t = t.replace("---", "—").replace("--", "–")
    t = re.sub(r"[“”\"]|``|''", '"', t).replace("’", "'").replace("\u00a0", " ")
    t = re.sub(r"\$+([^$]*)\$+", lambda m: " " + re.sub(r"\\(text|mathrm)\{([^}]*)\}", r"\2", m.group(1))
               .replace("\\rightarrow", "→").replace("\\frac", "FRAC") + " ", t)
    t = re.sub(r"[{}]", " ", t)
    return re.sub(r"\s+", " ", t).strip()


def word_diff(tex: str, md: str) -> list[tuple[str, str, str]]:
    """Compare the running text of the .tex with the edition's paper.md, word by word, once markup is
    normalised on both sides. Tables (exhibits), the front matter and the abstract are left out; so is
    everything from the References heading on. Returns the differing spans; an empty list means the words match."""
    body = re.search(r"\\end\{abstract\}(.*?)(?:\\bibliographystyle|\\end\{document\})", tex, re.S).group(1)
    body = re.sub(r"(?m)^%.*$", "", body)
    body = re.sub(r"\\begin\{(table|longtable)\}.*?\\end\{\1\}", "", body, flags=re.S)
    body = CITE.sub("CITE", body)
    body = re.sub(r"(Section|Table|Figure|Appendix)~\\ref\{[^}]*\}", "REF", body)
    body = re.sub(r"\\label\{[^}]*\}", "", body)
    body = re.sub(r"\\(sub)*section\*?\{([^}]*)\}", r" \2 ", body)
    body = re.sub(r"\\(textbf|emph)\{([^}]*)\}", r"\2", body)
    body = re.sub(r"\\item\[([^\]]*)\]", r" \1 ", body)
    body = re.sub(r"\\begin\{(itemize|enumerate|description)\}\[[^\]]*\]", "", body)
    body = re.sub(r"\\(begin|end)\{[a-z]+\}", "", body)
    body = (body.replace("\\item", " ").replace("\\%", "%").replace("\\S", "§").replace("\\\\", " ")
            .replace("~", " ").replace("\\[", "$$").replace("\\]", "$$").replace("\\small", ""))
    text = md.split("\n---\n", 1)[1] if md.startswith("---") else md
    text = re.sub(r"::: \{\.exhibit #[A-Za-z0-9_-]+\}\n:::\n", "", text)
    text = re.split(r"(?m)^# References", text)[0]
    text = re.sub(r"\[@[^\]]*\]|@[A-Za-z0-9_]+", "CITE", text)
    text = re.sub(r"\[\]\(#[A-Za-z0-9_-]+\)", "REF", text)
    text = re.sub(r"(?m)^#+ (.*?)( \{[^}]*\})?$", r" \1 ", text)
    text = text.replace("\\*", "\x00")
    text = re.sub(r"\*\*([^*]+)\*\*|\*([^*]+)\*", lambda m: m.group(1) or m.group(2), text)
    text = text.replace("\x00", "*")
    text = re.sub(r"(?m)^(-|\d\.)\s+|^:\s+", "", text).replace("\\\n", " ")
    a, b = _normal(body).split(), _normal(text).split()
    sm = difflib.SequenceMatcher(None, a, b, autojunk=False)
    return [(op, " ".join(a[max(0, i1 - 4):i2 + 4]), " ".join(b[max(0, j1 - 4):j2 + 4]))
            for op, i1, i2, j1, j2 in sm.get_opcodes() if op != "equal"]
