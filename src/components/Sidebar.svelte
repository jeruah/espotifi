<script>
  // Navigation sidebar. Lists the six collections as buttons; every collection
  // is reachable on any date (RF-03). On narrow screens it slides in when the
  // labeled menu control is opened. It also holds the Spotify connect control.
  let {
    collections = [],
    activeId = 'home',
    navOpen = false,
    connected = false,
    configured = true,
    onselect,
    onhome,
    onconnect,
    ondisconnect
  } = $props();
</script>

<nav
  id="sidebar-nav"
  class="sidebar"
  class:open={navOpen}
  aria-label="Colecciones de diciembre"
>
  <button class="brand" onclick={() => onhome?.()} aria-current={activeId === 'home'}>
    Diciembre colombiano
  </button>

  <ul>
    {#each collections as collection}
      <li>
        <button
          class="collection"
          aria-current={activeId === collection.id}
          onclick={() => onselect?.(collection.id)}
        >
          {collection.label}
        </button>
      </li>
    {/each}
  </ul>

  <!-- Spotify session control. Connect starts the PKCE login; disconnect clears
       the app-held tokens and player state (RF-05 auth, RF-14). -->
  <div class="account">
    {#if !configured}
      <p class="account-hint">
        Configura las variables de Spotify (ver README) para conectar.
      </p>
    {:else if connected}
      <p class="account-status" aria-live="polite">Conectado con Spotify</p>
      <button class="account-btn" onclick={() => ondisconnect?.()}>
        Desconectar
      </button>
    {:else}
      <button class="account-btn primary" onclick={() => onconnect?.()}>
        Conectar con Spotify
      </button>
    {/if}
  </div>
</nav>

<style>
  .sidebar {
    grid-column: 1;
    grid-row: 1 / span 2;
    padding: 1.5rem 1rem;
    background: var(--sidebar-bg);
    border-right: 1px solid var(--line);
  }

  .brand {
    display: block;
    width: 100%;
    text-align: left;
    font-size: 1.1rem;
    font-weight: 700;
    color: var(--brand);
    background: none;
    border: 0;
    padding: 0 0 1rem;
    cursor: pointer;
    font-family: inherit;
  }

  ul {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    gap: 0.35rem;
  }

  .collection {
    width: 100%;
    text-align: left;
    padding: 0.6rem 0.75rem;
    border: 1px solid transparent;
    border-radius: 0.5rem;
    background: none;
    color: var(--text);
    font: inherit;
    cursor: pointer;
  }

  .collection:hover {
    background: var(--surface);
  }

  /* Active state uses a left bar and weight, not color alone (accessibility). */
  .collection[aria-current='true'] {
    background: var(--surface);
    border-color: var(--line);
    border-left: 3px solid var(--accent);
    font-weight: 700;
  }

  .collection:focus-visible,
  .brand:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  .account {
    margin-top: 1.5rem;
    padding-top: 1rem;
    border-top: 1px solid var(--line);
    display: grid;
    gap: 0.5rem;
  }

  .account-status {
    margin: 0;
    font-size: 0.85rem;
    color: var(--ok-text);
  }

  .account-hint {
    margin: 0;
    font-size: 0.8rem;
    color: var(--text-muted);
  }

  .account-btn {
    width: 100%;
    padding: 0.55rem 0.75rem;
    border: 1px solid var(--line);
    border-radius: 0.5rem;
    background: var(--surface);
    color: var(--text);
    font: inherit;
    cursor: pointer;
  }

  .account-btn.primary {
    border-color: var(--accent);
    background: var(--accent);
    color: #1a1200;
    font-weight: 700;
  }

  .account-btn:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  @media (max-width: 720px) {
    .sidebar {
      position: fixed;
      inset: 0 auto 0 0;
      width: min(80vw, 260px);
      z-index: 15;
      transform: translateX(-100%);
      transition: transform 0.2s ease;
      padding-top: 3.5rem;
    }

    .sidebar.open {
      transform: translateX(0);
    }
  }
</style>
