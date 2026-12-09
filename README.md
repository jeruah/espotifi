# Diciembre colombiano

Academic web app for exploring Colombian December music through the celebrations
where people hear it. A listener opens an occasion (Alborada, Velitas,
Nochebuena, Año Viejo), the transversal Parranda Paisa route, or the full
repertoire (Todo Diciembre), finds a recording by title or artist, and sees its
live Spotify metadata. Built with Svelte + Vite, plain JavaScript and standard
CSS. See [PROJECT_SPEC.md](PROJECT_SPEC.md) for the full specification and
[catalogo_decembrino.md](catalogo_decembrino.md) for the editorial catalog.

## Setup

```bash
npm install
npm run dev     # local development server at http://127.0.0.1:5173
npm run build   # production build into dist/
npm run preview # serve the production build locally
```

### Spotify app registration and environment

Live metadata needs a Spotify app and two environment variables.

1. In the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard),
   create an app. Copy its **Client ID** (this value is public).
2. Register this exact **Redirect URI** for local development:

   ```
   http://127.0.0.1:5173/callback
   ```

   Spotify matches it character for character and **does not accept
   `localhost`** — the dev server is pinned to the loopback IP `127.0.0.1` on
   port `5173` for this reason (see `vite.config.js`). Use an `https://`
   redirect in deployment. See the
   [redirect URI rules](https://developer.spotify.com/documentation/web-api/concepts/redirect_uri).
3. Copy `.env.example` to `.env` and set the values:

   ```bash
   cp .env.example .env
   ```

   ```ini
   VITE_SPOTIFY_CLIENT_ID=<your client id>
   VITE_SPOTIFY_REDIRECT_URI=http://127.0.0.1:5173/callback
   ```

   Vite exposes only variables whose names start with `VITE_`, and every such
   variable is public in the browser bundle. There is **no client secret** in
   this flow, so none is stored. `.env` is gitignored.
4. Run the dev server. It is pinned to the loopback host and port in
   `vite.config.js`, which also serves the app at the `/callback` path, so the
   origin and redirect match with no extra flags:

   ```bash
   npm run dev
   ```

## How the login works (PKCE), for a student

The app uses **OAuth 2.0 Authorization Code with PKCE**, the browser-safe flow
(no client secret). It lives in [`src/services/spotify.js`](src/services/spotify.js):

1. **Conectar con Spotify** (`connect`) generates a random *code verifier*, its
   SHA-256 *code challenge* (`S256`), and a random *state*. The verifier and
   state are kept in `sessionStorage` so they survive the redirect, then the
   browser is sent to Spotify's authorize page.
2. Spotify redirects back with `?code=...&state=...` (or `?error=...` if the
   user denied). On start, `handleRedirectCallback` handles denial, validates
   that `state` matches, exchanges the `code` + verifier at the token endpoint,
   and strips the callback parameters from the address bar so a reload cannot
   reuse the one-time code.
3. The **access token is held in memory only**. The refresh token is kept in
   `sessionStorage` so an expired access token is renewed silently within the
   session; closing the tab clears it. **Disconnect** clears every app-held
   token and the player state. Tokens, codes and the verifier are never logged.
4. Metadata requests send `Authorization: Bearer <token>` via native `fetch`
   against `https://api.spotify.com/v1/tracks/{id}` (RF-05).

Because the client id and redirect URI are the only configuration and no secret
is embedded, inspecting the production bundle reveals no credentials.

## Demo steps

1. Set up `.env` and run `npm run dev`; open `http://127.0.0.1:5173`.
2. Click **Conectar con Spotify** and approve access. You return signed in.
3. Open **La Alborada** and select **La pelea con el diablo** (id 001, the one
   verified recording). The player shows its live title, artist, album, artwork
   and duration from Spotify.
4. Select any other (pending) recording: it stays **Pendiente de verificación**
   with no metadata request.
5. Click **Desconectar**: tokens and player state clear.

### Verification step: recheck id 001

The editorial catalog lists one located Spotify track id:
`001 — La pelea con el diablo — Octavio Mesa → 1Dpf8akMdacQjuvy79zrIo`.
The spec requires rechecking it against a live lookup. After signing in, select
that entry (or call `getTrack('1Dpf8akMdacQjuvy79zrIo')`): confirm the returned
title, artist and album match the editorial row before keeping the id as
`verified`. This was **not** run in the build environment because no Spotify
credentials are available there, so it remains a documented demo step rather
than a recorded result.

## Known limitation: playback is deferred

Live **metadata** (RF-05) is implemented. Full **playback** (RF-06 to RF-12 —
play/pause, previous/next, seek, volume, shuffle/repeat) is **deferred**: it
requires a **Spotify Premium account** and an **eligible active device**, which
the owner has not provided yet. The player's transport controls are present but
inert, with a visible "Reproducción pendiente de autorización" note. No playback
endpoints are called. The chosen playback route (Spotify Connect, Web Playback
SDK, or Embed) and its controls are a supervisor decision for a later increment.

## Layout

- `src/components/` — UI components (Sidebar, Home, Playlist, SongList, SearchBar, MusicPlayer).
- `src/data/catalog.json` — runtime catalog of 200 entries, derived from `catalogo_decembrino.md`.
- `src/data/collections.js` — collection definitions and membership rules.
- `src/lib/` — date-highlight and local-search helpers.
- `src/services/spotify.js` — Spotify Web API service (PKCE auth, track metadata).
- `src/App.svelte`, `src/main.js`, `src/app.css` — app shell.
