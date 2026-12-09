# Diciembre colombiano

Academic web app for exploring Colombian December music through the celebrations
where people hear it. A listener opens an occasion (Alborada, Velitas,
Nochebuena, Año Viejo), the transversal Parranda Paisa route, or the full
repertoire (Todo Diciembre), finds a recording by title or artist, and plays it
in the YouTube player with no account. Built with Svelte + Vite, plain
JavaScript and standard CSS. See [PROJECT_SPEC.md](PROJECT_SPEC.md) for the full
specification and [catalogo_decembrino.md](catalogo_decembrino.md) for the
editorial catalog.

## Setup

```bash
npm install
npm run dev     # local development server at http://localhost:5173
npm run build   # production build into dist/
npm run preview # serve the production build locally
```

### YouTube Data API key and environment

Playback itself needs **no key and no login** (the IFrame Player plays the
video directly). A YouTube **Data API v3** key is only used for metadata — to
resolve a title + artist to a `videoId` during catalog preparation, and
optionally to refresh a video's duration/channel at runtime. The 200 videoIds
are already resolved in `src/data/youtube-catalog.json`, so the app runs without
a key; set one only if you want to re-resolve the catalog or refresh metadata.

1. In the [Google Cloud console](https://console.cloud.google.com/), enable the
   **YouTube Data API v3** and create an **API key**.
2. **Restrict the key** (a browser key is public):
   - **Application restriction → HTTP referrers**: add your exact origins, e.g.
     `http://localhost:5173/*` for local dev and your production domain.
     Google **rejects `127.0.0.1`** as a referrer, so the dev server runs on
     `localhost` (see `vite.config.js`). Use `localhost`, not `127.0.0.1`.
   - **API restriction**: restrict the key to **YouTube Data API v3** only.
3. Copy `.env.example` to `.env` and set the value:

   ```bash
   cp .env.example .env
   ```

   ```ini
   VITE_YOUTUBE_API_KEY=<your restricted key>
   ```

   Vite exposes only variables whose names start with `VITE_`, and every such
   variable is public in the browser bundle. There is **no OAuth and no client
   secret** in this flow; the Data API read endpoints accept the key alone.
   `.env` is gitignored.
4. Run the dev server (pinned to `localhost:5173` in `vite.config.js`):

   ```bash
   npm run dev
   ```

## How playback works, for a student

Two independent YouTube pieces, in `src/lib/`:

1. **IFrame Player API** ([`src/lib/iframePlayer.js`](src/lib/iframePlayer.js))
   loads Google's own hosted script once and gives back the `window.YT`
   namespace. The main player
   ([`src/components/MusicPlayer.svelte`](src/components/MusicPlayer.svelte))
   builds a `YT.Player` on the first play and plays each song by its `videoId`.
   The visitor needs **no Google/YouTube account**, and YouTube keeps its own
   branding and ads. Our buttons **add** to the player; they never hide it,
   block ads or extract audio.
2. **Data API v3** ([`src/lib/youtube.js`](src/lib/youtube.js)) reads metadata
   over HTTPS with the API key: `search.list` (100 quota units) resolves a
   title to a `videoId` during catalog preparation; `videos.list` (1 unit)
   reads duration, channel and the `embeddable` flag. Resolving per visit would
   exhaust the daily quota, so ids are resolved once and stored.

The player keeps its own play order for **shuffle** and **repeat**, because the
IFrame API exposes neither. Next/previous step the collection in order (stop at
the ends) or, with shuffle on, pick from a random order that visits each track
once. Repeat replays the current track on end. When a track ends with neither
mode on, the player auto-advances.

## Demo steps

1. Run `npm run dev`; open `http://localhost:5173`.
2. Open **La Alborada** and select **La pelea con el diablo** (id 001). Its
   title and artist appear in the player bar.
3. Press **play** (▶). YouTube plays the video in the visible player (the first
   play needs a user gesture, and YouTube may show a pre-roll ad). Check
   pause/resume, previous/next through the collection (stop at the ends with
   shuffle off), elapsed time advancing, the seek slider, volume, and the
   shuffle/repeat toggles.
4. Let a track play to the end: the player auto-advances to the next song, or
   repeats it when **Repetir pista** is on, or jumps to a random track when
   **Aleatorio** is on.
5. Navigate home → collection → search while playing and confirm the video keeps
   playing (RF-12).
6. If a video cannot be embedded or is region-blocked, the player shows a
   readable message and skips forward — no simulated audio.

**Known limitation (RF-10):** on iOS Safari the IFrame API's `setVolume` has no
effect — the device controls the volume there. The app does not fake it and says
so in the player.

A separate eight-check diagnostics harness for the YouTube playback validations
lives at the `#youtube` route
([`src/components/YouTubePoC.svelte`](src/components/YouTubePoC.svelte)); see
[YOUTUBE_POC.md](YOUTUBE_POC.md).

## Layout

- `src/components/` — UI components (Sidebar, Home, Playlist, SongList, SearchBar, MusicPlayer, and the `#youtube` YouTubePoC diagnostics route).
- `src/data/youtube-catalog.json` — runtime catalog of 200 entries (key, title, artist, occasion, characterization, `videoId`, `embeddable`), derived from `catalogo_decembrino.md`.
- `src/data/catalog.json` — the original catalog, kept untouched as a historical reference (not imported).
- `src/data/collections.js` — collection definitions and membership rules.
- `src/lib/youtube.js` — YouTube Data API v3 helpers (metadata).
- `src/lib/iframePlayer.js` — YouTube IFrame Player API loader (playback).
- `src/lib/search.js`, `src/lib/dateHighlight.js` — local-search and date-highlight helpers.
- `src/App.svelte`, `src/main.js`, `src/app.css` — app shell.
