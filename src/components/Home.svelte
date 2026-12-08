<script>
  // Home view stub. Later rounds add featured recordings and date highlighting
  // (RF-01, RF-13). This round confirms the catalog loaded.
  import SearchBar from './SearchBar.svelte';
  import Playlist from './Playlist.svelte';

  let { songCount = 0 } = $props();
</script>

<section class="home">
  <h2>Explora la música de diciembre</h2>
  <p>Catálogo cargado: {songCount} grabaciones.</p>
  <SearchBar />
  <Playlist />
</section>

<style>
  .home {
    display: grid;
    gap: 1rem;
  }
</style>
