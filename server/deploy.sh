#!/bin/sh
# Puts the LASSO rooms server on skywalker and publishes it at https://<funnel host>/lasso, next to what the
# Funnel already serves (Nakama at /, assets at /packs), which it leaves alone.
#   server/deploy.sh [ssh-target]          install or update (default target: skywalker)
#   server/deploy.sh [ssh-target] remove   stop it, take /lasso off the Funnel, drop its cron lines
# Away from home, with this Mac on the tailnet:
#   SSH_OPTS="-o HostKeyAlias=192.168.1.53" server/deploy.sh vdeglon@$(tailscale ip -4 pw-auto-online)
set -eu
T=${1:-skywalker}
O=${SSH_OPTS:-}
ACTION=${2:-install}
here=$(cd "$(dirname "$0")" && pwd)
TS='$HOME/nakama/tailscale/tailscale --socket=$HOME/nakama/tailscale/tailscaled.sock'

if [ "$ACTION" = remove ]; then
  # shellcheck disable=SC2029
  ssh $O "$T" "~/lasso-rooms/stop.sh 2>/dev/null || true
    if crontab -l > /tmp/lasso-cron.\$\$ 2>/dev/null; then grep -v '# lasso-rooms' /tmp/lasso-cron.\$\$ | crontab -; fi; rm -f /tmp/lasso-cron.\$\$
    $TS funnel --https=443 --set-path=/lasso off || true
    $TS funnel status"
  echo "Removed. Files are still in ~/lasso-rooms on the server (saved rooms in data/, logs in logs/)."
  exit 0
fi

node "$here/../build.mjs" >/dev/null
ssh $O "$T" 'mkdir -p ~/lasso-rooms && chmod 700 ~/lasso-rooms'
scp -q $O "$here/rooms.mjs" "$here/ws.mjs" "$here/sim.mjs" "$here/run.sh" "$here/start.sh" "$here/stop.sh" "$T:lasso-rooms/"
# shellcheck disable=SC2029
ssh $O "$T" "set -e
cd ~/lasso-rooms
chmod 700 run.sh start.sh stop.sh
N=\$(bash -lc 'command -v node' 2>/dev/null || true)
[ -n \"\$N\" ] || N=\$(bash -ic 'command -v node' 2>/dev/null | tail -1)
[ -n \"\$N\" ] || { echo 'node not found on the server'; exit 1; }
echo \"\$N\" > node-path
\"\$(cat node-path)\" -e 'if (+process.versions.node.split(\".\")[0] < 18) { console.error(\"needs node 18 or newer\"); process.exit(1) }'
# what was there before the first install, to compare or roll back by hand
if [ ! -d before ]; then mkdir before; crontab -l > before/crontab.txt 2>/dev/null || true; $TS funnel status > before/funnel.txt 2>&1 || true; fi
# two tagged cron lines: start at boot, and bring it back within 2 minutes if screen itself ever goes
# (if the crontab can't be read, it is left alone rather than rewritten without the other lines in it)
if crontab -l > cron.now 2>/dev/null || [ ! -s before/crontab.txt ]; then
  { grep -v '# lasso-rooms' cron.now || true
    echo '@reboot sleep 50 && \$HOME/lasso-rooms/start.sh # lasso-rooms'
    echo '*/2 * * * * \$HOME/lasso-rooms/start.sh # lasso-rooms'; } | crontab -
else echo 'could not read the crontab: cron lines not added'; fi
rm -f cron.now
# restart on the new code
./stop.sh
./start.sh
for i in 1 2 3 4 5 6 7 8 9 10; do sleep 1; curl -fsS http://127.0.0.1:7370/health && break; done
echo
$TS funnel --bg --https=443 --set-path=/lasso http://127.0.0.1:7370
$TS funnel status"
echo "Checking from outside:"
curl -fsS https://pw-auto-online.tail2634b0.ts.net/lasso/health && echo
