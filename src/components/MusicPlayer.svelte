<script>
  // Persistent player stub. Stays mounted while the main view changes (RF-12).
  // Real controls, metadata and progress arrive in a later round (RF-05 to RF-12).
</script>

<footer class="player" aria-label="Reproductor">
  <p>Reproductor disponible tras conectar con Spotify.</p>
</footer>

<style>
  .player {
    grid-column: 1 / -1;
    grid-row: 2;
    padding: 0.75rem 1.5rem;
    background: #1f2140;
    border-top: 1px solid #2c2e52;
  }

  .player p {
    margin: 0;
  }
</style>
