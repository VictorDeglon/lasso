#!/bin/sh
# Starts the rooms server in a detached screen named lasso-rooms, unless one is already running.
# Cron runs this at boot and every 2 minutes, so a crash of screen itself is also recovered.
screen -ls 2>/dev/null | grep -q '\.lasso-rooms[[:space:]]' || screen -dmS lasso-rooms "$HOME/lasso-rooms/run.sh"
