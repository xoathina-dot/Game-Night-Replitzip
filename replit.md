# Running Game Night on Replit

This is a dependency-free Node.js quiz server. Start it with the **Start application** workflow or run:

```sh
PORT=5000 npm start
```

The app listens on all network interfaces and serves its web UI on port 5000. Replit provides the public preview URL; open the root page to start, and use the links there for the stage, teams, and host screens. The server creates `spielstand/` on first launch to store the host PIN and game state. A normal restart in the Replit workspace keeps these files, so the server resumes the game from them. The configured published deployment is a VM, but published-app local files are not durable storage: Replit does not guarantee they survive a process restart, and publishing resets the deployment filesystem. Do not promise that a published game will survive an update without a backup.

Before publishing an update, download a PIN-protected snapshot from `GET /api/backup` with the `X-Host-PIN` request header. It includes the current PIN and game state, so keep the JSON file private and outside the repl. After a deployment reset, use the new PIN printed at server startup and `POST /api/restore` with that same header and a JSON body shaped as `{ "backup": <snapshot> }`. The restore endpoint validates the snapshot, safely replaces its files, and updates the running game.

For host recovery steps and copy-ready `curl` commands, see the **Spielstand** section in `LIES-MICH.txt`.

No external services or secrets are required.
