<script>
  // Persistent full player (RF-06..RF-12). Stays mounted while the main view
  // changes, so playback and controls survive navigation (RF-12).
  //
  // Playback mechanism: the Spotify Web Playback SDK (owner-approved). The SDK
  // turns this browser into a Spotify Connect device and produces the audio;
  // full playback needs a Spotify PREMIUM account. When the account is not
  // Premium (or the browser cannot run the SDK), the player degrades honestly
  // to the documented Spotify EMBED fallback — it never fakes audio (RD-13).
  //
  // Division of labor (the owner's hard rule, same as the PoC):
  //   - Web Playback SDK: the in-browser audio device + togglePlay/setVolume.
  //   - Web API (/me/player/*): transfer, play uris, shuffle, repeat, next/prev
  //     through the app's own ordered list. A command returns an empty 204
  //     body, so the player reads state back from the SDK before showing a
  //     track as "playing".
  import { onDestroy } from 'svelte';
  import {
    formatDuration,
    getTokenForPlayer,
    transferPlaybackTo,
    startPlayback,
    setShuffle,
    setRepeat,
    setVolumePercent,
    SpotifyError
  } from '../services/spotify.js';
  import { loadWebPlaybackSdk } from '../lib/webPlaybackSdk.js';

  // From App: the selected song, its live metadata (RF-05), the loading flag,
  // the active collection's songs in order (for RF-08 prev/next), whether a
  // Spotify session exists, and a callback to move the selection in App so the
  // list highlight and the player stay in sync.
  let {
    song = null,
    metadata = null,
    loading = false,
    collectionSongs = [],
    connected = false,
    onselectsong = null
  } = $props();

  // --- SDK device lifecycle state ---
  let player = null; // the Spotify.Player instance
  let deviceId = $state(null); // the Connect device id the Web API targets
  let sdkState = $state(null); // live SDK state (paused, position, duration, shuffle, repeat)
  let positionTimer = null; // 1s poll so elapsed time advances between pushes
  let deviceStarting = $state(false);

  // --- UI state ---
  let errorMessage = $state(''); // one readable line (RF-14)
  let volumePercent = $state(80); // RF-10; mirrors the SDK volume (0..100)
  let volumeSupported = $state(true); // some devices reject volume (RF-10)
  // Fallback to the Spotify Embed when the SDK cannot stream (non-Premium or
  // unsupported browser). The embed is the owner-approved reduced experience.
  let useEmbed = $state(false);

  const isVerified = $derived(song != null && song.verificationStatus === 'verified' && !!song.trackId);
  const isPending = $derived(song != null && !isVerified);

  // Only verified rows in the active collection can be played; this ordered
  // list is the context for prev/next (RF-08). Shuffle stays OFF, so stepping
  // follows this editorial order.
  const playableSongs = $derived(
    collectionSongs.filter((s) => s.verificationStatus === 'verified' && s.trackId)
  );
  const currentIndex = $derived(
    song ? playableSongs.findIndex((s) => s.key === song.key) : -1
  );
  // RF-08 agreed behavior: STOP AT ENDS. No wrap-around; prev is disabled on
  // the first playable track and next on the last. Documented in README.
  const hasPrev = $derived(currentIndex > 0);
  const hasNext = $derived(currentIndex >= 0 && currentIndex < playableSongs.length - 1);

  // Live transport read from the SDK state (never assumed from a command).
  const isPaused = $derived(sdkState ? sdkState.paused : true);
  const positionMs = $derived(sdkState?.position ?? 0);
  const durationMs = $derived(sdkState?.duration ?? (metadata?.durationMs ?? 0));
  const shuffleOn = $derived(sdkState?.shuffle ?? false);
  // SDK repeat_mode: 0 off, 1 context, 2 track. Show the ACTUAL mode (RF-11).
  const repeatMode = $derived(sdkState?.repeat_mode ?? 0);
  const repeatLabel = $derived(
    repeatMode === 2 ? 'Repetir pista' : repeatMode === 1 ? 'Repetir lista' : 'Repetir: off'
  );
  // The device/output name the SDK reports; shown next to the track (spec UI).
  const deviceReady = $derived(deviceId != null);

  // --- Device lifecycle -----------------------------------------------------

  // Start the SDK device on demand (first play). Loads the SDK script once,
  // creates the Player, wires state + error listeners, and connects. Resolves
  // when a device_id is ready, or throws a readable reason for the fallback.
  async function ensureDevice() {
    if (deviceId) return deviceId;
    if (deviceStarting) {
      // Another call is already starting it; wait for that one to finish.
      return await waitForDevice();
    }
    deviceStarting = true;
    errorMessage = '';
    try {
      const Spotify = await loadWebPlaybackSdk();
      player = new Spotify.Player({
        name: 'Espotifi — Reproductor diciembre',
        // The SDK asks for a token here; hand it the shared PKCE access token.
        getOAuthToken: (cb) => {
          getTokenForPlayer()
            .then(cb)
            .catch(() => {
              errorMessage = 'Tu sesión de Spotify expiró. Vuelve a conectar.';
            });
        },
        volume: volumePercent / 100
      });

      player.addListener('ready', ({ device_id }) => {
        deviceId = device_id;
      });
      player.addListener('not_ready', () => {
        // The device went offline (e.g. network drop); offer the embed so the
        // listener can keep hearing the track (RF-14 interrupted connection).
        errorMessage = 'Se perdió la conexión con el reproductor. Usa el reproductor incrustado o vuelve a intentar.';
      });
      player.addListener('initialization_error', ({ message }) => {
        failToEmbed(`No se pudo inicializar el reproductor: ${message}`);
      });
      player.addListener('authentication_error', () => {
        errorMessage = 'Spotify rechazó la sesión del reproductor. Vuelve a conectar.';
      });
      player.addListener('account_error', () => {
        // The non-Premium signal: the SDK cannot stream. Fall back to the embed
        // (documented reduced controls), never fake audio (RD-13).
        failToEmbed('Tu cuenta no es Premium: usamos el reproductor incrustado de Spotify (controles reducidos).');
      });
      player.addListener('playback_error', ({ message }) => {
        errorMessage = `Error de reproducción: ${message}`;
      });
      // Live state drives transport labels, progress and shuffle/repeat (RF-07/09/11/12).
      player.addListener('player_state_changed', (state) => {
        sdkState = state;
      });

      const ok = await player.connect();
      if (!ok) {
        failToEmbed('El navegador o la cuenta no permiten el reproductor en la web. Usamos el reproductor incrustado.');
        return null;
      }
      return await waitForDevice();
    } catch (error) {
      failToEmbed(error?.message ?? 'No se pudo iniciar el reproductor.');
      return null;
    } finally {
      deviceStarting = false;
    }
  }

  // Poll briefly for the 'ready' device id after connect() resolves.
  function waitForDevice() {
    return new Promise((resolve) => {
      const started = Date.now();
      const check = () => {
        if (deviceId) return resolve(deviceId);
        if (Date.now() - started > 10_000) return resolve(null); // give up after 10s
        setTimeout(check, 150);
      };
      check();
    });
  }

  // Switch to the owner-approved Embed fallback with a readable reason (RF-14).
  function failToEmbed(reason) {
    useEmbed = true;
    errorMessage = reason;
    stopPositionTimer();
  }

  // --- Transport commands ---------------------------------------------------

  // RF-06 — play the selected verified track on the SDK device. Starts the
  // whole active collection (in order) as the context so next/prev work, and
  // positions it at the selected track by its offset.
  async function playSelected() {
    if (!isVerified) return;
    if (!connected) {
      errorMessage = 'Conéctate con Spotify para reproducir.';
      return;
    }
    const id = await ensureDevice();
    if (!id) return; // ensureDevice already set the error / embed fallback

    const uris = playableSongs.map((s) => `spotify:track:${s.trackId}`);
    const startAt = currentIndex >= 0 ? currentIndex : 0;
    // Reorder so the selected track is first: startPlayback takes uris, and
    // keeping the rest after it preserves the collection order for next/prev.
    const ordered = uris.slice(startAt).concat(uris.slice(0, startAt));
    errorMessage = '';
    try {
      await transferPlaybackTo(id, false); // move control here, stay paused
      await setShuffle(id, false); // RF-08: shuffle OFF for ordered stepping
      await startPlayback(id, ordered); // RF-06: play from the selected track
      startPositionTimer();
    } catch (error) {
      handleCommandError(error);
    }
  }

  // RF-07 — pause / resume. Prefer the SDK's togglePlay (low latency, no
  // device id needed); read the resulting state back before trusting it.
  async function togglePlay() {
    if (useEmbed) return;
    if (!deviceId) {
      // Nothing playing yet: treat the play button as "play the selection".
      await playSelected();
      return;
    }
    errorMessage = '';
    try {
      await player.togglePlay();
    } catch (error) {
      handleCommandError(error);
    }
  }

  // RF-08 — previous / next through the active collection, stop at ends.
  async function goPrev() {
    if (!hasPrev) return;
    selectAndPlay(playableSongs[currentIndex - 1]);
  }
  async function goNext() {
    if (!hasNext) return;
    selectAndPlay(playableSongs[currentIndex + 1]);
  }

  // Move the App selection (keeps the list highlight + metadata in sync) and
  // play it. A microtask lets the new song/metadata props flow in first.
  function selectAndPlay(target) {
    onselectsong?.(target);
    queueMicrotask(() => playSelected());
  }

  // RF-09 — seek within the current track.
  async function doSeek(event) {
    if (useEmbed || !player) return;
    const ms = Number(event.target.value);
    try {
      await player.seek(ms);
    } catch (error) {
      handleCommandError(error);
    }
  }

  // RF-10 — volume. The SDK's setVolume(0..1) is the primary path; some
  // devices reject it (reported here), which the UI then explains.
  async function changeVolume(event) {
    const percent = Number(event.target.value);
    volumePercent = percent;
    if (useEmbed || !player) return;
    try {
      await player.setVolume(percent / 100);
      volumeSupported = true;
    } catch {
      // The device does not allow app-controlled volume (RF-10 limitation).
      volumeSupported = false;
    }
  }

  // RF-11 — cycle repeat off -> list -> track, then show the real mode read
  // back from the SDK state (set*/shuffle commands have empty 204 bodies).
  async function cycleRepeat() {
    if (useEmbed || !deviceId) return;
    const next = repeatMode === 0 ? 'context' : repeatMode === 1 ? 'track' : 'off';
    try {
      await setRepeat(deviceId, next);
    } catch (error) {
      handleCommandError(error);
    }
  }

  // RF-11 — toggle shuffle; the label shows the ACTUAL mode from state.
  async function toggleShuffle() {
    if (useEmbed || !deviceId) return;
    try {
      await setShuffle(deviceId, !shuffleOn);
    } catch (error) {
      handleCommandError(error);
    }
  }

  // Translate a SpotifyError kind to a readable line; the subscription case
  // (non-Premium) falls back to the embed instead of showing a dead control.
  function handleCommandError(error) {
    const kind = error instanceof SpotifyError ? error.kind : 'unknown';
    if (kind === 'subscription') {
      failToEmbed('Tu cuenta no es Premium: usamos el reproductor incrustado de Spotify (controles reducidos).');
    } else if (kind === 'expired') {
      errorMessage = 'Tu sesión de Spotify expiró. Vuelve a conectar.';
    } else if (kind === 'rate_limit') {
      errorMessage = `Spotify está limitando las solicitudes. Reintenta en ${error.retryAfter} s.`;
    } else if (kind === 'no_device') {
      errorMessage = 'No hay un dispositivo de reproducción activo. Pulsa reproducir para iniciar el de esta app.';
    } else {
      errorMessage = error?.message ?? 'Spotify rechazó la solicitud de reproducción.';
    }
  }

  // RF-09 — poll position every second so elapsed time advances between the
  // SDK's state pushes (it only pushes on changes).
  function startPositionTimer() {
    stopPositionTimer();
    positionTimer = setInterval(async () => {
      if (player) {
        const state = await player.getCurrentState();
        if (state) sdkState = state;
      }
    }, 1000);
  }
  function stopPositionTimer() {
    if (positionTimer) {
      clearInterval(positionTimer);
      positionTimer = null;
    }
  }

  onDestroy(() => {
    stopPositionTimer();
    if (player) player.disconnect(); // release the Connect device
  });

  // The track name the SDK reports it is actually playing (not the mere
  // selection), so the UI can distinguish selected vs. sounding (spec UI).
  const sdkTrackName = $derived(sdkState?.track_window?.current_track?.name ?? null);
