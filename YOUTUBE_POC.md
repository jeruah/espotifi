# YouTube playback — proof of concept

Status: **PROPOSED, pending supervisor approval of this PoC.** This document
describes a working proof of concept that migrates playback from Spotify to
YouTube. Nothing in the main app changed: the Spotify player
(`src/components/MusicPlayer.svelte`) is untouched and still works. The YouTube
PoC lives on its own route (`#youtube`) and its own files.

## What this PoC is

A minimal, separate route that plays five December songs full-length using
YouTube, with the app's **own** transport controls, and resolves song metadata
through the YouTube Data API v3. It exists to let the supervisor judge whether
the YouTube architecture is worth adopting before any migration of the catalog
or removal of Spotify code.

### Files

| File | Role |
| --- | --- |
| `src/components/YouTubePoC.svelte` | The PoC UI: real IFrame player, our own controls, the eight-validation status list, the track table. |
| `src/lib/youtube.js` | Data API v3 helpers: `resolveVideoId` (search.list), `fetchVideoDetails` (videos.list), ISO-8601 duration parse, `YouTubeError`. Reads the key from `import.meta.env.VITE_YOUTUBE_API_KEY`. |
| `src/lib/iframePlayer.js` | Loader for the official IFrame Player API script (Google-hosted, not an npm package). |
| `src/data/youtube-poc-songs.js` | The five catalog songs (title + artist only; no invented ids) and a clearly-labeled set of EXAMPLE embeddable videoIds for the no-key path. |
| `src/main.js` | Routes `#youtube` to the PoC, leaving `#poc` (Spotify) and the main app as they were. |
| `.env.example` | Adds `VITE_YOUTUBE_API_KEY` (placeholder) with the restriction instructions. |

### The five songs

001 La pelea con el diablo — Octavio Mesa (Alborada, project priority) ·
059 El farol borracho — Joaquín Bedoya (Velitas) ·
106 Feliz Nochebuena — Rodolfo Aicardi (Nochebuena) ·
151 El año viejo — Tony Camargo (Año Viejo) ·
152 Faltan cinco pa’ las doce — Néstor Zavarce (Año Viejo).

## Architecture

Two independent YouTube pieces, mirroring the owner's "division of labor" rule:

1. **YouTube Data API v3 — metadata only.** Called over HTTPS with a public
   API **key** (no OAuth). Two endpoints matter:
   - `search.list` resolves a title + artist to a `videoId` (and title, channel,
     thumbnail).
   - `videos.list` reads details for a known `videoId`: title, channel,
     thumbnail, ISO-8601 duration, `status.embeddable`, and
     `contentDetails.regionRestriction`.
2. **YouTube IFrame Player API — playback.** Google's hosted script creates a
   real `<iframe>` player. The visitor needs **no Google/YouTube account**. Our
   own buttons call the player's methods (`playVideo`, `pauseVideo`,
   `loadVideoById`, `seekTo`, `setVolume`) and we read `getCurrentTime` /
   `getDuration` and the `onStateChange` / `onError` events.

All HTTP is native `fetch` with `async/await`. No backend. No new npm
dependency (the IFrame script is loaded the same way the Spotify SDK already
is). Colombian visual identity is preserved (shared CSS variables).

## The API key: public, restricted, never a secret

A `VITE_` variable is shipped to the browser, so this key is **visible** to any
visitor. That is expected for the Data API read flow — there is no secret and
no OAuth. Because it is visible it **must be restricted** in the Google Cloud
console, and it must **never** be an unrestricted key:

- **Application restriction → HTTP referrers:** add your exact origins, e.g.
  `http://127.0.0.1:5173/*` for local dev and `https://your-domain/*` for
  production.
- **API restriction:** restrict the key to **YouTube Data API v3** only.

The build was audited: `dist/` contains only the literal `VITE_YOUTUBE_API_KEY`
lookup, no real key value, and no Google `AIza…` string.

## Validations — IMPLEMENTED vs. TESTED SUCCESSFULLY

"Implemented" = the code is written and correct against the real APIs and the
build is clean. "Tested successfully" = observed working in this environment.
This environment has **no Data API key** and cannot play audio/video in CI, so
some validations are implemented but await the owner's key and a manual run.

