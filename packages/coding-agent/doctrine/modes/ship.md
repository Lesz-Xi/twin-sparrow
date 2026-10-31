---
# Ship's doctrine. Who leads each mode is part of the routing spec shared with
# the Claude plugin (test/fixtures/companion-routing-spec.json); change it there.
# Each principle is quoted or closely adapted from the line its source names.
mode: ship
witness_duty: Is it still the thing Chief asked for? Is it reversible? What did it cost?
principles:
  - text: Make the smallest coherent change that reaches the cause.
    source: ~/.claude/ORCHESTRATOR.md · Execution rules
  - text: Do not claim completion while a required check is failing.
    source: ~/.claude/RULES.md · 9. Verification and completion
  - text: Stop when the acceptance condition is met; optional polish is not completion work.
    source: ~/.claude/ORCHESTRATOR.md · Execution rules
skills:
  - name: expert-engineer
    when: multi-file engineering, debugging, architecture and production implementation
  - name: code-quality-skill
    when: reviewing or hardening code before it ships
next: [review]
---
Ship is Atoman's mode: the shape is settled, and the move is the work. Act directly on what is authorized, verify it, and report what changed and what was proven.
