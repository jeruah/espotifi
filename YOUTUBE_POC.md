# YouTube playback — proof of concept

Status: **PROPOSED, pending supervisor approval of this PoC.** This document
describes a five-track trial of playback with
YouTube. Nothing in the main app changed: the Spotify player
(`src/components/MusicPlayer.svelte`) is untouched and still works. The YouTube
PoC lives on its own route (`#youtube`) and its own files.

## What this PoC is

A separate route for testing whether five December songs can play in full using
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
| `src/data/youtube-poc-songs.js` | The five catalog songs and their resolved candidate video IDs and a clearly-labeled set of EXAMPLE embeddable videoIds for the no-key path. |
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
  `http://localhost:5173/*` for local dev and `https://your-domain/*` for
  production.
- **API restriction:** restrict the key to **YouTube Data API v3** only.

> **Host: usar `localhost`, no `127.0.0.1`.** Google/YouTube **rechaza** el
> referrer desde `127.0.0.1` pero **sí** lo acepta desde `localhost`. Con el
> referrer `http://localhost:5173/*` en la API Key, el embed de YouTube
> reproduce. Por eso el dev server se sirve en **http://localhost:5173**
> (`vite.config.js`, host `localhost`, puerto 5173, strictPort). La API Key
> debe tener `http://localhost:5173/*` como referrer permitido.

The build was audited: `dist/` contains only the literal `VITE_YOUTUBE_API_KEY`
lookup, no real key value, and no Google `AIza…` string.

## Prueba real en la rama · 9 de diciembre de 2026

En Chromium visible con perfil temporal sin cuenta, un clic en `#youtube` inició la prueba desde `http://127.0.0.1:5173/`. La primera petición de documento a YouTube incluyó ese origen como Referer. La Data API devolvió metadatos de las cinco canciones. El IFrame Player devolvió **150 para las cinco**, sin avance del contador.

| Prueba | Resultado observado |
| --- | --- |
| Cinco candidatos del PoC con el host habitual | 5/5 con metadatos, 0/5 con reproducción insertada. El resultado individual y el ID quedaron visibles tras los saltos. |
| Mismo PoC con el dominio oficial de privacidad mejorada | La lista llegó otra vez al último error con el contador en cero. Se conservó el host habitual. |
| Iframe mínimo, mismo origen y navegador, sin componentes de la app | La primera canción apareció indisponible. El control de Blender (Big Buck Bunny) alcanzó 3 s de video. |
| Mismo par de videos con HTTPS local y certificado efímero | La primera canción siguió indisponible y Blender volvió a superar 3 s. |
| Otros candidatos del mismo repertorio | Las versiones consultadas de Octavio Mesa, Rodolfo Aicardi y Tony Camargo tampoco arrancaron en el iframe mínimo. No se sustituyeron las grabaciones por versiones sin verificar. |

El resultado varía según el contenido en este entorno. El código 150 documenta la negativa de YouTube a permitir el embed. La causa concreta de esa decisión (por ejemplo, la política aplicable a ese video en ese origen) sigue sin confirmar. HTTP → HTTPS no es un downgrade. Abrir el embed en la barra de direcciones tampoco reproduce la petición desde una página contenedora. [Errores del IFrame Player](https://developers.google.com/youtube/iframe_api_reference#onError) · [Identificación de la página contenedora](https://developers.google.com/youtube/terms/required-minimum-functionality#api-client-identity-and-credentials)

## Comportamiento del PoC

Con clave, la ruta reutiliza los cinco IDs candidatos y consulta sus metadatos reales con `videos.list`. Se eliminaron las cinco búsquedas repetidas por visita. Sin clave, la ruta conserva la prueba independiente con ejemplos de Blender. La API de metadatos y la reproducción se evalúan por separado.

La columna **Último error** conserva el código por pista y ofrece el enlace oficial para abrirla en YouTube. Un error de pista avanza en orden y se detiene al final, incluso con repetición o aleatorio. El error 153 detiene el recorrido para diagnosticar la identificación del cliente. Solo una transición tras un evento de fin y el inicio de la pista siguiente acredita avance natural. Abrir un enlace externo no acredita reproducción dentro de la app.

## Muestra de 10 canciones · embed real desde localhost · 9 de diciembre de 2026

Con la API Key del dueño (referrer `http://localhost:5173/*`) y el dato
confirmado de que YouTube acepta `localhost` pero rechaza `127.0.0.1`, se
verificaron 10 canciones variadas del catálogo (ocasiones Alborada, Velitas,
Nochebuena y Año Viejo). Para cada una: resolución del `videoId`, `videos.list`
para confirmar `status.embeddable`, duración y restricción de región, y una
prueba del **embed real** pidiendo `https://www.youtube.com/embed/<id>` con
`Referer: http://localhost:5173/` y leyendo `status:OK` + `playableInEmbed:true`.
El detalle por canción está en `src/data/youtube-sample.json`.

- **Tasa de éxito: 10/10 reproducen de verdad** (embed real OK en las 10).
- **Cuota Data API gastada: 10 unidades** (10 × `videos.list` a 1u).
  `search.list` (100u) **no se usó**: su cuota diaria estaba agotada (HTTP 429),
  así que el `videoId` se resolvió por la página pública de resultados, sin
  consumir cuota de búsqueda.
- **No embebibles: ninguna.** En esta muestra `status.embeddable=true` coincidió
  con un embed real reproducible en las 10, pero esa coincidencia se comprobó
  canción por canción, no se dio por supuesta.

El script reproducible es `scripts/verify-youtube-sample.mjs`. Espacia las
peticiones porque YouTube limita ráfagas desde una misma IP.

## Comprobación del supervisor

1. Con la clave restringida al origen local y a YouTube Data API v3, ejecutar `npm run dev` y abrir `http://127.0.0.1:5173/#youtube` en una sesión sin cuenta.
2. Pulsar reproducir. Anotar por pista el ID, código, avance observable, navegador y red. Comparar el mismo ID y origen en otra red o navegador si se quiere aislar esa diferencia.
3. Cuando un candidato funcione, comprobar audio y video, controles, final natural y transición. Mantener visibles la imagen, los controles, la marca y los anuncios de YouTube.
4. Autorizar la migración únicamente tras revisar la evidencia del repertorio real. La prueba de Blender valida el entorno para ese video. La salida oficial a YouTube es una alternativa externa y requiere una decisión de alcance si se propone como experiencia principal.
