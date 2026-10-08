# Figures — explanatory job, exactness and consent

1. Write a figure brief: owning claim/section, explanatory job, entities/relations, excluded interpretations, exact labels/units/data, caption thesis and representation.
2. Prefer TikZ/code/vector output for exact diagrams, graphs, axes, equations and labels. Inspect/gate source-controlled code before running it; code generation is not automatically safe execution.
3. Conceptual image-model visuals are optional, not scientific evidence or the default for mathematical content.
4. Require the user's explicit generation/cost approval for the current run before a paid API call. Broad approval to refactor/proceed is insufficient. No keys in prompts, source or logs; do not copy .env.local or a venv into a skill package.
5. Use the preserved helper `../scripts/generate_openai_figure.py` by absolute path. Its no-network dry-run prints/logs the prompt without reading the env file or importing the paid API client. Its normal path is not an executable consent gate; the operator/agent must actually satisfy the procedural gate.
6. Choose a currently supported model/account configuration when generation is authorized; a preserved helper default is not a live availability claim.
7. Save relative assets under the paper directory and log prompt/model/size/output/revision/limitations. A dry-run log is a prompt preview, not a generated-image receipt.
8. Inspect output. Wrong generated equations, axes, labels or citations must be corrected using exact vector/LaTeX content or omitted; never hide them in an aesthetic image.
9. Check each referenced file and caption. Existing source-paper figures require meaning/rights/reuse review; do not reuse them automatically.

Offline compatibility command:

```bash
python3 /absolute/path/to/create-paper/scripts/generate_openai_figure.py \
  --prompt 'Offline explanatory figure brief' \
  --output /temporary/paper/figures/generated/preview.png --dry-run
```

No API/figure-generation call is authorized by this document. An SDK dependency may be installed only when the actual authorized execution needs it.
