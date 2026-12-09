# Prueba de concepto de reproducción (PoC) — resultados y alternativas

Documento para el supervisor del proyecto académico *Colombian December music
player*. Acompaña al código de la PoC entregado en esta rama
(`build/december-music-app`). La PoC es **independiente** del reproductor
principal: vive en el componente `src/components/PlaybackPoC.svelte` y se abre en
la ruta `#poc`.

## Regla fundamental (del dueño)

- La **Web API** de Spotify devuelve **metadatos** y acepta **comandos** de
  reproducción. **Nunca** devuelve archivos ni streams de audio.
- El **audio en el navegador** lo produce el **Web Playback SDK**, que registra
  esta página como un dispositivo Spotify Connect. La reproducción completa del
  SDK **requiere una cuenta Spotify Premium**.
- En este entorno **no hay token Premium**, así que el paso 4 (audio real) no se
  puede oír aquí. El código está escrito según la documentación del SDK, compila
  limpio y **degrada con honestidad**: si la cuenta no es Premium, muestra la
  limitación documentada; no finge sonido (RD-13).

## Qué entrega esta PoC

| Archivo | Responsabilidad |
|---|---|
| `src/services/spotify.js` | Se **extiende** (no se duplica) el flujo PKCE existente: `connect(scopes)` acepta `PLAYBACK_SCOPES`; se añaden `searchTrack`, `getTokenForPlayer`, `transferPlaybackTo`, `startPlayback`, `pausePlayback`, `nextTrack`, `previousTrack`, `seekTo` y un `playerFetch` central que traduce 401/403/404/429 a mensajes legibles. |
| `src/lib/webPlaybackSdk.js` | Carga el `<script>` oficial del SDK (`https://sdk.scdn.co/spotify-player.js`) una sola vez. Es la **única** dependencia añadida, y no es un paquete npm (RD-11). |
| `src/data/poc-songs.js` | Las 5 canciones de la PoC. La 001 lleva su id ya verificado; las otras 4 se resuelven en vivo por búsqueda. No se inventan ids. |
| `src/components/PlaybackPoC.svelte` | La interfaz de la PoC: una fila legible por cada una de las 6 validaciones, los botones de transporte y la tabla de las 5 pistas. |
| `src/main.js` | Enruta a la PoC cuando la URL trae `#poc` o cuando vuelve el callback OAuth iniciado por la PoC. |

### Las 5 canciones

| # | Canción | Artista | Cómo se resuelve |
|---|---|---|---|
| 001 | La pelea con el diablo | Octavio Mesa | id conocido `1Dpf8akMdacQjuvy79zrIo` → `GET /v1/tracks/{id}` |
| 040 | Cariñito | Rodolfo Aicardi | `GET /v1/search` (title+artist, market=CO) |
| 041 | Tormentos | Rodolfo Aicardi | `GET /v1/search` |
| 045 | Loquito por ti | Armando Hernández | `GET /v1/search` |
| 037 | El grillo | Darío Gómez | `GET /v1/search` |

## Las 6 validaciones y cómo correrlas en vivo (supervisor con Premium)

Requisitos previos:

