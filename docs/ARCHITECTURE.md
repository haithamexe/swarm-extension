# How Swarm Extension works

This is the long version of the README's "How it works". Everything described here is in two files: [`extension/swarm.js`](../extension/swarm.js) (the effect, about 1,000 lines) and [`extension/background.js`](../extension/background.js) (the toolbar icon, menu and badge).

<p align="center">
  <img src="images/how-it-works.svg" alt="The real page, the page hidden in place, the page handed back piece by piece." width="100%">
</p>

## The idea in one paragraph

The page is never replaced, copied or re-rendered. Instead, the elements that matter are made invisible in place with `visibility: hidden` (which keeps their layout), and then handed back one at a time while animated cursors "build" them. Because the real elements come back, fonts, wrapping, colours, links and the exact final look are always the page's own.

## Files and roles

| File | Role |
|---|---|
| `background.js` | A Manifest V3 service worker. Starts and stops the effect when you click the icon or press the shortcut, builds the right-click menu, forwards menu choices, and shows the badge. |
| `swarm.js` | A content script injected on demand. Contains everything else: reading the page, the cursors, the effects, scrolling, finishing, cleanup. It also runs unchanged on the demo page, which is how the screenshots and GIF are made. |
| `manifest.json` | Declares permissions (`activeTab`, `scripting`, `storage`, `contextMenus`) and the `Alt+Shift+S` command. No content scripts run by default; nothing runs until you click. |

## Life cycle

```
 off ──start──▶ intro ──▶ build ──▶ done ──Go live──▶ leaving ──▶ off
  ▲               │         │          │                 │
  └───────────────┴─────────┴──Esc / icon / replay───────┘
```

- **intro:** a veil in the page's background colour fades in, the page is read (`collect()`), the elements are hidden, the veil fades out, and the first 17 cursors appear around the site's logo.
- **build:** cursors pick work, perform it, and repeat. A 200 ms `tick()` calls in more cursors when needed and checks whether everything in view is finished.
- **done:** everything is built and the cursors flock to the mouse.
- **leaving:** the cursors fly outward and fade, then the page is cleaned up.

## Hiding the page without moving it

Elements that become build tasks get a `data-swh` attribute. While the run is active, an injected stylesheet applies `visibility: hidden !important` to them. Revealing a piece swaps `data-swh` for `data-swr`, which is `visibility: visible !important`. Elements that are not tasks (plain wrappers, inline children) simply inherit, so they follow their parent, and anything the page itself hides stays hidden.

`visibility: hidden` was chosen over `opacity` or `display: none` because it keeps layout intact (nothing shifts), still lets `getBoundingClientRect()` and text ranges measure the real positions, and lets a child choose to be visible again independently of its parent.

## Reading the page: tasks

`collect()` walks every element once and decides if it is worth building:

| Piece | Becomes |
|---|---|
| Image, video, canvas, iframe, SVG, form control | A **block** (`media` or `drag`) |
| Has a background colour or image, a shadow, a border, a mask, or a `::before`/`::after` | A **block** |
| Has its own text | A **text** task, with its plain inline children (links, bold, code) typed together |
| Under 90 px² or thinner than 6 px (dividers, dots) | A **tiny** piece that just appears |
| `display: none`, `visibility: hidden`, `opacity: 0`, zero size | Skipped |

Each task remembers its **parent task** (so a card is placed before its contents) and, when it is one of several look-alike siblings (same tag, same class, similar size), its **duplicate source**, which is what makes Option-drag copies possible.

Fixed and sticky elements are tracked in viewport coordinates so they are found while you scroll.

## Cursors

Each cursor ("agent") is a small element in the overlay with a glyph for each tool: arrow, crosshair, text I-beam. There are 17 at the start and up to 21. More are called in when a lot is waiting in view and when you scroll fast (`BASE_AGENTS`, `MAX_AGENTS` at the top of `swarm.js`).

An agent loops: pick the best waiting task, move to it along a curved path, perform it, repeat. The best task is the one near the top of the screen, close to the agent, whose parent is already built. When nothing is available the agent drifts near a busy colleague.

