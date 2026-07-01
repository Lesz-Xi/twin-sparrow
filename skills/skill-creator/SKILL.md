---
name: skill-creator
description: Create or update Agent Skills when a task pattern is repeated, portable, and benefits from an explicit activation contract, enforcement gate, workflow, references, or tool boundary. Use when Chief asks to create a skill, update a skill, promote a repeated workflow into a reusable skill, or design a new skill protocol.
---

# Skill Creator

Use this skill to turn recurring work into a reusable Agent Skill. A skill is not a note, preference, or one-off prompt. It is an operational contract: when to activate, what evidence to load, what procedure to follow, what outputs to produce, and where the boundaries are.

## Enforcement Gate

Create or update a skill only when at least one is true:

- Chief explicitly asks to create, update, or promote a skill.
- The workflow has repeated enough that a durable activation rule reduces future burden.
- The task requires a stable tool boundary, source boundary, output contract, or verification rule.
- Existing skills are insufficient and the missing invariant can be named clearly.

If the request is a one-off preference, note, style tweak, or local instruction, do not create a skill. Recommend a lighter home such as project docs, memory, a checklist, or a normal implementation change.

## Skill Design Procedure

1. Identify the recurring operation.
   - Name the task pattern, not the current instance.
   - State what future activation should recognize.
   - Separate user preference from operational invariant.

2. Check for an existing skill.
   - Reuse or update an existing skill when the new behavior belongs there.
   - Avoid overlapping skills with slightly different names.
   - If creating a new skill, explain why composition or documentation is not enough.

3. Define the activation contract.
   - Write a precise `description` frontmatter field.
   - Include positive triggers and non-triggers.
   - Mention required context, tools, and source boundaries.

4. Define the enforcement gate.
   - State when the skill must run.
   - State when it must refuse, ask, or downgrade to ordinary execution.
   - Make the gate testable from the user request and available evidence.

5. Write the workflow.
   - Keep steps operational and reusable.
   - Include verification or output expectations.
   - Resolve relative references against the skill directory.

6. Preserve safety and coherence.
   - Do not embed secrets.
   - Do not vendor large dependencies unless explicitly required.
   - Prefer references over prompt bulk when source material is long.

## File Shape

A normal skill lives at:

```text
skills/<skill-name>/SKILL.md
```

Use lowercase kebab-case names. Include YAML frontmatter:

```markdown
---
name: example-skill
description: Use when ...
---

# Example Skill

## Enforcement Gate

...
```

## Output Contract

When proposing a skill, provide:

- skill name
- activation description
- enforcement gate
- workflow summary
- files to create or update
- one clear verification step

When implementing a skill, create or edit the smallest necessary files, then verify that the skill is discoverable and does not duplicate an existing route.
