# AI Space Browser Companion

The companion gives AI Space controlled access to one website origin at a time. It is an optional Chromium Manifest V3 extension; AI Space's normal directory and inspection features work without it.

## Install

1. Download the AI Space repository ZIP from GitHub and extract it.
2. In a Chromium browser that supports unpacked extensions, open the Extensions page.
3. Enable Developer mode and choose **Load unpacked**.
4. Select this `browser-extension` folder.
5. Open AI Space at https://ai-space-6xp.pages.dev/ and keep it in a tab.
6. To authorize a website, open that website in another tab, select the AI Space Browser Companion extension icon, and choose **Connect this website**. Approve the browser's permission prompt for that exact origin.

To use web search, connect `https://www.google.com/` the same way once. AI Space can then open Google search results in a new tab.

## What it can do

- Read visible text, title and links from a connected website tab.
- Open a new page only on an origin the visitor has already granted.
- Search Google after Google has been granted.
- Navigate within the same authorized origin.
- Click an exact, same-origin link after AI Space requests the action and the visitor confirms it.

Every website origin must be granted separately. The extension does not grant access to every website by default. Disconnecting clears the active connection and revokes the origins it had been granted.

## Privacy and safety

- The extension accepts commands only from the production AI Space origin.
- It does not read browser cookies, passwords, form values, local storage or page source.
- It reads visible page text and links only. That content is untrusted and may be sent to the visitor's selected model provider as part of the current assistant turn.
- Never connect banking, medical, account-admin or secret-bearing pages.
- AI Space's runtime requires confirmation before opening pages, navigating or clicking links.
- It cannot bypass website logins, CAPTCHAs, browser permissions or same-origin restrictions.
- The extension does not run arbitrary code supplied by the model.

This first version is a controlled browsing companion, not a full desktop/computer-use agent. Form filling, file uploads, downloads and cross-origin navigation are intentionally not exposed.
