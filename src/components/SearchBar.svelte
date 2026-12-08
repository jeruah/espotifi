<script>
  // Local search box. Two-way bound to the parent's query; the parent filters
  // the current collection by title or artist (RF-04). A clear button and an
  // empty query both restore the full list.
  let { query = $bindable('') } = $props();
</script>

<div class="search">
  <label for="catalog-search">Buscar por canción o artista</label>
  <div class="field">
    <input
      id="catalog-search"
      type="search"
      bind:value={query}
      placeholder="Escribe un título o un artista…"
      autocomplete="off"
    />
    {#if query !== ''}
      <button class="clear" onclick={() => (query = '')} aria-label="Borrar búsqueda">
        Borrar
      </button>
    {/if}
  </div>
</div>

<style>
  .search {
    display: grid;
    gap: 0.35rem;
  }

  label {
    font-size: 0.85rem;
    color: var(--text-muted);
  }

  .field {
    display: flex;
    gap: 0.5rem;
  }

  input {
    flex: 1;
    padding: 0.55rem 0.75rem;
    border: 1px solid var(--line);
    border-radius: 0.5rem;
    background: var(--surface);
    color: var(--text);
    font: inherit;
  }

  input:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 1px;
  }

  .clear {
    padding: 0.5rem 0.8rem;
    border: 1px solid var(--line);
    border-radius: 0.5rem;
    background: none;
    color: var(--text);
    font: inherit;
    cursor: pointer;
  }

  .clear:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 1px;
  }
</style>