All cursors, size badges, selection boxes and skeleton bars live in an overlay whose host is `<swarm-extension>` with a **closed shadow root**, at the maximum z-index and with `pointer-events: none`. The page's CSS cannot reach into it and it never blocks a click.

## The effects

- **Block (`doDrag`).** The agent drags a blue selection box from the corner of the element to its opposite corner while a badge counts the size (`320 × 96`), then the real element fades in. Very tall elements are dragged only to the bottom of the screen.
- **Typing (`doType`).** The text nodes are covered by `Range`s registered in a `CSS.highlights` entry named `swr-untyped`, styled with transparent text. The ranges shrink from the left as the caret advances, so exactly the right characters appear. The caret position comes from `Range.getClientRects()`.
- **Option-drag copy (`doDuplicate`).** The agent grabs the already-built sibling, holds an "⌥ Option" key badge, drags a ghost of it to the new place with a red spacing number, and the copy lands with its inner boxes already placed, leaving only the words to type.
- **Skeleton loaders (`addSkeletons`).** After a component lands (50% of the time; 70% for Option-drag copies) its still-waiting children get grey shimmering placeholders: one bar per rendered text line, one block per image, pill or button, in the element's own border radius. They shimmer for roughly a second (`notBefore`), then get filled: images load in place, and typing eats the bars line by line behind the caret (`eatBars`).
- **Hairlines.** Tiny pieces, such as dividers, just appear. By design nothing draws a line across the page.

Animation runs on one `requestAnimationFrame` loop. Every movement is a **tween** with a generation number; stopping or replaying bumps the generation so every in-flight tween is rejected cleanly.

## Scrolling and Tour

Only pieces near the viewport are eligible, so scrolling brings new work into range. Scroll speed is sampled over half a second and adds cursors. **Tour** sets a scroll target half a screen down whenever nothing in view is left, and the frame loop eases toward it; a mouse wheel or touch movement cancels it, so you always stay in control.

## Finishing

When no cursor is busy, nothing in view is left, and the page is scrolled to the bottom, `finish()` completes any leftovers and enters `done`. The cursors then orbit the mouse using a small per-cursor orbit with a sine wobble.

## Cleanup

`teardown()` bumps the generation, rejects pending tweens, removes the data attributes, restores any inline style the effect changed (every change goes through `setStyle`, which remembers the old value), removes the overlay, stylesheet, highlight entry and listeners. The toolbar badge is cleared. This is what the end-to-end test checks.

One subtle point worth knowing: two tweens can finish in the same animation frame. If one of them is the "Go live" step that ends the run, the other's continuation could resume *after* cleanup and re-mark an element. `goLive()` therefore waits one event-loop turn before tearing down. This was found by the end-to-end test.

## Toolbar, menu and badge

`background.js` handles `chrome.action.onClicked` (also triggered by the `_execute_action` shortcut) by running a one-line function in the tab that either sends the command to an already-injected script or, if there is none yet, injects `swarm.js`. Right-click menu items (`Speed`, `Tour`, `Replay`, `Go live`, `Stop`) work the same way; `Speed` and `Tour` write to `chrome.storage.local`, and the running script listens for storage changes, so a menu choice applies instantly. The script tells the worker what to show on the badge with a tiny `runtime.sendMessage`.

## Design decisions

- **No dock.** Controls on the page cover the page you are trying to show off. They are on the keyboard and the icon instead.
- **No lines across the page.** Earlier versions drew a ruler guide for big headings; it was removed.
- **Solid single-colour cursors, no white outline.** Each cursor and its tools are one colour.
- **No dependencies, no build step.** Easier to audit, easier to publish.
- **Nothing leaves the device.** There is no network code at all.

## Testing

- **`npm test`** loads the real extension into Chrome (through the DevTools `Extensions.loadUnpacked` command), opens the demo page and drives `background.js` like the icon and menu do. It checks start, the badge, speed and Tour syncing through storage, Stop, Replay, Go live, and that the page is left clean.
- **`npm run capture`** runs the effect on the demo page in headless Chrome to produce the README and store pictures.
- During development the effect was also run on real sites (Wikipedia and a large marketing homepage) in headless Chrome to catch pages the demo does not cover.
