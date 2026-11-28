# Chrome Web Store listing

Ready to paste into the [Developer Dashboard](https://chrome.google.com/webstore/devconsole). Steps are in [`docs/PUBLISHING.md`](../docs/PUBLISHING.md).

## Basics

| Field | Value |
|---|---|
| Name | Swarm Extension |
| Summary (132 characters at most) | Wipe any page to blank and watch a swarm of multiplayer cursors rebuild it live, block by block. No on-page panel. |
| Category | Entertainment |
| Language | English |
| Homepage | https://github.com/haithamexe/swarm-extension |
| Support | https://github.com/haithamexe/swarm-extension/issues |
| Privacy policy | https://github.com/haithamexe/swarm-extension/blob/main/PRIVACY.md |
| Visibility | Public (or Unlisted) |

The summary is the same text as `description` in `extension/manifest.json`. Keep them identical.

## Detailed description

> Click the icon on any website and the page fades to nothing. Then a swarm of colourful multiplayer cursors gathers around the site's logo and rebuilds the page, live, the way a design team would in a design tool.
>
> What you will see:
> • Boxes dragged out with a crosshair and a live size badge, then filled in
> • Skeleton loaders that shimmer in cards and lists before their content arrives
> • Headlines and paragraphs typed out with a blinking caret, in the page's own font
> • Cards, nav links and list rows Option-dragged into place with the red spacing number, then retyped
> • 17 to 21 cursors, each in its own vivid colour with a name tag
>
> When it is done, the page looks exactly like it did before, and the cursors flock to your mouse.
>
> NO ON-PAGE PANEL
> Nothing but the page and the cursors is drawn. The controls are on the keyboard and in the toolbar icon's right-click menu.
>
> HOW TO USE
> • Click the toolbar icon, or press Alt+Shift+S, on any page
> • Scroll and the swarm follows you, calling in more cursors the faster you go
> • T turns Tour on (auto-scroll at the swarm's pace). Great for screen recordings
> • 1, 2 and 3 set the speed. R replays. G fades back to the real page
> • Esc, or a click on the icon, stops it at any time
> • The badge on the icon shows the speed, a ✓ when the page is done
>
> PRIVACY
> Nothing is collected, stored or sent anywhere. The extension makes no network requests. It runs only on the tab you click, at the moment you click, and everything happens inside your browser. Stopping it removes everything it added to the page.
>
> OPEN SOURCE
> Free and MIT licensed: https://github.com/haithamexe/swarm-extension
>
> CREDITS
> Inspired by "Swarm" by Joel Califa (califa.github.io/swarm-site) and the Swarm Rebuild extension. This is an independent project, not affiliated with either, written from scratch.

## Privacy tab

**Single purpose**

> Rebuilds the current page with an animated swarm of multiplayer cursors when the user clicks the toolbar icon.

**Permission justifications**

| Permission | Justification |
|---|---|
| `activeTab` | Lets the extension act on the one tab the user clicked, at the moment they click. This is the only way the extension touches a page. |
| `scripting` | Injects the effect script into that tab after the user clicks the icon or uses the shortcut, and passes commands (stop, replay) to it. |
| `storage` | Saves the user's speed (1x, 2x, 3x) and Tour setting locally on their device. |
| `contextMenus` | Adds the right-click menu on the toolbar icon (speed, tour, replay, go live, stop), which replaces an on-page control panel. |

**Remote code:** No. All code is in the package. No remote scripts, no `eval`.

**Data usage:** the extension does not collect any of the listed data types (personally identifiable information, health, financial, authentication, personal communications, location, web history, user activity, website content). Tick all three certifications:

- I do not sell or transfer user data to third parties, outside of the approved use cases.
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

Note for the "website content" question: the extension reads the page's elements and text locally to place the cursors. It does not collect, store or transmit them, so the answer remains "no".

## Notes for the reviewer (optional field)

> Open any normal web page (for example https://en.wikipedia.org), click the extension's toolbar icon (or press Alt+Shift+S). The page fades, and cursors rebuild it. Press Esc or click the icon again to stop. Right-click the icon for speed, tour, replay, go live and stop. There are no accounts or logins. The extension makes no network requests.

## Artwork

| Asset | Size | File |
|---|---|---|
| Store icon | 128×128 | `extension/icons/icon128.png` |
| Screenshot 1, the swarm gathers | 1280×800 | `store/screenshot-1-build-start.png` |
| Screenshot 2, Option-drag copies | 1280×800 | `store/screenshot-2-option-drag.png` |
| Screenshot 3, skeleton loaders | 1280×800 | `store/screenshot-3-skeletons.png` |
| Screenshot 4, typing | 1280×800 | `store/screenshot-4-typing.png` |
| Screenshot 5, finished | 1280×800 | `store/screenshot-5-finished.png` |
| Small promo tile | 440×280 | `store/promo-tile-440x280.png` |
| Marquee promo tile | 1400×560 | `store/marquee-1400x560.png` |

All are original: the screenshots are runs of the extension on this repository's own demo page, and the tiles are drawn from [`promo.html`](promo.html). Regenerate them with `npm run capture`.

Suggested screenshot captions (shown under the images in the store):

1. A swarm of cursors gathers and starts dragging out blocks
2. Cards are Option-dragged into place with live spacing
3. Skeleton loaders shimmer before content arrives
4. Text is typed back in, in the page's own font
5. The finished page is identical to the original
