# Boombox

**A private, audio-only listening room for you and your friends.**

Create a room, share the code, paste YouTube links, and everyone hears the same track in sync — no video, no signup, no drift. Boombox is a small self-hostable web app: a React client talks to a Node/Socket.io server that extracts audio with `yt-dlp` and `ffmpeg` and streams it to every listener.

![Boombox home page](docs/home.png)

## Features

- **Real-time sync** — an authoritative server position keeps every listener together; clients correct drift automatically.
- **Shared queue** — add up to 10 links at once, or import a YouTube playlist (first 10 playable tracks). Vote tracks up, reorder the queue, and remove your own additions.
- **Playback controls** — the host can play/pause, seek, and skip; guests can be granted skip and reorder rights. Played tracks land in a "Played previously" history with one-click replay.
- **Live chat** and presence alongside the queue.
- **Room privacy & moderation** — hosts can lock a room, require a join passcode, and remove listeners. Reconnecting members keep their spot via server-issued tokens.
- **Installable PWA** — a hand-written service worker caches the app shell and static assets for offline launches; audio and socket traffic is never cached.
- **Themeable UI** — dark/light mode and four accent colors, persisted locally.

## Tech stack

| Layer | Tech |
| --- | --- |
| Client | React 19, Vite, TypeScript, Tailwind CSS 4, socket.io-client, dnd-kit, lucide-react |
| Server | Node.js, Express, Socket.io, TypeScript (run with `tsx`) |
| Media | `yt-dlp` (via `yt-dlp-exec`) for metadata and audio, `ffmpeg` for MP3 transcoding, HTTP Range streaming |

This is an npm workspaces monorepo with two packages (`client`, `server`) and a shared event/type contract in `shared/types.ts`.

## Getting started

Requirements (dev): Node 20+ and `ffmpeg` on your `PATH`. `yt-dlp` is installed automatically by the `yt-dlp-exec` npm package.

```bash
npm install
npm run dev
```

- Client: http://localhost:5173
- Server: http://localhost:3001

Open the client in two browsers (or two tabs with different names), create a room in one, and join with the code in the other.

### Production build

```bash
npm run build   # type-checks both packages and builds the client
npm start       # Express serves client/dist on port 3001
```

## Configuration

The server reads these environment variables:

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3001` | HTTP and WebSocket port |
| `YOUTUBE_COOKIES_FILE` | — | Path to a Netscape `cookies.txt` for `yt-dlp` (helps with YouTube bot checks on cloud hosts) |
| `YOUTUBE_PROXY` | — | Proxy URL for `yt-dlp`, e.g. `socks5://host:1080` or `http://user:pass@host:port` |

In development the Vite dev server proxies `/api` and `/socket.io` to port `3001`.

## How it works

- **Room state** lives in memory on the server: participants, current track, queue, votes, history, chat, and an authoritative playback position.
- **Playback sync** — clients use a plain `<audio>` element and correct drift whenever they are more than two seconds from the server's expected position.
- **Audio pipeline** — `yt-dlp` resolves metadata and extracts audio-only; `ffmpeg` transcodes it to MP3; Express streams it with HTTP Range support so seeking works. Extracted audio is cached under `server/.cache/audio`.
- **Readiness** — each queue item exposes an `audioStatus` (`loading` / `ready` / `error`) so the UI can show when a track is ready to play.
- **Media Session API** — the browser's system media controls reflect the current track.
- **Reconnection** — rooms survive for 60 seconds after the last person disconnects so brief reconnects can rejoin.
- **Privacy** — hosts can lock a room and/or set a passcode. The server issues each member a private token so reconnecting listeners and the host keep their place, even while a room is locked; kicking revokes the token.
- **Rate limits** — chat and track submissions are rate-limited per listener.
- **Caching** — the service worker caches only the app shell and static assets; audio streams (`/api/audio/*`) and live sockets (`/socket.io/*`) are never cached.

## Project structure

```
client/          React + Vite app (components, hooks, styles, PWA assets)
server/          Express + Socket.io server (rooms, YouTube, audio pipeline)
shared/          TypeScript types shared by both packages
deploy/          EC2 + Caddy deployment script and notes
docs/            Screenshots used in this README
```

### HTTP API

- `GET /api/health` — returns `{ "ok": true }`
- `GET /api/audio/:id` — streams the cached/transcoded MP3 with Range support

Everything else happens over Socket.io. See `shared/types.ts` for the full client/server event contract.

## Deployment

See [`deploy/README.md`](deploy/README.md) for a full walkthrough of running Boombox on a single Ubuntu EC2 instance behind Caddy with automatic HTTPS.

## Notes & limitations

- Room state is in memory: running more than one server process is not supported, and a restart clears active rooms.
- Audio extraction depends on YouTube's current formats and can occasionally break; the player shows a clear error when it does.
- Boombox has no user authentication. Lock/passcode, host removal, and rate limits are best-effort controls for a trusted group; anyone who can reach the app can create a room and trigger server-side downloads.
- Intended for private use with friends. Extracting YouTube audio may violate YouTube's terms of service.