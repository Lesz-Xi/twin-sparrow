#!/usr/bin/env python3
"""Generate original paper figures with the OpenAI Image API.

This wrapper is intentionally conservative:
- It reads OPENAI_API_KEY from the environment through the OpenAI SDK.
- It supports --dry-run so prompts can be reviewed before paid generation.
- It wraps the user figure brief in a research-paper anti-slop prompt doctrine.
- It records model, size, output path, and prompt in a local figure log.
"""

from __future__ import annotations

import argparse
import base64
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Final

ANTI_SLOP_DOCTRINE: Final[str] = """
Create an original figure for a serious research paper.

Non-negotiable visual doctrine:
- Argument-first, not decorative.
- Minimal, publication-quality, white or near-white background.
- Clear mechanism, relations, directionality, and hierarchy.
- No stock AI clichés: no glowing brains, robot hands, neon circuits, cyberpunk clutter, random particles, lens flares, or vague futuristic imagery.
- No invented equations, fake citations, fake UI, fake axis numbers, or fake author names.
- Avoid text inside the image unless explicitly requested. If labels are needed, use short simple labels only; exact labels will be added in LaTeX/TikZ/caption.
- Preserve conceptual fidelity over visual drama.
- Prefer clean diagrammatic composition, restrained color, high whitespace, and legible structure.
""".strip()


def read_prompt(args: argparse.Namespace) -> str:
    if args.prompt_file:
        return Path(args.prompt_file).read_text(encoding="utf-8").strip()
    if args.prompt:
        return args.prompt.strip()
    raise SystemExit("Provide --prompt or --prompt-file.")


def build_prompt(brief: str) -> str:
    return f"{ANTI_SLOP_DOCTRINE}\n\nFigure brief:\n{brief.strip()}"


def load_env_file(env_file: Path) -> bool:
    """Load simple KEY=VALUE lines from an env file without printing secrets."""
    if not env_file.exists():
        return False

    for raw_line in env_file.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value
    return True


def append_log(log_path: Path, *, output: Path, model: str, size: str, quality: str, prompt: str, dry_run: bool) -> None:
    log_path.parent.mkdir(parents=True, exist_ok=True)
    timestamp = datetime.now(timezone.utc).isoformat()
    entry = f"""
## {output.name}

- Generated: {timestamp}
- Dry run: {dry_run}
- Model: `{model}`
- Size: `{size}`
- Quality: `{quality}`
- Output path: `{output}`

### Prompt

```txt
{prompt}
```
""".lstrip()
    if log_path.exists():
        existing = log_path.read_text(encoding="utf-8")
        log_path.write_text(existing.rstrip() + "\n\n" + entry, encoding="utf-8")
    else:
        log_path.write_text("# Generated OpenAI Figure Log\n\n" + entry, encoding="utf-8")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Generate a paper figure with the OpenAI Image API.")
    parser.add_argument("--prompt", help="Raw figure brief. Prefer --prompt-file for long briefs.")
    parser.add_argument("--prompt-file", help="Path to a figure brief file.")
    parser.add_argument("--output", required=True, help="Output image path, usually figures/generated/name.png.")
    parser.add_argument("--log", help="Figure log path. Defaults to <output-dir>/figure_log.md.")
    parser.add_argument("--model", default="gpt-image-2", help="Image model. Default: gpt-image-2.")
    parser.add_argument("--size", default="1536x1024", help="Output size. Default: 1536x1024.")
    parser.add_argument("--quality", default="medium", help="Output quality. Default: medium.")
    parser.add_argument("--output-format", default="png", choices=("png", "jpeg", "webp"), help="Image format.")
    parser.add_argument("--env-file", default=".env.local", help="Optional env file to load before generation. Default: .env.local.")
    parser.add_argument("--dry-run", action="store_true", help="Print and log prompt without calling the API.")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    brief = read_prompt(args)
    prompt = build_prompt(brief)
    output = Path(args.output)
    log_path = Path(args.log) if args.log else output.parent / "figure_log.md"

    if args.dry_run:
        print(prompt)
        append_log(log_path, output=output, model=args.model, size=args.size, quality=args.quality, prompt=prompt, dry_run=True)
        return

    env_file = Path(args.env_file)
    if not env_file.is_absolute():
        env_file = Path.cwd() / env_file
    load_env_file(env_file)

    if not os.environ.get("OPENAI_API_KEY"):
        raise SystemExit("OPENAI_API_KEY is not set. Refusing to call the OpenAI Image API.")

    try:
        from openai import OpenAI
    except ImportError as exc:  # pragma: no cover - runtime dependency check
        raise SystemExit(
            "The OpenAI Python SDK is not installed. Install with: python3 -m pip install openai"
        ) from exc

    output.parent.mkdir(parents=True, exist_ok=True)
    client = OpenAI()
    result = client.images.generate(
        model=args.model,
        prompt=prompt,
        size=args.size,
        quality=args.quality,
        output_format=args.output_format,
    )
    image_base64 = result.data[0].b64_json
    if not image_base64:
        raise SystemExit("OpenAI Image API returned no base64 image data.")
    output.write_bytes(base64.b64decode(image_base64))
    append_log(log_path, output=output, model=args.model, size=args.size, quality=args.quality, prompt=prompt, dry_run=False)
    print(str(output))


if __name__ == "__main__":
    main()
