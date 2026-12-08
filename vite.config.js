import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// Minimal Vite + Svelte setup. No extra plugins or frameworks (RD-01, RD-11).
export default defineConfig({
  plugins: [svelte()]
});
