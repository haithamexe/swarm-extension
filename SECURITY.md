# Security policy

## Reporting a problem

If you find a security problem, please report it privately instead of opening a public issue:

1. Go to the **Security** tab of this repository.
2. Choose **Report a vulnerability**.

You will get a reply as soon as the maintainer can. Please include what you found, the page or steps that trigger it, and your Chrome version.

## What is in scope

- The extension running code or changing a page outside what is described in the README.
- The extension reading or sending page content anywhere. (It should not. It makes no network requests.)
- The effect leaving a page changed after it is stopped.
- Anything in the packaged `extension/` folder that could be abused by a web page.

## Supported versions

Only the latest release gets fixes.

## What the extension can and cannot do

It runs only on a tab you click, through `activeTab`. It has no access to other tabs, your history, cookies or accounts, and has no network code. Its overlay is a closed shadow root, so pages cannot reach into it.
