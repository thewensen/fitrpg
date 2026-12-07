# Iron Ledger (repo: fitrpg)

A standalone, password-protected version of the Train app from Brain OS: workout logger, rest timer,
run/walk intervals, XP, quests and bosses, progress charts and log.

- **Hosting:** GitHub Pages, straight from this repository (no build step).
- **Data:** `data/db.enc` holds every session, run and program target, encrypted in the browser with
  AES-256-GCM. The key comes from your password (PBKDF2-SHA256, 310,000 rounds, salt in `data/meta.json`).
  GitHub only ever stores ciphertext; the password is never uploaded.
- **Writes:** each device saves straight to this repo through the GitHub API, using a fine-grained token
  (Contents: read and write, this repository only) kept in that device's browser storage.
- **Offline:** changes are cached locally (encrypted) and sync when the connection returns.

There is no password reset. Lose the password and the data can't be decrypted.
