---
name: Tests Conventions
description:
  Conventions for the `node:test` tests of `test/` — testing the built scripts
  in a VM with a fake browser API, assertions and determinism.
applyTo: "test/**"
---

# `test/` Conventions

## Framework

- `node:test` and `node:assert/strict`; no test dependency.
- One `test()` per behavior, titled with a sentence describing it
  (`"opening an entry in a new tab signs in again even when a tab is open"`).
- Arrange, act, then assert, with a blank line before the assertions when the
  test is longer than a few lines.
- `any` and `!` are allowed in tests (`overrides` in `oxlint.config.mts`).

## Testing the Extension

- Tests run against the built scripts: `pnpm test` assembles first. `load()`
  runs files of `build/<target>/` in one VM context, as the browser does.
  `background.js` and `popup.js` stand for all the scripts of the background and
  of the popup, read from the manifest, `worker.js` or `popup.html`.
- `fakeBrowser()` implements the part of the WebExtension API the code uses, and
  records the tab and window calls in `calls`. Extend it when the code uses a
  new API.
- Drive the background through its public API, the message protocol:
  `fake.send(message, tabId)`, `fake.loaded(tabId, url)`, `fake.install()`. Call
  functions directly only for pure functions: those of `common.js`
  (`getAdfsRoles`), `validation.js` (`validateConfig`) and `options/aesr.js`.
- Objects created in the VM fail `deepEqual` on their prototype: copy them
  (`{ ...object }`, `[...array]`) before comparing.
- Listeners that start work with `void` are awaited with `flush()`; never wait
  with a timer.
- `test/settings.fixture.json` is the reference fixture: tests rely on its first
  entry, its `-sandbox-` entry and its apps. It only holds made-up values: never
  paste real account IDs, role names or links.
- The real AWS, myapps and browser pages are not tested; neither are the popup
  and settings page DOM.

## Assertions

- Compare whole values (`deepEqual` on `calls`, on the session) rather than
  picking single fields.
- Assert the error class when the error is meant to be told apart
  (`assert.throws(..., InvalidVersionError)`), never its message.
- Exception: the messages of `validateConfig` and of `{ error }` responses are
  what the user reads. Asserting them is asserting the behavior.

## Determinism

- No network, no real browser, no dependency on the current time beyond the
  `Pending` expiry.
- Each test builds its own fake browser: tests run in any order.
