# Privacy policy

*Swarm Extension. Last updated 2026-11-28.*

**Swarm Extension collects nothing, stores nothing about you, and sends nothing anywhere.**

## What the extension does with your data

- **Page content.** To rebuild a page, the extension reads that page's elements, text and layout inside your browser. This happens only on the tab where you click the icon or press the shortcut, and only at that moment. The content is used right away to decide where cursors go and is never copied, saved, or transmitted.
- **Settings.** Your chosen speed (1×, 2×, 3×) and whether Tour is on are saved with `chrome.storage.local`, which stays on your device. They contain nothing about you or the pages you visit.
- **Network.** The extension makes no network requests of any kind. It has no server, no analytics, no crash reporting, no accounts, and loads no remote code. You can check: the whole source is in this repository, and `extension/` contains no calls to `fetch`, `XMLHttpRequest`, `WebSocket` or similar.
- **Browsing history, cookies, passwords, form entries.** Never read, never stored.

## Permissions

| Permission | Used for |
|---|---|
| `activeTab` | Letting the extension run on the tab you clicked, once, and nowhere else. |
| `scripting` | Injecting the effect script into that tab. |
| `storage` | Saving the speed and Tour settings on your device. |
| `contextMenus` | The right-click menu on the toolbar icon. |

The extension does not request access to all websites.

## Cleanup

When you stop the effect, everything it added to the page (attributes, styles, overlay, listeners) is removed. Closing the tab ends it too.

## Third parties

None. No data is shared with or sold to anyone, because none is collected.

## Changes

If this policy ever changes, the change will be made in this file and listed in [CHANGELOG.md](CHANGELOG.md).

## Questions

Open an issue in this repository.
