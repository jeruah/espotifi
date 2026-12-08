<script>
  // Persistent player shell. Stays mounted while the main view changes (RF-12).
  //
  // This round shows live Spotify metadata for a verified selection (RF-05):
  // title, artist, album, artwork (when present) and duration. The transport
  // controls are INERT and DEFERRED: full playback (RF-06..RF-12) needs a
  // Premium account and an eligible device the owner has not provided, so the
  // buttons stay disabled with a visible "playback pendiente de autorización"
  // note. A pending-id selection shows "Pendiente de verificación".
  import { formatDuration } from '../services/spotify.js';

  let { song = null, metadata = null, loading = false } = $props();

  const isPending = $derived(song != null && song.verificationStatus !== 'verified');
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
      {:else}
        <span class="title placeholder">Sin selección</span>
        <span class="artist placeholder">Elige una grabación para empezar</span>
      {/if}
    </div>
  </div>

  <div class="transport">
    <div class="controls" role="group" aria-label="Controles de reproducción">
      <!-- Deferred: no playback endpoints are called this round. -->
      <button class="control" aria-label="Anterior" disabled>⏮</button>
      <button class="control play" aria-label="Pausar" disabled>⏸</button>
      <button class="control" aria-label="Siguiente" disabled>⏭</button>
    </div>
    <span class="deferred-note">Reproducción pendiente de autorización</span>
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

  .attribution {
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

  .transport {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 0.25rem;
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

  .control:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  .deferred-note {
    font-size: 0.7rem;
    color: var(--text-muted);
  }

  @media (max-width: 720px) {
    .player {
      flex-wrap: wrap;
    }
  }
</style>
