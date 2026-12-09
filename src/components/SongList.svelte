<script>
  // Track list. One row per curated entry. Every row in the YouTube catalog is
  // embeddable, so each is playable; clicking a row selects it for the player.
  let { songs = [], selectedKey = null, onselectsong } = $props();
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
        <!-- Thumbnail derived from the videoId, no API call and no quota.
             mqdefault is YouTube's light public still. alt="" (decorative;
             title and artist are right beside it). On a load error we hide the
             <img> so the --art-reserve background shows instead of a broken
             icon; the 48x48 box is reserved either way so rows never shift. -->
        <img
          class="art"
          src={`https://i.ytimg.com/vi/${song.videoId}/mqdefault.jpg`}
          alt=""
          aria-hidden="true"
          loading="lazy"
          onerror={(event) => (event.currentTarget.style.display = 'none')}
        />
        <span class="meta">
          <span class="title">{song.title}</span>
          <span class="artist">{song.artist}</span>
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
    grid-template-columns: 48px 1fr;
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

  /* Reserve artwork space so rows do not shift when a cover is missing.
     --art-reserve shows while the image loads and remains as the fallback if
     onerror hides the <img>. object-fit: cover fills the 48x48 box without
     distorting the 320x180 mqdefault still. */
  .art {
    width: 48px;
    height: 48px;
    border-radius: 0.35rem;
    background: var(--art-reserve);
    object-fit: cover;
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
