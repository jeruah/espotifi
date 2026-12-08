// The five songs the playback PoC exercises.
//
// Song 001 carries the one Spotify track id already located and verified in
// the catalog, so it needs no live search. The other four are well-documented
// editorial candidates from catalogo_decembrino.md; only their title + artist
// are listed here, and the PoC resolves each to a real track id at runtime via
// GET /v1/search (no id is invented — RD-13). If a search returns nothing, the
// PoC marks that song unresolved rather than faking a match.
export const POC_SONGS = [
  {
    key: '001',
    title: 'La pelea con el diablo',
    artist: 'Octavio Mesa',
    // Already verified in the catalog; search is skipped for this one.
    trackId: '1Dpf8akMdacQjuvy79zrIo'
  },
  { key: '040', title: 'Cariñito', artist: 'Rodolfo Aicardi', trackId: null },
  { key: '041', title: 'Tormentos', artist: 'Rodolfo Aicardi', trackId: null },
  { key: '045', title: 'Loquito por ti', artist: 'Armando Hernández', trackId: null },
  { key: '037', title: 'El grillo', artist: 'Darío Gómez', trackId: null }
];