</script>

<footer class="player" aria-label="Reproductor">
  <div class="now-playing">
    <!-- Reserve artwork space so the layout holds when no cover is loaded.
         Album art comes from Spotify and is shown with its own attribution. -->
    <span class="art" aria-hidden={metadata?.artworkUrl ? undefined : 'true'}>
      {#if metadata?.artworkUrl}
        <img src={metadata.artworkUrl} alt={`Portada de ${metadata.album}`} />
      {/if}
    </span>

    <div class="info">
      {#if song}
        <span class="title">{metadata?.title ?? song.title}</span>
        <span class="artist">{metadata?.artist ?? song.artist}</span>

        {#if loading}
          <span class="note" role="status">Cargando información…</span>
        {:else if metadata}
          <span class="meta-line">
            {metadata.album}{#if metadata.durationMs} · {formatDuration(metadata.durationMs)}{/if}
          </span>
          <span class="attribution">Datos y portada vía Spotify</span>
        {:else if isPending}
          <span class="pending" role="status">Pendiente de verificación</span>
        {/if}

        {#if deviceReady && sdkTrackName}
          <span class="device-line">Sonando en: Espotifi (este navegador) · {sdkTrackName}</span>
        {/if}
      {:else}
        <span class="title placeholder">Sin selección</span>
        <span class="artist placeholder">Elige una grabación para empezar</span>
      {/if}
    </div>
  </div>

  <div class="transport">
    {#if errorMessage}
      <span class="player-error" role="status">{errorMessage}</span>
    {/if}

    {#if useEmbed && isVerified}
      <!-- RF-14 fallback: owner-approved Spotify Embed. Reduced controls
           (Spotify's own iframe); no custom seek/volume/shuffle/repeat here,
           and no faked audio. The embed plays a 30s preview without Premium. -->
      <iframe
        class="embed"
        title={`Reproductor de Spotify para ${metadata?.title ?? song.title}`}
        src={`https://open.spotify.com/embed/track/${song.trackId}`}
        width="300"
        height="80"
        frameborder="0"
        allow="encrypted-media"
      ></iframe>
      <span class="deferred-note">Reproductor incrustado de Spotify (controles reducidos).</span>
    {:else}
      <div class="controls" role="group" aria-label="Controles de reproducción">
        <button class="control" aria-label="Anterior" onclick={goPrev} disabled={!hasPrev || !isVerified}>⏮</button>
        <button
          class="control play"
          aria-label={isPaused ? 'Reproducir' : 'Pausar'}
          onclick={togglePlay}
          disabled={!isVerified || !connected}
        >{isPaused ? '▶' : '⏸'}</button>
        <button class="control" aria-label="Siguiente" onclick={goNext} disabled={!hasNext || !isVerified}>⏭</button>
      </div>

      <div class="progress">
        <span class="time" aria-hidden="true">{formatDuration(positionMs)}</span>
        <label class="seek">
          <span class="sr-only">Posición de reproducción</span>
          <input
            type="range"
            min="0"
            max={durationMs || 1}
            value={positionMs}
            onchange={doSeek}
            disabled={!deviceReady}
            aria-label="Posición de reproducción"
          />
        </label>
        <span class="time" aria-hidden="true">{formatDuration(durationMs)}</span>
      </div>

      <div class="modes" role="group" aria-label="Modos de reproducción">
        <button
          class="mode"
          class:active={shuffleOn}
          aria-pressed={shuffleOn}
          onclick={toggleShuffle}
          disabled={!deviceReady}
        >{shuffleOn ? 'Aleatorio: on' : 'Aleatorio: off'}</button>
        <button
          class="mode"
          class:active={repeatMode !== 0}
          aria-pressed={repeatMode !== 0}
          onclick={cycleRepeat}
          disabled={!deviceReady}
        >{repeatLabel}</button>
        <label class="volume">
          <span class="sr-only">Volumen</span>
          <input
            type="range"
            min="0"
            max="100"
            value={volumePercent}
            oninput={changeVolume}
            disabled={!deviceReady || !volumeSupported}
            aria-label="Volumen"
          />
        </label>
      </div>

      {#if deviceReady && !volumeSupported}
        <span class="deferred-note">Este dispositivo no permite controlar el volumen desde la app.</span>
      {:else if !isVerified && song}
        <span class="deferred-note">Esta grabación está pendiente de verificación; aún no se puede reproducir.</span>
      {:else if !connected}
        <span class="deferred-note">Conéctate con Spotify para reproducir.</span>
      {/if}
    {/if}
  </div>
</footer>

<style>
  .player {
    grid-column: 1 / -1;
    grid-row: 2;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.75rem clamp(1rem, 4vw, 1.5rem);
    background: var(--player-bg);
    border-top: 1px solid var(--line);
  }

  .now-playing {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    min-width: 0;
  }

  .art {
    width: 48px;
    height: 48px;
    border-radius: 0.35rem;
    background: var(--art-reserve);
    flex: none;
    overflow: hidden;
  }

  .art img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .info {
    display: grid;
    min-width: 0;
  }

  .title {
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .artist {
    color: var(--text-muted);
    font-size: 0.9rem;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .meta-line {
    font-size: 0.8rem;
    color: var(--text-muted);
  }

  .attribution,
  .device-line {
    font-size: 0.7rem;
    color: var(--text-muted);
  }

  .placeholder {
    color: var(--text-muted);
  }

  .note {
    color: var(--text-muted);
    font-size: 0.75rem;
  }

  .pending {
    color: var(--warn-text);
    font-size: 0.75rem;
  }

  .player-error {
    font-size: 0.75rem;
    color: var(--warn-text);
    max-width: 320px;
  }

  .transport {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 0.3rem;
    flex: none;
  }

  .controls {
    display: flex;
    gap: 0.4rem;
  }

  .control {
    width: 40px;
    height: 40px;
    border: 1px solid var(--line);
    border-radius: 999px;
    background: var(--surface);
    color: var(--text);
    font-size: 1rem;
    cursor: pointer;
  }

  .control:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .control:focus-visible,
  .mode:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  .progress {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .time {
    font-size: 0.75rem;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }

  .seek {
    width: 160px;
  }

  .seek input {
    width: 100%;
  }

  .modes {
    display: flex;
    align-items: center;
    gap: 0.4rem;
  }

  .mode {
    padding: 0.25rem 0.6rem;
    border: 1px solid var(--line);
    border-radius: 999px;
    background: var(--surface);
    color: var(--text);
    font: inherit;
    font-size: 0.72rem;
    cursor: pointer;
  }

  .mode.active {
    border-color: var(--accent);
    color: var(--accent);
  }

  .mode:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .volume {
    width: 90px;
  }

  .volume input {
    width: 100%;
  }

  .embed {
    border-radius: 0.5rem;
    max-width: 100%;
  }

  .deferred-note {
    font-size: 0.7rem;
    color: var(--text-muted);
    max-width: 320px;
    text-align: right;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
    border: 0;
  }

  @media (max-width: 720px) {
    .player {
      flex-wrap: wrap;
    }

    .transport {
      align-items: flex-start;
      width: 100%;
    }

    .deferred-note,
    .player-error {
      text-align: left;
    }
  }
</style>
