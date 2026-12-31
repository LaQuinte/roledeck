---
name: UI/UX Rules
description:
  UI and UX rules of the extension — popup, settings page, content injected in
  AWS pages, wording and accessibility.
applyTo:
  "extension/**/*.html, extension/popup/**, extension/options/**,
  extension/common.ts, extension/validation.ts, extension/content/**,
  extension/icons/**"
---

# UI/UX Rules

The extension saves clicks: every change keeps the frequent path short and
predictable. Existing screens may break a rule: that is no reason to copy them.

## Interaction

- Opening a console stays one click from the popup, without confirmation.
- Every mouse action has a keyboard equivalent, and the focus is always visible.
- Use native elements (`button`, `a`, `label`, `input`, `select`) before custom
  ones.
- Every action gives visible feedback: a result, an error, or the popup closing.
- Never change the user's data (clipboard, settings, open page) without saying
  so on the control; make side effects optional.
- Never lose what the user typed: a failed save keeps the editor content.

## Layout and Visual Design

- The popup fits the browser limit of 800 × 600 px and stays readable with many
  entries and long names.
- Colors come from the CSS variables of the page, defined for both the light and
  the dark theme. Only the brand header and footer are fixed colors.
- Entry and app colors come from `COLORS` (`common.ts`).
- Reuse the existing spacing, radius, font size and component before adding one.
- Icons are SVG masks in the current text color, as the service shortcuts.

## Accessibility (WCAG 2.2 AA)

- Contrast: 4.5:1 for text, 3:1 for icons, control borders and focus indicators.
- Pointer targets are at least 24 × 24 px.
- Color is never the only way to convey information.
- Icon-only controls have an `aria-label` and a `title`; form fields have a
  label.
- Errors and status messages are announced (`role="status"` or `role="alert"`).
- Animations respect `prefers-reduced-motion`.

## Wording

- The interface is in English, in sentence case.
- One term per concept: _entry_, _ADFS role_, _app_, _settings_.
- Buttons and links name their action. Errors say what happened and what to do.

## AWS Pages

- Do not restyle or move what AWS displays.
- What the extension adds is identified as coming from it, never hides an AWS
  control, and can be dismissed.

## Before Done

- Check Firefox and Chrome, light and dark themes, keyboard only.
- Check the empty, error and long content states.
- Keep the field list of `options.html` and the README in sync with the screens.

## References

- [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
- [10 usability heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/)
- [Chrome extension user interface](https://developer.chrome.com/docs/extensions/develop/ui)
- [Firefox user experience best practices](https://extensionworkshop.com/documentation/develop/user-experience-best-practices/)
