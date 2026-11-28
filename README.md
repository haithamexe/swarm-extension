<p align="center">
  <img src="docs/images/banner.png" alt="Swarm Extension: a swarm of multiplayer cursors rebuilds any page, live." width="100%">
</p>

# Swarm Extension

A Chrome extension that wipes any web page to blank and lets a swarm of multiplayer cursors **rebuild it live**, block by block, the way a design team would in a design tool.

Click the toolbar icon, and the page fades away. Between 17 and 21 colourful cursors gather around the site's logo and get to work: dragging out boxes with a live size badge, showing skeleton loaders, typing headings and paragraphs with a blinking caret, and Option-dragging copies of cards and list rows into place. When they finish, the page looks exactly like it did before.

There is **no panel on the page**. Everything you see is the page itself and the cursors. Controls live on the keyboard and in the toolbar icon's right-click menu.

<p align="center">
  <img src="docs/images/demo.gif" alt="Animated demo: cursors gather, drag out blocks, show skeleton loaders and type the page back in." width="100%">
</p>

- **Free and open source** (MIT).
- **Collects nothing.** No network requests, no analytics, no accounts. See [PRIVACY.md](PRIVACY.md).
- **Leaves no trace.** Stop it and the page is exactly as it was.
- **Tiny.** About 1,000 lines of plain JavaScript, no dependencies, no build step.

## Contents

