# create-paper scripts

Plugin copies of this skill carry only `SKILL.md` and `references/`. Run these scripts by absolute path from the runnable home, `~/.twin-sparrow/agent/skills/create-paper/`. Every Python script uses the standard library only.

## The edition

The full reference is [html-edition.md](../references/html-edition.md).

| Script | What it does |
|---|---|
| `build_edition.py` | Builds a paper folder (`paper.md`, `exhibits/`, data, bibliography) into one offline page and `build-info.json`, or refuses with a message |
| `edition_filter.lua` | The pandoc filter the build runs: it marks sections, exhibits, notes and cross-references |
| `latex_master.py` | For a LaTeX master: regenerates `paper.md` and the table data from the `.tex`, and compares their words ([html-edition.md](../references/html-edition.md) §7) |
| `exhibits.py` | The exhibit grammar (SVG charts, tables, schematics), the readouts and the spec check |
| `layout.py` | The page: the top bar and its theme switch, the rail (the paper's details and the outline), the cover, the key findings, sections and margin notes |
| `assemble.py` | The single-file page: fonts checked against their pinned hashes, then inlined with the stylesheet and script |
| `check_edition.py` | The page checks (offline, fonts, structure, ids, exhibits, numbers, platform rules) |
| `qa_motion.mjs` | Behaviour checks in headless Chrome, with a JSON receipt |
| `print_pdf.mjs` | Prints the page to an A4 PDF with its print stylesheet |
| `shoot.mjs` | Screenshots for review (exhibits, or whole-page strips) |
| `cdp.mjs` | The headless-Chrome driver the three `.mjs` scripts share |

Tests, from the skill folder: `python3 -B -I -m unittest discover -s tests`. They run offline; the pipeline tests need pandoc.

## Figure helper: the OpenAI image SDK

Only for conceptual images, behind the consent and cost gate in [figures.md](../references/figures.md).

### Install

From the skill directory:

```bash
python3 -m pip install -r requirements.txt
```

### Environment

Do not paste API keys into prompts, scripts, or logs. Export the key through the environment:

```bash
export OPENAI_API_KEY="..."
```

### Dry-run prompt review

Dry-run does not call the API and does not require `OPENAI_API_KEY`:

```bash
python3 scripts/generate_openai_figure.py \
  --prompt-file figure_brief.md \
  --output /path/to/paper/figures/generated/example.png \
  --dry-run
```

### Authorized generation

Only run this after explicit current-run approval for paid image generation:

```bash
python3 scripts/generate_openai_figure.py \
  --prompt-file figure_brief.md \
  --output /path/to/paper/figures/generated/example.png \
  --model gpt-image-2 \
  --size 1536x1024 \
  --quality medium
```

If `gpt-image-2` is unavailable for the account, choose another GPT Image model supported by the account.

### Routing rule

Use OpenAI image generation for conceptual visuals only. Use TikZ, Mermaid, or Python for exact scientific diagrams, axes, causal graphs, equations, labels, and architecture blocks.
