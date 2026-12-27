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
    <img src="docs/player.jpg" alt="SignalCrate in Lagoon liquid glass with the Prism visualizer, equalizer and playlist" width="1080">
  </a>
</p>

## 🎧 Start listening

1. Choose **Add files**, drop audio files or a folder onto the player, or choose **Add folder**.
2. Click a track. SignalCrate reads its title, artist, album and embedded artwork when available. Click the cover for file details.
3. Drag the waveform to seek. Hover for a time preview. Click the visualizer to cycle through **Spectrum**, **Ribbon** and **Prism**.
4. Click **Pop out player** in the header for a separate mini player. The chevron switches between a small transport and a taller view with the live meter and next track. Click **Up next** in the taller view to jump to any of the next 20 tracks. Keep the main tab open. Both windows control the same playback session and memory cache. Closing the mini player keeps the song playing. Use **Compact player** for a small layout inside the main tab.
5. Open **Skins** with the palette button. The main player, listening room and mini player share your material and color. Each profile saves its own choices.

<p align="center">
  <img src="docs/mini-player.png" alt="Compact mini player in the Arcade skin" width="418">
</p>

## 🪩 Mix materials and colors

Choose Graphite, Silver, Ultraviolet, Amber, Lagoon or Arcade. Try **Silver + Liquid glass** for frosted controls and moving highlights, **Graphite + Titanium** for brushed metal, **Amber + Walnut** for a vintage receiver or **Silver + Ceramic** for molded keys. **Classic** restores the original finish on any skin.

Existing profiles keep their previous visualizer and Classic finish. New profiles start in Graphite with Liquid glass and Prism. Set the themed cursor and animations separately. **Follow system** respects reduced motion. **Always on** and **Off** override it for this profile.

**Button sounds** is optional. Turn it on to hear a different tap for each material. Taps follow player volume and mute. They stay out of the music effects and meters.

<p align="center">
  <img src="docs/skins.jpg" alt="The five material swatches and six color previews in Skins" width="630">
</p>

## 💿 Listening room

Once a track is selected, click the record button beside playback speed or press **V**. **Vinyl** follows the song with a moving stylus, spinning artwork and a spectrum around the record. **Spectrum**, **Ribbon** and **Prism** show the album art above the live meter. Prism draws mirrored layers from the current track’s frequency levels. Each profile remembers its chosen view.

Drag the waveform to seek, adjust the volume, save a favorite or click **Up next** to skip ahead. Press **Escape** or **V** to return to the playlist. Motion settings also apply here.

<p align="center">
  <img src="docs/room.jpg" alt="Vinyl view with audio-reactive ring, cover art and playback controls" width="1080">
</p>

## 🎚️ Shape the sound

- Pick **Sound → Rock** for more guitar presence, **Calm** for softer highs, **Acoustic** for clarity, **Club** for deeper bass, or **Tape** for warmth. Try **Vocal** for more presence, **Lo-fi** for softer edges or **Air** for more high-end detail. Adjust strength as you listen. **Off** bypasses the filter.
- Open **Space** beside the sound filter to try **Studio**, **Chamber**, **Hall** or **Cathedral**. Start with a 20–35% mix. Toggle reflections to compare with the original acoustics. Zero mix is dry. New and upgraded profiles start with reflections off.
- The ten-band equalizer has eight starting presets. Boosted presets lower the preamp to leave headroom. Double-click a band to reset it. Use **Fine adjustments** for half-decibel steps and **Save EQ preset** to store a named curve and preamp. To delete a saved preset, select it, open the save panel and choose the trash icon.
- The EQ switch bypasses the graphic EQ independently. **Reset EQ and sound** returns to Flat and turns off the sound filter and room reflections.
- Processing runs locally during playback using Web Audio filters and soft saturation on Rock, Club, Tape and Lo-fi. Space uses a locally generated stereo impulse response, with a new reverb tail after each seek or track change. These effects leave the arrangement, instruments and source files intact.

## 🎶 Browse your collection

Once you have music, choose **Browse** at the bottom of the player or press **B**. The sleeves are drawn locally from folder paths and playlist IDs. Opening this view never reads audio files or contacts a cover art service.

<p align="center">
  <img src="docs/browse.jpg" alt="Browse music in Lagoon with three featured mixes, illustrated sleeves and vinyl records" width="900">
</p>

- **Fresh picks** draws up to 25 connected tracks, excluding the current track and the last 100 entries in your playback history. Use the circular arrow to draw again. **Recent tracks** shows each track once, most recent first.
- Filter by **Folders** or **Playlists**, then search for a name or a parent folder. A folder card groups tracks directly inside that folder. Subfolders with tracks have their own cards. Loose files appear together under **Local files**.
- Open a sleeve to search inside it. **Play** and **Play next** use all matching connected tracks across every page. **Play next** skips the current track. **Save** includes offline matches, so you can organize music while the drive is disconnected.
- During a mix, **Up next** shows its name. Choose **Exit mix** to continue through your library from the current track. Your original playlists stay intact.

## 🗂️ Organize music

- **Library** contains every imported track, including ones removed from a playlist. Search by title, artist, album and file path in any word order. Search tolerates missing accents and small spelling errors. Details from tags appear as you listen. Press Enter for the best match or Escape to clear.
- Start a match to play through the remaining results. **Play** starts at the top. **Play next** puts all matches ahead of the existing queue. **Save** adds them to a playlist. You can clear the search while the mix continues. To resume the original source, choose **Up next → Exit search mix**. Manually queued songs retain priority.
- Click **Select tracks** beside search. Click tracks, Shift-click a range, or use **Select all** to select the filtered results. Use **Play selected next** to queue them together in selection order. Choose **Add** and pick a playlist or **Create and add**. Existing tracks are skipped.
- Use the **…** next to the playlist name to rename, duplicate, sort or delete a list. Removing a playlist keeps the files and library entries. Refreshes send new tracks to the playlist where the folder was first added. If you delete that list, new files still appear in Library.

### Move playlists between devices

1. Open **… → Export M3U8** beside the playlist name. The UTF-8 text file contains track labels and relative paths under the music folders. It contains no audio or launcher session addresses. Review the names before sharing it.
2. On the other device or profile, connect the same folders. Drop the playlist onto SignalCrate or choose **… → Import M3U**. The importer reads one UTF-8 M3U or M3U8 file up to 4 MiB.
3. Check the match counts, name the list and choose **Import**. SignalCrate uses matching paths and unique filenames from the current library, keeps the first occurrence of each track and skips ambiguous entries. File and SMB addresses are matched locally. It never connects to a server named in the playlist.

## 🎛️ Make a queue

- Open a track’s **…** menu to play it next, move it to the end of the queue or add it to another playlist. **Up next** shows the upcoming order. Select any entry to jump to it.
- Click a heart to keep a track in **Favorites**. Open the Favorites tab to play them in order.
- Use **Filter by folder** to browse a directory within a playlist. Start a track there to queue that folder. Select **All folders** and start a track to play across the entire playlist again.
- Choose **1×** to change speed or set a sleep timer.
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

The first scan reads up to four folders at a time and shows progress in the player. Select **Cancel scan** to stop. Tracks from the initial top-level preview can still play. Reopening the player while the same launcher is running can reuse the last complete index of relative filenames and stream addresses. Check its timestamp in **Music sources** and use **Refresh local folder** after adding, moving or deleting music. Stopping the launcher releases the index.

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
