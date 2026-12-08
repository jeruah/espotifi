// Loader for the official Spotify Web Playback SDK.
//
// The SDK is the ONE dependency this PoC adds, and it is loaded as Spotify's
// own hosted <script>, not an npm package (RD-11: no new build dependency).
// It is what produces audio in the browser: when connected, it registers this
// page as a Spotify Connect device and streams audio (Premium only).
//
// The SDK signals readiness by calling a global it looks up by name,
// window.onSpotifyWebPlaybackSDKReady. This helper wires that callback, injects
// the script once, and resolves with the window.Spotify namespace. Later calls
// reuse the first load instead of injecting the script again.
// Docs: https://developer.spotify.com/documentation/web-playback-sdk

const SDK_SRC = 'https://sdk.scdn.co/spotify-player.js';

let sdkPromise = null;

/**
 * Load the Web Playback SDK and resolve with window.Spotify.
 * Rejects if the script cannot be fetched (e.g. offline), so the PoC can show
 * a readable message instead of hanging.
 */
export function loadWebPlaybackSdk() {
  if (sdkPromise) return sdkPromise;

  sdkPromise = new Promise((resolve, reject) => {
    // Already loaded (e.g. a previous mount): reuse it.
    if (window.Spotify) {
      resolve(window.Spotify);
      return;
    }

    // The SDK calls this global once it is ready to construct a Player.
    window.onSpotifyWebPlaybackSDKReady = () => resolve(window.Spotify);

    const script = document.createElement('script');
    script.src = SDK_SRC;
    script.async = true;
    script.onerror = () =>
      reject(new Error('No se pudo cargar el SDK de reproducción de Spotify.'));
    document.head.appendChild(script);
  });

  return sdkPromise;
}
