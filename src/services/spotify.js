// Spotify Web API service.
//
// This round builds the browser authorization (OAuth 2.0 Authorization Code
// with PKCE) and the RF-05 track-metadata read. Full playback (RF-06..RF-12)
// is DEFERRED: it needs a Premium account and an eligible device the owner has
// not provided yet, so no player-control endpoints are called here.
//
// Design rules this follows:
//   RD-03  native fetch for every Spotify request.
//   RD-04  async/await for all asynchronous work.
//   RD-13  real Spotify endpoints only; no mocked responses or fake ids.
//   RD-14  browser-safe PKCE flow, minimal scopes, no client secret. The
//          client id is public configuration read from a Vite env var.
//
// Token handling: the access token lives IN MEMORY only (module state), as the
// spec prefers, so it never lands in storage, logs or source control. The
// refresh token is kept in sessionStorage so an expired access token can be
// renewed silently within the browser session; closing the tab clears it.
// Never log tokens, authorization codes or the PKCE verifier.

// --- Endpoints (RD-03: kept together and easy to find) ---
const AUTHORIZE_URL = 'https://accounts.spotify.com/authorize';
const TOKEN_URL = 'https://accounts.spotify.com/api/token';
const TRACKS_ENDPOINT = 'https://api.spotify.com/v1/tracks';

// --- Minimal scopes (RD-14) ---
// RF-05 only reads public track metadata from GET /v1/tracks/{id}, which needs
// a valid user token but no extra scope. We deliberately do NOT request the
// playback scopes (user-read-playback-state, user-modify-playback-state): those
// belong to the deferred playback round, and requesting unused permissions
// would widen consent for no benefit.
const SCOPES = '';

// --- sessionStorage keys for values that must survive the OAuth redirect ---
const VERIFIER_KEY = 'spotify_pkce_verifier';
const STATE_KEY = 'spotify_auth_state';
const REFRESH_TOKEN_KEY = 'spotify_refresh_token';

// --- In-memory token state (never persisted) ---
let accessToken = null;
// Epoch millis when the in-memory access token stops being usable.
let accessTokenExpiresAt = 0;
// Refresh one minute early so a request never rides an about-to-expire token.
const EXPIRY_MARGIN_MS = 60_000;

// Public configuration from Vite env. VITE_ vars are exposed to the browser and
// are public by design; there is no client secret in this flow.
function clientId() {
  return import.meta.env.VITE_SPOTIFY_CLIENT_ID ?? '';
}
function redirectUri() {
  return import.meta.env.VITE_SPOTIFY_REDIRECT_URI ?? '';
}

// A typed error the UI can branch on for readable recovery messages (RF-14).
export class SpotifyError extends Error {
  constructor(kind, message) {
    super(message);
    this.name = 'SpotifyError';
    // kind is one of: 'config', 'denied', 'state', 'auth', 'expired',
    // 'notfound', 'rate_limit', 'network', 'unknown'.
    this.kind = kind;
  }
}

// --- PKCE helpers ---

// Random string from the URL-safe alphabet, used for the verifier and state.
function randomString(length) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
}

// S256 challenge: base64url(SHA-256(verifier)), per the PKCE spec.
async function sha256Base64Url(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/**
 * True when a usable configuration is present. The UI shows a setup hint
 * instead of a broken login when the env vars are missing.
 */
export function isConfigured() {
  return clientId() !== '' && redirectUri() !== '';
}

/**
 * True when there is a live or renewable session.
 */
export function isConnected() {
  return accessToken !== null || sessionStorage.getItem(REFRESH_TOKEN_KEY) !== null;
}

/**
 * Step 1 — Conectar con Spotify.
 * Generate a verifier, its S256 challenge and a state value, keep the verifier
 * and state in sessionStorage so they survive the redirect, then send the user
 * to Spotify's authorize page. Requests only the minimal scopes above.
 */
export async function connect() {
  if (!isConfigured()) {
    throw new SpotifyError('config', 'Falta configurar VITE_SPOTIFY_CLIENT_ID y VITE_SPOTIFY_REDIRECT_URI.');
  }

  const verifier = randomString(64);
  const state = randomString(16);
  sessionStorage.setItem(VERIFIER_KEY, verifier);
  sessionStorage.setItem(STATE_KEY, state);

  const params = new URLSearchParams({
    client_id: clientId(),
    response_type: 'code',
    redirect_uri: redirectUri(),
    state,
    code_challenge_method: 'S256',
    code_challenge: await sha256Base64Url(verifier)
  });
  if (SCOPES) params.set('scope', SCOPES);

  window.location.assign(`${AUTHORIZE_URL}?${params}`);
}

// Remove temporary authorization values once the attempt is finished.
function clearAuthAttempt() {
  sessionStorage.removeItem(VERIFIER_KEY);
  sessionStorage.removeItem(STATE_KEY);
}

// Store the token response: access token in memory, refresh token in session.
function storeTokens(tokenResponse) {
  accessToken = tokenResponse.access_token;
  accessTokenExpiresAt = Date.now() + tokenResponse.expires_in * 1000;
  // Spotify may or may not return a new refresh token; keep the existing one
  // when it doesn't.
  if (tokenResponse.refresh_token) {
    sessionStorage.setItem(REFRESH_TOKEN_KEY, tokenResponse.refresh_token);
  }
}

// POST form-encoded body to the token endpoint (RD-03, RD-04).
async function postToken(body) {
  return fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body)
  });
}

/**
 * Step 2 — handle the redirect back from Spotify.
 * Call once on app start. Returns one of:
 *   'denied'     the user refused at Spotify (RF-14).
 *   'connected'  the code was exchanged for tokens.
 *   'none'       this load is not an OAuth callback.
 * Validates state, exchanges the code+verifier, then strips the callback
 * params from the address bar so a reload cannot reuse a one-time code.
 */
