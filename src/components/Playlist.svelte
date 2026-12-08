<script>
  // Collection view. Shows the active collection's name, the local search box
  // and the resulting track list. Search filters the current collection only.
  import SearchBar from './SearchBar.svelte';
  import SongList from './SongList.svelte';

  let {
    collection = null,
    songs = [],
    totalCount = 0,
    searchQuery = $bindable(''),
    selectedKey = null,
    onselectsong
  } = $props();

  const isSearching = $derived(searchQuery.trim() !== '');
</script>

<section class="playlist">
  <header class="playlist-header">
    <h2>{collection?.label ?? ''}</h2>
    <p class="count" aria-live="polite">
      {#if isSearching}
        {songs.length} de {totalCount} grabaciones
      {:else}
        {totalCount} grabaciones
      {/if}
    </p>
  </header>

  <SearchBar bind:query={searchQuery} />

  {#if songs.length === 0}
    <!-- Empty-results affordance for a search with no match (RF-14). -->
    <p class="empty" role="status">
      No encontramos grabaciones para «{searchQuery}». Borra la búsqueda para ver
      la colección completa.
    </p>
  {:else}
    <SongList {songs} {selectedKey} {onselectsong} />
  {/if}
</section>

<style>
  .playlist {
    display: grid;
    gap: 1rem;
  }

  .playlist-header h2 {
    margin: 0;
  }

  .count {
    margin: 0.25rem 0 0;
    color: var(--text-muted);
    font-size: 0.9rem;
  }

  .empty {
    padding: 1rem;
    border: 1px dashed var(--line);
    border-radius: 0.5rem;
    color: var(--text-muted);
  }
</style>
