#!/usr/bin/env python3
"""Assemble a single-file, offline edition page: inline fonts, stylesheet and script.

Adapted from groundwork's build-standalone.py (MIT, Chief's): fonts are embedded as data URIs
after their bytes are checked against the pinned manifest, so a changed font fails the build
instead of shipping silently. Stdlib only.
"""
from __future__ import annotations

import base64
import hashlib
import html
import json
import re
from pathlib import Path

TEMPLATES = Path(__file__).resolve().parent.parent / "templates"


def verified_fonts(fonts_dir: Path = TEMPLATES / "fonts") -> dict[str, bytes]:
    manifest = json.loads((fonts_dir / "manifest.json").read_text(encoding="utf-8"))
    out = {}
    for entry in manifest:
        raw = (fonts_dir / entry["file"]).read_bytes()
        digest = hashlib.sha256(raw).hexdigest()
        if digest != entry["sha256"] or len(raw) != entry["bytes"]:
            raise SystemExit(f"font {entry['file']} does not match its manifest (sha256 {digest[:12]}…)")
        if not (fonts_dir / entry["license"]).is_file():
            raise SystemExit(f"font licence missing: {entry['license']}")
        out[entry["file"]] = raw
    return out


def inline_css(css: str, fonts: dict[str, bytes]) -> str:
    def sub(m):
        name = m.group(1)
        if name not in fonts:
            raise SystemExit(f"stylesheet references an unknown font: {name}")
        return "url('data:font/woff2;base64," + base64.b64encode(fonts[name]).decode() + "')"
    css = re.sub(r"url\('fonts/([^']+)'\)", sub, css)
    if re.search(r"url\((?!'data:)", css):
        raise SystemExit("stylesheet still references an external url()")
    return css


def css_string(s: str) -> str:
    return '"' + str(s).replace("\\", "\\\\").replace('"', '\\"').replace("\n", " ") + '"'


def running_head(left: str, right: str) -> str:
    return ("@page{@top-left{content:%s;font:7.5pt/1 'Commit Mono',monospace;color:#536167}"
            "@top-right{content:%s;font:7.5pt/1 'Commit Mono',monospace;color:#536167}}"
            "@page :first{@top-left{content:none}@top-right{content:none}}") % (css_string(left), css_string(right))


def page(title: str, body: str, *, lang: str = "en", description: str = "", head_left: str = "", head_right: str = "") -> str:
    fonts = verified_fonts()
    css = inline_css((TEMPLATES / "edition.css").read_text(encoding="utf-8"), fonts)
    js = (TEMPLATES / "edition.js").read_text(encoding="utf-8")
    if "</script" in js.lower():
        raise SystemExit("edition.js must not contain a closing script tag")
    head_css = running_head(head_left, head_right) if (head_left or head_right) else ""
    desc = f'<meta name="description" content="{html.escape(description, quote=True)}">' if description else ""
    return (
        "<!doctype html>\n"
        f'<html lang="{html.escape(lang)}">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
        f"<title>{html.escape(title)}</title>\n{desc}\n"
        f"<style>{css}{head_css}</style>\n</head>\n<body>\n{body}\n"
        f"<script>{js}</script>\n</body>\n</html>\n"
    )