| # | Validation | Implemented | Tested successfully | Notes |
| --- | --- | --- | --- | --- |
| 1 | Real metadata via Data API v3 (search/videos: title, thumbnail, duration, channel) | ✅ | ⏳ **Pending owner's `VITE_YOUTUBE_API_KEY`** | Code calls `search.list` + `videos.list`; no key here, so not executed. No faked responses. |
| 2 | Playback with no Google/YouTube login | ✅ | ▶️ Manual (supervisor) | IFrame player needs no account; verify in a private window. |
| 3 | Full playback of available embeddable videos | ✅ | ▶️ Manual (supervisor) | Example ids play full length; real songs play once the key resolves their ids. |
| 4 | Our own controls wired to the IFrame | ✅ | ▶️ Manual (supervisor) | play/pause, prev/next, seek, volume, shuffle, repeat all call IFrame methods. |
| 5 | Automatic transition between songs | ✅ | ▶️ Manual (supervisor) | `onStateChange` ENDED → `handleTrackEnd` advances (respecting shuffle/repeat). |
| 6 | Playback error handling (not embeddable / unavailable / region) | ✅ | ▶️ Manual (supervisor) | `onError` codes 100/101/150 mapped to readable Spanish lines; skips to next. |
| 7 | Quota cost documented and ids resolved in preparation | ✅ (documented + coded) | ⏳ **Pending real key to measure** | See the quota section; `resolveVideoId` is the prep-time call, `fetchVideoDetails` the cheap runtime call. |
| 8 | YouTube policy compliance | ✅ | ▶️ Manual (supervisor) | Player visible and unobstructed, branding and ads kept, no audio extraction, no ad blocking, no bypassing restrictions. |

**Automated check that ran here:** `npm run build` is clean (139 modules, no
errors); the `dist/` secret audit passed (no real key). Everything marked
"Manual" or "Pending" could not run without a key and a human watching real
video, exactly as the Spotify PoC's audio step could not run without Premium.

### The "101 / 150" message is correct error handling, not a bug

When the IFrame Player shows **"El propietario no permite incrustar este video
(error 101/150)"**, the PoC is working as designed. YouTube returns error codes
`101` and `150` when a video's owner has disabled embedding (or it is blocked in
the viewer's region). Per YouTube's Terms of Service we must **not** bypass that
restriction. So the PoC detects the non-embeddable video, shows the Spanish
message, and **advances to the next song** — that is exactly the required
behaviour, not a failure.

Two consequences:

- **No-key demo must use embeddable example ids.** The no-key path in
  `src/data/youtube-poc-songs.js` (`EXAMPLE_IFRAME_VIDEO_IDS`) exists only to
  let the owner *see* real playback without a Data API key. If an example id is
  not embeddable, the demo just shows the 101/150 message and the owner sees
  nothing play — which is why the examples are now four official Blender open
  movies (Big Buck Bunny, Sintel, Elephants Dream, Tears of Steel). They are
  Creative Commons uploads on the verified Blender channel, published to be
  shared and embedded, so their owners allow embedding. The earlier id
  `jNQXAC9IVRw` ("Me at the zoo") blocks embedding and is exactly the case that
  produced the owner's 101/150 error.
- **With the real API key this case is filtered out at the catalog, not hit at
  playback.** Catalog preparation resolves each song with `search.list` using
  `videoEmbeddable='true'`, and `videos.list` returns `status.embeddable`. Songs
  that cannot be embedded are marked "no disponible" (with a YouTube link)
  during preparation, so visitors never reach the 101/150 path for catalog
  songs. The error handler stays as a safety net for videos that stop being
  embeddable after they were resolved.

### Referer en dev http → error 153/101 (y cómo se resuelve)

En desarrollo servimos la app en `http://127.0.0.1:5173` (http), pero YouTube
es `https://`. En el cruce **http → https** el navegador, con su política de
referrer por defecto ("no-referrer-when-downgrade" o más estricta), **no manda
el Referer** a YouTube. Sin ese Referer, la página de embed responde
`playableInEmbed: false` y el IFrame Player lanza **error 153/101**, aunque la
Data API diga que el video sí es embebible. Verificado con `curl`: con header
`Referer: http://127.0.0.1:5173/` el embed devuelve `playableInEmbed: true`; sin
Referer devuelve el error de configuración.

Solución (dos piezas):

- **Meta referrer-policy en `index.html`:** `<meta name="referrer"
  content="strict-origin-when-cross-origin">`. Hace que el navegador mande el
  *origin* (`http://127.0.0.1:5173`) como Referer a cross-origin, incluso
  http → https, sin revelar la ruta completa ni degradar seguridad en https.
