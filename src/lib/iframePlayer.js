// Loader for the official YouTube IFrame Player API.
//
// This is the ONE script this PoC adds, loaded as Google's own hosted <script>,
// not an npm package (RD-11: no new build dependency). It is what plays the
// full video inside the page — the visitor needs NO Google/YouTube account to
// watch, and YouTube keeps its branding and ads (policy-compliant embedding).
//
// The API signals readiness by calling a global it looks up by name,
// window.onYouTubeIframeAPIReady. This helper wires that callback, injects the
// script once, and resolves with the window.YT namespace. Later callers reuse
// the first load instead of injecting the script again.
// Docs: https://developers.google.com/youtube/iframe_api_reference

const IFRAME_API_SRC = 'https://www.youtube.com/iframe_api';

let apiPromise = null;

/**
 * Load the IFrame Player API and resolve with window.YT.
 * Rejects if the script cannot be fetched (e.g. offline), so the PoC can show
 * a readable message instead of hanging.
 */
export function loadIframePlayerApi() {
  if (apiPromise) return apiPromise;

  apiPromise = new Promise((resolve, reject) => {
    // Already loaded (e.g. a previous mount): reuse it.
    if (window.YT && window.YT.Player) {
      resolve(window.YT);
      return;
    }

    // The API calls this global once it is ready to construct a Player.
    // Preserve any handler already set so we don't clobber another loader.
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof previous === 'function') previous();
      resolve(window.YT);
    };

    const script = document.createElement('script');
    script.src = IFRAME_API_SRC;
    script.async = true;
    script.onerror = () =>
      reject(new Error('No se pudo cargar la API del reproductor de YouTube.'));
    document.head.appendChild(script);
  });

  return apiPromise;
}
