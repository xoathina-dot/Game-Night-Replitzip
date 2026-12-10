# Running Game Night on Replit

This is a dependency-free Node.js quiz server. Start it with the **Start application** workflow or run:

```sh
PORT=5000 npm start
```

The app listens on all network interfaces and serves its web UI on port 5000. Replit provides the public preview URL; open the root page to start, and use the links there for the stage, teams, and host screens. The server creates `spielstand/` on first launch to store the host PIN and game state. Keep that folder if you want to resume the current game.

No external services or secrets are required.
