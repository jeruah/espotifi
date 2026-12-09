// Mount the root Svelte component into the page (RD-05).
//
// The app has a single root: the normal browsing App, whose main player is
// the YouTube IFrame Player.
import { mount } from 'svelte';
import App from './App.svelte';
import './app.css';

const target = document.getElementById('app');

const app = mount(App, { target });

export default app;
