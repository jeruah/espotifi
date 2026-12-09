<script>
  let { collections = [], highlightedId = 'todo', onselect } = $props();

  const highlighted = $derived(
    collections.find((collection) => collection.id === highlightedId)
  );
</script>

<section class="home">
  <header class="intro">
    <div class="intro-copy">
      <h1>Explora la música de diciembre</h1>
      <p>Descubre las grabaciones por celebración o por la tradición parrandera antioqueña.</p>
      <p class="motto">¡Que suene la Navidad en Colombia!</p>
    </div>
    {#if highlighted}
      <span class="sr-only" aria-live="polite">Hoy destacamos {highlighted.label}.</span>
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
          <img src={collection.image} alt="" aria-hidden="true" />
          <span class="card-shade" aria-hidden="true"></span>
          <span class="card-content">
            <span class="card-label">{collection.label}</span>
            {#if collection.id === highlightedId}
              <span class="badge">★ Destacado hoy</span>
            {/if}
          </span>
        </button>
      </li>
    {/each}
  </ul>
</section>

<style>
  .home {
    display: grid;
    gap: 1.25rem;
  }

  .intro {
    position: relative;
    min-height: 205px;
    display: flex;
    align-items: center;
    overflow: hidden;
    margin: -1.5rem clamp(-2.5rem, -4vw, -1rem) 0;
    padding: 2rem clamp(1rem, 4vw, 2.5rem);
    background:
      linear-gradient(90deg, var(--bg) 0%, rgba(6, 22, 18, 0.84) 38%, rgba(6, 22, 18, 0.08) 100%),
      url('/images/branding/hero.webp') right center / cover no-repeat;
  }

  .intro-copy {
    position: relative;
    z-index: 1;
    max-width: 730px;
  }

  h1 {
    margin: 0 0 0.5rem;
    font-size: clamp(2rem, 3.7vw, 3rem);
    line-height: 1.05;
  }

  .intro p {
    margin: 0.25rem 0;
    color: var(--text-muted);
    font-size: 1.03rem;
  }

  .motto {
    margin-top: 0.8rem !important;
    color: var(--brand) !important;
    font: italic 700 1.45rem Georgia, serif;
  }

  .collection-grid {
    display: grid;
    grid-template-columns: repeat(6, minmax(150px, 1fr));
    gap: 0.9rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .card {
    position: relative;
    width: 100%;
    min-height: 260px;
    aspect-ratio: 2 / 3;
    overflow: hidden;
    padding: 0;
    border: 1px solid rgba(246, 188, 72, 0.25);
    border-radius: 1rem;
    background: var(--surface);
    color: var(--text);
    text-align: left;
    cursor: pointer;
  }

  .card img,
  .card-shade {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  .card img { object-fit: cover; }
  .card[data-collection='anoviejo'] img { object-position: 60% center; }

  .card-shade {
    background: linear-gradient(180deg, transparent 35%, rgba(5, 10, 7, 0.9) 100%);
  }

  .card-content {
    position: relative;
    z-index: 1;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    align-items: flex-start;
    width: 100%;
    height: 100%;
    gap: 0.45rem;
    padding: 1rem;
  }

  .card-label {
    font: 700 clamp(1rem, 1.3vw, 1.3rem) Georgia, serif;
    line-height: 1.05;
  }

  .card.featured {
    outline: 2px solid var(--accent);
    outline-offset: 3px;
    box-shadow: 0 0 18px rgba(246, 188, 72, 0.55);
  }

  .badge {
    padding: 0.25rem 0.6rem;
    border-radius: 999px;
    background: var(--accent);
    color: #1d220e;
    font-size: 0.75rem;
    font-weight: 700;
  }

  .card:focus-visible {
    outline: 3px solid var(--focus);
    outline-offset: 2px;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  @media (max-width: 1100px) {
    .collection-grid { grid-template-columns: repeat(3, minmax(160px, 1fr)); }
  }

  @media (max-width: 560px) {
    .intro {
      min-height: 250px;
      margin-right: -1rem;
      margin-left: -1rem;
      padding-top: 4rem;
      align-items: flex-end;
    }

    .collection-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .card { min-height: 210px; }
  }
</style>
