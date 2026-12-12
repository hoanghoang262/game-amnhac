#!/usr/bin/env bash
# Run from the dev machine: provisions CT 30023 (idempotent). Never touches anything but CT 30023.
set -euo pipefail
cd "$(dirname "$0")"
# site values come from deploy/site.env (git-ignored); variables already in the environment win
if [ -f ./site.env ]; then
  while IFS= read -r _l || [ -n "$_l" ]; do
    case "$_l" in ''|'#'*) continue ;; esac
    _k=${_l%%=*}
    [ -n "${!_k+x}" ] || export "$_l"
  done < ./site.env
fi
: "${PVE:?set PVE=root@<proxmox-host> (see deploy/README.md)}"
: "${CF_ACCESS_TEAM_DOMAIN:?set CF_ACCESS_TEAM_DOMAIN (see deploy/site.env.example)}"
: "${VONHAC_TRUSTED_PROXIES:?set VONHAC_TRUSTED_PROXIES (see deploy/site.env.example)}"
CT=${CT:-30023}
BUN_VERSION=${BUN_VERSION:-$(bun --version)}
SSH="ssh -o BatchMode=yes $PVE"
STAGE=/root/vonhac-ship

$SSH "mkdir -p $STAGE"
scp -q -o BatchMode=yes vonhac.service provision-ct.sh "$PVE:$STAGE/"
$SSH "pct push $CT $STAGE/vonhac.service /root/vonhac.service && \
      pct push $CT $STAGE/provision-ct.sh /root/provision-ct.sh --perms 0700 && \
      pct exec $CT -- env BUN_VERSION=$BUN_VERSION CF_ACCESS_TEAM_DOMAIN=$CF_ACCESS_TEAM_DOMAIN VONHAC_TRUSTED_PROXIES=$VONHAC_TRUSTED_PROXIES bash /root/provision-ct.sh; \
      rc=\$?; rm -f $STAGE/vonhac.service $STAGE/provision-ct.sh; exit \$rc"
