<script>
  // Root component. Owns navigation, the active collection, the search query and
  // the selected song. The player stays mounted here so it survives view
  // changes (RF-12). Playback is YouTube (IFrame Player); there is no login —
  // the visitor needs no account to browse or watch.
  import Sidebar from './components/Sidebar.svelte';
  import Home from './components/Home.svelte';
  import Playlist from './components/Playlist.svelte';
  import MusicPlayer from './components/MusicPlayer.svelte';
  import { COLLECTIONS, songsForCollection } from './data/collections.js';
  import { highlightedCollectionId } from './lib/dateHighlight.js';
  import { filterSongs } from './lib/search.js';

  // view is either 'home' or a collection id. selectedSong is the chosen entry.
  let view = $state('home');
  let searchQuery = $state('');
  let selectedSong = $state(null);
  let navOpen = $state(false);

  // The collection to feature on home today, in Bogota time (RF-13).
  const highlightedId = highlightedCollectionId();

  const activeCollection = $derived(
    view === 'home' ? null : COLLECTIONS.find((collection) => collection.id === view)
  );
  const collectionSongs = $derived(view === 'home' ? [] : songsForCollection(view));
  const visibleSongs = $derived(filterSongs(collectionSongs, searchQuery));

  function openCollection(collectionId) {
    view = collectionId;
    searchQuery = '';
    navOpen = false;
  }

  function goHome() {
    view = 'home';
    searchQuery = '';
    navOpen = false;
  }

  // Selecting a song just updates the player's target; the YouTube player
  // (RF-05/06) reads the videoId from the selection itself. No login, no live
  // metadata fetch — the catalog already carries title, artist and videoId.
  function selectSong(song) {
    selectedSong = song;
  }
</script>

<div class="layout" class:nav-open={navOpen}>
  <button
    class="nav-toggle"
    aria-expanded={navOpen}
    aria-controls="sidebar-nav"
    onclick={() => (navOpen = !navOpen)}
  >
    {navOpen ? 'Cerrar menú' : 'Menú'}
  </button>

  <Sidebar
    collections={COLLECTIONS}
    activeId={view}
    {navOpen}
    onselect={openCollection}
    onhome={goHome}
  />

  <main class="main-view" id="main-view">
    {#if view === 'home'}
      <Home
        collections={COLLECTIONS}
        {highlightedId}
        onselect={openCollection}
      />
    {:else}
      <Playlist
        collection={activeCollection}
        songs={visibleSongs}
        totalCount={collectionSongs.length}
        bind:searchQuery
        selectedKey={selectedSong?.key ?? null}
        onselectsong={selectSong}
      />
    {/if}
  </main>

  <MusicPlayer
    song={selectedSong}
    collectionSongs={collectionSongs}
    onselectsong={selectSong}
  />

</div>

<style>
  .layout {
    display: grid;
    grid-template-columns: var(--sidebar-width) 1fr;
    grid-template-rows: 1fr auto;
    min-height: 100vh;
  }

  .main-view {
    grid-column: 2;
    grid-row: 1;
    padding: 1.5rem clamp(1rem, 4vw, 2.5rem) 2rem;
    overflow-x: hidden;
  }

  /* The menu button is for narrow screens only; hidden on desktop. */
  .nav-toggle {
    display: none;
  }

  @media (max-width: 720px) {
    .layout {
      grid-template-columns: 1fr;
    }

    .main-view {
      grid-column: 1;
    }

    .nav-toggle {
      display: inline-block;
      position: fixed;
      top: 0.75rem;
      left: 0.75rem;
      z-index: 20;
      padding: 0.5rem 0.9rem;
      border: 1px solid var(--line);
      border-radius: 999px;
      background: var(--surface);
      color: var(--text);
      font: inherit;
      cursor: pointer;
    }
  }
</style>
