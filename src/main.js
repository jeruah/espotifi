// Mount the root Svelte component into the page (RD-05).
import { mount } from 'svelte';
import App from './App.svelte';
import './app.css';

const app = mount(App, {
  target: document.getElementById('app')
});

export default app;
