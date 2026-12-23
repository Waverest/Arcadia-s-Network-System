# Arcadia Network — SillyTavern Extension

Prototype extension v0.1.0 that adds an in-world social network panel to SillyTavern.

## Features in this prototype
- Floating Arcadia Network launcher and responsive phone-style interface.
- Friends list (manually add contacts).
- One-to-one message log (manual/local messages; no automatic NPC generation yet).
- Forum posts and comments.
- Local activity/notification list.
- Data persisted through SillyTavern `extensionSettings` and `saveSettingsDebounced()`.

## Not implemented yet
- AI-generated incoming messages or autonomous NPC behavior.
- Cross-user / multiplayer networking.
- Real-time delivery, online presence, server-side database, or world-event integration.
- Automated news feed or guild-board integration.

## Install
1. Copy the `arcadia-network` folder into `SillyTavern/data/<your-user>/extensions/`.
2. Make sure the folder contains `manifest.json`, `index.js`, and `style.css` directly.
3. Reload SillyTavern.
4. Open Extensions and check that **Arcadia Network** is enabled.
5. Click the floating Arcadia button near the lower-right corner.

Alternatively, place the folder in `SillyTavern/public/scripts/extensions/third-party/` for a development/all-users installation, following the SillyTavern extension documentation.

## Data and privacy
The prototype stores its data in the current SillyTavern user's extension settings. It does not send Arcadia Network data to an external service. Do not treat this prototype as a secure private messaging system.

## Compatibility
Built against the documented SillyTavern UI extension pattern using `SillyTavern.getContext()`, `APP_READY`, `extensionSettings`, and `saveSettingsDebounced()`. It has not been tested against the user's exact SillyTavern build; verify after installation and report any console errors.
