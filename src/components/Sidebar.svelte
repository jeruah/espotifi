<script>
  // Navigation sidebar stub. The six collections become real routes in a later
  // round; this round only lists their labels (RF-03, RD-07).
  const collections = [
    'La Alborada',
    'Día de las Velitas',
    'Nochebuena – Niño Dios',
    'Año Viejo',
    'Parranda Paisa',
    'Todo Diciembre'
  ];
</script>

<nav class="sidebar" aria-label="Colecciones">
  <h1 class="brand">Diciembre colombiano</h1>
  <ul>
    {#each collections as collection}
      <li>{collection}</li>
    {/each}
  </ul>
</nav>

<style>
  .sidebar {
    grid-column: 1;
    grid-row: 1 / span 2;
    padding: 1.5rem 1rem;
    background: #17182e;
  }

  .brand {
    font-size: 1.1rem;
    margin: 0 0 1rem;
  }

  ul {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    gap: 0.5rem;
  }
</style>
