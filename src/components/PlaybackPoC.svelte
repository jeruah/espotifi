<script>
  // Playback proof-of-concept (RF-06..RF-12), separate from the main player.
  //
  // It exercises six validations end to end against the REAL Spotify Web API
  // and the REAL Web Playback SDK. There is no Premium token in the build/CI
  // environment, so steps that need audio cannot be heard here; the PoC codes
  // them correctly and degrades honestly — it shows the documented limitation
  // instead of faking sound (RD-13). The supervisor runs the live check with a
  // Premium login; PLAYBACK_POC.md has the step-by-step.
  //
  // Division of labor (the owner's hard rule):
  //   - Web API: metadata + playback COMMANDS, never audio. (/search, /me/player/*)
  //   - Web Playback SDK: the actual in-browser audio device. Premium only.
  import { onMount, onDestroy } from 'svelte';
  import {
    connect,
    handleRedirectCallback,
    isConfigured,
    isConnected,
    PLAYBACK_SCOPES,
    getTokenForPlayer,
    getTrack,
    searchTrack,
    transferPlaybackTo,
    startPlayback,
    pausePlayback,
    nextTrack,
    previousTrack,
    seekTo,
    formatDuration,
    SpotifyError
  } from '../services/spotify.js';
  import { loadWebPlaybackSdk } from '../lib/webPlaybackSdk.js';
  import { POC_SONGS } from '../data/poc-songs.js';

  // --- Readable status model: one line per validation, student-traceable. ---
  // Each step holds a state ('idle'|'running'|'ok'|'warn'|'error') and a note.
  let steps = $state({
    auth: { label: '1. Autenticación (PKCE)', state: 'idle', note: 'Sin iniciar.' },
    metadata: { label: '2. Metadatos reales de 5 canciones', state: 'idle', note: 'Sin iniciar.' },
    device: { label: '3. Dispositivo Web Playback SDK', state: 'idle', note: 'Sin iniciar.' },
    play: { label: '4. Reproducción real en el navegador', state: 'idle', note: 'Sin iniciar.' },
    commands: { label: '5. Controles (play/pausa/sig/ant/seek)', state: 'idle', note: 'Sin iniciar.' },
    restrictions: { label: '6. Autorización / Premium / límite de tasa', state: 'idle', note: 'Sin iniciar.' }
  });

  let configured = $state(false);
  let connected = $state(false);
  let tracks = $state([]); // resolved PoC tracks: {key,title,artist,uri,durationMs,...}
  let deviceId = $state(null);
  let playerState = $state(null); // live SDK state: paused, position, duration
  let busy = $state(false);

  let player = null; // the Spotify.Player instance (SDK)
  let positionTimer = null;

  function setStep(id, state, note) {
    steps[id] = { ...steps[id], state, note };
  }

  // Map a SpotifyError kind to a readable restriction message and mark step 6.
  function reportRestriction(error) {
    const kind = error instanceof SpotifyError ? error.kind : 'unknown';
    if (kind === 'subscription') {
      setStep('restrictions', 'warn', 'Suscripción: la cuenta no es Premium (403). La reproducción SDK no está disponible; el resto del flujo queda documentado.');
    } else if (kind === 'expired') {
      setStep('restrictions', 'warn', 'Autorización: la sesión expiró. Vuelve a conectar.');
    } else if (kind === 'rate_limit') {
      setStep('restrictions', 'warn', `Límite de tasa (429). Honramos Retry-After: ${error.retryAfter} s.`);
    } else if (kind === 'no_device') {
      setStep('restrictions', 'warn', 'No hay dispositivo activo. Inicia el reproductor SDK o abre Spotify.');
    } else {
      setStep('restrictions', 'warn', error.message ?? 'Restricción de Spotify.');
    }
  }

  // One-shot flag so main.js re-routes here after the OAuth redirect, which
  // drops the URL hash. Set before connect(), cleared when the callback lands.
  const POC_RETURN_FLAG = 'poc_oauth_return';

  onMount(async () => {
    configured = isConfigured();
    // Finish an OAuth redirect that started from the PoC (reuses the shared
    // PKCE callback handler; no duplicate auth code).
    if (sessionStorage.getItem(POC_RETURN_FLAG) !== null) {
      sessionStorage.removeItem(POC_RETURN_FLAG);
      setStep('auth', 'running', 'Completando la autorización de Spotify…');
      try {
        const outcome = await handleRedirectCallback();
        if (outcome === 'denied') {
          setStep('auth', 'error', 'Cancelaste la conexión con Spotify.');
        }
      } catch (error) {
        setStep('auth', 'error', error.message);
      }
    }
    connected = isConnected();
    if (connected) {
      setStep('auth', 'ok', 'Sesión activa con los permisos de reproducción (PKCE).');
    }
  });

  onDestroy(() => {
    stopPositionTimer();
    // Release the SDK device so it does not linger as a Connect target.
    if (player) player.disconnect();
  });

  // --- Validation 1: authentication (PKCE), reusing the existing flow. ---
  // The PoC needs playback scopes, so it calls connect(PLAYBACK_SCOPES). The
  // PKCE generation, token exchange and callback handling are the existing
  // service code, unchanged.
  async function handleConnect() {
    setStep('auth', 'running', 'Redirigiendo a Spotify para autorizar (PKCE + scopes de reproducción)…');
    try {
      // Mark the return so main.js mounts the PoC again after the redirect.
      sessionStorage.setItem(POC_RETURN_FLAG, '1');
      await connect(PLAYBACK_SCOPES);
      // connect() navigates away; control returns after the redirect callback,
      // which App/main already handle on load.
    } catch (error) {
      setStep('auth', 'error', error.message);
    }
  }

  // --- Validation 2: real metadata for the 5 songs via /tracks and /search. ---
  async function resolveMetadata() {
    setStep('metadata', 'running', 'Resolviendo las 5 canciones contra Spotify…');
    const resolved = [];
    try {
      for (const song of POC_SONGS) {
        if (song.trackId) {
          // Known id (song 001): read metadata directly with GET /v1/tracks/{id}.
          const meta = await getTrack(song.trackId);
          resolved.push({
            ...song,
            uri: `spotify:track:${song.trackId}`,
            resolvedTitle: meta.title,
            resolvedArtist: meta.artist,
            album: meta.album,
            artworkUrl: meta.artworkUrl,
            durationMs: meta.durationMs,
            resolved: true
          });
        } else {
          const meta = await searchTrack(song.title, song.artist);
          if (!meta) {
            // No match: keep the row honest, do not invent an id (RD-13).
            resolved.push({ ...song, resolved: false });
            continue;
          }
          resolved.push({
            ...song,
            trackId: meta.id,
            uri: meta.uri,
            resolvedTitle: meta.title,
            resolvedArtist: meta.artist,
            album: meta.album,
            artworkUrl: meta.artworkUrl,
            durationMs: meta.durationMs,
            resolved: true
          });
        }
      }
      tracks = resolved;
      const okCount = resolved.filter((t) => t.resolved).length;
      setStep('metadata', okCount === resolved.length ? 'ok' : 'warn',
        `${okCount}/${resolved.length} canciones resueltas con metadatos reales de Spotify.`);
    } catch (error) {
      reportRestriction(error);
      setStep('metadata', 'error', error.message);
    }
  }

  // --- Validation 3: initialize the SDK device (load SDK, create Player). ---
  async function initDevice() {
    setStep('device', 'running', 'Cargando el SDK y creando el reproductor…');
    try {
      const Spotify = await loadWebPlaybackSdk();
      player = new Spotify.Player({
        name: 'Espotifi — PoC diciembre',
        // The SDK asks for a token here; we hand it the PKCE access token.
        getOAuthToken: (cb) => {
          getTokenForPlayer()
            .then(cb)
            .catch((error) => setStep('auth', 'error', error.message));
        },
        volume: 0.8
      });

      // 'ready' gives the device_id the Web API targets for transfer/play.
      player.addListener('ready', ({ device_id }) => {
        deviceId = device_id;
        setStep('device', 'ok', `Dispositivo listo. device_id: ${device_id}`);
      });
      // 'not_ready' means the device went offline (e.g. network drop).
      player.addListener('not_ready', ({ device_id }) => {
        setStep('device', 'warn', `El dispositivo quedó inactivo (device_id: ${device_id}).`);
      });

      // --- Validation 6 wired at the source: the SDK's own error channels. ---
      player.addListener('initialization_error', ({ message }) => {
        setStep('device', 'error', `No se pudo inicializar el SDK: ${message}`);
      });
      player.addListener('authentication_error', ({ message }) => {
        setStep('restrictions', 'warn', `Autenticación rechazada por el SDK: ${message}. Vuelve a conectar.`);
        setStep('device', 'error', 'Token rechazado por el SDK.');
      });
      player.addListener('account_error', ({ message }) => {
        // This is the non-Premium signal: the SDK cannot stream without Premium.
        setStep('restrictions', 'warn', `Suscripción: cuenta sin Premium. El SDK no puede reproducir (${message}).`);
        setStep('device', 'warn', 'La cuenta no es Premium: sin audio en el navegador.');
        setStep('play', 'warn', 'Paso 4 no disponible sin Premium. Documentado, no simulado.');
      });
      player.addListener('playback_error', ({ message }) => {
        setStep('play', 'error', `Error de reproducción: ${message}`);
      });

      // Live state drives the transport labels and progress (RF-07/09/12).
      player.addListener('player_state_changed', (state) => {
        playerState = state;
      });

      const ok = await player.connect();
      if (!ok) {
        setStep('device', 'error', 'player.connect() devolvió false: el navegador o la cuenta no permiten el SDK.');
      }
    } catch (error) {
      setStep('device', 'error', error.message ?? 'Fallo al inicializar el dispositivo.');
    }
  }

  // --- Validation 4: transfer playback here, then play the 5 track uris. ---
  async function startAudio() {
    if (!deviceId) {
      setStep('play', 'warn', 'Primero inicia el dispositivo (paso 3).');
      return;
    }
    const uris = tracks.filter((t) => t.resolved && t.uri).map((t) => t.uri);
    if (!uris.length) {
      setStep('play', 'warn', 'Primero resuelve los metadatos (paso 2).');
      return;
    }
    busy = true;
    setStep('play', 'running', 'Transfiriendo la reproducción a este navegador y reproduciendo…');
    try {
      await transferPlaybackTo(deviceId, false);
      await startPlayback(deviceId, uris);
      setStep('play', 'ok', 'Reproducción iniciada en el dispositivo del navegador (verificación auditiva: supervisor con Premium).');
      startPositionTimer();
    } catch (error) {
      reportRestriction(error);
      setStep('play', error instanceof SpotifyError && error.kind === 'subscription' ? 'warn' : 'error', error.message);
    } finally {
      busy = false;
    }
  }

  // --- Validation 5: the basic transport commands. ---
  async function command(fn, label) {
    if (!deviceId) {
      setStep('commands', 'warn', 'Inicia el dispositivo (paso 3) antes de enviar comandos.');
      return;
    }
    busy = true;
    try {
      await fn();
      setStep('commands', 'ok', `Comando "${label}" enviado.`);
    } catch (error) {
      reportRestriction(error);
      setStep('commands', error instanceof SpotifyError && error.kind === 'subscription' ? 'warn' : 'error', error.message);
    } finally {
      busy = false;
    }
  }

  // Prefer the SDK's own pause/resume for low latency (they need no device_id).
  async function togglePlay() {
    if (!player) {
      await command(() => pausePlayback(deviceId), 'pausa');
      return;
    }
    busy = true;
    try {
      await player.togglePlay();
      setStep('commands', 'ok', 'Comando "play/pausa" enviado (SDK togglePlay).');
    } catch (error) {
      setStep('commands', 'error', error.message ?? 'No se pudo alternar la reproducción.');
    } finally {
      busy = false;
    }
  }

  function doSeek(event) {
    const positionMs = Number(event.target.value);
    command(() => seekTo(deviceId, positionMs), 'seek');
  }

  // Poll position while playing so elapsed time advances (RF-09). The SDK only
  // pushes state on changes, so we read getCurrentState between pushes.
  function startPositionTimer() {
    stopPositionTimer();
    positionTimer = setInterval(async () => {
      if (player) {
        const state = await player.getCurrentState();
        if (state) playerState = state;
      }
    }, 1000);
  }
  function stopPositionTimer() {
    if (positionTimer) {
      clearInterval(positionTimer);
      positionTimer = null;
    }
  }

  const currentTrackName = $derived(
    playerState?.track_window?.current_track?.name ?? null
  );
  const positionMs = $derived(playerState?.position ?? 0);
  const durationMs = $derived(playerState?.duration ?? 0);
