// Mount the root Svelte component into the page (RD-05).
//
// The playback proof-of-concept lives at the `#poc` hash so it stays a separate
// route from the main browsing app and its (deferred) player. Opening
// /callback#poc after the Spotify redirect keeps the PoC in control of the
// authorized session. Any other URL mounts the normal App.
import { mount } from 'svelte';
import App from './App.svelte';
import PlaybackPoC from './components/PlaybackPoC.svelte';
import YouTubePoC from './components/YouTubePoC.svelte';
import './app.css';

const target = document.getElementById('app');

// Route selection:
//   #poc       -> the Spotify playback PoC (existing).
//   #youtube   -> the PROPOSED YouTube playback PoC (new, separate route).
//   otherwise  -> the normal browsing App.
// The YouTube PoC needs no OAuth redirect, so it has no return flag; the
// Spotify PoC still reclaims control after /callback via its sessionStorage
// flag (the OAuth redirect drops the hash). See PlaybackPoC.svelte.
const POC_RETURN_FLAG = 'poc_oauth_return';
const isPocReturn = sessionStorage.getItem(POC_RETURN_FLAG) !== null;

let Root;
if (window.location.hash === '#youtube') {
  Root = YouTubePoC;
} else if (window.location.hash === '#poc' || isPocReturn) {
  Root = PlaybackPoC;
} else {
  Root = App;
}

const app = mount(Root, { target });

export default app;
