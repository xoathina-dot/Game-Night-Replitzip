#!/bin/bash
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js ist nicht installiert. Bitte von https://nodejs.org die LTS-Version installieren und dann nochmal starten."
  read -p "Enter zum Schließen"
  exit 1
fi
(sleep 1.5; open http://localhost:3000) &
node server.js
