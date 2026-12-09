// The five songs the YouTube playback PoC exercises.
//
// These are editorial entries from catalogo_decembrino.md, chosen to be
// recognizable and to span the four occasions (Alborada, Velitas, Nochebuena,
// Año Viejo). Song 001 is the project priority.
//
// NO videoId is hard-coded for the catalog songs. The real id is resolved at
// runtime from the YouTube Data API (search.list), which needs the owner's
// VITE_YOUTUBE_API_KEY. Without the key the PoC cannot resolve these, and it
// says so instead of inventing an id.
//
// Validation-7 note: in the real app these searches run ONCE during catalog
// preparation (search.list = 100 quota units each) and the resolved videoId is
// stored. At runtime the app reuses the stored id for free.
export const YOUTUBE_POC_SONGS = [
  { key: '001', title: 'La pelea con el diablo', artist: 'Octavio Mesa', occasion: 'Alborada' },
  { key: '059', title: 'El farol borracho', artist: 'Joaquín Bedoya', occasion: 'Velitas' },
  { key: '106', title: 'Feliz Nochebuena', artist: 'Rodolfo Aicardi', occasion: 'Nochebuena' },
  { key: '151', title: 'El año viejo', artist: 'Tony Camargo', occasion: 'Año Viejo' },
  { key: '152', title: 'Faltan cinco pa’ las doce', artist: 'Néstor Zavarce', occasion: 'Año Viejo' }
];

// A SINGLE well-known, long-standing embeddable videoId used ONLY to exercise
// the IFrame Player, its controls, auto-advance and error handling WITHOUT a
// Data API key. This is Google's own public "Me at the zoo" video (the first
// video on YouTube) — it is a documented EXAMPLE id, not catalog data, and it
// is clearly separated from the songs above. The real app never uses it.
export const EXAMPLE_IFRAME_VIDEO_IDS = ['jNQXAC9IVRw', 'aqz-KE-bpKQ'];
