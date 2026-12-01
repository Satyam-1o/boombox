# Boombox

A collaborative, audio-only listening room. Create a room, share the code, paste YouTube links, and everyone hears the same track in sync. Add up to 10 links at once or import a playlist (first 10 tracks). Played tracks stay visible in a "Played previously" section with a one-click Replay button. Hosts can lock a room, set a join passcode, remove listeners, and let guests manage the queue. Boombox is also an installable PWA with a cached app shell for offline launches.

![Boombox home page](docs/home.png)

## Run it

Requirements: Node 20+, `ffmpeg` available on `PATH`. `yt-dlp` is installed automatically by the `yt-dlp-exec` npm package.

```bash
npm install
npm run dev
```

- Client: http://localhost:5173
- Server: http://localhost:3001

Open the client in two browsers (or two tabs with different names), create a room in one, and join with the code in the other.

For a production build: `npm run build && npm start` (the Express server serves `client/dist` on port 3001).

## How it works

- Socket.io keeps room state in memory: participants, track, queue, votes, chat, and an authoritative playback position.
- Clients use a plain `<audio>` element and correct drift whenever they are more than two seconds away from the server's position.
- On the server, `yt-dlp` resolves link metadata and extracts audio-only, `ffmpeg` transcodes it to MP3, and Express streams it with HTTP Range support so seeking works. Extracted audio is cached in `server/.cache/audio`.
- Rooms live for 60 seconds after the last person disconnects so brief reconnections can rejoin.
- Hosts can lock a room (block new listeners) and/or set a passcode. The server issues each member a private token so reconnecting listeners and the host keep their place even while a room is locked. Chat and track submissions are rate-limited per listener.
- The client registers a service worker that caches the app shell and static assets only; audio streams (`/api/audio/*`) and live sockets (`/socket.io/*`) are never cached.

## Notes

- Audio extraction depends on YouTube's current formats and can occasionally break; a clear error is shown in the player when it does.
- This is intended for private use with friends. Extracting YouTube audio may violate YouTube's terms of service.
- Playlists import their first 10 playable tracks; paste at most 10 individual links at a time.