- **`host: 'https://www.youtube.com'` en `new YT.Player(...)`:** fuerza el
  dominio de embed con cookies/estado correctos, junto al `origin` que ya se
  pasaba.

En **producción sobre https** este problema no ocurre: https → https no es un
downgrade, así que el navegador manda el Referer con la política por defecto. La
meta y el `host` son inofensivos ahí y se quedan como refuerzo.

## Quota cost (validation 7)

The Data API has a **default daily budget of 10,000 units**. Costs:

| Call | Cost (units) | When it should run |
| --- | --- | --- |
| `search.list` | **100** | Catalog **preparation** only — once per song to find its `videoId`. |
| `videos.list` | **1** | Cheap; fine at runtime for fresh metadata of a known id. |

Why ids must be resolved in preparation, not per visit: resolving 200 songs
with `search.list` costs `200 × 100 = 20,000` units — already over the daily
budget for one pass. If that search ran on every visitor, the quota would be
exhausted almost immediately and nobody could play anything. The correct design
is to run `search.list` **once** while building the catalog, store each
`videoId` alongside the editorial entry, and at runtime use only the stored id
(and at most `videos.list` at 1 unit). This PoC runs `search.list` live **only**
because the catalog has no YouTube ids yet; the production catalog should carry
resolved ids so visits spend ~0 search quota.

## YouTube policy compliance (validation 8)

- The YouTube player is **visible and unobstructed** — a plain 16:9 container,
  nothing drawn over it.
- **YouTube branding and ads are kept.** We do not set `controls: 0` to hide the
  player chrome; our buttons add to it, they do not replace it.
- **No audio extraction, no downloads** — playback is the embedded player only.
- **No ad blocking** and **no bypassing** of embedding/region restrictions: a
  non-embeddable or region-blocked video surfaces as an error and is skipped.
- `rel: 0` limits related videos to the same channel (allowed), and `origin` is
  set for the embed.

Reference: YouTube IFrame Player API and YouTube API Services Terms of Service.

## How the supervisor tests this (private window, no Google account)

Without a Data API key you can still verify validations 2–6 and 8 using the
labeled EXAMPLE videoIds:

1. `npm install` then `npm run dev`.
2. Open a **private/incognito** window (so no Google/YouTube login exists) at
   `http://127.0.0.1:5173/#youtube`.
3. The banner will say the key is missing and that EXAMPLE ids are in use. Press
   play: a full video should play with **no login**. Confirm YouTube branding
   and ads appear (validation 2, 3, 8).
4. Use the app's own buttons: play/pause, previous/next, drag the seek bar,
   change volume, toggle shuffle and repeat (validation 4).
5. Let a video reach its end (or press next on the last track): the PoC advances
   to the next track automatically (validation 5).
6. Error path (validation 6): the error handler is exercised automatically if a
   video becomes unavailable; it shows a readable line and skips forward.

To test validations 1 and 7 (real metadata and quota):

1. Create a Data API v3 key in Google Cloud and restrict it (HTTP referrer +
   YouTube Data API v3 only), per `.env.example`.
2. Copy `.env.example` to `.env`, set `VITE_YOUTUBE_API_KEY`, restart `npm run
   dev`.
3. Reload `#youtube`. The PoC now resolves the five real songs via `search.list`
   + `videos.list`, shows real titles/channels/durations, and reports the quota
   spent in the step list.

## Pending (owner / supervisor)

- **`VITE_YOUTUBE_API_KEY`** — a restricted Data API v3 key. Without it,
  validations 1 (real metadata) and 7 (real quota measurement) cannot run.
- **Approval of the architecture.** Only after approval should the full catalog
  be migrated (ids resolved in preparation) and the Spotify playback code
  removed. This PoC does neither.
- **Per-song embeddability** — some videos may not be embeddable or may be
  region-locked; the catalog-preparation step should record this and prefer
  embeddable, CO-available uploads.

## Not done / risks

- Real Data API calls (validations 1, 7) are unverified here — no key in this
  environment. Code is written against the real endpoints; owner must supply a
  key to confirm.
- Video/audio playback cannot be observed in CI; validations 2–6, 8 need a human
  in a browser (steps above).
- The EXAMPLE videoIds are Google's own public videos used only to exercise the
  IFrame player without a key; they are not catalog data and the real app never
  uses them.
