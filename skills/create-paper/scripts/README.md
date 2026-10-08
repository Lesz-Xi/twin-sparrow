# Create Paper Figure SDK

## Install

From the skill directory:

```bash
python3 -m pip install -r requirements.txt
```

## Environment

Do not paste API keys into prompts, scripts, or logs. Export the key through the environment:

```bash
export OPENAI_API_KEY="..."
```

## Dry-run prompt review

Dry-run does not call the API and does not require `OPENAI_API_KEY`:

```bash
python3 scripts/generate_openai_figure.py \
  --prompt-file figure_brief.md \
  --output /path/to/paper/figures/generated/example.png \
  --dry-run
```

## Authorized generation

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

## Routing rule

Use OpenAI image generation for conceptual visuals only. Use TikZ, Mermaid, or Python for exact scientific diagrams, axes, causal graphs, equations, labels, and architecture blocks.
