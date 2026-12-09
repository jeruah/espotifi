// Collection definitions and membership rules, derived from the runtime catalog.
// Keeping this out of the components lets a student read the browsing rules in
// one place (RD-02, RD-07).
//
// The app now plays from the YouTube catalog: every row carries a `videoId`
// and `embeddable: true`, which the IFrame Player plays directly (RF-05/06).
// The original `catalog.json` is kept untouched as a historical reference and
// is no longer imported here.
import catalog from './youtube-catalog.json';

// The six browsable collections. `id` is stable for navigation and date logic;
// `label` is the Spanish cultural name shown in the UI (accents kept).
export const COLLECTIONS = [
  { id: 'alborada', label: 'La Alborada', icon: '⌂', image: '/images/playlists/alborada.webp', occasion: 'Alborada', kind: 'occasion' },
  { id: 'velitas', label: 'Día de las Velitas', icon: '▦', image: '/images/playlists/velitas.webp', occasion: 'Velitas', kind: 'occasion' },
  { id: 'nochebuena', label: 'Nochebuena – Niño Dios', icon: '★', image: '/images/playlists/nochebuena.webp', occasion: 'Nochebuena', kind: 'occasion' },
  { id: 'anoviejo', label: 'Año Viejo', icon: '◔', image: '/images/playlists/ano-viejo.webp', occasion: 'Año Viejo', kind: 'occasion' },
  { id: 'parranda', label: 'Parranda Paisa', icon: '♫', image: '/images/playlists/parranda-paisa.webp', kind: 'tag' },
  { id: 'todo', label: 'Todo Diciembre', icon: '▦', image: '/images/playlists/todo-diciembre.webp', kind: 'all' }
];

// Parranda Paisa is a transversal tag, not an occasion, so its membership is
// computed by a text heuristic over the editorial characterization.
// shortcut: exact membership is a pending curator decision; this heuristic
// (characterization contains "paisa" or "parrander") stands in until then.
function isParrandaPaisa(song) {
  const text = song.characterization.toLowerCase();
  return text.includes('paisa') || text.includes('parrander');
}

/**
 * Return the songs for one collection id.
 * - occasion collections match the `occasion` field.
 * - Parranda Paisa uses the transversal tag heuristic (may overlap date lists).
 * - Todo Diciembre is every song once (the catalog already has one row per key).
 */
export function songsForCollection(collectionId) {
  const collection = COLLECTIONS.find((c) => c.id === collectionId);
  if (!collection) return [];

  if (collection.kind === 'all') {
    // Dedup by key as a safeguard, though the catalog has 200 distinct keys.
    const seen = new Set();
    return catalog.filter((song) => {
      if (seen.has(song.key)) return false;
      seen.add(song.key);
      return true;
    });
  }

  if (collection.kind === 'tag') {
    return catalog.filter(isParrandaPaisa);
  }

  return catalog.filter((song) => song.occasion === collection.occasion);
}
