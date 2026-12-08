// Spotify Web API service (stub).
//
// Later rounds implement OAuth 2.0 Authorization Code with PKCE, live track
// lookups and the approved player calls using native fetch and async/await
// (RD-03, RD-04, RD-13, RD-14). No client secret belongs in this browser flow;
// the client ID is public configuration. This file is a shell this round so the
// folder layout matches the spec.

// Spotify track details endpoint (RF-05). Used once PKCE is in place.
export const TRACKS_ENDPOINT = 'https://api.spotify.com/v1/tracks';

// Spotify search endpoint, used only during catalog verification (RF-04 note).
export const SEARCH_ENDPOINT = 'https://api.spotify.com/v1/search';

/**
 * Fetch metadata for one verified track.
 * shortcut: not implemented this round; needs the PKCE access token first.
 * @param {string} trackId Spotify track id
 * @param {string} accessToken Bearer token from the PKCE flow
 */
export async function getTrack(trackId, accessToken) {
  throw new Error('getTrack is not implemented yet (scaffold round).');
}
