# Figures: exhibits first, generated images only by consent

*v2.0, 2026-10-28. In v1 a figure was any image attached to a .tex file. Now a figure that shows data, a method or a structure is an **exhibit** ([exhibit-doctrine.md](exhibit-doctrine.md)). This file covers what is left: exact figures on the LaTeX path, and conceptual images from an image model.*

## 1. Which route

| The figure shows… | Route |
|---|---|
| Data: sizes, change, parts, counts, comparisons | An exhibit: a spec and a CSV, drawn by the build |
| A method, a sequence or a structure | A schematic exhibit (`flow`) in the HTML edition; TikZ on the LaTeX path |
| Exact mathematics, axes, causal graphs or architecture on the LaTeX path | TikZ, pgfplots or code that writes vector output |
| A conceptual picture or metaphor that carries no data | An image model, only through §2, and only with the status `illustrative` |

Images of data are never generated, and a generated image is never evidence.

## 2. The consent and cost gate for generated images

1. **Write a figure brief** ([openai_figure_prompt_doctrine.md](openai_figure_prompt_doctrine.md)): the claim or section it serves, its explanatory job, the entities and relations, what is excluded, exact labels, the caption thesis and the representation.
2. **Get the user's explicit approval for generation and its cost in the current run** before any paid call. A broad "proceed" or approval to refactor is not consent. No keys in prompts, code or logs; never copy `.env.local` or a virtual environment into the skill.
3. **Run the preserved helper by absolute path** (`scripts/generate_openai_figure.py`). Its `--dry-run` prints and logs the prompt without reading the environment file or importing the paid client. Its normal path is not a consent check: the gate in step 2 must actually be met.
4. **Choose a model the account currently supports.** The helper's default is not a claim that the model is available.
5. **Save the asset under the paper's folder** and log the prompt, model, size, output, revisions and limitations. A dry-run log is a preview, not a receipt.
6. **Look at the output.** A wrong equation, axis, label or citation is corrected with exact vector or LaTeX content, or the image is dropped. It is never hidden in an aesthetic image.
7. **Existing figures from source papers** need a check of meaning, rights and reuse. They are not reused by default.

Offline check of the helper:

```bash
python3 ~/.twin-sparrow/agent/skills/create-paper/scripts/generate_openai_figure.py \
  --prompt 'Offline explanatory figure brief' \
  --output /temporary/paper/figures/generated/preview.png --dry-run
```

This document authorises no API or generation call. Install an SDK only when an authorised run needs it.
