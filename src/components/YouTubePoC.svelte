<script>
  // YouTube playback proof-of-concept (PROPOSED architecture — see YOUTUBE_POC.md).
  //
  // It is a SEPARATE route/component; it does NOT touch the Spotify player.
  // It exercises eight validations against the REAL YouTube IFrame Player API
  // and the REAL YouTube Data API v3. There is no Data API key in this build
  // environment, so the metadata/quota validations (1 and 7) cannot run here;
  // the component codes them correctly against the env key and says clearly
  // when the key is missing — it never invents videoIds or API responses.
  //
  // Division of labor (the owner's hard rule, mirroring the Spotify PoC):
  //   - Data API v3 (key): metadata only — search.list / videos.list. Expensive
  //     search runs in catalog PREPARATION, not per visit (validation 7).
  //   - IFrame Player API (no key, no login): the actual video playback. Our
  //     OWN controls below drive it; YouTube keeps its branding and ads.
  import { onMount, onDestroy } from 'svelte';
  import {
    isDataApiConfigured,
    resolveVideoId,
    fetchVideoDetails,
    formatDuration,
    YouTubeError
  } from '../lib/youtube.js';
  import { loadIframePlayerApi } from '../lib/iframePlayer.js';
  import { YOUTUBE_POC_SONGS, EXAMPLE_IFRAME_VIDEO_IDS } from '../data/youtube-poc-songs.js';

  // --- Readable status model: one line per validation, student-traceable. ---
  // state: 'idle' | 'running' | 'ok' | 'warn' | 'error'
  let steps = $state({
    metadata: { label: '1. Metadatos reales (Data API v3)', state: 'idle', note: 'Pendiente de VITE_YOUTUBE_API_KEY.' },
    noauth: { label: '2. Reproducción sin cuenta Google', state: 'idle', note: 'Sin iniciar.' },
    playback: { label: '3. Reproducción completa (embeddable)', state: 'idle', note: 'Sin iniciar.' },
    controls: { label: '4. Controles propios sobre el IFrame', state: 'idle', note: 'Sin iniciar.' },
    autoadvance: { label: '5. Transición automática entre canciones', state: 'idle', note: 'Sin iniciar.' },
    errors: { label: '6. Errores (no embeddable / no disponible / región)', state: 'idle', note: 'Sin iniciar.' },
    quota: { label: '7. Cuota Data API (search=100, videos=1)', state: 'idle', note: 'Pendiente de clave real; documentado en YOUTUBE_POC.md.' },
    policies: { label: '8. Políticas YouTube (player visible, branding, anuncios)', state: 'idle', note: 'Sin iniciar.' }
  });

  // The playlist the PoC plays. Without a Data API key it falls back to the
  // documented EXAMPLE ids so the IFrame validations (2..6, 8) still run.
  let playlist = $state([]);
  let usingExample = $state(false);
  let currentIndex = $state(0);

  // Live player state read from the IFrame API (never assumed from a command).
  let playerReady = $state(false);
  let isPlaying = $state(false);
  let positionMs = $state(0);
  let durationMs = $state(0);
  let volumePercent = $state(80);
  let shuffle = $state(false);
  let repeat = $state(false);
  let errorMessage = $state('');

  const dataApiReady = isDataApiConfigured();

  let player = null; // the YT.Player instance
  let positionTimer = null;
  let YT = null; // the window.YT namespace

  function setStep(id, state, note) {
    steps[id] = { ...steps[id], state, note };
  }

  const current = $derived(playlist[currentIndex] ?? null);
  const hasPrev = $derived(currentIndex > 0);
  const hasNext = $derived(currentIndex < playlist.length - 1);

  onMount(async () => {
    // Build the playlist. With a key, resolve the five catalog songs for real
    // (validation 1). Without a key, use the documented EXAMPLE ids so the
    // IFrame-only validations still run, and say so plainly.
    if (dataApiReady) {
      await resolveCatalogSongs();
    } else {
      usingExample = true;
      playlist = EXAMPLE_IFRAME_VIDEO_IDS.map((videoId, i) => ({
        key: `ejemplo-${i + 1}`,
        title: `Video de EJEMPLO ${i + 1} (no es del catálogo)`,
        artist: 'Ejemplo embeddable de YouTube',
        videoId,
        embeddable: true
      }));
      setStep('metadata', 'warn', 'Sin VITE_YOUTUBE_API_KEY: no se resolvieron las 5 canciones del catálogo. Validación 1 PENDIENTE del dueño.');
      setStep('quota', 'warn', 'Sin clave real no se mide cuota. search.list=100, videos.list=1; ids se resuelven en preparación, no por visita.');
    }
    // Load the IFrame API (no key, no login) and build the player.
    await initPlayer();
  });

  onDestroy(() => {
    stopPositionTimer();
    if (player && typeof player.destroy === 'function') player.destroy();
  });

  // --- Validation 1: real metadata for the 5 songs via the Data API. ---
  // search.list resolves title+artist -> videoId (prep cost: 100 units each);
  // the PoC runs it live here only because the catalog has no YouTube ids yet.
  async function resolveCatalogSongs() {
    setStep('metadata', 'running', 'Resolviendo las 5 canciones en la YouTube Data API…');
    const resolved = [];
    try {
      for (const song of YOUTUBE_POC_SONGS) {
        const hit = await resolveVideoId(song.title, song.artist);
        if (!hit) {
          resolved.push({ ...song, videoId: null, unresolved: true });
          continue;
        }
        // videos.list (1 unit) confirms embeddable + duration + region.
        const details = await fetchVideoDetails(hit.videoId);
        resolved.push({
          ...song,
          videoId: hit.videoId,
          ytTitle: details?.title ?? hit.title,
          channelTitle: details?.channelTitle ?? hit.channelTitle,
          thumbnailUrl: details?.thumbnailUrl ?? hit.thumbnailUrl,
          durationMs: details?.durationMs ?? 0,
          embeddable: details?.embeddable ?? false,
          regionRestriction: details?.regionRestriction ?? null
        });
      }
      playlist = resolved;
      const okCount = resolved.filter((s) => s.videoId).length;
      setStep('metadata', okCount === resolved.length ? 'ok' : 'warn',
        `${okCount}/${resolved.length} canciones con metadatos reales de la Data API.`);
      setStep('quota', 'ok',
        `Se gastaron ~${resolved.length * 101} unidades (search=100 + videos=1 por canción). En producción esto corre en preparación, no por visita.`);
    } catch (error) {
      reportDataApiError(error);
    }
  }

  // Map a YouTubeError to a readable Spanish line and mark the relevant steps.
  function reportDataApiError(error) {
    const kind = error instanceof YouTubeError ? error.kind : 'unknown';
    const note = error?.message ?? 'Error de la YouTube Data API.';
    if (kind === 'quota') setStep('quota', 'error', note);
    setStep('metadata', 'error', note);
    errorMessage = note;
  }

  // --- Validations 2, 3, 4, 8: build the real IFrame player. ---
  async function initPlayer() {
    if (!playlist.length) {
      setStep('playback', 'warn', 'No hay videos para reproducir.');
      return;
    }
    setStep('noauth', 'running', 'Cargando el reproductor de YouTube (sin login)…');
    try {
      YT = await loadIframePlayerApi();
    } catch (error) {
      setStep('noauth', 'error', error.message);
      return;
    }

    const first = playlist[currentIndex];
    player = new YT.Player('youtube-poc-player', {
      videoId: first.videoId ?? undefined,
      // host: fuerza el dominio de embed con cookies/estado correctos y, junto
      // con la meta referrer-policy del <head>, evita el error 153/101 cuando
      // dev corre en http y YouTube es https (el navegador puede cortar el
      // Referer en el cruce http->https).
      host: 'https://www.youtube.com',
      // Validation 8: let YouTube control its own branding/ads/related. We do
      // NOT pass controls:0 to hide the player chrome; our buttons ADD to it,
      // they do not obstruct or replace YouTube's player.
      playerVars: {
        playsinline: 1,
        rel: 0, // show related videos from the same channel only (allowed)
        origin: window.location.origin
      },
      events: {
        onReady: onPlayerReady,
        onStateChange: onPlayerStateChange,
        onError: onPlayerError
      }
    });
  }

  function onPlayerReady() {
    playerReady = true;
    // La IFrame API crea el <iframe> sola; la meta referrer-policy del <head>
    // es el control principal. Por si el navegador mira el atributo del iframe,
    // lo reforzamos aquí con la misma política (manda el origin cross-origin
    // sin degradar seguridad en https).
    const iframe = player && typeof player.getIframe === 'function' ? player.getIframe() : null;
    if (iframe) iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    player.setVolume(volumePercent);
    setStep('noauth', 'ok', 'Reproductor listo sin cuenta Google/YouTube (IFrame API).');
    setStep('policies', 'ok', 'Player de YouTube visible, con branding y anuncios; sin extraer audio ni bloquear anuncios.');
    durationMs = Math.round((player.getDuration() ?? 0) * 1000);
  }

  // Validations 3, 4, 5: live state. YT states: -1 unstarted, 0 ended,
  // 1 playing, 2 paused, 3 buffering, 5 cued.
  function onPlayerStateChange(event) {
    const state = event.data;
    if (state === YT.PlayerState.PLAYING) {
      isPlaying = true;
      durationMs = Math.round((player.getDuration() ?? 0) * 1000);
      setStep('playback', 'ok', 'Reproducción completa del video embeddable en curso.');
      startPositionTimer();
    } else if (state === YT.PlayerState.PAUSED) {
      isPlaying = false;
    } else if (state === YT.PlayerState.ENDED) {
      isPlaying = false;
      stopPositionTimer();
      handleTrackEnd(); // validation 5: auto-advance
    }
  }

  // --- Validation 6: playback error handling. ---
  // YT error codes: 2 invalid param, 5 HTML5 error, 100 not found/removed,
  // 101 & 150 owner disallows embedding (and region-style blocks surface here).
  function onPlayerError(event) {
    const code = event.data;
    let note;
    if (code === 101 || code === 150) {
      note = 'El propietario no permite incrustar este video (o está bloqueado por región). Se pasa al siguiente.';
    } else if (code === 100) {
      note = 'El video no existe o fue retirado. Se pasa al siguiente.';
    } else if (code === 2) {
      note = 'Id de video inválido.';
    } else {
      note = `Error del reproductor (código ${code}).`;
    }
    setStep('errors', 'warn', note);
    errorMessage = note;
    // Keep the experience moving: skip to the next playable video (validation 5+6).
    handleTrackEnd();
  }

  // --- Validation 5: automatic transition when a track ends (or errors). ---
  function handleTrackEnd() {
    if (repeat) {
      playAt(currentIndex); // repeat the same track
      return;
    }
    let nextIndex;
    if (shuffle) {
      nextIndex = pickRandomOtherIndex();
    } else if (hasNext) {
      nextIndex = currentIndex + 1;
    } else {
      setStep('autoadvance', 'ok', 'Fin de la lista (sin repetir).');
      return;
    }
    setStep('autoadvance', 'ok', `Transición automática a la canción ${nextIndex + 1}.`);
    playAt(nextIndex);
  }

  function pickRandomOtherIndex() {
    if (playlist.length <= 1) return currentIndex;
    let i = currentIndex;
    while (i === currentIndex) i = Math.floor(Math.random() * playlist.length);
    return i;
  }

  // --- Validation 4: our own controls, each calling the IFrame API. ---
  function playAt(index) {
    const song = playlist[index];
    if (!song || !song.videoId) {
      setStep('errors', 'warn', 'Esa canción no tiene videoId resuelto; se omite.');
      return;
    }
    currentIndex = index;
    errorMessage = '';
    player.loadVideoById(song.videoId); // loads AND starts playback
    setStep('controls', 'ok', `Comando "cargar/reproducir" enviado (canción ${index + 1}).`);
  }

  function togglePlay() {
    if (!playerReady) return;
    if (isPlaying) {
      player.pauseVideo();
    } else {
      player.playVideo();
    }
    setStep('controls', 'ok', isPlaying ? 'Comando "pausa" enviado.' : 'Comando "reproducir" enviado.');
  }

  function goPrev() {
    if (hasPrev) playAt(currentIndex - 1);
  }
  function goNext() {
    if (hasNext) playAt(currentIndex + 1);
  }

  function doSeek(event) {
    if (!playerReady) return;
    const ms = Number(event.target.value);
    player.seekTo(ms / 1000, true); // IFrame API seeks in seconds
    positionMs = ms;
    setStep('controls', 'ok', 'Comando "seek" enviado.');
  }

  function changeVolume(event) {
    volumePercent = Number(event.target.value);
    if (playerReady) player.setVolume(volumePercent); // 0..100
  }

  function toggleShuffle() {
    shuffle = !shuffle;
    setStep('controls', 'ok', shuffle ? 'Aleatorio activado.' : 'Aleatorio desactivado.');
  }
  function toggleRepeat() {
    repeat = !repeat;
    setStep('controls', 'ok', repeat ? 'Repetir pista activado.' : 'Repetir desactivado.');
  }

  // Validation 3/9: poll position each second so elapsed time advances. The
  // IFrame API has no "position changed" event, so we read getCurrentTime.
  function startPositionTimer() {
    stopPositionTimer();
    positionTimer = setInterval(() => {
      if (player && typeof player.getCurrentTime === 'function') {
        positionMs = Math.round(player.getCurrentTime() * 1000);
      }
    }, 1000);
  }
  function stopPositionTimer() {
    if (positionTimer) {
      clearInterval(positionTimer);
      positionTimer = null;
    }
  }
