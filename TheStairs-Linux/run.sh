#!/bin/sh
DIR="$(cd "$(dirname "$0")" && pwd)"
python3 "$DIR/server/doors_ws_server.py" &
python3 -m http.server 8000 --bind 0.0.0.0 --directory "$DIR"
