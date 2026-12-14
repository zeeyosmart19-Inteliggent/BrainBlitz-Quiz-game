#!/usr/bin/env bash
# Runs the real BrainBlitz (server + pages) on this computer. Phones on the same Wi-Fi can join.
set -e
cd "$(dirname "$0")"
IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || echo localhost)
API_PORT=8000; WEB_PORT=8080
DIR=.local-site; rm -rf "$DIR"; mkdir "$DIR"
cp qr.js modes-ui.js index.html create.html discover.html login.html student.html shop.html account.js skins.js pack-mascots.js fun.css fun.js online-host.js online-player.js "$DIR"/
echo "window.BRAINBLITZ_API = 'http://$IP:$API_PORT';" > "$DIR/config.js"
[ -d backend/.venv ] || { python3 -m venv backend/.venv && backend/.venv/bin/pip install -q -r backend/requirements.txt; }
(cd "$DIR" && python3 -m http.server $WEB_PORT --bind 0.0.0.0 >/dev/null 2>&1) &
WEB=$!; trap 'kill $WEB 2>/dev/null' EXIT
echo; echo "  Host (laptop):  http://$IP:$WEB_PORT/create.html"
echo "  Players (phone): http://$IP:$WEB_PORT/   (enter the PIN)"; echo
cd backend
DATABASE_URL="sqlite:///./local.db" JWT_SECRET="local-only-$(hostname)-not-a-real-secret-0123456789" \
ALLOWED_ORIGINS="http://$IP:$WEB_PORT,http://localhost:$WEB_PORT" \
.venv/bin/uvicorn main:app --host 0.0.0.0 --port $API_PORT --workers 1
