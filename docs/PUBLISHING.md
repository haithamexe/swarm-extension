# Publishing to the Chrome Web Store

Everything in this repository is ready for the store. This guide is the checklist. The listing text to paste is in [`store/LISTING.md`](../store/LISTING.md).

## Before you start

- A Google account with **2-step verification** turned on.
- A **one-time US$5 registration fee** for the Chrome Web Store developer account. You pay this yourself on the dashboard.
- Chrome installed (for the tests and pictures).

## 1. Check the extension

```powershell
npm run check      # syntax
npm test           # loads the real extension into Chrome and drives it end to end
```

Then do a quick hand check: load [`extension/`](../extension) at `chrome://extensions` (Developer mode, Load unpacked) and try it on two or three normal websites.

## 2. Choose the version

The version lives in [`extension/manifest.json`](../extension/manifest.json). The store rejects an upload whose version is not higher than the last one, so raise it for every update (`1.0.0` then `1.0.1`, and so on). Add the change to [`CHANGELOG.md`](../CHANGELOG.md).

## 3. Build the zip

```powershell
npm run package
```

This writes `dist/swarm-extension-<version>.zip` containing only `extension/` (with `manifest.json` at the top of the zip and forward-slash paths). It also validates the manifest: name length, description length (132 characters at most), icons, version format. The zip is the upload. Do not zip the whole repository.

## 4. Create the listing

Open the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole), pay the fee once, click **New item**, and upload the zip. Then fill in the tabs. Every value is prepared in [`store/LISTING.md`](../store/LISTING.md).

| Tab | What to enter | Source |
|---|---|---|
| **Store listing** | Description, category, language | `store/LISTING.md` |
| | Icon 128×128 | `extension/icons/icon128.png` |
| | Screenshots, 1280×800, at least 1 and up to 5 | `store/screenshot-1…5-*.png` |
| | Small promo tile 440×280 | `store/promo-tile-440x280.png` |
| | Marquee promo tile 1400×560 (optional) | `store/marquee-1400x560.png` |
| | Homepage and support URLs | the GitHub repository and its Issues page |
| **Privacy** | Single purpose | `store/LISTING.md` |
| | Reason for each permission | `store/LISTING.md` |
| | Remote code | No |
| | Data usage | Collect none of the listed types; tick the three certifications |
| | Privacy policy URL | link to `PRIVACY.md` on GitHub (the repository must be public) |
| **Distribution** | Visibility (Public, or Unlisted to share by link only) and regions | your choice |

The artwork can be regenerated at any time with `npm run capture`.

## 5. Submit for review

Click **Submit for review**. Reviews often take a few days. Extensions that only use `activeTab` (as this one does) usually go through faster than those asking for access to all sites. You can choose to publish automatically when approved, or publish by hand.

## 6. After it is live

- Add the Web Store link to the README's Install section.
- To update: raise the version, `npm run package`, then **Package** then **Upload new package** in the dashboard, and submit again.
- Keep the permissions the same where you can. Adding a permission can disable the extension for existing users until they approve it, and slows review.

## Things reviewers look at

- **Single purpose.** One clear purpose is stated: rebuilding the current page with an animated cursor swarm.
- **Permissions match the code.** Each of the four is used and explained.
- **No remote code, no network.** True, and easy to check in the source.
- **Name and artwork.** The name is not another product's name, and the artwork is original (made from this repository's own demo page).
- **Privacy policy matches behaviour.** It does: nothing is collected.

## If the review is rejected

Read the reason the dashboard gives, fix it, raise the version and submit again. The common causes are a mismatch between the stated purpose and what the listing says, a missing permission explanation, or a listing that looks like another extension. If you change the name, change it in `extension/manifest.json`, `store/LISTING.md` and the README.
