# SignalCrate v0.15.0

- 📻 Press **R** and choose **Play** on **OC ReMix Radio** to listen to Rainwave in SignalCrate. Paste the channel link or use the bookmark button to save the station.
- 🎵 The player shows Rainwave’s current song and artist when available. Pause disconnects the stream and Return brings back your local track.
- ⏳ Slow loading shows the file or folder, progress and an estimated time for known work. For live connections, the bar shows elapsed time.

[Radio guide](https://github.com/dmoliveira/signalcrate-music-player/blob/v0.15.0/docs/streaming.md) · [Web player](https://dmoliveira.github.io/signalcrate-music-player/) · [Mac launcher](https://github.com/dmoliveira/signalcrate-music-player/releases/download/v0.15.0/SignalCrate-Mac.zip)

# SignalCrate v0.14.0

- ☁️ **Add folder or files → Google Drive** opens music from Drive for desktop or a configured Google web client.
- 📁 Browse My Drive, shared folders and shared drives, or paste a folder link. Include nested albums by default. Preview, search and build a playlist before streaming.
- 🎵 Drive playback uses the same bounded memory cache, equalizer and controls as local tracks. Reconnect from Music sources after a reload.

[Google Drive setup and privacy](https://github.com/dmoliveira/signalcrate-music-player/blob/v0.14.0/docs/google-drive.md) · [Web player](https://dmoliveira.github.io/signalcrate-music-player/) · [Mac launcher](https://github.com/dmoliveira/signalcrate-music-player/releases/download/v0.14.0/SignalCrate-Mac.zip)

# SignalCrate v0.13.0

- 📁 Choose **Add folder or files → Explore** beside a mounted folder to browse subfolders, filter by format or repeated filename, and add just the matches to a playlist. Preview reads the index without requesting audio.
- 🎵 Open **Manage → Build from library** to create a playlist from music you already indexed. Pick where future tracks go for each folder in **Music sources**.
- 🔄 Check scan times, refresh one folder, or retry after remounting a share. The Mac launcher checks the top folder before reusing an index and limits reuse to two minutes.
- 🎛️ Try **Cobalt**, **Dusk** or **Mono** in Skins. Choose **Cascade** for a rolling spectrum or watch individual frequency bands light up on the equalizer.

[Web player](https://dmoliveira.github.io/signalcrate-music-player/) · [Mac launcher](https://github.com/dmoliveira/signalcrate-music-player/releases/download/v0.13.0/SignalCrate-Mac.zip)

To update an existing Mac installation, stop the previous launcher before opening the new one. Reopening a running launcher takes you to Add music.

# SignalCrate v0.12.1

- **Add folder or files** and Play on an empty list now show an in-player choice before opening a system picker.
- In the local player, select **Use folder** beside a mounted source to add its tracks directly to the current playlist. Repeating the action skips duplicates.
- Only the individual files option opens a file-only dialog. Leave **Include subfolders** on for nested albums.

# SignalCrate v0.12.0

- 📁 **Add folder** now sits beside **Add files**. The updated Mac launcher lets you select another mounted SMB folder without replacing your first one. Subfolders are included by default. Each folder needs a unique name.
- 🎵 Choose **New playlist** to start empty or copy the active list. **Manage** shows your playlists and track counts alongside rename, duplicate, sort, export and delete controls.
- Download the new Mac ZIP and restart the launcher to use the native chooser. GitHub Pages uses your browser’s folder picker.

# SignalCrate v0.11.0

- 📻 Press **R** to open **Radio & streams**. Play a direct HTTPS station or audio file, save public addresses per profile, or open a music site in its own tab. Rainwave and OC ReMix have dedicated shortcuts.
- 🎚️ Stations that allow processing use your EQ, effects and meters. Other hosts can play in direct mode when supported. Pause disconnects live radio. **Return to local music** brings back your paused track and queue.
- 📄 Drop a link or station list onto the player, paste an M3U or PLS address, or open a downloaded station list. Choose an entry before playing or saving anything. Saved addresses stay out of profile exports.
- 📁 On the Mac, a stalled share no longer ties up delivery of the player interface. The launcher serves the bundled controls, artwork and Radio from memory. Music still streams on demand.
- 📼 Open the listening room with **V** and select **Tape**. The reels follow playback and seeking. Two analog meters track the left and right audio channels. Choose Tape in **Skins** for compact meters on the main and mini players.
- 🎨 Sixteen illustrated sleeves give tracks without artwork a consistent cover. Embedded art takes priority. Turn off **Illustrated covers** in Skins for the original fallback.
- 🔎 Press **J**, **⌘K** or **Ctrl+K** to search the full library. **Enter** plays the selection and **Shift+Enter** queues it next. **Now playing** locates the current song, even outside your filtered view. Click the duration to switch to remaining time.

Use direct links you have permission to play. Websites keep control of their own players. The browser manages online buffering separately from the file cache. Restart the Mac launcher from the updated download to use the new version locally.

[Web player](https://dmoliveira.github.io/signalcrate-music-player/) · [Mac launcher](https://github.com/dmoliveira/signalcrate-music-player/releases/download/v0.11.0/SignalCrate-Mac.zip) · [Radio guide](https://github.com/dmoliveira/signalcrate-music-player/blob/v0.11.0/docs/streaming.md)

# SignalCrate v0.10.0

- 🗃️ **Playback cache** shows memory by track, audio buffered ahead and retry activity. Clear an earlier song, release all earlier tracks, empty the cache or turn it off. The default stays at 8 MiB per tab with automatic clearing on track change. The ceiling is now 128 MiB.
- 📡 **Mounted folders** can use 128 KiB, 512 KiB or 1 MiB reads. The default 512 KiB setting used 16 range requests for an 8 MiB sequential test, down from 64. This measured request counts on the same fixture. Network speed depends on the share.
- 🧭 **Playback recovery** retries unfinished reads once, reconnects a discarded worker to its owning tab, and cancels unused requests after a skip. Drag the waveform to preview and release to seek once.
- 🌌 **Aurora** brings sound-reactive light to the deck and mini player. Open the listening room with **V**, choose **Aurora**, then press **H** for a view of the lake without controls. Click anywhere to bring them back.
- 🖱️ The themed cursor has a crisp tip and a tiny equalizer that responds to movement and clicks. It settles at rest and follows reduced-motion settings.
- 🎛️ **Up next** supports reordering, removing, clearing, saving and undoing queue edits. Your source playlist stays intact.
- 🔁 Use **Playback settings** or `[` and `]` to repeat a section. Press `\` or seek outside it to clear the loop.
- 💾 Open **Profiles** to back up playlists, favorites, queue, sound presets, playback position and preferences. Restore opens a preview and creates a separate profile. Reconnect music on the destination device. The JSON contains relative filenames, so keep it private.

Restart the Mac launcher with the new download for the mounted-folder changes. The cache limit covers encoded audio retained by SignalCrate. The browser and operating system manage their own playback buffers.

[Web player](https://dmoliveira.github.io/signalcrate-music-player/) · [Mac launcher](https://github.com/dmoliveira/signalcrate-music-player/releases/download/v0.10.0/SignalCrate-Mac.zip)

# SignalCrate v0.9.0

- 💿 Press **B** or choose **Browse** to explore folders and playlists as illustrated record sleeves. Find a collection by name or parent folder, then narrow its tracks with a second search.
- 🎲 **Fresh picks** draws up to 25 connected tracks outside your recent history. Use **New picks** to draw again. **Recent tracks** and **Favorites** keep familiar music close.
- 🎧 **Play**, **Play next** and **Save** work across the entire filtered selection, including later pages. Use **Up next → Exit mix** to return to the library.
- 🗂️ The Mac launcher scans up to four folders at once, shows folder and track counts, and lets you cancel a scan. Reopening the player can reuse the running launcher's last complete index. Choose **Music sources → Refresh local folder** after changing files on the share.

The index lives in launcher memory and holds names and stream addresses. Playback still reads audio on demand. Restart the Mac launcher with the new download to get the scan improvements.

[Web player](https://dmoliveira.github.io/signalcrate-music-player/) · [Mac launcher](https://github.com/dmoliveira/signalcrate-music-player/releases/download/v0.9.0/SignalCrate-Mac.zip)

# SignalCrate v0.8.0

- 🫧 **Liquid glass** brings translucent panels, rounded controls and highlights that follow your pointer. Combine **Classic**, **Liquid glass**, **Titanium**, **Walnut** or **Ceramic** with any of the six colors in **Skins**.
- 🌈 **Prism** turns the spectrum into mirrored contours of light. Click the meter to switch views, or press **V** and choose Prism in the listening room.
- 🎧 **Space** adds stereo reflections from a Studio, Chamber, Hall or Cathedral. Set the mix, then use the switch to compare. The effect runs locally and starts off.
- 🎛️ **Vocal**, **Lo-fi** and **Air** join the sound filters. **Reset EQ and sound** also clears the room effect.
- 🔉 Enable **Button sounds** in Skins for material-specific taps that respect player volume and mute.

Existing profiles keep their color and visualizer with the Classic finish. New profiles start with Graphite, Liquid glass and Prism. The pop-out follows the main player’s skin and uses the same stream.

[Web player](https://dmoliveira.github.io/signalcrate-music-player/) · [Mac launcher](https://github.com/dmoliveira/signalcrate-music-player/releases/download/v0.8.0/SignalCrate-Mac.zip)

# SignalCrate v0.7.0

- 💿 **Listening room** opens with the record button or **V**. Watch the stylus move across the grooves and the outer ring react to the music, or choose **Spectrum** or **Ribbon**. Press Escape to return.
- 🔎 **Play**, **Play next** and **Save** act on your search results. Playback keeps the matching order when you clear the field. Use **Up next → Exit search mix** to return to the source.
- 🎧 **Mini queue** lets you jump to one of the next 20 songs from the expanded pop-out. Both windows continue to share one stream and cache.
- 📁 **Import M3U** and **Export M3U8** are in the playlist menu. Preview matches, missing files, duplicates and ambiguous names before creating a new playlist. Audio stays in place.
- 🗂️ Send multiple selected tracks to the front of the queue together, in selection order.

[Web player](https://dmoliveira.github.io/signalcrate-music-player/) · [Mac launcher](https://github.com/dmoliveira/signalcrate-music-player/releases/download/v0.7.0/SignalCrate-Mac.zip)

# SignalCrate v0.6.0

- 🪟 **Pop out player** opens a compact remote for the current stream. Expand it for the spectrum and the next track. Dock it or close the window to keep listening in the main tab.
- 🎨 **Amber, Lagoon and Arcade** join Graphite, Silver and Ultraviolet. Preview all six, pick your visualizer independently and keep the same look in the mini player. Menus, hints and controls follow the skin.
- 🎛️ **Sound** adds Rock, Calm, Acoustic, Club and Tape filters with adjustable strength. Eight EQ presets, custom saved curves and a reset button give you finer control.
- 🔎 Search handles accents, punctuation, out-of-order words and typos. Press Enter to play the best match.
- 🗂️ Use **Library → Select tracks** to collect a range or a whole search across playlists. Duplicate, sort, rename and delete lists without affecting the originals on disk. Refreshing a share now updates its original playlist even while another is open.

[Web player](https://dmoliveira.github.io/signalcrate-music-player/) · [Mac launcher](https://github.com/dmoliveira/signalcrate-music-player/releases/download/v0.6.0/SignalCrate-Mac.zip)

# SignalCrate v0.5.0

- 📁 Choose **Music sources → Open local player** to connect to a running Mac launcher. The launcher opens top-level tracks while it scans subfolders. Stop the launcher from Music sources.
- 🎧 **Filter by folder** lets you browse a large playlist and play a single folder in order. Folder imports now use natural sorting and display readable titles.
- 🎨 Long titles scroll during playback. The artwork responds to the audio, cassette reels follow playback speed, and the active playlist row has a moving level indicator. Choose **Follow system**, **Always on** or **Off** for each profile.
- 💻 Narrow desktop windows keep the controls, equalizer and playlist side by side. Short windows use a tighter layout.

[Web player](https://dmoliveira.github.io/signalcrate-music-player/) · [Mac launcher](https://github.com/dmoliveira/signalcrate-music-player/releases/download/v0.5.0/SignalCrate-Mac.zip)

# SignalCrate v0.4.0

- 🎨 A redesigned player brings cover art, an animated wordmark, a peak-hold spectrum and a seek preview to all three skins. Compact mode keeps the essentials on screen.
- 🎧 Open a track’s menu to play it next, add it to the end of the queue or add it to another playlist. Save favorites and search by artist, album, title or file path.
- ⏱️ Adjust playback speed, set a sleep timer and use supported media keys. The player reads embedded artwork and tags as you listen.
- 📂 The Mac launcher rescans the mounted folder on refresh. An unreadable subfolder keeps its playlist entries while accessible folders update. The launcher also supports the adjustable memory cache when the browser provides a service worker.
- ⚡ Large playlists render only the visible rows and a small surrounding buffer. Existing browser profiles migrate automatically, including their playback positions.

[Web player](https://dmoliveira.github.io/signalcrate-music-player/) · [Mac launcher](https://github.com/dmoliveira/signalcrate-music-player/releases/download/v0.4.0/SignalCrate-Mac.zip)

# SignalCrate v0.3.0

- 🎛️ The logo responds to the audio, the cassette reels turn during playback, and the controls animate when used.
- 🖱️ The pointer matches the skin. The Skins menu lets you turn animations and the themed cursor off separately. Reduced motion follows your system preference.
- 💻 The optional Mac launcher opens a mounted music folder in a local copy of the player when the browser picker refuses it. It needs Node.js 24 or newer. See the README for instructions.
- 🔗 The footer shows the version, a link to DMZ’s human CV, and the GitHub project.

[Web player](https://dmoliveira.github.io/signalcrate-music-player/) · [Mac launcher](https://github.com/dmoliveira/signalcrate-music-player/releases/download/v0.3.0/SignalCrate-Mac.zip)

# SignalCrate v0.2.1

- 📁 Drag a mounted folder from Finder or File Explorer onto the player. SignalCrate reads nested folders and handles collections with more than 100 entries.
- 🎧 **Include subfolders** is enabled by default. Turn it off before importing or refreshing to scan only the selected folder's top level. The choice is saved per profile.
- 🔄 The Music sources dialog offers the standard browser folder picker alongside read-only access when supported. Use it or drag the folder if the native picker disables Open.

An SMB share still needs to be mounted and readable by the browser. Dropped folders may need to be selected again after a reload.

[Open SignalCrate](https://dmoliveira.github.io/signalcrate-music-player/) · [Source](https://github.com/dmoliveira/signalcrate-music-player)

# SignalCrate v0.2.0

- 📡 Play files from mounted network folders using read-only access where supported. The player reads requested ranges in 128 KiB chunks and uses a direct file URL when the streaming worker is unavailable.
- 🗃️ Choose a memory limit between 1 and 64 MiB, or turn the cache off. The default is 8 MiB per tab, with automatic clearing when the track changes. Use **Clear cache** in the playback cache panel to release retained audio chunks.
- 🎚️ The waveform builds from playback. It no longer requires a separate full-file read and decode.
- 🎨 The player now has a SignalCrate banner, four cassette states and a live EQ curve.

The size limit applies to SignalCrate's temporary audio cache. Browser playback buffers and operating-system caches are independent. Browsers without a read-only folder picker may still label folder selection “Upload.” Music is played locally.

[Open SignalCrate](https://dmoliveira.github.io/signalcrate-music-player/) · [Source](https://github.com/dmoliveira/signalcrate-music-player)

# SignalCrate v0.1.0

The first browser release plays local files and music from folders mounted on your computer, including shared folders on a home network.

- 🎧 Play, pause, seek, shuffle and repeat. Drag tracks into order and search within the active playlist.
- 🎚️ Adjust ten EQ bands and preamp gain, or choose a preset. Switch between a live spectrum and a ribbon visualizer.
- 🎨 Choose Graphite, Silver or Ultraviolet. Hide the EQ or playlist for a smaller player.
- 👤 Create local profiles with separate playlists, playback positions and preferences.
- 📁 Reopen a folder or refresh its contents. Select files again when browser permissions expire.

## Browser limits

Profiles belong to the current browser and device. The site stores playlist metadata and settings locally. It does not upload music or synchronize accounts. Use Finder or File Explorer to mount an SMB share first. Browser support determines whether the folder can be reconnected automatically or must be selected again.

The waveform preview is available for decodable files up to 24 MiB. Larger files still have a seek bar. Codec support depends on the browser.

[Open SignalCrate](https://dmoliveira.github.io/signalcrate-music-player/) · [Source](https://github.com/dmoliveira/signalcrate-music-player)
