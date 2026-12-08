<script>
  // Root component. Owns navigation, selection and the player session (per spec).
  // This round is a scaffold: it wires the component shells together and loads
  // the derived catalog so later rounds can build real browsing and playback.
  import Sidebar from './components/Sidebar.svelte';
  import Home from './components/Home.svelte';
  import MusicPlayer from './components/MusicPlayer.svelte';
  import catalog from './data/catalog.json';

  // Number of curated entries, shown so the scaffold proves the catalog loads.
  const songCount = catalog.length;
</script>

<div class="layout">
  <Sidebar />
  <main class="main-view">
    <Home {songCount} />
  </main>
  <MusicPlayer />
</div>

<style>
  .layout {
    display: grid;
    grid-template-columns: 240px 1fr;
    grid-template-rows: 1fr auto;
    min-height: 100vh;
  }

  .main-view {
    grid-column: 2;
    grid-row: 1;
    padding: 1.5rem;
  }
</style>
