---
name: TypeScript Guidelines
description:
  Rules and conventions for all TypeScript code — naming, code style, types,
  errors, async patterns and linter suppression.
applyTo: "**/*.{ts,mts}"
---

# TypeScript Guidelines

The rules hold for the extension (classic scripts compiled by `tsc`), the
scripts and the tests (ES modules run by Node type stripping). oxlint enforces
part of them ([oxlint.config.mts](../../oxlint.config.mts)); oxfmt owns the
layout: never format by hand against it.

## Naming

- Follow the **S-I-D principle**: names are short, intuitive and descriptive, in
  English.
- No abbreviations (`event`, not `e`; `message`, not `msg`; `index`, not `i`),
  except `i`/`j` as loop counters. Units are not abbreviations: `timeoutMs`.
- **PascalCase** for types and classes, **camelCase** for variables and
  functions, **UPPER_SNAKE_CASE** for constant values (`MAX_SWITCH_ATTEMPTS_`).
- Singular names for single values, plural names for collections.
- Booleans read as a state: `isOpen`, `hasColor`, `enabled`. Name what the
  caller checks (`isDisabled`, not `!isEnabled`).
- Functions follow `prefix? + action + high context + low context?`
  (`getComputedEntry`, `composeSwitchRoleUrl_`). Actions:
  - `get` — return data, synchronously or not
  - `set` / `update` / `reset` / `remove` / `delete` — change state
  - `compose` — build new data from existing data (URLs, keys, text)
  - `create` — instantiate a new entity (DOM element, tab)
  - `find` — search data by criteria, `null` when absent
  - `handle` — react to an event or a message
  - predicates: `is`, `has`, `should`, `can`
- Names do not describe the implementation: `getConfig`, not `fetchConfig`.
- A declaration only used by its own file ends with `_` (`openEntry_`,
  `REGION_`): in a module, what is not exported; in a classic script, what other
  scripts do not use (see
  [extension.instructions.md](./extension.instructions.md)). Test files are
  exempt.
- Custom error classes end with `Error`.

## Code Style

- `async`/`await`, never `.then()`/`.catch()`.
- `for...of`, not `forEach`. Chaining `map`/`filter`/`flatMap` is fine when it
  reads better.
- One statement per line, and braces around every `if`/`else` body.
- Ternaries only for a simple value that fits on one line; otherwise `if`/`else`
  or early returns.
- At most 3 levels of nesting: prefer early returns and named helpers.
- No IIFE: named functions, and top-level `await` in modules.
- Register event listeners before the action that may trigger them.
- Comments say why, not what.

## Types

- `strict` and `noUncheckedIndexedAccess` are on: handle the `undefined` of
  indexed access instead of asserting it.
- `type` for data shapes and contracts (`Config`, `Platform`). `interface` only
  for class contracts, prefixed with `I`.
- No `any`: use `unknown` and narrow it. Annotate the `any` returned by
  WebExtension APIs with the expected type
  (`const step: ConsoleStep = await browser.runtime.sendMessage(...)`).
- No non-null assertion (`!`): check the value, or use a helper that throws
  (`getId`, `getElement`).
- No type assertion (`as Type`) unless unavoidable, with a comment saying why it
  is valid (`SERVICE_NAMES`). `as const` and `satisfies` are fine.
- Type guards and assertion functions for runtime checks (`isMatching`,
  `validateConfig`).
- `readonly` properties and arrays for data that is not mutated.
- String unions, not enums (enums are not erasable syntax either).
- Discriminated unions for values with variants (`Pending`), and exhaustive
  `switch` statements on them.
- Absent values:

  | Location                               | Type                     |
  | -------------------------------------- | ------------------------ |
  | Function arguments / object properties | `T \| null \| undefined` |
  | Return values                          | `T \| null`              |
  | No-value return                        | `void`                   |

  Third-party types (WebExtension, DOM) keep their `undefined`: convert at the
  boundary (`tab.url ?? null`).

## Errors

- Create an error class, extending `Error` and setting `name`, when callers can
  tell that failure apart from others (`InvalidVersionError` in
  `scripts/release.mts`). Otherwise throw `Error` with a message for the user.
- Preserve the original error when re-throwing:
  `throw new Error("...", { cause: error })`.
- In the extension, errors sent between scripts lose their class: read them with
  `getErrorMessage`.
- Document the error classes a public function throws with `@throws`.

## Async

- No floating promise. Fire-and-forget in a listener or at the top level of a
  classic script is explicit: `void handleAppLanding_(tabId, url)`.
- No async callback where a `void` return is expected (event listeners): wrap
  it, `() => { void save_(); }`.
- `Promise.all` when one failure aborts the batch, `Promise.allSettled` when
  every outcome matters, `Promise.withResolvers()` to resolve from outside.

## Language Features

- Targets: ES2024, Firefox 142, Chrome 148, Node 24. Use what they provide
  without polyfill: `URL.parse`, `Object.hasOwn`, `toSorted`, `Set`, `Map`,
  `??`, `?.`, logical assignment.
- `Set` for unique values, `Map` for dynamic keys.

## Modules (scripts and tests)

- Imports at the top, `node:` prefix for built-in modules, explicit `.mts`
  extension for local modules.
- `import type` for type-only imports (`verbatimModuleSyntax`).
- Named exports; default exports only for a module exporting a single entity.

## Linter Suppression

Suppress the narrowest scope, with the reason on the same line:

```typescript
// oxlint-disable-next-line typescript/no-explicit-any -- why the rule does not apply here
```

Never suppress a whole source file. For a pattern that a whole folder needs, add
an `overrides` entry in `oxlint.config.mts`, with a comment, as done for
`test/**`.
