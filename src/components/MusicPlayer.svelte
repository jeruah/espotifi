<script>
  // Persistent main player (RF-06..RF-12). Stays mounted while the main view
  // changes, so playback and controls survive navigation (RF-12).
  //
  // Playback mechanism: the YouTube IFrame Player API (owner-approved final
  // architecture — see PROJECT_SPEC.md / YOUTUBE_POC.md). The IFrame plays the
  // full video inside the page; the visitor needs NO Google/YouTube account,
  // and YouTube keeps its own branding and ads. We NEVER hide the player, block
  // ads or extract audio: our buttons ADD to YouTube's player, they do not
  // replace it (YouTube policy).
  //
  // Division of labor (the owner's hard rule):
  //   - IFrame Player API (no key, no login): the actual video playback plus
  //     play/pause/seek/volume. We read live state from it, never assume it.
  //   - shuffle and repeat: the IFrame API does NOT expose them, so the APP
  //     keeps its OWN play order and repeat flag (RF-08/RF-11) and loads the
  //     next videoId itself.
  import { onDestroy } from 'svelte';
  import { formatDuration } from '../lib/youtube.js';
  import { loadIframePlayerApi } from '../lib/iframePlayer.js';

  // From App: the selected song, the play context (the ordered list the
  // SOUNDING song belongs to — NOT the visible playlist, so playback and its
  // controls survive a view change, RF-12), plus a callback to move the
  // selection in App so the list highlight and the player stay in sync.
  let { song = null, playContext = [], onselectsong = null } = $props();

  // --- Player lifecycle state ---
  let YT = null; // the window.YT namespace
  let player = null; // the YT.Player instance
  let playerReady = $state(false);
  let errorMessage = $state(''); // one readable line (RF-14)

  // --- Live transport state, read from the IFrame API (never assumed). ---
  let isPlaying = $state(false);
  let positionMs = $state(0);
  let durationMs = $state(0);
  let volumePercent = $state(80);
  let positionTimer = null;

  // --- App-owned modes (the IFrame API does not expose these). ---
  let shuffle = $state(false); // RF-08: our own random order
  let repeat = $state(false); // RF-11: repeat the current track
  // When we auto-advance, we loadVideoById the next track ourselves; `playingKey`
  // is the key the player was last told to play, so the UI can show what is
  // actually sounding vs. what is merely selected.
  let playingKey = $state(null);
  // A shuffle "bag": keys already played this cycle, so shuffle visits each
  // track once before repeating (clearer than pure random for a student).
  let shuffleBag = [];

  // Only embeddable rows can play. The YouTube catalog marks all rows
  // embeddable: true, but we guard anyway so a future non-embeddable row is
  // skipped honestly instead of showing a dead control.
  const playableSongs = $derived(
    playContext.filter((s) => s.embeddable && s.videoId)
  );
  const isPlayable = $derived(song != null && !!song.embeddable && !!song.videoId);
  const currentIndex = $derived(
    song ? playableSongs.findIndex((s) => s.key === song.key) : -1
  );
  // RF-08 agreed behavior: STOP AT ENDS in ordered mode. No wrap-around; prev
  // is disabled on the first playable track and next on the last. Shuffle picks
  // any other track, so prev/next stay enabled while more remain in the bag.
  const hasPrev = $derived(shuffle ? playableSongs.length > 1 : currentIndex > 0);
  const hasNext = $derived(
    shuffle
      ? playableSongs.length > 1
      : currentIndex >= 0 && currentIndex < playableSongs.length - 1
  );

  // --- Auto-play on selection (bug 1) --------------------------------------

  // When the selected `song` changes to a new, playable track, load AND start
  // it right away — the row click is the user gesture, so no separate play
  // press is needed. Guards:
  //   - only a playable row (embeddable && videoId) plays;
  //   - skip when it is already the sounding track (playingKey), so we do not
  //     reload the current video;
  //   - loadCurrent() itself no-ops until the player is ready, and
  //     onPlayerReady() runs loadCurrent() once the lazy player exists, so the
  //     first click loads exactly once (no double load).
  // We never auto-start without a click: on first page load `song` is null, so
  // this effect issues no command.
  $effect(() => {
    if (isPlayable && song.key !== playingKey) {
      loadCurrent();
    }
  });

  // --- Player construction -------------------------------------------------

  // Build the IFrame player once, on the first play. It needs a DOM target, so
  // we create it lazily and then reuse it for every later track.
  async function ensurePlayer() {
    if (player) return player;
    errorMessage = '';
    try {
      YT = await loadIframePlayerApi();
    } catch (error) {
      errorMessage = error.message;
      return null;
    }
    player = new YT.Player('youtube-main-player', {
      host: 'https://www.youtube.com',
      // Policy: we do NOT pass controls:0 or hide YouTube's chrome. Our buttons
      // add to the player; YouTube keeps branding and ads.
      playerVars: {
        playsinline: 1,
        rel: 0,
        origin: window.location.origin
      },
      events: {
        onReady: onPlayerReady,
        onStateChange: onPlayerStateChange,
        onError: onPlayerError
      }
    });
    return player;
  }

  function onPlayerReady() {
    playerReady = true;
    // Reinforce the referrer policy on the generated iframe (the <head> meta is
    // the primary control). Sends the origin cross-origin without downgrading.
    const iframe = player?.getIframe?.() ?? null;
    if (iframe) iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    player.setVolume(volumePercent);
    // If a song was selected before the player existed, start it now.
    if (song && isPlayable) loadCurrent();
  }

  // YT states: -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering, 5 cued.
  function onPlayerStateChange(event) {
    const state = event.data;
    if (state === YT.PlayerState.PLAYING) {
      isPlaying = true;
      durationMs = Math.round((player.getDuration() ?? 0) * 1000);
      startPositionTimer();
    } else if (state === YT.PlayerState.PAUSED) {
      isPlaying = false;
    } else if (state === YT.PlayerState.ENDED) {
      isPlaying = false;
      stopPositionTimer();
      handleTrackEnd(); // RF-11/RF-08: repeat, shuffle or advance in order.
    }
  }

  // RF-14 — playback errors. YT codes: 2 invalid id, 5 HTML5 error, 100 removed,
  // 101 & 150 embedding disallowed (region blocks surface here too).
  function onPlayerError(event) {
    const code = event.data;
    const reasons = {
      2: 'Identificador de video inválido.',
      5: 'YouTube no pudo reproducir el video en este navegador.',
      100: 'El video es privado, fue retirado o no existe.',
      101: 'El dueño del video no permite reproducirlo insertado.',
      150: 'El dueño del video no permite reproducirlo insertado.',
      153: 'YouTube no pudo identificar la página del reproductor.'
    };
    errorMessage = `YouTube ${code}: ${reasons[code] ?? 'Error del reproductor.'}`;
    isPlaying = false;
    stopPositionTimer();
    positionMs = 0;
    // Skip forward once so one bad video does not stall the list; keep the
    // message visible. A page-identity error (153) is not per-track, so stop.
    if (code !== 153 && hasNext) goNext();
  }

  // --- Transport commands ---------------------------------------------------

  // Load and start the currently selected song on the player (RF-06). Autoplay
  // is subject to a user gesture and a possible pre-roll ad, both controlled by
  // YouTube; we only issue the command.
  async function loadCurrent() {
    if (!isPlayable) return;
    const p = await ensurePlayer();
    if (!p || !playerReady) return; // onPlayerReady will call loadCurrent later
    errorMessage = '';
    playingKey = song.key;
    player.loadVideoById(song.videoId); // loads AND starts playback
  }

  // The play button: start the selection if nothing is playing, else pause/resume.
  async function togglePlay() {
    if (!isPlayable) return;
    const p = await ensurePlayer();
    if (!p) return;
    if (!playerReady) return; // onPlayerReady starts it once ready
    // If the player is on a different track than the selection, (re)load it.
    if (playingKey !== song.key) {
      loadCurrent();
      return;
    }
    if (isPlaying) {
      player.pauseVideo();
    } else {
      player.playVideo();
    }
  }

  // RF-08 — previous / next through the play context. Ordered mode steps the
  // collection and stops at the ends; shuffle picks another track at random.
  function goPrev() {
    if (!hasPrev) return;
    if (shuffle) {
      selectAndPlay(pickShuffleTarget());
    } else {
      selectAndPlay(playableSongs[currentIndex - 1]);
    }
  }
  function goNext() {
    if (!hasNext) return;
    if (shuffle) {
      selectAndPlay(pickShuffleTarget());
    } else {
      selectAndPlay(playableSongs[currentIndex + 1]);
    }
  }

  // Move the App selection (keeps the list highlight in sync) and play it. The
  // selection flows back in as the `song` prop; a microtask lets it arrive
  // before we read it in loadCurrent.
  function selectAndPlay(target) {
    if (!target) return;
    onselectsong?.(target);
    queueMicrotask(() => loadCurrent());
  }

  // RF-06/RF-11/RF-08 — what to do when a track ends on its own.
  function handleTrackEnd() {
    if (repeat) {
      // Repeat the current track.
      if (player && song?.videoId) {
        player.seekTo(0, true);
        player.playVideo();
      }
      return;
    }
    if (shuffle) {
      const target = pickShuffleTarget();
      if (target) selectAndPlay(target);
      return;
    }
    // Ordered: advance to the next track, stop at the end of the list.
    if (hasNext) selectAndPlay(playableSongs[currentIndex + 1]);
  }

  // Shuffle order (RF-08), app-owned: pick a track not yet played this cycle so
  // every song plays once before any repeats. Reset the bag when it empties.
  function pickShuffleTarget() {
    if (playableSongs.length === 0) return null;
    if (playableSongs.length === 1) return playableSongs[0];
    const remaining = playableSongs.filter(
      (s) => s.key !== song?.key && !shuffleBag.includes(s.key)
    );
    const pool = remaining.length > 0 ? remaining : playableSongs.filter((s) => s.key !== song?.key);
    if (remaining.length === 0) shuffleBag = []; // cycle done; start a new one
    const pick = pool[Math.floor(Math.random() * pool.length)];
    shuffleBag = [...shuffleBag, pick.key];
    return pick;
  }

  // RF-09 — seek within the current track (the range is in ms; the API seeks
  // in seconds).
  function doSeek(event) {
    if (!playerReady) return;
    const ms = Number(event.target.value);
    player.seekTo(ms / 1000, true);
    positionMs = ms;
  }

  // RF-10 — volume. setVolume takes 0..100. KNOWN LIMITATION: the IFrame API's
  // setVolume has no effect on iOS Safari (the device controls volume there);
  // we do not fake it — the control simply has no effect on iOS.
  function changeVolume(event) {
    volumePercent = Number(event.target.value);
    if (playerReady) player.setVolume(volumePercent);
  }

  // RF-08 — toggle app-owned shuffle. Resets the shuffle bag so a fresh cycle
  // visits every track once.
  function toggleShuffle() {
    shuffle = !shuffle;
    shuffleBag = [];
  }

  // RF-11 — toggle app-owned repeat (repeat the current track on end).
  function toggleRepeat() {
    repeat = !repeat;
  }

  // RF-09 — poll position each second; the IFrame API has no "position changed"
  // event, so we read getCurrentTime while playing.
  function startPositionTimer() {
    stopPositionTimer();
    positionTimer = setInterval(() => {
      if (player?.getCurrentTime) {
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

  onDestroy(() => {
    stopPositionTimer();
    if (player?.destroy) player.destroy();
  });

  // What is actually sounding vs. what is merely selected.
  const sounding = $derived(playingKey != null && playingKey === song?.key);
</script>

<footer class="player" aria-label="Reproductor">
  <div class="now-playing">
    <!-- The real YouTube player, visible and unobstructed (policy). YouTube
         keeps its branding and ads; our controls below add to it. -->
    <div class="player-frame">
      <div id="youtube-main-player"></div>
    </div>

    <div class="info">
      {#if song}
        <span class="title">{song.title}</span>
        <span class="artist">{song.artist}</span>
        {#if isPlayable}
          {#if sounding}
            <span class="device-line" role="status">Reproduciendo en YouTube</span>
          {:else}
            <span class="device-line">Pulsa reproducir para verlo en YouTube</span>
          {/if}
        {:else}
          <span class="pending" role="status">Esta canción no está disponible para reproducir.</span>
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

    <div class="controls" role="group" aria-label="Controles de reproducción">
      <button class="mode" class:active={shuffle} aria-label="Aleatorio" title="Aleatorio" aria-pressed={shuffle} onclick={toggleShuffle}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h3c5 0 7 12 12 12h3m-4-4 4 4-4 4M3 18h3c2 0 4-3 5-5m2-2c2-3 3-5 5-5h3m-4-4 4 4-4 4"/></svg>
      </button>
      <button class="control" aria-label="Anterior" onclick={goPrev} disabled={!hasPrev || !isPlayable}>⏮</button>
      <button
        class="control play"
        aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
        onclick={togglePlay}
        disabled={!isPlayable}
      >{isPlaying ? '⏸' : '▶'}</button>
      <button class="control" aria-label="Siguiente" onclick={goNext} disabled={!hasNext || !isPlayable}>⏭</button>
      <button class="mode" class:active={repeat} aria-label="Repetir pista" title="Repetir pista" aria-pressed={repeat} onclick={toggleRepeat}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m16 2 4 4-4 4M4 11V8a2 2 0 0 1 2-2h14M8 22l-4-4 4-4m12-1v3a2 2 0 0 1-2 2H4"/></svg>
      </button>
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
          disabled={!playerReady}
          aria-label="Posición de reproducción"
        />
      </label>
      <span class="time" aria-hidden="true">{formatDuration(durationMs)}</span>
    </div>

  </div>
  <div class="volume-panel">
      <label class="volume" title="En iPhone/iPad usa el volumen del dispositivo">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3Zm13-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/></svg>
        <span class="sr-only">Volumen</span>
        <input
          type="range"
          min="0"
          max="100"
          value={volumePercent}
          oninput={changeVolume}
          disabled={!playerReady}
          aria-label="Volumen"
        />
      </label>
    <span class="deferred-note">
      En iPhone/iPad el volumen se controla desde el dispositivo (YouTube no
      permite ajustarlo desde la app).
    </span>
  </div>
</footer>

<style>
  /* Fixed to the bottom of the window so it is ALWAYS visible, in every
     playlist and on home, with no scrolling. z-index keeps it above the list
     and the solid --player-bg stops the list showing through. Its min-height
     matches --player-height, the same value the content uses to reserve its
     bottom padding, so the two cannot drift apart. */
  .player {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 30;
    box-sizing: border-box;
    min-height: var(--player-height);
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, min(620px, 38vw)) minmax(0, 1fr);
    align-items: center;
    gap: 1rem;
    padding: 0.55rem clamp(1rem, 3vw, 1.75rem);
    background: var(--player-bg);
    border: 1px solid var(--ok-text);
    border-radius: 0.9rem 0.9rem 0 0;
    box-shadow: 0 -5px 18px rgba(0, 0, 0, 0.25);
  }

  .now-playing {
    grid-column: 1;
    display: flex;
    align-items: center;
    gap: 0.75rem;
    min-width: 0;
  }

  /* The YouTube player, kept visible as a small 16:9 frame (policy: never
     hidden or obstructed). It fills with the <iframe> once a track plays. */
  .player-frame {
    width: 150px;
    aspect-ratio: 16 / 9;
    flex: none;
    background: #000;
    border-radius: 0.45rem;
    overflow: hidden;
  }

  .player-frame :global(iframe) {
    width: 100%;
    height: 100%;
    border: 0;
    display: block;
  }

  .info {
    display: grid;
    min-width: 0;
  }

  .title {
    font: 700 0.95rem Georgia, serif;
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

  .device-line {
    font-size: 0.7rem;
    color: var(--text-muted);
  }

  .placeholder {
    color: var(--text-muted);
  }

  .pending {
    color: var(--warn-text);
    font-size: 0.75rem;
  }

  .player-error {
    font-size: 0.75rem;
    color: var(--warn-text);
    max-width: 220px;
  }

  .transport {
    grid-column: 2;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-width: 0;
    width: 100%;
    gap: 0.3rem;
    flex: none;
  }

  .controls {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.8rem;
  }

  .control {
    width: 40px;
    height: 40px;
    border: 1px solid transparent;
    border-radius: 999px;
    background: transparent;
    color: var(--text);
    font-size: 1rem;
    cursor: pointer;
  }

  .control.play {
    width: 36px;
    height: 36px;
    background: var(--text);
    border-color: var(--text);
    color: #10200f;
    font-size: 1.2rem;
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
    width: 100%;
    align-items: center;
    gap: 0.5rem;
  }

  .time {
    font-size: 0.75rem;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }

  .seek {
    flex: 1;
    min-width: 0;
  }

  .seek input {
    width: 100%;
  }

  .volume-panel {
    grid-column: 3;
    display: flex;
    align-items: center;
    justify-content: flex-end;
  }

  .mode {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    padding: 6px;
    border: 1px solid transparent;
    border-radius: 999px;
    background: transparent;
    color: var(--text);
    font: inherit;
    font-size: 0.72rem;
    cursor: pointer;
  }

  .mode.active {
    border-color: var(--accent);
    color: var(--accent);
  }

  svg {
    width: 20px;
    height: 20px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.7;
    stroke-linecap: round;
    stroke-linejoin: round;
    flex: none;
  }

  input[type='range'] { accent-color: var(--text); }
  input:focus-visible { outline: 2px solid var(--focus); outline-offset: 3px; }

  .volume {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    width: 140px;
  }

  .volume input {
    width: 110px;
    min-width: 0;
  }

  .deferred-note {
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
      display: flex;
      flex-wrap: wrap;
      border-radius: 1rem 1rem 0 0;
    }

    .now-playing,
    .transport {
      width: 100%;
    }

    .now-playing { align-items: flex-start; }
    .player-frame { width: min(180px, 42vw); }
    .progress { width: 100%; }
    .seek { width: 100%; }
    .volume-panel { width: 100%; justify-content: center; }
    .deferred-note,
    .player-error {
      text-align: left;
    }
  }
</style>
