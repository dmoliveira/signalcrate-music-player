# SignalCrate v0.10.0 verification

The release build was tested on macOS with Node.js 26.15.1 and npm 11.21.3. The Pages workflow runs on Node.js 24. Browser checks used isolated Chromium and WebKit sessions with a production build under the Pages subpath and a local launcher on separate loopback ports. The Mac test also included the running player in Chrome.

## Automated checks

Run these commands from the repository root.

```sh
npm ci
npm test
npm run build
node --check local.mjs
node --check public/audio-worker.js
node --check public/stream-cache.js
node --check public/mounted-audio.js
bash -n SignalCrate.command
git diff --check
```

All 74 Node tests passed locally. The production build completed. Vite reported its existing warnings about ignored `use client` directives in Lucide.

## Mounted-folder request counts

The last test in [mounted.test.mjs](https://github.com/dmoliveira/signalcrate-music-player/blob/v0.10.0/tests/mounted.test.mjs) plays an 8 MiB synthetic byte sequence through the stream reader, then reads its final 128 KiB again. All settings use the same request, payload, 2 MiB retention limit and repeat read. The test checks byte equality, total bytes, peak cache usage and request counts. The earlier version was also measured using the same fixture.

| Reader | Range GETs | Encoded data received | Peak retained | Additional GETs on replay |
| --- | ---: | ---: | ---: | ---: |
| v0.9.0 | 64 | 8 MiB | 2 MiB | 0 |
| v0.10.0, 128 KiB | 64 | 8 MiB | 2 MiB | 0 |
| v0.10.0, 512 KiB default | 16 | 8 MiB | 2 MiB | 0 |
| v0.10.0, 1 MiB | 8 | 8 MiB | 2 MiB | 0 |

The figures count range GETs to the launcher. They exclude the metadata HEAD request. They do not measure physical SMB operations, end-to-end latency or total process memory. Browsers choose their own byte ranges and may buffer a complete short song.

## Playback and recovery

- On a real mounted share, verified a recursive scan, a nested MP3, initial and mid-file 206 responses, a byte-identical replay of a 512 KiB range with no extra read, and zero retained bytes after clearing. In isolated Chromium and WebKit sessions, muted playback advanced, resumed after seeking into the middle of the track and stayed within the default cache cap. This was a transport check. It did not assess listening quality.
- On synthetic sources, started and canceled a delayed scan, tested shallow and nested refreshes, temporarily unavailable folders, a remount, and launcher shutdown. A stalled first read showed Retry and then recovered automatically. Skipping a stalled track did not bring the old audio back.
- Replaced a running worker twice while paused. Concurrent range requests from the original tab returned the expected bytes. Another tab and a stale track received 410 responses. The disabled cache stayed empty.
- Dragged across the waveform in 20 steps and observed a single committed seek. Verified keyboard adjustments, A–B markers, clearing a loop by seeking outside it, and an end marker at the end of a track. Alternated playback between 1× and 2× twelve times in each engine. Both continued through the loops and honored the final pause.

## Interface and library

- Checked all six palettes with five materials, including small phone and short landscape layouts. Exercised the pop-out, the five listening-room views, Aurora with controls hidden, and reduced motion.
- Checked the themed pointer across six skins, its press response, the resting state with no continued meter mutations, text editing, horizontal and vertical sliders, playlist dragging and the mini window.
- Exercised search, priority changes, reordering, clearing, undo, playlist saving, a 3,602-track virtualized list and a collection with more than 3,800 tracks.
- Restored an older library, downloaded a profile, canceled and confirmed restore previews, reconnected files, checked profile isolation and reloaded immediately after switching profiles. Tested an interrupted write, disabled storage and conflicting edits from two tabs. The Node suite includes a 5,000-track backup round trip.

The browser checks are release verification steps. The repository's `npm test` command runs the Node suite. The public preview images use synthetic fixtures.
