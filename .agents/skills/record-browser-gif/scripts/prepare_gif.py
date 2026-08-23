#!/usr/bin/env python3
"""Verify, optionally re-encode, and copy a local GIF into a prepared artifact."""

from __future__ import annotations

import argparse
import json
import math
import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import NoReturn

DEFAULT_MAX_BYTES = 5 * 1024 * 1024
GIF_MAGIC_HEADERS = (b"GIF87a", b"GIF89a")


def fail(message: str) -> NoReturn:
    raise SystemExit(f"error: {message}")


def positive_int(value: str) -> int:
    try:
        parsed = int(value)
    except ValueError:
        fail(f"expected an integer, got {value!r}")
    if parsed <= 0:
        fail(f"expected a positive integer, got {value!r}")
    return parsed


def require_binary(name: str) -> str:
    path = shutil.which(name)
    if path is None:
        fail(f"required binary {name!r} is not available on PATH")
    return path


def run_json(command: list[str]) -> dict[str, object]:
    try:
        completed = subprocess.run(command, check=True, capture_output=True, text=True)
    except subprocess.CalledProcessError as error:
        detail = error.stderr.strip() or error.stdout.strip() or str(error)
        fail(detail)
    try:
        value = json.loads(completed.stdout)
    except json.JSONDecodeError as error:
        fail(f"media probe returned invalid JSON: {error}")
    if not isinstance(value, dict):
        fail("media probe returned a non-object JSON value")
    return value


def probe_stream(ffprobe: str, path: Path) -> dict[str, object]:
    result = run_json(
        [
            ffprobe,
            "-v",
            "error",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=width,height,nb_frames,duration,r_frame_rate",
            "-of",
            "json",
            str(path),
        ]
    )
    streams = result.get("streams")
    if not isinstance(streams, list) or len(streams) != 1 or not isinstance(streams[0], dict):
        fail(f"expected one video stream in {path}")
    return streams[0]


def stream_int(stream: dict[str, object], key: str, path: Path) -> int:
    try:
        value = int(stream[key])
    except (KeyError, TypeError, ValueError):
        fail(f"missing integer {key!r} in media probe for {path}")
    if value <= 0:
        fail(f"non-positive {key!r} in media probe for {path}")
    return value


def stream_float(stream: dict[str, object], key: str, path: Path) -> float:
    try:
        value = float(stream[key])
    except (KeyError, TypeError, ValueError):
        fail(f"missing numeric {key!r} in media probe for {path}")
    if not math.isfinite(value) or value <= 0:
        fail(f"non-positive {key!r} in media probe for {path}")
    return value


def assert_gif_header(path: Path) -> None:
    try:
        header = path.read_bytes()[:6]
    except OSError as error:
        fail(f"failed to read {path}: {error}")
    if header not in GIF_MAGIC_HEADERS:
        fail(f"input is not a GIF by magic header: {path}")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path, help="source .gif file")
    parser.add_argument("output", type=Path, help="prepared output .gif path")
    parser.add_argument("--fps", type=positive_int, default=10, help="encoded frames per second when re-encoding")
    parser.add_argument("--max-width", type=positive_int, default=1200, help="maximum output width")
    parser.add_argument("--colors", type=positive_int, default=128, help="palette colors, from 4 through 256")
    parser.add_argument("--max-bytes", type=positive_int, default=DEFAULT_MAX_BYTES, help="maximum output size")
    parser.add_argument("--force", action="store_true", help="replace an existing output file")
    parser.add_argument("--force-reencode", action="store_true", help="re-encode even if the source is already within limits")
    return parser


def needs_reencode(width: int, byte_size: int, args: argparse.Namespace) -> bool:
    return bool(args.force_reencode or width > args.max_width or byte_size > args.max_bytes)


def encode_gif(ffmpeg: str, source: Path, output: Path, args: argparse.Namespace) -> None:
    scale = f"scale='min({args.max_width},iw)':-2:flags=lanczos"
    palette = f"palettegen=max_colors={args.colors}:stats_mode=full"
    filters = (
        f"fps={args.fps},{scale},split[base][palette_input];"
        f"[palette_input]{palette}[palette];"
        "[base][palette]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle"
    )
    with tempfile.TemporaryDirectory(prefix="prepare-local-gif-") as temporary:
        temporary_output = Path(temporary) / "prepared.gif"
        command = [
            ffmpeg,
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            str(source),
            "-vf",
            filters,
            "-loop",
            "0",
            "-y",
            str(temporary_output),
        ]
        try:
            subprocess.run(command, check=True)
        except subprocess.CalledProcessError as error:
            fail(f"ffmpeg failed with exit code {error.returncode}")
        shutil.move(str(temporary_output), output)


def main() -> None:
    args = build_parser().parse_args()
    source = args.input.resolve()
    output = args.output.resolve()

    if not source.is_file():
        fail(f"input file does not exist: {source}")
    if source.suffix.lower() != ".gif":
        fail(f"input must end in .gif: {source}")
    if output.suffix.lower() != ".gif":
        fail(f"output must end in .gif: {output}")
    if source == output:
        fail("output path must be different from input path")
    if output.exists() and not args.force:
        fail(f"output already exists (pass --force to replace it): {output}")
    if not 4 <= args.colors <= 256:
        fail("--colors must be between 4 and 256")
    if args.fps > 30:
        fail("--fps must not exceed 30")

    assert_gif_header(source)
    ffmpeg = require_binary("ffmpeg")
    ffprobe = require_binary("ffprobe")

    source_stream = probe_stream(ffprobe, source)
    source_width = stream_int(source_stream, "width", source)
    source_height = stream_int(source_stream, "height", source)
    source_frames = stream_int(source_stream, "nb_frames", source)
    source_duration = stream_float(source_stream, "duration", source)
    source_bytes = source.stat().st_size

    output.parent.mkdir(parents=True, exist_ok=True)
    reencoded = needs_reencode(source_width, source_bytes, args)
    if reencoded:
        encode_gif(ffmpeg, source, output, args)
    else:
        shutil.copy2(source, output)

    assert_gif_header(output)
    output_stream = probe_stream(ffprobe, output)
    output_width = stream_int(output_stream, "width", output)
    output_height = stream_int(output_stream, "height", output)
    output_frames = stream_int(output_stream, "nb_frames", output)
    output_duration = stream_float(output_stream, "duration", output)
    output_bytes = output.stat().st_size

    if output_width > args.max_width:
        fail(f"expected width at most {args.max_width}, prepared {output_width}")
    if output_frames < 2:
        fail(f"expected an animated GIF, prepared {output_frames} frame")
    if output_bytes > args.max_bytes:
        fail(f"output is {output_bytes} bytes, above --max-bytes {args.max_bytes}")

    print(
        json.dumps(
            {
                "input": str(source),
                "output": str(output),
                "reencoded": reencoded,
                "sourceFrames": source_frames,
                "preparedFrames": output_frames,
                "sourceWidth": source_width,
                "sourceHeight": source_height,
                "preparedWidth": output_width,
                "preparedHeight": output_height,
                "sourceDurationSeconds": source_duration,
                "preparedDurationSeconds": output_duration,
                "sourceBytes": source_bytes,
                "preparedBytes": output_bytes,
                "fpsLimit": args.fps,
                "maxWidth": args.max_width,
                "maxBytes": args.max_bytes,
            },
            indent=2,
            sort_keys=True,
        )
    )


if __name__ == "__main__":
    main()
