# Running Game Night on Replit

This is a Node.js quiz server. Start it with the **Start application** workflow or run:

```sh
PORT=5000 npm start
```

The app listens on all network interfaces and serves its web UI on port 5000. Replit provides the public preview URL; open the root page to start, and use the links there for the stage, teams, and host screens. Workspace runs store the host PIN and game state in `spielstand/`. Published runs use Replit App Storage, which keeps the PIN and full game state together across process restarts and new builds. On the first published start, existing local `spielstand/` files migrate to App Storage only if no saved cloud state exists; later starts never replace cloud data with files bundled in a new build. Published startup fails clearly if durable storage cannot be reached instead of silently starting a new game.

`GET /api/backup` still downloads a PIN-protected snapshot for an optional independent backup. Keep that JSON file private. `POST /api/restore` can load a valid snapshot if recovery is ever needed; it validates the data before replacing the saved game and PIN.

For host recovery steps and copy-ready `curl` commands, see the **Spielstand** section in `LIES-MICH.txt`.

The published app uses Replit's managed App Storage authentication. Create a bucket in **Tools → Replit Cloud → App Storage** and set its ID as `GAME_NIGHT_BUCKET_ID` in the published app's environment before publishing. The server intentionally refuses to start in published mode if the bucket ID is missing.
