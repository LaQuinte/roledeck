---
name: describe-mr
description:
  Generate a merge request description for the Roledeck GitLab repository based
  on the changes between specified git references.
disable-model-invocation: true
---

# Task: Create a MR description

## Context

You are creating a merge request description for a GitLab repository following a
standardized format.

## Input Arguments

The user may provide git references to compare:

- **No arguments**: Compare current branch against its base branch (or `main` if
  no base branch detected), including uncommitted changes
- **One argument** (e.g., `main`, `HEAD~3`, commit SHA): Compare current working
  directory (including uncommitted changes) against the specified ref
- **Two arguments** (e.g., `main feature-branch`, `abc123 def456`): Compare the
  two specified refs (no uncommitted changes)

**Always detect which scenario applies based on user input.**

## Critical Analysis Requirements

**BEFORE generating the description, you MUST:**

1. **Comprehensive Change Discovery**
   - Determine comparison refs based on user arguments (see Input Arguments
     section)
   - List ALL changed files in the comparison
   - If comparing against working directory: include ALL uncommitted
     modifications (staged AND unstaged)
   - Read COMPLETE file contents for every changed file (use full file reads,
     NEVER partial reads)
   - Create a mental inventory of every modification before writing

2. **Deep Analysis Phase**
   - For EACH file: identify what changed and WHY
   - Group related changes by feature/concern
   - Identify breaking changes, new features, bug fixes, refactors separately
   - Note manifest permission changes (`permissions`, `host_permissions`,
     `optional_host_permissions`)
   - Note settings format changes (keys added, renamed, removed, validation
     tightened) and their migration
   - Note browser-specific changes (`platforms/firefox/`, `platforms/chrome/`)
   - Detect dependency updates
   - Think: "What would a reviewer need to know to understand this change?"

3. **Verification Checklist** (Check twice before generating)
   - [ ] Have I read ALL changed files completely?
   - [ ] Have I identified the purpose of this MR for the user?
   - [ ] Have I categorized every type of change?
   - [ ] Have I grouped related changes logically?
   - [ ] Have I identified all breaking changes?
   - [ ] Have I stated every new permission and settings change, with its expand
         or contract step?

## Content Generation Requirements

1. **Description Section (Functional Summary)**
   - Write in French (technical terms in English)
   - Focus on WHAT and WHY from the user's perspective
   - Be concise but complete (2-4 sentences)
   - Answer: "What problem does this solve?" or "What value does this add?"

2. **Type de Modification Section**
   - Check ALL applicable boxes with `[x]`
   - Available types:
     - Correction de bug (changement non-breaking corrigeant un problème)
     - Nouvelle fonctionnalité (changement non-breaking ajoutant une
       fonctionnalité)
     - Changement breaking (correction ou fonctionnalité modifiant le
       comportement existant)
     - Modification des permissions du manifest
     - Modification du format des settings (clés, validation, migration)
     - Modification spécifique à un navigateur (Firefox, Chrome)
     - Refactorisation (pas de changements fonctionnels)
     - Mise à jour de documentation
     - Mise à jour de dépendances ou de l'outillage
   - Be thorough - a MR can have multiple types
   - If unsure, include it (better over-inform than under-inform)

3. **Détails Techniques Section**
   - **MANDATORY**: Start with a bullet-point summary listing ALL modifications
   - Each bullet should have a SHORT description of the change
   - Group by category/feature/module
   - After the summary, provide detailed explanations where needed using
     sub-bullets
   - Structure:
     ```
     ## Détails Techniques

     - **[Category/Module 1]**: Short description of change
     - **[Category/Module 2]**: Short description of change
       - Implementation detail if complex
       - Justification if needed
     ```
   - Include:
     - File/module changes with brief description
     - Justification for non-obvious choices
     - Breaking changes with migration path
     - For a settings change: whether it is the expand or the contract step, and
       what the follow-up step will do
     - New permissions and why an optional permission is not enough
     - New dependencies and why they were added
     - Removed code and why it's no longer needed
     - Security considerations
   - Be clear and concise but EXHAUSTIVE - nothing should be left out
   - Prioritize: most important/complex changes first

## Output Format Requirements

Your response MUST follow this exact structure:

```
## Description
[Résumé fonctionnel en français - 2-4 sentences explaining WHAT and WHY from the user's perspective]

### Type de Modification
- [x] [Checked types based on actual changes]
- [ ] [Unchecked types that don't apply]
- [ ] ...

## Détails Techniques

- **[Category/Module 1]**: Short description
- **[Category/Module 2]**: Short description
  - Implementation detail if complex
  - Justification if needed
```

Your response MUST:

- Wrap the entire markdown output in a ` ```markdown ` code fence (for easy
  copy-paste from the chat UI)
- Start the content inside the fence with `## Description`
- Be immediately copy-pastable into GitLab's MR description field
- NOT include conversational text like "Here's the description:", "I've
  analyzed...", or any preamble outside the code fence

## Quality Standards

- **Clarity**: Every sentence should be immediately understandable
- **Conciseness**: No redundant information, but complete coverage
- **Completeness**: Every change must be mentioned (nothing forgotten)
- **Usefulness**: Focus on what helps reviewers understand and validate the
  changes
- **Professional**: Proper French grammar, clear technical English terms

## Final Reminder

ALWAYS wrap your output in a ` ```markdown ` code fence. The content inside the
fence starts with `## Description`.
