# Diciembre colombiano

Academic web app for exploring Colombian December music through the celebrations
where people hear it. Svelte + Vite, plain JavaScript and standard CSS. See
[PROJECT_SPEC.md](PROJECT_SPEC.md) for the full specification and
[catalogo_decembrino.md](catalogo_decembrino.md) for the editorial catalog.

## Develop

```bash
npm install
npm run dev     # local development server
npm run build   # production build into dist/
```

## Layout

- `src/components/` — UI components (Sidebar, Home, Playlist, SongList, SearchBar, MusicPlayer).
- `src/data/catalog.json` — runtime catalog of 200 entries, derived from `catalogo_decembrino.md`.
- `src/services/spotify.js` — Spotify Web API service (PKCE auth, track lookups).
- `src/App.svelte`, `src/main.js`, `src/app.css` — app shell.

This round scaffolds the project and derives the catalog. Browsing, search and
Spotify integration arrive in later increments (see the roadmap in the spec).
