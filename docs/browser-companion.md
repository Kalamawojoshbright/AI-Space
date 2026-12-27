# AI Space Browser Companion

The optional browser companion gives AI Space a controlled way to read and navigate websites. It is a Chromium Manifest V3 extension in `browser-extension/`.

## Install the extension

A packaged ZIP is produced by the **Package AI Space Browser Companion** workflow. Open the [browser companion workflow runs](https://github.com/Kalamawojoshbright/AI-Space/actions/workflows/build-browser-companion.yml), select the latest successful run, and download the `ai-space-browser-companion` artifact. Extract it before loading the unpacked extension.

1. Download the AI Space repository ZIP from [GitHub](https://github.com/Kalamawojoshbright/AI-Space) and extract it.
2. Open the browser's Extensions page.
3. Enable Developer mode and choose **Load unpacked**.
4. Select the extracted `browser-extension` folder.
5. Open [AI Space](https://ai-space-6xp.pages.dev/) in a tab.

The extension requires a Chromium browser with unpacked-extension support. Chrome on Android does not support unpacked extensions; on Android, browser-extension support varies by browser and version. The current AI Space mobile website remains usable without the companion, but its autonomous browser tools require a compatible browser.

## Grant access to a website

1. Open the website you want AI Space to use in another tab.
2. Select the **AI Space Browser Companion** extension icon.
3. Select **Connect this website**.
4. Review and approve the browser's permission prompt for that exact origin.

To let AI Space search Google, open `https://www.google.com/` and connect that origin in the same way. Each additional website origin must be granted separately before AI Space can open or read it.

## Available browser tools

- Check browser companion connection and list authorized tabs.
- Read visible page text, title and links from an authorized tab.
- Search Google in a new tab after Google is authorized.
- Open a page on an origin the visitor has already authorized.
- Navigate within the same authorized origin.
- Click an exact same-origin link.

Opening pages, navigation and link clicks require the AI Space runtime's visitor confirmation. The browser companion will refuse a new origin until the visitor grants it from the extension popup.

## Privacy and boundaries

- The extension accepts commands only from `https://ai-space-6xp.pages.dev`.
- It does not read cookies, passwords, form values, local storage or page source.
- Page text that AI Space reads is sent to the visitor's selected model provider as part of the current assistant turn. Do not connect banking, medical, account-admin or secret-bearing pages.
- It cannot bypass logins, CAPTCHAs, browser permissions or same-origin restrictions.
- Form filling, form submission, uploads, downloads and arbitrary computer control are not included in this first version.
- Disconnecting revokes the origins granted through the extension popup and clears the active tab connection.

The extension is optional. AI Space's directory discovery, public network inspection and GitHub tools do not depend on it.
