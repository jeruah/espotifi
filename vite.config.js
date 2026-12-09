import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// Spotify matches redirect URIs EXACTLY, so the dev server must answer on the
// same host/port the owner registered: http://127.0.0.1:5173 (NOT "localhost").
const HOST = '127.0.0.1';
const PORT = 5173;

// The registered redirect path. The SPA reads the ?code= on load from ANY path
// (see handleRedirectCallback in src/services/spotify.js), but the server must
// first serve index.html there instead of returning 404. This tiny plugin
// rewrites the callback request to '/' so both `vite dev` and `vite preview`
// load the app at the redirect URL (RD-01, RD-11).
const CALLBACK_PATH = '/callback';

function serveCallback() {
  const rewrite = (server) => {
    server.middlewares.use((req, _res, next) => {
      if (req.url === CALLBACK_PATH || req.url.startsWith(CALLBACK_PATH + '?')) {
        req.url = '/' + req.url.slice(CALLBACK_PATH.length);
      }
      next();
    });
  };
  return {
    name: 'serve-spotify-callback',
    configureServer: rewrite,
    configurePreviewServer: rewrite
  };
}

export default defineConfig({
  plugins: [svelte(), serveCallback()],
  server: { host: HOST, port: PORT, strictPort: true },
  preview: { host: HOST, port: PORT, strictPort: true }
});
