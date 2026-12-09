// YouTube helpers for the playback PoC (proposed architecture, see YOUTUBE_POC.md).
//
// Two separate pieces of YouTube live here:
//
//   1. The YouTube Data API v3 (metadata). Called over HTTPS with a public
//      API KEY read from import.meta.env.VITE_YOUTUBE_API_KEY. There is NO
//      OAuth in this flow — the Data API read endpoints (search, videos.list)
//      accept a key alone. A key shipped to the browser is VISIBLE, so it must
//      be RESTRICTED in the Google Cloud console (HTTP referrer + limited to
//      the YouTube Data API v3). It is NOT a secret and it is NOT unrestricted.
//      Docs: https://developers.google.com/youtube/v3/docs
//
//   2. The IFrame Player API (playback). Loaded as Google's own hosted script
//      (loader in iframePlayer.js). It plays the full video inside an <iframe>
//      the visitor does NOT need a Google/YouTube account to watch, and it
//      keeps YouTube's branding and ads — the policy-compliant way to embed.
//      Docs: https://developers.google.com/youtube/iframe_api_reference
//
// Quota note (validation 7): every Data API request spends quota units from a
// daily budget (default 10,000/day). search.list costs 100 units, videos.list
// costs 1 unit. So resolving a title to a videoId with search is EXPENSIVE and
// MUST happen once during catalog preparation, never on each visit. At runtime
// the app should already hold a videoId and, at most, read videos.list (1 unit)
// for fresh metadata. See resolveVideoId / fetchVideoDetails below.

const DATA_API_BASE = 'https://www.googleapis.com/youtube/v3';

// The key is browser-exposed by design (Vite only ships VITE_* to the client).
// Read it lazily so the module imports even when the key is absent, which lets
// the IFrame-only validations (playback, controls, policies) run without a key.
function apiKey() {
  return import.meta.env.VITE_YOUTUBE_API_KEY ?? '';
}

export function isDataApiConfigured() {
  return apiKey().length > 0;
}

// A small typed error so the UI can show one readable Spanish line per case
// (validation 6: not embeddable, unavailable, region, quota) without parsing
// raw Google error bodies in the component.
export class YouTubeError extends Error {
  // kind: 'no_key' | 'quota' | 'forbidden' | 'not_found' | 'network' | 'unknown'
  constructor(kind, message) {
    super(message);
    this.name = 'YouTubeError';
    this.kind = kind;
  }
}

// Turn a failed Data API response into a readable YouTubeError (validation 6).
async function dataApiError(response) {
  let reason = '';
  try {
    const body = await response.json();
    reason = body?.error?.errors?.[0]?.reason ?? body?.error?.message ?? '';
  } catch {
    // The body was not JSON; fall back to the HTTP status alone.
  }
  if (response.status === 403) {
    if (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded') {
      return new YouTubeError('quota', 'Se agotó la cuota diaria de la YouTube Data API. Intenta mañana o usa ids ya resueltos.');
    }
    return new YouTubeError('forbidden', 'La YouTube Data API rechazó la solicitud (clave sin permiso o restricción de referrer). Revisa las restricciones de la clave.');
  }
  if (response.status === 404) {
    return new YouTubeError('not_found', 'El video no existe o fue retirado.');
  }
  return new YouTubeError('unknown', `La YouTube Data API respondió ${response.status}. ${reason}`);
}

/**
 * Validation 7 — catalog PREPARATION only, never per visit.
 * Resolve a song title + artist to the best YouTube videoId with search.list.
 * Costs 100 quota units per call, so it is meant to run offline while building
 * the catalog; the resolved id is then stored and reused for free.
 * Returns { videoId, title, channelTitle, thumbnailUrl } or null if no match.
 */
export async function resolveVideoId(title, artist) {
  if (!isDataApiConfigured()) {
    throw new YouTubeError('no_key', 'Falta VITE_YOUTUBE_API_KEY para buscar en la YouTube Data API.');
  }
  const query = `${title} ${artist}`.trim();
  const params = new URLSearchParams({
    part: 'snippet',
    q: query,
    type: 'video',
    videoEmbeddable: 'true', // only ask for videos that CAN be embedded
    maxResults: '1',
    regionCode: 'CO',
    key: apiKey()
  });
  let response;
  try {
    response = await fetch(`${DATA_API_BASE}/search?${params.toString()}`);
  } catch {
    throw new YouTubeError('network', 'No se pudo contactar la YouTube Data API (red).');
  }
  if (!response.ok) throw await dataApiError(response);

  const data = await response.json();
  const item = data.items?.[0];
  if (!item) return null; // no match — do NOT invent an id (RD-13 equivalent)
  return {
    videoId: item.id.videoId,
    title: item.snippet.title,
    channelTitle: item.snippet.channelTitle,
    thumbnailUrl: item.snippet.thumbnails?.medium?.url ?? null
  };
}

/**
 * Validation 1 — real metadata for an already-known videoId via videos.list.
 * Costs only 1 quota unit, so this is the runtime-safe call. Returns title,
 * channel, thumbnail, duration (ms) and whether the video is embeddable and
 * region-available, or null if the id matches no video.
 */
export async function fetchVideoDetails(videoId) {
  if (!isDataApiConfigured()) {
    throw new YouTubeError('no_key', 'Falta VITE_YOUTUBE_API_KEY para leer metadatos de la YouTube Data API.');
  }
  const params = new URLSearchParams({
    part: 'snippet,contentDetails,status',
    id: videoId,
    key: apiKey()
  });
  let response;
  try {
    response = await fetch(`${DATA_API_BASE}/videos?${params.toString()}`);
  } catch {
    throw new YouTubeError('network', 'No se pudo contactar la YouTube Data API (red).');
  }
  if (!response.ok) throw await dataApiError(response);

  const data = await response.json();
  const item = data.items?.[0];
  if (!item) return null;
  return {
    videoId,
    title: item.snippet.title,
    channelTitle: item.snippet.channelTitle,
    thumbnailUrl: item.snippet.thumbnails?.medium?.url ?? null,
    durationMs: parseIsoDuration(item.contentDetails.duration),
    embeddable: item.status?.embeddable ?? false,
    // regionRestriction is only present when the video is geo-limited.
    regionRestriction: item.contentDetails.regionRestriction ?? null
  };
}

// ISO 8601 duration (e.g. "PT3M25S") -> milliseconds. The Data API returns
// durations in this format; convert once here so the UI reads plain numbers.
export function parseIsoDuration(iso) {
  if (!iso) return 0;
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso);
  if (!match) return 0;
  const hours = Number(match[1] ?? 0);
  const minutes = Number(match[2] ?? 0);
  const seconds = Number(match[3] ?? 0);
  return ((hours * 60 + minutes) * 60 + seconds) * 1000;
}

// mm:ss (or h:mm:ss) for the progress display. Matches the Spotify player's
// formatDuration so the UI reads the same everywhere.
export function formatDuration(ms) {
  if (!ms || ms < 0) return '0:00';
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`;
}
