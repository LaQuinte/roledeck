# Changelog

The changes of each version, most recent first, following
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Before a release,
rename _Unreleased_ to the version number and date.

## [Unreleased]

### Added

- `release/firefox/`, holding the last `.xpi` signed by Mozilla: Firefox
  installs the extension from the repository, without building it.
- More service icons to choose in `services`: SSM Parameter Store, CloudWatch
  Logs, IAM, SNS, EventBridge, ECS, ECR, EKS, KMS and VPC. Older versions refuse
  their names: add them to shared settings files once everyone has updated.
- The settings page shows the icon of each service next to its name, under
  **Fields**.
- **→** and **←** in the popup choose a service of the highlighted entry, named
  at the bottom of the popup.
- `services` setting: the service icons of the popup entries, up to 5 among 13,
  adding Cognito, SQS, CloudFormation, Aurora and RDS, API Gateway, Route 53,
  CloudFront, Step Functions and EC2. Older versions refuse the key: add it to
  shared settings files once everyone has updated.
- Tabs on the settings page: **JSON**, **Setup**, where the myapps link of the
  AWS tile fills `tenantId` and `awsAppId`, and **Import**, for an _AWS Extend
  Switch Roles_ configuration.
- The browser warns before closing the settings page with unsaved changes.
- Link to the GitHub repository at the top of the settings page and, in Chrome,
  to the Firefox download page.
- A [TODO.md](TODO.md) item on ADFS roles sharing a name across accounts.

### Changed

- Without `services` in the settings, the popup entries show S3, EC2 and Lambda,
  instead of Lambda, DynamoDB, S3 and Secrets Manager.
- When no entry contains the text typed in the popup filter, it finds entries
  from the first letters of the parts of their name or group, in order: `mapr`
  finds `machin-prod`.
- The checkboxes of **Preferences** save their change as soon as they are
  clicked, without **Save**.
- The README explains why signing in submits AWS forms instead of opening a
  single link.
- The version computation of the release script is in its own file,
  `scripts/version.mts`.
- The source of the background, the popup and the settings page is split into
  one folder each, one file per concern.
- **Save** and its messages moved to the top of the settings page, where they
  stay whatever the tab.

## [0.10.0] - 2026-12-29

### Changed

- The extension is now called **Roledeck**, with a new description. Packages are
  named `roledeck-*`.
- The Firefox extension ID is now `roledeck@laquinte`, so Firefox installs it as
  a new extension: copy your settings from the old one, then remove it.
- The tests and examples only use made-up accounts, roles and app IDs.
- The settings page, messages and documentation say _AWS tile_ instead of the
  name of one company's tile.

### Removed

- Ready-made settings files: teams share theirs outside this repository.

## [0.9.1] - 2026-12-29

### Added

- Filter in the popup, focused when it opens: type part of an entry name or
  group, then press Enter.
- Keyboard shortcuts in the popup, listed at its bottom: arrows to pick an
  entry, Ctrl+Enter (Cmd+Enter) for a new tab, Alt+1 to 4 (Option+1 to 4) for
  its services.
- The word _open_ next to the entries that already have a tab.
- Paul, a UX agent reviewing every change to the user interface and proposing
  improvements as mockups, and the UI/UX rules he enforces.
- [TODO.md](TODO.md) items on opening the extension to users outside the
  company.

### Changed

- New popup layout: the service icons only show on the highlighted or hovered
  entry, a line separates the entry colors, ADFS roles and apps are compact
  buttons, and the settings button moves to the top.
- `showSectionTitles` only applies to the ADFS and Apps titles: the popup no
  longer has an _AWS roles_ title.

### Fixed

- Popup errors are announced by screen readers.
- App names were hard to read in the dark theme on a light badge color, now a
  dot before the name.

### Removed

- References to another project in the coding agent instructions.

## [0.9.0] - 2026-12-29

### Added

- `copyAwsLogin` setting, with its checkbox under **Preferences**: when `false`,
  clicking an ADFS role button no longer copies `aws login`, and the clipboard
  is left as is. Defaults to `true`.
- Tooltip on the ADFS role buttons telling whether `aws login` is copied.
- [TODO.md](TODO.md), listing possible improvements.
- Coding agent instructions requiring every change to be recorded in this
  changelog.
- `release/chrome/`, written and committed by `pnpm release`: Chrome loads the
  extension from a clone of the repository, without building or unzipping.

### Changed

- Two entries can no longer share a `displayName`, even when one is disabled.
  Settings already saved with a duplicate keep working until the next **Save**,
  which requires renaming one.
- New gradient in the popup footer.