1. Una **cuenta Spotify Premium** (sin ella, el paso 4 no suena; es lo esperado).
2. Una app registrada en el [Spotify Developer Dashboard](https://developer.spotify.com/dashboard)
   con el **Redirect URI** exacto `http://127.0.0.1:5173/callback`.
3. Copiar `.env.example` a `.env` y poner `VITE_SPOTIFY_CLIENT_ID`. **No** hay
   client secret en el flujo PKCE.
4. Un navegador de escritorio compatible con EME (Chrome, Edge o Firefox
   recientes). El SDK no funciona en todos los móviles.

Arranque:

```bash
npm install
npm run dev
# abrir  http://127.0.0.1:5173/#poc
```

Luego, en orden:

| # | Validación | Qué hace el código | Cómo lo verifica el supervisor |
|---|---|---|---|
| 1 | **Autenticación (PKCE)** | Botón *1. Conectar*: `connect(PLAYBACK_SCOPES)` reutiliza el PKCE existente (verifier S256, state, intercambio de código). Pide los scopes `streaming`, `user-read-playback-state`, `user-modify-playback-state`, `user-read-email`. | Al volver del redirect, la fila 1 queda en **ok** ("Sesión activa"). En DevTools no aparece ningún secreto ni el token en el almacenamiento persistente. |
| 2 | **Metadatos reales** | Botón *2. Resolver metadatos*: la 001 por `GET /v1/tracks/{id}`; las otras 4 por `GET /v1/search`. Rellena título, artista, álbum, portada y duración reales. | La tabla muestra 5 filas con duraciones reales y estado **resuelta**. Si una búsqueda no encuentra nada, la fila dice **sin coincidencia** (no se inventa id). |
| 3 | **Dispositivo SDK** | Botón *3. Iniciar dispositivo*: carga el SDK, crea `new Spotify.Player(...)`, registra `ready`/`not_ready`, y expone el `device_id`. | La fila 3 pasa a **ok** y muestra un `device_id`. En la app de escritorio de Spotify, "Espotifi — PoC diciembre" aparece como dispositivo Connect. |
| 4 | **Audio real en el navegador** | Botón *4. Reproducir*: `PUT /v1/me/player` transfiere la reproducción a este `device_id`, luego `PUT /v1/me/player/play` con las 5 `uris`. | **Con Premium**: suena audio en esta pestaña. **Sin Premium**: el SDK emite `account_error`; la fila 4 queda en **warn** con la limitación, sin sonido simulado. |
| 5 | **Comandos** | Botones de transporte: play/pausa (`togglePlay` del SDK), siguiente/anterior (`POST /next` y `/previous`) y seek (`PUT /seek?position_ms`). | Cada botón cambia el estado real del reproductor; el tiempo transcurrido avanza (se lee `getCurrentState` cada segundo). |
| 6 | **Restricciones** | `playerFetch` central y los listeners del SDK traducen: 401/`authentication_error` → *autorización*; 403/`account_error` → *suscripción (Premium)*; 404 → *sin dispositivo*; 429 → *límite de tasa* honrando `Retry-After`. | Forzar cada caso: cuenta no Premium (403/`account_error`), token expirado (401) y, para 429, repetir solicitudes; la fila 6 muestra el mensaje legible correspondiente. |

### Qué NO se puede verificar en este entorno

El paso 4 (oír audio) necesita Premium y un navegador con salida de audio; en
CI/sandbox no hay ni token Premium ni audio. Por eso el código queda escrito y
documentado, compila limpio (`npm run build`), y la PoC lo marca como pendiente
de la prueba en vivo del supervisor en vez de fabricar un resultado.

## Los tres mecanismos de reproducción comparados

| Mecanismo | Qué oye el usuario | Controles | Requisitos | RF-06..12 |
|---|---|---|---|---|
| **Web Playback SDK** (primario) | Audio **en el navegador**; la página es un dispositivo Connect. | Transporte propio completo (play, pausa, sig/ant, seek, volumen). | Premium, scopes de streaming, navegador de escritorio compatible, interacción del usuario para empezar. | Cubribles en su totalidad. |
| **Spotify Connect vía Web API** | Audio en **otro** dispositivo Spotify activo (app de escritorio/móvil/altavoz). | Comandos vía Web API; no hay motor de audio propio en la web. | Premium **y** un dispositivo elegible ya activo; sin dispositivo, 404. | Cubribles, pero dependen de que exista un dispositivo externo; sin él, la demo no reproduce. |
| **Spotify Embed** (fallback) | El iframe oficial de Spotify reproduce dentro de la página. | Los del reproductor incrustado de Spotify; **no** hay transporte propio ni `seek`/volumen a medida. | El más simple: sin OAuth para reproducir, sin Premium para previews; limitado por lo que el embed permite. | **Parcialmente incumplidos**: RF-08/10/11 (sig/ant propio, volumen, shuffle/repeat a medida) y la persistencia RF-12 no se controlan desde la app. |

Notas:

- El SDK y Connect comparten la necesidad de Premium para **iniciar**
  reproducción; su diferencia es **dónde** suena el audio (esta pestaña vs. un
  dispositivo externo).
- El Embed evita Premium y OAuth para una experiencia reducida, pero cede el
  control de la interfaz: no se pueden cumplir los controles personalizados que
  piden RF-06..12.

## Recomendación y decisión del dueño

**Recomendación: usar el Web Playback SDK como mecanismo principal del
reproductor completo**, con el **Embed de Spotify como fallback explícito**
cuando la cuenta no sea Premium o el navegador no soporte el SDK.

Motivos, en una línea cada uno:

1. Es el único mecanismo que reproduce **dentro de la app** y permite cumplir
   todos los controles RF-06..12 con interfaz propia.
2. No exige que el usuario tenga ya otro dispositivo Spotify abierto, a
   diferencia de Connect.
3. El Embed cubre el caso no-Premium sin fingir audio, a cambio de controles
   reducidos y documentados.

**Decisión que necesita el dueño (una sola):** aprobar cuál mecanismo se
implementa en el reproductor completo —

- **A. Web Playback SDK** (recomendado; requiere aprobar la dependencia del
  `<script>` oficial del SDK y asumir el requisito de Premium para audio), o
- **B. Spotify Connect vía Web API** (sin SDK, pero exige un dispositivo externo
  activo en cada demo), o
- **C. solo Embed** (experiencia reducida aprobada explícitamente, con RF-08/10/11
  y parte de RF-12 marcados como no cumplidos).

El mecanismo secundario/fallback se deriva de esa elección (con A, el fallback
natural es C).
