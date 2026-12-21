#!/bin/sh
# Keeps the LASSO rooms server running inside its screen session: if node stops, it starts again 3 s later.
# When the screen session is closed (redeploy, remove), node goes with it instead of holding the port.
cd "$(dirname "$0")" || exit 1
mkdir -p logs
NODE=$(cat node-path 2>/dev/null || echo node)
# on skywalker (RK3588: cores 0-3 small, 4-7 big) the world-check job pins the small ones, so stay on the big ones
PIN=
if command -v taskset >/dev/null 2>&1 && [ "$(nproc 2>/dev/null || echo 1)" -ge 8 ]; then PIN="taskset -c 4-7"; fi
echo $$ > run.pid
pid=
trap '[ -n "$pid" ] && kill "$pid" 2>/dev/null; exit 0' HUP INT TERM
while true; do
  PORT=7370 HOST=127.0.0.1 $PIN "$NODE" --max-old-space-size=256 rooms.mjs &
  pid=$!
  wait "$pid"; code=$?
  pid=
  echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) exited with $code, starting again" >> logs/restarts.log
  sleep 3
done