- [Install](#install)
- [Use it](#use-it)
- [What the swarm does](#what-the-swarm-does)
- [Screenshots](#screenshots)
- [How it works](#how-it-works)
- [Permissions and privacy](#permissions-and-privacy)
- [Limits and troubleshooting](#limits-and-troubleshooting)
- [Development](#development)
- [Publishing to the Chrome Web Store](#publishing-to-the-chrome-web-store)
- [Credits](#credits)
- [License](#license)

## Install

**From the Chrome Web Store:** not published yet. When it is, the link will be added here.

**From source (works today):**

1. Download or clone this repository.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose the [`extension/`](extension) folder.
5. Pin the icon (puzzle-piece menu, then the pin) so it is one click away.

Needs Chrome 105 or newer (for the text-highlighting feature the typing effect uses). Other Chromium-based browsers (Edge, Brave and so on) should load the same folder, but only Chrome has been tested.

## Use it

Open any website, then click the toolbar icon or press **Alt+Shift+S**. Click again, or press **Esc**, to stop at any time.

- **Scroll while it runs** and the swarm follows you, calling in more cursors the faster you scroll.
- **Tour** scrolls the page for you at the swarm's pace. Good for screen recordings.
- When the whole page is built, the cursors **flock to your mouse**.

You can change the shortcut at `chrome://extensions/shortcuts`.

### Controls

Nothing is drawn on the page for these. Use the keys while the swarm runs, or right-click the toolbar icon.

| What | Key while it runs | Or right-click the icon |
|---|---|---|
| Speed 1×, 2×, 3× | `1` `2` `3` | Speed |
| Tour (auto-scroll) | `T` | Tour |
| Replay from the start | `R` | Replay |
| Go live (fade back to the real page) | `G` | Go live |
| Stop | `Esc` | Stop |

Keys are ignored while you type in a text field, and when Ctrl, Cmd or Alt is held.

The small **badge on the toolbar icon** shows the state:

| Badge | Meaning |
|---|---|
| `1×` `2×` `3×` | Running at that speed |
| `2×↓` | Running with Tour on |
| `✓` | Finished |
| `×` (briefly) | This page cannot be used (Chrome blocks extensions on it) |

Speed and Tour are remembered between runs, on your device only.

## What the swarm does

| | |
|---|---|
| **Blocks** | Every box, filled or outlined, is dragged out with a crosshair and a live size badge, then filled in. |
| **Skeleton loaders** | About half of the components, once placed, show shimmering placeholders first: a bar for each line of text, blocks for images, pills and buttons. Images then load in place, and typing eats the bars line by line. |
| **Typing** | Headlines and paragraphs are typed out with a blinking caret, in the page's own font and wrapping. |
| **Copy and paste** | Repeated pieces (cards, nav links, list rows) are Option-dragged from the one before, with the red spacing number, then retyped. |
| **Multiplayer cursors** | 17 to 21 solid-colour cursors with name tags, each in its own vivid colour. More arrive when there is a lot on screen or you scroll fast. |
| **Hairlines** | Dividers and thin rules simply appear. Nothing draws lines across the page. |

## Screenshots

These are real runs of the extension on the [demo page](demo/index.html) in this repository.

<table>
  <tr>
    <td width="50%"><img src="docs/images/build-start.png" alt="The swarm gathers and starts dragging out blocks."><br><sub><b>1. Gather.</b> Cursors gather and start dragging out blocks, each with a size badge.</sub></td>
    <td width="50%"><img src="docs/images/option-drag.png" alt="Cards being Option-dragged into place with a red spacing number and skeleton loaders showing."><br><sub><b>2. Copy.</b> A card is Option-dragged into place while skeletons shimmer behind it.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/skeletons.png" alt="Skeleton loaders in several cards while cursors type text."><br><sub><b>3. Skeletons.</b> Placeholders for every line of text and every image.</sub></td>
    <td width="50%"><img src="docs/images/typing.png" alt="Cursors typing the last labels and headings with carets."><br><sub><b>4. Typing.</b> Text is typed back in with a caret, using the page's real font.</sub></td>
  </tr>
</table>

<p align="center">
  <img src="docs/images/finished.png" alt="The finished page, identical to the original, with the cursors flocking to the mouse." width="80%"><br>
  <sub><b>5. Done.</b> The page is back exactly as it was, and the cursors flock to your mouse.</sub>
</p>

## How it works

The real page never moves, and nothing is copied or redrawn.

<p align="center">
  <img src="docs/images/how-it-works.svg" alt="Three steps: the real page, the page with its elements hidden in place, then elements handed back piece by piece while cursors build them." width="100%">
</p>

1. The script reads the page and works out the pieces: boxes, images, text, repeated items.
2. Each piece is hidden with `visibility: hidden`, so the layout does not shift at all.
3. Cursors hand the pieces back one at a time with the effects above. Text is typed by painting not-yet-typed characters transparent with the CSS Custom Highlight API, so fonts and line breaks are always exact.
4. Cursors and tool marks live in an isolated overlay (a closed shadow root), so the page's own styles cannot touch them.
5. On stop, every attribute, style and listener is removed.

The full write-up is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Permissions and privacy

The extension reads the page's elements and text **on your device only**, to know where to put things. Nothing is collected, stored, or sent anywhere. The code makes no network requests at all. The full policy is in [PRIVACY.md](PRIVACY.md).

| Permission | Why |
|---|---|
| `activeTab` | Run the effect on the tab you click, at the moment you click. It never runs anywhere else. |
| `scripting` | Inject the effect script into that tab. |
| `storage` | Remember your speed and Tour choice (stored locally). |
| `contextMenus` | The right-click menu on the toolbar icon. |

It asks for **no access to all websites**.

## Limits and troubleshooting

- **It does nothing on `chrome://` pages, the Chrome Web Store, or other pages Chrome protects.** The badge shows `×` briefly. Try any normal website.
- **Long pages:** only what is near the screen is built. Scroll to keep going, or turn on Tour.
- **Iframes** (embedded videos, maps, ads) are built as one block and their contents appear at once. The swarm works on the top page only.
- **Canvas and WebGL apps** appear as a single block.
- **Content the page adds while it runs** shows up with the part of the page it belongs to.
- **It is a very busy effect.** If motion bothers you, don't start it. `Esc` or a click on the icon stops it instantly.
- **Nothing happens when I click the icon:** reload the page and try again. If you installed from source, check `chrome://extensions` for an error on the extension.
- **The shortcut does nothing:** another extension may use Alt+Shift+S. Change it at `chrome://extensions/shortcuts`.

## Development

Plain JavaScript, no dependencies, no build step. The scripts need Node 22 or newer. The picture and test scripts also need Chrome.

```text
extension/        the extension itself (this is what gets loaded and published)
  manifest.json     Manifest V3
  background.js     icon click, shortcut, right-click menu, toolbar badge
  swarm.js          the whole effect
  icons/            toolbar and store icons
demo/index.html   a page to try it on without installing anything
scripts/          serve, package, capture (pictures), test-extension (end-to-end test)
docs/             architecture, publishing guide, README pictures
store/            Chrome Web Store listing text and artwork
```

```powershell
npm run serve      # then open http://localhost:5293/demo/index.html#run
npm run check      # syntax check
npm test           # end-to-end test: loads the real extension into Chrome and drives it
npm run package    # builds dist/swarm-extension-<version>.zip for the Chrome Web Store
npm run capture    # regenerates the screenshots, promo art and demo GIF
```

Try it without installing: `npm run serve`, then open `http://localhost:5293/demo/index.html#run`. The demo page loads the same `extension/swarm.js` the extension uses.

See [CONTRIBUTING.md](CONTRIBUTING.md) for how to help, and [CHANGELOG.md](CHANGELOG.md) for what changed.

## Publishing to the Chrome Web Store

Step-by-step instructions, the ready-to-paste listing text, and the artwork are in [docs/PUBLISHING.md](docs/PUBLISHING.md) and [store/LISTING.md](store/LISTING.md).

## Credits

Inspired by [Swarm](https://califa.github.io/swarm-site) by Joel Califa, a website that builds itself as you scroll, and by the "Swarm Rebuild" extension for Chrome. This is an independent project, **not affiliated with or endorsed by** either. It was written from scratch and contains no code from them. The one deliberate difference is that there is no control dock on the page.

## License

[MIT](LICENSE). Free to use, change and share.
