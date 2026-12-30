# Play music from Google Drive

## Use a mounted folder

1. Sign in to Google Drive for desktop on macOS or Windows. In its preferences, choose **Stream files** if you want Google to fetch files on demand.
2. In SignalCrate, choose **Add folder or files → Google Drive → Drive for desktop**. Select a music folder in Finder or File Explorer. Leave **Include subfolders** on to include albums below it.
3. On macOS, if the browser disables Open, use the [Mac launcher](https://github.com/dmoliveira/signalcrate-music-player/releases/latest/download/SignalCrate-Mac.zip). Launch it with the mounted music folder and use **Explore** to preview the folder.

The desktop app handles its own cache. SignalCrate's playback cache controls the audio retained by the player.

[Google Drive for desktop](https://support.google.com/drive/answer/10838124) · [Stream or mirror files](https://support.google.com/drive/answer/13401938)

## Connect directly in a browser

Use **Add folder or files → Google Drive**. When the site has a Google web client configured, choose **Connect Google Drive** and **Continue with Google**. Otherwise open **Set up browser access** and enter a public OAuth web client ID registered for this site. The client ID identifies the app. Use the Google window to choose your account.

Google's read-only permission covers the account. SignalCrate lists folders as you browse and scans the folder you choose. Select **My Drive**, **Shared with me**, **Shared drives** or paste a Google Drive folder link. Choose **Explore this folder** to preview filenames. Turn off **Include subfolders** to scan the top level only.

Choose a subfolder, search or filter by audio format. Add the matches to the current playlist or create a new one. SignalCrate indexes all playable tracks found in the selected folder in Library. The first track starts when you choose it. A preview only requests metadata.

Use **Music sources → Refresh** to check for updates. Set **New tracks** to a playlist or **Library only**. Disconnecting clears the Drive session and playback cache. After a reload or expiration, choose **Reconnect** beside the folder. A link that needs a resource key may need to be opened again using the original link.

Drive shortcuts, Google documents and files that disallow downloading are skipped. The browser must support the audio format and service workers. Use Drive for desktop if the browser blocks a worker or your organization restricts Google sign-in.

## Privacy

Direct access uses Google Identity Services and the Drive API in your browser. SignalCrate requests audio ranges from Google when playing or seeking. The player keeps the access token in memory and sends it in authorization headers. It saves folder and file IDs, relative filenames, tags and playlist information in your local profile. These identifiers can also appear in profile backups. Keep backups private. Access tokens, resource keys and the audio itself stay out of backups.

The player only loads Google sign-in when you opt in. Disconnect asks Google to revoke the token. You can also manage connected apps in your [Google account](https://myaccount.google.com/connections).

## Configure an installation

1. Enable the Google Drive API in a Google Cloud project. Configure the Google Auth Platform consent screen, audience and test accounts. Request the read-only scope `https://www.googleapis.com/auth/drive.readonly`.
2. Create an OAuth **Web application** client. Add the exact origin of the player under **Authorized JavaScript origins**. For this Pages site use `https://dmoliveira.github.io`. For the Mac launcher use `http://127.0.0.1:4187`. For local development use the actual Vite origin. Origins exclude the repository path.
3. For GitHub Pages, set the public repository Actions variable `GOOGLE_DRIVE_CLIENT_ID` and rerun the Pages workflow. For a local build, set `VITE_GOOGLE_DRIVE_CLIENT_ID` before running `npm run build`. Only the public client ID belongs in the frontend.
4. Test with an allowed account before sharing. Google classifies Drive read-only as restricted. Public sign-in depends on Google's eligibility rules and verification for this scope. A testing client only works with authorized testers. Drive for desktop remains available independently.

[Web client setup](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid) · [Drive scopes and verification](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) · [Google Drive API terms](https://developers.google.com/workspace/drive/api/terms)
