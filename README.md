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
4. Press **play** (▶). With a **Premium** account the track plays in this tab:
   check pause/resume, previous/next through the collection (stop at the ends),
   elapsed time advancing, the seek slider, volume, and the shuffle/repeat modes
   showing their actual state. Navigate home/collection/search and confirm the
   track keeps playing (RF-12).
5. With a **non-Premium** account, the player falls back to the **Spotify Embed**
   for that track and explains why — no simulated audio.
6. Select any other (pending) recording: it stays **Pendiente de verificación**
   and cannot be played, with no metadata request.
7. Click **Desconectar**: tokens and player state clear.

A separate end-to-end validation harness for the six playback checks lives at the
`#poc` route ([`src/components/PlaybackPoC.svelte`](src/components/PlaybackPoC.svelte));
see [PLAYBACK_POC.md](PLAYBACK_POC.md).

### Verification step: recheck id 001

The editorial catalog lists one located Spotify track id:
`001 — La pelea con el diablo — Octavio Mesa → 1Dpf8akMdacQjuvy79zrIo`.
The spec requires rechecking it against a live lookup. After signing in, select
that entry (or call `getTrack('1Dpf8akMdacQjuvy79zrIo')`): confirm the returned
title, artist and album match the editorial row before keeping the id as
`verified`. This was **not** run in the build environment because no Spotify
credentials are available there, so it remains a documented demo step rather
than a recorded result.

### Si ves un error 403 al cargar metadata

Al seleccionar **La pelea con el diablo** (id `1Dpf8akMdacQjuvy79zrIo`) con una
sesión de Spotify válida, un **403** significa que la cuenta con la que
iniciaste sesión no está autorizada para usar la app. La causa típica es que la
app está en **modo Development** en el Spotify Developer Dashboard: en ese modo
solo las cuentas agregadas a mano pueden usar la API. Volver a conectar **no**
lo arregla; hay que autorizar la cuenta.

1. **Añade la cuenta como usuario autorizado.** En el
   [Spotify Developer Dashboard](https://developer.spotify.com/dashboard), abre
   tu app → **Settings** → **User Management** → **Add user** y agrega el nombre
   y el correo de la cuenta de Spotify que inicia sesión. (Alternativa: solicita
   el modo **Extended Quota** / producción para quitar la lista de usuarios.)
2. **Reverifica el id de la grabación.** El spec pide confirmar el único id
   localizado contra una consulta en vivo, y quedó pendiente. Ya autorizada la
   cuenta, haz un `GET /v1/tracks/1Dpf8akMdacQjuvy79zrIo` real (o selecciona la
   entrada 001, o llama `getTrack('1Dpf8akMdacQjuvy79zrIo')`) y confirma que el
   **título**, **artista** y **álbum** devueltos coinciden con la fila editorial
   (`La pelea con el diablo — Octavio Mesa`) antes de dar el id por `verified`.
   Si el id o el mercado son incorrectos, el 403 (o un 404) persiste.

## Playback: Web Playback SDK player, with Spotify Embed fallback

The owner chose the **Spotify Web Playback SDK** as the full player's playback
mechanism, with the **Spotify Embed** as the documented non-Premium fallback.
The player lives in [`src/components/MusicPlayer.svelte`](src/components/MusicPlayer.svelte)
and stays mounted while you navigate (RF-12), so playback and control state
survive moving between home, a collection and search.

**How the audio is produced.** The Web API returns metadata and *accepts*
playback commands; it never returns audio. The **Web Playback SDK** (loaded once
as Spotify's own hosted `<script>`, the only added dependency) turns this browser
into a Spotify Connect device and produces the audio. **Full playback requires a
Spotify Premium account.** The SDK device starts on the first **play**.

**Controls (RF-06 to RF-12).**

- **RF-06 Play** — transfers playback to this browser's SDK device, then starts
  the selected verified recording.
- **RF-07 Pause / resume** — the SDK's `togglePlay()`; resume continues from the
  reported position.
- **RF-08 Previous / next** — steps through the active collection in editorial
  order with **shuffle OFF**. Agreed behavior: **stop at the ends** — previous is
  disabled on the first playable track, next on the last (no wrap-around).
- **RF-09 Elapsed time / duration** — read from the live SDK state and polled
  each second so it advances during playback and updates on pause and track
  change.
- **RF-10 Volume** — the SDK's `setVolume`. If the device rejects volume control,
  the player says so and disables the slider.
- **RF-11 Shuffle / repeat** — toggles that show the **actual** mode read back
  from the SDK state (repeat cycles off → list → track). The player keeps
  shuffle off for ordered stepping.
- **RF-12 Persistence** — the player is mounted in `App.svelte`, so navigation
  does not unmount it or reset playback.

**Non-Premium / unsupported browser fallback (RF-14).** When the SDK reports an
`account_error` (not Premium), an initialization error, or the browser cannot run
the SDK, the player **falls back to the Spotify Embed** iframe for the selected
track and shows the reason. The embed has Spotify's own reduced controls (no
custom seek/volume/shuffle/repeat and no 30s-preview beyond what Spotify
allows). **No audio is simulated** in any path (RD-13).

**Error and recovery states (RF-14).** A denied login, an expired session, an
unavailable recording, an interrupted connection and a `429` (honoring
`Retry-After`) each show a readable line; browsing stays available and the
listener can recover.

### What can and cannot be verified without Premium

The code is written against the real Web Playback SDK and real Web API, builds
clean (`npm run build`), and degrades honestly. **Hearing audio (RF-06 step 4)
needs a Premium account and a supported desktop browser**, so it is the
supervisor's **live check**, not something verifiable in CI. The validation
procedure is in [PLAYBACK_POC.md](PLAYBACK_POC.md).

## Layout

- `src/components/` — UI components (Sidebar, Home, Playlist, SongList, SearchBar, MusicPlayer, PlaybackPoC).
- `src/data/catalog.json` — runtime catalog of 200 entries, derived from `catalogo_decembrino.md`.
- `src/data/collections.js` — collection definitions and membership rules.
- `src/lib/` — date-highlight and local-search helpers, and the Web Playback SDK loader.
- `src/services/spotify.js` — Spotify Web API service (PKCE auth, track metadata, player commands).
- `src/App.svelte`, `src/main.js`, `src/app.css` — app shell.
