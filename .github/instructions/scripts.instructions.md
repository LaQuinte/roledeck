---
name: Scripts Conventions
description:
  Conventions for the Node scripts of `scripts/` — type stripping, built-in
  modules only, command execution and state-changing scripts.
applyTo: "scripts/**"
---

# `scripts/` Conventions

`scripts/` holds the Node scripts run by the `package.json` scripts on the
developer host: `assemble.mts` compiles and merges each browser into `build/`,
`release.mts` releases a version, with the version numbers computed by
`version.mts`.

## Runtime

- Node runs the `.mts` files directly by type stripping, without compilation.
  `erasableSyntaxOnly` forbids syntax that is not only types: no `enum`, no
  `namespace`, no parameter properties (declare and assign class fields
  instead).
- Only Node built-in modules (`node:fs`, `node:child_process`, ...): no
  dependency.
- Resolve paths from `import.meta.url` (`resolvePath_`), never from the current
  directory.
- Run commands with `execFileSync` and an argument array, never with a shell
  string.

## Structure

- Export the logic worth testing as pure functions (`getNextVersion`), tested in
  `test/` (see [tests.instructions.md](./tests.instructions.md)).
- Run the command only under `if (import.meta.main)`, so that tests can import
  the module.
- On failure, print the messages of the error and of its causes, then set
  `process.exitCode = 1`. Do not let a stack trace reach the user.
- Clear generated output before writing it, so that a removed source leaves
  nothing behind (`assemble` clears `build/tsc`).

## State-Changing Scripts

`release.mts` commits, tags and builds:

- Check every precondition before the first change: clean working tree, valid
  and greater version, free tag, no existing package.
- Run `pnpm lint` and `pnpm test` before changing anything.
- Never push: print the command that publishes.
- When a step fails after a change, throw with `{ cause }` and print how to undo
  what was done.

## New Script

Add it to the `scripts` of `package.json` and document it in the How-to guides
of the README.
