# TODO: possible improvements

Ideas not yet implemented, the most useful first within each section. Remove an
item once done.

A new settings key must be released before it is added to shared settings files,
since older versions refuse unknown keys: see _Settings Compatibility_ in
[extension.instructions.md](.github/instructions/extension.instructions.md).

## Reliability

- [ ] **Handle expired sessions.** A switched role lasts one hour, but the halo
      and the click still lead to a tab whose session is dead. Remember when the
      role was switched, show the time left, and sign in again once expired.
- [ ] **Make failures visible.** A missing ADFS role or _Switch Role_ button is
      only logged in the browser console, and giving up after 3 attempts is
      silent. Show a banner in the page saying what to do by hand.
- [ ] **Same ADFS role name in several accounts** (optional, may never be done).
      An entry only holds the name of its ADFS role: with _Switch Role_, the
      extension picks the first role of that name on the AWS SAML page, possibly
      in the wrong account. An optional `adfsAccount` entry key would pick the
      right one, and the popup ADFS role buttons would have to tell them apart.

## Daily use

- [ ] **Configurable services:** the shortcuts are limited to Lambda, DynamoDB,
      S3 and Secrets Manager. Add CloudWatch Logs, Step Functions, SQS or API
      Gateway, chosen per entry to keep the rows short.
- [ ] **Production banner:** a settings key such as `"warning": true` showing a
      visible banner on the consoles of that entry.

## Settings and maintenance

- [ ] **Edit settings without JSON:** forms on the settings page to add, change
      or remove apps and AWS entries, next to the AWS tile link, or at least
      import and export of a settings file.
- [ ] **Clean up Firefox containers:** renaming or removing an entry leaves its
      old container.
- [ ] **Continuous integration:** run `pnpm lint`, `pnpm test` and
      `pnpm format:check`, which `pnpm release` does not check.
- [ ] **Test the _Switch Role_ content script**
      ([switchrole.ts](extension/content/switchrole.ts)), which depends on the
      AWS page.
- [ ] **Automatic updates in Firefox** with `update_url`, which needs a place to
      host the signed `.xpi`.

## Use outside the company

The first three items are enough for other Microsoft Entra ID users.

- [ ] **Get the employer's authorization** to publish, and add a license.
- [ ] **Publish a new repository, without the Git history:** past commits hold
      account IDs, role names and internal links.
- [ ] **Neutral wording:** say "SAML role" instead of "ADFS role". Keep reading
      the existing settings keys.
- [ ] **Other identity providers** (Okta, Google, ADFS…): replace `tenantId` and
      `awsAppId` with a sign-in URL, apps shortcuts included, while still
      reading old settings. Test with each provider.
