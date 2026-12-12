# Deploying vonhac (applied to CT 30023 on 2026-12-11)

Target and surrounding steps (Proxmox CT 30023, nestd commits A and B, Cloudflare Access app) are in
[../docs/deploy.md](../docs/deploy.md). This folder holds the app-side artifacts.

| File | Purpose |
|---|---|
| `vonhac.service` | installed to `/etc/systemd/system/` (runs from `/opt/vonhac/current`) |
| `vonhac.env.example` | reference for `/etc/vonhac.env` (created by provisioning, never overwritten) |
| `provision.sh` / `provision-ct.sh` | idempotent first-time setup of the CT (run from the dev machine) |
| `site.env.example` | template for the local, git-ignored `site.env` |
| `ship.sh` | build, ship, switch, health-check, rollback |

## Commands (from the dev machine, repo root)
Site values (`PVE=root@<proxmox-host>`, `CF_ACCESS_TEAM_DOMAIN`, `VONHAC_TRUSTED_PROXIES`) are read from the git-ignored `deploy/site.env` (copy `deploy/site.env.example`); variables already set in the environment win. You also need an ssh key for the host.
```bash
deploy/provision.sh          # once, safe to repeat: apt curl/unzip/ca-certificates, Bun (= local `bun --version`) in /usr/local/bin,
                             # user vonhac, /opt/vonhac, /var/lib/vonhac (0750), unit, /etc/vonhac.env (root 0600, secret generated in the CT)
deploy/ship.sh               # bun run build:platform, tarball, release in /opt/vonhac/releases/<UTC timestamp>,
                             # bun install --production --frozen-lockfile --filter @vonhac/api, symlink /opt/vonhac/current, restart,
                             # health check; an unhealthy release is deleted and the previous one restored. A healthy release gets a `.ok` marker;
                             # the live release plus the last 3 `.ok` releases are kept
deploy/ship.sh --rollback    # switch to the newest `.ok` release older than the current one; if that is unhealthy, switch back and exit non-zero
```
Staging files live in `/root/vonhac-ship` on pve and are removed after each run. Health checks run inside the CT: pve has no route to the dmz subnet , so `curl <ct-ip>:3000` from pve times out; reach it from the cloudflared CT.

## Current state
- CT 30023 Debian 13, Bun pinned to the dev version, hardened unit works as is (nesting=1, no `226/NAMESPACE`, no drop-in needed).
- `/etc/vonhac.env` holds placeholders: `CF_ACCESS_AUD=pending-nestd-access` and `VONHAC_TEACHER_EMAILS=pending@example.invalid`, so the teacher area is closed (fail closed). Replace both with `sed`/an editor in the CT, then `systemctl restart vonhac`. `SESSION_SECRET` was generated in the CT.
- Route live: `vonhac.hoangnh.online` -> `vonhac:3000` (nestd commit c967157c, no `access:`). Teacher area stays closed until the Access app exists and the placeholders above are replaced.
- Bun is installed from the official release, checked against its `SHASUMS256.txt`.

## Manual reference (what the scripts do)
1. `apt install -y curl unzip ca-certificates`; Bun to `/usr/local/bin/bun`.
2. `useradd --system --home /opt/vonhac --shell /usr/sbin/nologin vonhac`
3. Release tree under `/opt/vonhac/releases/<ts>` (root-owned, read-only for `vonhac`), `current` symlink.
4. `/etc/vonhac.env` root:root 0600 (systemd reads `EnvironmentFile` as root before dropping to `User=vonhac`).
   `VONHAC_TEACHER_EMAILS` is the teacher allow-list: Access lets any Google account in, the app decides who is a teacher. Changing it needs `systemctl restart vonhac`.
5. `systemctl enable --now vonhac`. `StateDirectory=vonhac` keeps `/var/lib/vonhac` (SQLite, WAL) owned by `vonhac`.
6. Check inside the CT: `curl 127.0.0.1:3000/api/health` returns `{"status":"ok","service":"vonhac-api"}`; `journalctl -u vonhac -f`.

The service fails fast (exit, logged reason) when a required variable is missing or `VONHAC_DEV_TEACHER_EMAIL` is set.
Schema migrations run at start (`PRAGMA user_version`). Back up `/var/lib/vonhac` (PBS backup job `vonhac`); the `-wal` and `-shm` files belong with the database.

## Network isolation
Do not hand-write `/etc/pve/firewall/30023.fw`: nestd manages guest fences from the design's `flows` section and alerts on hand-written rules (`fence.hand_rules`, at most 0). Isolation of CT 30023 comes from nestd flows once the dmz zone is added to `drop_in`. Until then the app's own protections apply: `Cf-Connecting-Ip` is trusted only from `VONHAC_TRUSTED_PROXIES` (the cloudflared peer), and every `/gv` and `/api/gv` request needs a valid Access JWT (fail closed).

## systemd sandbox in an unprivileged LXC
`PrivateTmp`, `PrivateDevices`, `ProtectSystem`, `ProtectKernel*` and friends use mount namespaces. In an unprivileged LXC without `nesting=1` they may fail with `status=226/NAMESPACE`. Fix 1: enable nesting (`pct set 30023 --features nesting=1`). Fix 2 (fallback): a drop-in `/etc/systemd/system/vonhac.service.d/no-namespace.conf` that resets them:
```
[Service]
PrivateTmp=no
PrivateDevices=no
ProtectSystem=no
ProtectHome=no
ProtectKernelTunables=no
ProtectKernelModules=no
ProtectKernelLogs=no
ProtectControlGroups=no
ProtectClock=no
ProtectHostname=no
ProtectProc=default
```
then `systemctl daemon-reload && systemctl restart vonhac`. User, `UMask`, `NoNewPrivileges`, the syscall filter and the empty capability set keep working without namespaces.

## Picture-code lockout (trade-off)
Only 6^4 = 1296 picture codes exist, so slow hashing does not stop guessing; rate limits do. After 5 wrong codes for one student within 10 minutes, that student's picks answer `rate-limited` (429) for the rest of the window, even with the right code (an attacker cannot lock out a child for long, but a child who mistypes 5 times waits up to 10 minutes or asks the teacher to reset the code). A per-address limit of 40 wrong codes per 10 minutes also applies. A teacher reset or clear of a code also ends every session of that student. A class that requires codes does not admit a student with no code issued: issue codes before turning the requirement on.

## Streams and old lessons
At most 10 TV streams per address, 3 student streams per student (80 per address). A finished lesson's TV link answers for 2 hours, then 404.

## Update and rollback
`deploy/ship.sh` and `deploy/ship.sh --rollback` (above). Full stop: `systemctl disable --now vonhac`; keep `/var/lib/vonhac` until the owner confirms deletion.
