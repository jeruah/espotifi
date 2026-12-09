// Mount the root Svelte component into the page (RD-05).
//
// The YouTube playback proof-of-concept lives at the `#youtube` hash so it
// stays a separate route from the main browsing app. Any other URL mounts the
// normal App, whose main player is now the YouTube IFrame Player.
import { mount } from 'svelte';
import App from './App.svelte';
import YouTubePoC from './components/YouTubePoC.svelte';
import './app.css';

const target = document.getElementById('app');

// Route selection:
//   #youtube   -> the YouTube playback PoC (validations, kept for reference).
//   otherwise  -> the normal browsing App with the YouTube main player.
let Root;
if (window.location.hash === '#youtube') {
  Root = YouTubePoC;
} else {
  Root = App;
}

const app = mount(Root, { target });

export default app;
