<script>
  let {
    collections = [],
    activeId = 'home',
    navOpen = false,
    onselect,
    onhome
  } = $props();
</script>

<nav id="sidebar-nav" class="sidebar" class:open={navOpen} aria-label="Colecciones de diciembre">
  <button class="brand" onclick={() => onhome?.()} aria-current={activeId === 'home'}>
    <img src="/images/branding/logo.webp" alt="Diciembre colombiano" />
  </button>

  <ul>
    {#each collections as collection}
      <li>
        <button
          class="collection"
          aria-current={activeId === collection.id}
          onclick={() => onselect?.(collection.id)}
        >
          <span class="collection-icon" aria-hidden="true">{collection.icon}</span>
          {collection.label}
        </button>
      </li>
    {/each}
  </ul>

  <div class="city" aria-hidden="true"></div>
</nav>

<style>
  .sidebar {
    grid-column: 1;
    grid-row: 1 / span 2;
    position: relative;
    overflow: hidden;
    padding: 0.75rem 1rem;
    background: var(--sidebar-bg);
    border-right: 1px solid var(--line);
  }

  .brand {
    display: block;
    width: 100%;
    height: 185px;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
  }

  .brand img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  ul {
    position: relative;
    z-index: 1;
    display: grid;
    gap: 0.3rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .collection {
    display: flex;
    align-items: center;
    gap: 0.7rem;
    width: 100%;
    padding: 0.65rem 0.7rem;
    border: 1px solid transparent;
    border-radius: 999px;
    background: none;
    color: var(--text);
    text-align: left;
    cursor: pointer;
  }

  .collection:hover { background: var(--surface); }

  .collection[aria-current='true'] {
    background: #49682a;
    font-weight: 700;
  }

  .collection-icon {
    display: inline-grid;
    width: 1.4rem;
    place-items: center;
    color: var(--text);
    font-size: 1.35rem;
  }

  .city {
    position: absolute;
    right: 0;
    bottom: 0;
    left: 0;
    height: 145px;
    background: url('/images/branding/ciudad.webp') bottom center / 100% auto no-repeat;
    opacity: 0.9;
    pointer-events: none;
  }

  .collection:focus-visible,
  .brand:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  @media (max-width: 720px) {
    .sidebar {
      position: fixed;
      inset: 0 auto 0 0;
      width: min(84vw, 280px);
      z-index: 15;
      transform: translateX(-100%);
      transition: transform 0.2s ease;
      padding-top: 3.5rem;
    }

    .sidebar.open { transform: translateX(0); }
  }
</style>
