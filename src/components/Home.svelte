<script>
  // Home view. Features the six collections as entry points, with Parranda Paisa
  // shown alongside the four celebrations (RF-01). The collection for today's
  // Bogota date is highlighted (RF-13); every card still opens on any date.
  let { collections = [], highlightedId = 'todo', onselect } = $props();

  const highlighted = $derived(
    collections.find((collection) => collection.id === highlightedId)
  );
</script>

<section class="home">
  <header class="intro">
    <h2>Explora la música de diciembre</h2>
    <p>
      Descubre las grabaciones por celebración o por la tradición parrandera
      antioqueña.
    </p>
    {#if highlighted}
      <p class="today" aria-live="polite">
        Hoy destacamos <strong>{highlighted.label}</strong>.
      </p>
    {/if}
  </header>

  <ul class="collection-grid">
    {#each collections as collection}
      <li>
        <button
          class="card"
          class:featured={collection.id === highlightedId}
          data-collection={collection.id}
          onclick={() => onselect?.(collection.id)}
        >
          <span class="card-label">{collection.label}</span>
          {#if collection.id === highlightedId}
            <span class="badge">Destacado hoy</span>
          {/if}
        </button>
      </li>
    {/each}
  </ul>
</section>

<style>
  .home {
    display: grid;
    gap: 1.5rem;
  }

  .intro h2 {
    margin: 0 0 0.35rem;
  }

  .intro p {
    margin: 0.25rem 0;
    color: var(--text-muted);
  }

  .today strong {
    color: var(--brand);
  }

  .collection-grid {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
    gap: 1rem;
  }

  .card {
    width: 100%;
    min-height: 120px;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    gap: 0.5rem;
    padding: 1rem;
    border: 1px solid var(--line);
    border-radius: 0.75rem;
    background: var(--surface);
    color: var(--text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  /* Per-collection motifs: dawn tones for Alborada, farol glow for Velitas. */
  .card[data-collection='alborada'] {
    background: linear-gradient(160deg, #3a2a52 0%, #b5643c 70%, #f0a860 100%);
  }
  .card[data-collection='velitas'] {
    background: linear-gradient(160deg, #10234a 0%, #35306a 55%, #e8a23a 100%);
  }
  .card[data-collection='nochebuena'] {
    background: linear-gradient(160deg, #0f2d33 0%, #16524a 70%, #d8c070 100%);
  }
  .card[data-collection='anoviejo'] {
    background: linear-gradient(160deg, #241243 0%, #5a2a6a 70%, #c9558f 100%);
  }
  .card[data-collection='parranda'] {
    background: linear-gradient(160deg, #4a1d1d 0%, #9c3f2a 70%, #e0a23a 100%);
  }
  .card[data-collection='todo'] {
    background: linear-gradient(160deg, #1b1c36 0%, #2c2e52 100%);
  }

  .card-label {
    font-size: 1.15rem;
    font-weight: 700;
  }

  /* Featured card marked by both a ring and a text badge, not color alone. */
  .card.featured {
    outline: 3px solid var(--accent);
    outline-offset: 2px;
  }

  .badge {
    align-self: flex-start;
    padding: 0.15rem 0.55rem;
    border-radius: 999px;
    background: rgba(0, 0, 0, 0.45);
    font-size: 0.75rem;
    font-weight: 700;
  }

  .card:focus-visible {
    outline: 3px solid var(--focus);
    outline-offset: 2px;
  }
</style>
