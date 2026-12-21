#!/bin/sh
# Stops the rooms server: ends the run loop (which takes node down with it) and closes its screen session.
cd "$(dirname "$0")" || exit 1
[ -s run.pid ] && kill -TERM "$(cat run.pid)" 2>/dev/null
screen -S lasso-rooms -X quit >/dev/null 2>&1
for i in 1 2 3 4 5; do curl -s -m 1 http://127.0.0.1:7370/health >/dev/null 2>&1 || break; sleep 1; done
rm -f run.pid
exit 0
