# Roledeck

**Your AWS roles, one flip away.** Firefox and Chrome extension that opens any
AWS console in **one click**, signed in with the right account, role and region.

_Roledeck is not affiliated with Amazon Web Services._

Without it, each console requires: open the AWS tile in myapps, pick the ADFS
role on the AWS SAML page, open _Switch Role_, fill the form, change region.
With it: click an entry in the toolbar popup.

Several AWS accounts/roles can be open side by side without signing each other
out: in Firefox each entry runs in its **own container**, in Chrome it relies on
[AWS multi-session support](https://docs.aws.amazon.com/awsconsolehelpdocs/latest/gsg/multisession.html).

## Tutorial: install and open your first console

This tutorial uses Firefox. For Chrome, see
[Install in Chrome](#install-in-chrome). Requires Firefox 142 or later, and
Node.js 24 or later with [Corepack](https://github.com/nodejs/corepack) (see
[Package the extension](#package-the-extension)).

1. Clone or download this repository.
2. From the repository root, run `corepack enable`, `pnpm install`, then
   `pnpm assemble`: it compiles the extension into `build/firefox/`.
3. In Firefox, open `about:debugging#/runtime/this-firefox`.
4. Click **Load Temporary Add-on…** and select `build/firefox/manifest.json`.
5. Click the extension icon in the toolbar, then **Settings**.
6. Replace the example with your own values (see
   [Configuration](#reference-configuration)) and click **Save**. If your team
   shares its settings, see [Use shared settings](#use-shared-settings).
7. Click the extension icon again and pick your entry.

A new tab opens in a container named after the entry, signs in, switches role
and lands on the console in the chosen region.

> A temporary add-on is removed when Firefox closes. Repeat steps 3–4 after each
> restart. The settings are kept. To keep it installed, see
> [Install in Firefox without building](#install-in-firefox-without-building).

## How-to guides

### Install in Firefox without building

[release/firefox/](release/firefox) holds the last Firefox version signed by
Mozilla: Node.js is not needed, and the extension stays installed when Firefox
closes. Requires Firefox 142 or later.

1. Clone this repository, or download the `.xpi` file of
   [release/firefox/](release/firefox).
2. Type `about:addons` in the address bar, click the gear icon > **Install
   Add-on From File…** and select the `.xpi`.
3. Click the extension icon, then **Settings**, paste your settings and click
   **Save**.

To update, run `git pull` or download the new `.xpi`, then repeat step 2: the
settings are kept.

### Install in Chrome

Requires Chrome 148 or later.

1. Build the extension as in steps 1–2 of the
   [tutorial](#tutorial-install-and-open-your-first-console): the Chrome version
   is in `build/chrome/`.
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load
   unpacked** and select `build/chrome`.
3. Turn on
   [multi-session support](https://docs.aws.amazon.com/awsconsolehelpdocs/latest/gsg/multisession.html)
   in the AWS console: account menu > **Turn on multi-session**.
4. Click the extension icon, then **Settings**, paste your settings and click
   **Save**.

Differences with Firefox:

- **Multi-session is required** to keep several entries signed in. Without it,
  all tabs share one AWS session, and clicking an entry always signs in a new
  tab.
- **AWS allows 5 sessions at a time** in one browser. Sign out of one when AWS
  asks.
- **The settings keys are shown in alphabetical order** once saved.

### Install in Chrome without building

[release/chrome/](release) holds the Chrome version of the last release: neither
Node.js nor a zip is needed. Requires Chrome 148 or later.

1. Clone this repository into a folder that stays in place.
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load
   unpacked** and select `release/chrome`.
3. Follow steps 3–4 of [Install in Chrome](#install-in-chrome).

To update, run `git pull`, then click **Reload** on the extension in
`chrome://extensions`.

### Package the extension

Requires Node.js 24 or later and [Corepack](https://github.com/nodejs/corepack),
which runs the pnpm version pinned in `packageManager` in
[package.json](package.json). Corepack ships with Node.js up to 24; on later
versions, install it with `npm install -g corepack`. From the repository root:

```sh
corepack enable
pnpm install
pnpm build
```

`pnpm build` first assembles `build/`, then writes both packages to `dist/`. To
build only one, use `pnpm build:firefox` or `pnpm build:chrome`.

| Browser | Package                                                            |
| ------- | ------------------------------------------------------------------ |
| Firefox | `roledeck-firefox-<version>.xpi`                                   |
| Chrome  | `roledeck-chrome-<version>.zip` (unzip it, then **Load unpacked**) |

An existing package is not overwritten. Files excluded from the packages are
listed under `webExt.ignoreFiles` in [package.json](package.json).

To distribute a new version, use
[Release a new version](#release-a-new-version): it bumps the version, tags it
and builds both packages.

### Release a new version

From the repository root, after `pnpm install` (see
[Package the extension](#package-the-extension)), with all your changes
committed:

```sh
pnpm release patch   # 0.3.1 → 0.3.2; also minor, major, or an explicit version such as 4.2.5
```

The command:

1. Stops if the working tree has changes or untracked files, if the version is
   not greater than the current one, if the browsers refuse its format (1 to 4
   numbers separated by dots, without suffix such as `-beta`), if its tag
   exists, or if its packages are already in `dist/`.
2. Runs `pnpm lint` and `pnpm test`. Nothing is changed if they fail.
3. Sets `version` in [extension/manifest.json](extension/manifest.json), copies
   the Chrome build to [release/chrome/](release), commits both as
   `Release <version>` and adds the annotated tag `<version>`.
4. Builds both packages from that commit into `dist/`, with
   `roledeck-<version>-sources.zip`: the tagged files without `release/`, for
   [signing](#option-a-signed-unlisted-any-firefox).

Nothing is pushed: run `git push --follow-tags` to publish the commit and the
tag, which also updates the extension for those who
[install it from their clone](#install-in-chrome-without-building). The Firefox
package is not signed: see [Option A](#option-a-signed-unlisted-any-firefox). If
the release fails after changing files, the command prints how to undo it.

### Install permanently without the marketplace

Release Firefox only installs extensions signed by Mozilla. Both options below
avoid publishing the extension on
[addons.mozilla.org](https://addons.mozilla.org) (AMO).

#### Option A: signed, unlisted (any Firefox)

Mozilla signs the file but does not list it: you keep and share the `.xpi`
yourself.

1. Sign in to AMO and generate API credentials on the
   [API keys page](https://addons.mozilla.org/developers/addon/api/key/).
2. [Release the version](#release-a-new-version), then right after, so that the
   signed package matches the tag, run from the repository root:

   ```sh
   WEB_EXT_API_KEY="<JWT issuer>" WEB_EXT_API_SECRET="<JWT secret>" pnpm sign --upload-source-code=dist/roledeck-<version>-sources.zip
   ```

   The signed `.xpi` is written to `dist/`. The extension is compiled from
   TypeScript, so Mozilla
   [requires its sources](https://extensionworkshop.com/documentation/publish/source-code-submission/):
   the release writes them to `roledeck-<version>-sources.zip`.

3. Replace the `.xpi` of [release/firefox/](release/firefox) with the signed
   one, renamed `roledeck-firefox-signed-<version>.xpi`. In `dist/`,
   `roledeck-firefox-<version>.xpi` is the unsigned package.
4. Commit `release/firefox/` and push.
5. [Install it in Firefox](#install-in-firefox-without-building).

AMO refuses to sign the same version twice: release a new version before signing
again. There is no automatic update: each user installs the new `.xpi`.

#### Option B: unsigned (Developer Edition, Nightly or ESR only)

Release and Beta Firefox refuse unsigned add-ons with _"This add-on could not be
installed because it has not been verified"_: use Option A instead.

1. [Package the extension](#package-the-extension).
2. Type `about:config` in the address bar and set
   `xpinstall.signatures.required` to `false`.
3. Type `about:addons` in the address bar, click the gear icon > **Install
   Add-on From File…** and select `dist/roledeck-firefox-<version>.xpi`.

### Use shared settings

Copy the whole content of the settings file shared by your team, paste it in
**Settings** in place of the existing text, and click **Save**.

### Import from AWS Extend Switch Roles

1. On myapps, on the AWS tile, click **…** > **Copy link**.
2. In Roledeck **Settings**, open the **Setup** tab and paste the link. Skip
   steps 1–2 if your settings already have it.
3. In the AWS Extend Switch Roles extension, click **Configure** and copy the
   whole configuration.
4. Open the **Import** tab and paste the configuration, or load it from a file.
5. Click **Import into editor**, read the warnings, check the JSON, then click
   **Save**.

The import replaces `entries`, and removes the top-level `switchRole` and
`selectAdfsRole`. The other settings are kept. See
[Imported profiles](#imported-profiles) for what each profile becomes.

### Get the tenant and app IDs

On [myapps.microsoft.com](https://myapps.microsoft.com), on a tile, click
**…** > **Copy link**. The link looks like
`https://launcher.myapps.microsoft.com/api/signin/<APP_ID>?tenantId=<TENANT_ID>`.

- `<TENANT_ID>` is the same for every tile: paste it as `tenantId`.
- `<APP_ID>` identifies the tile: paste the one of the AWS tile as `awsAppId`,
  the others as `appId` in `apps`.

For the AWS tile, pasting the whole link in the **Setup** tab of **Settings**
fills both `tenantId` and `awsAppId`.

### Add a shortcut to another myapps tile

Open **Settings**, add
`{ "name": "Datadog", "appId": "<APP_ID>", "color": "purple" }` to `apps`, click
**Save**. The popup lists it next to **Apps**, with a dot of that color:
clicking it opens the tile sign-in in a new regular Firefox tab, without going
through myapps.

### Open a specific page of an app

Add `"url"` to the app, e.g. a Datadog view, click **Save** and allow Firefox to
access that site. Clicking the app still signs in through myapps; once sign-in
lands on the app site, the extension opens that page.

The page must be on the site where sign-in lands (e.g. `app.datadoghq.eu` for
Datadog). If access to the site is refused, the app opens on its home page.
Links copied from Datadog may contain a fixed time range (`start`, `end`):
remove those parameters to get Datadog's default range.

### Hide an entry or app without deleting it

Add `"disabled": true` to the entry or app, click **Save**. It stays in the
settings but no longer appears in the popup. Remove the key or set it to `false`
to show it again.

### Change appearance and shortcut preferences

Open **Settings** and choose **System**, **Light**, or **Dark** under
**Preferences**. The choice applies immediately to the popup and settings page.

Use the checkboxes to enable or disable all existing MyApps shortcuts, show or
hide ADFS role shortcuts and section titles in the popup, and choose whether an
ADFS role button copies `aws login`: uncheck it to keep what is in your
clipboard. A mixed MyApps selection is shown as indeterminate; changing it
replaces each app's `disabled` value. A click on a checkbox updates the JSON and
saves that preference at once; your other edits of the JSON are only saved with
**Save**. Before the first **Save**, there is nothing to update yet: click it to
save the whole configuration. The JSON must be valid before the checkboxes can
be used.

### Add another account or role

Open **Settings**, add an object to `entries`, click **Save**. One entry = one
container = one popup button.

Set `group` (e.g. `"Prod"`) to list the entry under that heading in the popup.
Without groups, keep the entries of a same color together: a line separates each
color from the next. Set `region` once at the top level instead of repeating it
in each entry; an entry `region` still overrides it. `switchRole` and
`selectAdfsRole` work the same way (see
[Skip a sign-in step](#skip-a-sign-in-step)).

The popup also shows one button per distinct `adfsRole` found in the enabled
`entries`. Clicking one copies `aws login` (unless `copyAwsLogin` is `false`)
and opens the AWS tile in a regular Firefox tab, without switching to an
application role.

### Skip a sign-in step

If the ADFS role is already the role you need, add `"switchRole": false` to the
entry and click **Save**: the console opens with that role, without _Switch
Role_. Set `account` to the account of the ADFS role; `roleName` can be removed.

To pick the role on the AWS SAML page yourself, add `"selectAdfsRole": false`;
`adfsRole` can then be removed.

To apply either key to every entry, set it at the top level instead. An entry
setting the key overrides it, e.g. `"switchRole": true` on the only entry that
still switches role.

### Open an entry that is already open

The word **open** and a soft halo around the color of an entry in the popup mean
it already has a tab: in its container in Firefox, signed in to its account in
Chrome. Clicking the entry shows that tab instead of signing in again.

To open another tab for the same entry, e.g. Lambda and Step Functions side by
side, **Ctrl+click** it (**Cmd+click** or middle click also work). The new tab
goes through the full sign-in. Do the same when the shown tab says the session
has expired: AWS limits switched-role sessions to one hour.

### Open an AWS service directly

Point at an entry of the popup, or select it with the arrow keys, to show its
service icons: S3, EC2 and Lambda, unless you
[choose others](#choose-the-service-icons). Each one opens that service in the
entry region:

- If the entry has a console tab, the most recently used one is shown and sent
  to the service: its current page is replaced.
- Otherwise a new tab signs in and lands on the service.

**Ctrl+click** (**Cmd+click** or middle click) an icon to sign in a new tab
instead, e.g. when the session has expired. The entry region is shown when
hovering its name.

### Choose the service icons

Open **Settings**, add `services` to the JSON with up to 5 of the
[service names](#reference-configuration), in the order you want them, and click
**Save**:

```json
"services": ["lambda", "sqs", "stepfunctions", "rds", "ec2"]
```

Every entry shows the same icons.

### Open a console from the keyboard

1. Press **Alt+Shift+A** (**Option+Shift+A** on macOS) to open the popup.
2. Type part of the entry name or group, e.g. `prod`. Several words narrow the
   list: `prod my-app`. When nothing contains the text, the first letters of the
   parts of the name or group, in order, also work: `myapr` finds `my-app-prod`.
3. Press **Enter** to open the highlighted entry, or **→** to pick one of its
   services first: its name shows at the bottom of the popup. In the text you
   typed, **→** moves the cursor until it reaches the end.

| Key                                | Action                                                 |
| ---------------------------------- | ------------------------------------------------------ |
| **↓** / **↑**                      | Highlight the next or previous entry, ADFS role or app |
| **→** / **←**                      | Choose a service of the highlighted entry              |
| **Enter**                          | Open the highlighted entry or the chosen service       |
| **Ctrl+Enter** (**Cmd+Enter**)     | Open it in a new tab                                   |
| **Alt+1** to **5** (**Option+1**…) | Open its 1st to 5th service                            |
| **Tab**                            | Reach the service icons                                |

To change the shortcut opening the popup, in Firefox open `about:addons`, click
the gear icon > **Manage Extension Shortcuts**; in Chrome open
`chrome://extensions/shortcuts`.

### Check the code

From the repository root, after `pnpm install` (see
[Package the extension](#package-the-extension)):

```sh
pnpm lint          # assemble, web-ext lint (manifest, APIs, Mozilla rules), tsc on the scripts and tests, then oxlint
pnpm lint:fix      # apply the safe oxlint fixes
pnpm test          # assemble, then node --test: tests in test/
pnpm format        # format the files with oxfmt
pnpm format:check  # list the files that are not formatted
```

`assemble` runs `tsc` in strict mode once per browser, with the settings of
[tsconfig.json](tsconfig.json), and stops on any type error. The extension
sources are plain scripts without `import`/`export`, as the browser loads them;
shared types are in [extension/types.d.ts](extension/types.d.ts). Node runs the
scripts of [scripts/](scripts) and the tests directly, without compiling them.

oxlint runs type-aware rules, configured in
[oxlint.config.mts](oxlint.config.mts). oxfmt follows
[oxfmt.config.mts](oxfmt.config.mts) and [.editorconfig](.editorconfig). Neither
`pnpm lint` nor `pnpm release` checks the formatting: run `pnpm format` before
committing.

The tests load the built extension scripts in Node with a fake `browser` API,
and send the background the messages of the popup and the content scripts. They
cover the settings validation, the background logic, the Chrome tab tracking and
the region redirect, not the real AWS pages. They also check the version
computed by `pnpm release`. `web-ext lint` checks the Firefox build only.

The coding conventions are in [.github/instructions/](.github/instructions).

### Reload after changing the code

Run `pnpm assemble`, then click **Reload** on the extension in
`about:debugging#/runtime/this-firefox` or `chrome://extensions`. Do not edit
`build/`: it is overwritten.

### Debug a step that does not complete

Open the browser console of the tab (F12). Messages are prefixed with
`[Roledeck]`. If a step fails, finish it by hand: the extension does not block
manual actions.

## Reference: configuration

```json
{
	"tenantId": "<TENANT_ID>",
	"awsAppId": "<AWS_APP_ID>",
	"region": "eu-west-3",
	"apps": [
		{ "name": "Datadog", "appId": "<DATADOG_APP_ID>", "color": "purple" }
	],
	"entries": [
		{
			"group": "Dev",
			"displayName": "my-app-dev",
			"account": "123456789012",
			"roleName": "my-app-role",
			"color": "green",
			"adfsRole": "ADFS-MY_TEAM_DEV"
		}
	]
}
```

| Field                                    | Required                           | Description                                                                                                                                                                                                                                                                                                                                                                                                        |
| ---------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `tenantId`                               | yes                                | Tenant ID from any myapps link (see [Get the tenant and app IDs](#get-the-tenant-and-app-ids)).                                                                                                                                                                                                                                                                                                                    |
| `awsAppId`                               | yes                                | App ID of the AWS myapps tile.                                                                                                                                                                                                                                                                                                                                                                                     |
| `region`, `switchRole`, `selectAdfsRole` | no                                 | Defaults of the entries that do not set them, as in CSS. See the entry fields below.                                                                                                                                                                                                                                                                                                                               |
| `showAdfsRoles`                          | no                                 | `false` hides all ADFS role shortcut buttons without changing sign-in. Defaults to `true`.                                                                                                                                                                                                                                                                                                                         |
| `showSectionTitles`                      | no                                 | `false` hides the ADFS and Apps titles in the popup, and shows the full name of the ADFS roles. Defaults to `true`.                                                                                                                                                                                                                                                                                                |
| `copyAwsLogin`                           | no                                 | `false` leaves the clipboard untouched when an ADFS role button is clicked, instead of copying `aws login`. Defaults to `true`.                                                                                                                                                                                                                                                                                    |
| `services`                               | no                                 | Service icons of every entry, up to 5, in display order: `lambda`, `dynamodb`, `s3`, `secretsmanager`, `cognito`, `sqs`, `cloudformation`, `rds` (Aurora and RDS), `apigateway`, `route53`, `cloudfront`, `stepfunctions`, `ec2`, `ssm` (SSM Parameter Store), `cloudwatch` (CloudWatch Logs), `iam`, `sns`, `eventbridge`, `ecs`, `ecr`, `eks`, `kms`, `vpc`. `[]` hides them. Defaults to `s3`, `ec2`, `lambda`. |
| `apps`                                   | no                                 | Other myapps tiles shown as popup shortcuts. Each item has a `name` (popup label), an `appId`, and optionally a `url` (page opened once signed in, see [Open a specific page of an app](#open-a-specific-page-of-an-app)), a `color` (dot before the name, same values as for entries) and `disabled`.                                                                                                             |
| `entries`                                | yes                                | AWS consoles, one popup button each (and one container in Firefox). Fields below.                                                                                                                                                                                                                                                                                                                                  |
| `group`                                  | no                                 | Popup heading the entry is listed under, e.g. `Prod`. Entries without group are listed first.                                                                                                                                                                                                                                                                                                                      |
| `displayName`                            | yes                                | Name shown in the popup, on the AWS _Switch Role_ page, and used as container name in Firefox. Unique among entries, disabled ones included.                                                                                                                                                                                                                                                                       |
| `account`                                | yes                                | 12-digit AWS account ID to switch to. Without _Switch Role_, the account of the ADFS role.                                                                                                                                                                                                                                                                                                                         |
| `roleName`                               | unless `switchRole` is `false`     | Role to assume in that account.                                                                                                                                                                                                                                                                                                                                                                                    |
| `adfsRole`                               | unless `selectAdfsRole` is `false` | Role selected on the AWS SAML page (matched on the end of the role ARN). Each distinct value of the entries that select it also gets its own popup button.                                                                                                                                                                                                                                                         |
| `color`                                  | yes                                | `blue`, `turquoise`, `green`, `yellow`, `orange`, `red`, `pink` or `purple`. Color in the popup and of the Firefox container, also sent to AWS as the color of the switched role.                                                                                                                                                                                                                                  |
| `region`                                 | no                                 | Region opened once signed in, e.g. `eu-west-3`. Defaults to the top-level `region`, else the console region is kept.                                                                                                                                                                                                                                                                                               |
| `switchRole`                             | no                                 | `false` skips _Switch Role_: the console opens with the ADFS role. Defaults to the top-level `switchRole`, else `true`.                                                                                                                                                                                                                                                                                            |
| `selectAdfsRole`                         | no                                 | `false` leaves the role to pick by hand on the AWS SAML page. Defaults to the top-level `selectAdfsRole`, else `true`.                                                                                                                                                                                                                                                                                             |
| `disabled`                               | no                                 | `true` hides the entry (or app) from the popup but keeps it in the settings. An ADFS role button is hidden when all its entries are disabled.                                                                                                                                                                                                                                                                      |

**Save** rejects unknown keys and lists every error at once.

### Imported profiles

The [import](#import-from-aws-extend-switch-roles) turns each profile of an AWS
Extend Switch Roles configuration into an entry, except the base accounts: the
profiles named by a `source_profile`, without one of their own.

| Entry field      | Taken from                                                                                     |
| ---------------- | ---------------------------------------------------------------------------------------------- |
| `displayName`    | Profile name, numbered when already used                                                       |
| `account`        | `role_arn` or `aws_account_id`                                                                 |
| `roleName`       | `role_arn` or `role_name`, else the `target_role_name` of the base account                     |
| `group`          | `source_profile`                                                                               |
| `adfsRole`       | `role_name` or `role_arn` of the base account                                                  |
| `selectAdfsRole` | `false` without `adfsRole`                                                                     |
| `region`         | `region`, else the `target_region` of the base account                                         |
| `color`          | Color of closest hue to the hexadecimal `color`, `blue` for grays or without a six-digit value |

A profile without a 12-digit account ID (e.g. an account alias) or without role
name is skipped, and `image` is ignored.

Settings saved by older versions with a single `itAwsUrl` are converted to
`tenantId` and `awsAppId`, and a top-level `defaultRegion` is renamed `region`,
when the extension is updated or reloaded.

## Explanation: how it works

The extension drives the usual manual flow for you, in a tab it opened itself.

1. **Popup** ([extension/popup/](extension/popup)): you pick an entry or an ADFS
   role, with the mouse or the keyboard.
2. **Background** ([extension/background/](extension/background)): if the entry
   already has a tab and you did not Ctrl+click, it shows that tab and stops
   here. Otherwise it opens a tab (in the container `displayName` in Firefox,
   created if missing), remembers _"this tab must open this entry"_, then loads
   the AWS myapps link built from `tenantId` and `awsAppId`.
3. **SAML page** ([extension/content/saml.ts](extension/content/saml.ts)): after
   ADFS sign-in, AWS lists the available roles. The script selects the
   configured ADFS role and clicks **Sign in**. When the entry skips _Switch
   Role_, the ADFS role is the final one: the script only selects it in the
   entry `account`. When the entry does not select an ADFS role, the page is
   left to you.
4. **Console** ([extension/content/console.ts](extension/content/console.ts)):
   the console loads, the script redirects to the _Switch Role_ page with
   `account`, `roleName`, `displayName` and `color` prefilled. When the entry
   skips _Switch Role_, the flow goes on at step 6.
5. **Switch Role page**
   ([extension/content/switchrole.ts](extension/content/switchrole.ts)): the
   script waits for the form and clicks **Switch Role**.
6. **Console again**
   ([extension/content/console.ts](extension/content/console.ts)): if a service
   icon was clicked, the script redirects to that service; else, if the entry
   has a region (its own `region` or the top-level one), to that region. Done.

**Why forms, and not a single link.** With this federation (myapps to AWS
through IAM SAML), no URL can carry the whole sign-in, so for now the extension
has to submit the forms:

- AWS documents no URL parameter to pick the role on the SAML page, and shows
  that page as soon as you have several roles.
- The _Switch Role_ URL prefills the form, but AWS still waits for the button.
- Passing that URL as `RelayState` in the myapps link, to go straight to _Switch
  Role_, does not work.

[IAM Identity Center](https://docs.aws.amazon.com/singlesignon/latest/userguide/createshortcutlink.html)
has direct links to an account and role, but it is another way to federate. The
extension could also open the session itself through AWS STS; it does not,
because it would then handle your AWS credentials.

Key points:

- **Entries inherit settings, as in CSS.** `region`, `switchRole` and
  `selectAdfsRole` set at the top level apply to every entry that does not set
  them. The background resolves them when it opens the tab, and keeps the result
  with the pending entry: changing the settings during a sign-in does not affect
  it.
- **Only tabs opened by the extension are touched.** Content scripts ask the
  background if the current tab has a pending entry; other AWS tabs are ignored.
- **The pending state is short-lived.** It is kept in session storage, expires
  after 10 minutes, and is cleared when the flow ends or the tab is closed.
- **No loop.** The redirect to _Switch Role_ is tried at most 3 times.
- **Containers isolate cookies (Firefox).** Each container has its own AWS
  session, so entries do not interfere with each other.
- **Containers do not exist in private windows.** From a private window, an AWS
  entry opens in a normal window, opened if there is none. ADFS role buttons and
  apps stay in the private window.
- **Chrome recognizes its tabs by account.** It remembers which entry opened
  each tab, and reuses the tab only while the console host starts with the
  account ID of that entry (multi-session support).
- **Browser-specific code is apart.** [extension/](extension) holds the common
  code and manifest. Each folder of [platforms/](platforms) adds the manifest
  keys of its browser and a `platform.ts` implementing the `Platform` type:
  containers for [Firefox](platforms/firefox/platform.ts), tab tracking for
  [Chrome](platforms/chrome/platform.ts), which also needs a
  [service worker](platforms/chrome/worker.ts).
  [scripts/assemble.mts](scripts/assemble.mts) compiles and merges them into
  `build/<browser>/`.
- **ADFS role buttons use the regular browser profile.** They stop at the ADFS
  console and do not assume an application role.
- **Site access is asked only for app pages.** The extension needs to see the
  address of a tab to open an app `url` once signed in. The browser asks for
  each site on **Save**; only those sites are granted.
- **Settings stay local.** The configuration is stored in the browser
  (`storage.local`) and validated on save
  ([extension/validation.ts](extension/validation.ts)).
