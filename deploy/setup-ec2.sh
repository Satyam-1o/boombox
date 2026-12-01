#!/usr/bin/env bash
# Bootstrap a fresh Ubuntu EC2 instance for Boombox.
# Run from the repo directory: bash deploy/setup-ec2.sh
set -euo pipefail

DOMAIN="${DOMAIN:-boombox.satyyam.me}"
PORT="${PORT:-3001}"
REPO_URL="${REPO_URL:-https://github.com/Satyam-1o/boombox.git}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="${APP_DIR:-$(cd "$SCRIPT_DIR/.." && pwd)}"
APP_USER="${SUDO_USER:-$(id -un)}"
APP_GROUP="$(id -gn "$APP_USER")"

log() { printf '\n==> %s\n' "$*"; }

run_as_app() {
  if [ "$APP_USER" = "$(id -un)" ]; then
    bash -lc "$1"
  else
    runuser -u "$APP_USER" -- bash -lc "$1"
  fi
}

log "Installing system packages"
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get update
sudo apt-get install -y \
  nodejs ffmpeg python3 python-is-python3 ca-certificates curl git gnupg \
  debian-keyring debian-archive-keyring apt-transport-https

log "Installing Caddy"
if [ ! -f /usr/share/keyrings/caddy-stable-archive-keyring.gpg ]; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' \
    | sudo gpg --batch --yes --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
fi
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' \
  | sudo tee /etc/apt/sources.list.d/caddy-stable.list > /dev/null
sudo apt-get update
sudo apt-get install -y caddy

log "Installing yt-dlp"
sudo curl -fsSL \
  https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp \
  -o /usr/local/bin/yt-dlp
sudo chmod +x /usr/local/bin/yt-dlp

log "Preparing app directory: $APP_DIR"
sudo install -d -o "$APP_USER" -g "$APP_GROUP" "$APP_DIR"
if [ -d "$APP_DIR/.git" ]; then
  run_as_app "git -C '$APP_DIR' pull --ff-only"
else
  run_as_app "git clone '$REPO_URL' '$APP_DIR'"
fi

log "Installing dependencies and building"
run_as_app "cd '$APP_DIR' && YOUTUBE_DL_SKIP_DOWNLOAD=1 npm ci && npm run build"
sudo install -d -o "$APP_USER" -g "$APP_GROUP" "$APP_DIR/server/.cache/audio"

log "Preparing YouTube config"
sudo install -d -m 700 -o "$APP_USER" -g "$APP_GROUP" /etc/boombox
if [ ! -f /etc/boombox.env ]; then
  sudo tee /etc/boombox.env > /dev/null <<'EOF'
# Add one or both lines as needed, then restart boombox:
# YOUTUBE_COOKIES_FILE=/etc/boombox/cookies.txt
# YOUTUBE_PROXY=socks5://100.x.y.z:1080
EOF
fi
sudo chmod 600 /etc/boombox.env

log "Installing systemd service"
sed \
  -e "s|__USER__|$APP_USER|g" \
  -e "s|__APP_DIR__|$APP_DIR|g" \
  -e "s|__PORT__|$PORT|g" \
  "$SCRIPT_DIR/boombox.service" \
  | sudo tee /etc/systemd/system/boombox.service > /dev/null
sudo systemctl daemon-reload
sudo systemctl enable boombox
sudo systemctl restart boombox

log "Configuring Caddy for $DOMAIN"
sed \
  -e "s|__DOMAIN__|$DOMAIN|g" \
  -e "s|__PORT__|$PORT|g" \
  "$SCRIPT_DIR/Caddyfile" \
  | sudo tee /etc/caddy/Caddyfile > /dev/null
sudo systemctl enable caddy
sudo systemctl restart caddy

log "Done. Verify with: curl https://$DOMAIN/api/health"
