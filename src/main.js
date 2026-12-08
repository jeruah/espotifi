// Mount the root Svelte component into the page (RD-05).
//
// The playback proof-of-concept lives at the `#poc` hash so it stays a separate
// route from the main browsing app and its (deferred) player. Opening
// /callback#poc after the Spotify redirect keeps the PoC in control of the
// authorized session. Any other URL mounts the normal App.
import { mount } from 'svelte';
import App from './App.svelte';
import PlaybackPoC from './components/PlaybackPoC.svelte';
import './app.css';

const target = document.getElementById('app');

// Route to the PoC when the hash asks for it, OR when a PoC login is returning
// through /callback (the OAuth redirect drops the hash, so the PoC leaves a
// one-shot flag in sessionStorage before redirecting). See PlaybackPoC.svelte.
const POC_RETURN_FLAG = 'poc_oauth_return';
const isPocReturn = sessionStorage.getItem(POC_RETURN_FLAG) !== null;
const Root = window.location.hash === '#poc' || isPocReturn ? PlaybackPoC : App;

const app = mount(Root, { target });

export default app;
