# Contributing

Thanks for wanting to help. This is a small project, so the process is small too.

## Ways to help

- **Report a page where it looks wrong.** Open an issue with the page's address (or a reduced HTML example), what you saw, what you expected, and your Chrome version.
- **Fix a bug or improve an effect.** Pull requests are welcome.
- **Improve the docs.** Typos, clearer wording and better pictures all count.

For anything bigger than a bug fix, please open an issue first so we can agree on the direction before you spend time on it.

## Set up

You need Node 22 or newer, and Chrome. There is nothing to install.

```powershell
git clone https://github.com/haithamexe/swarm-extension.git
cd swarm-extension
npm run serve        # open http://localhost:5293/demo/index.html#run
```

The demo page loads the same `extension/swarm.js` the extension uses, so you can iterate by editing and reloading the page. To try the real thing, load the `extension/` folder at `chrome://extensions` with Developer mode on.

## Before you open a pull request

```powershell
npm run check        # syntax check
npm test             # end-to-end test in real Chrome
```

If you changed how it looks, also run `npm run capture` and look at the pictures in `docs/images`. Commit updated pictures only if they changed on purpose.

## Design rules

These came from deliberate choices. Please keep to them unless you open an issue to discuss.

1. **No UI on the page except the cursors and their tool marks.** No dock, no toast, no panel. Controls belong on the keyboard and in the icon's menu.
2. **No lines drawn across the page.** Hairlines just appear.
3. **Cursors are solid single colours** with no white outline, in the vivid palette in `COLORS`.
4. **The real page is the source of truth.** Rebuilding means handing the real elements back, not drawing copies of them.
5. **Leave no trace.** Anything the effect changes must be undone by `teardown()`. If you add a style change, go through `setStyle`.
6. **No network, no remote code, no new permissions** without a very good reason. Adding a permission can disable the extension for existing users.
7. **No dependencies and no build step.**

## Code style

- Plain modern JavaScript, two-space indent, semicolons, single quotes.
- Prefer small, named functions with a one-line comment that says *why*.
- Keep the user-facing words short and plain.

## Licence of contributions

By sending a contribution you agree that it is released under the [MIT licence](LICENSE), like the rest of the project.

**Do not copy code from other extensions or from sites whose code is not under a compatible licence.** The Swarm Rebuild extension that inspired this project has no licence, so none of its code may be used here. Write your own.

## Reporting a security problem

Please do not open a public issue. See [SECURITY.md](SECURITY.md).