</script>

<section class="poc" aria-label="Prueba de concepto de reproducción">
  <header>
    <h1>Prueba de concepto — Reproducción Spotify</h1>
    <p class="intro">
      Este módulo ejercita las seis validaciones de reproducción contra la API
      real de Spotify y el SDK real de Web Playback. Sin una cuenta Premium el
      audio del paso 4 no suena aquí; el supervisor hace esa prueba en vivo
      (ver <code>PLAYBACK_POC.md</code>). Nada se simula.
    </p>
  </header>

  {#if !configured}
    <p class="banner" role="alert">
      Falta configurar <code>VITE_SPOTIFY_CLIENT_ID</code> y
      <code>VITE_SPOTIFY_REDIRECT_URI</code> en <code>.env</code>.
    </p>
  {/if}

  <!-- Step list: one readable row per validation (RD-02). -->
  <ol class="steps">
    {#each Object.entries(steps) as [id, step] (id)}
      <li class={`step ${step.state}`}>
        <span class="step-label">{step.label}</span>
        <span class="step-state" role="status">{step.state}</span>
        <span class="step-note">{step.note}</span>
      </li>
    {/each}
  </ol>

  <div class="actions">
    {#if !connected}
      <button onclick={handleConnect} disabled={!configured}>1. Conectar con Spotify</button>
    {:else}
      <span class="ok-pill">Conectado</span>
    {/if}
    <button onclick={resolveMetadata} disabled={!connected || busy}>2. Resolver metadatos</button>
    <button onclick={initDevice} disabled={!connected || busy}>3. Iniciar dispositivo</button>
    <button onclick={startAudio} disabled={!connected || !deviceId || busy}>4. Reproducir</button>
  </div>

  {#if deviceId}
    <!-- Validation 5: transport -->
    <div class="transport" role="group" aria-label="Controles de reproducción">
      <button aria-label="Anterior" onclick={() => command(() => previousTrack(deviceId), 'anterior')} disabled={busy}>⏮</button>
      <button aria-label="Reproducir o pausar" onclick={togglePlay} disabled={busy}>⏯</button>
      <button aria-label="Siguiente" onclick={() => command(() => nextTrack(deviceId), 'siguiente')} disabled={busy}>⏭</button>
      <label class="seek">
        <span class="sr-only">Buscar posición</span>
        <input
          type="range"
          min="0"
          max={durationMs || 1}
          value={positionMs}
          onchange={doSeek}
          aria-label="Posición de reproducción"
        />
      </label>
      <span class="time">{formatDuration(positionMs)} / {formatDuration(durationMs)}</span>
    </div>
    {#if currentTrackName}
      <p class="now">Sonando (según el estado del reproductor): <strong>{currentTrackName}</strong></p>
    {/if}
  {/if}

  {#if tracks.length}
    <table class="tracks">
      <thead>
        <tr><th>#</th><th>Canción</th><th>Artista</th><th>Duración</th><th>Estado</th></tr>
      </thead>
      <tbody>
        {#each tracks as t (t.key)}
          <tr>
            <td>{t.key}</td>
            <td>{t.resolvedTitle ?? t.title}</td>
            <td>{t.resolvedArtist ?? t.artist}</td>
            <td>{t.durationMs ? formatDuration(t.durationMs) : '—'}</td>
            <td>{t.resolved ? 'resuelta' : 'sin coincidencia'}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
</section>

<style>
  .poc {
    max-width: 900px;
    margin: 0 auto;
    padding: 1.5rem clamp(1rem, 4vw, 2rem);
    color: var(--text, #eee);
  }
  h1 { font-size: 1.4rem; margin: 0 0 0.5rem; }
  .intro { color: var(--text-muted, #aaa); font-size: 0.95rem; }
  .banner {
    padding: 0.75rem 1rem;
    border: 1px solid var(--warn-text, #e0a44a);
    border-radius: 0.5rem;
    background: rgba(255, 192, 98, 0.12);
  }
  .steps { list-style: none; padding: 0; margin: 1.25rem 0; display: grid; gap: 0.5rem; }
  .step {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0.25rem 0.75rem;
    padding: 0.6rem 0.8rem;
    border: 1px solid var(--line, #333);
    border-left-width: 4px;
    border-radius: 0.4rem;
  }
  .step-label { font-weight: 600; }
  .step-note { grid-column: 1 / -1; font-size: 0.85rem; color: var(--text-muted, #aaa); }
  .step-state {
    font-size: 0.75rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    align-self: center;
  }
  /* State colors double with the border and text, not color alone (a11y). */
  .step.idle { border-left-color: #666; }
  .step.running { border-left-color: #4a90d9; }
  .step.ok { border-left-color: #3fab5a; }
  .step.warn { border-left-color: #e0a44a; }
  .step.error { border-left-color: #d9534f; }

  .actions, .transport { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin: 1rem 0; }
  button {
    padding: 0.5rem 0.9rem;
    border: 1px solid var(--line, #444);
    border-radius: 0.5rem;
    background: var(--surface, #222);
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  button:disabled { opacity: 0.45; cursor: not-allowed; }
  button:focus-visible { outline: 2px solid var(--focus, #4a90d9); outline-offset: 2px; }
  .ok-pill {
    padding: 0.4rem 0.8rem;
    border-radius: 999px;
    background: rgba(63, 171, 90, 0.2);
    border: 1px solid #3fab5a;
    font-size: 0.85rem;
  }
  .seek { flex: 1; min-width: 160px; }
  .seek input { width: 100%; }
  .time { font-variant-numeric: tabular-nums; font-size: 0.85rem; }
  .now { font-size: 0.9rem; color: var(--text-muted, #aaa); }
  .tracks { width: 100%; border-collapse: collapse; margin-top: 1rem; font-size: 0.9rem; }
  .tracks th, .tracks td { text-align: left; padding: 0.4rem 0.6rem; border-bottom: 1px solid var(--line, #333); }
  .sr-only {
    position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
    overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0;
  }
</style>
