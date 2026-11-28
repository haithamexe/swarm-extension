# Changelog

All notable changes are listed here. The format follows [Keep a Changelog](https://keepachangelog.com), and versions follow [Semantic Versioning](https://semver.org).

## [1.0.0] - 2026-11-28

First release.

### Added

- Click the toolbar icon (or press Alt+Shift+S) to wipe the current page and have a swarm of multiplayer cursors rebuild it live.
- 17 to 21 solid-colour cursors with name tags in a vivid palette, no white outline.
- Effects: blocks dragged out with a live size badge, skeleton loaders (shimmering bars for text, blocks for images and pills), text typed with a caret in the page's own font, Option-dragged copies of repeated pieces with a red spacing number.
- No panel on the page. Controls are keys while it runs (`1` `2` `3`, `T`, `R`, `G`, `Esc`) and the right-click menu on the toolbar icon.
- Toolbar badge showing speed, Tour and finished state.
- Tour (auto-scroll), speed 1x to 3x, Replay and Go live. Speed and Tour are remembered.
- Cursors flock to the mouse when the page is finished.
- Clean stop: every attribute, style, listener and overlay is removed.
- Demo page, end-to-end test, store packaging script and picture-capture script.
- Documentation, privacy policy, MIT license and Chrome Web Store listing material.

### Notes

- Written from scratch. Independent of, and not affiliated with, the extensions that inspired it.
- Needs Chrome 105 or newer.
