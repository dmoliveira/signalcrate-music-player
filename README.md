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

[**Open the player**](https://dmoliveira.github.io/signalcrate-music-player/) to play files from your computer, a mounted network folder or an online source. Press **R** for radio or **J** to find a song in your library. No SignalCrate account is required.

<p align="center">
  <a href="https://dmoliveira.github.io/signalcrate-music-player/">
    <img src="docs/player.jpg" alt="SignalCrate in Lagoon liquid glass with stereo meters, illustrated track covers, equalizer and playlist" width="1080">
  </a>
</p>

## 🎧 Start listening

1. Choose **Add folder or files**. Select a connected folder directly, choose a new folder, or choose individual files. You can also drop a folder onto the player.
2. Click a track. SignalCrate reads its title, artist, album and embedded artwork when available. Click the cover for file details.
3. Hover over the waveform for a time preview. Drag to preview a position and release to seek once. The fine highlight shows audio already buffered. Click the visualizer to cycle through **Spectrum**, **Ribbon**, **Prism**, **Aurora**, **Tape** and **Cascade**. Click the duration to switch to time remaining.
4. Click **Pop out player** in the header for a separate mini player. The chevron switches between a small transport and a taller view with the live meter and next track. Click **Up next** in the taller view to jump to any of the next 20 tracks. Keep the main tab open. Both windows control the same playback session and memory cache. Closing the mini player keeps the song playing. Use **Compact player** for a small layout inside the main tab.
5. Open **Skins** with the palette button. The main player, listening room and mini player share your material and color. Each profile saves its own choices.

<p align="center">
  <img src="docs/mini-player.png" alt="Compact mini player in the Arcade skin" width="418">
</p>

## 📻 Radio, audio links and websites

Choose **Radio** or press **R**. You can start with an empty library. Drop a link or a station list on the main player to review it. No station connects when the panel opens.

- **Live radio** joins a direct HTTPS broadcast. Pause closes the stream and Play rejoins live. Previous and Next switch between saved audio sources.
- **Audio file** opens a direct recording. Seek when the host and format support it.
- **OC ReMix Radio** plays Rainwave’s live channel in SignalCrate. Choose **Play** on the featured station or paste [the channel link](https://rainwave.cc/ocremix/). The bookmark button saves it to your profile.
- **Website** opens a site in a new tab. The Rainwave and OC ReMix shortcuts open their respective sites.
- **Preview** reads an M3U or PLS address. You can also choose **Open M3U or PLS** to read a local station list. Review an entry before choosing Play or Save. A preview never starts a station.

Use the stop button beside the clock to return to your paused file and queue. The player uses EQ, effects and meters when the host grants audio processing access. **Direct playback** means the browser is handling the audio without those effects. The browser manages online buffering separately from the local cache.

Save public addresses only. Bookmarks belong to the current browser profile and stay out of backups. See the [radio guide](docs/streaming.md) for supported links, privacy, troubleshooting and the steps for adding a provider.

<p align="center">
  <img src="docs/radio.jpg" alt="Radio and streams with saved stations, website bookmarks and OC ReMix shortcuts" width="635">
</p>

## 🪩 Mix materials and colors

Choose Graphite, Silver, Ultraviolet, Amber, Lagoon, Arcade, Cobalt, Dusk or Mono. Try **Silver + Liquid glass** for frosted controls and moving highlights, **Graphite + Titanium** for brushed metal, **Amber + Walnut** for a vintage receiver or **Silver + Ceramic** for molded keys. **Classic** restores the original finish on any skin.

When a song has no embedded artwork, SignalCrate assigns a sleeve from [16 original illustrations](docs/artwork.md) using its path. Turn off **Illustrated covers** in Skins to use the original placeholder. The player never looks up covers online.

Existing profiles keep their chosen visualizer, finish and color. New profiles start in Graphite with Liquid glass and Prism. On a mouse or trackpad, the themed pointer takes its color from your skin. A tiny meter responds to movement and clicks, then settles. The browser keeps the pointer tip at the exact click position.

Set **Themed cursor** and **Animations** independently. **Follow system** respects reduced motion. **Always on** and **Off** override it for this profile. With motion off, the themed pointer stays still.

**Button sounds** is optional. Turn it on to hear a different tap for each material. Taps follow player volume and mute. They stay out of the music effects and meters.

<p align="center">
  <img src="docs/skins.jpg" alt="The five material swatches and six color previews in Skins" width="630">
</p>

## 💿 Listening room

Once a track is selected, click the record button beside playback speed or press **V**. **Vinyl** follows the song with a moving stylus, spinning artwork and a spectrum around the record. **Spectrum**, **Ribbon** and **Prism** show the album art above the live meter. Prism draws mirrored layers from the current track’s frequency levels. In **Cascade**, the latest frequencies appear at the front of a rolling landscape. Press **H** to hide the controls. Each profile remembers its chosen view.

Choose **Tape** for a cassette labeled with the current track and two analog meters. The reels exchange tape as you listen or seek. Each needle responds independently to the left or right channel. On a live broadcast the reels turn without implying a known track length. Choose Tape under **Skins → Visualizer** for the small meters in the main and mini windows.

<p align="center">
  <img src="docs/tape.jpg" alt="SignalCrate Tape view with a moving cassette, stereo level meters and playback controls" width="1080">
</p>

Choose **Aurora** to watch the current spectrum light up a mountain lake in the colors of your skin. Press **H** or the eye button to hide the controls. Click anywhere, press **H** again or press **Escape** to bring them back. The main player and expanded pop-out have a smaller version of the moving lights.

<p align="center">
  <img src="docs/aurora.jpg" alt="Aurora listening room with a moonlit lake, audio-reactive curtains and a floating transport" width="1080">
</p>

Drag the waveform to seek, adjust the volume, save a favorite or click **Up next** to skip ahead. Press **Escape** with the controls visible or **V** to return to the playlist. Motion settings also apply here.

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

Press **J**, **⌘K** or **Ctrl+K** for **Jump to track**. Search across folders, including approximate title, artist and album matches. Move with the arrow keys, press **Enter** to play once or **Shift+Enter** to put the song next. Your playlist stays in order. Use **Now playing** to reveal the current track even when a filter hides it.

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
- Use the **…** next to the playlist name to rename, duplicate, sort or delete a list. Removing a playlist keeps the files and library entries. Choose **Music sources → New tracks** to send newly discovered songs from each folder to a specific playlist or **Library only**. Changing the destination keeps existing playlists intact.

### Move playlists between devices

1. Open **… → Export M3U8** beside the playlist name. The UTF-8 text file contains track labels and relative paths under the music folders. It contains no audio or launcher session addresses. Review the names before sharing it.
2. On the other device or profile, connect the same folders. Drop the playlist onto SignalCrate or choose **… → Import M3U**. The importer reads one UTF-8 M3U or M3U8 file up to 4 MiB.
3. Check the match counts, name the list and choose **Import**. SignalCrate uses matching paths and unique filenames from the current library, keeps the first occurrence of each track and skips ambiguous entries. File and SMB addresses are matched locally. It never connects to a server named in the playlist.

## 🎛️ Make a queue

- Open a track’s **…** menu to play it next, move it to the end of the queue or add it to another playlist. **Up next** shows the upcoming order. Select any entry to jump to it.
- Drag upcoming tracks into place, use the track menu or press **Alt + ↑** or **Alt + ↓**. A **Play next** label marks priority entries. Moving a track into or out of that group changes its priority.
- **Save** sends the upcoming order to a playlist. New playlists keep this order. Existing playlists receive tracks they do not already contain. Remove selected tracks or **Clear** the queue without changing the original playlist. **Undo** restores the most recent queue edit until playback advances or the queue changes again.
- Click a heart to keep a track in **Favorites**. Open the Favorites tab to play them in order.
- Use **Filter by folder** to browse a directory within a playlist. Start a track there to queue that folder. Select **All folders** and start a track to play across the entire playlist again.
- Choose **1×** to change speed, loop a section or set a sleep timer.
- Click the profile name to create another profile. Each keeps its own playlists, favorites, queue, EQ, volume, skin and playback position.

Use Space to play or pause, ← and → to seek five seconds, N and P to change songs, F to favorite, M to mute and / to search. Drag playlist rows to reorder them or use Alt + ↑ and Alt + ↓ on a focused row.

### Repeat a section

Open **Playback settings** with the speed button. Start a track, mark **A**, then mark **B** at least half a second later. SignalCrate returns to A and repeats that section. You can also set both marks while paused and press Play when ready.

Use `[` and `]` to mark the points on the main player, in the listening room or in the pop-out. Use `\`, choose **Clear loop**, seek outside the completed loop or change tracks to clear the markers. The loop follows playback speed and stays local to this session. Browser seeking and network buffering can affect the exact transition.

## ☁️ Play from Google Drive

Choose **Add folder or files → Google Drive**. If you use Google Drive for desktop, select **Drive for desktop** and pick your music folder. Leave **Include subfolders** on to include nested albums.

For direct access, connect with Google and choose **My Drive**, **Shared with me**, **Shared drives** or paste a folder link. Use **Explore this folder** to preview music before adding it. Audio streams on demand. Reconnect in **Music sources** after reloading.

Direct sign-in needs a Google OAuth web client for the site. The [Google Drive guide](docs/google-drive.md) covers setup, permissions and the desktop option.

## 📁 Play from a PC or NAS

1. On macOS, open Finder and choose **Go → Connect to Server**. Enter an address like `smb://home-nas/Music`. On Windows, open the share in File Explorer or map a network drive.
2. Drag the parent music folder from Finder or File Explorer onto the player. Alternatively, choose **Add folder or files → Choose a local or network folder** when available. If the system disables Open, cancel and choose **Use browser folder picker** or drag the folder directly onto the player.
3. Click a track to play it. Leave the source computer connected. Use **Music sources** to refresh or reconnect the folder.

The **Include subfolders** setting is on by default. Uncheck it before adding a folder to include only files immediately inside it. A shallow refresh keeps existing nested entries. If a folder is temporarily unreadable, SignalCrate keeps its playlist entries so you can reconnect it later.

Desktop Chrome and Edge support a read-only folder picker. Other browsers may use a folder picker labeled “Upload.” That label describes how the browser grants access to the files. SignalCrate does not send those files to a server. To avoid the prompt, choose individual files or use the read-only picker. For individually selected files, use **Choose individual files** after reloading. If two shares have folders with the same name, choose distinct folder names to distinguish them.

### If the browser blocks the folder on macOS

Use the [Mac launcher](https://github.com/dmoliveira/signalcrate-music-player/releases/latest/download/SignalCrate-Mac.zip). It runs the same player on your Mac and reads the selected folder through the operating system. It needs Node.js 24 or newer.

1. Mount the SMB share in Finder. Expand the ZIP and open **SignalCrate.command**. Choose the parent music folder when macOS asks. The launcher opens a local player and makes top-level tracks available while it scans subfolders.
2. If the picker is unavailable, open Terminal, drag **SignalCrate.command** into the window, type a space, drag the music folder into the same window and press Return. From a built checkout you can also run `./SignalCrate.command "/Volumes/Music/Albums"`.
3. Keep the Terminal window open while listening. Use **Music sources → Stop local launcher** or press Control-C in Terminal to stop the local server.
4. To reopen a running launcher from GitHub Pages, choose **Music sources → Open local player**, then **Connect mounted folder**. The local player keeps its profiles separately from the public site. Choose **Refresh** beside a folder in **Music sources** to pick up changes on the share.

### Create a playlist from a mounted folder

1. Open **Add folder or files → Explore** beside the folder. Leave **Include subfolders** on to search nested albums. **Use folder** adds the whole collection instead.
2. Choose **Browse folders** to narrow the selection. Filter by format, search, or select a repeated filename such as `master` to find matching versions across albums. Previewing the list reads filenames and leaves your library untouched.
3. Choose the active playlist or **New playlist**, then confirm. SignalCrate indexes the folder in Library and adds only matching tracks to the playlist. Existing tracks are skipped. Use **Manage → Build from library** to make more playlists from indexed music on the web or Mac.

The first scan reads up to four folders at a time and shows progress in the player. Select **Cancel scan** to stop. Tracks from the initial top-level preview can still play. Reopening the player can reuse a complete index of filenames and stream addresses for up to two minutes if the top folder’s modification time is unchanged. For changes deep inside the share, use **Refresh** in **Music sources** to scan immediately. Stopping the launcher releases the index. The launcher loads its small interface bundle into memory once at startup. If a mounted share stalls later, the player and Radio can still open. The folder must be mounted when you start the launcher. Restart it to pick up a new version.

The launcher listens on `127.0.0.1:4187` and serves audio only from folders you select. Use **New playlist** before **Add folder or files** to collect a new share in its own list. The Mac launcher opens a native folder chooser. Select the folder itself, even if individual songs appear gray. Keep each mounted folder name unique. Extra folders reconnect on reload while the launcher runs. Choose them again after a restart. Use **Manage** to switch, rename, duplicate, sort, export or delete playlists. It streams the files using byte ranges. The public page opens a separate local tab for playback.

## Loading progress

Slow reads show the current file or folder. A folder scan counts completed folders against those discovered so far. The total can grow as new subfolders appear. For a network read, the percentage and time estimate refer to the current audio block. A browser-managed file can show how much audio is buffered. Live radio and requests with unknown totals show elapsed time.

## 🗃️ Playback cache

Click the memory counter at the bottom of the player. The default is **8 MiB per player tab**, cleared on track change. Choose **Off**, 1, 2, 4, 8, 16, 32, 64 or 128 MiB. The gauge separates the current song from earlier tracks. It also shows the time buffered ahead, blocks reused and any automatic retries.

- To keep memory use low, leave **Clear when changing tracks** on. You can change the cap while a song is playing.
- For frequent replay, turn automatic clearing off. Release any of the four most recently cached earlier tracks individually, or use **Clear earlier** to keep only the current track.
- **Clear cache** releases all retained audio. Further reads may fill the cache again. Set the cap to **Off** to keep it empty.

<p align="center">
  <img src="docs/cache.jpg" alt="Playback cache with per-track memory, buffered time and controls for releasing audio" width="900">
</p>

On the Mac launcher, **Network reads** combines adjacent 128 KiB blocks into a single request. Start with **512 KiB**. Choose **128 KiB** for frequent skips or **1 MiB** for longer sequential reads. A read can deliver the first block immediately. If the share stalls, SignalCrate tries once more from the first unfinished block. Use **Retry** to restart from the current position or skip to another song.

A service worker keeps encoded audio blocks in RAM. The cap applies to those retained blocks. Current network requests, decoded audio and browser and operating system buffers are separate. If the browser unloads the worker, its cache disappears. The next read can reconnect to the active source in the same tab. If workers are unavailable, local playback uses a direct file or stream URL. Direct Google Drive playback requires a service worker.

## 🔊 What gets saved

SignalCrate saves profiles and playlist metadata in IndexedDB, with a browser storage fallback. Existing profiles migrate automatically. Supported browsers can also keep folder handles in IndexedDB. Your audio files stay at their original locations. Clearing site data removes local profiles and saved permissions. If another tab has saved a newer library, the older tab warns you before it can overwrite those changes. Back up anything you want from that tab, then reload.

### Move a profile between the web player and the Mac launcher

1. Click the profile name and choose **Back up**. Keep the JSON file private. It includes relative filenames, folder names, Drive file and folder IDs for connected Drive sources, track metadata, playlists, favorites, recent history, the queue, playback position, your sound presets and preferences.
2. In the destination player, open **Profiles → Restore** and select the backup (up to 24 MiB). Review the counts, choose a unique name and click **Restore copy**. Your current profile stays active.
3. Switch to the restored profile, open **Music sources** and reconnect the same folders or files. Music, artwork, cached audio, folder permissions, radio bookmarks and temporary launcher addresses stay out of the backup.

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

To check the built player in Chromium and WebKit, run `npx playwright install chromium webkit` once and `npm run test:browser` after building. The browser suite uses loopback origins, synthetic test signals and disposable folders. It also checks selective import, reload, folder disconnection, retry and Google Drive playback with simulated Google responses. It needs no real station, library or account.

The Vite build uses relative asset paths for GitHub Pages. The [Pages workflow](.github/workflows/pages.yml) tests and builds each push to main, then deploys the static site from `dist/`.

## 📦 Releases

[by DMZ](https://dmoliveira.github.io/my-cv-public/cv/human/) · [GitHub](https://github.com/dmoliveira/signalcrate-music-player)

See the [release notes](RELEASE_NOTES.md), [v0.11.0 checks](docs/validation-v0.11.0.md), [v0.10.0 verification and cache measurements](docs/validation-v0.10.0.md) and [published releases](https://github.com/dmoliveira/signalcrate-music-player/releases).
