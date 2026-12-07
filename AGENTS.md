# Iron Ledger (fitrpg repo) — notes for agents

Static site served by GitHub Pages from `main` (root). Plain ES modules, no build, no npm.

- `index.html`, `css/` (shared with Brain OS: app.css, glass.css; local additions in fitrpg.css)
- `js/main.js` — setup/unlock screens, tab bar, settings, import
- `js/store.js` — Supabase storage (table public.docs, RLS per user) + local cache; Firestore-like shim. `js/legacy.js` reads the old encrypted data/db.enc for one-time import. `js/vendor/` = supabase-js UMD
- `js/train.js` — the Train module copied from Brain OS (coach and Notion sync removed); `js/exlib.js`
- `data/` — written by the app only. Never commit plaintext training data, and never edit `data/*` by hand.

Test locally with `python3 -m http.server` and mock api.github.com.