</script>

<section class="poc" aria-label="Prueba de concepto de reproducción con YouTube">
  <header>
    <h1>Prueba de concepto — Reproducción con YouTube</h1>
    <p class="intro">
      Arquitectura <strong>propuesta</strong> (pendiente de aprobación). Usa la
      <strong>YouTube Data API v3</strong> con una clave restringida para los
      metadatos, y la <strong>IFrame Player API</strong> para reproducir el
      video completo sin que el visitante tenga cuenta de Google. Nuestros
      controles manejan el reproductor real; nada se simula. Pasos de prueba en
      <code>YOUTUBE_POC.md</code>.
    </p>
  </header>

  {#if usingExample}
    <p class="banner" role="alert">
      Falta <code>VITE_YOUTUBE_API_KEY</code>. Se usan videoIds de
      <strong>EJEMPLO</strong> (no del catálogo) para probar el reproductor, los
      controles, la transición y los errores. Las validaciones 1 (metadatos
      reales) y 7 (cuota real) quedan <strong>pendientes</strong> de que el
      dueño provea la clave.
    </p>
  {/if}

  {#if errorMessage}
    <p class="banner" role="status">{errorMessage}</p>
  {/if}

  <!-- Validation 2/3/8: the REAL YouTube player, visible, with YouTube
       branding and ads. Our controls add to it; they do not obstruct it. -->
  <div class="player-frame">
    <div id="youtube-poc-player"></div>
  </div>

  {#if current}
    <p class="now">
      {currentIndex + 1}/{playlist.length} ·
      <strong>{current.ytTitle ?? current.title}</strong>
      {#if current.artist} — {current.artist}{/if}
      {#if current.channelTitle} · canal: {current.channelTitle}{/if}
    </p>
  {/if}

  <!-- Validation 4: our own controls wired to the IFrame API. -->
  <div class="transport" role="group" aria-label="Controles de reproducción">
    <button aria-label="Anterior" onclick={goPrev} disabled={!playerReady || !hasPrev}>⏮</button>
    <button aria-label={isPlaying ? 'Pausar' : 'Reproducir'} onclick={togglePlay} disabled={!playerReady}>
      {isPlaying ? '⏸' : '▶'}
    </button>
    <button aria-label="Siguiente" onclick={goNext} disabled={!playerReady || !hasNext}>⏭</button>

    <label class="seek">
      <span class="sr-only">Posición de reproducción</span>
      <input type="range" min="0" max={durationMs || 1} value={positionMs} onchange={doSeek} disabled={!playerReady} aria-label="Posición de reproducción" />
    </label>
    <span class="time">{formatDuration(positionMs)} / {formatDuration(durationMs)}</span>

    <label class="volume">
      <span class="sr-only">Volumen</span>
      <input type="range" min="0" max="100" value={volumePercent} oninput={changeVolume} disabled={!playerReady} aria-label="Volumen" />
    </label>

    <button class="mode" class:active={shuffle} aria-pressed={shuffle} onclick={toggleShuffle} disabled={!playerReady}>
      {shuffle ? 'Aleatorio: on' : 'Aleatorio: off'}
    </button>
    <button class="mode" class:active={repeat} aria-pressed={repeat} onclick={toggleRepeat} disabled={!playerReady}>
      {repeat ? 'Repetir: on' : 'Repetir: off'}
    </button>
  </div>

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

  {#if playlist.length}
    <table class="tracks">
      <thead>
        <tr><th>#</th><th>Canción</th><th>Artista</th><th>Duración</th><th>videoId</th></tr>
      </thead>
      <tbody>
        {#each playlist as t, i (t.key)}
          <tr class:active={i === currentIndex}>
            <td>{t.key}</td>
            <td>{t.ytTitle ?? t.title}</td>
            <td>{t.artist}</td>
            <td>{t.durationMs ? formatDuration(t.durationMs) : '—'}</td>
            <td>{t.videoId ?? 'sin resolver'}</td>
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
    margin: 0.75rem 0;
  }
  /* Keep YouTube's player visible and unobstructed (policy): a plain 16:9
     container, nothing drawn over it. */
  .player-frame {
    position: relative;
    width: 100%;
    max-width: 640px;
    aspect-ratio: 16 / 9;
    margin: 1rem auto;
    background: #000;
    border-radius: 0.5rem;
    overflow: hidden;
  }
  .player-frame :global(iframe) {
    width: 100%;
    height: 100%;
    border: 0;
  }
  .now { font-size: 0.95rem; text-align: center; }
  .transport { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; justify-content: center; margin: 1rem 0; }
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
  .mode.active { border-color: var(--accent, #e0a44a); color: var(--accent, #e0a44a); }
  .seek { flex: 1; min-width: 160px; }
  .seek input, .volume input { width: 100%; }
  .volume { width: 110px; }
  .time { font-variant-numeric: tabular-nums; font-size: 0.85rem; }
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
  .step-state { font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.04em; align-self: center; }
  /* State shown with border + text, not color alone (a11y). */
  .step.idle { border-left-color: #666; }
  .step.running { border-left-color: #4a90d9; }
  .step.ok { border-left-color: #3fab5a; }
  .step.warn { border-left-color: #e0a44a; }
  .step.error { border-left-color: #d9534f; }
  .tracks { width: 100%; border-collapse: collapse; margin-top: 1rem; font-size: 0.9rem; }
  .tracks th, .tracks td { text-align: left; padding: 0.4rem 0.6rem; border-bottom: 1px solid var(--line, #333); }
  .tracks tr.active { background: rgba(224, 164, 74, 0.12); }
  .sr-only {
    position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
    overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0;
  }
</style>