export async function handleRedirectCallback() {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code');
  const returnedState = params.get('state');
  const denial = params.get('error');

  // Nothing to do on a normal (non-callback) load.
  if (!code && !denial) return 'none';

  // Always clean the address bar; the code is single-use.
  window.history.replaceState({}, '', window.location.pathname);

  if (denial) {
    clearAuthAttempt();
    throw new SpotifyError('denied', 'Cancelaste la conexión con Spotify.');
  }

  const verifier = sessionStorage.getItem(VERIFIER_KEY);
  const expectedState = sessionStorage.getItem(STATE_KEY);
  clearAuthAttempt();

  // Reject a callback that this tab did not start (CSRF / mismatched state).
  if (!verifier || !expectedState || returnedState !== expectedState) {
    throw new SpotifyError('state', 'No pudimos validar la conexión. Vuelve a conectar.');
  }

  const response = await postToken({
    client_id: clientId(),
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri(),
    code_verifier: verifier
  });

  if (!response.ok) {
    throw new SpotifyError('auth', 'No pudimos completar la conexión con Spotify.');
  }

  storeTokens(await response.json());
  return 'connected';
}

/**
 * Exchange the stored refresh token for a fresh access token (RF-14 expiry).
 * Returns the new access token, or null when no refresh is possible (the UI
 * then offers "Volver a conectar").
 */
async function refreshAccessToken() {
  const refreshToken = sessionStorage.getItem(REFRESH_TOKEN_KEY);
  if (!refreshToken) return null;

  const response = await postToken({
    client_id: clientId(),
    grant_type: 'refresh_token',
    refresh_token: refreshToken
  });

  if (!response.ok) {
    // An invalid or revoked refresh token cannot be recovered without a new
    // sign-in, so clear it and let the UI offer reconnection.
    disconnect();
    return null;
  }

  storeTokens(await response.json());
  return accessToken;
}

/**
 * Return a valid access token, refreshing once if the in-memory one expired.
 * Null means the listener must connect (or reconnect).
 */
async function getValidAccessToken() {
  if (accessToken && Date.now() < accessTokenExpiresAt - EXPIRY_MARGIN_MS) {
    return accessToken;
  }
  return refreshAccessToken();
}

/**
 * Step 4 — Disconnect. Clears every app-held token. The caller (App) also
 * clears player state (the selected track) so nothing lingers after logout.
 */
export function disconnect() {
  accessToken = null;
  accessTokenExpiresAt = 0;
  sessionStorage.removeItem(REFRESH_TOKEN_KEY);
  clearAuthAttempt();
}

/**
 * RF-05 — fetch live metadata for one verified track via GET /v1/tracks/{id}.
 * Returns { title, artist, album, artworkUrl, durationMs } shaped for the UI.
 * Throws a SpotifyError whose kind drives the recovery message (RF-14):
 *   'expired'    no usable token -> offer "Volver a conectar".
 *   'notfound'   track unavailable in this market or removed.
 *   'rate_limit' 429; honors Retry-After (seconds) in err.retryAfter.
 *   'network'    the request could not reach Spotify (offline).
 *
 * VERIFICATION NOTE: the spec requires rechecking the one located id,
 * 001 "La pelea con el diablo" -> 1Dpf8akMdacQjuvy79zrIo, against a live
 * lookup. No Spotify token is available in this build environment, so that
 * recheck is left as a documented demo step (see README) rather than a
 * fabricated result. Running getTrack('1Dpf8akMdacQjuvy79zrIo') after a real
 * login is exactly the recheck: confirm the returned title, artist and album
 * match the editorial row before keeping the id as 'verified'.
 */
export async function getTrack(trackId) {
  const token = await getValidAccessToken();
  if (!token) {
    throw new SpotifyError('expired', 'Tu sesión de Spotify expiró. Vuelve a conectar.');
  }

  let response;
  try {
    response = await fetch(`${TRACKS_ENDPOINT}/${encodeURIComponent(trackId)}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
  } catch {
    // A thrown fetch means the network is unreachable; browsing stays available.
    throw new SpotifyError('network', 'No pudimos conectar con Spotify. Revisa tu conexión.');
  }

  if (response.status === 401) {
    // Token rejected mid-session: drop it and ask for reconnection.
    disconnect();
    throw new SpotifyError('expired', 'Tu sesión de Spotify expiró. Vuelve a conectar.');
  }

  if (response.status === 404) {
    throw new SpotifyError('notfound', 'Esta grabación no está disponible en Spotify.');
  }

  if (response.status === 429) {
    // Honor Retry-After (seconds) and keep browsing available (RF-14).
    const retryAfter = Number(response.headers.get('Retry-After')) || 1;
    const error = new SpotifyError('rate_limit', 'Spotify está limitando las solicitudes. Intenta en un momento.');
    error.retryAfter = retryAfter;
    throw error;
  }

  if (!response.ok) {
    throw new SpotifyError('unknown', 'No pudimos obtener la información de la grabación.');
  }

  const track = await response.json();
  // Spotify sorts images largest first; take the first as the artwork.
  const artworkUrl = track.album?.images?.[0]?.url ?? null;
  return {
    title: track.name,
    artist: (track.artists ?? []).map((a) => a.name).join(', '),
    album: track.album?.name ?? '',
    artworkUrl,
    durationMs: track.duration_ms ?? 0
  };
}

/**
 * Format a track duration in ms as m:ss for display (RF-05 duration).
 */
export function formatDuration(durationMs) {
  const totalSeconds = Math.round(durationMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}
