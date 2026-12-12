# Deploy: vonhac.hoangnh.online

**State 2026-12-11:** live. CT 30023 created (design commit e5cefb58), app installed (`deploy/provision.sh`, `deploy/ship.sh`), route added (c967157c). Public: `/`, `/tv/*`, `/api/hs/*`, `/api/live/*`. Teacher area fails closed (403/401) until the nestd path-scoped Access app exists and `CF_ACCESS_AUD` + `VONHAC_TEACHER_EMAILS` are set in `/etc/vonhac.env`.

Host `pve` (over Tailscale; pass it as `PVE=root@<host>`), managed by nestd in LXC 10010 from the design repo `/etc/nestd/design` (branch `design`, pulled every 30 s, fast-forward only; refused commits are auto-reverted).

## Facts (read-only study, 2026-12-11)
- nestd's route `access:` makes ONE Access app for the WHOLE hostname, Gmail-only. It cannot gate a path. **Never add `access:` to the vonhac route** (it would lock students out and rewrite our app).
- Zero Trust team domain: the Access team domain (see `deploy/site.env`); Google IdP already configured.
- Only ONE Access app may cover a hostname nestd owns; a second one halts the whole dmz reconcile.
- Public health check: `GET https://<host>/` must answer < 500, so add the route only after the app answers.
- App env convention (as amnhac): `/etc/vonhac.env` root 0600, `EnvironmentFile=` in `vonhac.service`, app runs as user `vonhac` from `/opt/vonhac`.

## Steps
1. **Commit A** (in 10010, `/etc/nestd/design`):
   - `zones/dmz.yml`: `vonhac: {vmid: 30023, type: ct, enabled: true, image: debian-13, disk_gb: 10, memory_mb: 1024, cores: 2, disk_pct: 85}`
   - `site.yml` `backups.jobs`: `vonhac: {}`
   - push the design commit; watch `journalctl -u nestd -f`, `nestctl status`.
2. **App into CT 30023**: from the dev machine run `deploy/provision.sh` once (Bun, user, dirs, unit, `/etc/vonhac.env` with a secret generated in the CT) and `deploy/ship.sh` for every release (health-checked, `--rollback` available). Bun + `apps/api` serve the built web on :3000, data in `/var/lib/vonhac/vonhac.sqlite`. Details and current state: `deploy/README.md`. The env file holds placeholders for `CF_ACCESS_AUD` and `VONHAC_TEACHER_EMAILS` until step 3; no AI keys yet.
3. **Owner, Cloudflare dashboard** (Zero Trust → Access → Applications → Add → Self-hosted):
   one app (name without `nestctl:` prefix), destinations `vonhac.hoangnh.online/gv` and `vonhac.hoangnh.online/api/gv`, login method Google only (instant auth), one Allow policy with the teacher emails. Copy the **AUD tag** into `/etc/vonhac.env`.
4. **Commit B**: `site.yml` → `tunnels.dmz.routes`: `- {hostname: vonhac.hoangnh.online, to: vonhac, port: 3000}` (no `access:`).
   Verify: `/gv` redirects to the Access login; `/` and `/api/hs/*` public.
5. **AI wand later**: allow CT 30023 → the AI gateway CT, port 4000 as a nestd flow in the design (never a hand-written PVE firewall rule).

## Decision (2026-12-11): Access managed by nestd
The owner is requesting a nestd change so the route can declare a path-scoped Access app, e.g.
```yaml
- hostname: vonhac.hoangnh.online
  to: vonhac
  port: 3000
  access: {paths: [/gv, /api/gv], login: google, allow: any-google}
```
Wanted behaviour: ONE Access app per hostname with several path destinations, Google IdP only, policy "any Google account" (or an email list, any domain). Existing whole-host `access: [gmail…]` routes unchanged. Until it ships, step 3 above (manual app) is the fallback — never both at once.

Access only **authenticates**; vonhac **authorizes**: env `VONHAC_TEACHER_EMAILS` is the teacher allow-list (later a DB list with an admin screen). No Cloudflare token ever goes into the vonhac LXC.

6. **Isolation of CT 30023**: no hand-written PVE firewall file (nestd manages fences from the design's `flows` and alerts on hand rules). Isolation comes from nestd flows once dmz is in `drop_in`; until then the app's trusted-proxy rule (`VONHAC_TRUSTED_PROXIES`) and the Access JWT check protect it. See `deploy/README.md`.
7. Teachers: Access only authenticates; list the Gmail addresses in `VONHAC_TEACHER_EMAILS`.

## App-side rule (fail closed)
Every `/gv*` and `/api/gv/*` request without a valid `Cf-Access-Jwt-Assertion` (RS256, certs `https://<team-domain>/cdn-cgi/access/certs`, `aud` = AUD, `iss` = team URL, not expired) gets 401/redirect, even though Access sits in front.

## Rollback
Remove the route line (nestd drops ingress + CNAME) → delete the Access app → remove the machine line (a final backup goes to PBS first).

## Unverified
Whether Access path destinations cover subpaths (the app's fail-closed check covers this either way).
