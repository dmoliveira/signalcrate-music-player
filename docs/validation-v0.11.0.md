# SignalCrate v0.11.0 verification

Checked on macOS with Node.js 26.15.1, npm 11.21.3 and Playwright 1.66.0. The GitHub Pages build targets Node.js 24. Release checks used a clean production output folder so they could run alongside a previous launcher session. Browser sessions for the automated checks had their own profiles.

## Repeat the checks

```sh
npm ci
npm test
npm run build
npx playwright install chromium webkit
npm run test:browser
node --check local.mjs
node --check public/audio-worker.js
node --check public/stream-cache.js
node --check public/mounted-audio.js
bash -n SignalCrate.command
git diff --check
```

For a build outside `dist/`, set `SC_DIST` to that directory before running the browser command. Use `BROWSER=chromium` or `BROWSER=webkit` to check a single engine.

The Node suite passed all 91 tests on macOS, including a stalled-stream timer test using a simulated clock. TypeScript and Vite built successfully. Vite reported the existing ignored `use client` directives in Lucide.

The [launcher test](../tests/launcher.test.mjs) uses a temporary fixture, a named pipe and one filesystem worker. It confirms that the player page, HEAD requests and artwork ranges remain available while the worker is blocked, and that a pending audio range completes with the correct bytes when it is released. This test requires `mkfifo` and skips Windows.

## Browser suite

[tests/browser.mjs](../tests/browser.mjs) serves the built application and a second loopback origin. The second origin serves a short PCM test signal, a station list, a delayed response, an error and two different cross-origin policies. The suite passed in Chromium and WebKit on the release bundle. Firefox also completed the suite on the preceding build before the stalled-stream timeout changed. The test observes requests and browser errors. It does not use a public music feed.

- Save a website bookmark, edit a station and load a PLS from the picker. Check that the displayed site address is correct without visiting it. Verify that closing the file picker keeps the dialog and draft.
- Preview a remote list, check the selected address and ensure only the list is requested. Simulate a blocked list, cancel a delayed preview and close a one-time link. Drop a link, open a radio file and inspect both sides of a mixed M3U.
- Feed left-only, right-only and mono test signals into the Tape meters. Assert that the corresponding needles move. The test silences the output after the meters.
- Find a track by a mistyped query, queue it, play a different track and locate the current row across filters. Check the duration toggle and seeking.
- Switch from the local player to a live station. Verify that pause disconnects, play creates a fresh connection and Return restores the previous position. Resume the file and verify the priority queue.
- Seek on a direct recording, switch to a host with no cross-origin processing permission, check native playback, mute, station switching and room controls. Retry an error and leave a pending connection. Reload and check that only the intended bookmarks remain.

## Additional release checks

- Exercised all six colors with all five materials, reduced motion, the themed pointer, Aurora, the mini player and small-screen controls in isolated Chromium and WebKit sessions.
- A 3,602-track playlist kept 15 rows mounted in the desktop test. A separate collection with more than 3,800 files exercised browsing, search, pagination, mixes, playlist saving and offline recovery.
- Tested profile migration, isolation, backup and restore, stale-tab protection, full storage, queue edits, section loops and changing playback speed.
- A local copy of the launcher served synthetic mounted folders on separate loopback ports. Only the test copies included simulated delays and worker changes. Checked recursive and shallow scans, cancellation, remount, cache limits, clearing and two worker replacements. A seven-second range stall recovered and skipping a stalled item kept it from restarting.
- The release images use fictional labels and local test signals. No personal music, station credentials, library indexes or browser profiles are packaged.

## Mounted music

During a real mounted-share check, file requests in the launcher stalled. An ordinary request for the player also timed out after eight seconds while the in-memory connection endpoint still responded. After the share recovered, opening and middle 512 KiB ranges from two nested MP3 files exactly matched the corresponding source bytes. Isolated Chromium and WebKit sessions played a nested MP3 muted, resumed after a midpoint seek and cleared the retained blocks to zero. Both stayed below the default 8 MiB cap. These checks measure transport and state rather than audio quality.

That interruption prompted the launcher change and blocked-worker test above. The static player assets load once at startup, independently of music reads. This helps the player remain available during a later share interruption. The selected folder must still be mounted when the launcher starts.

## Boundaries

A successful fixture checks the player and browser integration. It cannot establish the uptime, permitted origins, format or playback permissions of any particular broadcaster. Rainwave and OC ReMix are external website shortcuts. Host-specific playback and sign-in stay with the site. The [radio guide](streaming.md) describes what each source type supports.
