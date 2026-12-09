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
  // The play context: the ordered list the SOUNDING song belongs to, used by
  // the player for prev/next and auto-advance. It is set when a song is picked
  // from a list and then stays fixed, so playback survives a view change (the
  // player must not follow the visible playlist — that was bug 2).
  let playContext = $state([]);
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

  // Selecting a song updates the player's target; the YouTube player reads the
  // videoId from the selection itself (no login, no live metadata fetch — the
  // catalog already carries title, artist and videoId).
  //
  // `contextSongs` is the list the pick came from (the whole collection). When
  // a visitor clicks a row we pass it, so prev/next and auto-advance walk that
  // collection even after the view changes. The player's own prev/next call
  // this WITHOUT a context (undefined) to move inside the current context, so
  // we only replace the context when a fresh list gives us one.
  function selectSong(song, contextSongs) {
    selectedSong = song;
    if (contextSongs) playContext = contextSongs;
  }

  // The player's internal prev/next re-selects a track with no new context;
  // keep the existing one. A row click goes through this with the collection.
  function selectFromList(song) {
    selectSong(song, collectionSongs);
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
        onselectsong={selectFromList}
      />
    {/if}
  </main>

  <MusicPlayer
    song={selectedSong}
    playContext={playContext}
    onselectsong={selectSong}
  />

</div>

<style>
  .layout {
    display: grid;
    grid-template-columns: var(--sidebar-width) 1fr;
    /* The player is position:fixed (see MusicPlayer.svelte) so it no longer
       occupies a grid row; the sidebar and main view fill the single row. */
    grid-template-rows: 1fr;
    min-height: 100vh;
  }

  .main-view {
    grid-column: 2;
    grid-row: 1;
    /* The bottom padding equals the fixed player's height so the visitor can
       scroll the last song fully above the player, never hidden behind it.
       A little extra keeps the last row clear of the player's top edge. */
    padding: 1.5rem clamp(1rem, 4vw, 2.5rem) calc(var(--player-height) + 1rem);
    overflow-x: hidden;
  }

  /* The menu button is for narrow screens only; hidden on desktop. */
  .nav-toggle {
    display: none;
  }

  @media (max-width: 720px) {
    .layout {
      grid-template-columns: 1fr;
      /* On mobile the player wraps (flex-wrap) and stacks its controls full
         width, so it is taller; raise the reserved height to match. */
      --player-height: 280px;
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
