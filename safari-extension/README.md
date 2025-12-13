# Safari Web Extension (Manifest v3)

- Scope: watch YouTube only and report playback state (play/pause/end) for early behaviour logging tests.
- Files:
  - `manifest.json`: MV3 manifest for Safari/Chrome compatible APIs.
  - `background.js`: service worker that logs messages; replace with fetch to API later.
  - `content.js`: attaches listeners to the `<video>` element on YouTube and emits state.

## Build in Xcode

1. Open Xcode → File → New → Project → Safari Web Extension.
2. When prompted, choose “Existing Extension” and point to this `safari-extension` directory.
3. Enable the new target under Signing & Capabilities, then run the Safari app extension; enable it in Safari preferences.
4. Use YouTube to confirm console logs in the background service worker and content script.
