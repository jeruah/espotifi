<script>
  // Local search stub. Later rounds filter the curated catalog by title or
  // artist; clearing it restores the list (RF-04). Not wired this round.
  let query = $state('');
</script>

<label class="search">
  <span>Buscar por canción o artista</span>
  <input type="search" bind:value={query} placeholder="Buscar…" />
</label>
