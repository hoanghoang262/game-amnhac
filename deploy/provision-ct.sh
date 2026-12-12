#!/usr/bin/env bash
# Runs INSIDE CT 30023 (as root). Idempotent. Inputs: BUN_VERSION, CF_ACCESS_TEAM_DOMAIN, VONHAC_TRUSTED_PROXIES env, /root/vonhac.service (unit file).
set -euo pipefail
: "${BUN_VERSION:?BUN_VERSION required}"
: "${CF_ACCESS_TEAM_DOMAIN:?CF_ACCESS_TEAM_DOMAIN required}"
: "${VONHAC_TRUSTED_PROXIES:?VONHAC_TRUSTED_PROXIES required}"

export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq curl unzip ca-certificates >/dev/null

# Bun pinned, in /usr/local/bin (readable by every user)
if [ "$(/usr/local/bin/bun --version 2>/dev/null || true)" != "$BUN_VERSION" ]; then
  case "$(uname -m)" in x86_64) arch=x64 ;; aarch64) arch=aarch64 ;; *) echo "arch?" >&2; exit 1 ;; esac
  tmp=$(mktemp -d)
  base="https://github.com/oven-sh/bun/releases/download/bun-v${BUN_VERSION}"
  curl -fsSL "$base/bun-linux-${arch}.zip" -o "$tmp/bun-linux-${arch}.zip"
  curl -fsSL "$base/SHASUMS256.txt" -o "$tmp/SHASUMS256.txt"
  # verify the zip against the release checksum list; abort on mismatch
  (cd "$tmp" && grep " bun-linux-${arch}.zip\$" SHASUMS256.txt | sha256sum -c -)
  unzip -q "$tmp/bun-linux-${arch}.zip" -d "$tmp"
  install -m 0755 "$tmp"/bun-linux-*/bun /usr/local/bin/bun
  rm -rf "$tmp"
fi

id vonhac >/dev/null 2>&1 || useradd --system --home /opt/vonhac --shell /usr/sbin/nologin vonhac
install -d -m 0755 -o root -g root /opt/vonhac /opt/vonhac/releases
install -d -m 0750 -o vonhac -g vonhac /var/lib/vonhac

install -m 0644 /root/vonhac.service /etc/systemd/system/vonhac.service

# systemd reads EnvironmentFile as root before dropping to User=, so root:root 0600 works.
if [ ! -e /etc/vonhac.env ]; then
  secret=$(head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')
  umask 077
  cat > /etc/vonhac.env <<ENV
VONHAC_ENV=production
PORT=3000
VONHAC_HOST=0.0.0.0
VONHAC_DB=/var/lib/vonhac/vonhac.sqlite
VONHAC_WEB_DIR=/opt/vonhac/current/apps/web/dist-platform
CF_ACCESS_TEAM_DOMAIN=${CF_ACCESS_TEAM_DOMAIN}
# placeholder: teacher area stays closed (fail-closed) until the Access app exists
CF_ACCESS_AUD=pending-nestd-access
SESSION_SECRET=${secret}
# placeholder that matches nobody; replace with the teacher Gmail list
VONHAC_TEACHER_EMAILS=pending@example.invalid
VONHAC_TRUSTED_PROXIES=${VONHAC_TRUSTED_PROXIES}
ENV
fi
chown root:root /etc/vonhac.env
chmod 0600 /etc/vonhac.env

systemctl daemon-reload
systemctl enable vonhac >/dev/null 2>&1
echo "provisioned: bun $(/usr/local/bin/bun --version)"
