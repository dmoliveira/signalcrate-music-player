<p align="center">
  <a href="https://dmoliveira.github.io/signalcrate-music-player/">
    <img src="public/banner.webp" alt="SignalCrate — music player" width="1080">
  </a>
</p>

<p align="center">
  <a href="https://dmoliveira.github.io/signalcrate-music-player/"><img alt="Open player" src="https://img.shields.io/badge/Play-GitHub%20Pages-a8ed20?logo=github&logoColor=white"></a>
  <a href="https://github.com/dmoliveira/signalcrate-music-player/actions/workflows/pages.yml"><img alt="Pages build" src="https://github.com/dmoliveira/signalcrate-music-player/actions/workflows/pages.yml/badge.svg"></a>
  <a href="https://github.com/dmoliveira/signalcrate-music-player/releases"><img alt="Latest release" src="https://img.shields.io/github/v/release/dmoliveira/signalcrate-music-player"></a>
  <img alt="React and TypeScript" src="https://img.shields.io/badge/React-TypeScript-3178c6?logo=react&logoColor=white">
</p>

# SignalCrate

[**Open the player**](https://dmoliveira.github.io/signalcrate-music-player/) and select music from your computer or a mounted network folder. SignalCrate plays the audio in your browser. No account, upload or music server is required.

<p align="center">
  <a href="https://dmoliveira.github.io/signalcrate-music-player/">
    <img src="docs/player.jpg" alt="SignalCrate in Graphite with cover art, spectrum, equalizer and playlist" width="1080">
  </a>
</p>

## 🎧 Start listening

1. Choose **Add files**, drop audio files or a folder onto the player, or choose **Add folder**.
2. Click a track. SignalCrate reads its title, artist, album and embedded artwork when available. Click the cover for file details.
3. Drag the waveform to seek. Hover for a time preview or click the spectrum to switch to the ribbon.
4. Choose **Compact player** to keep the cover, waveform and controls in a smaller window. Use the palette to change skins and the cursor. Under **Animations**, choose **Follow system**, **Always on** or **Off** for this profile. The default follows the device’s reduced-motion setting.

## 🎛️ Make a queue

- Open a track’s **…** menu to play it next, move it to the end of the queue or add it to another playlist. **Up next** shows the upcoming order. Select any entry to jump to it.
- Click a heart to keep a track in **Favorites**. Search by title, artist, album or file path. The player learns track details as you listen.
- Use **Filter by folder** to browse a directory within a playlist. Start a track there to queue that folder. Select **All folders** and start a track to play across the entire playlist again.
- Choose **1×** to change speed or set a sleep timer. The equalizer has ten bands, a preamp and five presets. Double-click a band to reset it.
- Click the profile name to create another profile. Each keeps its own playlists, favorites, queue, EQ, volume, skin and playback position.

Use Space to play or pause, ← and → to seek five seconds, N and P to change songs, F to favorite, M to mute and / to search. Drag playlist rows to reorder them or use Alt + ↑ and Alt + ↓ on a focused row.

## 📁 Play from a PC or NAS

1. On macOS, open Finder and choose **Go → Connect to Server**. Enter an address like `smb://home-nas/Music`. On Windows, open the share in File Explorer or map a network drive.
2. Drag the parent music folder from Finder or File Explorer onto the player. Alternatively, choose **Add folder → Open read-only folder** when available. If the system disables Open, cancel and choose **Use browser folder picker** or drag the folder directly onto the player.
3. Click a track to play it. Leave the source computer connected. Use **Music sources** to refresh or reconnect the folder.

The **Include subfolders** setting is on by default. Uncheck it before adding a folder to include only files immediately inside it. A shallow refresh keeps existing nested entries. If a folder is temporarily unreadable, SignalCrate keeps its playlist entries so you can reconnect it later.

Desktop Chrome and Edge support a read-only folder picker. Other browsers may use a folder picker labeled “Upload.” That label describes how the browser grants access to the files. SignalCrate does not send those files to a server. To avoid the prompt, choose individual files or use the read-only picker. For individually selected files, use **Choose individual files** after reloading. If two shares have folders with the same name, choose distinct folder names to distinguish them.

### If the browser blocks the folder on macOS

Use the [Mac launcher](https://github.com/dmoliveira/signalcrate-music-player/releases/latest/download/SignalCrate-Mac.zip). It runs the same player on your Mac and reads the selected folder through the operating system. It needs Node.js 24 or newer.

1. Mount the SMB share in Finder. Expand the ZIP and open **SignalCrate.command**. Choose the parent music folder when macOS asks. The launcher opens a local player and makes top-level tracks available while it scans subfolders.
2. If the picker is unavailable, open Terminal, drag **SignalCrate.command** into the window, type a space, drag the music folder into the same window and press Return. From a built checkout you can also run `./SignalCrate.command "/Volumes/Music/Albums"`.
3. Keep the Terminal window open while listening. Use **Music sources → Stop local launcher** or press Control-C in Terminal to stop the local server.
4. To reopen a running launcher from GitHub Pages, choose **Music sources → Open local player**, then **Connect mounted folder**. The local player keeps its profiles separately from the public site. Use **Refresh local folder** to pick up changes on the share.

The launcher listens on `127.0.0.1:4187` and serves only the folder chosen at startup. It streams the files using byte ranges. The public page opens a separate local tab for playback.

## 🗃️ Playback cache

Click the memory counter at the bottom of the player. The default limit is 8 MiB per tab and the cache clears on each track change. Choose Off, 1, 2, 4, 8, 16, 32 or 64 MiB. Turn off automatic clearing to reuse recently read chunks across tracks. **Clear cache** releases the retained chunks without deleting playlists or audio files.

A service worker reads the selected file or Mac launcher stream in 128 KiB chunks. Audio chunks stay in memory. If the worker is unavailable, the player uses a direct file or stream URL. The browser and operating system manage their own playback buffers.

## 🔊 What gets saved

SignalCrate saves profiles and playlist metadata in IndexedDB, with a browser storage fallback. Existing profiles migrate automatically. Supported browsers can also keep folder handles in IndexedDB. Your audio files stay at their original locations. Clearing site data removes local profiles and saved permissions. Profiles share the current browser and device.

The browser decides which codecs it can play. For MP3, WAV, AAC, FLAC, Ogg and other formats, support varies by operating system. The waveform builds as you listen from the audio already being played. The seek bar works before the full waveform has been drawn.

## 🛠️ Development

Use Node.js 24 or newer and npm.

```sh
npm ci
npm run dev
npm test
npm run build
npm run preview
```

The Vite build uses relative asset paths for GitHub Pages. The [Pages workflow](.github/workflows/pages.yml) tests and builds each push to main, then deploys the static site from `dist/`.

## 📦 Releases

[by DMZ](https://dmoliveira.github.io/my-cv-public/cv/human/) · [GitHub](https://github.com/dmoliveira/signalcrate-music-player)

See the [release notes](RELEASE_NOTES.md) and [published releases](https://github.com/dmoliveira/signalcrate-music-player/releases).
