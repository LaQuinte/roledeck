---
name: README Documentation
description:
  Rules for the README, the user documentation of the extension, organized with
  the Diátaxis framework — tutorial, how-to guides, reference and explanation.
applyTo: "README.md"
---

# README Documentation

The README is the only user documentation. It follows
[Diátaxis](https://diataxis.fr/): each top-level section has one purpose, and
content that serves another purpose moves to the matching section, with a link.

| Section                            | Purpose                                 | Style                                           |
| ---------------------------------- | --------------------------------------- | ----------------------------------------------- |
| `## Tutorial: ...`                 | Learn by doing, from clone to first use | Second person, numbered steps, expected outcome |
| `## How-to guides`, one `###` each | Accomplish one task                     | Imperative, shortest path, no rationale         |
| `## Reference: configuration`      | Look up every settings key              | Third person, present tense, tables, complete   |
| `## Explanation: how it works`     | Understand the design                   | Discursive: why, trade-offs, internal machinery |

## Rules

- Do not mix purposes: no rationale in a how-to, no settings details in the
  explanation. Link instead.
- Title how-to guides with the task, in the imperative ("Release a new
  version").
- Keep the Reference table in sync with `types.d.ts`, `validateConfig` and the
  field list of `options.html`.
- Link source files with relative paths
  (`[extension/background.ts](extension/background.ts)`).
- Short examples only (a few lines), except in the tutorial.
- No version history: no "since 0.4", no "changed from".
- oxfmt wraps the prose at 80 columns: run `pnpm format` after editing.
