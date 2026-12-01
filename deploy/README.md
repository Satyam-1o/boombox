# Deploying Boombox to AWS EC2

Target: a single Ubuntu EC2 instance running the Node server behind Caddy at **https://boombox.satyyam.me**. Caddy handles HTTPS certificates automatically.

Room state is in memory, so this deployment runs **one** app process. A restart clears active rooms; that is expected.

## 1. Launch the EC2 instance

In AWS EC2:

- Image: **Ubuntu Server 24.04 LTS**
- Instance type: **t3.small** (2 vCPU / 2 GB)
- Storage: 20–30 GB EBS
- Security group inbound rules:

| Port | Source | Purpose |
|---|---|---|
| 22 | Your IP only | SSH |
| 80 | 0.0.0.0/0 | HTTP + Caddy certificate challenge |
| 443 | 0.0.0.0/0 | HTTPS |

- Allocate an **Elastic IP** and associate it with the instance. You will use this address in DNS.

## 2. Point DNS at the instance

The repo is public, and DNS for `satyyam.me` is managed at Namecheap. In Namecheap go to **Domain List → Manage → Advanced DNS** and add:

| Type | Host | Value | TTL |
|---|---|---|---|
| A Record | `boombox` | `<your Elastic IP>` | Automatic |

Do **not** change the existing `@` or `www` records — your portfolio stays at the root domain.

Wait a few minutes for DNS to propagate.

## 3. Install

SSH into the instance as `ubuntu`, clone the repo, and run the bootstrap script:

```bash
git clone https://github.com/Satyam-1o/boombox.git
cd boombox
bash deploy/setup-ec2.sh
```

The script installs Node 22, ffmpeg, Python, yt-dlp, Caddy, builds the client, and registers systemd services. To use a different domain or port:

```bash
DOMAIN=boombox.satyyam.me PORT=3001 bash deploy/setup-ec2.sh
```

## 4. Verify

```bash
curl https://boombox.satyyam.me/api/health
# {"ok":true}
```

Then open `https://boombox.satyyam.me`, create a room, add a YouTube link, and test with a second browser.

Check the media pipeline directly:

```bash
curl -H 'Range: bytes=0-99' -o /dev/null -w '%{http_code}\n' \
  https://boombox.satyyam.me/api/audio/dQw4w9WgXcQ
# 206
```

## 5. YouTube access (cookies / proxy)

YouTube often blocks EC2 IP ranges with a "Sign in to confirm you're not a bot" check. Boombox can pass a cookies file and/or a proxy to `yt-dlp`. Settings live in `/etc/boombox.env`, which is loaded by the systemd unit and is never committed to the repo.

### Using YouTube cookies (recommended)

1. Export `cookies.txt` from a browser where you are logged into YouTube (for example with the *Get cookies.txt LOCALLY* extension).
2. Copy it to the instance and install it securely:
   ```bash
   scp -i ~/.ssh/boombox-key.pem cookies.txt ubuntu@<elastic-ip>:/tmp/cookies.txt
   sudo install -m 600 -o ubuntu -g ubuntu /tmp/cookies.txt /etc/boombox/cookies.txt
   ```
3. Add this line to `/etc/boombox.env`:
   ```
   YOUTUBE_COOKIES_FILE=/etc/boombox/cookies.txt
   ```
4. Restart and verify:
   ```bash
   sudo systemctl restart boombox
   yt-dlp --cookies /etc/boombox/cookies.txt --print title --no-playlist --skip-download \
     https://www.youtube.com/watch?v=jNQXAC9IVRw
   ```
   It should print the video title instead of a bot-check error.

Use a dedicated/throwaway YouTube account for these cookies — they are effectively account credentials. Never commit the file or paste its contents in chat.

### Using a proxy instead

Set `YOUTUBE_PROXY` in `/etc/boombox.env`, for example:

```
YOUTUBE_PROXY=socks5://100.x.y.z:1080
```

HTTP proxies with credentials work too: `http://user:pass@host:port`. Both settings can be used together. Restart `boombox` after editing the file.

The config file is created empty by `setup-ec2.sh`, so the app keeps working without either setting.

## 6. Useful commands

```bash
sudo systemctl status boombox
sudo journalctl -u boombox -f

sudo systemctl status caddy
sudo journalctl -u caddy -f
```

Extracted audio is cached at `/home/ubuntu/boombox/server/.cache/audio`. To reclaim disk space:

```bash
find ~/boombox/server/.cache/audio -name '*.mp3' -mtime +7 -delete
```

## 7. Redeploying after a code change

```bash
cd ~/boombox
git pull --ff-only
bash deploy/setup-ec2.sh
```

The script rebuilds and restarts the app without reinstalling anything twice where possible.

## Troubleshooting

- **Caddy certificate fails**: confirm port 80 is open and the `boombox` A record resolves to the Elastic IP (`dig boombox.satyyam.me`).
- **App won't start**: check `journalctl -u boombox -f`. Verify `yt-dlp --version` and `ffmpeg -version` work.
- **Audio extraction fails**: YouTube often blocks EC2 IPs. Configure cookies or a proxy as described in section 5, then test the range request above; if it returns 502, the logs will show the yt-dlp error. Boombox enables Node as yt-dlp's JavaScript runtime automatically — if you see "No video formats found" or signature-solving warnings, confirm `node --version` works on the instance.
- **WebSocket issues**: Caddy proxies WebSockets by default; make sure you are using `https://` (not `http://`) in the browser.

## Security note

This is intended for private use with friends. Boombox now includes per-listener rate limits on chat and track submissions, and hosts can lock a room or require a join passcode. These are best-effort measures for a trusted group — there is still no user authentication, and anyone who reaches the app can create their own room and trigger server-side audio downloads. Extracting YouTube audio is also a terms-of-service gray area.
