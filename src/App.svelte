<script>
  // Root component. Owns navigation, the active collection, the search query,
  // the selected song, the Spotify session and the fetched metadata. The player
  // stays mounted here so it survives view changes (RF-12).
  import { onMount } from 'svelte';
  import Sidebar from './components/Sidebar.svelte';
  import Home from './components/Home.svelte';
  import Playlist from './components/Playlist.svelte';
  import MusicPlayer from './components/MusicPlayer.svelte';
  import { COLLECTIONS, songsForCollection } from './data/collections.js';
  import { highlightedCollectionId } from './lib/dateHighlight.js';
  import { filterSongs } from './lib/search.js';
  import {
    connect,
    disconnect,
    getTrack,
    handleRedirectCallback,
    isConfigured,
    isConnected,
    PLAYBACK_SCOPES
  } from './services/spotify.js';

  // view is either 'home' or a collection id. selectedSong is the chosen entry.
  let view = $state('home');
  let searchQuery = $state('');
  let selectedSong = $state(null);
  let navOpen = $state(false);

  // Spotify session and the metadata for the selected verified track (RF-05).
  let connected = $state(false);
  let configured = $state(false);
  let trackMetadata = $state(null);
  let metadataLoading = $state(false);
  // A single human-readable error line drives the recovery affordance (RF-14).
  let errorMessage = $state('');
  let canReconnect = $state(false);

  // The collection to feature on home today, in Bogota time (RF-13).
  const highlightedId = highlightedCollectionId();

  const activeCollection = $derived(
    view === 'home' ? null : COLLECTIONS.find((collection) => collection.id === view)
  );
  const collectionSongs = $derived(view === 'home' ? [] : songsForCollection(view));
  const visibleSongs = $derived(filterSongs(collectionSongs, searchQuery));

  // On start, finish any OAuth redirect, then read whether we have a session.
  onMount(async () => {
    configured = isConfigured();
    try {
      const outcome = await handleRedirectCallback();
      if (outcome === 'denied') {
        errorMessage = 'Cancelaste la conexión con Spotify. Puedes volver a conectar cuando quieras.';
        canReconnect = true;
      }
    } catch (error) {
      // A failed exchange or bad state: show recovery, keep browsing available.
      errorMessage = error.message;
      canReconnect = true;
    }
    connected = isConnected();
  });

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

  // Selecting a song keeps the player in sync. Only a verified track triggers a
  // live metadata request (RF-05); pending rows stay browsable with no fetch.
  async function selectSong(song) {
    selectedSong = song;
    trackMetadata = null;
    errorMessage = '';
    canReconnect = false;

    if (song.verificationStatus !== 'verified' || !song.trackId) return;

    if (!connected) {
      errorMessage = 'Conéctate con Spotify para ver la información en vivo de la grabación.';
      canReconnect = true;
      return;
    }

    metadataLoading = true;
    try {
      trackMetadata = await getTrack(song.trackId);
    } catch (error) {
      errorMessage = error.message;
      // 'expired' and 'denied' are the cases a reconnect fixes.
      canReconnect = error.kind === 'expired' || error.kind === 'denied';
      if (error.kind === 'expired') connected = false;
    } finally {
      metadataLoading = false;
    }
  }

  async function handleConnect() {
    errorMessage = '';
    canReconnect = false;
    try {
      // The full player needs streaming + player-control permissions, so the
      // main app now logs in with PLAYBACK_SCOPES (RF-06..RF-12). Metadata
      // (RF-05) works under the same session.
      await connect(PLAYBACK_SCOPES);
    } catch (error) {
      errorMessage = error.message;
    }
  }

  // Disconnect clears app-held tokens AND the player state (RF-14, spec step 4).
  function handleDisconnect() {
    disconnect();
    connected = false;
    trackMetadata = null;
    errorMessage = '';
    canReconnect = false;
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
    {connected}
    {configured}
    onselect={openCollection}
    onhome={goHome}
    onconnect={handleConnect}
    ondisconnect={handleDisconnect}
  />

  <main class="main-view" id="main-view">
    {#if errorMessage}
      <!-- Accessible status line with a recovery action (RF-14). -->
      <div class="banner" role="alert">
        <span>{errorMessage}</span>
        {#if canReconnect}
          <button class="banner-action" onclick={handleConnect}>Volver a conectar</button>
        {/if}
      </div>
    {/if}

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
    metadata={trackMetadata}
    loading={metadataLoading}
    collectionSongs={collectionSongs}
    {connected}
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

  .banner {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
    margin-bottom: 1rem;
    padding: 0.75rem 1rem;
    border: 1px solid var(--warn-text);
    border-radius: 0.5rem;
    background: rgba(255, 192, 98, 0.12);
    color: var(--text);
  }

  .banner-action {
    padding: 0.4rem 0.8rem;
    border: 1px solid var(--accent);
    border-radius: 0.5rem;
    background: var(--accent);
    color: #1a1200;
    font: inherit;
    font-weight: 700;
    cursor: pointer;
  }

  .banner-action:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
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
