#!/usr/bin/env bash
# Run from the dev machine. Usage: deploy/ship.sh [--rollback]
# Builds the platform, ships a release into CT 30023, switches /opt/vonhac/current, restarts, health-checks.
# A release is only trusted once it was healthy: it gets a `.ok` marker. Failed releases are deleted.
set -euo pipefail
export PATH="$HOME/.bun/bin:$PATH"
ROOT=$(cd "$(dirname "$0")/.." && pwd)
# site values come from deploy/site.env (git-ignored); variables already in the environment win
if [ -f "$ROOT/deploy/site.env" ]; then
  while IFS= read -r _l || [ -n "$_l" ]; do
    case "$_l" in ''|'#'*) continue ;; esac
    _k=${_l%%=*}
    [ -n "${!_k+x}" ] || export "$_l"
  done < "$ROOT/deploy/site.env"
fi
: "${PVE:?set PVE=root@<proxmox-host> (see deploy/README.md)}"
CT=${CT:-30023}
STAGE=/root/vonhac-ship
SSH="ssh -o BatchMode=yes $PVE"
REL_DIR=/opt/vonhac/releases
# run a bash script inside the CT (script on stdin, so no quoting layers)
inct() { $SSH "pct exec $CT -- bash -s" <<<"set -euo pipefail; $1"; }

current() { inct 'x=$(readlink -f /opt/vonhac/current 2>/dev/null || true); echo "${x##*/}"'; }

health() {
  for _ in $(seq 1 20); do
    # curl runs inside the CT: pve has no route to the dmz subnet
    if $SSH "pct exec $CT -- curl -fsS -m 3 http://127.0.0.1:3000/api/health" >/dev/null 2>&1; then return 0; fi
    sleep 1
  done
  return 1
}

switch_to() { # release name
  inct "ln -sfn $REL_DIR/$1 /opt/vonhac/current.new && mv -T /opt/vonhac/current.new /opt/vonhac/current && systemctl restart vonhac"
}

# Switch to $1; if it is unhealthy, switch back to the previous target. 0 = healthy on $1.
activate() {
  local old
  old=$(current)
  switch_to "$1"
  if health; then return 0; fi
  echo "UNHEALTHY on $1" >&2
  $SSH "pct exec $CT -- journalctl -u vonhac -n 30 --no-pager" >&2 || true
  if [ -n "$old" ] && [ "$old" != "$1" ]; then
    echo "switching back to $old" >&2
    switch_to "$old"
    health || echo "UNHEALTHY on $old too" >&2
  fi
  return 1
}

if [ "${1:-}" = "--rollback" ]; then
  cur=$(current)
  prev=$(inct "for r in \$(ls -1 $REL_DIR | sort -r); do if [[ \$r < $cur && -f $REL_DIR/\$r/.ok ]]; then echo \$r; break; fi; done")
  if [ -z "$prev" ]; then echo "no earlier healthy release" >&2; exit 1; fi
  echo "rollback $cur -> $prev"
  activate "$prev" || exit 1
  echo "healthy on $prev"
  exit 0
fi

cd "$ROOT"
bun run build:platform
[ -f apps/web/dist-platform/index.html ] || { echo "dist-platform missing" >&2; exit 1; }

REL=$(date -u +%Y%m%d%H%M%S)
TMP=$(mktemp -d)
OK=0
cleanup() {
  rm -rf "$TMP"
  $SSH "rm -f $STAGE/$REL.tgz" || true
  # a release that did not become healthy never stays behind (never the live one)
  if [ "$OK" != 1 ]; then
    inct "[ \"\$(readlink -f /opt/vonhac/current)\" = $REL_DIR/$REL ] || rm -rf $REL_DIR/$REL /root/$REL.tgz" || true
  fi
}
trap cleanup EXIT

tar -czf "$TMP/$REL.tgz" --owner=0 --group=0 --exclude='*.test.ts' \
  package.json bun.lock bunfig.toml \
  apps/api/package.json apps/api/src \
  apps/web/package.json apps/web/dist-platform \
  packages/contracts/package.json packages/contracts/src \
  packages/core/package.json packages/ui-icons/package.json

$SSH "mkdir -p $STAGE"
scp -q -o BatchMode=yes "$TMP/$REL.tgz" "$PVE:$STAGE/$REL.tgz"
$SSH "pct push $CT $STAGE/$REL.tgz /root/$REL.tgz"
inct "d=$REL_DIR/$REL; mkdir -p \$d; tar -xzf /root/$REL.tgz -C \$d; rm -f /root/$REL.tgz; cd \$d; /usr/local/bin/bun install --production --frozen-lockfile --filter @vonhac/api; chown -R root:root \$d; chmod -R a+rX,go-w \$d"

activate "$REL" || exit 1
inct "touch $REL_DIR/$REL/.ok"
OK=1
echo "healthy on $REL"

# keep the live release plus the last 3 healthy ones; delete the rest
inct "cur=\$(basename \"\$(readlink -f /opt/vonhac/current)\"); keep=\$(for r in \$(ls -1 $REL_DIR | sort -r); do if [ -f $REL_DIR/\$r/.ok ]; then echo \$r; fi; done | head -n 3)
for r in \$(ls -1 $REL_DIR); do
  [ \"\$r\" = \"\$cur\" ] && continue
  grep -qx \"\$r\" <<<\"\$keep\" || rm -rf $REL_DIR/\$r
done"
