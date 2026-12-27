# AI Space Android Companion

The Android companion wraps the AI Space website in a native app and provides a second, permission-scoped WebView for browser actions. It is intended for Android phones where the desktop browser extension cannot be installed.

## Download and install

1. Open the [Android companion build workflow](https://github.com/Kalamawojoshbright/AI-Space/actions/workflows/build-android-companion.yml).
2. Select the latest successful run and download the `ai-space-android-companion-debug` artifact.
3. Extract the APK from the downloaded artifact.
4. Install the debug APK on your Android device. Android may ask you to allow installation from the browser or file manager used to download it.
5. Open **AI Space Companion**. The app loads the live AI Space website.

This is a debug build for testing, not a Play Store release.

## Use the browser companion

- Open the **Browser** tab and enter an HTTPS website, or ask AI Space to open one.
- AI Space's runtime asks for confirmation before browser navigation or link clicks.
- The Android app separately asks you to approve each new website origin before it opens or reads the site.
- Use **Reset** in the browser controls to remove all saved website permissions and close the current browser page.
- The **AI Space** tab returns to the assistant.

The native bridge is exposed only to the top-level production AI Space origin through AndroidX WebKit's origin-restricted WebMessageListener. If the app says the Android System WebView is too old, update Android System WebView and reopen the app.

## Boundaries and privacy

- Only public HTTPS websites are accepted. Local and common private-network addresses are blocked.
- The browser WebView reads visible page text and links. It does not upload or download files, fill forms, read cookies or expose passwords to AI Space.
- Downloads and multiple browser tabs are not supported in this first version.
- Page text read by AI Space is sent to the model provider selected in the AI Space website. Do not authorize banking, medical, account-admin or other sensitive pages.
- Website permissions are stored in the app's local preferences. Reset them with the Browser tab's **Reset** control.
- The app itself does not include a model API key. Configure your provider inside the AI Space website. GitHub and MCP connections remain session-scoped in the website.

The Android app and desktop browser extension share the same browser action protocol, so the AI Space agent can use whichever companion is available.
