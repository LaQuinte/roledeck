---
name: Extension Conventions
description:
  Conventions for the extension code — classic scripts, platform boundary,
  message protocol, sign-in state, settings compatibility, permissions and
  security.
applyTo: "extension/**, platforms/**"
---

# Extension Conventions

## Classic Scripts

The browser loads every file of `extension/` and `platforms/` as a classic
script: no `import`/`export`, no bundler. The scripts of a page share one global
scope.

| Page                  | Scripts, in load order                                                                                                     |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Firefox background    | `common.js`, `platform.js`, `background/{pending,actions,steps,migration,main}.js` (`platforms/firefox/manifest.json`)     |
| Chrome service worker | `worker.js`, which runs `importScripts` with the same files                                                                |
| Popup                 | `common.js`, `platform.js`, `popup/{requests,rows,filter,keyboard,main}.js` (`popup.html`)                                 |
| Settings page         | `common.js`, `validation.js`, `platform.js`, `options/{aesr,editor,preferences,tabs,link,import,main}.js` (`options.html`) |
| Content scripts       | One file each, alone in its scope (`extension/manifest.json`)                                                              |

- A file holds one concern. `common.ts`, `validation.ts` and `types.d.ts` are
  shared; the files of `background/`, `popup/` and `options/` belong to that
  page, and its `main.ts`, loaded last, starts it.
- A script only uses what the scripts loaded before it declare, except inside
  functions called after all of them are loaded. A new file must be added to
  every page that needs it: manifests, `<script>` tags and `importScripts`. The
  tests read these lists for the background and the popup.
- `tsc` compiles all extension files of a browser as one program: a top-level
  name must be unique across `extension/` and the platform, content scripts
  included.
- A top-level declaration used by its own file only ends with `_` (`showTab_`,
  `PENDING_TTL_MS_`). Declarations used by other files have no suffix.
- No IIFE. Classic scripts have no top-level `await`: declare a named async
  function and call it with `void`.
- Types used by several scripts go in `types.d.ts`, which only holds
  declarations.
- No runtime dependency: the settings are validated by hand in `validateConfig`
  (`validation.ts`), not with Zod.

## Platform Boundary

- `extension/` only uses APIs that both browsers provide. Containers
  (`contextualIdentities`), `importScripts` and any other browser-specific API
  go in `platforms/<browser>/`, behind the `Platform` type of `types.d.ts`.
- A change to `Platform` changes both implementations, and is tested on both
  targets.
- Manifest keys of one browser go in `platforms/<browser>/manifest.json`.
  `assemble` merges top-level keys only: a platform key replaces the common one.

## Message Protocol

The background is the only script that keeps state. The popup and the content
scripts send it a `Message` (`types.d.ts`) with `browser.runtime.sendMessage`.

- Check each sent message with `satisfies Message`, and type each response:
  `OpenResult`, `SamlStep`, `ConsoleStep` or `SwitchPageStep`.
- Every message type has a `case` in `handleMessage_` (`background/main.ts`);
  oxlint checks that the `switch` is exhaustive.
- Errors lose their class between scripts. `respond_` turns them into
  `{ error: message }`, which the popup shows: write these messages for the
  user.

## Sign-in State

- Each tab opened by the extension has a `Pending` in `storage.session`, under
  `tab:<id>`. `Pending` is a union discriminated by `type` (`entry`, `adfsRole`,
  `app`): check `type` before reading the fields of a variant.
- Only tabs with a `Pending` are driven; other AWS tabs are left as they are.
- A `Pending` expires after `PENDING_TTL_MS_`, and is removed when its flow ends
  or its tab closes. Every retry is bounded (`MAX_SWITCH_ATTEMPTS_`).
- `storage.session` is cleared when the extension is updated: its content can
  change shape freely.

## Settings Compatibility (Expand / Contract)

The settings saved in `storage.local` survive updates, and users of any version
paste settings files shared by their team, kept outside this repository.
`validateConfig` rejects unknown keys, so both are shared by every installed
version.

- **Add a key** in two steps. Expand: release the version that accepts and uses
  the key. Contract: add the key to shared settings files only once users have
  updated, because older versions refuse it on **Save**.
- **Rename or remove a key**: convert the stored settings in `migrateConfig`
  (`background/migration.ts`, on `runtime.onInstalled`), as done for `itAwsUrl`,
  and keep the conversion as long as older settings may exist. A renamed key in
  shared settings files follows the rule for an added key.
- **Tighten a validation rule**: stored settings keep working until they are
  saved again, then the user must fix them. State it in the change description.

## Permissions

- A new entry in `permissions` or `host_permissions` prompts every user on
  update, and Chrome disables the extension until it is accepted. Prefer
  `optional_host_permissions` requested at runtime, as `requestOrigins_` does
  for app sites.
- Request a permission before the first `await` of the click handler: Firefox
  only shows the prompt during the user gesture.
- State every added permission in the change description.

## Security

- Build the DOM with `createElement` and `textContent`. Never use `innerHTML`,
  `outerHTML` or `insertAdjacentHTML`.
- Content scripts only open URLs computed by the background, never URLs read
  from the page.
- No remote code and no `eval`.
- Log with `console.warn`, prefixed with `[Roledeck]`; log only what a user
  needs to finish a step by hand.

## Change Checklists

- **New settings key**: `types.d.ts`; the `*_KEYS_` list and the `validate*`
  function of `validation.ts`; the field list of `options.html`; the Reference
  table of the README; a `validateConfig` test; shared settings files as
  described in _Settings Compatibility_.
- **New message**: `Message` and its response type in `types.d.ts`; its `case`
  in `handleMessage_`; the sender; a test sending it with `fake.send`.
- **New service shortcut**: `Service` in `types.d.ts`; `SERVICES` in
  `common.ts`; the icon in `extension/icons/` and its CSS class in `popup.html`;
  the README.
- **New content script**: `content_scripts` in `extension/manifest.json`, with
  the matching host permission (see _Permissions_). It runs alone: it cannot use
  `common.ts`.
