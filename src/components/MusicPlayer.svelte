<script>
  // Persistent player shell. Stays mounted while the main view changes (RF-12).
  // Controls are inert this round; real Spotify playback arrives next round.
  // A selected song with an unverified id shows "Pendiente de verificación" and
  // keeps playback disabled, since there is no track to play yet.
  let { song = null } = $props();

  const isPending = $derived(song != null && song.verificationStatus !== 'verified');
  const canPlay = $derived(song != null && song.verificationStatus === 'verified');
</script>

<footer class="player" aria-label="Reproductor">
  <div class="now-playing">
    <!-- Reserve artwork space so the layout holds when no cover is loaded. -->
    <span class="art" aria-hidden="true"></span>
    <div class="info">
      {#if song}
        <span class="title">{song.title}</span>
        <span class="artist">{song.artist}</span>
        {#if isPending}
          <span class="pending" role="status">Pendiente de verificación</span>
        {/if}
      {:else}
        <span class="title placeholder">Sin selección</span>
        <span class="artist placeholder">Elige una grabación para empezar</span>
      {/if}
    </div>
  </div>

  <div class="controls" role="group" aria-label="Controles de reproducción">
    <button class="control" aria-label="Anterior" disabled={!canPlay}>⏮</button>
    <button class="control play" aria-label="Pausar" disabled={!canPlay}>⏸</button>
    <button class="control" aria-label="Siguiente" disabled={!canPlay}>⏭</button>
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

  .placeholder {
    color: var(--text-muted);
  }

  .pending {
    color: var(--warn-text);
    font-size: 0.75rem;
  }

  .controls {
    display: flex;
    gap: 0.4rem;
    flex: none;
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

  .control:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }
</style>
