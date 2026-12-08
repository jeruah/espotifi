<script>
  // Track list. One row per curated entry. Unresolved recordings are clearly
  // labeled "Pendiente de verificación" and cannot be selected for playback,
  // since real playback needs a verified Spotify track id (RF-02).
  let { songs = [], selectedKey = null, onselectsong } = $props();

  function isPending(song) {
    return song.verificationStatus !== 'verified';
  }
</script>

<ul class="song-list" aria-label="Grabaciones">
  {#each songs as song (song.key)}
    <li>
      <button
        class="row"
        class:selected={song.key === selectedKey}
        aria-current={song.key === selectedKey}
        onclick={() => onselectsong?.(song)}
      >
        <span class="art" aria-hidden="true"></span>
        <span class="meta">
          <span class="title">{song.title}</span>
          <span class="artist">{song.artist}</span>
        </span>
        <span class="status">
          {#if isPending(song)}
            <span class="pending">Pendiente de verificación</span>
          {:else}
            <span class="verified">Verificado</span>
          {/if}
        </span>
      </button>
    </li>
  {/each}
</ul>

<style>
  .song-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.25rem;
  }

  .row {
    width: 100%;
    display: grid;
    grid-template-columns: 48px 1fr auto;
    align-items: center;
    gap: 0.75rem;
    padding: 0.5rem 0.75rem;
    border: 1px solid transparent;
    border-radius: 0.5rem;
    background: none;
    color: var(--text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .row:hover {
    background: var(--surface);
  }

  /* Reserve artwork space so rows do not shift when a cover is missing. */
  .art {
    width: 48px;
    height: 48px;
    border-radius: 0.35rem;
    background: var(--art-reserve);
    flex: none;
  }

  .meta {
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

  .status {
    font-size: 0.75rem;
    white-space: nowrap;
  }

  .pending {
    color: var(--warn-text);
  }

  .verified {
    color: var(--ok-text);
  }

  /* Selected row marked by a left bar and weight as well as background. */
  .row.selected {
    background: var(--surface);
    border-color: var(--line);
    border-left: 3px solid var(--accent);
  }

  .row:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }
</style>
