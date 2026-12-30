# Radio, audio links and music sites

Press **R** or choose **Radio**. The player keeps online listening separate from the file library. You can use Radio with no files connected. Drop an HTTPS link onto the main player to review the address without opening it. You can also drop a station list. If an M3U contains both local files and online addresses, choose **Review online links separately** in the import preview to see the online entries.

| What you have | Choose | What happens |
| --- | --- | --- |
| A station's public HTTPS stream | Live radio | Play joins the broadcast. Pause closes the connection. Play rejoins at the live point. |
| An HTTPS link to a single recording | Audio file | Play opens the recording. The timeline becomes available when the host reports a finite duration. Seeking depends on the browser, format and server. |
| A music page with its own player | Website | Open launches the site in a new tab. The site controls playback and any sign-in. |
| A radio directory ending in `.m3u` or `.pls` | Live radio → Preview | Review the links and choose an entry. Its address and name appear in the form. Save or Play is a separate step. |
| A local M3U, M3U8 or PLS radio directory | Open M3U or PLS | Choose a text file and review its entries. For a playlist of files on your computer, use the playlist menu instead. |

## OC ReMix Radio

Press **R** and choose **Play** on OC ReMix Radio. You can also paste or drop the [Rainwave channel link](https://rainwave.cc/ocremix/) and choose **Play**. Use the bookmark button to keep the station in your profile. **Website** opens the channel page in a new tab.

SignalCrate uses Rainwave's [public station directory](https://rainwave.cc/api4/stations) and [station 2 playlist](https://rainwave.cc/tune_in/2.mp3.m3u) for the HTTPS MP3 relay. If playback fails to start, browsers with Vorbis support can try the Ogg relay once. Direct playback offers volume and transport controls. The equalizer and meters require access to the audio signal.

During playback, SignalCrate reads the current song and artist from the [Rainwave API](https://rainwave.cc/api4/). The displayed song may change before the browser's buffered audio catches up. Pause and Return stop these requests. The station still plays if metadata is unavailable.

## Switching and saving

- **Return to local music** closes the online player. Your previous track stays paused at the saved point. Press **Play** when you want to continue. If you pick a file while listening online, the file takes over.
- Previous and Next in Radio cycle through saved audio sources, skipping website links. The file queue and its history stay separate. A finished audio link stops. A broken stream offers **Retry**. A connection that cannot start or remains stalled for 18 seconds is closed. Retrying is always a fresh, deliberate action.
- **Save** adds an address to the current profile. Use the pencil to edit a name or replace the address. The × in the address field starts a fresh entry. Removing a bookmark leaves the currently playing session alone.
- Keep credentials out of the form. Save **public links only**, since even a URL path can contain private data. Addresses with a query or fragment are for one-time use. A profile can hold up to 200 public bookmarks. Portable profile backups omit the list. Reloading never reconnects a station automatically.
- The web player and the Mac launcher have separate profiles. Opening either does not contact saved stations. **Play**, **Preview** and **Open** contact the chosen host, which can see ordinary browser requests from your device.

## What the browser can play

A direct link must return audio the browser supports. An HTML player page, login challenge or unsupported codec can look like a broken stream. Choose **Website** to open the publisher’s own player. Use only recordings and services you have permission to access.

For other stations, the first connection requests [cross-origin media access](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/crossorigin) for the equalizer, effects and visualizers. If it fails to start, the tuner can try an ordinary media element once. **Direct playback** keeps transport and volume controls available, subject to browser support. Effects and level meters stay off because the browser has not exposed the signal. If the host sends an unsupported stream, use its website.

The browser manages online buffering. The playback cache and its size limit apply to files and mounted folders. Online audio never enters that cache, the Mac launcher or a SignalCrate proxy.

## Station lists

A preview reads at most 256 KiB and offers at most 200 distinct entries. It keeps the station title, recognizes positive durations as recordings, and skips unsupported addresses, duplicates and nested M3U or PLS lists. Only absolute URLs are considered. The browser sends one request for a pasted list, omits credentials, rejects redirects and cancels after 12 seconds. A host can block that read. You can open a downloaded list locally instead. Previewing a list never follows the entries.

A streaming HLS manifest uses M3U8 syntax too. SignalCrate does not turn media segments into stations. Use a direct manifest URL on a browser with native support. A local directory with ordinary station addresses can still use the M3U8 extension.

## Adding a provider

The source types deliberately separate the user’s choice from transport.

1. Add a curated website shortcut to the directory in `src/online.ts`. Keep the art local. A site that offers only a web player needs no audio adapter.
2. For an authorized feed, translate its documented public entries into `Station` values through `makeStation`. Show a preview before connecting. Never store playback tokens, crawl the page for media or pass links through the SMB launcher.
3. Route direct sources to `Tuner`. It owns a single disposable connection. The rest of the player consumes `Broadcast` state, including live duration, buffering, failure and processing availability. A provider that needs its own SDK would require an explicit integration with its own permissions, playback controls and cleanup.
4. Test with a second loopback origin and synthetic audio. Cover cancellation, CORS restrictions, profile reload, saved URL privacy, queue preservation and returning to a paused file. See [the browser checks](../tests/browser.mjs).

During local development the address validator also accepts HTTP loopback URLs outside the launcher port. Network stations use HTTPS.
